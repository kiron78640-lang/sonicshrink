// Use the same metadata in built documents and the Worker's query routes.
// Only allow catalog entries here, never concatenate raw query parameters.
const origin='https://weartrendora.com/';
const escape=text=>text.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');

// Keep query tools launchable while grouping them by their public landing page.
export function canonicalPath(slug) {
    if (!slug.includes('?')) return slug;
    if (slug.startsWith('pdf-studio.html?')) return 'pdf-studio.html';
    const id=slug.split('=')[1].replace(/^batch-/,'');
    if (/^(audio|master|record|noise|merge|mp3|wav|flac|ogg|m4a|voice|podcast|boost|bass|silence|normalize|pitch|ringtone)$/.test(id)) return 'audio-compressor.html';
    if (id==='split') return 'mp3-cutter.html';
    if (/^(video|mergevideo|mp4|target|mute|square|portrait|rotate|thumbnail|hevc|captions|srt|txt)$/.test(id)) return 'video-compressor.html';
    if (/^(passport|signature)$/.test(id)) return 'image-resizer.html';
    if (/^(image|jpg|png|webp|avif|scan)$/.test(id)) return 'image-compressor.html';
    if (id==='cutout') return 'remove-background.html';
    if (id==='more') return '';
    return 'ai-photo-editor.html';
}

export function renderHead(html,slug,[title,description]) {
    const url=origin+canonicalPath(slug);
    const values={description,'og:description':description,'twitter:description':description,
        'og:title':title,'twitter:title':title,'og:url':url,'twitter:url':url};
    return html.replace(/<head>[\s\S]*?<\/head>/i,head=>{
        if(!head.includes('name="twitter:url"'))head=head.replace('</head>','<meta name="twitter:url" content=""></head>');
        return head.replace(/<title>.*?<\/title>/,()=>'<title>'+escape(title)+'</title>')
            .replace(/(<meta (?:property|name)="([^"]+)" content=")[^"]*/g,
                (tag,start,key)=>Object.hasOwn(values,key)?start+escape(values[key]):tag)
            .replace(/(<link rel="canonical" href=")[^"]*/,(_,start)=>start+url)
            .replace(/(<link rel="alternate" hreflang="([^"]+)" href=")[^"]*/g,
                (_,start,lang)=>start+url+(lang==='x-default'?'':'?lang='+lang))
            .replace(/(<script type="application\/ld\+json">)([\s\S]*?)<\/script>/g,(_,start,raw)=>{
                const data=JSON.parse(raw);
                for(const item of data['@graph']||[data]){
                    if(/Application|WebPage/.test(String(item['@type'])))Object.assign(item,{name:title,description,url});
                    if(item['@type']==='WebPage')item['@id']=url+'#webpage';
                }
                return start+JSON.stringify(data).replaceAll('<','\\u003c')+'</script>';
            });
    });
}
