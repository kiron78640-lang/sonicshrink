import routes from './site-dist/routes.json' with {type:'json'};
import {renderHead} from './route-meta.mjs';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pdf = url.pathname === '/pdf-studio.html';
    if (url.pathname === '/') url.pathname = '/index.html';
    const params = url.searchParams;
    const studio = params.get('studio');
    if (!pdf && studio === 'pdf') {
      url.pathname = '/pdf-studio.html';
      params.delete('studio');
      return Response.redirect(url, 301);
    }
    if (studio === 'ai-photo') params.set('studio','photo');
    const key = pdf ? 'tool' : params.has('action') ? 'action' : 'studio';
    let slug = (pdf?'pdf-studio.html':'')+'?'+key+'='+params.get(key);
    if (!pdf && url.pathname==='/index.html' && params.has('editor')) {
      const editor=params.get('editor');
      const pages={audio:'audio-compressor',video:'video-compressor',extract:'video-to-mp3',gif:'video-to-gif',
        cutter:'mp3-cutter',photo:'ai-photo-editor',compress:'image-compressor',resize:'image-resizer',
        upscale:'image-upscaler',background:'remove-background'};
      const target=Object.hasOwn(pages,editor)?pages[editor]+'.html':'?action='+editor;
      if(Object.hasOwn(routes,target))slug=target;
    }
    const asset = await env.ASSETS.fetch(new Request(url,request));
    if (request.method !== 'GET' || asset.status !== 200 || !Object.hasOwn(routes,slug)) return asset;
    // Social crawlers and search engines should see the right head before JS runs.
    const headers = new Headers(asset.headers);
    for (const name of ['content-length','content-encoding','etag','last-modified']) headers.delete(name);
    headers.set('Cache-Control','no-store, no-transform');
    return new Response(renderHead(await asset.text(),slug,routes[slug]),{headers});
  }
};
