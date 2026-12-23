// Private development gateway. Only serve built assets and a local, isolated test API.
import http from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,extname,sep} from 'node:path';
const root=fileURLToPath(new URL('./preview-dist',import.meta.url)).replace(/\/$/,'');
const types={'.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.wasm':'application/wasm','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.xml':'application/xml'};
http.createServer((req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    if(!req.url.startsWith('/')||req.url.startsWith('//'))return res.writeHead(400).end();
    const path=new URL(req.url,'http://localhost').pathname;
    const fail=()=>{if(!res.headersSent)res.writeHead(503);res.end()};
    if(/^\/(v1\/(jobs(?:\/[0-9a-f]{64}(?:\/download)?)?|tools|health|providers|assist|chat)|transfer\/(part|cancel|start|status)|compress(-video)?|video-to-(gif|mp3)|process-(audio|pdf)|merge-pdf)$/.test(path)){
        if(req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin&&!['http://'+req.headers.host,'https://'+req.headers.host].includes(req.headers.origin)))return res.writeHead(403).end();
        const headers={};
        for(const [k,v] of Object.entries(req.headers))if(/^(content-type|content-length|x-sonic-.*)$/.test(k))headers[k]=v;
        const proxy=http.request({hostname:'127.0.0.1',port:3100,path:path==='/v1/health'?'/':path,method:req.method,headers},incoming=>{
            res.writeHead(incoming.statusCode,incoming.headers);incoming.pipe(res);
        });
        proxy.on('error',fail);
        res.on('close',()=>proxy.destroy());
        return req.pipe(proxy);
    }
    if(path==='/sw.js'||path==='/offline.js'){
        res.setHeader('Content-Type','application/javascript');
        return res.end('self.oninstall=()=>self.skipWaiting();self.onactivate=e=>e.waitUntil(self.registration.unregister());');
    }
    const file=resolve(root,'.'+(path==='/'?'/index.html':path));
    if(!file.startsWith(root+sep)||!statSync(file,{throwIfNoEntry:false})?.isFile())return res.writeHead(404).end();
    res.setHeader('Content-Security-Policy',"default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data:; object-src 'none'; form-action 'self'");
    res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');
    createReadStream(file).on('error',fail).pipe(res);
}).listen(3000,'0.0.0.0');
