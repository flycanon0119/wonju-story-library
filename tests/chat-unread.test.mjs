import test from 'node:test';
import assert from 'node:assert/strict';
import {installUnread} from '../dist/chat-unread.js';

test('chat badge counts incoming messages by account and marks only the visible room',async t=>{
 const listeners=new Map(),writes=[];
 const cloud={user:{uid:'me'},threads:['a','b'].map(id=>({id,participants:['me',id]}))};
 let el;
 const nav={querySelector:()=>el,append:item=>{el=item}};
 globalThis.document={
   querySelectorAll:q=>q.startsWith('.bottom-nav')?[nav]:[],
   createElement:()=>({remove(){el=null},setAttribute(k,v){this[k]=v},getAttribute(k){return this[k]}})
 };
 t.after(()=>{delete globalThis.document});
 const api=installUnread({cloud,db:{},blocked:()=>false,doc:(_,a,b,c,d)=>[a,b,c,d].join('/'),
   collection:(_,a,id)=>id,fsQuery:p=>p,where:()=>{},
   onSnapshot:(p,fn)=>{listeners.set(p,fn);return ()=>listeners.delete(p)},
   runTransaction:(_,fn)=>fn({get:()=>({data:()=>null}),set:(ref,data)=>writes.push([ref,data.draft||data])})
 });
 const at=n=>({seconds:1900000000,nanoseconds:n});
 const snap=(...users)=>({docs:users.map((uid,i)=>({data:()=>({uid,createdAt:at(i)})}))});
 api.start('me');
 listeners.get('users/me/private/chatReads')({data:()=>null});
 const old=listeners.get('a');
 old(snap('a','a','me'));
 listeners.get('b')(snap('b'));
 assert.equal(el.textContent,'3');
 await api.seen('a','me',at(1),'msg1');
 assert.equal(el.textContent,'1');
 assert.deepEqual(writes.slice().reverse(),[['users/me/private/chatReads',{a:at(1)}],['threads/a/receipts/me',{messageId:'msg1',through:at(1)}]]);
 await api.seen('a','me',at(0));
 assert.equal(writes.length,2);
 cloud.user.uid='other';
 api.start('other');
 old(snap('a'));
 assert.ok(!el);
 assert.deepEqual([...listeners.keys()],['users/other/private/chatReads']);
 api.start(null);
 assert.equal(listeners.size,0);
});

test('receipt compares server timestamps and excludes unknown or legacy states',async()=>{
 const {messageUnread}=await import('../dist/chat-unread.js');
 const at=n=>({seconds:1900000000,nanoseconds:n});
 assert.equal(messageUnread(at(2),undefined),false);
 assert.equal(messageUnread(at(2),null),true);
 assert.equal(messageUnread(at(2),at(1)),true);
 assert.equal(messageUnread(at(2),at(2)),false);
 assert.equal(messageUnread(at(2),at(3)),false);
 assert.equal(messageUnread({seconds:1600000000},null),false);
});
