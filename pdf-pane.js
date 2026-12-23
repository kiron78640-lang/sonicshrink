// Keep the editor's legacy IDs, shortcuts and PDF workers isolated. Only the
// outer document writes history, so a single Back closes each layer.
(() => {
  const home=document.getElementById('bentoPdfCard');
  if(!home || !['/','/index.html'].includes(location.pathname))return;
  let pendingFiles,openingTimer,pane,frame,ready=false,anchor,previousTitle,position=0,active=false,expiry;
  const path='/pdf-studio.html';
  function destroy(){
    clearTimeout(openingTimer);pendingFiles=null;
    pane?.remove();
    pane=frame=null;ready=false;
  }
  function prepare(){
    if(frame)return;
    pane=document.createElement('dialog');
    pane.className='document-pane';
    pane.setAttribute('aria-label','PDF Studio');
    frame=document.createElement('iframe');
    frame.title='PDF Studio';
    frame.dataset.documentPane='true';
    frame.src=path;
    const target=frame;
    frame.onload=()=>{
      if(target!==frame)return;
      clearTimeout(openingTimer);
      try{ready=typeof frame.contentWindow.ssDocumentView==='function'}catch{ready=false}
      if(!ready){
        if(active)location.replace(location.href);
        else destroy();
        return;
      }
      pane.querySelector('p').hidden=true;
      if(active)render();
    };
    const label=document.createElement('p');
    label.textContent='Opening PDF Studio…';
    label.setAttribute('role','status');
    pane.append(label,frame);
    pane.oncancel=e=>{e.preventDefault();back()};
    document.body.append(pane);
  }
  function render(){
    const route=history.state?.studioPDF;
    if(!route){
      if(!active)return;
      clearTimeout(openingTimer);pendingFiles=null;
      active=false;
      document.documentElement.dataset.restoringPdf='true';
      pane.close();
      document.documentElement.classList.remove('viewing-documents');
      document.title=previousTitle;
      anchor?.focus({preventScroll:true});
      requestAnimationFrame(()=>{if(!active)scrollTo(0,position);delete document.documentElement.dataset.restoringPdf});
      if(ready){
        const child=frame.contentWindow;
        const theme=child.document.documentElement.dataset.theme;
        if(theme && theme!==document.documentElement.dataset.theme)document.documentElement.dataset.theme=theme;
        if(child.ssDocumentDirty())destroy();
      }
      expiry=setTimeout(destroy,45000);
      return;
    }
    clearTimeout(expiry);
    if(!active){
      previousTitle=document.title;position=scrollY;
      anchor=document.activeElement;
      prepare();
      active=true;
      document.documentElement.classList.add('viewing-documents');
      pane.showModal();
      frame.focus();
      if(!ready)openingTimer=setTimeout(()=>{
        if(!active||ready)return;
        const label=pane.querySelector('p');
        label.textContent='PDF Studio is taking longer than usual. ';
        const close=document.createElement('button');
        close.textContent='Go back';close.onclick=back;
        label.append(close);
      },8000);
    }
    const key=route.tool;
    document.title=window.ssCatalog.routes[key?'pdf-studio.html?tool='+key:'pdf-studio.html']?.[0]||'PDF Studio';
    if(ready){
      const child=frame.contentWindow;
      child.document.documentElement.dataset.theme=document.documentElement.dataset.theme||'light';
      child.ssDocumentView(key);
      if(pendingFiles){
        const files=pendingFiles;pendingFiles=null;
        child.ssImport14(files);
      }
    }
  }
  function back(){
    if(!ready||!frame.contentWindow.ssPdfBusy14())history.back();
  }
  function open(tool=''){
    if(tool && !Object.hasOwn(window.ssCatalog.docs,tool))return false;
    const current=history.state?.studioPDF;
    const method=current?.tool?'replaceState':'pushState';
    const depth=current?.tool?current.depth:current?2:1;
    history[method]({...history.state,studioPDF:{tool,depth}},'',path+(tool?'?tool='+tool:''));
    render();
    return true;
  }
  window.ssDocumentPane={open,back,importFiles(files){
    if(active||!files.length)return false;
    pendingFiles=files;
    if(open(files.length>1?'merge':'compress'))return true;
    pendingFiles=null;return false;
  },exit:()=>history.go(-(history.state?.studioPDF?.depth||1))};
  addEventListener('popstate',e=>{
    if(!active&&!e.state?.studioPDF)return;
    if(active&&ready&&frame.contentWindow.ssPdfBusy14()){
      history.forward();
      return;
    }
    render();
  });
  addEventListener('click',e=>{
    if(e.defaultPrevented||e.button||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    const link=e.target.closest('a[href]');
    if(!link || link.target || link.origin!==location.origin || link.pathname!==path)return;
    if(open(link.hash.slice(1)||new URL(link.href).searchParams.get('tool')||'')){
      e.preventDefault();e.stopImmediatePropagation();
    }
  },true);
  if(!navigator.connection?.saveData&&!/2g/.test(navigator.connection?.effectiveType||'')){
    home.addEventListener('pointerenter',prepare,{once:true});
    home.addEventListener('focus',prepare,{once:true});
    if(!(navigator.deviceMemory<=2))setTimeout(()=>{
      if(document.visibilityState==='visible'&&document.body.dataset.route==='home')prepare();
    },1100);
  }
})();
