// Only installed in the administrator dashboard. No contacts are cached in browser storage.
export function createReportContext({db,doc,getDoc,esc}) {
 const read=async(...path)=>{const s=await getDoc(doc(db,...path));return s.exists()?s.data():null};
 async function person(uid,fallback='') {
  if(!uid)return {name:fallback||'대상 미지정'};
  const [profile,contact,book]=await Promise.all([read('users',uid),read('safetyContacts',uid),read('books',uid)]);
  return {uid,name:book?.name||profile?.nickname||fallback||'이름 정보 없음',email:contact?.email||'',verified:contact?.emailVerified===true,updatedAt:contact?.updatedAt};
 }
 async function load(r) {
  const reporter=await person(r.uid);let target=null,original='',title='',note='',targetUid=r.targetUid||'';
  if(r.kind==='book'){
   const b=await read('books',r.target);
   if(b){targetUid=r.target;title=b.title;original=[b.quote,...(b.chapters||[]).map(c=>c.join('\n')),b.help].filter(Boolean).join('\n\n');target=await person(targetUid,b.name)}
   else {const sample=typeof getBook==='function'?getBook(r.target):null;if(sample&&!sample.ownerUid){target={name:sample.name+' · 가상 예시',sample:true};title=sample.title;original=(sample.chapters||[]).map(c=>c.join('\n')).join('\n\n');note='가상 사람책입니다. 실제 회원이나 연락처가 없습니다.'}else note='사람책이 삭제되었거나 원문을 찾을 수 없습니다.'}
  } else if(r.kind==='question'||r.kind==='answer'){
   const parts=r.kind==='question'?['questions',r.target]:['questions',r.target.split('/')[0],'answers',r.target.split('/')[1]];
   if(parts.every(Boolean)){const q=await read(...parts);if(q){targetUid=q.uid;target=await person(q.uid,q.author);title=q.title||'신고된 답변';original=q.body||''}else note='원문이 삭제되었거나 존재하지 않습니다.'}
  } else if(r.kind==='meeting'){
   const m=await read('meetings',r.target);if(m){const others=(m.participants||[]).filter(u=>u!==r.uid);if(!targetUid&&others.length===1)targetUid=others[0];title=m.topic||'화상 멘토링';original=[m.slotLabel,m.question].filter(Boolean).join('\n');note='예약 정보입니다. 화상 대화의 녹화·녹취 자료는 아닙니다.';if(!targetUid)note+=' 소그룹 참여자 중 신고 대상이 지정되지 않아 신고자에게 확인이 필요합니다.'}else note='예약 정보를 찾을 수 없습니다.';
  } else if(r.kind==='thread'){title='1:1 대화 신고';note='개인 대화 전체를 자동 열람하지 않습니다. 신고 설명을 확인하고 필요한 내용은 당사자에게 확인해 주세요.'}
  if(!target&&targetUid)target=await person(targetUid);
  return {reporter,target:target||{name:'신고 대상자 확인 필요'},title,original,note};
 }
 const personHTML=(p,label)=>`<section class="report-person"><h3>${label}</h3><strong>${esc(p.name)}</strong>${p.email?`<span class="report-contact-label">가입 이메일 · ${p.verified?'인증 완료':'인증 미확인'}</span><a class="report-email" href="mailto:${esc(encodeURIComponent(p.email))}">${esc(p.email)}</a><small>전화번호: 수집하지 않음</small>`:`<p class="private-note">${p.sample?'실제 회원이 아닌 가상 예시입니다.':'연락처 정보가 없습니다. 미가입·탈퇴 또는 정보 확인이 필요한 상태입니다.'}</p>`}</section>`;
 function html(c){return `<div class="report-people">${personHTML(c.reporter,'신고자')}${personHTML(c.target,'신고 대상자')}</div>${c.title?`<p><b>신고 대상:</b> ${esc(c.title)}</p>`:''}${c.note?`<p class="private-note">${esc(c.note)}</p>`:''}${c.original?`<details class="report-original"><summary>대상 원문·예약 정보 보기</summary><p class="private-note">현재 저장된 내용으로, 신고 당시와 다를 수 있습니다.</p><div class="discussion-body">${esc(c.original)}</div></details>`:''}`}
 return {load,html};
}
