export function mapViewport(host, layout, previous, focus) {
  const paper = host.querySelector('.map-paper');
  const graph = host.querySelector('.map-graph');
  const full = host.querySelector('[data-view="fit"]');
  const zoomOut = host.querySelector('[data-view="out"]');
  const zoomIn = host.querySelector('[data-view="in"]');
  let fitted = previous?.fitted ?? true;
  let scale = previous?.scale ?? 1;
  let minimum = 1;

  let width, height, x, y, frame, last;
  let goal = {};
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  function snapshot() {
    return { fitted, scale, x:(width/2-x)/scale-layout.width/2, y:(height/2-y)/scale-layout.height/2 };
  }
  function paint() {
    graph.style.transform = 'translate3d('+x+'px,'+y+'px,0) scale('+scale+')';
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = null;
    goal = { x,y,scale };
  }
  function tick(now) {
    const blend = 1-Math.exp(-Math.max(1,now-last)/goal.delay);
    last = now;
    x += (goal.x-x)*blend;
    y += (goal.y-y)*blend;
    scale += (goal.scale-scale)*blend;
    if (Math.max(Math.abs(goal.x-x),Math.abs(goal.y-y),Math.abs(goal.scale-scale)*Math.max(layout.width,layout.height)) < .15) {
      ({x,y,scale}=goal);
      frame = null;
    } else frame = requestAnimationFrame(tick);
    paint();
  }
  function setView(left,top,s,delay=0) {
    // Keep a strip of paper in reach even when the whole drawing fits.
    goal = { x:clamp(left,48-layout.width*s,width-48), y:clamp(top,48-layout.height*s,height-48), scale:s, delay };
    full.setAttribute('aria-pressed',String(fitted));
    zoomOut.disabled = s <= minimum;
    zoomIn.disabled = s >= 2;
    if (!delay || reduced.matches) {
      ({x,y,scale}=goal);
      stop();
      paint();
    } else if (frame == null) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  function center(delay=0) {
    fitted = true;
    setView((width-layout.width*minimum)/2,(height-layout.height*minimum)/2,minimum,delay);
  }
  function size(position) {
    width = paper.clientWidth;
    height = paper.clientHeight;
    minimum = Math.min(1,(width-2)/layout.width,(height-2)/layout.height);
    if (fitted || !position) return center();
    const s = clamp(scale,minimum,2);
    setView(width/2-(position.x+layout.width/2)*s,height/2-(position.y+layout.height/2)*s,s);
  }
  function zoom(next, anchor, delay=0) {
    const s = clamp(next,minimum,2);
    const {screenX=width/2,screenY=height/2} = anchor || {};
    const ax = anchor?.x ?? (screenX-goal.x)/goal.scale;
    const ay = anchor?.y ?? (screenY-goal.y)/goal.scale;
    if (delay && goal.scale === s) return;
    fitted = false;
    setView(screenX-ax*s,screenY-ay*s,s,delay);
  }
  full.onclick = () => center(55);
  zoomOut.onclick = () => zoom(goal.scale/1.28,null,55);
  zoomIn.onclick = () => zoom(goal.scale*1.28,null,55);
  size(focus || previous);
  const resize = new ResizeObserver(() => {
    if (width !== paper.clientWidth || height !== paper.clientHeight) size(snapshot());
  });
  resize.observe(paper);
  const events = new AbortController();
  const options = { signal: events.signal };
  paper.addEventListener('pointerdown', () => {
    if (frame != null) { stop(); fitted = false; }
  }, {...options,capture:true});
  const stopPan = enableMapPan(paper, (dx,dy,delay) => {
    if (!dx && !dy) return;
    fitted = false;
    setView(goal.x+dx,goal.y+dy,goal.scale,delay);
  });
  paper.addEventListener('map-nudge', ({detail:[dx,dy]}) => {
    if (!dx && !dy) return;
    fitted = false;
    setView(x-dx,y-dy,scale);
  },options);
  const finePointer = matchMedia('(any-pointer: fine)');
  function showControls() {
    const show = new URLSearchParams(location.search).get('surface') === 'mobile' && finePointer.matches;
    zoomIn.hidden = zoomOut.hidden = !show;
  }
  showControls();
  finePointer.addEventListener('change', showControls, options);
  function anchorAt(clientX, clientY) {
    const rect = paper.getBoundingClientRect();
    const screenX = clientX - rect.left - paper.clientLeft;
    const screenY = clientY - rect.top - paper.clientTop;
    return { screenX, screenY,
      x: (screenX - x) / scale,
      y: (screenY - y) / scale };
  }
  paper.addEventListener('wheel', event => {
    event.preventDefault();
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? paper.clientHeight : 1);
    if (paper.matches('.map-pinching,.map-panning') || paper.querySelector('.map-drag-source')) return;
    const {screenX,screenY} = anchorAt(event.clientX,event.clientY);
    zoom(goal.scale * Math.exp(-clamp(delta,-200,200)*.0018), {screenX,screenY}, 55);
  }, { ...options, passive: false });
  paper.addEventListener('keydown', event => {
    if (event.target !== paper || !['+', '=', '-'].includes(event.key)) return;
    event.preventDefault();
    zoom(event.key === '-' ? goal.scale / 1.28 : goal.scale * 1.28,null,55);
  }, options);
  const touches = new Map();
  let pinch;
  let suppressClick = false;
  function pair() {
    const [a, b] = [...touches.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.max(1, Math.hypot(a.x-b.x, a.y-b.y)) };
  }
  paper.addEventListener('pointerdown', event => {
    if (!touches.size) suppressClick = false;
    if (event.pointerType !== 'touch') return;
    touches.set(event.pointerId, { x:event.clientX, y:event.clientY });
    if (touches.size === 2) {
      paper.classList.add('map-pinching');
      paper.dispatchEvent(new Event('map-pinch-start'));
      const p = pair();
      pinch = { distance:p.distance, scale, anchor:anchorAt(p.x,p.y) };
      suppressClick = true;
      for (const id of touches.keys()) paper.setPointerCapture(id);
    }
    if (paper.classList.contains('map-pinching')) event.stopImmediatePropagation();
  }, { ...options, capture:true });
  paper.addEventListener('pointermove', event => {
    if (!touches.has(event.pointerId)) return;
    touches.set(event.pointerId, {x:event.clientX,y:event.clientY});
    if (!paper.classList.contains('map-pinching')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (touches.size < 2 || !pinch) return;
    const p = pair(), screen = anchorAt(p.x,p.y);
    zoom(pinch.scale * p.distance / pinch.distance, { ...pinch.anchor, screenX:screen.screenX, screenY:screen.screenY });
  }, { ...options, capture:true, passive:false });
  function endTouch(event) {
    touches.delete(event.pointerId);
    if (!paper.classList.contains('map-pinching')) return;
    event.stopImmediatePropagation();
    if (touches.size < 2) pinch = null;
    if (!touches.size) paper.classList.remove('map-pinching');
  }
  paper.addEventListener('pointerup', endTouch, { ...options, capture:true });
  paper.addEventListener('pointercancel', endTouch, { ...options, capture:true });
  paper.addEventListener('click', event => {
    if (!suppressClick) return;
    event.preventDefault(); event.stopImmediatePropagation();
    suppressClick = false;
  }, { ...options, capture:true });
  return { snapshot, dispose: () => { stop(); resize.disconnect(); stopPan(); events.abort(); touches.clear(); paper.classList.remove('map-pinching'); } };
}

// Background gestures move the viewport only; node gestures remain branch editing.
export function enableMapPan(paper, shift) {
  const events = new AbortController();
  const options = { signal: events.signal };
  let pan;
  function finish(event) {
    if (!pan || (event && event.pointerId !== pan.id)) return;
    const id = pan.id;
    pan = null;
    paper.classList.remove('map-panning');
    if (paper.hasPointerCapture(id)) paper.releasePointerCapture(id);
  }
  paper.addEventListener('map-pinch-start', () => finish(), options);
  paper.addEventListener('pointerdown', event => {
    if (paper.classList.contains('map-pinching') || pan || !event.isPrimary || event.button !== 0 ||
        event.target.closest('.map-node,button,a,input,select,textarea')) return;
    const rect = paper.getBoundingClientRect();
    if (event.clientX >= rect.left + paper.clientLeft + paper.clientWidth ||
        event.clientY >= rect.top + paper.clientTop + paper.clientHeight) return;
    pan = { id:event.pointerId, x:event.clientX, y:event.clientY };
    paper.setPointerCapture(event.pointerId);
  }, options);
  paper.addEventListener('pointermove', event => {
    if (!pan || pan.id !== event.pointerId) return;
    const dx = event.clientX - pan.x, dy = event.clientY - pan.y;
    pan.x = event.clientX;
    pan.y = event.clientY;
    paper.classList.add('map-panning');
    shift(dx,dy,18);
    event.preventDefault();
  }, {...options, passive:false});
  for (const type of ['pointerup','pointercancel','lostpointercapture'])
    paper.addEventListener(type, finish, options);
  return () => { finish(); events.abort(); };
}

export function enableMapDrag(host, invalidTargets, onDrop) {
  const paper = host.querySelector('.map-paper');
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let drag;
  let suppressClick = false;

  function findTarget(x, y) {
    if (!drag.connect) return null;
    const target = document.elementFromPoint(x, y)?.closest('.map-node');
    return target && paper.contains(target) && !drag.invalid.has(target.dataset.id) ? target : null;
  }

  function highlight(target) {
    if (target === drag.target) return;
    drag.target?.classList.remove('map-drop-target');
    target?.classList.add('map-drop-target');
    drag.target = target;
  }

  function preview() {
    const {ghost,source,x,y,connect} = drag;
    if (connect) {
      const r = source.getBoundingClientRect();
      const left = r.left+r.width/2, top = r.top+r.height/2;
      ghost.style.left = left+'px';
      ghost.style.top = top+'px';
      ghost.style.width = Math.hypot(x-left,y-top)+'px';
      ghost.style.transform = 'rotate('+Math.atan2(y-top,x-left)+'rad)';
    } else {
      ghost.style.left = (x-drag.grabX)+'px';
      ghost.style.top = (y-drag.grabY)+'px';
    }
    highlight(findTarget(x,y));
  }

  function autoScroll() {
    if (!drag?.ghost) return;
    const rect = paper.getBoundingClientRect();
    const nudge = (value, start, end) => {
      if (value < start - 32 || value > end + 32) return 0;
      return value < start + 25 ? -9 : value > end - 25 ? 9 : 0;
    };
    paper.dispatchEvent(new CustomEvent('map-nudge',{detail:[nudge(drag.x, rect.left, rect.right), nudge(drag.y, rect.top, rect.bottom)]}));
    preview();
    drag.frame = requestAnimationFrame(autoScroll);
  }

  function finish(event, commit = false) {
    if (!drag || (event && drag.pointer !== event.pointerId)) return;
    const { source, pointer, ghost, target, frame, offsetX, offsetY } = drag;
    let position;
    if (commit && ghost && !drag.connect && !target) {
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      if (hit && paper.contains(hit) && !hit.closest('.map-node')) {
        const graph = paper.querySelector('.map-graph');
        const rect = graph.getBoundingClientRect();
        const width = parseFloat(graph.style.width), height = parseFloat(graph.style.height);
        const scale = rect.width / width;
        position = { x:Math.round((event.clientX - rect.left)/scale - width/2 - offsetX),
          y:Math.round((event.clientY - rect.top)/scale - height/2 - offsetY) };
      }
    }
    drag = undefined;
    cancelAnimationFrame(frame);
    source.classList.remove('map-drag-source');
    target?.classList.remove('map-drop-target');
    ghost?.remove();
    if (source.hasPointerCapture(pointer)) source.releasePointerCapture(pointer);
    if (!ghost) return;
    suppressClick = true;
    if (commit && target) void onDrop(source.dataset.id, target.dataset.id);
    else if (position) void onDrop(source.dataset.id, null, position);
  }

  paper.addEventListener('map-pinch-start', () => { finish(); suppressClick = true; }, options);
  paper.addEventListener('pointerdown', event => {
    if (event.isPrimary) suppressClick = false;
    if (host.dataset.mode === 'cut') return;
    const source = event.target.closest('.map-node');
    if (source?.dataset.id === 'root' && host.dataset.mode !== 'connect') return;
    if (paper.classList.contains('map-pinching') || drag || !source || source.disabled || !event.isPrimary || event.button !== 0) return;
    const rect = source.getBoundingClientRect();
    const graph = paper.querySelector('.map-graph');
    const scale = graph.getBoundingClientRect().width / parseFloat(graph.style.width);
    drag = { source, connect:host.dataset.mode==='connect',
      grabX:event.clientX-rect.left-rect.width/2, grabY:event.clientY-rect.top-rect.height/2,
      pointer: event.pointerId, startX: event.clientX, startY: event.clientY,
      offsetX:(event.clientX-rect.left-rect.width/2)/scale, offsetY:(event.clientY-rect.top-rect.height/2)/scale };
    source.setPointerCapture(event.pointerId);
  }, options);
  paper.addEventListener('pointermove', event => {
    if (drag?.pointer !== event.pointerId) return;
    if (!drag.ghost) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 8) return;
      drag.invalid = invalidTargets(drag.source.dataset.id);
      drag.ghost = document.createElement('div');
      drag.ghost.className = drag.connect ? 'map-line-preview' : 'map-drag-ghost map-position-preview';
      drag.ghost.setAttribute('aria-hidden', 'true');
      if (!drag.connect) drag.ghost.textContent = drag.source.textContent;
      host.append(drag.ghost);
      drag.source.classList.add('map-drag-source');
      drag.frame = requestAnimationFrame(autoScroll);
    }
    drag.x = event.clientX;
    drag.y = event.clientY;
    preview();
  }, options);
  paper.addEventListener('pointerup', event => {
    if (drag?.pointer === event.pointerId && drag.ghost) highlight(findTarget(event.clientX, event.clientY));
    finish(event, true);
  }, options);
  paper.addEventListener('pointercancel', event => finish(event), options);
  paper.addEventListener('lostpointercapture', event => finish(event), options);
  paper.addEventListener('click', event => {
    if (!suppressClick) return;
    suppressClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { ...options, capture: true });
  return () => {
    finish();
    listeners.abort();
  };
}
