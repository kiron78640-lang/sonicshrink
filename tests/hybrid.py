"""Run against the isolated localhost preview. Never send a test file to a remote origin."""
import shutil
from playwright.sync_api import sync_playwright
from subprocess import check_output
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    p=browser.new_page(service_workers='block')
    p.set_default_timeout(10000)
    p.goto('http://127.0.0.1:3000/audio-compressor.html')
    mp3=check_output(['ffmpeg','-loglevel','error','-f','lavfi','-i','sine=frequency=400:duration=15','-b:a','64k','-f','mp3','pipe:1'])
    p.locator('#audioOnlyInput').set_input_files(dict(name='low.mp3',mimeType='audio/mpeg',buffer=mp3))
    p.locator('#realAudioWaveform').wait_for()
    p.locator('#processBtn').click()
    p.locator('#resultBox').wait_for()
    with p.expect_download() as result:
        p.locator('#downloadSingleBtn').click()
    size=result.value.path().stat().st_size
    assert 0<size<len(mp3)
    print('MP3 input and output bytes',len(mp3),size)
    decision=p.evaluate("""()=>{
        const set=(key,value)=>Object.defineProperty(navigator,key,{value,configurable:true});
        const route=(mb,supported=true)=>ssHybrid.suggest([{size:mb*1048576}],'video',90,supported,{standard:true,seconds:60,height:720});
        set('connection',{downlink:1});set('deviceMemory',8);
        const big=route(187.12),edit=route(187,false),over=route(513);
        set('deviceMemory',2);
        const low=route(16);
        set('connection',{saveData:true});
        const saver=route(16);
        set('onLine',false);
        return [big.required&&big.cloud,edit.blocked,over.blocked,low.required&&low.cloud,saver.blocked,route(187).blocked]
    }""")
    assert all(decision),decision
    print('large / unsupported / oversize / low memory / Data Saver / offline',decision)
