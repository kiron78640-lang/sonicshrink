"""Read-only public probes. Fail closed on stale or unexpected results."""
import hashlib, json, sys, urllib.request, xml.etree.ElementTree as ET
from pathlib import Path

root='https://weartrendora.com/'
def read(url):
    with urllib.request.urlopen(urllib.request.Request(url,headers={'Cache-Control':'no-cache'}),timeout=10) as r:
        if r.url!=url: raise ValueError('Unexpected redirect')
        return r.read(4000000)
def check(ok,label):
    if not ok: raise ValueError(label)
sha=sys.argv[1]
check(read(root+'sonic-release.txt?sha='+sha).decode().strip()==sha,'version')
urls=[e.text for e in ET.fromstring(read(root+'sitemap.xml')).findall('.//{*}loc')]
check(len(set(urls))==len(urls)==12 and all(u.startswith(root) and '?' not in u for u in urls),'sitemap')
check(b'Disallow: /api/' in read(root+'robots.txt'),'robots')
for name in ['index.html','sw.js','processing.js','pdf-studio.html']:
    data=read(root+('' if name=='index.html' else name))
    check(data==Path('site-dist',name).read_bytes(),name)
    print(name,hashlib.sha256(data).hexdigest())
for route,target in [('?studio=video','video-compressor.html'),('pdf-studio.html?tool=merge','pdf-studio.html')]:
    check(('rel="canonical" href="'+root+target+'"').encode() in read(root+route),route)
check({'mp3','mp4'}<=set(json.loads(read('https://api.weartrendora.com/v1/tools'))),'tools')
