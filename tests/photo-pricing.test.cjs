const {test}=require('node:test');
const assert=require('node:assert/strict');
const {setup}=require('../paidan-booking/tests/harness.cjs');

const day1='5月1日',day2='5月2日';
const event={name:'Spring',year:2027,dates:[day1,day2],shootDates:{[day1]:'2027-05-01',[day2]:'2027-05-02'},
 slots:['12:00-12:30'],daySlots:{[day1]:['12:00-12:30'],[day2]:['14:00-14:30','14:30-15:00']},
 price:35,rates:{base:30,basic:5.1,fine:12.5},publicConfig:{}};

async function fixture(){
 const {raw,env}=await setup({empty:true,sourceRoot:process.env.CLAIM_TEST_SOURCE||undefined});
 const origin={Origin:'http://127.0.0.1:8151'};
 const user=await raw('/api/customer/auth/register',{username:'GuestTest',password:'synthetic-password-A'},origin);
 const headers={...origin,Cookie:user.headers.get('Set-Cookie').split(';')[0]};
 const admin=(path,d={},id='')=>raw('/admin/api/'+path+'?ev='+id,d,{...origin,'X-Admin-Key':env.ADMIN_KEY});
 const publish=ev=>admin('event-publish',{...ev,expectedActiveId:null,requestId:crypto.randomUUID()});
 const info=(await (await publish(event)).json()).event;
 const post=(action,d)=>admin(action,d,info.id);
 const orders=async()=> (await (await post('orders')).json()).orders;
 const photos={...event.rates,basicCount:3,fineCount:2,total:1};
 const data={date:day2,cn:'Test',phone:'13900000000',character:'Example',photos};
 const book=opts=>raw('/api/order',{eventId:info.id,requestId:crypto.randomUUID(),...data,timeSlot:event.daySlots[day2][0],...opts},headers);
 const change=(order,counts)=>post('order-update',{id:order.id,eventId:info.id,changes:{photos:counts},expected:{photos:order.photos,paymentAt:order.payment.updatedAt??null}});
 const edit=patch=>post('event-update',{...info,expected:info,expectedPrice:info.price,eventId:info.id,...patch});
 const customer=()=>raw('/api/customer/orders',undefined,headers);
 return {raw,post,edit,info,orders,book,photos,data,change,customer};
}

test('per-day hours apply to the guest and every manual scheduling action',async()=>{
 const {raw,book,post,info,edit,data,orders}=await fixture();
 const guest=(await (await raw('/api/event')).json()).event;
 assert.deepEqual(guest.daySlots,event.daySlots);
 assert.deepEqual(guest.rates,event.rates);
 assert.equal((await book({timeSlot:event.slots[0]})).status,409);
 for(const path of ['book','slot','release'])assert.ok((await post(path,{...data,slot:event.slots[0]})).status>=400);
 assert.equal((await edit({daySlots:{...event.daySlots,[day2]:['12:30-13:00','12:40-13:10']}})).status,400);
 assert.equal((await edit({daySlots:{[day1]:event.slots}})).status,400);
 assert.equal((await edit({rates:{...event.rates,base:-5}})).status,400);
 assert.equal((await edit({rates:{...event.rates,basic:0.001}})).status,400);
 assert.equal((await post('book',{...data,slot:event.daySlots[day2][0]})).status,200);
 const [manual]=await orders();
 assert.equal(manual.amount,70.3);
 const drop={...info.daySlots,[day2]:[info.daySlots[day2][1]]};
 assert.equal((await edit({daySlots:drop})).status,409);
 const later=['10:00-10:30'];
 assert.equal((await edit({slots:later,daySlots:{...info.daySlots,[day1]:later}})).status,200);
});

test('server checks counts, uses exact cents and keeps original rates when prices change',async()=>{
 const {book,photos,post,orders,change,customer,edit}=await fixture();
 for(const bad of [null,{...photos,basic:0},...[-1,1.5,'2',null,10000].map(fineCount=>({...photos,fineCount}))]){
  assert.equal((await book({photos:bad})).status,400);
 }
 assert.equal((await book({})).status,200);
 const [o]=await orders();
 assert.equal(o.photos.total,70.3);assert.equal(o.payment.status,'unpaid');
 assert.equal((await edit({rates:{base:100,basic:8,fine:50}})).status,200);
 assert.equal((await change(o,{basicCount:2,fineCount:0})).status,200);
 assert.equal((await change(o,{basicCount:10,fineCount:3})).status,409);
 const [revised]=await orders();assert.equal(revised.amount,40.2);assert.equal(revised.photos.base,30);
 assert.deepEqual((await (await customer()).json()).orders[0].photos,revised.photos);
 const pay=(status,amount,depositAmount)=>post('payment-record',{id:o.id,payment:{mode:'normal',amount,status,depositAmount}});
 assert.equal((await pay('paid',35)).status,409);
 assert.equal((await pay('deposit',40.2,38)).status,200);
 const [deposit]=await orders();
 assert.equal((await change(deposit,{basicCount:0,fineCount:0})).status,409);
 assert.equal((await change(deposit,{basicCount:0,fineCount:2})).status,200);
 const [adjusted]=await orders();
 assert.equal(adjusted.payment.depositAmount,38);assert.equal(adjusted.payment.amount,55);
 assert.equal((await pay('paid',55)).status,200);
 assert.equal((await change((await orders())[0],{basicCount:1,fineCount:2})).status,200);
 const [final]=await orders();
 assert.equal(final.photos.total,60.1);assert.equal(final.payment.amount,55);assert.equal(final.amount,55);
});

test('with no base fee at least one photo is required, and discounts survive quantity edits',async()=>{
 const {edit,book,orders,change,post,photos}=await fixture();
 assert.equal((await edit({rates:{...event.rates,base:0}})).status,200);
 const counts={...photos,base:0,basicCount:0,fineCount:0};
 assert.equal((await book({photos:counts})).status,400);
 assert.equal((await book({photos:{...counts,fineCount:4}})).status,200);
 const [o]=await orders();
 assert.equal(o.amount,50);
 assert.equal((await post('payment-record',{id:o.id,payment:{mode:'discount',status:'unpaid',amount:40,reason:'Test'}})).status,200);
 assert.equal((await change((await orders())[0],{basicCount:4,fineCount:4})).status,200);
 const [after]=await orders();assert.equal(after.amount,40);assert.equal(after.photos.total,70.4);
});

test('a full 14-day schedule can be resaved with the original timetable as a concurrency check',async()=>{
 const {edit,post}=await fixture();
 const dates=Array.from({length:14},(_,i)=>'5月'+(i+1)+'日');
 const time=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
 const slots=Array.from({length:100},(_,i)=>time(480+5*i)+'-'+time(485+5*i));
 const full={dates,slots,shootDates:Object.fromEntries(dates.map((d,i)=>[d,'2027-05-'+String(i+1).padStart(2,'0')])),
  daySlots:Object.fromEntries(dates.map(d=>[d,slots])),
  publicConfig:{extra:'拍'.repeat(1000),late:'迟'.repeat(1000),paymentNote:'付'.repeat(1000),
   subtitle:'约'.repeat(150),location:'场'.repeat(150),equipment:'机'.repeat(150),lighting:'灯'.repeat(150),remarkHint:'提'.repeat(200)}};
 const first=await edit(full);
 assert.equal(first.status,200);
 const {event:original}=await first.json();
 const data={...original,eventId:original.id,expected:original,expectedPrice:original.price,name:'Revised'};
 assert.ok(Buffer.byteLength(JSON.stringify(data))>64000);
 assert.equal((await post('event-update',data)).status,200);
});
