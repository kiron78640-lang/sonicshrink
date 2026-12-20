// Inline, static vector artwork for unloaded workspaces. No animation loop or external assets.
const ink = '<defs><linearGradient id="a" x2="1" y2=".35"><stop stop-color="#ff659d"/><stop offset=".51" stop-color="#ae7bff"/><stop offset="1" stop-color="#35d8ff"/></linearGradient><linearGradient id="b" x2=".15" y2="1"><stop stop-color="#6241ed"/><stop offset=".55" stop-color="#f488bf"/><stop offset="1" stop-color="#ffdbac"/></linearGradient></defs>';
const repeat=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
const audio='<g stroke="url(#a)" stroke-width="3.4" stroke-linecap="round">'+
 '<path d="'+repeat(67,i=>{
    const h=Math.round(2+Math.sin(Math.PI*i/66)**2*(12+26*Math.sin(i*.21)**2+11*Math.cos(i*2)**2));
    return 'M'+(12+i*4.5)+' '+(62-h)+'v'+h*2;
 })+'"/></g><path d="M173 7v109" stroke="white"/><circle cx="173" cy="7" r="4" fill="white"/>';
const landscape='<rect x="-77" y="-45" width="154" height="90" rx="10" fill="url(#b)"/><circle cx="31" cy="-10" r="14" fill="#fff5db"/><path d="M-77 13L-45 -7 -21 12 1 1 43 26 77 6V35Q77 45 67 45H-67Q-77 45 -77 35" fill="#8351cb"/><path d="M-77 22Q-50 3 0 25T77 8V35Q77 45 67 45H-67Q-77 45 -77 35" fill="#322778"/>';
const layers=repeat(2,i=>'<rect transform="translate('+(160+(i?1:-1)*32)+' 62) rotate('+(i?9:-9)+')" x="-77" y="-43" width="154" height="86" rx="12" fill="url(#a)" opacity=".65" stroke="white"/>');
const photo=layers+'<g transform="translate(160 62)">'+landscape+'</g><path fill="white" d="M241 0Q241 22 219 22Q241 22 241 44Q241 22 263 22Q241 22 241 0"/>';
const video=repeat(3,i=>'<g transform="translate('+(43+i*117)+' 62) scale(.69 .87)" opacity="'+(i===1?1:.56)+'">'+landscape+'</g>')+repeat(22,i=>'<path stroke="#bbcaff" stroke-width="5" d="M'+(13+i*14)+' 12h7m-7 100h7"/>')+'<circle cx="160" cy="62" r="21" fill="#16123c" fill-opacity=".61" stroke="white"/><path fill="white" d="M155 52l15 10-15 10z"/>';
const pdf=repeat(3,i=>'<g transform="translate('+(160+[ -52,52,0 ][i])+' 62) rotate('+[-12,12,0][i]+')"><rect x="-39" y="-51" width="78" height="102" rx="8" fill="'+['#9581f4','#ffa2bd','white'][i]+'"/><rect x="-28" y="-40" width="56" height="26" rx="4" fill="url(#a)"/><path stroke="#574bb4" stroke-width="4" stroke-linecap="round" d="M-26 -4h50m-50 10h40m-40 10h48m-48 10h26"/></g>');
export const art=':root{'+Object.entries({audio,photo,video,pdf}).map(([key,shape])=>{
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 124">'+ink+shape+'</svg>';
 return '--art-'+key+':url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
}).join(';')+'}';
