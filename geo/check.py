from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlparse
from xml.etree import ElementTree as ET
root = Path(__file__).resolve().parent.parent / 'docs'
base = 'https://kapioka.github.io'
class Page(HTMLParser):
    def __init__(self, text):
        super().__init__(); self.canon=[]; self.desc=[]; self.ids=set(); self.links=[]; self.h1=0; self.title=0; self.cards=0; self.copy=0; self.work_primary=[]; self.styles=[]; self.readonly=0; self.scripts=[]; self.copy_fields={}; self.field=None
        self.feed(text)
    def handle_starttag(self, tag, attrs):
        a=dict(attrs)
        if 'id' in a:
            assert a['id'] not in self.ids, a['id']; self.ids.add(a['id'])
        if tag=='link' and a.get('rel')=='canonical': self.canon.append(a.get('href'))
        if tag=='link' and a.get('rel')=='stylesheet': self.styles.append(a.get('href'))
        if tag=='script' and 'src' in a: self.scripts.append(a['src'])
        if tag=='meta' and a.get('name')=='description': self.desc.append(a.get('content'))
        if tag=='a' and 'href' in a:
            self.links.append(a['href'])
            if 'primary' in a.get('class','').split(): self.work_primary.append(a['href'])
        if tag=='h1': self.h1+=1
        if tag=='title': self.title+=1
        if tag=='article' and 'muse-entry' in a.get('class','').split(): self.cards+=1
        if tag=='button' and 'muse-copy' in a.get('class','').split(): self.copy+=1
        if tag=='textarea' and 'readonly' in a:
            self.readonly+=1; self.field=a.get('aria-label'); self.copy_fields[self.field]=''
    def handle_data(self,data):
        if self.field is not None: self.copy_fields[self.field]+=data
    def handle_endtag(self,tag):
        if tag=='textarea': self.field=None
ns={'s':'http://www.sitemaps.org/schemas/sitemap/0.9'}
urls=[x.text for x in ET.parse(root/'sitemap.xml').findall('s:url/s:loc',ns)]
assert len(urls)==len(set(urls)) and base+'/' in urls
pages={}
for u in urls:
    p=urlparse(u); assert p.scheme=='https' and p.netloc=='kapioka.github.io' and not p.query and not p.fragment and p.path.endswith('/')
    f=root/p.path.lstrip('/')/'index.html'; assert f.is_file(),f
    h=Page(f.read_text(encoding='utf-8')); assert h.canon==[u] and h.h1==1 and h.title==1 and len(h.desc)==1 and h.desc[0],u
    pages[u]=h
from urllib.parse import urljoin
for u,h in pages.items():
    for l in h.links:
        v=urljoin(u,l); p=urlparse(v)
        if not l.startswith(('http:','https:','mailto:','//')):
            lookup=v.split('#')[0]
            assert lookup in pages,(u,l,lookup)
            assert not p.fragment or p.fragment in pages[lookup].ids,(u,l,p.fragment)
    if u!=base+'/':
        assert h.styles==['../styles.css'] and (root/'works'/'styles.css').is_file(), u
        assert any(urljoin(u,l).split('#')[0]==base+'/' for l in h.links)
home=pages[base+'/']
work_pages=[u for u in pages if u!=base+'/']
assert set(urljoin(base+'/',x) for x in home.work_primary)==set(work_pages), home.work_primary
assert len(home.work_primary)==len(work_pages)==7
assert home.cards==home.copy==home.readonly and home.cards>=7
for slug,label in [('chikabell','ちかベル簡易版のお願い文'),('recipe-cooking-navigator','レシピ調理ナビ簡易版のお願い文')]:
    detail=pages[base+'/works/'+slug+'/']
    assert detail.cards==detail.copy==detail.readonly==1 and detail.copy_fields[label]==home.copy_fields[label]
    assert detail.scripts==['../../muse-copy.js']
assert home.scripts==['muse-copy.js'] and (root/'muse-copy.js').is_file()
print(f'OK: {len(pages)} canonical pages, internal links and anchors; {home.cards} Muse cards and copy controls')
