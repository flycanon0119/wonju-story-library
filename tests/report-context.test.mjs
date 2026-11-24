import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createReportContext} from '../dist/report-context.js';
const records={
 'users/reporter':{nickname:'신고 독자'},'safetyContacts/reporter':{email:'reader@example.invalid',emailVerified:true},
 'users/mentor':{nickname:'멘토 별명'},'safetyContacts/mentor':{email:'mentor@example.invalid',emailVerified:true},
 'books/mentor':{name:'멘토 이름',title:'경험 이야기',chapters:[['시작','내용']]},
 'questions/q':{uid:'mentor',author:'이전 이름',title:'질문',body:'<script>test</script>'},
 'meetings/group':{participants:['reporter','mentor','another'],topic:'소그룹'},
 'meetings/pair':{participants:['reporter','mentor'],topic:'개별'},
};
const reads=[];const c=createReportContext({db:{},doc:(_, ...p)=>p.join('/'),getDoc:async p=>{reads.push(p);return {exists:()=>!!records[p],data:()=>records[p]}},esc:s=>String(s??'').replaceAll('<','&lt;').replaceAll('>','&gt;')});
test('report joins actual names and admin contact records',async()=>{const r=await c.load({uid:'reporter',kind:'book',target:'mentor'});assert.equal(r.reporter.email,'reader@example.invalid');assert.equal(r.target.name,'멘토 이름');assert.match(r.original,/내용/);assert.match(c.html(r),/mailto:/)});
test('question original is escaped',async()=>{const r=await c.load({uid:'reporter',kind:'question',target:'q'});assert.ok(!c.html(r).includes('<script>'));assert.equal(r.target.uid,'mentor')});
test('group without explicit target does not accuse every participant',async()=>{const r=await c.load({uid:'reporter',kind:'meeting',target:'group'});assert.equal(r.target.uid,undefined);assert.match(r.note,/지정되지/)});
test('selected participant and individual counterpart resolve correctly',async()=>{assert.equal((await c.load({uid:'reporter',kind:'meeting',target:'group',targetUid:'mentor'})).target.uid,'mentor');assert.equal((await c.load({uid:'reporter',kind:'meeting',target:'pair'})).target.uid,'mentor')});
test('thread contact does not fetch private messages',async()=>{reads.length=0;const r=await c.load({uid:'reporter',kind:'thread',target:'thread',targetUid:'mentor'});assert.equal(r.target.email,'mentor@example.invalid');assert.ok(!reads.some(p=>p.startsWith('threads/')))});
test('missing source is explicit, not fabricated',async()=>{const r=await c.load({uid:'reporter',kind:'question',target:'missing'});assert.match(r.note,/존재하지/);assert.equal(r.target.email,undefined)});
