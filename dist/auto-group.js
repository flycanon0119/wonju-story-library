import {extra,canFinalize} from './weekly.js?v=81';
export function matchingRequests(rows,request){
 if(!request.flexible||request.status!=='requested')return [];
 const unique=new Map();
 for(const m of rows.filter(m=>m.status==='requested'&&m.flexible===true&&m.mentorUid===request.mentorUid&&m.slotId===request.slotId&&m.meetingDate===request.meetingDate).sort((a,b)=>(a.createdAt?.seconds||0)-(b.createdAt?.seconds||0)||a.id.localeCompare(b.id))){
  if(!unique.has(m.menteeUid))unique.set(m.menteeUid,m);
 }
 return [...unique.values()].slice(0,4);
}
export function groupLabel(m){
 const t=Number(m.slotId),fmt={timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'};
 const clock=n=>new Date(n).toLocaleTimeString('ko-KR',fmt);
 return m.meetingDate+' '+clock(t)+'–'+clock(t+3600000)+' · 60분';
}
export function installAutoGroup({cloud,db,doc,collection,runTransaction,serverTimestamp,safe,videoMeeting}){
 function groupFor(m){
  const rows=matchingRequests(cloud.meetings,m);
  const original=cloud.meetings.find(r=>r.weekly&&r.flexible&&r.status==='confirmed'&&r.slotId===m.slotId&&r.mentorUid===m.mentorUid);
  if(original&&rows.length)rows.push(original);
  return rows;
 }
 function acceptLabel(m){
 const rows=groupFor(m);
 if(rows.length<2)return '신청 수락';
 return rows.some(r=>r.id===m.id)?'소그룹 '+rows.length+'명 수락 · 최대 60분':'정원 대기';
 }
 async function accept(m){
 const rows=groupFor(m);
 if(!canFinalize(m))throw Error('일요일 모집 마감 후 월요일부터 수락할 수 있어요.');
 if(rows.length<2)return false;
 if(!rows.some(r=>r.id===m.id))throw Error('최대 4명이에요. 다른 신청을 먼저 검토해 주세요.');
 const uid=cloud.user.uid,ref=doc(collection(db,'meetings')),book=doc(db,'books',uid);
 await runTransaction(db,async tx=>{
 const refs=rows.map(r=>doc(db,'meetings',r.id));
 const [b,s,...requests]=await Promise.all([tx.get(book),tx.get(doc(db,'books',uid,'mentoringSlots',m.slotId)),...refs.map(r=>tx.get(r))]);
 const slot=s.data(),current=b.data();
 if(!slot||slot.status!=='open'||slot.startsAt<=Date.now()||!current?.approved||!extra(current,slot)&&current.busyFrom<=m.meetingDate&&current.busyUntil>=m.meetingDate)throw Error('예약 가능한 시간이 아니에요.');
 if(slot.seats!=null&&slot.seats!==rows.length)throw Error('신청 인원이 바뀌었어요. 다시 확인해 주세요.');
 if(requests.some((snap,i)=>{const r=snap.data();return !r?.flexible||(r.status!=='requested'&&!(r.status==='confirmed'&&rows[i].id===slot.extraId&&extra(current,slot)))||r.mentorUid!==uid||r.menteeUid!==rows[i].menteeUid||r.slotId!==m.slotId}))throw Error('신청이 변경됐어요. 다시 확인해 주세요.');
 tx.set(ref,{kind:'group',mentorUid:uid,bookId:uid,participants:[uid,...rows.map(r=>r.menteeUid)],sources:rows.map(r=>r.id),slotId:m.slotId,slotLabel:groupLabel(m),meetingDate:m.meetingDate,topic:'소그룹 멘토링',question:'',status:'confirmed',createdAt:serverTimestamp()});
 refs.forEach(r=>tx.update(r,{status:'grouped',groupId:ref.id,updatedAt:serverTimestamp()}));
 tx.update(book,{busyFrom:m.meetingDate,busyUntil:m.meetingDate,busyMeetingId:ref.id});
 });
 toast('소그룹 멘토링 '+rows.length+'명이 확정됐어요.');return true;
 }
 document.addEventListener('click',e=>{
 const el=e.target.closest('[data-auto-end]');if(!el)return;
 safe(async()=>{const id=el.dataset.autoEnd,uid=cloud.user.uid;
 await runTransaction(db,async tx=>{const ref=doc(db,'meetings',id),book=doc(db,'books',uid);
 const [m,b]=await Promise.all([tx.get(ref),tx.get(book)]);
 if(!m.data()?.sources||m.data().mentorUid!==uid||m.data().status!=='confirmed')throw Error('이미 종료된 예약이에요.');
 tx.update(ref,{status:el.dataset.result,updatedAt:serverTimestamp()});
 if(b.data()?.busyMeetingId===id)tx.update(book,{busyFrom:'',busyUntil:'',busyMeetingId:''});
 });await videoMeeting.stop(id);toast('소그룹 예약을 종료했어요.');});
 });
 return {accept,acceptLabel,groupFor};
}
