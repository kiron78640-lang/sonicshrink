"""Run against the local preview. Requires Chromium, FFmpeg, Pillow and Playwright."""
from playwright.sync_api import sync_playwright
import shutil,tempfile
from pathlib import Path
import subprocess
from PIL import Image
temp=tempfile.TemporaryDirectory()
root=Path(temp.name)
for name,side in [('Alpine',240),('Tiny',80)]:
 Image.new('RGB',(side,side),'teal').save(root/(name+'.jpg'))
for arg,dest in [('testsrc2=size=320x180:duration=10','Motion.webm'),('sine=frequency=404:duration=38','Equinox.wav')]:
 subprocess.check_call(['ffmpeg','-loglevel','error','-f','lavfi','-i',arg,*(['-c:v','libvpx','-deadline','realtime'] if 'webm' in dest else []),str(root/dest)])
pw=sync_playwright().start()
b=pw.chromium.launch(executable_path=shutil.which('chromium'))
p=b.new_page(viewport=dict(width=1440,height=900))
p.route('https://**',lambda r:r.abort())
def load(path):
 p.goto('http://127.0.0.1:3000/'+path)
 p.wait_for_timeout(440)
p.set_default_timeout(16000)
def download(id):
 with p.expect_download(timeout=15000) as r:p.locator(id).click(timeout=45000)
 return r.value.path()
def duration(path):
 return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=nokey=1:noprint_wrappers=1',str(path)]))
def video():
 load('video-compressor.html')
 p.locator('#videoOnlyInput').set_input_files(root/'Motion.webm')
 p.wait_for_selector('.film canvas[data-frames="9"]')
 h=p.get_by_role('slider',name='Adjust trim start');r=p.locator('.film').bounding_box()
 h.hover();p.mouse.down();p.mouse.move(r['x']+r['width']*.2,r['y']+26,steps=8);p.mouse.up()
 print('Drag',p.locator('#vTrimStartRange').input_value())
 assert p.locator('#vTrimStartRange').input_value()=='2'
 p.get_by_role('slider',name='Adjust trim end').press('Shift+ArrowLeft')
 print('Arrow',p.locator('#vTrimEndRange').input_value())
 assert p.locator('#vTrimEndRange').input_value()=='9'
 p.get_by_text('Full clip',exact=True).click()
 assert p.locator('#vTrimStartRange').input_value()=='0'
 for _ in range(2):h.press('Shift+ArrowRight')
 for _ in range(3):p.get_by_role('slider',name='Adjust trim end').press('Shift+ArrowLeft')
 p.locator('#processBtn').click()
 p.locator('#resultBox').wait_for(timeout=45000)
 f=download('#downloadSingleBtn')
 print('Video',duration(f),f.stat().st_size)
 assert abs(duration(f)-5)<.3
def audio():
 load('mp3-cutter.html')
 p.locator('#audioOnlyInput').set_input_files(root/'Equinox.wav')
 p.locator('#realWaveWrap .studio-ticks').wait_for()
 p.locator('#trimStartRange').fill('2');p.locator('#trimEndRange').fill('13')
 p.locator('#processBtn').click();p.locator('#resultBox').wait_for()
 f=download('#downloadSingleBtn')
 print('Audio',duration(f),f.stat().st_size)
 assert abs(duration(f)-11)<.3
def photo():
 load('?action=photoedit');p.locator('#ulFile').set_input_files(root/'Alpine.jpg')
 for n in ['Portrait','Vivid','Original','Cinema','Mono']:
  item=p.get_by_role('button',name=n,exact=True).and_(p.locator('.look-strip button'))
  item.click()
  assert item.get_attribute('aria-pressed')=='true',n
 p.locator('#ulRun').click();f=download('#ulDownload')
 im=Image.open(f).convert('RGB')
 print('Mono',im.size,im.getpixel((70,70)))
 assert im.size==(240,240) and len(set(im.getpixel((70,70))))==1
def chat():
 load('?review=chat')
 for msg in ['হাই','গান কাটতে চাই','২ মিনিটের ভিডিও ১০ MB চাই','pdf merge kivabe korbo']:
  p.locator('.composer input').fill(msg);p.locator('.composer input').press('Enter');p.wait_for_timeout(200)
  print(msg,p.locator('.reply-bubble').last.inner_text()[:160])
 assert p.locator('.reply-bubble [data-action=pdf-merge]').count()
 assert '512 kbps' in p.locator('.conversation').inner_text()
def zoom():
 load('image-upscaler.html')
 p.locator('#proPhoto').set_input_files(root/'Tiny.jpg')
 p.locator('.local-zoom summary').click()
 for k in [6,8]:
  p.get_by_text('Try '+str(k)+'×',exact=True).click()
  p.locator('.local-zoom a').wait_for(timeout=45000)
  f=download('.local-zoom a')
  print('Zoom',k,Image.open(f).size)
  assert Image.open(f).size==(k*80,k*80)
 p.get_by_text('Try 6×',exact=True).click();p.locator('.local-zoom>button').click()
 assert p.locator('.local-zoom a').is_hidden()
def mobile():
 p.set_viewport_size(dict(width=390,height=844))
 load('video-compressor.html')
 p.locator('#videoOnlyInput').set_input_files(root/'Motion.webm')
 p.wait_for_selector('.film canvas[data-frames="5"]')
 for name in ['Go to timeline','Video settings']:
  p.get_by_text(name,exact=True).click()
  target='.film' if name.startswith('Go') else '#videoControlsPanel'
  bounds=p.locator(target).bounding_box()
  assert 0<bounds['y']<700
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
try:
 for test in (video,mobile,photo,chat,audio,zoom):
  test();print('PASS',test.__name__)
finally:
 b.close();pw.stop();temp.cleanup()
