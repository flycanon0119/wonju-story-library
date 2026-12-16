// Presentation feedback only. Original actions, permissions and persistence run unchanged.
export function installUIMotion(){
 const preference=matchMedia('(prefers-reduced-motion: reduce)'),running=new Set();
 function animate(el,frames,options={}){
  if(!el?.isConnected||preference.matches||!el.animate)return;
  el.getAnimations().forEach(a=>a.cancel());
  const animation=el.animate(frames,{duration:220,easing:'cubic-bezier(.2,.75,.25,1)',...options});
  running.add(animation);const done=()=>running.delete(animation);animation.finished.then(done,done);return animation;
 }
 preference.addEventListener('change',()=>{if(preference.matches){running.forEach(a=>a.cancel());running.clear();}});
 let bookOpening=false;
 const previousRead=readBook;
 readBook=id=>{bookOpening=true;try{const result=previousRead(id);markers();return result}finally{bookOpening=false}};
 const previousOpen=openModal;
 openModal=(...args)=>{
  if (typeof finishShelfLoan==='function') finishShelfLoan(false);
  const result=previousOpen(...args),dialog=document.querySelector('#dialog');
  if(bookOpening && typeof startShelfLoan==='function' && startShelfLoan(dialog)) return result;
  animate(dialog,bookOpening?[
   {opacity:0,transform:'perspective(1000px) translateY(18px) rotateY(-4deg) scale(.97)'},
   {opacity:1,transform:'perspective(1000px) translateY(0) rotateY(0deg) scale(1)'}
  ]:[{opacity:0,transform:'translateY(14px) scale(.985)'},{opacity:1,transform:'translateY(0) scale(1)'}],{duration:bookOpening?280:200});
  return result;
 };
 const previousToast=toast;
 toast=message=>{previousToast(message);animate(document.querySelector('#toast'),[{opacity:0,translate:'0 8px'},{opacity:1,translate:'0 0'}],{duration:180});};
 function marker(nav){
  const selected=nav?.querySelector('[aria-pressed="true"]');if(!selected)return;
  const base=nav.getBoundingClientRect(),rect=selected.getBoundingClientRect();
  nav.style.setProperty('--tab-left',(rect.left-base.left)+'px');nav.style.setProperty('--tab-width',rect.width+'px');nav.dataset.motionReady='true';
 }
 function markers(){document.querySelectorAll('.simple-tabs').forEach(marker);}
 const previousRender=render;render=(...args)=>{const result=previousRender(...args);markers();return result;};
 window.addEventListener('resize',markers,{passive:true});
 document.addEventListener('click',event=>{
  const button=event.target.closest('button');if(!button||button.disabled)return;
  const tab=button.matches('[data-reader-tab],[data-space-tab]');
  if(tab){
   if(button.getAttribute('aria-pressed')==='true')return;
   const nav=button.closest('.simple-tabs');marker(nav);
   const key=button.dataset.readerTab||button.dataset.spaceTab;
   requestAnimationFrame(()=>{
    if(!button.isConnected)return;marker(nav);
    const panel=[...document.querySelectorAll(button.dataset.readerTab?'[data-reader-panel]':'[data-space-panel]')].find(p=>(p.dataset.readerPanel||p.dataset.spacePanel)===key);
    if(panel&&!panel.hidden)animate(panel,[{opacity:0,translate:'0 7px'},{opacity:1,translate:'0 0'}]);
   });
  }
  if(['save','save-reader'].includes(button.dataset.action)){
   const id=button.dataset.id,wasSaved=state.saved.includes(id),action=button.dataset.action;
   requestAnimationFrame(()=>{
    const saved=state.saved.includes(id);if(saved===wasSaved)return;
    const current=[...document.querySelectorAll('[data-action="'+action+'"]')].find(b=>b.dataset.id===id);
    if(!current)return;
    current.classList.toggle('motion-saved',saved);
    animate(current.querySelector('svg'),[{transform:'scale(1)'},{transform:'scale(1.28)',offset:.45},{transform:'scale(1)'}],{duration:300});
    if(saved&&!preference.matches){current.classList.remove('save-confirmed');void current.offsetWidth;current.classList.add('save-confirmed');setTimeout(()=>current.classList.remove('save-confirmed'),420);}
   });
  }
  if(button.matches('[data-clear-filter],[data-action="group-select"],[data-action="discovery-reset"]'))requestAnimationFrame(()=>animate(document.querySelector('#discovery-results'),[{opacity:.35,translate:'0 5px'},{opacity:1,translate:'0 0'}]));
 },true);
 document.addEventListener('submit',event=>{if(event.target.id==='simple-filters')requestAnimationFrame(()=>animate(document.querySelector('#discovery-results'),[{opacity:.35,translate:'0 5px'},{opacity:1,translate:'0 0'}]));},true);
 markers();
}
