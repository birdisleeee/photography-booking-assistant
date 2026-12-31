const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createECDH,randomBytes,createPublicKey,verify}=require('node:crypto');
const {setup}=require('../paidan-booking/tests/harness.cjs');
const assets=['notify-sw.js','notify-app.webmanifest','notify-icon.png'];
const makeSubscription=(name='test')=>{
 const key=createECDH('prime256v1');
 return {endpoint:'https://fcm.googleapis.com/fcm/send/'+name,keys:{p256dh:key.generateKeys('base64url'),auth:randomBytes(16).toString('base64url')}};
};
test('public notification assets contain no session data and do not unlock admin APIs',async()=>{
 const single=await setup({empty:true});
 const hosted=await require('../public-service/tests/harness.cjs').setup();
 for(const [prefix,call] of [['',single.raw],['/t/demo',hosted.call]]){
  const urls=assets.map(n=>prefix+'/admin/'+n);
  const [worker,manifest,icon]=await Promise.all(urls.map(u=>call(u)));
  assert.equal(worker.status,200);
  assert.match(worker.headers.get('content-type'),/javascript/);
  const code=await worker.text();
  assert.doesNotMatch(code,/fetch\(|ADMIN_KEY|privateKey|synthetic-admin|importScripts/);
  const callbacks={},shown=[],opened=[];
  const self={addEventListener:(k,f)=>callbacks[k]=f,registration:{scope:'https://booking.test'+prefix+'/admin/',showNotification:(...a)=>shown.push(a)},clients:{matchAll:async()=>[],openWindow:u=>opened.push(u)}};
  new Function('self',code)(self);
  let done;
  const waitUntil=p=>done=p;
  callbacks.push({data:{json:()=>({type:'payment',date:'5月1日',time:'10:00-11:00',id:'demo',url:'https://evil.invalid',cn:'sensitive'})},waitUntil});
  await done;
  assert.match(shown[0][1].body,/请核对.*5月1日.*10:00/);assert.doesNotMatch(JSON.stringify(shown),/sensitive/);
  callbacks.notificationclick({notification:{close(){}},waitUntil});
  await done;
  const meta=await manifest.json();
  assert.equal(meta.display,'standalone');assert.equal(meta.id,prefix+'/admin');
  assert.equal(opened[0],'https://booking.test'+meta.start_url);
  assert.equal(icon.headers.get('content-type'),'image/png');
  assert.equal(Buffer.from(await icon.arrayBuffer()).readUInt32BE(16),512);
  const denied=await call(prefix+'/admin/api/watch-settings');
  assert.equal(denied.status,401);
 }
 assert.equal((await hosted.call('/t/../admin/notify-sw.js')).status,404);
});
for(const path of ['paidan-booking','public-service/core']){
 test(path+' isolates browser subscriptions, signs Web Push, replaces devices, stops on expiry and blocks redirects',async t=>{
  const runtime=await import('../'+path+'/watch-runtime.js');
  const {storage,env}=await setup({empty:true});
  const config='/admin/api/watch-settings';
  const grant=notifications=>storage.put('service:grant',{status:'active',quota:{notifications}});
  await grant(30);
  const call=async(data,url=config)=>{
   const r=await runtime.watchRoute(new Request('https://booking.example.org'+url,{headers:{'X-Admin-Key':env.ADMIN_KEY},method:data?'POST':'GET',body:JSON.stringify(data)}),env,storage);
   return {statusCode:r.status,...await r.json()};
  };
  const pushkey=()=>call({operation:'push-key',revision:0});
  const {applicationKey}=await pushkey();
  assert.equal((await pushkey()).applicationKey,applicationKey);
  assert.match(applicationKey,/^B[\w-]{86}$/);
  const {storage:other}=await setup({empty:true});
  const {preparePush}=await import('../'+path+'/browser-push.js');
  assert.notEqual(await preparePush(other),applicationKey);
  const sub=makeSubscription(),draft={enabled:true,channel:'system',revision:0,applicationKey,events:['booking','payment','cancel']};
  for(const subscription of [null,{},...['http://fcm.googleapis.com/x','https://fcm.googleapis.com.test/x','https://127.0.0.1/a','https://fcm.googleapis.com:8443/x','https://user@web.push.apple.com/abc'].map(endpoint=>({...sub,endpoint})),{...sub,keys:{...sub.keys,auth:'bad'}}]){
   assert.equal((await call({...draft,subscription})).statusCode,400);
  }
  assert.equal((await call({...draft,subscription:sub,applicationKey:'wrong'})).statusCode,400);
  const first=await call({...draft,subscription:sub});
  assert.ok(first.ok);assert.ok(first.config.device);
  const initial=await call();
  const hidden=JSON.stringify([initial,first]);
  for(const value of [sub.endpoint,sub.keys.auth,sub.keys.p256dh,(await storage.get('watch:browser-vapid')).privateKey])assert(!hidden.includes(value));
  const deliveries=[];let status=201,interleave;
  t.mock.method(global,'fetch',async(url,req)=>{
   deliveries.push({url,req});
   if(interleave)await interleave();
   return new Response(null,{status,headers:{Location:'https://invalid.example.org/'}});
  });
  async function sendTest(revision){
   await storage.put('watch:status',{});
   return call({revision},'/admin/api/watch-test');
  }
  assert.ok((await sendTest(1)).ok);
  const {url,req}=deliveries[0];
  assert.equal(url,sub.endpoint);assert.equal(req.redirect,'manual');
  assert.equal(req.headers['content-encoding'],'aes128gcm');
  assert.equal(req.body.byteLength,4096);
  const [jwt,k]=req.headers.authorization.slice(8).split(', k=');
  assert.equal(k,applicationKey);
  const raw=Buffer.from(k,'base64url'),[h,b,s]=jwt.split('.');
  const publicKey=createPublicKey({format:'jwk',key:{kty:'EC',crv:'P-256',x:raw.subarray(1,33).toString('base64url'),y:raw.subarray(33).toString('base64url')}});
  assert(verify('sha256',Buffer.from(h+'.'+b),{key:publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(s,'base64url')));
  assert.equal(JSON.parse(Buffer.from(b,'base64url')).aud,'https://fcm.googleapis.com');
  status=302;assert.equal((await sendTest(1)).statusCode,502);assert.equal(deliveries.length,2);
  const enqueue=async()=>{
   const order=JSON.stringify({cn:'client',date:'5月1日',timeSlot:'08:00-09:00'});
   const items=await runtime.watchStage(storage,new Map([['e:fest/o:id',order]]),new Map(),async()=>'[]');
   assert.equal(items.length,1);await runtime.watchCommit(storage,items);
  };
  await enqueue();status=503;await runtime.watchAlarm(storage);assert.equal((await call()).pending,1);
  assert.equal((await call({...draft,revision:1,device:'wrong'})).statusCode,400);
  const save=revision=>call({...draft,revision,subscription:makeSubscription('device-'+revision)});
  assert.ok((await save(1)).ok);assert.equal((await call()).pending,0);
  await enqueue();status=410;
  interleave=async()=>{assert.ok((await save(2)).ok)};
  await runtime.watchAlarm(storage);
  assert.equal((await call()).config.enabled,true);
  interleave=null;
  await enqueue();await runtime.watchAlarm(storage);
  assert.match(deliveries.at(-1).url,/device-2/);
  assert.equal((await call()).config.enabled,false);assert.equal((await call()).pending,0);
  assert.equal((await storage.get('watch:config')).browser,undefined);
  assert.equal(await storage.getAlarm(),null);
  assert.ok((await save(4)).ok);
  if(path.includes('service')){
   await grant(0);const count=deliveries.length;
   assert.equal((await sendTest(5)).statusCode,429);assert.equal(deliveries.length,count);
  }
  assert.ok((await call({...draft,revision:5,enabled:false})).ok);
  assert.equal((await storage.get('watch:config')).browser,undefined);
 });
}
