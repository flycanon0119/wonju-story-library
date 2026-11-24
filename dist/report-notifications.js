export async function notifyReport(user,reportId){
 for(let attempt=0;attempt<2;attempt++){
  try{const res=await fetch('/api/reports/notify',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await user.getIdToken()},body:JSON.stringify({reportId}),signal:AbortSignal.timeout(10000)});const data=await res.json();if(res.ok&&data.accepted)return 'accepted';if(data.code==='mail_not_configured')return 'unconfigured';if(res.status<500)return 'failed';}catch{}
  if(!attempt)await new Promise(resolve=>setTimeout(resolve,800));
 }
 return 'failed';
}
