import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHmac } from 'node:crypto';
import { handleVideoRequest } from '../worker/video.mjs';

const config = {
  LIVEKIT_API_KEY: 'test-key', LIVEKIT_API_SECRET: 'test-only-secret',
  LIVEKIT_URL: 'wss://wonju-test.livekit.cloud',
  FIREBASE_WEB_API_KEY: 'example', FIREBASE_PROJECT_ID: 'example-project'
};
const appUrl = 'https://library.example';
const start = 1_900_000_000_000;
const now = () => start + 1000;

function input(path = 'token', overrides = {}, uid = 'mentorA', verified = true) {
  const payload = Buffer.from(JSON.stringify({
    sub: uid, aud: config.FIREBASE_PROJECT_ID,
    iss: 'https://securetoken.google.com/' + config.FIREBASE_PROJECT_ID, email_verified: verified
  })).toString('base64url');
  const credential = 'fake.' + payload + '.unit-test-signature';
  return new Request(appUrl + '/api/video/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + credential },
    body: JSON.stringify({ meetingId: 'reservation1' }),
    ...overrides
  });
}

function services({ status = 'confirmed', participants = ['menteeA','mentorA'], group = false, duration = 30, upstreamForbidden = false, photo = true } = {}) {
  const calls = [];
  const fakeFetch = async (url, init) => {
    const address = new URL(url);
    if (address.hostname === 'firestore.googleapis.com') {
      assert.match(init.headers.Authorization, /^Bearer fake\./);
      if(address.pathname.includes('/mentorPhotos/'))return photo?Response.json({fields:{dataUrl:{stringValue:'data:image/jpeg;base64,test'}}}):new Response(null,{status:404});
      if (upstreamForbidden) return new Response(null, { status: 403 });
      const string = stringValue => ({ stringValue });
      return Response.json({ fields: {
        ...(group ? {kind:string('group')} : {}), status: string(status), mentorUid: string('mentorA'), menteeUid: string('menteeA'),
        participants: { arrayValue: { values: participants.map(string) } },
        slotId: string(String(start)), slotLabel: string('19:30 · '+duration+'분')
      } });
    }
    assert.equal(address.hostname, 'wonju-test.livekit.cloud');
    assert.equal(address.pathname, '/twirp/livekit.RoomService/RemoveParticipant');
    calls.push(JSON.parse(init.body));
    return Response.json({});
  };
  return { fakeFetch, calls };
}

function checkToken(token) {
  const [header, payload, signature] = token.split('.');
  assert.equal(signature, createHmac('sha256', config.LIVEKIT_API_SECRET).update(header + '.' + payload).digest('base64url'));
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
}

test('confirmed mentor and mentee receive independently signed grants for the same room', async () => {
  const results = [];
  for (const [uid, role] of [['mentorA','mentor'], ['menteeA','mentee']]) {
    const response = await handleVideoRequest(input('token', {}, uid), config, services().fakeFetch, now);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const data = await response.json();
    const token = checkToken(data.token);
    assert.equal(token.sub, role);
    assert.equal(token.video.roomJoin, true);
    assert.equal(token.video.canPublishData, false);
    assert.equal(token.video.roomAdmin, undefined);
    assert.deepEqual(token.video.canPublishSources, ['camera','microphone','screen_share']);
    assert.equal(token.exp - token.nbf, 60);
    results.push(token.video.room);
  }
  assert.equal(results[0], results[1]);
});

test('guest, unverified account, unrelated accounts, malformed and inactive reservations are denied', async () => {
  assert.equal((await handleVideoRequest(input('token',{ headers: {} }), config, services().fakeFetch, now)).status, 401);
  assert.equal((await handleVideoRequest(input('token', {}, 'mentorA', false), config, services().fakeFetch, now)).status, 401);
  for (const params of [{ uid: 'staff' }, { upstreamForbidden: true }, { participants: ['mentorA','other','menteeA'] },
    { status: 'requested' }, { status: 'declined' }, { status: 'cancelled' }, { status: 'completed' }]) {
    const res = await handleVideoRequest(input('token', {}, params.uid), config, services(params).fakeFetch, now);
    assert.equal(res.status, 403);
    assert.equal((await res.json()).token, undefined);
  }
});

test('reservation window controls early and expired entry', async () => {
  const fake = services().fakeFetch;
  assert.equal((await handleVideoRequest(input(), config, fake, () => start - 300001)).status, 409);
  assert.equal((await handleVideoRequest(input(), config, fake, () => start)).status, 200);
  assert.equal((await handleVideoRequest(input(), config, fake, () => start + 1800000)).status, 409);
});

test('stopping requires an ended reservation and requests removal for each booked role', async () => {
  for (const status of ['confirmed','cancelled','completed']) {
    const { fakeFetch, calls } = services({ status });
    const result = await handleVideoRequest(input('stop'), config, fakeFetch, now);
    assert.equal(result.status, status === 'confirmed' ? 403 : 200);
    assert.deepEqual(calls.map(x => x.identity).sort(), status === 'confirmed' ? [] : ['mentee','mentor']);
    assert.ok(calls.every(x => x.revoke_token_ts > Math.floor(now() / 1000)));
  }
});


test('group admits only accepted participants with distinct identities and no more than four mentees', async () => {
 const participants=['mentorA','menteeA','menteeB','menteeC','menteeD'];
 const identities=[]; const rooms=[];
 for(const uid of participants){
  const r=await handleVideoRequest(input('token',{},uid),config,services({group:true,participants,duration:60}).fakeFetch,now);
  assert.equal(r.status,200); const body=await r.json(),t=checkToken(body.token);identities.push(t.sub);rooms.push(t.video.room);
  assert.equal(body.validForMs,3599000);
 }
 assert.equal(new Set(identities).size,5);assert.equal(new Set(rooms).size,1);
 for(const extra of [{uid:'pendingApplicant',participants},{uid:'mentorA',participants:[...participants,'menteeE']},{uid:'mentorA',participants:['mentorA','menteeA','menteeA']}]){
  const r=await handleVideoRequest(input('token',{},extra.uid),config,services({group:true,participants:extra.participants}).fakeFetch,now);assert.equal(r.status,403);
 }
});
test('maximum duration and expiry cannot be extended by rejoining',async()=>{
 for(const duration of [61,90,120,0])assert.equal((await handleVideoRequest(input(),config,services({duration}).fakeFetch,now)).status,409);
 const fetch=services({duration:60}).fakeFetch;
 assert.equal((await handleVideoRequest(input(),config,fetch,()=>start-1)).status,409);
 assert.equal((await handleVideoRequest(input(),config,fetch,()=>start+3600000)).status,409);
 const late=await handleVideoRequest(input(),config,fetch,()=>start+3500000);
 assert.equal((await late.json()).validForMs,100000);
});
test('expired group removes all admitted identities even when reservation remains confirmed',async()=>{
 const service=services({group:true,duration:60,participants:['mentorA','menteeA','menteeB','menteeC','menteeD']});
 assert.equal((await handleVideoRequest(input('stop'),config,service.fakeFetch,()=>start+3600000)).status,200);
 assert.deepEqual(service.calls.map(c=>c.identity),['mentor','mentee-menteeA','mentee-menteeB','mentee-menteeC','mentee-menteeD']);
});

test('new one-to-one reservation lasts exactly 40 minutes and late entry does not extend it',async()=>{const f=services({duration:40}).fakeFetch;const r=await handleVideoRequest(input(),config,f,()=>start+1000);assert.equal(r.status,200);assert.equal((await r.json()).validForMs,2399000);assert.equal((await handleVideoRequest(input(),config,f,()=>start+2400000)).status,409);});

test('missing mentor photo denies both individual and group video entry',async()=>{for(const group of [false,true]){const response=await handleVideoRequest(input(),config,services({group,photo:false}).fakeFetch,now);assert.equal(response.status,403);assert.match((await response.json()).error,/사진/);}});
