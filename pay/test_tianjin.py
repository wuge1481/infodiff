"""Offline checks for survey dates, occupations and separate graduate tables."""
import io
import unittest
import zipfile

from collect import parse
from readers import Review
from tianjin import BANDS, EARLY, early_year, from_doc, from_docx

NOTICE = '天津市2026年企业薪酬调查信息'
SCOPE = '天津市企业从业人员工资价位（2025年）（一）分职业工资报酬信息 单位：元/年'
YOUNG = '天津市新毕业从业人员工资价位（2025年）（一）分学历工资报酬信息 单位：元/年'
ROLE = '（二）分职业工资报酬信息 单位：元/年'
SECTIONS = [dict(key='tj',level='中类',minimum=1,template='tj-pay'),
            dict(key='tjGraduates',level='中类',minimum=1,area='天津新毕业人员'),
            dict(key='tjEarly',level='分职业',minimum=1,area='天津早期调查')]
DEFINITIONS = ''.join(v+'是指排在'+k+'。' for v,k in zip(EARLY,BANDS))


def source(main=SCOPE,graduates=YOUNG,role=ROLE,graduate_label='新毕业人员（职业中类）'):
    def table(title,label,value):
        rows = [[label,'分位数'],['',*BANDS],['工程技术人员','45000','56000',value,'80000','96000']]
        trs = []
        for r in rows:
            trs.append('<w:tr>'+''.join('<w:tc><w:t>'+v+'</w:t></w:tc>' for v in r)+'</w:tr>')
        return '<w:p><w:t>'+title+'</w:t></w:p><w:tbl>'+''.join(trs)+'</w:tbl>'
    s = (table(main,'职业中类','70500')+table(graduates,'新毕业人员','60000')+
         table(role,graduate_label,'61200'))
    doc = '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+s+'</w:body></w:document>'
    buf = io.BytesIO()
    with zipfile.ZipFile(buf,'w') as z:
        z.writestr('word/document.xml',doc)
    return buf.getvalue()


class Tianjin(unittest.TestCase):
    def test_salary_year_and_graduates_are_distinct(self):
        result = parse(source(),SECTIONS,NOTICE)
        self.assertEqual(result['problems'],{})
        self.assertEqual([(x['key'],x['year'],x['rows'][0][3]) for x in result['tables']],
                         [('tj',2025,70500),('tjGraduates',2025,61200)])
        self.assertEqual(result['tables'][1]['area'],'天津新毕业人员')

    def test_unverified_graduate_scope_preserves_only_survey_wide_data(self):
        for doc,code in ((source(graduates=YOUNG.replace('2025','2024')),'year'),
                         (source(role=ROLE.replace('元/年','元/月')),'unit'),
                         (source(graduate_label='岗位等级'),'format')):
            result = parse(doc,SECTIONS,NOTICE)
            self.assertEqual(result['problems'],{'tjGraduates':code})
            self.assertEqual([x['key'] for x in result['tables']],['tj'])
        with self.assertRaises(Review):
            parse(source(),SECTIONS,NOTICE+'职工2024年度相关数据')
        with self.assertRaises(Review):
            parse(source(main=SCOPE.replace('2025年','去年')),SECTIONS,NOTICE)
        with self.assertRaises(Review):
            from_docx([dict(pre=ROLE,rows=[['新毕业人员（职业中类）','分位值'],['',*BANDS],['空']])],True)

    def test_early_tables_need_explicit_percentile_definitions(self):
        raw = ('<table><tr><td>工资报酬合计（单位：元/人.年）</td></tr><tr>'+
               ''.join('<td>'+band+'</td>' for band in EARLY)+'</tr>'+
               '<tr><td>示例人员</td><td>40000</td><td>46000</td><td>50100</td>'+
               '<td>61000</td><td>70000</td></tr></table>').encode()
        body = '天津市2019年企业薪酬调查信息，职工2018年度工资数据。'+DEFINITIONS
        result = parse(raw,SECTIONS,body)['tables'][0]
        self.assertEqual((result['key'],result['year'],result['rows'][0][3]),('tjEarly',2018,50100))
        with self.assertRaises(Review):
            early_year(body.replace('10%','5%'))
        with self.assertRaises(Review):
            early_year(body.replace('2018年度',''))

    def test_word_layout_requires_an_exact_end(self):
        text = ('天津市分职业企业从业人员工资价位（2020年）\r单位：元/年\r职业中类\x07分位值\x07\x07\x07'
                +'\x07'.join(BANDS)+'\x07\x07工程技术人员\x0745000\x0756000\x0760000\x0780000\x0790000\x07\x07'
                +'\r天津市分岗位等级企业从业人员工资价位（2020年）')
        key,year,rows = from_doc(text,'')
        self.assertEqual((key,year,rows[0][3]),('tj',2020,'60000'))
        with self.assertRaises(Review):
            from_doc(text.split('天津市分岗位等级')[0],'')
        with self.assertRaises(Review):
            from_doc(text.replace('元/年','元/月'),'')
