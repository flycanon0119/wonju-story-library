import {storyMarkup,mentorFactsMarkup} from './book-content.js';
// Progressive disclosure: retain existing actions and account permissions.
import { installSearchNavigation } from './search-navigation.js';
export function installSimpleLibrary(){
 let spaceTab='books';
 const originalTools=searchTools;
 const filterKeys=['group','concern','school','department'];
 const defaults={group:'all',concern:'전체',school:'전체',department:'전체'};
 const selections=()=>filterKeys.filter(k=>discovery[k]!==defaults[k]);
 installSearchNavigation(()=>{spaceTab='books';});
 searchTools=()=>{
  if(page!=='library')return originalTools();
  const selected=selections();
  return `<section class="simple-search" aria-label="사람책 검색"><div class="simple-search-row"><form id="discovery-form" role="search"><label class="search">${icon('search')}<input name="search" aria-label="사람책 검색" placeholder="궁금한 이야기 찾기" value="${esc(discovery.text)}"><button type="submit" aria-label="검색">${icon('search')}</button></label></form><button class="btn filter-launch" data-simple="filters">필터${selected.length?` <span>${selected.length}</span>`:''}</button></div>${selected.length?`<div class="active-filter-tags">${selected.map(k=>`<button data-clear-filter="${k}" aria-label="${esc(k==='group'?(fieldGroup(discovery[k])?.name||discovery[k]):discovery[k])} 필터 해제">${esc(k==='group'?(fieldGroup(discovery[k])?.name||discovery[k]):discovery[k])} ×</button>`).join('')}<button data-action="discovery-reset">초기화</button></div>`:''}</section>`;
 };
 const oldLibrary=library;
 library=()=>{discovery.scope='books';return oldLibrary()};mobileLibrary=library;
 const oldCurated=curatedShelf;
 curatedShelf=()=>{const t=document.createElement('template');t.innerHTML=oldCurated();t.content.querySelector('.concern-picks')?.remove();return t.innerHTML};
 function filters(){
  const all=allBooks().filter(b=>!state.blocked.includes(b.id));
  const opts=key=>[...new Set(all.map(b=>mentorInfo(b)[key]).filter(Boolean))];
  openModal('어떤 책을 찾고 있나요?',`<form id="simple-filters" class="modal-body simple-filter-form"><label class="field"><span>분야</span><select name="group"><option value="all">모든 분야</option>${[...shelfGroups,openShelfGroup].map(g=>`<option value="${g.id}" ${g.id===discovery.group?'selected':''}>${g.number?g.number+' ':''}${esc(g.name)}</option>`).join('')}</select></label><label class="field"><span>고민</span><select name="concern">${['전체',...concernOptions].map(v=>`<option ${v===discovery.concern?'selected':''}>${esc(v)}</option>`).join('')}</select></label><details class="simple-school" ${discovery.school!=='전체'||discovery.department!=='전체'?'open':''}><summary>학교·학과로 더 좁히기</summary>${[['school','학교'],['department','학과']].map(([k,n])=>`<label class="field"><span>${n}</span><select name="${k}">${['전체',...opts(k)].map(v=>`<option ${v===discovery[k]?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`).join('')}</details><details class="simple-classification"><summary>분류번호 안내 · 000–500</summary>${shelfGroups.map(g=>`<p><strong>${g.number} ${esc(g.name)}</strong><br>${esc(g.hint)}</p>`).join('')}</details><div class="actions"><button type="button" class="btn" data-simple="reset-filter-form">선택 초기화</button><button class="btn primary" type="submit">이 조건으로 보기</button></div></form>`);
 }
 const oldRead=readBook;
 readBook=id=>{
  oldRead(id);const dialog=document.querySelector('#dialog'),body=dialog.querySelector('.library-reader');if(!body)return;
  body.querySelector('.reader-journey')?.remove();body.querySelector('.activity-bookmark-jump')?.remove();
  const intro=body.querySelector('.reader-intro');
  const nav=document.createElement('nav');nav.className='simple-tabs reader-tabs';nav.setAttribute('aria-label','사람책 내용');
  const groups=[['story','이야기'],['person','멘토 소개'],['meeting','멘토링 시간']];
  const safety=document.createElement('div');safety.className='reader-safety-shortcuts';safety.innerHTML=`<button type="button" data-action="help">사서에게 도움 요청</button><button type="button" data-action="report" data-id="${esc(id)}">이 책 신고</button>`;intro.after(safety);
  nav.innerHTML=groups.map(([key,label],i)=>`<button type="button" data-reader-tab="${key}" aria-pressed="${!i}">${label}</button>`).join('');intro.after(nav);nav.before(safety);
  const panels={};groups.forEach(([key])=>{const s=document.createElement('section');s.dataset.readerPanel=key;s.hidden=key!=='story';s.className='simple-reader-panel';panels[key]=s;nav.after(s)});
  const put=(selector,key)=>body.querySelectorAll(selector).forEach(el=>panels[key].append(el));
  const book=getBook(id);
  const heading=dialog.querySelector('.modal-head');
  if(book && heading){
   const hue=Number(book.color);
   heading.classList.add('reader-binding','cover-'+(Number.isInteger(hue)&&hue>=0&&hue<=5?hue:0),bookBinding(id));
   const ink=getComputedStyle(heading);
   body.style.setProperty('--reader-cloth',ink.backgroundColor);
   body.style.setProperty('--reader-ink',ink.color);
  }
  if(book?.ownerUid){
   const p=mentorInfo(book);
   body.querySelectorAll('.life-book,.chapter').forEach(el=>el.remove());
   panels.story.innerHTML=storyMarkup(p,esc);
   const profilePanel=body.querySelector('.mentor-profile-panel');
   if(profilePanel)profilePanel.innerHTML='<h3>'+esc(book.name)+'</h3>'+mentorFactsMarkup(p,esc);
  }else put('.life-book,.chapter','story');
  put('.reader-profile-details,.reader-reviews,.book-questions','person');
  const profile=panels.person.querySelector('details');if(profile){const panel=profile.querySelector('.mentor-profile-panel');if(panel)profile.replaceWith(panel);}
  put('.availability-panel,.rental-panel,.book-boundary','meeting');
  const timePanel=panels.meeting.querySelector('.availability-panel');if(timePanel)panels.meeting.prepend(timePanel);
  const bookmarks=body.querySelector('#activity-bookmarks-in-book');if(bookmarks){const details=document.createElement('details');details.className='simple-bookmarks';details.innerHTML='<summary>이 책에 남긴 나만의 책갈피</summary>';details.append(bookmarks);panels.story.append(details);}
  // The original save/apply buttons and safety controls remain visible outside tabs.
 };
 const oldShelf=shelf;
 shelf=()=>{
  const t=document.createElement('template');t.innerHTML=oldShelf();
  const nav=t.content.querySelector('.personal-nav');
  if(nav){nav.className='simple-tabs personal-tabs';nav.setAttribute('aria-label','내 공간 보기');nav.innerHTML=[['books','book','담은 책'],['bookmarks','bookmark','책갈피'],['map','spark','마인드맵']].map(([key,ic,label])=>`<button type="button" data-space-tab="${key}" aria-pressed="${spaceTab===key}">${icon(ic)}${label}</button>`).join('');}
  for(const [key,sel] of [['books','.personal-saved'],['bookmarks','.activity-bookmark-shelf'],['map','.personal-map-card']]){const section=t.content.querySelector(sel);if(section){section.dataset.spacePanel=key;section.hidden=spaceTab!==key;}}
  const links=t.content.querySelector('.personal-account-links');if(links){const d=document.createElement('details');d.className='simple-account';d.innerHTML='<summary>회원증·내 책 관리</summary>';links.before(d);d.append(links);}
  return t.innerHTML;
 };
 document.addEventListener('submit',e=>{if(e.target.id!=='simple-filters')return;e.preventDefault();const data=new FormData(e.target);for(const k of filterKeys)discovery[k]=String(data.get(k)||defaults[k]);closeModal();render();document.querySelector('.filter-launch')?.focus();});
 document.addEventListener('click',e=>{
  const el=e.target.closest('[data-simple],[data-clear-filter],[data-reader-tab],[data-space-tab]');if(!el)return;
  if(el.dataset.simple==='filters')filters();
  if(el.dataset.simple==='reset-filter-form'){const f=el.closest('form');for(const k of filterKeys)f.elements[k].value=defaults[k];}
  if(el.dataset.clearFilter){discovery[el.dataset.clearFilter]=defaults[el.dataset.clearFilter];render();document.querySelector('.filter-launch')?.focus();}
  if(el.dataset.readerTab){const key=el.dataset.readerTab;document.querySelectorAll('[data-reader-panel]').forEach(p=>p.hidden=p.dataset.readerPanel!==key);document.querySelectorAll('[data-reader-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b===el)));}
  if(el.dataset.spaceTab){spaceTab=el.dataset.spaceTab;document.querySelectorAll('[data-space-panel]').forEach(p=>p.hidden=p.dataset.spacePanel!==spaceTab);document.querySelectorAll('[data-space-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b===el)));}
 });
}
