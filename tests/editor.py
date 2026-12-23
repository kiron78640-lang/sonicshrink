"""Integration checks for the isolated development server."""
import shutil
from playwright.sync_api import sync_playwright,expect
from subprocess import check_call
from tempfile import NamedTemporaryFile
with sync_playwright() as pw:
    p=pw.chromium.launch(executable_path=shutil.which('chromium')).new_page(viewport={'width':390,'height':844})
    p.set_default_timeout(8000)
    p.set_content('<div style="break-after:page">Page one</div><div>Page two</div>')
    pdf=p.pdf()
    p.goto('http://127.0.0.1:3000/pdf-studio.html#split')
    p.locator('#file').set_input_files(dict(name='demo.pdf',mimeType='application/pdf',buffer=pdf))
    p.locator('#previewBtn').click()
    p.get_by_text('Next ›',exact=True).click()
    expect(p.locator('#canvas')).to_have_attribute('aria-label','Page 2 of 2')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    print('PDF navigation OK',flush=True)
    p.goto('http://127.0.0.1:3000/video-compressor.html')
    with NamedTemporaryFile(suffix='.webm') as fixture:
        check_call(['ffmpeg','-loglevel','error','-f','lavfi','-i','testsrc2=size=320x240:duration=3','-c:v','libvpx','-f','webm','-y',fixture.name])
        video=fixture.read()
    p.locator('#videoOnlyInput').set_input_files(dict(name='demo.webm',mimeType='video/webm',buffer=video))
    p.get_by_label('Video playhead').fill('1')
    p.get_by_role('button',name='Set in',exact=True).click()
    expect(p.locator('#vTrimStartRange')).to_have_value('1')
    p.get_by_label('Video playhead').fill('2')
    p.get_by_role('button',name='Set out',exact=True).click()
    p.get_by_role('button',name='Play cut',exact=True).click()
    expect(p.get_by_role('button',name='Play cut',exact=True)).to_be_visible()
    assert p.evaluate('sourceVideoPlayer.paused && sourceVideoPlayer.currentTime>=2 && sourceVideoPlayer.currentTime<2.5')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    print('Video in/out and playback OK')
