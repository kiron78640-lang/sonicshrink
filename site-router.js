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
    const slug = (pdf?'pdf-studio.html':'')+'?'+key+'='+params.get(key);
    const asset = await env.ASSETS.fetch(new Request(url,request));
    if (request.method !== 'GET' || asset.status !== 200 || !Object.hasOwn(routes,slug)) return asset;
    // Social crawlers and search engines should see the right head before JS runs.
    const headers = new Headers(asset.headers);
    for (const name of ['content-length','content-encoding','etag','last-modified']) headers.delete(name);
    return new Response(renderHead(await asset.text(),slug,routes[slug]),{headers});
  }
};
