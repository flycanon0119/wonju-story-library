export function createMentorSlot(start,duration,now=Date.now()){
 const time=new Date(start+'+09:00').getTime();duration=Number(duration);
 if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(start)||!Number.isFinite(time)||time<=now)throw Error('미래의 날짜와 시간을 선택해 주세요.');
 if(![20,30,45,60].includes(duration))throw Error('멘토링은 최대 60분까지 등록할 수 있어요.');
 const date=new Date(time),end=new Date(time+duration*60000),fmt={timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false};
 return {id:String(time),start:date.toISOString(),startsAt:time,date:start.slice(0,10),duration,label:date.toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',weekday:'short'})+' '+date.toLocaleTimeString('ko-KR',fmt)+'–'+end.toLocaleTimeString('ko-KR',fmt)+' · '+duration+'분',status:'open'};
}

export function installMentorSchedule({cloud,liveBook,loggedIn,safe,db,doc,collection,getDocs,getDoc,setDoc,updateDoc,fsQuery,where,serverTimestamp}){
 const ref=(uid,id)=>doc(db,'books',uid,'mentoringSlots',id);
 const blocked=(b,s)=>b.busyUntil&&b.busyFrom<=s.date&&b.busyUntil>=s.date;
 async function list(b){
  const rows=await getDocs(fsQuery(collection(db,'books',b.id,'mentoringSlots'),where('status','==','open')));
  const slots=new Map((b.slots||[]).map(s=>[s.id,{...s,legacy:true}]));
  rows.docs.forEach(d=>slots.set(d.id,{...d.data(),id:d.id}));
  return [...slots.values()].filter(s=>Number(s.startsAt||Date.parse(s.start))>Date.now()).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
 }
 const originalPanel=availabilityPanel;
 availabilityPanel=b=>!b.ownerUid?originalPanel(b):`<section class="availability-panel mentor-time-panel"><h3>멘토링 가능한 시간</h3><p>날짜와 시간을 고른 뒤 신청하세요. 멘토가 수락하면 예약이 확정돼요.</p><small>한국 시간 기준 · 앱 안에서 화상 멘토링 · 최대 60분</small><div data-slot-list="${esc(b.id)}" role="status">시간표를 불러오는 중…</div>${cloud.user?.uid===b.id?'<button class="btn" data-schedule="manage">멘토링 시간 관리</button>':''}</section>`;
 const oldRead=readBook;
 readBook=id=>{oldRead(id);const b=liveBook(id),host=document.querySelector('[data-slot-list]');if(b&&host)load(b,host)};
 async function load(b,host){try{
  const slots=await list(b);if(!host.isConnected)return;
  host.innerHTML=slots.length?slots.map(s=>`<button type="button" class="mentor-slot-choice" data-schedule="choose" data-mentor="${esc(b.id)}" data-slot="${esc(s.id)}" ${blocked(b,s)?'disabled':''}><strong>${esc(s.label)}</strong><span>${blocked(b,s)?'대여중 · 신청 불가':'이 시간으로 신청'}</span></button>`).join(''):'<p>아직 등록된 가능 시간이 없어요. 멘토가 시간을 등록하면 여기에서 신청할 수 있어요.</p>';
 }catch{if(host.isConnected)host.innerHTML='<p>시간표를 불러오지 못했어요.</p><button class="btn" data-schedule="reload">다시 불러오기</button>';}}
 async function manage(){
  if(!loggedIn())return;const uid=cloud.user.uid,b=liveBook(uid);if(!b){toast('책이 승인된 멘토만 시간을 등록할 수 있어요.');return;}
  openModal('멘토링 시간 관리',`<div class="modal-body"><p>멘티에게 공개할 날짜와 시간을 등록하세요. 여러 날짜를 추가할 수 있어요.</p><p class="private-note">현재 1:1 멘토링은 하루 한 건 확정 방식이에요. 같은 날의 다른 시간도 한 건이 확정되면 대여중으로 표시돼요. 소그룹 모집은 별도로 관리해요.</p><form id="mentor-slot-form"><label class="field"><span>날짜·시작 시간 (한국 시간)</span><input type="datetime-local" name="start" required></label><label class="field"><span>진행 시간</span><select name="duration"><option value="60">60분</option><option value="45">45분</option><option value="30">30분</option><option value="20">20분</option></select></label><p class="form-error" id="mentor-slot-error" role="alert"></p><button class="btn primary" type="submit">가능 시간 추가</button></form><h3>등록한 시간</h3><div id="mentor-slot-managed">불러오는 중…</div><p class="private-note">시간을 마감해도 이미 확정된 예약은 취소되지 않아요. 예약 변경·취소는 ‘나의 멘토링’에서 진행해 주세요.</p></div>`);
  const host=document.querySelector('#mentor-slot-managed');try{const slots=await list(b);if(!host.isConnected||cloud.user?.uid!==uid)return;host.innerHTML=slots.map(s=>`<article class="mentor-slot-managed"><strong>${esc(s.label)}</strong>${s.legacy?'<small>기존 운영자 등록 일정</small>':`<button class="btn" data-schedule="close" data-slot="${esc(s.id)}">신청 마감</button>`}</article>`).join('')||'<p>등록된 시간이 없어요. 위에서 첫 시간을 추가해 주세요.</p>';}catch{if(host.isConnected)host.textContent='시간표를 불러오지 못했어요. 닫고 다시 열어주세요.';}
 }
 document.addEventListener('submit',e=>{if(e.target.id!=='mentor-slot-form')return;e.preventDefault();const form=e.target,button=form.querySelector('[type="submit"]');button.disabled=true;safe(async()=>{
  if(!loggedIn())return;const uid=cloud.user.uid,b=liveBook(uid);if(!b)throw Error('승인된 멘토만 등록할 수 있어요.');
  const data=new FormData(form),slot=createMentorSlot(String(data.get('start')),data.get('duration'));
  if(blocked(b,slot))throw Error('대여중인 날짜예요. 다른 날짜를 선택해 주세요.');
  const slots=await list(b);if(slots.some(s=>Date.parse(s.start)<slot.startsAt+slot.duration*60000&&Date.parse(s.start)+s.duration*60000>slot.startsAt))throw Error('이미 등록한 시간과 겹쳐요. 다른 시간을 선택해 주세요.');
  if((await getDoc(ref(uid,slot.id))).exists())throw Error('이미 등록했던 시간이에요. 다른 시간을 선택해 주세요.');
  if(cloud.user?.uid!==uid)throw Error('다시 로그인해 주세요.');
  await setDoc(ref(uid,slot.id),slot);toast('멘토링 가능 시간을 등록했어요.');await manage();
 },'#mentor-slot-error').finally(()=>{if(button.isConnected)button.disabled=false;});});
 document.addEventListener('click',e=>{const el=e.target.closest('[data-schedule]');if(!el)return;
  if(el.dataset.schedule==='manage')manage();
  if(el.dataset.schedule==='choose')requestBook(el.dataset.mentor,el.dataset.slot);
  if(el.dataset.schedule==='reload'){const host=el.closest('[data-slot-list]'),b=liveBook(host.dataset.slotList);if(b)load(b,host);}
  if(el.dataset.schedule==='close'){el.disabled=true;safe(async()=>{if(!loggedIn())return;await updateDoc(ref(cloud.user.uid,el.dataset.slot),{status:'closed'});toast('새 신청을 마감했어요.');await manage();}).finally(()=>{if(el.isConnected)el.disabled=false;});}
 });
 const oldMeetings=meetings;meetings=()=>`${liveBook(cloud.user?.uid)?'<section class="panel"><h2>멘토링 시간표</h2><p>멘티가 신청할 수 있는 날짜와 시간을 관리해요.</p><button class="btn primary" data-schedule="manage">멘토링 시간 관리</button></section>':''}${oldMeetings()}`;
 return {list};
}
