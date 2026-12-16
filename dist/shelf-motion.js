/* Drag a shelf without changing the order of its books or duplicating people. */
'use strict';
const shelfMotionStates=new WeakMap();
let shelfGesture=null;
const shelfSystemMotion = matchMedia('(prefers-reduced-motion: reduce)');
const motionKey='wonju-shelf-effects';
let shelfOptIn=false;
try { shelfOptIn=localStorage.getItem(motionKey)==='on'; } catch {}
const shelfReducedMotion = () => shelfSystemMotion.matches && !shelfOptIn;
function updateShelfPreference() {
  const active=!shelfReducedMotion();
  document.documentElement.classList.toggle('shelf-effects',active);
  document.documentElement.classList.toggle('shelf-choice',shelfSystemMotion.matches);
  document.querySelectorAll('[data-shelf-effects]').forEach(button=>{
    button.setAttribute('aria-pressed',String(active));
    button.textContent=active?'서가 모션 끄기':'서가 모션 켜기';
  });
}
function shelfChoice() {
  return '<button type="button" data-shelf-effects aria-pressed="'+!shelfReducedMotion()+'">'+
    (shelfReducedMotion()?'서가 모션 켜기':'서가 모션 끄기')+'</button>';
}
updateShelfPreference();
document.addEventListener('click',event=>{
  if(!event.target.closest('[data-shelf-effects]'))return;
  shelfOptIn=!shelfOptIn;
  try { localStorage.setItem(motionKey,shelfOptIn?'on':'off'); } catch {}
  updateShelfPreference();
  if(!shelfOptIn) document.querySelectorAll('.shelf-scroll').forEach(stopShelfMotion);
});
function shelfMotionState(shelf){let value=shelfMotionStates.get(shelf);if(!value){value={frame:0,drift:0,lean:0,suppressClickUntil:0};shelfMotionStates.set(shelf,value)}return value}
function paintShelfMotion(shelf,drift=0,lean=0){const v=shelfMotionState(shelf);v.drift=drift;v.lean=lean;shelf.style.setProperty('--shelf-drift',drift.toFixed(2)+'px');shelf.style.setProperty('--shelf-lean',lean.toFixed(2)+'deg')}
function naturalShelfMax(shelf){const rail=shelf.querySelector('.standing-books'),style=getComputedStyle(shelf);return Math.max(0,rail.offsetWidth+parseFloat(style.paddingLeft)+parseFloat(style.paddingRight)-shelf.clientWidth)}
function stopShelfMotion(shelf){const v=shelfMotionState(shelf);cancelAnimationFrame(v.frame);v.frame=0;shelf.classList.remove('is-flowing','is-dragging');paintShelfMotion(shelf)}
function releaseShelf(shelf,velocity=0){
  const v=shelfMotionState(shelf);
  cancelAnimationFrame(v.frame);
  shelf.classList.remove('is-dragging');
  if(shelfReducedMotion()){stopShelfMotion(shelf);return}
  let last=performance.now(),position=shelf.scrollLeft;
  const max=naturalShelfMax(shelf);
  velocity=Math.max(-3.2,Math.min(3.2,velocity));
  const tick=now=>{
    if(!shelf.isConnected){stopShelfMotion(shelf);return}
    const dt=Math.max(1,Math.min(36,now-last));last=now;
    const decay=Math.exp(-dt/245);
    const raw=position+velocity*245*(1-decay);
    position=Math.max(0,Math.min(max,raw));
    shelf.scrollLeft=position;
    if(raw!==position){
      v.drift=Math.max(-38,Math.min(38,v.drift-velocity*8));
      velocity=0;
    } else velocity*=decay;
    paintShelfMotion(shelf,v.drift*Math.exp(-dt/72),v.lean*Math.exp(-dt/105));
    if(Math.abs(velocity)<.009&&Math.abs(v.drift)<.25&&Math.abs(v.lean)<.03){stopShelfMotion(shelf);return}
    v.frame=requestAnimationFrame(tick);
  };
  shelf.classList.add('is-flowing');
  v.frame=requestAnimationFrame(tick);
}
function stepShelf(shelf,direction){stopShelfMotion(shelf);const max=naturalShelfMax(shelf),start=shelf.scrollLeft,end=Math.max(0,Math.min(max,start+direction*Math.max(130,shelf.clientWidth*.65)));if(shelfReducedMotion()){shelf.scrollLeft=end;return}const v=shelfMotionState(shelf),began=performance.now(),atEdge=Math.abs(end-start)<1;shelf.classList.add('is-flowing');const tick=now=>{if(!shelf.isConnected){stopShelfMotion(shelf);return}const t=Math.min(1,(now-began)/480),ease=1-Math.pow(1-t,3);shelf.scrollLeft=start+(end-start)*ease;paintShelfMotion(shelf,atEdge?-direction*45*Math.sin(Math.PI*t):0,-direction*1.2*Math.sin(Math.PI*t));if(t<1)v.frame=requestAnimationFrame(tick);else stopShelfMotion(shelf)};v.frame=requestAnimationFrame(tick)}
let movingShelfTap;
document.addEventListener('pointerdown',event=>{
  movingShelfTap=null;
  if(!event.isPrimary){if(shelfGesture)shelfGesture.tap=null;return}
  const shelf=event.target.closest('.shelf-scroll');
  if(!shelf||event.button!==0||event.isPrimary===false||event.target.closest('.shelf-bookmark,.shelf-topic'))return;
  const tap=event.pointerType==='touch' && shelf.classList.contains('is-flowing') ?
    event.target.closest('.book-spine[data-action="read"]') : null;
  stopShelfMotion(shelf);
  shelfMotionState(shelf).suppressClickUntil=0;
  shelfGesture={shelf,tap,pointerId:event.pointerId,x:event.clientX,y:event.clientY,scroll:shelf.scrollLeft,
    max:naturalShelfMax(shelf),lastX:event.clientX,lastTime:event.timeStamp,velocity:0,dragged:false,frame:0};
});
function followShelf(g){
  g.frame=0;
  const raw=g.scroll+g.x-g.lastX,clamped=Math.max(0,Math.min(g.max,raw));
  g.shelf.scrollLeft=clamped;
  if(shelfReducedMotion())return;
  const edge=raw-clamped;
  const drift=-Math.sign(edge)*56*(1-Math.exp(-Math.abs(edge)/85));
  const lean=shelfMotionState(g.shelf).lean;
  paintShelfMotion(g.shelf,drift,lean+(-Math.tanh(g.velocity)*1.7-lean)*.35);
}
document.addEventListener('pointermove',event=>{
  const g=shelfGesture;
  if(!g||event.pointerId!==g.pointerId)return;
  const dx=event.clientX-g.x,dy=event.clientY-g.y;
  if(!g.dragged){
    if(Math.abs(dy)>5&&Math.abs(dy)>Math.abs(dx)){shelfGesture=null;return}
    if(Math.abs(dx)<5)return;
    g.dragged=true;
    g.shelf.setPointerCapture(event.pointerId);
    g.shelf.classList.add('is-dragging','is-flowing');
  }
  event.preventDefault();
  const dt=Math.max(1,event.timeStamp-g.lastTime);
  const speed=(g.lastX-event.clientX)/dt;
  g.velocity+=(speed-g.velocity)*(1-Math.exp(-dt/34));
  g.lastX=event.clientX;g.lastTime=event.timeStamp;
  if(!g.frame)g.frame=requestAnimationFrame(()=>followShelf(g));
},{passive:false});
function finishShelfGesture(event){
  const g=shelfGesture;
  if(!g||event.pointerId!==g.pointerId)return;
  shelfGesture=null;
  if(g.shelf.hasPointerCapture(event.pointerId))g.shelf.releasePointerCapture(event.pointerId);
  if(!g.dragged){
    if(g.tap && event.type==='pointerup' && event.timeStamp-g.lastTime<500 &&
       Math.hypot(event.clientX-g.x,event.clientY-g.y)<6) movingShelfTap=g.tap;
    return;
  }
  if(g.frame){cancelAnimationFrame(g.frame);followShelf(g)}
  shelfMotionState(g.shelf).suppressClickUntil=performance.now()+420;
  const idle=Math.max(0,event.timeStamp-g.lastTime-28);
  releaseShelf(g.shelf,event.type==='pointerup'?g.velocity*Math.exp(-idle/40):0);
}
document.addEventListener('lostpointercapture',event=>{if(event.target===shelfGesture?.shelf)finishShelfGesture(event)});
// Mobile browsers can consume the first tap while the scroll offset is changing.
document.addEventListener('touchend',event=>{
  const tap=movingShelfTap;
  movingShelfTap=null;
  if(!tap?.isConnected || event.touches.length || !event.cancelable || !tap.contains(event.target))return;
  event.preventDefault();
  tap.click();
},{passive:false});
document.addEventListener('pointerup',finishShelfGesture);document.addEventListener('pointercancel',finishShelfGesture);
document.addEventListener('click',event=>{const shelf=event.target.closest('.shelf-scroll');if(shelf&&performance.now()<shelfMotionState(shelf).suppressClickUntil){event.preventDefault();event.stopImmediatePropagation()}},true);
document.addEventListener('click',event=>{const button=event.target.closest('[data-shelf-step]');if(!button)return;const shelf=button.closest('.shelf-bay')?.querySelector('.shelf-scroll');if(shelf)stepShelf(shelf,Number(button.dataset.shelfStep))});
document.addEventListener('keydown',event=>{if(!event.target.matches('.shelf-scroll')||!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();stepShelf(event.target,event.key==='ArrowRight'?1:-1)});
document.addEventListener('dragstart',event=>{if(event.target.closest('.shelf-scroll'))event.preventDefault()});

// Keep the modal synchronous for focus and permissions. Only a non-interactive
// copy of the binding leaves the shelf, above its scrolling clip.
let shelfPick = null;
let shelfLoan = null;
let shelfFlight = null;

function clearShelfFlight() {
  if (!shelfFlight) return;
  const { copy, source, frame } = shelfFlight;
  shelfFlight = null;
  cancelAnimationFrame(frame);
  const dialog=document.getElementById('dialog');
  dialog.style.removeProperty('--shelf-reveal');
  dialog.style.removeProperty('--shelf-rise');
  copy.remove();
  source.classList.remove('book-in-flight');
}

function flyBinding(source, returning) {
  clearShelfFlight();
  if (!source?.isConnected || shelfReducedMotion()) return;
  // Measure the slot, not the hover tilt or touch scale of the button.
  const base = source.closest('.shelved-book').getBoundingClientRect();
  const r = {left:base.left,top:base.bottom-source.offsetHeight,width:source.offsetWidth,height:source.offsetHeight};
  if (!r.width || base.bottom < 0 || r.top > innerHeight) return;
  const copy = document.createElement('div');
  copy.className = 'library-bookcase binding-flight';
  copy.setAttribute('aria-hidden','true');
  copy.inert = true;
  const slot = source.closest('.shelved-book').cloneNode(false);
  const spine = source.cloneNode(true);
  spine.removeAttribute('data-action');
  spine.removeAttribute('data-id');
  spine.removeAttribute('id');
  slot.append(spine);
  copy.append(slot);
  document.body.append(copy);
  Object.assign(copy.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
  Object.assign(spine.style,{width:r.width+'px',height:r.height+'px',flexBasis:r.width+'px'});
  const dx = innerWidth/2-r.left-r.width/2;
  const travel = Math.max(-105,Math.min(105,dx*.42));
  const tilt = dx < 0 ? 1 : -1;
  const lift = Math.max(12,Math.min(44,r.top*.45));
  // Use a single frame clock for the book, reader and backdrop. A stalled
  // first paint in a mobile webview must not skip the visible pull-out.
  const dialog = document.getElementById('dialog');
  const duration = returning ? 380 : 520;
  let elapsed=0, last;
  const flight = {copy,source,frame:0};
  shelfFlight=flight;
  source.classList.add('book-in-flight');
  function tick(now) {
    if (shelfFlight !== flight) return;
    if (last !== undefined) elapsed+=Math.max(0,Math.min(40,now-last));
    last=now;
    const t=Math.min(1,elapsed/duration);
    const progress=returning?1-t:Math.min(1,t/.91);
    const p=progress*progress*(3-2*progress);
    const turn=Math.max(0,(p-.22)/.78);
    const fade=Math.min(1,Math.max(0,(p-.73)/.27));
    const y=-lift*Math.min(1,p*1.6);
    copy.style.transform='translate('+travel*turn+'px,'+y+'px) rotate('+tilt*3*p+'deg) scale('+(1+.24*p)+')';
    copy.style.opacity=String(1-fade);
    if(!returning){
      const reveal=Math.max(0,(t-.54)/.46);
      const fraction=reveal*(2-reveal);
      dialog.style.setProperty('--shelf-reveal',String(fraction));
      dialog.style.setProperty('--shelf-rise',((1-fraction)*14)+'px');
    }
    if(t<1) flight.frame=requestAnimationFrame(tick);
    else {
      clearShelfFlight();
      if (!returning && shelfLoan?.source===source) source.classList.add('book-in-flight');
    }
  }
  tick();
  return true;
}

document.addEventListener('click',event=>{
  const source = event.target.closest('.shelf-scroll .book-spine[data-action="read"]');
  if (!source || shelfReducedMotion()) return;
  clearShelfFlight();
  const shelf = source.closest('.shelf-scroll');
  stopShelfMotion(shelf);
  shelfPick = {source, shelf, left:shelf.scrollLeft, id:source.dataset.id};
  const pick=shelfPick;
  setTimeout(()=>{if(shelfPick===pick)shelfPick=null;},0);
},true);

function startShelfLoan(dialog) {
  if (!shelfPick || !dialog.open || shelfReducedMotion()) return false;
  shelfLoan = shelfPick;
  shelfPick = null;
  dialog.classList.add('shelf-reader-opening');
  flyBinding(shelfLoan.source,false);
  return true;
}
function finishShelfLoan(returning) {
  const dialog=document.getElementById('dialog');
  dialog.classList.remove('shelf-reader-opening');
  if (!shelfLoan) return;
  const {source,id,left,shelf} = shelfLoan;
  shelfLoan = null;
  clearShelfFlight();
  source.classList.remove('book-in-flight');
  if (!returning || shelfReducedMotion()) return;
  const target = source.isConnected ? source :
    [...document.querySelectorAll('.shelf-scroll .book-spine')].find(el=>el.dataset.id===id);
  if (!target) return;
  const rail=target.closest('.shelf-scroll');
  if (rail !== shelf) rail.scrollLeft=left;
  const bounds=rail.getBoundingClientRect(),r=target.getBoundingClientRect();
  if (r.right>bounds.left && r.left<bounds.right) flyBinding(target,true);
}
document.getElementById('dialog').addEventListener('close',event=>{
  if (!event.target.open) finishShelfLoan(true);
});
shelfSystemMotion.addEventListener('change',event=>{
  shelfOptIn=false;
  try {localStorage.removeItem(motionKey)}catch{}
  updateShelfPreference();
  if(event.matches){finishShelfLoan(false);clearShelfFlight();}
});
