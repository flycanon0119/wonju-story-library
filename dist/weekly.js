const week=604800000, epoch=313200000; // Monday midnight in Korea
export const cutoff=Date.parse('2026-12-21T00:00:00+09:00');
export function weekOf(ms){
 return Math.floor((ms-epoch)/week)*week+epoch;
}
export function period(s,now=Date.now()){
 const end=weekOf(+s.startsAt),start=end-week;
 if(s.extraId)return now<s.startsAt?'open':'closed';
 return now<start?'early':now>=end?'closed':'open';
}
export function canFinalize(m,now=Date.now()){
 const ms=Number(m.slotId);
 return ms<cutoff||now>=weekOf(ms);
}
export function extra(b,s){
 return !!s.extraId&&b.busyMeetingId===s.extraId;
}
export function optionState(b,s,meetings,uid,now=Date.now()){
 const count=s.seats||0, tag=count+'/4명';
 const mine=meetings.some(m=>m.mentorUid===b.id&&m.menteeUid===uid&&m.slotId===s.id&&['requested','confirmed','grouped'].includes(m.status));
 const busy=b.busyUntil&&b.busyFrom<=s.date&&b.busyUntil>=s.date&&!extra(b,s);
 const phase=period(s,now);
 const date=ms=>new Date(ms+32400000).toISOString().slice(5,10).replace('-','/');
 const end=weekOf(+s.startsAt);
 if(mine)return {text:'신청 완료 · '+tag};
 if(busy)return {text:'대여중'};
 if(count>=4)return {text:'모집 완료 · '+tag};
 if(phase==='early')return {text:date(end-week)+'~'+date(end-86400000)+' 신청'};
 if(phase==='closed')return {text:'모집 마감 · '+tag};
 return {open:true,text:(s.extraId?'추가 모집':'신청하기')+' · '+tag};
}
export function slotTitle(s){
 return s.date.replaceAll('-','.')+' '+new Date(+s.startsAt).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Seoul'})+' 시작';
}
export function weeklyStore({db,doc,collection,runTransaction,serverTimestamp}){
 const slotRef=m=>doc(db,'books',m.mentorUid,'mentoringSlots',m.slotId);
 const entry=m=>doc(slotRef(m),'entries',m.menteeUid);
 async function apply(m){
  const ref=doc(collection(db,'meetings'));
  await runTransaction(db,async tx=>{
   const [slot,book,member]=await Promise.all([tx.get(slotRef(m)),tx.get(doc(db,'books',m.mentorUid)),tx.get(entry(m))]);
   const s=slot.data(),b=book.data();
   if(member.data()?.active)throw Error('이미 신청한 시간이에요.');
   if(!s||s.status!=='open'||!b?.approved||!optionState(b,s,[],m.menteeUid).open)throw Error('신청 기간이나 정원을 확인해 주세요.');
   tx.set(ref,{...m,weekly:true,createdAt:serverTimestamp()});
   tx.set(entry(m),{active:true,meetingId:ref.id});
   tx.update(slotRef(m),{seats:(s.seats||0)+1,changeId:ref.id});
  });
 }
 async function release(tx,m,id){
  if(!m.weekly)return;
  const slot=(await tx.get(slotRef(m))).data();
  if(!slot?.seats)throw Error('신청 인원을 다시 확인해 주세요.');
  tx.update(entry(m),{active:false,meetingId:id});
  tx.update(slotRef(m),{seats:slot.seats-1,changeId:id});
 }
 return {apply,release};
}
