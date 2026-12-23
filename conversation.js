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
    messages.setAttribute('role','log');
    messages.setAttribute('aria-live','polite');
    messages.setAttribute('aria-label','Shrinky conversation');
    const tools=document.createElement('div');tools.className='chat-controls';
    let turns=[],current,provider='',last='',dialogId=0;
    const mode=button('On device',async()=>{
        if(provider){provider='';mode.textContent='On device';turns=[];return}
        const available=await providers();
        if(!sheet.open)return;
        for(const p of ['groq','gemini']){
            if((p==='groq'?available.groqChat:available.gemini)&&confirm('Send future text and up to 4 prior turns from this session to '+p+'? Do not include confidential information. Closing the sheet resets consent.')){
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
        // Never leave a spent retry button on an offline help response.
        again.hidden=true;
        prompts.hidden=true;
        const id=dialogId;
        if(!regenerate)bubble(value,true);
        last=value;again.hidden=!provider;
        const bn=/[\u0980-\u09ff]/.test(value),hi=/[\u0900-\u097f]/.test(value);
        if(!provider){
            if(/how are you|কেমন আছ|कैसे हो/i.test(value))bubble(bn?'ভালো আছি! আজ কী বানাতে চাও?':hi?'मैं ठीक हूँ। आज क्या बनाना है?':'Doing well! What are we making today?');
            else if(/^(thanks?( you)?|thank you|ধন্যবাদ|शुक्रिया|धन्यवाद)[!. ]*$/i.test(value))bubble(bn?'স্বাগতম! আর কিছু সাহায্য লাগবে?':hi?'कोई बात नहीं! और कुछ मदद चाहिए?':"You're welcome! Anything else I can help with?");
            else if(/^(who are you|তুমি কে|তুই কে|तुम कौन हो)[?!. ]*$/i.test(value))bubble(bn?'আমি Shrinky। অডিও, ভিডিও, ছবি আর PDF-এর কাজের জন্য সঠিক টুল খুঁজে দিতে পারি।':hi?'मैं Shrinky हूँ। ऑडियो, वीडियो, फोटो और PDF के लिए सही टूल ढूँढने में मदद करता हूँ।':"I'm Shrinky, your on-device guide to audio, video, photos and PDF tools.");
            else if(/^(hi|hello|hey|good (morning|afternoon|evening)|হাই|হ্যালো|নমস্কার|नमस्ते)( shrinky)?[!. ]*$/i.test(value))bubble(bn?'হ্যালো! ছবি, ভিডিও বা PDF নিয়ে সাহায্য লাগবে?':hi?'नमस्ते! फोटो, वीडियो या PDF में मदद चाहिए?':'Hello! Try “compress video” or “passport photo”.');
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
        let text='',done=false,problem='';
        const waiting=bn?'উত্তর তৈরি হচ্ছে…':hi?'जवाब तैयार हो रहा है…':'Writing a reply…';
        body.textContent=waiting;
        try{
            const res=await fetch(api+'/chat',{method:'POST',headers:{'Content-Type':'application/json'},
                signal:AbortSignal.any([controller.signal,AbortSignal.timeout(40000)]),
                body:JSON.stringify({provider,consent:provider,turns:requestTurns})});
            if(!res.ok){
                if(res.status===429||res.status===503){
                    const seconds=Number(res.headers.get('Retry-After'));
                    problem=bn?'সেবা এখন ব্যস্ত।':hi?'सेवा अभी व्यस्त है।':'Provider busy.';
                    if(seconds>0&&seconds<=300)problem+=' '+(bn?'আবার চেষ্টা করুন':hi?'फिर प्रयास करें':'Retry in')+' '+seconds+'s.';
                }
                throw Error('Unavailable');
            }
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
                if(text){
                    const follow=messages.scrollHeight-messages.clientHeight-messages.scrollTop<70;
                    body.textContent=text;
                    if(follow)messages.scrollTop=messages.scrollHeight;
                }
            }
            if(!done||!text||id!==dialogId||controller.signal.aborted)throw Error();
            rich(body,text);copy(response,text);
            turns=[...requestTurns,{role:'assistant',content:text.slice(0,4000)}].slice(-8);
        }catch(error){
            if(id===dialogId){
                if(controller.signal.aborted)body.textContent=text+' · Stopped';
                else{
                    provider='';mode.textContent='On device';turns=[];again.hidden=true;input.value=value;
                    if(error?.name==='TimeoutError')problem=bn?'সময় শেষ।':hi?'समय समाप्त।':'Request timed out.';
                    const local=bn?'লোকাল গাইড চালু আছে।':hi?'स्थानीय गाइड चालू है।':'Using the local guide.';
                    body.textContent=[text,problem||'Cloud unavailable.',local].filter(Boolean).join(' ');
                    reply(value);
                }
            }
        }finally{
            response.removeAttribute('aria-busy');
            if(id===dialogId)history();
            stop.hidden=true;send.disabled=mode.disabled=again.disabled=false;
            current=null;
        }
    }
    sheet.addEventListener('close',()=>{current?.abort();turns=[];provider='';mode.textContent='On device'});
    composer.onsubmit=e=>{e.preventDefault();if(current)return;const value=input.value.trim();input.value='';ask(value);input.focus()};
}
