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
