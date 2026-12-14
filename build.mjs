import {readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, readdirSync, renameSync, mkdtempSync, rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname} from 'node:path';

const stage = mkdtempSync('.site-');
const read = file => readFileSync(file,'utf8');
function copy(from,to=from) {
    mkdirSync(dirname(stage+'/'+to),{recursive:true});
    cpSync(from,stage+'/'+to,{recursive:true});
}
const vendor = {
    jszip:['dist/jszip.min.js'],
    lamejs:['lame.min.js'],
    'pdf-lib':['dist/pdf-lib.min.js'],
    'pdfjs-dist':['legacy/build/pdf.min.mjs','legacy/build/pdf.worker.min.mjs','cmaps','standard_fonts'],
    'wasm-media-encoders':['dist/umd/WasmMediaEncoder.min.js','wasm/mp3.wasm'],
    mediabunny:['dist/bundles/mediabunny.min.cjs'],
    '@mediabunny/mp3-encoder':['dist/bundles/mediabunny-mp3-encoder.min.js']
};
for (const [name,files] of Object.entries(vendor)) {
    const dir='node_modules/'+name;
    const {version}=JSON.parse(read(dir+'/package.json'));
    const licenses=readdirSync(dir).filter(f=>/^(license|copying)/i.test(f));
    for (const file of [...files,...licenses]) copy(dir+'/'+file,'vendor/'+name+'@'+version+'/'+file);
}
copy('manifest.webmanifest','manifest.json');
for (const file of ['media-worker.js','languages.js','brand.svg','glass.js','glass.css','studio-catalog.js','shrinky-assistant.js','studio-transfer.js','share.jpg','manifest.webmanifest','icon-192.png','icon-512.png','.well-known/security.txt','studio.html','studio.css','studio.js',
    'processing.js','sonicshrink-previews-v2.js']) copy(file);
for (const family of ['inter','plus-jakarta-sans']) {
    const dir='node_modules/@fontsource-variable/'+family;
    copy(dir+'/files/'+family+'-latin-wght-normal.woff2',family+'.woff2');
    copy(dir+'/LICENSE',family+'-license.txt');
}
const font='node_modules/@fontsource/noto-sans-bengali/';
copy(font+'files/noto-sans-bengali-bengali-700-normal.woff2','bengali.woff2');
copy(font+'LICENSE','bengali-license.txt');
const origin='https://weartrendora.com/';
const pages=['', 'audio-compressor.html', 'mp3-cutter.html', 'video-compressor.html', 'video-to-gif.html', 'video-to-mp3.html', 'remove-background.html', 'image-compressor.html', 'ai-photo-editor.html', 'image-resizer.html', 'pdf-studio.html', 'image-upscaler.html'];
writeFileSync(stage+'/robots.txt','User-agent: *\nAllow: /\n\nSitemap: '+origin+'sitemap.xml\n');
writeFileSync(stage+'/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
    pages.map(slug=>'  <url><loc>'+origin+slug+'</loc></url>\n').join('')+'</urlset>\n');
writeFileSync(stage+'/background.html','<!doctype html><html lang="en"><head><title>Background Remover | SonicShrink</title><meta name="robots" content="noindex,follow"><link rel="canonical" href="'+origin+'remove-background.html"><meta http-equiv="refresh" content="0; url=/remove-background.html"></head><body><a href="/remove-background.html">Remove background</a></body></html>');
for (const slug of pages) {
    const file = slug || 'index.html';
    const html=read(file).replace(/<style[^>]*>([\s\S]*?)<\/style>/g,(tag,css)=>{
        if (css.length<1500) return tag;
        const hash=createHash('sha256').update(css).digest('hex').slice(0,16);
        writeFileSync(stage+'/'+hash+'.css',css);
        return '<link rel="stylesheet" href="/'+hash+'.css">';
    });
    const alternatives=['en','bn','hi','ta','te','mr','es','gu','kn','ml','pa','ur','fr','de','pt','ar','ru','ja','ko','zh','id','tr','x-default'].map(lang=>
        '<link rel="alternate" hreflang="'+lang+'" href="'+origin+slug+(lang==='x-default'?'':'?lang='+lang)+'">').join('\n');
    const questions=[
        ['How can I find a tool?', 'Open Shrinky and type the tool name. Select a suggestion to open it.'],
        ['Does Shrinky need an account?', 'No. Its help and tool directory work offline after the site is cached. Cloud processing needs an internet connection.']
    ];
    const schema={'@context':'https://schema.org','@type':'FAQPage',mainEntity:questions.map(([name,text])=>({
        '@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}
    }))};
    const faq='<details class="help-faq"><summary>Frequently asked questions</summary>'+questions.map(([q,a])=>'<strong>'+q+'</strong><p>'+a+'</p>').join('')+'</details>';
    const page=html.replace('</head>',alternatives+'<script type="application/ld+json">'+JSON.stringify(schema)+'</script></head>')
        .replace('"@type": "WebApplication"', '"@type": ["SoftwareApplication","WebApplication"]')
        .replace('<footer',faq+'<footer');
    writeFileSync(stage+'/'+file,page.replaceAll('https://cdn.jsdelivr.net/npm/','/vendor/'));
}
const pdfScript=read('pdf-studio.js').replaceAll('https://cdn.jsdelivr.net/npm/','/vendor/')
    .replace("const base='/vendor/',fallback=", "const base=self.location.origin+'/vendor/',fallback=");
writeFileSync(stage+'/pdf-studio.js',pdfScript);
const script=read('sonicshrink-app-v2.js').replaceAll('https://cdn.jsdelivr.net/npm/','/vendor/')
    .replace("const root='/vendor/'","const root=self.location.origin+'/vendor/'")
    .replace("const base='/vendor/wasm-", "const base=self.location.origin+'/vendor/wasm-")
    .replace("importScripts('/vendor/lamejs","importScripts(self.location.origin+'/vendor/lamejs");
writeFileSync(stage+'/sonicshrink-app-v2.js',script);
writeFileSync(stage+'/_headers','/sw.js\n  Cache-Control: no-cache\n/offline.js\n  Cache-Control: no-cache\n/vendor/*\n  Cache-Control: public, max-age=31536000, immutable\n/vendor/mediabunny@1.59.0/dist/bundles/mediabunny.min.cjs\n  Content-Type: application/javascript\n');
const shell = ['/','/media-worker.js','/languages.js','/brand.svg','/glass.js','/studio-catalog.js','/shrinky-assistant.js','/background.html','/studio.html','/studio.js','/studio-transfer.js','/pdf-studio.js','/manifest.json',
    ...pages.map(slug=>'/'+(slug||'index.html')),'/processing.js','/sonicshrink-app-v2.js','/manifest.webmanifest','/icon-192.png','/icon-512.png'];
const hash = createHash('sha256');
const paths = ['/'];
for (const file of readdirSync(stage,{recursive:true,withFileTypes:true})) {
    if (!file.isFile()) continue;
    const full = file.parentPath+'/'+file.name;
    const url = full.slice(stage.length);
    if (url.endsWith('.html')) {
        const additions = '<link rel="manifest" href="/manifest.json"><script src="/register.js" defer></script>';
        writeFileSync(full,read(full).replace('</head>',additions+'</head>'));
    }
    if (url.endsWith('.css') || url.endsWith('.woff2')) shell.push(url);
    hash.update(url).update(readFileSync(full));
    paths.push(url);
}
copy('register.js');
shell.push('/register.js');
paths.push('/register.js');
hash.update(read('register.js')).update(read('sw.js'));
const config = 'const BUILD_VERSION='+JSON.stringify(hash.digest('hex').slice(0,16))+
    ', SHELL='+JSON.stringify(shell)+', PUBLIC_FILES='+JSON.stringify(paths)+';\n';
// Keep the original worker URL for existing registrations.
for(const file of ['sw.js','offline.js'])writeFileSync(stage+'/'+file,config+read('sw.js'));
if (existsSync('site-dist')) {
    if (!existsSync('site-dist/_headers')) throw Error('Refusing to replace unrecognized site-dist');
    const previous=stage+'-old';
    renameSync('site-dist',previous);
    try { renameSync(stage,'site-dist'); }
    catch (error) {renameSync(previous,'site-dist');throw error;}
    rmSync(previous,{recursive:true});
} else renameSync(stage,'site-dist');
