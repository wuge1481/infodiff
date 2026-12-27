"""Checks for the optional, bounded HTTPS retry. No live connections."""
import io
import ssl
import unittest
from unittest.mock import Mock,patch
from urllib.error import HTTPError, URLError

from readers import Review, choose_pdf
from retry import retry_https
from web import Fetcher


HOST = 'news.example.gov.cn'
URL = 'https://'+HOST+'/releases/'


class Transfers(unittest.TestCase):
    def fetch_after(self, first):
        fetch = Fetcher()
        opener = Mock()
        opener.open.side_effect = first
        with patch('web.build_opener',return_value=opener), patch('web.time.sleep'), \
                patch('web.retry_https',return_value=b'public') as second:
            try:
                data = fetch.get(URL,{HOST})
            except Review as exc:
                data = str(exc)
            if data==b'public':
                self.assertEqual(fetch.get(URL,{HOST}),data)
                self.assertEqual(opener.open.call_count,1)
            return data,second,fetch.diagnostics

    def test_alternate_client_uses_same_address_once(self):
        for error,kind in [(URLError(ConnectionResetError()),'reset'),
                           (URLError(ssl.SSLError('interrupted handshake')),'tls'),
                           (TimeoutError(),'timeout')]:
            data,second,stats = self.fetch_after(error)
            self.assertEqual(data,b'public')
            second.assert_called_once()
            self.assertEqual(second.call_args.args[:3],(URL,4_500_000,14))
            self.assertEqual(stats,{kind:1,'retry_ok':1})

    def test_no_retry_after_http_rejection_or_bad_certificate(self):
        for status in (401,403,404,429,500):
            data,second,_ = self.fetch_after(HTTPError(URL,status,'',None,None))
            self.assertIn(data,('http','access'))
            second.assert_not_called()
        for error in (ssl.SSLCertVerificationError(),URLError(ssl.SSLCertVerificationError())):
            data,second,stats = self.fetch_after(error)
            self.assertEqual((data,stats),('network',{'certificate':1}))
            second.assert_not_called()

    def test_incomplete_response_is_never_a_valid_index(self):
        resp = Mock(status=200,url=URL,headers={'Content-Length':'80'})
        resp.read.side_effect = [b'partial',b'']
        with patch('web.build_opener') as opener,patch('web.retry_https') as secondary:
            opener.return_value.open.return_value.__enter__.return_value = resp
            with self.assertRaisesRegex(Review,'network'):
                Fetcher().get(URL,{HOST})
            secondary.assert_not_called()

    def client(self, raw, code=0):
        proc = Mock()
        proc.stdout = io.BytesIO(raw)
        proc.wait.return_value = code
        with patch('retry.system_curl') as path,patch('retry.subprocess.Popen') as call:
            path.return_value.is_file.return_value = True
            call.return_value.__enter__.return_value = proc
            data = retry_https(URL,5,7,'Test')
            args = call.call_args.args[0]
            self.assertEqual(args[1],'--disable')
            self.assertEqual(args[-2:],['--url',URL])
            self.assertEqual(args[args.index('--proto')+1],'=https')
            self.assertIn('--globoff',args)
            self.assertFalse({'--insecure','--location','--location-trusted'} & set(args))
            self.assertNotIn('HOME',call.call_args.kwargs['env'])
            return data

    def test_only_accept_an_intact_200_body_of_allowed_size(self):
        self.assertEqual(self.client(b'hello\n200'),b'hello')
        for body,code,problem in ((b'hi\n302',0,'http'),(b'hi\n403',0,'access'),
                                  (b'hi\n200',28,'timeout'),(b'hi\n200',60,'network'),
                                  (b'hi\n200',63,'size'),(b'toolong\n200',0,'size'),
                                  (b'\n200',0,'size'),(b'short',0,'http')):
            with self.assertRaisesRegex(Review,problem):
                self.client(body,code)


class GroupedYuan(unittest.TestCase):
    def test_opt_in_for_pdf_thousands_separators(self):
        section = dict(match='职业中类',level='中类',minimum=1,groupedYuan=True)
        page = ('职业中类工资价位（2025年） 单位：元/年\n10% 25% 50% 75% 90%\n'
                '工程技术人员 40,000 63,740 71,000 74,380 1,000,125\n')
        self.assertEqual(choose_pdf([page],section)[1][0][1:6],[40000,63740,71000,74380,1000125])
        for unexpected in ('63,74','63,740,','0,063,740','6,3740','63,7.40'):
            with self.assertRaisesRegex(Review,'values'):
                choose_pdf([page.replace('63,740',unexpected)],section)
        with self.assertRaises(Review):
            choose_pdf([page],dict(section,groupedYuan=False))
        with self.assertRaises(Review):
            choose_pdf([page.replace('元/年','万元/年')],section)
