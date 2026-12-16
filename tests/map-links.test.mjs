import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseMap, editMap } from '../dist/mind-map.js';

const nodes = [
  {id:'root',parent:null,label:'관심사'},
  {id:'a',parent:'root',label:'그림'},
  {id:'b',parent:'root',label:'코딩'},
  {id:'c',parent:'a',label:'게임',x:13,y:22}
];
const linked = editMap(nodes,{operation:'link',selected:'c',parent:'b'});
test('shape cycle persists independently of position and links',()=>{
  let map = linked;
  for (const shape of ['circle','square','triangle','none']) {
    map = parseMap(JSON.stringify(editMap(map,{ operation:'shape',selected:'c' })));
    assert.deepEqual(map[3],{...linked[3],shape});
  }
  assert.equal(editMap(nodes,{operation:'shape',selected:'a'})[1].shape,'square');
  assert.equal(editMap(nodes,{operation:'shape',selected:'root'})[0].shape,'triangle');
});
test('extra connections survive reload without duplicating either direction',()=>{
  assert.deepEqual(parseMap(JSON.stringify(linked))[3], {...nodes[3],links:['b']});
  for (const parent of ['b','a','c']) assert.equal(editMap(linked,{operation:'link',selected:'c',parent}),linked);
  assert.equal(editMap(linked,{operation:'link',selected:'b',parent:'c'}),linked);
  assert.throws(()=>parseMap(JSON.stringify([...nodes.slice(0,3),{...nodes[3],links:['a']}])));
});
test('alternate path protects shared topics on unlink or delete',()=>{
  for (const action of [{operation:'unlink',selected:'a',parent:'c'},{operation:'delete',selected:'a'}]) {
    const result=parseMap(JSON.stringify(editMap(linked,action)));
    assert.deepEqual(result.find(n=>n.id==='c'), {...nodes[3],parent:'b'});
  }
  assert.throws(()=>editMap(nodes,{operation:'unlink',selected:'a',parent:'c'}));
});
