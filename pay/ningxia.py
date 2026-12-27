"""Ningxia's occupational middle groups. Only the checked DOC and DOCX layouts are supported."""
from __future__ import annotations

import hashlib
import re

from readers import Review, annual, check_rows, compact, office_tables, role
from word97 import OLE, read_doc

HEADING = r'宁夏(20\d\d)年分职业中类从业人员工资价位'
EXTRA = ['社区工作者','养老护理人员']


def doc_rows(text):
    parts = re.split(HEADING, text)
    if len(parts)!=3:
        raise Review('format' if len(parts)<3 else 'ambiguous')
    _,year,body = parts
    whole,found,_ = body.partition('宁夏'+year+'年分行业企业工资价位')
    if not found:
        raise Review('structure')
    lines = whole.split('\r',2)
    if len(lines)!=3 or lines[0] or compact(lines[1])!='单位:万元/年':
        raise Review('unit')
    table = lines[2]
    header = '岗位/技术/技能等级\x07分位值（%）\x07说明\x07\x07\x0710\x0725\x0750\x0775\x0790\x07\x07\x07'
    if not table.startswith(header):
        raise Review('format')
    lines = table[len(header):].rstrip('\r\x0c').split('\x07\x07\x07')
    if lines.pop()!='':
        raise Review('structure')
    return year,[line.split('\x07') for line in lines]


def docx_rows(data):
    found = [t for t in office_tables(data) if re.search(HEADING,t['pre'])]
    if len(found)!=1:
        raise Review('format' if not found else 'ambiguous')
    caption = re.fullmatch(HEADING+'单位:万元/年',found[0]['pre'])
    if not caption:
        raise Review('unit')
    rows = [[compact(v) for v in line] for line in found[0]['rows']]
    if rows[:2]!=[['岗位/技术/技能等级','分位值','说明'],['','10%','25%','50%','75%','90%','']]:
        raise Review('format')
    if any(len(line)!=8 or line[-1] for line in rows[2:]):
        raise Review('structure')
    return caption[1],[line[:7] for line in rows[2:]]


def extract(data, config, body):
    year,rows = doc_rows(read_doc(data)) if data.startswith(OLE) else docx_rows(data)
    if set(re.findall(r'宁夏(20\d\d)年人力资源市场工资价位',compact(body)))!={year}:
        raise Review('year')
    if len(rows)!=70 or any(len(row)!=7 for row in rows):
        raise Review('count')
    rows = [[compact(c) for c in row] for row in rows]
    # The final two entries are supplementary estimates, not members of the 68-group survey.
    if [line[1] for line in rows[-2:]]!=EXTRA or any(line[1] in EXTRA for line in rows[:-2]):
        raise Review('scope')
    kept,missing = [],[]
    for pos,(seq,name,*values) in enumerate(rows,1):
        if seq!=str(pos):
            raise Review('sequence')
        name = role(name)
        if pos>68:
            continue
        if values==['/']*5 or values==['']*5:
            missing.append(seq)
            continue
        kept.append([name,*annual(values,10000),seq,0])
    item = dict(key=config['key'],year=int(year),level=config['level'],sha256=hashlib.sha256(data).hexdigest(),
                rows=check_rows(kept,config))
    if missing:
        item['omitted'] = missing
    return item
