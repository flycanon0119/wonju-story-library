export function installChats({unread,cloud,db,collection,fsQuery,orderBy,limit,onSnapshot,liveBook,esc,reportCloud,send}){
 const day=t=>new Date(t).toLocaleDateString('ko-KR',{year:'numeric',month:'long',day:'numeric'});
 const clock=t=>new Date(t).toLocaleTimeString('ko-KR',{hour:'numeric',minute:'2-digit'});
 const stamp=m=>m.createdAt?.toMillis?.()||Number(m.created)||Date.now();
 function person(t){
  const other=t.participants.find(u=>u!==cloud.user?.uid);
  const name=liveBook(other)?.name||cloud.questions.find(q=>q.uid===other)?.author;
  if(name)return name;
  const code=Array.from(t.id).reduce((n,c)=>(31*n+c.codePointAt(0))>>>0,7);
  return ['새싹','햇살','단풍','하늘','바다','보름달','산책','노을'][code%8]+' 독자 '+String(Math.floor(code/8)%1000).padStart(3,'0')
 }
 function messages(id,count){
  return fsQuery(collection(db,'threads',id,'messages'),orderBy('createdAt','desc'),limit(count))
 }
 customElements.define('chat-inbox',class extends HTMLElement{
  connectedCallback(){
   const uid=cloud.user?.uid;
   const rows=cloud.threads.filter(t=>t.participants.includes(uid)&&!t.participants.some(u=>u!==uid&&state.blocked.includes(u)));
   if(!rows.length){this.innerHTML='<p class="no-results">아직 대화가 없어요. 사람책에서 1:1 대화를 시작해 보세요.</p>';return}
   const sorted=rows.map(t=>{
    const name=person(t),el=document.createElement('button');
    el.type='button';el.className='chat-entry';el.dataset.action='open-chat';el.dataset.id=t.id;
    el.innerHTML=`<span class="chat-initial" aria-hidden="true">${esc([...name][0])}</span><span class="chat-summary"><strong>${esc(name)}</strong><span>대화 불러오는 중…</span></span><time></time>`;
    this.append(el);return {t,el,time:stamp(t)}
   });
   unread.paint();
   this.stops=sorted.map(row=>onSnapshot(messages(row.t.id,1),snap=>{
    if(!this.isConnected||cloud.user?.uid!==uid)return;
    const m=snap.docs[0]?.data();
    row.time=stamp(m||row.t);
    row.el.querySelector('.chat-summary span').textContent=m?.body||'첫 메시지를 보내보세요.';
    row.el.querySelector('time').textContent=day(row.time)===day(Date.now())?clock(row.time):new Date(row.time).toLocaleDateString('ko-KR',{month:'short',day:'numeric'});
    sorted.sort((a,b)=>b.time-a.time).forEach(({el},i)=>{if(this.children[i]!==el)this.insertBefore(el,this.children[i])})
   },()=>{row.el.querySelector('.chat-summary span').textContent='대화를 불러오지 못했어요.'}))
  }
  disconnectedCallback(){this.stops?.forEach(stop=>stop())}
 });
 let release=()=>{};
 const dialog=document.querySelector('#dialog');
 dialog.addEventListener('close',()=>{if(!dialog.open)release()});
 new MutationObserver(()=>{if(!dialog.querySelector('.chat-room'))release()}).observe(dialog,{childList:true});
 function open(t){
  release();
  const uid=cloud.user.uid,name=person(t);
  openModal(name,`<section class="chat-room">
    <div class="chat-safety">연락처·SNS·외부 링크는 공유할 수 없어요.</div>
    <div id="live-messages" role="log" aria-label="대화 기록" tabindex="0"></div>
    <form id="cloud-message-form" data-id="${esc(t.id)}">
    <p id="chat-error" class="form-error" role="alert"></p>
    <div class="chat-compose"><textarea name="body" aria-label="메시지" placeholder="메시지 입력" rows="1" required maxlength="1500"></textarea><button type="submit" class="chat-send" aria-label="보내기">${icon('arrow')}</button></div></form></section>`,true);
  const head=dialog.querySelector('.modal-head');
  head.querySelector('button').remove();
  head.insertAdjacentHTML('afterbegin',`<button class="chat-back" aria-label="대화 목록으로" data-action="open-conversations">${icon('arrow')}</button>`);
  head.insertAdjacentHTML('beforeend','<button class="chat-report">신고</button>');
  head.querySelector('.chat-report').onclick=()=>reportCloud('thread',t.id);
  const log=dialog.querySelector('#live-messages'),form=dialog.querySelector('#cloud-message-form'),box=form.elements.body;
  let stop,cap=60,active=true,first=true,expanded=false;
  const resize=()=>{box.style.height='auto';box.style.height=Math.min(118,box.scrollHeight)+'px'};
  box.addEventListener('input',resize);
  box.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229&&matchMedia('(pointer:fine)').matches){e.preventDefault();form.requestSubmit()}};
  form.sendMessage=async()=>{
   if(form.dataset.pending||!box.value.trim()||uid!==cloud.user?.uid)return;
   const original=box.value;
   form.dataset.pending='true';form.querySelector('#chat-error').textContent='';
   try{
    await send(t.id,original);
    if(box.value===original){form.reset();resize()}
    log.scrollTop=log.scrollHeight;
   }finally{delete form.dataset.pending}
  };
  let latest,frame,through;
  const outgoing=new Map();
  function paintReceipts(){
   if(!active || uid!==cloud.user?.uid || !log.isConnected)return;
   log.querySelectorAll('.chat-unseen').forEach(el=>{
    el.hidden=!unread.messageUnread(outgoing.get(el.dataset.message),through);
   });
  }
  const peer=t.participants.find(u=>u!==uid);
  const stopReceipt=unread.watchReceipt(t.id,peer,value=>{through=value;paintReceipts()});
  function markVisible(){
   cancelAnimationFrame(frame);
   frame=requestAnimationFrame(()=>{
    if(!active || !dialog.open || !log.isConnected || document.hidden || !log.clientHeight ||
       log.scrollHeight-log.scrollTop-log.clientHeight>5 || !latest)return;
    unread.seen(t.id,uid,latest.data().createdAt,latest.id);
   });
  }
  document.addEventListener('visibilitychange',markVisible);
  log.addEventListener('scroll',markVisible,{passive:true});
  function listen(){
   stop?.();
   stop=onSnapshot(messages(t.id,cap),snapshot=>{
    if(!active||uid!==cloud.user?.uid||!dialog.open)return;
    const near=log.scrollHeight-log.scrollTop-log.clientHeight<80,old=log.scrollHeight,top=log.scrollTop;
    const docs=snapshot.docs.slice().reverse();
    let prev='',out=docs.length===cap?'<button type="button" class="older-chat">이전 대화 보기</button>':'';
    outgoing.clear();
    for(const d of docs){
     const m=d.data(),time=stamp(m),date=day(time),mine=m.uid===uid;
     if(date!==prev)out+=`<div class="chat-date">${date}</div>`;
     prev=date;
     if(mine)outgoing.set(d.id,m.createdAt);
     const marker=mine?`<b class="chat-unseen" data-message="${esc(d.id)}" aria-label="상대방이 아직 읽지 않음" hidden>1</b>`:'';
     out+=`<div class="bubble-row ${mine?'mine':'theirs'}"><p aria-label="${esc(mine?'나':name)}">${esc(m.body)}</p><span class="bubble-meta">${marker}<time>${clock(time)}</time></span></div>`;
    }
    log.innerHTML=out||'<div class="chat-date">첫 메시지를 보내보세요.</div>';
    paintReceipts();
    const more=log.querySelector('.older-chat');
    if(more)more.onclick=()=>{expanded=true;cap+=60;listen()};
    log.scrollTop=expanded?top+log.scrollHeight-old:first||near?log.scrollHeight:top;
    latest=snapshot.docs.find(d=>d.data().uid!==uid && d.data().createdAt);
    first=expanded=false;
    markVisible();
   },()=>{if(active)log.textContent='대화를 불러오지 못했어요. 다시 열어주세요.'});
  }
  const viewport=window.visualViewport;
  const fit=()=>{dialog.style.setProperty('--chat-height',(viewport?.height||innerHeight)+'px');dialog.style.setProperty('--chat-top',(viewport?.offsetTop||0)+'px')};
  viewport?.addEventListener('resize',fit);viewport?.addEventListener('scroll',fit);fit();
  release=()=>{active=false;stopReceipt();stop?.();cancelAnimationFrame(frame);document.removeEventListener("visibilitychange",markVisible);log.removeEventListener("scroll",markVisible);viewport?.removeEventListener('resize',fit);viewport?.removeEventListener('scroll',fit);release=()=>{}};
  listen();head.querySelector('.chat-back').focus();
 }
 return {open,release:()=>release(),person}
}
