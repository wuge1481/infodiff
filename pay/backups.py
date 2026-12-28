"""Co-published report directories and secondary official notice boards.

A valid directory is distinct from a matching report. Only explicitly approved
reprints go to the same document parser as the original agency's notices.
"""
from __future__ import annotations

import re

from web import discovery

# Exclude navigation links such as /col/col1545696/index.html. Some departments
# put the date into the filename, others use a long stable CMS document id.
ARTICLE = (r'(?i)(?:/20\d{2}(?:\d{2})?/[^/]+|/art/|/t\d{6,}\.s?html?|/info/\d+/\d+\.htm'
           r'|/post_\d+|/content/|/(?:[0-9a-f-]{24,}|\d{7,})\.s?html?|/bmView\.jsp|/Web/_.{18,}\.htm|\.pdf$)')
EXCLUDE = ('最低工资|工资指导线|薪酬调查工作|开展.{0,12}调查|薪酬调查制度|培训|招标|采购|'
           '中标|办事指南|填报|办事流程|咨询电话|征求意见|补贴|拖欠|调解|保证金|仲裁|选聘')
WAGES = r'企业薪酬(?:统计)?调查(?:信息|数据|报告|结果)|工资(?:参考|指导)?价位|工资指导价(?:格)?'


def scan(config, previous, fetch, day):
    candidates = {}
    links = []
    earlier = {r['url']:r for r in previous.get('alternates',[])}
    for route in config.get('alternates',[]):
        url = route['url']
        auto = 'report' in route
        old = earlier.get(url,{})
        # Extra notice boards can reveal related publications, not certify the
        # survey. Require the region and type of data, even on a provincial site.
        scope = route.get('region',config['place'])
        query = (route.get('report') or route.get('statistics') or route.get('notice')
                 or rf'(?=.*{re.escape(scope)})(?=.*(?:{WAGES}))(?=.*20\d\d)')
        rule = dict(lists=[url],notice=query,ignore=EXCLUDE,requireArticle=route.get('path',ARTICLE))
        if route.get('feed'):
            rule['feed'] = route['feed']
        found,issues,valid = discovery(rule,fetch)
        found = {u:t for u,t in found.items() if not re.match(r'[=+@-]',t)}
        row = dict(title=route['title'],url=url,kind='reprint' if auto else 'notice',
                   checked=day,state='hit' if found else 'empty' if valid else 'failed')
        if route.get('statistics'):
            row['basis'] = 'average'
        if issues:
            row['issue'] = issues[0]
        if valid:
            row['success'] = day
        elif old.get('success'):
            row['success'] = old['success']
        row['matches'] = [dict(url=u,label=t) for u,t in list(found.items())[:6]]
        if (not valid and old.get('matches') and old.get('basis')==row.get('basis')
                and old.get('kind')==row['kind']):
            row['matches'] = old['matches']
        links.append(row)
        if auto:
            for u,t in list(found.items())[:8]:
                candidates.setdefault(u,(t,route))
    return links,candidates


def article_config(config, alternate):
    """Keep a mirror's origins isolated from the primary and other mirrors."""
    if not alternate:
        return config
    route = next((r for r in config['alternates'] if r['url']==alternate and r.get('report')),None)
    if not route:
        return None
    rules = {k:v for k,v in config.items() if k not in ('feed','hosts')}
    rules.update(lists=[route['url']],article=route['report'])
    return rules
