// Offline, read-only release check. Never contact the live API from CI.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const read=name=>readFileSync('site-dist/'+name);
const sw=read('sw.js').toString();
assert.equal(read('offline.js').toString(),sw);
assert.match(sw,/^const BUILD_VERSION="[a-f0-9]{16}"/);
for(const font of ['inter','plus-jakarta-sans','bengali'])
    assert.equal(read(font+'.woff2').toString('ascii',0,4),'wOF2');
for(const file of ['index.html','pdf-studio.html','ai-photo-editor.html']){
    const html=read(file).toString();
    assert(!html.includes('sonic-preview'),'Never release the preview build');
    assert(html.includes('https://weartrendora.com/'));
}
for(const name of ['index.html','sw.js','shrinky-assistant.js','processing.js','local-tools.js'])
    console.log(createHash('sha256').update(read(name)).digest('hex'),name);
