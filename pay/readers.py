"""Read public wage tables without running scripts, opening external relationships or interpreting formulas."""
from __future__ import annotations

import datetime as dt
import io
import re
import unicodedata
import zipfile
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from html.parser import HTMLParser
from xml.etree import ElementTree as ET


def compact(value):
    return re.sub(r'[\s\u200b\ufeff]+', '', unicodedata.normalize('NFKC', str(value)))


def clean(s):
    return re.sub(r'\s+', ' ', s).strip()


class Review(ValueError):
    """Only the fixed error code is exposed in the public data."""


class Page(HTMLParser):
    def __init__(self, data):
        super().__init__(convert_charrefs=True)
        self.links, self.tables, self.text, self.meta, self.stack = [], [], [], {}, []
        self.anchor = self.skip = None
        try:
            self.feed(data.decode('utf-8-sig'))
        except UnicodeDecodeError:
            self.feed(data.decode('gb18030', 'replace'))
        self.close()
        self.body = clean(' '.join(self.text))
        self.title = clean(self.meta.get('articletitle') or self.meta.get('title') or
                           self.meta.get('og:title') or self.body[:120])[:180]
        visible = re.search(r'(?:发布日期|发布时间|录入时间|发文日期|日期)\s*[:：]\s*(20[\d年./月-]{6,11})',self.body[:800])
        visible = visible or re.search(r'(20\d\d-\d{1,2}-\d{1,2})\s+\d{1,2}:\d{2}(?=\D)',self.body[:500])
        self.published = date_in(visible[1]) if visible else None
        for key in ('pubdate','publishedtime','publishdate','date','article:published_time','publish_time'):
            self.published = self.published or date_in(self.meta.get(key,''))
            if self.published:
                break
        if not self.published:
            stamp = re.search(r'(?:发布日期|发布时间|成文日期)\s*[:：]?\s*(20[\d年./月-]{6,11})',self.body[:2500])
            self.published = date_in(stamp[1]) if stamp else None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if self.skip:
            return
        if tag in ('script','style','noscript','template'):
            self.skip = tag
        if tag == 'meta':
            self.meta[(a.get('name') or a.get('property') or '').lower()] = a.get('content') or ''
        if tag == 'a' and a.get('href'):
            self.anchor = (a['href'].strip(), a.get('title') or '', [])
            literal = re.fullmatch(r"""jumpToDetail\(['"](\./[0-9]{6}/t[0-9]{8}_[0-9]+\.html)['"]\);?""",
                                   a.get('onclick') or '')
            if literal and a.get('title'):
                self.links.append((clean(a['title'])[:240],literal[1]))
        if tag == 'li' and a.get('data-title') and a.get('data-url'):
            self.links.append((clean(a['data-title'])[:240],a['data-url'].strip()))
        if tag == 'table':
            if len(self.stack) >= 15:
                raise Review('structure')
            self.stack.append(dict(pre=compact(' '.join(self.text[-220:]))[-560:],rows=[]))
        elif tag == 'tr' and self.stack:
            self.stack[-1]['rows'].append([])
        elif tag in ('th','td') and self.stack and self.stack[-1]['rows']:
            self.stack[-1]['rows'][-1].append('')

    def handle_endtag(self, tag):
        if self.skip:
            if self.skip == tag:
                self.skip = None
            return
        if tag == 'table' and self.stack:
            table = self.stack.pop()
            if table['rows']:
                self.tables.append(table)
        if tag == 'a' and self.anchor:
            url,title,parts = self.anchor
            self.links.append((clean(title or ' '.join(parts))[:240],url))
            self.anchor = None

    def handle_data(self, value):
        if self.skip or not value.strip():
            return
        value = value.strip()
        if self.lasttag == 'title':
            self.meta.setdefault('title',value)
        if self.anchor:
            self.anchor[2].append(value)
        self.text.append(value)
        if self.stack:
            rows = self.stack[-1]['rows']
            if rows and rows[-1]:
                rows[-1][-1] += value


def date_in(text):
    for m in re.finditer(r'(?<!\d)(20\d\d)[年./-](\d{1,2})[月./-](\d{1,2})(?!\d)',text):
        try:
            return dt.date(*map(int,m.groups())).isoformat()
        except ValueError:
            pass


def safe_xml(doc):
    if re.search(rb'<!\s*(ENTITY|DOCTYPE)', doc, re.I):
        raise Review('structure')
    return ET.fromstring(doc)


def office_tables(data):
    """Read only literal cell values. Ignore merged headers and do not follow external references."""
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        files = archive.infolist()
        if len(files)>2000 or sum(x.file_size for x in files)>50_000_000:
            raise Review('size')
        paths = set(archive.namelist())
        if 'word/document.xml' in paths:
            root = safe_xml(archive.read('word/document.xml'))
            w = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
            def flat(el):
                return ''.join(t.text or '' for t in el.iter(w+'t'))
            before, tables = '', []
            for el in root.find(w+'body'):
                if el.tag == w+'tbl':
                    rows = [[flat(cell) for cell in row.findall(w+'tc')] for row in el.findall(w+'tr')]
                    tables.append(dict(pre=before[-650:],rows=rows))
                    before = ''
                elif el.tag == w+'p':
                    before += compact(flat(el))
            return tables
        if 'xl/workbook.xml' not in paths:
            raise Review('format')
        words = []
        if 'xl/sharedStrings.xml' in paths:
            root = safe_xml(archive.read('xl/sharedStrings.xml'))
            words = [''.join(t.text or '' for t in x.findall('.//{*}t')) for x in root.findall('{*}si')]
        out = []
        for file in sorted(paths):
            if not re.fullmatch(r'xl/worksheets/sheet\d+\.xml', file):
                continue
            sheet = safe_xml(archive.read(file))
            rows = []
            for row in sheet.findall('.//{*}sheetData/{*}row'):
                cells = []
                for c in row.findall('{*}c'):
                    if c.find('{*}f') is not None:
                        raise Review('formula')
                    value = c.findtext('{*}v','') or ''
                    if c.get('t') == 's':
                        value = words[int(value)]
                    elif c.get('t') == 'inlineStr':
                        value = ''.join(t.text or '' for t in c.findall('.//{*}t'))
                    if value:
                        cells.append(value)
                if cells:
                    rows.append(cells)
            out.append(dict(pre='',rows=rows))
        return out


def annual(values, factor):
    try:
        if len(values)!=5 or not all(re.fullmatch(r'\d{1,8}(?:\.\d{1,16})?',x) for x in values):
            raise Review('values')
        nums = [Decimal(x)*factor for x in values]
        if nums != sorted(nums) or nums[0]<1000 or nums[-1]>30_000_000:
            raise Review('values')
        return [int(n.quantize(Decimal('1'),rounding=ROUND_HALF_UP)) for n in nums]
    except InvalidOperation as exc:
        raise Review('values') from exc


def role(value):
    s = compact(value).strip('*★※✱')
    s = re.sub(r'(?<=[\u3400-\u9fff])(?:S/L|L/S|[SL]{1,2})$','',s)
    if not 2<=len(s)<=84 or not re.search(r'[\u3400-\u9fff]',s) or re.search(r'[<>{}\x00-\x1f]|https?:|^[-=+@]',s):
        raise Review('label')
    return s


def read_values(cells, factor, seq, page=0):
    cells = [compact(c) for c in cells if compact(c)]
    if len(cells) not in (6,7):
        raise Review('structure')
    if len(cells)==7 and not re.fullmatch(r'[0-9-]{1,16}',cells[0]):
        raise Review('structure')
    return [role(cells[-6]), *annual(cells[-5:],factor), cells[0] if len(cells)==7 else str(seq),page]


def check_rows(rows, config):
    if not config.get('minimum',8)<=len(rows)<=2500:
        raise Review('count')
    if config.get('ordered'):
        omitted = {x[0] for x in config.get('omit',[])}
        expected = [str(i) for i in range(1,len(rows)+1+len(omitted)) if str(i) not in omitted]
        if [r[-2] for r in rows] != expected:
            raise Review('sequence')
    if config.get('detailOnly'):
        allowed = occupation_names()
        rows = [r for r in rows if r[0] in allowed]
        if len(rows)<config['minimum']:
            raise Review('count')
    if config.get('middleOnly'):
        # Mixed reports include parents, subgroups and individual jobs in a single list.
        # Check the complete sequence first, then take exact intermediate names only.
        import json
        from pathlib import Path
        official = json.loads(Path(__file__).with_name('middle.json').read_text(encoding='utf-8'))
        allowed = set(official['names'])
        rows = [r for r in rows if r[0] in allowed]
        if len(rows)<config['minimum']:
            raise Review('count')
    names = [r[0] for r in rows]
    if len(set(names))!=len(names):
        raise Review('repeated')
    if config.get('level') == '中类' and not any(n in names for n in ('工程技术人员','卫生专业技术人员','经济和金融专业人员')):
        raise Review('level')
    return rows


def year_of(caption, whole, config, fixed=None):
    # A notice may be published in year n+1 or n+2. Never subtract a year from a URL.
    cap = compact(caption)
    stated = re.findall(r'(?:价位(?:信息)?|从业人员工资|工资水平|工资指导价位)[:(]?((?:19|20)\d\d)(?:年度?|[)])',cap)
    survey = re.findall(r'(?:调查数据的时间跨度为|调查的时间为|调查时期(?:指标)?为|调查的时期指标为|调查|调查期间为|数据基于|调查时点为|反映的是|本次调查是以)(20\d\d)年(?:1月1日|度?企业职工工资|度?工资收入|度?企业中)',whole)
    if fixed:
        if stated and int(stated[-1])!=fixed:
            raise Review('year')
        return fixed
    values = {int(x) for x in (stated[-1:]+survey)}
    if not values and config.get('pattern'):
        values.update(int(x) for x in re.findall(config['pattern'],whole))
    if len(values)!=1:
        raise Review('year')
    return next(iter(values))


def multiplier(caption, config):
    if config.get('annualWan') and re.search(r'工资价位\(20\d\d年?\)单位:万元(?:序号|分位值)',caption):
        return 10000
    if '单位:' in caption:
        caption = '单位:'+caption.rsplit('单位:',1)[-1]
    parts = re.findall(r'(万元|元)(?:/年|每年)',caption)
    if not parts and config.get('yuan') and re.search(r'单位:元(?:序号|职业|$)',caption):
        parts = ['元']
    if len(set(parts))!=1:
        raise Review('unit')
    return 10000 if parts[0]=='万元' else 1


def choose_table(tables, config, body='', fixed=None):
    picks = []
    if config.get('continuations'):
        # Some DOCX files split a single table at a print-page boundary.
        joined = []
        for table in tables:
            part = table['rows']
            if joined and part and part[0] and compact(part[0][0]).isdigit() and not table.get('pre'):
                joined[-1]['rows'].extend(part)
            else:
                joined.append(dict(table,rows=part[:]))
        tables = joined
    for t in tables:
        rows = t['rows']
        if len(rows)<config.get('minimum',8):
            continue
        for j,r in enumerate(rows[:8]):
            head = compact(''.join(r))
            reverse = config.get('descending') and head=='序号职位90%分位数75%分位数50%分位数25%分位数10%分位数'
            defined = config.get('definedBands') and head in (
                '序号职业低位数下四分位数中位数上四分位数高位数','序号职业(工种)低位数下四分位数中位数上四分位数高位数')
            if defined:
                if not all(b+'为'+str(k)+'%位置' in body for b,k in
                           zip(['低位数','下四分位数','中位数','上四分位数','高位数'],(10,25,50,75,90))):
                    raise Review('format')
            if not (reverse or defined) and head not in ('10%25%50%75%90%','10分位25分位50分位75分位90分位',
                            '序号职业中类10分位25分位50分位75分位90分位',
                            '0.10.250.50.750.9','10%分位25%分位50%分位75%分位90%分位') and not (
                    config.get('quartile') and head=='职业细类工资低位数工资下四分位数工资中位数工资上四分位数工资高位数'):
                continue
            top = compact(''.join(''.join(r) for r in rows[:j+1]))
            pre = compact(t.get('pre',''))
            cap = pre[-94:]+top
            if config['level']=='数字职业' and ('中类' in top or '小类' in top):
                continue
            if config['level']!='数字职业' and '数字职业' in top:
                continue
            if not re.search(config['match'],cap) or not re.search('职业|职位|工种',top):
                continue
            if re.search('岗位等级|学历|工龄|行业门类|分规模',top):
                continue
            if config.get('exclude') and re.search(config['exclude'],cap):
                continue
            factor = multiplier(cap[-132:],config)
            year = year_of(cap,body+pre+top,config,fixed)
            values = []
            for index,row in enumerate(rows[j+1:],1):
                cells = list(filter(None,map(compact,row)))
                if not cells:
                    continue
                if config.get('categories') and len(cells)==1 and re.match(r'^[一二三四五六七八九十]+、',cells[0]):
                    continue
                if len(cells)==1 and re.match(r'^(?:注[:1-9]|说明|[*※]|附注)',cells[0]):
                    continue
                if values and config.get('stop') and re.match(config['stop'],cells[0]):
                    break
                if reverse:
                    cells[-5:] = cells[-5:][::-1]
                rr = read_values(cells,factor,index)
                if config.get('footnotes'):
                    rr[0] = re.sub(r'(?<=[\u3400-\u9fff])(?:\d|\[\d\])$','',rr[0])
                values.append(rr)
            picks.append((year,check_rows(values,config)))
            break
    if not picks:
        raise Review('format')
    if any(p!=picks[0] for p in picks):
        raise Review('ambiguous')
    return picks[0]


def read_pdf(data):
    # Called by the bounded document process, never open hyperlinks or parse embedded files.
    try:
        from pypdf import PdfReader
    except ImportError as exc:
        raise Review('reader') from exc
    import logging
    logging.getLogger('pypdf').setLevel(logging.ERROR)
    reader = PdfReader(io.BytesIO(data))
    if reader.is_encrypted or len(reader.pages)>250:
        raise Review('format')
    return [p.extract_text(extraction_mode='layout',layout_mode_scale_weight=2.0) for p in reader.pages]


def choose_pdf(pages, config, body='', fixed=None):
    # Only accept a contiguous run of the same five percentiles in the specified occupation section.
    whole = compact(''.join(pages[:12]))
    start, year, factor = None,None,None
    for i,page in enumerate(pages):
        lead = compact(page)[:330]
        marker = '10%25%50%75%90%'
        if config.get('quartile') and '低位数下四分位数中位数上四分位数高位数' in lead:
            marker = '低位数下四分位数中位数上四分位数高位数'
        if config.get('definedBands') and '低位数下四分位数中位数上四分位数高位数' in lead:
            definitions = re.sub(r'—\d{1,3}—','',whole)
            bands = ['低位数','下四分位数','中位数','上四分位数','高位数']
            if not all(b+'是指排在'+str(k)+'%' in definitions for b,k in zip(bands,(10,25,50,75,90))):
                raise Review('format')
            marker = ''.join(bands)
        if config.get('quartile') and not marker.startswith('低位数'):
            continue
        if not re.search(config['match'],lead) or marker not in lead:
            continue
        fragment = lead.split(marker)[0]
        year = year_of(fragment,whole+body,config,fixed)
        factor = multiplier(fragment,config)
        start = i
        break
    if start is None:
        raise Review('format')
    rows = []
    average = config.get('meanAfter') and '10%25%50%75%90%平均值' in compact(pages[start])[:350]
    for index,page in enumerate(pages[start:],start+1):
        lines = [s for s in page.splitlines() if s.strip()]
        for pos,line in enumerate(lines):
            line = unicodedata.normalize('NFKC',line).strip()
            if not line:
                continue
            # A continuation can spill onto the next page after the repeated heading.
            if (config.get('middleOnly') and rows and pos<4 and rows[-1][-1]==index-1
                    and re.fullmatch(r'[\u3400-\u9fff、]{0,10}人员',compact(line))
                    and not rows[-1][0].endswith(('人员','负责人'))):
                rows[-1][0] = role(rows[-1][0]+line)
                continue
            if rows and re.search(config.get('stop',r'不同岗位等级|分岗位等级|分数字职业|分行业门类|分职业细类|附注:|分岗位层级'),compact(line)):
                return year,check_rows(rows,config)
            if re.search('(?:序号|分位值|10%|单位:|^注:)',compact(line)):
                continue
            parts = line.split()
            if config.get('groupedYuan') and len(parts)>=6:
                for at in range(-5,0):
                    token = parts[at]
                    if re.fullmatch(r'[0-9,.]+',token) and ',' in token:
                        if factor!=1 or not re.fullmatch(r'[1-9][0-9]{0,2}(?:,[0-9]{3})+(?:\.[0-9]+)?',token):
                            raise Review('values')
                        parts[at] = token.replace(',','')
            if len(parts)<6 or not all(re.fullmatch(r'\d+(?:\.\d+)?',v) for v in parts[-5:]):
                if sum(bool(re.fullmatch(r'\d+(?:\.\d+)?',v)) for v in parts)>=4:
                    raise Review('values')
                continue
            if average:
                if len(parts)<8 or not re.fullmatch(r'\d+(?:\.\d+)?',parts[-6]):
                    raise Review('structure')
                parts = parts[:-1]
            if re.fullmatch(r'\d+(?:\.\d+)?',parts[-6]):
                raise Review('structure')
            n = int(parts[0].isdigit())
            label = ''.join(parts[n:-5])
            if '(' in label and ')' not in label and pos+1<len(lines):
                tail = compact(lines[pos+1])
                if re.fullmatch(r'[\u3400-\u9fff、]{1,12}\)',tail):
                    label += tail
            if len(label)>=8 and pos+1<len(lines):
                tail = re.fullmatch(r'(\d{1,4})?([\u3400-\u9fff、]{0,12}员|会组织、企事业单位负责人)',compact(lines[pos+1]))
                if tail:
                    if tail[1] and int(tail[1])!=len(rows)+1+sum(int(x[0])<=len(rows)+1 for x in config.get('omit',[])):
                        raise Review('sequence')
                    label += tail[2]
            if config.get('footnotes'):
                label = re.sub(r'(?<=[\u3400-\u9fff])(?:\d|\[\d\])$','',label)
            cells = parts[:n]+[label]+parts[-5:]
            if fixed and cells in config.get('omit',[]):
                continue
            rows.append(read_values(cells,factor,len(rows)+1,index))
    return year,check_rows(rows,config)


def occupation_names():
    """Use the existing 709 reviewed detailed names only as a whitelist, never as observations."""
    import json
    from pathlib import Path
    data = (Path(__file__).resolve().parents[1]/'site/work-data.js').read_text(encoding='utf-8')
    block = data.split('gd: [',1)[1].split('\n]',1)[0]
    rows = [json.loads(line.strip().rstrip(',')) for line in block.splitlines() if line.strip()]
    names = {role(r[1]) for r in rows}
    if len(names)!=709 or len(rows)!=709:
        raise Review('dictionary')
    return names


def choose_extract(pages, config, body='', fixed=None):
    # City reports interleave major, intermediate and detailed groups. Read only exact matches in
    # the all-industry occupation section. The website identifies this as a subset, not a census.
    names = occupation_names()
    whole = compact(''.join(pages[:12]))
    year = year_of('',whole,config,fixed)
    entries, start, ended, head, factor = [], False, False, '', None
    for page_number,text in enumerate(pages,1):
        lines = [s for s in text.splitlines() if s.strip()]
        for pos,raw in enumerate(lines):
            line = compact(raw)
            if not start:
                if re.fullmatch(config['match'],line):
                    start = True
                continue
            if re.match(config['stop'],line):
                ended = True
                break
            if factor is None:
                head += line
                if len(head)>280:
                    raise Review('structure')
                if '10%25%50%75%90%' in line:
                    factor = multiplier(head,config)
                continue
            bits = raw.split()
            if len(bits)<7 or not bits[0].isdigit():
                continue
            name = re.sub(r'(?:[SL](?:/[SL])?\d*)?$','',compact(''.join(bits[1:-5])))
            if name not in names and pos+1<len(lines) and not re.match(r'\d',compact(lines[pos+1])):
                name += compact(lines[pos+1])
            if name not in names:
                continue
            cells = [bits[0],name,*bits[-5:]]
            if fixed and cells in config.get('omit',[]):
                continue
            entries.append(read_values(cells,factor,len(entries)+1,page_number))
        if ended:
            break
    if not ended or not factor:
        raise Review('format')
    unique = {}
    for row in entries:
        if row[0] in unique and unique[row[0]][1:6]!=row[1:6]:
            raise Review('ambiguous')
        unique[row[0]] = row
    return year,check_rows(list(unique.values()),config)
