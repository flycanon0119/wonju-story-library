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

  function zoom(next) {
    const position = snapshot();
    scale = Math.min(2, Math.max(minimum, next));
    fitted = scale <= minimum + .001;
    size(position);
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
  return { snapshot, dispose: () => resize.disconnect() };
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
    const { source, pointer, ghost, target, frame } = drag;
    drag = undefined;
    cancelAnimationFrame(frame);
    source.classList.remove('map-drag-source');
    target?.classList.remove('map-drop-target');
    ghost?.remove();
    if (source.hasPointerCapture(pointer)) source.releasePointerCapture(pointer);
    if (!ghost) return;
    suppressClick = true;
    if (commit && target) void onDrop(source.dataset.id, target.dataset.id);
  }

  paper.addEventListener('pointerdown', event => {
    const source = event.target.closest('.map-node:not([data-id="root"])');
    if (drag || !source || source.disabled || !event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    drag = { source, pointer: event.pointerId, startX: event.clientX, startY: event.clientY };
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
