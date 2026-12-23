import {timeline} from './timeline.js';

// The illustrations are drawn at their final size. No image downloads on Home.
const tiles={
 audio:['#7b51cf','#e498c7',Array.from({length:17},(_,i)=>{
  const h=[12,24,38,20,47,68,52,32,17,36,57,44,28,43,27,20,9][i];
  return '<rect x="'+(8+i*6.5)+'" y="'+(43-h/2)+'" width="4.7" height="'+h+'" rx="2.35"/>';
 }).join('')],
 video:['#3269cf','#75b9ff','<rect x="27" y="11" width="83" height="51" rx="10" fill-opacity=".4" transform="rotate(9 68 37)"/><g transform="rotate(-8 53 45)"><rect x="10" y="20" width="85" height="54" rx="11"/><path d="M46 34L66 47 46 60Z" fill="white"/></g>'],
 image:['#137e89','#7edbce','<rect x="27" y="12" width="72" height="57" rx="9" fill-opacity=".4" transform="rotate(11 63 40)"/><g transform="rotate(-8 54 42)"><rect x="14" y="13" width="72" height="58" rx="9"/><circle cx="33" cy="30" r="7" fill="white"/><path d="M18 61 39 43 49 52 65 33 82 56V66H18Z" fill="#f5feff" fill-opacity=".72"/></g>'],
 pdf:['#cd5851','#ffaa88','<rect x="42" y="13" width="51" height="62" rx="6" fill-opacity=".5" transform="rotate(14 67 44)"/><g transform="rotate(-7 50 42)"><path d="M26 18Q26 10 34 10H64L78 24V70Q78 76 71 76H33Q26 76 26 69Z"/><path d="M63 11V25H77" fill="white" fill-opacity=".65"/><path d="M37 37H66M37 46H66M37 55H56" fill="none" stroke="white" stroke-width="3" stroke-linecap="round"/></g>'],
 photo:['#6546ce','#bd98ff',Array.from({length:6},(_,i)=>'<ellipse rx="15" ry="31" transform="rotate('+i*60+' 57 43)" cx="57" cy="34" fill-opacity=".48"/>').join('')+'<path fill="#fff" d="M57 26Q58 42 74 43Q58 44 57 60Q56 44 40 43Q56 42 57 26Z"/>'],
 background:['#207f9c','#8bdaff','<defs><pattern id="squares" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M0 0H8V8H0ZM8 8H16V16H8Z" fill="#72b6da"/></pattern></defs><g transform="rotate(-8 60 44)"><rect x="18" y="14" width="78" height="58" rx="10" fill="url(#squares)" stroke="#91c0dd"/><circle cx="70" cy="42" r="25"/><circle cx="64" cy="35" r="9" fill="#fff" fill-opacity=".3"/></g>'],
 product14:['#c07926','#fbc778','<path d="M18 25L57 7L96 25L57 46Z"/><path d="M18 25V60L57 79V46Z" fill-opacity=".74"/><path d="M57 46V79L96 60V25Z"/><path d="M38 16L77 35V51" fill="none" stroke="white" stroke-opacity=".65" stroke-width="5"/>'],
 ocr:['#5463c6','#97a6fe','<rect x="29" y="12" width="58" height="62" rx="8" fill-opacity=".42"/><path d="M15 30V14H32M15 55V71H32M100 30V14H83M100 55V71H83M37 26H75M37 34H68M37 53H75M37 61H70" fill="none" stroke-width="3" stroke-linecap="round"/><path d="M10 43H105" stroke-width="5" stroke-linecap="round"/>']
};
function illustrations(){
 for(const a of document.querySelectorAll('#idleOverview [data-studio]')){
  const k=a.dataset.studio;if(!tiles[k])continue;
  const [ink,light,shape]=tiles[k],g='object-'+k;
  a.style.setProperty('--hue',ink);
  a.insertAdjacentHTML('beforeend','<svg class="studio-art" aria-hidden="true" viewBox="0 0 116 86"><defs><linearGradient x1=".12" y1="0" x2=".85" y2="1" id="'+g+'"><stop stop-color="'+light+'"/><stop offset="1" stop-color="'+ink+'"/></linearGradient></defs><g fill="url(#'+g+')" stroke="'+(k==='ocr'?ink:'#ffffff88')+'" stroke-width=".7">'+shape+'</g></svg>');
 }
}
export function workbench(){
 illustrations();
 studioBar();
 timeline();
 const lab=document.getElementById('ultimateLab');
 if(lab)photoPresets(lab);
}
function photoPresets(lab){
 const row=document.createElement('div');
 row.className='look-strip';row.hidden=true;
 const fields=['brightness','contrast','saturation','warmth','smooth'];
 const looks={Original:[100,100,100,0,0],Portrait:[105,97,105,8,1],Cinema:[97,118,82,-6,0],Vivid:[104,111,132,2,0],Mono:[104,118,0,0,0]};
 const controls=document.getElementById('ulControls');
 function sync(){
  const current=fields.map(k=>Number(document.getElementById('ul-'+k)?.value));
  row.hidden=!lab.querySelector('#ssLivePhoto:not([hidden])')||!controls.querySelector('#ul-brightness')||!document.getElementById('ul-brightness').closest('label').getClientRects().length;
  for(const b of row.children)b.setAttribute('aria-pressed',String(looks[b.textContent].every((x,i)=>current[i]===x)));
 }
 for(const [label,values] of Object.entries(looks)){
  const button=document.createElement('button');
  button.type='button';button.textContent=label;
  button.onclick=()=>{
   if(document.getElementById('ulRun').disabled)return;
   fields.forEach((name,i)=>{
    const input=document.getElementById('ul-'+name);
    input.value=values[i];input.dispatchEvent(new Event('input',{bubbles:true}));
   });
   sync();
  };
  row.append(button);
 }
 controls.before(row);
 controls.addEventListener('input',sync);
 const observe=new MutationObserver(sync);
 for(const el of [controls,document.getElementById('ulPreview')])
   observe.observe(el,{attributes:true,attributeFilter:['hidden','class','style'],childList:true,subtree:true});
 lab.addEventListener('click',()=>requestAnimationFrame(sync));
}

function studioBar(){
 const dir=document.querySelector('#studioDirectory')
 if(!dir)return
 const bar=document.createElement('nav')
 bar.id='editorLane'
 bar.setAttribute('aria-label','Studio tools')
 dir.after(bar)
 function render(){
  const state=history.state?.sonic15,group=state?.studio
  bar.hidden=!group||state.depth!==2||document.body.dataset.route==='home'||document.body.dataset.route.startsWith('directory-')
  if(bar.hidden)return
  const {groups,tools}=window.ssCatalog
  bar.replaceChildren()
  for(const key of groups[group]||[]){
    const button=document.createElement('button')
    button.type='button'
    button.textContent=tools[key][0]
    button.setAttribute('aria-pressed',String(key===state.key))
    button.onclick=()=>{if(key!==state.key)window.ssFindTools.openTool(key)}
    bar.append(button)
    if(key===state.key)bar.scrollLeft=button.offsetLeft-bar.offsetLeft-15
  }
 }
 const update=()=>queueMicrotask(render)
 new MutationObserver(update).observe(document.body,{attributes:true,attributeFilter:['data-route','data-analytics-tool']})
 window.addEventListener('popstate',update)
 render()
}
