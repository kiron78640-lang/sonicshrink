if ('serviceWorker' in navigator) {
    const workers=navigator.serviceWorker;
    // Only refresh an untouched landing page. Never interrupt a file or chat.
    let untouched=!!workers.controller && location.pathname==='/' && !location.search;
    for(const event of ['pointerdown','keydown','drop','input','scroll']){
        addEventListener(event,()=>{untouched=false},{once:true,passive:true});
    }
    workers.addEventListener('controllerchange',()=>{
        if(untouched && document.body.dataset.route==='home' && !document.querySelector('dialog[open]')){
            untouched=false;
            location.reload();
        }
    });
    workers.register('/sw.js',{updateViaCache:'none'}).catch(()=>{
        console.warn('Offline cache unavailable');
    });
}
