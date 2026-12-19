export function roomView(dialog,panel,session,active){
 const stage=panel.querySelector('.video-stage'), status=panel.querySelector('.video-status');
 const tools=document.createElement('div');
 tools.className='room-tools';tools.hidden=true;
 tools.innerHTML='<button type="button" data-screen hidden>화면 공유</button><button type="button" data-expand aria-pressed="false">⛶ 전체화면</button>';

 panel.querySelector('.video-countdown').after(tools);
 const share=tools.querySelector('[data-screen]'),expand=tools.querySelector('[data-expand]');
 const deck=document.createElement('div');deck.className='room-shares';stage.before(deck);
 let native=false,closed=false;
 function size(on){
  dialog.classList.toggle('room-large',on);
  expand.setAttribute('aria-pressed',String(on));
  expand.textContent=on?'전체화면 종료':'⛶ 전체화면';
  dialog.scrollTop=0;
 }
 function changed(){
  if(native&&!document.fullscreenElement){native=false;size(false)}
 }
 function exit(){
  size(false);
  if(native&&document.fullscreenElement)void document.exitFullscreen().catch(()=>{});
  native=false;
 }
 function cancel(e){if(dialog.classList.contains('room-large')){e.preventDefault();exit()}}
 dialog.addEventListener('cancel',cancel);
 document.addEventListener('fullscreenchange',changed);
 expand.onclick=async()=>{
  if(dialog.classList.contains('room-large'))return exit();
  size(true);
  if(document.fullscreenEnabled&&!document.fullscreenElement){
   try{await document.documentElement.requestFullscreen();native=true;if(closed||!dialog.classList.contains('room-large'))exit()}catch{/* Keep the in-app expanded view. */}
  }
 };
 function sync(){
  const on=!!session.room?.localParticipant?.isScreenShareEnabled||!!deck.querySelector('[data-own]');
  share.textContent=on?'공유 중지':'화면 공유';share.setAttribute('aria-pressed',String(on));
  share.hidden=!on&&(!navigator.mediaDevices?.getDisplayMedia||!!deck.childElementCount);
  panel.classList.toggle('presenting',!!deck.childElementCount);
 }
 share.onclick=async()=>{
  const local=session.room.localParticipant;
  const on=share.getAttribute('aria-pressed')!=='true';
  share.disabled=true;
  try{
   await local.setScreenShareEnabled(on,{audio:false});
   if(!active()||session.room.localParticipant!==local){
    if(on)await local.setScreenShareEnabled(false);
    return;
   }
   status.textContent=on?'화면을 공유하고 있어요.':'화면 공유를 종료했어요.';
  }catch(err){
   if(active())status.textContent=err.name==='NotAllowedError'||err.name==='AbortError'?'화면 공유를 시작하지 않았어요.':'공유 상태를 확인해 주세요. 브라우저의 공유 중지 버튼으로도 종료할 수 있어요.';
  }finally{share.disabled=false;if(!closed)sync()}
 };
 function speakers(list){
  if(closed)return;
  const ids=new Set(list.map(p=>p.identity));
  for(const tile of stage.querySelectorAll('.video-tile')){
   const id=tile.dataset.identity??session.room?.localParticipant?.identity;
   tile.classList.toggle('speaking',!!id&&ids.has(id));
  }
 }
 function add(element,participant){
  const box=document.createElement('section'),caption=document.createElement('span');
  if(participant)box.dataset.identity=participant.identity;else box.dataset.own='';
  caption.textContent=(participant?.name||(participant?'참여자':'내 화면'))+' · 공유 중';
  box.append(caption,element);deck.append(box);sync();
 }
 function remove(element){
  if(!deck.contains(element))return;
  element.parentElement.remove();sync();queueMicrotask(()=>{if(!closed)sync()});
 }
 function connected(on){
  tools.hidden=!on;
  if(!on){exit();deck.replaceChildren();speakers([])}
  sync();
 }
 return {speakers,add,remove,connected,dispose(){
  closed=true;exit();dialog.removeEventListener('cancel',cancel);document.removeEventListener('fullscreenchange',changed);
 }};
}
