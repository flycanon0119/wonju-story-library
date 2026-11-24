const mailReply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function handleReportMail(request,config,upstream=fetch,now=Date.now){
 const url=new URL(request.url),statusOnly=url.pathname==='/api/reports/mail-status';
 if(request.method!==(statusOnly?'GET':'POST'))return mailReply(405,{error:'Method not allowed'});
 if(request.headers.get('Origin')&&request.headers.get('Origin')!==url.origin)return mailReply(403,{error:'Forbidden'});
 const token=request.headers.get('Authorization')?.match(/^Bearer ([\w.-]{30,8192})$/)?.[1];
 if(!token)return mailReply(401,{error:'로그인이 필요합니다.'});
 let claims;try{claims=JSON.parse(atob(token.split('.')[1].replaceAll('-','+').replaceAll('_','/')))}catch{}
 if(!claims?.sub||!/^[\w-]{1,128}$/.test(claims.sub)||claims.aud!==config.FIREBASE_PROJECT_ID||claims.iss!=='https://securetoken.google.com/'+config.FIREBASE_PROJECT_ID||claims.email_verified!==true)return mailReply(401,{error:'인증된 계정이 필요합니다.'});
 const base='https://firestore.googleapis.com/v1/projects/'+config.FIREBASE_PROJECT_ID+'/databases/(default)/documents/';
 const options={headers:{Authorization:'Bearer '+token},redirect:'manual',signal:AbortSignal.timeout(8000)};
 const ready=!!(config.RESEND_API_KEY&&config.REPORT_MAIL_TO&&config.REPORT_MAIL_FROM);
 try{
  if(statusOnly){const admin=await upstream(base+'admins/'+claims.sub,options);if(!admin.ok)return mailReply(403,{error:'운영자만 확인할 수 있습니다.'});return mailReply(200,{ready,recipient:config.REPORT_MAIL_TO||''});}
  if(!(request.headers.get('Content-Type')||'').startsWith('application/json'))return mailReply(400,{error:'Invalid request'});
  const raw=await request.text();if(raw.length>300)return mailReply(400,{error:'Invalid request'});
  let reportId;try{({reportId}=JSON.parse(raw))}catch{return mailReply(400,{error:'Invalid request'})}
  if(typeof reportId!=='string'||!/^[\w-]{1,128}$/.test(reportId))return mailReply(400,{error:'Invalid report'});
  // Firestore verifies the JWT signature and applies existing report read rules.
  const response=await upstream(base+'reports/'+reportId,options);if(!response.ok)return mailReply(403,{error:'신고를 확인할 수 없습니다.'});
  const report=(await response.json()).fields||{};
  if(report.uid?.stringValue!==claims.sub)return mailReply(403,{error:'본인이 접수한 신고만 알림을 요청할 수 있습니다.'});
  const created=Date.parse(report.createdAt?.timestampValue),age=now()-created;
  // Bound retries inside Resend's 24-hour deduplication window.
  if(!Number.isFinite(age)||age< -60000||age>3600000)return mailReply(409,{error:'알림 재요청 시간이 지났습니다. 신고는 저장되어 있습니다.'});
  if(!ready)return mailReply(503,{code:'mail_not_configured',error:'메일 연결 대기 중'});
  const type=({meeting:'화상 멘토링',thread:'1:1 대화',question:'질문',answer:'답변',book:'사람책'})[report.kind?.stringValue]||'신고';
  const sent=await upstream('https://api.resend.com/emails',{method:'POST',redirect:'manual',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+config.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'report/'+config.FIREBASE_PROJECT_ID+'/'+reportId},body:JSON.stringify({from:config.REPORT_MAIL_FROM,to:[config.REPORT_MAIL_TO],subject:'[원주도서관] 새 신고가 접수되었습니다',text:`새 신고가 접수되었습니다.\n유형: ${type}\n접수 시각: ${new Date(created).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})} (한국 시간)\n신고 번호: ${reportId}\n\n운영자 로그인 후 확인해 주세요.\nhttps://wonju-story-library.lively-apple-0815.chatgpt.site/#admin\n\n신고자의 개인정보와 상세 내용은 이메일에 포함하지 않았습니다.`})});
  if(!sent.ok)return mailReply(502,{error:'메일 알림 요청에 실패했습니다. 신고 접수는 유지됩니다.'});
  return mailReply(200,{accepted:true});
 }catch{return mailReply(503,{error:'메일 연결을 확인하지 못했습니다. 신고 접수는 유지됩니다.'});}
}
