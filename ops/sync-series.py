"""Weekly reconciliation. Write candidate files only; Node validates before promotion."""
import argparse
import json
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from series_store import Store, base, day, require, revision

HUB = 'https://huggingface.co/api/datasets/lmarena-ai/leaderboard-dataset'
ROUTER = 'jvrck/openrouterlist'
SWE = 'SWE-bench/swe-bench.github.io'
PATHS = {'router': (ROUTER, 'data/output.json'), 'ledger': (ROUTER, 'data/history/prices.json'),
         'swe': (SWE, 'data/leaderboards.json')}
MIB = 1024 * 1024


def receive(url, limit=24 * MIB):
    req = urllib.request.Request(url, headers={'User-Agent': 'Infodiff-Archive/1.0 (+https://github.com/wuge1481/infodiff)'})
    for attempt in range(2):
        try:
            with urllib.request.urlopen(req, timeout=60) as res:
                require(res.status == 200 and res.url.startswith('https://'))
                raw = res.read(limit + 1)
                require(0 < len(raw) <= limit)
                return raw
        except (OSError, TimeoutError) as error:
            if attempt or isinstance(error, urllib.error.HTTPError) and 400 <= error.code < 500:
                raise
            time.sleep(1)


def utc(value):
    return datetime.strptime(value, '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc)


def monday(d):
    return d - timedelta(days=d.weekday())


def due(state, now):
    if not state.get('attempt'):
        return True
    if state.get('pending'):
        return now - utc(state['attempt']) >= timedelta(hours=1)
    return monday(now.date()) > utc(state['attempt']).date()


def commits(source, since, fetch=receive):
    repo, path = PATHS[source]
    options = dict(path=path, per_page=100, since=since + 'T00:00:00Z') if since else dict(path=path, per_page=1)
    for page in range(1, 51):
        params = urllib.parse.urlencode(dict(options, page=page))
        rows = json.loads(fetch(f'https://api.github.com/repos/{repo}/commits?{params}'))
        require(isinstance(rows, list) and (rows or page > 1 or since))
        for row in rows:
            sha = revision(row['sha'])
            options.setdefault('sha', sha)  # stable continuation if a new commit lands mid-scan
            stamp = row['commit']['committer']['date']
            utc(stamp)
            yield sha, stamp
        if len(rows) < options['per_page'] or not since:
            return
    raise ValueError('bounded history scan exhausted')


def periods(source, rows, today):
    # A moving partial week/day must never overwrite the last completed observation.
    weekly = source == 'router'
    first = base.LOCK['router']['samples'][-1] if weekly else base.LOCK['swe'][-1]
    by_period = {}
    for sha, at in rows:
        date = utc(at).date()
        key = monday(date) if weekly else date
        if key >= (monday(today) if weekly else today) or at[:10] <= first[1][:10]:
            continue
        if key not in by_period or at > by_period[key][1]:
            by_period[key] = sha, at
    return [by_period[k] for k in sorted(by_period)]


def fetch_record(source, rev, fetch):
    repo, path = PATHS[source]
    return fetch(f'https://raw.githubusercontent.com/{repo}/{revision(rev)}/{path}')


def git_history(store, source, state, today, cache, fetch):
    weekly = source == 'router'
    anchor = base.LOCK['router']['samples'][-1] if weekly else base.LOCK['swe'][-1]
    through = min(today, utc(state.get('through', anchor[1][:10]) + 'T00:00:00Z').date())
    # Overlap covers tardy commits. Failed scans never move this boundary forward.
    rows = list(commits(source, (through - timedelta(days=14)).isoformat(), fetch))
    if not rows:
        # An idle board still needs a retrievable file history. A missing repository
        # path or a truncated response must not silently advance the checkpoint.
        _, latest = next(commits(source, None, fetch))
        require(utc(latest).date() <= through)
    # Retry pinned failed records even if a later listing omits the commit.
    rows.extend((revision(sha), at) for sha, at in state.get('retry', []))
    selected = periods(source, rows, today)
    key = 'prices' if weekly else 'swe-verified'
    added, failed, retry = 0, [], []
    for sha, at in selected:
        stamp = at[:10]
        if stamp in store.dates(key):
            continue
        try:
            raw = fetch_record(source, sha, fetch)
            prefix = 'price' if weekly else 'swe'
            (cache / f'{prefix}-{stamp}.json').write_bytes(raw)
            parse = base.router_tracks if weekly else base.swe_tracks
            boards = list(parse(cache, [(sha, at, base.digest(raw))]))
            require(any(b.meta['id'] == key and b.days for b in boards))
            if not weekly:
                require(all(b.days for b in boards))
            added += store.ingest(boards, sha)
        except Exception:
            failed.append(stamp)
            retry.append([sha, at])
    state['retry'] = retry
    if not failed:
        bound = monday(today) if weekly else today
        state['through'] = (bound - timedelta(days=1)).isoformat()
    state['added'] = added
    return failed


def ledger(store, state, fetch):
    sha, _ = next(commits('ledger', None, fetch))
    if sha != state.get('revision'):
        doc = json.loads(fetch_record('ledger', sha, fetch))
        require(day(doc['as_of']) >= state.get('asOf', store.tracks['prices']['asOf']))
        added, corrections = store.ledger(doc, sha)
        state.update(revision=sha, asOf=doc['as_of'], added=added, corrections=corrections)
    return []


def engine(cache, install):
    # Only needed for changed parquet inputs. No installer or credentials in the normal reader.
    if install:
        folder = cache / 'lib'
        subprocess.run([sys.executable, '-I', '-m', 'pip', '--isolated', 'install', '--no-deps',
                        '--disable-pip-version-check', '--no-cache-dir', '--only-binary=:all:', '--require-hashes',
                        '--target', str(folder), '-r', str(HERE / 'series-requirements.txt')],
                       timeout=150, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        sys.path.insert(0, str(folder))
    import duckdb
    return duckdb.connect(config={'threads': '2', 'memory_limit': '1GB', 'autoinstall_known_extensions': 'false',
                                  'autoload_known_extensions': 'false'})


def arena(store, state, cache, fetch, install):
    rev = revision(json.loads(fetch(HUB))['sha'])
    files = json.loads(fetch(f'{HUB}/tree/{rev}?recursive=true&expand=false'))
    remote = {row['path']: row for row in files}
    current = state.setdefault('files', dict(base.LOCK['arena']['files']))
    failed, conn, no_engine = [], None, False
    try:
        for subset in base.LOCK['arena']['files']:
            try:
                path = subset + '/full-00000-of-00001.parquet'
                info = remote[path]
                digest = info['lfs']['oid']
                require(re.fullmatch('[0-9a-f]{64}', digest))
                if current.get(subset) == digest:
                    continue
                if no_engine:
                    failed.append(subset)
                    continue
                if conn is None:
                    try:
                        conn = engine(cache, install)
                    except Exception:
                        no_engine = True
                        raise
                require(0 < info['size'] <= 256 * MIB)
                raw = fetch(f'{base.ARENA}/resolve/{rev}/{path}', info['size'])
                require(len(raw) == info['size'] and base.digest(raw) == digest)
                (cache / (subset + '.parquet')).write_bytes(raw)
                boards = []
                for group, tracks in base.TRACKS.items():
                    for track, name in tracks.items():
                        if track.split(':')[0] != subset:
                            continue
                        key = track.replace(':', '-').replace('_', '-')
                        boards.append(base.arena_track(conn, cache, group, track, name, store.dates(key)))
                state['added'] += store.ingest(boards, rev)
                current[subset] = digest
            except Exception:
                failed.append(subset)
    finally:
        if conn is not None:
            conn.close()
    if not failed:
        state['revision'] = rev
    return failed


def run(site, output, now, fetch=receive, force=False, install=False):
    store = Store(site)
    updated = False
    sources = store.index['sources']
    with tempfile.TemporaryDirectory(prefix='infodiff-archive-') as folder:
        cache = Path(folder)
        for key in ('swe', 'router', 'ledger', 'arena'):
            state = sources.setdefault(key, {})
            if not force and not due(state, now):
                continue
            updated = True
            state.update(attempt=now.strftime('%Y-%m-%dT%H:%M:%SZ'), added=0)
            try:
                if key == 'arena':
                    failed = arena(store, state, cache, fetch, install)
                elif key == 'ledger':
                    failed = ledger(store, state, fetch)
                else:
                    failed = git_history(store, key, state, now.date(), cache, fetch)
            except Exception:
                failed = ['source']
            state['pending'] = failed
            if not failed:
                state['success'] = state['attempt']
            print('series', key, 'added', state['added'], 'pending', len(failed), flush=True)
    if updated:
        store.save(output)
    return store.index


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--site', type=Path, default=base.ROOT / 'site')
    parser.add_argument('--output', type=Path, required=True, help='empty staging directory outside site/')
    parser.add_argument('--force', action='store_true', help='check sources early, never overwrite an observation')
    parser.add_argument('--install', action='store_true', help='allow pinned Linux wheels in a temporary directory')
    args = parser.parse_args()
    require(not args.output.exists() or not list(args.output.iterdir()))
    require(args.site.resolve() not in [args.output.resolve(), *args.output.resolve().parents])
    run(args.site, args.output, datetime.now(timezone.utc), force=args.force, install=args.install)
