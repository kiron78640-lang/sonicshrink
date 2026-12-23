import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../site-router.js';
import routes from '../site-dist/routes.json' with {type:'json'};

const origin='https://weartrendora.com/';
const env={ASSETS:{fetch(request){
    const path=new URL(request.url).pathname;
    return new Response(readFileSync('site-dist'+path),{headers:{'content-type':'text/html',etag:'base'}});
}}};
const xml=readFileSync('site-dist/sitemap.xml','utf8');
const urls=Array.from(xml.matchAll(/<loc>(.*?)<\/loc>/g),m=>m[1]);
assert.equal(new Set(urls).size,12);
assert.deepEqual(urls,Object.keys(routes).filter(k=>!k.includes('?')).map(k=>origin+k));
assert.ok(!xml.includes('hreflang'));
assert.match(readFileSync('site-dist/robots.txt','utf8'),/^Disallow: \/api\/$/m);
const titles=new Set(), descriptions=new Set();
for(const slug of Object.keys(routes)){
    const res=await worker.fetch(new Request(origin+slug),env);
    const page=await res.text();
    const [title,description]=routes[slug];
    const decode=text=>text.replaceAll('&amp;','&').replaceAll('&quot;','"');
    assert.equal(decode(page.match(/<title>(.*?)<\/title>/)[1]),title);
    assert.equal(decode(page.match(/<meta name="description" content="([^"]*)"/)[1]),description);
    const canonical=page.match(/<link rel="canonical" href="([^"]+)"/)[1];
    assert.ok(urls.includes(canonical));
    if(!slug.includes('?'))assert.equal(canonical,origin+slug);
    if(slug.startsWith('pdf-'))assert.equal(canonical,origin+'pdf-studio.html');
    assert.doesNotMatch(page,/<a[^>]+href="(?:https:\/\/weartrendora.com)?\/api\//i);
    for(const tag of ['og','twitter']){
        for(const [key,value] of Object.entries({title,description,url:canonical})){
            const pattern=new RegExp('"'+tag+':'+key+'" content="([^"]*)"');
            assert.equal(decode(page.match(pattern)[1]),value,slug);
        }
    }
    const schema=Array.from(page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),m=>JSON.parse(m[1]));
    assert.ok(schema.some(item=>item['@type']?.includes('SoftwareApplication') && item.name===title && item.url===canonical),slug);
    assert.equal(page.match(/hreflang=/g).length,23);
    titles.add(title);
    descriptions.add(description);
}
assert.equal(titles.size,Object.keys(routes).length);
assert.equal(descriptions.size,titles.size);
const alias=await worker.fetch(new Request(origin+'?studio=pdf'),env);
assert.equal(alias.headers.get('location'),origin+'pdf-studio.html');
const photo=await worker.fetch(new Request(origin+'?studio=ai-photo'),env);
assert.ok((await photo.text()).includes('rel="canonical" href="'+origin+'ai-photo-editor.html"'));
console.log('Verified pre-JavaScript metadata on '+titles.size+' public URLs.');

for(const [query,target] of [['video&editor=gif','video-to-gif.html'],['audio&editor=cutter','mp3-cutter.html'],['image&editor=resize','image-resizer.html']]){
    const response=await worker.fetch(new Request(origin+'?studio='+query+'&lang=bn'),env);
    assert.ok((await response.text()).includes('rel="canonical" href="'+origin+target+'"'));
}
