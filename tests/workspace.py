"""Run against preview.mjs with the isolated API, never against production."""
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width, height in [(390,844),(768,1024),(1440,900)]:
        p = browser.new_page(viewport=dict(width=width,height=height))
        p.set_default_timeout(4500)
        p.goto('http://localhost:3000/')
        p.wait_for_selector('meta[name=sonic-preview]', state='attached')
        p.locator('#themeToggleBtn').click()
        p.locator('.launch-strip .hub-mobile' if width<1024 else '.studio-rail button').first.click()
        hub = p.locator('.personal-hub')
        star = hub.locator('[aria-pressed][aria-label^=Favorite]').first
        star.click()
        hub.get_by_text('Favorites',exact=True).click()
        assert star.get_attribute('aria-pressed')=='true'
        hub.get_by_text('Local utilities →').click()
        for label,name,data,result in [
            ('Sensitive text check','sample.txt','a@example.org','1 possible emails'),
            ('Subtitle check & search','sample.srt','1\n00:00:00,000 --> 00:00:02,000\nHello','1 cues')]:
            hub.get_by_text(label).click()
            hub.locator('input[type=file]').set_input_files(dict(name=name,mimeType='text/plain',buffer=data.encode()))
            hub.locator('section button').first.click()
            hub.get_by_text(result).wait_for()
            hub.get_by_text('‹ Local utilities').click()
        p.keyboard.press('Escape')
        p.goto('http://localhost:3000/?action=batch-cutout')
        p.locator('#batch-choose').wait_for()
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        print(width,'passed')
        p.close()
    browser.close()
