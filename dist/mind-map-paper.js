const columnGap = 134;

function variation(id) {
  let hash = 2166136261;
  for (const character of id) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return (hash >>> 0) / 4294967296;
}

export function layoutMindMap(nodes) {
  const children = new Map(nodes.map(node => [node.id, []]));
  for (const node of nodes.slice(1)) children.get(node.parent).push(node);
  const sides = [[], []];
  children.get('root').forEach((branch, index) => sides[1 - index % 2].push(branch));
  const points = new Map([['root', { x: 0, y: 0, depth: 0 }]]);
  sides.forEach((branches, side) => {
    const direction = side === 0 ? -1 : 1;
    const placed = [];
    let row = 0;
    const place = (node, depth) => {
      const character = variation(node.id);
      const nested = children.get(node.id);
      const positions = nested.map(child => place(child, depth + 1));
      // Different gaps leave breathing room for long labels without lining the tips up in rows.
      const y = positions.length
        ? (positions[0] + positions.at(-1)) / 2 + (character - .5) * 28
        : row;
      if (!positions.length) row += 96 + character * 32;
      const offset = (character - .5) * 30;
      const point = { x: direction * (depth * columnGap + offset), y, depth };
      points.set(node.id, point);
      placed.push(point);
      return y;
    };
    for (const branch of branches) place(branch, 1);
    if (!placed.length) return;
    const coordinates = placed.map(point => point.y);
    const center = (Math.min(...coordinates) + Math.max(...coordinates)) / 2;
    const bias = side === 0 ? 28 : -36;
    for (const point of placed) point.y += bias - center;
  });
  for (const node of nodes) {
    if (Number.isFinite(node.x) && Number.isFinite(node.y)) Object.assign(points.get(node.id), {x:node.x,y:node.y});
  }
  const positions = [...points.values()];
  return {
    points,
    width: Math.ceil(Math.max(370, Math.max(...positions.map(point => Math.abs(point.x))) * 2 + 120)),
    height: Math.ceil(Math.max(264, Math.max(...positions.map(point => Math.abs(point.y))) * 2 + 112))
  };
}

export function drawMindMap(canvas, layout, nodes, animated, onCut) {
  const context = canvas.getContext('2d');
  if (!context) return () => {};
  const ratio = Math.min(window.devicePixelRatio || 1, 3200 / Math.max(layout.width, layout.height), 2);
  canvas.width = Math.ceil(layout.width * ratio);
  canvas.height = Math.ceil(layout.height * ratio);
  context.setTransform(ratio, 0, 0, ratio, layout.width * ratio / 2, layout.height * ratio / 2);
  const edges = nodes.flatMap(node => [
    ...(node.parent ? [node] : []),
    ...(node.links || []).map(parent => ({id:node.id,parent,extra:true}))
  ]).map(node => {
    const end = layout.points.get(node.id);
    const from = layout.points.get(node.parent);
    const dx = end.x - from.x;
    const dy = end.y - from.y;
    const direction = Math.sign(dx);
    const length = Math.max(1, Math.hypot(dx, dy));
    const handwriting = variation(node.id + '/curve');
    const bow = node.extra ? (handwriting < .5 ? -1 : 1) * Math.min(64, length*.45) : (handwriting - .5) * 58;
    const start = from.depth ? 21 : 16;
    const path = new Path2D();
    path.moveTo(from.x + dx / length * start, from.y + dy / length * start);
    path.bezierCurveTo(
      from.x + dx * (.3 + handwriting * .16), from.y + dy * .18 + bow,
      from.x + dx * (.64 + handwriting * .13), from.y + dy * .78 + bow * .55,
      end.x - direction * 9, end.y
    );
    return { path, parent:node.parent, extra:node.extra, id: node.id, length: length + 45 };
  });

  let frame, hovered;
  function paint(progress) {
    context.clearRect(-layout.width / 2, -layout.height / 2, layout.width, layout.height);
    context.lineCap = 'round';
    context.lineWidth = 1.6;
    for (const { path, extra, id, length } of edges) {
      if (id === animated && progress === 0) continue;
      const drawing = id === animated && progress < 1;
      context.strokeStyle = id === animated ? '#2e7356' : extra ? '#37765c' : '#71967c';
      context.setLineDash(drawing ? [length, length] : []);
      context.lineDashOffset = drawing ? length * (1 - progress) : 0;
      context.stroke(path);
    }
    if (hovered) {
      context.setLineDash([]);
      context.lineWidth = 4 * layout.width / canvas.getBoundingClientRect().width;
      context.strokeStyle = '#be4328';
      context.stroke(hovered.path);
    }
  }

  if (!animated || animated === 'root' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    paint(1);
  } else {
    const started = performance.now();
    paint(0);
    const tick = time => {
      const progress = Math.min(1, (time - started) / 390);
      paint(progress);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  const paper = canvas.closest('.map-paper');
  const host = paper.closest('#personal-map-content');
  const events = new AbortController();
  const options = { signal:events.signal };
  let pressed;
  function hit(event) {
    if (host.dataset.mode !== 'cut' || paper.classList.contains('map-pinching') ||
        event.target.closest('.map-node')) return null;
    const rect = canvas.getBoundingClientRect();
    const scale = rect.width / layout.width;
    const x = (event.clientX-rect.left)/scale-layout.width/2;
    const y = (event.clientY-rect.top)/scale-layout.height/2;
    context.save();
    context.resetTransform();
    context.setLineDash([]);
    // Test the actual ink first, then widen in screen pixels for fingers and small maps.
    let result;
    for (const radius of event.pointerType === 'touch' ? [2,5,10,16] : [2,5,8]) {
      context.lineWidth = 2*radius/scale;
      result = edges.find(edge => context.isPointInStroke(edge.path,x,y));
      if (result) break;
    }
    context.restore();
    return result;
  }
  function highlight(edge) {
    if (hovered === edge) return;
    hovered = edge;
    paint(1);
  }
  function clear() {
    pressed = null;
    highlight(null);
  }
  paper.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    const edge = hit(event);
    if (!edge) return;
    pressed = {edge,id:event.pointerId,x:event.clientX,y:event.clientY};
    highlight(edge);
  }, options);
  paper.addEventListener('pointermove', event => {
    if (pressed && Math.hypot(event.clientX-pressed.x,event.clientY-pressed.y)>6) clear();
    if (!event.buttons && event.pointerType !== 'touch') highlight(hit(event));
  },options);
  paper.addEventListener('pointerup',event => {
    if (!pressed || pressed.id !== event.pointerId) return;
    const {edge,x,y} = pressed;
    clear();
    if (host.dataset.mode === 'cut' && Math.hypot(event.clientX-x,event.clientY-y)<=6) onCut(edge.id,edge.parent);
  },options);
  for (const type of ['map-pinch-start','pointercancel','pointerleave','wheel','map-mode-change'])
    paper.addEventListener(type,clear,options);
  return () => { events.abort(); cancelAnimationFrame(frame); };
}
