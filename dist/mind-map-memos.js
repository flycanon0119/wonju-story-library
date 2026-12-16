// A separate handle lets touch users write/select text without dragging the memo.
export function enableMemoDrag(host, { getText, onDrop, layout, status }) {
  const events = new AbortController();
  const options = {signal:events.signal};
  const paper = host.querySelector('.map-paper');
  const graph = host.querySelector('.map-graph');
  let drag, armed, target, frame;
  function highlight(node) {
    target?.classList.remove('map-drop-target');
    target = node;
    target?.classList.add('map-drop-target');
  }
  function hit(x,y) {
    const el = document.elementFromPoint(x,y);
    return el && paper.contains(el) ? el.closest('.map-node') || paper : null;
  }
  function cleanup() {
    cancelAnimationFrame(frame);
    const old = drag;
    drag = null;
    old?.ghost?.remove();
    old?.handle.classList.remove('is-dragging');
    if (old?.handle.hasPointerCapture(old.id)) old.handle.releasePointerCapture(old.id);
    highlight(null);
    paper.classList.remove('map-memo-ready');
    armed = null;
  }
  function valid(index) {
    if (getText(index).trim()) return true;
    status('메모에 생각을 먼저 적어주세요.');
    host.querySelector('[data-draft="'+index+'"]').focus();
    return false;
  }
  function drop(index, x, y, node) {
    if (!node) { status('지도 안에 끌어 놓아주세요. 메모는 그대로 남아 있어요.'); return; }
    let position;
    if (node === paper) {
      const rect = graph.getBoundingClientRect();
      const scale = rect.width / layout.width;
      position = {x:Math.round((x-rect.left)/scale-layout.width/2), y:Math.round((y-rect.top)/scale-layout.height/2)};
    }
    void onDrop(index, node === paper ? null : node.dataset.id, position);
  }
  function scroll() {
    if (!drag?.ghost) return;
    const rect = paper.getBoundingClientRect();
    if (drag.x > rect.left && drag.x < rect.right && drag.y > rect.top && drag.y < rect.bottom) {
      const step=(v,a,b)=>v<a+24?-6:v>b-24?6:0;
      paper.dispatchEvent(new CustomEvent('map-nudge',{detail:[step(drag.x,rect.left,rect.right),step(drag.y,rect.top,rect.bottom)]}));
    } else {
      for (let el=host;el;el=el.parentElement) {
        if (el.scrollHeight<=el.clientHeight || !/auto|scroll/.test(getComputedStyle(el).overflowY)) continue;
        const r=el.getBoundingClientRect();
        if (drag.y<Math.max(0,r.top)+44) el.scrollTop-=8;
        if (drag.y>Math.min(innerHeight,r.bottom)-44) el.scrollTop+=8;
      }
    }
    highlight(hit(drag.x,drag.y));
    frame=requestAnimationFrame(scroll);
  }
  host.addEventListener('pointerdown', event => {
    const handle=event.target.closest('[data-memo]');
    if (!handle || handle.disabled || !event.isPrimary || event.button!==0 || drag) return;
    cleanup();
    const index=Number(handle.dataset.memo);
    if (!valid(index)) return;
    host.querySelector('[data-draft="'+index+'"]').blur();
    drag={id:event.pointerId,index,handle,startX:event.clientX,startY:event.clientY};
    handle.setPointerCapture(event.pointerId);
    event.preventDefault();
  },options);
  host.addEventListener('pointermove', event => {
    if (drag?.id!==event.pointerId) return;
    if (!drag.ghost) {
      if (Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)<6) return;
      drag.ghost=document.createElement('div');
      drag.ghost.className='map-drag-ghost map-memo-ghost';
      drag.ghost.textContent=getText(drag.index);
      drag.ghost.setAttribute('aria-hidden','true');
      host.append(drag.ghost);
      drag.handle.classList.add('is-dragging');
      paper.classList.add('map-memo-ready');
      frame=requestAnimationFrame(scroll);
    }
    drag.x=event.clientX;drag.y=event.clientY;
    drag.ghost.style.left=drag.x+'px';drag.ghost.style.top=drag.y+'px';
    highlight(hit(drag.x,drag.y));
    event.preventDefault();
  },{...options,passive:false});
  host.addEventListener('pointerup', event => {
    if (drag?.id!==event.pointerId) return;
    const {index,ghost}=drag;
    const node=hit(event.clientX,event.clientY);
    cleanup();
    if (ghost) drop(index,event.clientX,event.clientY,node);
  },options);
  for(const type of ['pointercancel','lostpointercapture']) host.addEventListener(type,event=>{
    if(drag?.id===event.pointerId) cleanup();
  },options);
  host.addEventListener('keydown',event=>{
    if(event.key==='Escape' && (drag || armed!==null && armed!==undefined)) {
      event.preventDefault();event.stopPropagation();cleanup();status('메모 붙이기를 취소했어요.');return;
    }
    const handle=event.target.closest('[data-memo]');
    if(!handle || !['Enter',' '].includes(event.key)) return;
    event.preventDefault();
    const index=Number(handle.dataset.memo);
    if(!valid(index)) return;
    cleanup();armed=index;paper.classList.add('map-memo-ready');
    status('연결할 주제를 선택하고 Enter를 누르세요. Esc로 취소할 수 있어요.');
    paper.querySelector('.map-node').focus();
  },options);
  host.addEventListener('click',event=>{
    if(armed===null || armed===undefined) return;
    const node=event.target.closest('.map-node');
    if(!node) return;
    event.preventDefault();event.stopImmediatePropagation();
    const index=armed;cleanup();drop(index,0,0,node);
  },{...options,capture:true});
  return ()=>{cleanup();events.abort()};
}
