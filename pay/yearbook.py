"""The National Bureau of Statistics yearbook publishes two regional wage tables as JPEG.

Only accept previously checked layouts. Do not infer missing cells, an industry, or a place
from the size or order of numeric rows. See docs/PAY.md for the independent checks.
"""
from __future__ import annotations

import hashlib
import io
import json
import re
from pathlib import Path
from readers import Page, Review, compact
from web import address

DIRECTORY = 'https://www.stats.gov.cn/sj/ndsj/'
HOSTS = {'www.stats.gov.cn'}
KINDS = {'non':20,'private':19}
LAYOUT = Path(__file__).with_name('yearbook-layout.json')


def sha(value):
    return hashlib.sha256(value.encode()).hexdigest()


def bands(counts,minimum):
    result = []
    for index,n in enumerate(counts):
        if n<minimum:
            continue
        if result and result[-1][1]==index:
            result[-1] = result[-1][0],index+1
        else:
            result.append((index,index+1))
    return result


def glyph(pixels,x1,x2,y1,y2):
    """Fingerprint a label after removing empty columns and rows (spacing varies by edition)."""
    rows = [[int(pixels[x,y]<135) for x in range(x1,x2)] for y in range(y1,y2)]
    matrix = [r for r in rows if any(r)]
    columns = [bytes(c) for c in zip(*matrix) if any(c)]
    return hashlib.sha256(b'-'.join(columns)).hexdigest()[:12] if columns else ''


def coordinates(image,layout,year,kind):
    w,h = image.size
    p = image.load()
    pixels = image.tobytes()
    # Find the horizontal rules enclosing the industry labels, then the vertical separators.
    rules = bands((sum(c<105 for c in pixels[i*w:i*w+w]) for i in range(250)),w//2)
    if len(rules)<2 or not 42<=rules[-1][0]-rules[-2][1]<=100:
        raise Review('structure')
    top,bottom = rules[-2][1],rules[-1][0]
    columns = [x for x in range(w) if sum(p[x,y]<115 for y in range(bottom-41,bottom+1))>=38]
    if len(columns)!=KINDS[kind]:
        raise Review('structure')
    stride = columns[1]-columns[0]
    if (not 60<stride<150 or columns[-1]+stride>w or
            columns!=[columns[0]+i*stride for i in range(len(columns))]):
        raise Review('structure')
    head = ''.join(glyph(p,x+2,x+stride-2,top+2,bottom-1) for x in columns)
    if sha(head) not in layout['headers'][kind]:
        raise Review('level')
    rows = bands((sum(c<140 for c in pixels[y*w+92:(y+1)*w]) for y in range(h)),15)
    numeric = [i for i,j in rows if j-i==10 and i>bottom]
    if len(numeric)<32:
        raise Review('count')
    labels = bands((sum(p[x,y]<148 for x in range(columns[0]-1)) for y in range(h)),1)
    places = [a for a,b in labels if 11<=b-a<=15 and a>=numeric[0]-2]
    if len(places)!=31 or any(y+12>=h for y in places):
        raise Review('count')
    names = ''.join(glyph(p,0,columns[0]-3,y,y+12) for y in places)
    if sha(names)!=layout['areas']:
        raise Review('label')
    annual = [y for y in numeric if y<places[0]-5]
    if len(annual)<2 or glyph(p,25,32,annual[-1]-2,annual[-1]+14) not in layout['years'][str(year%10)]:
        raise Review('year')
    # A completely empty region still has its label. Avoid shifting the following regions.
    positions = []
    for y in places:
        close = [n for n in numeric if abs(n-y)<=3]
        if len(close)!=1:
            if close or any(p[x,i]<140 for x in range(columns[0]+3,w-1) for i in range(y-1,y+12)):
                raise Review('structure')
            positions.append(None)
        else:
            positions.append(close[0])
    if set(numeric)!=set(annual+positions)-{None}:
        raise Review('sequence')
    return annual[-2:]+positions,[x+stride for x in columns]


def number(p,x,y,digits):
    if y is None:
        return None
    if any(p[i,j]<140 for i in range(x-55,x-44) for j in range(y,y+10)):
        raise Review('values')
    value = ''
    for left in range(x-44,x-2,7):
        cell = [p[i,j] for j in range(y,y+10) for i in range(left,left+7)]
        scores = sorted((sum((a-b)**2 for a,b in zip(t,cell)),symbol) for symbol,t in digits.items())
        err,symbol = scores[0]
        # A substitute typeface or uncertain digit must fail the entire table.
        if err>10000 or err*20>scores[1][0]:
            raise Review('values')
        value += symbol
    if not value.strip():
        return None
    if not re.fullmatch(r' *[1-9][0-9]{4,5}',value):
        raise Review('values')
    return int(value)


def decode(data,year,kind):
    try:
        from PIL import Image
    except ImportError as exc:
        raise Review('reader') from exc
    layout = json.loads(LAYOUT.read_text(encoding='utf-8'))
    with Image.open(io.BytesIO(data),formats=['JPEG']) as im:
        if not (1450<=im.width<=2600 and 1300<=im.height<=2700 and im.mode=='RGB'):
            raise Review('structure')
        sheet = im.convert('L')
    ys,xs = coordinates(sheet,layout,year,kind)
    pixels = sheet.load()
    table = [[number(pixels,x,y,layout['digits']) for x in xs] for y in ys]
    if any(not all(line) for line in table[:2]) or sum(bool(line[0]) for line in table[2:])<30:
        raise Review('count')
    return dict(previous=table[0],rows=table[1:],sha256=hashlib.sha256(data).hexdigest())


def available(fetch,today):
    page = Page(fetch.get(DIRECTORY,HOSTS))
    years = set()
    for title,ref in page.links:
        m = re.fullmatch(r'(20\d\d)年',compact(title))
        if m and 2017<=int(m[1])<=today.year and ref in (
                '/sj/ndsj/'+m[1]+'/indexch.htm',DIRECTORY+m[1]+'/indexch.htm'):
            years.add(int(m[1])-1)
    if not years:
        raise Review('index')
    return years


def urls(fetch,year):
    base = DIRECTORY+str(year+1)+'/'
    page = Page(fetch.get(base+'left.htm',HOSTS))
    matches = {}
    for title,ref in page.links:
        s = compact(title)
        for kind,word in [('non','非私营'),('private','私营')]:
            if not s.endswith('按行业分城镇'+word+'单位就业人员平均工资'):
                continue
            if not re.fullmatch(r'html/[a-zA-Z0-9_-]{2,32}\.jpg',ref) or kind in matches:
                raise Review('structure')
            matches[kind] = address(base,ref,HOSTS)
    if set(matches)!=set(KINDS):
        raise Review('format')
    return matches


def one_year(fetch,year,parse,previous):
    links = urls(fetch,year)
    result = dict(year=year)
    for kind,link in links.items():
        data = fetch.get(link,HOSTS,3_000_000)
        sheet = parse(data,year,kind)
        # Check every overlapping national value. A methodological revision needs review.
        if previous and sheet.pop('previous')!=previous[kind]['rows'][0]:
            raise Review('revision')
        result[kind] = dict(url=link,**sheet)
    return result


def refresh(book,fetch,today,parse):
    """Write only complete pairs of yearbooks. Never overwrite a year or skip a gap."""
    import datetime as dt
    editions = book['editions'][:]
    record = dict(book,checked=today.isoformat(),editions=editions,errors=[],pending=[])
    last = editions[-1]['year']
    try:
        years = available(fetch,today)
        if last not in years:
            raise Review('index')
        record['success'] = record['checked']
        record['pending'] = list(range(last+1,max(years)+1))
        for year in record['pending'][:2]:
            if year not in years:
                raise Review('index')
            editions.append(one_year(fetch,year,parse,editions[-1]))
            record['pending'].remove(year)
    except Review as exc:
        record['errors'] = [str(exc)]
    except Exception:
        record['errors'] = ['internal']
    retry = any(x in ('http','network','access','reader','timeout','internal') for x in record['errors'])
    record['next'] = (today+dt.timedelta(days=1 if retry else 7)).isoformat()
    return record
