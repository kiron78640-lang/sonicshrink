"""Read-only public probes. Fail closed on stale or unexpected results."""
import os, re, urllib.error
import hashlib, json, sys, urllib.request, xml.etree.ElementTree as ET
from pathlib import Path

root='https://weartrendora.com/'
class RejectRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        report(req.full_url, fp)
        raise ValueError(f'{req.full_url}: unexpected redirect HTTP {code}')

opener=urllib.request.build_opener(RejectRedirect)
AGENT = 'SonicShrink-Release/1.1 (GitHub Actions; +https://github.com/kiron78640-lang/sonicshrink)'

def report(url, response):
    def field(key):
        return re.sub(r'[^a-zA-Z0-9._-]', '_', response.headers.get(key, 'absent')[:80])
    message = (f'{url} HTTP {response.status} CF-Ray={field("CF-Ray")} '
               f'CF-Mitigated={field("CF-Mitigated")} CF-Cache-Status={field("CF-Cache-Status")}')
    print(message, flush=True)
    if response.status >= 400 and os.getenv('GITHUB_ACTIONS') == 'true':
        print('::warning title=Release access::'+message, flush=True)

def read(url):
    request = urllib.request.Request(url, headers={
        'Cache-Control':'no-cache, no-transform', 'User-Agent':AGENT,
        'Accept-Encoding':'identity', 'Accept':'*/*'})
    try:
        response = opener.open(request, timeout=10)
    except urllib.error.HTTPError as exc:
        with exc:
            report(url, exc)
        raise
    with response:
        report(url, response)
        if response.status != 200: raise ValueError('Expected HTTP 200')
        return response.read(4000000)

def runner_access(sha):
    # This checks the OLD deployment before upload. It may predate the marker.
    # Never use this as proof of deployment; verify_site always requires exact SHA.
    try:
        read(root+'sonic-release.txt?sha='+sha)
    except urllib.error.HTTPError as exc:
        if exc.code != 404: raise
        print('Prior deployment lacks marker. Candidate marker remains mandatory.')
    check(b'SonicShrink' in read(root), 'unexpected homepage')
    verify_api()

def verify_api():
    check({'mp3','mp4'}<=set(json.loads(read('https://api.weartrendora.com/v1/tools'))),'tools')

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
    if sys.argv[1:] == ['--runner-access']:
        sha = os.environ['GITHUB_SHA']
        check(re.fullmatch('[0-9a-f]{40}',sha), 'invalid runner SHA')
        runner_access(sha)
    else:
        verify_site(sys.argv[1])
        verify_api()
