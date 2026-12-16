import { drawMindMap, layoutMindMap } from './mind-map-paper.js';
import { enableMapDrag, mapViewport } from './mind-map-controls.js';
import { enableMemoDrag } from './mind-map-memos.js';

const shapes = ['none','circle','square','triangle'];
const shapeOf = node => node.shape ?? (node.id === 'root' ? 'square' : node.parent === 'root' ? 'circle' : 'none');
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
    if (node.shape !== undefined && !shapes.includes(node.shape)) throw Error('Invalid shape');
    seen.add(node.id);
    if (['x','y'].some(key => node[key] !== undefined && (!Number.isFinite(node[key]) || Math.abs(node[key]) > 10000))) throw Error('Invalid position');
  }
  neighbors(nodes);
  return nodes;
}

// The parent tree drives layout. Extra undirected edges never recurse through it.
function neighbors(nodes) {
  const graph = new Map(nodes.map(n => [n.id,new Set()]));
  for (const node of nodes) {
    if (node.links !== undefined && !Array.isArray(node.links)) throw Error('Invalid links');
    for (const id of [...(node.parent ? [node.parent] : []), ...(node.links || [])]) {
      if (!graph.has(id) || id === node.id || graph.get(node.id).has(id)) throw Error('Invalid link');
      graph.get(node.id).add(id);
      graph.get(id).add(node.id);
    }
  }
  return graph;
}

// Keep every topic still reachable from the center, promoting alternate paths as needed.
function without(nodes, id, other) {
  const graph = neighbors(nodes);
  const remaining = new Map(nodes.map(({links,...n}) => [n.id,n]));
  if (other) {
    graph.get(id).delete(other);
    graph.get(other).delete(id);
  } else {
    for (const peer of graph.get(id)) graph.get(peer).delete(id);
    graph.delete(id);
  }
  const tree = [remaining.get('root')];
  const visited = new Set(['root']);
  for (const node of tree) {
    for (const peer of graph.get(node.id)) {
      if (visited.has(peer)) continue;
      visited.add(peer);
      tree.push({...remaining.get(peer),parent:node.id});
      graph.get(peer).delete(node.id);
      graph.get(node.id).delete(peer);
    }
  }
  for (const node of tree) {
    const links = [...graph.get(node.id)].filter(peer => node.id < peer);
    if (links.length) node.links = links;
  }
  return tree;
}


function branchIds(nodes, id) {
  const ids = new Set([id]);
  for (const node of nodes) if (ids.has(node.parent)) ids.add(node.id);
  return ids;
}

export function editMap(nodes, { operation, selected, label, parent, position }) {
  if (position && (!Number.isFinite(position.x) || !Number.isFinite(position.y) || Math.abs(position.x)>10000 || Math.abs(position.y)>10000)) throw Error('지도 안에 놓아주세요.');
  if (operation === 'shape') {
    return nodes.map(n => n.id !== selected ? n : {...n,shape:shapes[(shapes.indexOf(shapeOf(n))+1)%shapes.length]});
  }
  if (operation === 'position') {
    if (!position || selected === 'root' || !nodes.some(item=>item.id===selected)) return nodes;
    return nodes.map(item=>item.id===selected ? {...item,...position} : item);
  }
  if (operation === 'rename' || operation === 'branch') {
    label = label.trim();
    if (!label || label.length > maximumLabel) throw Error('주제를 1~80자로 적어주세요.');
  }
  if (operation === 'rename') return nodes.map(node => node.id === selected ? { ...node, label } : node);
  if (operation === 'branch') {
    if (nodes.length >= limit) throw Error('주제는 모두 40개까지 넣을 수 있어요.');
    return [...nodes, { id:crypto.randomUUID(), parent:selected, label, ...(position || {}) }];
  }
  if (operation === 'delete' && selected !== 'root') {
    return without(nodes, selected);
  }
  if (operation === 'link' || operation === 'unlink') {
    const graph = neighbors(nodes);
    if (!graph.has(selected) || !graph.has(parent) || selected === parent) return nodes;
    const exists = graph.get(selected).has(parent);
    if (operation === 'link') {
      if (exists) return nodes;
      return nodes.map(n => n.id === selected ? {...n, links:[...(n.links || []),parent]} : n);
    }
    if (!exists) return nodes;
    const result = without(nodes, selected, parent);
    if (result.length !== nodes.length) throw Error('다른 주제에 먼저 연결해 주세요.');
    return result;
  }
  if (operation === 'move') {
    const node = nodes.find(item => item.id === selected);
    const moved = branchIds(nodes, selected);
    if (!node || selected === 'root' || !nodes.some(item => item.id === parent) || moved.has(parent)) {
      throw Error('이 가지를 해당 주제에 연결할 수 없어요.');
    }
    if (node.parent === parent) return nodes;
    return [
      ...nodes.filter(item => !moved.has(item.id)),
      ...nodes.filter(item => moved.has(item.id)).map(item => item.id === selected ? { ...item, parent } : item)
    ];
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
    const view = run.viewport?.snapshot();
    const layout = layoutMindMap(nodes);
    run.stopDrawing?.();
    run.viewport?.dispose();
    run.stopDrag?.();
    run.stopMemos?.();
    const labels = nodes.map(item => {
      const { x, y, depth } = layout.points.get(item.id);
      const kind = depth === 0 ? 'map-root' : depth === 1 ? 'map-main' : 'map-leaf';
      const changed = item.id === animated ? ' map-writing' : '';
      return '<button type="button" class="map-node ' + kind + changed + '" data-shape="' + shapeOf(item) + '" data-id="' + escape(item.id) +
        '" title="' + escape(item.label) + '" aria-label="' + escape(item.label) + '" aria-pressed="' +
        (item.id === selected) + '" style="left:' + (x + layout.width / 2) + 'px;top:' + (y + layout.height / 2) +
        'px"><span class="map-ink">' + escape(item.label) + '</span></button>';
    }).join('');
    const adjacency = neighbors(nodes);
    const peers = adjacency.get(selected);
    const targets = nodes.filter(item => item !== node && !peers.has(item.id));
    const linked = nodes.filter(item => peers.has(item.id));
    host.innerHTML = '<div class="map-toolbar" aria-label="지도 도구">' +
      '<div class="map-modes" role="group" aria-label="주제 조작">' +
      '<button type="button" data-mode="position">위치 이동</button><button type="button" data-mode="connect">가지 연결</button><button type="button" data-mode="cut" aria-label="가위"><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30" fill="none" stroke-linecap="round" stroke-width="2.6"><path stroke="#fff" stroke-width="5" d="M3 3L20 20M15 2L10 10L8 19"/><path stroke="#244938" d="M3 3L20 20M15 2L10 10L8 19"/><g stroke="#ae402b" fill="#fff"><circle cx="7" cy="23" r="4"/><circle cx="23" cy="23" r="4"/></g><circle cx="10" cy="10" r="1.5" fill="#fff"/></svg>가위</button></div>' +
      '<button type="button" class="btn" data-view="fit">전체 보기</button>' +
      '<button type="button" class="btn" data-view="out" aria-label="축소">−</button>' +
      '<button type="button" class="btn" data-view="in" aria-label="확대">+</button></div>' +
      '<div class="map-paper" role="region" aria-label="관심사와 연결된 주제" tabindex="0"><div class="map-fit">' +
      '<div class="map-graph" style="width:' + layout.width + 'px;height:' + layout.height + 'px"><canvas aria-hidden="true"></canvas>' +
      labels + '</div></div></div>' +
      '<small class="map-tool-hint" role="status"></small>' +
      '<section class="map-memos" aria-label="붙일 메모"><div class="map-memo-tray">' +
      run.drafts.map((text, index) => '<article class="map-memo"><button type="button" class="map-memo-handle" data-memo="' + index + '" aria-label="메모 ' + (index+1) + ' 끌어 놓기">⠿ 끌어 놓기</button><textarea maxlength="80" data-draft="' + index + '" aria-label="메모 ' + (index+1) + '" placeholder="떠오른 생각을 적어요">' + escape(text) + '</textarea></article>').join('') +
      '</div><p class="pill-note">붙인 메모는 자동 저장돼요. 작성 중인 메모는 이 창을 닫기 전에 붙여주세요.</p></section><form class="map-editor"><details><summary>메모 편집</summary><p>선택한 주제 <strong>' + escape(node.label) +
      '</strong></p><label class="field"><span>메모 내용</span><textarea name="label" maxlength="80">' + escape(node.label) + '</textarea></label>' +
      '<div class="actions"><button type="submit" class="btn" value="rename">내용 수정</button>' +
      (selected === 'root' ? '' : '<button type="submit" class="btn" value="delete">이 가지 삭제</button>') +
      '</div>' + (!targets.length ? '' :
        '<details class="map-move"><summary>연결할 주제 선택</summary><label class="field"><span>연결할 주제</span><select name="parent">' +
        targets.map(item => '<option value="' + escape(item.id) + '">' + escape(item.label) + '</option>').join('') +
        '</select></label><button type="submit" class="btn" value="link">연결 추가</button></details>') +
      (linked.length ? '<div class="map-cut-editor"><label class="field">연결된 주제<select name="cutPeer">' +
        linked.map(item => '<option value="'+escape(item.id)+'">'+escape(item.label)+'</option>').join('') +
        '</select></label><button type="submit" class="btn" value="unlink">선 끊기</button></div>' : '') +
      '</details><p class="map-feedback" role="status">' + escape(run.feedback || '') + '</p></form>';
    const modes = host.querySelectorAll('.map-modes button');
    function setMode(mode) {
      run.lastTap = null;
      run.mode = host.dataset.mode = mode;
      modes.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === mode)));
      host.querySelector('.map-paper').dispatchEvent(new Event('map-mode-change'));
      host.querySelector('.map-tool-hint').textContent = mode === 'cut' ? '끊을 선을 누르세요.' : mode === 'connect' ? '다른 주제로 끌어 선을 추가하세요.' : '';
      const cutEditor = host.querySelector('.map-cut-editor');
      if (cutEditor) cutEditor.hidden = mode !== 'cut';
      const editor = host.querySelector('.map-move');
      if (editor) editor.hidden = mode !== 'connect';
    }
    const lastTap = run.lastTap;
    setMode(run.mode || 'position');
    run.lastTap = lastTap;
    modes.forEach(button => button.onclick = () => setMode(button.dataset.mode));
    run.stopDrawing = drawMindMap(host.querySelector('canvas'), layout, nodes, animated, cut);
    run.viewport = mapViewport(host, layout, view, animated ? layout.points.get(selected) : null);
    host.querySelectorAll('.map-node').forEach(button => {
      button.onclick = event => {
        if (run.saving) return;
        const id = button.dataset.id;
        const now = performance.now();
        const last = run.lastTap;
        if (event.detail && last?.id === id && now-last.time <= 420 &&
            Math.hypot(event.clientX-last.x,event.clientY-last.y) <= 22) {
          run.lastTap = null;
          void save('shape',id);
          return;
        }
        // A single tap rebuilds the editor and replaces the button before a native dblclick.
        run.lastTap = event.detail ? {id,time:now,x:event.clientX,y:event.clientY} : null;
        run.selected = id;
        run.feedback = '';
        render(run);
        host.querySelector('.map-node[aria-pressed="true"]').focus({ preventScroll:true });
      };
    });
    const form = host.querySelector('form');
    async function save(operation, source, parent, memo, position) {
      if (run.saving || !active(run)) return;
      if (operation === 'delete') {
        const count = nodes.length - without(nodes,source).length;
        if (!confirm(count === 1 ? '이 주제를 삭제할까요?' : '연결이 끊기는 주제를 포함해 총 '+count+'개를 삭제할까요?')) return;
      }
      const status = form.querySelector('.map-feedback');
      try {
        run.lastTap = null;
        const base = ['link','unlink','delete'].includes(operation) || memo?.position || position ? nodes.map(item => ({...item, shape:shapeOf(item), x:layout.points.get(item.id).x, y:layout.points.get(item.id).y})) : nodes;
        const updated = editMap(base,{ operation,selected:source,label:memo ? run.drafts[memo.index] : form.elements.label.value,parent,position:memo?.position || position });
        if (updated === nodes) return;
        run.saving = true;
        host.querySelectorAll('button,input,select,textarea').forEach(control => control.disabled = true);
        status.textContent = '저장 중…';
        const graph = JSON.stringify(updated);
        if (graph.length > 12000) throw Error('저장 공간이 부족해요. 긴 메모를 줄여 주세요.');
        await write(run.uid, graph, run.savedGraph);
        if (!active(run)) return;
        run.nodes = updated;
        run.savedGraph = graph;
        if (memo) run.drafts[memo.index] = '';
        run.selected = operation === 'branch' ? updated.at(-1).id : operation === 'delete' ? node.parent : source;
        run.feedback = ['shape','link','unlink','position'].includes(operation) ? '' : '저장했어요.';
        render(run, ['shape','delete','position','move','link','unlink'].includes(operation) ? undefined : run.selected);
        host.querySelector('.map-node[aria-pressed="true"]').focus({ preventScroll:true });
      } catch (error) {
        if (!active(run)) return;
        if (operation === 'unlink') host.querySelector('.map-tool-hint').textContent = '저장하지 못했어요. 다시 시도해 주세요.';
        status.textContent = error.code ? '저장하지 못했어요. 연결을 확인하고 다시 시도해주세요.' : error.message;
        host.querySelectorAll('button,input,select,textarea').forEach(control => control.disabled = false);
      } finally { run.saving = false; }
    }
    function cut(id, peer) {
      if (run.mode !== 'cut' || run.saving) return;
      if (without(nodes,id,peer).length !== nodes.length) {
        host.querySelector('.map-tool-hint').textContent = '유일한 연결이에요. 다른 선을 먼저 연결해 주세요.';
        return;
      }
      void save('unlink',id,peer);
    }
    run.stopDrag = enableMapDrag(host, id => new Set([id, ...adjacency.get(id)]),
      (id, parent, position) => position ? save('position', id, null, null, position) : save('link', id, parent));
    host.querySelectorAll('[data-draft]').forEach(input => input.oninput = () => { run.drafts[Number(input.dataset.draft)] = input.value; });
    run.stopMemos = enableMemoDrag(host, {
      getText:index => run.drafts[index],
      onDrop:(index, target, position) => save('branch', target || selected, null, {index, position}),
      layout,
      status:message => { form.querySelector('.map-feedback').textContent = message; }
    });
    form.onsubmit = event => {
      event.preventDefault();
      if (event.submitter?.value === 'unlink') return cut(selected, form.elements.cutPeer.value);
      void save(event.submitter?.value || 'rename', selected, form.elements.parent?.value);
    };
  }

  async function open() {
    if (!login()) return;
    const user = getUser();
    openModal('나만의 마인드맵','<section class="modal-body personal-map"><div id="personal-map-content"><p role="status">불러오는 중…</p></div></section>',true);
    const run = { uid:user.uid, host:dialog.querySelector('#personal-map-content'), selected:'root', drafts:['','',''] };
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
      current.viewport?.dispose();
      current.stopDrag?.();
      current.stopMemos?.();
      if (dialog.contains(current.host)) dialog.close();
      current = undefined;
    }
  }

  dialog.addEventListener('close', () => {
    if (current && (!dialog.open || !dialog.contains(current.host))) {
      current.stopDrawing?.();
      current.viewport?.dispose();
      current.stopDrag?.();
      current.stopMemos?.();
      current = undefined;
    }
  });

  return { open, refresh };
}
