// Run with Firebase Rules projects.test. All dependent documents are mocked;
// this suite does not publish rules or write application data.
const base='/databases/(default)/documents/';
const time='2026-11-16T13:00:00Z';
const start=Date.parse('2026-11-17T04:00:00Z');
const session={mentorUid:'mentor',mentorName:'테스트 멘토',topic:'진로 이야기',startsAt:start,duration:60,capacity:4,seats:0,status:'open',slotLabel:'13:00 · 60분'};
const meeting={kind:'group',mentorUid:'mentor',bookId:'mentor',participants:['mentor'],slotId:String(start),slotLabel:session.slotLabel,meetingDate:'2026-11-17',topic:session.topic,question:'함께 이야기해요.',status:'confirmed',createdAt:time};
function mock(fn,path,data){return {function:fn,args:[{exactValue:base.replace('(default)','%28default%29')+path}],result:{value:data}};}
function cases(name,uid,method,path,before,after,expectation,mocks=[]){
 return {name,test:{expectation,request:{path:base+path,method,auth:uid?{uid,token:{email_verified:true}}:null,time,...(after?{resource:{data:after}}:{})},...(before?{resource:{data:before}}:{}),functionMocks:mocks}};
}
const exists={function:'exists',args:[{anyValue:{}}],result:{value:false}};
const deps=[mock('exists','books/mentor',true),mock('get','books/mentor',{data:{approved:true,name:'테스트 멘토'}}),mock('getAfter','meetings/g',{data:meeting}),mock('getAfter','groupSessions/g',{data:session})];
export const groupRulesCases=[
 cases('public listing has no private applicant data',null,'get','groupSessions/g',session,null,'ALLOW'),
 cases('outsider cannot read accepted roster','outsider','get','meetings/g',meeting,null,'DENY',[exists]),
 cases('accepted member can read room','mentor','get','meetings/g',meeting,null,'ALLOW',[exists]),
 cases('approved mentor creates listing','mentor','create','groupSessions/g',null,session,'ALLOW',deps),
 cases('approved mentor creates associated room','mentor','create','meetings/g',null,meeting,'ALLOW',deps),
 cases('cannot create five-mentee listing','mentor','create','groupSessions/g',null,{...session,capacity:5},'DENY',deps),
 cases('cannot create ninety-minute listing','mentor','create','groupSessions/g',null,{...session,duration:90},'DENY',deps),
 cases('outsider cannot create mentor listing','outsider','create','groupSessions/g',null,session,'DENY',deps),
];
const req={uid:'mentee',nickname:'독자',question:'',status:'pending',createdAt:time};
const readDeps=[mock('get','groupSessions/g',{data:session}),mock('get','meetings/g',{data:meeting})];
groupRulesCases.push(
 cases('mentee can request','mentee','create','groupSessions/g/requests/mentee',null,req,'ALLOW',readDeps),
 cases('cannot impersonate applicant','outsider','create','groupSessions/g/requests/mentee',null,req,'DENY',readDeps),
 cases('cannot self accept','mentee','create','groupSessions/g/requests/mentee',null,{...req,status:'accepted'},'DENY',readDeps),
 cases('other mentee cannot read private request','outsider','get','groupSessions/g/requests/mentee',req,null,'DENY',readDeps),
 cases('mentor can read applicant request','mentor','get','groupSessions/g/requests/mentee',req,null,'ALLOW',readDeps)
);
const accepted={...meeting,participants:['mentor','mentee'],lastApprovedUid:'mentee',updatedAt:time};
const approvalDeps=[
 ...readDeps,mock('getAfter','groupSessions/g',{data:{...session,seats:1}}),
 mock('getAfter','meetings/g',{data:accepted}),
 mock('get','groupSessions/g/requests/mentee',{data:req}),
 mock('getAfter','groupSessions/g/requests/mentee',{data:{...req,status:'accepted'}})
];
groupRulesCases.push(
 cases('mentor atomically admits applicant','mentor','update','meetings/g',meeting,accepted,'ALLOW',approvalDeps),
 cases('mentee cannot edit admitted roster','mentee','update','meetings/g',meeting,accepted,'DENY',[...approvalDeps,exists]),
 cases('cannot admit arbitrary nonapplicant','mentor','update','meetings/g',meeting,{...accepted,lastApprovedUid:'stranger',participants:['mentor','stranger']},'DENY',[...approvalDeps,exists]),
 cases('mentor updates accepted seat count','mentor','update','groupSessions/g',session,{...session,seats:1},'ALLOW',approvalDeps),
 cases('mentor updates request with membership','mentor','update','groupSessions/g/requests/mentee',req,{...req,status:'accepted'},'ALLOW',approvalDeps),
 cases('accepted membership cannot be rewritten later','mentor','update','meetings/g',accepted,{...accepted,participants:['mentor','stranger']},'DENY',[...approvalDeps,exists]),
 cases('five mentees rejected even when request is pending','mentor','update','meetings/g',{...meeting,participants:['mentor','a','b','c','d']},{...accepted,participants:['mentor','a','b','c','d','mentee']},'DENY',[...approvalDeps,exists]),
 cases('group member cannot cancel entire meeting','mentee','update','meetings/g',accepted,{...accepted,status:'cancelled'},'DENY',[...approvalDeps,exists]),
 cases('mentor can end group with listing closure','mentor','update','meetings/g',accepted,{...accepted,status:'completed'},'ALLOW',[...readDeps,mock('getAfter','groupSessions/g',{data:{...session,status:'closed'}}),exists]),
 cases('full listing prevents further application','mentee','create','groupSessions/g/requests/mentee',null,req,'DENY',[mock('get','groupSessions/g',{data:{...session,seats:4}}),mock('get','meetings/g',{data:meeting})]),
 cases('outsider cannot read original one to one meeting','outsider','get','meetings/individual',{participants:['a','b'],mentorUid:'a',menteeUid:'b'},null,'DENY',[exists])
);
