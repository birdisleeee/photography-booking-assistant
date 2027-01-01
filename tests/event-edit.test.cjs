const {test}=require('node:test');
const assert=require('node:assert/strict');
const {setup}=require('../paidan-booking/tests/harness.cjs');

async function fixture(){
 const ctx=await setup({sourceRoot:process.env.CLAIM_TEST_SOURCE||undefined});
 const {raw,event,env}=ctx;
 const headers={Origin:'http://127.0.0.1:8151','X-Admin-Key':env.ADMIN_KEY};
 const post=(path,d,id=event.id)=>raw('/admin/api/'+path+'?ev='+id,d,headers);
 const update=(d,id)=>post('event-update',d,id);
 const orders=async id=>(await post('orders',{},id)).json();
 const edit={...event,name:'Changed',eventId:event.id,expected:event,expectedPrice:event.price,
  dates:[...event.dates,'10月3日'],shootDates:{...event.shootDates,'10月3日':'2027-10-03'},price:72,
  publicConfig:{...event.publicConfig,location:'Room A'}};
 return {...ctx,update,orders,edit};
}

test('editing keeps the id, orders and locked times, and updates guest settings',async()=>{
 const {event,raw,orders,update,edit}=await fixture();
 const before=await orders();
 const result=await update(edit);
 assert.equal(result.status,200);
 const after=await orders();
 assert.equal(after.event.id,event.id);
 assert.equal(after.event.status,'active');
 assert.deepEqual(after.orders,before.orders);
 assert.deepEqual(after.booked['10月2日'],before.booked['10月2日']);
 assert.equal(after.config.price,72);
 const guest=(await (await raw('/api/event')).json()).event;
 assert.equal(guest.publicConfig.location,'Room A');
 assert.deepEqual(guest.dates,edit.dates);
 assert.equal((await update(edit)).status,200);
 assert.equal((await update({...edit,name:'Stale'})).status,409);
 assert.equal((await orders()).event.name,edit.name);
});

test('reject wrong event, invalid dates, stale prices and conflicts without writing',async()=>{
 const {raw,event,orders,edit,update}=await fixture();
 const before=await orders();
 assert.ok([401,403].includes((await raw('/admin/api/event-update?ev='+event.id,edit,{Origin:'http://127.0.0.1:8151'})).status));
 assert.equal((await update(edit,'other')).status,409);
 assert.equal((await update({...edit,expectedPrice:500})).status,409);
 assert.equal((await update({...edit,dates:['2月30日'],shootDates:{'2月30日':'2027-02-30'}})).status,400);
 assert.equal((await update({...edit,slots:event.slots.slice(0,2)})).status,409);
 assert.equal((await update({...edit,dates:['10月3日'],shootDates:{'10月3日':'2027-10-03'}})).status,409);
 assert.equal((await update({...edit,year:2028,dates:event.dates,shootDates:{'10月2日':'2028-10-02'}})).status,409);
 assert.deepEqual(await orders(),before);
});

test('imported archives may remain unscheduled and cannot be reopened or lose recorded days',async()=>{
 const {event,kv,orders,update}=await fixture();
 const archive={id:'archive',name:'26 demo',dates:['2月2日'],status:'archived',slots:[],price:0,imported:true};
 kv.set('events',JSON.stringify([event,archive]));
 kv.set('e:archive/records',JSON.stringify([{date:'2.2',time:'12:00',paid:true,amount:30}]));
 const data={eventId:archive.id,expected:archive,expectedPrice:0,name:'Edited',status:'active',
   slots:[],year:2026,price:30,publicConfig:{},dates:['2月3日'],shootDates:{'2月3日':'2026-02-03'}};
 const before=await orders(archive.id);
 assert.equal((await update(data,archive.id)).status,409);
 assert.equal((await update({...data,dates:['2月2日','2月3日'],shootDates:{...data.shootDates,'2月2日':'2026-02-02'}},archive.id)).status,200);
 const after=await orders(archive.id);
 assert.deepEqual(after.records,before.records);
 assert.equal(after.event.status,'archived');
 assert.equal(after.event.name,'Edited');
 assert.equal((await orders()).event.status,'active');
});

test('publishing keeps earlier links bookable until the selected event is manually archived',async()=>{
 const {raw,event,env,orders}=await fixture();
 const origin={Origin:'http://127.0.0.1:8151'};
 const admin=(path,d)=>raw('/admin/api/'+path,d,{...origin,'X-Admin-Key':env.ADMIN_KEY});
 const guest=async(id='')=>(await (await raw('/api/event'+(id?'?ev='+id:''))).json()).event;
 const slots=async id=>(await (await raw('/api/booked?ev='+id)).json()).booked[event.dates[0]];
 const user=await raw('/api/customer/auth/register',{username:'GuestTest',password:'synthetic-password-A'},origin);
 const headers={...origin,Cookie:user.headers.get('Set-Cookie').split(';')[0]};
 const booking={date:event.dates[0],timeSlot:event.slots[0],cn:'GuestTest',phone:'13900000000',character:'Example'};
 const book=eventId=>raw('/api/order',{...booking,eventId,requestId:crypto.randomUUID()},headers);
 const publish={...event,name:'Another event',expectedActiveId:event.id,requestId:crypto.randomUUID()};
 const next=(await (await admin('event-publish',publish)).json()).event;
 assert.equal((await guest()).id,next.id);
 assert.equal((await guest(event.id)).name,event.name);
 assert.equal((await orders(event.id)).event.status,'active');
 const {id}=await (await book(event.id)).json();
 assert.ok(id);
 assert.ok((await slots(event.id)).includes(booking.timeSlot));
 assert.deepEqual(await slots(next.id),[]);
 assert.equal((await book(next.id)).status,200);
 assert.equal((await raw('/api/customer/cancel',{eventId:event.id,id},headers)).status,200);
 assert.ok(!(await slots(event.id)).includes(booking.timeSlot));
 assert.deepEqual(await slots(next.id),[booking.timeSlot]);
 const legacy=(await (await admin('event-new',{...event,name:'Legacy creation'})).json()).event;
 assert.equal((await guest()).id,legacy.id);
 assert.equal((await guest(next.id)).id,next.id);
 assert.equal((await guest(event.id)).id,event.id);
 assert.equal((await admin('event-archive',{id:next.id})).status,200);
 assert.equal((await orders(next.id)).event.status,'archived');
 assert.equal((await orders(next.id)).orders.length,1);
 for(const closed of [next.id,'invalid']){
  assert.ok(!(await guest(closed)));
  assert.equal((await raw('/api/booked?ev='+closed)).status,404);
  assert.equal((await book(closed)).status,409);
 }
 assert.equal((await admin('event-archive',{id:legacy.id})).status,200);
 assert.equal((await guest()).id,event.id);
});
