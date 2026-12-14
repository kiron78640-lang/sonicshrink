import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../site-router.js';
import routes from '../site-dist/routes.json' with {type:'json'};

const origin='https://weartrendora.com/';
const env={ASSETS:{fetch(request){
    const path=new URL(request.url).pathname;
    return new Response(readFileSync('site-dist'+path),{headers:{'content-type':'text/html',etag:'base'}});
}}};
const titles=new Set(), descriptions=new Set();
for(const slug of Object.keys(routes)){
    const res=await worker.fetch(new Request(origin+slug),env);
    const page=await res.text();
    const [title,description]=routes[slug];
    const decode=text=>text.replaceAll('&amp;','&').replaceAll('&quot;','"');
    assert.equal(decode(page.match(/<title>(.*?)<\/title>/)[1]),title);
    assert.equal(decode(page.match(/<meta name="description" content="([^"]*)"/)[1]),description);
    assert.ok(page.includes('<link rel="canonical" href="'+origin+slug+'"'),slug);
    for(const tag of ['og','twitter']){
        for(const [key,value] of Object.entries({title,description,url:origin+slug})){
            const pattern=new RegExp('"'+tag+':'+key+'" content="([^"]*)"');
            assert.equal(decode(page.match(pattern)[1]),value,slug);
        }
    }
    const schema=Array.from(page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),m=>JSON.parse(m[1]));
    assert.ok(schema.some(item=>item['@type']?.includes('SoftwareApplication') && item.name===title && item.url===origin+slug),slug);
    assert.equal(page.match(/hreflang=/g).length,23);
    titles.add(title);
    descriptions.add(description);
}
assert.equal(titles.size,Object.keys(routes).length);
assert.equal(descriptions.size,titles.size);
const alias=await worker.fetch(new Request(origin+'?studio=pdf'),env);
assert.equal(alias.headers.get('location'),origin+'pdf-studio.html');
const photo=await worker.fetch(new Request(origin+'?studio=ai-photo'),env);
assert.ok((await photo.text()).includes('rel="canonical" href="'+origin+'?studio=photo"'));
console.log('Verified pre-JavaScript metadata on '+titles.size+' public URLs.');
