export function duration(m){
 return Number(m.slotLabel?.match(/ · (20|30|40|45|60)분$/)?.[1])||(m.kind==='group'?60:40);
}
export function agendaRows(n,budget){
 const count=Math.max(1,Math.min(n,7));
 const each=Math.floor((budget-10)/(count+1));
 return [{title:'자기소개와 인사',minutes:5},...Array.from({length:count},(_,i)=>({title:n?'신청 질문 '+(i+1):'멘토의 경험 이야기',minutes:each})),
  {title:'자유 질문',minutes:budget-10-count*each},{title:'마무리와 소감',minutes:5}];
}
export function ended(m,now=Date.now()){
 const start=Number(m?.slotId);
 return m?.status==='completed'||(m?.status==='confirmed'&&Number.isSafeInteger(start)&&start>0&&now>=start+duration(m)*60000);
}
export function forReader(m,uid){
 return !!uid && ended(m) && (m.menteeUid===uid || (m.kind==='group'&&m.mentorUid!==uid&&m.participants?.includes(uid)));
}
export function publicRows(rows,limit,clean){
 const items=rows.map(r=>({title:clean(r.title,60),minutes:Number(r.minutes)}));
 if(items.length<2||items.length>10||items.some(i=>!i.title||!Number.isInteger(i.minutes)||i.minutes<1))throw Error('제목과 예상 시간(1분 이상)을 입력해 주세요.');
 if(items.reduce((s,r)=>s+r.minutes,0)>limit)throw Error('전체 예상 시간을 '+limit+'분 이내로 맞춰 주세요.');
 return items;
}
function sameVersion(a,b){
 if(!a||!b)return a===b;
 return a.current===b.current && (a.updatedAt?.isEqual?.(b.updatedAt) ?? a.updatedAt===b.updatedAt);
}
const num=i=>String(i+1).padStart(2,'0');
export function installAgenda({cloud,db,doc,getDoc,onSnapshot,runTransaction,serverTimestamp,esc,openModal,closeModal,cleanText}){
 const ref=id=>doc(db,'agendas',id);
 const outline=(items,current,canPick)=>items.map((it,i)=>`<button type="button" class="ag-line ${i===current?'is-now':''}" data-go="${i}" ${canPick?'':'disabled'}><b>${num(i)}</b><span>${esc(it.title)}</span><small>${it.minutes}분</small></button>`).join('');
 function actions(m){
  const uid=cloud.user?.uid;
  if(m.status==='confirmed'&&m.mentorUid===uid)return `<button class="btn ag-launch" data-ag-edit="${esc(m.id)}">목차 구성하기</button>`;
  if(!forReader(m,uid))return '';
  return `<div class="ag-invite"><strong>오늘의 이야기를 남겨볼까요?</strong><span>원할 때만 책갈피나 마인드맵에 기록해 보세요.</span><div><button class="btn" data-action="cloud-review" data-id="${esc(m.id)}">${cloud.notes.some(n=>n.id===m.id)?'책갈피 보기':'책갈피 남기기'}</button><button class="btn" data-action="personal-map">마인드맵 열기</button></div></div>`;
 }
 async function questions(m){
  if(!m.sources&&m.kind!=='group')return [m];
  if(m.sources)return Promise.all(m.sources.map(async id=>{
   const row=cloud.meetings.find(v=>v.id===id)||(await getDoc(doc(db,'meetings',id))).data();
   if(row?.mentorUid!==m.mentorUid||row.groupId!==m.id)throw Error('질문 연결을 확인할 수 없어요.');
   return row;
  }));
  return Promise.all(m.participants.filter(uid=>uid!==m.mentorUid).map(async uid=>
   (await getDoc(doc(db,'groupSessions',m.id,'requests',uid))).data()||{}));
 }
 async function editor(m){
  const uid=cloud.user?.uid;
  if(!m||uid!==m.mentorUid||m.status!=='confirmed'||!cloud.user?.emailVerified)return;
  openModal('멘토링 목차', '<div class="modal-body agenda-editor">신청 질문을 모으고 있어요…</div>',true);
  const root=document.querySelector('#dialog .agenda-editor');
  const active=()=>root?.isConnected&&document.querySelector('#dialog').open&&cloud.user?.uid===uid;
  const limit=duration(m);
  let initial,qs;
  try{
   [initial,qs]=await Promise.all([getDoc(ref(m.id)).then(v=>v.data()),questions(m)]);
  }catch{if(active())root.textContent='목차를 불러오지 못했어요. 다시 열어주세요. 목차 없이도 화상방에 입장할 수 있어요.';return}
  if(!active())return;
  const rows=initial?.items?.map(r=>({...r}))||agendaRows(qs.length,limit);
  const selected=rows[initial?.current??0];
  root.innerHTML=`<details class="ag-private" open><summary>신청 질문 ${qs.length}건 <small>멘토만 보기</small></summary>
    ${qs.map((q,i)=>`<p><b>Q${i+1}</b><span>${esc(q.question||q.topic||'작성한 질문이 없어요.')}</span></p>`).join('')||'<p>아직 신청 질문이 없어요.</p>'}
    </details><div class="ag-heading"><strong>함께 볼 목차</strong><b></b></div><p class="ag-help">이름과 개인 사정은 빼고 주제만 적어주세요. ≡를 끌어 순서를 바꿀 수 있어요.</p>
    <div class="ag-rows"></div><button type="button" class="ag-add">＋ 항목 추가</button>
    <div class="ag-save"><p role="alert"></p><button type="button" class="btn primary full">목차 저장하고 참여자에게 공유</button></div>`;
  const list=root.querySelector('.ag-rows'),add=root.querySelector('.ag-add'),save=root.querySelector('.ag-save button'),msg=root.querySelector('[role=alert]');
  function total(){
   const t=rows.reduce((s,r)=>s+(Number(r.minutes)||0),0);
   const label=root.querySelector('.ag-heading b');
   label.textContent=t+' / '+limit+'분'; label.classList.toggle('over',t>limit);
  }
  function draw(){
   list.innerHTML=rows.map((r,i)=>`<div class="ag-row" data-row="${i}">
   <button type="button" class="ag-handle" aria-label="${i+1}번 순서 변경" title="끌어서 이동하거나 눌러서 편집">≡</button><b>${num(i)}</b>
   <input aria-label="${i+1}번 공개 제목" maxlength="60" placeholder="주제 입력" value="${esc(r.title)}">
   <label><input aria-label="${i+1}번 예상 시간" type="number" min="1" max="${limit}" value="${Number(r.minutes)||''}">분</label>
   <button type="button" class="ag-more" aria-label="${i+1}번 항목 편집">•••</button>
   <div class="ag-options" hidden><button data-op="up" ${i===0?'disabled':''}>위로</button><button data-op="down" ${i===rows.length-1?'disabled':''}>아래로</button><button data-op="merge" ${i===0||rows.length<=2?'disabled':''}>위와 합치기</button><button data-op="delete" ${rows.length<=2?'disabled':''}>삭제</button></div></div>`).join('');
   add.disabled=rows.length>=10;total();
  }
  draw();
  list.oninput=e=>{
   const i=+e.target.closest('[data-row]').dataset.row;
   rows[i][e.target.type==='number'?'minutes':'title']=e.target.value;
   msg.textContent='';total();
  };
  function move(i,j){if(i!==j){rows.splice(j,0,rows.splice(i,1)[0]);draw()}}
  list.onclick=e=>{
   const el=e.target.closest('button');if(!el||el.disabled)return;
   const row=el.closest('[data-row]'),i=+row.dataset.row;
   switch(el.dataset.op){
    case 'up':return move(i,i-1);
    case 'down':return move(i,i+1);
    case 'merge':{
     const title=rows[i-1].title+' · '+rows[i].title;
     if(title.length>60){msg.textContent='두 제목을 합쳐 60자 이내로 줄여주세요.';return}
     rows[i-1]={title,minutes:+rows[i-1].minutes + +rows[i].minutes};rows.splice(i,1);draw();return;
    }
    case 'delete':rows.splice(i,1);draw();return;
    default:{const options=row.querySelector('.ag-options');options.hidden=!options.hidden}
   }
  };
  list.onpointerdown=e=>{
   const grip=e.target.closest('.ag-handle');if(!grip||e.button!==0)return;
   const row=grip.closest('[data-row]'),i=+row.dataset.row;
   let j=i;
   grip.setPointerCapture(e.pointerId);
   grip.onpointermove=ev=>{
    const target=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('[data-row]');
    if(!list.contains(target))return;
    list.querySelector('.target')?.classList.remove('target');
    j=+target.dataset.row;if(i!==j)target.classList.add('target');
   };
   grip.onpointerup=grip.onpointercancel=ev=>{
    grip.onpointermove=null;list.querySelector('.target')?.classList.remove('target');
    if(ev.type==='pointerup')move(i,j);
   };
  };
  add.onclick=()=>{
   if(rows.length>=10)return;
   const idx=rows.length-1;
   rows.splice(idx,0,{title:'',minutes:Math.min(5,Math.max(1,limit-rows.reduce((a,r)=>a+Number(r.minutes),0)))});
   draw();list.children[idx].querySelector('input').focus();
  };
  save.onclick=async()=>{
   if(!active())return;
   msg.textContent='';save.disabled=true;
   try{
    const items=publicRows(rows,limit,cleanText),current=Math.max(0,rows.indexOf(selected));
    if(items.some(it=>qs.some(q=>q.question?.trim()&&q.question.trim()===it.title)))throw Error('질문 원문은 공개하지 말고 짧은 주제로 바꿔주세요.');
    root.inert=true;
    await runTransaction(db,async tx=>{
     const prev=(await tx.get(ref(m.id))).data();
     if(!active()||!sameVersion(prev,initial))throw Error('목차가 변경됐어요. 다시 열어주세요.');
     tx.set(ref(m.id),{items,current,updatedAt:serverTimestamp()});
    });
    if(active()){closeModal();toast('참여자에게 목차를 공유했어요.')}
   }catch(err){msg.textContent=err.code?'저장하지 못했어요. 연결과 예약 상태를 확인해 주세요.':err.message}
   finally{root.inert=false;save.disabled=false}
  };
 }
 document.addEventListener('click',e=>{
  const el=e.target.closest('[data-ag-edit]');if(el)void editor(cloud.meetings.find(m=>m.id===el.dataset.agEdit));
 });
 function mount(m,panel){
  const uid=cloud.user.uid,mentor=m.mentorUid===uid;
  const box=document.createElement('section');box.className='ag-live';box.hidden=true;
  panel.querySelector('.video-stage').before(box);
  let agenda,expanded=false,busy=false;
  const valid=()=>box.isConnected&&uid===cloud.user?.uid;
  function draw(){
   if(!valid())return;
   box.hidden=!agenda?.items?.length;if(box.hidden)return;
   const {items,current:i}=agenda,it=items[i];
   box.innerHTML=`<div class="ag-bar"><b>목차 ${num(i)} / ${items.length}</b><button type="button" data-list aria-expanded="${expanded}">${expanded?'접기 ⌃':'전체 목차 ⌄'}</button></div>
    <div class="ag-now">${mentor?`<button data-go="${i-1}" aria-label="이전 항목" ${i===0?'disabled':''}>‹</button>`:''}
    <strong aria-live="polite">${esc(it.title)} <small>${it.minutes}분</small></strong>
    ${mentor?`<button data-go="${i+1}" aria-label="다음 항목" ${i===items.length-1?'disabled':''}>›</button>`:''}</div>
    <div class="ag-progress">${items.map((_,j)=>'<i class="'+(j<=i?'done':'')+'"></i>').join('')}</div>
    ${expanded?'<div class="ag-outline">'+outline(items,i,mentor)+'</div>':''}<div class="ag-error" role="alert"></div>`;
  }
  box.onclick=async e=>{
   const el=e.target.closest('button');if(!el||!agenda||busy||!valid())return;
   if(el.hasAttribute('data-list')){expanded=!expanded;draw();return}
   const index=Number(el.dataset.go);
   if(!mentor||!agenda.items[index]||index===agenda.current)return;
   busy=true;const before=agenda;
   try{
    await runTransaction(db,async tx=>{
     const snap=(await tx.get(ref(m.id))).data();
     if(!valid()||!snap||!sameVersion(snap,before))throw Error();
     tx.update(ref(m.id),{current:index,updatedAt:serverTimestamp()});
    });
   }catch{const error=box.querySelector('.ag-error');if(error)error.textContent='순서를 변경하지 못했어요. 다시 시도해 주세요.'}
   finally{busy=false}
  };
  return onSnapshot(ref(m.id),snap=>{agenda=snap.data();draw()},()=>{box.hidden=true});
 }
 async function recap(id){
  const target=document.querySelector('[data-ag-recap]'),uid=cloud.user?.uid;
  if(!target)return;
  try{
   const a=(await getDoc(ref(id))).data();
   if(target.isConnected&&uid===cloud.user?.uid&&a?.items?.length)target.innerHTML='<details><summary>함께 나눈 목차 보기</summary>'+outline(a.items,-1,false)+'</details>';
  }catch{/* Personal notes can be used without a shared agenda. */}
 }
 const seen=new Set();
 function invite(m,live=false){
  const uid=cloud.user?.uid;
  if(!forReader(m,uid)||document.querySelector('#dialog')?.open)return;
  const key='wrapup:'+uid+':'+m.id;
  if(!live){
   if(seen.has(key)||cloud.notes.some(n=>n.id===m.id))return;
   try{if(localStorage.getItem(key))return}catch{}
  }
  seen.add(key);
  try{localStorage.setItem(key,'1')}catch{}
  openModal('멘토링이 끝났어요',`<section class="modal-body ag-finish">
   <h3>오늘의 이야기를 남겨볼까요?</h3>
   <button type="button" data-action="cloud-review" data-id="${esc(m.id)}"><strong>${cloud.notes.some(n=>n.id===m.id)?'책갈피 보기':'책갈피 남기기'} →</strong><span>배운 점과 다음에 해볼 일을 나만의 기록으로 남겨요.</span></button>
   <button type="button" data-action="personal-map"><strong>마인드맵 열기 →</strong><span>새로 생긴 관심사를 가지로 연결해 보세요.</span></button>
   <p>두 가지 모두 선택이에요. 나의 멘토링에서 다시 볼 수 있어요.</p>
   <button type="button" class="btn full" data-action="close">다음에 할게요</button>
  </section>`);
 }
 function recent(){
  const now=Date.now();
  const m=cloud.meetings.filter(x=>forReader(x,cloud.user?.uid)&&Number(x.slotId)<=now&&now-Number(x.slotId)<86400000).sort((a,b)=>Number(b.slotId)-Number(a.slotId))[0];
  if(m)invite(m);
 }
 return {actions,mount,recap,invite,recent};
}
