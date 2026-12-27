"""Ningxia's older Word attachments and DOCX reports. Synthetic examples only."""
import datetime as dt
import io
import struct
import unittest
import zipfile
from unittest.mock import patch

from collect import parse, update_source
from ningxia import doc_rows, extract
from word97 import OLE, single_piece
from readers import Review

NOTICE = '宁夏2025年人力资源市场工资价位'
SEC = dict(key='nx',template='nx-occupation',level='中类',minimum=60,match='职业中类')
TITLE = '宁夏2025年分职业中类从业人员工资价位'
HOME = 'https://hrss.example.gov.cn/'
URL = HOME+'202609/t20260915_1234567.html'
FILE = HOME+'202609/report.docx'
TODAY = dt.date(2026,10,1)


def content():
    names = ['工程技术人员']+[f'示例职业{i}' for i in range(2,69)]+['社区工作者','养老护理人员']
    return [[str(i),n,*(['3','4','5.03','8','11'] if i!=39 else ['/']*5)] for i,n in enumerate(names,1)]


def story():
    sep = '\x07\x07\x07'
    return (TITLE+'\r单位：万元/年\r岗位/技术/技能等级\x07分位值（%）\x07说明'+sep+
            '\x07'.join(('10','25','50','75','90'))+sep+
            ''.join('\x07'.join(x)+sep for x in content())+'\x0c\r宁夏2025年分行业企业工资价位')


def export(data=None,unit='万元/年',bands=None):
    records = content() if data is None else data
    header = bands or ['10%','25%','50%','75%','90%']
    rows = [['岗位/技术/技能等级','分位值','说明'],['',*header,'']]+[r+[''] for r in records]
    def block(row):
        return '<w:tr>'+''.join('<w:tc><w:t>'+v+'</w:t></w:tc>' for v in row)+'</w:tr>'
    doc = ('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
           '<w:body><w:p><w:t>'+TITLE+'单位：'+unit+'</w:t></w:p><w:tbl>'+
           ''.join(map(block,rows))+'</w:tbl></w:body></w:document>')
    buf = io.BytesIO()
    with zipfile.ZipFile(buf,'w') as z:
        z.writestr('word/document.xml',doc)
    return buf.getvalue()


def word_streams(text):
    data = text.encode('utf-16-le')
    word = bytearray(2048)+data
    word[:4] = b'\xec\xa5\xc1\x00'
    for offset,value in [(10,0x5014),(32,14),(62,22),(152,164)]:
        struct.pack_into('<H',word,offset,value)
    struct.pack_into('<II',word,24,2048,len(word))
    struct.pack_into('<I',word,76,len(text))
    struct.pack_into('<II',word,418,0,21)
    table = struct.pack('<BIIIHIH',2,16,0,len(text),0,2048,0)
    return word,table


class Ningxia(unittest.TestCase):
    def test_both_formats_retain_positions_and_values(self):
        word,table = word_streams(story())
        self.assertEqual(doc_rows(single_piece(word,table)),('2025',content()))
        with patch('ningxia.read_doc',return_value=story()):
            old = extract(OLE,SEC,NOTICE)
        new = parse(export(),[SEC],NOTICE)['tables'][0]
        self.assertEqual(new['rows'],old['rows'])
        self.assertEqual(len(new['rows']),67)
        self.assertEqual(new['rows'][0],['工程技术人员',30000,40000,50300,80000,110000,'1',0])
        self.assertEqual(new['omitted'],['39'])
        self.assertEqual(new['rows'][38][6],'40')
        self.assertEqual(new['rows'][-1][6],'68')

    def test_old_versions_deleted_text_and_other_headers_are_not_read(self):
        word,table = word_streams(story())
        for offset in [0,10,32,62,76,152,418,422]:
            corrupt = word[:]
            corrupt[offset] ^= 128
            with self.assertRaises(Review):
                single_piece(corrupt,table)
        for fragment in (table[:10],bytes(21),table[:13]+b'\xff'*8):
            with self.assertRaises(Review):
                single_piece(word,fragment)
        for sample in [story()*2,story().replace('分行业企业','分行业'),
                       story().replace('万元/年','元/年'),story().replace('90','95')]:
            with self.assertRaises(Review):
                doc_rows(sample)

    def test_scope_year_and_incomplete_values_go_to_review(self):
        for doc,notice in [(export(),NOTICE.replace('2025','2026')),
                           (export(),NOTICE+'宁夏2024年人力资源市场工资价位'),
                           (export(unit='万元/月'),NOTICE),(export(content()[:-1]),NOTICE),
                           (export(bands=['10%','25%','50%','90%','75%']),NOTICE)]:
            with self.assertRaises(Review):
                extract(doc,SEC,notice)
        for i,j,value in [(0,0,'3'),(0,2,''),(0,4,'12'),(1,1,'工程技术人员'),(69,1,'其他人员')]:
            rows = content()
            rows[i][j] = value
            with self.assertRaises(Review):
                extract(export(rows),SEC,NOTICE)

    def test_missing_year_retry_then_recheck_without_overwrite(self):
        class Fake:
            def get(self,url,*args):
                if url==HOME:
                    return ('<a href="'+URL+'">'+NOTICE+'</a>').encode()
                if url==URL:
                    return ('<p>'+NOTICE+'</p><a href="report.docx">点击下载附件</a>').encode()
                if url==FILE and self.document:
                    return self.document
                raise Review('network')
        fake = Fake()
        fake.document = None
        config = dict(id='nx',province='宁夏',place='宁夏',issuer='示例厅',lists=[HOME],
                      tables=[SEC],notice='工资价位',file='下载附件')
        a,rows = update_source(config,{},[],fake,TODAY)
        self.assertFalse(rows)
        self.assertEqual(a['next'],'2026-10-02')
        fake.document = export()
        b,items = update_source(config,a,[],fake,TODAY+dt.timedelta(days=1))
        self.assertEqual(b['pending'],[])
        self.assertEqual(items[0]['year'],2025)
        self.assertEqual(b['next'],'2026-10-09')
        revised = content()
        revised[0][4]='5.88'
        fake.document = export(revised)
        c,extra = update_source(config,b,items,fake,TODAY+dt.timedelta(days=37))
        self.assertEqual(extra,[])
        self.assertEqual(c['pending'][0]['issue'],'revision')
        self.assertEqual(items[0]['rows'][0][3],50300)
