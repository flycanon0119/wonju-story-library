import {optionState,slotTitle,cutoff,period} from './weekly.js?v=81';
import {durationLabel} from './duration-label.js';
export function createMentorSlot(start,duration,now=Date.now()){
 const time=new Date(start+'+09:00').getTime();duration=Number(duration);
 if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(start)||!Number.isFinite(time)||time<=now)throw Error('미래의 날짜와 시간을 선택해 주세요.');
 if(duration!==40)throw Error('1:1 멘토링은 최대 40분이에요.');
 const date=new Date(time),end=new Date(time+duration*60000),fmt={timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false};
 return {id:String(time),start:date.toISOString(),startsAt:time,date:start.slice(0,10),duration,label:date.toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',weekday:'short'})+' '+date.toLocaleTimeString('ko-KR',fmt)+'–'+end.toLocaleTimeString('ko-KR',fmt)+' · '+duration+'분',status:'open'};
}

export function installMentorSchedule({onSnapshot,cloud,liveBook,loggedIn,safe,db,doc,collection,getDocs,getDoc,writeBatch,setDoc,updateDoc,fsQuery,where,serverTimestamp,requirePhoto}){
 const ref=(uid,id)=>doc(db,'books',uid,'mentoringSlots',id);
 const blocked=(b,s)=>b.busyUntil&&b.busyFrom<=s.date&&b.busyUntil>=s.date;
 const openSlots=b=>fsQuery(collection(db,'books',b.id,'mentoringSlots'),where('status','==','open'));
 async function list(b){return mergeSlots(b,await getDocs(openSlots(b)))}
 function mergeSlots(b,rows){
  const slots=new Map((b.slots||[]).map(s=>[s.id,{...s,legacy:true}]));
  rows.docs.forEach(d=>slots.set(d.id,{...d.data(),id:d.id}));
  return [...slots.values()].filter(s=>Number(s.startsAt||Date.parse(s.start))>Date.now()).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
 }
 const stateFor=(b,s)=>optionState(b,s,cloud.meetings,cloud.user?.uid);
 const originalPanel=availabilityPanel;
 availabilityPanel=b=>!b.ownerUid?originalPanel(b):`<section class="availability-panel mentor-time-panel"><h3>멘토링 가능한 시간</h3><p>${esc((b.mentorProfile?.availability||'').replace(/[,，]?\s*1(?:대|:)1\s*멘토링\s*\d+분/g,'').trim()||'날짜를 선택하면 신청서를 작성할 수 있어요.')}</p><small>월~일에 다음 주 일정 신청 · 1명 최대 40분, 2~4명 최대 60분</small><div data-slot-list="${esc(b.id)}" role="status">시간표를 불러오는 중…</div>${cloud.user?.uid===b.id?'<button class="btn" data-schedule="manage">멘토링 시간 관리</button>':''}</section>`;
 const oldRead=readBook;
 readBook=id=>{oldRead(id);const b=liveBook(id),host=document.querySelector('[data-slot-list]');if(!b||!host)return;
 const panel=host.closest('.mentor-time-panel'),person=document.querySelector('[data-reader-panel="person"]'),meeting=document.querySelector('[data-reader-panel="meeting"]');
 const mine=cloud.user?.uid===id;
 if(mine){
 const actions=document.querySelector('#dialog .reader-actions');
 if(actions)actions.innerHTML='<button class="btn" data-edit-own>책·소개 수정</button><button class="btn primary" data-schedule="manage">시간표 관리</button>';
 panel.querySelector('[data-schedule="manage"]')?.remove();
 const tools=document.querySelector('#dialog .reader-tools');if(tools)tools.hidden=true;
 }
 document.querySelectorAll('[data-reader-tab]').forEach(tab=>tab.addEventListener('click',()=>{
 if(tab.dataset.readerTab==='person')person.querySelector('.mentor-profile-panel')?.after(panel);
 if(tab.dataset.readerTab==='meeting')meeting.prepend(panel);
 }));
 load(b,host)};
 let stopSlots=()=>{};
 function load(b,host){
  stopSlots();
  const dialog=document.getElementById('dialog');
  const observer=new MutationObserver(()=>{if(!host.isConnected)stop()});
  const stop=()=>{observer.disconnect();dialog.removeEventListener('close',stop);unsubscribe()};
  const unsubscribe=onSnapshot(openSlots(b),snap=>{
  if(!host.isConnected)return;
  const slots=mergeSlots(b,snap);
  b=liveBook(b.id)||b;
  if(cloud.user?.uid===b.id){host.innerHTML=slots.map(s=>'<p class="own-time">'+esc(slotTitle(s))+' · '+(s.seats||0)+'/4명'+'</p>').join('')||'<p>시간표 관리에서 가능한 날짜를 추가해 주세요.</p>';return}
  host.innerHTML=slots.length?slots.map(s=>`<button type="button" class="mentor-slot-choice" data-schedule="choose" data-mentor="${esc(b.id)}" data-slot="${esc(s.id)}" ${stateFor(b,s).open?'':'disabled'}><strong>${esc(slotTitle(s))}</strong><span>${esc(stateFor(b,s).text)}</span></button>`).join(''):'<p>아직 등록된 가능 시간이 없어요. 멘토가 시간을 등록하면 여기에서 신청할 수 있어요.</p>';
 },()=>{if(host.isConnected)host.innerHTML='<p>시간표를 불러오지 못했어요.</p><button class="btn" data-schedule="reload">다시 불러오기</button>';});
  stopSlots=stop;
  observer.observe(dialog,{childList:true,subtree:true});
  dialog.addEventListener('close',stop);
 }
 async function manage(editId){
  if(!loggedIn())return;const uid=cloud.user.uid,b=liveBook(uid);if(!b){toast('책이 승인된 멘토만 시간을 등록할 수 있어요.');return;}try{await requirePhoto(uid)}catch(e){openModal('멘토 본인 사진 등록', '<div class="modal-body"><p>'+esc(e.message)+'</p><button class="btn primary" data-edit-own>내 책에서 사진 등록</button></div>');return;}
  openModal('멘토링 시간 관리',`<div class="modal-body"><p>멘티에게 공개할 날짜와 시간을 등록하세요. 여러 날짜를 추가할 수 있어요.</p><p class="private-note">월요일부터 일요일까지 다음 주 일정을 모집합니다. 마감 후 1명은 1:1, 2~4명은 소그룹으로 수락해 주세요. 하루 한 건만 확정할 수 있어요.</p><form id="mentor-slot-form"><label class="field"><span>날짜·시작 시간 (한국 시간)</span><input type="datetime-local" name="start" required></label><label class="field"><span>진행 시간</span><input type="hidden" name="duration" value="40"><strong>1명 최대 40분 · 2~4명 최대 60분</strong></label><p class="form-error" id="mentor-slot-error" role="alert"></p><button class="btn primary" type="submit">가능 시간 추가</button></form><h3>등록한 시간</h3><div id="mentor-slot-managed">불러오는 중…</div><p class="private-note">시간을 마감해도 이미 확정된 예약은 취소되지 않아요. 예약 변경·취소는 ‘나의 멘토링’에서 진행해 주세요.</p></div>`);
  const host=document.querySelector('#mentor-slot-managed');try{const slots=await list(b);if(!host.isConnected||cloud.user?.uid!==uid)return;const editing=slots.find(s=>s.id===editId);
 if(editing){const form=document.querySelector('#mentor-slot-form');form.dataset.edit=editId;form.elements.start.value=new Date(Date.parse(editing.start)+32400000).toISOString().slice(0,16);form.querySelector('[type=submit]').textContent='변경 저장';form.insertAdjacentHTML('beforeend','<button type="button" class="btn" data-schedule="manage">변경 취소</button>');}
 host.innerHTML=slots.map(s=>`<article class="mentor-slot-managed"><strong>${esc(slotTitle(s))} · ${s.seats||0}/4명</strong>${s.legacy?'<small>기존 운영자 등록 일정</small>':`<button class="btn" data-schedule="edit" data-slot="${esc(s.id)}">시간 변경</button><button class="btn" data-schedule="close" data-slot="${esc(s.id)}">신청 마감</button>`}</article>`).join('')||'<p>등록된 시간이 없어요. 위에서 첫 시간을 추가해 주세요.</p>';}catch{if(host.isConnected)host.textContent='시간표를 불러오지 못했어요. 닫고 다시 열어주세요.';}
 }
 document.addEventListener('submit',e=>{if(e.target.id!=='mentor-slot-form')return;e.preventDefault();const form=e.target,button=form.querySelector('[type="submit"]');button.disabled=true;safe(async()=>{
  if(!loggedIn())return;const uid=cloud.user.uid,b=liveBook(uid);if(!b)throw Error('승인된 멘토만 등록할 수 있어요.');
  await requirePhoto(uid);const data=new FormData(form),slot=createMentorSlot(String(data.get('start')),data.get('duration'));
  if(period(slot)==='closed'||slot.startsAt<cutoff)throw Error('다음 주 이후 날짜를 선택해 주세요.');
  if(blocked(b,slot))throw Error('대여중인 날짜예요. 다른 날짜를 선택해 주세요.');
  const slots=await list(b);if(slots.some(s=>s.id!==form.dataset.edit&&Date.parse(s.start)<slot.startsAt+3600000&&Date.parse(s.start)+3600000>slot.startsAt))throw Error('이미 등록한 시간과 겹쳐요. 다른 시간을 선택해 주세요.');
  if((await getDoc(ref(uid,slot.id))).exists())throw Error('이미 등록했던 시간이에요. 다른 시간을 선택해 주세요.');
  if(cloud.user?.uid!==uid)throw Error('다시 로그인해 주세요.');
  if(form.dataset.edit&&cloud.meetings.some(m=>m.mentorUid===uid&&m.slotId===form.dataset.edit&&['requested','confirmed'].includes(m.status)))throw Error('신청 또는 예약이 있어요. 나의 멘토링에서 먼저 처리해 주세요.');
  if(form.dataset.edit){const batch=writeBatch(db);batch.update(ref(uid,form.dataset.edit),{status:'closed'});batch.set(ref(uid,slot.id),slot);await batch.commit();toast('가능 시간을 변경했어요.');}else{await setDoc(ref(uid,slot.id),slot);toast('멘토링 가능 시간을 등록했어요.');}await manage();
 },'#mentor-slot-error').finally(()=>{if(button.isConnected)button.disabled=false;});});
 document.addEventListener('click',e=>{if(e.target.closest('[data-edit-own]')){closeModal();location.hash='studio';return}const el=e.target.closest('[data-schedule]');if(!el)return;
  if(el.dataset.schedule==='manage')manage();
  if(el.dataset.schedule==='edit'||el.dataset.schedule==='close'){
   if(cloud.meetings.some(m=>m.mentorUid===cloud.user?.uid&&m.slotId===el.dataset.slot&&['requested','confirmed'].includes(m.status))){toast('신청 또는 예약이 있는 시간이에요. 나의 멘토링에서 먼저 처리해 주세요.');return}
   if(el.dataset.schedule==='edit'){manage(el.dataset.slot);return}
  }
  if(el.dataset.schedule==='choose')requestBook(el.dataset.mentor,el.dataset.slot);
  if(el.dataset.schedule==='reload'){const host=el.closest('[data-slot-list]'),b=liveBook(host.dataset.slotList);if(b)load(b,host);}
  if(el.dataset.schedule==='close'){el.disabled=true;safe(async()=>{if(!loggedIn())return;await updateDoc(ref(cloud.user.uid,el.dataset.slot),{status:'closed'});toast('새 신청을 마감했어요.');await manage();}).finally(()=>{if(el.isConnected)el.disabled=false;});}
 });
 function availabilityControl(){
  if(!cloud.user || !liveBook(cloud.user.uid))return '';
  return `<button type="button" class="availability-control" data-schedule="manage">
   <svg aria-hidden="true" viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-9 3v5m-2.5-2.5h5"/></svg>
   <span><strong>가능 시간 관리</strong><small>멘티에게 공개할 날짜와 시간 설정</small></span>
   <svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 5 7 7-7 7"/></svg>
  </button>`;
 }
 return {list,availabilityControl,stateFor};
}
