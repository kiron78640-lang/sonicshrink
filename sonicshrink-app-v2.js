/* SonicShrink auto15. Keep the processing engine and upload client in the same script as their callers. */
// Privacy-first routing. Smart mode never uploads based on device hints alone.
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
    if(!canUseCloud)return local('On this device to keep your settings. No upload.');

    const protectedJob=weak() || (kind==='audio' && job.seconds*.37>Math.max(180,(navigator.deviceMemory||4)*100));
    if(protectedJob)return {cloud:true,required:true,note:'Automatic · Upload starts only when you press the button.'};
    if(kind!=='pdf'&&files.length>1)return local('On this device to avoid repeated batch uploads.');
    const net=link();
    if(cooldown>now())return local('Cloud temporarily paused after a previous attempt.');
    const linkInfo=navigator.connection||{};
    const probeVideo=kind==='video'&&job.standard&&files.length===1&&files[0].size>=90*MiB&&job.seconds>=30;
    if(probeVideo){
      if(navigator.onLine===false)return local('Offline.');
      if(linkInfo.saveData)return local('Data Saver enabled.');
    }else if(net.slow)return local('Offline, Data Saver or slow connection.');
    const cores=Number(navigator.hardwareConcurrency)||0, ram=Number(navigator.deviceMemory)||0;
    const small=(ram>0&&ram<=4)||(cores>0&&cores<=4);
    const tiny=(ram>0&&ram<=2)||(cores>0&&cores<=2);
    const bytes=files.reduce((s,f)=>s+f.size,0), mib=bytes/MiB;
    const offer={cloud:true,note:'Auto selected Oracle Cloud. Starting uploads the full file'+(files.length>1?'s':'')+'.'};
    const here=local('On this device. No upload needed.');
    const up=rate('up-'+net.key) || (net.down?clamp(net.down*.38,1.2,8):3);
    const down=rate('down-'+net.key) || net.down || 6;
    const sec=Number.isFinite(job.seconds)?job.seconds:0;
    const type=job.extract?'extract':kind;
    const history=rate('local-'+(job.standard?'video-'+job.height:type));
    const phone=/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent||'')||navigator.maxTouchPoints>1;
    const learned=type==='audio'?(probeRate&&history?probeRate*.65+history*.35:probeRate||history):history;
    const transfer=bytes*8/1e6/up;
    // Large standard videos use the actual first two chunks as an upload estimate.
    if(kind==='video' && job.standard && mib>=90 && sec>=30 && files.length===1){
      const hardware=!!(window.VideoEncoder&&window.VideoDecoder&&window.Worker);
      const factor=job.height===1080?1.65:job.height===480?.65:1;
      // A browser network hint is not a speed test. Only use measured
      // download throughput as a hard cost for mobile video routing.
      const localSecs=sec*(history || (phone?(small?1.55:1.30):hardware?.35:1.12));
      const observedRemote=rate('remote-video-'+job.height);
      const compute=sec*(observedRemote||.34*factor);
      const measuredDown=rate('down-'+net.key);
      const receive=measuredDown?sec*(job.height===1080?4.8:job.height===480?1.4:2.6)/measuredDown:localSecs*.14;
      // When cloud and phone estimates overlap, allow one mobile trial
      // to measure this preset. Prefer local on ties once both have been measured.
      const tolerance=phone&&!observedRemote ? (history?1.02:1.10) : .95;
      const budget=Math.min(localSecs*tolerance-compute-receive-2,120);
      const possibleOverlap=phone?Math.min(82,sec*.99,localSecs-receive-4):0;
      if(compute>78)return local('Estimated Cloud encoding time is near the server timeout.');
      if(budget<=0&&possibleOverlap<=0)return local('Estimated encoding and download time favor this device.');
      const prior=rate('video-link-'+net.key);
      if(prior && bytes*8/1e6/prior>Math.max(budget,possibleOverlap))return local('Recent upload '+prior.toFixed(1)+' Mbps favors this device.');
      return {...offer,videoBudget:Math.max(1,budget),videoDuration:possibleOverlap>0?possibleOverlap/.99:0,note:'Start uploads video to Cloud. If the first chunks are slow, processing continues on this device.'};
    }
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
      // Before a local measurement, be conservative on mobile. Never infer upload from 5G alone.
      const initial=phone ? (small ? .205 : .15) : (small ? .115 : .055);
      const pressure=sec*(job.extract?0.16:0.37)>(tiny?145:small?265:530);
      localTime=sec*(learned||initial)*(pressure?1.6:1);
      remoteTime=sec*(rate('remote-'+type)||.038);
      returnMbit=sec*(job.kbps||128)/1000;
    }else{
      const hardware=!!(window.VideoEncoder&&window.VideoDecoder&&window.Worker);
      if(sec<8 || (mib<4&&sec<30))return here;
      const scale=job.height===480 ? .75 : job.height===1080?1.4:1;
      localTime=sec*(learned||(hardware?(tiny ? .93 : small ? .58 : .26):1.05));
      remoteTime=sec*(rate('remote-'+type)||.39)*scale;
      returnMbit=Math.max(bytes*8/1e6*.45,sec*1.2*scale);
    }
    const cloudTime=1.3+transfer+remoteTime+returnMbit/down;
    if(cloudTime>95 || cloudTime+2>=localTime*.82)return here;
    return offer;
  }
  function videoLink(speed){
    if(Number.isFinite(speed)&&speed>0)learn('video-link-'+link().key,clamp(speed,.1,1000));
  }
  function pauseCloud(){cooldown=now()+60000;}
  async function available(signal,probe=false) {
    if(signal?.aborted||(!probe&&link().slow)||navigator.onLine===false||navigator.connection?.saveData||cooldown>now()||typeof fetch!=='function')return false;
    const test=new AbortController();
    const stop=()=>test.abort();
    const timeout=setTimeout(stop,probe?3000:1600);
    signal?.addEventListener('abort',stop,{once:true});
    try{
      const r=await fetch('https://api.weartrendora.com/',{method:'GET',credentials:'omit',
        cache:'no-store',redirect:'error',signal:test.signal});
      if(!r.ok)return false;
      const j=await r.json();
      return !signal?.aborted && j.status==='ok' && j.queue?.admitted===0 &&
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
    root.classList.add('ss-hybrid');
    root.prepend(header,info);
    function refresh(){
      const d=forced?{cloud:true,note:''}:recommendation();
      badge.textContent=(d.cloud?'Automatic · Cloud':d.ready?'Automatic · On device':'Automatic');
      info.textContent=d.note;info.hidden=!d.note;
      root.dataset.engine=forced?'cloud':'smart';
      announce?.(d.cloud,forced);
    }
    function reset(only=false){forced=only;toggle.checked=forced;refresh();}
    reset();
    return {reset,refresh,get mode(){return forced?'cloud':'smart'},candidate:()=>!forced&&recommendation().cloud};
  }
  return Object.freeze({weak,measured,suggest,mount,remember,available,pauseCloud,videoLink});
})();

const ssBundledApi = (() => {
'use strict';
// SonicShrink Pro · browser ES module. Uploads only on explicit processMedia calls.
const API_BASE = 'https://api.weartrendora.com';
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

async function transferFiles(endpoint,list,signal,progress,budget,quality,duration){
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
      const r=await fetch(API_BASE+'/transfer/'+path,{method:'POST',credentials:'omit',redirect:'error',
        signal:controller.signal,headers:{'Content-Type':token?'application/octet-stream':'application/json',
        ...(token?{'X-Sonic-Transfer':token}:{}),...headers},body});
      if(!r.ok)throw Object.assign(Error(r.status===507?'Cloud storage is busy. Try later.':r.status===404?'The server needs the large upload update.':'Cloud transfer unavailable. Try again later.'),{status:r.status});
      if(path==='part')live=r.headers?.get?.('X-Sonic-Stream')==='1';
      return path==='start'?await r.json():null;
    }catch(e){checkAbort(signal);if(probing&&e.name==='AbortError')throw slow();if(probing&&e.name==='TypeError')throw Object.assign(Error('Cloud transfer unavailable'),{code:'NETWORK'});if(e.name==='AbortError')throw Error('Upload timed out. Try again.');throw e}
    finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
  }
  try{
    notify(progress,{stage:'uploading',percent:0,attempt:1});
    const init=await send('start',JSON.stringify({endpoint,sizes:list.map(f=>f.size),streamQuality:prepared?quality:undefined}));
    if(!/^[a-f0-9]{64}$/.test(init.token)||init.block!==4194304)throw Error('Invalid transfer response');
    token=init.token;
    if(init.stream&&prepared)list=[prepared];
    const began=Date.now();let firstPart=0;
    for(const [i,file] of list.entries())for(let off=0;off<file.size;off+=init.block){
      const part=file.slice(off,off+init.block);
      await send('part',part,{'X-Sonic-Index':String(i),'X-Sonic-Offset':String(off)});
      finished+=part.size;
      if(budget>0 && finished<=8388608 && finished<total){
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
  if(token)fetch(API_BASE+'/transfer/cancel',{method:'POST',credentials:'omit',redirect:'error',headers:{'X-Sonic-Transfer':token}}).catch(()=>{});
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
    xhr.onerror = () => end(Object.assign(new Error('Cannot reach Cloud. Check your connection or use local mode.'),{code:'NETWORK'}));
    xhr.ontimeout = () => end(new Error('Cloud timed out. Try a smaller file or use local mode.'));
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
          if (body.has('password')) message = xhr.status === 429 || xhr.status === 503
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
        if(timing&&endpoint==='/compress-video'){
          const server=xhr.getResponseHeader('Server-Timing')||'';
          const pipeline=/pipeline;dur=([0-9.]+)/i.exec(server);
          if(pipeline)timing.overlap=true;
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
    const token=await transferFiles(endpoint,list,signal,onProgress,endpoint==='/compress-video'&&input.autoUploadGuard?input.videoBudget:0,options.quality,input.videoDuration);
    try{
      const result=await transmit(endpoint,form,ext,1,{signal,onProgress,timeoutMs,token,options,transferStart});
      checkAbort(signal);
      notify(onProgress,{stage:'done',percent:100,attempt:1});
      return result;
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
/* End of local studio dependencies. */

    /* =========================================================================
       0. OFFLINE PWA SERVICE WORKER (SELF-CONTAINED BLOB REGISTRATION)
       ========================================================================= */
    /* =========================================================================
       1. FIREBASE CONFIGURATION
       ========================================================================= */
    const FIREBASE_CONFIG = {
      apiKey: "AIzaSyCLqaGsucnvy3MrMTlhnm77hhWrNG9TjYM",
      authDomain: "sonicshrink-pro.firebaseapp.com",
      projectId: "sonicshrink-pro",
      storageBucket: "sonicshrink-pro.appspot.com",
      messagingSenderId: "855399508068",
      appId: "1:855399508068:web:1fb07ca894df5b6f165771"
    };

    let auth = null, db = null, currentUser = null, ssAppCheck = null;
    let ssFirebasePromise = null, ssReviewsStarted = false;
    const ssFirebaseScripts = new Map();
    function ssLoadSdk(name) {
      if (ssFirebaseScripts.has(name)) return ssFirebaseScripts.get(name);
      const p = new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.src='https://www.gstatic.com/firebasejs/10.12.2/firebase-'+name+'-compat.js';
        const timeout=setTimeout(()=>{script.remove();reject(Error('Firebase connection timed out. Try again.'));},20000);
        script.onload=()=>{clearTimeout(timeout);resolve();};
        script.onerror=()=>{clearTimeout(timeout);script.remove();reject(Error('Could not load Firebase. Try again.'));};
        document.head.append(script);
      }).catch(e=>{ssFirebaseScripts.delete(name);throw e;});
      ssFirebaseScripts.set(name,p);return p;
    }
    function ssEnsureFirebase() {
      if(ssFirebasePromise) return ssFirebasePromise;
      ssFirebasePromise=(async()=>{
        await ssLoadSdk('app');
        await Promise.all([ssLoadSdk('app-check'),ssLoadSdk('auth'),ssLoadSdk('firestore')]);
        if(!firebase.apps.length)firebase.initializeApp(FIREBASE_CONFIG);
        if(!ssAppCheck){
          const check=firebase.appCheck();
          check.activate(new firebase.appCheck.ReCaptchaEnterpriseProvider("6Lfc4kAuAAAAAAggrLBTqcMz1_nLH8QuL75rF2fB"),true);
          ssAppCheck=check;
        }
        auth=firebase.auth();db=firebase.firestore();
        await new Promise((resolve,reject)=>{let first=true;auth.onAuthStateChanged(user=>{
          updateAccountUI(user);try{localStorage.setItem('ss_auth_hint',user?'1':'0');sessionStorage.removeItem('ss_auth_redirect');}catch(_){}
          if(first){first=false;resolve();}
        },err=>{if(first){first=false;reject(err);}});});
      })().catch(e=>{ssFirebasePromise=null;throw e;});
      return ssFirebasePromise;
    }
    function ssWarmFirebase(){return ssEnsureFirebase().catch(()=>{});}

    /* =========================================================================
       2. UI HELPERS, MEMORY TRACKER & THEME
       ========================================================================= */
    const $ = (id) => document.getElementById(id);

    const managedUrls = { source: null, output: null };
    function setManagedUrl(slot, blobOrFile) {
      if (managedUrls[slot]) { try { URL.revokeObjectURL(managedUrls[slot]); } catch (_) {} }
      managedUrls[slot] = blobOrFile ? URL.createObjectURL(blobOrFile) : null;
      return managedUrls[slot];
    }

    function showToast(msg) {
      const t = $("toast");
      t.textContent = msg;
      t.classList.remove("hidden");
      clearTimeout(showToast._timer);
      showToast._timer = setTimeout(() => t.classList.add("hidden"), 3200);
    }

    function escapeHtml(str) {
      return String(str || "")
        .replace(/&/g, "&amp;").replace(/</g, "&lt;")
        .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    const savedTheme = localStorage.getItem("ss_theme") || "light";
    document.documentElement.setAttribute("data-theme", savedTheme);
    $("themeIcon").textContent = savedTheme === "dark" ? "☀️" : "🌙";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content",savedTheme==="dark"?"#202238":"#eef3fb");

    $("themeToggleBtn").addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("ss_theme", next);
      $("themeIcon").textContent = next === "dark" ? "☀️" : "🌙";
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content",next==="dark"?"#202238":"#eef3fb");
      if (state.waveformPeaks) drawRealWaveform();
    });

    /* Clean Studio Accordions */
    document.querySelectorAll("[data-acc-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const box = $(btn.dataset.accToggle);
        if (box) {
          box.classList.toggle("open");
          if (box.id === "audioTrimAccordion" && box.classList.contains("open")) {
            requestAnimationFrame(drawRealWaveform);
          }
        }
      });
    });

    let deferredPrompt = null;
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault(); deferredPrompt = e;
      $("installAppBtn").classList.remove("hidden");
    });
    window.addEventListener("appinstalled", () => {
      deferredPrompt = null; $("installAppBtn").hidden = true;
      trackGA("pwa_installed"); showToast("SonicShrink Pro installed!");
    });
    $("installAppBtn").addEventListener("click", async () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice && choice.outcome === "accepted") {
          deferredPrompt = null; $("installAppBtn").hidden = true;
          trackGA("pwa_installed");
        }
        return;
      }
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      $("infoModalTitle").textContent = "Install SonicShrink Pro App";
      $("infoModalBody").innerHTML = isIOS
        ? `<p style="margin-bottom:8px;">Install SonicShrink Pro on iPhone/iPad in 2 taps:</p><p>1. Tap the <strong>Share</strong> icon in Safari.<br>2. Tap <strong>Add to Home Screen</strong>.</p>`
        : `<p style="margin-bottom:8px;">Install SonicShrink Pro as a standalone app:</p><p>• <strong>Android Chrome:</strong> Tap <strong>⋮ menu</strong> → <strong>Install app</strong>.<br>• <strong>Windows / Mac PC:</strong> Click the <strong>Install icon (⊕)</strong> in the address bar.</p>`;
      $("infoModal").classList.remove("hidden");
    });

    /* =========================================================================
       3. AUTHENTICATION
       ========================================================================= */
    function updateAccountUI(user) {
      currentUser = user;
      window.ssRefreshCloudUsage?.(true);
      const btn = $("accountBtn");
      if (user) {
        const displayName = user.displayName || (user.email ? user.email.split("@")[0] : "Creator");
        btn.innerHTML = user.photoURL
          ? `<img src="${user.photoURL}" class="user-avatar-sm" alt="" /><span>${escapeHtml(displayName)}</span>`
          : `<span>✓ ${escapeHtml(displayName)}</span>`;
        $("signedOutView").classList.add("hidden");
        $("signedInView").classList.remove("hidden");
        $("profileName").textContent = displayName;
        $("profileEmail").textContent = user.email || "";
        if (user.photoURL) { $("profileAvatar").src = user.photoURL; $("profileAvatar").classList.remove("hidden"); }
        else { $("profileAvatar").classList.add("hidden"); }
        if (!$("revName").value.trim()) $("revName").value = displayName;
      } else {
        btn.textContent = "Sign In";
        $("signedOutView").classList.remove("hidden");
        $("signedInView").classList.add("hidden");
      }
    }
    $("accountBtn").addEventListener("click", async () => {
      $("accountModal").classList.remove("hidden");
      const button=$("googleOAuthBtn");button.disabled=true;
      try{await ssEnsureFirebase();}catch(e){showToast(e.message||"Sign-in unavailable. Try again.");}finally{button.disabled=false;}
    });
    $("closeAccountModal").addEventListener("click", () => $("accountModal").classList.add("hidden"));

    $("googleOAuthBtn").addEventListener("click", async () => {
      if (!auth) { try { await ssEnsureFirebase(); } catch(e) { return showToast(e.message || "Sign-in unavailable. Try again."); } }
      try {
        const provider = new firebase.auth.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        const result = await auth.signInWithPopup(provider);
        $("accountModal").classList.add("hidden");
        trackGA("user_signed_in", { method: "google" });
        showToast(`Signed in as ${result.user.displayName || result.user.email}`);
      } catch (err) {
        if (err.code === "auth/popup-blocked" || err.code === "auth/cancelled-popup-request") {
          try{sessionStorage.setItem("ss_auth_redirect","1");await auth.signInWithRedirect(new firebase.auth.GoogleAuthProvider());}catch(e){sessionStorage.removeItem("ss_auth_redirect");showToast(e.message||"Sign-in failed.");}
        } else if (err.code !== "auth/popup-closed-by-user") {
          showToast(err.message || "Google sign-in failed.");
        }
      }
    });

    $("emailAuthForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!auth) { try { await ssEnsureFirebase(); } catch(e) { return showToast(e.message || "Sign-in unavailable. Try again."); } }
      try {
        await auth.signInWithEmailAndPassword($("authEmailInput").value.trim(), $("authPassInput").value);
        $("accountModal").classList.add("hidden");
        trackGA("user_signed_in", { method: "email" });
        showToast("Signed in successfully!");
      } catch (err) { showToast(err.message || "Sign in failed."); }
    });

    $("emailRegisterBtn").addEventListener("click", async () => {
      if (!auth) { try { await ssEnsureFirebase(); } catch(e) { return showToast(e.message || "Sign-in unavailable. Try again."); } }
      const email = $("authEmailInput").value.trim(), pass = $("authPassInput").value;
      if (!email || pass.length < 6) return showToast("Enter a valid email and 6+ character password.");
      try {
        await auth.createUserWithEmailAndPassword(email, pass);
        $("accountModal").classList.add("hidden");
        trackGA("user_signed_in", { method: "email_register" });
        showToast("Account created & signed in!");
      } catch (err) { showToast(err.message || "Registration failed."); }
    });

    $("signOutBtn").addEventListener("click", async () => {
      if (auth) await auth.signOut();
      $("accountModal").classList.add("hidden");
      showToast("Signed out.");
    });

    /* =========================================================================
       4. LIVE COMMUNITY REVIEWS
       ========================================================================= */
    const DEFAULT_REVIEWS = [];

    $("toggleReviewFormBtn")?.addEventListener("click", () => {
      const form = $("reviewForm"), btn = $("toggleReviewFormBtn");
      const isHidden = form.classList.toggle("hidden");
      btn.classList.toggle("active", !isHidden);
      btn.textContent = isHidden ? "✎ Write a Review" : "✕ Close";
      if (!isHidden) $("revName")?.focus();
    });

    let selectedStars = 5;
    document.querySelectorAll("#starPicker span").forEach((star) => {
      star.addEventListener("click", () => {
        selectedStars = Number(star.dataset.star);
        document.querySelectorAll("#starPicker span").forEach((s) => s.classList.toggle("active", Number(s.dataset.star) <= selectedStars));
      });
    });

    function getInitials(name) {
      const p = String(name || "U").trim().split(/\s+/);
      return p.length >= 2 ? (p[0][0] + p[1][0]).toUpperCase() : p[0].slice(0, 2).toUpperCase();
    }

    function renderReviews(list) {
      const grid = $("reviewsGrid"), all = list.length ? list : DEFAULT_REVIEWS;
      if (!all.length) { $("avgRatingBadge").textContent = "No reviews yet"; grid.textContent = "Be the first to write a review."; return; }
      const avg = (all.reduce((sum, r) => sum + (Number(r.rating) || 5), 0) / all.length).toFixed(1);
      $("avgRatingBadge").innerHTML = `<span class="star-gold">★</span> ${avg} <span style="color:var(--text-muted);font-weight:500;">(${all.length})</span>`;
      grid.innerHTML = all.slice(0, 6).map((r) => {
        const stars = "★".repeat(Math.min(5, Math.max(1, Number(r.rating) || 5)));
        const badge = r.verified ? `<span class="verified-dot" title="Verified">✓</span>` : "";
        const shortTag = escapeHtml((r.role || "Creator").split("•").pop().trim());
        return `
          <article class="review-card-clean">
            <div>
              <div class="review-stars-row">
                <div class="review-stars-clean" aria-label="${stars.length} stars">${stars}</div>
                <span class="review-device-tag">${shortTag}</span>
              </div>
              ${String(r.comment||'').length>70?`<details class="ss-review-expand"><summary><span class="review-quote">“${escapeHtml(r.comment)}”</span><span class="ss-review-more" aria-hidden="true"></span></summary></details>`:`<p class="review-quote">“${escapeHtml(r.comment)}”</p>`}
            </div>
            <div class="review-footer-meta">
              <div class="reviewer-avatar" aria-hidden="true">${escapeHtml(getInitials(r.name))}</div>
              <div class="reviewer-info">
                <div class="reviewer-name-line">${escapeHtml(r.name)}${badge}</div>
                <div class="reviewer-role-line">${escapeHtml(r.role || "SonicShrink Creator")}</div>
              </div>
            </div>
          </article>
        `;
      }).join("");
    }

    function ssLocalReviews(){try{return JSON.parse(localStorage.getItem("ss_reviews_v8")||"[]");}catch(_){return [];}}
    $("reviewSyncBadge").textContent="Not loaded";
    async function ssStartReviews(){
      if(ssReviewsStarted)return;ssReviewsStarted=true;
      $("reviewSyncBadge").textContent="Connecting…";
      try{
        await ssEnsureFirebase();
        db.collection("reviews").orderBy("createdAt","desc").limit(12).onSnapshot(
          snap=>{const c=[];snap.forEach(d=>c.push(d.data()));renderReviews([...c,...DEFAULT_REVIEWS]);$("reviewSyncBadge").textContent="● Live";},
          ()=>{ssReviewsStarted=false;$("reviewSyncBadge").textContent="Unavailable";renderReviews([...ssLocalReviews(),...DEFAULT_REVIEWS]);}
        );
      }catch(_){ssReviewsStarted=false;$("reviewSyncBadge").textContent="Unavailable";renderReviews([...ssLocalReviews(),...DEFAULT_REVIEWS]);}
    }
    const ssReviewSection=$("reviewsGrid").closest(".reviews-section")||$("reviewsGrid");
    if("IntersectionObserver" in window){new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))ssStartReviews();},{rootMargin:"100px"}).observe(ssReviewSection);}
    else window.addEventListener("scroll",()=>ssStartReviews(),{once:true,passive:true});
    $("toggleReviewFormBtn")?.addEventListener("click",ssStartReviews);

    $("reviewForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = $("revName").value.trim(), role = $("revRole").value.trim() || "Verified Visitor", comment = $("revComment").value.trim();
      if (!name || !comment) return;
      try{await ssEnsureFirebase();}catch(e){return showToast(e.message||"Reviews unavailable. Try again.");}
      if (!auth?.currentUser) { showToast("Please sign in with Google to post a review."); $("accountBtn").click(); return; }
      const btn = $("submitReviewBtn"); btn.disabled = true; btn.textContent = "Posting…";
      const payload = { name, role, rating: selectedStars, comment, verified: Boolean(currentUser), uid: currentUser ? currentUser.uid : null, createdAt: Date.now() };
      try {
        if (db) { await db.collection("reviews").add(payload); showToast("Review published live!"); }
        else {
          const local = JSON.parse(localStorage.getItem("ss_reviews_v8") || "[]");
          local.unshift(payload); localStorage.setItem("ss_reviews_v8", JSON.stringify(local));
          renderReviews([...local, ...DEFAULT_REVIEWS]); showToast("Review added!");
        }
        $("revComment").value = ""; $("reviewForm").classList.add("hidden");
        $("toggleReviewFormBtn").classList.remove("active"); $("toggleReviewFormBtn").textContent = "✎ Write a Review";
      } catch (err) { showToast("Could not post review."); }
      finally { btn.disabled = false; btn.textContent = "Post Review"; }
    });

    /* =========================================================================
       5. PRO AUDIO & VIDEO ENGINE (TOUCH WAVEFORM, SPEED, RINGTONE, BATCH VIDEO)
       ========================================================================= */
    const state = {
      mediaType: null,
      files: [],
      activeIndex: 0,
      audioMode: "preset",
      selectedKbps: 64,
      audioFx: "flat",
      videoMode: "shrink",
      videoPreset: "social",
      videoFx: "none",
      trimStart: 0,
      trimEnd: 0,
      vTrimStart: 0,
      vTrimEnd: 0,
      activeDuration: 0,
      waveformPeaks: null,
      batchOutputs: [],
      jobCancelled: false,
      activeWorkers: [],
      activeRecorder: null,
      activeVideoEl: null,
      previewStopTimer: null
    };

    function formatBytes(bytes) {
      if (!bytes || bytes <= 0) return "0 B";
      const units = ["B", "KB", "MB", "GB"];
      const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
      return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
    }

    function formatTime(sec) {
      if (!isFinite(sec) || sec < 0) return "0:00";
      const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
      return `${m}:${String(s).padStart(2, "0")}`;
    }

    function focusCompressCtaSmoothly() {
      const btn = $("processBtn");
      if (!btn) return;
      btn.classList.remove("cta-spotlight");
      void btn.offsetWidth;
      btn.classList.add("cta-spotlight");
      setTimeout(() => btn.classList.remove("cta-spotlight"), 2500);

      requestAnimationFrame(() => {
        setTimeout(() => {
          if (window.innerWidth < 900) {
            $("workspaceGrid")?.scrollIntoView({ behavior: "smooth", block: "start" });
          } else {
            btn.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        }, 110);
      });
    }

    function updateMasterSummary() {
      const tags = [];
      const spd = Number($("audioSpeedSelect")?.value || 1);
      if (spd !== 1) tags.push(`${spd}x`);
      if ($("turboSpeedToggle")?.checked) tags.push("Parallel");
      if ($("normalizeToggle")?.checked) tags.push("Normalize");
      if ($("monoToggle")?.checked) tags.push("Mono");
      if ($("voiceClarityToggle")?.checked) tags.push("Clarity");
      if ($("trimSilenceToggle")?.checked) tags.push("Trim Silence");
      if ($("fadeToggle")?.checked) tags.push("Fade");
      if ($("masterSummaryTag")) $("masterSummaryTag").textContent = tags.slice(0, 3).join(" • ") || "Default";
    }
    ["audioSpeedSelect", "turboSpeedToggle", "voiceClarityToggle", "trimSilenceToggle", "fadeToggle", "normalizeToggle", "monoToggle"].forEach((id) => {
      $(id)?.addEventListener("change", () => { updateMasterSummary(); updateEstimateBadge(); });
    });
    updateMasterSummary();

    function updateVideoOptSummary() {
      const fps = $("videoFpsSelect")?.value || "30";
      const spd = $("videoSpeedSelect")?.value || "1";
      const muted = $("muteVideoToggle")?.checked ? " • Muted" : "";
      if ($("videoOptSummary")) $("videoOptSummary").textContent = `${fps}fps • ${spd}x${muted}`;
    }

    /* Real Audio Waveform Visualizer + Interactive Touch/Pointer Dragging */
    async function computeAndDrawWaveform(file) {
      const canvas = $("realAudioWaveform");
      if (!canvas) return;
      state.waveformPeaks = null;
      drawRealWaveform();
      try {
        const mobileLimit = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ? 24 : 45;
        if (file.size > mobileLimit * 1024 * 1024) return;
        const buf = await file.arrayBuffer();
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const aCtx = new AudioCtx();
        let decoded;
        try { decoded = await aCtx.decodeAudioData(buf); }
        finally { try { await aCtx.close(); } catch (_) {} }

        const ch = decoded.getChannelData(0);
        const bars = 88;
        const block = Math.max(1, Math.floor(ch.length / bars));
        const peaks = new Float32Array(bars);
        let maxPeak = 0.01;
        for (let i = 0; i < bars; i++) {
          let p = 0;
          const start = i * block;
          const step = Math.max(1, Math.floor(block / 36));
          for (let j = 0; j < block; j += step) {
            const v = Math.abs(ch[start + j] || 0);
            if (v > p) p = v;
          }
          peaks[i] = p;
          if (p > maxPeak) maxPeak = p;
        }
        for (let i = 0; i < bars; i++) peaks[i] /= maxPeak;
        if (state.files[state.activeIndex] !== file) return;
        state.waveformPeaks = peaks;
        drawRealWaveform();
      } catch (_) {}
    }

    function drawRealWaveform() {
      const canvas = $("realAudioWaveform");
      if (!canvas) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 10) return;
      const w = Math.round(rect.width), h = Math.max(48, Math.round(rect.height));
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr; canvas.height = h * dpr;
      }
      const ctx = canvas.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      const peaks = state.waveformPeaks;
      const dur = state.activeDuration || 1;
      const startFrac = Math.max(0, Math.min(1, state.trimStart / dur));
      const endFrac = Math.max(startFrac, Math.min(1, (state.trimEnd || dur) / dur));
      const sx = startFrac * w;
      const ex = endFrac * w;

      const cutter = document.body.dataset.route === "cutter";
      ctx.fillStyle = cutter ? "rgba(13,148,136,.14)" : "rgba(219,95,159,.13)";
      ctx.fillRect(sx, 0, Math.max(2, ex - sx), h);

      const bars = peaks ? peaks.length : 64;
      const gap = 2;
      const barW = Math.max(2, (w - gap * (bars - 1)) / bars);

      for (let i = 0; i < bars; i++) {
        const frac = i / bars;
        const inRange = frac >= startFrac && frac <= endFrac;
        const amp = peaks ? Math.max(0.05, peaks[i]) : 0.045;
        const barH = Math.max(4, amp * (h - 12));
        const x = i * (barW + gap), y = (h - barH) / 2;
        ctx.fillStyle = inRange
          ? (cutter ? (isDark ? "#5eead4" : "#0d9488") : (isDark ? "#f0abdc" : "#c05b9c"))
          : (isDark ? "rgba(148, 163, 184, 0.25)" : "rgba(100, 116, 139, 0.24)");
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y, barW, barH, 2);
        else ctx.rect(x, y, barW, barH);
        ctx.fill();
      }

      // Left & Right Interactive Drag Handle Markers
      [sx, ex].forEach((hx, idx) => {
        const clampedX = Math.max(2, Math.min(w - 2, hx));
        ctx.fillStyle = cutter ? "#0f766e" : "#a34b8a";
        ctx.fillRect(clampedX - 1.5, 2, 3, h - 4);
        ctx.beginPath();
        ctx.arc(clampedX, idx === 0 ? 8 : h - 8, 4.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Touch & Pointer Dragging directly on Waveform
    (() => {
      const wrap = $("realWaveWrap");
      if (!wrap) return;
      let draggingHandle = null; // "start" or "end"

      function posToTime(clientX) {
        const rect = wrap.getBoundingClientRect();
        const frac = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
        return frac * (state.activeDuration || 0);
      }

      wrap.addEventListener("pointerdown", (e) => {
        if (!state.activeDuration) return;
        wrap.setPointerCapture(e.pointerId);
        const t = posToTime(e.clientX);
        draggingHandle = Math.abs(t - state.trimStart) <= Math.abs(t - state.trimEnd) ? "start" : "end";
        applyDragTime(t);
      });

      wrap.addEventListener("pointermove", (e) => {
        if (!draggingHandle || !state.activeDuration) return;
        applyDragTime(posToTime(e.clientX));
      });

      wrap.addEventListener("pointerup", () => { draggingHandle = null; });
      wrap.addEventListener("pointercancel", () => { draggingHandle = null; });

      function applyDragTime(t) {
        if (draggingHandle === "start") {
          state.trimStart = Math.max(0, Math.min(t, state.trimEnd - 0.3));
          $("trimStartRange").value = state.trimStart;
        } else {
          state.trimEnd = Math.min(state.activeDuration, Math.max(t, state.trimStart + 0.3));
          $("trimEndRange").value = state.trimEnd;
        }
        updateTrimLabel();
        drawRealWaveform();
        updateEstimateBadge();
      }
    })();

    // Preview Trimmed Audio Selection
    function stopSelectionPreview() {
      clearTimeout(state.previewStopTimer);
      const ap = $("sourceAudioPlayer");
      const btn = $("previewTrimBtn");
      if (ap && !ap.paused) ap.pause();
      if (btn) {
        btn.classList.remove("preview-active");
        btn.textContent = "▶ Preview Clip";
      }
    }

    $("previewTrimBtn")?.addEventListener("click", () => {
      const ap = $("sourceAudioPlayer");
      const btn = $("previewTrimBtn");
      if (!ap || !state.activeDuration) return;
      if (btn.classList.contains("preview-active")) {
        stopSelectionPreview();
        return;
      }
      const start = Math.max(0, state.trimStart || 0);
      const end = Math.min(state.activeDuration, state.trimEnd || state.activeDuration);
      const durMs = Math.max(300, (end - start) * 1000);
      ap.currentTime = start;
      ap.playbackRate = Number($("audioSpeedSelect")?.value || 1);
      ap.play().catch(() => {});
      btn.classList.add("preview-active");
      btn.textContent = "⏹ Stop Preview";
      clearTimeout(state.previewStopTimer);
      state.previewStopTimer = setTimeout(stopSelectionPreview, durMs / ap.playbackRate);
    });
    $("sourceAudioPlayer")?.addEventListener("pause", stopSelectionPreview);

    const dropZone = $("dropZone");
    function routeFile14(list){
 const files=Array.from(list);
 if(!files.length)return;
 if(files.some(f=>f.type==='application/pdf'||/\.pdf$/i.test(f.name))){
 if(!files.every(f=>f.type==='application/pdf'||/\.pdf$/i.test(f.name)))return showToast('Select PDFs separately.');
 const d=document.createElement('dialog');d.className='pdf14';d.innerHTML='<button type="button" class="btn-secondary">← Close PDF Studio</button><iframe title="PDF Studio" src="/pdf-studio.html?v=15"></iframe>';
 const frame=d.querySelector('iframe');
 frame.onload=()=>{try{frame.contentWindow.ssImport14(files)}catch(e){showToast('Choose your file inside PDF Studio.')}};
 const close=()=>{if(frame.contentWindow.ssPdfBusy14?.())return showToast('Cancel processing first.');d.close()};
 d.querySelector('button').onclick=close;d.oncancel=e=>{e.preventDefault();close()};let backed=false;
const onback=e=>{
 if(!d.open||e.state?.pdfOpen15)return;
 if(frame.contentWindow.ssPdfBusy14?.()){history.pushState({...history.state,pdfOpen15:true},'');showToast('Cancel processing first.');return}
 backed=true;d.close()
};
d.onclose=()=>{window.removeEventListener('popstate',onback);d.remove();if(!backed&&history.state?.pdfOpen15)history.back()};
document.body.append(d);d.showModal();
try{history.pushState({...history.state,pdfOpen15:true},'');window.addEventListener('popstate',onback)}catch(_){}
return;
 }
 handleSelectedFiles(files);
}
dropZone.addEventListener("click", () => $("universalFileInput").click());
dropZone.addEventListener("dragover", e=>{e.preventDefault();dropZone.classList.add('dragover')});
dropZone.addEventListener("dragleave",()=>dropZone.classList.remove('dragover'));
dropZone.addEventListener("drop",e=>{e.preventDefault();dropZone.classList.remove('dragover');routeFile14(e.dataTransfer.files)});
$("universalFileInput").addEventListener("change",e=>{routeFile14(e.target.files);e.target.value=""});
    (function initWaveBars() {
      const wrap = $("ssOutWaveBars");
      if (wrap) for (let i = 0; i < 26; i++) { const b = document.createElement("span"); b.className = "ss-wave-bar"; b.style.setProperty("--w", i); wrap.appendChild(b); }
      const mini = $("miniDropWave");
      if (mini && !mini.children.length) for (let i = 0; i < 22; i++) { const b = document.createElement("span"); b.className = "mini-drop-bar"; b.style.setProperty("--mw", i); mini.appendChild(b); }
    })();

    window.__ssAudioLaunch = "compress";
    window.__ssVideoLaunch = "shrink";
    $("openAudioStudioBtn").addEventListener("click", () => { window.__ssAudioLaunch = "trim"; $("audioOnlyInput").click(); });
    $("openAudioCompressBtn")?.addEventListener("click", () => { window.__ssAudioLaunch = "compress"; $("audioOnlyInput").click(); });
    $("openVideoStudioBtn").addEventListener("click", () => { window.__ssVideoLaunch = "gif"; $("videoOnlyInput").click(); });
    $("openVideoExtractBtn")?.addEventListener("click", () => { window.__ssVideoLaunch = "extract"; $("videoOnlyInput").click(); });
    $("audioOnlyInput").addEventListener("change", (e) => {
      if (e.target.files?.length) {
        if(document.body.dataset.route==='home'&&!window.ssRoute('audio',false,true))return;
        handleSelectedFiles(e.target.files, "audio");
        applyStudioRoute();
      }
      e.target.value = "";
    });
    $("videoOnlyInput").addEventListener("change", (e) => {
      if (e.target.files?.length) {
        handleSelectedFiles(e.target.files, "video");
        applyStudioRoute();
      }
      e.target.value = "";
    });
    $("addMoreFilesBtn").addEventListener("click", () => (state.mediaType === "video" ? $("videoOnlyInput") : $("audioOnlyInput")).click());

    $("clearWorkspaceBtn").addEventListener("click", () => resetWorkspace(true));
    $("backHomeBtn").addEventListener("click", () => resetWorkspace(true));
    $("resetHomeBtn").addEventListener("click", (e) => {
      e.preventDefault();
      if (!$("aiPhotoStudio")?.classList.contains("hidden")) { $("aiPhotoBackBtn")?.click(); return; }
      resetWorkspace(true);
    });


    function cancelActiveJob() {
      state.jobCancelled = true;
      state.cancelEncoding?.();
      state.activeWorkers.forEach((w) => { try { w.terminate(); } catch (_) {} });
      state.activeWorkers = [];
      if (state.activeRecorder && state.activeRecorder.state !== "inactive") {
        try { state.activeRecorder.stop(); } catch (_) {}
      }
      if (state.activeVideoEl) {
        try { state.activeVideoEl.pause(); } catch (_) {}
      }
    }
    $("cancelProcessBtn").addEventListener("click", () => {
      if (state.jobCancelled) return;
      cancelActiveJob();
      $("cancelProcessBtn").disabled = true;
      $("progressCancelBtn").disabled = true;
      $("liveCompressStage").textContent = "Cancelling…";
      $("progressLabel").textContent = "Stopping processing safely…";
    });


    function markStudioNav(route) {
      const k=({cutter:'audio',gif:'video',extract:'video',quickaudio:'home',quickvideo:'home',tool:'more'})[route]||route;
      document.querySelectorAll('[data-nav]').forEach(b=>{if(b.dataset.nav===k)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current')});
    }
    function applyStudioRoute(){
      const r=document.body.dataset.route||'home'; if(!['audio','cutter','video','gif','extract','quickaudio','quickvideo'].includes(r))return;
      const title={audio:'Audio Compressor',cutter:'Music Cutter',video:'Video Studio',gif:'GIF Maker',extract:'Video to MP3',quickaudio:'Quick Audio Compress',quickvideo:'Quick Video Compress'}[r];
      $('studioKicker').textContent=({audio:'AUDIO STUDIO',cutter:'PRECISION TRIM',video:'VIDEO COMPRESSION',gif:'ANIMATION STUDIO',extract:'AUDIO EXTRACTION',quickaudio:'QUICK COMPRESS',quickvideo:'QUICK COMPRESS'})[r];
      $('studioHeading').textContent=title; $('routeIntro').textContent=({audio:'Reduce file size using bitrate presets or custom kbps.',cutter:'Select a clip on the timeline, preview and export MP3.',video:'Reduce video size with resolution, frame rate and target-size settings.',gif:'Choose a clip, frame rate and animation size.',extract:'Extract the soundtrack as MP3. Trim a single video if needed.',quickaudio:'Choose a simple quality profile and compress. Choose Target Size for a desired MB/KB limit, or open Audio Studio for advanced settings.',quickvideo:'Choose a simple quality profile and compress. For resolution and target-size settings, open Video Studio.'})[r];
      const audio=['audio','cutter','quickaudio'].includes(r); $('ssCloudAudioChoice').hidden = !['audio','cutter'].includes(r);
      const videoChoice=$('ssCloudVideoChoice');
      const holder=$(r==='quickvideo'?'quickProfile':'videoControlsPanel');
      if(videoChoice.parentNode!==holder)holder.prepend(videoChoice);
      videoChoice.hidden=!['video','quickvideo','gif','extract'].includes(r); $('audioControlsPanel').classList.toggle('hidden',!audio);$('videoControlsPanel').classList.toggle('hidden',audio);
      ssEngines[state.mediaType]?.refresh();
      if(r==='audio')$('processBtnText').textContent=state.files.length>1?`Compress ${state.files.length} Audio Files Now`:'Compress Audio Now';
      if(r==='cutter'){$('audioTrimAccordion').classList.add('open');$('audioMasterAccordion').classList.add('open');$('processBtnText').textContent='Export selected MP3';requestAnimationFrame(drawRealWaveform);}
      if(r==='gif'||r==='extract'){$('videoFxRow').classList.add('open');$('videoFxRow').classList.remove('hidden');}
      if(!audio){const mode=r==='gif'?'gif':r==='extract'?'extract':(['shrink','vtarget'].includes(state.videoMode)?state.videoMode:'shrink'); if(state.videoMode!==mode)document.querySelector(`[data-video-mode="${mode}"]`)?.click();updateVideoProcessLabel();}
      $('routeUpload').classList.toggle('hidden',state.files.length>0); $('processBtn').disabled=!state.files.length; if(r.startsWith('quick')) $('processBtnText').textContent='Quick compress '+(audio?'audio':'video'); updateEstimateBadge();markStudioNav(r); window.ssPolishRoute?.(r);
    }
    window.ssRoute=(r,scroll=true,force=false)=>{
      if(r==='quickaudio')r='audio';
      if(!$('cancelProcessBtn').classList.contains('hidden')||($('ulCancel')&&!$('ulCancel').disabled)||($('proCancel')&&!$('proCancel').disabled)||$('quickMerge')?.disabled||$('quickSplit')?.disabled){showToast('Cancel or finish processing before switching studios.');return false;}
      if(!force&&document.body.dataset.route===r && r!=='home'){if(scroll)ssScrollTop();return true;}
      if(!$('aiPhotoStudio').classList.contains('hidden'))window.ssLeavePhoto?.();document.body.classList.remove('image-only');
      if(!$('ultimateLab')?.hidden) $('ulClose')?.click(); resetWorkspace(false);
      $('premium-work').hidden=true;
      document.querySelectorAll('.home-only-section').forEach(el=>el.classList.remove('hidden'));
      $('dropZone').classList.remove('hidden'); document.body.dataset.route=r; markStudioNav(r); if(r!=='home'&&r!=='tool')trackGA('studio_opened',{tool:ssAnalyticsTool(r)});
      if(r==='home'){if(scroll)ssScrollTop();return true;}
      if(r==='photo'){window.ssShowPhoto?.();return true;}
      const audio=['audio','cutter','quickaudio'].includes(r);state.mediaType=audio?'audio':'video';state.activeDuration=0;state.trimStart=state.trimEnd=state.vTrimStart=state.vTrimEnd=0;
      window.__ssAudioLaunch=r==='cutter'?'trim':'compress';window.__ssVideoLaunch=r==='gif'?'gif':r==='extract'?'extract':'shrink';
      document.querySelector('.container').classList.add('workspace-active');$('dropZone').classList.add('hidden');$('workspaceGrid').classList.remove('hidden');$('sourcePreviewWrap').classList.add('hidden');
      document.querySelector('[data-audio-mode="preset"]').click();document.querySelector(`[data-kbps="${(r==='audio'||r==='cutter')?128:64}"]`).click();
      document.querySelector('[data-afx="flat"]')?.click();document.querySelector('[data-vfx="none"]')?.click();
      for(const [id,val] of Object.entries({audioSpeedSelect:'1',videoSpeedSelect:'1',videoFpsSelect:'30',gifFpsSelect:'12'})){const el=$(id);el.value=val;if(!el.value)el.selectedIndex=0;el.dispatchEvent(new Event('change'));}
      for(const id of ['fadeToggle','trimSilenceToggle','voiceClarityToggle','muteVideoToggle','gifBoomerangCheck']){$(id).checked=false;}
      $('monoToggle').checked=false;$('normalizeToggle').checked=false;$('turboSpeedToggle').checked=false;updateMasterSummary();if(r.startsWith('quick'))document.querySelector('[data-quick-profile=balanced]')?.click();
      document.querySelector(`[data-video-mode="${window.__ssVideoLaunch}"]`).click();
      $('audioTrimAccordion').classList.toggle('open',r==='cutter');$('audioMasterAccordion').classList.toggle('open',r==='cutter');
      renderQueue(); applyStudioRoute(); if(scroll)ssScrollTop();return true;
    };

    function ssClearMediaPlayer(p){
      if(!p)return;
      p.onloadedmetadata=null;
      if(!p.paused)p.pause();
      if(p.hasAttribute('src')){p.removeAttribute('src');p.load();}
    }
    function ssClearSuspendedPreview(){const box=$('ssSuspendedPreview');if(box){box.classList.add('hidden');$('ssSuspendedFrame')?.removeAttribute('src');$('ssSuspendedFrame')?.classList.add('hidden');}}
    function ssSuspendVideoPreview(player){
      const url=player.getAttribute('src');if(!url)return null;
      const saved={url,time:player.currentTime||0,metadata:!state.activeDuration?player.onloadedmetadata:null,preload:player.preload};
      const image=$('ssSuspendedFrame'),box=$('ssSuspendedPreview');if(!image||!box)return null;ssClearSuspendedPreview();
      if(player.readyState>=2&&player.videoWidth&&player.videoHeight){try{const c=document.createElement('canvas'),scale=Math.min(1,480/Math.max(player.videoWidth,player.videoHeight));c.width=Math.max(1,Math.round(player.videoWidth*scale));c.height=Math.max(1,Math.round(player.videoHeight*scale));c.getContext('2d').drawImage(player,0,0,c.width,c.height);image.src=c.toDataURL('image/jpeg',.7);image.classList.remove('hidden');c.width=c.height=1;}catch(_){}}
      box.classList.remove('hidden');player.classList.add('hidden');ssClearMediaPlayer(player);return saved;
    }
    function ssRestoreVideoPreview(player,saved){
      ssClearSuspendedPreview();if(!saved||managedUrls.source!==saved.url)return;
      player.preload=saved.preload||'metadata';player.onloadedmetadata=saved.metadata;
      if(saved.time>0)player.addEventListener('loadedmetadata',()=>{if(player.getAttribute('src')===saved.url)try{player.currentTime=Math.min(saved.time,player.duration||saved.time);}catch(_){}},{once:true});
      player.src=saved.url;player.classList.remove('hidden');
    }
    function ssScrollTop(){window.scrollTo({top:0,behavior:'instant'});}
    function resetWorkspace(updateHistory = false) {
      ssLastTrack=null;
      ssEngines.audio.reset(); ssEngines.video.reset();
      ssCloudView();
      ssDropWarmVideo();
      ssDropDirectLame();
      $("largeVideoTip")?.classList.add("hidden");
      ssClearSuspendedPreview();
      stopSelectionPreview();
      cancelActiveJob();
      state.files = []; state.batchOutputs = []; state.mediaType = null; state.waveformPeaks = null; state.activeDuration=0;state.trimStart=state.trimEnd=state.vTrimStart=state.vTrimEnd=0;
      for(const id of ['sourceAudioPlayer','sourceVideoPlayer','outAudioPlayer','outVideoPlayer'])ssClearMediaPlayer($(id));
      $('outGifPreview')?.removeAttribute('src');$('downloadSingleBtn')?.removeAttribute('href');
      setManagedUrl("source", null); setManagedUrl("output", null);
      document.querySelector(".container")?.classList.remove("workspace-active");
      $("workspaceGrid").classList.add("hidden");
      $("idleOverview").classList.remove("hidden");
      $("resultBox").classList.add("hidden");
      $("progressWrap").classList.add("hidden");
      if (updateHistory) { document.body.dataset.route="home"; markStudioNav("home"); $("dropZone").classList.remove("hidden"); document.querySelectorAll(".home-only-section").forEach(el=>el.classList.remove("hidden")); }
      if(updateHistory)ssScrollTop();
    }

    function detectMediaType(file) {
      const mime = String(file.type || '').toLowerCase(), name = String(file.name || '');
      if (mime.startsWith('image/')) return 'image';
      if (mime.startsWith('audio/')) return 'audio';
      if (mime.startsWith('video/')) return /\.(m4a|m4b)$/i.test(name) && mime === 'video/mp4' ? 'audio' : 'video';
      if (/\.(jpe?g|png|webp|gif|avif|bmp|heic|heif)$/i.test(name)) return 'image';
      if (/\.(mp4|webm|mov|mkv|avi|m4v|3gp|mpeg|mpg)$/i.test(name)) return 'video';
      if (/\.(mp3|wav|m4a|ogg|flac|aac|opus|aiff|aif|wma|m4b|amr)$/i.test(name)) return 'audio';
      return 'unknown';
    }

    window.ssCurrentFile=()=>state.files[state.activeIndex]; window.ssOpenAdvanced=()=>{const files=[...state.files],r=state.mediaType==='audio'?'audio':'video';if(window.ssRoute(r,true,true)&&files.length)handleSelectedFiles(files,r);};
    function handleSelectedFiles(fileList, forcedType = null) {
      const incoming = Array.from(fileList);
      if (!incoming.length || !$("cancelProcessBtn").classList.contains("hidden")) return;
      if (forcedType && incoming.some(f => detectMediaType(f) !== forcedType)) { showToast(`This tool accepts ${forcedType} files only.`); return; }
      const type = forcedType || detectMediaType(incoming[0]);if(type==='unknown'){showToast('Unsupported media file. Choose audio, video or JPG/PNG/WebP.');return;}
      if(!forcedType && !incoming.some(f=>detectMediaType(f)!==type)){if(type==='image'){if(incoming.length!==1){showToast('Choose one image for quick compression.');return;}window.ssQuickImage?.(incoming[0]);return;} if(!window.ssRoute(type,false,true))return;}
      if(incoming.some(f=>detectMediaType(f)!==type)){showToast("Choose files of the same media type for batch processing.");return;}

      if (type === "image") {
        if (typeof window.__openPhotoStudioWithFile === "function") window.__openPhotoStudioWithFile(incoming[0]);
        return;
      }

      if (state.mediaType !== type) { state.files = []; state.mediaType = type; }
      state.files.push(...incoming);
      state.activeIndex = 0;
      // Load codec only after a media file is selected, not during home-page load.
      // Codec loading is job-driven; avoid duplicate decoding / codec startup during selection.
      // Video codec loads in the dedicated worker when processing begins.

      trackGA("files_selected", { media_type: type, file_count: state.files.length });
      

      document.querySelector(".container")?.classList.add("workspace-active");
      $("idleOverview").classList.add("hidden");
      $("workspaceGrid").classList.remove("hidden");
      $("resultBox").classList.add("hidden");
      $("progressWrap").classList.add("hidden");

      if (window.innerWidth < 640) {
        $("audioTrimAccordion")?.classList.remove("open");
      } else {
        $("audioTrimAccordion")?.classList.add("open");
      }

      if (type === "audio") {
        $("studioKicker").textContent = "AUDIO STUDIO";
        $("studioHeading").textContent = "Turbo Audio & Waveform";
        $("audioControlsPanel").classList.remove("hidden");
        $("videoControlsPanel").classList.add("hidden");
        $("addMoreFilesBtn").classList.remove("hidden");
        $("processBtnText").textContent = state.files.length > 1 ? `Compress ${state.files.length} Audio Files Now` : "Compress Audio Now";
      } else {
        $("studioKicker").textContent = "VIDEO STUDIO";
        $("studioHeading").textContent = "Batch Video & MP3 Extract";
        $("audioControlsPanel").classList.add("hidden");
        $("videoControlsPanel").classList.remove("hidden");
        $("addMoreFilesBtn").classList.remove("hidden");
        const hasBigVideo = state.files.some((f) => f.size > 45 * 1024 * 1024);
        $("largeVideoTip")?.classList.toggle("hidden", !hasBigVideo);
        updateVideoProcessLabel();
      }

      renderQueue();
      loadActivePreview(0);
      applyStudioRoute();
      if(type==='audio'&&!ssHybrid.weak()&&!ssSmartChoice(type).required)ssWarmDirectLame();
      else if(type==='video'&&!ssHybrid.weak()&&state.videoMode==='extract'&&window.AudioDecoder)ssWarmVideoWorker('audio');
      else if(type==='video'&&!ssHybrid.weak()&&['shrink','vtarget'].includes(state.videoMode))ssWarmVideoWorker('video');
      window.scrollTo({top:0,behavior:"auto"});
    }

    function renderQueue() {
      $("largeVideoTip")?.classList.toggle("hidden", !(state.mediaType === "video" && state.files.some(f=>f.size>45*1024*1024)));
      const listEl = $("fileQueueList");
      $("queueHeading").textContent = `Selected Files (${state.files.length})`;
      listEl.innerHTML = state.files.map((f, idx) => `
        <div class="queue-item ${idx === state.activeIndex ? "active" : ""}" data-qidx="${idx}">
          <div style="min-width:0;">
            <div class="queue-name">${escapeHtml(f.name)}</div>
            <div class="queue-meta">${formatBytes(f.size)} • ${state.mediaType.toUpperCase()}</div>
          </div>
          <button type="button" class="chip-btn" data-remove-idx="${idx}">Remove</button>
        </div>
      `).join("");

      listEl.querySelectorAll("[data-qidx]").forEach((row) => {
        row.addEventListener("click", (e) => {
          if (e.target.dataset.removeIdx !== undefined || !$("cancelProcessBtn").classList.contains("hidden")) return;
          state.activeIndex = Number(row.dataset.qidx);
          renderQueue(); loadActivePreview(state.activeIndex);
        });
      });
      listEl.querySelectorAll("[data-remove-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (!$("cancelProcessBtn").classList.contains("hidden")) return; state.files.splice(Number(btn.dataset.removeIdx), 1);
          if (!state.files.length) return window.ssRoute(document.body.dataset.route,true,true);
          state.activeIndex = Math.min(state.activeIndex, state.files.length - 1);
          if (state.mediaType === "audio") {
            $("processBtnText").textContent = state.files.length > 1 ? `Compress ${state.files.length} Audio Files Now` : "Compress Audio Now";
          } else {
            updateVideoProcessLabel();
          }
          renderQueue(); loadActivePreview(state.activeIndex); applyStudioRoute();
        });
      });
    }

    function loadActivePreview(idx) {
      ssClearSuspendedPreview();
      stopSelectionPreview();
      const file = state.files[idx];
      if(ssLastTrack?.file!==file)ssLastTrack=null;
      state.activeDuration=0;
      state.trimStart=state.trimEnd=state.vTrimStart=state.vTrimEnd=0;
      if (!file) return;
      const url = setManagedUrl("source", file);
      $("sourcePreviewWrap").classList.remove("hidden");

      if (state.mediaType === "audio") {
        $("sourceVideoPlayer").classList.add("hidden");
        const ap = $("sourceAudioPlayer");
        ap.src = url; ap.classList.remove("hidden");
        ap.onloadedmetadata = () => {
          if(state.files[state.activeIndex]!==file || ap.src!==url)return;
          state.activeDuration = Number.isFinite(ap.duration) ? ap.duration : 0;
          state.trimStart = 0; state.trimEnd = state.activeDuration;
          $("trimStartRange").max = state.activeDuration; $("trimStartRange").value = 0;
          $("trimEndRange").max = state.activeDuration; $("trimEndRange").value = state.activeDuration;
          updateTrimLabel(); updateEstimateBadge(); ssEngines.audio.refresh();
          if(document.body.dataset.route === "cutter" && !ssHybrid.weak()) computeAndDrawWaveform(file);
        };
      } else {
        $("sourceAudioPlayer").classList.add("hidden");
        const vp = $("sourceVideoPlayer");
        vp.src = url; vp.classList.remove("hidden");
        vp.onloadedmetadata = () => {
          if(state.files[state.activeIndex]!==file || vp.src!==url)return;
          state.activeDuration = Number.isFinite(vp.duration) ? vp.duration : 0;
          state.vTrimStart = 0; state.vTrimEnd = state.activeDuration;
          $("vTrimStartRange").max = state.activeDuration; $("vTrimStartRange").value = 0;
          $("vTrimEndRange").max = state.activeDuration; $("vTrimEndRange").value = state.activeDuration;
          $("vTrimStartLbl").textContent = "0:00";
          $("vTrimEndLbl").textContent = formatTime(state.activeDuration);
          updateEstimateBadge(); ssEngines.video.refresh();
        };
      }
    }

    document.querySelectorAll("[data-audio-mode]").forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll("[data-audio-mode]").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        state.audioMode = tab.dataset.audioMode;
        $("audioPresetPane").classList.toggle("hidden", state.audioMode !== "preset");
        $("audioTargetPane").classList.toggle("hidden", state.audioMode !== "target");
        $("audioCustomPane").classList.toggle("hidden", state.audioMode !== "custom");
        updateEstimateBadge();
      });
    });

    document.querySelectorAll("[data-kbps]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-kbps]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.selectedKbps = Number(btn.dataset.kbps);
        updateEstimateBadge();
      });
    });

    ["audioTargetVal", "audioTargetUnit", "audioCustomKbps"].forEach((id) => $(id).addEventListener("input", updateEstimateBadge));

    $("trimStartRange").addEventListener("input", () => {
      state.trimStart = Math.min(Number($("trimStartRange").value), state.trimEnd - 0.2);
      $("trimStartRange").value = Math.max(0, state.trimStart);
      updateTrimLabel(); drawRealWaveform(); updateEstimateBadge();
    });
    $("trimEndRange").addEventListener("input", () => {
      state.trimEnd = Math.max(Number($("trimEndRange").value), state.trimStart + 0.2);
      $("trimEndRange").value = Math.min(state.activeDuration, state.trimEnd);
      updateTrimLabel(); drawRealWaveform(); updateEstimateBadge();
    });
    document.querySelectorAll("[data-quick-trim]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!state.activeDuration) return;
        const m = btn.dataset.quickTrim;
        state.trimStart = 0; state.trimEnd = m === "full" ? state.activeDuration : Math.min(state.activeDuration, Number(m));
        $("trimStartRange").value = state.trimStart; $("trimEndRange").value = state.trimEnd;
        updateTrimLabel(); drawRealWaveform(); updateEstimateBadge();
      });
    });

    $("vTrimStartRange").addEventListener("input", () => {
      state.vTrimStart = Math.min(Number($("vTrimStartRange").value), state.vTrimEnd - 0.3);
      $("vTrimStartRange").value = Math.max(0, state.vTrimStart);
      $("vTrimStartLbl").textContent = formatTime(state.vTrimStart);
      updateEstimateBadge();
    });
    $("vTrimEndRange").addEventListener("input", () => {
      state.vTrimEnd = Math.max(Number($("vTrimEndRange").value), state.vTrimStart + 0.3);
      $("vTrimEndRange").value = Math.min(state.activeDuration, state.vTrimEnd);
      $("vTrimEndLbl").textContent = formatTime(state.vTrimEnd);
      updateEstimateBadge();
    });

    function updateTrimLabel() {
      const isFull = state.trimStart <= 0.05 && Math.abs(state.trimEnd - state.activeDuration) <= 0.1;
      $("trimDisplay").textContent = isFull ? `0:00 — ${formatTime(state.activeDuration)} (Full)` : `${formatTime(state.trimStart)} — ${formatTime(state.trimEnd)}`;
    }

    document.querySelectorAll("[data-afx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-afx]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.audioFx = btn.dataset.afx;
        updateMasterSummary();
        updateEstimateBadge();
      });
    });

    document.querySelectorAll("[data-vfx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-vfx]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.videoFx = btn.dataset.vfx;
        updateVideoOptSummary();
      });
    });

    ["gifWidthSelect", "gifFpsSelect", "gifBoomerangCheck"].forEach((id) => {
      $(id)?.addEventListener("change", updateEstimateBadge);
    });

    document.querySelectorAll("[data-video-mode]").forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll("[data-video-mode]").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        state.videoMode = tab.dataset.videoMode; ssCloudView();
        $("videoPresetPane").classList.toggle("hidden", state.videoMode !== "shrink");
        $("videoGifPane").classList.toggle("hidden", state.videoMode !== "gif");
        $("videoTargetPane").classList.toggle("hidden", state.videoMode !== "vtarget");
        $("videoExtractPane").classList.toggle("hidden", state.videoMode !== "extract");
        $("videoFxRow").classList.remove("hidden");
        updateVideoProcessLabel(); updateEstimateBadge();
      });
    });

    document.querySelectorAll("[data-vpreset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-vpreset]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active"); state.videoPreset = btn.dataset.vpreset; updateEstimateBadge();
      });
    });

    ["videoTargetVal", "videoTargetUnit", "extractKbpsSelect", "muteVideoToggle", "videoSpeedSelect", "videoFpsSelect"].forEach((id) => {
      $(id).addEventListener("input", () => { updateVideoOptSummary(); updateEstimateBadge(); });
    });

    function updateVideoProcessLabel() {
      const n = state.files.length;
      const route=document.body.dataset.route;
      if(route==='audio'||route==='cutter'||route==='quickaudio'){
        $("processBtnText").textContent=route==='cutter'?'Export selected MP3':route==='quickaudio'?'Quick compress audio':n>1?`Compress ${n} Audio Files Now`:'Compress Audio Now';
        return;
      }
      if (state.videoMode === "gif") $("processBtnText").textContent = n > 1 ? `Convert ${n} Videos to GIF` : "Convert Video to GIF";
      else if (state.videoMode === "extract") $("processBtnText").textContent = n > 1 ? `Extract ${n} MP3s Now` : "Extract MP3 Audio Now";
      else if (state.videoMode === "vtarget") $("processBtnText").textContent = n > 1 ? `Shrink ${n} Videos to Target` : "Shrink Video to Target Size";
      else $("processBtnText").textContent = n > 1 ? `Compress ${n} Videos Now` : "Compress Video Now";
    }

    function getBestVideoMime() {
      const list = [
        { mime: "video/mp4", ext: "mp4", label: "MP4" },
        { mime: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", ext: "mp4", label: "MP4" },
        { mime: "video/webm;codecs=vp8,opus", ext: "webm", label: "WebM" },
        { mime: "video/webm;codecs=vp9,opus", ext: "webm", label: "WebM" },
        { mime: "video/webm", ext: "webm", label: "WebM" }
      ];
      if (typeof MediaRecorder !== "undefined" && typeof MediaRecorder.isTypeSupported === "function") {
        for (const c of list) if (MediaRecorder.isTypeSupported(c.mime)) return c;
      }
      return { mime: "video/webm", ext: "webm", label: "WebM" };
    }

    function getEffectiveAudioKbps(durationSec) {
      if (state.audioMode === "preset") return state.selectedKbps;
      if (state.audioMode === "custom") return Math.min(320, Math.max(24, Number($("audioCustomKbps").value) || 80));
      const val = Math.max(0.05, Number($("audioTargetVal").value) || 2);
      const targetBytes = $("audioTargetUnit").value === "MB" ? val * 1024 * 1024 : val * 1024;
      const dur = Math.max(1, durationSec || 60);
      return Math.min(320, Math.max(24, Math.floor((targetBytes * 8) / (dur * 1000) * 0.94)));
    }

    function updateStudioMetrics(origBytes, estBytes, formatLabel) {
      if ($("metricOrigVal")) $("metricOrigVal").textContent = origBytes ? formatBytes(origBytes) : "—";
      if ($("metricEstVal")) $("metricEstVal").textContent = estBytes ? `~${formatBytes(estBytes)}` : "—";
      if ($("metricSaveVal")) {
        if (origBytes > 0 && estBytes > 0) {
          const pct = Math.round((1 - estBytes / origBytes) * 100);
          $("metricSaveVal").textContent = pct > 0 ? `-${pct}% (${formatBytes(Math.max(0, origBytes - estBytes))})` : "Optimized";
        } else $("metricSaveVal").textContent = "—";
      }
      if ($("studioOutFormatTag") && formatLabel) $("studioOutFormatTag").textContent = formatLabel;
    }

    function updateEstimateBadge() {
      if (!state.files.length) { $("estBadge").textContent="Choose a file"; updateStudioMetrics(0,0,"Ready"); return; }
      const totalOrig = state.files.reduce((sum, f) => sum + (f.size || 0), 0);
      const activeFile = state.files[state.activeIndex];
      const activeOrig = activeFile ? activeFile.size : 0;
      const rawDur = Math.max(1, (state.trimEnd - state.trimStart) || state.activeDuration || 10);
      const aSpeed = Number($("audioSpeedSelect")?.value || 1);
      const dur = rawDur / aSpeed;
      const warnEl = $("audioTargetWarn");

      if (state.mediaType === "audio") {
        const kbps = getEffectiveAudioKbps(dur);
        const estBytes = (kbps * 1000 / 8) * dur;
        $("estBadge").textContent = `Est. ~${formatBytes(estBytes)} (${kbps} kbps)`;
        updateStudioMetrics(totalOrig || activeOrig, estBytes * Math.max(1, state.files.length), `MP3 • ${kbps} kbps`);
        if (warnEl && state.audioMode === "target") {
          const val = Math.max(0.05, Number($("audioTargetVal").value) || 2);
          const targetBytes = $("audioTargetUnit").value === "MB" ? val * 1024 * 1024 : val * 1024;
          const minBytes = (24 * 1000 / 8) * dur;
          if (targetBytes < minBytes * 0.95) {
            warnEl.textContent = `Minimum playable size for ${formatTime(dur)} is ~${formatBytes(minBytes)} (at 24 kbps).`;
            warnEl.classList.remove("hidden");
          } else warnEl.classList.add("hidden");
        } else if (warnEl) warnEl.classList.add("hidden");
      } else if (state.videoMode === "extract") {
        const kbps = Number($("extractKbpsSelect").value) || 128;
        const estBytes = (kbps * 1000 / 8) * ((state.vTrimEnd-state.vTrimStart)||state.activeDuration||10);
        $("estBadge").textContent = `Est. MP3 ~${formatBytes(estBytes)}`;
        updateStudioMetrics(totalOrig || activeOrig, estBytes * Math.max(1, state.files.length), `MP3 Extract • ${kbps} kbps`);
      } else if (state.videoMode === "gif") {
        const gW = Number($("gifWidthSelect")?.value || 480);
        const gFps = Number($("gifFpsSelect")?.value || 12);
        const gDur = Math.min(12, Math.max(0.5, (state.vTrimEnd - state.vTrimStart) || state.activeDuration || 4));
        const estBytes = gW * gW * 0.45 * gFps * gDur * 0.04;
        $("estBadge").textContent = `Est. GIF ~${formatBytes(estBytes)}`;
        updateStudioMetrics(totalOrig || activeOrig, estBytes * Math.max(1, state.files.length), `GIF • ${gW}px @ ${gFps}fps`);
      } else {
        const speed = Number($("videoSpeedSelect").value) || 1;
        const fpsFactor = (Number($("videoFpsSelect").value) || 30) === 24 ? 0.86 : 1;
        const vDur = Math.max(0.5, (state.vTrimEnd - state.vTrimStart) || state.activeDuration || 10);
        const outDur = vDur / speed;
        const muted = $("muteVideoToggle").checked;
        const bestCodec = getBestVideoMime();
        let vKbps = Math.round((state.videoPreset === "lite" ? 650 : state.videoPreset === "hd" ? 2600 : 1300) * fpsFactor);
        let resTag = `${state.videoPreset === "lite" ? "480p" : state.videoPreset === "hd" ? "1080p" : "720p"} ${bestCodec.label}`;
        if (state.videoMode === "vtarget") {
          const val = Math.max(0.2, Number($("videoTargetVal").value) || 8);
          const tBytes = $("videoTargetUnit").value === "MB" ? val * 1024 * 1024 : val * 1024;
          vKbps = Math.max(180, Math.floor((tBytes * 8) / (outDur * 1000)) - (muted ? 0 : 96));
          resTag = `Target ${val}${$("videoTargetUnit").value} ${bestCodec.label}`;
        }
        const estBytes = ((vKbps + (muted ? 0 : 96)) * 1000 / 8) * outDur;
        $("estBadge").textContent = `Est. ~${formatBytes(estBytes)}`;
        updateStudioMetrics(totalOrig || activeOrig, estBytes * Math.max(1, state.files.length), resTag);
      }
    }

    document.querySelectorAll("[data-asmart]").forEach((chip) => {
      chip.addEventListener("click", () => {
        document.querySelectorAll("[data-asmart]").forEach((c) => c.classList.remove("active"));
        chip.classList.add("active");
        const mode = chip.dataset.asmart;
        if (mode === "wa_voice") {
          document.querySelector('[data-audio-mode="preset"]').click();
          document.querySelector('[data-kbps="48"]').click();
          $("monoToggle").checked = true; $("normalizeToggle").checked = true; $("trimSilenceToggle").checked = true; $("voiceClarityToggle").checked = true;
          $("audioSpeedSelect").value = "1";
        } else if (mode === "ringtone") {
          document.querySelector('[data-audio-mode="preset"]').click();
          document.querySelector('[data-kbps="128"]').click();
          $("monoToggle").checked = false; $("normalizeToggle").checked = true; $("fadeToggle").checked = true; $("trimSilenceToggle").checked = true;
          $("audioSpeedSelect").value = "1";
          if (state.activeDuration > 0) {
            state.trimEnd = Math.min(state.activeDuration, state.trimStart + 30);
            $("trimEndRange").value = state.trimEnd;
            updateTrimLabel();
            drawRealWaveform();
          }
          $("audioTrimAccordion")?.classList.add("open");
        } else if (mode === "podcast") {
          document.querySelector('[data-audio-mode="target"]').click();
          $("audioTargetVal").value = 2; $("audioTargetUnit").value = "MB";
          $("monoToggle").checked = true; $("normalizeToggle").checked = true;
        } else if (mode === "music") {
          document.querySelector('[data-audio-mode="preset"]').click();
          document.querySelector('[data-kbps="128"]').click();
          $("monoToggle").checked = false; $("trimSilenceToggle").checked = false; $("voiceClarityToggle").checked = false;
          $("audioSpeedSelect").value = "1";
        }
        updateMasterSummary(); updateEstimateBadge();
      });
    });

    document.querySelectorAll("[data-vsmart]").forEach((chip) => {
      chip.addEventListener("click", () => {
        document.querySelectorAll("[data-vsmart]").forEach((c) => c.classList.remove("active"));
        chip.classList.add("active");
        const mode = chip.dataset.vsmart;
        if (mode === "wa_5mb" || mode === "discord_8mb" || mode === "email_10mb") {
          const mb = mode === "wa_5mb" ? 5 : mode === "discord_8mb" ? 8 : 10;
          document.querySelector('[data-video-mode="vtarget"]').click();
          $("videoTargetVal").value = mb; $("videoTargetUnit").value = "MB";
        } else if (mode === "mp3_128") {
          document.querySelector('[data-video-mode="extract"]').click();
          $("extractKbpsSelect").value = "128";
        }
        updateEstimateBadge();
      });
    });

    let cachedLameScriptText = null;
    async function getLameScriptText() {
      if (cachedLameScriptText) return cachedLameScriptText;
      try {
        const cached = localStorage.getItem("ss_lamejs_v2") || sessionStorage.getItem("ss_lamejs_v1");
        if (cached && cached.length > 5000) { cachedLameScriptText = cached; return cachedLameScriptText; }
      } catch (_) {}
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5500);
        state.cancelEncoding = () => controller.abort();
        const res = await fetch("https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js", { cache: "force-cache", signal: controller.signal }).finally(() => { clearTimeout(timeout); state.cancelEncoding = null; });
        if (res.ok) {
          cachedLameScriptText = await res.text();
          try { localStorage.setItem("ss_lamejs_v2", cachedLameScriptText); } catch (_) {}
          return cachedLameScriptText;
        }
      } catch (_) {}
      return "importScripts('https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js');";
    }
    // MP3 encoder is fetched only when encoding is requested.

    function applyAudioStudioEffect(samples, sampleRate, fx) {
      if (fx === "reverse_clip") {
        samples.reverse();
        return;
      }
      if (fx === "bass_punch") {
        const alpha = Math.min(0.85, (2 * Math.PI * 130) / (sampleRate + 2 * Math.PI * 130));
        let lp = samples[0] || 0;
        for (let i = 0; i < samples.length; i++) {
          lp = lp + alpha * (samples[i] - lp);
          samples[i] = Math.max(-1, Math.min(1, samples[i] + lp * 0.65));
        }
      } else if (fx === "lofi_warm") {
        const alpha = Math.min(0.75, (2 * Math.PI * 3400) / (sampleRate + 2 * Math.PI * 3400));
        let lp = samples[0] || 0;
        for (let i = 0; i < samples.length; i++) {
          lp = lp + alpha * (samples[i] - lp);
          samples[i] = Math.tanh(lp * 1.18);
        }
      } else if (fx === "bright_air" || fx === "vocal_studio") {
        let prev = samples[0] || 0;
        const boost = fx === "bright_air" ? 0.38 : 0.24;
        for (let i = 1; i < samples.length; i++) {
          const curr = samples[i];
          const hp = curr - prev;
          prev = curr;
          samples[i] = Math.max(-1, Math.min(1, curr + hp * boost));
        }
      }
    }

    function getVideoFxFilter(fx) {
      if (fx === "cinema_teal") return "contrast(1.14) saturate(1.16) hue-rotate(-6deg)";
      if (fx === "vivid_reel") return "contrast(1.1) saturate(1.42)";
      return "none";
    }

    function buildAnimatedGifBlob(frames, width, height, delayCs, loopReverse = false) {
      const list = loopReverse && frames.length > 2
        ? [...frames, ...frames.slice(1, -1).reverse()]
        : frames;

      const out = [];
      const pushStr = (s) => { for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i)); };
      const pushU16 = (n) => { out.push(n & 0xff, (n >> 8) & 0xff); };

      pushStr("GIF89a");
      pushU16(width);
      pushU16(height);
      out.push(0xf7, 0, 0);

      for (let idx = 0; idx < 256; idx++) {
        const r = Math.round(((idx >> 5) & 0x07) * 255 / 7);
        const g = Math.round(((idx >> 2) & 0x07) * 255 / 7);
        const b = Math.round((idx & 0x03) * 255 / 3);
        out.push(r, g, b);
      }

      out.push(0x21, 0xff, 0x0b);
      pushStr("NETSCAPE2.0");
      out.push(0x03, 0x01);
      pushU16(0);
      out.push(0x00);

      function lzwEncode8(pixels) {
        const minCode = 8, clearCode = 256, eoiCode = 257;
        let codeSize = minCode + 1;
        let nextCode = 258;
        let dict = new Map();
        const resetDict = () => {
          dict = new Map();
          codeSize = minCode + 1;
          nextCode = 258;
        };
        resetDict();

        const bytes = [];
        let bitBuf = 0, bitCnt = 0;
        const emit = (code) => {
          bitBuf |= (code << bitCnt);
          bitCnt += codeSize;
          while (bitCnt >= 8) {
            bytes.push(bitBuf & 0xff);
            bitBuf >>= 8;
            bitCnt -= 8;
          }
        };

        emit(clearCode);
        let cur = pixels[0] & 0xff;
        for (let i = 1; i < pixels.length; i++) {
          const k = pixels[i] & 0xff;
          const key = (cur << 8) | k;
          if (dict.has(key)) {
            cur = dict.get(key);
          } else {
            emit(cur);
            if (nextCode < 4096) {
              dict.set(key, nextCode++);
              if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
            } else {
              emit(clearCode);
              resetDict();
            }
            cur = k;
          }
        }
        emit(cur);
        emit(eoiCode);
        if (bitCnt > 0) bytes.push(bitBuf & 0xff);

        const packed = [minCode];
        for (let p = 0; p < bytes.length; p += 255) {
          const sl = bytes.slice(p, Math.min(bytes.length, p + 255));
          packed.push(sl.length, ...sl);
        }
        packed.push(0x00);
        return packed;
      }

      for (const rgba of list) {
        const indexed = new Uint8Array(width * height);
        for (let i = 0, p = 0; i < width * height; i++, p += 4) {
          const r3 = Math.min(7, (rgba[p] * 7 + 127) >> 8);
          const g3 = Math.min(7, (rgba[p + 1] * 7 + 127) >> 8);
          const b2 = Math.min(3, (rgba[p + 2] * 3 + 127) >> 8);
          indexed[i] = (r3 << 5) | (g3 << 2) | b2;
        }
        out.push(0x21, 0xf9, 0x04, 0x04);
        pushU16(Math.max(2, delayCs));
        out.push(0x00, 0x00);

        out.push(0x2c);
        pushU16(0); pushU16(0);
        pushU16(width); pushU16(height);
        out.push(0x00);

        const lzw = lzwEncode8(indexed);
        for (let b = 0; b < lzw.length; b++) out.push(lzw[b]);
      }

      out.push(0x3b);
      return new Blob([new Uint8Array(out)], { type: "image/gif" });
    }

    async function convertVideoToGifFile(file, applyManualTrim, onProgress) {
      return new Promise((resolve, reject) => {
        const video = document.createElement("video");
        state.activeVideoEl = video;
        const tempVidUrl = URL.createObjectURL(file);
        video.src = tempVidUrl;
        video.muted = true;
        video.playsInline = true;

        let metadataReady = false;
        const metadataWatch = setInterval(() => { if (state.jobCancelled && !metadataReady) failMetadata(new Error("CANCELLED")); }, 80);
        const metadataTimeout = setTimeout(() => failMetadata(new Error("Video loading timed out.")), 12000);
        function failMetadata(error) {
          if (metadataReady) return; metadataReady = true;
          clearInterval(metadataWatch); clearTimeout(metadataTimeout);
          video.onloadedmetadata = video.onerror = null;
          video.pause(); video.removeAttribute("src"); video.load();
          URL.revokeObjectURL(tempVidUrl); state.activeVideoEl = null; reject(error);
        }
        video.onloadedmetadata = async () => {
          if (metadataReady) return; metadataReady = true;
          clearInterval(metadataWatch); clearTimeout(metadataTimeout);
          try {
            const gifW = Math.min(640, Math.max(200, Number($("gifWidthSelect")?.value || 480)));
            const fps = Math.min(18, Math.max(5, Number($("gifFpsSelect")?.value || 12)));
            const speed = Number($("videoSpeedSelect")?.value || 1);
            const loopReverse = Boolean($("gifBoomerangCheck")?.checked);
            const startT = applyManualTrim ? Math.max(0, state.vTrimStart || 0) : 0;
            const endT = applyManualTrim ? Math.min(video.duration || 8, state.vTrimEnd || video.duration || 8) : Math.min(video.duration || 8, 12);
            const clipDur = Math.min(12,Math.max(0.1, endT - startT));
            const ratio = (video.videoHeight || 720) / Math.max(1, video.videoWidth || 1280);
            const gifH = Math.min(960, Math.max(2, Math.round(gifW * ratio / 2) * 2));

            const canvas = document.createElement("canvas");
            canvas.width = gifW;
            canvas.height = gifH;
            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            const vFilter = getVideoFxFilter(state.videoFx);

            const maxFrames = Math.min(Math.max(1, Math.floor(32000000 / (gifW * gifH * 4))), 120, Math.max(4, Math.round((clipDur / speed) * fps)));
            const stepSec = clipDur / maxFrames;
            const captured = [];

            const seekTo = (t) => new Promise((res, rej) => {
              const target = Math.min(Math.max(0,video.duration-.001),Math.max(0,t));
              let done=false; const finish=(error)=>{if(done)return;done=true;clearInterval(poll);clearTimeout(timeout);video.removeEventListener("seeked",check);video.removeEventListener("loadeddata",check);error?rej(error):res();};
              const check=()=>{if(state.jobCancelled)return finish(new Error("CANCELLED"));if(!video.seeking&&video.readyState>=2&&Math.abs(video.currentTime-target)<.08)finish();};
              const poll=setInterval(check,60), timeout=setTimeout(()=>finish(new Error("Video frame seek timed out. Try a shorter clip.")),8000);
              video.addEventListener("seeked",check);video.addEventListener("loadeddata",check);video.currentTime=target;check();
            });

            for (let i = 0; i < maxFrames; i++) {
              if (state.jobCancelled) throw new Error("CANCELLED");
              await seekTo(startT + i * stepSec);
              ctx.filter = vFilter;
              ctx.drawImage(video, 0, 0, gifW, gifH);
              captured.push(ctx.getImageData(0, 0, gifW, gifH).data);
              onProgress(Math.min(88, Math.round(((i + 1) / maxFrames) * 85)));
            }

            onProgress(92);
            const delayCs = Math.max(2, Math.round(100 * clipDur / (maxFrames * speed)));
            await new Promise(r=>setTimeout(r,0));
            if(state.jobCancelled) throw new Error("CANCELLED");
            const gifBlob = buildAnimatedGifBlob(captured, gifW, gifH, delayCs, loopReverse);
            URL.revokeObjectURL(tempVidUrl);
            state.activeVideoEl = null;
            onProgress(100);
            const baseName = file.name.replace(/\.[^.]+$/, "");
            resolve({ blob: gifBlob, filename: `${baseName}_sonicshrink.gif`, originalSize: file.size, isAudio: false, isGif: true });
          } catch (err) {
            URL.revokeObjectURL(tempVidUrl);
            state.activeVideoEl = null;
            reject(err);
          }
        };
        video.onerror = () => failMetadata(new Error("Could not read video for GIF conversion."));
      });
    }

    function floatTo16BitPCM(float32Arr) {
      const len = float32Arr.length, out = new Int16Array(len);
      for (let i = 0; i < len; i++) {
        let s = float32Arr[i];
        if (s > 1) s = 1; else if (s < -1) s = -1;
        out[i] = s < 0 ? (s * 32768) | 0 : (s * 32767) | 0;
      }
      return out;
    }

    function applyHighPassFilter(samples, sampleRate, cutoffHz = 85) {
      const rc = 1 / (2 * Math.PI * cutoffHz), dt = 1 / sampleRate, alpha = rc / (rc + dt);
      let prevIn = samples[0] || 0, prevOut = 0;
      for (let i = 1; i < samples.length; i++) {
        const curr = samples[i];
        prevOut = alpha * (prevOut + curr - prevIn);
        prevIn = curr; samples[i] = prevOut;
      }
    }

    function fastResampleByFactor(input, factor) {
      if (!factor || Math.abs(factor - 1) < 0.005) return input;
      const outLen = Math.max(1, Math.floor(input.length / factor));
      const out = new Float32Array(outLen);
      for (let i = 0; i < outLen; i++) {
        const pos = i * factor;
        const idx = pos | 0;
        const frac = pos - idx;
        const s0 = input[idx] || 0;
        const s1 = input[idx + 1] !== undefined ? input[idx + 1] : s0;
        out[i] = s0 + (s1 - s0) * frac;
      }
      return out;
    }

    /* Fast Processing V3: lazy, version-pinned browser codecs; existing engines remain fallback. */
    const ssFastVersion = '1.59.0';
    const ssFastCDN = 'https://cdn.jsdelivr.net/npm/';
    let ssFastCorePromise, ssFastMp3Promise;
    function ssFastLoadScript(url, ready) {
      if (ready()) return Promise.resolve();
      return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = url; script.async = true; script.crossOrigin = 'anonymous';
        let settled = false;
        const finish = (ok) => {
          if (settled) return; settled = true; clearTimeout(timer);
          script.onload = script.onerror = null;
          if (ok && ready()) resolve();
          else { script.remove(); reject(new Error('Fast codec unavailable')); }
        };
        const timer = setTimeout(() => finish(false), 7000);
        script.onload = () => finish(true); script.onerror = () => finish(false);
        document.head.appendChild(script);
      });
    }
    function ssFastCore() {
      if (!ssFastCorePromise) ssFastCorePromise = ssFastLoadScript(
        `${ssFastCDN}mediabunny@${ssFastVersion}/dist/bundles/mediabunny.min.cjs`,
        () => !!window.Mediabunny?.Conversion
      ).catch(() => ssFastLoadScript(
        `https://unpkg.com/mediabunny@${ssFastVersion}/dist/bundles/mediabunny.min.cjs`,
        () => !!window.Mediabunny?.Conversion
      )).then(() => window.Mediabunny).catch(() => {ssFastCorePromise=null;return null;});
      return ssFastCorePromise;
    }
    async function ssFastMp3Core() {
      if (!ssFastMp3Promise) ssFastMp3Promise = (async () => {
        const M = await ssFastCore();
        if (!M || !window.WebAssembly || !window.Worker || !window.AudioBuffer) return null;
        if (!(await M.canEncodeAudio('mp3'))) {
          const path=`@mediabunny/mp3-encoder@${ssFastVersion}/dist/bundles/mediabunny-mp3-encoder.min.js`;
          const ready=()=>!!window.MediabunnyMp3Encoder?.registerMp3Encoder;
          await ssFastLoadScript(ssFastCDN+path,ready).catch(()=>ssFastLoadScript('https://unpkg.com/'+path,ready));
          window.MediabunnyMp3Encoder.registerMp3Encoder();
        }
        return M;
      })().catch(() => null).then(m=>{if(!m)ssFastMp3Promise=null;return m;});
      return ssFastMp3Promise;
    }
    function ssFastCheck() { if (state.jobCancelled) throw new Error('CANCELLED'); }
    async function ssFastEncodeMp3(buffers, sr, channels, kbps, progress) {
      // LAME accepts only MPEG sample rates and bitrate combinations; preserve legacy handling for others.
      const rates = [8000,11025,12000,16000,22050,24000,32000,44100,48000];
      const bitrates = sr >= 32000 ? [32,40,48,56,64,80,96,112,128,160,192,224,256,320] : [8,16,24,32,40,48,56,64,80,96,112,128,144,160];
      if (!rates.includes(sr) || !bitrates.includes(kbps)) return null;
      if (!buffers[0]?.length) return null;
      let loadTimer;
      let M;
      try {
        M = await Promise.race([ssFastMp3Core(),new Promise(resolve=>{loadTimer=setTimeout(()=>resolve(null),4500)})]);
      } finally {clearTimeout(loadTimer)}
      ssFastCheck();
      if (!M) return null;
      let output, done = false;
      try {
        const target = new M.BufferTarget();
        output = new M.Output({format:new M.Mp3OutputFormat(),target});
        const source = new M.AudioBufferSource({codec:'mp3',bitrate:kbps*1000});
        output.addAudioTrack(source);
        state.cancelEncoding = () => { Promise.resolve(output.cancel()).catch(()=>{}); };
        await output.start(); ssFastCheck();
        // Feed bounded PCM chunks instead of creating another full-size audio copy.
        const n = buffers[0].length, chunk = sr * 2;
        for (let pos=0; pos<n; pos+=chunk) {
          ssFastCheck();
          const end=Math.min(n,pos+chunk);
          const b=new AudioBuffer({length:end-pos,numberOfChannels:channels,sampleRate:sr});
          for(let c=0;c<channels;c++) b.copyToChannel(buffers[c].subarray(pos,end),c);
          await source.add(b); ssFastCheck();
          progress?.(Math.min(98,Math.round(end/n*98)));
          if(pos%(chunk*4)===0)await new Promise(r=>setTimeout(r,0));
        }
        source.close(); await output.finalize(); ssFastCheck();
        if(!target.buffer?.byteLength) throw new Error('Empty fast MP3 output');
        done=true; progress?.(100);
        return new Blob([target.buffer],{type:'audio/mpeg'});
      } catch(err) {
        ssFastCheck(); console.warn('[SonicShrink] MP3 fast path fallback:',err); return null;
      } finally {
        if(output&&!done) try { await output.cancel(); } catch(_){}
        state.cancelEncoding=null;
      }
    }
    // V4: worker-owned demux / codec / mux, with actual track and duration checks.
    // Keep the existing compatibility encoders for unsupported codecs and advanced effects.
    function ssNativeWorkerMain() {
      const root='https://cdn.jsdelivr.net/npm/', alt='https://unpkg.com/', ver='1.59.0';
      function load(path, ready) {
        if(ready())return;
        try{importScripts(root+path);}catch(_){importScripts(alt+path);}
        if(!ready())throw Error('Codec library unavailable');
      }
      async function prepareMp3(M){
        if(!await M.canEncodeAudio('mp3')){
          load(`@mediabunny/mp3-encoder@${ver}/dist/bundles/mediabunny-mp3-encoder.min.js`,()=>!!self.MediabunnyMp3Encoder?.registerMp3Encoder);
          if(!self.ssMp3Registered){self.MediabunnyMp3Encoder.registerMp3Encoder();self.ssMp3Registered=true;}
        }
      }
      // Check presentation order, including B-frames. Do not infer CFR from average FPS.
      async function matchesRate(M,track,fps,seconds){
        if(!M.EncodedPacketSink||!(fps>0&&seconds>0)||seconds*fps>24000)return false;
        const deadline=performance.now()+600;
        const pts=[];
        try{
          const sink=new M.EncodedPacketSink(track);
          for await(const p of sink.packets(undefined,undefined,{metadataOnly:true})){
            if(!Number.isFinite(p.timestamp)||pts.length>=24000||performance.now()>deadline)return false;
            pts.push(p.timestamp);
          }
        }catch{return false;}
        if(pts.length<2)return false;
        pts.sort((a,b)=>a-b);
        if(Math.abs(pts.length-seconds*fps)<=1.05 && pts.every((t,i)=>Math.abs((t-pts[0])-i/fps)<.00012))return fps;
        // The standard 30 preset accepts camera cadence near 30, preserving original timestamps.
        if(fps!==30||pts.length<60)return false;
        const avg=(pts.length-1)/(pts[pts.length-1]-pts[0]);
        if(!(avg>=29.5&&avg<=30.01)||Math.abs(pts.length-seconds*avg)>2)return false;
        for(let i=1;i<pts.length;i++){
          const delta=pts[i]-pts[i-1];
          if(delta<.025||delta>.045)return false;
        }
        return +avg.toFixed(2);
      }
      async function streamline(M,track,video,opts){
        if(opts.ext!=='mp4'||!opts.full||opts.start!==0||opts.target)return '';
        const hints=[];
        try{
          const width=await track.getDisplayWidth(),height=await track.getDisplayHeight();
          if(width===opts.width&&height===opts.height){
            delete video.width;delete video.height;delete video.fit;
            hints.push('original dimensions');
          }
        }catch{}
        const cadence=await matchesRate(M,track,opts.fps,opts.end);
        if(cadence){
          delete video.frameRate;
          hints.push('original '+cadence+' fps');
        }
        return hints.join(' + ');
      }
      let warming=Promise.resolve();
      self.onmessage=async ({data:{file,opts,warm,warmKind}})=>{
        if(warm){warming=warming.then(async()=>{try{load(`mediabunny@${ver}/dist/bundles/mediabunny.min.cjs`,()=>!!self.Mediabunny?.Conversion);if(warmKind==='audio')await prepareMp3(self.Mediabunny);self.postMessage({type:'warm-ready'});}catch(e){self.postMessage({type:'warm-failed',message:e?.message||'Codec load failed'});}});return;}
        await warming;
        let input,output,conversion,done=false;
        try{
          load(`mediabunny@${ver}/dist/bundles/mediabunny.min.cjs`,()=>!!self.Mediabunny?.Conversion);
          const M=self.Mediabunny;
          input=new M.Input({source:new M.BlobSource(file),formats:M.ALL_FORMATS});
          const audioTrack=await input.getPrimaryAudioTrack();
          const videoTrack=opts.kind==='video'?await input.getPrimaryVideoTrack():null;
          let target;
          let video,audio,format,ext,expected,trim;
          if(opts.kind==='audio'){
            if(!audioTrack)throw Error('Missing audio track');
            await prepareMp3(M);
            const duration=await input.computeDuration();
            const start=Math.max(0,opts.start||0),end=Math.min(duration,opts.end||duration);
            expected=end-start;if(!Number.isFinite(expected)||expected<=0)throw Error('Invalid audio duration');
            trim={start,end};ext='mp3';format=new M.Mp3OutputFormat();video={discard:true};
            const sourceRate=(await audioTrack.getSampleRate?.())||audioTrack.sampleRate||44100;
            const sampleRate=[32000,44100,48000].includes(sourceRate)?sourceRate:44100;
            audio={codec:'mp3',bitrate:opts.kbps*1000,numberOfChannels:opts.mono?1:opts.stereo?2:Math.min(2,(await audioTrack.getNumberOfChannels?.())||audioTrack.numberOfChannels||2),sampleRate,forceTranscode:true};
          }else{
            if(!videoTrack)throw Error('Missing video track');
            const mp4=opts.ext==='mp4';ext=opts.ext;format=mp4?new M.Mp4OutputFormat():new M.WebMOutputFormat();
            video={width:opts.width,height:opts.height,fit:'contain',frameRate:opts.fps,codec:mp4?'avc':'vp8',bitrate:opts.bps,hardwareAcceleration:'prefer-hardware',forceTranscode:true};
            // Preserve compatible AAC rather than unnecessarily requiring an AAC encoder on Android.
            // Target mode still needs the requested bitrate, so do not bypass its audio budget.
            const aacCopy=mp4&&!opts.target&&!opts.muted&&audioTrack&&await audioTrack.getCodec?.()==='aac'&&opts.start<.001&&opts.full;
            audio=opts.muted?{discard:true}:aacCopy?{codec:'aac'}:{codec:mp4?'aac':'opus',bitrate:96000,numberOfChannels:2};
            // For full-file jobs, leave the trim origin at its natural default (AAC priming can be negative).
            trim=opts.start<.001&&opts.full?undefined:{start:opts.start,end:opts.end};expected=opts.end-opts.start;
          }
          const standardVideo=videoTrack?{...video}:null;
          let path=videoTrack?await streamline(M,videoTrack,video,opts):'';
          const init=async()=>{target=new M.BufferTarget();output=new M.Output({format,target});return M.Conversion.init({input,output,video,audio,tracks:'primary',...(trim?{trim}:{}),showWarnings:false,tags:{}});};
          const startConversion=async()=>{
            if(path){
              try{const candidate=await init();if(candidate.isValid)return candidate;}catch{}
              try{await output?.cancel();}catch{}
              video=standardVideo;path='';
            }
            return init();
          };
          try{conversion=await startConversion();}catch(e){if(opts.kind!=='video'||!/codec|encoder|hardware|config|support/i.test(e?.message||''))throw e;try{await output?.cancel();}catch(_){}video.hardwareAcceleration='no-preference';conversion=await init();}
          if(opts.kind==='video'&&!conversion.isValid&&video.hardwareAcceleration==='prefer-hardware'){
            try{await conversion.cancel();}catch(_){}video.hardwareAcceleration='no-preference';conversion=await init();
          }
          const used=conversion.utilizedTracks||[];
          if(!conversion.isValid||(videoTrack&&!used.some(t=>t.id===videoTrack.id))||(!opts.muted&&audioTrack&&!used.some(t=>t.id===audioTrack.id)))throw Error('Unsupported track configuration');
          let last=0;
          conversion.onProgress=p=>{const now=performance.now();if(now-last>=150){last=now;self.postMessage({type:'progress',pct:Math.min(97,Math.round(p*97))});}};
          self.postMessage({type:'started'});
          const startEncode=performance.now();
          await conversion.execute();
          const encodeSeconds=(performance.now()-startEncode)/1000;
          const buffer=target.buffer;if(!buffer?.byteLength)throw Error('Empty output');
          const videoBlob=videoTrack?new Blob([buffer],{type:ext==='mp4'?'video/mp4':'video/webm'}):null;
          const check=new M.Input({source:new M.BlobSource(videoBlob||new Blob([buffer])),formats:M.ALL_FORMATS});
          try{
            if(videoTrack&&!await check.getPrimaryVideoTrack())throw Error('Missing output video');
            if(!opts.muted&&audioTrack&&!await check.getPrimaryAudioTrack())throw Error('Missing output audio');
            const duration=await check.computeDuration();
            if(!Number.isFinite(duration)||Math.abs(duration-expected)>Math.max(.5,expected*.03))throw Error('Unexpected output duration');
          }finally{check.dispose();}
          try{input.dispose();}catch(_){};input=null;conversion=null;output=null;
          done=true;
          if(videoBlob)self.postMessage({type:'done',blob:videoBlob,ext,path,encodeSeconds});
          else self.postMessage({type:'done',buffer,ext},[buffer]);
        }catch(e){self.postMessage({type:'fallback',message:e?.message||'Native codec unavailable'});}
        finally{if(!done)try{if(conversion)await conversion.cancel();else if(output)await output.cancel();}catch(_){};try{input?.dispose();}catch(_){}}
      };
    }
    // Shared on-demand native worker: warm while selecting settings; recycle only successful jobs.
    let ssWarmVideoSlot=null,ssCodecNetworkFailedUntil=0;
    function ssMakeNativeWorker(){
      const url=URL.createObjectURL(new Blob(['('+ssNativeWorkerMain.toString()+')();'],{type:'text/javascript'}));
      try{return {worker:new Worker(url),url};}catch(e){URL.revokeObjectURL(url);throw e;}
    }
    function ssDropWarmVideo(){const slot=ssWarmVideoSlot;if(!slot)return;ssWarmVideoSlot=null;clearTimeout(slot.expiry);slot.worker.terminate();URL.revokeObjectURL(slot.url);}
    function ssWarmVideoWorker(kind='video'){
      if(ssWarmVideoSlot){if(kind==='audio'&&ssWarmVideoSlot.kind!=='audio'){ssWarmVideoSlot.kind='audio';ssWarmVideoSlot.worker.postMessage({warm:true,warmKind:'audio'});}return;}
      if(Date.now()<ssCodecNetworkFailedUntil||!window.Worker||(kind==='video'&&(!window.VideoEncoder||!window.VideoDecoder))||(kind==='audio'&&!window.AudioDecoder))return;
      try{const slot=ssMakeNativeWorker();slot.kind=kind;ssWarmVideoSlot=slot;
        slot.expiry=setTimeout(()=>{if(ssWarmVideoSlot===slot)ssDropWarmVideo();},60000);
        slot.worker.onerror=()=>{if(ssWarmVideoSlot===slot)ssDropWarmVideo();};
        slot.worker.onmessage=({data})=>{if(data.type==='warm-failed'&&ssWarmVideoSlot===slot){if(/load|fetch|network|importscripts|library/i.test(data.message||''))ssCodecNetworkFailedUntil=Date.now()+20000;ssDropWarmVideo();}};
        slot.worker.postMessage({warm:true,warmKind:kind});
      }catch(_){ssDropWarmVideo();}
    }
    window.addEventListener('pagehide',ssDropWarmVideo);
    function ssNativeConvert(file,opts,progress,onFailure){
      if(!window.Worker||(!ssWarmVideoSlot&&Date.now()<ssCodecNetworkFailedUntil))return Promise.resolve(null);
      ssFastCheck();let worker,url;
      try{if(ssWarmVideoSlot){const slot=ssWarmVideoSlot;ssWarmVideoSlot=null;clearTimeout(slot.expiry);({worker,url}=slot);}else{({worker,url}=ssMakeNativeWorker());}}
      catch(e){if(url)URL.revokeObjectURL(url);return Promise.resolve(null);}
      return new Promise((resolve,reject)=>{
        let settled=false,timeout;
        const finish=(value,error)=>{if(settled)return;settled=true;clearTimeout(timeout);
          worker.onmessage=worker.onerror=worker.onmessageerror=null;
          if(value&&!error&&!state.jobCancelled&&!ssWarmVideoSlot){
            const slot={worker,url,kind:opts.kind};ssWarmVideoSlot=slot;
            slot.expiry=setTimeout(()=>{if(ssWarmVideoSlot===slot)ssDropWarmVideo();},25000);
            worker.onerror=()=>{if(ssWarmVideoSlot===slot)ssDropWarmVideo();};
          }else{worker.terminate();URL.revokeObjectURL(url);}
          state.cancelEncoding=null;error?reject(error):resolve(value);
        };
        const arm=ms=>{clearTimeout(timeout);timeout=setTimeout(()=>finish(null),ms);};
        state.cancelEncoding=()=>finish(null,new Error('CANCELLED'));
        worker.onerror=()=>finish(null);worker.onmessageerror=()=>finish(null);
        worker.onmessage=({data})=>{
          if(state.jobCancelled)return finish(null,new Error('CANCELLED'));
          if(data.type==='started'){ $('outWaveTag').textContent=opts.kind==='audio'?'Fast MP3':'Fast video';arm(60000);return; }
          if(data.type==='progress'){arm(60000);progress?.(data.pct);return;}
          if(data.type==='done'){const mime=data.ext==='mp3'?'audio/mpeg':data.ext==='mp4'?'video/mp4':'video/webm';finish({blob:data.blob||new Blob([data.buffer],{type:mime}),ext:data.ext,path:data.path,encodeSeconds:data.encodeSeconds});return;}
          if(data.type==='warm-ready')return;if(data.type==='warm-failed'){if(/load|fetch|network|importscripts|library/i.test(data.message||''))ssCodecNetworkFailedUntil=Date.now()+20000;return finish(null);}
          if(data.type==='fallback'){if(/load|fetch|network|importscripts|library/i.test(data.message||''))ssCodecNetworkFailedUntil=Date.now()+20000;console.warn('[SonicShrink] Native codec fallback:',data.message);if(opts.kind==='video')onFailure?.(data.message);finish(null);}
        };
        arm(16000);try{worker.postMessage({file,opts});}catch(e){finish(null);}
      });
    }
    async function ssFastEncodeVideo(file, opts, progress) {
      if(!window.VideoEncoder||!window.VideoDecoder||opts.speed!==1||state.videoFx!=='none')return null;
      // Use the actual requested MP4 preference even when MediaRecorder only advertises WebM.
      let failure='',started=false;
      const report=p=>{if(p>0)started=true;progress?.(p);};
      const fast=await ssNativeConvert(file,{...opts,kind:'video',ext:'mp4'},report,e=>failure=e);
      if(fast)return fast;ssFastCheck();
      // A second native format only helps for codec/configuration errors, not a failed CDN or a late encode failure.
      if(!started&&failure&&!/library|load|fetch|network|importscripts/i.test(failure)&&getBestVideoMime().ext==='webm'){
        $('liveCompressStage').textContent='Checking alternate video codec…';
        return ssNativeConvert(file,{...opts,kind:'video',ext:'webm'},report);
      }
      return null;
    }
    async function ssFastPlainAudio(file,applyManualTrim,progress){
      if(!window.AudioDecoder||!window.Worker||state.audioMode==='target'||state.audioFx!=='flat'||Number($('audioSpeedSelect').value)!==1||['voiceClarityToggle','trimSilenceToggle','normalizeToggle','fadeToggle'].some(id=>$(id).checked))return null;
      const kbps=getEffectiveAudioKbps(60),mono=$('monoToggle').checked;
      const allowed=[32,40,48,56,64,80,96,112,128,160,192,224,256,320];
      if(!allowed.includes(kbps))return null;
      const fast=await ssNativeConvert(file,{kind:'audio',kbps,mono,start:applyManualTrim?state.trimStart:0,end:applyManualTrim?state.trimEnd:0},progress);
      ssFastCheck();if(!fast)return null;
      return {blob:fast.blob,filename:`${file.name.replace(/\.[^.]+$/,'')}_sonicshrink_${kbps}kbps.mp3`,originalSize:file.size,kbps};
    }
    // V10: independent, single-stream WASM LAME path; no MP3 segment joins or nested codec workers.
    function ssDirectLameWorker(){
      const base='https://cdn.jsdelivr.net/npm/wasm-media-encoders@0.7.0/',alt='https://unpkg.com/wasm-media-encoders@0.7.0/';
      let encoder,ready;
      function init(){return ready||(ready=(async()=>{
        const js='dist/umd/WasmMediaEncoder.min.js';
        try{importScripts(base+js);}catch(e){importScripts(alt+js);}
        if(!self.WasmMediaEncoder?.createEncoder)throw Error('WASM LAME library unavailable');
        try{encoder=await self.WasmMediaEncoder.createEncoder('audio/mpeg',base+'wasm/mp3.wasm');}
        catch(e){encoder=await self.WasmMediaEncoder.createEncoder('audio/mpeg',alt+'wasm/mp3.wasm');}
      })());}
      let parts=[];
      self.onmessage=async({data:d})=>{try{
        if(d.type==='warm'){
          await init();
          let cost=0;
          if(d.measure){
            // Synthetic stereo only. No selected file data enters the trial.
            const sr=44100,left=new Float32Array(sr/2),right=new Float32Array(sr/2);
            let seed=123;
            for(let i=0;i<left.length;i++){
              seed=(Math.imul(1664525,seed)+1013904223)>>>0;
              left[i]=.43*Math.sin(i*.041)+.31*Math.sin(i*.075)+.04*(seed/2147483648-1);
              right[i]=.54*left[i]+.22*Math.sin(i*.034);
            }
            encoder.configure({channels:2,sampleRate:sr,outputSampleRate:sr,bitrate:128});
            encoder.encode([left,right]);
            const t=performance.now();
            encoder.encode([left,right]);encoder.encode([left,right]);
            cost=(performance.now()-t)/1000;
            encoder.finalize();
          }
          self.postMessage({type:'warm-ready',cost});return;
        }
        if(d.type==='start'){await init();parts=[];encoder.configure({channels:d.channels,sampleRate:d.sr,outputSampleRate:d.sr,bitrate:d.kbps});self.postMessage({type:'next'});return;}
        if(d.type==='pcm'){const b=encoder.encode(d.buffers);if(b.length)parts.push(b.slice());self.postMessage({type:'next'});return;}
        if(d.type==='finish'){const b=encoder.finalize();if(b.length)parts.push(b.slice());const blob=new Blob(parts,{type:'audio/mpeg'});parts=[];if(!blob.size)throw Error('Empty MP3');self.postMessage({type:'done',blob});}
      }catch(e){parts=[];self.postMessage({type:'failed',message:e?.message||'WASM MP3 failed'});}};
    }
    let ssLameSlot=null,ssLameUnavailableUntil=0;
    function ssDisposeLame(slot){if(!slot)return;clearTimeout(slot.timer);slot.worker.terminate();URL.revokeObjectURL(slot.url);if(ssLameSlot===slot)ssLameSlot=null;}
    function ssDropDirectLame(){ssDisposeLame(ssLameSlot);}
    function ssWarmDirectLame(){
      if(ssLameSlot||!window.WebAssembly||!window.Worker||Date.now()<ssLameUnavailableUntil)return;
      const url=URL.createObjectURL(new Blob(['('+ssDirectLameWorker.toString()+')();'],{type:'application/javascript'}));
      try{
        const slot={url,worker:new Worker(url),ready:false};ssLameSlot=slot;
        const fail=()=>{ssLameUnavailableUntil=Date.now()+60000;ssDisposeLame(slot);
          ssHybrid.measured(.26);ssEngines.audio.refresh();if(!navigator.connection?.saveData)ssFastMp3Core().catch(()=>{});};
        slot.worker.onerror=fail;
        slot.worker.onmessage=({data})=>{if(data.type==='warm-ready'){slot.ready=true;
          if(data.cost>0){ssHybrid.measured(data.cost+.005);ssEngines.audio.refresh();}clearTimeout(slot.timer);slot.timer=setTimeout(()=>ssDisposeLame(slot),60000);}else if(data.type==='failed')fail();};
        slot.timer=setTimeout(fail,4500);slot.worker.postMessage({type:'warm',measure:state.files.length===1&&state.files[0].size>524288&&document.body.dataset.route==='audio'});
      }catch(e){URL.revokeObjectURL(url);ssLameUnavailableUntil=Date.now()+60000;}
    }
    window.addEventListener('pagehide',ssDropDirectLame);
    function ssEncodeDirectLame(buffers,sr,channels,kbps,progress){
      const rates=[8000,11025,12000,16000,22050,24000,32000,44100,48000],bitrates=[8,16,24,32,40,48,64,80,96,112,128,160,192,224,256,320];
      if(!rates.includes(sr)||!bitrates.includes(kbps)||!buffers[0]?.length||buffers.some(x=>!x||x.length!==buffers[0].length))return Promise.resolve(null);
      ssWarmDirectLame();const slot=ssLameSlot;if(!slot)return Promise.resolve(null);
      ssLameSlot=null;clearTimeout(slot.timer);
      const w=slot.worker,n=buffers[0].length,step=sr*4;let pos=0,settled=false,timer;
      return new Promise((resolve,reject)=>{
        const finish=(blob,error)=>{if(settled)return;settled=true;clearTimeout(timer);w.onmessage=w.onerror=w.onmessageerror=null;state.cancelEncoding=null;
          if(blob&&!error&&!state.jobCancelled&&!ssLameSlot){ssLameSlot=slot;slot.ready=true;slot.timer=setTimeout(()=>ssDisposeLame(slot),30000);w.onerror=()=>ssDisposeLame(slot);}
          else ssDisposeLame(slot);
          error?reject(error):resolve(blob);};
        const fail=()=>{ssLameUnavailableUntil=Date.now()+60000;finish(null);};
        const arm=ms=>{clearTimeout(timer);timer=setTimeout(fail,ms);};
        state.cancelEncoding=()=>finish(null,Error('CANCELLED'));
        w.onerror=w.onmessageerror=fail;
        // One worker preserves frame order. Keep at most one extra block queued.
        const pending=[];
        const send=()=>{
          if(state.jobCancelled)return finish(null,Error('CANCELLED'));
          arm(30000);
          const completed=pending.shift()||0;
          progress?.(Math.min(99,Math.round(completed/n*99)));
          if(completed===n){w.postMessage({type:'finish'});return;}
          while(pos<n&&pending.length<2){
            const end=Math.min(n,pos+step);
            const chunks=buffers.map(x=>x.slice(pos,end));
            pos=end;pending.push(end);
            w.postMessage({type:'pcm',buffers:chunks},chunks.map(x=>x.buffer));
          }
        };
        w.onmessage=({data:d})=>{if(state.jobCancelled)return finish(null,Error('CANCELLED'));try{
          if(d.type==='warm-ready')return;
          if(d.type==='failed')return fail();
          if(d.type==='next'){$('outWaveTag').textContent='Fast WASM MP3';send();return;}
          if(d.type==='done'){if(!d.blob?.size)return fail();progress?.(100);finish(d.blob);}
        }catch(e){fail();}};
        arm(slot.ready?5000:4500);try{w.postMessage({type:'start',sr,channels,kbps});}catch(e){fail();}
      });
    }

    let ssEncoderName='';
    async function encodeMp3WithWorkers(channelBuffers, sampleRate, numChannels, kbps, onProgress) {
      ssFastCheck();
      const directWasm=state.mediaType==='audio'?await ssEncodeDirectLame(channelBuffers,sampleRate,numChannels,kbps,onProgress):null;
      ssFastCheck();if(directWasm){ssEncoderName='WASM';return directWasm;}
      const fast = Date.now()<ssCodecNetworkFailedUntil?null:await ssFastEncodeMp3(channelBuffers, sampleRate, numChannels, kbps, onProgress);
      ssFastCheck();
      if (fast){ssEncoderName='Media encoder';return fast;}
      ssEncoderName='Compatibility';
      // Compatibility mode uses the original LameJS workers.
      $("outWaveTag").textContent="MP3 compatibility";
      onProgress?.(0);
      const lameSrc = await getLameScriptText();
      return new Promise((resolve, reject) => {
        if (state.jobCancelled) return reject(new Error("CANCELLED"));
        const totalSamples = channelBuffers[0].length;
        const hw = navigator.hardwareConcurrency || 4;
        const workerCount = Math.min(!$("turboSpeedToggle")?.checked ? 1 : (navigator.deviceMemory || 4) <= 2 ? 1 : /Android|iPhone|iPad/i.test(navigator.userAgent) ? 2 : 4, Math.max(1, hw - 1), Math.max(1, Math.ceil(totalSamples / (1152 * 160))));
        const rawChunk = Math.ceil(totalSamples / workerCount);
        const chunkSize = Math.max(1152, Math.ceil(rawChunk / 1152) * 1152);

        const workerCode = `
          ${lameSrc}
          const floatTo16BitPCM = ${floatTo16BitPCM.toString()};
          self.onmessage = function(e) {
            const { index, sampleRate, channels, kbps } = e.data;
            const left=floatTo16BitPCM(e.data.left),right=e.data.right?floatTo16BitPCM(e.data.right):null;
            const encoder = new lamejs.Mp3Encoder(channels, sampleRate, kbps);
            const blockSize = 1152;
            const mp3Data = [];
            const total = left.length;
            let lastReported = 0;
            for (let i = 0; i < total; i += blockSize) {
              const lChunk = left.subarray(i, i + blockSize);
              const rChunk = channels === 2 ? right.subarray(i, i + blockSize) : undefined;
              const buf = channels === 2 ? encoder.encodeBuffer(lChunk, rChunk) : encoder.encodeBuffer(lChunk);
              if (buf.length > 0) mp3Data.push(buf);
              const pct = Math.floor((i / total) * 100);
              if (pct - lastReported >= 4) {
                lastReported = pct;
                self.postMessage({ type: "progress", index, pct });
              }
            }
            const end = encoder.flush();
            if (end.length > 0) mp3Data.push(end);
            self.postMessage({ type: "done", index, mp3Data }, [...new Set(mp3Data.map(x=>x.buffer))]);
          };
        `;

        const blobUrl = URL.createObjectURL(new Blob([workerCode], { type: "application/javascript" }));
        const results = new Array(workerCount);
        const workerProgress = new Array(workerCount).fill(0);
        let completed = 0, activeWorkers = 0, watchdog;
        state.activeWorkers = [];
        const cleanup = () => { clearTimeout(watchdog);state.activeWorkers.forEach(w => w.terminate()); state.activeWorkers = []; URL.revokeObjectURL(blobUrl); state.cancelEncoding = null; };
        state.cancelEncoding = () => { cleanup(); reject(new Error("CANCELLED")); };
        const arm=()=>{clearTimeout(watchdog);watchdog=setTimeout(()=>{cleanup();reject(Error("MP3 encoder stalled. Try a shorter track."));},60000);};arm();
        if (!totalSamples) { cleanup(); reject(new Error("Empty audio")); return; }
        for (let w = 0; w < workerCount; w++) {
          const start = w * chunkSize, end = Math.min(totalSamples, start + chunkSize);
          if (start >= end) continue;
          activeWorkers++;

          const left = channelBuffers[0].slice(start, end);
          const right = numChannels === 2 ? channelBuffers[1].slice(start, end) : null;

          let worker;
          try { worker = new Worker(blobUrl); } catch(err) { cleanup(); reject(err); return; }
          state.activeWorkers.push(worker);
          worker.onmessage = (ev) => {
            if (state.jobCancelled) { worker.terminate(); return; }
            arm();
            if (ev.data.type === "progress") {
              workerProgress[ev.data.index] = ev.data.pct;
              if (onProgress) onProgress(Math.min(99, Math.round(workerProgress.reduce((a, b) => a + b, 0) / activeWorkers)));
              return;
            }
            workerProgress[ev.data.index] = 100;
            results[ev.data.index] = ev.data.mp3Data;
            worker.terminate();
            completed++;
            if (onProgress) onProgress(Math.round(workerProgress.reduce((a, b) => a + b, 0) / activeWorkers));
            if (completed === activeWorkers) {
              cleanup();
              const merged = [];
              results.forEach((chunks) => { if (chunks) for(const chunk of chunks) merged.push(chunk); });
              resolve(new Blob(merged, { type: "audio/mpeg" }));
            }
          };
          worker.onerror = (err) => {
            cleanup(); reject(Error(/importScripts|load/i.test(err.message||'')?'MP3 codec could not load. Check your internet and retry.':'MP3 encoding failed. Try again.'));
          };
          try{worker.postMessage({ index: w, left, right, sampleRate, channels: numChannels, kbps }, right ? [left.buffer, right.buffer] : [left.buffer]);}catch(e){cleanup();reject(e);return;}
        }
      });
    }

    // Link the same optional Cloud client to the existing local tools.
    let ssLastTrack=null;
    function ssReusable(){
      if(!ssLastTrack||ssLastTrack.file!==state.files[0]||ssLastTrack.output!==state.batchOutputs[0])return false;
      return !!ssLastTrack.key && ssLastTrack.key===ssTrackKey();
    }
    function ssSmartChoice(kind) {
      if(kind===state.mediaType&&ssReusable())return {ready:true,cloud:false,note:'Same settings · last result ready.'};
      const files=state.mediaType===kind ? state.files : [];
      const route=document.body.dataset.route;
      let plan;
      if(files.length && ['audio','cutter','gif','video','quickvideo','extract'].includes(route)){
        try{
          const plans=files.map(ssCloudPlan);
          for(const p of plans){
            ssBundledApi.validateRequest(p);
            if(p.endpoint==='/compress-video'&&!p.params.quality)throw Error('quality');
          }
          plan=plans[0];
        }catch{}
      }
      const job={standard:plan?.endpoint==='/compress-video',seconds:state.activeDuration,extract:plan?.endpoint==='/video-to-mp3',
                 kbps:parseInt(plan?.params.bitrate,10),height:Number(plan?.params.quality)};
      return {...ssHybrid.suggest(files,kind,90,!!plan,job),ready:files.length>0};
    }
    function ssShowRoute(kind, cloud) {
      if(state.mediaType!==kind || document.body.classList.contains('ss-processing'))return;
      const button=$('processBtn'), enabled=cloud && state.files.length>0 &&
        ['audio','video','quickvideo','cutter','gif','extract'].includes(document.body.dataset.route);
      button.dataset.upload=enabled?'yes':'no';
      const note=$('ssEngineNoteText');
      if(note && $('resultBox').classList.contains('hidden'))note.textContent=enabled?'Cloud · Full file upload on start':'On device · No upload';
    }
    const ssEngines = {
      audio:ssHybrid.mount('ssCloudAudioChoice','ssCloudAudioToggle','Audio',()=>ssSmartChoice('audio'),on=>ssShowRoute('audio',on)),
      video:ssHybrid.mount('ssCloudVideoChoice','ssCloudVideoToggle','Video',()=>ssSmartChoice('video'),on=>ssShowRoute('video',on))
    };
    for (const [kind,panel] of [['audio','audioControlsPanel'],['video','videoControlsPanel']]) {
      for (const event of ['click','change','input']) $(panel).addEventListener(event,()=>ssEngines[kind].refresh());
    }
    const ssRefreshNetwork=()=>ssEngines[state.mediaType]?.refresh();
    navigator.connection?.addEventListener?.('change',ssRefreshNetwork);
    for(const ev of ['offline','online'])window.addEventListener(ev,ssRefreshNetwork);
    function ssTrackKey(){
      if(state.mediaType==='video' && state.files.length===1 && state.videoMode==='shrink'){
        try{
          const plan=ssCloudPlan(state.files[0],0);
          if(plan.endpoint==='/compress-video'&&plan.params.quality)
            return JSON.stringify(['video',plan.params.quality,state.activeDuration,state.vTrimStart,state.vTrimEnd]);
        }catch{}
        return '';
      }
      if(state.mediaType!=='audio'||state.files.length!==1||state.audioMode==='target'||state.audioFx!=='flat'||
        ['trimSilenceToggle','voiceClarityToggle','turboSpeedToggle','normalizeToggle','fadeToggle','monoToggle'].some(id=>$(id)?.checked)||
        +$('audioSpeedSelect').value!==1||document.body.dataset.route!=='audio')return '';
      return JSON.stringify([state.audioMode,getEffectiveAudioKbps(60),state.trimStart,state.trimEnd,state.activeDuration]);
    }
    function ssResultStats(first,cloud,totalSec,wasCached,canLearn){
      const timing=first.timing;
      const label=$('ssEngineNoteText');
      if(label)label.textContent=cloud?'Oracle Cloud · Upload complete':wasCached?'Reused result · '+(first.engine||'On device'):first.cloudAttempt?'On device · After Cloud attempt':'On device · No upload';
      const kind=state.mediaType==='video'&&state.videoMode==='extract'?'extract':state.mediaType;
      const normalVideo=kind==='video'&&state.videoMode==='shrink'&&!!ssTrackKey();
      if(!wasCached&&state.files.length===1&&canLearn){
        if(normalVideo){
          const quality=({lite:480,social:720,hd:1080})[state.videoPreset];
          ssHybrid.remember('video-'+quality,state.activeDuration,state.files[0],first.localSeconds||+totalSec,cloud,timing);
          if(cloud&&timing?.upload>.1)ssHybrid.videoLink(state.files[0].size*8/1e6/timing.upload);
        }else if(!first.cloudAttempt&&kind!=='video')ssHybrid.remember(kind,state.activeDuration,state.files[0],+totalSec,cloud,timing);
      }
      const details=$('ssStageTimes');
      if(details){
        if(!cloud && first.localStats && !wasCached && state.files.length===1){
          details.hidden=false;details.textContent=(first.cloudAttempt?'After Cloud attempt · ':'')+first.localStats;return;
        }
        details.hidden=!cloud||!timing||state.files.length!==1;
        details.textContent=details.hidden?'':(kind==='video'?'':'')+'Upload '+timing.upload.toFixed(1)+(timing.overlap?'s · Streamed · Finish ':'s · Server wait ')+timing.wait.toFixed(1)+'s'+(timing.ffmpeg!=null?' (encode '+timing.ffmpeg.toFixed(1)+'s)':'')+' · Download '+timing.download.toFixed(1)+'s';
      }
    }
    function ssCloudSelected() {
      const r = document.body.dataset.route;
      return state.mediaType === 'audio'
        ? ['audio','cutter'].includes(r) && $('ssCloudAudioToggle').checked
        : ['video','quickvideo','gif','extract'].includes(r) && $('ssCloudVideoToggle').checked;
    }
    window.addEventListener('pagehide',()=>{ if(document.body.classList.contains('ss-processing')) cancelActiveJob(); });
    function ssCloudView() {
      const audio = $('ssCloudAudioToggle').checked;
      const video = $('ssCloudVideoToggle').checked;
      $('ssCloudAudioHelp').textContent = audio
        ? (document.body.dataset.route==='cutter' ? 'Cloud exports MP3 at 128 kbps. Choose a clip of 1–600 seconds.' : 'Cloud MP3 supports bitrate, trim, speed, fades, mono and normalization. Target sizes and other effects need local mode.')
        : 'Optional upload to our server. Large files upload in parts.';
      const gif = state.videoMode === 'gif';
      const tip = $('ssCloudVideoHelp');
      tip.textContent = !video ? 'Optional upload to our server. Large files upload in parts.' :
        gif ? 'Cloud GIF uses the selected 1–10 s clip or the first 5 s by default. Ping-pong and filters need local mode.' :
        state.videoMode === 'extract' ? 'Cloud extracts the full audio track. Switch off Cloud to trim.' :
        state.videoMode === 'vtarget' ? 'Target size requires local mode. Switch off Cloud or choose Size Reducer.' :
        'Cloud uses your resolution preset and keeps audio. MP4 up to 30 fps. Use local mode for edits and target size.';
      for (const kind of ['Audio','Video']) {
        const active = $('ssCloud'+kind+'Toggle').checked;
        $('ssCloud'+kind+'Info').hidden = !active;
      }
      for (const [id, values] of [['gifWidthSelect',[240,320,480]],['gifFpsSelect',[8,10,12,15]]]) {
        const sel = $(id);
        if (video && gif && sel.dataset.orig === undefined) {
          const v = sel.value;
          sel.dataset.orig = sel.innerHTML;
          sel.dataset.localValue = v;
          sel.replaceChildren(...values.map(k=>new Option(k+(id==='gifWidthSelect'?' px':' fps'),String(k))));
          sel.value = values.includes(+v) ? v : String(values[values.length-1]);
        } else if (!(video && gif) && sel.dataset.orig !== undefined) {
          sel.innerHTML = sel.dataset.orig;
          sel.value = sel.dataset.localValue;
          delete sel.dataset.orig;
          delete sel.dataset.localValue;
        }
      }
      $('ssGifLimit').textContent = video && gif ? 'Cloud clip length: 1–10 seconds.' : 'Choose a clip up to 12 seconds using the range below.';
    }
    for (const kind of ['Audio','Video']) {
      const control = $('ssCloud'+kind+'Toggle');
      control.checked = false;
      control.addEventListener('change', ssCloudView);
    }
    ssCloudView();

    function ssCloudPlan(file, index) {
      const active = index === state.activeIndex;
      const secs = n => Number(n.toFixed(3));
      const local = label => { throw Error(label + ' requires local mode. Switch off Cloud and try again.'); };
      if (state.mediaType === 'audio') {
        const cutter = document.body.dataset.route === 'cutter';
        if (!cutter && state.audioMode === 'target') local('Target size');
        if (state.audioFx !== 'flat' || ['trimSilenceToggle','voiceClarityToggle','turboSpeedToggle'].some(id=>$(id)?.checked)) local('This audio effect');
        const kbps = cutter ? 128 : getEffectiveAudioKbps(60);
        const params = {bitrate:kbps+'k'};
        const trimmed = active && (state.trimStart > .001 || state.trimEnd > 0 && state.trimEnd < state.activeDuration - .001);
        if (trimmed) {
          params.start = secs(Math.max(0,state.trimStart));
          params.duration = secs(state.trimEnd-state.trimStart);
        }
        const speed = +$('audioSpeedSelect').value;
        if (speed !== 1) params.speed = speed;
        if ($('monoToggle').checked) params.mono = true;
        if ($('normalizeToggle').checked) params.normalize = true;
        if ($('fadeToggle').checked) {
          if (state.files.length > 1 || !state.activeDuration) local('Batch fade or unavailable duration');
          params.duration ??= secs(state.activeDuration);
          params.fadeIn = params.fadeOut = secs(Math.min(.6,params.duration/speed/4));
        }
        const endpoint = cutter || Object.keys(params).length > 1 ? '/process-audio' : '/compress';
        return {endpoint, files:file, params};
      }
      const mode = state.videoMode;
      const trimmed = active && (state.vTrimStart > .001 || state.vTrimEnd > 0 && state.vTrimEnd < state.activeDuration - .001);
      if (mode === 'vtarget') local('Target size');
      if (mode === 'gif') {
        if ($('gifBoomerangCheck').checked || state.videoFx !== 'none') local('Ping-pong or filters');
        const duration = trimmed ? secs(state.vTrimEnd-state.vTrimStart) : 5;
        return {endpoint:'/video-to-gif', files:file, params:{
          start:trimmed?secs(Math.max(0,state.vTrimStart)):0, duration,
          width:$('gifWidthSelect').value, fps:$('gifFpsSelect').value
        }};
      }
      if (trimmed) local('Video trimming');
      if (mode === 'extract') return {endpoint:'/video-to-mp3',files:file,params:{bitrate:$('extractKbpsSelect').value+'k'}};
      if (state.videoFx !== 'none' || $('muteVideoToggle').checked || +$('videoSpeedSelect').value !== 1 ||
          +$('videoFpsSelect').value !== 30) local('Video editing');
      return {endpoint:'/compress-video', files:file, params:{quality:({lite:'480',social:'720',hd:'1080'})[state.videoPreset]}};
    }
    let ssFrame=0, ssGoal=0, ssShown=0;
function ssMeterStop(){if(ssFrame)cancelAnimationFrame(ssFrame);ssFrame=0;$('progressFill').classList.remove('waiting')}
function ssMeter(value,reset=false){
 const fill=$('progressFill'),label=$('progressPct');
 function draw(x){fill.style.width=x+'%';const text=Math.floor(x)+'%';if(label.textContent!==text)label.textContent=text}
 if(reset||value===100){ssMeterStop();ssGoal=ssShown=value;draw(value);return}
 if(!Number.isFinite(value))return;
 ssGoal=Math.max(ssGoal,Math.min(value,99));
 if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){draw(ssShown=ssGoal);return}
 if(ssFrame||ssGoal===ssShown)return;
 let last=performance.now();
 function tick(){
  const now=performance.now(),delta=Math.min(64,Math.max(1,now-last));last=now;
  ssShown+=Math.min(ssGoal-ssShown,delta*Math.max(.018,(ssGoal-ssShown)/120));
  draw(ssShown);ssFrame=ssShown<ssGoal?requestAnimationFrame(tick):0;
 }
 ssFrame=requestAnimationFrame(tick);
}

    async function ssCloudRun(client, plan, i, signal, auto=false) {
      const {files:file, params} = plan;
      function status(message) {
        if (signal.aborted) return;
        $('progressLabel').textContent = 'Cloud ('+(i+1)+'/'+state.files.length+') · '+message;
        $('liveCompressStage').textContent = message;
      }
      const result = await client.processMedia({...plan,signal,maxRetries:0,autoUploadGuard:auto,
        onProgress({stage,percent,live}) {
          if (signal.aborted) return;
          const uploading = stage === 'uploading', downloading = stage === 'downloading';
          const tag = uploading?(live?'Uploading + encoding':'Uploading'):downloading?'Downloading':stage==='done'?'Ready':'Waiting for server';
          const note=$('ssEngineNoteText');
          if(note)note.textContent=uploading?'Cloud · Uploading':downloading?'Cloud · Receiving file':stage==='done'?'Cloud · Received':'Cloud · Upload finished, waiting for response';
          $('outWaveTag').textContent = tag;
          const share=uploading?(percent||0)*.48:downloading?75+(percent||0)*.24:stage==='done'?99:48;
          ssMeter((100*i+share)/state.files.length);
          $('progressFill').classList.toggle('waiting',stage==='processing'||percent==null);
          status(tag+'…');
        },
        onStatus(message) {
          status(message);
          $('progressFill').classList.add('waiting');
          $('outWaveTag').textContent = 'Waiting';
        }
      });
      const ext = result.filename.split('.').pop();
      const kbps = parseInt(params.bitrate,10) || undefined;
      return {...result, filename:file.name.replace(/\.[^.]+$/,'')+'_sonicshrink'+(kbps?'_'+kbps+'kbps':'')+'.'+ext,
        kbps, originalSize:file.size, format:ext.toUpperCase(), isAudio:ext==='mp3', isGif:ext==='gif', engine:'Oracle Cloud'};
    }

    // Avoid a redundant device-rate conversion on common MPEG-1 Layer III tracks.
    // Reject ambiguous streams: only trust two matching consecutive frame headers.
    function ssMp3Rate(data) {
      const bytes=new Uint8Array(data);
      let i=0;
      if(bytes.length>10 && bytes[0]===73&&bytes[1]===68&&bytes[2]===51){
        for(let j=6;j<10;j++)if(bytes[j]&128)return 0;
        i=10+(bytes[6]<<21)+(bytes[7]<<14)+(bytes[8]<<7)+bytes[9];
      }
      const limit=Math.min(bytes.length-3,i+4096);
      const isFrame=p=>bytes[p]===255&&(bytes[p+1]&254)===250&&
        (bytes[p+2]>>4)>0&&(bytes[p+2]>>4)<15;
      for(;i<limit;i++){
        if(!isFrame(i))continue;
        const b=bytes[i+2],rate=[44100,48000,32000][(b>>2)&3];
        if(!rate)continue;
        const kbps=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320][b>>4];
        const next=i+Math.floor(144000*kbps/rate)+((b>>1)&1);
        if(next+3<bytes.length&&isFrame(next)&&(bytes[next+2]&12)===(b&12))return rate;
      }
      return 0;
    }

    async function processSingleAudioFile(file, applyManualTrim, onProgress) {
      if (state.jobCancelled) throw new Error("CANCELLED");
      const localStart=performance.now();
      ssEncoderName='';
      // Decode once with the browser and feed the independent WASM worker.
      
      ssFastCheck();
      const arrayBuf = await file.arrayBuffer();
      const AC=window.AudioContext||window.webkitAudioContext;
      const speechFast=$('turboSpeedToggle')?.checked && $('monoToggle').checked && state.audioMode!=="target" && (state.audioMode==='preset'||state.audioMode==='custom') && getEffectiveAudioKbps(60)<=64 && state.audioFx==='flat' && !$('voiceClarityToggle').checked;
      const inputRate=speechFast?24000:ssMp3Rate(arrayBuf);
      let audioCtx;
      try {audioCtx=inputRate?new AC({sampleRate:inputRate}):new AC();}catch(_){audioCtx=new AC();}
      let decoded,decodeError; try { decoded=await audioCtx.decodeAudioData(arrayBuf); } catch(e){decodeError=e;} finally { await audioCtx.close(); }
      if(decodeError){ssFastCheck();const direct=await ssFastPlainAudio(file,applyManualTrim,onProgress);if(direct)return direct;throw decodeError;}
      if (state.jobCancelled) throw new Error("CANCELLED");

      let sr = decoded.sampleRate;
      const forceMono = $("monoToggle").checked;
      const outChannels = forceMono ? 1 : Math.min(2, decoded.numberOfChannels);

      // This decoded buffer is private to the current job; edit its channels in place.
      let ch0 = decoded.getChannelData(0);
      let ch1 = outChannels === 2 && decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : null;

      if (forceMono && decoded.numberOfChannels > 1) {
        const rightSrc = decoded.getChannelData(1);
        for (let i = 0; i < ch0.length; i++) ch0[i] = (ch0[i] + rightSrc[i]) * 0.5;
      }

      if (applyManualTrim && state.activeDuration > 0) {
        const sIdx = Math.max(0, Math.floor(state.trimStart * sr));
        const eIdx = Math.min(ch0.length, Math.floor(state.trimEnd * sr));
        if (eIdx > sIdx + sr * 0.1) {
          ch0 = ch0.subarray(sIdx, eIdx);
          if (ch1) ch1 = ch1.subarray(sIdx, eIdx);
        }
      }

      const audioSpeed = Number($("audioSpeedSelect")?.value || 1);
      if (audioSpeed !== 1) {
        ch0 = fastResampleByFactor(ch0, audioSpeed);
        if (ch1) ch1 = fastResampleByFactor(ch1, audioSpeed);
      }

      if ($("voiceClarityToggle").checked || state.audioFx === "vocal_studio") {
        applyHighPassFilter(ch0, sr, 95);
        if (ch1) applyHighPassFilter(ch1, sr, 95);
      }
      if (state.audioFx !== "flat") {
        applyAudioStudioEffect(ch0, sr, state.audioFx);
        if (ch1) applyAudioStudioEffect(ch1, sr, state.audioFx);
      }

      if ($("trimSilenceToggle").checked) {
        const thresh = 0.008;
        let start = 0, end = ch0.length - 1;
        while (start < end && Math.abs(ch0[start]) < thresh) start++;
        while (end > start && Math.abs(ch0[end]) < thresh) end--;
        start = Math.max(0, start - Math.floor(sr * 0.08));
        end = Math.min(ch0.length, end + Math.floor(sr * 0.12));
        if (end > start + sr * 0.2) {
          ch0 = ch0.subarray(start, end);
          if (ch1) ch1 = ch1.subarray(start, end);
        }
      }

      if ($("normalizeToggle").checked) {
        let peak = 0;
        for (let i = 0; i < ch0.length; i++) { const a = Math.abs(ch0[i]); if (a > peak) peak = a; if(ch1)peak=Math.max(peak,Math.abs(ch1[i])); }
        if (peak > 0.01 && peak < 0.96) {
          const gain = 0.96 / peak;
          for (let i = 0; i < ch0.length; i++) ch0[i] *= gain;
          if (ch1) for (let i = 0; i < ch1.length; i++) ch1[i] *= gain;
        }
      }

      if ($("fadeToggle").checked) {
        const fadeLen = Math.min(Math.floor(sr * 0.6), Math.floor(ch0.length / 4));
        for (let i = 0; i < fadeLen; i++) {
          const g = i / fadeLen;
          ch0[i] *= g; ch0[ch0.length - 1 - i] *= g;
          if (ch1) { ch1[i] *= g; ch1[ch1.length - 1 - i] *= g; }
        }
      }

      const finalDuration = ch0.length / sr;
      let kbps = getEffectiveAudioKbps(finalDuration);

      if ($("turboSpeedToggle")?.checked && forceMono && kbps <= 64 && sr > 32000) {
        ch0 = fastResampleByFactor(ch0, sr / 24000);
        sr = 24000;
      }
      // Target estimates can be nonstandard. Use a legal CBR bitrate at or below the target.
      // At very low bitrates use a legal lower sample rate; leave higher-quality presets alone.
      if (kbps < 32 && sr >= 32000) {
        ch0 = fastResampleByFactor(ch0, sr / 24000);
        if (ch1) ch1 = fastResampleByFactor(ch1, sr / 24000);
        sr=24000;
      }
      const supported = sr >= 32000 ? [32,40,48,56,64,80,96,112,128,160,192,224,256,320] : [8,16,24,32,40,48,56,64,80,96,112,128,144,160];
      if (state.audioMode === 'target') kbps = supported.filter(k => k <= kbps).pop() || supported[0];
      else kbps = supported.reduce((best,k) => Math.abs(k-kbps)<Math.abs(best-kbps)?k:best,supported[0]);

      const buffers = outChannels === 2 ? [ch0, ch1] : [ch0];
      const encStart=performance.now();
      const mp3Blob = await encodeMp3WithWorkers(buffers, sr, outChannels, kbps, onProgress);

      const baseName = file.name.replace(/\.[^.]+$/, "");
      return { localStats:'Read & prepare '+((encStart-localStart)/1000).toFixed(1)+'s · Encode '+((performance.now()-encStart)/1000).toFixed(1)+'s · '+(ssEncoderName||'MP3'),blob: mp3Blob, filename: `${baseName}_sonicshrink_${kbps}kbps.mp3`, originalSize: file.size, kbps };
    }

    async function ssValidateVideo(blob,expected,width,height){
      ssFastCheck();if(!blob?.size)throw Error('Empty video output. Try again.');
      const v=document.createElement('video'),u=URL.createObjectURL(blob);v.preload='metadata';v.muted=true;v.playsInline=true;
      try{await new Promise((resolve,reject)=>{let t,p;const finish=e=>{clearTimeout(t);clearInterval(p);v.onloadedmetadata=v.onerror=null;e?reject(e):resolve();};v.onloadedmetadata=()=>finish();v.onerror=()=>finish(Error('Output video cannot be played. Try a different preset.'));t=setTimeout(()=>finish(Error('Output video validation timed out.')),8000);p=setInterval(()=>{if(state.jobCancelled)finish(Error('CANCELLED'));},100);v.src=u;});
        ssFastCheck();if(!v.videoWidth||!v.videoHeight||v.videoWidth!==width||v.videoHeight!==height)throw Error('Output resolution is incorrect. Try a different preset.');
        // Some MediaRecorder WebM containers lack a finite duration until seeking.
        if(!Number.isFinite(v.duration)&&blob.type.includes('webm')){
          await new Promise((resolve,reject)=>{let t,p;const finish=e=>{clearTimeout(t);clearInterval(p);v.onseeked=v.onerror=null;e?reject(e):resolve();};v.onseeked=()=>finish();v.onerror=()=>finish(Error('Cannot seek output video.'));t=setTimeout(()=>finish(Error('Cannot verify video duration.')),5000);p=setInterval(()=>{if(state.jobCancelled)finish(Error('CANCELLED'));},100);try{v.currentTime=1e8;}catch(e){finish(e);}});
        }
        if(!Number.isFinite(v.duration)||Math.abs(v.duration-expected)>Math.max(.75,expected*.05))throw Error('Output duration does not match the selected clip. Try a lower resolution.');
      }finally{v.removeAttribute('src');v.load();URL.revokeObjectURL(u);}
    }

    async function processVideoFile(file, applyManualTrim, onProgress) {
      if (state.videoMode === "extract") {
        const fastKbps=Number($("extractKbpsSelect").value)||128;
        if(window.AudioDecoder&&window.Worker&&[32,40,48,56,64,80,96,112,128,160,192,224,256,320].includes(fastKbps)){
          const direct=await ssNativeConvert(file,{kind:'audio',kbps:fastKbps,mono:false,stereo:true,start:applyManualTrim?state.vTrimStart:0,end:applyManualTrim?state.vTrimEnd:0},onProgress);
          ssFastCheck();
          if(direct)return {blob:direct.blob,filename:`${file.name.replace(/\.[^.]+$/, '')}_extracted_${fastKbps}kbps.mp3`,originalSize:file.size,isAudio:true,kbps:fastKbps};
        }
        onProgress(15);
        const arrayBuf = await file.arrayBuffer();
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        let decoded; try { decoded=await audioCtx.decodeAudioData(arrayBuf); } finally { await audioCtx.close(); }

        if(state.jobCancelled) throw new Error("CANCELLED");
        const sr = decoded.sampleRate;
        const lo = applyManualTrim ? Math.max(0, Math.min(decoded.length-1, Math.floor(state.vTrimStart*sr))) : 0;
        const hi = applyManualTrim ? Math.min(decoded.length, Math.max(lo+1, Math.ceil((state.vTrimEnd||decoded.duration)*sr))) : decoded.length;
        const ch0 = decoded.getChannelData(0).subarray(lo,hi);
        const ch1 = decoded.numberOfChannels > 1 ? decoded.getChannelData(1).subarray(lo,hi) : ch0;
        const kbps = Number($("extractKbpsSelect").value) || 128;

        const mp3Blob = await encodeMp3WithWorkers([ch0, ch1], sr, 2, kbps, (p) => onProgress(20 + Math.round(p * 0.8)));
        const baseName = file.name.replace(/\.[^.]+$/, "");
        return { blob: mp3Blob, filename: `${baseName}_extracted_${kbps}kbps.mp3`, originalSize: file.size, isAudio: true, kbps };
      }

      const video=document.createElement("video"), url=URL.createObjectURL(file); state.activeVideoEl=video;
      const cv=document.createElement("canvas"); let stream=null,ac=null,rec=null,watch=null,timer=null;
      video.playsInline=true; video.preload="metadata";
      const waitFor=(event,valid,ms=10000)=>new Promise((resolve,reject)=>{let t,p;const end=(err)=>{clearTimeout(t);clearInterval(p);video.removeEventListener(event,check);video.removeEventListener("error",bad);err?reject(err):resolve();};const bad=()=>end(new Error("Browser could not decode this media."));const check=()=>{if(state.jobCancelled)end(new Error("CANCELLED"));else if(valid())end();};video.addEventListener(event,check);video.addEventListener("error",bad);t=setTimeout(()=>end(new Error("Media loading timed out.")),ms);p=setInterval(check,80);check();});
      try{
        video.src=url; await waitFor("loadedmetadata",()=>video.readyState>=1);
        const speed=Number($("videoSpeedSelect").value)||1,fps=Number($("videoFpsSelect").value)||30,muted=$("muteVideoToggle").checked;
        const start=applyManualTrim?Math.max(0,state.vTrimStart||0):0,end=applyManualTrim?Math.min(video.duration,state.vTrimEnd||video.duration):video.duration;
        if(!Number.isFinite(end)||end<=start)throw new Error("Choose a valid video range.");
        const clipDur=end-start,outDur=clipDur/speed,codec=getBestVideoMime();
        let h=state.videoPreset==="lite"?480:state.videoPreset==="hd"?1080:720,bps=state.videoPreset==="lite"?600000:state.videoPreset==="hd"?2500000:1200000;
        if(fps===24)bps=Math.round(bps*.86);
        if(state.videoMode==='shrink'&&Number.isFinite(video.duration)&&video.duration>0){const sourceRate=file.size*8/video.duration;bps=Math.min(bps,Math.max(180000,Math.floor(sourceRate*.88)-(muted?0:96000)));}
        if(state.videoMode==="vtarget"){const val=Math.max(.2,Number($("videoTargetVal").value)||8),bytes=val*($("videoTargetUnit").value==="MB"?1048576:1024);bps=Math.max(180000,Math.floor(bytes*8/outDur*.9)-(muted?0:96000));if(bps<500000)h=480;else if(bps<1400000)h=720;}
        const scale=Math.min(1,h/Math.min(video.videoWidth,video.videoHeight),1920/Math.max(video.videoWidth,video.videoHeight));
        const width=Math.max(2,Math.round(video.videoWidth*scale/2)*2),height=Math.max(2,Math.round(video.videoHeight*scale/2)*2),res=Math.min(width,height);
        const full=Math.abs(end-video.duration)<.05;
        // Release the metadata-only decoder before the worker acquires a hardware codec.
        video.removeAttribute('src');video.load();
        $('outWaveTag').textContent='Preparing…';
        $('liveCompressStage').textContent='Preparing video encoder…';
        const fast = await ssFastEncodeVideo(file,{speed,fps,muted,start,end,bps,width,height,target:state.videoMode==='vtarget',full},onProgress);
        ssFastCheck();
        if(fast){
          try{await ssValidateVideo(fast.blob,outDur,width,height);return {blob:fast.blob,filename:`${file.name.replace(/\.[^.]+$/,'')}_sonicshrink_${res}p.${fast.ext}`,originalSize:file.size,isAudio:false,format:`${width}×${height} ${fast.ext.toUpperCase()}`,engine:'Fast video',videoPath:fast.path,encodeSeconds:fast.encodeSeconds};}
          catch(e){ssFastCheck();console.warn('[SonicShrink] Invalid fast output:',e);}
        }
        if(typeof MediaRecorder==='undefined'||!HTMLCanvasElement.prototype.captureStream)throw Error('Video export is unavailable in this browser.');
        $('liveCompressStage').textContent='Preparing compatibility encoder…';
        video.preload='auto';video.src=url;await waitFor('loadeddata',()=>video.readyState>=2);
        cv.width=width;cv.height=height;const g=cv.getContext('2d',{alpha:false,desynchronized:true});
        $("outWaveTag").textContent = "Compatibility mode";
        onProgress(0);
        if(start>.001){video.currentTime=start;await waitFor("seeked",()=>!video.seeking&&video.readyState>=2&&Math.abs(video.currentTime-start)<.1);}
        g.filter=getVideoFxFilter(state.videoFx);g.drawImage(video,0,0,cv.width,cv.height);stream=cv.captureStream(fps);
        if(!muted){ac=new (window.AudioContext||window.webkitAudioContext)();await ac.resume();const dest=ac.createMediaStreamDestination();ac.createMediaElementSource(video).connect(dest);dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t));}else video.muted=true;
        rec=new MediaRecorder(stream,{mimeType:codec.mime,videoBitsPerSecond:bps,...(muted?{}:{audioBitsPerSecond:96000})});state.activeRecorder=rec;const chunks=[];
        const result=await new Promise((resolve,reject)=>{
          let done=false,lastTime=video.currentTime,lastChange=performance.now(),lastDraw=-1,lastPresented=-1;
          const finish=(err)=>{if(done)return;done=true;clearInterval(watch);clearTimeout(timer);video.pause();if(err)reject(err);else if(state.jobCancelled)reject(new Error("CANCELLED"));else if(!chunks.length)reject(new Error("No video data was recorded."));else if(video.currentTime<end-Math.max(.2,clipDur*.02)&&!video.ended)reject(new Error("Video encoder stopped before the clip finished. Try a lower resolution."));else resolve(new Blob(chunks,{type:rec.mimeType.split(";")[0]}));};
          const stop=()=>{if(rec.state!=="inactive")rec.stop();};rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};rec.onstop=()=>finish();rec.onerror=e=>finish(e.error||new Error("Video encoder failed."));video.onerror=()=>finish(new Error("Video playback failed."));video.onended=stop;
          const tick=()=>{if(done)return;if(state.jobCancelled){stop();return;}if(video.currentTime>=end-.02){stop();return;}if(video.currentTime!==lastTime){lastTime=video.currentTime;lastChange=performance.now();}else if(performance.now()-lastChange>12000){finish(new Error("Video playback stalled. Keep this tab active."));return;}if(video.readyState>=2){const now=video.currentTime;const frames=video.getVideoPlaybackQuality?.().totalVideoFrames;const fresh=Number.isFinite(frames)&&frames>0?frames!==lastPresented:now!==lastDraw;if(fresh){g.drawImage(video,0,0,cv.width,cv.height);lastDraw=now;lastPresented=frames;}onProgress(Math.min(98,Math.round((now-start)/clipDur*100)));}};
          timer=setTimeout(()=>finish(new Error("Video processing timed out.")),Math.max(30000,outDur*2500+15000));
          try{video.playbackRate=speed;rec.start(250);video.play().then(()=>{if(done)return;watch=setInterval(tick,Math.max(16,Math.round(1000/fps)));tick();}).catch(finish);}catch(e){finish(e);}
        });
        await ssValidateVideo(result,outDur,width,height);const ext=result.type.includes('mp4')?'mp4':'webm';
        onProgress(100);return {blob:result,filename:`${file.name.replace(/\.[^.]+$/,'')}_sonicshrink_${res}p.${ext}`,originalSize:file.size,isAudio:false,format:`${width}×${height} ${ext.toUpperCase()}`,engine:'Compatibility'};
      }finally{clearInterval(watch);clearTimeout(timer);try{if(rec&&rec.state!=="inactive")rec.stop();}catch(_){};video.pause();if(stream)stream.getTracks().forEach(t=>t.stop());if(ac)await ac.close().catch(()=>{});video.removeAttribute("src");video.load();URL.revokeObjectURL(url);cv.width=cv.height=2;state.activeRecorder=null;state.activeVideoEl=null;}
    }

    function setupShareButton(blob, filename) {
      const shareBtn = $("shareOutputBtn");
      if (!shareBtn) return;
      let fileObj,canShare=false;
      try{fileObj=new File([blob],filename,{type:blob.type});canShare=typeof navigator.share==='function'&&(!navigator.canShare||navigator.canShare({files:[fileObj]}));}catch(_){}
      shareBtn.classList.toggle("hidden", !canShare);
      shareBtn.onclick = async () => {
        try { await navigator.share({ files: [fileObj], title: filename }); trackGA("output_shared"); } catch (_) {}
      };
    }

    // Custom Output Filename Sync
    let currentOutExt = ".mp3";
    function setupCustomFilename(defaultFilename) {
      const dotIdx = defaultFilename.lastIndexOf(".");
      const stem = dotIdx > 0 ? defaultFilename.slice(0, dotIdx) : defaultFilename;
      currentOutExt = dotIdx > 0 ? defaultFilename.slice(dotIdx) : ".mp3";
      const inp = $("customOutputNameInput");
      const extTag = $("customOutputExtTag");
      if (inp) inp.value = stem;
      if (extTag) extTag.textContent = currentOutExt;
      $("downloadSingleBtn").download = stem + currentOutExt;
    }
    $("customOutputNameInput")?.addEventListener("input", () => {
      const cleanStem = ($("customOutputNameInput").value || "sonicshrink_output").replace(/[\\/:*?"<>|]/g, "_").trim() || "sonicshrink_output";
      $("downloadSingleBtn").download = cleanStem + currentOutExt;
    });

    let abCompressedUrl = null, abOriginalUrl = null, abIsVideo = false;
    document.querySelectorAll("[data-ab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-ab]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const mode = btn.dataset.ab;
        const targetUrl = mode === "original" ? abOriginalUrl : abCompressedUrl;
        if (!targetUrl) return;
        const player = abIsVideo ? $("outVideoPlayer") : $("outAudioPlayer");
        const curTime = player.currentTime || 0;
        const wasPlaying = !player.paused;
        player.src = targetUrl;
        player.onloadedmetadata = () => {
          player.currentTime = Math.min(curTime, player.duration || 0);
          if (wasPlaying) player.play().catch(() => {});
        };
      });
    });

    $("processBtn").addEventListener("click", async () => {
      if (!state.files.length || $("processBtn").disabled) return;
      if(state.mediaType==="audio" && state.audioMode==="target" && (!Number.isFinite(Number($("audioTargetVal").value)) || Number($("audioTargetVal").value)<0.05)){showToast("Enter a valid target size.");$("audioTargetVal").focus();return;}
      const choice=ssSmartChoice(state.mediaType);
      if(choice.cloud&&($('processBtn').dataset.upload!=='yes'||!$('ssUploadAction'))){
        ssEngines[state.mediaType].refresh();showToast('Cloud upload needed. Review the start button.');return;
      }
      const required=!!choice.required;
      if(!choice.cloud && !ssReusable() && ssHybrid.weak() && (state.activeDuration>90||state.files.some(f=>f.size*8>(navigator.deviceMemory||1)*64*1048576))){
        showToast('These settings need more memory. Try a smaller file or a standard preset.');return;
      }
      let cloud=false;
      const engine=ssEngines[state.mediaType];
      const key=ssTrackKey();
      const cached=!choice.cloud && key && ssLastTrack?.file===state.files[0] && ssLastTrack.key===key && ssLastTrack.output===state.batchOutputs[0] ? ssLastTrack.output : null;
      ssLastTrack=null;
      const smart=choice.cloud;
      const canLearn=engine?.mode!=='local' ? ['audio','extract','video','quickvideo'].includes(document.body.dataset.route) && state.files.length===1 && (state.mediaType==='audio'?!!key:['shrink','extract'].includes(state.videoMode)) : !!key;
      const controller = (cloud || smart) ? new AbortController() : null;
      if (controller) state.cancelEncoding = () => controller.abort();
      stopSelectionPreview();
      document.querySelectorAll("video").forEach(v=>{try{v.pause();}catch(_){}});
      state.jobCancelled = false;
      $('progressPct').title='Estimated overall progress';document.body.dataset.encoding=state.mediaType;document.body.classList.add('ss-processing');
      const locked=[...document.querySelectorAll('#audioControlsPanel button,#audioControlsPanel input,#audioControlsPanel select,#videoControlsPanel button,#videoControlsPanel input,#videoControlsPanel select,#quickProfile button,#quickProfile input,#clearWorkspaceBtn,#backHomeBtn,#addMoreFilesBtn')].filter(e=>!e.disabled&&!['processBtn','cancelProcessBtn','progressCancelBtn'].includes(e.id));
      locked.forEach(e=>e.disabled=true);
      const btn = $("processBtn");
      btn.disabled = true;
      $("cancelProcessBtn").disabled = false;
      $("progressCancelBtn").disabled = false;
      $("cancelProcessBtn").classList.remove("hidden");
      $("progressCancelBtn").classList.remove("hidden");
      $("resultBox").classList.add("hidden");
      $("progressWrap").classList.remove("hidden");
      requestAnimationFrame(() => ($("outputWaveformBox") || $("progressWrap")).scrollIntoView({ behavior: "smooth", block: "center" }));
      const videoCompression=state.mediaType==='video'&&['shrink','vtarget'].includes(state.videoMode);
      const sourcePreview=$('sourceVideoPlayer');
      const suspendedPreview=videoCompression?ssSuspendVideoPreview(sourcePreview):null;
      $('progressWrap').setAttribute('aria-label','Estimated overall progress');
      const initialProgress='0%';ssMeter(0,true);
      $("progressFill").style.width = initialProgress; $("progressPct").textContent = initialProgress;
      if(videoCompression)$("liveCompressStage").textContent='Preparing video encoder…';
      $("outWaveTag").textContent = "Encoding…"; $("ssOutWaveBars").classList.add("pulse-burst");
      state.batchOutputs = [];
      for(const id of ['outAudioPlayer','outVideoPlayer'])ssClearMediaPlayer($(id));
      $('outGifPreview')?.removeAttribute('src');setManagedUrl('output',null);$('downloadSingleBtn').removeAttribute('href');
      await new Promise(r=>setTimeout(r,0));

      const tStart = performance.now();
      let lastProgressPaint=0,lastVideoProgress=0;
      const paintProgress=(overall,label)=>{
        const now=performance.now();
        if(overall<100 && now-lastProgressPaint<150) return;
        lastProgressPaint=now;
        {
          // A retry reports its own progress in the stage label; the overall job bar never moves backward.
          const actual=Math.max(0,Math.min(99,overall));
          if(actual<lastVideoProgress)label=`Compatibility retry (${actual}%)…`;
          overall=lastVideoProgress=Math.max(lastVideoProgress,actual);
        }
        ssMeter(overall);
        $("liveCompressStage").textContent=label;
      };
      const timerId = setInterval(() => { $("liveCompressState").textContent = `${((performance.now() - tStart) / 1000).toFixed(1)}s`; }, 250);

      try {
        let client, plans;
        if (smart || cloud) {
          client=ssBundledApi;
          try {
            plans=state.files.map(ssCloudPlan);
            if(choice.videoBudget)Object.assign(plans[0],{videoBudget:choice.videoBudget,videoDuration:choice.videoDuration});
            plans.forEach(plan=>client.validateRequest(plan));
          } catch(e) {
            if(!smart||required)throw e;
            plans=null;
          }
          if(smart && plans) {
            $('liveCompressStage').textContent='Checking server availability…';
            cloud=required||await ssHybrid.available(controller.signal,!!choice.videoBudget);
            if(!cloud && !controller.signal.aborted)ssHybrid.pauseCloud();
          }
          if(controller.signal.aborted || state.jobCancelled)throw Error('CANCELLED');
          if(!cloud)state.cancelEncoding=null;
        }
        let attemptedUpload=false;
        let decision=choice.cloud?'Cloud busy or unreachable.':choice.note;
        const runJob=async (index,local)=>{
          if(cloud){
            try { return await ssCloudRun(client, plans[index], index, controller.signal, smart&&!required); }
            catch(err) {
              if(required||!smart||controller.signal.aborted||state.jobCancelled||err.name==='AbortError'||
                !(err.status===503||err.status===429||err.status===502||err.code==='NETWORK'||err.code==='SLOW_UPLOAD'))throw err;
              if(err.mbps)ssHybrid.videoLink(err.mbps);
              else ssHybrid.pauseCloud();
              cloud=false;
              attemptedUpload=true;
              decision=err.code==='SLOW_UPLOAD'?(err.projected?err.mbps.toFixed(1)+' Mbps · upload estimate '+Math.round(err.projected)+'s.':err.step==='start'?'Upload setup timed out.':err.step==='part'?'Cloud chunk timed out.':'Upload too slow.'):'Cloud interrupted.';
              state.cancelEncoding=null;
              $('progressLabel').textContent=err.code==='SLOW_UPLOAD'?'Slow upload stopped. Processing here…':'Cloud unavailable. Continuing on this device…';
              $('progressFill').classList.remove('waiting');
              $('liveCompressStage').textContent='Switching to local processing…';
            }
          }
          const localStart=performance.now();
          const out=await local();
          if(state.mediaType==='video'&&state.videoMode==='shrink'){
            out.localSeconds=(performance.now()-localStart)/1000;
            out.localStats=''+decision+' Local processing '+out.localSeconds.toFixed(1)+'s';
            if(out.encodeSeconds>0)out.localStats+=' · Encode '+out.encodeSeconds.toFixed(1)+'s · '+(out.videoPath||'standard conversion');
          }
          if(attemptedUpload)out.cloudAttempt=true;
          return out;
        };
        if (state.jobCancelled || controller?.signal.aborted) throw Error('CANCELLED');
        if (state.mediaType === "audio") {
          for (let i = 0; i < state.files.length; i++) {
            $("progressLabel").textContent = `Compressing (${i + 1}/${state.files.length}): ${state.files[i].name}`;
            $("liveCompressStage").textContent = `Decoding audio (${i + 1}/${state.files.length})…`;
            $('outWaveTag').textContent='Decoding…';

            const out = cached || await runJob(i, () => processSingleAudioFile(state.files[i], i === state.activeIndex, (encPct) => {
              const mapped = encPct;
              const overall = Math.round(((i + mapped / 100) / state.files.length) * 100);
              paintProgress(overall, `Encoding MP3 (${overall}%)…`);
            }));
            if(state.jobCancelled) throw new Error("CANCELLED"); state.batchOutputs.push(out);
          }

          const totalSec = ((performance.now() - tStart) / 1000).toFixed(2);
          clearInterval(timerId);

          const first = state.batchOutputs[0];
          ssResultStats(first,cloud,totalSec,!!cached,canLearn);
          const url = setManagedUrl("output", first.blob);
          if(key)ssLastTrack={file:state.files[0],key,output:first};
          abCompressedUrl = url; abOriginalUrl = managedUrls.source; abIsVideo = false;
          document.querySelectorAll("[data-ab]").forEach((b) => b.classList.toggle("active", b.dataset.ab === "compressed"));
          $("abCompareBar").classList.remove("hidden");

          const totalOrig = state.batchOutputs.reduce((s, o) => s + o.originalSize, 0);
          const totalNew = state.batchOutputs.reduce((s, o) => s + o.blob.size, 0);
          const savedPct = Math.max(0, Math.round((1 - totalNew / totalOrig) * 100));

          trackGA(document.body.dataset.route === "cutter" ? "audio_trimmed" : "audio_compressed", { file_count: state.batchOutputs.length, kbps: first.kbps || state.selectedKbps, saved_percent: savedPct, duration_sec: Number(totalSec) });

          ssMeter(100);
          $("outWaveTag").textContent = `Done in ${totalSec}s`; $("ssOutWaveBars").classList.remove("pulse-burst");
          $("liveCompressStage").textContent = `Done in ${totalSec}s — Ready!`; $("liveCompressState").textContent = `${totalSec}s`;
          $("resultSizeSummary").textContent = `${formatBytes(totalOrig)} → ${formatBytes(totalNew)} • ${totalSec}s`;
          $("resultSavingBadge").textContent = totalNew <= totalOrig ? `${savedPct}% smaller` : `${Math.round((totalNew / totalOrig - 1)*100)}% larger`;
          $("progressLabel").textContent=cloud?"Oracle Cloud • MP3 ready — preview and download":cached?"Last result ready • No new upload":"On device • Audio ready — preview and download";
          $("outVideoPlayer").classList.add("hidden");
          $("outAudioPlayer").src = url; $("outAudioPlayer").classList.remove("hidden");
          $("downloadSingleBtn").href = url;
          setupCustomFilename(first.filename);
          $("downloadSingleBtn").textContent = state.batchOutputs.length > 1 ? "Download First MP3" : "Download MP3";
          $("downloadZipBatchBtn").classList.toggle("hidden", state.batchOutputs.length <= 1);
          setupShareButton(first.blob, first.filename);
          $("resultBox").classList.remove("hidden");
          requestAnimationFrame(() => $( "resultBox" ).scrollIntoView({behavior:"auto",block:"start"}));

          // V3.1: wait for the user to press Download.
          
        } else {
          for (let i = 0; i < state.files.length; i++) {
            $("progressLabel").textContent = state.videoMode === "extract"
              ? `Extracting MP3 (${i + 1}/${state.files.length}): ${state.files[i].name}`
              : `Compressing video (${i + 1}/${state.files.length}): ${state.files[i].name}`;
            $("liveCompressStage").textContent = `Processing video (${i + 1}/${state.files.length})…`;

            const out = cached || await runJob(i, async () => state.videoMode === "gif"
              ? await convertVideoToGifFile(state.files[i], i === state.activeIndex, (pct) => {
                  const overall = Math.round(((i + pct / 100) / state.files.length) * 100);
                  paintProgress(overall, `Rendering GIF frames (${overall}%)…`);
                })
              : await processVideoFile(state.files[i], i === state.activeIndex, (pct) => {
                  const overall = Math.round(((i + pct / 100) / state.files.length) * 100);
                  paintProgress(overall, videoCompression&&$("outWaveTag").textContent==="Compatibility mode"?`Compatibility encoding (${overall}%)…`:`Encoding locally (${overall}%)…`);
                }));
            if(state.jobCancelled) throw new Error("CANCELLED"); state.batchOutputs.push(out);
          }

          const totalSec = ((performance.now() - tStart) / 1000).toFixed(2);
          clearInterval(timerId);

          const first = state.batchOutputs[0];
          ssResultStats(first,cloud,totalSec,!!cached,canLearn);
          if(key)ssLastTrack={file:state.files[0],key,output:first};
          const url = setManagedUrl("output", first.blob);
          const totalOrig = state.batchOutputs.reduce((s, o) => s + o.originalSize, 0);
          const totalNew = state.batchOutputs.reduce((s, o) => s + o.blob.size, 0);
          const savedPct = Math.max(0, Math.round((1 - totalNew / totalOrig) * 100));

          trackGA(first.isAudio ? "mp3_extracted" : state.videoMode === "gif" ? "gif_created" : "video_processed", { saved_percent: savedPct, duration_sec: Number(totalSec) });

          ssMeter(100);
          $("outWaveTag").textContent = `Done in ${totalSec}s`; $("ssOutWaveBars").classList.remove("pulse-burst");
          $("liveCompressStage").textContent = `Done in ${totalSec}s — Ready!`; $("liveCompressState").textContent = `${totalSec}s`;
          $("resultSizeSummary").textContent = `${formatBytes(totalOrig)} → ${formatBytes(totalNew)} • ${totalSec}s`;
          $("resultSavingBadge").textContent = totalNew <= totalOrig ? `${savedPct}% smaller` : `${Math.round((totalNew / totalOrig - 1)*100)}% larger`;

          $('progressLabel').textContent=cached?'Reused video • Same settings':first.engine?`${first.engine} • ${first.format} • Ready`:'Processing complete — ready';
          if(first.format)$('studioOutFormatTag').textContent=first.format;
          $('resultSizeSummary').title=first.engine||'Local processing';
          const highReduction=!first.isAudio&&!first.isGif&&savedPct>=98;
          if(highReduction)$('liveCompressStage').textContent='Ready — very high compression; preview quality before downloading';
          else if(!first.isAudio&&!first.isGif&&totalNew>totalOrig)$('liveCompressStage').textContent='Ready — output is larger; keep the original if size is your priority';
          abCompressedUrl = url; abOriginalUrl = managedUrls.source; abIsVideo = !first.isAudio;
          document.querySelectorAll("[data-ab]").forEach((b) => b.classList.toggle("active", b.dataset.ab === "compressed"));
          $("abCompareBar").classList.toggle("hidden", first.isAudio);

          if (first.isAudio) {
            $("outVideoPlayer").classList.add("hidden");
            $("outGifPreview")?.classList.add("hidden");
            $("outAudioPlayer").src = url; $("outAudioPlayer").classList.remove("hidden");
            $("downloadSingleBtn").textContent = state.batchOutputs.length > 1 ? "Download First MP3" : "Download Extracted MP3";
          } else if (first.isGif) {
            $("outAudioPlayer").classList.add("hidden");
            $("outVideoPlayer").classList.add("hidden");
            if ($("outGifPreview")) { $("outGifPreview").src = url; $("outGifPreview").classList.remove("hidden"); }
            $("downloadSingleBtn").textContent = state.batchOutputs.length > 1 ? "Download First GIF" : "Download Animated GIF";
          } else {
            $("outAudioPlayer").classList.add("hidden");
            $("outGifPreview")?.classList.add("hidden");
            $("outVideoPlayer").src = url; $("outVideoPlayer").classList.remove("hidden");
            $("downloadSingleBtn").textContent = state.batchOutputs.length > 1 ? "Download First Video" : "Download Video";
          }
          $("downloadSingleBtn").href = url;
          setupCustomFilename(first.filename);
          $("downloadZipBatchBtn").classList.toggle("hidden", state.batchOutputs.length <= 1);
          setupShareButton(first.blob, first.filename);
          $("resultBox").classList.remove("hidden");
          requestAnimationFrame(() => $( "resultBox" ).scrollIntoView({behavior:"auto",block:"start"}));
          // V3.1: wait for the user to press Download.
          
        }
      } catch (err) {
        clearInterval(timerId);
        $("ssOutWaveBars").classList.remove("pulse-burst");
        if (state.jobCancelled || err?.name === "AbortError" || (err && err.message === "CANCELLED")) {
          state.batchOutputs = [];
          $("progressWrap").classList.add("hidden");
          $("resultBox").classList.add("hidden");
          showToast("Processing cancelled. Your files are ready to retry.");
        } else {
          $("outWaveTag").textContent = "Error";
          $("liveCompressStage").textContent = err.message || "Processing failed. Please retry.";
          $("progressLabel").textContent = cloud ? "Cloud stopped. Check your connection or try again later." : "Processing failed — review the error above.";
          showToast(err.message || "Processing failed.");
        }
      } finally {
        if (controller) state.cancelEncoding = null;
        if(suspendedPreview)ssRestoreVideoPreview(sourcePreview,suspendedPreview);
        ssMeterStop();document.body.classList.remove("ss-processing");locked.forEach(e=>e.disabled=false);
        engine?.refresh();
        btn.disabled = !state.files.length;
        $("cancelProcessBtn").classList.add("hidden");
        $("progressCancelBtn").classList.add("hidden");
        $("ssOutWaveBars").classList.remove("pulse-burst");
        $("cancelProcessBtn").disabled = false;
        $("progressCancelBtn").disabled = false;
      }
    });

    function triggerAutoDownload(url, filename) {
      try {
        const a = document.createElement("a"); a.href = url; a.download = filename; a.style.display = "none";
        document.body.appendChild(a); a.click(); setTimeout(() => document.body.removeChild(a), 300);
      } catch (_) {}
    }

    $("downloadZipBatchBtn").addEventListener("click", async () => {
      if (!state.batchOutputs.length) return;
      const btn = $("downloadZipBatchBtn");
      if (typeof JSZip === "undefined") {
        state.batchOutputs.forEach((item, idx) => setTimeout(() => {
          const u = URL.createObjectURL(item.blob); triggerAutoDownload(u, item.filename); setTimeout(() => URL.revokeObjectURL(u), 2000);
        }, idx * 280));
        return;
      }
      btn.disabled = true; btn.textContent = "Packing ZIP…";
      try {
        const zip = new JSZip();
        state.batchOutputs.forEach((item) => zip.file(item.filename, item.blob));
        const zipBlob = await zip.generateAsync({ type: "blob", compression: "STORE" });
        const zipUrl = URL.createObjectURL(zipBlob);
        triggerAutoDownload(zipUrl, `SonicShrink_Batch_${state.batchOutputs.length}_files.zip`);
        setTimeout(() => URL.revokeObjectURL(zipUrl), 3000);
        showToast("Batch ZIP downloaded!");
      } catch (_) { showToast("Could not create ZIP archive."); }
      finally { btn.disabled = false; btn.textContent = "📦 Download All (ZIP)"; }
    });

    /* =========================================================================
       6. FAQ, GUIDE TABS, DONATION & INFO MODALS
       ========================================================================= */
    document.querySelectorAll(".faq-q").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = btn.parentElement;
        item.classList.toggle("open");
        btn.querySelector("span").textContent = item.classList.contains("open") ? "−" : "+";
      });
    });

    document.querySelectorAll("[data-htab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-htab]").forEach((b) => { b.classList.remove("active"); b.setAttribute("aria-selected", "false"); });
        btn.classList.add("active"); btn.setAttribute("aria-selected", "true");
        const target = btn.dataset.htab;
        ["how", "specs", "faq"].forEach((id) => {
          const pane = document.getElementById("htab-" + id);
          if (pane) pane.classList.toggle("hidden", id !== target);
        });
      });
    });

    $("bentoAudioCard")?.addEventListener("click", (e) => { if (e.target.id !== "openAudioStudioBtn") { window.__ssAudioLaunch = "trim"; $("audioOnlyInput").click(); } });
    $("bentoVideoCard")?.addEventListener("click", (e) => { if (e.target.id !== "openVideoStudioBtn") { window.__ssVideoLaunch = "gif"; $("videoOnlyInput").click(); } });
    $("bentoAudioCompressCard")?.addEventListener("click", (e) => { if (e.target.id !== "openAudioCompressBtn") { window.__ssAudioLaunch = "compress"; $("audioOnlyInput").click(); } });
    $("bentoVideoExtractCard")?.addEventListener("click", (e) => { if (e.target.id !== "openVideoExtractBtn") { window.__ssVideoLaunch = "extract"; $("videoOnlyInput").click(); } });
    $("footerFaqBtn").addEventListener("click", () => { document.querySelector('[data-htab="faq"]')?.click(); $("faqSection").scrollIntoView({ behavior: "smooth" }); });

    const INFO_COPY = {
      about: { title: "About SonicShrink Pro", body: "SonicShrink Pro is a browser-native audio compressor, touch waveform trimmer, video reducer, MP3 extractor, and AI Photo Studio built for speed and privacy across iOS, Android, Tablet & PC." },
      privacy: { title: "Privacy Policy", body: "Auto considers device capability, network estimates and recent speeds in this tab. It labels Cloud uploads on the start button. Starting a Cloud job sends full files over HTTPS to Oracle. The start button identifies an upload. Cancel before starting if you want to keep files on your device. PDF lock and unlock send the password for that operation and do not retry automatically. The API removes temporary files after processing or download. Use local mode for sensitive files. Optional AI restyling, background removal and AI upscaling send a prepared image to Cloudflare for processing. Google sign-in is required for cloud AI. Local tools do not require sign-in. Google Analytics measures visits and tool usage, and may use cookies or device/browser information. Our custom usage events do not include file names, uploaded media, email addresses or AI prompts." },
      terms: { title: "Terms of Use", body: "SonicShrink Pro is provided free for personal and commercial media workflows. Please ensure you own the rights to any files you process." },
      contact: { title: "Contact & Feedback", body: "Have a feature request or bug report? Leave a note in Creator Reviews or reach out via weartrendora.com." }
    };
    document.querySelectorAll("[data-info-modal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const entry = INFO_COPY[btn.dataset.infoModal]; if (!entry) return;
        $("infoModalTitle").textContent = entry.title; $("infoModalBody").textContent = entry.body;
        $("infoModal").classList.remove("hidden");
      });
    });
    $("closeInfoModal").addEventListener("click", () => $("infoModal").classList.add("hidden"));


    // Cloud AI uses the existing Firebase session; never embed credentials or bypass the beta gate.
    const SS_CLOUD_API = "https://sonicshrink-ai-v2.kiron78640.workers.dev";
    window.ssCurrentCloudUser=()=>auth?.currentUser||currentUser;
    window.ssCloudToken = async () => {
      await ssEnsureFirebase();
      const user = auth?.currentUser || currentUser;
      if (!user) { $("accountBtn").click(); throw Error("Sign in with Google to use cloud AI."); }
      return user.getIdToken();
    };
    // Abortable wait for the SDK; it may continue its internal refresh after cancellation.
    function ssAwaitWithAbort(promise, signal) {
      if (!signal) return promise;
      return new Promise((resolve, reject) => {
        const abort = () => reject(new DOMException("Cancelled", "AbortError"));
        if (signal.aborted) { promise.catch(()=>{}); abort(); return; }
        signal.addEventListener("abort", abort, {once:true});
        promise.then(resolve, reject).finally(()=>signal.removeEventListener("abort", abort));
      });
    }
    window.ssCloudHeaders = async (idToken, signal) => {
      if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
      if (!ssAppCheck) throw Error("App Check is unavailable. Reload on weartrendora.com.");
      let result;
      try { result = await ssAwaitWithAbort(ssAppCheck.getToken(false), signal); }
      catch (e) { if (e?.name === "AbortError") throw e; throw Error("Security check failed. Reload on weartrendora.com and try again."); }
      if (!result?.token) throw Error("Security check returned no token. Reload and try again.");
      if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
      return {Authorization:"Bearer "+idToken,"X-Firebase-AppCheck":result.token};
    };
    window.ssCloudError = async response => {
      const data = await response.json().catch(() => ({}));
      const raw = response.headers.get("Retry-After") || data.retryAfter;
      const sec = /^\d+$/.test(String(raw)) ? Number(raw) : Math.ceil((Date.parse(raw)-Date.now())/1000);
      let msg = data.error || `Request failed (HTTP ${response.status}).`;
      if (response.status === 429 && Number.isFinite(sec) && sec > 0) {
        if (sec >= 3600) msg += ` Next reset: ${new Date(Date.now()+sec*1000).toLocaleString()}.`;
        else msg += ` Retry in ${sec >= 60 ? Math.ceil(sec/60)+" min" : sec+" sec"}.`;
      }
      return Error(msg);
    };
    window.ssCloudImage = async (image, max, signal) => {
      const c=document.createElement('canvas');let k=Math.min(1,max/Math.max(image.naturalWidth,image.naturalHeight));
      const toBlob=(type,q)=>new Promise((r,j)=>c.toBlob(b=>b?r(b):j(Error('Could not prepare image.')),type,q));
      try {for(let attempt=0;attempt<9;attempt++){
        if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
        c.width=Math.max(1,Math.round(image.naturalWidth*k));c.height=Math.max(1,Math.round(image.naturalHeight*k));
        const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.drawImage(image,0,0,c.width,c.height);
        let b=await toBlob('image/png');if(b.size<=1048576)return {blob:b,width:c.width,height:c.height};
        const px=g.getImageData(0,0,c.width,c.height).data;let alpha=false;for(let i=3;i<px.length;i+=4){if(px[i]!==255){alpha=true;break;}}
        if(!alpha){b=await toBlob('image/jpeg',.88);if(b.size<=1048576)return {blob:b,width:c.width,height:c.height};}
        k*=.78;
      }throw Error('Could not fit image within the 1 MB beta upload limit.');}finally{c.width=c.height=1;}
    };
    window.ssCloudImageRequest = async (path, image, max, scale, signal, stage) => {
      stage('Authenticating…');const token=await window.ssCloudToken();
      stage('Preparing reference…');const prepared=await window.ssCloudImage(image,max,signal);
      if(signal.aborted)throw new DOMException('Cancelled','AbortError');
      const form=new FormData();form.append('image',prepared.blob,prepared.blob.type==='image/png'?'input.png':'input.jpg');if(scale)form.append('scale',String(scale));
      stage('Verifying app security…');const requestHeaders=await window.ssCloudHeaders(token,signal);
      stage('Processing on Cloudflare…');const r=await fetch(SS_CLOUD_API+path,{method:'POST',headers:requestHeaders,body:form,signal,cache:'no-store'});
      if(!r.ok)throw await window.ssCloudError(r);if(!/^image\/png(?:;|$)/i.test(r.headers.get('Content-Type')||''))throw Error('Unexpected image response.');
      const b=await r.blob();if(!b.size||signal.aborted)throw Error(signal.aborted?'Cancelled':'Empty response.');return {blob:b,prepared};
    };

    /* =========================================================================
       7. AI PHOTO STUDIO + INTERACTIVE BEFORE/AFTER SWIPE SLIDER
       ========================================================================= */
    (() => {
      const byId = (id) => document.getElementById(id);
      const studio = byId("aiPhotoStudio"), input = byId("aiPhotoInput");
      if (!studio || !input) return;

      let originalImage = null, sourceImage = null, originalUrl = null, sourceUrl = null;
      let activeFilter = "none", activeStudioFx = "clean", activeController = null, requestTimedOut = false;
      let viewMode = "side"; // "side" or "wipe"
      let wipePercent = 50;
const modes14=byId('modes14'),eraser14=byId('eraser14'),pen14=byId('pen14'),products14=byId('products14');
const mask14=document.createElement('canvas');
let active14='style',strokes14=[],stroke14=null;
function draw14(){
 if(active14!=='erase'||!sourceImage)return;
 const ctx=pen14.getContext('2d'),m=mask14.getContext('2d'),w=pen14.width,h=pen14.height;
 m.clearRect(0,0,w,h);m.lineCap=m.lineJoin='round';m.strokeStyle='#ff00a6';
 for(const {size,points} of strokes14){
 m.lineWidth=size;m.beginPath();m.moveTo(...points[0]);for(const p of points)m.lineTo(...p);m.lineTo(points.at(-1)[0]+.01,points.at(-1)[1]);m.stroke()
 }
 ctx.clearRect(0,0,w,h);ctx.drawImage(sourceImage,0,0,w,h);ctx.globalAlpha=.65;ctx.drawImage(mask14,0,0);ctx.globalAlpha=1;
}
function reset14(){
 strokes14=[];stroke14=null;
 if(active14!=='erase'||!sourceImage){pen14.hidden=true;return}
 const k=Math.min(1,1024/Math.max(sourceImage.width,sourceImage.height));
 pen14.width=mask14.width=Math.max(1,Math.round(sourceImage.width*k));pen14.height=mask14.height=Math.max(1,Math.round(sourceImage.height*k));
 pen14.hidden=false;draw14();
}
function choose14(mode){
 if(activeController)return;
 active14=mode;studio.dataset.edit=mode;eraser14.hidden=mode!=='erase';products14.hidden=mode!=='product';
 modes14.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pick===mode)));
 reset14();
}
modes14.onclick=e=>{const b=e.target.closest('button');if(b)choose14(b.dataset.pick)};
window.ssPick14=choose14;
function point14(e){const r=pen14.getBoundingClientRect();return [(e.clientX-r.left)*pen14.width/r.width,(e.clientY-r.top)*pen14.height/r.height]}
pen14.onpointerdown=e=>{
 if(activeController||!e.isPrimary||stroke14)return;
 pen14.setPointerCapture(e.pointerId);stroke14={points:[point14(e)],size:Number(byId('brush14').value)*pen14.width/pen14.getBoundingClientRect().width};strokes14.push(stroke14);draw14();
};
let paint14=0;
pen14.onpointermove=e=>{if(!stroke14||!e.isPrimary)return;stroke14.points.push(point14(e));if(!paint14)paint14=requestAnimationFrame(()=>{paint14=0;draw14()})};
pen14.onpointerup=pen14.onpointercancel=pen14.onlostpointercapture=()=>{stroke14=null;draw14()};
byId('undo14').onclick=()=>{if(!activeController){strokes14.pop();draw14()}};
byId('clear14').onclick=()=>{if(!activeController)reset14()};
async function merge14(img,base){
 const c=document.createElement('canvas'),w=c.width=mask14.width,h=c.height=mask14.height,g=c.getContext('2d');
 g.drawImage(img,0,0,w,h);g.globalCompositeOperation='destination-in';g.drawImage(mask14,0,0);
 g.globalCompositeOperation='destination-over';g.drawImage(base,0,0,w,h);
 const blob=await new Promise(r=>c.toBlob(r,'image/png'));if(!blob)throw Error('Could not apply repair.');
 return URL.createObjectURL(blob)
}

      const REQUEST_TIMEOUT_MS = 90000;
      const filters = {
        none: "none",
        vivid: "saturate(1.35) contrast(1.08)",
        cinematic: "saturate(1.12) contrast(1.18) brightness(.94)",
        vintage: "sepia(.28) saturate(.85) contrast(.95)",
        mono: "grayscale(1) contrast(1.08)",
        warm: "sepia(.18) saturate(1.18) brightness(1.03)"
      };
      const studioFxCss = {
        clean: "",
        hdr_pop: " contrast(1.14) saturate(1.12)",
        velvet_matte: " contrast(0.92) brightness(1.04) saturate(0.95)",
        cyber_neon: " saturate(1.55) contrast(1.12) hue-rotate(-14deg)",
        golden_hour: " sepia(0.24) saturate(1.26) brightness(1.04)",
        vignette_pro: " contrast(1.08) brightness(0.97)"
      };
      function getCombinedPhotoFilter() {
        const base = filters[activeFilter] && filters[activeFilter] !== "none" ? filters[activeFilter] : "";
        const fx = studioFxCss[activeStudioFx] || "";
        const manual = [...studio.querySelectorAll("[data-ss-filter]")].map(e => `${e.dataset.ssFilter}(${e.value}${e.dataset.ssFilter === "blur" ? "px" : e.dataset.ssFilter === "hue-rotate" ? "deg" : "%"})`).join(" ");
        return (base + fx + " " + manual).trim() || "none";
      }
      const UPLOAD_SVG = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.7"/><path d="M21 15l-5-5L5 21"/><path d="M16 3v5m-2.5-2.5h5"/></svg>`;
      const SPARK_SVG = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z"/><circle cx="5" cy="5" r="1" fill="currentColor"/></svg>`;
      const RUN_BTN_HTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z"/></svg><span>Transform with AI</span>`;

      function showStudio() {
        document.querySelector(".container")?.classList.add("workspace-active");
        document.querySelectorAll(".home-only-section").forEach(el => el.classList.add("hidden"));
        byId("dropZone")?.classList.add("hidden"); byId("workspaceGrid")?.classList.add("hidden");
        studio.classList.remove("hidden");choose14("style");renderPreview();
        
        ssScrollTop();
      }
      function returnHome(updateHistory = true) {
        cancelRequest("Left Photo Studio.", false);
        studio.classList.add("hidden");
        document.querySelector(".container")?.classList.remove("workspace-active");
        document.querySelectorAll(".home-only-section").forEach(el => el.classList.remove("hidden"));
        byId("dropZone")?.classList.remove("hidden");
        if (updateHistory) { document.body.dataset.route="home"; markStudioNav("home"); }
        if(updateHistory)ssScrollTop();
      }

      const versions13=[];
      function clearVersions13(){
        for(const item of versions13) URL.revokeObjectURL(item.url);
        versions13.length=0;renderVersions13();
      }
      function renderVersions13(){
        const rail=byId('versions13');rail.replaceChildren();rail.hidden=versions13.length<2;
        versions13.forEach(({url,image},index)=>{
          const b=document.createElement('button');b.type='button';b.textContent='Edit '+(index+1);
          b.setAttribute('aria-pressed',String(url===sourceUrl));
          b.onclick=()=>{if(activeController)return;sourceUrl=url;sourceImage=image;reset14();resetManual();renderVersions13();renderPreview()};
          rail.append(b);
        });
      }
      function revokePhotoUrls() { clearVersions13(); new Set([originalUrl, sourceUrl].filter(Boolean)).forEach(u => URL.revokeObjectURL(u)); originalUrl = null; sourceUrl = null; }
      function setRequestBusy(busy) {
        const run = byId("aiEditRunBtn"), cancel = byId("aiEditCancelBtn"), box = byId("aiStatusBox");
        if (run) { run.disabled = busy; run.innerHTML = busy ? "<span>Transforming…</span>" : RUN_BTN_HTML; }
        if (cancel) cancel.disabled = !busy;
        if (box) box.classList.toggle("is-busy", busy);
      }
      function cancelRequest(message, showMessage = true) {
        if (activeController) {
          activeController.abort(); activeController = null; setRequestBusy(false); byId("aiElapsed").hidden=true;
          if (showMessage && byId("aiEditStatus")) byId("aiEditStatus").textContent = message || "Cancelled.";
        }
      }
      function clearPhoto() {
        currentPhotoFile=null; cancelRequest("Cleared.", false); originalImage = null; sourceImage = null;reset14(); revokePhotoUrls(); activeFilter = "none";
        viewMode = "side";
        document.querySelectorAll("[data-aiview]").forEach(b => b.classList.toggle("active", b.dataset.aiview === "side"));
        renderPreview();
        byId("aiExportDock")?.classList.add("hidden");
        byId("aiViewBar")?.classList.add("hidden");
        byId("aiPhotoWidth").value = ""; byId("aiEditPrompt").value = "";
        if (byId("aiEditPreset")) byId("aiEditPreset").value = "";
        byId("aiEditStatus").textContent = "Tap the upload icon above to choose a photo.";
        document.querySelectorAll("[data-filter]").forEach(b => b.classList.toggle("active", b.dataset.filter === "none"));
        input.value = "";
      }
      function appendPreviewPane(container, title, image, url, filter) {
        const pane = document.createElement("div"); pane.className = "ai-photo-preview-pane";
        if (title === "BEFORE") { pane.classList.add("is-upload-trigger"); pane.dataset.photoUpload = ""; pane.setAttribute("role", "button"); pane.setAttribute("tabindex", "0"); }
        const top = document.createElement("div"); top.className = "ai-pane-top";
        const heading = document.createElement("span"); heading.className = title === "AFTER" ? "ai-pane-tag after-tag" : "ai-pane-tag"; heading.textContent = title; top.appendChild(heading);
        if (image) { const d = document.createElement("span"); d.className = "ai-note"; d.style.fontSize = "0.62rem"; d.textContent = `${image.naturalWidth || image.width}×${image.naturalHeight || image.height}`; top.appendChild(d); }
        pane.appendChild(top);
        if (image && url) {
          const img = document.createElement("img"); img.src = url; img.alt = title; img.style.filter = filter || "none"; pane.appendChild(img);
          if (title === "BEFORE") { const h = document.createElement("span"); h.className = "ai-note"; h.style.fontSize = "0.68rem"; h.textContent = "Tap to replace"; pane.appendChild(h); }
        } else {
          const empty = document.createElement("div"); empty.className = "ai-empty-content";
          const icon = document.createElement("span"); icon.className = "ai-empty-icon"; icon.innerHTML = title === "BEFORE" ? UPLOAD_SVG : SPARK_SVG;
          const label = document.createElement("span"); label.className = "ai-empty-title"; label.textContent = title === "BEFORE" ? "Upload Photo" : "Studio Result";
          const copy = document.createElement("span"); copy.className = "ai-empty-copy"; copy.textContent = title === "BEFORE" ? "Tap or drop image" : "AI & color edits appear here";
          const chips = document.createElement("span"); chips.className = "ai-format-chips";
          ["JPG", "PNG", "WebP"].forEach(f => { const c = document.createElement("span"); c.textContent = f; chips.appendChild(c); });
          empty.append(icon, label, copy, chips); pane.appendChild(empty);
        }
        container.appendChild(pane);
      }

      function renderSwipeCompare() {
        const stage = byId("aiCompareStage");
        if (!stage || !originalUrl || !sourceUrl) return;
        stage.innerHTML = `
          <img src="${sourceUrl}" alt="Edited Result" style="filter:${getCombinedPhotoFilter()};" />
          <div class="ai-compare-before-layer" id="aiWipeLayer" style="clip-path:inset(0 ${100 - wipePercent}% 0 0);">
            <img src="${originalUrl}" alt="Original Photo" />
          </div>
          <div class="ai-compare-divider" id="aiWipeDivider" style="left:${wipePercent}%;">
            <div class="ai-compare-knob">↔</div>
          </div>
          <span class="ai-compare-badge left">BEFORE</span>
          <span class="ai-compare-badge right">AFTER</span>
        `;
      }

      (() => {
        const stage = byId("aiCompareStage");
        if (!stage) return;
        let dragging = false;
        function updateWipe(clientX) {
          const rect = stage.getBoundingClientRect();
          wipePercent = Math.max(2, Math.min(98, ((clientX - rect.left) / Math.max(1, rect.width)) * 100));
          const layer = byId("aiWipeLayer");
          const div = byId("aiWipeDivider");
          if (layer) layer.style.clipPath = `inset(0 ${100 - wipePercent}% 0 0)`;
          if (div) div.style.left = `${wipePercent}%`;
        }
        stage.addEventListener("pointerdown", (e) => { dragging = true; stage.setPointerCapture(e.pointerId); updateWipe(e.clientX); });
        stage.addEventListener("pointermove", (e) => { if (dragging) updateWipe(e.clientX); });
        stage.addEventListener("pointerup", () => { dragging = false; });
        stage.addEventListener("pointercancel", () => { dragging = false; });
      })();

      function renderPreview() {
        const preview = byId("aiPhotoPreview");
        const stage = byId("aiCompareStage");
        const viewBar = byId("aiViewBar");
        const hasPhoto = Boolean(sourceImage);
        studio.classList.toggle('generated13',!!sourceUrl && sourceUrl!==originalUrl);

        viewBar?.classList.toggle("hidden", !hasPhoto);
        byId("aiExportDock")?.classList.toggle("hidden", !hasPhoto);

        if (hasPhoto && viewMode === "wipe") {
          preview.classList.add("hidden");
          stage.classList.remove("hidden");
          renderSwipeCompare();
        } else {
          stage.classList.add("hidden");
          preview.classList.remove("hidden");
          preview.replaceChildren();
          appendPreviewPane(preview, "BEFORE", originalImage, originalUrl, "none");
          appendPreviewPane(preview, "AFTER", sourceImage, sourceUrl, getCombinedPhotoFilter());
        }
      }

      document.querySelectorAll("[data-aiview]").forEach((btn) => {
        btn.addEventListener("click", () => {
          viewMode = btn.dataset.aiview;
          document.querySelectorAll("[data-aiview]").forEach((b) => b.classList.toggle("active", b === btn));
          renderPreview();
        });
      });

      let history=[], cursor=-1, frame=0; const sliders=[...studio.querySelectorAll('[data-ss-filter]')];
function snapshot(){return sliders.map(e=>e.value)} function remember(){const v=snapshot();if(JSON.stringify(history[cursor])===JSON.stringify(v))return;history=history.slice(0,cursor+1);history.push(v);if(history.length>40)history.shift();cursor=history.length-1;}
function refresh(){sliders.forEach(e=>byId('ss-val-'+e.dataset.ssFilter).textContent=e.value);cancelAnimationFrame(frame);frame=requestAnimationFrame(renderPreview);}
function restore(v){sliders.forEach((e,i)=>e.value=v[i]);refresh();} function resetManual(){restore(sliders.map(e=>e.dataset.default));history=[];cursor=-1;remember();}
remember(); sliders.forEach(e=>{e.addEventListener('input',refresh);e.addEventListener('change',remember)});byId('ssUndo').onclick=()=>{if(cursor>0)restore(history[--cursor])};byId('ssRedo').onclick=()=>{if(cursor<history.length-1)restore(history[++cursor])};byId('ssReset').onclick=resetManual;
studio.querySelectorAll('[data-prompt]').forEach(b=>b.onclick=()=>{byId('aiEditPrompt').value=b.dataset.prompt;studio.querySelectorAll('[data-prompt]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));if(!activeController)byId('aiEditStatus').textContent='Style selected. Tap Transform with AI after upload. Presets use your original photo.'});

      function resetToOriginal() {
        resetManual();
        cancelRequest("Restored.", false);
        if (!originalImage) return;
        clearVersions13();
        sourceUrl = originalUrl; sourceImage = originalImage;reset14(); activeFilter = "none"; activeStudioFx = "clean"; document.querySelectorAll("[data-aifx]").forEach(b=>b.classList.toggle("active",b.dataset.aifx==="clean")); byId("aiPhotoWidth").value = "";
        document.querySelectorAll("[data-filter]").forEach(b => b.classList.toggle("active", b.dataset.filter === "none"));
        renderPreview(); byId("aiEditStatus").textContent = "Original photo restored.";
      }
      function loadPhotoFile(file) {
        resetManual();
        if (!file) return;
        cancelRequest("New photo selected.", false);
        if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { showToast("Please choose a JPG, PNG or WebP image."); input.value = ""; return; }
        if (file.size > 25 * 1024 * 1024) { showToast("Image must be smaller than 25 MB."); input.value = ""; return; }
        currentPhotoFile=file; revokePhotoUrls();originalImage=sourceImage=null;reset14();renderPreview(); originalUrl = URL.createObjectURL(file); sourceUrl = originalUrl;
        const loadingUrl=originalUrl;
        const img = new Image();
        img.onload = () => {
          if(loadingUrl!==originalUrl)return;
          originalImage = img; sourceImage = img;reset14(); activeFilter = "none"; activeStudioFx = "clean"; document.querySelectorAll("[data-aifx]").forEach(b=>b.classList.toggle("active",b.dataset.aifx==="clean"));
          document.querySelectorAll("[data-filter]").forEach(b => b.classList.toggle("active", b.dataset.filter === "none"));
          renderPreview();
          byId("aiEditStatus").textContent = "Choose a style or describe your edit.";
          // Keep the viewport stable on mobile; do not open the keyboard automatically.
        };
        img.onerror = () => { if(loadingUrl===originalUrl){clearPhoto(); showToast("Could not open this image.");} };
        img.src = originalUrl;
      }

      window.ssShowPhoto = showStudio; window.ssLeavePhoto = () => {returnHome(false);clearPhoto();resetManual()}; window.ssPhotoFile = () => currentPhotoFile; let currentPhotoFile = null;
      window.__openPhotoStudioWithFile = (file) => { showStudio(); loadPhotoFile(file); };

      byId("bentoAIPhotoCard")?.addEventListener("click", showStudio);
      byId("openAIPhotoBtn")?.addEventListener("click", (e) => { e.stopPropagation(); showStudio(); });
      byId("aiPhotoBackBtn")?.addEventListener("click", returnHome);
      byId("aiPhotoUploadBtn")?.addEventListener("click", () => input.click());
      const previewEl = byId("aiPhotoPreview");
      previewEl?.addEventListener("click", (ev) => { if (ev.target.closest("[data-photo-upload]")) input.click(); });
      previewEl?.addEventListener("keydown", (ev) => { if (ev.target.closest("[data-photo-upload]") && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); input.click(); } });
      previewEl?.addEventListener("dragover", (e) => { e.preventDefault(); previewEl.querySelector("[data-photo-upload]")?.classList.add("dragover"); });
      previewEl?.addEventListener("dragleave", () => previewEl.querySelector("[data-photo-upload]")?.classList.remove("dragover"));
      previewEl?.addEventListener("drop", (e) => { e.preventDefault(); previewEl.querySelector("[data-photo-upload]")?.classList.remove("dragover"); if (e.dataTransfer?.files?.[0]) loadPhotoFile(e.dataTransfer.files[0]); });

      byId("aiPhotoClearBtn")?.addEventListener("click", clearPhoto);
      byId("aiEditCancelBtn")?.addEventListener("click", () => cancelRequest("AI request cancelled."));
      byId("aiEditResetBtn")?.addEventListener("click", resetToOriginal);
      byId("aiExportFormat")?.addEventListener("change", () => {
        const fmt = byId("aiExportFormat").value;
        byId("aiDownloadLabel").textContent = fmt === "image/jpeg" ? "Download JPG" : fmt === "image/webp" ? "Download WebP" : "Download PNG";
        byId("aiQualityRow")?.classList.toggle("hidden", fmt === "image/png");
      });
      byId("aiQualityRange")?.addEventListener("input", () => { byId("aiQualityVal").textContent = `${byId("aiQualityRange").value}%`; });
      input.addEventListener("change", () => { if (input.files?.[0]) loadPhotoFile(input.files[0]); });

      document.querySelectorAll("[data-filter]").forEach(btn => {
        btn.addEventListener("click", () => {
          if (!sourceImage) return showToast("Tap Upload above to choose a photo first.");
          activeFilter = btn.dataset.filter;
          document.querySelectorAll("[data-filter]").forEach(b => b.classList.toggle("active", b === btn));
          renderPreview();
        });
      });

      document.querySelectorAll("[data-aifx]").forEach(btn => {
        btn.addEventListener("click", () => {
          if (!sourceImage) return showToast("Tap Upload above to choose a photo first.");
          activeStudioFx = btn.dataset.aifx;
          document.querySelectorAll("[data-aifx]").forEach(b => b.classList.toggle("active", b === btn));
          renderPreview();
        });
      });

      ["aiFlipHCheck", "aiWatermarkBadgeCheck"].forEach(id => {
        byId(id)?.addEventListener("change", () => { if (sourceImage) renderPreview(); });
      });

      const AI_API_BASE = "https://sonicshrink-ai-v2.kiron78640.workers.dev";
      const aiRunBtn = byId("aiEditRunBtn"), aiStatus = byId("aiEditStatus"), aiPrompt = byId("aiEditPrompt"), aiPreset = byId("aiEditPreset");
      aiPreset?.addEventListener("change", () => { if (aiPreset.value) aiPrompt.value = aiPreset.value; });

      function chooseOutputDimensions(image, selectedLongSide) {
        const ratio = (image.naturalWidth || image.width) / (image.naturalHeight || image.height);
        const sizes = [512, 768, 1024], longSide = sizes.includes(selectedLongSide) ? selectedLongSide : 768;
        if (!Number.isFinite(ratio) || ratio <= 0.92 || ratio >= 1.08) {
          const isLand = ratio > 1, idealShort = longSide / (isLand ? ratio : (1 / ratio));
          const shortSide = sizes.reduce((best, c) => Math.abs(c - idealShort) < Math.abs(best - idealShort) ? c : best, sizes[0]);
          return isLand ? { width: longSide, height: shortSide } : { width: shortSide, height: longSide };
        }
        return { width: longSide, height: longSide };
      }

      async function makeSmallReference(image,mask) {
        const w = image.naturalWidth || image.width, h = image.naturalHeight || image.height;
        const scale = Math.min(1, 512 / Math.max(w, h));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(w * scale)); canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext("2d", { alpha: false });
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);if(mask)ctx.drawImage(mask,0,0,canvas.width,canvas.height);
        return await new Promise((res, rej) => canvas.toBlob(b => b ? res(b) : rej(new Error("Could not prepare image.")), "image/jpeg", 0.86));
      }

      function renderEditedCanvas(callback) {
        if (!sourceImage) return;
        const reqW = Number(byId("aiPhotoWidth").value);
        if (byId("aiPhotoWidth").value && (!Number.isFinite(reqW) || reqW < 100 || reqW > 8000)) {
          showToast("Width must be 100–8000 px."); return;
        }
        const mime = byId("aiExportFormat")?.value || "image/png";
        const ext = mime === "image/jpeg" ? "jpg" : mime === "image/webp" ? "webp" : "png";
        const q = (Number(byId("aiQualityRange")?.value) || 88) / 100;
        const width = reqW || sourceImage.naturalWidth;
        const height = Math.max(1, Math.round(sourceImage.naturalHeight * width / sourceImage.naturalWidth));
        if (width * height > 16000000) { showToast("Image too large. Reduce export width."); return; }
        const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (mime === "image/jpeg") { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, width, height); }
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
        ctx.filter = getCombinedPhotoFilter();
        if (byId("aiFlipHCheck")?.checked) {
          ctx.save();
          ctx.translate(width, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(sourceImage, 0, 0, width, height);
          ctx.restore();
        } else {
          ctx.drawImage(sourceImage, 0, 0, width, height);
        }
        if (byId("aiWatermarkBadgeCheck")?.checked) {
          ctx.save();
          ctx.filter = "none";
          const pad = Math.max(10, Math.round(width * 0.02));
          ctx.font = `700 ${Math.max(12, Math.round(width * 0.022))}px Inter, sans-serif`;
          const tag = "SonicShrink Studio";
          const tw = ctx.measureText(tag).width + 18;
          const th = Math.max(22, Math.round(width * 0.032));
          ctx.fillStyle = "rgba(15, 23, 42, 0.58)";
          ctx.fillRect(width - tw - pad, height - th - pad, tw, th);
          ctx.fillStyle = "#ffffff";
          ctx.fillText(tag, width - tw - pad + 9, height - pad - Math.round(th * 0.28));
          ctx.restore();
        }
        canvas.toBlob(blob => { if (blob) callback(blob, blob.type === "image/png" ? "png" : blob.type === "image/jpeg" ? "jpg" : "webp"); else showToast("Export failed. Try a smaller image."); }, mime, q);
      }

      aiRunBtn?.addEventListener("click", async () => {
        if (!sourceImage) return showToast("Tap Upload above to choose a photo first.");
        const erase=active14==='erase';
        if(erase&&!strokes14.length)return showToast('Brush over the object first.');
        if(erase)draw14();
        const prompt = erase?'Remove all bright magenta paint and the object covered by the paint. Reconstruct the background in its place using adjacent textures. Keep the composition, camera and all other pixels aligned. No pink marks.':active14==='product'?'Create a commercial catalogue photograph of this exact product on '+byId('scene14').value+'. Preserve the size, label, text, proportions, material and color of the product. No added text.':(aiPrompt?.value || "").trim();
        const isPreset = [...studio.querySelectorAll("[data-prompt]")].some(b=>b.dataset.prompt===prompt);
        const referenceImage = isPreset && originalImage ? originalImage : sourceImage;
        if (prompt.length>1200) return showToast("Use a prompt of at most 1200 characters.");
        if (!prompt) { showToast("Describe the transformation first."); aiPrompt?.focus(); return; }
        cancelRequest("Replaced.", false);
        const controller = new AbortController(); activeController = controller; requestTimedOut = false;
        const timeoutId = setTimeout(() => { requestTimedOut = true; controller.abort(); }, REQUEST_TIMEOUT_MS);
        const started=performance.now(); const clock=byId("aiElapsed"); clock.hidden=false;clock.textContent="0 sec";const tick=setInterval(()=>clock.textContent=Math.floor((performance.now()-started)/1000)+" sec",1000);
        setRequestBusy(true); aiStatus.textContent = "Optimizing reference image…";
        try {
          const token = await window.ssCloudToken();
          const referenceBlob = await makeSmallReference(referenceImage,erase?mask14:null);
          if (controller.signal.aborted) throw new DOMException("Cancelled.", "AbortError");
          const form = new FormData();
          form.append("image", referenceBlob, "reference.jpg");
          form.append("prompt", prompt);
          const dims = chooseOutputDimensions(referenceImage, Number(byId("aiEditSize")?.value || 768));
          form.append("width", String(dims.width)); form.append("height", String(dims.height));
          aiStatus.textContent = `Rendering ${dims.width} × ${dims.height} with Workers AI…`;
          aiStatus.textContent = "Verifying app security…";
          const requestHeaders = await window.ssCloudHeaders(token,controller.signal);
          aiStatus.textContent = `Rendering ${dims.width} × ${dims.height} with Workers AI…`;
          const response = await fetch(AI_API_BASE + "/api/edit", { method: "POST", headers:requestHeaders, body: form, signal: controller.signal, cache:"no-store" });
          if (!response.ok) throw await window.ssCloudError(response);
          const payload = await response.json();
          if (!payload.image) throw new Error("No image returned.");
          const binary = atob(payload.image), bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
          let newUrl = URL.createObjectURL(new Blob([bytes], { type: payload.mimeType || "image/png" }));
          const generated = new Image();
          await new Promise((res, rej) => { generated.onload = res; generated.onerror = () => rej(new Error("Load error.")); generated.src = newUrl; });
          if (controller.signal.aborted) { URL.revokeObjectURL(newUrl); throw new DOMException("Cancelled.", "AbortError"); }
          if(erase){
            const raw=newUrl;
            try{newUrl=await merge14(generated,referenceImage);generated.src=newUrl;await generated.decode()}finally{URL.revokeObjectURL(raw)}
            if(controller.signal.aborted){URL.revokeObjectURL(newUrl);throw new DOMException('Cancelled.','AbortError')}
          }
          versions13.push({url:newUrl,image:generated});
          if(versions13.length>3)URL.revokeObjectURL(versions13.shift().url);
          sourceUrl = newUrl;renderVersions13(); sourceImage = generated;reset14(); activeFilter = "none"; activeStudioFx = "clean";
          resetManual();
          document.querySelectorAll("[data-aifx]").forEach(b=>b.classList.toggle("active",b.dataset.aifx==="clean"));
          document.querySelectorAll("[data-filter]").forEach(b => b.classList.toggle("active", b.dataset.filter === "none"));
          // Auto-switch to Swipe Slider after AI transformation so user can wipe Before/After
          viewMode = "wipe";
          document.querySelectorAll("[data-aiview]").forEach(b => b.classList.toggle("active", b.dataset.aiview === "wipe"));
          renderPreview();
          aiStatus.textContent = "AI transformation complete! Drag slider to compare or download.";
          trackGA("ai_photo_transformed");
          showToast("AI image ready!");
          requestAnimationFrame(() => byId("aiExportDock")?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
        } catch (error) {
          if (activeController !== controller) return;
          aiStatus.textContent = error?.name === "AbortError" ? (requestTimedOut ? "Timed out after 90s. Try 512 px." : "Cancelled locally; server work may continue.") : (error.message || "AI editing failed.");
          showToast(aiStatus.textContent);
        } finally {
          clearTimeout(timeoutId); clearInterval(tick); if(activeController===controller)clock.hidden=true; window.ssRefreshCloudUsage?.(true);
          if (activeController === controller) { activeController = null; setRequestBusy(false); }
        }
      });

      byId("aiPhotoDownloadBtn")?.addEventListener("click", () => {
        renderEditedCanvas((blob, ext) => {
          const u = URL.createObjectURL(blob), a = document.createElement("a");
          a.href = u; a.download = `sonicshrink-photo.${ext}`;
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(u), 1500);
          showToast(`Exported ${ext.toUpperCase()} (${formatBytes(blob.size)})`);
        });
      });

      if (typeof navigator.share === "function") {
        byId("aiPhotoShareBtn")?.classList.remove("hidden");
        byId("aiPhotoShareBtn")?.addEventListener("click", () => {
          renderEditedCanvas(async (blob, ext) => {
            const fileObj = new File([blob], `sonicshrink-photo.${ext}`, { type: blob.type });
            if (!navigator.canShare || navigator.canShare({ files: [fileObj] })) {
              try { await navigator.share({ files: [fileObj], title: "SonicShrink Photo" }); } catch (_) {}
            }
          });
        });
      }

      window.addEventListener("pagehide", (e) => { if(!e.persisted){cancelRequest("", false); revokePhotoUrls();} });
    })();
  
;

(()=>{const $=id=>document.getElementById(id); const status=$('quickAudioStatus');
function wav(buffers,start,end){const n=end-start;const ab=new ArrayBuffer(44+n*2);const d=new DataView(ab);const str=(o,t)=>[...t].forEach((c,i)=>d.setUint8(o+i,c.charCodeAt(0)));str(0,'RIFF');d.setUint32(4,36+n*2,true);str(8,'WAVE');str(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,44100,true);d.setUint32(28,88200,true);d.setUint16(32,2,true);d.setUint16(34,16,true);str(36,'data');d.setUint32(40,n*2,true);let pos=0,out=44;for(const b of buffers){const l=b.getChannelData(0),r=b.numberOfChannels>1?b.getChannelData(1):l;for(let i=Math.max(0,start-pos);i<Math.min(b.length,end-pos);i++){d.setInt16(out,Math.max(-1,Math.min(1,(l[i]+r[i])/2))*32767,true);out+=2;}pos+=b.length;}return new Blob([ab],{type:'audio/wav'});}
function download(blob,name){if(blob.type==='audio/wav')window.ssQuickAudioResult?.(blob,name);const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);}
let mergeCancelled=false,mergeBusy=false;window.ssCancelMerge=()=>{if(!mergeBusy)return false;mergeCancelled=true;status.textContent='Cancelling…';return true;};const mergeCheck=()=>{if(mergeCancelled)throw Error('Cancelled. No file downloaded.');};async function run(split){const files=[...$('quickAudioFiles').files];if(!files.length||split&&files.length!==1){status.textContent='Choose '+(split?'one audio file.':'audio files.');return;}let ctx; mergeCancelled=false;mergeBusy=true;$('proCancel').disabled=false; $('quickMerge').disabled=$('quickSplit').disabled=true;try{ctx=new (window.AudioContext||window.webkitAudioContext)({sampleRate:44100});const buffers=[];let total=0;for(const f of files){status.textContent='Decoding '+f.name;const b=await ctx.decodeAudioData(await f.arrayBuffer());mergeCheck();if(b.sampleRate!==44100)throw Error('This browser does not support 44.1 kHz decoding.');total+=b.length;if(total>44100*900)throw Error('Quick tools support up to 15 minutes per job.');buffers.push(b);}if(split){if(typeof JSZip==='undefined')throw Error('ZIP library unavailable.');const zip=new JSZip(),step=44100*60*Number($('quickMinutes').value);for(let i=0;i<total;i+=step)zip.file('part-'+(i/step+1)+'.wav',wav(buffers,i,Math.min(total,i+step)));const out=await zip.generateAsync({type:'blob'});mergeCheck();download(out,'audio-parts.zip');}else {mergeCheck();const out=wav(buffers,0,total);await new Promise(r=>setTimeout(r,0));mergeCheck();download(out,'merged.wav');}status.textContent='Export ready (mono WAV).';}catch(e){status.textContent=e.message;}finally{if(ctx)await ctx.close().catch(()=>{});$('quickMerge').disabled=$('quickSplit').disabled=false;mergeBusy=false;$('proCancel').disabled=true;}}
$('quickMerge').onclick=()=>run(false);$('quickSplit').onclick=()=>run(true);})();

;
(()=>{'use strict';const $=id=>document.getElementById(id),status=$('proStatus');let busy=false,rec,stream,parts=[],cancel=false;const say=t=>status.textContent=t;const save=(b,n)=>{const u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(u),60000)};const run=async fn=>{if(busy||rec?.state==='recording')return;busy=true;$('proCancel').disabled=false;cancel=false;document.querySelectorAll('[data-pro-run]').forEach(b=>b.disabled=true);try{await fn()}catch(e){say(e.message||'Processing failed')}finally{busy=false;$('proCancel').disabled=true;document.querySelectorAll('[data-pro-run]').forEach(b=>b.disabled=false)}};const check=()=>{if(cancel)throw Error('Cancelled')};$('proCancel').onclick=()=>{if(window.ssCancelRecording?.())return;if(window.ssCancelMerge?.())return;if(!busy&&rec?.state!=='recording')return;cancel=true;say('Cancelling…');window.ssCancelBackground?.();if(rec?.state==='recording')rec.stop()};// Recorder lifecycle is separate from other quick jobs.
let recordingSession=0, recorderState='idle', meterCtx=null, meterSource=null, meterFrame=0, clockTimer=0, started=0, elapsed=0, recordedUrl=null, finalBlob=null;
const recPanel=$('panel-record');
const live=document.createElement('div');live.className='ss-rec-live';live.innerHTML=`<div class="ss-rec-state"><span id="ssRecDot"></span><span id="ssRecLabel" role="status">Ready to record</span></div><div id="ssRecClock" aria-label="Elapsed recording time">00:00</div><canvas id="ssRecWave" width="320" height="58" aria-label="Live microphone sound level"></canvas><div class="ss-rec-level"><span>Microphone level</span><span id="ssRecLevel">—</span></div><div class="ss-rec-track"><div id="ssRecFill"></div></div>`;recPanel.prepend(live);
const recResult=document.createElement('div');recResult.id='ssRecResult';recResult.hidden=true;recResult.innerHTML='<strong>Recording ready</strong><audio id="ssRecPlayer" controls preload="metadata"></audio><p id="ssRecInfo"></p><button type="button" id="ssRecDownload">↓ Download recording</button>';recPanel.append(recResult);
const recordBtn=$('proRecord'),stopBtn=$('proStop');recordBtn.type=stopBtn.type='button';stopBtn.textContent='■ Stop & preview';
function setRecState(next, message){recorderState=next;live.dataset.state=next;$('ssRecLabel').textContent=message;recordBtn.disabled=next==='requesting'||next==='recording'||next==='stopping';stopBtn.disabled=next!=='recording';$('proCancel').disabled=!['requesting','recording','stopping'].includes(next);$('proCancel').textContent=$('proCancel').disabled?'Cancel processing':'Discard recording';recordBtn.textContent=next==='ready'?'● Record again':'● Start recording';}
function clock(){const secs=Math.floor(elapsed/1000);$('ssRecClock').textContent=[Math.floor(secs/60),secs%60].map(n=>String(n).padStart(2,'0')).join(':');}
function stopMeter(){cancelAnimationFrame(meterFrame);clearInterval(clockTimer);meterFrame=clockTimer=0;try{meterSource?.disconnect()}catch(_){}if(meterCtx)meterCtx.close().catch(()=>{});meterCtx=meterSource=null;$('ssRecFill').style.width='0%';$('ssRecLevel').textContent='—';drawWave(null);}
function drawWave(values){const canvas=$('ssRecWave'),g=canvas.getContext('2d'),w=canvas.width,h=canvas.height;g.clearRect(0,0,w,h);g.strokeStyle=recorderState==='recording'?'#bf5690':'#a896c6';g.lineWidth=2;g.beginPath();for(let i=0;i<w;i++){const y=values?(values[Math.floor(i*values.length/w)]/128)*h/2:h/2; i?g.lineTo(i,y):g.moveTo(i,y);}g.stroke();}
function startMeter(s){try{const AC=window.AudioContext||window.webkitAudioContext;meterCtx=new AC();const ctx=meterCtx;const a=ctx.createAnalyser();a.fftSize=512;meterSource=ctx.createMediaStreamSource(s);meterSource.connect(a);const data=new Uint8Array(a.fftSize);ctx.resume().catch(()=>{});let last=0;function tick(t){if(recorderState!=='recording'||meterCtx!==ctx)return;if(t-last>=65){last=t;a.getByteTimeDomainData(data);let sum=0;for(const v of data)sum+=((v-128)/128)**2;const rms=Math.sqrt(sum/data.length),level=Math.min(100,Math.round(rms*260));$('ssRecFill').style.width=level+'%';$('ssRecLevel').textContent=level<2?'Quiet':level<65?'Signal detected':'Strong signal';drawWave(data);}meterFrame=requestAnimationFrame(tick);}meterFrame=requestAnimationFrame(tick);}catch(_){$('ssRecLevel').textContent='Meter unavailable';}}
function discardResult(){if(recordedUrl){$('ssRecPlayer').pause();$('ssRecPlayer').removeAttribute('src');$('ssRecPlayer').load();URL.revokeObjectURL(recordedUrl);}recordedUrl=null;finalBlob=null;recResult.hidden=true;}
function releaseMic(){stream?.getTracks().forEach(t=>t.stop());stream=null;stopMeter();}
function resetRecorder(){recordingSession++;cancel=true;try{if(rec&&rec.state!=='inactive')rec.stop()}catch(_){}releaseMic();rec=null;parts=[];discardResult();elapsed=0;clock();setRecState('idle','Ready to record');}
window.ssCancelRecording=()=>{if(!['requesting','recording','stopping'].includes(recorderState))return false;resetRecorder();say('Recording cancelled. Nothing was saved.');return true;};
recordBtn.onclick=async()=>{if(busy||['requesting','recording','stopping'].includes(recorderState))return;const token=++recordingSession;discardResult();elapsed=0;clock();cancel=false;setRecState('requesting','Waiting for microphone…');say('Allow microphone access when prompted.');try{if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error('Recording requires a supported browser and HTTPS.');const input=await navigator.mediaDevices.getUserMedia({audio:{noiseSuppression:true,echoCancellation:true}});if(token!==recordingSession){input.getTracks().forEach(t=>t.stop());return;}stream=input;const mime=['audio/mp4','audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/webm'].find(t=>MediaRecorder.isTypeSupported(t));const current=new MediaRecorder(stream,mime?{mimeType:mime}:{});rec=current;parts=[];current.ondataavailable=e=>{if(token===recordingSession&&e.data.size)parts.push(e.data);};current.onerror=()=>{if(token!==recordingSession)return;resetRecorder();say('Microphone recording failed. Try again.');};current.onstop=()=>{if(token!==recordingSession)return;elapsed=Math.max(elapsed,performance.now()-started);clock();releaseMic();const b=new Blob(parts,{type:current.mimeType||parts[0]?.type||'audio/webm'});parts=[];rec=null;if(cancel||!b.size){setRecState('idle','Ready to record');say(cancel?'Recording cancelled.':'No audio captured. Try again.');return;}finalBlob=b;recordedUrl=URL.createObjectURL(b);$('ssRecPlayer').src=recordedUrl;$('ssRecInfo').textContent=(b.size/1024).toFixed(1)+' KB · '+(b.type.includes('mp4')?'M4A':b.type.includes('ogg')?'OGG':'WebM');recResult.hidden=false;setRecState('ready','Recording complete');say('Listen to your recording, then download it.');};current.start(250);started=performance.now();setRecState('recording','Recording live');say('Recording… tap Stop & preview when finished.');clockTimer=setInterval(()=>{elapsed=performance.now()-started;clock();},200);startMeter(input);}catch(e){if(token!==recordingSession)return;releaseMic();rec=null;setRecState('idle','Ready to record');say(e.name==='NotAllowedError'?'Microphone permission denied. Allow access in browser settings and try again.':(e.message||'Unable to access microphone.'));}};
stopBtn.onclick=()=>{if(recorderState!=='recording')return;elapsed=performance.now()-started;clock();setRecState('stopping','Finishing recording…');stopMeter();try{rec.stop()}catch(_){resetRecorder();say('Unable to finish recording. Try again.');}};
$('ssRecDownload').onclick=()=>{if(finalBlob)save(finalBlob,'recording.'+(finalBlob.type.includes('mp4')?'m4a':finalBlob.type.includes('ogg')?'ogg':'webm'));};
setRecState('idle','Ready to record');drawWave(null);
new MutationObserver(()=>{if(document.body.dataset.route!=='tool'&&!['requesting','recording','stopping'].includes(recorderState)){discardResult();elapsed=0;clock();recorderState='idle';live.dataset.state='idle';$('ssRecLabel').textContent='Ready to record';recordBtn.disabled=false;stopBtn.disabled=true;recordBtn.textContent='● Start recording';}}).observe(document.body,{attributes:true,attributeFilter:['data-route']});

$('proNoise').onclick=()=>run(async()=>{const f=$('proAudio').files[0];if(!f)throw Error('Choose audio first');if(f.size>50e6)throw Error('Maximum input 50 MB');const ctx=new (window.AudioContext||window.webkitAudioContext)();try{const b=await ctx.decodeAudioData(await f.arrayBuffer());if(b.duration>600)throw Error('Maximum 10 minutes');check();say('Reducing steady background noise…');const noiseWorkerUrl=URL.createObjectURL(new Blob(["self.onmessage=({data:{channels,rate}})=>{const n=channels[0].length,k=channels.length,step=Math.max(1,Math.round(rate*.02));for(const a of channels){let prev=0,y=0;const levels=[];for(let i=0;i<n;i++){const x=a[i];y=.985*(y+x-prev);prev=x;a[i]=y}for(let i=0;i<n;i+=step){let sum=0;for(let j=i;j<Math.min(n,i+step);j++)sum+=a[j]*a[j];levels.push(Math.sqrt(sum/Math.min(step,n-i)))}const sorted=levels.slice().sort((a,b)=>a-b),floor=sorted[Math.floor(sorted.length*.2)]||0;let gain=1;for(let i=0;i<n;i++){const target=Math.max(.15,Math.min(1,(levels[Math.floor(i/step)]-floor*1.1)/(levels[Math.floor(i/step)]+1e-8)));gain+=.003*(target-gain);a[i]*=gain}}const ab=new ArrayBuffer(44+n*k*2),d=new DataView(ab);const str=(o,s)=>[...s].forEach((c,i)=>d.setUint8(o+i,c.charCodeAt(0)));str(0,'RIFF');d.setUint32(4,ab.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,k,true);d.setUint32(24,rate,true);d.setUint32(28,rate*k*2,true);d.setUint16(32,k*2,true);d.setUint16(34,16,true);str(36,'data');d.setUint32(40,n*k*2,true);for(let i=0;i<n;i++)for(let j=0;j<k;j++)d.setInt16(44+(i*k+j)*2,Math.max(-1,Math.min(1,channels[j][i]))*32767,true);self.postMessage(ab,[ab])};\n"],{type:'text/javascript'}));let worker;try{worker=new Worker(noiseWorkerUrl);}finally{URL.revokeObjectURL(noiseWorkerUrl);}try{const channels=Array.from({length:b.numberOfChannels},(_,i)=>b.getChannelData(i).slice());const out=await new Promise((resolve,reject)=>{const timer=setInterval(()=>{if(cancel){clearInterval(timer);reject(Error('Cancelled'))}},100);worker.onmessage=e=>{clearInterval(timer);resolve(e.data)};worker.onerror=e=>{clearInterval(timer);reject(Error(e.message))};worker.postMessage({channels,rate:b.sampleRate},channels.map(c=>c.buffer))});check();const result=new Blob([out],{type:'audio/wav'});window.ssQuickAudioResult?.(result,'cleaned.wav');save(result,'cleaned.wav');say('Noise-reduced WAV saved')}finally{worker.terminate()}}finally{await ctx.close()}});
const blob=(c,type,q)=>new Promise((r,j)=>c.toBlob(b=>b?r(b):j(Error('Export failed')),type,q));$('proPhotoRun').onclick=()=>run(async()=>{const f=$('proPhoto').files[0];if(!f)throw Error('Choose an image');if(f.size>35*1024*1024)throw Error('Choose an image under 35 MB');const u=URL.createObjectURL(f),im=new Image(),canvas=document.createElement('canvas');try{im.src=u;await im.decode();check();const mode=$('proPhotoMode').value;let result; if(mode==='background'){result=await window.ssBackgroundJob(f,im);check();}else if(mode==='upscale'){result=await window.ssUpscaleJob(f,im);check();}else{let w=im.width,h=im.height;const crop=mode==='resize'?window.ssResizeCrop?.():null;if(mode==='resize'){const cw=im.width*(crop?.w||1),ch=im.height*(crop?.h||1);w=Math.max(1,Math.round(Number($('resizeWidth').value)||cw));h=$('quickLockRatio').checked?Math.max(1,Math.round(w*ch/cw)):Math.max(1,Math.round(Number($('quickHeight').value)||ch));}if(w>8192||h>8192||w*h>20000000)throw Error('Output exceeds the 20 MP / 8192 px safety limit. Choose smaller dimensions.');canvas.width=w;canvas.height=h;const c=canvas.getContext('2d');const type=$('quickImageFormat').value;if(type==='image/jpeg'){c.fillStyle='#fff';c.fillRect(0,0,w,h);}c.imageSmoothingQuality='high';if(crop)c.drawImage(im,crop.x*im.width,crop.y*im.height,crop.w*im.width,crop.h*im.height,0,0,w,h);else c.drawImage(im,0,0,w,h);check();say('Encoding image…');result=await blob(canvas,type,Number($('quickImageQuality').value)/100);if(result.type!==type)throw Error('This browser cannot export the selected format. Choose PNG or JPEG.');check();}const ext=result.type.includes('jpeg')?'jpg':result.type.includes('webp')?'webp':'png';window.ssQuickImageResult(result,f,(f.name.replace(/\.[^.]+$/,'')||'image')+'-'+mode+'.'+ext);say('Image ready to download.');}finally{URL.revokeObjectURL(u);canvas.width=canvas.height=1;}});
$('proVideoRun').onclick=()=>run(async()=>{const files=[...$('proVideo').files];if(!files.length)throw Error('Choose videos in order');if(files.reduce((n,f)=>n+f.size,0)>150e6)throw Error('Maximum combined input 150 MB');if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)throw Error('Video merge unavailable in this browser');const v=document.createElement('video');v.playsInline=true;v.muted=false;const c=document.createElement('canvas');c.width=854;c.height=480;const g=c.getContext('2d');const ac=new (window.AudioContext||window.webkitAudioContext)();await ac.resume();const dest=ac.createMediaStreamDestination();const source=ac.createMediaElementSource(v);source.connect(dest);const s=c.captureStream(25);dest.stream.getAudioTracks().forEach(t=>s.addTrack(t));const mime=['video/mp4','video/webm;codecs=vp8,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));let recorder, chunks=[],url;try{recorder=new MediaRecorder(s,mime?{mimeType:mime,videoBitsPerSecond:1800000}:{});recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};const done=new Promise(r=>recorder.onstop=r);for(const [i,f] of files.entries()){check();if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(f);v.src=url;await new Promise((r,j)=>{v.onloadeddata=r;v.onerror=()=>j(Error('Unsupported video'))});await v.play();if(recorder.state==='inactive')recorder.start(1000);else if(recorder.state==='paused')recorder.resume();say(`Merging clip ${i+1}/${files.length} (keep this tab open)`);while(!v.ended){check();g.fillStyle='#000';g.fillRect(0,0,c.width,c.height);const k=Math.min(c.width/v.videoWidth,c.height/v.videoHeight),w=v.videoWidth*k,h=v.videoHeight*k;g.drawImage(v,(c.width-w)/2,(c.height-h)/2,w,h);await new Promise(r=>setTimeout(r,40))}if(i<files.length-1&&recorder.state==='recording')recorder.pause();}recorder.stop();await done;check();save(new Blob(chunks,{type:recorder.mimeType}),'merged.'+(recorder.mimeType.includes('mp4')?'mp4':'webm'));say('Merged video saved')}finally{if(recorder?.state!=='inactive')recorder?.stop();v.pause();v.removeAttribute('src');v.load();if(url)URL.revokeObjectURL(url);s.getTracks().forEach(t=>t.stop());await ac.close()}});
$('proCodec').textContent=window.VideoEncoder&&window.VideoDecoder?'WebCodecs detected; existing compatible encoder remains active.':'Standard browser encoder active.';})();

;
(()=>{const $=id=>document.getElementById(id);const work=$('premium-work');document.querySelectorAll('[data-panel]').forEach(b=>b.addEventListener('click',()=>{if(!$('proCancel').disabled)return;document.querySelectorAll('[data-panel]').forEach(x=>x.setAttribute('aria-expanded',String(x===b)));document.querySelectorAll('.premium-panel').forEach(x=>x.hidden=x.id!=='panel-'+b.dataset.panel);work.hidden=false;$('premium-title').textContent=b.textContent.trim();$('proStatus').textContent='';if(b.dataset.mode&&b.dataset.panel==='image')$('proPhotoMode').value=b.dataset.mode; $('resizeWidthLabel').hidden=$('proPhotoMode').value!=='resize';if(b.dataset.panel==='merge'){$('quickMerge').hidden=b.dataset.mode==='split';$('quickSplit').hidden=b.dataset.mode!=='split';$('quickMinutes').hidden=b.dataset.mode!=='split';}work.scrollIntoView({block:'nearest'});}));$('premium-close').onclick=()=>{if(!$('proCancel').disabled)return;work.hidden=true;document.querySelectorAll('[data-panel]').forEach(x=>x.setAttribute('aria-expanded','false'));};$('premium-video').onclick=()=>{window.__ssVideoLaunch='shrink';$('videoOnlyInput').click()};document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{const k=b.dataset.nav;if(k==='home'){$('resetHomeBtn').click();window.scrollTo(0,0);return;}if(k==='audio')$('openAudioCompressBtn').click();if(k==='video')$('premium-video').click();if(k==='photo')$('openAIPhotoBtn').click();if(k==='more'){if(document.querySelector('.container.workspace-active')||$('extra-tools').classList.contains('hidden'))$('resetHomeBtn').click();$('extra-tools').scrollIntoView({block:'start'});}});})();
;
(()=>{const mode=document.getElementById('proPhotoMode');mode.addEventListener('change',()=>document.getElementById('resizeWidthLabel').hidden=mode.value!=='resize');const mark=k=>document.querySelectorAll('[data-nav]').forEach(b=>{if(b.dataset.nav===k)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current')});mark('home');document.querySelectorAll('[data-nav]').forEach(b=>b.addEventListener('click',()=>mark(b.dataset.nav)));document.getElementById('resetHomeBtn').addEventListener('click',()=>mark('home'));})();
;
(()=>{const $=id=>document.getElementById(id),d=$('ultimateLab'),f=$('ulFile'),c=$('ulControls'),p=$('ulPreview'),st=$('ulStatus'),dl=$('ulDownload');let mode,url,out,media,abort=false,busy=false;const say=t=>st.textContent=t;const fields={photo:[['rotate','Rotation','select','0,90,180,270'],['crop','Crop ratio','select','Original,Free,1:1,4:5,16:9,9:16'],['flip','Flip','select','None,Horizontal,Vertical'],['width','Output scale (%)','range',100],['smooth','Softening','range',0],['brightness','Brightness (%)','range',100],['contrast','Contrast (%)','range',100],['saturation','Saturation (%)','range',100],['warmth','Warmth','range',0],['text','Watermark text','text',''],['format','Format','select','PNG,JPEG,WebP']],audio:[['gain','Volume (%)','range',100],['bass','Bass (dB)','range',0],['mid','Mid (dB)','range',0],['treble','Treble (dB)','range',0],['normalize','Normalize peak','select','No,Yes']],video:[['start','Start point','range',0],['end','End point','range',0],['speed','Playback speed','range',1],['rotate','Rotation','select','0,90,180,270'],['crop','Aspect ratio','select','Original,1:1,4:5,16:9,9:16'],['width','Maximum width','select','854,640,1280,1920'],['flip','Mirror / flip','select','None,Horizontal,Vertical'],['fps','Frame rate','select','25,15,24,30'],['brightness','Brightness','range',100],['contrast','Contrast','range',100],['saturation','Saturation','range',100],['mute','Mute audio','select','No,Yes'],['volume','Volume','range',100],['text','Watermark','text','']]};function clear(){$('ssLabResult')?.remove();stopVideoPreview();$('ssEditorSummary').hidden=true;photoLoaded=false;photoDrag=null;if(photoFrame){cancelAnimationFrame(photoFrame);photoFrame=0;}c.oninput=c.onchange=null;if(media?.pause)media.pause();p.replaceChildren();media=null;if(url)URL.revokeObjectURL(url);if(out)URL.revokeObjectURL(out);url=out=null;dl.hidden=true}function open(m){if(busy)return;clear();mode=m;d.dataset.editor=m;f.value='';$('ssEditorHelp').hidden=m==='photo';$('ssEditorHelp').innerHTML=m==='video'?'<strong>Make a clip your way</strong><p>Trim, reframe, adjust color, add a watermark and export a new video. Preview first; export records in real time (up to 5 minutes of source).</p><div class="ss-pills"><span>Local processing</span><span>Portrait & landscape</span><span>Live frame preview</span></div>':'<strong>Fine-tune your sound</strong><p>Adjust bass, mid, treble and volume. Export a fresh WAV. Up to 10 minutes per job.</p><div class="ss-pills"><span>3-band EQ</span><span>Peak normalization</span><span>Local WAV</span></div>'; f.accept=(m==='photo'?'image':m)+'/*';$('ulTitle').textContent={photo:'Photo editor',audio:'Audio mastering',video:'Video editor'}[m];$('ulDesc').textContent=m==='video'?'Local export in real time. Keep this tab open. Format depends on browser.':m==='photo'?'Local crop, rotation, softening and watermark.':'Local equalizer, volume and peak normalization. WAV export.';c.replaceChildren();for(const [id,name,type,value] of fields[m]){const l=document.createElement('label');l.textContent=name;const e=document.createElement(type==='select'?'select':'input');e.id='ul-'+id;if(type==='select')for(const v of value.split(','))e.add(new Option(v,v));else{e.type=type;if(type==='range'){e.min=['gain','brightness','contrast','saturation'].includes(id)?0:-24;e.max=id==='gain'?400:['brightness','contrast','saturation'].includes(id)?200:24;const o=document.createElement('output');o.textContent=value;e.addEventListener('input',()=>o.textContent=e.value);l.append(o)}e.value=value;if(m==='video'&&type==='range'){e.min=0;e.max=200;e.step=1;if(id==='start'||id==='end'){e.max=0;e.step=.1;}if(id==='speed'){e.min=.5;e.max=2;e.step=.25;}if(id==='volume')e.max=100;e.value=value;}if(m==='photo'&&type==='range'){if(id==='width'){e.min=10;e.max=100;e.step=5;}if(id==='smooth'){e.min=0;e.max=8;e.step=0.5;}if(id==='warmth'){e.min=-60;e.max=60;}e.value=value;}}l.append(e);c.append(l)}say('Choose a file to begin.');d.dataset.awaiting=String(m!=='photo');$('ulRun').disabled=m!=='photo';d.hidden=false;}const val=k=>$('ul-'+k).value,num=k=>Number(val(k));f.onchange=()=>{clear();d.dataset.awaiting=String(mode!=='photo'&&!f.files[0]);$('ulRun').disabled=mode!=='photo'&&!f.files[0];if(!f.files[0]){say('Choose a file to begin.');return;}url=URL.createObjectURL(f.files[0]);media=document.createElement(mode==='photo'?'img':mode);if(mode!=='photo'){media.controls=true;media.playsInline=true}media.src=url;say('Ready to edit');if(mode==='photo'){photoSetup()}else if(mode==='video'){videoSetup()}else{p.append(media);c.oninput=()=>{const summary=$('ssEditorSummary');summary.hidden=false;summary.querySelector('.ss-summary-text').textContent=`WAV output · volume ${val('gain')}% · bass ${val('bass')} dB · mid ${val('mid')} dB · treble ${val('treble')} dB · normalization ${val('normalize')}`;};c.oninput()}};function save(b,n){if(abort)throw Error('Cancelled');if(out)URL.revokeObjectURL(out);out=URL.createObjectURL(b);dl.href=out;dl.download=n;dl.hidden=false;if(mode==='audio'||mode==='video'){const old=$('ssLabResult');old?.remove();const result=document.createElement('section');result.id='ssLabResult';result.className='ss-editor-summary';const label=document.createElement('strong');label.textContent='Exported result · '+(b.size/1048576).toFixed(2)+' MB';const player=document.createElement(mode);player.controls=true;player.preload='metadata';player.playsInline=true;player.src=out;result.append(label,player);dl.before(result);}say('Export ready · '+(b.size/1048576).toFixed(2)+' MB')}let videoFrame=0,videoPreview=null,videoClip=false;
function stopVideoPreview(){if(videoFrame)cancelAnimationFrame(videoFrame);videoFrame=0;videoPreview=null;videoClip=false;}
const ssTime=t=>{t=Math.max(0,Number(t)||0);return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')+'.'+Math.floor(t%1*10)};
function updateVideoUI(seek=false){if(mode!=='video'||!media||!Number.isFinite(media.duration)||!media.duration)return;const start=$('ul-start'),end=$('ul-end'),duration=media.duration;let a=Number(start.value),b=Number(end.value);if(b<=a){if(seek==='end')start.value=Math.max(0,b-.1);else end.value=Math.min(duration,a+.1);a=Number(start.value);b=Number(end.value)}const rate=num('speed');for(const id of ['start','end','speed','brightness','contrast','saturation','volume']){const el=$('ul-'+id),o=el.parentElement.querySelector('output');if(o)o.textContent=['start','end'].includes(id)?ssTime(el.value):id==='speed'?Number(el.value).toFixed(2)+'×':el.value+'%';}const summary=$('ssEditorSummary');summary.hidden=false;const dims=videoDimensions(media);summary.querySelector('.ss-summary-text').textContent=`Selection ${ssTime(a)} – ${ssTime(b)} · output ~${ssTime((b-a)/rate)} · ${dims[0]} × ${dims[1]} · ${val('fps')} fps · ${val('mute')==='Yes'?'Muted':val('volume')+'% volume'}`;summary.querySelector('.ss-time-band i').style.cssText=`left:${100*a/duration}%;width:${100*(b-a)/duration}%`;media.playbackRate=rate;media.muted=val('mute')==='Yes';media.volume=Math.min(1,num('volume')/100);if(seek==='start'||seek==='end'){media.pause();media.currentTime=seek==='start'?a:Math.min(b,duration-.001)}renderEditedFrame();}
function renderEditedFrame(){if(!videoPreview||!media||media.readyState<2||d.hidden)return;const [w,h]=videoDimensions(media),scale=Math.min(1,560/Math.max(w,h)),cw=Math.max(2,Math.round(w*scale)),ch=Math.max(2,Math.round(h*scale));if(videoPreview.width!==cw||videoPreview.height!==ch){videoPreview.width=cw;videoPreview.height=ch;}draw(videoPreview.getContext('2d'),media,cw,ch);}
function videoSetup(){const v=media;$('ulRun').disabled=true;const box=document.createElement('div');box.innerHTML='<span class="ss-preview-label">Original · playback</span>';box.append(v);p.replaceChildren(box);const edited=document.createElement('div');edited.className='ss-processed-preview';edited.innerHTML='<span class="ss-preview-label">Edited · live frame</span><canvas id="ssVideoCanvas" aria-label="Edited video preview"></canvas>';p.append(edited);videoPreview=edited.querySelector('canvas');p.dataset.showEdited='false';const setup=()=>{if(media!==v||!Number.isFinite(v.duration)||!v.duration)return;const a=$('ul-start'),b=$('ul-end');for(const e of [a,b]){e.max=v.duration;e.step="any";}a.max=Math.max(0,v.duration-.1);b.min=Math.min(.1,v.duration);a.value=0;b.value=v.duration;updateVideoUI();$('ulRun').disabled=false;say('Ready to edit · '+ssTime(v.duration));};v.addEventListener('loadedmetadata',setup);if(v.readyState>=1)setup();v.addEventListener('loadeddata',renderEditedFrame);v.addEventListener('seeked',renderEditedFrame);v.addEventListener('play',()=>{let last=0;const tick=t=>{if(media!==v||v.paused||v.ended||d.hidden){videoFrame=0;return}if(videoClip&&v.currentTime>=num('end')){v.pause();videoClip=false;videoFrame=0;return}if(t-last>=80){last=t;if(!matchMedia('(max-width:779px)').matches||p.dataset.showEdited==='true')renderEditedFrame()}videoFrame=requestAnimationFrame(tick)};if(!videoFrame)videoFrame=requestAnimationFrame(tick)});v.addEventListener('pause',()=>{if(videoFrame)cancelAnimationFrame(videoFrame);videoFrame=0;renderEditedFrame()});v.addEventListener('error',()=>say('Unable to read this video. Try a supported MP4 or WebM.'));c.oninput=e=>updateVideoUI(e.target.id==='ul-start'?'start':e.target.id==='ul-end'?'end':false);c.onchange=c.oninput;}
function videoDimensions(src){const sw=src.videoWidth,sh=src.videoHeight;if(!sw||!sh)return [2,2];const rw=num('rotate')%180?sh:sw,rh=num('rotate')%180?sw:sh;let ratio=rw/rh;if(val('crop')!=='Original'){const [a,b]=val('crop').split(':').map(Number);ratio=a/b;}const maxW=Math.min(rw,rh*ratio,num('width')||854,4096),maxH=Math.min(maxW/ratio,4096),w=Math.max(2,Math.floor(Math.min(maxW,maxH*ratio)/2)*2),h=Math.max(2,Math.floor(w/ratio/2)*2);return [w,h];}
function draw(g,src,w,h){const a=num('rotate')*Math.PI/180,sw=src.videoWidth||src.naturalWidth,sh=src.videoHeight||src.naturalHeight;const rw=num('rotate')%180?sh:sw,rh=num('rotate')%180?sw:sh;const scale=Math.max(w/rw,h/rh);g.save();g.translate(w/2,h/2);g.rotate(a);g.scale(val('flip')==='Horizontal'?-1:1,val('flip')==='Vertical'?-1:1);g.filter=`brightness(${num('brightness')}%) contrast(${num('contrast')}%) saturate(${num('saturation')}%)`;g.drawImage(src,-sw*scale/2,-sh*scale/2,sw*scale,sh*scale);g.restore();if(val('text')){g.save();g.filter='none';g.font='bold '+Math.max(14,w*.035)+'px sans-serif';g.fillStyle='white';g.shadowColor='black';g.shadowBlur=4;g.fillText(val('text'),12,h-15,w-24);g.restore()}}function canvas(src){const cv=document.createElement('canvas');[cv.width,cv.height]=videoDimensions(src);return cv}// Photo editor: bounded live canvas and matching full-resolution export.
let photoRect={x:0,y:0,w:1,h:1},photoFrame=0,photoView='edit',photoDrag=null,photoLoaded=false;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const fullRect=()=>({x:0,y:0,w:1,h:1});
function oriented(){const turn=num('rotate')%180!==0;return [turn?media.naturalHeight:media.naturalWidth,turn?media.naturalWidth:media.naturalHeight]}
function cropPreset(){if(!media?.naturalWidth)return;const [w,h]=oriented(),v=val('crop');photoRect=fullRect();if(!['Original','Free'].includes(v)){const [a,b]=v.split(':').map(Number),ratio=a/b;if(w/h>ratio){photoRect.w=ratio*h/w;photoRect.x=(1-photoRect.w)/2}else{photoRect.h=w/ratio/h;photoRect.y=(1-photoRect.h)/2}}}
function photoSize(rect=photoRect){const [w,h]=oriented();const cw=w*rect.w,ch=h*rect.h;const scale=Math.min(num('width')/100,4096/Math.max(cw,ch),Math.sqrt(16000000/(cw*ch)));return [Math.max(1,Math.round(cw*scale)),Math.max(1,Math.round(ch*scale))]}
function photoDraw(cv,rect,w,h,original=false){cv.width=w;cv.height=h;const g=cv.getContext('2d',{willReadFrequently:true});const [sw,sh]=oriented();g.imageSmoothingQuality='high';g.save();g.scale(w/(sw*rect.w),h/(sh*rect.h));g.translate(-rect.x*sw,-rect.y*sh);g.translate(sw/2,sh/2);g.rotate(num('rotate')*Math.PI/180);g.scale(val('flip')==='Horizontal'?-1:1,val('flip')==='Vertical'?-1:1);g.drawImage(media,-media.naturalWidth/2,-media.naturalHeight/2);g.restore();if(original)return;
const bright=num('brightness')/100,con=num('contrast')/100,sat=num('saturation')/100,warm=num('warmth'),soft=num('smooth');if(bright!==1||con!==1||sat!==1||warm){const pixels=g.getImageData(0,0,w,h),a=pixels.data;for(let i=0;i<a.length;i+=4){const r=a[i],gg=a[i+1],b=a[i+2],l=.2126*r+.7152*gg+.0722*b;a[i]=((l+(r-l)*sat)*bright-128)*con+128+warm*.65;a[i+1]=((l+(gg-l)*sat)*bright-128)*con+128;a[i+2]=((l+(b-l)*sat)*bright-128)*con+128-warm*.65}g.putImageData(pixels,0,0)}
if(soft>0){const small=document.createElement('canvas'),factor=1+soft*0.45*Math.max(w,h)/700;small.width=Math.max(1,Math.round(w/factor));small.height=Math.max(1,Math.round(h/factor));const sg=small.getContext('2d');sg.imageSmoothingQuality='high';sg.drawImage(cv,0,0,small.width,small.height);g.clearRect(0,0,w,h);g.drawImage(small,0,0,w,h);small.width=small.height=1}
if(val('text')){g.font='bold '+Math.max(12,w*.035)+'px sans-serif';g.fillStyle='white';g.shadowColor='black';g.shadowBlur=4;g.textBaseline='bottom';g.fillText(val('text'),w*.03,h*.96,w*.94)} }
function photoSchedule(){if(photoFrame)return;photoFrame=requestAnimationFrame(()=>{photoFrame=0;photoRender()})}
function photoRender(){if(mode!=='photo'||!photoLoaded||!media?.naturalWidth||d.hidden)return;const cv=$('ssPhotoCanvas'),overlay=$('ssCropBox');if(!cv||!overlay)return;const cropMode=$('labToolTabs')?.querySelector('[data-lab-tab="1"]')?.getAttribute('aria-pressed')==='true';const full=cropMode&&photoView==='edit';const rect=full?fullRect():photoRect;const [sw,sh]=oriented();const scale=full?Math.min(1,700/Math.max(sw,sh)):Math.min(1,700/Math.max(sw*rect.w,sh*rect.h),photoSize(rect)[0]/(sw*rect.w));photoDraw(cv,rect,Math.max(1,Math.round(sw*rect.w*scale)),Math.max(1,Math.round(sh*rect.h*scale)),photoView==='original');overlay.hidden=!full;Object.assign(overlay.style,{left:photoRect.x*100+'%',top:photoRect.y*100+'%',width:photoRect.w*100+'%',height:photoRect.h*100+'%'});const [w,h]=photoSize();$('ssPhotoDims').textContent=`Output ${w} × ${h} px · ${num('width')}% scale`;const o=$('ul-width')?.parentElement.querySelector('output');if(o)o.textContent=num('width')+'%';}
function photoInvalidate(){if(out){URL.revokeObjectURL(out);out=null;dl.hidden=true;dl.removeAttribute('href')}photoSchedule()}
function photoSetup(){photoLoaded=false;photoRect=fullRect();photoView='edit';p.innerHTML=`<div class="ss-live-photo" id="ssLivePhoto" hidden><div class="ss-photo-stage"><div class="ss-photo-surface"><canvas id="ssPhotoCanvas" aria-label="Live photo preview"></canvas><div id="ssCropBox" hidden aria-label="Drag crop selection"><span class="ss-crop-grid"></span><button type="button" data-handle="nw" aria-label="Top left crop handle"></button><button type="button" data-handle="ne" aria-label="Top right crop handle"></button><button type="button" data-handle="sw" aria-label="Bottom left crop handle"></button><button type="button" data-handle="se" aria-label="Bottom right crop handle"></button></div></div></div><div class="ss-photo-actions"><button type="button" id="ssPhotoBefore" class="btn-secondary">Before</button><button type="button" id="ssPhotoAfter" class="btn-secondary" aria-pressed="true">Edit / crop</button><button type="button" id="ssPhotoResult" class="btn-secondary">Preview result</button><button type="button" id="ssPhotoReset" class="btn-secondary">Reset edits</button></div><p id="ssPhotoDims" class="lab-caption" role="status"></p></div>`;
const overlay=$('ssCropBox');overlay.addEventListener('pointerdown',e=>{if(busy||e.button!==0)return;e.preventDefault();const box=$('ssPhotoCanvas').getBoundingClientRect();photoDrag={x:e.clientX,y:e.clientY,rect:{...photoRect},box,handle:e.target.dataset.handle||'move',id:e.pointerId};overlay.setPointerCapture(e.pointerId)});
overlay.addEventListener('pointermove',e=>{if(!photoDrag||photoDrag.id!==e.pointerId)return;const {x,y,rect:r,box,handle:h}=photoDrag,dx=(e.clientX-x)/box.width,dy=(e.clientY-y)/box.height;if(h==='move'){photoRect={...r,x:clamp(r.x+dx,0,1-r.w),y:clamp(r.y+dy,0,1-r.h)}}else{let l=r.x,t=r.y,rr=r.x+r.w,b=r.y+r.h;if(h.includes('w'))l=clamp(l+dx,0,rr-.06);else rr=clamp(rr+dx,l+.06,1);if(h.includes('n'))t=clamp(t+dy,0,b-.06);else b=clamp(b+dy,t+.06,1);photoRect={x:l,y:t,w:rr-l,h:b-t};$('ul-crop').value='Free'}photoInvalidate()});for(const event of ['pointerup','pointercancel','lostpointercapture'])overlay.addEventListener(event,()=>photoDrag=null);
const view=v=>{photoView=v;$('ssPhotoBefore').setAttribute('aria-pressed',String(v==='original'));$('ssPhotoAfter').setAttribute('aria-pressed',String(v==='edit'));$('ssPhotoResult').setAttribute('aria-pressed',String(v==='result'));photoSchedule()};$('ssPhotoBefore').onclick=()=>view('original');$('ssPhotoAfter').onclick=()=>view('edit');$('ssPhotoResult').onclick=()=>view('result');$('ssPhotoReset').onclick=()=>{if(busy)return;for(const [id,,type,value] of fields.photo){const el=$('ul-'+id);el.value=type==='select'?value.split(',')[0]:value;const o=el.parentElement.querySelector('output');if(o)o.textContent=el.value}photoRect=fullRect();view('edit');photoInvalidate();say('Adjustments reset')};
media.onload=()=>{if(mode!=='photo'||!media?.naturalWidth)return;photoLoaded=true;$('ssLivePhoto').hidden=false;cropPreset();photoRender()};media.onerror=()=>{photoLoaded=false;say('Unable to read this image. Try JPG, PNG or WebP.')};if(media.complete&&media.naturalWidth)media.onload();c.oninput=e=>{if(!photoLoaded)return;if(['ul-crop','ul-rotate'].includes(e.target.id)){cropPreset();view('edit')}else if(photoView==='original')view('edit');photoInvalidate()};c.onchange=c.oninput;}
async function photo(){await media.decode();if(!photoLoaded)throw Error('Image not ready');const [w,h]=photoSize(),cv=document.createElement('canvas');try{photoDraw(cv,photoRect,w,h);const type='image/'+val('format').toLowerCase();const b=await new Promise(r=>cv.toBlob(r,type,.92));if(!b||b.type!==type)throw Error('Format unavailable. Try PNG.');save(b,'edited.'+(type==='image/jpeg'?'jpg':type.split('/')[1]));}finally{cv.width=cv.height=1}}async function audio(){const AC=window.AudioContext||window.webkitAudioContext;const ac=new AC();try{const b=await ac.decodeAudioData(await f.files[0].arrayBuffer());if(b.duration>600)throw Error('Maximum 10 minutes for mastering');const oc=new OfflineAudioContext(b.numberOfChannels,b.length,b.sampleRate),src=oc.createBufferSource();src.buffer=b;let last=src;for(const [type,freq,k] of [['lowshelf',180,'bass'],['peaking',1000,'mid'],['highshelf',4500,'treble']]){const q=oc.createBiquadFilter();q.type=type;q.frequency.value=freq;q.gain.value=Math.max(-24,Math.min(24,num(k)));last.connect(q);last=q}const gain=oc.createGain();gain.gain.value=Math.max(0,Math.min(4,num('gain')/100));last.connect(gain).connect(oc.destination);src.start();const r=await oc.startRendering();if(abort)throw Error('Cancelled');const n=r.length,k=r.numberOfChannels,arr=Array.from({length:k},(_,i)=>r.getChannelData(i));let peak=0;if(val('normalize')==='Yes')for(const a of arr)for(const x of a)peak=Math.max(peak,Math.abs(x));const scale=peak?0.98/peak:1,ab=new ArrayBuffer(44+n*k*2),v=new DataView(ab);for(const [o,t] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])for(let i=0;i<t.length;i++)v.setUint8(o+i,t.charCodeAt(i));v.setUint32(4,ab.byteLength-8,true);v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,k,true);v.setUint32(24,r.sampleRate,true);v.setUint32(28,r.sampleRate*k*2,true);v.setUint16(32,k*2,true);v.setUint16(34,16,true);v.setUint32(40,n*k*2,true);for(let i=0;i<n;i++){for(let j=0;j<k;j++)v.setInt16(44+(i*k+j)*2,Math.max(-1,Math.min(1,arr[j][i]*scale))*32767,true);if(i%262144===0){await new Promise(r=>setTimeout(r,0));if(abort)throw Error('Cancelled')}}save(new Blob([ab],{type:'audio/wav'}),'mastered.wav')}finally{await ac.close()}}async function video(){if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)throw Error('Video export not supported here');const v=document.createElement('video');v.playsInline=true;await new Promise((r,j)=>{v.onloadeddata=r;v.onerror=()=>j(Error('Unsupported video'));v.src=url;});const cv=canvas(v),g=cv.getContext('2d'),stream=cv.captureStream(num('fps')),ac=new (window.AudioContext||window.webkitAudioContext)();let rec;try{await ac.resume();const dest=ac.createMediaStreamDestination();const source=ac.createMediaElementSource(v),gain=ac.createGain();gain.gain.value=num('volume')/100;source.connect(gain).connect(dest);if(val('mute')==='No')dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t));const start=Math.max(0,num('start')),end=Math.min(v.duration,num('end')||v.duration);if(start>=end||end-start>300)throw Error('Choose a valid segment up to 5 minutes');if(Math.abs(v.currentTime-start)>.001){await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Video seek timed out')),10000);v.addEventListener('seeked',()=>{clearTimeout(timer);resolve()},{once:true});v.currentTime=start;});}v.playbackRate=num('speed');draw(g,v,cv.width,cv.height);const mime=['video/mp4','video/webm;codecs=vp8,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));rec=new MediaRecorder(stream,mime?{mimeType:mime}:{});const chunks=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};const done=new Promise(r=>rec.onstop=r);await v.play();rec.start(500);while(!v.ended&&v.currentTime<end&&!abort){draw(g,v,cv.width,cv.height);say('Exporting '+Math.round((v.currentTime-start)/(end-start)*100)+'%');await new Promise(r=>setTimeout(r,Math.max(16,Math.round(1000/num('fps')))))}rec.stop();await done;if(abort)throw Error('Cancelled');save(new Blob(chunks,{type:rec.mimeType}),'edited.'+(rec.mimeType.includes('mp4')?'mp4':'webm'))}finally{if(rec&&rec.state!=='inactive')rec.stop();v.pause();stream.getTracks().forEach(t=>t.stop());await ac.close()}}$('ulRun').onclick=async()=>{if(busy||!media)return;busy=true;abort=false;$('ssLabResult')?.remove();f.disabled=$('ulRun').disabled=true;if(media?.pause)media.pause();c.querySelectorAll('input,select').forEach(e=>e.disabled=true);$('ssEditorSummary').querySelectorAll('button').forEach(e=>e.disabled=true);$('ulCancel').disabled=false;dl.hidden=true;try{say('Processing…');await ({photo,audio,video}[mode])()}catch(e){say(e.message)}finally{busy=false;f.disabled=$('ulRun').disabled=false;c.querySelectorAll('input,select').forEach(e=>e.disabled=false);$('ssEditorSummary').querySelectorAll('button').forEach(e=>e.disabled=false);$('ulCancel').disabled=true}};$('ulCancel').onclick=()=>{abort=true;say('Cancelling…')};$('ulClose').onclick=()=>{if(busy){abort=true;return}d.hidden=true;clear()};d.addEventListener('cancel',e=>{if(busy){e.preventDefault();abort=true}});d.addEventListener('close',clear);$('ssPreviewClip').onclick=()=>{if(mode!=='video'||!media)return;media.currentTime=num('start');videoClip=true;media.play().catch(e=>say(e.message));};$('ssToggleEdited').onclick=()=>{p.dataset.showEdited=String(p.dataset.showEdited!=='true');renderEditedFrame();};$('ssResetVideo').onclick=()=>{if(mode!=='video'||!media)return;for(const [id,,type,value] of fields.video){const el=$('ul-'+id);el.value=id==='end'?media.duration:type==='select'?value.split(',')[0]:value;}updateVideoUI('start');};window.ssPhotoRefresh=photoSchedule;window.ssOpenEditor=(m,file)=>{const target=m==='photo'?$('aiPhotoStudio'):$('workspaceGrid');target.append(d);open(m);if(file){const dt=new DataTransfer();dt.items.add(file);f.files=dt.files;f.onchange()}}; })();
;

(()=>{const $=id=>document.getElementById(id); const routes={bentoAudioCompressCard:'audio',bentoAudioCard:'cutter','premium-video-card':'video',bentoVideoCard:'gif',bentoVideoExtractCard:'extract',bentoAIPhotoCard:'photo'};
document.body.dataset.route='home';
function select(r){window.ssRoute(r);}
document.addEventListener('click',e=>{const b=e.target.closest('[data-nav]');const card=e.target.closest('.bento-card');const back=e.target.closest('#backHomeBtn,#resetHomeBtn,#aiPhotoBackBtn');if(!b&&!card&&!back)return;const r=back?'home':b?b.dataset.nav:routes[card.id];if(!r)return;e.preventDefault();e.stopImmediatePropagation();if(r==='more'){if(window.ssRoute('home',false))$('extra-tools').scrollIntoView({block:'start'});}else select(r);},true);
$('routeChoose').onclick=()=>(['audio','cutter','quickaudio'].includes(document.body.dataset.route)?$('audioOnlyInput'):$('videoOnlyInput')).click();
$('clearWorkspaceBtn').addEventListener('click',e=>{e.stopImmediatePropagation();window.ssRoute(document.body.dataset.route,true,true)},true);
$('addMoreFilesBtn').addEventListener('click',e=>{if(!$('cancelProcessBtn').classList.contains('hidden')||!$('ulCancel').disabled){e.preventDefault();e.stopImmediatePropagation();}},true);
const tabs=$('routeTabs'), lab=$('ultimateLab');
const audioPanel=$('audioControlsPanel'),videoPanel=$('videoControlsPanel');
let activeLab=false;
function closeLab(){if(!$('ulCancel').disabled)return; $('ulClose').click();activeLab=false;document.body.classList.remove('ss-lab-mode','ss-mastering');document.querySelectorAll('.route-tab').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===0)));}
function openLab(r,standalone=false){if(!$('ulCancel').disabled||!$('cancelProcessBtn').classList.contains('hidden'))return;window.ssOpenEditor(r,r==='photo'?window.ssPhotoFile?.():window.ssCurrentFile?.());activeLab=true;document.body.classList.add('ss-lab-mode');document.body.classList.toggle('ss-mastering',standalone);$('ulClose').textContent=standalone?'← Audio tools':'Close';if(r!=='photo'){requestAnimationFrame(()=>{if(!lab.hidden){window.scrollTo({top:0,behavior:'instant'});requestAnimationFrame(()=>lab.querySelector('.ulUpload').scrollIntoView({block:'nearest',behavior:'instant'}));}});}}
window.ssImageLab=()=>openLab('photo');window.ssOpenMastering=()=>openLab('audio',true);
function renderTabs(){const r=document.body.dataset.route;const target=r==='photo'?$('aiPhotoStudio').querySelector('.card'): $('routeIntro').parentElement;const show=r==='photo'; if(!show){tabs.hidden=true;tabs.replaceChildren();return;} if(tabs.parentElement!==target){if(r==='photo')target.insertBefore(tabs,target.querySelector('.ai-photo-layout'));else target.insertBefore(tabs,$('routeUpload'));}tabs.hidden=false;tabs.replaceChildren();const names={audio:['Compress','Mastering'],photo:['AI styles & filters','Crop & edit']}[r];names.forEach((n,i)=>{const b=document.createElement('button');b.className='route-tab';b.type='button';b.textContent=n;b.setAttribute('aria-pressed',String(i===0));b.onclick=()=>{if(!$('ulCancel').disabled||!$('cancelProcessBtn').classList.contains('hidden'))return;if(!i){closeLab();return;}openLab(r);tabs.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));};tabs.append(b)});}
new MutationObserver(()=>{closeLab();renderTabs();}).observe(document.body,{attributes:true,attributeFilter:['data-route']});
$('ulClose').addEventListener('click',()=>{if($('ulCancel').disabled){activeLab=false;document.body.classList.remove('ss-lab-mode','ss-mastering');tabs.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===0)));}});
// use explicit quality selector only for cutter, not compressor preset cards
const quality=document.createElement('label');quality.className='cutter-quality';quality.innerHTML='MP3 export quality <select class="select-box"><option value="128">128 kbps · Standard</option><option value="192">192 kbps · High</option><option value="320">320 kbps · Maximum</option></select>';audioPanel.append(quality);quality.querySelector('select').onchange=e=>{document.querySelector('[data-audio-mode="custom"]').click();$('audioCustomKbps').value=e.target.value;$('audioCustomKbps').dispatchEvent(new Event('input'));};
// quick tools remain one scoped workspace; file picker styling matches studios
$('installAppBtn').setAttribute('aria-label','Install SonicShrink Pro');
})();

;

(()=>{'use strict';const $=id=>document.getElementById(id),q=(sel,root=document)=>root.querySelector(sel),qa=(sel,root=document)=>[...root.querySelectorAll(sel)];
const paths={audio:'<path d="M4 10v4m4-8v12m4-15v18m4-14v10m4-7v4"/>',cutter:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8 16m6-2 6 6M8 8l4 4"/>',video:'<rect x="3" y="5" width="13" height="14" rx="3"/><path d="m16 10 5-3v10l-5-3"/>',gif:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M3 15h18M8 4v5m8-5v5M8 15v5m8-5v5"/>',extract:'<path d="M9 18V5l11-2v13M9 9l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="16" rx="3" ry="2"/>',photo:'<rect x="3" y="6" width="18" height="15" rx="4"/><circle cx="12" cy="13.5" r="3.5"/><path d="M8 6l1.5-3h5L16 6M20 2v4m-2-2h4"/>',background:'<path d="m4 15 9-10 7 6-8 9H8zM9 10l7 6M14 20h7"/>',compress:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M7 7l4 4M17 7l-4 4M7 17l4-4m6 4-4-4"/>',upscale:'<path d="M3 9V3h6M15 3h6v6m0 6v6h-6M9 21H3v-6m7-1 4-4"/>',resize:'<path d="M5 3v16h16M3 5h16v16M9 15l6-6"/>',record:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4m-4 0h8"/>',noise:'<path d="M3 12a9 9 0 0 1 18 0v6h-5v-6h5M3 12h5v6H3z"/>',merge:'<path d="M4 5h4l8 14h4M4 19h4L16 5h4m-3-3 3 3-3 3m0 8 3 3-3 3"/>',help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4.5 1.5L12 13v1m0 3h.01"/>',how:'<path d="M5 4h14v16H5zM8 8h8m-8 4h8m-8 4h5"/>',specs:'<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/>'};
const svg=(name,size=24)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.photo}</svg>`;
const photoIcon=q('#aiPhotoStudio .ai-title-icon');photoIcon.innerHTML=svg('photo',21);q('#bentoAIPhotoCard .bento-icon').innerHTML=svg('photo',22);$('aiPhotoUploadBtn').innerHTML=svg('photo',18)+'<span>Add photo</span>';qa('[data-nav=photo] svg').forEach(el=>el.outerHTML=svg('photo',23));
for(const m of ['background','compress','upscale','resize']){const b=q(`.premium-tool[data-mode=${m}]`);if(b)q('svg',b).outerHTML=svg(m,23);}
const labels={audio:['audio','Add audio files','MP3 · WAV · M4A · supported audio','Choose audio'],cutter:['cutter','Choose a track','Trim music, voice clips or ringtones','Choose track'],video:['video','Add video clips','MP4 · WebM · supported video','Choose video'],gif:['gif','Choose a GIF source','Select a short video clip','Choose clip'],extract:['extract','Choose a video soundtrack','Extract audio as MP3','Choose video'],quickaudio:['audio','Add audio files','Fast compression without advanced controls','Choose audio'],quickvideo:['video','Add video files','Fast compression without advanced controls','Choose video']};
window.ssPolishRoute=r=>{const l=labels[r];if(!l)return;const box=$('routeUpload');box.dataset.kind=r;q('svg',box).outerHTML=svg(l[0],32);q('strong',box).textContent=l[1];q('small',box).textContent=l[2];$('routeChoose').innerHTML=svg(l[0],17)+' '+l[3];$('quickProfile').hidden=!r.startsWith('quick');$('heroTargetChoice').hidden=r!=='quickaudio';$('addMoreFilesBtn').innerHTML=svg(l[0],16)+' Add';};
qa('[data-quick-profile]').forEach(b=>b.addEventListener('click',()=>{const r=document.body.dataset.route;if(!r.startsWith('quick'))return;const v=b.dataset.quickProfile;qa('[data-quick-profile]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));if(r==='quickaudio'){if(v==='target'){q('[data-audio-mode=target]').click();$('monoToggle').checked=false;$('monoToggle').dispatchEvent(new Event('change'));$('quickProfileHint').textContent='Enter the desired size per file. MP3 size is approximate.';return;}q('[data-audio-mode=preset]').click();q(`[data-kbps="${{small:48,balanced:96,clear:128}[v]}"]`).click();$('monoToggle').checked=v==='small';$('monoToggle').dispatchEvent(new Event('change'));$('quickProfileHint').textContent={small:'48 kbps • mono MP3',balanced:'96 kbps • stereo MP3',clear:'128 kbps • stereo MP3'}[v];}else{q('[data-video-mode=shrink]').click();q(`[data-vpreset=${{small:'lite',balanced:'social',clear:'hd'}[v]}]`).click();$('quickProfileHint').textContent={small:'Up to 480p • compact',balanced:'Up to 720p • everyday',clear:'Up to 1080p • more detail'}[v];}}));$('quickAdvanced').onclick=()=>window.ssOpenAdvanced();
// Keep help content available but not sprawling across the home page.
const guide=$('faqSection'),help=document.createElement('div');help.className='polish-help-list';guide.append(help);for(const [id,title,sub,ic] of [['how','How to use','3 simple steps','how'],['specs','Supported formats','Audio, video & photo','specs'],['faq','Frequently asked questions','Privacy & troubleshooting','help']]){const pane=$('htab-'+id),d=document.createElement('details');d.className='polish-help';d.id='help-'+id;d.innerHTML=`<summary>${svg(ic,20)}<span>${title}<br><small>${sub}</small></span><span class="help-chevron">⌄</span></summary>`;pane.classList.remove('hidden');d.append(pane);help.append(d);d.addEventListener('toggle',()=>{if(d.open)qa('.polish-help',help).forEach(x=>{if(x!==d)x.open=false;});});}qa('[data-htab]').forEach(b=>b.addEventListener('click',()=>{qa('[id^=htab-]').forEach(p=>p.classList.remove('hidden'));$('help-'+b.dataset.htab).open=true;}));$('footerFaqBtn').addEventListener('click',e=>{e.stopImmediatePropagation();if(window.ssRoute('home',false)){$('help-faq').open=true;guide.scrollIntoView({block:'start',behavior:'smooth'});}},true);
// Quick tools have a dedicated workspace and no mode selector shared with other image tools.
const work=$('premium-work'),page=document.createElement('section');page.id='quickPage';page.hidden=true;page.innerHTML='<div class="quick-page-head"><button class="quick-back" type="button">← Tools</button><div><small>QUICK TOOLS</small><h2 id="quickPageTitle">Tool</h2></div></div>'; $('extra-tools').after(page);page.append(work);
const names={record:['Voice recorder','Record from your microphone.','record'],noise:['Noise reduction','Reduce steady background noise; export WAV.','noise'],merge:['Merge audio','Combine selected audio clips in order. Mono WAV output.','merge'],split:['Split audio','Divide one audio file into timed WAV parts. ZIP output.','cutter'],video:['Merge video','Join clips in the selected order. Keep this tab open.','video'],background:['Remove background','Remove a background with local erase and restore brushes, or use cloud AI with an signed-in Google account and internet.','background'],upscale:['AI Upscaler','Cloud AI detail enhancement at 2× or 4×. Google sign-in and internet required.','upscale'],compress:['Compress image','Choose a format and quality to reduce file size.','compress'],resize:['Resize image','Set custom dimensions and preserve the aspect ratio if desired.','resize']};
const imagePanel=$('panel-image');const controls=document.createElement('div');controls.id='quickImageControls';controls.innerHTML=`<div class="quick-control-grid"><label class="quick-field" id="quickScaleLabel">Scale<select class="select-box" id="quickScale"><option value="2">2×</option><option value="4">4×</option></select></label><label class="quick-field" id="quickFormatLabel">Output format<select class="select-box" id="quickImageFormat"><option value="image/jpeg">JPEG</option><option value="image/webp">WebP</option><option value="image/png">PNG</option></select></label><label class="quick-field" id="quickQualityLabel">Quality <output id="quickQualityValue">75%</output><input id="quickImageQuality" type="range" min="10" max="100" value="75"></label></div><div class="quick-control-grid" id="quickDimensions"><label class="quick-field" id="quickHeightLabel">Height (px)<input class="input-box" id="quickHeight" type="number" min="1" max="8192" value="1080"></label><label class="quick-field"><span>Aspect ratio</span><span><input id="quickLockRatio" type="checkbox" checked> Keep aspect ratio</span></label></div><div class="quick-file-preview" id="quickPhotoPreview" hidden><figure><img id="quickOriginalImg" alt="Original preview"><figcaption id="quickOriginalMeta">Original</figcaption></figure><figure id="quickResultFigure" hidden><img id="quickResultImg" alt="Output preview"><figcaption id="quickResultMeta">Result</figcaption></figure></div><a id="quickImageDownload" class="quick-download" hidden download>↓ Download image</a>`;imagePanel.insertBefore(controls,$('proPhotoRun'));q('#quickImageControls .quick-control-grid').prepend($('resizeWidthLabel'));$('resizeWidth').max=8192;
let originalUrl=null,resultUrl=null,ratio=1,activeMode='';const size=n=>n>=1048576?(n/1048576).toFixed(2)+' MB':(n/1024).toFixed(1)+' KB';function clearResult(){if(resultUrl)URL.revokeObjectURL(resultUrl);resultUrl=null;$('quickImageDownload').hidden=true;$('quickImageDownload').removeAttribute('href');$('quickResultFigure').hidden=true;$('quickResultImg').removeAttribute('src');}window.ssClearQuickImageResult=clearResult;function clearImage(){clearResult();if(originalUrl)URL.revokeObjectURL(originalUrl);originalUrl=null;$('quickPhotoPreview').hidden=true;$('quickOriginalImg').removeAttribute('src');}
window.ssQuickImageResult=(blob,original,name)=>{clearResult();resultUrl=URL.createObjectURL(blob);$('quickResultImg').src=resultUrl;$('quickResultFigure').hidden=false;$('quickResultMeta').textContent=`Output · ${size(blob.size)}`;$('quickResultImg').onload=()=>{if($('quickResultImg').src===resultUrl)$('quickResultMeta').textContent=`${$('quickResultImg').naturalWidth} × ${$('quickResultImg').naturalHeight} px · ${size(blob.size)}`;};$('quickImageDownload').href=resultUrl;$('quickImageDownload').download=name;$('quickImageDownload').hidden=false;};
$('quickImageQuality').oninput=()=>{$('quickQualityValue').value=$('quickImageQuality').value+'%';clearResult();};$('quickImageFormat').onchange=()=>{$('quickQualityLabel').hidden=$('quickImageFormat').value==='image/png';clearResult();};$('quickLockRatio').onchange=()=>{$('quickHeight').disabled=$('quickLockRatio').checked;if($('quickLockRatio').checked)$('quickHeight').value=Math.max(1,Math.round(Number($('resizeWidth').value)/ratio));clearResult();};$('resizeWidth').addEventListener('input',()=>{if($('quickLockRatio').checked)$('quickHeight').value=Math.max(1,Math.round(Number($('resizeWidth').value)/ratio));clearResult();});$('quickHeight').oninput=clearResult;$('quickScale').onchange=clearResult;
$('proPhoto').addEventListener('change',()=>{clearImage();const f=$('proPhoto').files[0];if(!f)return;originalUrl=URL.createObjectURL(f);const img=$('quickOriginalImg'),url=originalUrl;img.onload=()=>{if(originalUrl!==url)return;ratio=img.naturalWidth/img.naturalHeight;$('resizeWidth').value=img.naturalWidth;$('quickHeight').value=img.naturalHeight;$('quickOriginalMeta').textContent=`${img.naturalWidth} × ${img.naturalHeight} · ${size(f.size)}`;$('quickPhotoPreview').hidden=false;};img.onerror=()=>{$('proStatus').textContent='Cannot preview this image format.';};img.src=url;});
const uploads=[['quickAudioFiles','audio','Choose audio files'],['proAudio','noise','Choose audio'],['proVideo','video','Choose video clips'],['proPhoto','photo','Choose an image']];for(const [id,ic,copy] of uploads){const inp=$(id),l=document.createElement('label');l.className='quick-filebox';l.innerHTML=svg(ic,32)+`<strong>${copy}</strong><small>Tap to browse or drop a file</small>`;inp.before(l);l.append(inp);inp.addEventListener('change',()=>{q('small',l).textContent=inp.files.length===1?inp.files[0].name:inp.files.length?`${inp.files.length} files selected`:'Tap to browse or drop a file';});}
const recHint=document.createElement('p');recHint.className='quick-record-hint';recHint.innerHTML=svg('record',24)+'Microphone access is required. Your recording stays on this device.';$('panel-record').prepend(recHint);
function configureTool(b){delete document.body.dataset.quickImage;const m=b.dataset.panel==='image'?b.dataset.mode:b.dataset.panel==='merge'?(b.dataset.mode==='split'?'split':'merge'):b.dataset.panel;activeMode=m;document.body.dataset.analyticsTool=ssAnalyticsTool(m);trackGA('studio_opened',{tool:ssAnalyticsTool(m)});const n=names[m];$('quickPageTitle').textContent=n[0];$('premium-title').textContent=n[0];let old=q('#quickPage .quick-notice');if(old)old.remove();const note=document.createElement('p');note.className='quick-notice';note.textContent=n[1];work.insertBefore(note,work.children[1]);clearImage();$('quickAudioStatus').textContent='';if(m==='split'||m==='merge')$('quickAudioFiles').multiple=m==='merge';if(b.dataset.panel==='image'){$('proPhotoMode').value=m;$('resizeWidthLabel').hidden=m!=='resize';$('quickDimensions').hidden=m!=='resize';$('quickHeight').disabled=$('quickLockRatio').checked;$('quickScaleLabel').hidden=m!=='upscale';$('quickFormatLabel').hidden=m==='background';$('quickImageFormat').value=m==='compress'?'image/jpeg':'image/png';$('quickImageQuality').value=m==='compress'?75:95;$('quickQualityValue').value=$('quickImageQuality').value+'%';$('quickQualityLabel').hidden=$('quickImageFormat').value==='image/png'||m==='background';$('proPhotoRun').textContent={compress:'Compress image',resize:'Resize image',upscale:'AI upscale',background:'Remove background'}[m];}document.body.dataset.route='tool';page.hidden=false;work.hidden=false;qa('[data-nav]').forEach(x=>x.setAttribute('aria-current',String(x.dataset.nav==='more')));window.scrollTo({top:0,behavior:'instant'});}
qa('.premium-tool').forEach(b=>b.addEventListener('click',()=>{if(!$('proCancel').disabled||$('quickMerge').disabled||$('quickSplit').disabled)return;configureTool(b);}));function closeTool(){if(window.ssRoute('home',false,true)){page.hidden=true;clearImage();$('extra-tools').scrollIntoView({block:'start',behavior:'smooth'});}}q('.quick-back',page).onclick=closeTool;$('premium-close').onclick=closeTool;
window.ssQuickImage=f=>{window.ssKey15?.('compress');if(!window.ssRoute('home',false,true))return;const b=q('.premium-tool[data-mode=compress]');b.click();document.body.dataset.route='tool';document.body.dataset.quickImage='true';$('quickPageTitle').textContent='Quick image compress';$('premium-title').textContent='Quick image compress';$('quickFormatLabel').hidden=true;$('quickImageFormat').value='image/jpeg';$('quickQualityLabel').hidden=false;try{const dt=new DataTransfer();dt.items.add(f);$('proPhoto').files=dt.files;$('proPhoto').dispatchEvent(new Event('change'));}catch(_){$('proStatus').textContent='Please choose the image again.';}};
new MutationObserver(()=>{const r=document.body.dataset.route;if(r!=='tool'){page.hidden=true;clearImage();for(const [id] of uploads){$(id).value='';const small=q('small',$(id).parentElement);if(small)small.textContent='Tap to browse or drop a file';}}if(!r.startsWith('quick'))$('quickProfile').hidden=true;}).observe(document.body,{attributes:true,attributeFilter:['data-route']});
// Selected AI style is always visible, even when custom prompt is used.
qa('.ss-style').forEach(b=>{b.setAttribute('aria-pressed','false');b.addEventListener('click',()=>{qa('.ss-style').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));});});for(const id of ['aiEditResetBtn','aiPhotoClearBtn'])$(id)?.addEventListener('click',()=>qa('.ss-style').forEach(b=>b.setAttribute('aria-pressed','false')));
})();

;

(()=>{'use strict';const $=id=>document.getElementById(id),q=(s,r=document)=>r.querySelector(s),qa=(s,r=document)=>[...r.querySelectorAll(s)];
const paths={audio:'<path d="M4 10v4m4-8v12m4-15v18m4-14v10m4-7v4"/>',cut:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8 16m6-2 6 6M8 8l4 4"/>',video:'<rect x="3" y="5" width="13" height="14" rx="3"/><path d="m16 10 5-3v10l-5-3"/>',gif:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M3 15h18M8 4v5m8-5v5M8 15v5m8-5v5"/>',music:'<path d="M9 18V5l11-2v13M9 9l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="16" rx="3" ry="2"/>',photo:'<rect x="3" y="6" width="18" height="15" rx="4"/><circle cx="12" cy="13.5" r="3.5"/><path d="M8 6l1.5-3h5L16 6M20 2v4m-2-2h4"/>',record:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4m-4 0h8"/>',noise:'<path d="M3 12a9 9 0 0 1 18 0v6h-5v-6h5M3 12h5v6H3z"/>',merge:'<path d="M4 5h4l8 14h4M4 19h4L16 5h4m-3-3 3 3-3 3m0 8 3 3-3 3"/>',crop:'<path d="M5 3v16h16M3 5h16v16"/>',adjust:'<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="8" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="17" r="2" fill="currentColor"/>',text:'<path d="M4 5h16M12 5v14m-4 0h8"/>',expand:'<path d="M3 9V3h6M15 3h6v6m0 6v6h-6M9 21H3v-6"/>',erase:'<path d="m4 15 9-10 7 6-8 9H8zM9 10l7 6M14 20h7"/>',compress:'<path d="M3 3l6 6m-6 0h6V3m12 0-6 6m0-6v6h6M3 21l6-6m-6 0h6v6m12 0-6-6m0 6v-6h6"/>',help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4.5 1.5L12 13v1m0 3h.01"/>'};const svg=(k,n=24)=>`<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[k]||paths.adjust}</svg>`;
const info={image:['Image Studio','Resize, crop, filter or compress on your device.'],audio:['Audio Studio','Compress, trim, master, record, clean or combine your audio.'],video:['Video Studio','Extract MP3, compress videos, make GIFs or combine clips. Choose a dedicated tool.'],photo:['AI Photo Studio','Transform a photo, remove the background or upscale with AI.'],more:['All quick tools','Choose a focused utility for one task. No duplicated mode selectors.']};
const tools={audio:['Audio compressor','Bitrate presets, custom kbps and batch MP3','audio','audio'],cutter:['Music cutter','Precision trim and ringtone export','cut','cutter'],master:['Audio mastering','Equalizer, gain and normalization','adjust','audio','lab'],video:['Video compressor','Resolution and target size','video','video'],gif:['GIF maker','Frame rate, width and animated loops','gif','gif'],extract:['Video to MP3','Extract the soundtrack','music','extract'],photo:['AI styles','Restoration, product shots and creative styles','photo','photo'],photoedit:['Photo editor','Crop, rotate, adjust and export locally','adjust','photo','lab'],record:['Voice recorder','Record microphone audio','record','tool','record'],noise:['Noise reduction','Clean steady background noise','noise','tool','noise'],merge:['Merge audio','Join audio clips in order','merge','tool','merge'],split:['Split audio','Divide a recording into parts','cut','tool','split'],mergevideo:['Merge video','Combine video clips','video','tool','video'],background:['Remove background','Cloud AI cutout + manual erase / restore','erase','tool','background'],upscale:['AI Upscaler','AI-enhanced 2× or 4× output','expand','tool','upscale'],compress:['Compress image','Choose format and quality','compress','tool','compress'],resize:['Resize image','Width, height and aspect ratio','crop','tool','resize']};
tools.pdf=['PDF Studio','Merge, split, protect, repair and OCR documents','text','external'];
tools.filters=['Photo filters','Color grades, light and contrast','adjust','photo'];
tools.erase14=['Magic Eraser','Brush over an object to remove it with AI','erase','photo'];
tools.product14=['AI Product Photography','Catalogue shots and studio lighting','photo','photo'];
const groups={image:['compress','resize','photoedit','filters'],audio:['audio','cutter','noise','master','merge','split','record'],video:['extract','video','gif','mergevideo'],photo:['photo','erase14','product14','background','upscale'],more:['pdf','photo','filters','record','noise','merge','split','mergevideo','background','upscale','compress','resize','photoedit']};
const dir=document.createElement('section');dir.id='studioDirectory';dir.hidden=true;dir.innerHTML='<button type="button" class="btn-secondary directory-back">← Home</button><header class="directory-head"><div class="directory-kicker">SONICSHRINK / WORKSPACE</div><h1 id="directoryTitle"></h1><p id="directoryDesc"></p></header><div class="directory-grid"></div>';$('dropZone').after(dir);let lastDirectory='';
function selectNav(k){qa('[data-nav]').forEach(b=>{if(b.dataset.nav===k)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current')});}
function showDirectory(k){if(!window.ssRoute('home',false,true))return false;lastDirectory=k;document.body.dataset.route='directory-'+k;$('directoryTitle').textContent=info[k][0];$('directoryDesc').textContent=info[k][1];q('.directory-grid',dir).innerHTML=groups[k].map(key=>{const t=tools[key];return `<button type="button" class="directory-card" data-tool-key="${key}"><span class="dir-icon">${svg(t[2])}</span><strong>${t[0]}</strong><small>${t[1]}</small><span class="dir-link">Open tool ↗</span></button>`}).join('');dir.hidden=false;selectNav(k);window.scrollTo({top:0,behavior:'instant'});return true;}
window.ssShowDirectory=showDirectory;
const openTool=k=>{const t=tools[k];window.ssKey15?.(k);
if(k==='erase14'||k==='product14'){if(window.ssRoute('photo',true,true))window.ssPick14(k==='erase14'?'erase':'product');return;}
if(k==='filters'||k==='photoedit'){if(!window.ssRoute('photo',true,true))return;document.body.classList.add('image-only');lastDirectory='image';selectNav('more');if(k==='photoedit')requestAnimationFrame(()=>{if(document.body.classList.contains('image-only'))window.ssImageLab()});return;}if(!t)return;if(k==='pdf'){location.href='/pdf-studio.html';return;}if(t[3]==='tool'){if(!window.ssRoute('home',false,true))return;const sel={record:'[data-panel=record]',noise:'[data-panel=noise]',merge:'[data-panel=merge][data-mode=""]',split:'[data-mode=split]',video:'[data-panel=video]',background:'[data-mode=background]',upscale:'[data-mode=upscale]',compress:'[data-mode=compress]',resize:'[data-mode=resize]'}[t[4]];q('.premium-tool'+sel)?.click();return;}if(window.ssRoute(t[3],true,true)&&t[4]==='lab'){requestAnimationFrame(()=>{if(k==='master')window.ssOpenMastering();else q('#routeTabs button:nth-child(2)')?.click();});}};
window.ssFindTools={tools,openTool};q('.directory-back',dir).onclick=()=>{lastDirectory='';window.ssRoute('home');};dir.addEventListener('click',e=>{const b=e.target.closest('[data-tool-key]');if(b)openTool(b.dataset.toolKey);});
// Window capture runs before the older document-level navigation handler.
window.addEventListener('click',e=>{if(e.isTrusted&&e.target.closest('#ulClose')&&document.body.classList.contains('ss-mastering')&&$('ulCancel').disabled){e.preventDefault();e.stopImmediatePropagation();showDirectory('audio');return;}const studioCard=e.target.closest('#bentoAudioCompressCard,#premium-video-card,#bentoAIPhotoCard');if(studioCard){e.preventDefault();e.stopImmediatePropagation();showDirectory(({bentoAudioCompressCard:'audio','premium-video-card':'video',bentoAIPhotoCard:'photo'})[studioCard.id]);return;}const b=e.target.closest('[data-nav]');if(b){e.preventDefault();e.stopImmediatePropagation();if(b.dataset.nav==='home'){lastDirectory='';window.ssRoute('home',true,true);}else showDirectory(b.dataset.nav);return;}if(e.target.closest('#quickPage .quick-back,#quickPage #premium-close')){e.preventDefault();e.stopImmediatePropagation();showDirectory(lastDirectory||'more');return;}if(e.target.closest('#backHomeBtn,#aiPhotoBackBtn')&&lastDirectory){e.preventDefault();e.stopImmediatePropagation();showDirectory(lastDirectory);}},true);
new MutationObserver(()=>{const r=document.body.dataset.route;dir.hidden=!r.startsWith('directory-');if(r==='tool'&&lastDirectory)selectNav(lastDirectory);}).observe(document.body,{attributes:true,attributeFilter:['data-route']});
qa('.bento-card').forEach(el=>el.addEventListener('pointerdown',()=>{lastDirectory='';},{passive:true}));$('dropZone').addEventListener('pointerdown',()=>{lastDirectory='';},{passive:true});
// Lab workspace: one preview followed by a focused group of controls, rather than a long form.
const lab=$('ultimateLab'),ctl=$('ulControls'),upload=q('.ulUpload',lab),f=$('ulFile');const bar=document.createElement('div');bar.id='labToolTabs';bar.hidden=true;ctl.before(bar);const note=document.createElement('p');note.className='lab-caption';note.textContent='Preview your source above. Export applies the selected settings.';ctl.after(note);
const groupDefs={audio:[['Equalizer','adjust',['bass','mid','treble']],['Level','audio',['gain','normalize']]],video:[['Trim','cut',['start','end','speed']],['Frame','crop',['rotate','crop','width','flip','fps']],['Color','adjust',['brightness','contrast','saturation']],['Sound & text','text',['mute','volume','text']]],photo:[['Adjust','adjust',['brightness','contrast','saturation','warmth','smooth']],['Crop & size','crop',['rotate','flip','crop','width']],['Export','text',['text','format']]]};
function setupLab(){const r=document.body.dataset.route;if(!groupDefs[r]||lab.hidden||!ctl.children.length)return;const group=groupDefs[r];bar.hidden=false;bar.style.gridTemplateColumns=`repeat(${group.length},minmax(0,1fr))`;bar.innerHTML=group.map((g,i)=>`<button type="button" data-lab-tab="${i}" aria-pressed="${i===0}">${svg(g[1],20)}<span>${g[0]}</span></button>`).join('');const select=i=>{qa('[data-lab-tab]',bar).forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.labTab)===i)));for(const l of ctl.children){const id=q('input,select',l)?.id.replace('ul-','');l.hidden=!group[i][2].includes(id);}if(r==='photo'){note.textContent=i===1?'Drag the crop corners or move the selection. Choose a ratio or resize with the slider.':'Changes appear live. Before compares the same crop without color adjustments.';window.ssPhotoRefresh?.();}};bar.onclick=e=>{const b=e.target.closest('[data-lab-tab]');if(b)select(Number(b.dataset.labTab));};select(0);const ic=r==='audio'?'audio':r==='video'?'video':'photo';upload.replaceChildren();upload.insertAdjacentHTML('beforeend',svg(ic,32)+`<strong>${r==='audio'?'Choose an audio track':r==='video'?'Choose a video clip':'Choose a photo'}</strong><small>Tap to browse</small>`);upload.append(f);q('small',upload).textContent=f.files[0]?.name||'Tap to browse';$('ulRun').textContent=r==='audio'?'Export mastered WAV':r==='video'?'Export edited video':'Export edited photo';}
new MutationObserver(setupLab).observe(ctl,{childList:true});f.addEventListener('change',()=>{const el=q('small',upload);if(el)el.textContent=f.files[0]?.name||'Tap to browse';});
// Input type and context are visible in every main route.
const orig=window.ssOpenAdvanced;window.ssOpenAdvanced=()=>{lastDirectory='';orig();};
})();

;

(()=>{const $=id=>document.getElementById(id);const active=()=>!$('cancelProcessBtn').classList.contains('hidden');const guarded='#audioControlsPanel button,#audioControlsPanel input,#audioControlsPanel select,#videoControlsPanel button,#videoControlsPanel input,#videoControlsPanel select,#quickProfile button,#quickProfile input,#quickProfile select,#fileQueueList button,#clearWorkspaceBtn,#addMoreFilesBtn';window.addEventListener('click',e=>{if(active()&&e.target.closest(guarded)){e.preventDefault();e.stopImmediatePropagation();}},true);window.addEventListener('input',e=>{if(active()&&e.target.closest(guarded)){e.stopImmediatePropagation();}},true);const main=$('workspaceGrid');new MutationObserver(()=>{const busy=active();main.querySelectorAll('#audioControlsPanel input,#audioControlsPanel select,#videoControlsPanel input,#videoControlsPanel select,#quickProfile button,#quickProfile input,#quickProfile select,#fileQueueList button,#clearWorkspaceBtn,#addMoreFilesBtn').forEach(el=>{if(busy&&!el.disabled){el.dataset.ssBusyLock='1';el.disabled=true;}else if(!busy&&el.dataset.ssBusyLock){delete el.dataset.ssBusyLock;el.disabled=false;}});}).observe($('cancelProcessBtn'),{attributes:true,attributeFilter:['class']});})();

;

(()=>{const $=id=>document.getElementById(id);$('progressCancelBtn').onclick=()=>$('cancelProcessBtn').click();const types={audioOnlyInput:'audio',videoOnlyInput:'video',aiPhotoInput:'image',quickAudioFiles:'audio',proAudio:'audio',proVideo:'video',proPhoto:'image'};const ext={audio:'.mp3,.wav,.m4a,.ogg,.flac,.aac,.opus,.aiff,.aif,.wma,.m4b,.amr',video:'.mp4,.webm,.mov,.mkv,.avi,.m4v,.3gp,.mpeg,.mpg',image:'.jpg,.jpeg,.png,.webp,.gif,.avif,.bmp,.heic,.heif'};Object.entries(types).forEach(([id,t])=>{const el=$(id);if(el&&id!=='aiPhotoInput')el.accept=t+'/*,'+ext[t];});document.addEventListener('change',e=>{const el=e.target;if(el.type!=='file'||!el.files?.length)return;let type=types[el.id];if(el.id==='ulFile')type=el.accept.split('/')[0];if(type&&[...el.files].some(f=>detectMediaType(f)!==type)){e.stopImmediatePropagation();el.value='';showToast('Choose '+type+' files only for this tool.');}},true);})();

;

(()=>{'use strict';const $=id=>document.getElementById(id);const panel=$('panel-image');const palette14={Aurora:['#071735','#38d9b4','#9661e5'],Peach:['#fff1db','#ffb0a8'],Sky:['#d9f6ff','#74a8ed'],Pearl:['#ffffff','#d2d6e0'],Mocha:['#f8e3c8','#916b54'],Lilac:['#fbe8ff','#a490ec'],Forest:['#a3ead3','#12564f'],Sunset:['#ffeab1','#ff8d79','#745ad0'],Ocean:['#092342','#186397','#81eded'],Slate:['#495560','#12141f'],Rose:['#fff5f3','#ed97b3'],Lemon:['#fffacd','#efc656']};
const controls=document.createElement('div');controls.id='ssBgOptions';controls.hidden=true;controls.innerHTML=`<div class="bg-choice-grid"><label>AI engine<select class="select-box" id="ssBgModel"><option value="cloud">Cloudflare AI</option></select></label><label>Output size<select class="select-box" id="ssBgSize"><option value="768">768 px · Low memory</option><option selected value="1024">1024 px · Fast</option></select></label><label>Background<select class="select-box" id="ssBgMode"><option value="transparent">Transparent</option><option value="solid">Solid color</option><option value="custom">Custom image</option></select></label><label>Export format<select class="select-box" id="ssBgFormat"><option value="image/png">PNG</option><option value="image/webp">WebP</option><option value="image/jpeg">JPEG</option></select></label></div><label id="ssBgColorRow" hidden>Background color<span class="bg-colors"><button type="button" data-bg="#ffffff" aria-label="White" style="background:#fff"></button><button type="button" data-bg="#000000" aria-label="Black" style="background:#000"></button><button type="button" data-bg="#e6d8fa" aria-label="Lavender" style="background:#e6d8fa"></button><button type="button" data-bg="#d9edff" aria-label="Blue" style="background:#d9edff"></button><input type="color" id="ssBgColor" value="#ffffff" aria-label="Custom background color"></span></label><label id="ssBgImageRow" hidden>Background image<input id="ssBgImageFile" type="file" accept="image/jpeg,image/png,image/webp"></label><label id="ssBgQualityRow" hidden>Export quality <input type="range" id="ssBgQuality" min="50" max="100" value="90" aria-label="Export quality"></label><p class="bg-help">Automatic removal uses Cloudflare (sign-in required). Reference max 1024 px / 1 MB; larger images are prepared locally. Manual brush runs on-device without AI or login.</p>`;const rail14=document.createElement('div');rail14.className='bgRail14';rail14.setAttribute('aria-label','Studio backgrounds');
for(const [name,colors] of Object.entries(palette14)){
 const opt=document.createElement('option');opt.value=name;opt.textContent=name;controls.querySelector('#ssBgMode')?.append(opt);
 const item=document.createElement('button');item.type='button';item.innerHTML='<span style="background:linear-gradient(135deg,'+colors.join(',')+')"><svg width="21" height="21" viewBox="0 0 24 24" stroke="white" stroke-width="1.7" fill="none"><circle cx="16" cy="7" r="2"/><path d="M2 19l7-10 5 7 3-4 5 7Z"/></svg></span>'+name;
 item.onclick=()=>{if(!$('proCancel').disabled)return;$('ssBgMode').value=name;$('ssBgMode').dispatchEvent(new Event('change',{bubbles:true}));if(window.ssBgCut)document.querySelector('[data-bgcard="5"]')?.click()};
 rail14.append(item)
}
controls.prepend(rail14);panel.insertBefore(controls,$('proPhotoRun'));const progress=document.createElement('div');progress.id='ssBgProgress';progress.hidden=true;progress.innerHTML='<strong id="ssBgStage" role="status">Preparing image…</strong><progress id="ssBgBar" max="100" aria-label="Background removal progress"></progress><p id="ssBgDetail"></p>';panel.append(progress);
const sync=()=>{const active=$('proPhotoMode').value==='background'&&document.body.dataset.route==='tool'&&!panel.hidden;controls.hidden=!active;if(!active&&$('proPhotoMode').value!=='upscale')progress.hidden=true;const solid=$('ssBgMode').value==='solid',custom=$('ssBgMode').value==='custom';$('ssBgImageRow').hidden=!custom;$('ssBgColorRow').hidden=!solid;const jpg=$('ssBgFormat').querySelector('[value="image/jpeg"]');const gradient=!!palette14[$('ssBgMode').value];rail14.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===$('ssBgMode').value)));jpg.disabled=!(solid||custom||gradient);if(!solid&&!custom&&!gradient&&$('ssBgFormat').value==='image/jpeg')$('ssBgFormat').value='image/png';$('ssBgQualityRow').hidden=$('ssBgFormat').value==='image/png';controls.querySelectorAll('[data-bg]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.bg===$('ssBgColor').value)));};const observer=new MutationObserver(sync);observer.observe(document.body,{attributes:true,attributeFilter:['data-route']});observer.observe(panel,{attributes:true,attributeFilter:['hidden']});document.querySelectorAll('.premium-tool').forEach(b=>b.addEventListener('click',sync));$('proPhotoMode').addEventListener('change',sync);controls.addEventListener('change',()=>{sync();if(!activeCancel){window.ssClearQuickImageResult?.();progress.hidden=true;}});controls.querySelectorAll('[data-bg]').forEach(b=>b.onclick=()=>{$('ssBgColor').value=b.dataset.bg;sync();window.ssClearQuickImageResult?.();progress.hidden=true});$('ssBgColor').addEventListener('input',sync);sync();
let activeCancel=null;window.ssCancelBackground=()=>{if(!activeCancel)return false;activeCancel();return true;};
// Cloud image operations: keep cancellation, elapsed time and actual server messages.
window.ssBgCut=null;
const decodeBlob=async b=>{const u=URL.createObjectURL(b);try{const im=new Image();im.src=u;await im.decode();return im;}finally{URL.revokeObjectURL(u);}};
window.ssComposeBackground=async (image, format, quality)=>{
 const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height,c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');
 try{const mode=$('ssBgMode').value;if(mode==='solid'||format==='image/jpeg'){g.fillStyle=$('ssBgColor').value;g.fillRect(0,0,w,h);}
 if(palette14[mode]){const grad=g.createLinearGradient(0,0,w,h),cs=palette14[mode];cs.forEach((c,i)=>grad.addColorStop(i/(cs.length-1),c));g.fillStyle=grad;g.fillRect(0,0,w,h)}
 if(mode==='custom'){const f=$('ssBgImageFile').files[0];if(!f)throw Error('Choose a custom background image first.');if(f.size>35*1024*1024)throw Error('Background image must be under 35 MB.');const bg=await decodeBlob(f);const k=Math.max(w/bg.naturalWidth,h/bg.naturalHeight);g.drawImage(bg,(w-bg.naturalWidth*k)/2,(h-bg.naturalHeight*k)/2,bg.naturalWidth*k,bg.naturalHeight*k);}
 g.drawImage(image,0,0,w,h);const b=await new Promise(r=>c.toBlob(r,format,quality));if(!b||b.type!==format)throw Error('Export format unavailable. Choose PNG.');return b;
 }finally{c.width=c.height=1;}
};
async function cloudJob(f,im,up){
 window.ssClearQuickImageResult?.();const controller=new AbortController();let timedOut=false;activeCancel=()=>controller.abort();const started=performance.now(),timer=setTimeout(()=>{timedOut=true;controller.abort()},90000);
 const bar=$('ssBgBar'),stage=$('ssBgStage'),detail=$('ssBgDetail');progress.hidden=false;bar.removeAttribute('value');
 const inputs=[...panel.querySelectorAll('input,select,button')].filter(e=>!e.disabled);inputs.forEach(e=>e.disabled=true);
 const tick=setInterval(()=>detail.textContent=Math.floor((performance.now()-started)/1000)+' sec elapsed · Cancel is available',250);
 try{if(!up&&$('ssBgMode').value==='custom'&&!$('ssBgImageFile').files.length)throw Error('Choose a custom background image first.');
 const result=await window.ssCloudImageRequest(up?'/api/upscale':'/api/remove-bg',im,up?1024:Number($('ssBgSize').value),up?$('quickScale').value:null,controller.signal,t=>stage.textContent=t);
 if(controller.signal.aborted)throw new DOMException('Cancelled','AbortError');const output=await decodeBlob(result.blob);let b=result.blob;
 if(up){const scale=Number($('quickScale').value);if(output.naturalWidth!==result.prepared.width*scale||output.naturalHeight!==result.prepared.height*scale)throw Error('Unexpected output dimensions.');const type=$('quickImageFormat').value;if(type!=='image/png'){const cv=document.createElement('canvas');cv.width=output.naturalWidth;cv.height=output.naturalHeight;try{const g=cv.getContext('2d');if(type==='image/jpeg'){g.fillStyle='#fff';g.fillRect(0,0,cv.width,cv.height);}g.drawImage(output,0,0);b=await new Promise(r=>cv.toBlob(r,type,Number($('quickImageQuality').value)/100));if(!b||b.type!==type)throw Error('Export format unavailable. Choose PNG.');}finally{cv.width=cv.height=1;}}}
 else{if(output.naturalWidth!==result.prepared.width||output.naturalHeight!==result.prepared.height)throw Error('Unexpected cutout dimensions.');b=await window.ssComposeBackground(output,$('ssBgFormat').value,Number($('ssBgQuality').value)/100);if(controller.signal.aborted)throw new DOMException('Cancelled','AbortError');window.ssBgCut={file:f,reference:result.prepared.blob,cut:result.blob};window.ssResetBgBrush?.();}
 if(controller.signal.aborted)throw new DOMException('Cancelled','AbortError');stage.textContent=up?'AI upscale complete':'Background removed';trackGA(up?'ai_upscale_completed':'background_removed');detail.textContent=output.naturalWidth+' × '+output.naturalHeight+' px · '+((performance.now()-started)/1000).toFixed(1)+' sec';bar.value=100;return b;
 }catch(e){const msg=controller.signal.aborted?(timedOut?'Timed out after 90 seconds.':'Cancelled locally; server work may continue.'):e.message;stage.textContent='Request stopped';detail.textContent=msg;throw Error(msg);}
 finally{clearTimeout(timer);clearInterval(tick);activeCancel=null;inputs.forEach(e=>e.disabled=false);sync();window.ssRefreshCloudUsage?.(true);}
}
window.ssBackgroundJob=(f,im)=>cloudJob(f,im,false);window.ssUpscaleJob=(f,im)=>cloudJob(f,im,true);
$('proPhoto').addEventListener('change',()=>{progress.hidden=true;window.ssBgCut=null;$('ssBgImageFile').value='';});new MutationObserver(()=>{if(document.body.dataset.route!=='tool'){window.ssBgCut=null;$('ssBgImageFile').value='';progress.hidden=true;}}).observe(document.body,{attributes:true,attributeFilter:['data-route']});
})();

;

(()=>{const $=id=>document.getElementById(id),panel=$('panel-image'),options=$('ssBgOptions');const toggle=document.createElement('button');toggle.type='button';toggle.className='btn-secondary';toggle.textContent='Manual erase / restore (no AI download)';options.append(toggle);const wrap=document.createElement('section');wrap.id='ssBgManual';wrap.hidden=true;wrap.innerHTML=`<p>Brush over the background to erase it. Restore brings back original pixels. This is manual editing, not automatic AI.</p><canvas id="ssManualCanvas" aria-label="Manual background eraser"></canvas><div class="ss-photo-actions"><button type="button" class="btn-secondary" id="ssErase" aria-pressed="true">Erase</button><button type="button" class="btn-secondary" id="ssRestore">Restore</button><button type="button" class="btn-secondary" id="ssMaskReset">Reset</button></div><label>Brush size <input type="range" min="4" max="120" value="32" id="ssBrush"></label><button type="button" class="btn-primary" id="ssManualExport">Export background edit</button><p id="ssManualStatus" role="status"></p>`;options.append(wrap);const cv=$('ssManualCanvas'),src=document.createElement('canvas'),mask=document.createElement('canvas');let erasing=true,drag=null,token=0,file=null;function release(){token++;drag=null;file=null;wrap.hidden=true;cv.width=cv.height=src.width=src.height=mask.width=mask.height=1;}window.ssResetBgBrush=release;function render(){const g=cv.getContext('2d');g.clearRect(0,0,cv.width,cv.height);g.globalCompositeOperation='source-over';g.drawImage(src,0,0);g.globalCompositeOperation='destination-in';g.drawImage(mask,0,0);g.globalCompositeOperation='source-over'}function reset(){const g=mask.getContext('2d');g.clearRect(0,0,mask.width,mask.height);g.fillStyle='#fff';g.fillRect(0,0,mask.width,mask.height);render()}toggle.id='ssManualToggle';toggle.onclick=async()=>{if(!wrap.hidden){return}const f=$('proPhoto').files[0];if(!f){$('proStatus').textContent='Choose an image first.';return}const id=++token;const previous=window.ssBgCut?.file===f?window.ssBgCut:null;const u=URL.createObjectURL(previous?.reference||f);let cutUrl;try{const im=new Image();im.src=u;await im.decode();if(id!==token)return;const scale=Math.min(1,Number($('ssBgSize').value)/Math.max(im.naturalWidth,im.naturalHeight));cv.width=src.width=mask.width=Math.max(1,Math.round(im.naturalWidth*scale));cv.height=src.height=mask.height=Math.max(1,Math.round(im.naturalHeight*scale));src.getContext('2d').drawImage(im,0,0,src.width,src.height);file=f;reset();if(previous){cutUrl=URL.createObjectURL(previous.cut);const cut=new Image();cut.src=cutUrl;await cut.decode();if(id!==token)return;const mg=mask.getContext('2d');mg.clearRect(0,0,mask.width,mask.height);mg.drawImage(cut,0,0,mask.width,mask.height);render();}wrap.hidden=false;$('ssManualStatus').textContent=previous?'Refine the AI cutout with Erase or Restore.':'Ready to brush';wrap.scrollIntoView({block:'nearest',behavior:'smooth'});}catch(e){$('proStatus').textContent=e.message}finally{URL.revokeObjectURL(u);if(cutUrl)URL.revokeObjectURL(cutUrl)}};function tool(v){erasing=v;$('ssErase').setAttribute('aria-pressed',String(v));$('ssRestore').setAttribute('aria-pressed',String(!v))}$('ssErase').onclick=()=>tool(true);$('ssRestore').onclick=()=>tool(false);window.ssOpenBgBrush=async(erase)=>{if(wrap.hidden)await toggle.onclick();if(!wrap.hidden){tool(erase);wrap.scrollIntoView({block:'nearest',behavior:'smooth'})}};$('ssMaskReset').onclick=reset;function point(e){const r=cv.getBoundingClientRect();return [(e.clientX-r.left)*cv.width/r.width,(e.clientY-r.top)*cv.height/r.height]}function stroke(a,b){const g=mask.getContext('2d');g.globalCompositeOperation=erasing?'destination-out':'source-over';g.strokeStyle=g.fillStyle='#fff';g.lineWidth=Number($('ssBrush').value)*cv.width/cv.getBoundingClientRect().width;g.lineCap='round';g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke();g.beginPath();g.arc(b[0],b[1],g.lineWidth/2,0,Math.PI*2);g.fill();g.globalCompositeOperation='source-over';render()};cv.onpointerdown=e=>{if(!file)return;e.preventDefault();const p=point(e);drag={id:e.pointerId,p};cv.setPointerCapture(e.pointerId);stroke(p,p)};cv.onpointermove=e=>{if(drag?.id!==e.pointerId)return;const p=point(e);stroke(drag.p,p);drag.p=p};for(const ev of ['pointerup','pointercancel','lostpointercapture'])cv.addEventListener(ev,()=>drag=null);$('ssManualExport').onclick=async()=>{if(!file)return;const original=file,id=token,type=$('ssBgFormat').value;try{const b=await window.ssComposeBackground(cv,type,Number($('ssBgQuality').value)/100);if(id!==token)return;window.ssQuickImageResult(b,original,'background-manual.'+(type==='image/jpeg'?'jpg':type.split('/')[1]));$('ssManualStatus').textContent='Manual edit ready to download.'}catch(e){$('ssManualStatus').textContent=e.message}};$('proPhoto').addEventListener('change',release);new MutationObserver(()=>{if(document.body.dataset.route!=='tool'||$('proPhotoMode').value!=='background'||panel.hidden)release()}).observe(document.body,{attributes:true,attributeFilter:['data-route']});$('proPhotoMode').addEventListener('change',release);})();

;

(()=>{const $=id=>document.getElementById(id),opts=$('ssBgOptions');$('ssBgModel').parentElement.id='ssBgModelLabel';
const cards=document.createElement('div');cards.id='ssBgCards';const items=[['✦','Cloud AI'],['◇','Erase Brush'],['↶','Restore Brush'],['◐','Custom Color'],['▧','Custom Image'],['↓','Re-export cutout']];cards.innerHTML=items.map(([icon,label],i)=>`<button type="button" data-bgcard="${i}"><span class="ss-card-glyph" aria-hidden="true">${icon}</span><span>${label}</span></button>`).join('');opts.prepend(cards);
cards.onclick=async e=>{const b=e.target.closest('[data-bgcard]');if(!b||b.disabled||!$('proCancel').disabled)return;const mode=$('ssBgMode');switch(+b.dataset.bgcard){case 0:$('proPhotoRun').click();break;case 1:await window.ssOpenBgBrush(true);break;case 2:await window.ssOpenBgBrush(false);break;case 3:case 4:mode.value=b.dataset.bgcard==='3'?'solid':'custom';mode.dispatchEvent(new Event('change',{bubbles:true}));$(mode.value==='solid'?'ssBgColorRow':'ssBgImageRow').scrollIntoView({block:'nearest'});break;case 5:try{const choice14=mode.value;const prev=window.ssBgCut;if(!prev||prev.file!==$('proPhoto').files[0])throw Error('Remove a background first, or use the manual brush.');const u=URL.createObjectURL(prev.cut);try{const im=new Image();im.src=u;await im.decode();const fmt=$('ssBgFormat').value,b=await window.ssComposeBackground(im,fmt,Number($('ssBgQuality').value)/100);if(prev!==window.ssBgCut||!$('proCancel').disabled||$('proPhotoMode').value!=='background')return;if(choice14!==mode.value||prev!==window.ssBgCut)return;window.ssQuickImageResult(b,prev.file,'background.'+(fmt==='image/jpeg'?'jpg':fmt.split('/')[1]));$('proStatus').textContent='Ready to download · no extra AI request.';}finally{URL.revokeObjectURL(u)}}catch(err){$('proStatus').textContent=err.message}break;}};
})();
(()=>{const $=id=>document.getElementById(id),panel=$('panel-image'),input=$('proPhoto'),width=$('resizeWidth'),height=$('quickHeight'),lock=$('quickLockRatio'),host=$('quickImageControls');const ws=document.createElement('section');ws.id='ssResizeWorkspace';ws.hidden=true;ws.innerHTML=`<div class="resize-head"><strong>Crop & resize</strong><small id="ssResizeDimensions">Choose an image</small></div><div id="ssResizePresets">${['Original','Free','1:1','4:5','16:9','9:16'].map((a,i)=>`<button type="button" data-ratio="${a}" aria-pressed="${i===0}">${a}</button>`).join('')}</div><div id="ssResizeStage" hidden><img id="ssResizeSource" alt="Crop source"><div id="ssResizeRect">${['nw','ne','sw','se'].map(a=>`<button type="button" data-rh="${a}" aria-label="Resize crop ${a}"></button>`).join('')}</div></div><small>Drag the crop frame or its corners. Use presets for a fixed starting ratio.</small><label>Resize <output id="ssResizePercent">100%</output><input type="range" id="ssResizeSlider" min="5" max="200" value="100"></label><div id="ssResizeOutputWrap" hidden><div class="resize-head"><strong>Live output preview</strong><small id="ssResizeOutputMeta"></small></div><canvas id="ssResizeOutput"></canvas></div>`;host.prepend(ws);const img=$('ssResizeSource'),stage=$('ssResizeStage'),rectEl=$('ssResizeRect'),out=$('ssResizeOutput'),slider=$('ssResizeSlider');let rect={x:0,y:0,w:1,h:1},ready=false,url=null,drag=null,raf=0,serial=0;const active=()=>document.body.dataset.route==='tool'&&!panel.hidden&&$('proPhotoMode').value==='resize';const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));const cropDims=()=>[Math.max(1,Math.round(img.naturalWidth*rect.w)),Math.max(1,Math.round(img.naturalHeight*rect.h))];function mark(name){ws.querySelectorAll('[data-ratio]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.ratio===name)))}function clear(){serial++;ready=false;drag=null;cancelAnimationFrame(raf);if(url)URL.revokeObjectURL(url);url=null;img.removeAttribute('src');stage.hidden=true;$('ssResizeOutputWrap').hidden=true;out.width=out.height=1;rect={x:0,y:0,w:1,h:1};slider.value=100;$('ssResizePercent').textContent='100%';$('ssResizeDimensions').textContent='Choose an image';mark('Original')}function updateOverlay(){Object.assign(rectEl.style,{left:rect.x*100+'%',top:rect.y*100+'%',width:rect.w*100+'%',height:rect.h*100+'%'})}function dimsFromScale(){if(!ready)return;const [cw,ch]=cropDims(),f=Math.min(+slider.value/100,8192/Math.max(cw,ch),Math.sqrt(20000000/(cw*ch)));width.value=Math.max(1,Math.round(cw*f));height.value=Math.max(1,Math.round(ch*f));height.disabled=lock.checked;refresh()}function render(){if(!ready||!active())return;updateOverlay();const [cw,ch]=cropDims(),w=Math.max(1,+width.value||cw),h=lock.checked?Math.max(1,Math.round(w*img.naturalHeight*rect.h/(img.naturalWidth*rect.w))):Math.max(1,+height.value||ch);if(lock.checked)height.value=h;$('ssResizeDimensions').textContent='Crop '+cw+' × '+ch;$('ssResizeOutputMeta').textContent=w+' × '+h+' px';$('ssResizePercent').textContent=Math.round(w/cw*100)+'%';const k=Math.min(1,520/Math.max(w,h));out.width=Math.max(1,Math.round(w*k));out.height=Math.max(1,Math.round(h*k));const g=out.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(img,rect.x*img.naturalWidth,rect.y*img.naturalHeight,rect.w*img.naturalWidth,rect.h*img.naturalHeight,0,0,out.width,out.height);window.ssClearQuickImageResult?.()}function refresh(){cancelAnimationFrame(raf);raf=requestAnimationFrame(render)}function load(){clear();if(!active())return;const f=input.files[0];if(!f)return;const id=serial;url=URL.createObjectURL(f);img.onload=()=>{if(id!==serial||!active())return;ready=true;stage.hidden=false;$('ssResizeOutputWrap').hidden=false;mark('Original');dimsFromScale()};img.src=url}function sync(){const on=active();ws.hidden=!on;if(!on){if(ready||url)clear();return}if(!url&&input.files[0])load()}input.addEventListener('change',()=>{if(active())load();else clear()});new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['data-route']});new MutationObserver(sync).observe(panel,{attributes:true,attributeFilter:['hidden']});document.querySelectorAll('.premium-tool').forEach(b=>b.addEventListener('click',sync));$('proPhotoMode').addEventListener('change',sync);slider.oninput=dimsFromScale;for(const el of [width,height,lock])el.addEventListener('input',()=>{if(ready&&active()){const [cw]=cropDims();slider.value=clamp(Math.round(+width.value/cw*100),5,200);refresh()}});lock.addEventListener('change',()=>{if(ready&&active())refresh()});ws.querySelectorAll('[data-ratio]').forEach(b=>b.onclick=()=>{if(!ready)return;const a=b.dataset.ratio;mark(a);if(a==='Original')rect={x:0,y:0,w:1,h:1};else if(a!=='Free'){const [rw,rh]=a.split(':').map(Number),r=rw/rh,src=img.naturalWidth/img.naturalHeight,w=Math.min(1,r/src),h=Math.min(1,src/r);rect={x:(1-w)/2,y:(1-h)/2,w,h}}dimsFromScale()});rectEl.onpointerdown=e=>{if(!ready||!$('proCancel').disabled)return;e.preventDefault();const b=stage.getBoundingClientRect();drag={id:e.pointerId,handle:e.target.dataset.rh||'move',startX:e.clientX,startY:e.clientY,rect:{...rect},bw:b.width,bh:b.height};rectEl.setPointerCapture(e.pointerId)};rectEl.onpointermove=e=>{if(drag?.id!==e.pointerId)return;const r=drag.rect,dx=(e.clientX-drag.startX)/drag.bw,dy=(e.clientY-drag.startY)/drag.bh,m=.05,h=drag.handle;if(h==='move'){rect={...r,x:clamp(r.x+dx,0,1-r.w),y:clamp(r.y+dy,0,1-r.h)}}else{let x=r.x,y=r.y,right=r.x+r.w,bottom=r.y+r.h;if(h.includes('w'))x=clamp(r.x+dx,0,right-m);else right=clamp(right+dx,x+m,1);if(h.includes('n'))y=clamp(r.y+dy,0,bottom-m);else bottom=clamp(bottom+dy,y+m,1);rect={x,y,w:right-x,h:bottom-y};mark('Free')}dimsFromScale()};for(const ev of ['pointerup','pointercancel','lostpointercapture'])rectEl.addEventListener(ev,()=>drag=null);window.ssResizeCrop=()=>active()&&ready?{...rect}:null;sync();})();

;

(()=>{const $=id=>document.getElementById(id);const host=$('aiStatusBox').parentElement;const tools=document.createElement('div');tools.className='ss-cloud-launch';tools.innerHTML='<strong>More photo tools</strong><small class="ai-note">Open these tools with your original uploaded photo.</small><div><button type="button" class="btn-secondary" data-photo-tool="background">◇ Remove background</button><button type="button" class="btn-secondary" data-photo-tool="upscale">⤢ AI upscale</button></div>';host.after(tools);tools.onclick=e=>{const b=e.target.closest('[data-photo-tool]');if(!b)return;const f=window.ssPhotoFile?.();if(!window.ssRoute('home',false,true))return;document.querySelector(`.premium-tool[data-mode="${b.dataset.photoTool}"]`).click();if(f)try{const dt=new DataTransfer();dt.items.add(f);$('proPhoto').files=dt.files;$('proPhoto').dispatchEvent(new Event('change'));}catch(_){$('proStatus').textContent='Please select your photo again.';}};
const imageCredit=document.createElement('div');imageCredit.id='ssImageCredit';imageCredit.className='ss-wallet';imageCredit.hidden=true;$('panel-image').prepend(imageCredit);const sync=()=>{const m=$('proPhotoMode').value;imageCredit.hidden=!['background','upscale'].includes(m);if(m==='upscale')$('proPhotoRun').textContent='AI upscale '+$('quickScale').value+'×';};new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['data-route']});$('quickScale').addEventListener('change',sync);$('proPhotoMode').addEventListener('change',sync);sync();
const dialog=document.createElement('dialog');dialog.className='ss-image-zoom';dialog.innerHTML='<button type="button" class="btn-secondary">Close preview ×</button><img alt="Full image preview">';document.body.append(dialog);dialog.querySelector('button').onclick=()=>dialog.close();dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});function zoom(im){const v=dialog.querySelector('img');v.src=im.src;v.style.filter=im.style.filter||'';dialog.showModal();}dialog.addEventListener('close',()=>dialog.querySelector('img').removeAttribute('src'));$('quickResultImg').addEventListener('click',e=>zoom(e.currentTarget));$('quickOriginalImg').addEventListener('click',e=>zoom(e.currentTarget));$('aiPhotoPreview').addEventListener('click',e=>{if(e.target.matches('img')&&e.target.closest('.ai-photo-preview-pane')?.querySelector('.after-tag'))zoom(e.target);});const z=document.createElement('button');z.type='button';z.className='btn-secondary';z.textContent='⤢ Zoom result';$('aiExportDock').append(z);z.onclick=()=>{const im=document.querySelector('#aiCompareStage > img')||document.querySelector('#aiPhotoPreview .ai-photo-preview-pane:last-child img');if(im)zoom(im);};
})();

;

(()=>{const $=id=>document.getElementById(id);let seq=0,last=0,lastUser=null,inFlight=false,queued=false;
const specs=[{id:'ssStyleCredit',label:'Style credits',limit:3,rules:'Public Beta · 3 requests per account per UTC day, 10 total across accounts. 30-second cooldown. Failed or cancelled requests may count.'},{id:'ssImageCredit',label:'Image credits',limit:5,rules:'Public Beta · 5 requests per account per UTC day, 10 total across accounts. 15-second cooldown. Background removal and upscale share this budget. Failed or cancelled requests may count.'}];
for(const spec of specs){const el=$(spec.id);el.className='ss-wallet';el.removeAttribute('role');el.innerHTML=`<div class="ss-wallet-main"><div class="ss-wallet-title"><span class="ss-wallet-icon" aria-hidden="true">✦</span><span>${spec.label}</span></div><div class="ss-wallet-balance"><span class="ss-wallet-coins" aria-hidden="true"></span><strong class="ss-wallet-count" role="status" aria-live="polite">— / ${spec.limit}</strong></div></div><div class="ss-wallet-state" role="status" aria-live="polite"></div><details class="ss-wallet-details"><summary>Credit details</summary><p>${spec.rules}</p><p>Credits refresh daily at 00:00 UTC. The live balance also reflects the shared daily limit. Local tools do not use AI credits.</p><p class="ss-wallet-extra"></p></details>`;}
function active(){return document.body.dataset.route==='photo'||(document.body.dataset.route==='tool'&&['background','upscale'].includes($('proPhotoMode').value)&&!$('panel-image').hidden);}
function paint(spec,state,data=null,message='',extra=''){const el=$(spec.id),count=el.querySelector('.ss-wallet-count'),coins=el.querySelector('.ss-wallet-coins');const valid=data&&Number.isInteger(data.remaining)&&Number.isInteger(data.dailyLimit)&&data.dailyLimit>=0&&data.remaining>=0&&data.remaining<=data.dailyLimit;const limit=valid?data.dailyLimit:spec.limit;const available=valid?data.remaining:null;el.dataset.state=state;const label=`${available===null?'—':available} / ${limit}`;if(count.textContent!==label)count.textContent=label;const visualKey=`${available}/${limit}`;if(coins.dataset.balance!==visualKey){coins.dataset.balance=visualKey;coins.replaceChildren(...Array.from({length:Math.min(limit,10)},(_,i)=>{const x=document.createElement('span');x.className='ss-wallet-coin'+(available===null?' unknown':i>=available?' spent':'');x.textContent='✦';return x;}));}el.querySelector('.ss-wallet-state').textContent=message;el.querySelector('.ss-wallet-extra').textContent=extra;}
function unknown(state,message,extra=''){specs.forEach(spec=>paint(spec,state,null,message,extra));}
window.ssRefreshCloudUsage=async(force=false)=>{
 const user=window.ssCurrentCloudUser?.();if(!user){seq++;last=0;lastUser=null;unknown('signed-out','Sign in to see available credits.');return;}
 if(!active()){if(force)last=0;return;}if(inFlight){if(force||lastUser!==user)queued=true;return;}if(!force&&lastUser===user&&Date.now()-last<20000)return;
 const id=++seq;last=Date.now();lastUser=user;inFlight=true;const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),25000);
 unknown('loading','Checking live credits…');
 try{const token=await user.getIdToken();const requestHeaders=await window.ssCloudHeaders(token,ctrl.signal);const r=await fetch('https://sonicshrink-ai-v2.kiron78640.workers.dev/api/usage',{method:'POST',headers:requestHeaders,signal:ctrl.signal,cache:'no-store'});
 if(id!==seq||window.ssCurrentCloudUser?.()!==user)return;if(r.status===404||r.status===405){unknown('error','Live credits unavailable.','The usage endpoint is not available yet.');return;}
 if(!r.ok){const e=await window.ssCloudError(r);throw e;}const d=await r.json();if(id!==seq||window.ssCurrentCloudUser?.()!==user)return;
 if(![d.styles,d.images].every(v=>v&&Number.isInteger(v.remaining)&&Number.isInteger(v.dailyLimit)&&v.dailyLimit>=0&&v.remaining>=0&&v.remaining<=v.dailyLimit))throw Error('Usage unavailable');
 const reset=new Date(d.resetAt),resetText=Number.isFinite(+reset)?'Resets '+reset.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):'Daily reset';const verified=d.appCheckVerified===true?'App Check verified':'App Check not confirmed';
 [d.styles,d.images].forEach((data,i)=>paint(specs[i],data.remaining===0?'empty':'ready',data,`${data.remaining===0?'Daily credits used · ':''}${resetText} · ${verified}`));
 }catch(e){if(id===seq&&window.ssCurrentCloudUser?.()===user)unknown('error','Live credits unavailable.',e.message||'Try again later.');}finally{clearTimeout(timer);inFlight=false;if(queued){queued=false;window.ssRefreshCloudUsage(true);}}
};
new MutationObserver(()=>window.ssRefreshCloudUsage()).observe(document.body,{attributes:true,attributeFilter:['data-route']});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&active())window.ssRefreshCloudUsage()});window.addEventListener('focus',()=>{if(active())window.ssRefreshCloudUsage()});window.ssRefreshCloudUsage();})();

;

(()=>{const $=id=>document.getElementById(id),studio=$('aiPhotoStudio'),layout=studio.querySelector('.ai-photo-layout'),left=layout.children[0],right=layout.children[1],local=$('ssLocalWorkspace'),mq=matchMedia('(min-width:780px)');
const tools=studio.querySelector('.ss-cloud-launch');const place=()=>{if(mq.matches){if(local.parentElement!==left)left.append(local);if(tools&&tools.parentElement!==left)left.append(tools)}else{if(tools&&tools.parentElement!==right)right.append(tools);if(local.parentElement!==right)right.append(local)}};place();mq.addEventListener('change',place);
const grid=studio.querySelector('.ss-style-grid'),cards=[...grid.querySelectorAll('.ss-style')],bar=$('ssStyleCategories'),more=$('ssStyleMore'),chosen=$('ssSelectedPreset'),prompt=$('aiEditPrompt');let category='All',expanded=false;
function render(){const matches=cards.filter(b=>category==='All'||b.dataset.styleCat===category||(category==='Trending'&&b.dataset.trending==='true'));cards.forEach(b=>b.hidden=!matches.includes(b)||(!expanded&&matches.indexOf(b)>=6));more.hidden=matches.length<=6;more.textContent=expanded?'Show fewer styles':`Show all ${matches.length} styles`;more.setAttribute('aria-expanded',String(expanded));bar.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.styleCategory===category)));}
bar.addEventListener('click',e=>{const b=e.target.closest('[data-style-category]');if(!b)return;category=b.dataset.styleCategory;expanded=false;render()});more.addEventListener('click',()=>{expanded=!expanded;render();if(!expanded)bar.scrollIntoView({block:'nearest'})});
function selected(){const b=cards.find(x=>x.getAttribute('aria-pressed')==='true'&&x.dataset.prompt===prompt.value);chosen.textContent=b?'Selected: '+b.dataset.styleName:prompt.value.trim()?'Custom prompt':'Choose a preset or write your own prompt.'}
cards.forEach(b=>b.addEventListener('click',selected));prompt.addEventListener('input',()=>{cards.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.prompt===prompt.value)));selected()});for(const id of ['aiEditResetBtn','aiPhotoClearBtn'])$(id).addEventListener('click',()=>queueMicrotask(selected));render();selected();
})();

;
if(document.body.dataset.ssPage==="ai-photo-editor.html"){

(()=>{
 const body=document.body,head=document.getElementById('ssSeoHead'),guide=document.getElementById('ssSeoGuide');
 const route="photo",mode=null;
 const $=id=>document.getElementById(id);
 const matches=()=>{
   if(body.dataset.route!==route)return false;
   if(body.classList.contains('ss-lab-mode')||body.classList.contains('ss-mastering'))return false;
   if(route==='tool')return !body.dataset.quickImage && body.dataset.analyticsTool===mode && $('proPhotoMode')?.value===mode && $('panel-image')?.hidden===false && $('quickPage')?.hidden===false && $('premium-work')?.hidden===false;
   if(route==='photo')return !$('aiPhotoStudio').classList.contains('hidden');
   return !$('workspaceGrid').classList.contains('hidden');
 };
 const sync=()=>{const active=matches();head.hidden=!active;guide.hidden=!active;};
 const observer=new MutationObserver(sync);
 observer.observe(body,{attributes:true,attributeFilter:['data-route','data-analytics-tool','data-quick-image','class']});
 for(const id of ['panel-image','quickPage','premium-work','workspaceGrid','aiPhotoStudio']){const el=$(id);if(el)observer.observe(el,{attributes:true,attributeFilter:['hidden','class']});}
 $('proPhotoMode')?.addEventListener('change',sync);
 try{window.ssRoute?.("photo",false,true);}finally{delete body.dataset.seoLoading;sync();}
})();

}
;
if(document.body.dataset.ssPage==="audio-compressor.html"){

(()=>{
 const body=document.body,head=document.getElementById('ssSeoHead'),guide=document.getElementById('ssSeoGuide');
 const route="audio",mode=null;
 const $=id=>document.getElementById(id);
 const matches=()=>{
   if(body.dataset.route!==route)return false;
   if(body.classList.contains('ss-lab-mode')||body.classList.contains('ss-mastering'))return false;
   if(route==='tool')return !body.dataset.quickImage && body.dataset.analyticsTool===mode && $('proPhotoMode')?.value===mode && $('panel-image')?.hidden===false && $('quickPage')?.hidden===false && $('premium-work')?.hidden===false;
   if(route==='photo')return !$('aiPhotoStudio').classList.contains('hidden');
   return !$('workspaceGrid').classList.contains('hidden');
 };
 const sync=()=>{const active=matches();head.hidden=!active;guide.hidden=!active;};
 const observer=new MutationObserver(sync);
 observer.observe(body,{attributes:true,attributeFilter:['data-route','data-analytics-tool','data-quick-image','class']});
 for(const id of ['panel-image','quickPage','premium-work','workspaceGrid','aiPhotoStudio']){const el=$(id);if(el)observer.observe(el,{attributes:true,attributeFilter:['hidden','class']});}
 $('proPhotoMode')?.addEventListener('change',sync);
 try{window.ssRoute?.("audio",false,true);}finally{delete body.dataset.seoLoading;sync();}
})();

}
;
if(document.body.dataset.ssPage==="image-compressor.html"){

(()=>{
 const body=document.body,head=document.getElementById('ssSeoHead'),guide=document.getElementById('ssSeoGuide');
 const route="tool",mode="compress";
 const $=id=>document.getElementById(id);
 const matches=()=>{
   if(body.dataset.route!==route)return false;
   if(body.classList.contains('ss-lab-mode')||body.classList.contains('ss-mastering'))return false;
   if(route==='tool')return !body.dataset.quickImage && body.dataset.analyticsTool===mode && $('proPhotoMode')?.value===mode && $('panel-image')?.hidden===false && $('quickPage')?.hidden===false && $('premium-work')?.hidden===false;
   if(route==='photo')return !$('aiPhotoStudio').classList.contains('hidden');
   return !$('workspaceGrid').classList.contains('hidden');
 };
 const sync=()=>{const active=matches();head.hidden=!active;guide.hidden=!active;};
 const observer=new MutationObserver(sync);
 observer.observe(body,{attributes:true,attributeFilter:['data-route','data-analytics-tool','data-quick-image','class']});
 for(const id of ['panel-image','quickPage','premium-work','workspaceGrid','aiPhotoStudio']){const el=$(id);if(el)observer.observe(el,{attributes:true,attributeFilter:['hidden','class']});}
 $('proPhotoMode')?.addEventListener('change',sync);
 try{document.querySelector('.premium-tool[data-mode="compress"]')?.click();}finally{delete body.dataset.seoLoading;sync();}
})();

}
;
if(document.body.dataset.ssPage==="image-resizer.html"){

(()=>{
 const body=document.body,head=document.getElementById('ssSeoHead'),guide=document.getElementById('ssSeoGuide');
 const route="tool",mode="resize";
 const $=id=>document.getElementById(id);
 const matches=()=>{
   if(body.dataset.route!==route)return false;
   if(body.classList.contains('ss-lab-mode')||body.classList.contains('ss-mastering'))return false;
   if(route==='tool')return !body.dataset.quickImage && body.dataset.analyticsTool===mode && $('proPhotoMode')?.value===mode && $('panel-image')?.hidden===false && $('quickPage')?.hidden===false && $('premium-work')?.hidden===false;
   if(route==='photo')return !$('aiPhotoStudio').classList.contains('hidden');
   return !$('workspaceGrid').classList.contains('hidden');
 };
 const sync=()=>{const active=matches();head.hidden=!active;guide.hidden=!active;};
 const observer=new MutationObserver(sync);
 observer.observe(body,{attributes:true,attributeFilter:['data-route','data-analytics-tool','data-quick-image','class']});
 for(const id of ['panel-image','quickPage','premium-work','workspaceGrid','aiPhotoStudio']){const el=$(id);if(el)observer.observe(el,{attributes:true,attributeFilter:['hidden','class']});}
 $('proPhotoMode')?.addEventListener('change',sync);
 try{document.querySelector('.premium-tool[data-mode="resize"]')?.click();}finally{delete body.dataset.seoLoading;sync();}
})();

}
;
if(document.body.dataset.ssPage==="image-upscaler.html"){

(()=>{
 const body=document.body,head=document.getElementById('ssSeoHead'),guide=document.getElementById('ssSeoGuide');
 const route="tool",mode="upscale";
 const $=id=>document.getElementById(id);
 const matches=()=>{
   if(body.dataset.route!==route)return false;
   if(body.classList.contains('ss-lab-mode')||body.classList.contains('ss-mastering'))return false;
   if(route==='tool')return !body.dataset.quickImage && body.dataset.analyticsTool===mode && $('proPhotoMode')?.value===mode && $('panel-image')?.hidden===false && $('quickPage')?.hidden===false && $('premium-work')?.hidden===false;
   if(route==='photo')return !$('aiPhotoStudio').classList.contains('hidden');
   return !$('workspaceGrid').classList.contains('hidden');
 };
 const sync=()=>{const active=matches();head.hidden=!active;guide.hidden=!active;};
 const observer=new MutationObserver(sync);
 observer.observe(body,{attributes:true,attributeFilter:['data-route','data-analytics-tool','data-quick-image','class']});
 for(const id of ['panel-image','quickPage','premium-work','workspaceGrid','aiPhotoStudio']){const el=$(id);if(el)observer.observe(el,{attributes:true,attributeFilter:['hidden','class']});}
 $('proPhotoMode')?.addEventListener('change',sync);
 try{document.querySelector('.premium-tool[data-mode="upscale"]')?.click();}finally{delete body.dataset.seoLoading;sync();}
})();

}
;
if(document.body.dataset.ssPage==="mp3-cutter.html"){

(()=>{
 const body=document.body,head=document.getElementById('ssSeoHead'),guide=document.getElementById('ssSeoGuide');
 const route="cutter",mode=null;
 const $=id=>document.getElementById(id);
 const matches=()=>{
   if(body.dataset.route!==route)return false;
   if(body.classList.contains('ss-lab-mode')||body.classList.contains('ss-mastering'))return false;
   if(route==='tool')return !body.dataset.quickImage && body.dataset.analyticsTool===mode && $('proPhotoMode')?.value===mode && $('panel-image')?.hidden===false && $('quickPage')?.hidden===false && $('premium-work')?.hidden===false;
   if(route==='photo')return !$('aiPhotoStudio').classList.contains('hidden');
   return !$('workspaceGrid').classList.contains('hidden');
 };
 const sync=()=>{const active=matches();head.hidden=!active;guide.hidden=!active;};
 const observer=new MutationObserver(sync);
 observer.observe(body,{attributes:true,attributeFilter:['data-route','data-analytics-tool','data-quick-image','class']});
 for(const id of ['panel-image','quickPage','premium-work','workspaceGrid','aiPhotoStudio']){const el=$(id);if(el)observer.observe(el,{attributes:true,attributeFilter:['hidden','class']});}
 $('proPhotoMode')?.addEventListener('change',sync);
 try{window.ssRoute?.("cutter",false,true);}finally{delete body.dataset.seoLoading;sync();}
})();

}
;
if(document.body.dataset.ssPage==="remove-background.html"){

(()=>{
 const body=document.body,head=document.getElementById('ssSeoHead'),guide=document.getElementById('ssSeoGuide');
 const route="tool",mode="background";
 const $=id=>document.getElementById(id);
 const matches=()=>{
   if(body.dataset.route!==route)return false;
   if(body.classList.contains('ss-lab-mode')||body.classList.contains('ss-mastering'))return false;
   if(route==='tool')return !body.dataset.quickImage && body.dataset.analyticsTool===mode && $('proPhotoMode')?.value===mode && $('panel-image')?.hidden===false && $('quickPage')?.hidden===false && $('premium-work')?.hidden===false;
   if(route==='photo')return !$('aiPhotoStudio').classList.contains('hidden');
   return !$('workspaceGrid').classList.contains('hidden');
 };
 const sync=()=>{const active=matches();head.hidden=!active;guide.hidden=!active;};
 const observer=new MutationObserver(sync);
 observer.observe(body,{attributes:true,attributeFilter:['data-route','data-analytics-tool','data-quick-image','class']});
 for(const id of ['panel-image','quickPage','premium-work','workspaceGrid','aiPhotoStudio']){const el=$(id);if(el)observer.observe(el,{attributes:true,attributeFilter:['hidden','class']});}
 $('proPhotoMode')?.addEventListener('change',sync);
 try{document.querySelector('.premium-tool[data-mode="background"]')?.click();}finally{delete body.dataset.seoLoading;sync();}
})();

}
;
if(document.body.dataset.ssPage==="video-compressor.html"){

(()=>{
 const body=document.body,head=document.getElementById('ssSeoHead'),guide=document.getElementById('ssSeoGuide');
 const route="video",mode=null;
 const $=id=>document.getElementById(id);
 const matches=()=>{
   if(body.dataset.route!==route)return false;
   if(body.classList.contains('ss-lab-mode')||body.classList.contains('ss-mastering'))return false;
   if(route==='tool')return !body.dataset.quickImage && body.dataset.analyticsTool===mode && $('proPhotoMode')?.value===mode && $('panel-image')?.hidden===false && $('quickPage')?.hidden===false && $('premium-work')?.hidden===false;
   if(route==='photo')return !$('aiPhotoStudio').classList.contains('hidden');
   return !$('workspaceGrid').classList.contains('hidden');
 };
 const sync=()=>{const active=matches();head.hidden=!active;guide.hidden=!active;};
 const observer=new MutationObserver(sync);
 observer.observe(body,{attributes:true,attributeFilter:['data-route','data-analytics-tool','data-quick-image','class']});
 for(const id of ['panel-image','quickPage','premium-work','workspaceGrid','aiPhotoStudio']){const el=$(id);if(el)observer.observe(el,{attributes:true,attributeFilter:['hidden','class']});}
 $('proPhotoMode')?.addEventListener('change',sync);
 try{window.ssRoute?.("video",false,true);}finally{delete body.dataset.seoLoading;sync();}
})();

}
;
if(document.body.dataset.ssPage==="video-to-gif.html"){

(()=>{
 const body=document.body,head=document.getElementById('ssSeoHead'),guide=document.getElementById('ssSeoGuide');
 const route="gif",mode=null;
 const $=id=>document.getElementById(id);
 const matches=()=>{
   if(body.dataset.route!==route)return false;
   if(body.classList.contains('ss-lab-mode')||body.classList.contains('ss-mastering'))return false;
   if(route==='tool')return !body.dataset.quickImage && body.dataset.analyticsTool===mode && $('proPhotoMode')?.value===mode && $('panel-image')?.hidden===false && $('quickPage')?.hidden===false && $('premium-work')?.hidden===false;
   if(route==='photo')return !$('aiPhotoStudio').classList.contains('hidden');
   return !$('workspaceGrid').classList.contains('hidden');
 };
 const sync=()=>{const active=matches();head.hidden=!active;guide.hidden=!active;};
 const observer=new MutationObserver(sync);
 observer.observe(body,{attributes:true,attributeFilter:['data-route','data-analytics-tool','data-quick-image','class']});
 for(const id of ['panel-image','quickPage','premium-work','workspaceGrid','aiPhotoStudio']){const el=$(id);if(el)observer.observe(el,{attributes:true,attributeFilter:['hidden','class']});}
 $('proPhotoMode')?.addEventListener('change',sync);
 try{window.ssRoute?.("gif",false,true);}finally{delete body.dataset.seoLoading;sync();}
})();

}
;
if(document.body.dataset.ssPage==="video-to-mp3.html"){

(()=>{
 const body=document.body,head=document.getElementById('ssSeoHead'),guide=document.getElementById('ssSeoGuide');
 const route="extract",mode=null;
 const $=id=>document.getElementById(id);
 const matches=()=>{
   if(body.dataset.route!==route)return false;
   if(body.classList.contains('ss-lab-mode')||body.classList.contains('ss-mastering'))return false;
   if(route==='tool')return !body.dataset.quickImage && body.dataset.analyticsTool===mode && $('proPhotoMode')?.value===mode && $('panel-image')?.hidden===false && $('quickPage')?.hidden===false && $('premium-work')?.hidden===false;
   if(route==='photo')return !$('aiPhotoStudio').classList.contains('hidden');
   return !$('workspaceGrid').classList.contains('hidden');
 };
 const sync=()=>{const active=matches();head.hidden=!active;guide.hidden=!active;};
 const observer=new MutationObserver(sync);
 observer.observe(body,{attributes:true,attributeFilter:['data-route','data-analytics-tool','data-quick-image','class']});
 for(const id of ['panel-image','quickPage','premium-work','workspaceGrid','aiPhotoStudio']){const el=$(id);if(el)observer.observe(el,{attributes:true,attributeFilter:['hidden','class']});}
 $('proPhotoMode')?.addEventListener('change',sync);
 try{window.ssRoute?.("extract",false,true);}finally{delete body.dataset.seoLoading;sync();}
})();

}
;

(()=>{const $=id=>document.getElementById(id),q=(s,r=document)=>r.querySelector(s),body=document.body;
const split=$('quickMinutes'),wrap=document.createElement('label');wrap.className='ss-split-control';wrap.innerHTML='<strong>Length of each part · <output id="ssSplitValue">5 min</output></strong><small>Choose 1–15 minutes per WAV clip</small>';split.before(wrap);wrap.append(split);const updateSplit=()=>{wrap.hidden=split.hidden;$('ssSplitValue').textContent=split.value+' min';};new MutationObserver(updateSplit).observe(split,{attributes:true,attributeFilter:['hidden']});split.addEventListener('input',updateSplit);updateSplit();
const help={merge:['Merge audio','Add two or more clips, check their order, then merge into one WAV.','Mono WAV · 44.1 kHz','15 min combined'],split:['Split audio','Select one recording, choose the length of each part, then download the ZIP.','Mono WAV parts','15 min input'],noise:['Noise reduction','Listen to the original first. This tool reduces steady background noise and low-level rumble; it is not AI voice isolation.','Local audio','10 min / 50 MB'],video:['Merge video','Choose clips in order. The browser joins them in real time; keep this tab open.','Local video','150 MB combined']};
const refs={merge:'quickAudioFiles',noise:'proAudio',video:'proVideo'},boxes={},urls=new Map();let active='';const clock=n=>Number.isFinite(n)?Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0'):'—';
for(const [key,id] of Object.entries(refs)){const input=$(id),panel=input.closest('.premium-panel'),details=document.createElement('section'),hint=document.createElement('section');details.className='ss-quick-details';details.hidden=true;hint.className='ss-tool-help';panel.append(hint);input.closest('.quick-filebox').after(details);boxes[key]={input,details,hint};input.addEventListener('change',()=>render(key));}
function clean(key){const x=boxes[key];if(!x)return;x.controller?.abort();if(x.resultUrl)URL.revokeObjectURL(x.resultUrl);x.resultUrl=null;x.result?.remove();x.result=null;x.details.querySelectorAll('audio,video').forEach(m=>{m.pause();m.removeAttribute('src');m.load()});for(const u of urls.get(key)||[])URL.revokeObjectURL(u);urls.set(key,[]);x.details.replaceChildren();x.details.hidden=true;}
function render(key){clean(key);const {input,details}=boxes[key],files=[...input.files];if(!files.length)return;details.hidden=false;const title=document.createElement('strong');title.textContent=files.length+' file'+(files.length===1?'':'s')+' selected · '+(files.reduce((n,f)=>n+f.size,0)/1048576).toFixed(2)+' MB';details.append(title);const list=document.createElement('ol');files.forEach((f,i)=>{const li=document.createElement('li');li.textContent=f.name+' · '+(f.size/1048576).toFixed(2)+' MB';if(files.length>1){for(const [delta,label] of [[-1,'↑'],[1,'↓']]){const b=document.createElement('button');b.type='button';b.className='btn-secondary';b.textContent=label;b.setAttribute('aria-label',`Move file ${i+1} ${delta<0?'up':'down'}`);b.disabled=i+delta<0||i+delta>=files.length;b.onclick=()=>{if(!$('proCancel').disabled)return;const items=[...input.files];[items[i],items[i+delta]]=[items[i+delta],items[i]];try{const dt=new DataTransfer();items.forEach(x=>dt.items.add(x));input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));}catch(_){}};li.append(b)}}list.append(li)});details.append(list);const media=document.createElement(key==='video'?'video':'audio');media.controls=true;media.preload='metadata';media.playsInline=true;const url=URL.createObjectURL(files[0]);urls.set(key,[url]);media.src=url;details.append(media);const meta=document.createElement('p');meta.textContent='Preview first selected file';details.append(meta);const refresh=()=>{if(!Number.isFinite(media.duration))return;meta.textContent='First file · '+clock(media.duration)+(key==='merge'&&active==='split'?' · '+Math.ceil(media.duration/(Number(split.value)*60))+' estimated parts':'');};media.addEventListener('loadedmetadata',refresh);if(key==='merge')split.addEventListener('input',refresh,{signal:((()=>{boxes[key].controller?.abort();boxes[key].controller=new AbortController();return boxes[key].controller})()).signal});}
function sync(){const title=$('quickPageTitle').textContent.toLowerCase();const next=body.dataset.route==='tool'?({'split audio':'split','merge audio':'merge','noise reduction':'noise','merge video':'video'}[title]||''):'';if(next===active)return;for(const key of Object.keys(boxes))clean(key);active=next;const key=active==='split'?'merge':active;if(!boxes[key])return;const {input,hint}=boxes[key],h=help[active];hint.innerHTML=`<strong>${h[0]} · quick guide</strong><p>${h[1]}</p><div class="ss-pills"><span>${h[2]}</span><span>${h[3]}</span></div>`;if(key==='merge'){$('panel-merge').querySelector('p').textContent=active==='split'?'Split one recording into equal-length clips.':'Choose audio files in the order you want them merged.';input.closest('.quick-filebox').querySelector('strong').textContent=active==='split'?'Choose one audio file':'Choose audio files';}if(input.files.length)render(key);}
window.ssQuickAudioResult=(blob,name)=>{const key=active==='noise'?'noise':'merge',x=boxes[key];if(!x)return;if(x.resultUrl)URL.revokeObjectURL(x.resultUrl);x.result?.remove();x.resultUrl=URL.createObjectURL(blob);const section=document.createElement('section');section.className='ss-quick-details';const strong=document.createElement('strong');strong.textContent='Output · '+(blob.size/1048576).toFixed(2)+' MB';const a=document.createElement('audio');a.controls=true;a.preload='metadata';a.src=x.resultUrl;const link=document.createElement('a');link.className='btn-secondary';link.textContent='Download WAV again';link.href=x.resultUrl;link.download=name;section.append(strong,a,link);x.hint.before(section);x.result=section;};new MutationObserver(sync).observe(body,{attributes:true,attributeFilter:['data-route']});new MutationObserver(sync).observe($('quickPageTitle'),{childList:true,subtree:true});sync();
// Keep editable precision fields; offer a synchronized slider for suitable bounded values.
for(const [id,min,max,step,unit] of [['audioCustomKbps',24,320,8,' kbps'],['audioTargetVal',.05,50,.05,''],['videoTargetVal',.5,100,.5,' MB']]){const n=$(id);if(!n)continue;const label=document.createElement('label');label.className='ss-range-companion';const r=document.createElement('input');r.type='range';r.min=min;r.max=max;r.step=step;r.setAttribute('aria-label',id==='audioCustomKbps'?'Bitrate':id==='audioTargetVal'?'Audio target size':'Video target size');const out=document.createElement('small');label.append(r,out);(n.closest('.input-row')||n).after(label);const update=()=>{const v=Number(n.value);if(!Number.isFinite(v))return;const u=id==='audioTargetVal'?$('audioTargetUnit').value:id==='videoTargetVal'?$('videoTargetUnit').value:null;r.min=u==='KB'?1:min;r.step=u==='KB'?1:step;r.max=Math.max(u==='KB'?max*1024:max,v);r.value=v;out.textContent='Selected: '+v+(u?' '+u:unit)+' · fine-tune using the field above';};r.addEventListener('input',()=>{if(!$('cancelProcessBtn').classList.contains('hidden')){update();return;}n.value=r.value;n.dispatchEvent(new Event('input',{bubbles:true}));});n.addEventListener('input',update);n.addEventListener('change',update);$('audioTargetUnit')?.addEventListener('change',update);$('videoTargetUnit')?.addEventListener('change',update);document.addEventListener('click',()=>requestAnimationFrame(update));update();}
// Add speed sliders that retain the existing supported rates and processing listeners.
for(const id of ['audioSpeedSelect','videoSpeedSelect']){const s=$(id);if(!s)continue;const l=document.createElement('label');l.className='ss-range-companion';const r=document.createElement('input'),out=document.createElement('small');r.type='range';r.min=0;r.max=s.options.length-1;r.step=1;r.setAttribute('aria-label','Playback speed');l.append(r,out);l.classList.add('ss-speed-companion');s.after(l);const update=()=>{r.value=s.selectedIndex;out.textContent=s.selectedOptions[0]?.textContent||'';};r.addEventListener('input',()=>{if(!$('cancelProcessBtn').classList.contains('hidden')){update();return;}s.selectedIndex=Number(r.value);s.dispatchEvent(new Event('change',{bubbles:true}));s.dispatchEvent(new Event('input',{bubbles:true}));update();});s.addEventListener('change',update);document.addEventListener('click',()=>requestAnimationFrame(update));s.style.display='none';update();}
})();
;

(()=>{
 const root=document.body;
 function cloudRoute(){if(root.dataset.route==='photo'||(root.dataset.route==='tool'&&['background','upscale'].includes(document.getElementById('proPhotoMode')?.value)))ssWarmFirebase();}
 new MutationObserver(cloudRoute).observe(root,{attributes:true,attributeFilter:['data-route','data-analytics-tool']});
 cloudRoute();
 let hint=false;try{hint=localStorage.getItem('ss_auth_hint')==='1'||sessionStorage.getItem('ss_auth_redirect')==='1';}catch(_){}
 if(hint)requestAnimationFrame(()=>setTimeout(ssWarmFirebase,0));
 function first(e){if(!e.isTrusted)return;document.removeEventListener('pointerdown',first,true);document.removeEventListener('keydown',first,true);ssWarmFirebase();}
 document.addEventListener('pointerdown',first,true);document.addEventListener('keydown',first,true);
 let loading=null;
 function loadPreviews(){if(root.dataset.route!=='photo'||root.classList.contains('image-only')||loading)return;loading=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='sonicshrink-previews-v2.js';s.onload=resolve;s.onerror=()=>{s.remove();reject(Error('Preview images unavailable'));};document.head.append(s);}).catch(()=>{loading=null;});}
 new MutationObserver(loadPreviews).observe(root,{attributes:true,attributeFilter:['data-route']});loadPreviews();
})();

;(()=>{const host=document.getElementById('idleOverview');if(host&&!document.getElementById('bentoPdfCard')){const card=document.createElement('div');card.style.gridColumn='1 / -1';card.style.minHeight='0';card.id='bentoPdfCard';card.className='bento-card';card.innerHTML=`<div><div class="bento-top"><div class="bento-icon" style="background:#f9e1e8;color:#a53e64"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 2h9l5 5v15H5zM14 2v6h5M8 13h8M8 17h8"/></svg></div></div><h3>PDF Studio</h3><p>Merge, protect, repair &amp; OCR</p></div><a class="bento-cta" href="/pdf-studio.html" style="text-decoration:none">Open studio ↗</a>`;host.append(card)};for(const id of ['aiPhotoPreview','aiCompareStage','starPicker','reviewsGrid']){const el=document.getElementById(id);if(el&&el.hasAttribute('aria-label')&&!el.hasAttribute('role'))el.setAttribute('role','group')}})();

;(()=>{const st=document.createElement('style');st.textContent=`
@keyframes ssLiveEncodeWave{0%,100%{transform:scaleY(.27);opacity:.65}50%{transform:scaleY(1);opacity:1}}
#ssOutWaveBars .ss-wave-bar{height:92%;transform:scaleY(.34);animation:none;transform-origin:center}
body.ss-processing #ssOutWaveBars.pulse-burst .ss-wave-bar{animation:ssLiveEncodeWave .9s ease-in-out infinite;animation-delay:calc(var(--w,0)*-.055s)}
@media(prefers-reduced-motion:reduce){body.ss-processing #ssOutWaveBars.pulse-burst .ss-wave-bar{animation:none!important}}
body.ss-processing .progress-fill,body.ss-processing .brand-logo,body.ss-processing .pro-badge,body.ss-processing .colorful-upload-badge,body.ss-processing .mini-drop-bar{animation:none!important}
body.ss-processing .card,body.ss-processing .topbar,body.ss-processing .premium-nav,body.ss-processing .mobile-sticky-cta-wrap{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
@media(max-width:760px){body{background-attachment:scroll!important}.card,.dropzone-card,.bento-card,.modern-tabs-card,.reviews-section{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}}
`;document.head.append(st);for(const id of ['sourceAudioPlayer','sourceVideoPlayer','outAudioPlayer','outVideoPlayer']){const el=document.getElementById(id);if(el)el.preload='metadata';}})();

;(()=>{const link=document.getElementById('bentoPdfCard');if(!link)return;let requested=false;function warm(){if(requested||navigator.connection?.saveData||/2g/.test(navigator.connection?.effectiveType||''))return;requested=true;const p=document.createElement('link');p.rel='prefetch';p.href=link.href;document.head.append(p);}link.addEventListener('pointerenter',warm,{passive:true});link.addEventListener('focus',warm);})();

;(()=>{
'use strict';
const $=id=>document.getElementById(id),q=s=>document.querySelector(s);
if(!window.ssFindTools)return;
const {tools,openTool}=window.ssFindTools;
const make=(tag,cls,html='')=>{const e=document.createElement(tag);e.className=cls;e.innerHTML=html;return e};
const svg=p=>'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+p+'"/></svg>';

$('accountBtn').setAttribute('aria-label','Sign in or manage account');
const search=make('div','search13 home-only-section','<label>'+svg('M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6')+'<input type="search" placeholder="Search tools, e.g. trim or OCR" aria-label="Search tools"></label><div hidden></div>');
const title=q('.premium-heading'),find=make('button','find14',svg('M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6'));
find.setAttribute('aria-label','Search tools');find.setAttribute('aria-expanded','false');title.append(find);title.after(search);search.hidden=true;
find.onclick=()=>{search.hidden=!search.hidden;find.setAttribute('aria-expanded',String(!search.hidden));if(!search.hidden)input.focus();else clear()};
const input=search.querySelector('input'),results=search.lastElementChild;
const docs={merge:'Merge PDF',split:'Split PDF',compress:'Compress PDF',ocr:'Scanned PDF OCR',repair:'Repair PDF',unlock:'Unlock PDF',lock:'Lock PDF',batch:'Batch split PDF',watermark:'Watermark PDF',organize:'Organize PDF',number:'PDF page numbers',imgpdf:'Images to PDF',pdfimg:'PDF to images',rotate:'Rotate PDF',remove:'Remove PDF pages',blank:'Insert blank PDF page',text:'Extract PDF text',reverse:'Reverse PDF pages',odd:'Odd or even PDF pages',docx:'PDF to Word (text)'};
function clear(){results.hidden=true;input.value='';results.replaceChildren()}
input.oninput=()=>{
 const words=input.value.toLowerCase().trim().split(/\s+/);results.replaceChildren();results.hidden=!words[0];if(results.hidden)return;
 const add=(label,desc,run)=>{if(!words.every(w=>(label+' '+desc).toLowerCase().includes(w)))return;
 const b=make('button','',label+' ↗');b.type='button';b.onclick=()=>{clear();search.hidden=true;find.setAttribute('aria-expanded','false');run()};results.append(b)};
 for(const [k,name] of [['audio','Audio Studio'],['video','Video Studio'],['photo','AI Photo Studio'],['image','Image Studio']])add(name,'',()=>window.ssShowDirectory(k));
 Object.entries(tools).forEach(([k,t])=>add(t[0],t[1],()=>openTool(k)));
 Object.entries(docs).forEach(([k,label])=>add(label,'document',()=>location.href='/pdf-studio.html#'+k));
 if(!results.childElementCount)results.textContent='No tools found. Try “video” or “PDF”.';
};
input.onkeydown=e=>{if(e.key==='Escape')clear();if(e.key==='Enter')results.querySelector('button')?.click()};
document.addEventListener('click',e=>{if(!search.contains(e.target)&&!find.contains(e.target)&&!search.hidden){clear();search.hidden=true;find.setAttribute('aria-expanded','false')}});
const image=make('div','bento-card','<div><div class="bento-top"><div class="bento-icon">'+svg('M4 3h16q1 0 1 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 1-2Zm0 14 5-5 4 4 3-3 5 5M16 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0')+'</div></div><h3>Image Studio</h3><p>Resize & edit</p></div><button class="bento-cta">Open studio ↗</button>');
image.id='studioImage13';image.onclick=()=>window.ssShowDirectory('image');$('idleOverview').append(image);

const heading=q('#aiPhotoStudio .ai-studio-heading');
const photoMode=()=>{if(heading.lastChild)heading.lastChild.textContent=document.body.classList.contains('image-only')?' Image Studio':' AI Photo Studio'};
new MutationObserver(photoMode).observe(document.body,{attributes:true,attributeFilter:['class']});
$('ssStyleCredit').parentElement.classList.add('generation13');
$('ssLocalWorkspace').querySelector('details')?.removeAttribute('open');
const grid=$('reviewsGrid'),nav=make('div','reviewNav13','<button aria-label="Previous review">‹</button><span></span><button aria-label="Next review">›</button>');
grid.after(nav);
function sync(){
 const n=grid.children.length;nav.hidden=n<2||grid.scrollWidth<=grid.clientWidth+1;
 if(nav.hidden)return;
 const x=grid.scrollLeft,step=grid.children[1].offsetLeft-grid.children[0].offsetLeft;
 nav.firstElementChild.disabled=x<1;nav.lastElementChild.disabled=x+grid.clientWidth>=grid.scrollWidth-2;
 nav.children[1].textContent=(Math.round(x/Math.max(1,step))+1)+' / '+n;
}
nav.onclick=e=>{if(e.target.tagName==='BUTTON')grid.scrollBy({left:(e.target===nav.firstElementChild?-1:1)*(grid.children[1].offsetLeft-grid.children[0].offsetLeft),behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'})};
grid.addEventListener('scroll',sync,{passive:true});new MutationObserver(sync).observe(grid,{childList:true});
if(window.ResizeObserver)new ResizeObserver(sync).observe(grid);sync();
const timings=$('ssStageTimes'),details=make('details','time13','<summary>Processing details</summary>');timings.before(details);details.append(timings);
const result=$('resultBox'),progress=$('progressWrap');
function update(){const done=!result.classList.contains('hidden');$('workspaceGrid').classList.toggle('complete13',done);details.hidden=timings.hidden||!timings.textContent;if(!done)details.open=false}
const observer=new MutationObserver(update);observer.observe(result,{attributes:true,attributeFilter:['class']});observer.observe(timings,{attributes:true,childList:true});update();
const help=$('faqSection'),reviews=grid.closest('.reviews-section');if(help&&reviews)help.before(reviews);
const exportDock=$('aiExportDock'),advanced=make('details','export13','<summary>Export settings</summary>');
const children=[...exportDock.children];if(children.length>=4){exportDock.prepend(advanced);advanced.append(...children.slice(0,3))}
const styleGrid=q('#aiPhotoStudio .ss-style-grid');
$('ssStyleCategories').addEventListener('click',()=>styleGrid.scrollLeft=0);
$('ssStyleMore').addEventListener('click',()=>styleGrid.classList.toggle('expanded13',$('ssStyleMore').getAttribute('aria-expanded')==='true'));
$('ssStyleCategories').addEventListener('click',()=>styleGrid.classList.remove('expanded13'));
const jump=make('button','jump13','↑ Settings');jump.type='button';jump.onclick=()=>$('studioHeading').scrollIntoView({block:'start',behavior:'auto'});result.append(jump);
})();

;(()=>{
 const body=document.body,h=window.history;
 let key='',current={r:'home',depth:0},pending=false;
 const directory=r=>r.startsWith('directory-');
 function tone(r,k){
   const v=directory(r)?r.slice(10):k||r;
   body.dataset.tone=/^(audio|cutter|master|record|noise|merge|split|quickaudio)$/.test(v)?'audio':/^(video|mergevideo|extract|gif|quickvideo)$/.test(v)?'video':/^(compress|resize|image|filters|photoedit)$/.test(v)||body.classList.contains('image-only')?'image':/^(photo|background|upscale|product14|erase14)$/.test(v)?'photo':'more';
 }
 function save(s,push=false){
  current=s;
  try{h[push?'pushState':'replaceState']({...h.state,sonic15:s},'')}catch(_){}
 }
 function sync(){
  const r=body.dataset.route||'home';
  if(r==='home'||directory(r))key='';
  if(r==='tool'&&!key&&body.dataset.quickImage)key='compress';
  tone(r,key);
  if(!h?.pushState||pending||current.r===r&&key===current.key)return;
  const depth=r==='home'?0:directory(r)?1:directory(current.r)||current.depth===2?2:1;
  const next={r,depth,key};
  if(depth<current.depth){
    pending=true;h.go(depth-current.depth);return;
  }
  save(next,depth>current.depth);
 }
 window.ssKey15=k=>{key=k};
 new MutationObserver(sync).observe(body,{attributes:true,attributeFilter:['data-route']});
 if(!h?.pushState){sync();return}
 const prior=h.state?.sonic15;
 if(prior)current=prior;else save({r:'home',depth:0,key:''});
 function restore(s){
  key=s.key||'';
  if(directory(s.r))return window.ssShowDirectory(s.r.slice(10));
  if(key&&window.ssFindTools.tools[key]){window.ssFindTools.openTool(key);return body.dataset.route===s.r}
  return window.ssRoute(s.r,true,true)
 }
 window.addEventListener('popstate',e=>{
   const target=e.state?.sonic15;
   if(pending){pending=false;save({r:body.dataset.route,depth:target?.depth||0,key});return}
   if(!target)return;
   const old=current;
   if(target.r===old.r&&target.key===old.key)return;
   if(!restore(target)){key=old.key;save(old,true);return}
   current=target;tone(target.r,key);
 });
 if(prior&&prior.r!=='home'&&body.dataset.route==='home')restore(prior);
 sync();
})();
