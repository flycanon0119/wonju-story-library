import assert from 'node:assert/strict';
import {test} from 'node:test';
import {bookFromMentor,migrateMentorDraft,profileSignature} from '../dist/mentor-studio.js';

test('reviewed revision updates book content without resetting existing meetings or appearance',()=>{
 const p={name:'하늘',title:'나의 이야기',school:'지역',department:'교육',category:'교육·건강·돌봄',concerns:[],intro:'소개',lifeBook:'인생책',lifeReason:'이유',experience:'경험',help:'주제',year:'',availability:'저녁'};
 const existing={slots:[{id:'reserved-slot'}],busyFrom:'2026-12-08',busyUntil:'2026-12-08',busyMeetingId:'reservation',color:3,portrait:'existing.jpg'};
 const revised={...existing,...bookFromMentor(p,'mentor','300')};
 assert.deepEqual(revised.slots,existing.slots);for(const key of ['busyFrom','busyUntil','busyMeetingId','color','portrait'])assert.equal(revised[key],existing[key]);assert.equal(revised.title,p.title);
});
test('migration retains a submitted mentor profile and never replaces it with unrelated old prototype fields',()=>{
 const submitted={name:'본명',title:'제출한 책',intro:'제출한 소개'};
 assert.deepEqual(migrateMentorDraft({name:'옛 별명',story:'예전 체험 원고'},submitted),submitted);
 const legacy={title:'기존 초안',story:'저장된 원고',challenge:'어려움',now:'최근 시도'};
 const migrated=migrateMentorDraft(legacy);assert.equal(migrated.intro,legacy.story);assert.match(migrated.experience,/어려움\n\n최근 시도/);assert.equal(legacy.story,'저장된 원고');
});
test('edit detection treats concern order as identical but catches real text edits',()=>{
 assert.equal(profileSignature({name:'나',concerns:['진로','전공']}),profileSignature({name:'나',concerns:['전공','진로']}));
 assert.notEqual(profileSignature({intro:'처음'}),profileSignature({intro:'수정'}));
});
