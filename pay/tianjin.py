"""Keep Tianjin's survey-wide, recent graduate and early wage tables in separate series."""
from __future__ import annotations

import hashlib
import re

from readers import Page, Review, annual, check_rows, compact, office_tables, role
from word97 import OLE, read_doc

BANDS = ['10%','25%','50%','75%','90%']
EARLY = ['低位数','下四分位数','中位数','上四分位数','高位数']


def data_rows(rows, config):
    kept = []
    for seq,row in enumerate(rows,1):
        if len(row)!=6:
            raise Review('structure')
        name,*values = [compact(v) for v in row]
        kept.append([role(name),*annual(values,1),str(seq),0])
    return check_rows(kept,config)


def from_docx(tables, graduate):
    label = '新毕业人员(职业中类)' if graduate else '职业中类'
    found = [(i,t) for i,t in enumerate(tables)
             if t['rows'] and t['rows'][0] and compact(t['rows'][0][0])==label]
    if len(found)!=1:
        raise Review('ambiguous' if found else 'format')
    i,t = found[0]
    cells = t['rows']
    if (len(cells)<3 or compact(''.join(cells[0])) not in (label+'分位值',label+'分位数')
            or list(map(compact,cells[1]))!=['']+BANDS):
        raise Review('format')
    if not re.search(r'分职业工资(?:报酬信息|价位)单位:元/年$',t['pre']):
        raise Review('unit')
    if graduate:
        # For graduates the date is in the section heading immediately before the education table.
        if (i<1 or not tables[i-1]['rows'] or not tables[i-1]['rows'][0] or
                compact(tables[i-1]['rows'][0][0])!='新毕业人员' or
                not re.fullmatch(r'(?:2\.|\(二\))分职业工资(?:报酬信息|价位)单位:元/年',t['pre'])):
            raise Review('scope')
        match = re.search(r'天津市新毕业(?:企业)?从业人员工资价位\((20\d\d)年\)(?:\(一\))?分学历工资(?:报酬信息|价位)单位:元/年$',
                          tables[i-1]['pre'])
    else:
        match = re.search(r'天津市企业从业人员工资价位\((20\d\d)年\)(?:\(一\))?分职业工资(?:报酬信息|价位)单位:元/年$',t['pre'])
    if not match:
        raise Review('year')
    return int(match[1]),cells[2:]


def early_year(body):
    years = set(re.findall(r'职工(20\d\d)年度工资数据',body))
    if years not in ({'2018'},{'2019'}):
        raise Review('year')
    for band,n in zip(EARLY,BANDS):
        if band+'是指排在'+n not in body:
            raise Review('format')
    return int(years.pop())


def from_early_page(data,body):
    tables = Page(data).tables
    if len(tables)!=1 or len(tables[0]['rows'])<3:
        raise Review('structure')
    rows = tables[0]['rows']
    if (compact(''.join(rows[0]))!='工资报酬合计(单位:元/人.年)' or
            list(map(compact,rows[1]))!=EARLY):
        raise Review('format')
    return early_year(body),rows[2:]


def from_doc(text,body):
    data = compact(text)
    old = '2020年企业薪酬调查信息\x07工资报酬合计(单位:元/人.年)\x07\x07\x07'+'\x07'.join(EARLY)+'\x07\x07'
    header = ('天津市分职业企业从业人员工资价位(2020年)单位:元/年职业中类\x07分位值\x07\x07\x07'
              +'\x07'.join(BANDS)+'\x07\x07')
    if data.startswith(old):
        year = early_year(body)
        if year!=2019:
            raise Review('year')
        group = 'tjEarly'
        body_rows = data[len(old):]
    elif data.startswith(header):
        year,group = 2020,'tj'
        body_rows,found,_ = data[len(header):].partition('天津市分岗位等级企业从业人员工资价位(2020年)')
        if not found:
            raise Review('scope')
    else:
        raise Review('format')
    if not body_rows.endswith('\x07\x07'):
        raise Review('structure')
    return group,year,[line.split('\x07') for line in body_rows[:-2].split('\x07\x07')]


def extract(data, sections, body):
    conf = {x['key']:x for x in sections}
    body = compact(body)
    if '天津市' not in body or '企业薪酬调查信息' not in body:
        raise Review('scope')
    survey = {int(x) for x in re.findall(r'职工(20\d\d)年度(?:相关|工资)数据',body)}
    digest = hashlib.sha256(data).hexdigest()
    tables,problems = [],{}

    def accept(key,year,rows):
        config = conf[key]
        if survey and survey!={year}:
            raise Review('year')
        item = dict(key=key,year=year,rows=data_rows(rows,config),level=config['level'],sha256=digest)
        if config.get('area'):
            item['area'] = config['area']
        tables.append(item)

    if data.startswith(OLE):
        accept(*from_doc(read_doc(data),body))
    elif data.startswith(b'PK\x03\x04'):
        source = office_tables(data)
        year,rows = from_docx(source,False)
        accept('tj',year,rows)
        try:
            other,rows = from_docx(source,True)
            if other!=year:
                raise Review('year')
            accept('tjGraduates',other,rows)
        except Review as exc:
            # An unsupported graduate table should not remove a validated survey-wide table.
            problems['tjGraduates'] = str(exc)
    else:
        year,rows = from_early_page(data,body)
        accept('tjEarly',year,rows)
    return dict(tables=tables,problems=problems)
