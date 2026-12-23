"""Check the local review gateway after npm run preview. No uploads or third party traffic."""
from hashlib import sha256
from pathlib import Path
import subprocess, shutil

from playwright.sync_api import sync_playwright

root = 'http://127.0.0.1:3000'
if Path('.git').exists():
    expected = subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip()
else:
    expected = Path('build.mjs').read_text().split("const archivedRevision='")[1].split("'")[0]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    page = browser.new_page()
    page.set_default_timeout(8000)
    page.route('https://**', lambda route: route.abort())
    revision = page.request.get(root + '/revision.json').json()
    assert revision['sha'] == expected, 'Preview does not match checkout'
    assets = revision['assets']
    for path, digest in assets.items():
        response = page.request.get(root + path)
        assert response.ok and sha256(response.body()).hexdigest() == digest, path
    page.goto(root + '/review.html')
    page.locator('#gateway').filter(has_text='Local media service connected').wait_for()
    paths = page.locator('nav a').evaluate_all("links => links.map(a=>a.getAttribute('href'))")
    assert len(set(paths)) == len(paths) >= 86
    page.evaluate("""() => {
        const frame = document.createElement('iframe')
        frame.src = '/mp3-cutter.html'
        document.body.append(frame)
    }""")
    page.frame_locator('iframe').locator('#audioOnlyInput').wait_for(state='attached')
    for embedded in (True, False):
        if not embedded:
            page.goto(root + '/mp3-cutter.html')
        frame = page.frames[-1]
        assert frame.locator('meta[name=sonic-revision]').get_attribute('content') == expected
        loaded = frame.evaluate("""() => Array.from(document.querySelectorAll('link[rel=stylesheet],script[src]'))
            .map(el => new URL(el.href || el.src)).filter(u => u.origin === location.origin).map(u => u.pathname)""")
        assert loaded and set(loaded).issubset(assets), loaded
        if embedded:
            nested = loaded
        else:
            assert nested == loaded
    print(expected, len(paths), 'unique links,', len(assets), 'matching assets, iframe and standalone match')
    browser.close()
