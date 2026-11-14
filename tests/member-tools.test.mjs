import assert from 'node:assert/strict';
import { test } from 'node:test';
import { containsContact } from '../dist/safety.js';
import { parseMap, editMap } from '../dist/mind-map.js';
import { layoutMindMap } from '../dist/mind-map-paper.js';
import { splitParagraphs, spellingSuggestions } from '../dist/mentor-writing.js';

test('contact filter catches links, social handles and disguised phone numbers without blocking ordinary discussion', () => {
  for (const text of ['https://example.org', '내 계정은 @another', '０１０ １２３４ ５６７８',
    '010\u200b1 2 3 4 5 6 7 8', '인스타 아이디 알려줘', '친추는 카카오톡으로']) {
    assert.ok(containsContact(text), text);
  }
  for (const text of ['인스타그램에서 디자인 사례를 봤어요.', '게임의 작동 원리가 궁금해요.', '2026년 11월에 만나요.']) {
    assert.ok(!containsContact(text), text);
  }
});

test('mind map round trips and removing a branch preserves unrelated branches', () => {
  const original = parseMap(null);
  const renamed = editMap(original, { operation:'rename', selected:'root', label:' 나의 관심사 ' });
  const first = editMap(renamed, { operation:'branch', selected:'root', label:'과학' });
  const withChild = editMap(first, { operation:'branch', selected:first[1].id, label:'실험' });
  const all = editMap(withChild,{ operation:'branch', selected:'root', label:'그림' });
  assert.deepEqual(parseMap(JSON.stringify(all)),all);
  assert.deepEqual(editMap(all,{operation:'delete',selected:first[1].id}).map(node=>node.label), ['나의 관심사','그림']);
  assert.throws(()=>parseMap(JSON.stringify([original[0],{id:'broken',parent:'none',label:'오류'}])));
});

test('moving a branch preserves descendants and can attach to a later node without creating a cycle', () => {
  const nodes = parseMap(JSON.stringify([
    { id:'root', parent:null, label:'나' },
    { id:'branch', parent:'root', label:'그림' },
    { id:'leaf', parent:'branch', label:'전시' },
    { id:'target', parent:'root', label:'학교' }
  ]));
  const moved = editMap(nodes, { operation:'move', selected:'branch', parent:'target' });
  assert.deepEqual(parseMap(JSON.stringify(moved)).map(({id,parent}) => [id,parent]), [
    ['root',null], ['target','root'], ['branch','target'], ['leaf','branch']
  ]);
  assert.throws(() => editMap(nodes, { operation:'move', selected:'branch', parent:'leaf' }));
  assert.throws(() => editMap(nodes, { operation:'move', selected:'root', parent:'target' }));
  assert.equal(editMap(nodes, { operation:'move', selected:'branch', parent:'root' }), nodes);
});

test('writing tools preserve paragraph separators and suggest specific corrections in context', () => {
  const intro = '몇일을 준비했어요.\n \n제 역활은 안내였어요.\n줄바꿈은 문단 안에도 있어요.';
  assert.deepEqual(splitParagraphs(intro), ['몇일을 준비했어요.','\n \n','제 역활은 안내였어요.\n줄바꿈은 문단 안에도 있어요.']);
  assert.deepEqual(spellingSuggestions(intro), [
    { original:'몇일', replacement:'며칠', index:0 },
    { original:'역활', replacement:'역할', index:intro.indexOf('역활') }
  ]);
  assert.deepEqual(spellingSuggestions('며칠을 준비하고 역할을 정했어요.'), []);
});

test('handwritten layout varies branch positions and fits every label within stable bounds', () => {
  const nodes = [
    { id:'root', parent:null },
    ...['art','science','games','music','books','sport','film','nature'].map(id => ({ id,parent:'root' }))
  ];
  const map = layoutMindMap(nodes);
  assert.deepEqual(layoutMindMap(nodes),map);
  const right = [...map.points.values()].filter(point => point.x > 0).sort((a,b) => a.y - b.y);
  assert.ok(new Set(right.map(point => point.x)).size > 1);
  assert.ok(new Set(right.slice(1).map((point,index) => point.y - right[index].y)).size > 1);
  for (const { x, y } of map.points.values()) {
    assert.ok(Math.abs(x) + 53 <= map.width / 2 && Math.abs(y) + 45 <= map.height / 2);
  }
});
