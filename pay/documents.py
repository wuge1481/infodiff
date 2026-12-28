"""Isolated parser for public statistical reports. Stdout is a private JSON response."""
from __future__ import annotations

import hashlib
import json
import os
import sys
from readers import Page, Review, choose_extract, choose_pdf, choose_table, compact, office_tables, read_pdf


def parse_document(data, sections, body='', seed=None):
    proof = hashlib.sha256(data).hexdigest()
    if seed and proof != seed['proof']:
        raise Review('changed')
    if sections and all(s.get('template')=='xining-pay' for s in sections):
        from xining import extract
        return extract(data,sections,body)
    if any(s.get('template')=='tj-pay' for s in sections) and not data.startswith(b'%PDF'):
        from tianjin import extract
        return extract(data,sections,body)
    if data.startswith((b'\xd0\xcf\x11\xe0',b'PK\x03\x04')):
        target = next((s for s in sections if s.get('template')=='nx-occupation'),None)
        if target:
            from ningxia import extract
            return dict(tables=[extract(data,target,body)],problems={})
    if data.startswith(b'%PDF'):
        reader, tables = choose_pdf, read_pdf(data)
    elif data.startswith(b'PK\x03\x04'):
        reader, tables = choose_table, office_tables(data)
    elif b'<' in data[:1024]:
        page = Page(data)
        reader, tables = choose_table, page.tables
        body = page.body
    else:
        raise Review('format')
    results, problems = [], {}
    for section in sections:
        key = section['key']
        if seed and seed.get('part',key)!=key:
            continue
        config = dict(section)
        omit = seed.get('omit') if seed else None
        if omit:
            config['omit'] = omit
        try:
            fixed = seed['year'] if seed else None
            if config.get('template')=='wz-occupations':
                from wenzhou import occupations
                year, rows = occupations(tables, config, compact(body), fixed, reader==choose_pdf)
            else:
                parse = choose_extract if reader==choose_pdf and section.get('extract') else reader
                year, rows = parse(tables, config, compact(body), fixed)
            entry = dict(key=key, year=year, rows=rows, sha256=proof, level=section['level'])
            if section.get('area'):
                entry['area'] = section['area']
            if omit:
                entry['omitted'] = [x[0] for x in omit]
            if section.get('quartile'):
                entry['edges'] = 'highLow'
            results.append(entry)
        except Review as exc:
            problems[key] = str(exc)
    return dict(tables=results, problems=problems)


def run():
    if os.name=='posix':
        import resource
        resource.setrlimit(resource.RLIMIT_AS,(650_000_000,650_000_000))
        resource.setrlimit(resource.RLIMIT_CPU,(24,25))
        resource.setrlimit(resource.RLIMIT_FSIZE,(0,0))
    try:
        request = json.loads(sys.stdin.buffer.readline(100_000))
        data = sys.stdin.buffer.read(18_000_001)
        if len(data)>18_000_000:
            raise Review('size')
        if 'kind' in request:
            from yearbook import decode
            out = decode(data, **request)
        elif 'supplement' in request:
            from supplement import extract
            out = extract(data, **request)
        else:
            out = parse_document(data, **request)
    except Review as exc:
        out = dict(error=str(exc))
    except Exception:
        out = dict(error='structure')
    print(json.dumps(out,ensure_ascii=True,separators=(',',':')))


if __name__=='__main__':
    run()
