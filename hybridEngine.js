// Privacy-first routing. Smart mode never uploads based on device hints alone.
(() => {
  'use strict';
  const MiB = 1048576;
  function suggest(files, kind, limit, canUseCloud = true) {
    if (!files.length) return {cloud:false, note:'Choose files to see a recommendation. Uploads need your approval.'};
    if (!canUseCloud) return {cloud:false, note:'Local keeps these settings. Your files stay on this device.'};
    if (files.some(f=>f.size >= limit * MiB || !f.size)) return {cloud:false, note:'Local recommended. A file is outside the cloud size limit.'};
    const net = navigator.connection;
    if (navigator.onLine === false || net?.saveData || /(^|-)2g$/.test(net?.effectiveType || '')) {
      return {cloud:false, note:'Local recommended to save data on this connection.'};
    }
    const low = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
    const total = files.reduce((n, f)=>n+f.size,0);
    const threshold = {audio:20,video:16,pdf:10}[kind] * (low ? 0.5 : 1);
    const heavy = total >= threshold * MiB || (kind==='video' && low && total>=4*MiB);
    return heavy ? {cloud:true, note:'Cloud recommended to reduce work on this device. You will be asked first.'}
      : {cloud:false, note:'Local recommended for this job. No file upload.'};
  }
  function ask(kind, count, details='', signal) {
    if (signal?.aborted) return Promise.reject(new DOMException('Cancelled.','AbortError'));
    if (!window.HTMLDialogElement || !HTMLDialogElement.prototype.showModal) return Promise.resolve(false);
    const el=document.createElement('dialog');
    el.className='ss-route-dialog';
    el.setAttribute('aria-labelledby','ss-prompt-title');
    el.setAttribute('aria-describedby','ss-prompt-details');
    el.innerHTML='<form method="dialog"><h2 id="ss-prompt-title">Where should this run?</h2><p id="ss-prompt-details"></p><button value="cloud">Use Oracle Cloud</button><button value="local" autofocus>Keep on this device</button><button value="cancel">Cancel</button></form>';
    el.querySelector('p').textContent='Cloud can reduce work on this device. It uploads '+count+' full '+kind+' file'+(count===1?'':'s')+', including any unselected pages or clips. Busy servers may trigger up to two retries. '+details;
    document.body.append(el);
    return new Promise((resolve,reject)=>{
      const abort=()=>el.close('cancel');
      el.addEventListener('close',()=>{
        signal?.removeEventListener('abort',abort);
        const choice=el.returnValue;
        el.remove();
        if (signal?.aborted || !['local','cloud'].includes(choice)) reject(new DOMException('Cancelled.', 'AbortError'));
        else resolve(choice==='cloud');
      },{once:true});
      signal?.addEventListener('abort',abort,{once:true});
      try { el.showModal(); } catch { el.remove(); signal?.removeEventListener('abort',abort); resolve(false); }
    });
  }
  function mount(rootId, toggleId, label, recommendation) {
    const root=document.getElementById(rootId), toggle=document.getElementById(toggleId);
    const header=document.createElement('div');
    header.className='ss-hybrid-head';
    header.innerHTML='<span class="ss-engine-title"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 10-13h-8l1-7Z"/></svg> Processing</span><span class="ss-route-status"></span>';
    const group=document.createElement('div');
    group.className='ss-modes';group.setAttribute('role','group'); group.setAttribute('aria-label',label+' processing mode');
    const info=document.createElement('div');info.className='ss-decision';info.setAttribute('aria-live','polite');
    const badge=header.lastElementChild;
    const buttons=[];
    const icons={smart:'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z',local:'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2M11 18h2',cloud:'M6 19h12a4.5 4.5 0 0 0 .3-9 6.5 6.5 0 0 0-12.6-.6A4.8 4.8 0 0 0 6 19Z'};
    let mode='smart', forced=false;
    for (const key of Object.keys(icons)) {
      const button=document.createElement('button');button.type='button';button.dataset.engine=key;
      button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[key]+'"/></svg>'+key[0].toUpperCase()+key.slice(1);
      button.addEventListener('click',()=>{ if(!toggle.disabled && !forced && key!==mode) set(key,true); });
      group.append(button);buttons.push(button);
    }
    root.classList.add('ss-hybrid');
    root.prepend(header,group,info);
    function refresh() {
      const d=mode==='smart'?recommendation():null;
      root.dataset.engine=mode;
      group.hidden=forced;
      buttons.forEach(b=>b.setAttribute('aria-pressed',String(mode===b.dataset.engine)));
      info.hidden=mode==='cloud';
      info.textContent=mode==='local'?'Files stay on this device. Some tools load software on first use.':d?.note||'';
      badge.textContent=forced?'Cloud only':mode==='cloud'?'Oracle Cloud':d?.cloud?'Ask first':mode==='smart'&&!d?.ready?'Auto':'On device';
    }
    function set(key,dispatch=false) {
      mode=key;toggle.checked=key==='cloud';refresh();
      if(dispatch)toggle.dispatchEvent(new Event('change',{bubbles:true}));
    }
    function reset(cloudOnly=false) { forced=cloudOnly;set(forced?'cloud':'smart'); }
    reset();
    return {reset,refresh,get mode(){return mode;},candidate:()=>mode==='smart'&&recommendation().cloud};
  }
  window.ssHybrid=Object.freeze({suggest,ask,mount});
})();
