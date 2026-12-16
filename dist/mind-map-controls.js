export function mapViewport(host, layout, previous, focus) {
  const paper = host.querySelector('.map-paper');
  const fit = host.querySelector('.map-fit');
  const graph = host.querySelector('.map-graph');
  const full = host.querySelector('[data-view="fit"]');
  const zoomOut = host.querySelector('[data-view="out"]');
  const zoomIn = host.querySelector('[data-view="in"]');
  let fitted = previous?.fitted ?? true;
  let scale = previous?.scale ?? 1;
  let minimum = 1;

  function snapshot() {
    return {
      fitted, scale,
      x: (paper.scrollLeft + paper.clientWidth / 2 - graph.offsetLeft) / scale,
      y: (paper.scrollTop + paper.clientHeight / 2 - graph.offsetTop) / scale
    };
  }

  function size(position = snapshot()) {
    const availableHeight = parseFloat(getComputedStyle(paper).maxHeight);
    minimum = Math.min(1, Math.max(1, paper.clientWidth - 2) / layout.width, Math.max(1, availableHeight - 2) / layout.height);
    if (fitted) scale = minimum;
    const width = Math.ceil(layout.width * scale);
    const height = Math.ceil(layout.height * scale);
    fit.style.width = width + 'px';
    fit.style.height = height + 'px';
    graph.style.transform = 'scale(' + scale + ')';
    if (!fitted) {
      paper.scrollLeft = position.x * scale + graph.offsetLeft - paper.clientWidth / 2;
      paper.scrollTop = position.y * scale + graph.offsetTop - paper.clientHeight / 2;
    }
    full.setAttribute('aria-pressed', String(fitted));
    zoomOut.disabled = fitted;
    zoomIn.disabled = scale >= 2;
  }

  function zoom(next, anchor) {
    const position = anchor || snapshot();
    scale = Math.min(2, Math.max(minimum, next));
    fitted = scale <= minimum + .001;
    size(position);
    if (anchor && !fitted) {
      paper.scrollLeft = anchor.x * scale + graph.offsetLeft - anchor.screenX;
      paper.scrollTop = anchor.y * scale + graph.offsetTop - anchor.screenY;
    }
  }
  full.onclick = () => zoom(minimum);
  zoomOut.onclick = () => zoom(scale / 1.28);
  zoomIn.onclick = () => zoom(Math.max(.65, scale * 1.28));
  const position = focus
    ? { x: focus.x + layout.width / 2, y: focus.y + layout.height / 2 }
    : previous;
  size(position);
  const resize = new ResizeObserver(() => size());
  resize.observe(paper);
  const stopPan = enableMapPan(paper);
  const events = new AbortController();
  const options = { signal: events.signal };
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
      x: (paper.scrollLeft + screenX - graph.offsetLeft) / scale,
      y: (paper.scrollTop + screenY - graph.offsetTop) / scale };
  }
  paper.addEventListener('wheel', event => {
    event.preventDefault();
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? paper.clientHeight : 1);
    zoom(scale * Math.exp(-Math.max(-240, Math.min(240, delta)) * .003), anchorAt(event.clientX, event.clientY));
  }, { ...options, passive: false });
  paper.addEventListener('keydown', event => {
    if (event.target !== paper || !['+', '=', '-'].includes(event.key)) return;
    event.preventDefault();
    zoom(event.key === '-' ? scale / 1.28 : scale * 1.28);
  }, options);
  const touches = new Map();
  let pinch;
  let suppressClick = false;
  function pair() {
    const [a, b] = [...touches.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.max(1, Math.hypot(a.x-b.x, a.y-b.y)) };
  }
  paper.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch') return;
    if (!touches.size) suppressClick = false;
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
  return { snapshot, dispose: () => { resize.disconnect(); stopPan(); events.abort(); touches.clear(); paper.classList.remove('map-pinching'); } };
}

// Background gestures move the viewport only; node gestures remain branch editing.
export function enableMapPan(paper) {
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
    pan = { id:event.pointerId, x:event.clientX, y:event.clientY,
      left:paper.scrollLeft, top:paper.scrollTop, moved:false };
    paper.setPointerCapture(event.pointerId);
  }, options);
  paper.addEventListener('pointermove', event => {
    if (!pan || pan.id !== event.pointerId) return;
    const dx = event.clientX - pan.x, dy = event.clientY - pan.y;
    if (!pan.moved && Math.hypot(dx,dy) < 6) return;
    pan.moved = true;
    paper.classList.add('map-panning');
    paper.scrollLeft = pan.left - dx;
    paper.scrollTop = pan.top - dy;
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
    const target = document.elementFromPoint(x, y)?.closest('.map-node');
    return target && paper.contains(target) && !drag.invalid.has(target.dataset.id) ? target : null;
  }

  function highlight(target) {
    if (target === drag.target) return;
    drag.target?.classList.remove('map-drop-target');
    target?.classList.add('map-drop-target');
    drag.target = target;
  }

  function autoScroll() {
    if (!drag?.ghost) return;
    const rect = paper.getBoundingClientRect();
    const nudge = (value, start, end) => {
      if (value < start - 32 || value > end + 32) return 0;
      return value < start + 25 ? -9 : value > end - 25 ? 9 : 0;
    };
    paper.scrollBy(nudge(drag.x, rect.left, rect.right), nudge(drag.y, rect.top, rect.bottom));
    highlight(findTarget(drag.x, drag.y));
    drag.frame = requestAnimationFrame(autoScroll);
  }

  function finish(event, commit = false) {
    if (!drag || (event && drag.pointer !== event.pointerId)) return;
    const { source, pointer, ghost, target, frame, offsetX, offsetY } = drag;
    let position;
    if (commit && ghost && !target) {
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
    const source = event.target.closest('.map-node:not([data-id="root"])');
    if (paper.classList.contains('map-pinching') || drag || !source || source.disabled || !event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    const rect = source.getBoundingClientRect();
    const graph = paper.querySelector('.map-graph');
    const scale = graph.getBoundingClientRect().width / parseFloat(graph.style.width);
    drag = { source, pointer: event.pointerId, startX: event.clientX, startY: event.clientY,
      offsetX:(event.clientX-rect.left-rect.width/2)/scale, offsetY:(event.clientY-rect.top-rect.height/2)/scale };
    source.setPointerCapture(event.pointerId);
  }, options);
  paper.addEventListener('pointermove', event => {
    if (drag?.pointer !== event.pointerId) return;
    if (!drag.ghost) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 8) return;
      drag.invalid = invalidTargets(drag.source.dataset.id);
      drag.ghost = document.createElement('div');
      drag.ghost.className = 'map-drag-ghost';
      drag.ghost.setAttribute('aria-hidden', 'true');
      drag.ghost.textContent = drag.source.textContent;
      host.append(drag.ghost);
      drag.source.classList.add('map-drag-source');
      drag.frame = requestAnimationFrame(autoScroll);
    }
    drag.x = event.clientX;
    drag.y = event.clientY;
    drag.ghost.style.left = drag.x + 'px';
    drag.ghost.style.top = drag.y + 'px';
    highlight(findTarget(drag.x, drag.y));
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
