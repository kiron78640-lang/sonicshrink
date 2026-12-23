import {workbench} from './workbench.js';
import {conversation} from './conversation.js';
import {workspace} from './workspace.js';
import {openAssistant} from './creative.js';
import {mountGlass,syncMetadata} from './glass.js';
import {groups as batches} from './studio.js';

const {tools,docs,params}=window.ssCatalog;
import {languages,dictionary} from './languages.js';
let messagesByKey;
const codes=Object.keys(languages);
let lang=params.get('lang')||localStorage.getItem('studioLanguage');
if(!codes.includes(lang))lang='en';
const words=[
    'Audio compressor|অডিও কম্প্রেস|ऑडियो छोटा करें|ஒலி சுருக்கு|ఆడియో కుదింపు|ऑडिओ संकुचित करा|Comprimir audio',
    'Video compressor|ভিডিও কম্প্রেস|वीडियो छोटा करें|காணொளி சுருக்கு|వీడియో కుదింపు|व्हिडिओ संकुचित करा|Comprimir vídeo',
    'Compress image|ছবি কম্প্রেস|चित्र छोटा करें|படம் சுருக்கு|చిత్రం కుదింపు|चित्र लहान करा|Comprimir imagen',
    'Resize image|ছবির মাপ বদলান|आकार बदलें|அளவை மாற்று|పరిమాణం మార్చు|आकार बदला|Cambiar tamaño',
    'Remove background|ব্যাকগ্রাউন্ড সরান|पृष्ठभूमि हटाएँ|பின்னணி நீக்கு|నేపథ్యం తొలగించు|पार्श्वभूमी काढा|Quitar fondo',
    'Scanned PDF OCR|স্ক্যান থেকে লেখা|स्कैन से पाठ|ஸ்கேன் உரை|స్కాన్ వచనం|स्कॅन मजकूर|Reconocer texto',
    'Lock PDF|PDF লক করুন|PDF लॉक करें|PDF பூட்டு|PDF లాక్ చేయండి|PDF लॉक करा|Bloquear PDF',
    'Unlock PDF|PDF আনলক করুন|PDF अनलॉक करें|PDF திற|PDF అన్‌లాక్ చేయండి|PDF अनलॉक करा|Desbloquear PDF',
    'Repair PDF|PDF মেরামত|PDF ठीक करें|PDF பழுதுபார்|PDF మరమ్మతు|PDF दुरुस्ती|Reparar PDF',
    'Magic Eraser|ম্যাজিক ইরেজার|मैजिक इरेज़र|மேஜிக் அழிப்பான்|మ్యాజిక్ ఎరేజర్|मॅजिक इरेजर|Borrador mágico',
    'AI styles|AI স্টাইল|AI शैलियाँ|AI பாணிகள்|AI శైలులు|AI शैली|Estilos de IA',
    'Merge PDF|PDF একত্র করুন|PDF जोड़ें|PDF இணை|PDF కలపండి|PDF जोडा|Unir PDF',
    'Compress PDF|PDF কম্প্রেস|PDF छोटा करें|PDF சுருக்கு|PDF కుదింపు|PDF लहान करा|Comprimir PDF',
    'Target Size (KB)|লক্ষ্য সাইজ (KB)|आकार (KB)|அளவு (KB)|పరిమాణం (KB)|आकार (KB)|Tamaño (KB)',
    'Target Size (MB)|লক্ষ্য সাইজ (MB)|आकार (MB)|அளவு (MB)|పరిమాణం (MB)|आकार (MB)|Tamaño (MB)',
    'Product Studio|প্রোডাক্ট স্টুডিও|उत्पाद स्टूडियो|தயாரிப்பு அறை|ఉత్పత్తి స్టూడియో|उत्पादन स्टुडिओ|Estudio de producto',
    'Smart OCR|স্মার্ট OCR|स्मार्ट OCR|ஸ்மார்ட் OCR|స్మార్ట్ OCR|स्मार्ट OCR|OCR inteligente',
    'Home|হোম|होम|முகப்பு|హోమ్|मुख्य|Inicio',
    'Audio|অডিও|ऑडियो|ஒலி|ఆడియో|ऑडिओ|Audio',
    'Video|ভিডিও|वीडियो|காணொளி|వీడియో|व्हिडिओ|Vídeo',
    'Photo|ছবি|फोटो|படம்|ఫోటో|फोटो|Foto',
    'More|আরও|और|மேலும்|మరిన్ని|अधिक|Más',
    'My jobs|আমার কাজ|मेरे काम|என் பணிகள்|నా పనులు|माझी कामे|Mis tareas',
    'Sign In|লগ ইন|लॉग इन|உள்நுழை|లాగిన్|लॉग इन|Acceder',
    'Choose a file|ফাইল বাছুন|फ़ाइल चुनें|கோப்பைத் தேர்வு செய்|ఫైల్ ఎంచుకోండి|फाइल निवडा|Elegir archivo',
    'Studios|স্টুডিও|स्टूडियो|ஸ்டுடியோக்கள்|స్టూడియోలు|स्टुडिओ|Estudios',
    'Quick Tools|দ্রুত টুল|त्वरित टूल|விரைவுக் கருவிகள்|త్వరిత సాధనాలు|जलद साधने|Herramientas rápidas',
    'Passport Photo|পাসপোর্ট ছবি|पासपोर्ट फोटो|பாஸ்போர்ட் படம்|పాస్‌పోర్ట్ ఫోటో|पासपोर्ट फोटो|Foto de pasaporte',
    'Subtitles|সাবটাইটেল|उपशीर्षक|வசனங்கள்|ఉపశీర్షికలు|उपशीर्षके|Subtítulos',
    'Transcription|লিখিত রূপ|प्रतिलेखन|ஒலி உரை|లిప్యంతరీకరణ|लिप्यंतरण|Transcripción',
    'Video Thumbnail|ভিডিও থাম্বনেইল|वीडियो थंबनेल|காணொளி சிறுபடம்|వీడియో సూక్ష్మచిత్రం|व्हिडिओ थंबनेल|Miniatura de vídeo',
    'Open|খুলুন|खोलें|திற|తెరవండి|उघडा|Abrir',
    'Back|ফিরুন|वापस|திரும்பு|వెనుకకు|मागे|Volver',
    'Upload & process|আপলোড করে শুরু করুন|अपलोड करें|பதிவேற்று|అప్‌లోడ్ చేయండి|अपलोड करा|Subir y procesar',
    'Choose files or drop here|ফাইল বাছুন বা এখানে ফেলুন|फ़ाइलें चुनें|கோப்புகளைத் தேர்வு செய்|ఫైళ్ళను ఎంచుకోండి|फाइल निवडा|Elegir archivos',
    'Download ZIP|ZIP ডাউনলোড|ZIP डाउनलोड|ZIP பதிவிறக்கம்|ZIP డౌన్‌లోడ్|ZIP डाउनलोड|Descargar ZIP',
    'Copy Text|লেখা কপি করুন|टेक्स्ट कॉपी करें|உரை நகலெடு|వచనం కాపీ చేయి|मजकूर कॉपी करा|Copiar texto',
    'Export PDF|PDF নিন|PDF निर्यात|PDF ஏற்றுமதி|PDF ఎగుమతి|PDF निर्यात|Exportar PDF',
    'Audio Studio|অডিও স্টুডিও|ऑडियो स्टूडियो|ஒலி அறை|ఆడియో స్టూడియో|ऑडिओ स्टुडिओ|Estudio de audio',
    'Video Studio|ভিডিও স্টুডিও|वीडियो स्टूडियो|காணொளி அறை|వీడియో స్టూడియో|व्हिडिओ स्टुडिओ|Estudio de vídeo',
    'Image Studio|ছবির স্টুডিও|चित्र स्टूडियो|பட அறை|చిత్ర స్టూడియో|चित्र स्टुडिओ|Estudio de imagen',
    'AI Studio|এআই স্টুডিও|एआई स्टूडियो|AI அறை|AI స్టూడియో|AI स्टुडिओ|Estudio de IA',
    'PDF Studio|PDF স্টুডিও|PDF स्टूडियो|PDF அறை|PDF స్టూడియో|PDF स्टुडिओ|Estudio PDF'
].map(row=>row.split('|'));
const local=row=>row[codes.indexOf(lang)]??row[0];
function translate(text){
    if(lang==='en')return text;
    const known=words.find(row=>row[0].toLowerCase()===text.toLowerCase())?.[codes.indexOf(lang)];
    if(known)return known;
    if(/^Download (MP3|MP4|WAV|PNG|JPG|GIF|PDF|ZIP|TXT)$/i.test(text))return translate('Download')+' '+text.split(' ')[1];
    if(text.startsWith('Convert to ')){
        const fmt=text.slice(11);
        return local([translate('Convert to')+' '+fmt,fmt+' করুন',fmt+' में बदलें',fmt+' ஆக மாற்று',fmt+' మార్చు',fmt+' मध्ये बदला','Convertir a '+fmt]);
    }
    if(messagesByKey.has(text.toLowerCase()))return messagesByKey.get(text.toLowerCase());
    if(text.startsWith('Upload & '))return translate('Upload')+' + '+translate(text.slice(9));
    return text;
}
const prompt='Find a tool or ask about limits|টুল খুঁজুন বা সীমা জানুন|टूल या सीमा खोजें|கருவி அல்லது வரம்பைத் தேடு|సాధనం లేదా పరిమితి వెతకండి|साधन किंवा मर्यादा शोधा|Busca herramientas o límites'.split('|');
const guide='Choose a tool, add your files and review the settings before starting.|টুল বেছে ফাইল দিন। শুরু করার আগে সেটিংস দেখুন।|टूल और फ़ाइल चुनें, फिर सेटिंग जाँचें।|கருவி மற்றும் கோப்பைத் தேர்ந்து அமைப்புகளைச் சரிபார்க்கவும்.|సాధనం, ఫైల్ ఎంచుకుని సెట్టింగులు చూడండి.|साधन व फाइल निवडून सेटिंग तपासा.|Elige una herramienta y tus archivos. Revisa los ajustes antes de empezar.'.split('|');
const limits='Cloud batches need internet. Up to 8 files, 512 MiB each. Get results in My jobs within 15 minutes. ZIP limit 100 MiB.|ক্লাউডে ইন্টারনেট লাগে। ৮টি ফাইল, প্রতিটি ৫১২ MiB। ১৫ মিনিটের মধ্যে আমার কাজ থেকে নিন। ZIP ১০০ MiB।|क्लाउड के लिए इंटरनेट चाहिए। 8 फ़ाइलें, प्रत्येक 512 MiB। मेरे काम से 15 मिनट में लें। ZIP 100 MiB।|இணையம் தேவை. 8 கோப்புகள், தலா 512 MiB. 15 நிமிடங்களில் என் பணிகளில் பெறவும். ZIP 100 MiB.|ఇంటర్నెట్ అవసరం. 8 ఫైళ్లు, ఒక్కొక్కటి 512 MiB. 15 నిమిషాల్లో నా పనుల్లో పొందండి. ZIP 100 MiB.|इंटरनेट आवश्यक. 8 फाइल, प्रत्येकी 512 MiB. 15 मिनिटांत माझी कामे उघडा. ZIP 100 MiB.|Se requiere internet. Hasta 8 archivos de 512 MiB cada uno. Descarga en Mis tareas en 15 minutos. ZIP de hasta 100 MiB.'.split('|');

function make(tag,cls,text){
    const el=document.createElement(tag);
    el.className=cls;
    if(text)el.textContent=text;
    return el;
}
function button(text,click){
    const el=make('button','',text);
    el.type='button';
    el.onclick=click;
    return el;
}
const language=button('',()=>{menu.hidden=!menu.hidden;language.setAttribute('aria-expanded',String(!menu.hidden))});
language.className='language-trigger';
language.setAttribute('aria-label','Language');
const menu=make('div','language-menu');
menu.hidden=true;
const filter=make('input','');
filter.type='search';
filter.placeholder='Search languages';
filter.setAttribute('aria-label',filter.placeholder);
const regionNames=typeof Intl.DisplayNames==='function'?new Intl.DisplayNames(['en'],{type:'language'}):null;
filter.oninput=()=>{
    const query=filter.value.trim().toLowerCase();
    for(const item of menu.querySelectorAll('button')){
        item.hidden=!(item.textContent+' '+(regionNames?.of(item.lang)||'')).toLowerCase().includes(query);
    }
};
menu.append(filter);
const holder=make('div','language-wrap');
holder.append(language,menu);
document.querySelector('.nav-actions,.top-links').prepend(holder);
function closeMenu(){if(menu.hidden)return;menu.hidden=true;filter.value='';filter.oninput();menu.scrollTop=0;language.setAttribute('aria-expanded','false')}
document.addEventListener('click',e=>{if(!holder.contains(e.target))closeMenu()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){closeMenu();language.focus()}});
const original=new WeakMap();
const selector=[
    '[data-nav],.pdf-mnav a,.pdf-dnav a,.brand + nav a,.ss-jobs,#accountBtn,.premium-heading',
    '.premium-quick h2,.bento-card h3,.directory-card strong,.pdf-page .tool span',
    '#batch-jobs .text-output button,#backHomeBtn,#aiPhotoBackBtn,.directory-head h1',
    '.batch-grid button,#batch-heading,#batch-run,#batch-choose,#batch-bundle',
    '#result .actions button,#download,#batch-back,.quick-back,.directory-back,.hero h1,.hero button',
    '.tool-intro,.hero-title,.hero-line,.premium-hero-cta,.shrinky-tip,.home-more summary,.premium-tool',
    '.quick-page-head,.glass-gallery h3,.pdf-home-pill,#clear,#tool-title,#choose,#run,#processBtn',
    '#routeChoose,#studioHeading,#finishBar,.ai-studio-heading,.ai-empty-title,.quick-filebox strong',
    '.btn-primary,.btn-secondary,.result-actions,.pdf-page #options label',
    '.pdf-page #cloudOptions label,.glass-segments button,.card-title,#batch-dialog label',
    '.footer-links button,.footer-links a,#workspace>.btn,#previewBtn,#routeUpload strong',
    '.media-setup>strong,.ss-engine-title,.ss-decision,.ss-route-status,#directoryDesc',
    '.directory-card small,.ss-batches h2,.hero p,#tool-desc,#drop span,#ssStyleCategories button',
    '#ssStyleMore,#ssSelectedPreset,.ai-empty-content,.backdrop-shelf h3,.more-backdrops summary',
    '.precision-label,#ssBgCards span,#products14 label,#faqSection summary',
    '.guide-header-row .section-eyebrow,.guide-header-row .section-heading,#batch-info',
    '.help-faq>strong,.help-faq>p,.ai-note,#workspace .notice,.result-stats,#resultBox button',
    '#resultBox a,#workspace label.field,.guide p,.guide h2,.guide h3,.quick-head p',
    '.directory-head p,.ss-seo-copy,.ss-seo-links a,.glass-footer-brand span,footer>p,.review-title',
    '.polish-help p,.polish-help h3,.polish-help li,.polish-help strong,.card-kicker,#batch-expiry',
    '.media-setup small,.batch-grid small,.field>span,#routeUpload small,.quick-filebox small',
    '#batch-edit,#batch-history,.ss-drawer label.field,.ss-drawer .batch-primary,#pdfCloudLimit',
    '#consentText,#cloudOptions label,#workspace #previewBtn,#workspace #cancel,#aiPhotoStudio label',
    '.reply-bubble,.ss-wallet-title,.ss-wallet-state,.studio-metrics-grid .metric-tile-label'
].join(',');
// Use installed, on-device translation models for longer English explanations.
// Never load remote scripts, send text, or download a model automatically.
let model;
const rendered=new Map();
async function useInstalledModel(code){
    model?.destroy();
    model=null;
    rendered.clear();
    if(code==='en'||!globalThis.Translator)return;
    const pair={sourceLanguage:'en',targetLanguage:code};
    try{
        if(await Translator.availability(pair)!=='available'||lang!==code)return;
        const translator=await Translator.create(pair);
        if(lang!==code){translator.destroy();return}
        model=translator;
        translateControls();
    }catch{ /* Bundled strings still work offline. */ }
}
function explain(node,key){
    if(!model||!/[a-z]{3}/.test(key)||key.length>600||!node.parentElement.getClientRects().length)return;
    if(!node.parentElement.closest('.directory-card,.directory-head,.batch-grid,.tool-copy,.guide,.polish-help,.help-faq,.media-setup,.ai-note,.notice,#tool-desc,#consentText,#pdfCloudLimit,.quick-filebox,.ss-decision,.reply-bubble,footer,#routeUpload,.hero p,.ss-seo-copy,.shrinky-tip,.tool-intro'))return;
    const active=model;
    if(!rendered.has(key))rendered.set(key,active.translate(key).catch(()=>key));
    rendered.get(key).then(text=>{
        if(active!==model||!node.isConnected||node.data.trim()!==key)return;
        node.data=node.data.replace(key,()=>text);
        original.set(node,{key,last:text});
    });
}
function translateControls(root=document){
    const controls=root.matches?.(selector)?[root]:root.querySelectorAll(selector);
    for(const el of controls){
        const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
        while(walker.nextNode()){
            const node=walker.currentNode;
            const raw=node.data.trim();
            if(!raw||node.parentElement.closest('select,textarea,script,.ss-wallet,.shrinky-pill,.user-bubble,[contenteditable=true],.filename'))continue;
            const prev=original.get(node);
            const key=prev?.last===raw?prev.key:raw;
            const translated=translate(key.replace(/^[‹←＋] /,''));
            const next=/^[‹←＋] /.test(key)?key.slice(0,2)+translated:translated;
            if(next!==raw)node.data=node.data.replace(raw,()=>next);
            original.set(node,{key,last:next});
            if(next===key)explain(node,key);
        }
    }
}
function switchLanguage(code){
    const previousLanguage=lang;
    lang=code;
    messagesByKey=dictionary(lang);
    useInstalledModel(lang);
    document.documentElement.dir=['ar','ur'].includes(lang)?'rtl':'ltr';
    window.ssTranslate=translate;
    const search=document.querySelector('.search13 input');
    if(search){
        search.placeholder=translate('Search tools')+'…';
        search.setAttribute('aria-label',translate('Search tools'));
    }
    document.documentElement.lang=lang;
    localStorage.setItem('studioLanguage',lang);
    language.textContent=lang.toUpperCase();
    for(const item of menu.querySelectorAll("button"))item.setAttribute('aria-pressed',String(item.lang===code));
    window.dispatchEvent(new Event('studio-language'));
    if(lang!=='en'||previousLanguage!=='en')translateControls();
    closeMenu();
}
for(const [code,name] of Object.entries(languages)){
    const item=button(name+' · '+code.toUpperCase(),()=>{
        switchLanguage(code);
        const url=new URL(location.href);
        if(url.searchParams.has('lang')){url.searchParams.set('lang',code);history.replaceState(history.state,'',url)}
        language.focus();
    });
    item.lang=code;
    menu.append(item);
}
switchLanguage(lang);
const changes=new MutationObserver(entries=>{
    if(lang==='en')return;
    const roots=new Set();
    for(const entry of entries){
        if(!entry.addedNodes.length||entry.target.closest('.user-bubble,.language-menu,.ss-wave-bar,#ssOutWaveBars,#fileQueueList,#files,#batch-files,#batch-jobs article .filename'))continue;
        const root=entry.target.closest(selector);
        if(root)roots.add(root);
        else for(const node of entry.addedNodes)if(node.nodeType===1)roots.add(node);
    }
    roots.forEach(translateControls);
});
changes.observe(document.body,{childList:true,subtree:true});

// Offline matching uses the same action IDs and descriptions as the editors.
const catalog=[];
function add(id,label,open,hint='',keywords=''){
    catalog.push({id,label,open,hint,keywords});
}
const route=id=>{const host=window.frameElement?.dataset.documentPane?parent:window;host.location.href='/?action='+encodeURIComponent(id)};
for(const [id,[label,description]] of Object.entries(tools)){
    add(id,label,()=>window.ssFindTools?window.ssFindTools.openTool(id):route(id),description);
}
for(const [group,ops] of Object.entries(batches)){
    for(const [op,label] of Object.entries(ops)){
        const id='batch-'+op;
        add(id,label,()=>{
            const tool=window.ssBatchTools?.find(t=>t.id===op);
            if(tool)tool.open();else route(id);
        },group,({txt:'speech to text transcript transcription voice to text লিখিত রূপ',srt:'captions subtitle subtitles srt সাবটাইটেল',thumbnail:'poster thumbnail cover থাম্বনেইল',passport:'passport id photo পাসপোর্ট',jpg:'jpeg jpg size kb'})[op]||op);
    }
}
for(const [id,label] of Object.entries(docs)){
    add('pdf-'+id,label,()=>{
        const entry=document.querySelector('[data-tool="'+id+'"]');
        if(entry)entry.click();else if(!window.ssDocumentPane?.open(id))location.href='/pdf-studio.html#'+id;
    },'PDF',id==='ocr'?'scan text বাংলা hindi হিন্দি':'' );
}
const sheet=make('dialog','shrinky-sheet');
sheet.setAttribute('aria-label','Shrinky');
const head=make('header','');
function bot(){
    const mark=make('span','bot-mark');
    mark.innerHTML='<svg viewBox="0 0 32 32" width="24" height="24" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M23 6C13 1 3 10 12 14l8 4c9 4-1 13-11 8"/><path d="M5 22C-4 12 27-1 28 11S-1 33 5 22" opacity=".68"/><circle cx="26" cy="6" r="2.4" fill="currentColor" stroke="none"/></svg>';
    return mark;
}
head.append(make('strong','',' Shrinky AI'),button('×',()=>sheet.close()));
head.firstChild.prepend(bot());
head.lastChild.setAttribute('aria-label','Close Shrinky');
const input=make('input','');
input.type='search';
input.maxLength=100;
const messages=make('div','conversation');
messages.setAttribute('role','log');
messages.setAttribute('aria-live','polite');
const composer=make('form','composer');
const send=make('button','','');
send.setAttribute('aria-label','Send message');
send.innerHTML='<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M12 20V4M5 11l7-7 7 7"/></svg>';
send.type='submit';
composer.append(input,send);
sheet.append(head,messages,composer);
const welcome='Hi! What would you like to make?|হ্যালো! কী তৈরি করতে চান?|नमस्ते! आप क्या बनाना चाहते हैं?|வணக்கம்! என்ன உருவாக்க விரும்புகிறீர்கள்?|నమస్కారం! ఏం చేయాలనుకుంటున్నారు?|नमस्कार! काय तयार करायचे आहे?|¡Hola! ¿Qué quieres crear?'.split('|');
const unknown='Try a tool name like Passport, OCR or MP3.|পাসপোর্ট, OCR বা MP3 লিখুন।|पासपोर्ट, OCR या MP3 लिखें।|பாஸ்போர்ட், OCR அல்லது MP3 என எழுதவும்.|పాస్‌పోర్ట్, OCR లేదా MP3 రాయండి.|पासपोर्ट, OCR किंवा MP3 लिहा.|Prueba con pasaporte, OCR o MP3.'.split('|');
let previous;
function bubble(text,user=false){
    const row=make('div',user?'user-bubble':'reply-bubble',text);
    messages.append(row);
    return row;
}
function reply(value){
    const q=value.toLowerCase().normalize('NFC');
    const answer=bubble('');
    // Match the user's language even if the website is still in English.
    const bengali=/[\u0980-\u09ff]/.test(q);
    const bnText=q.replace(/[০-৯]/g,n=>'০১২৩৪৫৬৭৮৯'.indexOf(n));
    const length=bnText.match(/(\d+(?:\.\d+)?)\s*(min(?:ute)?s?|মিনিট|s(?:ec(?:onds?)?)?|সেকেন্ড)(?![a-z])/);
    const size=bnText.match(/(\d+(?:\.\d+)?)\s*(mb|এমবি)(?![a-z])/);
    if(length&&size&&/video|ভিডিও/.test(q)){
        const seconds=+length[1]*(/^(min|মিনিট)/.test(length[2])?60:1);
        const rate=Math.floor(+size[1]*8000*.96/seconds-128);
        if(seconds>0&&Number.isSafeInteger(rate)&&+size[1]>0){
            answer.textContent=rate>=100?(bengali?
                'আনুমানিক ভিডিও বিটরেট '+rate+' kbps। অডিওর জন্য 128 kbps আর ফাইলের অন্য ডেটার জন্য 4% রাখা হয়েছে। Target MB-তে '+size[1]+' দাও। চূড়ান্ত সাইজ কিছুটা বদলাতে পারে।':
                'Try about '+rate+' kbps for video. This reserves 128 kbps for audio and 4% for overhead. Set Target MB to '+size[1]+'. Actual size can vary.'):
                (bengali?'এই সময়ের জন্য সাইজটা খুব কম। ক্লিপ ছোট করো বা Target MB বাড়াও।':'Try a shorter clip or a larger target for a usable result.');
            restoreTools(answer,['video']);return;
        }
    }
    const localHelp=[
        [/ভিডিও|video/i,/কম্প্রেস|ছোট|সাইজ|choto|komabo/,'video','ভিডিও বেছে Target MB-তে সাইজ দাও। কাটতে চাইলে টাইমলাইনের দুই প্রান্ত টেনে Play cut দিয়ে দেখে নাও।'],
        [/অডিও|গান|audio|gaan|mp3/i,/কাট|trim|katbo|cut/,'cutter','গান বেছে ওয়েভফর্মের দুই প্রান্ত টেনে অংশটা ঠিক করো। Play cut দিয়ে শুনে Export selected MP3 চাপো।'],
        [/ছবি|photo|image|chobi/i,/বড়|বড়|upscale|boro/,'upscale','ছবি বেছে 2× বা 4× দাও। ফোনেই করতে Upscale on device চাপো। বড় ছবিতে বেশি মেমরি লাগতে পারে।'],
        [/ব্যাকগ্রাউন্ড|background|bg/i,/বাদ|মুছ|সরাতে|remove|sorabo/,'background','ছবি বেছে ব্রাশ দিয়ে ব্যাকগ্রাউন্ড মুছতে পারো। স্বচ্ছ রাখতে PNG ডাউনলোড করো।'],
        [/পিডিএফ|pdf/i,/যোগ|জোড়|জোড়|একসাথে|merge|jora/,'pdf-merge','ফাইলগুলো বেছে নাও। ক্রমটা মিলিয়ে নিয়ে Merge করো, তারপর নতুন PDF ডাউনলোড করো।'],
        [/পিডিএফ|pdf/i,/ভাগ|আলাদা|split|alada/,'pdf-split','PDF বেছে পেজ নম্বর বা রেঞ্জ দাও। প্রিভিউ দেখে ভাগ করা ফাইলগুলো ডাউনলোড করো।'],
        [/পিডিএফ|pdf/i,/লেখা|ocr|স্ক্যান|lekha/,'pdf-ocr','স্ক্যান করা PDF বেছে ভাষা ঠিক করো। OCR শেষ হলে লেখাটা মিলিয়ে নিয়ে ডাউনলোড করো।']
    ];
    if(bengali||/\b(kivabe|kivbe|korbo|korte|gaan|komabo|chobi|choto|sorabo)\b/.test(q)){
        const item=localHelp.find(([subject,action])=>subject.test(q)&&action.test(q));
        if(item){answer.textContent=item[3];restoreTools(answer,[item[2]]);return}
    }
    const stop=new Set(['to','the','is','in','my','it','can','how','do','me','want','file','please','make','for','and','with','of','you','open','what','are','on','from','use']);

    const tokens=q.split(/[^\p{L}\p{N}\p{M}]+/u).filter(w=>w.length>1&&!stop.has(w));
    const ranked=catalog.map(item=>{
        const label=(item.label+' '+translate(item.label)).toLowerCase();
        const extra=(item.keywords+' '+item.id+' '+item.hint).toLowerCase();
        const split=/[^\p{L}\p{N}\p{M}]+/u;
        const terms=label.normalize('NFC').split(split);
        const keys=extra.split(split);
        const score=tokens.reduce((n,w)=>n+(terms.includes(w)?10:keys.includes(w)?6:
            w.length>=3&&terms.some(t=>t.startsWith(w))?4:w.length>=3&&extra.includes(w)?2:0),0);
        const exact=[item.label,translate(item.label)].some(name=>name.toLowerCase().normalize('NFC')===q.trim());
        return {...item,score:score+(exact?20:0)};
    }).sort((a,b)=>b.score-a.score);
    const followUp=previous && /^(how|what about|its|and|limit|size|কিভাবে|কীভাবে|সীমা|कैसे|cómo|எப்படி|ఎలా|कसे)/i.test(q);
    if (!ranked[0].score && followUp)ranked.unshift(previous);
    const best=ranked[0];
    if(best.score)previous=best;
    const batch=best.score&&best.id.startsWith('batch-');
    const how={
        'pdf-lock':'Add a PDF, choose a password and keep a copy of it. Approve the upload to protect the file.',
        'pdf-unlock':'Add a protected PDF and enter its current password to export an unlocked copy.',
        'pdf-repair':'Add the damaged PDF and approve the upload. Check the repaired document before replacing your original.',
        'batch-passport':'Choose a portrait. The center crop is 413 × 531 pixels. Set a maximum size if your form requires it.',
        'batch-jpg':'Choose an image and enter 1–512 KiB. If compression fails, try a larger target.',
        'batch-target':'Choose a video and enter an approximate size of 1–512 MiB.',
        'batch-txt':'Choose audio or video to get a TXT transcript. Copy or download it in My jobs.',
        'batch-srt':'Choose a spoken audio or video file. Download the timed SRT captions from My jobs.',
        'batch-thumbnail':'Choose a video and download a still frame as a JPEG from My jobs.',
        'pdf-ocr':'Add a scanned PDF, choose its language and approve the upload. Copy the recognized text or export TXT or PDF.',
        'background':'Choose a photo. Use a manual brush locally or sign in for automatic removal.'
    };
    const limitQuery=/limit|size|batch|zip|সীমা|সাইজ|सीमा|வரம்ப|పరిమితి|मर्यादा|límite/.test(q);
    const help=best.score&&lang==='en'?(how[best.id]||(!batch && best.hint!=='PDF' && best.hint)):null;
    const extended=codes.indexOf(lang)>6;
    const steps=extended?['Open','Choose a file','Settings','Download'].map(translate).join(' → '):local(guide);
    const quota=extended?'8 × 512 MiB · ZIP 100 MiB · '+translate('My jobs')+' (15 min)':local(limits);
    answer.textContent=[help||steps,batch||limitQuery?quota:''].filter(Boolean).join(' ');
    if(lang==='en'&&limitQuery&&!batch){
        const caps=ssBundledApi.LIMITS;
        const mb=path=>caps[path]/1048576+' MiB';
        answer.textContent+=' Standard cloud limits for audio and video are '+mb('/compress')+', PDF '+mb('/process-pdf')+' and PDF merge '+mb('/merge-pdf')+'.';
    }
    if(!best.score&&!limitQuery)answer.textContent=/^(hi|hello|hey|হাই|হ্যালো|नमस्ते|hola|வணக்கம்|నమస్కారం|नमस्कार)(?:$|[\s!?.,])/iu.test(q)?local(welcome):local(unknown);
    if(extended&&!best.score&&!limitQuery)answer.textContent=translate('Search tools')+'…';
    if(lang!=='en'&&best.score)answer.textContent=translate(best.label)+' · '+answer.textContent;
    restoreTools(answer,ranked.slice(0,3).filter(item=>item.score&&item.score>=best.score*.65).map(item=>item.id));
}
// History stores identifiers only. Never execute a URL from browser storage.
function restoreTools(answer,ids){
    const list=make('div','shrinky-results');
    for(const id of ids){
        const item=catalog.find(tool=>tool.id===id);
        if(!item)continue;
        const action=button(translate('Open')+' '+translate(item.label)+' →',()=>{sheet.close();item.open()});
        action.dataset.action=item.id;
        list.append(action);
    }
    if(list.childElementCount)answer.append(list);
}
conversation({sheet,composer,messages,button,bubble,reply,input,send,restoreTools,reset:()=>previous=null});
function openChat(){
    input.placeholder=codes.indexOf(lang)>6?translate('Search tools'):local(prompt);
    input.setAttribute('aria-label',input.placeholder);
    send.setAttribute('aria-label',local(['Send','পাঠান','भेजें','அனுப்பு','పంపు','पाठवा','Enviar']));
    if(!messages.childElementCount||(messages.lang&&messages.lang!==lang))bubble(codes.indexOf(lang)>6?translate('Need help? Ask Shrinky AI'):local(welcome));
    messages.lang=lang;
    sheet.showModal();
    fitChat();
    window.visualViewport?.addEventListener('resize',fitChat);
    window.visualViewport?.addEventListener('scroll',fitChat);
    messages.scrollTop=messages.scrollHeight;
    input.focus({preventScroll:true});
}
function fitChat(){
    const vp=window.visualViewport;
    const height=vp?.height||innerHeight;
    const h=Math.min(messages.childElementCount<=1?490:640,innerHeight*.85,height-22);
    sheet.style.setProperty('--chat-h',h+'px');
    sheet.style.setProperty('--chat-y',((vp?.offsetTop||0)+height-h)+'px');
    messages.scrollTop=messages.scrollHeight;
}
new MutationObserver(()=>{if(sheet.open)fitChat()}).observe(messages,{childList:true});
sheet.onclose=()=>{
    window.visualViewport?.removeEventListener('resize',fitChat);
    window.visualViewport?.removeEventListener('scroll',fitChat);
};
const pill=button('Ask Shrinky AI',openChat);
pill.prepend(bot());
pill.className='shrinky-pill';
pill.setAttribute('aria-haspopup','dialog');
document.body.append(sheet);


// Preserve the product scene values used by the existing AI prompt builder.
const scene=document.getElementById('scene14');
if(scene){
    const chips=make('div','scene-pills');
    const update=()=>Array.from(chips.children).forEach((chip,i)=>chip.setAttribute('aria-pressed',String(scene.selectedIndex===i)));
    for(const option of scene.options){
        const chip=button(option.textContent,()=>{
            scene.value=option.value;
            scene.dispatchEvent(new Event('change',{bubbles:true}));
            update();
        });
        chips.append(chip);
    }
    scene.hidden=true;
    scene.after(chips);
    update();
}

window.ssAssist=openAssistant;
mountGlass(pill,openChat);
workspace(catalog,openChat);
workbench();
syncMetadata();
if(lang!=='en')translateControls();
const requested=params.get('action');
if(requested&&window.ssFindTools)catalog.find(item=>item.id===requested)?.open();
