"""Additional regional publishers and strict separation of contextual wage statistics."""
import unittest

import backups
from collect import SOURCES, load
from readers import Review
from test_collect import Fetch
from wenzhou import occupations, wrapped_labels


class WenzhouTest(unittest.TestCase):
    def setUp(self):
        self.cfg = next(c for c in load(SOURCES) if c['id']=='wenzhou')['tables'][0].copy()
        self.cfg['minimum'] = 2
        self.body = '温州市2025年人力资源市场工资价位及企业人工成本信息是在调查我市2024年度'
        self.pages = [
            '温州市2025年人力资源市场工资价位及企业人工成本信息报告',
            '调查时期为2024年1月1日至12月31日',
            '13 上一张表 10000 20000 30000 40000 50000\n'+self.cfg['match']+'（2025）\n'
            '单位：元\n序号 职业 分位值\n10% 25% 50% 75% 90%\n'
            '1 其他交通运输、仓储物流和邮政业服务人 20100 20200 20300 20400 20500\n'
            '2 前厅服务员员 12000 14000 16000 20000 30000\n',
            self.cfg['stop']+'\n1 某一产业 21000 21100 21200 21300 21400']

    def test_heading_is_edition_period_is_explicit_and_table_ends_before_industries(self):
        year,rows = occupations(self.pages,self.cfg,self.body,None,True)
        self.assertEqual(year,2024)
        self.assertEqual(rows,[
            ['其他交通运输、仓储物流和邮政业服务人员',20100,20200,20300,20400,20500,'1',3],
            ['前厅服务员',12000,14000,16000,20000,30000,'2',3]])
        self.assertIn('（2025）',self.pages[2])

    def test_bad_notice_or_pdf_does_not_backdate_or_mix_in_other_tables(self):
        for old,new in [('2024','2023'),('2025','2026'),('2024年度','2024年')]:
            with self.assertRaisesRegex(Review,'year'):
                occupations(self.pages,self.cfg,self.body.replace(old,new),None,True)
        for i,old,new in [(0,'2025','2024'),(1,'12月31日','10月31日'),
                          (2,'2025','2023'),(2,'10%','5%'),(3,self.cfg['stop'],''),
                          (2,'前厅','客房'),(2,'20300','30100')]:
            pages=self.pages.copy()
            pages[i]=pages[i].replace(old,new)
            with self.assertRaises(Review):
                occupations(pages,self.cfg,self.body,None,True)
        with self.assertRaises(Review):
            occupations(self.pages+self.pages,self.cfg,self.body,None,True)
        with self.assertRaises(Review):
            occupations(self.pages,self.cfg,self.body,2025,True)

    def test_labels_never_move_across_pages_and_do_not_affect_intact_names(self):
        original=[['保险代理人',1],['技术经理人',1],['其他交通运输、仓储物流和邮政业服务人员',1],['前厅服务员',1]]
        rows=[v.copy() for v in original]
        wrapped_labels(rows)
        self.assertEqual(original,rows)
        with self.assertRaises(Review):
            wrapped_labels([['其他交通运输、仓储物流和邮政业服务人',1],['员前厅服务员',2]])
        with self.assertRaises(Review):
            wrapped_labels([['其他未知职业人',1],['前厅服务员员',1]])


class ContextTest(unittest.TestCase):
    def test_statistics_only_links_to_original_never_queues_data(self):
        cfg=next(c for c in load(SOURCES) if c['id']=='dongguan')
        r=next(v for v in cfg['alternates'] if v.get('statistics'))
        html=''.join(f'<a href="content/post_{i}.html">{v}</a>'for i,v in enumerate([
            '2025年东莞市城镇单位就业人员年平均工资情况','2025年广州市平均工资',
            '2025年东莞市平均工资调查采购','2025年东莞市企业薪酬调查信息'],1000000))
        test=dict(cfg,alternates=[r])
        links,accepted=backups.scan(test,{},Fetch({r['url']:html}),'2026-12-28')
        self.assertFalse(accepted)
        self.assertEqual(links[0]['state'],'hit')
        self.assertEqual(links[0]['basis'],'average')
        self.assertEqual(len(links[0]['matches']),1)
        self.assertIsNone(backups.article_config(test,r['url']))
        old=dict(alternates=links)
        failed,_=backups.scan(test,old,Fetch({}),'2026-12-29')
        self.assertEqual(failed[0]['state'],'failed')
        self.assertEqual(failed[0]['matches'],links[0]['matches'])
        altered=dict(test,alternates=[dict(url=r['url'],title='其他公告')])
        failed,_=backups.scan(altered,old,Fetch({}),'2026-12-29')
        self.assertEqual(failed[0]['matches'],[])

    def test_registry_separates_ingest_and_reference_routes(self):
        for c in load(SOURCES):
            alts=c.get('alternates',[])
            self.assertEqual(len(alts),len({a['url'] for a in alts}))
            for a in alts:
                self.assertLessEqual(sum(k in a for k in ('report','notice','statistics')),1)
