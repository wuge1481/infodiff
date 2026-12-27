"""Keep recruitment offers, location samples and skill levels out of occupational rankings."""
from __future__ import annotations

import hashlib
import io
import re
from decimal import Decimal

from readers import Page, Review, compact, office_tables


def require(ok, problem='format'):
    if not ok:
        raise Review(problem)


def match(pattern, value):
    result = re.search(pattern, value)
    require(result)
    return result[1]


def yuan(value, unit=1):
    pattern = r'\d{1,3}(?:\.\d{1,2})?' if unit == 10000 else r'(?:\d+|\d{1,3}(?:,\d{3})+)'
    require(re.fullmatch(pattern, value), 'values')
    result = int(Decimal(value.replace(',', '')) * unit)
    require(1000 <= result <= 30_000_000, 'values')
    return result


def positions(page):
    items = []
    def collect(text, matrix, line, font, size):
        word = compact(text)
        if word:
            x = line[4]*matrix[0] + line[5]*matrix[2] + matrix[4]
            y = line[4]*matrix[1] + line[5]*matrix[3] + matrix[5]
            items.append((x, y, word))
    page.extract_text(visitor_text=collect)
    return items


def offers_page(items, number, start):
    # Anchor to printed column headings, never use digits from professional codes or school subjects.
    def header(label):
        coords = [(x, y) for x,y,v in items if v == label and y > 445]
        require(len(coords) == 1, 'structure')
        return coords[0]
    left, top = header('序号')
    industry = header('产业')[0]
    code = header('代码')[0]
    salary = header('(万元)')[0]
    rating = header('急需紧缺评级')[0]
    require(left < industry < code < salary < rating, 'structure')
    heads = ''.join(t for x,y,t in items if salary-9 < x < rating-4 and abs(y-top) < 23)
    require(heads == '年薪中位数参考值(万元)', 'scope')
    labels = [(y, int(v)) for x,y,v in items if left-2 < x < left+15 and 61 < y < top-20 and v.isdigit()]
    require(labels and len(labels) <= 40, 'count')
    result = []
    for n, (y, seq) in enumerate(labels):
        require(seq == start+n and (not n or labels[n-1][0]-y > 20), 'count')
        def column(a, b, tol=2):
            return ''.join(t for x,h,t in items if a <= x < b and abs(h-y) <= tol)
        name = column(industry+23, code-22, 10)
        parts = re.fullmatch(r'([\u3400-\u9fff]{2,48})(L/S|S/L|S|L)?', name)
        ident = column(code-22, code+30)
        need = column(rating-4, rating+24)
        price = column(salary-6, rating-5)
        require(parts and re.fullmatch(r'(?:\d(?:-\d\d){3,4}|—|─)', ident), 'structure')
        require(re.fullmatch(r'(?:比较|一般|非常)急需紧缺', need), 'structure')
        result.append(dict(name=parts[1], median=yuan(price, 10000), code=ident if len(ident)>1 else '',
                           need=need[:2], mark=parts[2] or '', page=number, seq=seq))
    require(sum('急需紧缺' in t and rating-4 <= x < rating+24 and y < top-20 for x,y,t in items) == len(result), 'count')
    return result


def offers(data, body):
    try:
        from pypdf import PdfReader
    except ImportError as exc:
        raise Review('reader') from exc
    year = int(match(r'北京市新质生产力人力资源开发目录\((20\d\d)年版\)', body))
    require(re.search(r'本职业\(工种\)的招聘年薪\(12个月薪酬水平,不含股权激励及分红等收入\)中位数值。该数据来源于[^。]{1,100}。'
                      r'计算方法为截[止至]到?'+str(year)+r'年6月底用人单位招聘月薪乘以?12个月', body), 'scope')
    require(data.startswith(b'%PDF'))
    pdf = PdfReader(io.BytesIO(data))
    require(1 <= len(pdf.pages) <= 60, 'count')
    rows = []
    for n, page in enumerate(pdf.pages, 1):
        cells = positions(page)
        if n == 1:
            require(any('技能人才需求目录' in t for x,y,t in cells), 'scope')
        rows.extend(offers_page(cells, n, len(rows)+1))
    require('备注' in ''.join(t for x,y,t in cells) and len(rows) >= 30, 'count')
    return year, rows


def cities(data, body):
    year = int(match(r'(20\d\d)年吉林省人力资源市场工资指导价位', body))
    require(re.search(r'最高值\(90分位值\)、高位值\(75分位值\)、中位值\(50分位值\)、低位值\(25分位值\)与最低值\(10分位值\)',body)
            and f'在{year}年直接支付给从业人员的全年劳动报酬总额' in body, 'scope')
    require(data.startswith(b'PK\x03\x04'))
    tables = [t for t in office_tables(data) if t['pre'].endswith('按所在行政地区划分类')]
    require(len(tables)==1, 'structure')
    values = [[compact(c) for c in r] for r in tables[0]['rows']]
    require(values[:2] == [['行政区划','单位:元/人'],['','最高值','高位值','中位值','低位值','最低值','平均值']], 'scope')
    rows = []
    for r in values[2:]:
        require(len(r)==7 and re.fullmatch(r'[\u3400-\u9fff]{2,14}(市|州|管委会)',r[0]), 'structure')
        high, q3, median, q1, low, mean = map(yuan, r[1:])
        rows.append(dict(name=r[0], low=low, q1=q1, median=median, q3=q3, high=high, mean=mean))
    require(len(rows) >= 9, 'count')
    return year, rows


def skill_columns(page, body):
    # The edition, announcement and survey years can differ. Only accept the income year.
    year = int(match(r'(20\d\d)年(?:取得的全部)?工资性收入', body))
    require(f'{year}年全年正常出勤' in body and
            re.search(r'90%位置的.{0,10}为高位数,.*?50%位置的为中位数,.*?10%位置的为低位数',body), 'scope')
    main = [t for t in page.tables if re.search(r'企业技能人才市场工资价位表?\(单位:元\)(?:总体情况)?$', t['pre'])]
    jobs = [t for t in page.tables if t['pre'].endswith('部分岗位技能人才工资价位')]
    require(len(main)==1 and len(jobs)<=1, 'structure')
    rows = []
    for t in main+jobs:
        values = [[compact(c) for c in r] for r in t['rows']]
        if values[0] == ['总体情况']:
            # Some editions continue with individual industries below a blank separator.
            require(len(values)==9 or (len(values)>10 and not any(values[9]) and len(values[10])==1), 'scope')
            values = values[1:9]
        job = t is not main[0]
        require(len(values[0]) == (5 if job else 4) and values[0][1:4]==['高位数','中位数','低位数'], 'scope')
        if job:
            require(len(values)>5 and values[0][-1]=='岗位描述', 'scope')
        else:
            require([r[0] for r in values[1:]] == ['高技能人才','技能人才','高级技师','技师','高级工','中级工','初级工'], 'scope')
        for r in values[1:]:
            require(len(r)==len(values[0]),'structure')
            group = 'job' if job else 'total' if r[0].endswith('人才') else 'grade'
            rows.append(dict(name=r[0], group=group, low=yuan(r[3]), median=yuan(r[2]), high=yuan(r[1])))
    return year, rows


def skills(data, body):
    page = Page(data)
    text = compact(page.body)
    require('上海市人力资源和社会保障局' in text and '企业薪酬调查' in text, 'scope')
    if page.tables and '市场工资价位' in text:
        return skill_columns(page, text)
    notice = re.search(r'企业薪酬调查数据显示,(20\d\d)年,上海市高技能人才年薪中位数达到(\d+(?:\.\d{1,2})?)万元', text)
    require(notice and '年薪包括基本工资' in text and '高位数为处于90%位置' in text, 'scope')
    prefix = '首席及特级技师、高级技师、技师、高级工年薪'
    def amounts(metric):
        s = match(prefix+metric+r'([0-9.万元、和]+)万元',text)
        a = [yuan(n,10000) for n in re.split(r'万元[、和]',s)]
        require(len(a)==4, 'count')
        return a
    rows = [dict(name='高技能人才', group='total', median=yuan(notice[2],10000))]
    for name, median, high in zip(['首席及特级技师','高级技师','技师','高级工'],
                                  amounts('中位数分别为'), amounts('高位数分别达到')):
        rows.append(dict(name=name, group='grade', median=median, high=high))
    return int(notice[1]), rows


def extract(data, supplement, body):
    reader = {'offers':offers, 'cities':cities, 'skills':skills}[supplement]
    year, rows = reader(data, body)
    names = set()
    for r in rows:
        name = r['name']
        require(re.fullmatch(r'[\u3400-\u9fff、]{2,60}',name), 'label')
        require(name not in names, 'repeated')
        names.add(name)
        points = [r[k] for k in ('low','q1','median','q3','high') if k in r]
        require(points==sorted(points), 'values')
    return dict(year=year, kind=supplement, rows=rows, sha256=hashlib.sha256(data).hexdigest())
