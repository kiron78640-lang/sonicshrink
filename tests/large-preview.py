"""Pass generated large WAV and MP4 fixtures as arguments. Only allow loopback.
Requires the development gateway, Chromium, Playwright and ffprobe.
"""
import os
import json
from pathlib import Path
import shutil
import subprocess
import sys
import time
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

root = 'http://localhost:3000/'
def probe(path):
    return json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_entries', 'stream=codec_name:format=duration,size',
        '-of', 'json', str(path)]))

def check(page, path):
    audio = path.suffix.lower() == '.wav'
    kind = 'audio' if audio else 'video'
    source = probe(path)
    page.goto(root + kind + '-compressor.html')
    page.locator('#' + kind + 'OnlyInput').set_input_files(path)
    if audio:
        wave = page.locator('#realAudioWaveform')
        wave.wait_for()
        page.wait_for_function("""() => {
            const c=document.querySelector('#realAudioWaveform');
            return c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(x=>x)
        }""")
    start = time.monotonic()
    if audio and os.getenv('SONIC_TEST_BUSY') == '1':
        # Refuse admission once. The second attempt must reuse the real completed upload.
        counters = {'/transfer/start':0, '/transfer/status':0, '/compress':0}
        def count(request):
            key = urlsplit(request.url).path
            if key in counters:
                counters[key] += 1
        page.on('request', count)
        page.route(root+'compress', lambda r:r.fulfill(status=503,headers={'Retry-After':'1'}),times=1)
    with page.expect_response(lambda r:urlsplit(r.url).path=='/transfer/start') as setup:
        page.locator('#processBtn').click()
    assert setup.value.ok, setup.value.status
    button = page.locator('#downloadSingleBtn')
    page.wait_for_selector('#downloadSingleBtn:visible, .transfer-error:visible', timeout=300000)
    assert button.is_visible(), page.locator('.transfer-error').first.inner_text()
    with page.expect_download() as download:
        button.click()
    result = probe(download.value.path())
    assert ('mp3' if audio else 'h264') in [s['codec_name'] for s in result['streams']]
    assert abs(float(source['format']['duration']) - float(result['format']['duration'])) < 1
    assert 0 < int(result['format']['size']) < path.stat().st_size
    if audio and os.getenv('SONIC_TEST_BUSY') == '1':
        page.remove_listener('request', count)
        assert list(counters.values()) == [1,1,2], counters
        print(counters)
    print(kind, path.stat().st_size, result, round(time.monotonic()-start, 2))

def guard(route):
    request = route.request
    if not request.url.startswith(root):
        return route.abort()
    if urlsplit(request.url).path.startswith('/transfer/') and 'test_session=probe' not in request.all_headers().get('cookie',''):
        return route.fulfill(status=401)
    route.continue_()

if len(sys.argv)<2:
    sys.exit('Supply large generated test files.')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    page = browser.new_page(service_workers='block')
    page.context.add_cookies([dict(name='test_session',value='probe',url=root)])
    page.route('**/*',guard)
    for filename in sys.argv[1:]:
        check(page, Path(filename))
    browser.close()
