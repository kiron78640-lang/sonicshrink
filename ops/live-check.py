"""Read-only public probes. Fail closed on stale or unexpected results."""
import hashlib, json, sys, urllib.request, xml.etree.ElementTree as ET
from pathlib import Path

root='https://weartrendora.com/'
class RejectRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError(f'{req.full_url}: unexpected redirect HTTP {code}')

opener=urllib.request.build_opener(RejectRedirect)
def read(url):
    print('Checking',url,flush=True)
    with opener.open(urllib.request.Request(url,headers={'Cache-Control':'no-cache, no-transform','User-Agent':'SonicShrink-Release/1.0 (+https://weartrendora.com)','Accept-Encoding':'identity'}),timeout=10) as r:
        if r.url!=url: raise ValueError('Unexpected redirect')
        print('HTTP',r.status,'cache',r.headers.get('CF-Cache-Status'), 'ray',r.headers.get('CF-Ray'),flush=True)
        if r.status != 200: raise ValueError('Expected HTTP 200')
        return r.read(4000000)
def check(ok,label):
    if not ok: raise ValueError(label)
def verify_site(sha,base=root):
    check(read(base+'sonic-release.txt?sha='+sha).decode().strip()==sha,'version')
    urls=[e.text for e in ET.fromstring(read(base+'sitemap.xml')).findall('.//{*}loc')]
    check(len(set(urls))==len(urls)==12 and all(u.startswith(root) and '?' not in u for u in urls),'sitemap')
    check(b'Disallow: /api/' in read(base+'robots.txt'),'robots')
    for name in ['index.html','sw.js','processing.js','pdf-studio.html']:
        data=read(base+('' if name=='index.html' else name))
        expected=Path('site-dist',name).read_bytes()
        if data!=expected:
            offset=next((i for i,(a,b) in enumerate(zip(data,expected)) if a!=b),min(len(data),len(expected)))
            raise ValueError(f'{name}: first difference at {offset}, expected {len(expected)} bytes {hashlib.sha256(expected).hexdigest()}, received {len(data)} bytes {hashlib.sha256(data).hexdigest()}')
        print(name,hashlib.sha256(data).hexdigest())
    for route,target in [('?studio=video','video-compressor.html'),('pdf-studio.html?tool=merge','pdf-studio.html')]:
        check(('rel="canonical" href="'+root+target+'"').encode() in read(base+route),route)

if __name__=='__main__':
    verify_site(sys.argv[1])
    check({'mp3','mp4'}<=set(json.loads(read('https://api.weartrendora.com/v1/tools'))),'tools')
