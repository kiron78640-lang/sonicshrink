import {api} from './studio-transfer.js';
import {providers,openAssistant} from './creative.js';

function rich(el,text){
    el.replaceChildren();
    for(const word of text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g)){
        const n=word.startsWith('**')?2:word.startsWith('`')?1:0;
        if(n){
            const span=document.createElement(n===2?'strong':'code');
            span.textContent=word.slice(n,-n);el.append(span);
        }else el.append(document.createTextNode(word));
    }
}

export function conversation({sheet,composer,messages,button,bubble,reply,input,reset,send,restoreTools}){
    input.maxLength=2400;
    const tools=document.createElement('div');tools.className='chat-controls';
    let turns=[],current,provider='',last='',dialogId=0;
    const mode=button('On device',async()=>{
        if(provider){provider='';mode.textContent='On device';turns=[];return}
        const available=await providers();
        if(!sheet.open)return;
        for(const p of ['groq','gemini']){
            if(available[p]&&confirm('Send future text and up to 4 prior turns from this session to '+p+'? Do not include confidential information. Closing the sheet resets consent.')){
                provider=p;turns=[];mode.textContent=p+' • turn off';return;
            }
        }
        bubble('Local guide active. Cloud chat requires an available, verified free provider and your consent.');
    });
    const stop=button('Stop',()=>current?.abort());stop.hidden=true;
    const again=button('Retry',()=>{if(last&&!current)ask(last,true)});again.hidden=true;
    const newChat=button('New chat',()=>{
        prompts.hidden=false;current?.abort();dialogId++;last='';turns=[];reset();messages.replaceChildren();again.hidden=true;
        input.value='';sessionStorage.removeItem('ss-chat-v1');input.focus();
    });
    const attach=button('Files',()=>{
        const row=bubble('Choose a workspace. Review each file before sending.');
        for(const [name,action] of [['Photo',()=>openAssistant('describe')],['PDF',()=>openAssistant('question')],['Write',()=>openAssistant('captions')],['Audio',()=>location.assign('/?action=batch-txt')]]){
            row.append(button(name,()=>{sheet.close();action()}));
        }
        messages.scrollTop=messages.scrollHeight;
    });
    const prompts=document.createElement('div');
    prompts.className='chat-controls suggested';
    for(const [name,task] of [['Ask a PDF','question'],['Describe photo','describe'],['Write captions','captions']]){
        prompts.append(button(name,()=>{sheet.close();openAssistant(task)}));
    }
    tools.append(mode,attach,newChat,again,stop);composer.before(prompts,tools);
    function copy(row,text){
        const b=button('Copy',async()=>{
            try{await navigator.clipboard.writeText(text);b.textContent='Copied'}catch{b.textContent='Select text to copy'}
        });b.className='chat-action';row.append(b);
    }
    function history(){
        try{
            const rows=[...messages.children].slice(-20).map(row=>[row.classList.contains('user-bubble'),row.firstChild?.textContent?.slice(0,4000),[...row.querySelectorAll('[data-action]')].map(b=>b.dataset.action)]);
            sessionStorage.setItem('ss-chat-v1',JSON.stringify(rows));
        }catch{}
    }
    try{
        for(const [user,text,ids] of JSON.parse(sessionStorage.getItem('ss-chat-v1')||'[]').slice(-20)){
            if(typeof text!=='string'||!text)continue;
            const row=bubble(text,user);
            if(user)last=text;
            else{
                if(Array.isArray(ids))restoreTools(row,ids.slice(0,3));
                copy(row,text);
            }
        }
    }catch{}
    if(last){again.hidden=false;prompts.hidden=true}
    async function ask(value,regenerate=false){
        if(!value||current)return;
        prompts.hidden=true;
        const id=dialogId;
        if(!regenerate)bubble(value,true);
        last=value;again.hidden=false;
        const bn=/[\u0980-\u09ff]/.test(value),hi=/[\u0900-\u097f]/.test(value);
        if(!provider){
            if(/how are you|কেমন আছ|कैसे हो/i.test(value))bubble(bn?'ভালো আছি! আজ কী বানাতে চাও?':hi?'मैं ठीक हूँ। आज क्या बनाना है?':'Doing well! What are we making today?');
            else if(/^(hi|hello|হাই|হ্যালো|नमस्ते)[!. ]*$/i.test(value))bubble(bn?'হ্যালো! ছবি, ভিডিও বা PDF নিয়ে সাহায্য লাগবে?':hi?'नमस्ते! फोटो, वीडियो या PDF में मदद चाहिए?':'Hello! Try “compress video” or “passport photo”.');
            else reply(value);
            const row=messages.lastElementChild;
            if(row)copy(row,row.firstChild?.textContent||row.textContent);
            history();messages.scrollTop=messages.scrollHeight;return;
        }
        const requestTurns=[...(regenerate&&turns.at(-2)?.content===value?turns.slice(0,-2):turns).slice(-8),{role:'user',content:value}];
        const response=bubble('…'),body=document.createElement('span');
        response.replaceChildren(body);
        response.setAttribute('aria-busy','true');
        const controller=current=new AbortController();
        stop.hidden=false;send.disabled=mode.disabled=again.disabled=true;
        let text='',done=false;
        try{
            const res=await fetch(api+'/chat',{method:'POST',headers:{'Content-Type':'application/json'},
                signal:AbortSignal.any([controller.signal,AbortSignal.timeout(40000)]),
                body:JSON.stringify({provider,consent:provider,turns:requestTurns})});
            if(!res.ok)throw Error('Unavailable');
            const reader=res.body.pipeThrough(new TextDecoderStream()).getReader();
            let buffer='';
            while(true){
                const part=await reader.read();if(part.done)break;
                buffer+=part.value;
                const lines=buffer.split('\n');buffer=lines.pop();
                for(const line of lines){
                    const event=JSON.parse(line);
                    if(event.error)throw Error();
                    if(event.delta){response.removeAttribute('aria-busy');text+=event.delta}
                    if(event.done)done=true;
                }
                body.textContent=text;messages.scrollTop=messages.scrollHeight;
            }
            if(!done||!text||id!==dialogId||controller.signal.aborted)throw Error();
            rich(body,text);copy(response,text);
            turns=[...requestTurns,{role:'assistant',content:text.slice(0,4000)}].slice(-8);
        }catch{
            if(id===dialogId){
                if(controller.signal.aborted)body.textContent=text+' · Stopped';
                else{
                    provider='';mode.textContent='On device';turns=[];
                    body.textContent=text+' · Cloud unavailable. Using the local guide.';
                    reply(value);
                }
            }
        }finally{
            response.removeAttribute('aria-busy');
            if(id===dialogId)history();
            stop.hidden=true;send.disabled=mode.disabled=again.disabled=false;
            current=null;messages.scrollTop=messages.scrollHeight;
        }
    }
    sheet.addEventListener('close',()=>{current?.abort();turns=[];provider='';mode.textContent='On device'});
    composer.onsubmit=e=>{e.preventDefault();if(current)return;const value=input.value.trim();input.value='';ask(value);input.focus()};
}
