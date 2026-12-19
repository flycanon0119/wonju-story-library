import {test} from 'node:test';
import assert from 'node:assert/strict';
import {agendaRows,duration,publicRows,forReader} from '../dist/agenda.js';
test('three submitted questions get six chapters within the group duration',()=>{
 const rows=agendaRows(3,duration({kind:'group'}));
 assert.equal(rows.length,6);
 assert.match(rows[0].title,/소개/);assert.match(rows.at(-1).title,/마무리/);
 assert.equal(rows.reduce((t,r)=>t+r.minutes,0),60);
});
test('private source fields are not copied and times are bounded',()=>{
 const rows=agendaRows(1,40);
 rows[1].question='personal';rows[1].uid='member';
 assert.deepEqual(Object.keys(publicRows(rows,40,x=>x)[1]),['title','minutes']);
 rows[1].minutes++;
 assert.throws(()=>publicRows(rows,40,x=>x));
 rows[1].minutes=0;
 assert.throws(()=>publicRows(rows,40,x=>x));
});
test('only completed meeting readers are offered optional records',()=>{
 const m={status:'completed',mentorUid:'mentor',participants:['mentor','a','b'],kind:'group'};
 assert.ok(forReader(m,'a'));assert.ok(!forReader(m,'mentor'));assert.ok(!forReader(m,'outsider'));
 assert.ok(!forReader({...m,status:'cancelled'},'b'));
 assert.ok(forReader({status:'completed',menteeUid:'reader'},'reader'));
});
test('elapsed confirmed sessions allow private notes without changing the reservation',async()=>{
 const {ended}=await import('../dist/agenda.js');
 const m={mentorUid:'m',menteeUid:'a',participants:['m','a'],status:'confirmed',slotId:String(Date.now()-41*60000),slotLabel:'예약 · 40분'};
 assert.ok(forReader(m,'a'));assert.ok(!forReader(m,'m'));assert.ok(!forReader(m,'b'));
 assert.ok(!forReader({...m,status:'cancelled'},'a'));
 assert.ok(!forReader({...m,status:'grouped'},'a'));
 assert.ok(!forReader({...m,slotId:''},'a'));
 const group={...m,slotLabel:'예약 · 60분',kind:'group',participants:['m','a','b']};
 assert.ok(!ended(group));assert.ok(!ended(group,+m.slotId+3599999));assert.ok(ended(group,+m.slotId+3600000));
});
