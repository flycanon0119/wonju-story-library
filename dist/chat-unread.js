// Messages pre-dating the rollout have no read history.
const rollout = new Date('2026-12-16T15:39:00Z');
function later(a,b) {
  return a.seconds>b.seconds || (a.seconds===b.seconds && a.nanoseconds>b.nanoseconds);
}
// Older messages may have been read privately before shared receipts existed.
const receiptStart=Date.parse('2026-12-16T15:49:00Z')/1000;
export function messageUnread(at,through){
  return through!==undefined && !!at && at.seconds>=receiptStart && (!through || later(at,through));
}
export function installUnread({cloud,db,doc,collection,fsQuery,where,onSnapshot,runTransaction,blocked}) {
  let session;
  function badge(host,n) {
    let el=host.querySelector('.chat-unread');
    if (!n) { el?.remove(); return; }
    if (!el) {
      el=document.createElement('b');
      el.className='chat-unread';
      el.setAttribute('role','status');
      host.append(el);
    }
    const label='읽지 않은 메시지 '+n+'개';
    if(el.getAttribute('aria-label')!==label){
      el.setAttribute('aria-label',label);
      el.textContent=String(n);
    }
  }
  function paint(){
    let total=0;
    const counts=new Map();
    if(session && session.uid===cloud.user?.uid) {
      for(const [id,room] of session.rooms){
        const n=room.incoming.filter(at=>!room.read || later(at,room.read)).length;
        counts.set(id,n);
        total+=n;
      }
    }
    document.querySelectorAll('.bottom-nav a[href="#community"],.sidebar .nav-link[href="#community"],[data-action="community-tab"][data-value="chats"]').forEach(el=>badge(el,total));
    document.querySelectorAll('chat-inbox .chat-entry').forEach(el=>badge(el,counts.get(el.dataset.id)||0));
  }
  function sync(){
    const s=session;
    if(!s || s.uid!==cloud.user?.uid || !s.marks){paint();return}
    const ids=new Set(cloud.threads.filter(t=>t.participants.includes(s.uid) &&
      !t.participants.some(u=>u!==s.uid && blocked(u))).map(t=>t.id));
    for(const [id,room] of s.rooms){
      if(!ids.has(id)){room.stop();s.rooms.delete(id)}
    }
    for(const id of ids){
      const candidate=s.marks[id];
      const mark=candidate?.seconds>=rollout.getTime()/1000 && Number.isInteger(candidate.nanoseconds) ? candidate : null;
      let room=s.rooms.get(id);
      if(room && (!mark || (room.cursor && !later(mark,room.cursor))))continue;
      room?.stop();
      // A separate listener per accessible room avoids polling or fetching older history.
      room={cursor:mark,read:mark,incoming:[],stop:()=>{}};
      s.rooms.set(id,room);
      const q=fsQuery(collection(db,'threads',id,'messages'),where('createdAt','>',mark||rollout));
      room.stop=onSnapshot(q,snap=>{
        if(session!==s || s.rooms.get(id)!==room)return;
        room.incoming=[];
        for(const d of snap.docs){
          const m=d.data();
          if(m.uid!==s.uid && m.createdAt)room.incoming.push(m.createdAt);
        }
        paint();
      },()=>{if(session===s){room.incoming=[];paint()}});
      if(s.pending.has(id)){
        const {at,messageId}=s.pending.get(id);
        s.pending.delete(id);
        void seen(id,s.uid,at,messageId);
      }
    }
    paint();
  }
  function start(uid){
    if(session){session.stop();for(const room of session.rooms.values())room.stop()}
    session=null;
    paint();
    if(!uid)return;
    // Independent owner-only document. The private schema requires two lists and a map.
    const ref=doc(db,'users',uid,'private','chatReads');
    const s=session={uid,ref,rooms:new Map(),pending:new Map(),marks:null,stop:()=>{}};
    s.stop=onSnapshot(ref,snap=>{
      if(session!==s)return;
      s.marks=snap.data()?.draft || {};
      sync();
    },()=>{if(session===s)start(null)});
  }
  async function seen(id,uid,at,messageId){
    const s=session;
    if(!s || s.uid!==uid || cloud.user?.uid!==uid || !at || at.seconds<rollout.getTime()/1000)return;
    const room=s.rooms.get(id);
    if(!room){s.pending.set(id,{at,messageId});return}
    if(room.read && !later(at,room.read))return;
    room.read=at;
    paint();
    try{
      await runTransaction(db,async tx=>{
        const snap=await tx.get(s.ref);
        const current=snap.data()?.draft?.[id];
        if(session!==s || (current && !later(at,current)))return;
        if(messageId && at.seconds>=receiptStart){
          tx.set(doc(db,'threads',id,'receipts',uid),{messageId,through:at});
        }
        tx.set(s.ref,{interests:[],saved:[],draft:{[id]:at}},{merge:true});
      });
    }catch{
      if(s===session && room.read===at){room.read=room.cursor;paint()}
    }
  }
  function watchReceipt(id,peer,notify){
    return onSnapshot(doc(db,'threads',id,'receipts',peer),
      snap=>notify(snap.data()?.through || null),()=>notify(undefined));
  }
  return {start,sync,paint,seen,watchReceipt,messageUnread};
}
