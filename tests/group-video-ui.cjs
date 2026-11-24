const assert=require('node:assert/strict');
const {chromium}=require('C:/Users/USER/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  for(const width of [393,1280]){
   const page=await browser.newPage({viewport:{width,height:900},isMobile:width===393,hasTouch:width===393});
   for(const file of ['video-meeting.js','video-meeting.css'])await page.route('**/'+file,r=>r.fulfill({contentType:file.endsWith('.js')?'text/javascript':'text/css',body:require('node:fs').readFileSync('dist/'+file,'utf8')}));
   await page.route('**/fixture',r=>r.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/video-meeting.css"><style>dialog{box-sizing:border-box;width:95vw;max-width:850px}button{padding:10px}</style><dialog id="dialog"></dialog>'}));
   await page.route('**/livekit-client.js',r=>r.fulfill({contentType:'text/javascript',body:''}));
   await page.route('**/api/video/token',r=>r.fulfill({json:{token:'mock',serverUrl:'wss://mock',validForMs:3600000}}));
   await page.goto('http://127.0.0.1:4173/fixture');
   await page.evaluate(async()=>{
    const events={TrackSubscribed:'track',TrackUnsubscribed:'untrack',LocalTrackPublished:'local',LocalTrackUnpublished:'unlocal',AudioPlaybackStatusChanged:'audio',ParticipantConnected:'joined',ParticipantDisconnected:'left',Reconnecting:'reconnecting',Reconnected:'reconnected',Disconnected:'disconnected'};
    class Room{
     constructor(){this.handlers={};this.remoteParticipants=new Map();this.canPlaybackAudio=true;this.localParticipant={};window.testRoom=this;}
     on(event,cb){this.handlers[event]=cb;}
     async connect(){for(const identity of ['mentor','mentee-a','mentee-b','mentee-c']){const p={identity};this.remoteParticipants.set(identity,p);const track={kind:'video',attach:()=>document.createElement('video'),detach:()=>{}};this.handlers.track(track,{},p);}}
     async disconnect(){}
    }
    window.LivekitClient={Room,RoomEvent:events,isBrowserSupported:()=>true,DisconnectReason:{}};
    const {createVideoMeeting}=await import('/video-meeting.js');
    const dialog=document.querySelector('dialog');
    const ui=createVideoMeeting({openModal:(title,body)=>{dialog.innerHTML=body;dialog.showModal();},closeModal:()=>dialog.close(),getUser:()=>({uid:'me',emailVerified:true,getIdToken:async()=>'mock'}),report:()=>{},escape:s=>s});
    ui.open({id:'group',kind:'group',mentorUid:'mentor',participants:['mentor','a','b','c','me'],status:'confirmed',slotLabel:'13:00 · 60분'});
   });
   await page.locator('[data-video=join]').click();
   await page.locator('.video-stage:not([hidden])').waitFor();
   assert.equal(await page.locator('.video-tile').count(),5);
   assert.equal(await page.locator('[data-video=remote] video').count(),4);
   assert.ok(await page.locator('.video-countdown').textContent());
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.evaluate(()=>window.testRoom.handlers.left({identity:'mentee-b'}));
   assert.equal(await page.locator('[data-video=remote] video').count(),3);
   await page.screenshot({path:'../group-video-'+width+'.png',fullPage:true});
   await page.close();console.log('PASS mobile/desktop '+width+' five tiles, no overflow, independent departure');
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
