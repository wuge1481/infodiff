"""Offline parser and schedule tests. All documents and hosts below are synthetic."""
import copy
import datetime as dt
import io
import json
import tempfile
import unittest
import zipfile
from pathlib import Path

import yearbook
from collect import additions, collect, due, load, parse, save
from documents import parse_document
from readers import Page, Review, annual, choose_pdf, choose_table, office_tables, safe_xml, year_of
from web import address, discovery, entries, public_file

ROOT = 'https://hrss.example.gov.cn/'
FEED = ROOT+'notice/'
LINK = ROOT+'notice/20260101.html'
NEXT = FEED+'index_1.html'
TODAY = dt.date(2026,1,10)
SECTION = dict(key='sample',match='分职业小类',level='小类',minimum=2,ordered=True)
SITE = dict(id='sample',province='示例',place='示例',issuer='示例市人社局',
            lists=[FEED],notice='工资价位|企业薪酬调查',tables=[SECTION])
EMPTY = dict(version=1,sources=[],tables=[])
OTHER = '<a href="345678.html">劳动用工办事指南</a><a href="345679.html">健康工作交流简报</a>'


def notice(url=LINK):
    return f'<a href="{url}">示例市企业薪酬调查信息</a>'+OTHER


def document(year=2025,change='7.25'):
    return f"""<meta name="pubdate" content="2026-01-08">
    <p>调查的时期指标为{year}年1月1日至12月31日。</p>
    分职业小类企业从业人员工资价位　单位：万元/年
    <table><tr><th>序号</th><th>职业小类</th><th>分位值</th></tr>
    <tr><td>10%</td><td>25%</td><td>50%</td><td>75%</td><td>90%</td></tr>
    <tr><td>1</td><td>机械工程技术人员</td><td>3</td><td>4</td><td>{change}</td><td>8.01</td><td>14</td></tr>
    <tr><td>2</td><td>电气工程技术人员</td><td>4</td><td>5</td><td>8</td><td>9</td><td>12</td></tr></table>"""


class Fetch:
    def __init__(self,files):
        self.files = files
        self.calls = []

    def get(self,url,hosts,limit=None):
        self.calls.append(url)
        item = self.files.get(url,Review('network'))
        if isinstance(item,Exception):
            raise item
        return item.encode() if isinstance(item,str) else item


def run(old,files,days=0,site=SITE,force=False):
    fetch = Fetch(files)
    new = collect([site],old,fetch,TODAY+dt.timedelta(days=days),force)
    return new,fetch.calls


class Updates(unittest.TestCase):
    def test_occupation_table_does_not_include_position_grades(self):
        # The occupational middle groups have discontinuous codes in recent editions.
        # The next table uses the very same percentile headings for management grades.
        config = next(s for s in load(Path(__file__).with_name('sources.json')) if s['id']=='gs')
        config['tables'][0]['minimum'] = 2
        config['lists'] = [FEED]
        header = '<tr><th>10%</th><th>25%</th><th>50%</th><th>75%</th><th>90%</th></tr>'
        body = f"""<h1>甘肃省2025年企业薪酬调查信息</h1>
        <p>发布时间： 2026-01-08</p><p>1-1 甘肃省分职业中类企业从业人员工资价位（2025 年）</p>
        <table><tr><td>单位：万元 /年</td></tr>
        <tr><td>序号</td><td>职业名称</td><td>分位值</td></tr>{header}
        <tr><td>202</td><td>工程技术人员</td><td>3.8</td><td>4</td><td>6.23</td><td>9</td><td>10.11</td></tr>
        <tr><td>208</td><td>教学人员✱</td><td>3</td><td>6</td><td>7.15</td><td>8</td><td>12</td><td></td></tr>
        </table><table><tr><td>1-2 甘肃省分岗位等级企业从业人员工资价位（2025 年）</td></tr>
        <tr><td>单位：万元/年</td></tr><tr><td>岗位等级</td><td>分位值</td></tr>{header}
        <tr><td>高级职称</td><td>8</td><td>9</td><td>10</td><td>12</td><td>14</td></tr></table>"""
        first, _ = run(EMPTY, {FEED:notice()}, site=config)
        filled, _ = run(first, {FEED:OTHER, LINK:body}, 1, site=config)
        self.assertEqual(len(filled['tables']), 1)
        item = filled['tables'][0]
        self.assertEqual((item['key'], item['year'], item['published']), ('gs', 2025, '2026-01-08'))
        self.assertEqual(item['rows'], [
            ['工程技术人员', 38000, 40000, 62300, 90000, 101100, '202', 0],
            ['教学人员', 30000, 60000, 71500, 80000, 120000, '208', 0],
        ])
        self.assertFalse(filled['sources'][0]['pending'])
        self.assertEqual(first['tables'], [])

    def test_disappeared_article_is_retried_even_if_list_fails(self):
        failed,_ = run(EMPTY,{FEED:notice()})
        s = failed['sources'][0]
        self.assertEqual(s['pending'][0]['issue'],'network')
        self.assertEqual(s['next'],'2026-01-11')
        self.assertEqual(s['state'],'review')
        a,calls = run(failed,{LINK:document()},1)
        self.assertIn(LINK,calls)
        self.assertEqual(a['sources'][0]['state'],'unavailable')
        self.assertEqual(a['sources'][0]['success'],'2026-01-10')
        self.assertFalse(a['sources'][0]['pending'])
        self.assertEqual(a['tables'][0]['year'],2025)
        self.assertEqual(a['tables'][0]['published'],'2026-01-08')
        b,calls = run(a,{FEED:OTHER},2)
        self.assertEqual(calls,[FEED])
        self.assertEqual(b['sources'][0]['next'],'2026-01-19')
        self.assertEqual(b['tables'],a['tables'])
        c,calls = run(b,{},8)
        self.assertEqual(calls,[])
        self.assertEqual(c,b)
        self.assertTrue(due({'checked':'2027-01-10','next':'2027-01-17'},TODAY))

    def test_gap_fill_duplicate_and_same_year_revision(self):
        a,_ = run(EMPTY,{FEED:notice(),LINK:document()})
        old = copy.deepcopy(a)
        link2,link3 = FEED+'20260002.html',FEED+'20260003.html'
        b,_ = run(a,{FEED:notice(link2)+notice(link3),link2:document(2023),link3:document(2025)},7)
        self.assertEqual(a,old)
        self.assertEqual([t['year'] for t in b['tables']],[2023,2025])
        self.assertEqual(b['tables'][1],a['tables'][0])
        self.assertEqual(b['sources'][0]['pending'],[])
        c,_ = run(b,{FEED:notice(),LINK:document(2025,'7.26')},35)
        self.assertEqual(c['sources'][0]['pending'][0]['issue'],'revision')
        self.assertEqual(c['tables'],b['tables'])
        # The queue also survives a later content fix and a malformed index.
        d,_ = run(c,{FEED:'<p>维护中</p>',LINK:document()},42)
        self.assertEqual(d['tables'],b['tables'])
        self.assertFalse(d['sources'][0]['pending'])
        self.assertEqual(d['sources'][0]['errors'],['index'])

    def test_unsafe_or_corrupt_new_document_does_not_change_history(self):
        a,_ = run(EMPTY,{FEED:notice(),LINK:document()})
        for bad,code in [(document(2027),'year'),(document(change='11'),'values'),
                         (document().replace('万元/年','元/月'),'unit'),(document().replace('01-08','01-22'),'date'),
                         (document().replace('电气工程','机械工程'),'repeated'),
                         (document().replace('>2</td>','>5</td>'),'sequence')]:
            other = FEED+'9999999.html'
            b,_ = run(a,{FEED:notice(other),other:bad},7)
            self.assertEqual(b['tables'],a['tables'])
            self.assertEqual(b['sources'][0]['pending'][0]['issue'],code)
        with self.assertRaises(ValueError):
            collect([],a,Fetch({}),TODAY)
        with self.assertRaises(ValueError):
            collect([SITE,SITE],a,Fetch({}),TODAY)

    def test_conflicting_editions_and_partial_reports_need_review(self):
        t = dict(key='sample',year=2023,source='sample',level='小类',rows=[['甲乙',1],['丙丁',2],['甲丁',1]])
        conflict = dict(t,rows=[['甲乙',3]])
        self.assertEqual(additions([],[t,conflict],SITE),([],['revision']))
        self.assertEqual(additions([t],[dict(conflict,year=2024)],SITE),([],['count']))
        self.assertEqual(additions([t],[dict(t,year=2024,level='细类')],SITE),([],['scope']))
        self.assertEqual(additions([t],[dict(t,rows=t['rows'][::-1])],SITE),([],[]))

    def test_queue_budget_allows_backlog_to_progress(self):
        urls = [FEED+str(20260010+i)+'.html' for i in range(7)]
        a,calls = run(EMPTY,{FEED:''.join(map(notice,urls))})
        self.assertEqual(len(calls),6)
        self.assertEqual(len(a['sources'][0]['pending']),7)
        b,calls = run(a,{FEED:OTHER,urls[-1]:document()},1)
        self.assertIn(urls[-1],calls)
        self.assertEqual(len(b['tables']),1)

    def test_save_stable_and_non_destructive_on_bad_input(self):
        with tempfile.TemporaryDirectory() as folder:
            p = Path(folder)/'archive.json'
            save(EMPTY,p)
            old = p.read_bytes()
            self.assertEqual(load(p),EMPTY)
            with self.assertRaises(ValueError):
                save(dict(EMPTY,n=float('nan')),p)
            self.assertEqual(old,p.read_bytes())
            self.assertEqual(list(p.parent.iterdir()),[p])


class Yearbooks(unittest.TestCase):
    home = yearbook.DIRECTORY

    def archive(self,years):
        pages = {self.home:''.join(
            f'<a href="/sj/ndsj/{y+1}/indexch.htm">{y+1}年</a>' for y in years)}
        for y in years:
            base = self.home+str(y+1)+'/'
            pages[base+'left.htm'] = (
                '<a href="html/num.jpg">4-12 按行业分城镇非私营单位就业人员平均工资</a>'
                '<a href="html/pri.jpg">4-13 按行业分城镇私营单位就业人员平均工资</a>')
            pages[base+'html/num.jpg'] = b'non'
            pages[base+'html/pri.jpg'] = b'private'
        return pages

    def rows(self,year,kind):
        return [[(year-2000)*1000+r+c for c in range(yearbook.KINDS[kind])] for r in range(32)]

    def parse(self,data,year,kind):
        assert data==kind.encode()
        return dict(sha256='a'*64,previous=self.rows(year-1,kind)[0],rows=self.rows(year,kind))

    def book(self):
        return dict(home=self.home,editions=[dict(year=2022,non=dict(rows=self.rows(2022,'non')),
                                               private=dict(rows=self.rows(2022,'private')))])

    def test_pair_rollback_and_catch_up(self):
        pages = self.archive(range(2022,2026))
        missing = self.home+'2024/html/pri.jpg'
        saved = pages.pop(missing)
        old = self.book()
        first = yearbook.refresh(old,Fetch(pages),TODAY,self.parse)
        self.assertEqual(first['errors'],['network'])
        self.assertEqual(first['next'],'2026-01-11')
        self.assertEqual(first['pending'],[2023,2024,2025])
        self.assertEqual(first['editions'],old['editions'])
        pages[missing] = saved
        result = yearbook.refresh(first,Fetch(pages),TODAY,self.parse)
        self.assertEqual(result['errors'],[])
        self.assertEqual(result['pending'],[2025])
        final = yearbook.refresh(result,Fetch(pages),TODAY,self.parse)
        self.assertEqual(final['pending'],[])
        self.assertEqual([e['year'] for e in final['editions']],[2022,2023,2024,2025])
        self.assertEqual(final['next'],'2026-01-17')
        self.assertEqual(final['editions'][0],old['editions'][0])
        self.assertNotIn('previous',final['editions'][1]['non'])
        self.assertEqual(old,self.book())

    def test_missing_year_changed_header_and_historical_revision(self):
        old = self.book()
        odd = yearbook.refresh(old,Fetch(self.archive([2022,2024])),TODAY,self.parse)
        self.assertEqual(odd['pending'],[2023,2024])
        self.assertEqual(odd['errors'],['index'])
        pages = self.archive([2022,2023])
        def revised(*args):
            parsed = self.parse(*args)
            if args[-1]=='private':
                parsed['previous'][8] -= 1
            return parsed
        rejected = yearbook.refresh(old,Fetch(pages),TODAY,revised)
        self.assertEqual(rejected['errors'],['revision'])
        self.assertEqual(rejected['editions'],old['editions'])
        key = self.home+'2024/left.htm'
        pages[key] = pages[key].replace('按行业分城镇私营','按岗位分城镇私营')
        self.assertEqual(yearbook.refresh(old,Fetch(pages),TODAY,self.parse)['errors'],['format'])
        pages[key] = pages[key].replace('html/num.jpg','https://unknown.invalid/photo.jpg')
        self.assertEqual(yearbook.refresh(old,Fetch(pages),TODAY,self.parse)['errors'],['structure'])


class Readers(unittest.TestCase):
    def test_descending_column_order_requires_an_explicit_header(self):
        rows = [['序号','职位','90%分位数','75%分位数','50%分位数','25%分位数','10%分位数'],
                ['1','工程技术人员','160000','130000','90000','70000','50000'],
                ['2','经济和金融专业人员','170000','140000','90000','70000','50000']]
        table = [dict(pre='分职业小类工资价位(2025年)单位：元/年',rows=rows)]
        with self.assertRaisesRegex(Review,'format'):
            choose_table(table,SECTION)
        year,items = choose_table(table,dict(SECTION,descending=True))
        self.assertEqual(year,2025)
        self.assertEqual(items[0][1:6],[50000,70000,90000,130000,160000])
        rows[0][-1] = '9%分位数'
        with self.assertRaisesRegex(Review,'format'):
            choose_table(table,dict(SECTION,descending=True))

    def test_wrapped_names_and_mixed_classifications(self):
        one = ('分职业小类工资价位(2025年) 单位：元/年 10% 25% 50% 75% 90%\n'
               '1 机械工程技术人员 30000 40000 72500 80100 140000\n'
               '2 工程技术 40000 50000 80000 90000 120000')
        two = '人员\n3 经济和金融专业人员 40000 50000 80000 90000 120000'
        config = dict(SECTION,middleOnly=True,level='中类')
        _,rows = choose_pdf([one,two],config)
        self.assertEqual([r[0] for r in rows],['工程技术人员','经济和金融专业人员'])
        self.assertEqual([r[-2] for r in rows],['2','3'])
        with self.assertRaisesRegex(Review,'sequence'):
            choose_pdf([one,two.replace('3 经济','4 经济')],config)

    def test_rounding_unit_year_and_order(self):
        self.assertEqual(annual(['1.00005','2','3.40','4','5'],10000),[10001,20000,34000,40000,50000])
        with self.assertRaisesRegex(Review,'values'):
            annual(['10000','20000','19999.99','30000','40000'],1)
        with self.assertRaisesRegex(Review,'year'):
            year_of('2026年度调查','无年份',{})
        with self.assertRaisesRegex(Review,'year'):
            year_of('工资价位（2023年）','调查的时期指标为2024年1月1日',{})
        a = parse(document().encode(),[SECTION],'')
        self.assertEqual(a['tables'][0]['rows'][0],['机械工程技术人员',30000,40000,72500,80100,140000,'1',0])
        self.assertEqual(parse_document(document().encode(),[SECTION]),a)

    def test_visible_date_and_city_specific_headers(self):
        page = Page('<meta name="pubdate" content="2026-01-17"><p>日期：2024-10-24 12:03 来源：人社局</p>'.encode())
        self.assertEqual(page.published,'2024-10-24')
        self.assertIsNone(Page('<p>样本调查时期为2022年1月1日至12月31日</p>'.encode()).published)
        sheet = ('2023年示例市部分职业小类劳动者工资价位 单位：万元/年 序号 低位数 下四分位数 中位数 上四分位数 高位数\n'
                 '1 机械工程技术人员 3 4 7.25 8.01 14\n'
                 '2 电气工程技术人员 4 5 8 9 12')
        rule = dict(SECTION,match='示例市部分职业小类劳动者工资价位',quartile=True,
                    pattern=r'(20\d\d)年示例市部分职业小类劳动者工资价位')
        year,rows = choose_pdf([sheet],rule)
        self.assertEqual(year,2023)
        self.assertEqual(rows[0][1:6],[30000,40000,72500,80100,140000])
        with self.assertRaisesRegex(Review,'format'):
            choose_pdf([sheet.replace('示例市','其他市')],rule)
        with self.assertRaisesRegex(Review,'format'):
            choose_pdf([sheet.replace('低位数 下四分位数 中位数 上四分位数 高位数','10% 25% 50% 75% 90%')],rule)

    def test_pdf_continuity_and_wrong_unit(self):
        lines = ['分职业小类工资价位(2025年) 单位：元/年 10% 25% 50% 75% 90%',
                 '1 机械工程 技术人员 30000 40000 72500 80100 140000',
                 '2 电气工程技术人员 40000 50000 80000 90000 120000']
        year,rows = choose_pdf(['\n'.join(lines[:2]),lines[-1]],SECTION)
        self.assertEqual(year,2025)
        self.assertEqual(rows[0][0],'机械工程技术人员')
        self.assertEqual(rows[1][-1],2)
        with self.assertRaisesRegex(Review,'unit'):
            choose_pdf(['\n'.join(lines).replace('元/年','元/月')],SECTION)
        with self.assertRaisesRegex(Review,'sequence'):
            choose_pdf(['\n'.join(lines).replace('2 电','3 电')],SECTION)

    def test_office_literal_cells_only(self):
        with self.assertRaisesRegex(Review,'structure'):
            safe_xml(b'<!DOCTYPE foo><foo/>')
        def sheet(cell):
            raw = io.BytesIO()
            with zipfile.ZipFile(raw,'w') as x:
                x.writestr('xl/workbook.xml','<workbook/>')
                x.writestr('xl/worksheets/sheet1.xml',f'<a><sheetData><row><c>{cell}</c></row></sheetData></a>')
            return office_tables(raw.getvalue())
        self.assertEqual(sheet('<v>1234</v>')[0]['rows'],[['1234']])
        with self.assertRaisesRegex(Review,'formula'):
            sheet('<f>1+1</f><v>2</v>')

    def test_public_links_and_inert_indexes(self):
        allowed = {'hrss.example.gov.cn'}
        self.assertEqual(address(FEED,'/a',allowed),ROOT+'a')
        for ref in ['//elsewhere.gov.cn/z','https://u:p@hrss.example.gov.cn/a','http://hrss.example.gov.cn/',
                    'file:///x','/a%00z','/a\\b','https://hrss.example.gov.cn:8443/z']:
            with self.assertRaisesRegex(Review,'link'):
                address(FEED,ref,allowed)
        self.assertFalse(public_file(LINK+'?token=private'))
        self.assertEqual(Page(b'<script><a href="x">text</a></script>').links,[])
        data = '<record><![CDATA['+notice()+']]></record>'
        self.assertIn(('示例市企业薪酬调查信息',LINK),entries(data.encode()))
        data = json.dumps({'data':{'html':notice()}}).encode()
        self.assertIn(('示例市企业薪酬调查信息',LINK),entries(data))
        bad = notice('https://elsewhere.gov.cn/a/2024003.html')+notice().replace('信息','采购')
        found,issues,n = discovery(SITE,Fetch({FEED:bad}))
        self.assertEqual((found,issues,n),({},[],1))

    def test_pagination_is_bounded_and_stays_in_the_directory(self):
        page = OTHER+'<a href="index_1.html">下一页</a>'
        page2 = notice()+'<a href="index_2.html">下一页</a>'
        files = Fetch({FEED:page,NEXT:page2})
        found,issues,n = discovery(dict(SITE,pages=2),files)
        self.assertEqual((list(found),issues,n),([LINK],[],2))
        self.assertEqual(files.calls,[FEED,NEXT])
        files = Fetch({FEED:page.replace('index_1','/hidden/index_1')})
        self.assertEqual(discovery(dict(SITE,pages=3),files),({},[],1))
        self.assertEqual(files.calls,[FEED])


if __name__=='__main__':
    unittest.main()
