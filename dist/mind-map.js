import { drawMindMap, layoutMindMap } from './mind-map-paper.js';

const limit = 40;
const maximumLabel = 80;
const root = { id:'root', parent:null, label:'나' };

export function parseMap(value) {
  const initial = [{ ...root }];
  if (!value) return initial;
  const nodes = JSON.parse(value);
  if (!Array.isArray(nodes) || nodes.length < 1 || nodes.length > limit ||
      nodes[0]?.id !== 'root' || nodes[0].parent !== null) throw Error('Invalid map');
  const seen = new Set();
  for (const node of nodes) {
    if (typeof node?.id !== 'string' || !/^[a-zA-Z0-9-]{1,36}$/.test(node.id) || seen.has(node.id) ||
        typeof node.label !== 'string' || !node.label.trim() || node.label.length > maximumLabel ||
        (node.id !== 'root' && !seen.has(node.parent))) throw Error('Invalid node');
    seen.add(node.id);
  }
  return nodes;
}

export function editMap(nodes, { operation, selected, label }) {
  if (operation === 'rename' || operation === 'branch') {
    label = label.trim();
    if (!label || label.length > maximumLabel) throw Error('주제를 1~80자로 적어주세요.');
  }
  if (operation === 'rename') return nodes.map(node => node.id === selected ? { ...node, label } : node);
  if (operation === 'branch') {
    if (nodes.length >= limit) throw Error('주제는 모두 40개까지 넣을 수 있어요.');
    return [...nodes, { id:crypto.randomUUID(), parent:selected, label }];
  }
  if (operation === 'delete' && selected !== 'root') {
    const removed = new Set([selected]);
    return nodes.filter(node => {
      if (removed.has(node.parent)) removed.add(node.id);
      return !removed.has(node.id);
    });
  }
  return nodes;
}

export function installMindMap({ openModal, getUser, read, write, escape, login }) {
  const dialog = document.getElementById('dialog');
  let current;

  function active(run) {
    return current === run && getUser()?.uid === run.uid && dialog.open && dialog.contains(run.host);
  }

  function render(run, animated) {
    const { nodes, selected, host } = run;
    const node = nodes.find(item => item.id === selected);
    const previousPaper = host.querySelector('.map-paper');
    const view = previousPaper && { left:previousPaper.scrollLeft, top:previousPaper.scrollTop };
    const layout = layoutMindMap(nodes);
    run.stopDrawing?.();
    const labels = nodes.map(item => {
      const { x, y, depth } = layout.points.get(item.id);
      const kind = depth === 0 ? 'map-root' : depth === 1 ? 'map-main' : 'map-leaf';
      const changed = item.id === animated ? ' map-writing' : '';
      return '<button type="button" class="map-node ' + kind + changed + '" data-id="' + escape(item.id) +
        '" title="' + escape(item.label) + '" aria-label="' + escape(item.label) + '" aria-pressed="' +
        (item.id === selected) + '" style="left:' + (x + layout.width / 2) + 'px;top:' + (y + layout.height / 2) +
        'px"><span class="map-ink">' + escape(item.label) + '</span></button>';
    }).join('');
    host.innerHTML = '<div class="map-paper" role="region" aria-label="관심사와 연결된 주제" tabindex="0">' +
      '<div class="map-graph" style="width:' + layout.width + 'px;height:' + layout.height + 'px"><canvas aria-hidden="true"></canvas>' +
      labels + '</div></div><form class="map-editor"><p>선택한 주제 <strong>' + escape(node.label) +
      '</strong></p><label class="field"><span>주제 이름</span><input name="label" maxlength="80" autocomplete="off" placeholder="예: 게임 만들기"></label>' +
      '<div class="actions"><button type="submit" class="btn primary" value="branch">이어지는 주제 추가</button>' +
      '<button type="submit" class="btn" value="rename">이름 바꾸기</button>' +
      (selected === 'root' ? '' : '<button type="submit" class="btn" value="delete">이 가지 삭제</button>') +
      '</div><p class="form-error map-feedback" role="status">' + escape(run.feedback || '') + '</p></form>';
    const paper = host.querySelector('.map-paper');
    run.stopDrawing = drawMindMap(host.querySelector('canvas'), layout, nodes, animated);
    if (view && !animated) {
      paper.scrollLeft = view.left;
      paper.scrollTop = view.top;
    } else {
      const point = layout.points.get(selected);
      const rootOffset = Math.max(0, (paper.clientWidth - layout.width) / 2);
      paper.scrollLeft = point.x + layout.width / 2 + rootOffset - paper.clientWidth / 2;
      paper.scrollTop = point.y + layout.height / 2 - paper.clientHeight / 2;
    }
    host.querySelectorAll('.map-node').forEach(button => {
      button.onclick = () => {
        run.selected = button.dataset.id;
        run.feedback = '';
        render(run);
        host.querySelector('.map-node[aria-pressed="true"]').focus({ preventScroll:true });
      };
    });
    const form = host.querySelector('form');
    form.onsubmit = async event => {
      event.preventDefault();
      if (run.saving || !active(run)) return;
      const operation = event.submitter?.value || 'branch';
      if (operation === 'delete' && !confirm('이 주제와 연결된 하위 주제를 삭제할까요?')) return;
      const status = form.querySelector('.map-feedback');
      try {
        const updated = editMap(nodes,{ operation,selected,label:form.elements.label.value });
        run.saving = true;
        host.querySelectorAll('button,input').forEach(control => control.disabled = true);
        status.textContent = '저장 중…';
        const graph = JSON.stringify(updated);
        await write(run.uid, graph, run.savedGraph);
        if (!active(run)) return;
        run.nodes = updated;
        run.savedGraph = graph;
        run.selected = operation === 'branch' ? updated.at(-1).id : operation === 'delete' ? node.parent : selected;
        run.feedback = '저장했어요.';
        render(run, operation === 'delete' ? undefined : run.selected);
        host.querySelector('.map-node[aria-pressed="true"]').focus({ preventScroll:true });
      } catch (error) {
        if (!active(run)) return;
        status.textContent = error.code ? '저장하지 못했어요. 연결을 확인하고 다시 시도해주세요.' : error.message;
        host.querySelectorAll('button,input').forEach(control => control.disabled = false);
      } finally { run.saving = false; }
    };
  }

  async function open() {
    if (!login()) return;
    const user = getUser();
    openModal('나만의 마인드맵','<section class="modal-body personal-map"><p class="pill-note">주제를 누르고 새 가지를 더해요. 지도를 밀어서 다른 가지를 볼 수 있어요.</p><div id="personal-map-content"><p role="status">불러오는 중…</p></div></section>',true);
    const run = { uid:user.uid, host:dialog.querySelector('#personal-map-content'), selected:'root' };
    current = run;
    try {
      run.savedGraph = await read(user.uid);
      run.nodes = parseMap(run.savedGraph);
      if (active(run)) render(run);
    } catch {
      if (active(run)) run.host.innerHTML = '<p class="form-error" role="alert">마인드맵을 불러오지 못했어요. 잠시 뒤 다시 열어주세요.</p>';
    }
  }

  function refresh(user) {
    if (current && user?.uid !== current.uid) {
      current.stopDrawing?.();
      if (dialog.contains(current.host)) dialog.close();
      current = undefined;
    }
  }

  dialog.addEventListener('close', () => {
    if (current && (!dialog.open || !dialog.contains(current.host))) {
      current.stopDrawing?.();
      current = undefined;
    }
  });

  return { open, refresh };
}
