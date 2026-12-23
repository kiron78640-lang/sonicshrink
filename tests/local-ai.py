"""Browser regression against isolated localhost preview with synthetic inputs."""
from io import BytesIO
from PIL import Image
import shutil
from playwright.sync_api import sync_playwright,expect

with sync_playwright() as pw:
    p=pw.chromium.launch(executable_path=shutil.which('chromium')).new_page()
    p.set_default_timeout(12000)
    p.set_content('<p>Orchids bloom in spring.</p>')
    pdf=p.pdf()
    p.goto('http://127.0.0.1:3000/image-upscaler.html')
    data=BytesIO()
    Image.new('RGB',(120,65),'purple').save(data,'PNG')
    p.locator('#proPhoto').set_input_files(dict(name='test.png',mimeType='image/png',buffer=data.getvalue()))
    p.locator('.local-zoom > button').click()
    with p.expect_download() as result:
        p.locator('.local-zoom a').click(timeout=45000)
    p.get_by_label("Reveal upscaled image").fill("75")
    assert "75%" in p.locator(".proof-view img").last.evaluate("e=>e.style.clipPath")
    with Image.open(result.value.path()) as image:
        assert image.size==(240,130) and image.getpixel((30,30))[0]>50
    p.goto('http://127.0.0.1:3000/')
    p.locator('.shrinky-pill').first.click()
    p.locator('.chat-controls').get_by_text('Files').click()
    p.locator('.conversation').get_by_text('PDF',exact=True).last.click()
    p.get_by_label('Read PDF locally',exact=True).set_input_files(dict(name='test.pdf',mimeType='application/pdf',buffer=pdf))
    expect(p.locator('.creative-studio textarea[name=source]')).to_have_value('[p. 1] Orchids bloom in spring.\n')
    p.locator('.creative-studio input[name=question]').fill('When do orchids bloom?')
    p.locator('.creative-studio .start').click()
    assert 'spring' in p.locator('.creative-studio [name=result]').input_value()
    p.goto('http://127.0.0.1:3000/?studio=audio')
    p.locator('.instrument-tabs').get_by_text('Batch').click()
    assert p.locator('.batch-grid button:visible').count()>0 and not p.locator('.directory-card:visible').count()
    print('RDN PNG, PDF local search and studio filter passed')
