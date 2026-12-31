const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {randomBytes,createHmac}=require('node:crypto');
const {setup}=require('../paidan-booking/tests/harness.cjs');
const fixtures=['paidan-booking','public-service/core'];
const token='synthetic-notification-only',endpoint='https://notify.example.org/inbox';
const opts={enabled:true,events:['booking','cancel','payment']};

test('shared settings show the same eleven guides, drag controls and confirmation form',()=>{
 const pages=fixtures.map(dir=>fs.readFileSync(path.join(__dirname,'..',dir,'admin.html'),'utf8').replaceAll('\r\n','\n'));
 for(const [from,to] of [['<style id="watch-guide-style">','</style>'],['const notifyDocs='," $('watchTest').onclick="]]){
  const parts=pages.map(s=>s.slice(s.indexOf(from),s.indexOf(to,s.indexOf(from))));
  assert.ok(parts[0].length>1000);assert.equal(parts[0],parts[1]);
 }
 for(const key of ['system','qqbot','webhook','qq','wechat','wecom','feishu','telegram','email','agent','dot'])assert.match(pages[0],new RegExp('\\n '+key+':\\{\\n  name:'));
 assert.match(pages[0],/grip.setPointerCapture/);
 assert.match(pages[0],/navigator.clipboard.writeText\(guide.copy\)/);
});

for(const dir of fixtures)test(dir+' protects credentials and delivers minimal events to QQ, WeChat, agents and Dot',async t=>{
 const runtime=await import('../'+dir+'/watch-runtime.js');
 const {env,storage}=await setup({empty:true});
 const grant=notifications=>storage.put('service:grant',{status:'active',quota:{notifications}});
 await grant(100);
 const post=async(body,action='watch-settings')=>{
  const res=await runtime.watchRoute(new Request('https://booking.example.org/admin/api/'+action,{headers:{'X-Admin-Key':env.ADMIN_KEY},method:body?'POST':'GET',body:body?JSON.stringify(body):undefined}),env,storage);
  return {status:res.status,...await res.json()};
 };
 let revision=0,answer,calls=[];
 t.mock.method(global,'fetch',async (url,options)=>{
  calls.push({url,headers:options.headers,body:JSON.parse(options.body)});
  assert.equal(options.redirect,'manual');return Response.json(answer);
 });
 for(const channel of ['qq','wechat','agent','dot']){
  const push=['qq','wechat'].includes(channel);
  const draft={...opts,channel,revision,endpoint:push?'':endpoint,token};
  assert.equal((await post({...draft,token:''})).status,400);
  assert.equal((await post({...draft,token:123})).status,400);
  if(!push){
   assert.equal((await post({...draft,endpoint:'http://localhost/inbox'})).status,400);
   assert.equal((await post({...draft,token:'short'})).status,400);
   if(channel==='dot')assert.equal((await post({...draft,endpoint:'https://notify.example.org/mcp'})).status,400);
  }
  assert.equal((await post(draft)).status,200);revision++;
  const saved=await post();
  assert.equal(saved.config.channel,channel);assert(saved.config.hasToken);
  for(const secret of [token,endpoint])assert(!JSON.stringify(saved).includes(secret));
  if(!push)assert.equal((await post({...draft,revision,endpoint:'https://changed.example.org/inbox',token:''})).status,400);
  assert.equal((await post({...draft,revision,endpoint:'',token:''})).status,200);revision++;
  answer=push?{code:200,data:'mock-ref'}:{accepted:true};
  await storage.put('watch:status',{});
  assert.equal((await post({revision},'watch-test')).status,200);
  assert.equal((await post({revision},'watch-test')).status,429);
  if(channel!=='agent'){
   await storage.put('watch:status',{});const ok=answer;answer=push?{code:400,data:'mock-ref'}:{accepted:false};
   assert.equal((await post({revision},'watch-test')).status,502);answer=ok;
  }
  const key='e:event/o:private-order';
  const stages=[[null,{}],[{},{cancelled:true}],[{},{paymentReportedAt:123}]];
  for(const [before,changes] of stages){
   const order={cn:'private-name',date:'5月3日',timeSlot:'10:00-10:30',...changes};
   const items=await runtime.watchStage(storage,new Map([[key,JSON.stringify(order)]]),new Map([[key,JSON.stringify(before)]]),async()=>'[{"id":"event","name":"private-event"}]');
   assert.equal(items.length,1);await runtime.watchCommit(storage,items);
   await runtime.watchAlarm(storage);
   const {url,body,headers}=calls.at(-1);
   assert.doesNotMatch(JSON.stringify(body),/private-name|private-event|private-order/);
   assert.match(body.content||body.text,/5月3日 10:00-10:30/);
   if(changes.paymentReportedAt)assert.match(body.content||body.text,/待核对/);
   if(push){
    assert.equal(url,'https://www.pushplus.plus/send');assert.equal(body.channel,channel==='qq'?'qq':'clawbot');
    assert.equal(body.template,'txt');assert.equal(body.token,token);assert(!body.to&&!body.option&&!body.topic);
   }else{
    assert.equal(url,endpoint);assert.equal(headers.Authorization,'Bearer '+token);
    assert.equal(body.type,items[0].type);assert.equal(body.id,headers['Idempotency-Key']);
    assert.equal(body.occurredAt,items[0].occurredAt);
   }
   assert.equal((await post()).pending,0);
  }
 }
 if(dir.includes('service')){
  await grant(0);await storage.put('watch:status',{});const n=calls.length;
  assert.equal((await post({revision},'watch-test')).status,429);assert.equal(calls.length,n);
 }
});

test('Dot relay verifies signed callbacks, isolates inbox, persists deduplication and stops on unsubscribe',async t=>{
 const {createBridge}=await import('../paidan-booking/dot/bridge.mjs');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'test-photo-booking-dot-'));
 const route=randomBytes(32).toString('hex'),auth=randomBytes(32).toString('hex');
 const delivery={mode:'webhook',url:'https://mock.openai.com/events',secret:'whsec_'+randomBytes(32).toString('base64')};
 const params={name:'booking.notice',arguments:{},delivery};
 let server,base,messages=[],allow=false,checks=0;
 const send=async(url,h,raw)=>{
  assert.equal(url,delivery.url);
  const expected=createHmac('sha256',Buffer.from(delivery.secret.slice(6),'base64')).update(h['webhook-id']+'.'+h['webhook-timestamp']+'.'+raw).digest('base64');
  assert.equal(h['webhook-signature'].split(' ')[0],'v1,'+expected);
  assert(h['X-MCP-Subscription-Id']);const body=JSON.parse(raw);
  if(body.type==='verification'){checks++;return JSON.stringify({challenge:allow?body.challenge:'different'});}
  assert.equal(body.eventId,h['webhook-id']);messages.push(body);return '';
 };
 async function start(){
  server=createBridge({dir,route,token:auth,send});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  base='http://127.0.0.1:'+server.address().port;
 }
 const stop=()=>new Promise(resolve=>server.close(resolve));
 t.after(async()=>{if(server.listening)await stop();fs.rmSync(dir,{recursive:true,force:true});});
 await start();
 const request=(suffix,data,token=auth)=>fetch(base+suffix,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data)});
 const rpc=async(method,params)=>await(await request('/mcp/'+route,{id:1,jsonrpc:'2.0',method,params})).json();
 const sample={type:'booking',id:'sample-001',date:'1月1日',time:'10:00-10:30',occurredAt:new Date().toISOString(),text:'not copied'};
 assert.equal((await request('/inbox',sample,'incorrect')).status,401);
 assert.equal((await request('/mcp/bad',{})).status,404);
 assert.equal((await request('/inbox',sample)).status,409);
 assert.ok((await rpc('initialize')).result.capabilities.events);
 assert.equal((await rpc('events/list')).result.events[0].name,params.name);
 const subscribe=()=>rpc('events/subscribe',params);
 assert.equal((await rpc('events/subscribe',{...params,delivery:{...delivery,url:'https://localhost/'}})).error.code,-32602);
 assert.equal((await subscribe()).error.code,-32015);
 allow=true;
 const id=(await subscribe()).result.id;assert.equal((await subscribe()).result.id,id);assert.equal(checks,2);
 assert.equal((await request('/inbox',{...sample,date:'not a date'})).status,400);
 const results=await Promise.all([request('/inbox',sample),request('/inbox',sample)]);
 for(const res of results)assert.equal((await res.json()).accepted,true);
 await stop();await start();
 assert.equal((await request('/inbox',sample)).status,200);assert.equal(messages.length,1);
 assert.deepEqual(messages[0].data,{type:sample.type,date:sample.date,time:sample.time});
 delivery.secret='whsec_'+randomBytes(32).toString('base64');
 assert.equal((await subscribe()).result.id,id);assert.equal(checks,3);
 assert.equal((await request('/inbox',{...sample,id:'sample-002',type:'test'})).status,200);
 await rpc('events/unsubscribe',params);
 assert.equal((await request('/inbox',sample)).status,409);
 assert.equal(messages.length,2);
 await rpc('events/subscribe',{...params,ttlMs:1});
 await new Promise(r=>setTimeout(r,15));assert.equal((await request('/inbox',sample)).status,409);
});
