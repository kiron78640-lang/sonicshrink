// Share the same host selection as the local/cloud media router in processing.js.
export const api = sonicApiOrigin + '/v1';
export const chunkThreshold = 8 * 1024**2;
export async function request(url, options={}, timeout=90000) {
    const controller=new AbortController();
    const abort=()=>controller.abort();
    options.signal?.throwIfAborted();
    options.signal?.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(()=>controller.abort(new DOMException('Transfer timeout','TimeoutError')),timeout);
    try { return await fetch(url,{...options,signal:controller.signal}); }
    finally { clearTimeout(timer); options.signal?.removeEventListener('abort',abort); }
}

export async function submit(file,op,target,{progress,waitIfPaused,language,consent,height,captions,signal}) {
    const send=(url,options)=>request(url,{...options,signal});
    if (file.size < chunkThreshold) {
        const form = new FormData();
        form.append('file',file);
        form.append('op',op);
        for(const [key,value] of Object.entries({language,consent,height,captions}))if(value)form.append(key,value);
        if (target) form.append('target',target);
        return send(api+'/jobs',{method:'POST',body:form});
    }
    const transfer = api.replace(/\/v1$/, '/transfer/');
    const json = {'Content-Type':'application/json'};
    const block = 4*1024*1024;
    const storageKey = 'upload:'+JSON.stringify([file.name,file.size,file.lastModified,op,target,...(language?[language]:[])]);
    const previous = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
    let token = previous?.token;
    let offset = 0;
    const hashes = previous?.hashes || [];
    async function digest(chunk) {
        const bytes = await crypto.subtle.digest('SHA-256',await chunk.arrayBuffer());
        return Array.from(new Uint8Array(bytes)).join('.');
    }
    if (token) {
        const status=await send(transfer+'status',{headers:{'X-Sonic-Transfer':token},cache:'no-store'});
        if (status.ok) {
            offset=file.size-(await status.json()).remaining;
            // Reselecting another file with matching metadata must never mix two inputs.
            for (let position=0;position<offset;position+=block) {
                const actual=await digest(file.slice(position,position+block));
                if (hashes[position/block] !== actual) {
                    await send(transfer+'cancel',{method:'POST',headers:{'X-Sonic-Transfer':token}});
                    token=null;
                    break;
                }
            }
        } else if (status.status===409) token=null;
        else throw Error('Cannot resume transfer');
    }
    if (!token) {
        offset=0;
        hashes.length=0;
        const init = await send(transfer+'start',{method:'POST',headers:json,
            body:JSON.stringify({endpoint:'/v1/jobs',sizes:[file.size]})});
        if (!init.ok) return init;
        const session = await init.json();
        if (session.block !== block || !/^[a-f0-9]{64}$/.test(session.token)) throw Error('Invalid session');
        token=session.token;
    }
    const headers={'X-Sonic-Transfer':token};
    for (;offset<file.size;offset+=block) {
        await waitIfPaused();
        signal?.throwIfAborted();
        const chunk=file.slice(offset,offset+block);
        hashes[offset/block]=await digest(chunk);
        sessionStorage.setItem(storageKey,JSON.stringify({token,hashes}));
        for (let attempt=0;attempt<3;attempt++) {
            try {
                const part=await send(transfer+'part',{method:'POST',body:chunk,
                    headers:{...headers,'Content-Type':'application/octet-stream','X-Sonic-Index':'0','X-Sonic-Offset':String(offset)}});
                if (part.ok) break;
            } catch { /* The server may have received the part even if the response was lost. */ }
            signal?.throwIfAborted();
            await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)));
            const status=await send(transfer+'status',{headers,cache:'no-store'}).catch(()=>null);
            if (status?.ok) {
                const {remaining}=await status.json();
                if (remaining===file.size-offset-chunk.size) break;
                if (remaining!==file.size-offset) throw Error('Offset mismatch');
            }
            if (attempt===2) throw Error('Upload interrupted');
        }
        progress((offset+chunk.size)/file.size);
    }
    const response=await send(api+'/jobs',{method:'POST',headers:{...headers,...json},body:JSON.stringify({op,target,language,consent,height,captions})});
    if (response.ok) sessionStorage.removeItem(storageKey);
    return response;
}
