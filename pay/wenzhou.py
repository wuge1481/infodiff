"""Wenzhou: the edition printed in the PDF table title is not the survey year."""
from __future__ import annotations

import re

from readers import Review, check_rows, choose_pdf, choose_table, compact

# Text extraction puts the final character of four line-wrapped labels in the
# next cell. Move it only for those exact, adjacent pairs on the same page.
WRAPPED = {
    '其他交通运输、仓储物流和邮政业服务人员': '前厅服务员',
    '其他文教、工美、体育和娱乐用品制造人员': '油品储运工',
    '其他计算机、通信和其他电子设备制造人员': '仪器仪表制造工',
    '其他电力、热力、气体、水生产和输配人员': '砌筑工',
}


def single_year(pattern, text):
    years = set(re.findall(pattern, text))
    if len(years)!=1:
        raise Review('year')
    return int(years.pop())


def wrapped_labels(rows):
    for i,row in enumerate(rows):
        name = row[0]
        if name.startswith('其他') and name.endswith('人'):
            expected = WRAPPED.get(name+'员')
            if not expected or i+1==len(rows):
                raise Review('label')
            after = rows[i+1]
            if row[-1]!=after[-1] or after[0] not in ('员'+expected, expected+'员'):
                raise Review('label')
            row[0],after[0] = name+'员',expected
        elif name.startswith('员') or name.endswith('员员'):
            raise Review('label')


def occupations(content, config, body, fixed, pdf):
    survey = single_year(r'调查我市(20\d\d)年度',body)
    edition = r'温州市(20\d\d)年人力资源市场工资价位'
    published = single_year(edition,body)
    if published not in (survey,survey+1) or (fixed is not None and fixed!=survey):
        raise Review('year')
    if not pdf:
        year,rows = choose_table(content,config,body)
        if year!=survey:
            raise Review('year')
        return year,rows

    pages = list(content)
    if not pages or single_year(edition,compact(pages[0]))!=published:
        raise Review('year')
    period = r'调查时期为(20\d\d)年1月1日至12月31日'
    if single_year(period,compact(''.join(pages[:8])))!=survey:
        raise Review('year')
    caption = re.compile(re.escape(config['match'])+r'\((20\d\d)\)')
    positions = [(i,j,int(m[1])) for i,page in enumerate(pages)
                 for j,line in enumerate(page.splitlines()) if (m:=caption.fullmatch(compact(line)))]
    if len(positions)!=1:
        raise Review('ambiguous' if positions else 'format')
    start,line,printed = positions[0]
    if printed not in (survey,published):
        raise Review('year')
    # Only after the notice and report agree: exclude the preceding industry
    # rows and edition suffix. Keep original page numbers and percentile checks.
    pages[:start] = ['']*start
    pages[start] = '\n'.join([config['match'],*pages[start].splitlines()[line+1:]])
    if not any(re.search(config['stop'],compact(s)) for p in pages[start:] for s in p.splitlines()):
        raise Review('format')
    year,rows = choose_pdf(pages,config,body,survey)
    wrapped_labels(rows)
    return year,check_rows(rows,config)
