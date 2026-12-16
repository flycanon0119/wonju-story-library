import test from 'node:test';
import assert from 'node:assert/strict';
import { matchingRequests } from '../dist/auto-group.js';

const request = { id: 'a', mentorUid: 'mentor', menteeUid: 'a', flexible: true,
  status: 'requested', meetingDate: '2026-12-16', slotId: '1797393600000' };
const row = (id, changes = {}) => ({ ...request, id, menteeUid: id, ...changes });

test('only eligible requests for the same mentor, date and slot can be grouped', () => {
  const rows = [request, row('b'), row('c', { mentorUid: 'other' }),
    row('d', { meetingDate: '2026-12-17' }), row('e', { slotId: 'other' }),
    row('f', { flexible: false }), row('g', { status: 'accepted' })];
  assert.deepEqual(matchingRequests(rows, request).map(r => r.id), ['a', 'b']);
  for (const excluded of rows.slice(-2)) assert.deepEqual(matchingRequests(rows, excluded), []);
});

test('group takes up to four distinct mentees in application order', () => {
  const rows = [row('e'), row('c'), row('d'), row('b'), request,
    row('f', { menteeUid: 'b', createdAt: { seconds: 1 } })];
  rows[0].createdAt = { seconds: 2 };
  assert.deepEqual(matchingRequests(rows, request).map(r => r.id), ['a', 'b', 'c', 'd']);
  assert.equal(matchingRequests([request, row('b', { menteeUid: 'a' })], request).length, 1);
});
