const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
function ruler(parent,duration){
 const el=document.createElement('div');
 el.className='studio-ticks';
 el.setAttribute('aria-hidden','true');
 parent.append(el);
 for(let i=0;i<=4;i++){
  const tick=document.createElement('span'),t=i*duration/4;
  tick.textContent=duration<8?t.toFixed(1)+'s':clock(t);
  el.append(tick);
 }
}

// Read frames locally, never seeking the user's player. Stop decoding on replacement.
function film(video,canvas){
 const src=video.currentSrc, w=video.videoWidth,h=video.videoHeight;
 const small=navigator.deviceMemory<=2||(!navigator.deviceMemory&&navigator.maxTouchPoints>0);
 const count=small||matchMedia('(max-width:640px)').matches?5:9;
 const cell=canvas.clientWidth&&canvas.clientHeight?Math.max(40,Math.min(190,Math.round(canvas.clientWidth*64/(canvas.clientHeight*count)))):90;
 canvas.width=count*cell;canvas.height=64;
 canvas.dataset.frames='0';
 if(!src.startsWith('blob:')||!w||!h||w*h>(small?1280*720:2560*1440))return;
 const v=document.createElement('video');
 v.muted=true;v.playsInline=true;v.preload='auto';
 const g=canvas.getContext('2d');
 let i=0,done=false;
 function stop(){
  if(done)return;
  done=true;clearTimeout(timer);
  v.onerror=v.onloadeddata=v.onseeked=null;v.removeAttribute('src');v.load();
 }
 const timer=setTimeout(stop,9000);
 function seek(){
  if(done||video.currentSrc!==src||i>=count)return stop();
  v.currentTime=(i+.5)*video.duration/count;
 }
 v.onerror=stop;v.onloadeddata=seek;
 v.onseeked=()=>{
  if(done)return;
  const k=Math.max(cell/w,64/h);
  g.drawImage(v,(w-cell/k)/2,(h-64/k)/2,cell/k,64/k,i*cell,0,cell,64);
  canvas.dataset.frames=String(++i);seek();
 };
 v.src=src;
 return stop;
}
export function timeline(){
 const get=id=>document.getElementById(id);
 const video=get('sourceVideoPlayer'),deck=document.querySelector('.trim-deck');
 const audio=get('sourceAudioPlayer'),wave=get('realWaveWrap');
 if(!deck||!video||!wave||!audio||deck.querySelector('.film'))return;
 const a=get('vTrimStartRange'),b=get('vTrimEndRange');
 const settings=get('videoControlsPanel');
 const swaps=[];
 if(settings){
  for(const [where,target,title] of [[settings,deck,'Go to timeline'],[deck,settings,'Video settings']]){
   const jump=document.createElement('button');
   jump.type='button';jump.className='studio-jump';jump.textContent=title;
   jump.onclick=()=>target.scrollIntoView({block:'center',behavior:'instant'});
   where.append(jump);swaps.push(jump);
  }
  function syncLinks(){
   for(const jump of swaps)jump.hidden=deck.hidden||settings.classList.contains('hidden')||settings.hidden;
  }
  const obs=new MutationObserver(syncLinks);
  for(const item of [deck,settings])obs.observe(item,{attributes:true,attributeFilter:['hidden','class']});
  syncLinks();
 }
 const group=document.createElement('section');
 group.className='clip-timeline';
 group.innerHTML='<div class="clip-label"><strong>Selection</strong><output></output><button type="button">Full clip</button></div><div class="film"><canvas aria-hidden="true"></canvas><div class="clip-window"><button type="button" aria-label="Adjust trim start" role="slider"></button><button type="button" aria-label="Adjust trim end" role="slider"></button></div><i></i></div>';
 deck.prepend(group);
 const track=group.querySelector('.film'),box=track.querySelector('.clip-window');
 const handles=[...box.children],cursor=track.querySelector('i'),summary=group.querySelector('output');
 let cleanup;
 function update(){
  const d=video.duration;
  if(!Number.isFinite(d)||!d)return;
  const lo=Math.max(0,+a.value),hi=Math.min(d,+b.value);
  box.style.left=100*lo/d+'%';box.style.right=(100-100*hi/d)+'%';
  // Very short ranges still need two separate grab targets.
  const gap=track.clientWidth*(hi-lo)/d;
  const shift=Math.max(0,(matchMedia('(max-width:640px)').matches?22:16)-gap*.5);
  handles[0].style.transform='translateX(-'+Math.min(shift,lo/d*track.clientWidth)+'px)';
  handles[1].style.transform='translateX('+Math.min(shift,(1-hi/d)*track.clientWidth)+'px)';
  cursor.style.left=(video.currentTime/d*100)+'%';
  summary.textContent=Math.max(0,hi-lo).toFixed(1)+' s';
  handles.forEach((btn,i)=>{
   const t=i?hi:lo;
   btn.setAttribute('aria-valuemin',i?lo+.3:0);
   btn.setAttribute('aria-valuemax',i?d:hi-.3);
   btn.setAttribute('aria-valuenow',t);
   btn.setAttribute('aria-valuetext',t.toFixed(1)+' seconds');
   btn.title=(i?'Out ':'In ')+t.toFixed(1)+'s';
  });
 }
 function set(el,n){
  video.pause();el.value=n;
  el.dispatchEvent(new Event('input',{bubbles:true}));
  video.currentTime=+el.value;update();
 }
 const position=e=>{
  const r=track.getBoundingClientRect();
  return video.duration*Math.min(1,Math.max(0,(e.clientX-r.left)/r.width));
 };
 track.onpointerdown=e=>{
  if(e.button||e.target.closest('button'))return;
  video.pause();video.currentTime=position(e);update();
 };
 handles.forEach((btn,i)=>{
  const el=i?b:a;
  el.addEventListener('input',update);
  btn.onpointerdown=e=>{if(!e.button){video.pause();btn.setPointerCapture(e.pointerId)}};
  btn.onpointermove=e=>{if(btn.hasPointerCapture(e.pointerId))set(el,position(e))};
  btn.onkeydown=e=>{
   const n=e.shiftKey?1:.1;
   const map={ArrowLeft:-n,ArrowRight:n,ArrowUp:n,ArrowDown:-n};
   if(Object.hasOwn(map,e.key)){e.preventDefault();set(el,+el.value+map[e.key])}
  };
 });
 group.querySelector('.clip-label button').onclick=()=>{
  // A clip can end between 100 ms range steps. Reset without truncating it.
  const previous=b.step;
  b.step='any';set(b,video.duration);set(a,0);b.step=previous;
 };
 function clear(){cleanup?.();group.querySelector('.studio-ticks')?.remove()}
 video.addEventListener('loadedmetadata',()=>queueMicrotask(()=>{
  clear();
  if(!Number.isFinite(video.duration)||video.duration<.4)return;
  ruler(group,video.duration);
  cleanup=film(video,track.querySelector('canvas'));
  update();
 }));
 for(const ev of ['timeupdate','seeked','durationchange'])video.addEventListener(ev,update);
 video.addEventListener('emptied',clear);
 window.addEventListener('pagehide',()=>cleanup?.());
 audio.addEventListener('loadedmetadata',()=>{
  wave.querySelector('.studio-ticks')?.remove();
  if(Number.isFinite(audio.duration))ruler(wave,audio.duration);
 });
 audio.addEventListener('emptied',()=>wave.querySelector('.studio-ticks')?.remove());
}
