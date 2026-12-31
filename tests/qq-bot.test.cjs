// Only synthetic identities, domains and keys. No external messages.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createPrivateKey,createPublicKey,sign,verify,randomBytes,randomUUID}=require('node:crypto');
const {setup}=require('../public-service/tests/harness.cjs');
const single=require('../paidan-booking/tests/harness.cjs');
const quota={events:20,orders:200,bytes:104857600,notifications:600,requestsPerDay:1000};
const cookie=r=>r.headers.get('Set-Cookie').split(';')[0];
const events=['booking','cancel','payment'];
const cfg={enabled:true,channel:'qqbot',revision:0,events};
const A='mock-chat-A',B='mock-chat-B',C='mock-chat-C';
const event=(from,code,id=randomUUID())=>({op:0,t:'C2C_MESSAGE_CREATE',d:{id,author:{user_openid:from},content:'绑定 '+code}});
function auth(secret,e,seconds=0){
 const ts=String(Math.trunc(Date.now()/1000)+seconds);
 const key=createPrivateKey({key:Buffer.concat([Buffer.from('302e020100300506032b657004220420','hex'),Buffer.from(secret.repeat(2).slice(0,32))]),type:'pkcs8',format:'der'});
 return {key,ts,headers:{'X-Signature-Timestamp':ts,'X-Signature-Ed25519':sign(null,Buffer.from(ts+JSON.stringify(e)),key).toString('hex')}};
}
async function fixture(t){
 const {mod,env,registryStorage,tenants,call}=await setup();
 const members=env.REGISTRY.get(),db=new registryStorage.constructor();
 const bot=new mod.Registry({storage:db},env);
 env.REGISTRY.get=id=>id==='qq-notifications-v1'?bot:members;
 const secret=randomBytes(16).toString('hex');
 Object.assign(env,{QQ_BOT_SECRET:secret,QQ_BOT_ID:'12345678',QQ_RELAY_KEY:randomBytes(32).toString('hex')});
 const messages=[],outbound=[],token=randomUUID();
 const relay='https://booking.test/qq/relay';
 t.mock.method(global,'fetch',async(u,init)=>{
  if(u===relay)return call('/qq/relay',{data:JSON.parse(init.body),headers:init.headers});
  outbound.push(u);
  const body=JSON.parse(init.body);
  assert.equal(init.redirect,'manual');
  if(u==='https://api.bot.qq.com/app/getAppAccessToken'){
   assert.deepEqual(body,{appId:env.QQ_BOT_ID,clientSecret:secret});return Response.json({access_token:token,expires_in:3600});
  }
  assert.equal(init.headers.Authorization,'QQBot '+token);
  if(u==='https://api.bot.qq.com/v2/generate_url_link')return Response.json({data:{url:'https://qun.qq.com/example'}});
  assert.match(u,/^https:\/\/api\.bot\.qq\.com\/v2\/users\/mock-chat-[ABC]\/messages$/);
  messages.push({who:u.split('/')[5],...body});return Response.json({id:randomUUID()});
 });
 const owner=cookie(await call('/service/api/owner-login',{data:{key:env.OWNER_KEY}}));
 async function studio(name){
  const res=await call('/service/api/register',{data:{username:name,name,password:'fixture-only-passphrase',contact:'Example',reason:'Test',notifyQQ:'12345'}});
  const login=cookie(res),{user}=await res.json();
  assert.equal(user.notifyQQ,undefined);
  const review=await call('/service/api/owner/review',{cookie:owner,data:{id:user.id,expectedRevision:0,quota,status:'active',note:''}});
  assert.equal(review.status,200);
  const tenant=tenants.get(user.id);
  const watch=async(data,path='watch-settings',as=login)=>{
   const r=await call('/t/'+name+'/admin/api/'+path,{cookie:as,data});
   return {statusCode:r.status,...await r.json()};
  };
  return {tenant,login,watch,store:tenant.ctx.storage,issue:(revision=0)=>watch({revision,operation:'qq-code'})};
 }
 const send=(e,headers=auth(secret,e).headers)=>call('/qq/callback',{data:e,headers});
 const claim=async(chat,ticket)=>{
  const n=messages.length;
  assert.equal((await send(event(chat,ticket.code))).status,200);
  assert.equal(messages.length,n+1);assert.equal(messages.at(-1).who,chat);
  return {qqTicket:ticket.ticket,qqProof:messages.at(-1).content.match(/\d{6}/)[0]};
 };
 return {env,call,owner,messages,outbound,studio,secret,send,claim,db,relay,bot};
}
async function schedule(studio,type,day,revision=1,id=randomUUID()){
 const item={id,type,date:day,time:'13:00-13:30',revision,due:Date.now()-50,attempt:0,cn:'private-customer',orderId:'private-id',eventName:'private-event',openid:C};
 await studio.store.put('watch:q:'+id,item);
}
test('QQ callback requires the dedicated app signature and private chat, rejects relay spoofing',async t=>{
 const {send,call,secret,studio,owner,messages,bot}=await fixture(t);
 const a=await studio('alice'),{key,ts}=auth(secret,{});
 const challenge={op:13,d:{event_ts:ts,plain_token:'mock-check-token'}};
 const result=await (await send(challenge,{})).json();
 assert.ok(verify(null,Buffer.from(ts+challenge.d.plain_token),createPublicKey(key),Buffer.from(result.signature,'hex')));
 const code=await a.issue(),e=event(A,code.code);
 assert.match(code.qr,/^data:image\/gif;base64,/);
 assert.equal((await send(e,{})).status,401);
 assert.equal((await send(e,auth('other-app-secret',e).headers)).status,401);
 assert.equal((await send(e,auth(secret,e,-620).headers)).status,401);
 assert.equal((await send({...e,t:'GROUP_AT_MESSAGE_CREATE'})).status,200);
 assert.equal((await send({...e,d:{...e.d,group_openid:A}})).status,200);
 assert.equal(messages.length,0);
 assert.equal((await call('/qq/relay',{data:{account:'tenant:alice',action:'issue'}})).status,403);
 assert.equal((await bot.fetch(new Request('https://booking.internal/qq-hub',{method:'POST',body:'{}'}))).status,403);
 const list=await (await call('/service/api/owner/list',{cookie:owner})).json();
 assert.equal(list.users[0].notifyQQ,'12345');
 await send(e);await send(e);await send(event(B,code.code));
 assert.equal(messages.length,1);assert.equal(messages[0].who,A);
});
test('two simultaneous photographers cannot swap confirmations, impersonate a tenant or redirect reminders',async t=>{
 const {messages,studio,claim,send,outbound,call}=await fixture(t);
 const a=await studio('alice'),b=await studio('bobbie');
 assert.equal((await a.watch({operation:'qq-code',revision:0},'watch-settings',b.login)).statusCode,401);
 const [one,two]=await Promise.all([a.issue(),b.issue()]);
 assert.notEqual(one.code,two.code);
 const pb=await claim(B,two),pa=await claim(A,one);
 assert.equal((await a.watch({...cfg,...pb})).ok,false);
 assert.equal((await b.watch({...cfg,...pa})).ok,false);
 assert.equal((await b.watch({...cfg,qqBinding:'fake',openid:A})).ok,false);
 assert.equal((await b.watch({...cfg,...pb})).ok,true);
 assert.equal((await a.watch({...cfg,...pa,openid:B,account:'bobbie',endpoint:'https://example.org',token:'x'})).ok,true);
 const view=await a.watch();
 assert.equal(view.config.qqBound,true);
 assert.doesNotMatch(JSON.stringify(view),/mock-chat|qqBinding|qqProof|qqTicket/);
 assert.equal((await a.watch({...cfg,...pa,revision:1})).ok,false);
 const tryAgain=await b.issue(1);await send(event(A,tryAgain.code));assert.equal(messages.length,2);
 messages.length=0;
 async function createOrders(studio,slug,n){
  const root='/t/'+slug,date='5月'+n+'日',timeSlot='13:00-13:30';
  const data={name:'private-event',year:2027,dates:[date],shootDates:{[date]:'2027-05-0'+n},slots:[timeSlot],price:65,publicConfig:{},requestId:randomUUID(),expectedActiveId:null};
  const {event}=await (await call(root+'/admin/api/event-publish',{cookie:studio.login,data})).json();
  const order={eventId:event.id,date,timeSlot,cn:'private-customer',phone:'13900000000',character:'Test',requestId:randomUUID()};
  const {id}=await (await call(root+'/api/order',{data:order})).json();assert.ok(id);
  for(const path of ['paid','cancel']){
   const result=await call(root+'/api/'+path,{data:{eventId:event.id,id,phone:order.phone}});
   assert.equal(result.status,200);
  }
  const q=await studio.store.list({prefix:'watch:q:'});assert.equal(q.size,3);
  assert.deepEqual([...q.values()].map(v=>v.type).sort(),[...events].sort());
 }
 await Promise.all([createOrders(a,'alice',1),createOrders(b,'bobbie',2)]);
 await Promise.all([a.tenant.alarm(),b.tenant.alarm()]);
 assert.equal(messages.length,6);
 for(const {who,content,msg_id} of messages){
  assert.equal(msg_id,undefined);assert.match(content,who===A?/5月1日/:/5月2日/);
  assert.doesNotMatch(content,/private-|mock-chat|13900000000/);assert.match(content,/13:00-13:30/);assert.ok([A,B].includes(who));
 }
 assert.equal(messages.filter(m=>m.who===A).length,3);
 assert.equal((await a.store.get('service:usage')).notifications,3);
 assert.equal((await b.store.get('service:usage')).notifications,3);
 assert.ok(outbound.every(u=>u.startsWith('https://api.bot.qq.com/')));
});
test('replacement, disabling, rejection, deletion and stale queues cannot leak to the next chat',async t=>{
 const {messages,studio,claim,send}=await fixture(t);
 const a=await studio('alice');
 const old=await a.issue(),current=await a.issue();
 await send(event(A,old.code));assert.equal(messages.length,0);
 const pa=await claim(A,current);
 assert.ok((await a.watch({...cfg,...pa})).ok);
 const one=await a.store.get('watch:config');
 await schedule(a,'booking','5月1日');
 const pc=await claim(C,await a.issue(1));
 assert.ok((await a.watch({...cfg,...pc,revision:1})).ok);
 const two=await a.store.get('watch:config');
 await a.tenant.alarm();assert.equal(messages.length,2);
 await a.store.put('watch:config',one);
 await schedule(a,'cancel','5月1日');await a.tenant.alarm();assert.equal(messages.length,2);
 await a.store.put('watch:config',two);
 const toggle=async t=>send({op:0,t,id:randomUUID(),d:{openid:C}});
 await toggle('C2C_MSG_REJECT');assert.equal((await a.watch()).config.qqBound,false);
 assert.equal((await a.watch({revision:2},'watch-test')).ok,false);
 await toggle('C2C_MSG_RECEIVE');assert.equal((await a.watch()).config.qqBound,true);
 const id=randomUUID();
 for(let i=0;i<2;i++){await schedule(a,'payment','5月1日',2,id);await a.tenant.alarm();}
 assert.equal(messages.length,3);assert.equal(messages.at(-1).who,C);
 await toggle('FRIEND_DEL');assert.equal((await a.watch()).config.qqBound,false);await schedule(a,'booking','5月2日',2);await a.tenant.alarm();assert.equal(messages.length,3);
 assert.ok((await a.watch({...cfg,revision:2,enabled:false})).ok);
 assert.equal((await a.watch()).config.qqBound,false);
});
test('authenticated relay and hosted studios have disjoint bindings and independent tests',async t=>{
 const {messages,studio,claim,relay,env,call}=await fixture(t);
 const a=await studio('alice'),local=await single.setup({empty:true});
 const h={'X-Admin-Key':local.env.ADMIN_KEY,Origin:'http://127.0.0.1:8151'};
 const watch=async(data,path='watch-settings')=>(await local.raw('/admin/api/'+path,data,h)).json();
 assert.equal((await watch()).qqAvailable,false);
 assert.equal((await local.raw('/qq/callback',{})).status,404);
 Object.assign(local.env,{QQ_RELAY_URL:relay,QQ_RELAY_KEY:env.QQ_RELAY_KEY});
 const mine=await watch({operation:'qq-code',revision:0});
 assert.ok(mine.code);
 assert.ok((await watch({...cfg,...await claim(A,mine)})).ok);
 assert.ok((await a.watch({...cfg,...await claim(B,await a.issue())})).ok);
 const forged=await call('/qq/relay',{headers:{Authorization:'Bearer '+env.QQ_RELAY_KEY},data:{action:'send',account:'tenant:alice',binding:(await a.store.get('watch:config')).qqBinding,item:{id:randomUUID(),type:'test'}}});
 assert.equal(forged.status,409);
 messages.length=0;
 assert.ok((await watch({revision:1},'watch-test')).ok);
 assert.equal(messages[0].who,A);
 assert.ok((await a.watch({revision:1},'watch-test')).ok);
 assert.equal(messages[1].who,B);
 assert.equal((await local.raw('/qq/callback',{})).status,404);
});

test('expired, replaced or guessed confirmation codes never enroll a chat',async t=>{
 const {studio,messages,claim,send}=await fixture(t);
 const a=await studio('alice'),p=await claim(A,await a.issue());
 const incorrect=String((Number(p.qqProof)+1)%1000000).padStart(6,'0');
 for(let n=0;n<5;n++)assert.equal((await a.watch({...cfg,...p,qqProof:incorrect})).ok,false);
 assert.equal((await a.watch({...cfg,...p})).ok,false);
 const expiring=await a.issue();
 const now=Date.now();t.mock.method(Date,'now',()=>now+302000);
 await send(event(A,expiring.code));assert.equal(messages.length,1);
 const again=await claim(B,await a.issue());
 Date.now.mock.restore();t.mock.method(Date,'now',()=>now+605000);
 assert.equal((await a.watch({...cfg,...again})).ok,false);
 assert.equal((await a.watch()).config.qqBound,false);
});

test('a single private chat cannot claim two studios even when both begin before confirmation',async t=>{
 const {studio,claim,send,messages}=await fixture(t);
 const a=await studio('alice'),b=await studio('bobbie');
 const pa=await claim(A,await a.issue()),pb=await claim(A,await b.issue());
 assert.ok((await b.watch({...cfg,...pb})).ok);
 assert.equal((await a.watch({...cfg,...pa})).ok,false);
 assert.equal((await a.watch()).config.qqBound,false);
 assert.ok((await b.watch({...cfg,enabled:false,revision:1})).ok);
 assert.equal((await b.watch({revision:2},'watch-test')).statusCode,400);
 const after=await a.issue();
 await send(event(A,after.code));assert.equal(messages.length,3);
});
test('two photographers and a linked personal installation keep 90 interleaved notifications separate',async t=>{
 const {studio,messages,claim,env,relay}=await fixture(t);
 const a=await studio('alice'),b=await studio('bobbie'),local=await single.setup({empty:true});
 Object.assign(local.env,{QQ_RELAY_URL:relay,QQ_RELAY_KEY:env.QQ_RELAY_KEY});
 const watch=async data=>(await local.raw('/admin/api/watch-settings',data,{'X-Admin-Key':local.env.ADMIN_KEY,Origin:'http://127.0.0.1:8151'})).json();
 const c={watch,issue:()=>watch({operation:'qq-code',revision:0}),store:local.storage,tenant:local.coordinator};
 const offices=[a,b,c],chats=[A,B,C];
 for(const [i,o] of offices.entries())assert.ok((await o.watch({...cfg,...await claim(chats[i],await o.issue())})).ok);
 messages.length=0;
 for(let n=0;n<30;n++){
  const id=randomUUID();
  for(const [i,o] of offices.entries())await schedule(o,events[n%3],'5月'+(i+1)+'日',1,id);
 }
 for(let n=0;n<6;n++)await Promise.all(offices.map(s=>s.tenant.alarm()));
 assert.equal(messages.length,90);
 for(const [i,chat] of chats.entries()){
  const own=messages.filter(m=>m.who===chat);assert.equal(own.length,30);
  assert.ok(own.every(m=>m.content.includes('5月'+(i+1)+'日')));
  assert.equal((await offices[i].store.list({prefix:'watch:q:'})).size,0);
 }
});
