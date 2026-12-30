const {test}=require('node:test');
const assert=require('node:assert/strict');
const {setup}=require('./harness.cjs');
const quota={events:20,orders:200,bytes:100*1048576,notifications:600,requestsPerDay:1000};
const cookieOf=r=>r.headers.get('Set-Cookie').split(';')[0];
async function accounts(){
 const {env,call,tenants,registryStorage}=await setup();
 const owner=cookieOf(await call('/service/api/owner-login',{data:{key:env.OWNER_KEY}}));
 const review=(id,revision,changes={})=>call('/service/api/owner/review',{cookie:owner,
  data:{id,expectedRevision:revision,quota,status:'active',note:'',...changes}});
 async function register(username,notice){
  const r=await call('/service/api/register',{data:{username,name:'演示',password:'synthetic-passphrase',contact:'Example',reason:'Test'}});
  const user=(await r.json()).user;
  assert.equal((await review(user.id,0,notice)).status,200);
  return {user,cookie:cookieOf(r)};
 }
 const first=await register('alice',{notify:true,note:'Welcome to the studio'});
 const second=await register('bobbie');
 return {owner,call,review,first,second,registryStorage,storage:tenants.get(first.user.id).ctx.storage};
}
test('only the intended account gets the latest message, acknowledgement is idempotent',async()=>{
 const {owner,first,second,call,review,registryStorage}=await accounts();
 const {cookie,user}=first;
 const me=async cookie=>(await call('/service/api/me',{cookie})).json();
 const notice=(await me(cookie)).creatorMessage;
 assert.equal(notice.read,false);
 assert.equal((await me(second.cookie)).creatorMessage,null);
 const guest=await call('/t/alice/');
 assert.equal(guest.status,200);assert.doesNotMatch(await guest.text(),/Welcome to the studio/);
 assert.equal((await call('/t/alice/admin',{cookie})).headers.get('Location'),'/app?next=admin');
 const read=(cookie,id)=>call('/service/api/message-read',{cookie,data:{id,userId:user.id}});
 assert.equal((await read('',notice.id)).status,401);
 assert.equal((await read(owner,notice.id)).status,401);
 assert.equal((await read(second.cookie,notice.id)).status,409);
 assert.equal((await review(user.id,1,{notify:true,note:'Updated'})).status,200);
 assert.equal((await read(cookie,notice.id)).status,409);
 const latest=(await me(cookie)).creatorMessage;assert.equal(latest.read,false);
 const listUsers=async()=> (await (await call('/service/api/owner/list',{cookie:owner})).json()).users;
 const before=(await listUsers()).find(x=>x.id===user.id);
 assert.equal(before.messageReadAt,null);assert.equal(before.messageState,'unread');
 const ack=await (await read(cookie,latest.id)).json();
 assert(ack.ok&&Number.isFinite(Date.parse(ack.readAt)));
 assert.equal((await (await read(cookie,latest.id)).json()).readAt,ack.readAt);
 assert.equal((await registryStorage.get('audit:message:'+latest.id)).at,ack.readAt);
 assert.equal((await registryStorage.list({prefix:'audit:message:'})).size,1);
 assert.equal((await me(cookie)).creatorMessage.readAt,ack.readAt);
 assert.equal((await me(cookie)).creatorMessage.read,true);
 assert.equal((await me(cookie)).user.revision,2);
 assert.equal((await call('/t/alice/admin',{cookie})).status,200);
 const list=await (await call('/service/api/owner/list',{cookie:owner})).json();
 assert.equal(list.users.find(x=>x.id===user.id).messageState,'read');
 assert.equal(list.users.find(x=>x.id===user.id).messageReadAt,ack.readAt);
 assert.deepEqual(list.usageById[user.id].quota,quota);
 assert.equal((await review(user.id,2,{notify:true,note:' '})).status,400);
});

test('grant cannot undercut used records, storage reservations or daily requests',async()=>{
 const {storage,first,review}=await accounts();
 await storage.put('service:usage',{events:3,orders:12,bytes:81000,notifications:100});
 await storage.put('service:daily',{day:new Date().toISOString().slice(0,10),count:20});
 await storage.put('watch:q:example',{});
 for(const partial of [{orders:10},{events:1},{bytes:82000},{notifications:99},{requestsPerDay:15}]){
  assert.equal((await review(first.user.id,1,{quota:{...quota,...partial}})).status,409);
  assert.equal((await storage.get('service:grant')).revision,1);
 }
 assert.equal((await review(first.user.id,1,{quota})).status,200);
 assert.equal((await storage.get('service:usage')).orders,12);
});

test('exports require the correct active session and contain only schedule fields',async()=>{
 const {first,second,call,review,storage,owner}=await accounts();
 const {cookie}=first,path='/t/alice/admin/api/export';
 for(const c of ['',owner,second.cookie])assert.equal((await call(path,{cookie:c,data:{}})).status,401);
 assert.equal((await call(path,{cookie})).status,405);
 const empty=await (await call(path,{cookie,data:{}})).json();assert.deepEqual(empty.events,[]);
 const event={name:'Test',year:2027,dates:['5月1日'],shootDates:{'5月1日':'2027-05-01'},slots:['12:30-13:00'],
  price:65,publicConfig:{wechat:'DO-NOT-INCLUDE'},requestId:crypto.randomUUID(),expectedActiveId:null};
 const publish=data=>call('/t/alice/admin/api/event-publish',{cookie,data});
 const ev=(await (await publish(event)).json()).event;
 const booking={eventId:ev.id,date:'5月1日',timeSlot:'12:30-13:00',cn:'Test',phone:'13900000000',character:'Example',requestId:crypto.randomUUID()};
 const {id}=await (await call('/t/alice/api/order',{data:booking})).json();
 assert.equal((await call('/t/alice/admin/api/payment-record',{cookie,data:{id,payment:{status:'deposit',mode:'normal',amount:65,depositAmount:25}}})).status,200);
 assert.equal((await call('/t/alice/api/cancel',{data:{id,phone:booking.phone}})).status,200);
 assert.equal((await publish({...event,expectedActiveId:ev.id,requestId:crypto.randomUUID()})).status,200);
 const res=await call(path,{cookie,data:{userId:second.user.id}});
 assert.equal(res.headers.get('Cache-Control'),'no-store');
 const out=await res.json();assert.equal(out.next,null);assert.equal(out.events.length,2);
 const archived=out.events[1],o=archived.orders[0];
 assert.equal(archived.status,'archived');assert.equal(o.date,'2027-05-01');assert.equal(o.cancelled,true);
 assert.equal(o.payment.amount,65);assert.equal(o.payment.depositAmount,25);
 assert.doesNotMatch(JSON.stringify(out),/DO-NOT-INCLUDE|password|internal-only|requestId/);
 const cursor={event:0,offset:0,revision:(await storage.get('service:usage')).dataRevision};
 assert.equal((await call('/t/alice/admin/api/config',{cookie,data:{price:50}})).status,200);
 assert.equal((await call(path,{cookie,data:{cursor}})).status,409);
 assert.equal((await review(first.user.id,1,{status:'suspended'})).status,200);
 assert.equal((await call(path,{cookie,data:{}})).status,404);
});

test('editing an event requires its own photographer and does not use another event quota',async()=>{
 const {first,second,call,storage}=await accounts();
 const {cookie}=first;
 const data={name:'Test',year:2027,dates:['5月1日'],shootDates:{'5月1日':'2027-05-01'},slots:['12:30-13:00'],
  price:65,publicConfig:{location:'Room A'},requestId:crypto.randomUUID(),expectedActiveId:null};
 const ev=(await (await call('/t/alice/admin/api/event-publish',{cookie,data})).json()).event;
 const url='/t/alice/admin/api/event-update?ev='+ev.id;
 const edit={...ev,eventId:ev.id,expected:ev,expectedPrice:ev.price,dates:['5月1日','5月2日'],
  shootDates:{...ev.shootDates,'5月2日':'2027-05-02'},publicConfig:{location:'Room B'}};
 for(const c of ['',second.cookie])assert.equal((await call(url,{cookie:c,data:edit})).status,401);
 const r=await call(url,{cookie,data:edit});
 assert.equal(r.status,200);
 const updated=(await r.json()).event;
 assert.equal((await storage.get('service:usage')).events,1);
 const guest=(await (await call('/t/alice/api/event')).json()).event;
 assert.equal(guest.id,ev.id);
 assert.equal(guest.publicConfig.location,'Room B');
 assert.deepEqual(guest.dates,edit.dates);
 const booking={eventId:ev.id,date:'5月2日',timeSlot:ev.slots[0],cn:'Test',phone:'13900000000',character:'Example',requestId:crypto.randomUUID()};
 assert.ok((await (await call('/t/alice/api/order',{data:booking})).json()).id);
 assert.equal((await call(url,{cookie,data:{...edit,expected:updated,dates:ev.dates,shootDates:ev.shootDates}})).status,409);
});

test('hosted bookings preserve separate day schedules and pricing in exports',async()=>{
 const {first,call}=await accounts();
 const {cookie}=first,root='/t/alice';
 const data={name:'Test',year:2027,dates:['5月1日','5月2日'],shootDates:{'5月1日':'2027-05-01','5月2日':'2027-05-02'},
  slots:['12:30-13:00'],daySlots:{'5月1日':['12:30-13:00'],'5月2日':['14:00-14:30']},
  price:0,rates:{base:30,basic:5,fine:12.5},publicConfig:{},requestId:crypto.randomUUID(),expectedActiveId:null};
 const ev=(await (await call(root+'/admin/api/event-publish',{cookie,data})).json()).event;
 const booking={eventId:ev.id,date:'5月2日',timeSlot:'14:00-14:30',cn:'Test',phone:'13900000000',character:'Example',
  photos:{...data.rates,basicCount:4,fineCount:3},requestId:crypto.randomUUID()};
 const {id}=await (await call(root+'/api/order',{data:booking})).json();
 assert.ok(id);
 const lookup=await (await call(root+'/api/my-orders',{data:{query:id}})).json();
 assert.deepEqual(lookup.orders[0].photoCounts,{basic:4,fine:3});
 assert.equal(lookup.orders[0].photos,undefined);
 const out=await (await call(root+'/admin/api/export',{cookie,data:{}})).json();
 assert.deepEqual(out.events[0].daySlots,data.daySlots);
 assert.deepEqual(out.events[0].rates,data.rates);
 assert.deepEqual(out.events[0].orders[0].photos,{...booking.photos,total:87.5});
 assert.equal(out.events[0].orders[0].payment.amount,87.5);
});

test('hosted posters are isolated by studio and release quota on removal',async()=>{
 const {first,second,call,storage}=await accounts();
 const {cookie}=first;
 const jpeg='data:image/jpeg;base64,'+Buffer.from([255,216,255,...Array(20000).fill(1),255,217]).toString('base64');
 const data={name:'Test',year:2027,dates:['5月1日'],shootDates:{'5月1日':'2027-05-01'},slots:['12:30-13:00'],
   price:35,publicConfig:{},requestId:crypto.randomUUID(),expectedActiveId:null,posters:[jpeg]};
 const ev=(await (await call('/t/alice/admin/api/event-publish',{cookie,data})).json()).event;
 const used=(await storage.get('service:usage')).bytes;
 const path='/api/poster?ev='+ev.id+'&id='+ev.posters[0];
 assert.equal((await call('/t/alice'+path)).status,200);
 assert.equal((await call('/t/bobbie'+path)).status,404);
 assert.equal((await call('/t/alice/admin'+path,{cookie:second.cookie})).status,401);
 assert.equal((await call('/t/alice/admin'+path,{cookie})).status,200);
 const update={...ev,expected:ev,expectedPrice:35,eventId:ev.id,posters:[]};
 assert.equal((await call('/t/alice/admin/api/event-update?ev='+ev.id,{cookie,data:update})).status,200);
 assert.equal((await call('/t/alice'+path)).status,404);
 assert.ok(used-(await storage.get('service:usage')).bytes>=20000);
});

test('hosted fixed retouch counts allow changing the group size and survive export',async()=>{
 const {first,call}=await accounts();
 const {cookie}=first,root='/t/alice';
 const rates={base:30,duo:50,extraPerson:10,sessionFee:10,basic:5,fine:12.5,retouch:true,defaultBasic:3,defaultFine:1,fixedCounts:true};
 const data={name:'Demo',year:2027,dates:['5月1日'],shootDates:{'5月1日':'2027-05-01'},slots:['12:30-13:00'],price:40,
   rates,publicConfig:{},requestId:crypto.randomUUID(),expectedActiveId:null};
 const ev=(await (await call(root+'/admin/api/event-publish',{cookie,data})).json()).event;
 const book=basicCount=>call(root+'/api/order',{data:{eventId:ev.id,date:'5月1日',timeSlot:data.slots[0],cn:'Test',phone:'13900000000',
   character:'Example',photos:{...rates,people:2,basicCount,fineCount:1},requestId:crypto.randomUUID()}});
 assert.equal((await book(0)).status,400);
 assert.equal((await book(3)).status,200);
 const out=await (await call(root+'/admin/api/export',{cookie,data:{}})).json();
 assert.deepEqual(out.events[0].rates,rates);
 const firstOrder=out.events[0].orders[0];
 assert.equal(firstOrder.payment.amount,87.5);
 assert.deepEqual(firstOrder.photos,{...rates,people:2,basicCount:3,fineCount:1,shootFee:60,total:87.5});
});
