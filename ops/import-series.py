"""Rebuild the pinned public archive. Optional, never called by the daily fetch.

python ops/import-series.py --cache PATH [--download] [--output PATH]
See docs/MODEL-ARCHIVE.md for source, licensing and refresh instructions.
"""
import argparse
import gzip
import hashlib
import io
import json
import math
import re
import unicodedata
import urllib.request
from collections import defaultdict
from datetime import date
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LOCK = json.loads((ROOT / 'ops/series-lock.json').read_text('utf8'))
ARENA = 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset'
ROUTER = 'https://raw.githubusercontent.com/jvrck/openrouterlist'

# Keep series with different evaluation protocols separate, even on identical dates.
TRACKS = {
    '文本原榜': {
        'text': '文本综合', 'text:chinese': '中文对话', 'text:english': '英文对话',
        'text:coding': '编程', 'text:math': '数学', 'text:hard_prompts': '高难问题',
        'text:creative_writing': '创意写作', 'text:instruction_following': '指令遵循',
        'text:multi_turn': '多轮对话', 'text:longer_query': '长问题',
    },
    '文本 · 风格控制': {
        'text_style_control': '文本综合', 'text_style_control:chinese': '中文对话',
        'text_style_control:coding': '编程', 'text_style_control:math': '数学',
        'text_style_control:hard_prompts': '高难问题', 'text_style_control:creative_writing': '创意写作',
        'text_style_control:instruction_following': '指令遵循', 'text_style_control:multi_turn': '多轮对话',
    },
    '搜索与事实': {
        'text_factuality': '文本事实性', 'search': '搜索', 'search_style_control': '搜索 · 风格控制',
        'search_factuality': '搜索事实性',
    },
    '网页开发': {'webdev': '网页综合', 'webdev:webdev-html': 'HTML', 'webdev:webdev-react': 'React'},
    '视觉与文档': {
        'vision': '视觉综合', 'vision:chinese': '中文视觉', 'vision:ocr': '文字识别',
        'vision:diagram': '图表理解', 'vision_style_control': '视觉 · 风格控制',
        'document': '文档', 'document_style_control': '文档 · 风格控制',
    },
    '图像与视频': {
        'text_to_image': '文生图', 'image_edit': '图片编辑', 'image_edit:multi_image_edit': '多图编辑',
        'text_to_video': '文生视频', 'image_to_video': '图生视频', 'video_edit': '视频编辑',
    },
    '智能体': {
        'agent': '智能体综合', 'agent_capability': '能力指数', 'agent_steerability': '可引导性',
        'agent_praise_complaint': '用户反馈', 'agent_task_outcome': '任务结果指数',
        'agent_task_outcome_explicit': '显式任务结果', 'agent_tool_efficiency': '工具效率指数',
        'agent_tool_hallucination': '工具幻觉', 'agent_bash_reliability': '终端可靠性',
        'agent_bash_recovery_steps': '终端恢复步骤',
    },
}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def inputs():
    """Use the official, immutable source paths. Verify even preexisting cache entries."""
    for subset, sha in LOCK['arena']['files'].items():
        yield subset + '.parquet', f"{ARENA}/resolve/{LOCK['arena']['revision']}/{subset}/full-00000-of-00001.parquet", sha
    router = LOCK['router']
    yield 'or-prices.json', f"{ROUTER}/{router['revision']}/data/history/prices.json", router['prices']
    for rev, at, sha in router['samples']:
        yield f'price-{at[:10]}.json', f'{ROUTER}/{rev}/data/output.json', sha

    for rev, at, sha in LOCK['swe']:
        url = f'https://raw.githubusercontent.com/SWE-bench/swe-bench.github.io/{rev}/data/leaderboards.json'
        yield f'swe-{at[:10]}.json', url, sha


def verify(cache, download):
    cache.mkdir(exist_ok=True, parents=True)
    for name, url, sha in inputs():
        path = cache / name
        if download and not path.exists():
            with urllib.request.urlopen(url, timeout=100) as reply:
                raw = reply.read()
            if digest(raw) != sha:
                raise ValueError(f'{name}: upstream digest mismatch')
            path.write_bytes(raw)
        if digest(path.read_bytes()) != sha:
            raise ValueError(f'{name}: incorrect file for this release')


def clean(s):
    # Keep version numbers, dates, precision, thinking level and suffixes.
    s = unicodedata.normalize('NFKC', s).casefold()
    return re.sub(r'[\s_(),-]+', '-', s).strip('-')


def rounded(v, precision):
    if v is None or not math.isfinite(v):
        return None
    n = round(v, precision)
    return int(n) if n == int(n) else n


class Series:
    def __init__(self, key, group, name, unit, **meta):
        self.meta = dict(id=key, group=group, name=name, unit=unit, **meta)
        self.index = {}
        self.models = []
        self.days = []
        self.conflicts = 0
        self.events = []

    def register(self, key, name, org, day):
        if key not in self.index:
            self.index[key] = len(self.models)
            self.models.append([key, name, org, [[day, name]]])
        row = self.models[self.index[key]]
        if name != row[1]:
            row[3].append([day, name])
            row[1] = name
        return self.index[key]

    def add(self, day, entries, *proof):
        if date.fromisoformat(day).isoformat() != day or (self.days and day <= self.days[-1][0]):
            raise ValueError(f'Unexpected publication sequence: {day}')
        rows = []
        for key, versions in sorted(entries.items()):
            # If two different results collapse to one key, leave an explicit gap.
            if len(versions) != 1:
                self.conflicts += 1
                continue
            name, org, values = next(iter(versions))
            rows.append([self.register(key, name, org, day), *values])
        if rows:
            self.days.append([day, rows, *proof])

    def save(self, folder):
        key = self.meta['id']
        for row in self.models:
            if len(row[3]) < 2:
                row.pop()
        body = dict(schema=1, id=key, models=self.models, days=self.days)
        if self.events:
            body['events'] = self.events
        payload = json.dumps(body, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode()
        buf = io.BytesIO()
        with gzip.GzipFile(fileobj=buf, mode='wb', mtime=0, compresslevel=9) as out:
            out.write(payload)
        raw = buf.getvalue()
        meta = dict(**self.meta, start=self.days[0][0], end=self.days[-1][0], periods=len(self.days),
                    rows=sum(len(d[1]) for d in self.days), models=len(self.models), conflicts=self.conflicts,
                    bytes=len(raw), sha256=digest(payload))
        (folder / f"{key}-{meta['sha256'][:12]}.json.gz").write_bytes(raw)
        return meta


def arena_track(conn, cache, group, track, name, known=()):
    subset, _, category = track.partition(':')
    category = category or 'overall'
    path = str(cache / f'{subset}.parquet')
    cols = conn.read_parquet(path).columns
    if 'index_score' in cols:
        fields, unit = 'index_score,session_count,index_score_ci_lower,index_score_ci_upper', '指数'
    elif 'score' in cols:
        fields, unit = 'score,observation_count,score_ci_lower,score_ci_upper', 'IPS'
    else:
        fields, unit = 'rating,vote_count,rating_lower,rating_upper', 'Arena 分'
    query = f"""SELECT leaderboard_publish_date, model_name, organization, rank, {fields}
                FROM read_parquet(?) WHERE category = ?
                AND leaderboard_publish_date NOT IN (SELECT unnest(?::VARCHAR[])) ORDER BY 1, 2, 3"""
    key = track.replace(':', '-').replace('_', '-')
    board = Series(key, group, name, unit, source='arena', subset=subset, category=category)
    pending = defaultdict(set)
    previous = None
    precision = 5 if unit == 'IPS' else 2
    for day, label, org, rank, score, n, low, high in conn.execute(query, [path, category, sorted(known)]).fetchall():
        if day != previous and previous:
            board.add(previous, pending)
            pending.clear()
        previous = day
        if not rank or int(rank) != rank or rank < 1 or not math.isfinite(score):
            raise ValueError((track, day, label, rank, score))
        identity = f"{clean(org) or 'unknown'}/{clean(label)}"
        values = (int(rank), rounded(score, precision), rounded(n, 0),
                  rounded(low, precision), rounded(high, precision))
        pending[identity].add((label, org, values))
    if previous:
        board.add(previous, pending)
    return board


AA = {'intelligence_index': '智能指数', 'coding_index': '编程指数', 'agentic_index': '智能体指数'}
DESIGN = {'website': '网站', 'gamedev': '游戏开发', 'dataviz': '数据可视化',
          'uicomponent': '界面组件', '3d': '3D', 'svg': 'SVG', 'codecategories': '编程综合'}


def price(v):
    if v is None or v == '':
        return None
    amount = Decimal(str(v))
    if not amount.is_finite() or amount < 0:
        return None
    return rounded(float(amount * 1_000_000), 8)


def router_tracks(cache, samples=None):
    boards = {'prices': Series('prices', 'OpenRouter', '模型报价', '美元 / 百万 Token', source='router')}
    for key, label in AA.items():
        boards[key] = Series('aa-' + key.split('_')[0], 'Artificial Analysis', label, '分',
                             source='aa', field=key)
    for key, label in DESIGN.items():
        boards[key] = Series('design-' + key, 'DesignArena', label, 'Elo', source='design', field=key)

    for revision, at, _ in LOCK['router']['samples'] if samples is None else samples:
        day = at[:10]
        document = json.loads((cache / f'price-{day}.json').read_text('utf8'))
        pending = {key: defaultdict(set) for key in boards}
        for item in document['data']:
            route = item['id']
            name, org = item.get('name') or route, route.split('/')[0]
            pricing = item.get('pricing') or {}
            amounts = (price(pricing.get('prompt')), price(pricing.get('completion')))
            if amounts != (None, None):
                pending['prices'][route].add((name, org, amounts))
            fields = item.get('benchmarks') or {}
            for key in AA:
                value = (fields.get('artificial_analysis') or {}).get(key)
                if value is not None and math.isfinite(value):
                    pending[key][route].add((name, org, (None, value)))
            for row in fields.get('design_arena') or []:
                key, rank, value = row['category'], row.get('rank'), row.get('elo')
                if (row.get('arena') == 'models' and key in DESIGN and rank and rank > 0
                        and int(rank) == rank and value is not None and math.isfinite(value)):
                    pending[key][route].add((name, org, (rank, value)))
        for key, board in boards.items():
            board.add(day, pending[key], revision, at)

    if samples is not None:
        return boards.values()

    # Every first observation / revision in the ledger is retained. No intraday times
    # are available. Never forward-fill a change log into weekly observations.
    ledger = json.loads((cache / 'or-prices.json').read_text('utf8'))
    prices = boards['prices']
    for route, item in sorted(ledger['models'].items()):
        if route not in prices.index:
            prices.register(route, item.get('name') or route, route.split('/')[0], item['first_seen'])
        prices.events.append([prices.index[route], item['points']])
    prices.meta['changes'] = sum(len(rows) for _, rows in prices.events)
    prices.meta['asOf'] = ledger['as_of']
    return boards.values()


def swe_tracks(cache, samples=None):
    """Recompute standings within each archived split, preserving tied solve rates."""
    boards = {split: Series('swe-' + split.lower(), 'SWE-bench', split, '%', source='swe',
                            missing=0) for split in ('Verified', 'Lite', 'Test', 'Multimodal')}
    for sha, at, _ in LOCK['swe'] if samples is None else samples:
        day = at[:10]
        page = json.loads((cache / f'swe-{day}.json').read_text('utf8'))
        for split in page['leaderboards']:
            if split['name'] not in boards:
                continue
            board = boards[split['name']]
            pending = defaultdict(set)
            rows = [r for r in split['results'] if r.get('resolved') is not None]
            board.meta['missing'] += len(split['results']) - len(rows)
            rates = sorted([r['resolved'] for r in rows], reverse=True)
            for row in rows:
                rate = row['resolved']
                if not 0 <= rate <= 100:
                    raise ValueError((day, split['name'], rate))
                # The folder identifies a submitted system/run, not a bare model.
                key = row['folder']
                pending[key].add((row['name'], 'SWE-bench', (rates.index(rate) + 1, rate)))
            board.add(day, pending, sha, at)
    return boards.values()


def build(cache, output):
    import duckdb
    output.mkdir(parents=True, exist_ok=True)
    catalog = dict(schema=1, arena=LOCK['arena']['revision'], router=LOCK['router']['revision'], tracks=[])
    with duckdb.connect() as conn:
        for group, tracks in TRACKS.items():
            for track, name in tracks.items():
                board = arena_track(conn, cache, group, track, name)
                catalog['tracks'].append(board.save(output))
    for board in [*router_tracks(cache), *swe_tracks(cache)]:
        catalog['tracks'].append(board.save(output))
    (output / 'catalog.json').write_bytes((json.dumps(catalog, ensure_ascii=False, indent=2) + '\n').encode())
    print(len(catalog['tracks']), 'tracks,', sum(m['rows'] for m in catalog['tracks']), 'observations')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, required=True)
    parser.add_argument('--download', action='store_true', help='fetch missing pinned inputs')
    parser.add_argument('--output', type=Path, default=ROOT / 'site/series')
    args = parser.parse_args()
    verify(args.cache, args.download)
    build(args.cache, args.output)
