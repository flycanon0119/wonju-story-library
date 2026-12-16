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

export function drawMindMap(canvas, layout, nodes, animated) {
  const context = canvas.getContext('2d');
  if (!context) return () => {};
  const ratio = Math.min(window.devicePixelRatio || 1, 3200 / Math.max(layout.width, layout.height), 2);
  canvas.width = Math.ceil(layout.width * ratio);
  canvas.height = Math.ceil(layout.height * ratio);
  context.setTransform(ratio, 0, 0, ratio, layout.width * ratio / 2, layout.height * ratio / 2);
  const edges = nodes.slice(1).map(node => {
    const end = layout.points.get(node.id);
    const from = layout.points.get(node.parent);
    const dx = end.x - from.x;
    const dy = end.y - from.y;
    const direction = Math.sign(dx);
    const length = Math.max(1, Math.hypot(dx, dy));
    const handwriting = variation(node.id + '/curve');
    const bow = (handwriting - .5) * 58;
    const start = from.depth ? 21 : 16;
    const path = new Path2D();
    path.moveTo(from.x + dx / length * start, from.y + dy / length * start);
    path.bezierCurveTo(
      from.x + dx * (.3 + handwriting * .16), from.y + dy * .18 + bow,
      from.x + dx * (.64 + handwriting * .13), from.y + dy * .78 + bow * .55,
      end.x - direction * 9, end.y
    );
    return { path, id: node.id, length: length + 45 };
  });

  let frame;
  function paint(progress) {
    context.clearRect(-layout.width / 2, -layout.height / 2, layout.width, layout.height);
    context.lineCap = 'round';
    context.lineWidth = 1.6;
    for (const { path, id, length } of edges) {
      if (id === animated && progress === 0) continue;
      const drawing = id === animated && progress < 1;
      context.strokeStyle = id === animated ? '#2e7356' : '#71967c';
      context.setLineDash(drawing ? [length, length] : []);
      context.lineDashOffset = drawing ? length * (1 - progress) : 0;
      context.stroke(path);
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

  return () => cancelAnimationFrame(frame);
}
