import {etch} from './prism.mjs';
import {art} from './studio-art.mjs';
import {build,transform} from 'esbuild-wasm';
import {renderHead,canonicalPath} from './route-meta.mjs';
import {runInNewContext} from 'node:vm';
import {readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, readdirSync, renameSync, mkdtempSync, rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname} from 'node:path';

const preview = process.env.SONIC_PREVIEW==='1';
const destination=preview?'preview-dist':'site-dist';
// Git substitutes this marker in source archives, where .git is absent.
const archivedRevision='$Format:%H$';
const sha=preview?(!existsSync('.git')&&/^[a-f0-9]{40}$/.test(archivedRevision)?archivedRevision:(await import('node:child_process')).execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()):'';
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
for (const file of ['media-worker.js','brand.svg','studio-catalog.js','share.jpg','manifest.webmanifest','icon-192.png','icon-512.png','.well-known/security.txt','studio.html',
    'processing.js']) copy(file);
for (const family of ['inter','plus-jakarta-sans']) {
    const dir='node_modules/@fontsource-variable/'+family;
    copy(dir+'/files/'+family+'-latin-wght-normal.woff2',family+'.woff2');
    copy(dir+'/LICENSE',family+'-license.txt');
}
const font='node_modules/@fontsource/noto-sans-bengali/';
copy(font+'files/noto-sans-bengali-bengali-700-normal.woff2','bengali.woff2');
copy(font+'LICENSE','bengali-license.txt');
const origin='https://weartrendora.com/';
const locales=['en','bn','hi','ta','te','mr','es','gu','kn','ml','pa','ur','fr','de','pt','ar','ru','ja','ko','zh','id','tr','x-default'];
const env={window:{},location:{search:''},URLSearchParams};
runInNewContext(read('studio-catalog.js'),env);
const {tools,groups,batches,docs,studioRoutes,studios}=env.window.ssCatalog;
const pages=['',...Object.values(studioRoutes),'pdf-studio.html'];
const routes={};
for(const slug of pages){
    const html=read(slug||'index.html');
    routes[slug]=[html.match(/<title>(.*?)<\/title>/)[1],html.match(/name="description" content="([^"]+)"/)[1]].map(x=>x.replaceAll('&amp;','&'));
}
for(const [key,ids] of Object.entries(groups)){
    const name={audio:'Audio Studio',video:'Video Studio',image:'Image Studio',photo:'AI Studio',more:'All tools'}[key];
    routes['?studio='+key]=[name+' | SonicShrink',name+' — '+ids.map(id=>tools[id][0]).join(', ')+'.'];
}
for(const [id,[title,desc]] of Object.entries(tools)){
    if(!studioRoutes[id]&&id!=='pdf')routes['?action='+id]=[title+' | SonicShrink',desc+' with SonicShrink.'];
}
for(const [group,ops] of Object.entries(batches))for(const [id,label] of Object.entries(ops)){
    routes['?action=batch-'+id]=[label+' – '+group+' | SonicShrink',label+' for up to eight files. Download individual results or a ZIP from SonicShrink.'];
}
for(const [id,label] of Object.entries(docs)){
    routes['pdf-studio.html?tool='+id]=[label+' | SonicShrink PDF Studio',label+' in SonicShrink PDF Studio. Select your files, review the options and download the result.'];
}
writeFileSync(stage+'/routes.json',JSON.stringify(routes));
const canonicalPaths=Object.fromEntries(Object.keys(routes).map(key=>[key,canonicalPath(key)]));
writeFileSync(stage+'/studio-catalog.js',read('studio-catalog.js')+'\nwindow.ssCatalog.routes='+JSON.stringify(routes)+';window.ssCatalog.canonicalPaths='+JSON.stringify(canonicalPaths)+';');
const robots='User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: '+origin+'sitemap.xml\n';
const sitemap='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
    pages.map(slug=>'  <url><loc>'+origin+slug+'</loc></url>').join('\n')+'\n</urlset>\n';
writeFileSync(stage+'/robots.txt',robots);
writeFileSync(stage+'/sitemap.xml',sitemap);
if(process.argv.includes('--publish-seo')){
    mkdirSync('public',{recursive:true});
    for(const dir of ['public/','']){
        writeFileSync(dir+'robots.txt',robots);
        writeFileSync(dir+'sitemap.xml',sitemap);
    }
}
writeFileSync(stage+'/background.html','<!doctype html><html lang="en"><head><title>Background Remover | SonicShrink</title><meta name="robots" content="noindex,follow"><link rel="canonical" href="'+origin+'remove-background.html"><meta http-equiv="refresh" content="0; url=/remove-background.html"></head><body><a href="/remove-background.html">Remove background</a></body></html>');
// Split the original embedded WebPs once; native lazy loading fetches only visible styles.
const previews=JSON.parse(read('sonicshrink-previews-v2.js').split('const p=')[1].split(';document.querySelectorAll')[0]);
mkdirSync(stage+'/styles');
for(const [id,uri] of Object.entries(previews)){
    if(!/^[a-f0-9]+$/.test(id)||!uri.startsWith('data:image/webp;base64,'))throw Error('Invalid style asset');
    writeFileSync(stage+'/styles/'+id+'.webp',Buffer.from(uri.split(',')[1],'base64'));
}
const sharedCSS=read('studio.css')+'\n'+read('glass.css')+'\n'+read('spatial.css');
function stylesheet(css){
    const hash=createHash('sha256').update(css).digest('hex').slice(0,16);
    writeFileSync(stage+'/'+hash+'.css',css);
    return '<link rel="stylesheet" href="/'+hash+'.css">';
}
const commonLink=stylesheet(sharedCSS+art+read('atelier.css')+read('clarity.css')+read('workbench.css')+etch+read('prism.css'));
for (const slug of pages) {
    const file = slug || 'index.html';
    // Keep the original cascade, but share the studio styles across documents before fonts.
    let css='@layer prism,workbench;';
    const markup=read(file)
        .replaceAll('AI Photo Studio','AI Studio')
        .replaceAll('</svg><span>Photo</span>', '</svg><span>AI Studio</span>')
        .replaceAll('href="/?studio=photo">Photo</a>', 'href="/?studio=photo">AI Studio</a>')
        .replaceAll('href="/ai-photo-editor.html">Photo</a>', 'href="/ai-photo-editor.html">AI Styles</a>')
        .replaceAll('Artistic styles &amp; restore','Create, Enhance &amp; Transcribe')
        .replace(/src="data:image\/gif;[^"]+" data-ss-preview="([a-f0-9]+)"/g,(_,id)=>{
            if(!previews[id])throw Error('Missing style '+id);
            return 'src="/styles/'+id+'.webp"';
        })
        .replace(/<style[^>]*>([\s\S]*?)<\/style>/g,(tag,style)=>{
        if(style.length<1500)return tag;
        css+=style+'\n';
        return '';
    }).replace(/<link rel="stylesheet" href="\/(glass|studio)\.css">/g,'');
    const html=markup.replace('<meta name="theme-color"', stylesheet(css)+commonLink+'<meta name="theme-color"')
        .replace(/src="sonicshrink-app-v2.js\?v=\d+"/,'src="/sonicshrink-app-v2.js"');
    const alternatives=locales.map(lang=>
        '<link rel="alternate" hreflang="'+lang+'" href="'+origin+slug+(lang==='x-default'?'':'?lang='+lang)+'">').join('\n');
    const questions=[
        ['How can I find a tool?', 'Open Shrinky and type the tool name. Select a suggestion to open it.'],
        ['Does Shrinky need an account?', 'No. Its help and tool directory work offline after the site is cached. Cloud processing needs an internet connection.']
    ];
    const schema={'@context':'https://schema.org','@type':'FAQPage',mainEntity:questions.map(([name,text])=>({
        '@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}
    }))};
    const faq='<details class="help-faq"><summary>Frequently asked questions</summary>'+questions.map(([q,a])=>'<strong>'+q+'</strong><p>'+a+'</p>').join('')+'</details>';
    let page=html.replace('</head>',alternatives+'<script type="application/ld+json">'+JSON.stringify(schema)+'</script></head>')
        .replace('"@type": "WebApplication"', '"@type": ["SoftwareApplication","WebApplication"]')
        .replace('<footer',faq+'<footer')
        .replace(/<img (?![^>]*loading=)(?![^>]*brand.svg)/g,'<img loading="lazy" ');
    // Reserve the final grid before the editor modules initialize.
    if(!slug){
        page=page.replace('<body data-ss-page','<body data-route="home" data-ss-page')
            .replace(/(<section [^>]*id="idleOverview">)(.*?)<\/section>/s,(_,start,cards)=>{
                let n=0;
                const escape=text=>text.replaceAll('&','&amp;');
                const initial=cards.replace(/<p>.*?<\/p>/g,()=>'<p>'+escape(studios[n++][2])+'</p>');
                const hrefs=['/remove-background.html','/?action=product14','/pdf-studio.html?tool=ocr'];
                const extras=studios.slice(n).map(([id,title,desc],i)=>
                    '<a href="'+hrefs[i]+'" class="bento-card"><div class="bento-icon"></div><h3>'+title+'</h3><p>'+escape(desc)+'</p></a>');
                let i=0;
                const complete=(initial+extras.join('')).replaceAll('class="bento-card"',()=>
                    'class="bento-card" data-studio="'+studios[i++][0]+'"');
                // Native links remain navigable by keyboard and by crawlers.
                const links=complete.replace(/<div class="bento-card" data-studio="(\w+)"([^>]*)>(.*?)<button class="bento-cta" type="button"([^>]*)><\/button><\/div>/gs,
                    (_,id,attrs,content,action)=>'<a href="/?studio='+id+'" class="bento-card" data-studio="'+id+'"'+attrs+'>'+content+
                        '<span class="bento-cta"'+action+'></span></a>');
                return start+links+'</section>';
            });
    }
    writeFileSync(stage+'/'+file,renderHead(page,slug,routes[slug]).replaceAll('https://cdn.jsdelivr.net/npm/','/vendor/'));
}
const pdfScript=read('pdf-studio.js').replaceAll('https://cdn.jsdelivr.net/npm/','/vendor/')
    .replace("const base='/vendor/',fallback=", "const base=self.location.origin+'/vendor/',fallback=");
writeFileSync(stage+'/pdf-studio.js',pdfScript);
const script=read('pdf-pane.js')+';\n'+read('sonicshrink-app-v2.js').replaceAll('https://cdn.jsdelivr.net/npm/','/vendor/')
    .replace("const root='/vendor/'","const root=self.location.origin+'/vendor/'")
    .replace("const base='/vendor/wasm-", "const base=self.location.origin+'/vendor/wasm-")
    .replace("importScripts('/vendor/lamejs","importScripts(self.location.origin+'/vendor/lamejs");
writeFileSync(stage+'/sonicshrink-app-v2.js',script);
// Mutable entry points must be revalidated, and their exact release bytes preserved.
const entryHeaders=['/',...pages.filter(Boolean).map(name=>'/'+name),'/index.html','/sw.js','/offline.js',
    '/processing.js','/sitemap.xml','/robots.txt','/sonic-release.txt']
    .map(path=>path+'\n  Cache-Control: no-cache, no-transform\n').join('');
writeFileSync(stage+'/_headers',entryHeaders+'/vendor/*\n  Cache-Control: public, max-age=31536000, immutable\n/vendor/mediabunny@1.59.0/dist/bundles/mediabunny.min.cjs\n  Content-Type: application/javascript\n');
// Collapse the assistant's module waterfall, keeping the classic editor
// scripts separate and deferred. Their worker sources rely on function names.
await build({entryPoints:['shrinky-assistant.js'],bundle:true,format:'esm',target:'es2022',
    minify:true,outfile:stage+'/shrinky-assistant.js'});
for(const file of readdirSync(stage)){
    const css=file.endsWith('.css');
    if(!css && !['sonicshrink-app-v2.js','processing.js','pdf-studio.js','studio-catalog.js','media-worker.js'].includes(file))continue;
    const path=stage+'/'+file;
    const {code}=await transform(read(path),{loader:css?'css':'js',minifyWhitespace:true,
        minifySyntax:!css,target:css?['safari16','chrome110']:'es2022'});
    writeFileSync(path,code);
}
copy("local-tools.js");
copy("super-resolution.js");
for(const name of ["tf-backend-wasm.min.js","tfjs-backend-wasm.wasm","tfjs-backend-wasm-simd.wasm","tfjs-backend-wasm-threaded-simd.wasm"])copy("node_modules/@tensorflow/tfjs-backend-wasm/dist/"+name,"vendor/tf-4.11.0/"+name);
copy("node_modules/@tensorflow/tfjs/dist/tf.min.js","vendor/tf-4.11.0/tf.min.js");
copy("node_modules/@upscalerjs/default-model/models","vendor/rdn-1.0.0");
copy("node_modules/@upscalerjs/default-model/LICENSE","vendor/rdn-1.0.0/LICENSE");
const shell = ['/local-tools.js','/','/media-worker.js','/brand.svg','/studio-catalog.js','/shrinky-assistant.js','/background.html','/studio.html','/pdf-studio.js','/manifest.json',
    ...pages.map(slug=>'/'+(slug||'index.html')),'/processing.js','/sonicshrink-app-v2.js','/manifest.webmanifest','/icon-192.png','/icon-512.png'];
const hash = createHash('sha256');
const paths = ['/'];
for (const file of readdirSync(stage,{recursive:true,withFileTypes:true})) {
    if (!file.isFile()) continue;
    const full = file.parentPath+'/'+file.name;
    const url = full.slice(stage.length);
    if (url.endsWith('.html')) {
        const additions = (preview ? '<meta name="sonic-preview" content="local"><meta name="sonic-revision" content="'+sha+'">' : '') + '<link rel="manifest" href="/manifest.json"><script src="/register.js" defer></script>';
        writeFileSync(full,read(full).replace('</head>',additions+'</head>'));
    }
    if (url.endsWith('.css') || url.endsWith('.woff2')) shell.push(url);
    hash.update(url).update(readFileSync(full));
    paths.push(url);
}
if(preview){
    writeFileSync(stage+'/register.js',"if('serviceWorker' in navigator)navigator.serviceWorker.getRegistration('/').then(r=>r?.unregister()).catch(()=>{});");
}else copy('register.js');
shell.push('/register.js');
paths.push('/register.js');
hash.update(read('register.js')).update(read('sw.js'));
const config = 'const BUILD_VERSION='+JSON.stringify(hash.digest('hex').slice(0,16))+
    ', SHELL='+JSON.stringify(shell)+', PUBLIC_FILES='+JSON.stringify(paths)+';\n';
// Keep the original worker URL for existing registrations.
for(const file of ['sw.js','offline.js'])writeFileSync(stage+'/'+file,config+read('sw.js'));
if(preview){
    const extras={'?review=chat':['Shrinky AI'],'?review=library':['My Studio'],'?review=utilities':['Utilities'],'?review=jobs':['My Jobs']};
    const links=Object.entries({...extras,...routes}).map(([url,[title]])=>
        '<a href="/'+url+'">'+title.split('|')[0].replaceAll('&','&amp;').replaceAll('<','&lt;')+'</a>').join('');
    writeFileSync(stage+'/review.html',`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>SonicShrink preview</title>
    <style>body{font:16px system-ui;color:#172147;background:#eff2fc;max-width:1080px;margin:4vw auto;padding:16px}nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:10px}a{padding:15px;border-radius:14px;background:white;color:#4038b0;text-decoration:none}a:hover,a:focus-visible{outline:2px solid}code{overflow-wrap:anywhere}
    input{width:100%;max-width:32em;box-sizing:border-box;padding:12px;border-radius:14px;border:1px solid #899ab8;font:inherit}
    output{display:block;margin:16px 0;font-size:.9em}
    @media(prefers-color-scheme:dark){body{background:#121925;color:#ebf1ff}a,input{color:#d2dfff;background:#222e44}}
    </style>
    <h1>SonicShrink Pro</h1><p>Studio · base <code>${sha}</code></p><input type="search" aria-label="Filter preview links" placeholder="Search studios and tools">
    <p id="gateway" role="status">Checking local media service…</p>
    <output aria-live="polite"></output><nav>${links}</nav>
    <script>
    const gateway=document.querySelector('#gateway');
    Promise.all(['/revision.json','/v1/health'].map(async path=>{
        const response=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(5000)});
        if(!response.ok)throw Error();
        return response.json();
    })).then(([revision,health])=>{
        if(revision.sha!=='${sha}')gateway.textContent='The build changed. Reload this review before testing.';
        else if(health.status==='ok')gateway.textContent='Local media service connected. External AI access is separate.';
        else throw Error();
    }).catch(()=>gateway.textContent='Could not verify the preview and media service. On-device tools can still run.');
    const search=document.querySelector('input');
    const entries=[...document.querySelectorAll('nav a')];
    function filter(){
        const query=search.value.trim().toLowerCase();
        let count=0;
        for(const a of entries){
            a.hidden=!(a.textContent+' '+a.getAttribute('href')).toLowerCase().includes(query);
            if(!a.hidden)count++;
        }
        document.querySelector('output').textContent=count+' of '+entries.length+' preview links';
    }
    search.oninput=filter;
    filter();
    </script>`);
    const assets={'/review.html':createHash('sha256').update(readFileSync(stage+'/review.html')).digest('hex')};
    for(const path of paths.filter(p=>/\.(css|js|html)$/.test(p))){
        assets[path]=createHash('sha256').update(readFileSync(stage+path)).digest('hex');
    }
    writeFileSync(stage+'/revision.json',JSON.stringify({sha,build:'studio-'+createHash('sha256').update(JSON.stringify(assets)).digest('hex').slice(0,10),assets}));
}
if (existsSync(destination)) {
    if (!existsSync(destination+'/_headers')) throw Error('Refusing to replace unrecognized site-dist');
    const previous=stage+'-old';
    renameSync(destination,previous);
    try { renameSync(stage,destination); }
    catch (error) {renameSync(previous,destination);throw error;}
    rmSync(previous,{recursive:true});
} else renameSync(stage,destination);
