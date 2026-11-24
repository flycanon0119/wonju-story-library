// Presentation only: preserve authenticated actions, stored records, and live booking permissions.
export function installLibraryRefresh() {
  const sprout = `<svg class="library-sprout" viewBox="0 0 100 100" fill="none" aria-hidden="true"><path d="M17 65Q34 57 50 69Q67 57 84 65V86Q67 78 50 89Q33 78 17 86Z" fill="#e6eadb" stroke="currentColor" stroke-width="2"/><path d="M50 69V89M50 63V37M50 48C31 49 25 32 27 23C43 24 53 33 50 48Z" stroke="currentColor" stroke-width="2"/><path d="M50 38C49 24 62 17 75 18C74 32 64 39 50 38Z" fill="#d8e4b9" stroke="currentColor" stroke-width="2"/><circle cx="82" cy="46" r="4" fill="#e4b595"/></svg>`;
  library = () => `<section class="discovery-welcome library-welcome"><div><span class="eyebrow">원주도서관 · 청소년 멘토링</span><h1>관심 있는 분야의 멘토를 만나보세요.</h1><p>관심 있는 사람책을 골라 읽고, 앱 안에서 화상 멘토링을 신청하세요.</p></div>${sprout}</section>${searchTools()}<div id="discovery-results">${discoveryResults()}</div>`;
  mobileLibrary = library;
  const oldTools = searchTools;
  searchTools = () => oldTools().replace('궁금한 분야나 고민을 검색해요','어떤 이야기가 궁금한가요?');
  const oldCuration = curatedShelf;
  curatedShelf = () => oldCuration().replace('CURATED FOR YOU','마음이 가는 책을 꺼내보세요');
  // Keep all existing reading controls and handlers; only rearrange the reading order.
  const oldRead = readBook;
  readBook = id => {
    oldRead(id);
    const dialog=document.querySelector('#dialog');
    const intro=dialog.querySelector('.reader-with-portrait');
    if(!intro)return;
    const body=intro.parentElement;
    body.classList.add('library-reader');
    intro.insertAdjacentHTML('afterend',`<nav class="reader-journey" aria-label="책 안에서 이동"><button type="button" data-reader-section="life">인생책</button><button type="button" data-reader-section="story">경험 이야기</button><button type="button" data-reader-section="meeting">멘토링 안내</button></nav>`);
    const availability=body.querySelector('.availability-panel');
    const boundary=body.querySelector('.book-boundary');
    if(availability&&boundary)boundary.after(availability);
    const profile=body.querySelector('.mentor-profile-panel');
    if(profile){const details=document.createElement('details');details.className='reader-profile-details';const summary=document.createElement('summary');summary.textContent='멘토의 소속과 경험 더 보기';profile.before(details);details.append(summary,profile);}
    const tags=body.querySelector('.reader-tags');
    if(tags){const seen=new Set();[...tags.children].forEach(tag=>{const key=tag.textContent.replace(/[#🌿\s]/gu,'');if(seen.has(key))tag.remove();else seen.add(key);});}
    const apply=body.querySelector('[data-action="book-request"]');
    if(apply&&!apply.disabled)apply.innerHTML='멘토링 신청';
    body.querySelectorAll('.chapter .small-label').forEach((label,i)=>label.textContent=['관심이 시작된 순간','고민하고 배운 것','지금 이어가는 이야기'][i]||'나의 경험');
  };
  const oldShelf=shelf;
  shelf=()=>{
    const template=document.createElement('template');template.innerHTML=oldShelf();
    const fragment=template.content;
    const heading=fragment.querySelector('.page-heading');
    if(heading)heading.innerHTML='<div class="eyebrow">나의 관심사가 자라는 곳</div><h1>나의 작은 서재</h1><p>담아둔 이야기와 멘토링의 힌트를 이어보세요.</p>';
    const links=fragment.querySelector('.my-space-links');
    const bookmarks=fragment.querySelector('.activity-bookmark-shelf');
    const meta=fragment.querySelector('.result-meta');
    const saved=document.createElement('section');saved.className='personal-saved';saved.id='personal-saved';
    saved.innerHTML=`<div class="section-line"><div><span class="eyebrow">다시 읽고 싶은 이야기</span><h2>${icon('book')} 담은 책</h2></div></div>`;
    if(meta){let next=meta.nextSibling;while(next){const following=next.nextSibling;saved.append(next);next=following;}saved.querySelector('.section-line').after(meta);fragment.append(saved);}
    if(bookmarks){bookmarks.id='personal-bookmarks';fragment.append(bookmarks);}
    const map=document.createElement('section');map.className='personal-map-card';map.innerHTML=`<div class="map-card-art" aria-hidden="true">${sprout}</div><div><span class="eyebrow">내가 발견한 관심사</span><h2>나만의 마인드맵</h2><p>좋아하는 것과 해보고 싶은 일을<br>나만의 가지로 이어보세요.</p><button class="btn primary" data-action="personal-map">마인드맵 펼치기</button></div>`;fragment.append(map);
    if(links){links.querySelector('[data-action="personal-map"]')?.remove();links.classList.add('personal-account-links');fragment.append(links);}
    heading?.insertAdjacentHTML('afterend',`<nav class="personal-nav" aria-label="내 공간 바로가기"><button data-space-section="personal-saved">${icon('book')}담은 책</button><button data-space-section="personal-bookmarks">${icon('bookmark')}책갈피</button><button data-action="personal-map">${icon('spark')}마인드맵</button></nav>`);
    return template.innerHTML;
  };
  document.addEventListener('click',e=>{
    const reader=e.target.closest('[data-reader-section]');
    const space=e.target.closest('[data-space-section]');
    let target;
    if(reader)target=document.querySelector('#dialog '+({life:'.life-book',story:'.chapter',meeting:'.availability-panel'}[reader.dataset.readerSection]));
    if(space)target=document.getElementById(space.dataset.spaceSection);
    if(target){target.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});target.setAttribute('tabindex','-1');target.focus({preventScroll:true});}
  });
}
