"""Read only the two occupation groups from Xining's official BIFF8 workbook."""
from __future__ import annotations

from decimal import Decimal
import hashlib
import io
import math
import re
import struct

from readers import Review, compact


def read_sheet(data):
    if not data.startswith(b'\xd0\xcf\x11\xe0') or len(data)>4_500_000:
        raise Review('format')
    try:
        import olefile
        import xlrd
    except ImportError as exc:
        raise Review('reader') from exc
    with olefile.OleFileIO(io.BytesIO(data)) as ole:
        # Cached formula results cannot serve as an independent source.
        if not ole.exists('Workbook') or ole.get_size('Workbook')>4_500_000:
            raise Review('format')
        stream = ole.openstream('Workbook').read()
        offset = 0
        while offset+4<=len(stream):
            tag,size = struct.unpack_from('<HH',stream,offset)
            if tag in (0x06,0x206,0x406,0x4bc,0x221):
                raise Review('formula')
            offset += 4+size
        if offset>len(stream):
            raise Review('structure')
    book = xlrd.open_workbook(file_contents=data,on_demand=True)
    try:
        sheet = book.sheet_by_index(0)
        if book.biff_version!=80 or not 50<sheet.nrows<=1100 or sheet.ncols!=8:
            raise Review('structure')
        return [sheet.row_values(i) for i in range(sheet.nrows)]
    finally:
        book.release_resources()


def annual(value):
    if type(value) not in (int,float) or not math.isfinite(value) or not .1<=value<=3000:
        raise Review('values')
    yuan = Decimal(str(value))*10000
    if yuan!=int(yuan):
        raise Review('unit')
    return int(yuan)


def split_rows(sheet,body):
    title = compact(str(sheet[0][0]))
    label = re.match(r'西宁市(20\d\d)年人力资源市场工资价位信息\(一\)\(按职业中类、小类企业从业人员工资价位统计\)$',title)
    if not label:
        raise Review('scope')
    text = compact(body)
    periods = re.findall(r'(20\d\d)年1月1日(?:至|—|-)(?:(20\d\d)年)?12月31日薪酬数据',text)
    if (len(periods)!=1 or (periods[0][1] and periods[0][0]!=periods[0][1]) or
            int(periods[0][0])+1!=int(label[1]) or label[0].split('(')[0] not in text):
        raise Review('year')
    if compact(str(sheet[1][0]))!='单位:万元/年':
        raise Review('unit')
    if (sheet[2][:3]!=['序号','职业类别','分位值'] or sheet[2][7]!='平均值'
            or sheet[3][2:7]!=[.1,.25,.5,.75,.9]):
        raise Review('structure')
    parts = {'中类':[], '小类':[]}
    seen = set()
    major = minor = 0
    for no,name,*values in sheet[4:]:
        if type(no) not in (int,float) or not math.isfinite(no):
            raise Review('sequence')
        if no==int(no):
            major += 1
            minor = 0
            if no!=major:
                raise Review('sequence')
        else:
            minor += 1
            # Spreadsheet numbers 3.1 and 3.10 are identical. Verify position before recording 3-10.
            if not major or no!=float(f'{major}.{minor}'):
                raise Review('sequence')
        group = '小类' if minor else '中类'
        if not isinstance(name,str):
            raise Review('label')
        name = compact(name)
        if not re.search(r'[\u3400-\u9fff]',name) or len(name)>84 or re.search(r'[<>\x00-\x1f]',name):
            raise Review('label')
        if (group,name) in seen:
            raise Review('repeated')
        seen.add((group,name))
        amounts = [annual(n) for n in values[:5]]
        if sorted(amounts)!=amounts:
            raise Review('values')
        parts[group].append([name,*amounts,f'{major}-{minor}' if minor else str(major),0])
    return int(periods[0][0]),parts


def extract(data,sections,body):
    year,groups = split_rows(read_sheet(data),body)
    proof = hashlib.sha256(data).hexdigest()
    tables = []
    for part in sections:
        rows = groups[part['level']]
        if len(rows)<part['minimum']:
            raise Review('count')
        tables.append(dict(key=part['key'],year=year,rows=rows,sha256=proof,level=part['level']))
    return dict(tables=tables,problems={})
