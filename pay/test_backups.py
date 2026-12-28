"""Primary availability, scoped fallback discovery and Xining's mixed worksheet."""
import copy
import json
import unittest

from backups import article_config
from collect import SOURCES, collect, load, source_due
from readers import Review
from test_collect import EMPTY, FEED, Fetch, OTHER, SITE, TODAY, document
from web import address, entries, origins, public_file
from xining import split_rows


class AlternateTests(unittest.TestCase):
    def setUp(self):
        self.root = 'https://city.example.gov.cn/reports/'
        self.url = self.root+'2026/12345678.html'
        self.report = '示例市2025年企业薪酬调查信息'
        self.route = dict(title='官方公开目录',url=self.root,report=r'示例市20[0-9]{2}年企业薪酬调查信息')
        self.site = dict(SITE,alternates=[self.route],routeVersion=39)
        self.files = {self.root:f'<a href="{self.url}">{self.report}</a>'+OTHER.replace('href="','href="./2026/'),
                      self.url:f'<h1>{self.report}</h1>'+document()}

    def test_mirror_finds_missing_year_does_not_mask_primary_or_replace_rows(self):
        out = collect([self.site],EMPTY,Fetch(self.files),TODAY)
        row = out['sources'][0]
        self.assertEqual(row['state'],'unavailable')
        self.assertEqual(row['next'],'2026-01-11')
        self.assertEqual(row['alternates'][0]['state'],'hit')
        self.assertEqual(out['tables'][0]['url'],self.url)
        self.assertEqual(len(out['tables'][0]['rows']),2)
        self.assertFalse(source_due(self.site,row,TODAY))
        self.assertTrue(source_due(dict(self.site,routeVersion=40),row,TODAY))
        update = collect([self.site],out,Fetch({FEED:OTHER}),TODAY,force=True)
        self.assertEqual(out['tables'],update['tables'])
        self.assertEqual(update['sources'][0]['state'],'ok')
        alt = update['sources'][0]['alternates'][0]
        self.assertEqual(alt['state'],'failed')
        self.assertEqual(alt['success'],TODAY.isoformat())
        self.assertEqual(alt['matches'],row['alternates'][0]['matches'])

    def test_related_bulletins_have_no_permission_to_ingest(self):
        self.route.pop('report')
        fetch = Fetch(self.files)
        out = collect([self.site],EMPTY,fetch,TODAY)
        self.assertEqual(out['tables'],[])
        self.assertEqual(out['sources'][0]['alternates'][0]['state'],'hit')
        self.assertNotIn(self.url,fetch.calls)
        self.assertIsNone(article_config(self.site,self.root))
        self.assertNotIn('city.example.gov.cn',origins(self.site))

    def test_reject_cross_city_and_procurement_links(self):
        for bad in ['同名区2025年企业薪酬调查信息','示例市2025年企业薪酬调查信息公开采购']:
            files = dict(self.files)
            files[self.root] = files[self.root].replace(self.report,bad)
            out = collect([self.site],EMPTY,Fetch(files),TODAY)
            self.assertEqual(out['tables'],[])
            self.assertEqual(out['sources'][0]['alternates'][0]['state'],'empty')
        self.files[self.url] = '<h1>其他市2025年企业薪酬调查信息</h1>'+document()
        out = collect([self.site],EMPTY,Fetch(self.files),TODAY)
        self.assertEqual(out['tables'],[])
        candidate=out['sources'][0]['pending'][0]
        self.assertEqual(candidate['alternate'],self.root)
        self.assertEqual(candidate['issue'],'scope')
        self.files[self.url]='<h1>'+self.report+'</h1>'+document()
        del self.files[self.root]
        recovered=collect([self.site],out,Fetch(self.files),TODAY,force=True)
        self.assertEqual(len(recovered['tables']),1)

    def test_markup_and_query_links_must_stay_literal(self):
        records = [{'title':'示例薪酬调查','urls':json.dumps({'pc':'/info/456789.html'})}]
        raw = ('<li data-url="./202604/a.shtml" data-title="工资价位信息"></li>'
               '<a onclick="jumpToDetail(\'./202603/t20260321_78877.html\')" href="#" title="人社局公告"></a>'
               '<script>var articleList = '+json.dumps(records)+'</script>')
        links=entries(raw.encode())
        self.assertIn(('示例薪酬调查','/info/456789.html'),links)
        self.assertIn(('工资价位信息','./202604/a.shtml'),links)
        self.assertIn(('人社局公告','./202603/t20260321_78877.html'),links)
        url='https://www.chengan.gov.cn/zfxxgk/bmView.jsp?id=12345&xxfl=0404&websiteid=910'
        self.assertTrue(public_file(url))
        self.assertFalse(public_file(url+'&other=1'))
        self.assertFalse(public_file(url.replace('www.chengan','www.example')))
        self.assertFalse(public_file(url.replace('websiteid=910','websiteid=1')))
        full=dict(self.site,alternates=[dict(self.route,report='示例市')])
        publisher=article_config(full,self.root)
        with self.assertRaises(Review):
            address('',FEED,origins(publisher))

    def test_registry_backup_coverage(self):
        entries=[s for s in load(SOURCES) if s.get('alternates')]
        self.assertGreaterEqual(len(entries),29)
        for s in entries:
            self.assertTrue(s.get('routeVersion'))
            for r in s['alternates']:
                allowed=origins(dict(lists=[r['url']]))
                address('',r['url'],allowed)
                if r.get('feed'):
                    address('',r['feed'],allowed)


class XiningTests(unittest.TestCase):
    def setUp(self):
        self.body = '西宁市2025年人力资源市场工资价位信息，本次基于2024年1月1日至12月31日薪酬数据。'
        self.header = [['西宁市2025年人力资源市场工资价位信息（一）（按职业中类、小类企业从业人员工资价位统计）'],
                       ['单位：万元/年'],['序号','职业类别','分位值','','','','','平均值'],
                       ['','',.1,.25,.5,.75,.9,'']]
        self.rows = [[float('1.'+str(i)),'职业'+str(i),1.01,2.34,3,4,5,3.5] for i in range(11)]

    def test_year_units_and_position(self):
        year,groups=split_rows(self.header+self.rows,self.body)
        self.assertEqual(year,2024)
        self.assertEqual(len(groups['中类']),1)
        self.assertEqual(len(groups['小类']),10)
        self.assertEqual(groups['小类'][-1],['职业10',10100,23400,30000,40000,50000,'1-10',0])

    def test_unclear_period_changed_sheet_or_inverted_values_deferred(self):
        for body in ['',self.body.replace('2024','2025'),self.body+self.body]:
            with self.assertRaises(Review):
                split_rows(self.header+self.rows,body)
        for r,c,v in [(1,0,'单位：元/年'),(3,4,.6),(5,0,1.7),(5,4,1.3),(5,4,5.12345),(5,4,float('nan'))]:
            sheet=copy.deepcopy(self.header+self.rows)
            sheet[r][c]=v
            with self.assertRaises(Review):
                split_rows(sheet,self.body)
