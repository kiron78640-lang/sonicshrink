// Vector line studies for the studio headers. No network or animation loop.
const draw=(key,a,b)=>{
 let paths=''
 for(let i=0;i<52;i++){
 const t=i/51,angle=t*115,x=170+t*335,y=100+35*Math.sin(t*6)
 let shape=key==='audio'? `<path d="M0 100 Q100 100 165 ${70+t*90} C280 ${200-t*220} 325 ${-165+t*410} 445 ${120+t*25} S575 -25 720 85"/>`:
 key==='photo'?`<ellipse cx="400" cy="96" rx="142" ry="60" transform="rotate(${angle*1.56} 400 96)"/>`:
 key==='image'?`<path d="M0 180 Q155 ${70+t*125} 278 ${105+t*92} T463 ${30+t*162} T750 90"/>`:
 `<rect x="${x}" y="${y-67}" rx="16" width="${key==='pdf'?93:177}" height="134" transform="rotate(${angle*.6-35} ${x} ${y})"/>`
 paths+=shape
 }
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 200"><defs><linearGradient id="a"><stop stop-color="${a}" stop-opacity="0"/><stop offset=".35" stop-color="${a}"/><stop offset=".72" stop-color="${b}"/><stop offset="1" stop-color="${a}"/></linearGradient></defs><g fill="none" stroke="url(#a)" stroke-width="1.25" opacity=".76">${paths}</g></svg>`
 return `body[data-tone="${key}"],body[data-route="directory-${key}"]${key==='pdf'?',html.pdf-page body':''}{--etch:url(data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')});--tint:${a};--mist:${b}}`
}
export const etch=[['audio','#c698ff','#64e7ff'],['video','#73baff','#adc1ff'],['photo','#f590df','#cbb2ff'],['image','#53ebcd','#9fbcff'],['pdf','#ff9b88','#ffb6e4']].map(x=>draw(...x)).join('')
