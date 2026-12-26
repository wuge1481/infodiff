"""Offline end-to-end fixtures for the weekly importer; no network or DuckDB required."""
import contextlib
import io
import json
import runpy
import shutil
import sys
from collections import Counter
from pathlib import Path

here = Path(__file__).resolve().parents[1]
sync = runpy.run_path(str(here / 'ops/sync-series.py'))
root = Path(sys.argv[1])
site = root / 'site'
cache = site / 'data'
cache.mkdir(parents=True)
shutil.copytree(here / 'site/series', site / 'series')
api = sync['HUB']
run = sync['run']
utc = sync['utc']
base = sync['base']
files = base.LOCK['arena']['files']
calls = Counter()
fail = True
revs = {str(i) * 40: stamp for i, stamp in enumerate((
    '2027-01-01T07:00:00Z', '2027-01-03T03:00:00Z', '2027-01-10T04:00:00Z',
    '2027-01-17T08:00:00Z', '2027-01-18T07:00:00Z', '2027-01-02T00:00:00Z',
    '2027-01-02T03:00:00Z', '2027-01-09T03:00:00Z', '2027-01-17T10:00:00Z'))}


def packet(value):
    return json.dumps(value).encode()


def mock(url, limit=None):
    calls[url] += 1
    if url == api:
        return packet(dict(sha='a'*40))
    if url.startswith(api + '/tree/'):
        return packet([dict(path=s + '/full-00000-of-00001.parquet', lfs=dict(oid=sha))
                       for s, sha in files.items() if not (s == 'text' and fail)])
    if url.startswith('https://api.github.com/'):
        ids = '765' if '/SWE-bench/' in url else '8' if 'prices.json' in url else '43210' if fail else '4310'
        return packet([dict(sha=i*40, commit=dict(committer=dict(date=revs[i*40]))) for i in ids])
    assert url.startswith('https://raw.githubusercontent.com/')
    rev = url.split('/data/')[0].split('/')[-1]
    if rev[0] == '2' and fail:
        raise TimeoutError()
    if 'prices.json' in url:
        return packet(dict(as_of='2027-01-17', model_count=1, models={
            'fixture/week': dict(name='同日多次', points=[['2027-01-02', 0, None],
                ['2027-01-02', 1, 2], ['2027-01-02', 0, None]])}))
    if '/SWE-bench/' in url:
        return packet(dict(leaderboards=[dict(name=n, results=[
            dict(folder='run', name='tool', resolved=75), dict(folder='tie', name='tool-2', resolved=75)])
            for n in ('Verified', 'Lite', 'Test', 'Multimodal')]))
    return packet(dict(data=[dict(id='fixture/week', name='标签 '+rev[0], pricing=dict(prompt='0', completion='0.000004'),
        benchmarks=dict(artificial_analysis=dict(intelligence_index=42),
                        design_arena=[dict(arena='models', category='website', rank=1, elo=1300)]))]))


def attempt(name, at, force=False):
    with contextlib.redirect_stdout(io.StringIO()):
        return run(site, root / name, utc(at), mock, force)['sources']


def stage(name):
    for path in (root / name).iterdir():
        shutil.copyfile(path, cache / path.name)


def volume(key):
    return json.loads((cache / f'series-{key}-2027.json').read_bytes())


first = attempt('first', '2027-01-18T08:00:00Z')
assert first['arena']['pending'] == ['text']
assert first['router']['pending'] == ['2027-01-10']
assert not first['swe']['pending'] and first['swe']['added'] == 8
assert first['ledger']['added'] == 3
stage('first')
assert [d[0] for d in volume('prices')['days']] == ['2027-01-03', '2027-01-17']
assert [d[2][0] for d in volume('swe-verified')['days']] == ['6', '7']
earlier = dict(calls)
attempt('too-early', '2027-01-18T08:59:59Z')
assert earlier == calls and not (root / 'too-early').exists()
fail = False
restored = attempt('next', '2027-01-18T09:00:00Z')
assert all(not s['pending'] for s in restored.values())
assert restored['swe'] == first['swe'] and restored['ledger'] == first['ledger']
stage('next')
book = volume('prices')
assert [d[0] for d in book['days']] == ['2027-01-03', '2027-01-10', '2027-01-17']
assert len(book['events']) == 3 and book['events'][0] == book['events'][2]
assert all(row[1][0][1:] == [0, 4] for row in book['days'])
assert len(volume('aa-intelligence')['days']) == len(volume('design-website')['days']) == 3
assert sum(n for k, n in calls.items() if k.endswith('/output.json')) == 4
earlier = dict(calls)
attempt('same', '2027-01-24T23:59:59Z')
assert earlier == calls and not (root / 'same').exists()
attempt('same-forced', '2027-01-24T23:59:59Z', True)
assert [p.name for p in (root / 'same-forced').iterdir()] == ['series-updates.json']
attempt('monday', '2027-01-25T00:01:00Z')
stage('monday')
assert volume('prices')['days'][-1][0] == '2027-01-18'
assert len(volume('prices')['events']) == 3

# Two pages of metadata without a matching time boundary must be exhausted before closing the scan.
def paged(url):
    assert 'since=2026-12-20T00' in url
    if '&page=2' in url:
        assert 'sha=' + '2'*40 in url
        n = 1
    else:
        n = 100
    return packet([dict(sha='2'*40, commit=dict(committer=dict(date=revs['2'*40])))]*n)


assert len(list(sync['commits']('router', '2026-12-20', paged))) == 101
print('PASS')
