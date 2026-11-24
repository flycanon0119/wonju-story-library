import test from 'node:test';
import assert from 'node:assert/strict';
import {createMentorSlot} from '../dist/mentor-schedule.js';
test('mentor time is Korea time regardless of device time zone, with video-compatible identifier and duration',()=>{
 const slot=createMentorSlot('2027-01-20T13:00',60,0);
 assert.equal(slot.start,'2027-01-20T04:00:00.000Z');assert.equal(slot.id,String(Date.parse(slot.start)));assert.equal(slot.date,'2027-01-20');assert.match(slot.label,/13:00–14:00 · 60분$/);
});
test('rejects past times, malformed input and unsupported durations',()=>{
 for(const start of ['','wrong','2020-01-01T13:00'])assert.throws(()=>createMentorSlot(start,60,Date.parse('2026-01-01')));
 for(const duration of [0,15,90,'wrong'])assert.throws(()=>createMentorSlot('2027-01-20T13:00',duration,0));
});
