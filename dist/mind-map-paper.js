const spacingX = 116;
const spacingY = 90;

export function layoutMindMap(nodes) {
  const children = new Map(nodes.map(node => [node.id, []]));
  for (const node of nodes.slice(1)) children.get(node.parent).push(node);
  const sides = [[], []];
  const leafCount = node => children.get(node.id).reduce((sum, child) => sum + leafCount(child), 0) || 1;
  const balance = [0, 0];
  children.get('root').forEach((branch, index) => {
    const side = index % 2 === 0 ? 1 : 0;
    sides[side].push(branch);
    balance[side] += leafCount(branch);
  });
  const points = new Map([['root', { x: 0, y: 0, depth: 0 }]]);
  let maxDepth = 0;
  sides.forEach((branches, side) => {
    const direction = side === 0 ? -1 : 1;
    let row = -(balance[side] - 1) / 2;
    const place = (node, depth) => {
      const nested = children.get(node.id);
      const positions = nested.map(child => place(child, depth + 1));
      const y = positions.length ? (positions[0] + positions.at(-1)) / 2 : row++ * spacingY;
      maxDepth = Math.max(maxDepth, depth);
      points.set(node.id, { x: direction * depth * spacingX, y, depth, side });
      return y;
    };
    for (const branch of branches) place(branch, 1);
  });
  return {
    points,
    width: Math.max(370, maxDepth * spacingX * 2 + 126),
    height: Math.max(264, (Math.max(...balance) - 1) * spacingY + 150)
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
    const direction = end.x > from.x ? 1 : -1;
    const bend = (end.x - from.x) * .48;
    const path = new Path2D();
    path.moveTo(from.x + direction * 35, from.y + (end.y >= from.y ? 2 : -2));
    path.bezierCurveTo(from.x + bend, from.y, end.x - bend * .8, end.y, end.x - direction * 13, end.y);
    return { path, id: node.id, length: Math.abs(end.x - from.x) + Math.abs(end.y - from.y) + 25 };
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
