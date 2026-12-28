"""Small HTTPS reader for explicitly configured government publication channels."""
from __future__ import annotations

from collections import Counter
import json
import re
import threading
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote, unquote, urljoin, urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, ProxyHandler, Request

from readers import Page, Review, compact
from retry import failure, retry_https

AGENT = 'Mozilla/5.0 (compatible; Infodiff/40; +https://github.com/wuge1481/infodiff)'


def origins(config):
    urls = config['lists']+[config.get('feed', config['lists'][0])]
    return {urlsplit(u).hostname for u in urls} | set(config.get('hosts',()))


def address(base, raw, hosts):
    # Only follow the exact government hosts configured for this publisher, including redirects.
    if not raw or re.search(r'[\x00-\x1f\\]',raw) or len(raw)>1800:
        raise Review('link')
    try:
        url = urlsplit(urljoin(base,raw.strip()).split('#')[0])
        if (url.scheme!='https' or url.netloc!=url.hostname or url.hostname not in hosts
                or not re.fullmatch(r'[a-z0-9.-]+\.gov\.cn',url.hostname)
                or re.search(r'[\x00-\x1f\\]',unquote(url.path+url.query))):
            raise Review('link')
        return quote(url.geturl(),safe=":/%?&=+-_~.,;@!$()'*")
    except (ValueError, UnicodeError) as exc:
        raise Review('link') from exc


def public_file(url):
    # One-time download strings remain on the publisher's article. Only expose stable document links.
    parsed = urlsplit(url)
    q = parsed.query
    if parsed.netloc=='www.chengan.gov.cn' and parsed.path=='/zfxxgk/bmView.jsp':
        return bool(re.fullmatch(r'id=[1-9]\d{2,8}&(?:xxfl=0404&websiteid=910|websiteid=910&xxfl=)',q))
    return not q or bool(re.fullmatch(r'(?:classid=\d+&)?(?:showname=[^&]+&)?filename=[a-zA-Z0-9._-]{1,120}',q))


class LocalRedirect(HTTPRedirectHandler):
    max_redirections = 3

    def __init__(self, hosts):
        self.hosts = hosts

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return super().redirect_request(req,fp,code,msg,headers,address(req.full_url,https_link(newurl),self.hosts))


class Fetcher:
    def __init__(self, seconds=260):
        self.until = time.monotonic()+seconds
        self.mutex = threading.Lock()
        self.locks = {}
        self.cache = {}
        self.last = {}
        self.offline = {}
        self.diagnostics = Counter()

    def record(self, key):
        with self.mutex:
            self.diagnostics[key] += 1

    def get(self, url, hosts, limit=4_500_000):
        url = address('',url,hosts)
        host = urlsplit(url).hostname
        with self.mutex:
            lock = self.locks.setdefault(host,threading.Lock())
        with lock:
            # Reuse small indexes shared by more than one survey. Never reuse after a redirect
            # unless the destination also belongs to this source.
            if (url,limit) in self.cache:
                final, data = self.cache[url,limit]
                address('',final,hosts)
                return data
            # A new run always starts clean. Avoid spending every other publisher's
            # budget on repeated dual transport timeouts from one origin.
            if time.monotonic()<self.offline.get(host,0):
                self.record('cooldown')
                raise Review('timeout')
            delay = self.last.get(host,0)+0.55-time.monotonic()
            if delay>0:
                time.sleep(delay)
            if time.monotonic()>self.until:
                raise Review('timeout')
            self.last[host] = time.monotonic()
            reader = build_opener(ProxyHandler({}),LocalRedirect(hosts))
            req = Request(url,headers={'User-Agent':AGENT,'Accept-Encoding':'identity'})
            try:
                timeout = min(10 if limit<=4_500_000 else 16,max(1,self.until-time.monotonic()))
                with reader.open(req,timeout=timeout) as resp:
                    final = address('',resp.url,hosts)
                    if resp.status!=200 or resp.headers.get('Content-Encoding','identity')!='identity':
                        raise Review('access')
                    data = bytearray()
                    while len(data)<=limit:
                        if time.monotonic()>self.until:
                            raise Review('timeout')
                        part = resp.read(65536)
                        if not part:
                            break
                        data.extend(part)
                    length = resp.headers.get('Content-Length')
                    if length and length.strip()!=str(len(data)):
                        raise Review('network')
                    if not data or len(data)>limit:
                        raise Review('size')
                    data = bytes(data)
            except HTTPError as exc:
                self.record('http_'+str(exc.code))
                raise Review('access' if exc.code in (401,403,429) else 'http') from exc
            except (URLError,OSError) as exc:
                kind = failure(exc)
                self.record(kind)
                # Leave any rejected HTTP response or bad certificate alone. Only give
                # an interrupted transport one more chance, on the same approved URL.
                if kind=='certificate' or not public_file(url):
                    raise Review('timeout' if kind=='timeout' else 'network') from exc
                delay = self.last[host]+0.8-time.monotonic()
                if delay>0:
                    time.sleep(delay)
                self.last[host] = time.monotonic()
                remaining = min(9 if limit<=4_500_000 else 14,int(self.until-self.last[host]))
                if remaining<2:
                    raise Review('timeout') from exc
                try:
                    data = retry_https(url,limit,remaining,AGENT)
                except Review as issue:
                    self.record('retry_'+str(issue))
                    if kind=='timeout' and str(issue)=='timeout':
                        self.offline[host] = time.monotonic()+25
                    raise
                final = url
                self.record('retry_ok')
            if limit<=4_500_000 and len(data)<600000 and len(self.cache)<96:
                self.cache[url,limit] = final,data
            return data


def https_link(raw):
    # Some official HTML still hardcodes http. Upgrade before validation. No HTTP request is made.
    return re.sub('^http://','https://',raw.strip(),flags=re.I)


def entries(raw):
    """Recognise static anchors, public CMS list JSON and inert CDATA. Never execute site code."""
    if raw.lstrip()[:1] in (b'{',b'['):
        data = json.loads(raw)
        if isinstance(data,list):
            return [(item.get('title',''),item.get('url','')) for item in data if isinstance(item,dict)]
        raw = data['data']['html'].encode('utf-8')
    page = Page(raw)
    text = raw.decode('utf-8','replace')
    links = page.links[:]
    # Some provincial CMS templates expose a JSON array instead of HTML anchors.
    # Parse only literal JSON. Do not evaluate expressions or render scripts.
    marker = re.search(r'\bvar\s+articleList\s*=\s*(?=\[)',text)
    if marker:
        try:
            articles,_ = json.JSONDecoder().raw_decode(text,marker.end())
            for item in articles[:200]:
                if not isinstance(item,dict) or not isinstance(item.get('urls'),str):
                    continue
                urls = json.loads(item['urls'])
                if isinstance(urls,dict):
                    links.append((item.get('title',''),urls.get('pc','')))
        except (TypeError,ValueError,RecursionError):
            pass
    for block in re.findall(r'<record>\s*<!\[CDATA\[(.*?)\]\]>',text,re.S|re.I)[:300]:
        links.extend(Page(block.encode('utf-8')).links)
    links.extend(re.findall(r"""["']doctitle["']\s*:\s*["']([^"'\n]{3,220})["']\s*,\s*["']docpuburl["']\s*:\s*["']([^"'\n]{1,700})["']""",text))
    return links


def discovery(config, fetch):
    hosts = origins(config)
    found, issues, valid = {}, [], 0
    first = [config['feed']] if config.get('feed') else config['lists']
    indexes = [(url,1) for url in first]
    seen = set(first)
    depth = min(3,config.get('pages',1))
    for url,number in indexes:
        try:
            entries_here = entries(fetch.get(url,hosts))
            documents = set()
            next_page = None
            for title, raw in entries_here:
                if not isinstance(title,str) or not isinstance(raw,str):
                    continue
                title = compact(title)
                forward = number<depth and re.fullmatch(r'(?:下[一1]页|下页|next)[>›»]?',title,re.I)
                if (len(title)<5 and not forward) or len(title)>210 or re.search(r'[<{}\x00-\x1f]',title):
                    continue
                try:
                    link = address(url,https_link(raw),hosts)
                except Review:
                    continue
                if forward:
                    a,b = urlsplit(url),urlsplit(link)
                    if (not next_page and link not in seen and a.netloc==b.netloc and not b.query
                            and a.path.rpartition('/')[0]==b.path.rpartition('/')[0]
                            and re.fullmatch(r'[a-zA-Z0-9_-]{1,60}\.(?:s?html?|jhtml)',b.path.rpartition('/')[2])):
                        next_page = link
                    continue
                if '>' in title:
                    continue
                if not re.search(r'(?i)(?:\d{5,}|/art/|/content/|/post_|/20\d\d/|/20\d{4}/|/[0-9a-f]{24,}\.s?html|\.pdf$)',urlsplit(link).path) and not (
                        link.startswith('https://www.chengan.gov.cn/zfxxgk/bmView.jsp?') and public_file(link)):
                    continue
                if link in seen or not public_file(link):
                    continue
                if config.get('requireArticle') and not re.search(config['requireArticle'],urlsplit(link).path):
                    continue
                if link.startswith('https://www.chengan.gov.cn/zfxxgk/bmView.jsp?'):
                    link = link.replace('&xxfl=0404&websiteid=910','&websiteid=910&xxfl=')
                documents.add(link)
                if re.search(config['notice'],title) and not re.search(config.get('ignore',r'(?!)'),title) and not re.search(r'招标|中标|采购|培训班|填报|启动|情况通报|部署|工作会议|开展.{0,10}调查工作',title):
                    found.setdefault(link,title[:90])
            if len(documents)<2 and not any(link in found for link in documents):
                raise Review('index')
            valid += 1
            if next_page and next_page not in seen:
                seen.add(next_page)
                indexes.append((next_page,number+1))
        except Review as exc:
            issues.append(str(exc))
        except Exception:
            issues.append('index')
    return found,issues,valid
