"""Read-only integrity checks for a complete Cloudflare Pages build."""
from pathlib import Path
from html import unescape
from urllib.parse import unquote, urlsplit, urljoin
import json, re, sys
from xml.etree import ElementTree as ET

root = Path(".public-release")
urls = [node.text for node in ET.parse(root/"sitemap.xml").findall("{*}url/{*}loc")]
routes = {unquote(urlsplit(u).path):u for u in urls}
assert len(routes) == len(urls)
host = urlsplit(urls[0]).netloc
data = json.loads(Path(__file__).with_name("study-guides.json").read_text(encoding="utf8"))
issues, reached, images, alinks, metadata = set(), {}, 0, 0, 0
files = {"/"+p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file()}
for path, url in routes.items():
    doc = (root/path.lstrip("/")/"index.html").read_text(encoding="utf8")
    head = doc.split('</head>')[0]
    c = re.findall(r'<link\b(?=[^>]*rel=["\']canonical["\'])[^>]*?href=["\']([^"\']+)["\']',head,re.I)
    if len(c)!=1 or unquote(unescape(c[0]))!=unquote(url): issues.add(("canonical",path))
    if len(re.findall(r"<title\b",head,re.I))!=1 or len(re.findall(r'<h1\b',doc,re.I))!=1: issues.add(("heading",path))
    if len(re.findall(r'<meta\b[^>]*name=["\']description["\']',head,re.I))!=1: issues.add(("description",path))
    if re.search('<meta[^>]*noindex',head,re.I): issues.add(("robots",path))
    for s in re.findall(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>',doc,re.S):
        json.loads(s)
        metadata+=1
    if doc.count('id="study-question"')!=int(path in data["items"]): issues.add(("coverage",path))
    reached[path]=set()
    for tag, ref in re.findall(r'<(a|img|script|source)\s[^>]*?\b(?:src|href)=["\']([^"\']+)["\']',doc,re.I):
        if ref.startswith(("#","data:","tel:","mailto:","javascript:")):continue
        ref=unescape(ref)
        if ref.startswith("/") and not ref.startswith("//"):target=unquote(ref.split('#')[0].split('?')[0])
        else:
            u=urlsplit(urljoin(url,ref))
            if u.hostname!=host:continue
            target=unquote(u.path)
        if tag=="a":
            alinks+=1
            if target in routes:
                reached[path].add(target)
                continue
        if tag=="img":images+=1
        if target not in files and target.rstrip("/")+"/index.html" not in files:issues.add((tag,target))
visited=set()
stack=['/']
while stack:
    p=stack.pop()
    if p not in visited:
        visited.add(p)
        stack.extend(reached[p]-visited)
print(json.dumps(dict(routes=len(routes), files=len(files),reachable=len(visited), images=images, links=alinks,
                      schema=metadata,enhanced=len(data["items"]), issues=len(issues),examples=sorted(issues)[:12]),ensure_ascii=False))
assert not issues
assert set(data['items']) <= visited
