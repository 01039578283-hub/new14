"""Apply selected, reviewed study examples only to the final HTML release."""
from html import escape, unescape
from pathlib import Path
from urllib.parse import urlsplit, unquote, quote
from xml.etree import ElementTree as ET
import json
import re


STYLE = """<style id="study-notes-css">
.study-notes{box-sizing:border-box;width:calc(100% - 32px);max-width:840px;margin:1.6rem auto;padding:clamp(18px,3vw,32px);color:#192f40;background:#f5f9fa;border:1px solid #d7e5e6;border-radius:16px;line-height:1.75;text-align:left;word-break:keep-all;overflow-wrap:anywhere}
.study-notes h2,.study-notes h3{margin:0 0 .5rem;line-height:1.45;letter-spacing:-.03em;color:#16374a}
.study-notes h2{font-size:clamp(1.18rem,2.3vw,1.48rem)}
.study-notes h3{font-size:1.05rem;margin-top:1.2rem}
.study-notes p{font-size:1rem;margin:.3rem 0;color:#314a59;line-height:1.8}
.study-notes nav{display:flex;position:static;flex-wrap:wrap;gap:8px;margin:1.1rem 0 0;padding:0;background:transparent}
.study-notes a{display:inline-flex;align-items:center;border:1px solid #b0cecc;background:#fff;color:#075d5b;padding:10px 14px;border-radius:9px;font-size:.95rem;line-height:1.5;font-weight:650;text-decoration:none}
.study-notes a:hover,.study-notes a:focus-visible{background:#e1f1ee;text-decoration:underline}
.study-notes a:focus-visible{outline:3px solid #135f79}
@media screen{.directory-district[id^=study-region-]{scroll-margin-top:7rem}}
</style>"""


def require(ok, detail):
    if not ok:
        raise ValueError(detail)


def note(data, anchors):
    heading, answer, sub, example = (escape(data[k]) for k in ("question", "answer", "sub", "example"))
    links = ''.join(f'<a href="{quote(target)}">{escape(label)}</a>' for target, label in data["links"])
    jump = ""
    if anchors:
        locations = ''.join(f'<a href="#{anchor}">{escape(region)}</a>' for region, anchor in anchors.items())
        jump = f'<nav aria-label="지역 목록 바로가기">{locations}</nav>'
    return (f'<section class="study-notes" aria-labelledby="study-question"><h2 id="study-question">{heading}</h2>'
            f'<p>{answer}</p><h3>{sub}</h3><p>{example}</p>'
            f'<nav aria-label="관련 안내">{links}</nav>{jump}</section>')


def enrich(html, route, item, date):
    require(html.count('</main>') == 1 and 'id="study-question"' not in html, route)
    head, sep, body = html.partition('</head>')
    require(sep and head.count('<title>') == 1, route)
    before = unescape(re.search(r'<title>(.*?)</title>', head, re.S)[1])
    after = item.get('title', before)
    changes = {}
    if before != after:
        changes[before] = after
        title = re.search(r'<h1>([^<>]+)</h1>', body)
        require(title, route)
        title_text = after.rsplit(' | ', 1)[0]
        changes[unescape(title[1])] = title_text
        body = body.replace(title[0], '<h1>'+escape(title_text)+'</h1>', 1)
    if item.get("description"):
        old = re.search(r'<meta name="description" content="([^"]+)">', head)
        require(old and len(item["description"]) <= 80, route)
        changes[unescape(old[1])] = item["description"]
    # Only change exact title/description values in the head, never image alt or URLs.
    for key, value in changes.items():
        head = head.replace('>'+escape(key)+'</title>', '>'+escape(value)+'</title>')
        head = head.replace('content="'+escape(key)+'"', 'content="'+escape(value)+'"')
    require('<title>'+escape(after)+'</title>' in head, route)
    def schema(match):
        text = match[2]
        json.loads(text)
        for old, new in changes.items():
            text = text.replace(json.dumps(old, ensure_ascii=False), json.dumps(new, ensure_ascii=False))
        def stamp(m):
            return m[1]+date+m[2]
        text = re.sub(r'("dateModified"\s*:\s*")\d{4}-\d{2}-\d{2}(")', stamp, text)
        json.loads(text)
        return match[1]+text+match[3]
    revised = re.sub(r'(<script\b[^>]*type="application/ld\+json"[^>]*>)(.*?)(</script>)',
                     schema, head+STYLE+sep+body, flags=re.S)
    anchors = {}
    if route.startswith('/과목별학원/'):
        def region(m):
            region_name = m[2].split()[0]
            if region_name in anchors:
                return m[0]
            slug = 'study-region-'+str(len(anchors)+1)
            anchors[region_name] = slug
            return m[0].replace('<section ', f'<section id="{slug}" ', 1)
        revised = re.sub(r'<section class="directory-district">(\s*<div class="directory-district-head">\s*<h2>)([^<]+)</h2>', region, revised)
        require(len(anchors) >= 2, route)
        # Preserve native find, print and all controls. Let off-screen cards defer painting.
        revised = revised.replace('@media screen{.directory-district',
            '@media screen{.directory-district .directory-card{content-visibility:auto;contain-intrinsic-size:auto 360px}.directory-district', 1)
    start = revised.index('<main')
    if route.startswith('/지점안내/'):
        # Retain existing photos and directions in their original position.
        pos = revised.index('</main>', start)
    elif route.startswith('/과목별학원/') and '<section class="directory-hero"' in revised[start:]:
        pos = revised.index('</section>',start)+len('</section>')
    elif route == '/학습가이드/':
        pos = revised.index('</section>',start)+len('</section>')
    else:
        pos = revised.index('</header>',start)+len('</header>')
    revised = revised[:pos]+note(item, anchors)+revised[pos:]
    if route == '/학습가이드/시험범위정리/':
        revised = revised.replace('원안내 확인하기', '학교 안내 원문 확인하기')
    for pattern in (r'<(?:img|picture|source|iframe|form|input|select|button)\b[^>]*>', r'<link\b[^>]*canonical[^>]*>'):
        require(re.findall(pattern, html, re.I) == re.findall(pattern, revised, re.I), "Preservation: "+route)
    require(revised.count('id="study-question"') == 1 and len(re.findall(r'<h1\b', revised)) == 1, route)
    return revised


def publish_guides(output, host):
    config = json.loads(Path(__file__).with_name("study-guides.json").read_text(encoding="utf8"))
    pages, date = config["items"], config["date"]
    sitemap = output / 'sitemap.xml'
    xml = sitemap.read_bytes().decode()
    locs = [n.text for n in ET.fromstring(xml).findall('{*}url/{*}loc')]
    routes = {unquote(urlsplit(url).path) for url in locs}
    require(len(locs) == len(routes) and set(pages) <= routes, 'Duplicate or missing route')
    files = {}
    for route, item in pages.items():
        require(route.startswith('/') and '..' not in route and route.endswith('/'), route)
        for target, label in item['links']:
            require(target in routes and target != route and label.strip(), target)
        target = output / route.strip('/') / 'index.html'
        html = target.read_bytes().decode()
        canonical = re.search(r'<link\b(?=[^>]*rel=["\']canonical["\'])[^>]*?href=["\']([^"\']+)["\']', html)
        require(canonical and unquote(canonical[1]) == 'https://'+host+route, route)
        files[target] = enrich(html, route, item, date)
    seen = set()
    def update(m):
        route = unquote(urlsplit(m[1]).path)
        if route not in pages:
            return m[0]
        seen.add(route)
        updated, n = re.subn(r'<lastmod>[^<]+</lastmod>', '<lastmod>'+date+'</lastmod>', m[0])
        require(n == 1, route)
        return updated
    result = re.sub(r'<url>\s*<loc>([^<]+)</loc>.*?</url>', update, xml, flags=re.S)
    require(seen == set(pages) and [n.text for n in ET.fromstring(result).findall('{*}url/{*}loc')] == locs, "Sitemap mismatch")
    refresh_feed(output / 'rss.xml', pages)
    for file, content in files.items():
        file.write_bytes(content.encode())
    sitemap.write_bytes(result.encode())
    print(f'Checked {len(locs)} URLs and enhanced {len(files)} existing study and local pages.')



def refresh_feed(feed, pages):
    """Keep existing RSS item order, permanent links, GUIDs and publication dates."""
    if not feed.is_file():
        return
    xml = feed.read_bytes().decode()
    before = ET.fromstring(xml)
    def patch(match):
        block = match[0]
        link = re.search(r'<link>(.*?)</link>', block)
        route = unquote(urlsplit(unescape(link[1])).path) if link else ''
        item = pages.get(route)
        if not item:
            return block
        if "title" in item:
            title = item["title"]
            if "<![CDATA[" not in block:
                title = title.rsplit(' | ', 1)[0]
            block = re.sub(r'<title>.*?</title>', lambda _: '<title>'+escape(title)+'</title>', block, count=1, flags=re.S)
        if '<![CDATA[' in block and '</main>' in block:
            if "title" in item:
                block = re.sub('<h1>[^<]+</h1>', lambda _: '<h1>'+escape(item["title"].rsplit(' | ', 1)[0])+'</h1>', block, count=1)
            if "description" in item:
                block = re.sub(r'<description>.*?</description>', lambda _: '<description>'+escape(item["description"])+'</description>', block, count=1, flags=re.S)
            block = block.replace('</main>', note(item, {})+'</main>', 1)
        else:
            block = block.replace('</description>', '\n\n'+escape(item['question']+' '+item['answer'])+'</description>', 1)
        return block
    updated = re.sub(r'<item(?:\s[^>]*)?>.*?</item>',patch,xml,flags=re.S)
    after = ET.fromstring(updated)
    for tag in ('link','guid','pubDate'):
        require([x.text for x in before.findall('.//item/'+tag)] ==
                [x.text for x in after.findall('.//item/'+tag)], 'RSS '+tag)
    if updated != xml:
        feed.write_bytes(updated.encode())
