export async function prepareMentorPhoto(file) {
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024)throw Error('10MB 이하의 JPG, PNG, WebP 사진을 선택해주세요.');
 const bitmap=await createImageBitmap(file);
 try{
  const scale=Math.min(1,640/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  let dataUrl=canvas.toDataURL('image/jpeg',.82);
  if(dataUrl.length>300000)dataUrl=canvas.toDataURL('image/jpeg',.55);
  if(dataUrl.length>300000)throw Error('사진 용량을 줄이지 못했어요. 다른 사진을 선택해주세요.');
  return {dataUrl,width:canvas.width,height:canvas.height};
 }finally{bitmap.close();}
}
export function installMentorPhoto({cloud,db,doc,getDoc,setDoc,serverTimestamp,esc}){
 const ref=uid=>doc(db,'mentorPhotos',uid);
 const read=async uid=>(await getDoc(ref(uid))).data();
 async function requirePhoto(uid){const p=await read(uid);if(!p?.dataUrl?.startsWith('data:image/jpeg;base64,'))throw Error(uid===cloud.user?.uid?'멘토링을 시작하려면 나의 책 쓰기에서 본인 사진을 먼저 등록해주세요.':'멘토가 본인 사진을 등록한 뒤 멘토링을 신청·진행할 수 있어요.');return p;}
 let owner=null,photo=null,loaded=false,loading=false,busy=false;
 function paint(){const host=document.getElementById('mentor-photo-editor');if(!host)return;host.innerHTML=`<h2>멘토 본인 사진 <small>멘토링 필수</small></h2><p>얼굴이 잘 보이는 본인 사진을 올려주세요. 승인된 사람책에 공개됩니다. 책 공개 후에도 여기서 추가·변경할 수 있어요.</p>${photo?`<img src="${esc(photo.dataUrl)}" alt="등록한 멘토 본인 사진">`:'<p class="private-note">사진 등록 전에는 멘토링을 신청받거나 화상방에 입장할 수 없어요.</p>'}<label class="field"><span>${photo?'사진 변경':'사진 추가'}</span><input type="file" accept="image/jpeg,image/png,image/webp" data-mentor-photo ${busy?'disabled':''}></label><small>JPG · PNG · WebP / 최대 10MB</small><p role="status" data-photo-status>${loading?'사진 확인 중…':''}</p>`;}
 const oldRender=render;render=()=>{oldRender();if(page!=='studio'||!cloud.user)return;if(owner!==cloud.user.uid){owner=cloud.user.uid;photo=null;loaded=false;loading=false;}
  const studio=document.querySelector('.mentor-studio');if(!studio||!document.querySelector('#mentor-studio-form'))return;
  const host=document.createElement('section');host.id='mentor-photo-editor';host.className='panel mentor-photo-editor';studio.querySelector('.mentor-steps').before(host);paint();
  if(!loaded&&!loading){loading=true;const uid=owner;read(uid).then(p=>{if(owner===uid){photo=p||null;loaded=true;}}).catch(()=>{}).finally(()=>{if(owner===uid){loading=false;paint();}});}
 };
 document.addEventListener('change',async e=>{if(!e.target.matches('[data-mentor-photo]'))return;const input=e.target,file=input.files?.[0],uid=cloud.user?.uid;if(!file||!uid||busy)return;
  const status=input.closest('section').querySelector('[data-photo-status]');busy=true;input.disabled=true;status.textContent='사진 저장 중…';
  try{if(!cloud.user.emailVerified)throw Error('이메일 인증 후 사진을 등록해주세요.');const p=await prepareMentorPhoto(file);if(cloud.user?.uid!==uid)throw Error('다시 로그인해주세요.');await setDoc(ref(uid),{...p,updatedAt:serverTimestamp()});if(owner===uid){photo=p;loaded=true;busy=false;paint();document.querySelector('[data-photo-status]').textContent='사진을 등록했어요.';}}
  catch(error){status.textContent=error.message||'사진을 저장하지 못했어요. 다시 시도해주세요.';}
  finally{busy=false;if(input.isConnected){input.disabled=false;input.value='';}}
 });
 const oldRead=readBook;readBook=id=>{oldRead(id);const b=getBook(id),host=document.querySelector('.reader-portrait');if(!b?.ownerUid||!host)return;read(id).then(p=>{if(!host.isConnected)return;host.innerHTML=p?.dataUrl?`<img src="${esc(p.dataUrl)}" alt="${esc(b.name)} 멘토 사진"><figcaption>멘토가 등록한 본인 사진</figcaption>`:'<div class="portrait-placeholder">'+icon('user')+'<span>사진 등록 전</span></div><figcaption>사진 등록 후 멘토링 가능</figcaption>';}).catch(()=>{if(host.isConnected)host.innerHTML='<p>사진을 불러오지 못했어요.</p>';});};
 const oldRequest=requestBook;requestBook=async(...args)=>{try{await requirePhoto(args[0]);return oldRequest(...args);}catch(e){toast(e.message);}};
 return {requirePhoto};
}
