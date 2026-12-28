"""Append-only public salary archive. Run from the existing data workflow, or manually with --force."""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import yearbook
import backups
from readers import Page, Review, compact
from web import Fetcher, address, discovery, https_link, origins, public_file

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / 'site/data/pay-reports.json'
SOURCES = ROOT / 'pay/sources.json'
RETRY = {'network','access','http','timeout','reader','internal'}
DAY = dt.timedelta(days=1)


def load(path):
    return json.loads(path.read_text(encoding='utf-8'))


def parse(data, sections, body):
    return run_reader(data,dict(sections=sections,body=body[:6500]))


def parse_image(data, year, kind):
    return run_reader(data,dict(year=year,kind=kind))


def run_reader(data, request):
    header = json.dumps(request,ensure_ascii=True).encode()+b'\n'
    try:
        result = subprocess.run([sys.executable,'-B','-X','utf8',str(ROOT/'pay/documents.py')],
                                input=header+data,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,
                                check=True,timeout=32,env={k:v for k,v in os.environ.items()
                                if k.upper() in {'PATH','SYSTEMROOT','WINDIR','PYTHONPATH','LANG','TMP','TEMP','TMPDIR'}})
        payload = json.loads(result.stdout)
    except subprocess.TimeoutExpired as exc:
        raise Review('timeout') from exc
    except (OSError,subprocess.SubprocessError,ValueError) as exc:
        raise Review('structure') from exc
    if 'error' in payload:
        raise Review(payload['error'])
    return payload


def make_table(source, item, article, attachment='', published=None, manual=False):
    out = dict(source=source['id'],url=article,**item)
    if attachment and attachment!=article and public_file(attachment):
        out['attachment'] = attachment
    if published and int(published[:4])>=item['year']:
        out['published'] = published
    if manual:
        out['reviewed'] = True
    return out


def reports(config, url, fetch, today):
    hosts = origins(config)
    raw = fetch.get(url,hosts,18_000_000)
    pdf = raw.startswith(b'%PDF')
    page = None if pdf else Page(raw)
    if page and page.published and page.published>today.isoformat():
        raise Review('date')
    if page and config.get('article') and not re.search(config['article'],compact(page.title+' '+page.body[:500])):
        raise Review('scope')
    files = {}
    word97 = any(s.get('template') in ('nx-occupation','tj-pay') for s in config['tables'])
    if page:
        if config.get('id')=='xining':
            # The publisher embeds a literal, relative attachment name in hasFJ.
            # Do not run the surrounding script or follow arbitrary script links.
            refs = re.findall(rb"""\bvar\s+hasFJ\s*=\s*'<a href="(\./P[0-9]{12,23}\.xls)">[^'<>]{1,180}</a>'""",raw)
            if len(set(refs))!=1:
                raise Review('format')
            files[address(url,refs[0].decode('ascii'),hosts)] = 'XLS'
        # Read a literal PDF viewer path only. Never publish virtual attachment parameters.
        if config.get('viewer'):
            for ref in re.findall(rb"""(?:showVsbpdfIframe\(|<iframe[^>]{0,350}?\bsrc=)["'](/virtual_attach_file\.vsb\?afc=[a-zA-Z0-9_-]{5,700})["']""",raw,re.I)[:7]:
                files[address(url,ref.decode('ascii'),hosts)] = 'PDF'
        for title,ref in page.links:
            if not config.get('file') or not re.search(config['file'],compact(title),re.I):
                continue
            try:
                file = address(url,https_link(ref),hosts)
            except Review:
                continue
            if not (re.search(r'(?i)\.(?:pdf|docx|xlsx)(?:\?|$|&)|/download|downfile\.jsp',file)
                    or word97 and file.lower().endswith('.doc')):
                continue
            if file not in files:
                files[file] = compact(title)
    if len(files)>6:
        raise Review('ambiguous')
    if pdf or not files or any(len(t['rows'])>10 for t in page.tables):
        files[url] = ''
    tables, issues = [], []
    body = compact(page.body) if page else ''
    for file,title in files.items():
        try:
            content = raw if file==url else fetch.get(file,hosts,18_000_000)
            result = parse(content,config['tables'],body)
            for entry in result['tables']:
                if not 2000<=entry['year']<=today.year:
                    raise Review('year')
                tables.append(make_table(config,entry,url,file,page.published if page else None))
            for section in config['tables']:
                issue = result['problems'].get(section['key'])
                if issue and (issue!='format' or not result['tables'] or
                              re.search(section.get('requiredIf',r'(?!)'),title+body)):
                    issues.append(issue)
        except Review as exc:
            issues.append(str(exc))
    if not tables and not issues:
        issues.append('format')
    return tables,issues


def supplement_report(config, url, fetch, today):
    rule = config['supplement']
    kind = rule['kind']
    hosts = origins(config)
    raw = fetch.get(url, hosts, 4_500_000)
    page = Page(raw)
    if not re.search(rule['match'], compact(page.title)):
        raise Review('scope')
    if not page.published or page.published>today.isoformat():
        raise Review('date')
    file = url
    if kind in ('offers','cities'):
        title = '技能人才需求目录' if kind=='offers' else '吉林省人力资源市场工资指导价位'
        suffix = '.pdf' if kind=='offers' else '.docx'
        links = {address(url, https_link(href), hosts) for label,href in page.links
                 if title in compact(label) and href.lower().endswith(suffix)}
        if len(links)!=1:
            raise Review('ambiguous' if links else 'format')
        file = links.pop()
        if not public_file(file):
            raise Review('link')
        raw = fetch.get(file, hosts, 18_000_000)
    report = run_reader(raw, dict(supplement=kind, body=compact(page.body)[:10000]))
    if not 2000 <= report['year'] <= int(page.published[:4]):
        raise Review('year')
    return make_table(config, report, url, file, page.published)


def append_supplement(history, item):
    # Keep the original document and coordinates even if a duplicate appears on another listing.
    existing = next((t for t in history if t['year']==item['year']), None)
    if existing:
        if existing['kind']!=item['kind'] or existing['rows']!=item['rows']:
            raise Review('revision')
        return
    if history:
        nearest = min(history, key=lambda t:abs(t['year']-item['year']))
        if (nearest['kind']!=item['kind'] or any(t['url']==item['url'] for t in history)
                or not {r['name'] for r in nearest['rows']}.intersection(r['name'] for r in item['rows'])):
            raise Review('scope')
        if item['kind']!='skills' and len(item['rows'])*2 < len(nearest['rows']):
            raise Review('count')
    history.append(item)
    history.sort(key=lambda a:a['year'])


def signature(entry):
    return sorted(r[:6] for r in entry['rows'])


def additions(archive, fresh, config):
    """Never replace a year or splice two editions. Flag conflicting and implausibly short reports."""
    seen = {(t['key'],t['year']):t for t in archive}
    accepted, conflicts = {}, {}
    for table in fresh:
        pair = table['key'],table['year']
        old = seen.get(pair) or accepted.get(pair)
        if old:
            if old.get('edges')!=table.get('edges') or signature(old)!=signature(table):
                conflicts[pair] = 'revision'
            continue
        previous = [x for x in archive if x['key']==table['key']]
        if previous:
            last = max(previous,key=lambda x:x['year'])
            if last['level']!=table['level'] or last.get('edges')!=table.get('edges') or last['source']!=config['id']:
                conflicts[pair] = 'scope'
            elif len(table['rows'])*2<len(last['rows']) or not (
                    {r[0] for r in last['rows']} & {r[0] for r in table['rows']}):
                conflicts[pair] = 'count'
        accepted[pair] = table
    return [v for k,v in accepted.items() if k not in conflicts],list(conflicts.values())


def status(config, previous=None):
    return {**(previous or {}), **{k:config[k] for k in ('id','province','place','issuer')},
            'home':config['lists'][0], 'keys':[x['key'] for x in config['tables']],
            **({'references':config['references']} if config.get('references') else {})}


def update_source(config, previous, tables, fetch, today):
    record = status(config,previous)
    now = today.isoformat()
    discovered,errors,works = discovery(config,fetch)
    extra_routes,mirrors = backups.scan(config,previous,fetch,now)
    if config.get('alternates'):
        record['alternates'] = extra_routes
        record['routeVersion'] = config['routeVersion']
    extra = list(previous.get('supplements', []))
    archive = tables + extra
    rule = config.get('supplement')
    catalog = {t['url'] for t in archive}
    linked = {r['url'] for r in config.get('references',[]) if r.get('separate')}
    # A complete row of explicit "not reported" markers is machine-readable in the Ningxia layout.
    # Other omissions came from manual reconciliation and still require human review.
    automatic = {s['key'] for s in config['tables'] if s.get('template')=='nx-occupation'}
    skip = linked | set(config.get('skip',())) | {t['url'] for t in archive
            if t.get('reviewed') or (t.get('omitted') and t['key'] not in automatic)}
    queue = {item['url']:dict(item) for item in previous.get('pending',[]) if item['url'] not in skip}
    for url,label in discovered.items():
        if url not in catalog and url not in skip:
            queue.setdefault(url,dict(url=url,label=label,seen=now,issue='queued'))
    # Archival mirrors can supply missing years even while the primary is healthy.
    # Each report retains its own publisher and must pass the existing checks.
    compared = {link:expiry for link,expiry in previous.get('mirrorChecks',{}).items()
                if link in mirrors and now<expiry<=(today+DAY*35).isoformat()}
    for url,(label,route) in mirrors.items():
        if url not in catalog and url not in skip and url not in compared:
            queue.setdefault(url,dict(url=url,label=label,seen=now,issue='queued',alternate=route['url']))
    # Rotate the oldest candidates first, including notices no longer visible on page one.
    todo = sorted(queue,key=lambda link:(queue[link].get('checked',''),queue[link]['seen'],link))[:5]
    if previous.get('recheck','')<=now:
        choices = [t for t in archive if t['url'] in discovered and t['url'] not in skip and t['url'] not in queue]
        if choices:
            url = max(choices,key=lambda t:t['year'])['url']
            queue[url] = dict(url=url,label=discovered[url],seen=now,issue='queued')
            todo.append(url)
        if choices or (works and not errors):
            record['recheck'] = (today+DAY*35).isoformat()
    new = []
    for url in todo:
        item = queue[url]
        try:
            publisher = backups.article_config(config,item.get('alternate'))
            if not publisher:
                raise Review('link')
            address('',url,origins(publisher))
            if rule and not item.get('alternate') and re.search(rule['match'], compact(item['label'])):
                append_supplement(extra, supplement_report(config,url,fetch,today))
                del queue[url]
                continue
            fresh,problems = reports(publisher,url,fetch,today)
            valid,conflicts = additions(tables+new,fresh,config)
            problems = conflicts+problems
            new.extend(valid)
            if problems:
                raise Review(next((code for code in problems if code!='format'),problems[0]))
            if item.get('alternate') and fresh:
                compared[url] = (today+DAY*35).isoformat()
            del queue[url]
        except Review as exc:
            item.update(issue=str(exc),checked=now)
        except Exception:
            item.update(issue='internal',checked=now)
    if extra:
        record['supplements'] = extra
    if compared or 'mirrorChecks' in record:
        record['mirrorChecks'] = compared
    if works and not errors:
        record['success'] = now
    pending = sorted(queue.values(),key=lambda x:(x['seen'],x['url']))
    record.update(checked=now,errors=sorted(set(errors)),pending=pending,
                  state=('partial' if works else 'unavailable') if errors else ('review' if pending else 'ok'))
    soon = errors or any(x['issue'] in RETRY|{'queued'} for x in pending)
    record['next'] = (today+DAY*(1 if soon else 7)).isoformat()
    return record,new


def due(prev, today):
    return prev.get('next','')<=today.isoformat() or prev.get('checked','')>today.isoformat()


def source_due(config, prev, today):
    return due(prev,today) or bool(config.get('routeVersion') and prev.get('routeVersion')!=config['routeVersion'])


def collect(configs, baseline, fetch, today, force=False):
    existing = {s['id']:s for s in baseline['sources']}
    codes = {c['id'] for c in configs}
    if len(codes)!=len(configs) or len(existing)!=len(baseline['sources']) or set(existing)-codes:
        raise ValueError('A publisher cannot be dropped with its history')
    tables = baseline['tables'][:]
    def work(cfg):
        old = existing.get(cfg['id'],{})
        if not force and not source_due(cfg,old,today):
            return old,[]
        local = [t for t in tables if t['source']==cfg['id']]
        try:
            return update_source(cfg,old,local,fetch,today)
        except Exception:
            unchanged = status(cfg,old)
            unchanged.update(checked=today.isoformat(),next=(today+DAY).isoformat(),
                             errors=['internal'],state='unavailable',pending=old.get('pending',[]))
            return unchanged,[]
    # Distinct hosts may overlap. Fetcher still serializes requests per origin.
    with ThreadPoolExecutor(max_workers=10) as pool:
        updates = list(pool.map(work,configs))
    for record,extra in updates:
        tables.extend(extra)
    result = {**baseline,'sources':[x[0] for x in updates],'tables':sorted(tables,key=lambda t:(t['key'],t['year']))}
    if baseline.get('yearbook') and (force or due(baseline['yearbook'],today)):
        result['yearbook'] = yearbook.refresh(baseline['yearbook'],fetch,today,parse_image)
    return result


def encode(result):
    # One line per table or status for compact downloads and reviewable append-only diffs.
    def dump(value):
        return json.dumps(value,ensure_ascii=False,allow_nan=False,separators=(',',':'))
    fields = []
    for name,values in result.items():
        if name=='yearbook':
            meta = {k:v for k,v in values.items() if k!='editions'}
            val = dump(meta)[:-1]+',"editions":[\n'+',\n'.join(map(dump,values['editions']))+'\n]}'
        else:
            val = '[\n'+',\n'.join(map(dump,values))+'\n]' if name in ('sources','tables') else dump(values)
        fields.append(dump(name)+':'+val)
    return ('{\n'+',\n'.join(fields)+'\n}\n').encode('utf-8')


def save(result, path=CATALOG):
    raw = encode(result)
    if len(raw)>14_000_000:
        raise ValueError('archive size requires review')
    if path.exists() and path.read_bytes()==raw:
        return
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as dst:
        dst.write(raw)
    try:
        os.replace(dst.name,path)
    finally:
        Path(dst.name).unlink(missing_ok=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--due',action='store_true',help='Print no, yes (reports) or images (reports and yearbook)')
    ap.add_argument('--force',action='store_true',help='Check all listings now')
    ap.add_argument('--dry-run',action='store_true',help='Fetch and summarise without saving')
    ap.add_argument('--candidate',type=Path,help=argparse.SUPPRESS)
    args = ap.parse_args()
    today = dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).date()
    baseline = load(CATALOG)
    configs = load(SOURCES)
    records = {s['id']:s for s in baseline['sources']}
    books = baseline.get('yearbook')
    yearly = bool(books) and (args.force or due(books,today))
    need_images = yearly and books['editions'][-1]['year']+1<today.year
    needed = yearly or args.force or any(source_due(c,records.get(c['id'],{}),today) for c in configs)
    if args.due:
        print('images' if need_images else 'yes' if needed else 'no')
        return
    if not needed:
        print('Regional salary archive is up to date')
        return
    fetch = Fetcher()
    result = collect(configs,baseline,fetch,today,args.force)
    if fetch.diagnostics:
        print('HTTPS transport:',json.dumps(fetch.diagnostics,sort_keys=True))
    for item in result['sources']:
        if item['checked']==today.isoformat():
            routes = [r for r in item.get('alternates',[]) if r['checked']==today.isoformat()]
            info = ','.join(r['state']+('/'+r['issue'] if r.get('issue') else '') for r in routes)
            print(item['id'],item['state'],','.join(item['errors']),len(item['pending']),info)
    print('New regional wage tables:',len(result['tables'])-len(baseline['tables']))
    def extras(archive):
        return sum(len(s.get('supplements', [])) for s in archive['sources'])
    print('New separate reference tables:',extras(result)-extras(baseline))
    if yearly:
        b = result['yearbook']
        print('Yearbook:',b['editions'][-1]['year'],','.join(b['errors']) or 'ok')
    if not args.dry_run:
        save(result,args.candidate or CATALOG)


if __name__=='__main__':
    main()
