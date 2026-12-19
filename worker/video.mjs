const encoder = new TextEncoder();
const tokenPath = '/api/video/token';
const stopPath = '/api/video/stop';
const denied = '확정된 멘토링의 멘토와 멘티만 입장할 수 있어요.';

function reply(status, body) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
  });
}

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

async function sign(key, text) {
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(text)));
}

async function issueToken(config, key, claims) {
  const payload = [{ alg: 'HS256', typ: 'JWT' }, { iss: config.LIVEKIT_API_KEY, ...claims }]
    .map(value => base64url(encoder.encode(JSON.stringify(value)))).join('.');
  return payload + '.' + base64url(await sign(key, payload));
}

function readReservation(document, uid) {
  const fields = document.fields || {};
  const mentor = fields.mentorUid?.stringValue;
  const mentee = fields.menteeUid?.stringValue;
  const participants = fields.participants?.arrayValue?.values?.map(value => value.stringValue);
  const group = fields.kind?.stringValue === 'group';
  if (!mentor || !Array.isArray(participants) || new Set(participants).size !== participants.length ||
      participants.some(id => !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) || !participants.includes(mentor)) return null;
  if (group ? participants.length < 1 || participants.length > 5 :
      !mentee || mentor === mentee || participants.length !== 2 || !participants.includes(mentee)) return null;
  const identity = id => id === mentor ? 'mentor' : group ? 'mentee-' + id : 'mentee';
  if (!participants.includes(uid)) return null;
  const startsAt = Number(fields.slotId?.stringValue);
  const minutes = Number(fields.slotLabel?.stringValue?.match(/ · (20|30|40|45|60)분$/)?.[1]);
  return { role: identity(uid), identities: participants.map(identity), status: fields.status?.stringValue,
    startsAt, endsAt: startsAt + minutes * 60000 };
}

async function upstreamJson(response) {
  if (response.status >= 500 || response.status === 429) throw Error('Upstream unavailable');
  return response.ok ? response.json() : null;
}

export function isVideoRoute(path) {
  return path === tokenPath || path === stopPath;
}

export async function handleVideoRequest(request, config, upstream = (...args) => fetch(...args), now = Date.now) {
  let stage = 'request';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const url = new URL(request.url);
    if (request.method !== 'POST') return reply(405, { error: '지원하지 않는 요청이에요.' });
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return reply(403, { error: denied });
    const credential = request.headers.get('Authorization')?.match(/^Bearer ([\w.-]{30,8192})$/)?.[1];
    if (!credential) return reply(401, { error: '이메일 인증을 마친 계정으로 로그인해주세요.' });
    if (!/^wss:\/\/[a-z0-9-]+\.livekit\.cloud\/?$/i.test(config.LIVEKIT_URL || '') ||
        !config.LIVEKIT_API_KEY || !config.LIVEKIT_API_SECRET ||
        !/^[a-z0-9-]+$/.test(config.FIREBASE_PROJECT_ID || '')) {
      return reply(503, { error: '화상방 연결을 준비하고 있어요. 사서에게 문의해주세요.' });
    }
    if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) {
      return reply(400, { error: '멘토링을 다시 선택해주세요.' });
    }
    let meetingId;
    try { ({ meetingId } = await request.json()); } catch { return reply(400, { error: '멘토링을 다시 선택해주세요.' }); }
    if (typeof meetingId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(meetingId)) {
      return reply(400, { error: '멘토링을 다시 선택해주세요.' });
    }

    let claims;
    try {
      const payload = credential.split('.')[1].replaceAll('-', '+').replaceAll('_', '/');
      claims = JSON.parse(atob(payload));
    } catch {}
    if (!claims?.sub || claims.aud !== config.FIREBASE_PROJECT_ID ||
        claims.iss !== 'https://securetoken.google.com/' + config.FIREBASE_PROJECT_ID || claims.email_verified !== true) {
      return reply(401, { error: '이메일 인증을 마친 계정으로 로그인해주세요.' });
    }

    stage = 'firestore';
    const reservationUrl = 'https://firestore.googleapis.com/v1/projects/' + config.FIREBASE_PROJECT_ID +
      '/databases/(default)/documents/meetings/' + meetingId;
    // Firestore validates the signed Firebase token and applies its rules before returning this document.
    const document = await upstreamJson(await upstream(reservationUrl, {
      headers: { Authorization: 'Bearer ' + credential },
      redirect: 'manual',
      signal: controller.signal
    }));
    const stopping = url.pathname === stopPath;
    let reservation = document && readReservation(document, claims.sub);
    if (!reservation && stopping && document && /^[a-zA-Z0-9_-]{1,128}$/.test(claims.sub)) {
      const adminUrl = new URL(reservationUrl);
      adminUrl.pathname = adminUrl.pathname.replace(/\/meetings\/[^/]+$/, '/admins/' + claims.sub);
      const admin = await upstream(adminUrl, {
        headers: { Authorization: 'Bearer ' + credential }, redirect: 'manual', signal: controller.signal
      });
      if (admin.ok) reservation = readReservation(document, document.fields?.mentorUid?.stringValue);
    }
    if (!reservation) return reply(403, { error: denied });

    if(!stopping){
      const photoUrl=new URL(reservationUrl);photoUrl.pathname=photoUrl.pathname.replace(/\/meetings\/[^/]+$/, '/mentorPhotos/'+document.fields.mentorUid.stringValue);
      const photo=await upstreamJson(await upstream(photoUrl,{headers:{Authorization:'Bearer '+credential},redirect:'manual',signal:controller.signal}));
      if(!photo?.fields?.dataUrl?.stringValue?.startsWith('data:image/jpeg;base64,'))return reply(403,{error:'멘토가 본인 사진을 등록한 후 화상 멘토링에 입장할 수 있어요.'});
    }
    stage = 'livekit';
    if (stopping && !['cancelled', 'completed'].includes(reservation.status) && !(Number.isSafeInteger(reservation.endsAt) && now() >= reservation.endsAt)) return reply(403, { error: denied });
    if (!stopping && reservation.status !== 'confirmed') return reply(403, { error: denied });

    const instant = now();
    const seconds = Math.floor(instant / 1000);
    const key = await crypto.subtle.importKey(
      'raw', encoder.encode(config.LIVEKIT_API_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
    );
    const room = 'wonju-' + base64url(await sign(key, 'wonju-meeting-v1:' + meetingId));

    if (stopping) {
      const adminToken = await issueToken(config, key, {
        sub: 'room-service', nbf: seconds, exp: seconds + 30, video: { room, roomAdmin: true }
      });
      const api = new URL(config.LIVEKIT_URL).origin.replace(/^wss:/, 'https:');
      const removals = await Promise.all(reservation.identities.map(identity =>
        upstream(api + '/twirp/livekit.RoomService/RemoveParticipant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + adminToken },
          body: JSON.stringify({ room, identity, revoke_token_ts: seconds + 2 }),
          redirect: 'manual',
          signal: controller.signal
        })
      ));
      if (removals.some(response => !response.ok)) throw Error('Room removal incomplete');
      return reply(200, { stopped: true });
    }

    if (!Number.isSafeInteger(reservation.startsAt) || reservation.startsAt <= 0 || !Number.isSafeInteger(reservation.endsAt)) {
      return reply(409, { error: '예약 시간을 확인할 수 없어요. 사서에게 문의해주세요.' });
    }
    if (instant < reservation.startsAt) {
      return reply(409, { error: '예약 시작 시각부터 화상방에 입장할 수 있어요.' });
    }
    const expires = Math.min(seconds + 60, Math.floor(reservation.endsAt / 1000));
    if (expires <= seconds) return reply(409, { error: '예약 시간이 끝났어요.' });

    const token = await issueToken(config, key, {
      sub: reservation.role, nbf: seconds, exp: expires,
      name: reservation.role === 'mentor' ? '멘토' : '멘티 ' + (reservation.identities.filter(id => id !== 'mentor').indexOf(reservation.role) + 1),
      video: {
        room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: false,
        canPublishSources: ['camera', 'microphone', 'screen_share']
      }
    });
    return reply(200, { token, serverUrl: config.LIVEKIT_URL, validForMs: reservation.endsAt - now() });
  } catch (error) {
    console.error('Video request failed', stage, error.name, error.message === 'Upstream unavailable' ? 'upstream status' : String(error.message).replace(/https?:[^\s]+/g, '[url]').slice(0, 160));
    const failure = error.message === 'Upstream unavailable' ? 'upstream' :
      error.name === 'TimeoutError' ? 'timeout' : error.name === 'TypeError' ? 'transport' : 'internal';
    return reply(503, { error: '화상방 서버에 연결하지 못했어요. 잠시 후 다시 시도해주세요.', stage, failure });
  } finally {
    clearTimeout(timer);
  }
}
