"""Offline checks for secondary, non-occupational pay data."""
import copy
import io
import unittest
import zipfile

from readers import Review
from supplement import cities, extract, offers_page
from test_collect import EMPTY, FEED, LINK, OTHER, SITE, run

SH = dict(SITE, notice='年薪中位数', supplement=dict(kind='skills', match='年薪中位数'))
INDEX = f'<a href="{LINK}">本市技能人才年薪中位数</a>'+OTHER


def skills(year, first='21.30'):
    return f"""<meta name="pubdate" content="2026-01-08">
    <title>本市技能人才年薪中位数</title>上海市人力资源和社会保障局
    企业薪酬调查数据显示，{year}年，上海市高技能人才年薪中位数达到16.01万元
    首席及特级技师、高级技师、技师、高级工年薪中位数分别为{first}万元、19万元、18万元和16.2万元。
    首席及特级技师、高级技师、技师、高级工年薪高位数分别达到33.1万元、27.65万元、21万元和20万元。
    年薪包括基本工资。高位数为处于90%位置的数值。"""


def region_doc():
    rows = [['行政区划','单位：元/人'],['','最高值','高位值','中位值','低位值','最低值','平均值']]
    rows += [[name+'市','99,000','85,000','50,000','38,000','28,000','55,123']
             for name in ['一甲','二甲','三甲','四甲','五甲','六甲','七甲','八甲','九甲','十甲']]
    table = ''.join('<w:tr>'+''.join('<w:tc><w:t>'+text+'</w:t></w:tc>' for text in r)+'</w:tr>' for r in rows)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf,'w') as draft:
        draft.writestr('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
                       '<w:body><w:p><w:t>八、按所在行政地区划分类</w:t></w:p><w:tbl>'+table+'</w:tbl></w:body></w:document>')
    return buf.getvalue()


class SupplementTests(unittest.TestCase):
    def test_recovery_after_notice_leaves_index(self):
        failed,_ = run(EMPTY,{FEED:INDEX},site=SH)
        pending = failed['sources'][0]
        self.assertEqual(pending['next'],'2026-01-11')
        self.assertEqual(pending['pending'][0]['issue'],'network')
        same,calls = run(failed,{},site=SH)
        self.assertEqual((same,calls),(failed,[]))
        fixed,_ = run(failed,{FEED:OTHER,LINK:skills(2025)},1,SH)
        src = fixed['sources'][0]
        self.assertEqual(src['next'],'2026-01-18')
        self.assertEqual(src['pending'],[])
        self.assertEqual(src['supplements'][0]['rows'][1]['median'],213000)
        self.assertEqual(fixed['tables'],[])
        again,_ = run(fixed,{FEED:INDEX,LINK:skills(2025)},40,SH)
        self.assertEqual(again['sources'][0]['supplements'],src['supplements'])
        self.assertEqual(again['sources'][0]['pending'],[])

    def test_old_year_can_be_backfilled_and_revision_cannot_replace_history(self):
        latest,_ = run(EMPTY,{FEED:INDEX,LINK:skills(2025)},site=SH)
        baseline = copy.deepcopy(latest)
        older = LINK.replace('0101','0102')
        index = INDEX.replace(LINK,older)
        old,_ = run(latest,{FEED:index,older:skills(2024)},7,SH)
        self.assertEqual(latest,baseline)
        self.assertEqual([y['year'] for y in old['sources'][0]['supplements']],[2024,2025])
        revised,_ = run(old,{FEED:INDEX,LINK:skills(2025,'28.10')},42,SH)
        src = revised['sources'][0]
        self.assertEqual(src['pending'][0]['issue'],'revision')
        self.assertEqual(src['supplements'],old['sources'][0]['supplements'])
        gone,_ = run(revised,{},50,SH)
        self.assertEqual(gone['sources'][0]['supplements'],src['supplements'])

    def test_ambiguous_skill_series_and_future_year_wait_for_review(self):
        for doc in [skills(2025,'45'),skills(2025).replace('90%','95%'),
                    skills(2025).replace('16.2万元','16元'),skills(2026).replace('01-08','02-01'),
                    skills(2027)]:
            result,_ = run(EMPTY,{FEED:INDEX,LINK:doc},site=SH)
            self.assertTrue(result['sources'][0]['pending'])
            self.assertNotIn('supplements',result['sources'][0])

    def test_units_and_percentile_definitions_are_required_for_cities(self):
        body = ('2024年吉林省人力资源市场工资指导价位最高值(90分位值)、高位值(75分位值)、中位值(50分位值)、'
                '低位值(25分位值)与最低值(10分位值)在2024年直接支付给从业人员的全年劳动报酬总额')
        doc = region_doc()
        result = extract(doc,'cities',body)
        self.assertEqual(result['rows'][0],dict(name='一甲市',low=28000,q1=38000,median=50000,q3=85000,high=99000,mean=55123))
        for wrong in [body.replace('90分位','95分位'),body.replace('2024年直接','2023年直接')]:
            with self.assertRaises(Review):
                cities(doc,wrong)

    def test_recruitment_layout_split_numbers_and_missing_codes(self):
        points = [(35,512,'序号'),(74,512,'产业'),(225,506,'代码'),(655,525,'年薪中位'),
                  (655,512,'数参考值'),(655,499,'(万元)'),(700,506,'急需紧缺评级'),
                  (41,460,'1'),(112,466,'岗位'),(118,454,'示例'),(187,454,'S'),(225,460,'4-01-02-03'),
                  (550,460,'123456'),(664,460,'1'),(672,460,'6.5'),(700,460,'非常'),(716,460,'急需紧缺'),
                  (41,404,'2'),(112,404,'其他岗位'),(225,404,'─'),(664,404,'13'),(700,404,'一般急需紧缺')]
        rows = offers_page(points,2,1)
        self.assertEqual((rows[0]['median'],rows[0]['page'],rows[0]['name'],rows[0]['mark']),(165000,2,'岗位示例','S'))
        self.assertEqual(rows[1]['code'],'')
        for mutation in [points[:-1],points[1:],points[:5]+points[6:],points+[(704,330,'非常急需紧缺')]]:
            with self.assertRaises(Review):
                offers_page(mutation,2,1)
        with self.assertRaises(Review):
            offers_page(points,2,2)
