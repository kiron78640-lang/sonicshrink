// Use the same metadata in built documents and the Worker's query routes.
// Only allow catalog entries here, never concatenate raw query parameters.
const origin='https://weartrendora.com/';
const escape=text=>text.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');

export function renderHead(html,slug,[title,description]) {
    const url=origin+slug;
    const values={description,'og:description':description,'twitter:description':description,
        'og:title':title,'twitter:title':title,'og:url':url,'twitter:url':url};
    return html.replace(/<head>[\s\S]*?<\/head>/i,head=>{
        if(!head.includes('name="twitter:url"'))head=head.replace('</head>','<meta name="twitter:url" content=""></head>');
        return head.replace(/<title>.*?<\/title>/,()=>'<title>'+escape(title)+'</title>')
            .replace(/(<meta (?:property|name)="([^"]+)" content=")[^"]*/g,
                (tag,start,key)=>Object.hasOwn(values,key)?start+escape(values[key]):tag)
            .replace(/(<link rel="canonical" href=")[^"]*/,(_,start)=>start+url)
            .replace(/(<link rel="alternate" hreflang="([^"]+)" href=")[^"]*/g,
                (_,start,lang)=>start+url+(lang==='x-default'?'':(slug.includes('?')?'&amp;':'?')+'lang='+lang))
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
