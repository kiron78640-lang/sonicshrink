const sonicApiOrigin = document.querySelector("meta[name=sonic-preview]") ? location.origin : ['localhost','127.0.0.1'].includes(location.hostname)
    ? 'http://127.0.0.1:3100' : 'https://api.weartrendora.com';
const ssHybrid = (() => {
  'use strict';
  const MiB = 1048576;
  // Estimates in seconds, never a promise of speed. Retain only rates in this tab.
  const now=()=>Date.now();
  let cooldown=0;
  const rates=new Map();
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  function link(){
    const c=navigator.connection||{};
    return {key:(c.type||'unknown')+'-'+(c.effectiveType||'unknown'), down:Number(c.downlink)||0,
      slow:navigator.onLine===false||c.saveData||/2g|3g/.test(c.effectiveType||'')||
        (c.downlink>0&&c.downlink<4)||c.rtt>500};
  }
  function rate(key) {
    try {
      const v=rates.get(key) || JSON.parse(sessionStorage.getItem('ss.speed.1.'+key));
      if(v && Number.isFinite(v.value) && v.value>0 && now()-v.at<1800000) return v.value;
    } catch {}
    return 0;
  }
  function learn(key,value){
    if(!(value>0&&Number.isFinite(value)))return;
    const old=rate(key), v={value:old?old*.35+value*.65:value,at:now()};
    rates.set(key,v);
    try { sessionStorage.setItem('ss.speed.1.'+key,JSON.stringify(v)); } catch {}
  }
  function remember(kind,seconds,file,elapsed,cloud,timing){
    if(cloud && timing) {
      const net=link().key;
      if(file.size>=MiB && timing.upload>.08)
        learn('up-'+net,clamp(file.size*8/1e6/timing.upload,.1,150));
      if(timing.download>.12&&timing.bytes>=256*1024)
        learn('down-'+net,clamp(timing.bytes*8/1e6/timing.download,.2,300));
    }
    if(!Number.isFinite(seconds)||seconds<12||elapsed<.25)return;
    if(!cloud)learn('local-'+kind,clamp(elapsed/seconds,.002,8));
    else if(timing?.wait>.1)learn('remote-'+kind,clamp(timing.wait/seconds,.002,8));
  }
  let probeRate=0;
  function measured(value){
    if(Number.isFinite(value)&&value>0)probeRate=clamp(value,.005,1);
  }
  function weak(){
    const m=Number(navigator.deviceMemory)||0,c=Number(navigator.hardwareConcurrency)||0;
    return (m>0&&m<=2)||(c>0&&c<=2)||(!m&&/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent||'')&&c<=4);
  }
  function suggest(files,kind,limit,canUseCloud=true,job={}){
    const local=note=>({cloud:false,note});
    if(!files.length)return local('Auto checks your device and connection when you choose a file.');
    // Safety decisions precede speed estimates and are binding on retries.
    if(kind==='video'||kind==='audio'){
      const ram=Number(navigator.deviceMemory)||0;
      const mobile=/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)||navigator.maxTouchPoints>0;
      const limited=weak()||mobile&&(!ram||ram<=4);
      const budget=kind==='video'?(limited?16:mobile?48:90):(limited?8:mobile?24:64);
      const total=files.reduce((sum,f)=>sum+f.size,0);
      const unsafe=total>=budget*MiB || (kind==='audio'&&job.seconds*.37>(limited?64:mobile?140:360))
        || (limited && job.seconds>90);
      const block=note=>({cloud:false,blocked:true,required:true,note});
      if(files.some(f=>f.size>512*MiB))return block('Maximum transfer is 512 MiB per file. Split the file first.');
      if(unsafe){
        if(!canUseCloud)return block('Too large for safe local processing. Choose a standard preset or smaller file.');
        if(navigator.onLine===false||navigator.connection?.saveData)
          return block('Cloud required for this file. Reconnect or turn off Data Saver, then retry.');
        return {cloud:true,required:true,note:'Cloud required for memory safety. Starting uploads your files.'};
      }
    }
    if(!canUseCloud)return local('On this device to keep your settings. No upload.');

    if (navigator.onLine === false) return local('Offline · Processing on this device.');
    if (navigator.connection?.saveData) return local('Data Saver · No upload.');
    const net=link();
    const phone=/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent||'') || navigator.maxTouchPoints>0;
    const cores=Number(navigator.hardwareConcurrency)||0, ram=Number(navigator.deviceMemory)||0;
    const bytes=files.reduce((sum,f)=>sum+f.size,0);
    const powerful=cores>=8 && ram>=8 && typeof Worker==='function';
    const smallJob=files.length===1 && bytes<Math.min(limit,kind==='pdf'?6:kind==='video'?20:10)*MiB &&
      (job.seconds||0)<=(kind==='video'?90:240) && !job.complex;
    const pressure=kind==='audio' && job.seconds*.37>Math.max(180,(ram||4)*100);
    if(kind==='audio'&&smallJob&&bytes<=3*MiB&&!weak()&&!pressure&&typeof Worker==='function')
      return local('Small audio · processing on this device.');
    if(weak() || pressure || (phone && (!powerful || !smallJob))) {
      const upload=rate('up-'+net.key) || net.down*.38;
      const slow=net.slow || (upload>0 && bytes*8/1e6/upload>30);
      return {cloud:true,required:true,note:slow?'Slow connection. Starting will upload your file.':'Starting will upload your file for processing.'};
    }
    if(phone)return local('On this device. No upload needed.');
    if(kind!=='pdf'&&files.length>1)return local('On this device to avoid repeated batch uploads.');
    if(cooldown>now())return local('Cloud temporarily paused after a previous attempt.');
    if(net.slow)return local('Offline, Data Saver or slow connection.');
    const small=(ram>0&&ram<=4)||(cores>0&&cores<=4);
    const tiny=(ram>0&&ram<=2)||(cores>0&&cores<=2);
    const mib=bytes/MiB;
    const offer={cloud:true,note:'Fast Cloud selected. Starting uploads the full file'+(files.length>1?'s':'')+'.'};
    const here=local('On this device. No upload needed.');
    const up=rate('up-'+net.key) || (net.down?clamp(net.down*.38,1.2,8):3);
    const down=rate('down-'+net.key) || net.down || 6;
    const sec=Number.isFinite(job.seconds)?job.seconds:0;
    const type=job.extract?'extract':kind;
    const history=rate('local-'+(job.standard?'video-'+job.height:type));
    const learned=type==='audio'?(probeRate&&history?probeRate*.65+history*.35:probeRate||history):history;
    const transfer=bytes*8/1e6/up;
    // Consistent with the in-flight upload guard.
    if(transfer>(type==='audio'&&learned>.14?55:30))return local('On this device to avoid a long upload.');
    if(kind==='pdf'){
      // Small merges, rotations and page copies are usually cheap locally.
      if(!small || mib<(tiny?10:17) || transfer>22 || !net.down && !rate('up-'+net.key))return here;
      return offer;
    }
    if(sec<=0 || !cores&&!ram&&!learned)return here;
    let localTime,remoteTime,returnMbit;
    if(kind==='audio'||job.extract){
      if(sec<45)return here;
      // Use measured times once this tab has finished a similar encode.
      const initial=small ? .115 : .055;
      const pressure=sec*(job.extract?0.16:0.37)>(tiny?145:small?265:530);
      localTime=sec*(learned||initial)*(pressure?1.6:1);
      remoteTime=sec*(rate('remote-'+type)||.038);
      returnMbit=sec*(job.kbps||128)/1000;
    }else{
      // API availability cannot establish hardware acceleration.
      if(sec<8 || (mib<4&&sec<30))return here;
      const scale=job.height===480 ? .75 : job.height===1080?1.4:1;
      localTime=sec*(learned||1.05);
      remoteTime=sec*(rate('remote-'+(job.standard?'video-'+job.height:type))||.39*scale);
      returnMbit=Math.max(bytes*8/1e6*.45,sec*1.2*scale);
    }
    const cloudTime=1.3+transfer+remoteTime+returnMbit/down;
    const estimate = 'Estimated '+Math.ceil(localTime)+'s on device · '+Math.ceil(cloudTime)+'s in Cloud.';
    here.note += ' '+estimate;
    offer.note += ' '+estimate;
    if(cloudTime>95 || cloudTime+2>=localTime*.82)return here;
    return offer;
  }
  function videoLink(speed){
    if(Number.isFinite(speed)&&speed>0)learn('video-link-'+link().key,clamp(speed,.1,1000));
  }
  function pauseCloud(){cooldown=now()+60000;}
  async function available(signal,probe=false,heavy=false) {
    if(signal?.aborted||(!probe&&link().slow)||navigator.onLine===false||navigator.connection?.saveData||cooldown>now()||typeof fetch!=='function')return false;
    const test=new AbortController();
    const stop=()=>test.abort();
    const timeout=setTimeout(stop,probe?3000:1600);
    signal?.addEventListener('abort',stop,{once:true});
    try{
      const r=await fetch(sonicApiOrigin+(document.querySelector('meta[name="sonic-preview"]')?'/v1/health':'/'),{method:'GET',credentials:'same-origin',
        cache:'no-store',redirect:'error',signal:test.signal});
      if(!r.ok)return false;
      const j=await r.json();
      if (signal?.aborted || j.status !== 'ok') return false;
      if (j.capacity) return j.capacity[heavy ? 'heavy' : 'light'] === true;
      return j.queue?.admitted===0 &&
        j.queue?.waiting===0 && j.queue?.active===0;
    }catch{return false;}
    finally{clearTimeout(timeout);signal?.removeEventListener('abort',stop);}
  }
  function mount(rootId, toggleId, label, recommendation, announce) {
    const root=document.getElementById(rootId), toggle=document.getElementById(toggleId);
    const header=document.createElement('div');
    header.className='ss-hybrid-head';
    header.innerHTML='<span class="ss-engine-title"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 10-13h-8l1-7Z"/></svg> Processing</span><span class="ss-route-status"></span>';
    const badge=header.lastElementChild;
    const info=document.createElement('div');info.className='ss-decision';info.setAttribute('aria-live','polite');
    let forced=false;
    function choose() {
      return forced ? {cloud:true,required:true,note:''} : recommendation();
    }
    root.classList.add('ss-hybrid');
    root.prepend(header,info);
    function refresh(){
      const d=choose();
      badge.textContent=d.cached?'Saved result':d.blocked?'Paused':d.cloud?'Cloud':d.ready?'On device':'';
      info.textContent=d.note;info.hidden=!d.note;
      root.dataset.engine=forced?'cloud':'smart';
      announce?.(d.cloud,forced);
    }
    function reset(only=false){forced=only;toggle.checked=forced;refresh();}
    reset();
    return {reset,refresh,choose,get mode(){return forced?'cloud':'smart'},candidate:()=>!forced&&choose().cloud};
  }
  return Object.freeze({weak,measured,suggest,mount,remember,available,pauseCloud,videoLink});
})();

const ssBundledApi = (() => {
'use strict';
// SonicShrink Pro · browser ES module. Uploads only on explicit processMedia calls.
const API_BASE = sonicApiOrigin;
const MiB = 1024 * 1024;
const routes = new Map([
  ['/compress',       ['audio', 90, 'mp3']],
  ['/process-audio',  ['audio', 90, 'mp3']],
  ['/video-to-mp3',   ['video', 90, 'mp3']],
  ['/compress-video', ['video', 90, 'mp4']],
  ['/video-to-gif',   ['video', 90, 'gif']],
  ['/process-pdf',    ['pdf',   25, 'pdf']],
  ['/merge-pdf',      ['pdfs',  12, 'pdf']]
]);
const types = {zip:'application/zip', mp3:'audio/mpeg', mp4:'video/mp4', gif:'image/gif', pdf:'application/pdf',
  png:'image/png', jpg:'image/jpeg', txt:'text/plain'};
const LIMITS = Object.freeze(Object.fromEntries(
  [...routes].map(([path, [, size]]) => [path, size * MiB])
));

function check(ok, message) {
  if (!ok) throw new Error(message);
}
function abortError() { return new DOMException('Cancelled.', 'AbortError'); }
function checkAbort(signal) { if (signal?.aborted) throw abortError(); }
function listOf(files) {
  if (files instanceof Blob) return [files];
  if (Array.isArray(files) || (typeof FileList !== 'undefined' && files instanceof FileList)) {
    return Array.from(files);
  }
  return [];
}

// All settings are checked before any upload. The server remains authoritative.
function validateFiles(endpoint, files) {
  check(routes.has(endpoint), 'Unknown SonicShrink endpoint.');
  const input = listOf(files);
  const [field, limit] = routes.get(endpoint);
  check(input.length, 'Select a file first.');
  if (field === 'pdfs') check(input.length >= 2 && input.length <= 4, 'Cloud merge needs 2 to 4 PDFs.');
  else check(input.length === 1, 'Choose one file per request.');
  for (const file of input) {
    check(file instanceof Blob && file.size > 0, 'Select a non-empty file.');
    // Multipart fileSize can fire as soon as this boundary is reached.

    if (field.startsWith('pdf')) {
      check(file.type === 'application/pdf' || /\.pdf$/i.test(file.name || ''), 'Select PDF files only.');
    }
  }
  return input;
}

function optionsFor(path, params) {
  const data = Object.create(null);
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value == null || value === '') continue;
    data[key] = typeof value === 'boolean' ? String(+value) : String(value);
  }
  let fields = [];
  const choice = (key, allowed) => {
    if (data[key] !== undefined) check(allowed.includes(data[key]), 'Unsupported ' + key + ' for Cloud.');
  };
  const range = (key, lo, hi) => {
    const v = data[key];
    if (v !== undefined) check(/^\d+(?:\.\d+)?$/.test(v) && +v >= lo && +v <= hi,
      'Cloud ' + key + ' must be between ' + lo + ' and ' + hi + '.');
  };
  const page = key => check(/^[1-9]\d{0,3}$/.test(data[key] || ''), 'Choose a page between 1 and 9999.');
  if (routes.get(path)[2] === 'mp3') {
    fields = ['bitrate'];
    choice('bitrate', '32k 48k 64k 80k 96k 112k 128k 160k 192k 224k 256k 320k'.split(' '));
    if (path === '/process-audio') {
      fields.push('start','duration','volume','speed','fadeIn','fadeOut','normalize','mono','denoise');
      range('start',0,3600); range('duration',1,600); range('speed',0.5,2); range('volume',0.25,3);
      range('fadeIn',0,10); range('fadeOut',0,10);
      for (const k of ['mono','denoise','normalize']) choice(k,['0','1']);
      check(!+data.fadeOut || data.duration !== undefined, 'Choose a duration for fade out.');
      if (data.duration) check((+data.fadeIn || 0) + (+data.fadeOut || 0) <= data.duration / (data.speed || 1),
        'Fade time exceeds the output duration.');
    }
  } else if (path === '/compress-video') {
    fields = ['quality']; choice('quality',['480','720','1080']);
  } else if (path === '/video-to-gif') {
    fields = ['width','fps','start','duration'];
    choice('width',['240','320','480']); choice('fps',['8','10','12','15']);
    range('start',0,3600); range('duration',1,10);
  } else if (path === '/process-pdf') {
    fields = ['action'];
    const action = data.action || 'optimize';
    choice('action',['optimize','compress','text','extract','rotate','image','split','lock','unlock','repair','ocr']);
    if (action === 'split') {
      fields.push('pagesPerFile');
      check(/^[1-9]\d{0,2}$/.test(data.pagesPerFile ?? '1') && +(data.pagesPerFile ?? 1) <= 200,
        'Enter 1 to 200 pages per file.');
    } else if (action === 'ocr') {
      fields.push('lang'); choice('lang',['eng', 'ben', 'hin', 'tam', 'tel', 'mar', 'guj', 'urd', 'fra', 'spa', 'deu', 'ara']);
    } else if (action === 'lock' || action === 'unlock') {
      fields.push('password');
      const min = action === 'lock' ? 4 : 1;
      check(/^[\x21-\x7e]+$/.test(data.password || '') && data.password.length >= min && data.password.length <= 64,
        'Use ' + min + ' to 64 printable ASCII characters without spaces.');
    } else if (action === 'compress') {
      fields.push('quality'); choice('quality',['extreme','balanced','high']);
    } else if (action === 'extract') {
      fields.push('from','to'); page('from');
      if ('to' in data) {
        page('to'); check(+data.to >= +data.from && data.to - data.from < 200, 'Choose 1 to 200 consecutive pages.');
      }
    } else if (action === 'rotate') {
      fields.push('angle'); choice('angle',['90','180','270']);
    } else if (action === 'image') {
      fields.push('page','format','resolution');
      if ('page' in data) page('page');
      choice('format',['png','jpg']); choice('resolution',['800','1200','1600','2000']);
    }
  }
  for (const key of Object.keys(data)) check(fields.includes(key), 'Unsupported setting for this tool: ' + key);
  return data;
}

function validateRequest({endpoint, files, fieldName, params}) {
  const list = validateFiles(endpoint, files);
  const [field,,defaultExt] = routes.get(endpoint);
  check(fieldName === undefined || fieldName === field, 'Expected the file field "' + field + '".');
  const options = optionsFor(endpoint, params);
  const ext = options.action === 'split' ? 'zip' : options.action === 'image' ? (options.format || 'png') :
    options.action === 'text' ? 'txt' : defaultExt;
  return {list, field, options, ext};
}

function retryDelay(header) {
  if (!header?.trim()) return null;
  const raw = header.trim();
  if (/^\d+$/.test(raw)) return Number(raw);
  const date = Date.parse(raw);
  return Number.isFinite(date) ? Math.max(0, Math.ceil((date - Date.now()) / 1000)) : null;
}
function pause(ms, signal) {
  return new Promise((resolve, reject) => {
    checkAbort(signal);
    const cancel = () => { clearTimeout(timer); reject(abortError()); };
    const timer = setTimeout(() => { signal?.removeEventListener('abort', cancel); resolve(); }, ms);
    signal?.addEventListener('abort', cancel, {once:true});
  });
}
function fileName(name, ext) {
  const stem = (name || '').split(/[\\/]/).pop().replace(/[\x00-\x1f\x7f<>:"|?*\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/\.[^.]*$/, '').trim().slice(0,128);
  return (stem && !/^\.+$/.test(stem) ? stem : 'sonicshrink-output') + '.' + ext;
}
function notify(fn, ...args) {
  try { fn?.(...args); } catch (e) { console.warn('SonicShrink UI callback failed', e); }
}
// Only relocate a conventional single-mdat MP4 with bounded, self-contained sample tables.
async function fastMovie(file){
  if(typeof file.slice!=='function'||file.size>0xffffffff)return null;
  try{
    const atom=(v,p)=>String.fromCharCode(...new Uint8Array(v.buffer,v.byteOffset+p+4,4));
    let mdat,moov,pos=0;
    for(let n=0;pos<file.size&&n<32;n++){
      const h=new DataView(await file.slice(pos,pos+8).arrayBuffer());
      const type=atom(h,0),size=h.getUint32(0);
      if(size<8||pos+size>file.size||(!pos&&type!=='ftyp'))return null;
      if(type==='mdat'&&!mdat)mdat={pos,size};
      else if(type==='moov'&&!moov)moov={pos,size};
      else if(!['free','wide','skip','ftyp'].includes(type))return null;
      pos+=size;
    }
    if(!mdat||!moov||pos!==file.size||moov.size>4194304)return null;
    if(moov.pos<mdat.pos)return file;
    if(moov.pos+moov.size!==file.size)return null;
    const buf=await file.slice(moov.pos).arrayBuffer(),v=new DataView(buf);
    let tables=0,boxes=0;
    function walk(p,end,depth){
      while(p<end){
        const size=v.getUint32(p),type=atom(v,p);
        if(++boxes>5000||size<8||p+size>end||depth>5)throw Error();
        if(['trak','mdia','minf','stbl'].includes(type))walk(p+8,p+size,depth+1);
        if(['mvex','saio','senc','cmov'].includes(type))throw Error();
        if(type==='stco'||type==='co64'){
          const step=type==='stco'?4:8,count=v.getUint32(p+12);
          if(depth!==4||size!==16+step*count||!count)throw Error();
          tables++;
          for(let i=p+16;i<p+size;i+=step){
            if(step===8&&v.getUint32(i)!==0)throw Error();
            const k=i+step-4,value=v.getUint32(k);
            if(value<mdat.pos+8||value>=mdat.pos+mdat.size)throw Error();
            v.setUint32(k,value+moov.size);
          }
        }
        p+=size;
      }
    }
    walk(8,buf.byteLength,0);
    if(!tables)return null;
    return new Blob([file.slice(0,mdat.pos),buf,file.slice(mdat.pos,moov.pos)],{type:'video/mp4'});
  }catch{return null;}
}

async function transferFiles(endpoint,list,signal,progress,budget,quality,duration,retries=0,onStatus){
  const prepared=endpoint==='/compress-video'&&quality&&list.length===1?await fastMovie(list[0]):null;
  let live=false;
  let token,finished=0;
  const total=list.reduce((n,f)=>n+f.size,0);
  async function send(path,body,headers={}){
    checkAbort(signal);
    const controller=new AbortController();
    const abort=()=>controller.abort();
    const probing=budget>0 && (path==='start'||finished<8388608);
    const slow=()=>Object.assign(Error('Video transfer timeout'),{code:'SLOW_UPLOAD',step:path});
    const timer=setTimeout(abort,probing?(path==='start'?5000:Math.max(5000,Math.min(10000,3000*budget*4194304/total))):90000);
    signal?.addEventListener('abort',abort,{once:true});
    try{
      const r=await fetch(API_BASE+'/transfer/'+path,{method:'POST',credentials:'same-origin',redirect:'error',
        signal:controller.signal,headers:{'Content-Type':token?'application/octet-stream':'application/json',
        ...(token?{'X-Sonic-Transfer':token}:{}),...headers},body});
      if(!r.ok){
        const reason=r.headers.get('X-Sonic-Error');
        const message=({
          'preview-origin':'Preview address mismatch. Check the gateway origin.',
          'preview-offline':'Preview media server is offline. Start the API on port 3100.',
          'transfer-active':'An upload is already active. Finish it or wait for it to expire.'
        })[reason] || ({
          401:'Reopen the signed-in preview.',403:'Access denied. Check the preview gateway.',
          404:'Large uploads are not available on this server.',409:'Upload expired or offset mismatch. Restart the upload.',
          413:'This server rejected the upload size.',429:'Too many requests. Try again later.',
          503:'Media server is busy. Retry shortly.',507:'Server storage is busy. Retry later.'
        })[r.status] || 'Try again later.';
        const retryAfter=retryDelay(r.headers.get('Retry-After'));
        throw Object.assign(Error('Upload '+(path==='start'?'setup':'part '+(1+Math.floor(finished/partSize)))+
          ' (HTTP '+r.status+'). '+message),{status:r.status,retryAfter,reason});
      }
      if(path==='part')live=r.headers?.get?.('X-Sonic-Stream')==='1';
      return path==='start'?await r.json():null;
    }catch(e){checkAbort(signal);if(probing&&e.name==='AbortError')throw slow();if(e.name==='TypeError')throw Object.assign(Error(path==='start'?'Unable to reach the upload server. Check your connection and retry.':'Connection lost during upload. Retry with the selected file.'),{code:'NETWORK'});if(e.name==='AbortError')throw Object.assign(Error('Upload timed out. Try again.'),{code:'TIMEOUT'});throw e}
    finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
  }
  let partSize=4194304;
  try{
    notify(progress,{stage:'uploading',percent:0,attempt:1});
    let init;
    for(let attempt=0; ;attempt++){
      try{
        init=await send('start',JSON.stringify({endpoint,chunk:document.querySelector('meta[name=sonic-preview]')?786432:undefined,sizes:list.map(f=>f.size),streamQuality:prepared?quality:undefined}));
        break;
      }catch(err){
        // Never retry ambiguous creation (lost response) or replay completed jobs.
        if(attempt>=retries || err.reason || ![429,503].includes(err.status))throw err;
        const wait=Math.max(1,err.retryAfter??10);
        if(wait>30)throw err;
        notify(onStatus,'Upload busy. Retrying in '+wait+'s.',{status:err.status,waitSec:wait,retry:attempt+1});
        await pause(wait*1000,signal);
      }
    }
    if(!/^[a-f0-9]{64}$/.test(init.token)||![4194304,786432].includes(init.block))throw Error('Invalid transfer response');
    partSize=init.block;token=init.token;
    if(init.stream&&prepared)list=[prepared];
    const began=Date.now();let firstPart=0;
    for(const [i,file] of list.entries())for(let off=0;off<file.size;off+=init.block){
      const part=file.slice(off,off+init.block);
      const headers = {'X-Sonic-Index':String(i),'X-Sonic-Offset':String(off)};
      try {
        await send('part', part, headers);
      } catch (err) {
        checkAbort(signal);
        const interrupted=[429,502,503,504].includes(err.status)&&!err.reason;
        if (!(interrupted || err instanceof TypeError || ['NETWORK','TIMEOUT'].includes(err.code))) throw err;
        if(interrupted){
          const wait=Math.max(1,err.retryAfter??2);
          if(wait>30||!retries)throw err;
          notify(onStatus,'Checking interrupted upload in '+wait+'s.',{status:err.status,waitSec:wait,retry:1});
          await pause(wait*1000,signal);
        }
        const readStatus = () => fetch(API_BASE+'/transfer/status', {
          headers:{'X-Sonic-Transfer':token}, credentials:'same-origin', redirect:'error',
          signal:AbortSignal.any([signal || new AbortController().signal, AbortSignal.timeout(5000)])
        }).catch(() => null);
        checkAbort(signal);
        let status=await readStatus();
        if(status?.headers.get('X-Sonic-Error')==='transfer-writing'){
          await pause(1000,signal);
          status=await readStatus();
        }
        checkAbort(signal);
        if (!status?.ok) throw err;
        const {remaining} = await status.json();
        if (remaining === total - finished) await send('part', part, headers);
        else if (remaining !== total - finished - part.size) throw err;
      }
      finished+=part.size;
      if(budget>0 && finished<=2*init.block && finished<total){
        const elapsed=Math.max(.001,(Date.now()-began)/1000);
        if(!firstPart)firstPart=elapsed;
        // Include first-part startup only once. Use the second transfer for steady state.
        const steady=finished===init.block?elapsed:Math.max(.001,elapsed-firstPart);
        const projected=elapsed+steady*(total-finished)/init.block;
        const allowance=live&&duration?Math.max(budget,Math.min(82,duration*.99)):budget;
        if(projected>allowance*(finished===init.block?2.5:1))
          throw Object.assign(Error('Slow video upload'),{code:'SLOW_UPLOAD',projected,mbps:init.block*8/1e6/steady});
      }
      notify(progress,{stage:'uploading',percent:Math.min(99,Math.floor(finished*100/total)),attempt:1,live});
    }
    return token;
  }catch(e){releaseTransfer(token);throw e}
}
function releaseTransfer(token){
  if(token)fetch(API_BASE+'/transfer/cancel',{method:'POST',credentials:'same-origin',redirect:'error',headers:{'X-Sonic-Transfer':token}}).catch(()=>{});
}

function transmit(endpoint, body, ext, attempt, {signal, onProgress, timeoutMs, autoUploadGuard, token,options,transferStart}) {
  return new Promise((resolve, reject) => {
    checkAbort(signal);
    const xhr = new XMLHttpRequest();
    let settled = false, uploaded = false;
    const started=transferStart||Date.now();
    let sent=0, first=0, watch, fraction=0;
    xhr.onreadystatechange=()=>{if(xhr.readyState===2&&!first)first=Date.now()};
    const emit = (stage, percent) => {
      if (!settled && !signal?.aborted) notify(onProgress, {stage, percent, attempt});
    };
    const end = (err, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(watch);
      signal?.removeEventListener('abort', abort);
      if (err) reject(err); else resolve(value);
    };
    const abort = () => { xhr.abort(); end(abortError()); };
    xhr.open('POST', API_BASE + endpoint, true);
    if(token){xhr.setRequestHeader('X-Sonic-Transfer',token);xhr.setRequestHeader('Content-Type','application/json');}
    xhr.responseType = 'blob';
    xhr.timeout = timeoutMs;
    xhr.upload.onprogress = e => {
      if (e.lengthComputable && e.total) fraction=e.loaded/e.total;
      if (!token && e.lengthComputable && e.total && !uploaded) emit('uploading', Math.min(99, Math.floor(e.loaded * 100 / e.total)));
    };
    xhr.upload.onload = () => { sent=Date.now(); clearTimeout(watch); uploaded = true; emit('uploading', 100); emit('processing', 100); };
    xhr.onprogress = e => {
      if (xhr.status === 200) emit('downloading',e.lengthComputable&&e.total?Math.floor(100*e.loaded/e.total):null);
    };
    xhr.onabort = () => end(abortError());
    xhr.onerror = () => end(Object.assign(new Error('Cannot reach Cloud. Check your connection later.'),{code:'NETWORK'}));
    xhr.ontimeout = () => end(Object.assign(new Error('Cloud timed out. Try a smaller file later.'),{code:'TIMEOUT'}));
    xhr.onload = async () => {
      try {
        const blob = xhr.response;
        if (xhr.status !== 200) {
          const retryAfter = [429,503].includes(xhr.status) ? retryDelay(xhr.getResponseHeader('Retry-After')) : null;
          let message = 'Cloud request failed (HTTP ' + xhr.status + ').';
          try {
            const parsed = JSON.parse(await blob.slice(0,4096).text());
            if (typeof parsed.error === 'string' && !body.has('password')) message = parsed.error.slice(0,240);
          } catch {}
          if(xhr.status===401)message='Session expired (401). Reopen the signed-in preview and retry.';
          else if (body.has('password')) message = xhr.status === 429 || xhr.status === 503
            ? 'Server busy. Re-enter your password and try later.'
            : (body.get('action') === 'unlock' ? 'Could not unlock this PDF. Check the password and file.' : 'Could not protect this PDF. Check the file and password.');
          throw Object.assign(new Error(message), {status:xhr.status, retryAfter});
        }
        const mime = (xhr.getResponseHeader('Content-Type') || '').split(';')[0].trim().toLowerCase();
        check(blob?.size > 0 && mime === types[ext], 'Unexpected or empty Cloud output. Download stopped.');
        // Production CORS exposes Retry-After, but can hide Content-Disposition.
        const disposition = /(?:^|\r?\n)content-disposition:/i.test(xhr.getAllResponseHeaders?.() || '') ? xhr.getResponseHeader('Content-Disposition') : '';
        const name = /filename\s*=\s*"?([^";]+)/i.exec(disposition)?.[1];
        const filename = fileName(name || (endpoint === '/merge-pdf' ? 'sonicshrink-merged' : ''), ext);
        const done=Date.now();
        const timing=sent&&first>=sent&&attempt===1?{upload:(sent-started)/1000,
          wait:(first-sent)/1000,download:(done-first)/1000,bytes:blob.size}:null;
        if(timing&&['/compress-video','/compress','/process-audio','/video-to-mp3'].includes(endpoint)){
          const server=xhr.getResponseHeader('Server-Timing')||'';
          const pipeline=/pipeline;dur=([0-9.]+)/i.exec(server);
          if(pipeline){
            timing.overlap=true;
            timing.pipeline=Number(pipeline[1])/1000;
          }
          const match=/ffmpeg;dur=([0-9.]+)/i.exec(server);
          if(match&&Number.isFinite(+match[1]))timing.ffmpeg=+match[1]/1000;
        }
        end(null, {blob, filename,timing});
      } catch (error) { end(error); }
    };
    signal?.addEventListener('abort', abort, {once:true});
    if(!token)emit('uploading', 0);
    if(autoUploadGuard&&!settled){
      // Re-evaluate slow starts once. Don't abandon a file close to finishing.
      watch=setTimeout(()=>{
        if(settled||uploaded||first||fraction>=.16)return;
        end(Object.assign(new Error('Slow upload stopped.'),{code:'SLOW_UPLOAD'}));
        xhr.abort();
      },5500);
    }
    if (!settled) try { xhr.send(token?JSON.stringify(options):body); } catch (err) { end(err); }
  });
}

async function processMedia(input = {}) {
  const {endpoint, signal, maxRetries = 2, timeoutMs = 120000, onStatus, onProgress} = input;
  checkAbort(signal);
  check(Number.isInteger(maxRetries) && maxRetries >= 0 && maxRetries <= 2, 'Choose 0 to 2 retries.');
  check(Number.isInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 600000, 'Invalid request timeout.');
  const {list, field, options, ext} = validateRequest(input);
  const form = new FormData();
  for (const file of list) {
    if (field.startsWith('pdf')) check(await file.slice(0,5).text() === '%PDF-', 'Invalid PDF header.');
    checkAbort(signal);
    form.append(field, file, file.name || 'input.' + (field.startsWith('pdf') ? 'pdf' : 'bin'));
  }
  for (const [key,value] of Object.entries(options)) form.append(key,value);
  if(list.some(f=>f.size>=LIMITS[endpoint])){
    const transferStart=Date.now();
    const token=await transferFiles(endpoint,list,signal,onProgress,endpoint==='/compress-video'&&input.autoUploadGuard?input.videoBudget:0,options.quality,input.videoDuration,form.has('password')?0:maxRetries,onStatus);
    try{
      for(let attempt=1;;attempt++){
        try{
          const result=await transmit(endpoint,form,ext,attempt,{signal,onProgress,timeoutMs,token,options,transferStart});
          checkAbort(signal);
          notify(onProgress,{stage:'done',percent:100,attempt});
          return result;
        }catch(err){
          checkAbort(signal);
          // Retry admission only. Never replay a consumed job or send the bytes again.
          const wait=Math.max(1,err.retryAfter ?? (err.status===429?60:10));
          if(attempt>maxRetries || form.has('password') || ![429,503].includes(err.status) || wait>120)throw err;
          notify(onStatus,'Upload complete. Retrying processing in '+wait+'s.',{status:err.status,waitSec:wait,retry:attempt});
          await pause(wait*1000,signal);
          const state=await fetch(API_BASE+'/transfer/status',{
            headers:{'X-Sonic-Transfer':token},credentials:'same-origin',redirect:'error',cache:'no-store',
            signal:AbortSignal.any([signal || new AbortController().signal,AbortSignal.timeout(5000)])
          }).then(r=>r.ok?r.json():null).catch(()=>null);
          checkAbort(signal);
          if(state?.remaining!==0)throw err;
        }
      }
    }catch(e){releaseTransfer(token);throw e;}
  }
  for (let attempt = 1; ; attempt++) {
    try {
      const result = await transmit(endpoint, form, ext, attempt, {signal,onProgress,timeoutMs,autoUploadGuard:input.autoUploadGuard===true});
      checkAbort(signal);
      notify(onProgress, {stage:'done',percent:100,attempt});
      return result;
    } catch (err) {
      checkAbort(signal);
      if (form.has('password') || ![429,503].includes(err.status) || attempt > maxRetries) throw err;
      const seconds = err.retryAfter ?? (err.status === 429 ? 60 : 10);
      // Do not shorten Retry-After. Hand very long waits back to the user.
      if (seconds > 120) throw Object.assign(new Error('Cloud is busy. Try again later.'), {status:err.status,retryAfter:seconds});
      const wait = Math.max(1, seconds);
      notify(onStatus, (err.status === 429 ? 'Rate limit reached.' : 'Server busy.') +
        ' Retrying in ' + wait + 's (' + attempt + '/' + maxRetries + ').',
        {status:err.status, waitSec:wait, retry:attempt});
      await pause(wait * 1000, signal);
    }
  }
}

// Call from a user action. The studios keep their existing preview + Download buttons.
function triggerDownload(blob, filename) {
  const ext = Object.keys(types).find(k => types[k] === blob?.type?.split(';')[0].toLowerCase());
  check(blob?.size && ext, 'Select a valid output to download.');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName(filename, ext);
  try { document.body.append(a); a.click(); }
  finally { a.remove(); setTimeout(() => URL.revokeObjectURL(url),60000); }
}

return Object.freeze({LIMITS, validateFiles, validateRequest, processMedia, triggerDownload});
})();
