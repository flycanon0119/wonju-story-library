import {installAgenda,forReader,ended} from './agenda.js?v=83';
import {weeklyStore,canFinalize,slotTitle} from './weekly.js?v=81';
import {installUnread} from './chat-unread.js?v=80';
import {installChats} from './chats.js?v=80';
import {durationLabel} from './duration-label.js';
import {installAutoGroup,groupLabel} from './auto-group.js?v=81';
import {installMentorPhoto} from './mentor-photo.js';
import {notifyReport} from './report-notifications.js';
import {installAdminDashboard} from './admin-dashboard.js';
import { installUIMotion } from './ui-motion.js?v=73';
import { installMentorSchedule } from './mentor-schedule.js?v=81';
import { installSimpleLibrary } from './library-simple.js?v=73';
import { installLibraryRefresh } from './library-refresh.js';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js';
import {getAuth,onAuthStateChanged,createUserWithEmailAndPassword,signInWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,signOut,updateProfile,reload} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js';
import {getFirestore,doc,collection,getDoc,getDocs,setDoc,addDoc,updateDoc,onSnapshot,query as fsQuery,where,orderBy,limit,serverTimestamp,runTransaction,writeBatch,increment} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js';
import {firebaseConfig} from './firebase-config.js';
import {installActivityBookmarks} from './activity-bookmarks.js?v=83';
import {renderMembershipCard} from './membership-card.js';
import {installGroupMentoring} from './group-mentoring.js';
import {createVideoMeeting} from './video-meeting.js?v=84';
import {containsContact,contactWarning,watchSharedText,reportLabel} from './safety.js';
import {installMindMap} from './mind-map.js';
import {installMentorStudio,bookFromMentor} from './mentor-studio.js';

const firebaseApp=initializeApp(firebaseConfig),auth=getAuth(firebaseApp),db=getFirestore(firebaseApp);
auth.languageCode='ko';
const cloud={user:null,ready:false,error:'',books:[],questions:[],meetings:[],threads:[],notes:[],notesOwner:null,notesReady:false,notesError:'',admin:false,profile:null,application:null,mode:'login',unsub:[],syncing:false};
window.libraryCloud=cloud;
const mentorStudio=installMentorStudio({cloud,db,doc,getDoc,setDoc,runTransaction,serverTimestamp,esc,render:()=>render(),openModal,categories:categories.slice(1),concernOptions,cleanText,fieldName:c=>fieldGroup(c)?.name});
studio=()=>mentorStudio.render();
const agenda=installAgenda({cloud,db,doc,getDoc,onSnapshot,runTransaction,serverTimestamp,esc,openModal,closeModal,cleanText});
async function completeVideoMeeting(id) {
 const uid=cloud.user?.uid;
 if(!uid)throw Error('로그인이 필요해요.');
 await runTransaction(db,async tx=>{
  const ref=doc(db,'meetings',id);
  const m=(await tx.get(ref)).data();
  if(!m || m.mentorUid!==uid || m.status!=='confirmed')throw Error('종료할 수 없는 예약이에요.');
  if(m.kind==='group' && !m.sources){
   tx.update(doc(db,'groupSessions',id),{status:'closed'});
  }else{
   const book=doc(db,'books',uid);
   if((await tx.get(book)).data()?.busyMeetingId===id)
    tx.update(book,{busyFrom:'',busyUntil:'',busyMeetingId:''});
  }
  tx.update(ref,{status:'completed',updatedAt:serverTimestamp()});
 });
}
const videoMeeting=createVideoMeeting({agenda,completeVideoMeeting,notify:toast,redraw:rerender,openModal,closeModal,getUser:()=>cloud.user,escape:esc,report:id=>reportCloud('meeting',id)});
const weekly=weeklyStore({db,doc,collection,runTransaction,serverTimestamp});
const autoGroup=installAutoGroup({cloud,db,doc,collection,runTransaction,serverTimestamp,safe,videoMeeting});
const groups=installGroupMentoring({db,cloud,esc,openModal,closeModal,toast,loggedIn,cleanText,rerender,videoMeeting,requirePhoto:uid=>mentorPhoto.requirePhoto(uid)});
const sampleQuestions=[];
books.splice(0,books.length);
const maskEmail=email=>{const [a,b]=String(email||'').split('@');return a?`${a.slice(0,2)}***@${b||''}`:''};
const cleanPrivate=()=>({interests:state.interests,saved:state.saved,blocked:state.blocked,hiddenQuestions:state.hiddenQuestions,savedQuestions:state.savedQuestions||[],discoveryConcern:state.discoveryConcern||'',draft:state.draft,onboarded:state.onboarded});
hasContact=containsContact;
function cleanText(value,max=1500){const s=String(value||'').trim();if(!s||s.length>max)throw Error('내용의 길이를 확인해주세요.');if(hasContact(s))throw Error(contactWarning);return s}
function messageError(error){return ({'auth/invalid-credential':'이메일 또는 비밀번호를 확인해주세요.','auth/email-already-in-use':'이미 가입한 이메일이에요. 로그인하거나 비밀번호를 재설정해주세요.','auth/weak-password':'비밀번호를 10자 이상으로 정해주세요.','auth/invalid-email':'이메일 형식을 확인해주세요.','auth/too-many-requests':'요청이 많아요. 잠시 후 다시 시도해주세요.','auth/network-request-failed':'네트워크 연결을 확인해주세요.','permission-denied':'접근 권한을 확인해주세요. 이메일 인증이나 멘토 승인이 필요할 수 있어요.','unavailable':'서버 연결이 원활하지 않아요. 잠시 후 다시 시도해주세요.'})[error.code]||error.message||'저장하지 못했어요. 다시 시도해주세요.'}
async function safe(task,errorId){try{await task()}catch(e){const target=errorId?$(errorId):null;if(target)target.textContent=messageError(e);else toast(messageError(e));console.warn('Library operation failed:',e.code||e.message)}}
function loggedIn(verified=true){if(!cloud.user){accountPageModal();toast('로그인 후 이용해주세요.');return false}if(verified&&!cloud.user.emailVerified){accountPageModal();toast('먼저 이메일 인증을 완료해주세요.');return false}return true}
requireMember=()=>loggedIn();
let privateSaveTimer;
persist=()=>{const data=cleanPrivate();try{localStorage.setItem('wonju-discovery-preferences',JSON.stringify({interests:data.interests,onboarded:data.onboarded,discoveryConcern:data.discoveryConcern}))}catch{}if(cloud.user&&cloud.ready&&!cloud.syncing){const uid=cloud.user.uid;clearTimeout(privateSaveTimer);privateSaveTimer=setTimeout(()=>{if(cloud.user?.uid===uid)setDoc(doc(db,'users',uid,'private','preferences'),data).catch(e=>toast(messageError(e)))},350)}};
// Legacy prototype data never becomes a real account or a public submission automatically.
state={...defaults(),onboarded:state.onboarded,interests:state.interests,discoveryConcern:state.discoveryConcern||'',questions:sampleQuestions,account:null,published:[]};
try{const p=JSON.parse(localStorage.getItem('wonju-discovery-preferences')||'{}');Object.assign(state,p)}catch{}
questionsVisible=()=>[...sampleQuestions,...cloud.questions].filter(q=>!state.hiddenQuestions.includes(q.id));
mentorInfo=b=>{const p=b.ownerUid?(b.mentorProfile||{}):(mentorExamples[b.id]||{});return {...p,interests:fieldGroup(p.interests||b.category)?.name||p.interests||''}};
// Keep legacy default covers distinct without rewriting published books.
function shelfColors(books){
 const counts=Array(6).fill(0);
 for(const b of books)if(b.color>0&&b.color<6&&Number.isInteger(b.color))counts[b.color]++;
 for(const b of books){
  if(b.color>0&&b.color<6&&Number.isInteger(b.color))continue;
  b.color=counts.indexOf(Math.min(...counts));
  counts[b.color]++;
 }
 return books;
}
const liveBook=id=>cloud.books.find(b=>b.id===id);
const unread=installUnread({cloud,db,doc,collection,fsQuery,where,onSnapshot,runTransaction,blocked:id=>state.blocked.includes(id)});
function incoming(m){return !!cloud.user&&m.mentorUid===cloud.user.uid&&m.status==='requested'&&m.kind!=='group'}
function requestNotice(){
 document.querySelectorAll('.request-alert,.request-count').forEach(el=>el.remove());
 const n=cloud.meetings.filter(incoming).length;if(!n)return;
 document.querySelectorAll('#app a[href="#meetings"]').forEach(a=>{a.classList.add('has-request');a.insertAdjacentHTML('beforeend','<span class="request-count" aria-label="받은 신청 '+n+'건">'+n+'</span>')});
 const notice=document.querySelector('#reservation-notice');
 if(notice){
  notice.innerHTML='<div class="request-alert" role="status"><strong>받은 신청 '+n+'건</strong><span>수락 여부를 결정해 주세요</span></div>';
  return;
 }
 const main=document.querySelector('#main');if(main)main.insertAdjacentHTML('afterbegin','<a class="request-alert" role="status" href="#meetings"><strong>받은 멘토링 신청 '+n+'건</strong><span>신청 확인 →</span></a>');
}
function rerender(){if(!['studio'].includes(page)&&!$('#dialog').open)render()}
function subscribePublic(){
 onSnapshot(fsQuery(collection(db,'books'),where('approved','==',true),limit(100)),s=>{cloud.error='';cloud.books=shelfColors(s.docs.map(d=>({...d.data(),id:d.id,ownerUid:d.id})));state.published=cloud.books;mentorStudio.refreshStatus();rerender()},e=>{cloud.error=messageError(e);rerender()});
 onSnapshot(fsQuery(collection(db,'questions'),where('status','==','public'),limit(100)),s=>{cloud.error='';cloud.questions=s.docs.map(d=>({...d.data(),id:d.id,answers:cloud.questions.find(q=>q.id===d.id)?.answers||[]}));rerender()},e=>{cloud.error=messageError(e);rerender()});
}
async function handleAuthState(user){
 mentorStudio.reset(user);
 videoMeeting.refresh(user,cloud.meetings);
 mindMap.refresh(user);
 clearTimeout(privateSaveTimer);cloud.unsub.forEach(fn=>fn());cloud.unsub=[];cloud.ready=false;cloud.user=user;cloud.admin=false;cloud.profile=null;cloud.application=null;cloud.meetings=[];cloud.threads=[];
 unread.start(user?.emailVerified?user.uid:null);
 cloud.notes=[];cloud.notesOwner=user?.uid||null;cloud.notesReady=!user;cloud.notesError='';
 if($('#dialog [data-private-bookmark], #dialog .chat-room, #dialog .agenda-editor'))closeModal();
 state.account=null;state.saved=[];state.blocked=[];state.hiddenQuestions=[];state.savedQuestions=[];state.draft={};state.meetings=[];state.reviews=[];state.consultations=[];state.conversations=[];
 if(page==='shelf')render();
 if(user){try{
  const own=await getDoc(doc(db,'users',user.uid));cloud.profile=own.exists()?own.data():{nickname:user.displayName||'새 독자',role:'mentee'};
  state.account={nickname:cloud.profile.nickname,role:cloud.profile.role,profile:cloud.profile.mentorProfile||{},verification:user.emailVerified?{method:'email'}:null};state.role=cloud.profile.role;
  cloud.admin=(await getDoc(doc(db,'admins',user.uid))).exists();
  if(user.email)await setDoc(doc(db,'safetyContacts',user.uid),{email:user.email,emailVerified:user.emailVerified===true,updatedAt:serverTimestamp()}).catch(()=>console.warn('Safety contact sync unavailable'));
  cloud.unsub.push(onSnapshot(doc(db,'users',user.uid,'private','preferences'),d=>{if(!d.exists())return;cloud.syncing=true;const allowed=d.data();for(const k of ['interests','saved','blocked','hiddenQuestions','savedQuestions','discoveryConcern','draft','onboarded'])if(k in allowed)state[k]=allowed[k];cloud.syncing=false;unread.sync();rerender()},e=>toast(messageError(e))));
  cloud.unsub.push(onSnapshot(doc(db,'mentorApplications',user.uid),d=>{cloud.application=d.exists()?d.data():null;mentorStudio.refreshStatus();rerender()},e=>toast(messageError(e))));
  cloud.unsub.push(onSnapshot(collection(db,'users',user.uid,'notes'),s=>{if(cloud.user?.uid!==user.uid)return;cloud.notes=s.docs.map(d=>({...d.data(),id:d.id}));cloud.notesOwner=user.uid;cloud.notesReady=true;cloud.notesError='';activityBookmarks.refresh()},e=>{if(cloud.user?.uid!==user.uid)return;cloud.notesReady=true;cloud.notesError=messageError(e);activityBookmarks.refresh()}));
  if(user.emailVerified)cloud.unsub.push(onSnapshot(fsQuery(collection(db,'meetings'),where('participants','array-contains',user.uid)),s=>{if(cloud.user?.uid!==user.uid)return;cloud.meetings=s.docs.map(d=>({...d.data(),id:d.id}));cloud.meetings.sort((a,b)=>Number(incoming(b))-Number(incoming(a)));state.meetings=cloud.meetings;requestNotice();videoMeeting.refresh(user,cloud.meetings);activityBookmarks.refresh();rerender()},e=>toast(messageError(e))));
  if(user.emailVerified)cloud.unsub.push(onSnapshot(fsQuery(collection(db,'threads'),where('participants','array-contains',user.uid)),s=>{if(user.uid!==cloud.user?.uid)return;cloud.threads=s.docs.map(d=>({...d.data(),id:d.id}));unread.sync();rerender()},e=>toast(messageError(e))));
 }catch(e){cloud.error=messageError(e)}}
 cloud.ready=true;render();
}
onAuthStateChanged(auth,handleAuthState);
subscribePublic();

memberAccess=()=>`<button class="member-access" data-action="account" aria-label="${cloud.user?'내 계정':'회원가입·로그인'}">${icon('user')}<span>${cloud.user?esc(cloud.profile?.nickname||'내 계정'):'회원가입·로그인'}</span></button>`;
// Track only an open book, never the contents of a draft or a message.
let returnBook=null;
window.addEventListener('click',e=>{
 if(!e.target.closest('[data-edit-own]'))return;
 const tab=document.querySelector('#dialog [data-reader-tab][aria-pressed="true"]');
 returnBook=tab?{id:cloud.user?.uid,tab:tab.dataset.readerTab,from:history.state?.libraryEntry}:null;
},true);
window.addEventListener('hashchange',e=>{
 if(!returnBook||new URL(e.oldURL).hash!=='#studio')return;
 const b=returnBook;returnBook=null;
 if(history.state?.libraryEntry!==b.from||b.id!==cloud.user?.uid||!liveBook(b.id))return;
 readBook(b.id);
 document.querySelector('#dialog [data-reader-tab="'+b.tab+'"]')?.click();
});
document.addEventListener('click',async e=>{
 const back=e.target.closest('.detail-back');
 if(!back||back.disabled)return;
 back.disabled=true;
 const start=location.href;
 if(page==='studio'){
  back.setAttribute("aria-busy","true");
  try{await mentorStudio.save()}
  catch{back.disabled=false;back.removeAttribute('aria-busy');toast('초안을 저장하지 못했어요. 다시 시도해 주세요.');return}
 }
 if(start!==location.href)return;
 if(history.state?.libraryBack)history.back();
 else location.replace('#library');
});
const baseRender=render;
render=()=>{baseRender();mentorStudio.mount();requestNotice();const badge=$('.demo-badge');if(badge){badge.textContent='공개 시범 운영';badge.dataset.action='cloud-info'}const version=$('.version');if(version)version.textContent='WONJU · PILOT';if(cloud.error)$('#main').insertAdjacentHTML('afterbegin',`<div class="cloud-error" role="status">연결 상태: ${esc(cloud.error)}</div>`)};
accountPage=()=>`<div class="cloud-account"><div class="page-heading"><h1>${cloud.user?'나의 도서관 회원증':'새로운 이야기를 만날 준비.'}</h1></div>${cloud.ready?renderMembershipCard({user:cloud.user,nickname:cloud.profile?.nickname,mentorName:liveBook(cloud.user?.uid)?.name||(cloud.application?.status==='approved'?cloud.application.profile?.name:''),role:cloud.admin?'운영자':(liveBook(cloud.user?.uid)||cloud.application?.status==='approved')?'멘토':'멘티'}):''}${!cloud.ready?'<p role="status">계정을 확인하고 있어요…</p>':cloud.user?`<section class="panel"><h2>${esc(cloud.profile?.nickname||'독자')}님</h2><p>${esc(maskEmail(cloud.user.email))}</p><span class="live-tag">${cloud.user.emailVerified?'이메일 인증 완료':'이메일 인증 대기'}</span><p class="private-note">이메일 인증은 학교 재학·신원 확인이나 멘토 승인을 뜻하지 않아요.</p>${!cloud.user.emailVerified?'<div class="actions"><button class="btn primary" data-action="send-real-verification">인증 메일 보내기</button><button class="btn" data-action="refresh-auth">인증 완료 확인</button></div>':''}<div class="actions"><button class="btn" data-action="signout">로그아웃</button>${cloud.admin?'<button class="btn" data-action="admin-panel">운영자 관리</button>':''}</div><p id="auth-error" class="form-error" role="alert"></p></section>${mentorStudio.card()}<p class="private-note">책장·질문 책갈피·초안은 로그인한 계정에 저장돼요. 다른 기기에서도 같은 계정으로 이어볼 수 있어요.</p>`:`<section class="panel"><div class="auth-tabs"><button data-action="auth-mode" data-value="login" class="${cloud.mode==='login'?'active':''}">로그인</button><button data-action="auth-mode" data-value="signup" class="${cloud.mode==='signup'?'active':''}">회원가입</button></div><form id="cloud-auth-form"><label class="field"><span>이메일</span><input type="email" name="email" required autocomplete="email" maxlength="160" placeholder="인증 메일을 받을 주소"></label><label class="field"><span>비밀번호</span><input type="password" name="password" required minlength="10" maxlength="100" autocomplete="${cloud.mode==='signup'?'new-password':'current-password'}" placeholder="10자 이상"></label>${cloud.mode==='signup'?`<label class="field"><span>공개 별명</span><input name="nickname" required maxlength="16" placeholder="학교·연락처 없이 별명으로"></label><label class="checkline"><input name="ageConsent" type="checkbox" required><span>15세 이상이며, 멘티인 경우 중·고등학생입니다.</span></label><label class="checkline"><input name="dataConsent" type="checkbox" required><span>가입 이메일·인증 정보는 Firebase Authentication에, 별명과 이용 기록은 Firestore에 저장하는 데 동의해요. 공개 질문·답변에는 개인정보를 올리지 않을게요. <a href="#guide">이용·개인정보 안내</a></span></label>`:''}<p class="form-error" id="auth-error" role="alert"></p><button type="submit" class="btn primary full">${cloud.mode==='signup'?'계정 만들기':'로그인'}</button><button type="button" class="text-link" data-action="reset-password">비밀번호 재설정 메일</button></form></section>`}</div>`;
studentVerification=()=>{accountPageModal();toast('이메일 인증은 내 계정에서 진행해요. 재학 확인은 운영자 검토가 필요해요.')};

function mentorApplication(){closeModal();location.hash='studio';if(page==='studio')render();}

let questionWatch=null,currentQuestion=null;
questionDetail=async id=>{const q=questionsVisible().find(x=>x.id===id);if(!q)return;questionWatch?.();currentQuestion=id;if(q.example){showQuestion(q);return}showQuestion(q,true);questionWatch=onSnapshot(fsQuery(collection(db,'questions',id,'answers'),where('status','==','public'),limit(100)),s=>{q.answers=s.docs.map(d=>({...d.data(),id:d.id})).sort((a,b)=>a.created-b.created);if(currentQuestion===id&&$('#dialog').open&&$('#cloud-answer-form')&&!$('#cloud-answer-form textarea').value.trim())showQuestion(q)},e=>toast(messageError(e)))};
function showQuestion(q,loading=false){openModal('함께 생각하는 질문',`<div class="modal-body"><span class="question-tag">${esc(q.concern)} · ${q.example?'예시 질문':'공개 질문'}</span><h3 class="question-title">${esc(q.title)}</h3><p class="pill-note">${esc(q.author)}</p><p class="discussion-body">${esc(q.body)}</p><h4>함께 남긴 답변 ${(q.answers||[]).length}개</h4>${loading?'<p role="status">답변을 불러오는 중…</p>':(q.answers||[]).map(a=>`<article class="answer-card"><header>${a.bookId&&personPhotos[a.bookId]?`<img src="${personPhotos[a.bookId]}" alt="가상 인물">`:icon('user')}<strong>${esc(a.author)}</strong><small>${q.example?'예시 답변':a.bookId?'승인 멘토':'참여자'}</small></header><p class="discussion-body">${esc(a.body)}</p>${a.bookId&&getBook(a.bookId)&&!state.blocked.includes(a.bookId)?`<button class="text-link" data-action="read" data-id="${a.bookId}">답변한 멘토의 책 읽기 ${icon('arrow')}</button>`:''}${!q.example?`<button class="text-link" data-action="cloud-report" data-id="${q.id}/${a.id}" data-value="answer">답변 신고</button>`:''}</article>`).join('')||'<p class="pill-note">아직 답변을 기다리고 있어요.</p>'}${q.example?'<div class="notice">이 질문과 답변은 탐색을 위한 예시예요. 실제 질문은 ‘질문 남기기’로 시작해요.</div>':`<form id="cloud-answer-form" data-id="${q.id}"><label class="field"><span>내 경험에서 답변하기</span><textarea name="body" required maxlength="1200" placeholder="개인정보 없이 함께 생각해요."></textarea></label><p id="answer-error" class="form-error" role="alert"></p><button type="submit" class="btn primary">답변 등록</button></form>`}<div class="actions"><button class="btn" data-action="save-question" data-id="${q.id}">질문 저장</button><button class="btn" data-action="cloud-report" data-value="question" data-id="${q.id}">신고·숨기기</button><button class="btn" data-action="ask-question">나도 질문하기</button></div></div>`,true)}
askQuestion=()=>{if(!loggedIn())return;openModal('궁금한 질문 남기기',`<form id="cloud-question-form" class="modal-body"><label class="field"><span>고민</span><select name="concern">${concernOptions.map(c=>`<option>${esc(c)}</option>`).join('')}</select></label><label class="field"><span>분야 · 몰라도 괜찮아요</span><select name="field"><option value="">아직 모르겠어요</option>${categories.slice(1).filter(c=>c!==openShelfGroup.name).map(c=>`<option>${esc(c)}</option>`).join('')}</select></label><label class="field"><span>질문 한 줄</span><input name="title" required maxlength="80" placeholder="지금 가장 궁금한 건 무엇인가요?"></label><div id="cloud-similar" class="similar-questions"><strong>먼저 읽어볼 질문</strong>${questionsVisible().slice(0,2).map(q=>`<button type="button" data-action="open-question" data-id="${q.id}">${esc(q.title)}</button>`).join('')}<small>질문 제목과 고민 태그로 찾는 추천이에요.</small></div><label class="field"><span>조금 더 들려주세요</span><textarea name="body" required maxlength="1500" placeholder="이름·학교·연락처·SNS 계정은 적지 않아요."></textarea></label><label class="checkline"><input type="checkbox" required><span>별명과 질문 내용이 다른 이용자에게 공개되는 데 동의해요.</span></label><p id="question-error" class="form-error" role="alert"></p><button class="btn primary full" type="submit">공개 질문 등록</button></form>`)};
function reportCloud(kind,target){if(!loggedIn())return;const source=(kind==='meeting'?cloud.meetings:cloud.threads).find(x=>x.id===target);const others=(source?.participants||[]).filter(uid=>uid!==cloud.user.uid);const personName=uid=>kind==='thread'&&source?chats.person(source):liveBook(uid)?.name||('참여자 '+((source?.participants||[]).indexOf(uid)+1));openModal('신고하고 대화 멈추기',`<form id="cloud-report-form" class="modal-body" data-kind="${esc(kind)}" data-target="${esc(target)}"><p>신고 내용과 신고자·신고 대상자의 가입 이메일은 안전 담당 사서만 확인해요. 사서 화면에서 처리 상태를 볼 수 있어요. 누가 어떤 말이나 행동을 했는지 설명에 적어 주세요.</p>${['meeting','thread'].includes(kind)?`<label class="field"><span>신고 대상자</span><select name="targetUid"><option value="">대상을 특정하기 어려워요</option>${others.map(uid=>`<option value="${esc(uid)}" ${others.length===1?'selected':''}>${esc(personName(uid))}${uid===source?.mentorUid?' (멘토)':' (멘티)'}</option>`).join('')}</select></label>`:''}<label class="field"><span>이유</span><select name="reason"><option>부적절한 말·행동</option><option>SNS·개인 연락 요구</option><option>허위 정보·상업적 권유</option><option>기타 불편한 경험</option></select></label><label class="field"><span>설명 · 선택</span><textarea name="detail" maxlength="600"></textarea></label><label class="checkline"><input name="hide" type="checkbox" checked><span>이 글 또는 사람책을 내 화면에서 숨겨요.</span></label><p class="form-error" id="report-error" role="alert"></p><button class="btn primary full" type="submit">운영자에게 신고</button></form>`)}
report=id=>reportCloud('book',id);reportQuestion=id=>reportCloud('question',id);

startChat=async id=>{if(!loggedIn())return;const b=liveBook(id);if(!b){toast('가상 인물 예시에는 실제 대화를 보낼 수 없어요.');return}if(id===cloud.user.uid){toast('내 책에는 대화를 신청할 수 없어요.');return}if(state.blocked.includes(id))return;await safe(async()=>{const threadId=[cloud.user.uid,id].sort().join('_');const ref=doc(db,'threads',threadId),snap=await getDoc(ref);if(!snap.exists())await setDoc(ref,{participants:[cloud.user.uid,id],mentorUid:id,menteeUid:cloud.user.uid,created:Date.now(),createdAt:serverTimestamp()});chatDetail(threadId)})};
conversationList=()=>'<chat-inbox></chat-inbox>';
const observedForms=new WeakSet();
const sharedForms='#cloud-message-form,#cloud-question-form,#cloud-answer-form,#cloud-meeting-form';
new MutationObserver(()=>{
 for(const form of document.querySelectorAll(sharedForms)){
  if(observedForms.has(form))continue;
  observedForms.add(form);
  const warning=document.createElement('p');
  warning.className='form-error';warning.setAttribute('aria-live','polite');
  (form.querySelector('.chat-compose')||form.querySelector('button[type=submit]'))?.before(warning);
  watchSharedText(form,warning);
 }
}).observe($('#dialog'),{childList:true,subtree:true});
const chats=installChats({unread,cloud,db,collection,fsQuery,orderBy,limit,onSnapshot,liveBook,esc,reportCloud,
 send:(id,body)=>addDoc(collection(db,'threads',id,'messages'),{uid:cloud.user.uid,body:cleanText(body,1500),created:Date.now(),createdAt:serverTimestamp()})});
let chatSequence=0;
chatDetail=async id=>{if(!loggedIn())return;const uid=cloud.user.uid,seq=++chatSequence;await safe(async()=>{
 const t=(await getDoc(doc(db,'threads',id))).data();
 if(uid!==cloud.user?.uid||seq!==chatSequence)return;
 if(!t||!t.participants.includes(uid))throw Error('참여 중인 대화가 아니에요.');
 chats.open({...t,id});
})};

requestBook=async(id,selectedSlot)=>{const b=liveBook(id);if(!b){toast('이 책은 가상 인물 예시예요. 실제 신청은 승인된 멘토의 책에서 가능해요.');return}if(!loggedIn())return;if(id===cloud.user.uid){toast('내 책에는 신청할 수 없어요.');return}let slots;try{slots=await mentorSchedule.list(b)}catch{toast('시간표를 불러오지 못했어요. 다시 시도해 주세요.');return}const choices=slots.filter(s=>mentorSchedule.stateFor(b,s).open);openModal('온라인 멘토링 신청',`<form id="cloud-meeting-form" class="modal-body" data-mentor="${id}"><h3>${esc(b.name)}님과 멘토링</h3><p class="mentor-review-note">같은 시간에 한 명만 신청하면 1:1로 최대 40분, 2~4명이 신청하면 소그룹으로 최대 60분 진행해요. 멘토가 수락하면 확정돼요. 작성한 질문은 다른 멘티에게 공개되지 않아요.</p><p>인생책 이야기로 시작해요. 예약이 확정되면 나의 멘토링에서 화상방에 들어갈 수 있어요.</p><label class="field"><span>이야기할 주제</span><select name="topic">${[...b.tags,'인생책 이야기'].map(t=>`<option>${esc(t)}</option>`).join('')}</select></label><label class="field"><span>가능한 시간</span><select name="slot" required><option value="">시간 선택</option>${choices.map(s=>`<option value="${esc(s.id)}" ${s.id===selectedSlot?'selected':''}>${esc(slotTitle(s))} · ${s.seats||0}/4명</option>`).join('')}</select></label>${!choices.length?'<p>아직 확정 가능한 시간이 없어요. 앱 안에서 멘토에게 가능한 시간을 문의해주세요.</p>':''}<label class="field"><span>궁금한 점</span><textarea name="question" maxlength="500"></textarea></label><label class="checkline"><input type="checkbox" required><span>소그룹으로 함께 참여할 수 있음에 동의하며 앱 안에서 서로 존중하며 대화합니다.</span></label><p id="meeting-error" class="form-error" role="alert"></p><button class="btn primary full" type="submit" ${!choices.length?'disabled':''}>멘토링 신청</button></form>`)};
meetings=()=>`<div class="page-heading mentoring-heading"><h1>나의 멘토링</h1><p>화상 멘토링 · 1:1 최대 40분 · 소그룹 최대 60분</p></div>
${mentorSchedule.availabilityControl()}
${cloud.user?'<h2 class="reservation-heading">신청·예약 내역</h2><div id="reservation-notice"></div>':''}${cloud.user?cloud.meetings.filter(m=>m.status!=='grouped').map(m=>{
 if(forReader(m,cloud.user.uid))queueMicrotask(()=>{if(page==='meetings'&&document.querySelector('#reservation-notice'))agenda.recent()});
 const rows=incoming(m)?autoGroup.groupFor(m):[];
 if(rows.length>1&&rows.some(r=>r.id===m.id)){
 if(rows[0].id!==m.id)return '';
 return `<article class="panel"><span class="status">받은 신청 · 소그룹</span><h3>멘티 ${rows.length}명 · 소그룹 멘토링</h3><p>${esc(durationLabel(groupLabel(m)))}</p>${rows.map((r,i)=>`<section class="mentor-review-note"><strong>신청 ${i+1} · ${esc(r.topic)}</strong><p>${esc(r.question||'작성한 질문이 없어요.')}</p>${r.status==='confirmed'?'<strong>기존 확정</strong>':'<button class="btn" data-action="cloud-meeting-status" data-id="'+esc(r.id)+'" data-value="declined">이 신청 거절</button>'}</section>`).join('')}<button class="btn primary" data-action="cloud-meeting-status" data-id="${esc(m.id)}" data-bundle="${esc(rows.map(r=>r.id).join(','))}" data-value="confirmed" ${canFinalize(m)?'':'disabled'}>${canFinalize(m)?(rows.some(r=>r.status==='confirmed')?'모집 마감 · ':'')+rows.length+'명 함께 수락':'모집 중 · 월요일부터 수락'}</button></article>`;
 }
 return `<article class="panel"><span class="status">${esc(m.status==='confirmed'&&ended(m)?'예약 시간 종료':statusText[m.status]||m.status)}</span><h3>${m.mentorUid===cloud.user.uid?(incoming(m)?'받은 신청 · ':''):esc(liveBook(m.mentorUid)?.name||'멘토')+'님과 '}${esc(m.topic)}</h3><p>${esc(durationLabel(m.slotLabel))}</p>${m.kind==='group'?'<p>멘티 '+(m.participants.length-1)+'명'+(m.status==='confirmed'?' · 예약 참여자만 입장':'')+'</p>':`<p>${esc(m.question||'인생책 이야기로 시작해요.')}</p>`}<div class="actions">${agenda.actions(m)}${m.status==='requested'&&m.mentorUid===cloud.user.uid?`<button class="btn primary" data-action="cloud-meeting-status" data-id="${m.id}" data-value="confirmed" ${canFinalize(m)?'':'disabled'}>${canFinalize(m)?autoGroup.acceptLabel(m):'모집 중 · 월요일부터 수락'}</button><button class="btn" data-action="cloud-meeting-status" data-id="${m.id}" data-value="declined">거절</button>`:''}${m.kind!=='group'&&['requested','confirmed'].includes(m.status)?`<button class="btn" data-action="cloud-meeting-status" data-id="${m.id}" data-value="cancelled">멘토링 취소</button>`:''}${m.status==='confirmed'?`${ended(m)?'':`<button class="btn primary" data-action="meeting-join" data-id="${m.id}">화상방 열기</button>`}${m.kind!=='group'&&m.mentorUid===cloud.user.uid?`<button class="btn" data-action="cloud-meeting-status" data-id="${m.id}" data-value="completed">멘토링 완료</button>`:''}`:''}${m.kind==='group'&&m.status==='confirmed'&&m.mentorUid===cloud.user.uid?m.sources?`<button class="btn" data-auto-end="${esc(m.id)}" data-result="completed">멘토링 완료</button><button class="btn" data-auto-end="${esc(m.id)}" data-result="cancelled">예약 취소</button>`:groups.button('manage',m.id,'신청 관리')+groups.button('end',m.id,'멘토링 완료')+groups.button('cancel',m.id,'모집·멘토링 취소'):''}<button class="btn" data-action="cloud-report" data-id="${m.id}" data-value="meeting">불편 신고</button></div></article>`}).join('')||'<p class="no-results">예정된 멘토링이 없어요. 승인된 멘토의 책을 만나보세요.</p>':'<button class="btn primary" data-action="account">로그인하고 내 멘토링 보기</button>'}`;
const individualMeetings=meetings;meetings=()=>individualMeetings()+groups.section();

bookRentals=id=>{const b=liveBook(id);return b?.busyUntil&&b.busyUntil>=dayISO()&&!(b.extraFor&&b.extraFor===b.busyMeetingId&&b.extraStart>Date.now())?[{rentalStart:b.busyFrom||dayISO(),rentalEnd:b.busyUntil}]:[]};
async function meetingStatus(id,status){if(!loggedIn())return;await safe(async()=>{const m=cloud.meetings.find(x=>x.id===id);if(!m)return;if(status==='confirmed'&&await autoGroup.accept(m))return;const wasConfirmed=m.status==='confirmed';await runTransaction(db,async tx=>{const mref=doc(db,'meetings',id),snap=await tx.get(mref);const data=snap.data();if(!data)throw Error('멘토링을 찾을 수 없어요.');const bref=doc(db,'books',data.mentorUid),bsnap=await tx.get(bref);
if(['declined','cancelled'].includes(status))await weekly.release(tx,data,id);
if(status==='confirmed'){const b=bsnap.data();const slotDoc=await tx.get(doc(db,'books',data.mentorUid,'mentoringSlots',data.slotId));const slot=slotDoc.exists()?slotDoc.data():(b.slots||[]).find(s=>s.id===data.slotId);if(slot?.seats>1)throw Error('신청 인원이 변경됐어요. 다시 확인해 주세요.');if(!slot||slot.status==='closed'||slot.startsAt<=Date.now())throw Error('신청한 시간이 마감되었거나 지났어요. 다른 시간으로 신청해 주세요.');if(b.busyUntil&&b.busyUntil>=data.meetingDate&&b.busyFrom<=data.meetingDate)throw Error('이미 대여중인 날짜예요.');tx.update(bref,{busyFrom:data.meetingDate,busyUntil:data.meetingDate,busyMeetingId:id});}if(['cancelled','completed'].includes(status)&&data.status==='confirmed'){const b=bsnap.data();if(b.busyFrom===data.meetingDate)tx.update(bref,{busyFrom:'',busyUntil:'',busyMeetingId:''})}tx.update(mref,{status,updatedAt:serverTimestamp()})});if(wasConfirmed&&['cancelled','completed'].includes(status)){try{await videoMeeting.stop(id)}catch{toast('예약은 종료했어요. 진행 중인 통화의 종료를 확인하지 못했어요.');return}}toast('멘토링 상태를 저장했어요.')})}
async function saveActivityBookmark(m,data){
 const uid=cloud.user.uid,batch=writeBatch(db);
 batch.set(doc(db,'users',uid,'notes',m.id),data);
 // Commit private notes and the separate review together. Notes never enter reviews.
 if(m.kind!=='group'&&m.status==='completed'&&data.rating)batch.set(doc(db,'reviews',m.id),{uid,mentorUid:m.mentorUid,author:cloud.profile.nickname,rating:data.rating,body:data.publicConsent?data.publicNote:'',public:data.publicConsent,updatedAt:serverTimestamp()});
 await batch.commit();
 if(cloud.user?.uid!==uid)return;
 cloud.notes=[...cloud.notes.filter(n=>n.id!==m.id),{...data,id:m.id}];
 cloud.notesOwner=uid;cloud.notesReady=true;cloud.notesError='';
 activityBookmarks.show(m.id);
 toast('이 사람책에 나만의 책갈피를 꽂았어요.');
}
async function reviewCloud(id){
 if(!loggedIn())return;
 const uid=cloud.user.uid;
 await safe(async()=>{
  const meeting=(await getDoc(doc(db,'meetings',id))).data();
  if(cloud.user?.uid!==uid)return;
  if(!forReader(meeting,uid))throw Error('완료한 내 멘토링에만 책갈피를 남길 수 있어요.');
  const snap=await getDoc(doc(db,'users',uid,'notes',id));
  if(cloud.user?.uid!==uid)return;
  const r=snap.data()||{},b=getBook(meeting.bookId||meeting.mentorUid);
  const title=b?b.title.replaceAll('\n',' '):'멘토링 뒤에 남기는 이야기';
  openModal('사람책에 나만의 책갈피 꽂기',`<form id="cloud-review-form" data-id="${esc(id)}" class="modal-body" data-private-bookmark>
   <div data-ag-recap></div><section class="activity-editor-paper"><span class="activity-ribbon" aria-hidden="true">${icon('bookmark')}</span>
    <div class="activity-paper-meta">${esc(b?b.name+'님의 사람책':'나의 멘토링')} · 나만 보는 기록</div><h3>${esc(title)}</h3>
    <p class="activity-privacy-note">오늘의 힌트와 다음 활동을 이 책에 꽂아두세요.</p>
    <label class="field"><span>오늘 얻은 힌트</span><textarea name="summary" required maxlength="1200" placeholder="새롭게 알게 된 점이나 기억하고 싶은 이야기를 적어주세요.">${esc(r.summary||'')}</textarea></label>
    <label class="field"><span>다음에 해보고 싶은 활동</span><textarea name="nextGoal" required maxlength="400" placeholder="작게 시작해볼 활동 하나를 적어보세요.">${esc(r.nextGoal||'')}</textarea></label>
    <p class="activity-privacy-note">이 두 기록은 본인만 볼 수 있어요. 사람책과 내 공간에서 다시 펼칠 수 있어요.</p>
   </section>
   ${meeting.kind==='group'||meeting.status!=='completed'?'':`<section class="activity-feedback"><h3>멘토링 후기</h3>
    <label class="field"><span>만족도</span><select name="rating" required><option value="">평가를 골라주세요</option>${[5,4,3,2,1].map(v=>`<option value="${v}" ${Number(r.rating)===v?'selected':''}>${v}점</option>`).join('')}</select></label>
    <label class="field"><span>다른 독자에게 남길 후기 · 선택</span><textarea name="publicNote" maxlength="300" placeholder="도움이 된 점이나 불편했던 점을 적어주세요.">${esc(r.publicNote||'')}</textarea></label>
    <label class="checkline"><input type="checkbox" name="publicConsent" ${r.publicConsent?'checked':''}><span>별도로 적은 이 후기와 만족도만 공개할게요. 책갈피의 힌트와 활동 기록은 공개하지 않아요.</span></label>
   </section>`}
   <p id="review-error" class="form-error" role="alert"></p><button type="submit" class="btn primary full">${snap.exists()?'책갈피 수정하기':'이 책에 책갈피 꽂기'} ${icon('bookmark')}</button>
  </form>`);
  void agenda.recap(id);
 });
}
readerReviews=id=>`<section class="reader-reviews"><h3>이야기 뒤에 남긴 한 줄</h3><div id="cloud-book-reviews" data-book="${esc(id)}">공개 후기를 불러오는 중…</div></section>`;
const cloudReadBase=readBook;
readBook=id=>{cloudReadBase(id);const b=getBook(id);if(b){const tags=$('.reader-tags');if(tags)tags.innerHTML=`<span>${groupOf(b).symbol} ${esc(groupOf(b).name)}</span>`+b.tags.map(t=>`<span># ${esc(t)}</span>`).join('');if(!b.ownerUid){const apply=$('[data-action="book-request"]',$('#dialog'));if(apply){apply.disabled=true;apply.textContent='가상 인물 · 탐색 예시'}const chat=$('[data-action="start-chat"]',$('#dialog'));if(chat)chat.disabled=true;}}if(liveBook(id))getDocs(fsQuery(collection(db,'reviews'),where('mentorUid','==',id),where('public','==',true),limit(30))).then(s=>{const t=$('#cloud-book-reviews');if(!t||t.dataset.book!==id)return;t.innerHTML=s.docs.map(d=>d.data()).map(r=>`<article><strong>${esc(r.author)} · ${r.rating}/5</strong><p>${esc(r.body)}</p></article>`).join('')||'<p>아직 공개 후기가 없어요.</p>'}).catch(e=>toast(messageError(e)));else if($('#cloud-book-reviews'))$('#cloud-book-reviews').textContent='가상 인물 예시에는 실제 후기가 없어요.'};

helpDesk=()=>`<div class="page-heading"><h1>문의·신고</h1></div><section class="panel"><h2>사서 · 안전 담당자</h2><p>이메일: <a href="mailto:0119dlwlsdnr@gmail.com" style="overflow-wrap:anywhere">0119dlwlsdnr@gmail.com</a></p><p class="private-note">이메일 또는 아래 폼으로 문의할 수 있어요. 운영자의 답변 시간이 보장되는 긴급 창구는 아닙니다.</p><form id="cloud-support-form"><label class="field"><span>문의 주제</span><select name="topic"><option>이용 방법</option><option>멘토링·일정</option><option>불편한 경험·안전</option></select></label><label class="field"><span>문의 내용</span><textarea name="body" required maxlength="1000"></textarea></label><p id="support-error" class="form-error" role="alert"></p><button class="btn primary" type="submit">사서에게 문의</button></form></section><section class="panel"><h2>내 문의 기록</h2><div id="support-history">${cloud.user?'불러오는 중…':'로그인하면 내 문의를 볼 수 있어요.'}</div></section>`;
guide=()=>`<div class="page-heading"><h1>함께 지키는 이용 약속.</h1></div><section class="panel"><h2>이용 대상과 소통</h2><p>멘티는 15세 이상 중·고등학생을 대상으로 합니다. SNS·연락처 교환, 외부 링크 공유, 상업적 권유와 부적절한 언행을 금지합니다. 불편하면 대화를 멈추고 신고해주세요.</p><h2>정보 저장과 공개 범위</h2><p>가입 이메일과 비밀번호 처리는 Firebase Authentication이 담당합니다. 앱 데이터베이스에는 비밀번호를 저장하지 않습니다. 계정 화면의 이메일은 마스킹합니다. 별명과 공개 질문·답변·동의한 후기는 공개됩니다. 책갈피·초안·멘토링 기록은 본인만, 1:1 대화는 참여자만, 문의·신고와 멘토 신청서는 작성자와 운영자만 볼 수 있습니다.</p><p>가입 시 15세 이상 여부와 저장 동의를 확인합니다. 이메일 인증은 재학·신원 확인이 아닙니다. 멘토는 운영자 확인과 승인 후에만 공개됩니다.</p><h2>온라인 멘토링</h2><p>나의 멘토링에서 1:1은 최대 40분, 소그룹은 최대 60분 동안 화상으로 대화해요. 예약이 확정된 멘토와 멘티만 들어갈 수 있어요. 영상과 음성은 LiveKit을 통해 연결됩니다. 불편하면 나가거나 신고할 수 있어요.</p><h2>운영 정보</h2><p>현재 소규모 시범 운영을 준비 중입니다. 가상 인물의 책은 탐색 예시이며 실제 신청 대상이 아닙니다. 참여 멘토는 운영자 확인 후 등록하며, 운영 연락처는 사서 화면에서 안내합니다.</p><button class="btn" data-action="help">문의·정보 정정 요청</button></section>`;

async function adminPanel(){if(!cloud.admin)return;await safe(async()=>{const [apps,reports,support]=await Promise.all([getDocs(fsQuery(collection(db,'mentorApplications'),limit(50))),getDocs(fsQuery(collection(db,'reports'),limit(50))),getDocs(fsQuery(collection(db,'support'),limit(50)))]);openModal('사서 운영 관리',`<div class="modal-body admin-list"><h3>멘토 확인 신청</h3>${apps.docs.map(d=>{const a=d.data();return `<article><strong>${esc(a.profile.name)} · ${esc(a.status)}</strong><pre>${esc(JSON.stringify(a.profile,null,2))}</pre><p>외부에서 본인·소속을 확인한 뒤 승인하세요. 제출 정보만으로 신원이 확인되지는 않습니다.</p><button class="btn primary" data-action="admin-approve" data-id="${d.id}" data-revision="${a.updatedAt?.toMillis?.()||0}">확인 완료·승인</button><button class="btn" data-action="admin-reject" data-id="${d.id}" data-revision="${a.updatedAt?.toMillis?.()||0}">보완 요청</button><button class="btn" data-action="admin-slots" data-id="${d.id}">화상 멘토링 시간 등록</button></article>`}).join('')||'<p>신청 없음</p>'}<h3>신고</h3>${reports.docs.map(d=>{const r=d.data();return `<article><span class="status">${reportLabel(r.status)}</span><h4>${esc(r.reason)}</h4><p>${esc(({meeting:'화상 멘토링',thread:'1:1 대화',question:'질문',answer:'답변',book:'사람책'})[r.kind]||'신고')}</p>${r.detail?`<p class="discussion-body">${esc(r.detail)}</p>`:''}<div class="actions">${r.status==='open'?`<button class="btn" data-action="admin-resolve-report" data-id="${d.id}" data-value="reviewing">검토 시작</button>`:''}${r.status!=='reviewed'?`<button class="btn" data-action="admin-resolve-report" data-id="${d.id}" data-value="reviewed">처리 완료</button>`:''}${r.kind==='meeting'?`<button class="btn" data-action="admin-stop-reported-meeting" data-id="${d.id}">화상 멘토링 종료</button>`:['question','answer','book'].includes(r.kind)&&r.status!=='reviewed'?`<button class="btn" data-action="admin-resolve-report" data-id="${d.id}" data-value="hide">공개 대상 숨기기</button>`:''}</div></article>`}).join('')||'<p>신고 없음</p>'}<h3>사서 문의</h3>${support.docs.map(d=>`<article><pre>${esc(JSON.stringify(d.data(),null,2))}</pre><button class="btn" data-action="admin-support-reply" data-id="${d.id}">답변하기</button></article>`).join('')||'<p>문의 없음</p>'}</div>`,true)})}
async function resolveReport(id, action){
 const ref=doc(db,'reports',id), r=(await getDoc(ref)).data();
 if(!r || !['reviewing','reviewed','hide'].includes(action))return;
 if(action==='hide'){
  const batch=writeBatch(db);
  if(r.kind==='question'&&!r.target.startsWith('q-demo'))batch.update(doc(db,'questions',r.target),{status:'hidden'});
  else if(r.kind==='book'&&liveBook(r.target))batch.update(doc(db,'books',r.target),{approved:false});
  else if(r.kind==='answer'){const [question,answer]=r.target.split('/');if(!question||!answer)return;batch.update(doc(db,'questions',question,'answers',answer),{status:'hidden'})}
  else return;
  batch.update(ref,{status:'reviewed'});await batch.commit();
 }else await updateDoc(ref,{status:action});
 toast('신고 상태를 저장했어요.');await adminPanel();
}
async function stopReportedMeeting(reportId){
 const r=(await getDoc(doc(db,'reports',reportId))).data();
 if(r?.kind!=='meeting')return;
 const ref=doc(db,'meetings',r.target);
 const m=(await getDoc(ref)).data();
 if(!m||!['confirmed','cancelled','completed'].includes(m.status))throw Error('종료할 수 있는 화상 멘토링이 없어요.');
 if(m.status==='confirmed'){
  await runTransaction(db,async tx=>{
   const current=(await tx.get(ref)).data();
   if(current?.status!=='confirmed')return;
   const bookRef=doc(db,'books',current.mentorUid);
   const book=(await tx.get(bookRef)).data();
   if(book?.busyMeetingId===r.target)tx.update(bookRef,{busyFrom:'',busyUntil:'',busyMeetingId:''});
   tx.update(ref,{status:'cancelled',updatedAt:serverTimestamp()});
  });
 }
 await videoMeeting.stop(r.target);
 toast('화상 멘토링을 종료했어요.');await adminPanel();
}
async function approveMentor(id,revision){if(!cloud.admin)return;await safe(async()=>{await runTransaction(db,async tx=>{const ref=doc(db,'mentorApplications',id),bref=doc(db,'books',id),a=(await tx.get(ref)).data(),old=await tx.get(bref);if(a?.status!=='pending')throw Error('현재 확인 대기 중인 신청이 아니에요.');if(String(a.updatedAt?.toMillis?.()||0)!==String(revision))throw Error('멘토가 신청서를 수정했어요. 관리 화면을 다시 열어 최신 내용을 확인해 주세요.');const data=bookFromMentor(a.profile,id,catalogClassCode(a.profile.category));if(old.exists())tx.update(bref,data);else tx.set(bref,{...data,color:cloud.books.length%6,slots:[],busyFrom:'',busyUntil:'',busyMeetingId:''});tx.update(ref,{status:'approved',reviewNote:'',reviewedAt:serverTimestamp()});});toast('책을 서가에 공개했어요. 기존 예약 일정은 유지됩니다.');adminPanel();})}
function requestMentorRevision(id,revision){openModal('책 보완 안내',`<form id="cloud-mentor-revision" data-id="${esc(id)}" data-revision="${esc(revision)}" class="modal-body"><label class="field"><span>멘토에게 전달할 보완 내용</span><textarea name="note" required maxlength="600" placeholder="어느 부분을 어떻게 보완하면 좋을지 적어주세요."></textarea></label><p class="form-error" id="revision-error" role="alert"></p><button class="btn primary" type="submit">보완 안내 보내기</button></form>`);}

document.addEventListener('click',e=>{const el=e.target.closest('[data-action]');if(!el)return;const {action,id,value}=el.dataset;const ownActions=['auth-mode','signout','send-real-verification','refresh-auth','reset-password','mentor-apply','admin-panel','cloud-report','cloud-meeting-status','cloud-review','admin-approve','admin-reject','admin-slots','admin-support-reply','meeting-join','cloud-info','admin-resolve-report','admin-stop-reported-meeting','personal-map','mentor-busy'];
 if(ownActions.includes(action)){e.preventDefault();e.stopImmediatePropagation();safe(async()=>{
  if(action==='auth-mode'){cloud.mode=value;render()}
  if(action==='signout'){await signOut(auth);toast('로그아웃했어요.')}
  if(action==='send-real-verification'&&cloud.user){await sendEmailVerification(cloud.user);toast('인증 메일을 보냈어요. 메일함을 확인해주세요.')}
  if(action==='refresh-auth'&&cloud.user){await reload(cloud.user);await cloud.user.getIdToken(true);await handleAuthState(cloud.user);state.account.verification=cloud.user.emailVerified?{method:'email'}:null;render();toast(cloud.user.emailVerified?'이메일 인증을 확인했어요.':'아직 인증 대기 중이에요.')}
  if(action==='reset-password'){const email=$('#cloud-auth-form [name="email"]')?.value;if(!email)throw Error('이메일을 먼저 입력해주세요.');await sendPasswordResetEmail(auth,email);toast('가입한 이메일이면 재설정 안내가 전송됩니다.')}
  if(action==='personal-map')await mindMap.open();
  if(action==='mentor-apply')mentorApplication();if(action==='mentor-busy'&&liveBook(cloud.user?.uid))openModal('나의 대여중 기간',`<form id="cloud-busy-form" class="modal-body"><p>잠시 멘토링이 어려운 기간을 알려주세요. 책은 계속 읽을 수 있어요.</p><label class="field"><span>대여중 종료일</span><input type="date" name="end" required min="${dayISO()}"></label><p id="busy-error" class="form-error"></p><button type="submit" class="btn primary">기간 저장</button></form>`);
  if(action==='admin-panel')await adminPanel();
  if(action==='admin-resolve-report'&&cloud.admin)await resolveReport(id,value);
  if(action==='admin-stop-reported-meeting'&&cloud.admin)await stopReportedMeeting(id);
  if(action==='cloud-report')reportCloud(value,id);
  if(action==='cloud-meeting-status'){if(value==='confirmed'){const m=cloud.meetings.find(x=>x.id===id),rows=m?autoGroup.groupFor(m):[];if(rows.some(r=>r.status==='confirmed')&&!window.confirm('기존 예약자를 포함해 '+rows.length+'명으로 확정하면 추가 모집이 끝납니다. 모두 신청했나요?'))return;
if((rows.length>1?rows.map(r=>r.id).join(','):'')!==(el.dataset.bundle||'')){toast('신청 인원이 변경됐어요. 다시 확인해 주세요.');render();return}}await meetingStatus(id,value);}
  if(action==='cloud-review')await reviewCloud(id);
  if(action==='admin-approve')await approveMentor(id,el.dataset.revision);
  if(action==='admin-reject'&&cloud.admin)requestMentorRevision(id,el.dataset.revision);
  if(action==='admin-slots'&&cloud.admin)openModal('멘토 일정 등록',`<form id="cloud-slots-form" class="modal-body" data-id="${id}"><label class="field"><span>다음 멘토링 시작 시각 (한국 시간)</span><input type="datetime-local" name="start" required></label><label class="field"><span>길이</span><select name="duration"><option value="20">20분</option><option value="30">30분</option><option value="45">45분</option><option value="60">최대 60분</option></select></label><p id="slots-error" class="form-error" role="alert"></p><button type="submit" class="btn primary">일정 저장</button></form>`);
  if(action==='admin-support-reply'&&cloud.admin)openModal('사서 답변',`<form id="cloud-support-reply-form" data-id="${id}" class="modal-body"><label class="field"><span>답변</span><textarea name="reply" required maxlength="1000"></textarea></label><p class="form-error" id="support-error"></p><button class="btn primary" type="submit">답변 저장</button></form>`);
  if(action==='meeting-join'&&loggedIn())videoMeeting.open(cloud.meetings.find(m=>m.id===id));
  if(action==='cloud-info')openModal('공개 시범 운영 안내',`<div class="modal-body"><p>회원가입·공개 질문·대화·멘토링 정보는 Firebase에 저장됩니다. 가입 이메일은 안전 대응용 연락처로 저장되며, 신고 처리 시 운영자만 확인할 수 있습니다. 일반 이용자에게는 공개되지 않습니다. 가상 멘토 예시는 읽기만 가능하며, 실제 멘토는 운영자 승인 후 참여합니다.</p><p>이메일 인증은 학생 재학이나 멘토 신원 확인을 대신하지 않습니다.</p></div>`);
 },'#auth-error');return}
 if(['meeting-role','accept','rental-period','pause','send-verification','confirm-reset','reset','verify-student'].includes(action)){e.preventDefault();e.stopImmediatePropagation();if(action==='verify-student')studentVerification();else toast('실제 계정에서는 역할 체험·가상 인증을 사용하지 않아요.');return}
 if(action==='read'&&id?.startsWith('own')){e.preventDefault();e.stopImmediatePropagation();return}
 if(action==='report'){e.preventDefault();e.stopImmediatePropagation();report(id)}
 if(action==='report-question'){e.preventDefault();e.stopImmediatePropagation();reportQuestion(id)}
},true);

document.addEventListener('submit',e=>{const f=e.target;if(!f.id.startsWith('cloud-')&&!['member-form','verification-form','mentor-profile-form','question-form','answer-form','chat-form','request-form','rental-form','consult-form','consult-reply-form','review-form','studio-form'].includes(f.id))return;e.preventDefault();e.stopImmediatePropagation();if(!f.reportValidity())return;const d=new FormData(f),s=k=>String(d.get(k)||'').trim();safe(async()=>{
 if(f.id==='cloud-auth-form'){
  if(cloud.mode==='signup'){const nickname=cleanText(s('nickname'),16);const result=await createUserWithEmailAndPassword(auth,s('email'),s('password'));await updateProfile(result.user,{displayName:nickname});await setDoc(doc(db,'users',result.user.uid),{nickname,role:'mentee',ageConfirmed:true,consentVersion:'2026-10-21',createdAt:serverTimestamp()});cloud.profile={nickname,role:'mentee'};state.account={nickname,role:'mentee',profile:{}};try{await sendEmailVerification(result.user);toast('계정을 만들었어요. 인증 메일을 확인해주세요.')}catch{toast('계정이 만들어졌어요. 내 계정에서 인증 메일을 다시 보내주세요.')}render()}
  else await signInWithEmailAndPassword(auth,s('email'),s('password'));return;
 }
 if(!loggedIn())return;
 if(f.id==='cloud-mentor-revision'&&cloud.admin){await runTransaction(db,async tx=>{const ref=doc(db,'mentorApplications',f.dataset.id),a=(await tx.get(ref)).data();if(a?.status!=='pending')throw Error('확인 대기 중인 신청에만 보완을 요청할 수 있어요.');if(String(a.updatedAt?.toMillis?.()||0)!==String(f.dataset.revision))throw Error('신청서가 수정되었어요. 최신 내용을 다시 확인해 주세요.');tx.update(ref,{status:'rejected',reviewNote:cleanText(s('note'),600),reviewedAt:serverTimestamp()});});toast('보완 안내를 전달했어요.');adminPanel();return}
 if(f.id==='cloud-busy-form'){const b=liveBook(cloud.user.uid);if(!b)throw Error('승인 멘토만 설정할 수 있어요.');if(b.busyMeetingId)throw Error('확정한 멘토링이 있어요. 멘토링 화면에서 먼저 일정을 조율해주세요.');if(!validDay(s('end'))||s('end')<dayISO())throw Error('오늘 이후 날짜를 골라주세요.');await updateDoc(doc(db,'books',b.id),{busyFrom:dayISO(),busyUntil:s('end'),busyMeetingId:''});closeModal();toast('대여중 기간을 저장했어요.');return}if(f.id==='cloud-question-form'){const q=await addDoc(collection(db,'questions'),{uid:cloud.user.uid,author:cloud.profile.nickname,title:cleanText(s('title'),80),body:cleanText(s('body'),1500),concern:s('concern'),field:s('field'),status:'public',answerCount:0,lastAnswerId:'',created:Date.now(),createdAt:serverTimestamp()});closeModal();toast('공개 질문을 등록했어요.');return}
 if(f.id==='cloud-answer-form'){const own=cloud.books.find(b=>b.ownerUid===cloud.user.uid);const answerRef=doc(collection(db,'questions',f.dataset.id,'answers')),batch=writeBatch(db);batch.set(answerRef,{uid:cloud.user.uid,author:own?.name||cloud.profile.nickname,body:cleanText(s('body'),1200),bookId:own?.id||'',status:'public',created:Date.now(),createdAt:serverTimestamp()});batch.update(doc(db,'questions',f.dataset.id),{answerCount:increment(1),lastAnswerId:answerRef.id});await batch.commit();f.reset();questionDetail(f.dataset.id);return}
 if(f.id==='cloud-report-form'){const reporter=cloud.user;const reportRef=await addDoc(collection(db,'reports'),{uid:cloud.user.uid,kind:f.dataset.kind,target:f.dataset.target,targetUid:s('targetUid'),reason:s('reason'),detail:s('detail').slice(0,600),status:'open',createdAt:serverTimestamp()});if(d.get('hide')){if(f.dataset.kind==='book')state.blocked.push(f.dataset.target);if(f.dataset.kind==='question')state.hiddenQuestions.push(f.dataset.target);persist()}closeModal();render();toast('신고가 접수됐어요. 사서에서 처리 상태를 볼 수 있어요.');loadSupport();
 const notification=await notifyReport(reporter,reportRef.id);
 if(cloud.user?.uid===reporter.uid)toast(notification==='accepted'?'신고 접수 완료 · 운영자에게 메일 알림을 요청했어요.':notification==='unconfigured'?'신고는 저장됐어요. 운영자 메일 알림은 연결 준비 중이에요.':'신고는 저장됐지만 메일 알림 요청에 실패했어요. 사서에서 접수 상태를 확인해 주세요.');return}
 if(f.id==='cloud-message-form'){await f.sendMessage();return}
 if(f.id==='cloud-meeting-form'){const b=liveBook(f.dataset.mentor),slot=b&&(await mentorSchedule.list(b)).find(x=>x.id===s('slot'));if(!slot||new Date(slot.start).getTime()<=Date.now()||!mentorSchedule.stateFor(b,slot).open)throw Error('시간을 다시 선택해주세요.');if(cloud.meetings.some(m=>m.menteeUid===cloud.user.uid&&m.mentorUid===b.id&&m.slotId===slot.id&&m.status==='requested'))throw Error('이미 신청한 시간이에요.');await weekly.apply({flexible:true,participants:[cloud.user.uid,b.id],menteeUid:cloud.user.uid,mentorUid:b.id,bookId:b.id,slotId:slot.id,slotLabel:slot.label,meetingDate:slot.date,topic:cleanText(s('topic'),100),question:s('question')?cleanText(s('question'),500):'',status:'requested',createdAt:serverTimestamp()});closeModal();toast('멘토링을 신청했어요. 멘토 수락을 기다려주세요.');return}
 if(f.id==='cloud-review-form'){
  const m=cloud.meetings.find(x=>x.id===f.dataset.id);
  if(!forReader(m,cloud.user.uid))throw Error('완료한 내 멘토링에만 책갈피를 남길 수 있어요.');
  const data={rating:Number(s('rating')),summary:cleanText(s('summary'),1200),nextGoal:cleanText(s('nextGoal'),400),publicNote:s('publicNote')?cleanText(s('publicNote'),300):'',publicConsent:!!d.get('publicConsent')};
  if(m.kind==='group'||m.status!=='completed'||!f.elements.rating){data.rating=0;data.publicConsent=false;data.publicNote=''}else if(![1,2,3,4,5].includes(data.rating))throw Error('만족도를 골라주세요.');
  if(data.publicConsent&&!data.publicNote)throw Error('공개할 후기를 적거나 공개 동의를 해제해주세요.');
  const submit=f.querySelector('[type="submit"]');submit.disabled=true;
  try{await saveActivityBookmark(m,data)}finally{if(submit.isConnected)submit.disabled=false}
  return;
 }
 if(f.id==='cloud-support-form'){await addDoc(collection(db,'support'),{uid:cloud.user.uid,topic:s('topic'),body:cleanText(s('body'),1000),status:'open',reply:'',createdAt:serverTimestamp()});f.reset();toast('사서에게 문의를 접수했어요.');loadSupport();return}
 if(f.id==='cloud-support-reply-form'&&cloud.admin){await updateDoc(doc(db,'support',f.dataset.id),{reply:cleanText(s('reply'),1000),status:'answered'});closeModal();toast('답변을 저장했어요.');return}
 if(f.id==='cloud-slots-form'&&cloud.admin){const start=s('start'),iso=new Date(start+'+09:00');if(iso.getTime()<=Date.now())throw Error('미래 시간을 골라주세요.');const id=String(iso.getTime()),duration=Number(s('duration')),slot={id,start:iso.toISOString(),startsAt:iso.getTime(),date:start.slice(0,10),duration,label:`${iso.toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})} · ${duration}분`};await updateDoc(doc(db,'books',f.dataset.id),{slots:[slot]});closeModal();toast('온라인 미팅 시간을 등록했어요.');return}
 if(f.id==='studio-form'){captureDraft();persist();toast('초안을 내 계정에 저장했어요. 공개하려면 내 계정에서 멘토 확인 신청을 해주세요.');return}
 throw Error('이 기능은 내 계정의 실제 신청·문의 화면에서 이용해주세요.');
 },({'cloud-auth-form':'#auth-error','cloud-mentor-revision':'#revision-error','cloud-question-form':'#question-error','cloud-answer-form':'#answer-error','cloud-report-form':'#report-error','cloud-message-form':'#chat-error','cloud-meeting-form':'#meeting-error','cloud-review-form':'#review-error','cloud-support-form':'#support-error','cloud-support-reply-form':'#support-error','cloud-slots-form':'#slots-error','cloud-busy-form':'#busy-error'})[f.id]);},true);
async function loadSupport(){
 const uid=cloud.user?.uid, host=$('#support-history');
 if(page!=='help'||!uid||!host)return;
 await safe(async()=>{
  const [support,reports]=await Promise.all(['support','reports'].map(name=>getDocs(fsQuery(collection(db,name),where('uid','==',uid),limit(30)))));
  if(!host.isConnected||cloud.user?.uid!==uid)return;
  const tickets=support.docs.map(d=>d.data()).map(t=>`<article><h3>${esc(t.topic)}</h3><p>${esc(t.body)}</p><p><b>사서 답변</b> ${esc(t.reply||'확인 대기 중')}</p></article>`).join('');
  const statusList=reports.docs.map(d=>d.data())
   .sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0))
   .map(r=>`<article><strong>${esc(r.reason)}</strong><p>${reportLabel(r.status)}</p></article>`).join('');
  host.innerHTML=(tickets||'아직 문의가 없어요.')+'<h3>내가 보낸 신고</h3>'+(statusList||'아직 신고 내역이 없어요.');
 });
}
const finalRender=render;render=()=>{finalRender();loadSupport();unread.sync()};
const liveMentorPanel=mentorProfilePanel;
mentorProfilePanel=b=>{if(!b.ownerUid)return liveMentorPanel(b);const p=mentorInfo(b);return `<section class="life-book"><h3>나를 소개하는 인생책</h3><strong>${esc(p.lifeBook||'첫 멘토링에 함께 골라요')}</strong><p>${esc(p.lifeReason||'')}</p></section><section class="mentor-profile-panel"><span class="live-tag">운영자 확인·승인 멘토</span><h3>${esc(b.name)}</h3><p>${esc(p.school)} · ${esc(p.department)} · ${esc(p.year)}</p><p>${esc(p.intro)}</p><h4>함께 나눌 경험</h4><p>${esc(p.experience)}</p></section>${availabilityPanel(b)}`};
const originalPortrait=readerPortrait;
readerPortrait=b=>b.ownerUid?`<figure class="reader-portrait"><div class="portrait-placeholder">${icon('user')}<span>사진 준비 중</span></div><figcaption>운영자가 확인한 멘토</figcaption></figure>`:originalPortrait(b);
onboarding=()=>openModal('원주도서관에 오신 걸 환영해요',`<div class="modal-body"><h3 class="onboarding-title">지금, 어떤 이야기가<br>궁금한가요?</h3><p>마음에 드는 책과 다른 친구들의 질문부터 읽어보세요.</p><div class="role-options"><button class="role-option" data-action="choose-role" data-value="mentee">${icon('book')}<strong>이야기를 읽고 싶어요</strong><span>관심 분야를 골라요.</span></button><button class="role-option" data-action="choose-role" data-value="mentor">${icon('pen')}<strong>경험을 나누고 싶어요</strong><span>책을 읽고 멘토 참여를 준비해요.</span></button></div><button class="skip-onboarding" data-action="skip-onboarding">아직 잘 모르겠어요 · 먼저 둘러볼게요</button><p class="private-note">가상 인물 예시는 읽기만 가능해요. 글 작성과 실제 대화는 이메일 인증 후 이용해요.</p></div>`);
const originalInterests=interests;
interests=role=>{originalInterests(role);const options=$('.interest-options');if(options)options.innerHTML=shelfGroups.map(g=>{const names=g.codes.map(code=>classifications.find(c=>c.code===code)?.name).filter(Boolean),active=names.some(n=>selectedInterests.includes(n));return `<button class="chip ${active?'active':''}" data-action="interest-group" data-value="${g.id}" aria-pressed="${active}">${esc(g.name)}</button>`}).join('')+`<button class="chip ${selectedInterests.includes('분야 탐색 중')?'active':''}" data-action="interest" data-value="분야 탐색 중">아직 모르겠어요</button>`};
document.addEventListener('click',e=>{const el=e.target.closest('[data-action]');if(!el)return;const {action,id,value}=el.dataset;if(action==='interest-group'){const g=shelfGroups.find(x=>x.id===value),names=g.codes.map(c=>classifications.find(x=>x.code===c)?.name).filter(Boolean),active=names.some(n=>selectedInterests.includes(n));selectedInterests=active?selectedInterests.filter(n=>!names.includes(n)):[...new Set([...selectedInterests,...names])];el.classList.toggle('active',!active);el.setAttribute('aria-pressed',!active)}if(['save','save-reader','save-question','save-draft','preview-draft'].includes(action)&&!loggedIn(false)){e.preventDefault();e.stopImmediatePropagation()}if(action==='filter'){e.preventDefault();e.stopImmediatePropagation();discovery.group=shelfGroups.find(g=>g.codes.includes(value))?.id||'open';render()}},true);
const mindMap=installMindMap({
 openModal,getUser:()=>cloud.user,escape:esc,login:()=>loggedIn(),
 read:async uid=>(await getDoc(doc(db,'users',uid,'mindMaps','personal'))).data()?.graph,
 write:(uid,graph,previous)=>runTransaction(db,async tx=>{
  const ref=doc(db,'users',uid,'mindMaps','personal');
  if((await tx.get(ref)).data()?.graph!==previous)throw Error('다른 화면에서 마인드맵이 바뀌었어요. 닫았다가 다시 열어주세요.');
  tx.set(ref,{graph,updatedAt:serverTimestamp()});
 })
});
const activityBookmarks=installActivityBookmarks(cloud,reviewCloud,rerender);
installLibraryRefresh();
installSimpleLibrary();
const mentorSchedule=installMentorSchedule({onSnapshot,writeBatch,cloud,liveBook,loggedIn,safe,db,doc,collection,getDocs,getDoc,setDoc,updateDoc,fsQuery,where,serverTimestamp,requirePhoto:uid=>mentorPhoto.requirePhoto(uid)});
const mentorPhoto=installMentorPhoto({cloud,db,doc,getDoc,setDoc,serverTimestamp,esc});
installUIMotion();
const legacyAdminPanel=adminPanel;
const adminDashboard=installAdminDashboard({cloud,db,collection,onSnapshot,doc,getDoc,esc,reportLabel,legacyPanel:legacyAdminPanel});
adminPanel=()=>adminDashboard.open();
if(!state.onboarded)onboarding();
document.addEventListener('input',e=>{if(!e.target.closest('#cloud-question-form'))return;const d=new FormData($('#cloud-question-form')),term=plain(d.get('title')),qs=questionsVisible().map(q=>({q,score:(q.concern===d.get('concern')?1:0)+(term&&plain(q.title+q.body).includes(term)?5:0)})).sort((a,b)=>b.score-a.score).slice(0,2);$('#cloud-similar').innerHTML='<strong>먼저 읽어볼 질문</strong>'+qs.map(({q})=>`<button type="button" data-action="open-question" data-id="${q.id}">${esc(q.title)}</button>`).join('')+'<small>단어와 고민 태그로 찾은 질문이에요.</small>'});
render();

window.libraryReady=true; document.querySelector('#connection-loading')?.remove();
