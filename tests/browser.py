"""Smoke test the built site using Playwright and installed Chromium."""
import re
import shutil
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright


def run():
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="site-dist"))
    Thread(target=server.serve_forever, daemon=True).start()
    root = f"http://127.0.0.1:{server.server_port}/"
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
        page = browser.new_page()
        page.set_default_timeout(8000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("https://**", lambda route: route.abort())
        paths = re.findall(r"<loc>https://weartrendora.com/(.*?)</loc>", Path("sitemap.xml").read_text())
        assert paths
        for path in paths:
            assert page.goto(root + path, wait_until="domcontentloaded").ok
            assert page.url == root + path
        page.goto(root + "audio-compressor.html")
        page.locator("#backHomeBtn").click()
        page.wait_for_url(root)
        page.reload()
        assert page.locator("body").get_attribute("data-route") == "home"
        page.goto(root + "pdf-studio.html#merge")
        page.evaluate("location.hash='rotate'")
        page.wait_for_function("document.querySelector('#run').textContent.includes('Rotate')")
        page.goto(root + "image-resizer.html")
        page.wait_for_function("!!navigator.serviceWorker.controller")
        page.context.set_offline(True)
        page.reload()
        assert page.locator("#resizeWidth").is_visible()
        decision = page.evaluate("ssHybrid.suggest([{size:1000}], 'audio', 90, true, {seconds:10000})")
        assert not decision["cloud"]
        assert not errors, errors
        browser.close()
    server.shutdown()
    print(f"Passed {len(paths)} routes, home navigation, PDF hash, offline cache and routing.")


if __name__ == "__main__":
    run()
