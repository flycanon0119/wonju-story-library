import assert from 'node:assert/strict';
import { test } from 'node:test';
import { containsContact } from '../dist/safety.js';
import { parseMap, editMap } from '../dist/mind-map.js';
import { outline } from '../dist/mentor-writing.js';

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

test('mentor intro preview carries only the supplied book and experience and requires all three inputs', () => {
  const introduction = outline({lifeBook:'어린 왕자',lifeReason:'작은 일들을 떠올렸어요.',experience:'친구들과 작은 전시를 열었어요.'});
  assert.match(introduction,/어린 왕자/);
  assert.match(introduction,/작은 일들을 떠올렸어요/);
  assert.match(introduction,/친구들과 작은 전시를 열었어요/);
  assert.throws(()=>outline({lifeBook:'',lifeReason:'이유',experience:'경험'}));
});
