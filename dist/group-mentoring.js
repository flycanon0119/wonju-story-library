import {durationLabel} from './duration-label.js';
import {doc,collection,getDoc,getDocs,setDoc,onSnapshot,query,where,limit,serverTimestamp,runTransaction,writeBatch} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js';

export function installGroupMentoring({db,cloud,esc,openModal,closeModal,toast,loggedIn,cleanText,rerender,videoMeeting,requirePhoto}) {
  let sessions=[];
  onSnapshot(query(collection(db,'groupSessions'),where('status','==','open'),limit(100)),snap=>{
    sessions=snap.docs.map(d=>({...d.data(),id:d.id}));rerender();
  },()=>{});
  const button=(action,id,label)=>`<button class="btn" data-group="${action}" data-id="${esc(id)}">${label}</button>`;
  function section() {
    const upcoming=sessions.filter(s=>s.startsAt>Date.now()).sort((a,b)=>a.startsAt-b.startsAt);
    return `<section class="panel group-list"><h2>함께하는 소그룹 멘토링</h2><p>멘토 1명 · 멘티 최대 4명 · 최대 60분</p>
      ${cloud.application?.status==='approved'?button('create','','소그룹 모집하기'):''}
      ${upcoming.map(s=>`<article class="group-session"><span class="status">멘티 ${s.seats}/${s.capacity}명</span><h3>${esc(s.topic)}</h3><p>${esc(s.mentorName)} · ${esc(durationLabel(s.slotLabel))}</p>
      ${s.mentorUid===cloud.user?.uid?button('manage',s.id,'신청 확인·관리'):button('request',s.id,s.seats>=s.capacity?'정원 마감':'참여 신청')}</article>`).join('')||'<p>모집 중인 소그룹이 없어요.</p>'}</section>`;
  }
  async function create() {
    openModal('소그룹 모집하기',`<form class="modal-body" id="group-create"><label class="field"><span>함께 이야기할 주제</span><input name="topic" maxlength="100" required></label>
      <label class="field"><span>시작 시각 · 한국 시간</span><input name="start" type="datetime-local" required></label>
      <label class="field"><span>멘토링 시간</span><input type="hidden" name="duration" value="60"><strong>소그룹 멘토링 · 최대 60분</strong></label>
      <label class="field"><span>멘티 정원</span><select name="capacity"><option value="2">2명</option><option value="3">3명</option><option value="4" selected>4명</option></select></label>
      <p>신청자를 확인하고 수락하면 화상방 입장 권한이 생겨요. 예약 종료 시각에 통화가 끝나요.</p><p class="form-error" role="alert"></p><button class="btn primary" type="submit">모집 시작</button></form>`);
  }
  async function request(id) {
    const ref=doc(db,'groupSessions',id),snap=await getDoc(ref),s=snap.data();
    if(s)await requirePhoto(s.mentorUid);
    if(!s||s.status!=='open'||s.startsAt<=Date.now()||s.seats>=s.capacity)throw Error('모집이 마감됐어요.');
    const own=await getDoc(doc(ref,'requests',cloud.user.uid));
    if(own.exists()){toast(({pending:'멘토의 수락을 기다리고 있어요.',accepted:'수락됐어요. 나의 멘토링에서 입장해주세요.',declined:'이번 신청은 수락되지 않았어요.'})[own.data().status]);return;}
    openModal('소그룹 참여 신청',`<form class="modal-body" id="group-request" data-id="${esc(id)}"><h3>${esc(s.topic)}</h3><p>${esc(durationLabel(s.slotLabel))}</p><label class="field"><span>궁금한 점 · 선택</span><textarea name="question" maxlength="500"></textarea></label><p>멘토의 수락 후 나의 멘토링에 예약이 표시돼요.</p><p class="form-error" role="alert"></p><button class="btn primary">신청하기</button></form>`);
  }
  async function manage(id) {
    const requests=await getDocs(collection(db,'groupSessions',id,'requests'));
    openModal('소그룹 신청 관리',`<div class="modal-body">${requests.docs.map(d=>{const r=d.data();return `<article class="panel"><strong>${esc(r.nickname)}</strong><p>${esc(r.question||'함께 이야기하고 싶어요.')}</p><p>${esc(({pending:'수락 대기',accepted:'수락됨',declined:'거절됨'})[r.status])}</p>${r.status==='pending'?button('accept',id+':'+d.id,'수락')+button('decline',id+':'+d.id,'거절'):''}</article>`;}).join('')||'<p>아직 신청이 없어요.</p>'}</div>`);
  }
  async function decide(id,accepted) {
    const [sid,uid]=id.split(':');
    await runTransaction(db,async tx=>{
      const sref=doc(db,'groupSessions',sid),rref=doc(sref,'requests',uid),mref=doc(db,'meetings',sid);
      const [ss,rr,mm]=await Promise.all([tx.get(sref),tx.get(rref),tx.get(mref)]);
      const s=ss.data(),r=rr.data(),m=mm.data();
      if(s?.mentorUid!==cloud.user.uid||r?.status!=='pending'||m?.status!=='confirmed'||s.startsAt<=Date.now())throw Error('신청 상태나 시작 시각을 확인해주세요.');
      if(accepted){
        await requirePhoto(s.mentorUid);
        if(m.participants.length>=s.capacity+1)throw Error('정원이 찼어요.');
        tx.update(mref,{participants:[...m.participants,uid],lastApprovedUid:uid,updatedAt:serverTimestamp()});
        tx.update(sref,{seats:s.seats+1});
      }
      tx.update(rref,{status:accepted?'accepted':'declined'});
    });
    toast(accepted?'참여를 수락했어요.':'신청을 거절했어요.');await manage(sid);
  }
  async function end(id,status) {
    const batch=writeBatch(db);batch.update(doc(db,'meetings',id),{status,updatedAt:serverTimestamp()});
    batch.update(doc(db,'groupSessions',id),{status:'closed'});await batch.commit();
    await videoMeeting.stop(id);toast('소그룹 멘토링을 종료했어요.');
  }
  document.addEventListener('click',async e=>{
    const el=e.target.closest('[data-group]');if(!el)return;e.preventDefault();e.stopImmediatePropagation();
    if(!loggedIn())return;el.disabled=true;
    try{const {group:a,id}=el.dataset;if(a==='create'){await requirePhoto(cloud.user.uid);await create();}if(a==='request')await request(id);if(a==='manage')await manage(id);if(a==='accept'||a==='decline')await decide(id,a==='accept');if(a==='end')await end(id,'completed');if(a==='cancel')await end(id,'cancelled');}
    catch(error){toast(error.message);}finally{el.disabled=false;}
  },true);
  document.addEventListener('submit',async e=>{
    const f=e.target;if(!['group-create','group-request'].includes(f.id))return;e.preventDefault();e.stopImmediatePropagation();
    if(!loggedIn())return;const submit=f.querySelector('button[type=submit],button');submit.disabled=true;
    try {
      const d=new FormData(f),uid=cloud.user.uid;
      if(f.id==='group-create'){
        await requirePhoto(uid);
        const topic=cleanText(d.get('topic'),100),duration=Number(d.get('duration')),capacity=Number(d.get('capacity')),start=String(d.get('start'));
        const startsAt=Date.parse(start+':00+09:00');
        if(!Number.isFinite(startsAt)||startsAt<=Date.now()||duration!==60||![2,3,4].includes(capacity))throw Error('미래 시각과 정원을 확인해주세요.');
        const book=cloud.books.find(b=>b.id===uid);if(!book)throw Error('승인된 멘토만 모집할 수 있어요.');
        const ref=doc(collection(db,'groupSessions')),batch=writeBatch(db),slotLabel=new Date(startsAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' · '+duration+'분';
        batch.set(ref,{mentorUid:uid,mentorName:book.name,topic,startsAt,duration,capacity,seats:0,status:'open',slotLabel});
        batch.set(doc(db,'meetings',ref.id),{kind:'group',mentorUid:uid,bookId:uid,participants:[uid],slotId:String(startsAt),slotLabel,meetingDate:start.slice(0,10),topic,question:'소그룹 멘토링 · 멘토가 수락한 참가자만 입장할 수 있어요.',status:'confirmed',createdAt:serverTimestamp()});
        await batch.commit();toast('소그룹 모집을 시작했어요.');
      } else {
        const value=String(d.get('question')||'').trim(),ref=doc(db,'groupSessions',f.dataset.id,'requests',uid);
        await setDoc(ref,{uid,nickname:cleanText(cloud.profile?.nickname||'독자',16),question:value?cleanText(value,500):'',status:'pending',createdAt:serverTimestamp()});
        toast('신청했어요. 멘토의 수락을 기다려주세요.');
      }
      closeModal();
    }catch(error){f.querySelector('.form-error').textContent=error.message;}finally{submit.disabled=false;}
  },true);
  return {section,button};
}
