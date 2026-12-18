import test from 'node:test';
import assert from 'node:assert/strict';
import {period,optionState,canFinalize,weeklyStore} from '../dist/weekly.js';
const startsAt=Date.parse('2026-12-26T18:00:00+09:00');
const s={startsAt,id:String(startsAt),date:'2026-12-26',status:'open'};
const monday=Date.parse('2026-12-14T00:00:00+09:00'),end=monday+604800000;
test('Korean weekly opening includes the last Sunday millisecond',()=>{
 assert.equal(period(s,monday-1),'early');
 assert.equal(period(s,monday),'open');
 assert.equal(period(s,end-1),'open');
 assert.equal(period(s,end),'closed');
 assert.equal(canFinalize({slotId:s.id},end-1),false);
 assert.equal(canFinalize({slotId:s.id},end),true);
});
test('only the selected extra slot stays available with a prior confirmation',()=>{
 const b={id:'m',busyFrom:s.date,busyUntil:s.date,busyMeetingId:'original'};
 const seat=(extraId,seats,at=startsAt-1)=>optionState(b,{...s,extraId,seats},[],'z',at);
 assert.equal(seat('original',1).open,true);
 assert.match(seat('original',1).text,/1\/4/);
 assert.ok(!seat('different',1).open);
 assert.ok(!seat('original',4).open);
 assert.ok(!seat('original',1,startsAt).open);
});
test('one seat per account, maximum four, cancellation frees a seat',async()=>{
 let serial=0;
 const data=new Map([['books/m',{id:'m',approved:true}],['books/m/mentoringSlots/'+s.id,{...s,extraId:'first',startsAt:Date.now()+60000,seats:1}]]);
 const tx={get:key=>({data:()=>data.get(key)}),set:(k,v)=>data.set(k,v),update:(k,v)=>data.set(k,{...data.get(k),...v})};
 const store=weeklyStore({db:'',collection:()=> 'meetings',doc:(p,...args)=>[p,...(args.length?args:[++serial])].filter(Boolean).join('/'),runTransaction:(_,cb)=>cb(tx),serverTimestamp:()=>0});
 const request=menteeUid=>store.apply({mentorUid:'m',menteeUid,slotId:s.id});
 await request('a');await assert.rejects(request('a'));
 await request('b');await request('c');await assert.rejects(request('d'));
 await store.release(tx,data.get('meetings/1'),'1');
 await request('d');
 assert.equal(data.get('books/m/mentoringSlots/'+s.id).seats,4);
});
