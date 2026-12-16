// Shared by the reader and author preview; raw manuscripts stay unchanged.
export function storyMarkup(p,esc){
 const chapter=(title,text)=>text?`<section class="chapter"><h3>${title}</h3><p class="preserve-lines">${esc(text)}</p></section>`:'';
 return chapter('나의 이야기를 시작하며',p.intro)+
  (p.lifeBook||p.lifeReason?`<section class="life-book"><h3>나를 소개하는 인생책</h3><strong>${esc(p.lifeBook||'')}</strong><p class="preserve-lines">${esc(p.lifeReason||'')}</p></section>`:'')+
  chapter('내가 겪고 배운 것',p.experience);
}
export function mentorFactsMarkup(p,esc){
 return `<dl class="mentor-basic-facts">${[['소속',p.school],['전공·하는 일',p.department],['학년·경력',p.year]].filter(([,v])=>v).map(([label,value])=>`<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
}
