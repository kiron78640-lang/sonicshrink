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
export const LIMITS = Object.freeze(Object.fromEntries(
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
export function validateFiles(endpoint, files) {
  check(routes.has(endpoint), 'Unknown SonicShrink endpoint.');
  const input = listOf(files);
  const [field, limit] = routes.get(endpoint);
  check(input.length, 'Select a file first.');
  if (field === 'pdfs') check(input.length >= 2 && input.length <= 4, 'Cloud merge needs 2 to 4 PDFs.');
  else check(input.length === 1, 'Choose one file per request.');
  for (const file of input) {
    check(file instanceof Blob && file.size > 0, 'Select a non-empty file.');
    // Multipart fileSize can fire as soon as this boundary is reached.
    check(file.size < LIMITS[endpoint], 'Choose a file under ' + limit + ' MiB for Cloud.');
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
      fields.push('lang'); choice('lang',['eng','ben']);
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

export function validateRequest({endpoint, files, fieldName, params}) {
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
function transmit(endpoint, body, ext, attempt, {signal, onProgress, timeoutMs}) {
  return new Promise((resolve, reject) => {
    checkAbort(signal);
    const xhr = new XMLHttpRequest();
    let settled = false, uploaded = false;
    const emit = (stage, percent) => {
      if (!settled && !signal?.aborted) notify(onProgress, {stage, percent, attempt});
    };
    const end = (err, value) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', abort);
      if (err) reject(err); else resolve(value);
    };
    const abort = () => { xhr.abort(); end(abortError()); };
    xhr.open('POST', API_BASE + endpoint, true);
    xhr.responseType = 'blob';
    xhr.timeout = timeoutMs;
    xhr.upload.onprogress = e => {
      if (e.lengthComputable && e.total && !uploaded) emit('uploading', Math.min(99, Math.floor(e.loaded * 100 / e.total)));
    };
    xhr.upload.onload = () => { uploaded = true; emit('uploading', 100); emit('processing', 100); };
    xhr.onprogress = e => {
      if (xhr.status === 200 && e.lengthComputable && e.total) emit('downloading', Math.floor(100 * e.loaded / e.total));
    };
    xhr.onabort = () => end(abortError());
    xhr.onerror = () => end(new Error('Cannot reach Cloud. Check your connection or use local mode.'));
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
        end(null, {blob, filename});
      } catch (error) { end(error); }
    };
    signal?.addEventListener('abort', abort, {once:true});
    emit('uploading', 0);
    if (!settled) try { xhr.send(body); } catch (err) { end(err); }
  });
}

export async function processMedia(input = {}) {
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
  for (let attempt = 1; ; attempt++) {
    try {
      const result = await transmit(endpoint, form, ext, attempt, {signal,onProgress,timeoutMs});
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
export function triggerDownload(blob, filename) {
  const ext = Object.keys(types).find(k => types[k] === blob?.type?.split(';')[0].toLowerCase());
  check(blob?.size && ext, 'Select a valid output to download.');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName(filename, ext);
  try { document.body.append(a); a.click(); }
  finally { a.remove(); setTimeout(() => URL.revokeObjectURL(url),60000); }
}
