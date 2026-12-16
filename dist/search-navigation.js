export function installSearchNavigation(resetSpace) {
 const dirty = new Set();
 function resetDiscovery(){Object.assign(discovery,{text:'',group:'all',concern:'전체',school:'전체',department:'전체',scope:'books',browse:false,order:'recent'});}
 function hide(){const panel=document.getElementById('search-book-suggestions');if(panel)panel.hidden=true;document.querySelector('#discovery-form input')?.setAttribute('aria-expanded','false');}
 function suggest(input){
  if(page!=='library')return;
  const panel=document.getElementById('search-book-suggestions');if(!panel)return;
  const term=input.value.trim().toLocaleLowerCase();
  const registered=allBooks().filter(b=>b.ownerUid&&!state.blocked.includes(b.id));
  const list=registered.filter(b=>!term||[b.title,b.name,b.category,...(b.tags||[])].join(' ').toLocaleLowerCase().includes(term)).slice(0,4);
  panel.innerHTML='<p class="search-suggestion-heading">'+(term?'찾고 있는 사람책':'이런 사람책은 어때요?')+'</p>'+list.map(b=>`<button type="button" class="search-book-suggestion" data-suggest-book="${esc(b.id)}"><span class="suggest-book-icon" aria-hidden="true">${icon('book')}</span><span><strong>${esc(b.title)}</strong><small>${esc(b.name)} · ${esc(groupOf(b).name)}</small></span>${icon('arrow')}</button>`).join('')+(!list.length?'<p class="search-suggestion-empty">'+(registered.length?'일치하는 사람책이 없어요. 다른 단어로 찾아보세요.':'등록된 사람책이 아직 없어요.')+'</p>':'');
  panel.hidden=false;input.setAttribute('aria-expanded','true');
 }
 function decorate(){
  if(page!=='library')return;
  const form=document.getElementById('discovery-form'),input=form?.querySelector('input');
  if(!input||form.querySelector('[data-search-clear]'))return;
  const clear=document.createElement('button');clear.type='button';clear.dataset.searchClear='';clear.className='search-clear';clear.setAttribute('aria-label','검색어 지우기');clear.textContent='×';clear.hidden=!input.value;
  input.after(clear);input.autocomplete='off';input.setAttribute('aria-controls','search-book-suggestions');input.setAttribute('aria-expanded','false');
  const panel=document.createElement('div');panel.id='search-book-suggestions';panel.className='search-book-suggestions';panel.hidden=true;panel.setAttribute('role','region');panel.setAttribute('aria-label','등록된 사람책 검색 제안');
  form.closest('.simple-search-row').after(panel);
  const empty=document.querySelector('#discovery-results .no-results');
  if(empty){empty.textContent='조건에 맞는 사람책이 없어요.';const reset=document.createElement('button');reset.type='button';reset.className='btn';reset.dataset.action='discovery-reset';reset.textContent='검색 초기화';empty.after(reset);}
 }
 // All renders, including authentication updates, use the same controls.
 const oldRender=render;
 render=()=>{oldRender();decorate();};
 document.addEventListener('focusin',e=>{if(e.target.matches('#discovery-form input'))suggest(e.target);});
 document.addEventListener('focusout',e=>{if(e.target.closest('.simple-search')&&!e.relatedTarget?.closest('.simple-search'))hide();});
 document.addEventListener('input',e=>{
  if(e.target.matches('#discovery-form input')){const clear=document.querySelector('[data-search-clear]');if(clear)clear.hidden=!e.target.value;suggest(e.target);return;}
  if(e.target.matches('input,textarea')&&!e.target.closest('[role="search"],#simple-filters,#board-search-form'))dirty.add(e.target);
 });
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&e.target.closest('.simple-search')){hide();e.stopPropagation();}
  if(e.key==='ArrowDown'&&e.target.matches('#discovery-form input')){suggest(e.target);const next=document.querySelector('.search-book-suggestion');if(next){e.preventDefault();next.focus();}}
 });
 document.addEventListener('pointerdown',e=>{if(e.target.closest('.search-book-suggestion'))e.preventDefault();else if(!e.target.closest('.simple-search'))hide();});
 document.addEventListener('click',e=>{
  if(e.target.matches('#discovery-form input'))suggest(e.target);
  const clear=e.target.closest('[data-search-clear]');
  if(clear){e.preventDefault();discovery.text='';render();document.querySelector('#discovery-form input')?.focus();return;}
  const book=e.target.closest('[data-suggest-book]');
  if(book){e.preventDefault();hide();readBook(book.dataset.suggestBook);return;}
  const link=e.target.closest('.bottom-nav a,.sidebar nav a,.mobile-brand,.sidebar > a');
  if(!link||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
  const target=link.getAttribute('href')?.slice(1);
  if(!['library','community','shelf','meetings','help','studio'].includes(target))return;
  e.preventDefault();e.stopImmediatePropagation();
  const unsaved=[...dirty].some(el=>el.isConnected&&el.value!==el.defaultValue);
  if(unsaved&&!confirm('작성 중인 내용이 있어요. 이 화면을 나가면 저장되지 않은 내용이 사라질 수 있어요. 이동할까요?'))return;
  dirty.clear();hide();
  if(document.getElementById('dialog').open)closeModal();
  if(target==='library'||target==='community')resetDiscovery();
  if(target==='community'){communityTab='questions';boardQuery='';boardConcern='전체';}
  if(target==='shelf')resetSpace();
  if(target==='meetings')meetingRole='mentee';
  if(page===target){render();window.scrollTo({top:0,behavior:'instant'});document.getElementById('main')?.focus({preventScroll:true});}
  else location.hash=target;
 },true);
}
