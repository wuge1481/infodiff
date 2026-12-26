"""Append-only annual supplements to the immutable v32 archive."""
import gzip
import json
import math
import re
from collections import defaultdict
from datetime import date
from importlib import import_module

base = import_module('import-series')
INDEX = 'series-updates.json'


def encode(doc):
    return (json.dumps(doc, ensure_ascii=False, separators=(',', ':'), allow_nan=False) + '\n').encode()


def require(value):
    if not value:
        raise ValueError('invalid archive input')


def day(value):
    require(date.fromisoformat(value).isoformat() == value and value.startswith('20'))
    return value


def revision(value):
    require(re.fullmatch('[a-f0-9]{40}', value))
    return value


def label(value):
    require(isinstance(value, str) and len(value) <= 1024 and not re.search(r'[\x00-\x1f]', value))
    return value


def filename(key, year):
    require(re.fullmatch('[a-z][a-z0-9-]{0,79}', key) and re.fullmatch('20[0-9]{2}', year))
    return f'series-{key}-{year}.json'


class Store:
    def __init__(self, site):
        self.site = site
        raw = (site / 'series/catalog.json').read_bytes()
        self.tracks = {m['id']: m for m in json.loads(raw)['tracks']}
        self.parts = {}
        self.changed = set()
        self.indexes = {}
        self.known = {}
        path = site / 'data' / INDEX
        self.index = json.loads(path.read_bytes()) if path.exists() else dict(
            schema=1, baseline=base.digest(raw), sources={}, tracks={})
        require(self.index['schema'] == 1 and self.index['baseline'] == base.digest(raw))

    def original(self, key):
        meta = self.tracks[key]
        path = self.site / 'series' / (key + '-' + meta['sha256'][:12] + '.json.gz')
        raw = gzip.decompress(path.read_bytes())
        require(base.digest(raw) == meta['sha256'])
        return json.loads(raw)

    def part(self, key, year):
        if (key, year) not in self.parts:
            name = filename(key, year)
            path = self.site / 'data' / name
            meta = self.index['tracks'].get(key, {}).get(year)
            if meta:
                raw = path.read_bytes()
                require(base.digest(raw) == meta['sha256'])
                value = json.loads(raw)
                require(value['id'] == key and value['year'] == year)
            else:
                require(not path.exists())
                value = dict(schema=1, id=key, year=year, days=[], models=[], events=[], conflicts=0, missing=0)
            self.parts[key, year] = value
            self.indexes[key, year] = {tuple(row): i for i, row in enumerate(value['models'])}
        return self.parts[key, year]

    def existing(self, key):
        yield self.original(key)
        for year in sorted(self.index['tracks'].get(key, {})):
            yield self.part(key, year)

    def dates(self, key):
        if key not in self.known:
            self.known[key] = {d[0] for book in self.existing(key) for d in book['days']}
        return self.known[key]

    def register(self, part, model):
        key = (part['id'], part['year'])
        idx = self.indexes[key]
        # Preserve the label observed on the day, even for a backdated insertion.
        if model not in idx:
            idx[model] = len(part['models'])
            part['models'].append(list(model))
        self.changed.add(key)
        return idx[model]

    def ingest(self, boards, rev):
        """Validate the entire snapshot before appending any of its observations."""
        prepared = []
        for board in boards:
            key = board.meta['id']
            require(self.tracks[key]['unit'] == board.meta['unit'])
            for model in board.models:
                require(label(model[0]) and label(model[1]))
                label(model[2])
                for since, name in model[3]:
                    require(day(since) and label(name))
            added = False
            for stamp, rows, *proof in board.days:
                year = day(stamp)[:4]
                if stamp in self.dates(key):
                    continue
                part = self.part(key, year)
                def model(i):
                    item = board.models[i]
                    return (item[0], next(n for since, n in reversed(item[3]) if since <= stamp), item[2])
                records = [(model(i), values) for i, *values in rows]
                prepared.append((part, stamp, records, proof or [revision(rev)], board if not added else None))
                added = True
        for part, stamp, records, proof, stats in prepared:
            rows = [[self.register(part, model), *values] for model, values in records]
            part['days'].append([stamp, rows, *proof])
            self.dates(part['id']).add(stamp)
            if stats:
                part['conflicts'] += stats.conflicts
                part['missing'] += stats.meta.get('missing', 0)
        return len(prepared)

    def ledger(self, doc, rev):
        """Source order distinguishes multiple changes at the same daily timestamp."""
        until = day(doc['as_of'])
        require(doc['models'] and len(doc['models']) == doc['model_count'])
        prior = defaultdict(list)
        for book in self.existing('prices'):
            for row in book['events']:
                route = book['models'][row[0]][0]
                points = row[1] if len(row) == 2 else [row[1:4]]
                for stamp, a, b in points:
                    prior[route, stamp].append([a, b])
        additions, corrections = [], 0
        for route, item in doc['models'].items():
            model = (label(route), label(item.get('name') or route), route.split('/')[0])
            require(model[0] and item['points'])
            seen = defaultdict(int)
            for stamp, a, b in item['points']:
                require(day(stamp) <= until and all(v is None or (
                    type(v) in (float, int) and math.isfinite(v) and v >= 0) for v in (a, b)))
                i = seen[stamp]
                seen[stamp] += 1
                old = prior[route, stamp]
                if i < len(old):
                    # Do not reinterpret upstream corrections as extra intraday price moves.
                    corrections += old[i] != [a, b]
                else:
                    additions.append((self.part('prices', stamp[:4]), model, stamp, a, b))
        for part, model, stamp, a, b in additions:
            part['events'].append([self.register(part, model), stamp, a, b, rev])
        return len(additions), corrections

    def save(self, output):
        output.mkdir(exist_ok=True, parents=True)
        for key, year in sorted(self.changed):
            part = self.parts[key, year]
            part['days'].sort(key=lambda row: row[0])
            part['events'].sort(key=lambda row: row[1])
            raw = encode(part)
            (output / filename(key, year)).write_bytes(raw)
            self.index['tracks'].setdefault(key, {})[year] = dict(
                sha256=base.digest(raw), bytes=len(raw), periods=len(part['days']),
                rows=sum(len(d[1]) for d in part['days']), changes=len(part['events']))
        (output / INDEX).write_bytes(encode(self.index))
