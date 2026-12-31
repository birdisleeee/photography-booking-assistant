import { imageDigest, readStored, prepareImages, commitImages, cleanImages, imageMaintenance } from './image-storage.js';
import { enforceCommitQuota } from '../quota.js';
// Request handlers shared by the production entrypoint and integration tests.
import { watchRoute, watchStage, watchCommit, watchAlarm } from './watch-runtime.js';
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
const read=async(env,key,fallback=null)=>{const v=await env.PAIDAN_KV.get(key);return v===null?fallback:JSON.parse(v);};
const write=(env,key,value)=>env.PAIDAN_KV.put(key,JSON.stringify(value));
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const amount=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1000000&&Math.abs(v*100-Math.round(v*100))<1e-6;
export const slotsForDay=(event,day)=>event.daySlots?.[day]??event.slots??[];
// Read legacy flat, per-photo and group rates without rewriting past orders.
function bookingRates(event){
  const r=event.rates;
  if(r?.fixedCounts!==undefined)return r;
  const group=r?.duo!==undefined;
  return {sessionFee:group?0:(r?.base??event.price??0),base:group?r.base:0,duo:r?.duo??0,
    extraPerson:r?.extraPerson??0,retouch:true,basic:r?.basic??0,fine:r?.fine??0,
    defaultBasic:0,defaultFine:0,fixedCounts:false};
}
const validCount=n=>Number.isSafeInteger(n)&&n>=0&&n<=9999;
function validRates(r){
 if(!r||typeof r!=='object'||Array.isArray(r)||!['base','basic','fine'].every(k=>amount(r[k])))return false;
 if(Object.keys(r).length===3)return true;
 if(Object.keys(r).length===10){
  if(r.retouch!==true||typeof r.fixedCounts!=='boolean'||!amount(r.sessionFee)||!amount(r.duo)||!amount(r.extraPerson)||
     !validCount(r.defaultBasic)||!validCount(r.defaultFine))return false;
  const defaults=r.defaultBasic*Math.round(r.basic*100)+r.defaultFine*Math.round(r.fine*100);
  return defaults+Math.round(r.sessionFee*100)+Math.round(Math.max(r.base,r.duo)*100)<=100000000;
 }
 return Object.keys(r).length===6&&amount(r.duo)&&amount(r.extraPerson)&&typeof r.retouch==='boolean'&&
  (r.retouch||(!r.basic&&!r.fine));
}
function quote(rates,counts){
 const {basicCount,fineCount}=counts||{};
 if(![basicCount,fineCount].every(validCount))throw Error('修图张数须为 0 到 9999 之间的整数。');
 const {base,basic,fine,duo,extraPerson,retouch}=rates,people=counts.people;
 const group=duo!==undefined;
 if(group&&(!Number.isInteger(people)||people<1||people>9999))throw Error('请填写正确的拍摄人数。');
 if(retouch===false&&(basicCount||fineCount))throw Error('本届未开启额外修图收费。');
 const shoot=Math.round((rates.sessionFee??0)*100)+(group&&people>1?Math.round(duo*100)+(people-2)*Math.round(extraPerson*100):Math.round(base*100));
 if(!basicCount&&!fineCount&&!shoot&&retouch!==false&&(rates.fixedCounts===undefined||(!rates.fixedCounts&&(basic||fine))))throw Error('请至少选择一张普修或精修。');
 const total=(shoot+basicCount*Math.round(basic*100)+fineCount*Math.round(fine*100))/100;
 if(!amount(total))throw Error('请核对人数、修图张数和金额。');
 const {sessionFee,defaultBasic,defaultFine,fixedCounts}=rates;
 return {base,basic,fine,...(fixedCounts===undefined?{}:{sessionFee,defaultBasic,defaultFine,fixedCounts}),...(group?{duo,extraPerson,retouch,people,shootFee:shoot/100}:{}),basicCount,fineCount,total};
}
// Prices come from the saved event, never from a customer-supplied total.
export function priceBooking(event,data,order){
 if(!event.rates&&!data.photos)return;
 // Older clients can still book unchanged events. New events always require the full saved tariff.
 const rates=data.photos?.fixedCounts===undefined?event.rates:bookingRates(event);
 if(!rates||!['base','duo','extraPerson','retouch','basic','fine','sessionFee','defaultBasic','defaultFine','fixedCounts'].every(k=>data.photos?.[k]===rates[k]))
  throw Error('收费设置已更新，请刷新后核对。');
 if(rates.fixedCounts&&!order.manual&&(data.photos.basicCount!==rates.defaultBasic||data.photos.fineCount!==rates.defaultFine))
  throw Error('本届修图张数已固定，请刷新后重新确认。');
 order.photos=quote(rates,data.photos);
 order.amount=order.photos.total;
 order.payment={mode:'normal',status:'unpaid',amount:order.amount};
}
function changePhotos(target,d){
 if(!target.photos||!equal(target.photos,d.expected?.photos)||!equal(target.payment?.updatedAt??null,d.expected?.paymentAt??null))
  return reply({ok:false,error:'订单已更新，请刷新后再修改。'},409);
 let next;
 try{next=quote(target.photos,d.changes.photos);}catch(e){return reply({ok:false,error:e.message},400);}
 const p=target.payment;
 // Only open, regular-price bills follow changes in quantity.
 if(!target.paid&&p?.mode==='normal'&&p.status!=='paid'){
  if(p.status==='deposit'&&p.depositAmount>next.total)return reply({ok:false,error:'新金额低于已收定金，请先核对收款。'},409);
  p.amount=target.amount=next.total;
 }
 target.photos=next;
}
function validateSlots(slots,allowEmptySlots){
 if(!Array.isArray(slots)||(!allowEmptySlots&&!slots.length)||slots.length>100)throw Error('请设置拍摄时段');
 let last=-1;for(const slot of slots){const m=typeof slot==='string'&&slot.match(/^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$/);if(!m)throw Error('时段格式无效');const a=+m[1]*60+ +m[2],b=+m[3]*60+ +m[4];if(a>=b||a<last)throw Error('时段不能重叠');last=b;}
}
function validateEvent(d,allowEmptySlots=false){
 if(typeof d.name!=='string'||!d.name.trim()||d.name.length>40||!Number.isInteger(d.year)||d.year<2000||d.year>2100||!amount(d.price))throw Error('名称、年份或单价无效');
 if(!Array.isArray(d.dates)||!d.dates.length||d.dates.length>14||new Set(d.dates).size!==d.dates.length)throw Error('日期不能重复，最多14天');
 for(const day of d.dates){const iso=d.shootDates?.[day];if(!/^\d{4}-\d{2}-\d{2}$/.test(iso||'')||!Number.isFinite(Date.parse(iso))||new Date(iso).toISOString().slice(0,10)!==iso||Number(iso.slice(0,4))!==d.year||day!==Number(iso.slice(5,7))+'月'+Number(iso.slice(8,10))+'日')throw Error('拍摄日期无效');}
 validateSlots(d.slots,allowEmptySlots);
 if(d.daySlots!=null){
  if(typeof d.daySlots!=='object'||Array.isArray(d.daySlots)||Object.keys(d.daySlots).length!==d.dates.length||!equal(d.daySlots[d.dates[0]],d.slots))
   throw Error('请核对每日拍摄时间');
  for(const day of d.dates)validateSlots(d.daySlots[day],false);
 }
 if(d.rates!=null&&!validRates(d.rates))throw Error('请核对拍摄费、修图单价和默认张数');
 const limits={subtitle:150,location:150,equipment:150,lighting:150,late:1000,extra:1000,remarkHint:200,photographer:40,phone:30,wechat:80,alipay:80,paymentNote:1000};
 if(!d.publicConfig||typeof d.publicConfig!=='object'||Array.isArray(d.publicConfig)||Object.entries(d.publicConfig).some(([k,v])=>!Object.hasOwn(limits,k)||typeof v!=='string'||v.length>limits[k]))throw Error('客人页面设置无效');
}
// Only poster slots are addressable. Keep customer files and payment proofs private.
async function servePoster(url,env,admin){
 const ev=(await read(env,'events',[])).find(e=>e.id===url.searchParams.get('ev'));
 const id=url.searchParams.get('id'),index=ev?.posters?.indexOf(id)??-1;
 if(index<0||(!admin&&ev.status!=='active'))return reply({ok:false},404);
 const bytes=await env.PAIDAN_KV.get('e:'+ev.id+'/poster:'+index,{type:'arrayBuffer'});
 if(!bytes||await imageDigest(bytes)!==id)return reply({ok:false},404);
 return new Response(bytes,{headers:{'Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}});
}
// A submission may keep an existing slot or supply a new, browser-encoded JPEG.
// Only digests are saved on the event and in retry metadata.
async function parsePosters(items,previous=[]){
 if(!Array.isArray(items)||items.length>4)throw Error('每届最多上传 4 张接单条。');
 const files=new Map(),ids=[];
 for(const item of items){
  if(typeof item!=='string')throw Error('接单图格式无效。');
  if(previous.includes(item)){ids.push(item);continue;}
  if(!item.startsWith('data:image/jpeg;base64,')||item.length>1400000)throw Error('请重新选择接单图。');
  const raw=atob(item.slice(23));
  if(raw.length>1048576||raw.length<16||!raw.startsWith('\xff\xd8\xff')||!raw.endsWith('\xff\xd9'))throw Error('接单图无效或过大。');
  const bytes=new Uint8Array(raw.length);
  for(let i=0;i<bytes.length;i++)bytes[i]=raw.charCodeAt(i);
  const id=await imageDigest(bytes);
  ids.push(id);files.set(id,bytes.buffer);
 }
 return {ids,files};
}
async function savePosters(env,ev,{ids,files}){
 const previous=ev.posters||[],prefix='e:'+ev.id+'/poster:';
 // Read retained images before moving or clearing any slots.
 for(const [i,id] of ids.entries())if(id!==previous[i]&&!files.has(id)){
  const bytes=await env.PAIDAN_KV.get(prefix+previous.indexOf(id),{type:'arrayBuffer'});
  if(!bytes||await imageDigest(bytes)!==id)throw Error('接单图暂时无法读取。');
  files.set(id,bytes);
 }
 for(let i=0;i<Math.max(previous.length,ids.length);i++){
  if(previous[i]!==ids[i])await env.PAIDAN_KV.put(prefix+i,ids[i]?files.get(ids[i]):'');
 }
}

// Edit only the selected event. The coordinator serializes this check with bookings.
async function updateEvent(env,events,ev,selected,d,posters){
 if(!ev||!selected||ev.id!==d.eventId||d.expected?.id!==selected)
  return reply({ok:false,error:'届次不匹配，请重新打开本届设置。'},409);
 const fields=['name','year','dates','shootDates','slots','price','publicConfig'];
 const next=Object.fromEntries(fields.map(k=>[k,d[k]]));
 if((ev.daySlots&&!Object.hasOwn(d,'daySlots'))||(ev.rates&&!Object.hasOwn(d,'rates'))||
    (ev.rates?.fixedCounts!==undefined&&d.rates?.fixedCounts===undefined))
  return reply({ok:false,error:'编辑页面已更新，请刷新后再修改。'},409);
 if(d.daySlots!==undefined)next.daySlots=d.daySlots;
 if(d.rates!==undefined)next.rates=d.rates;
 if(posters)next.posters=posters.ids;
 const noSchedule=ev.status==='archived'&&!ev.slots?.length&&Array.isArray(next.slots)&&!next.slots.length;
 try{
  validateEvent(next,noSchedule);
  if(!next.shootDates||Array.isArray(next.shootDates)||Object.keys(next.shootDates).length!==next.dates.length)
   throw Error('请核对拍摄日期。');
 }catch(e){return reply({ok:false,error:e.message},400);}
 next.name=next.name.trim();
 const prefix='e:'+ev.id+'/',config=await read(env,prefix+'config',{});
 const updated={...ev,...next};
 if(d.expected.status===ev.status&&equal(ev,updated)&&config.price===next.price)return reply({ok:true,event:ev});
 if(!equal(ev,d.expected)||(config.price??ev.price??0)!==d.expectedPrice)
  return reply({ok:false,error:'本届设置已变化，请关闭后重新打开再修改。'},409);

 // Preserve all existing slot locks, including manually reserved times.
 const yearPrefix=String(ev.name).match(/^(\d{4}|\d{2})/)?.[1];
 const oldYear=ev.year||Number(yearPrefix?.length===2?'20'+yearPrefix:yearPrefix)||new Date(ev.createdAt).getUTCFullYear();
 const keepsDay=day=>next.dates.includes(day)&&(ev.shootDates?.[day]
  ? next.shootDates[day]===ev.shootDates[day] : next.year===oldYear);
 const keepsSlot=(day,slot)=>keepsDay(day)&&slotsForDay(next,day).includes(slot);
 const conflict=(day,slot='')=>reply({ok:false,error:day+' '+slot+' 已有预约或已锁定，请保留原日期和时段。'},409);
 const booked=await read(env,prefix+'booked',{});
 for(const [day,slots] of Object.entries(booked)){
  for(const slot of slots)if(!keepsSlot(day,slot))return conflict(day,slot);
 }
 // Older records may not have a matching lock. Check them before narrowing a schedule.
 if(ev.dates.some(day=>!keepsDay(day)||slotsForDay(ev,day).some(slot=>!keepsSlot(day,slot)))){
  for(const id of await read(env,prefix+'orders',[])){
   const order=await read(env,prefix+'o:'+id);
   if(order&&!order.cancelled&&!keepsSlot(order.date,order.timeSlot))return conflict(order.date,order.timeSlot);
  }
  for(const record of await read(env,prefix+'records',[])){
   const m=String(record.date).match(/(\d{1,2})[月.](\d{1,2})/);
   const day=m?Number(m[1])+'月'+Number(m[2])+'日':record.date;
   if(!record.cancelled&&!keepsDay(day))return conflict(day);
  }
 }
 if(posters)await savePosters(env,ev,posters);
 events[events.indexOf(ev)]=updated;
 await write(env,'events',events);
 if(config.price!==next.price)await write(env,prefix+'config',{...config,price:next.price});
 return reply({ok:true,event:updated});
}
function validateProof(p){
 if(p==null)return null;
 if(!p||!['image/png','image/jpeg','image/webp'].includes(p.type)||typeof p.data!=='string'||p.data.length>7*1024*1024||typeof p.name!=='string'||p.name.length>200)throw Error('凭证格式无效');
 let raw;try{raw=atob(p.data);}catch{throw Error('凭证编码无效');}
 if(!raw.length||raw.length>5*1024*1024)throw Error('凭证不得超过5MB');
 if(p.type==='image/png'&&!raw.startsWith('\x89PNG\r\n\x1a\n')||p.type==='image/jpeg'&&!raw.startsWith('\xff\xd8\xff')||p.type==='image/webp'&&!(raw.startsWith('RIFF')&&raw.slice(8,12)==='WEBP'))throw Error('凭证内容与图片类型不符');
 return {name:p.name,type:p.type,data:p.data};
}
export async function extendedRoutes(request,env,options={}){
 const url=new URL(request.url),path=url.pathname;
 const admin=path.startsWith('/admin/');
 if(admin&&(url.searchParams.get('key')||request.headers.get('X-Admin-Key'))!==env.ADMIN_KEY)return reply({ok:false,error:'unauthorized'},401);
 if((path==='/api/poster'||path==='/admin/api/poster')&&request.method==='GET')return servePoster(url,env,admin);
 const handled=['/admin/api/payment-proof','/admin/api/event-publish','/admin/api/event-update','/admin/api/order-update','/admin/api/payment-record','/admin/api/payment-batch','/admin/api/records-merge','/api/paid'];
 if(!handled.includes(path))return null;
 if(request.method!=='POST')return reply({ok:false,error:'method not allowed'},405);
 let d;try{d=await request.json();if(!d||typeof d!=='object')throw Error();}catch{return reply({ok:false,error:'bad json'},400);}
 const events=await read(env,'events',[]),active=events.find(e=>e.status==='active');
 const selected=url.searchParams.get('ev'),ev=selected?events.find(e=>e.id===selected):active;
 let posters;
 if((path==='/admin/api/event-update'||path==='/admin/api/event-publish')&&d.posters!==undefined){
  try{
   posters=await parsePosters(d.posters,path==='/admin/api/event-update'?ev?.posters:[]);
   d.posters=posters.ids;
  }catch{return reply({ok:false,error:'请检查接单条，每届最多 4 张有效图片。'},400);}
 }
 if(path==='/admin/api/event-update')return updateEvent(env,events,ev,selected,d,posters);
 if(path==='/admin/api/event-publish'){
  try{validateEvent(d);}catch(e){return reply({ok:false,error:e.message},400);}
  if(typeof d.requestId!=='string'||!/^[\da-f-]{36}$/i.test(d.requestId))return reply({ok:false,error:'缺少发布请求编号'},400);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(d))))).map(v=>v.toString(16).padStart(2,'0')).join('');
  const prior=await read(env,'publish:'+d.requestId);
  if(prior)return prior.digest===digest?reply({ok:true,event:prior.event}):reply({ok:false,error:'请求内容已变化，请重新打开草稿'},409);
  if(d.expectedActiveId!==(active?.id||null))return reply({ok:false,error:'当前届已变化，请重新核对后发布'},409);
  const event={id:'ev-'+crypto.randomUUID().slice(0,8),name:d.name.trim(),status:'active',year:d.year,dates:d.dates,shootDates:d.shootDates,slots:d.slots,price:d.price,...(d.daySlots?{daySlots:d.daySlots}:{}),...(d.rates?{rates:d.rates}:{}),publicConfig:d.publicConfig,createdAt:new Date().toISOString()};
  if(posters?.ids.length){await savePosters(env,event,posters);event.posters=posters.ids;}
  for(const e of events)if(e.status==='active')e.status='archived';events.unshift(event);
  await write(env,'e:'+event.id+'/config',{price:d.price});await write(env,'e:'+event.id+'/booked',{});await write(env,'e:'+event.id+'/orders',[]);
  await write(env,'events',events);await write(env,'publish:'+d.requestId,{digest,event});return reply({ok:true,event});
 }
 if(path==='/api/paid'){
  // This is a customer notification, not an administrator-verified receipt.
  const event=events.find(e=>e.id===d.eventId);if(!event)return reply({ok:false,error:'请重新查询预约'},409);
  const key='e:'+event.id+'/o:'+String(d.id||''),o=await read(env,key);
  if(!o||o.cancelled||o.phone!==d.phone)return reply({ok:false,error:'预约不存在或验证失败'},403);
  o.paymentReportedAt=new Date().toISOString();await write(env,key,o);return reply({ok:true});
 }
 if(!ev)return reply({ok:false,error:'漫展不存在'},404);
 const prefix='e:'+ev.id+'/';
 if(path==='/admin/api/records-merge'){
  const records=await read(env,prefix+'records',[]);
  if(!equal(records,d.expected))return reply({ok:false,error:'历史记录已变化'},409);
  if(!ev.imported||!Array.isArray(d.records)||records.length!==d.records.length||d.records.some((r,i)=>r.cn!==records[i].cn||r.date!==records[i].date||r.time!==records[i].time||r.character!==records[i].character))return reply({ok:false,error:'只能补充既有记录'},400);
  await write(env,prefix+'audit:'+crypto.randomUUID(),{at:new Date().toISOString(),action:'records-merge',before:records});await write(env,prefix+'records',d.records);return reply({ok:true,count:d.records.length});
 }
 if(path==='/admin/api/payment-batch'){
  if(!selected||d.confirmed!==true||!Array.isArray(d.updates)||!d.updates.length||d.updates.length>50||!['paid','unpaid','deposit','free'].includes(d.status)||typeof d.requestId!=='string'||!/^[a-f0-9-]{36}$/i.test(d.requestId))return reply({ok:false,error:'请选择最多50条预约并二次确认'},400);
  const hash=async o=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(o))))).map(v=>v.toString(16).padStart(2,'0')).join('');
  const digest=await hash(d),retryKey=prefix+'payment-batch:'+d.requestId,prior=await read(env,retryKey);
  if(prior)return prior.digest===digest?reply({ok:true,count:prior.count}):reply({ok:false,error:'请求内容已变化，请重新确认'},409);
  const seen=new Set();
  for(const u of d.updates){
   if(!u||!['order','record'].includes(u.targetType)||!/^[a-f0-9]{64}$/.test(u.expectedFingerprint||''))return reply({ok:false,error:'付款选择无效'},400);
   const isRecord=u.targetType==='record',identity=isRecord?'record:'+u.recordIndex:'order:'+u.id;
   if(seen.has(identity)||isRecord&&(!Number.isInteger(u.recordIndex)||u.recordIndex<0)||!isRecord&&!/^[a-z0-9-]{1,80}$/i.test(u.id||''))return reply({ok:false,error:'付款选择无效'},400);seen.add(identity);
   const target=isRecord?(await read(env,prefix+'records',[]))[u.recordIndex]:await read(env,prefix+'o:'+u.id);
   // Fingerprint the same metadata that the scoped order list returned.
   let visible=target;
   if(!isRecord&&target?.payment?.proof?.data){
    const {name,type}=target.payment.proof;
    visible={...target,payment:{...target.payment,proof:{name,type,remote:true}}};
   }
   if(!target||target.cancelled||await hash(visible)!==u.expectedFingerprint)return reply({ok:false,error:'订单或付款信息已变化，请刷新后重新勾选'},409);
   const payment=d.status==='free'?{mode:'free',status:'paid',amount:0,reason:'',proof:null,depositAmount:null}:{...u.payment,status:d.status,proof:null};
   // Reuse the same price/reason/proof validation, audit and update code as a
   // single receipt, within this request's one staged transaction.
   const next=new URL(request.url);next.pathname='/admin/api/payment-record';
   const response=await extendedRoutes(new Request(next,{method:'POST',headers:request.headers,body:JSON.stringify({targetType:u.targetType,...(isRecord?{recordIndex:u.recordIndex,expectedRecord:target}:{id:u.id}),payment})}),env,{batch:true});
   if(!response.ok)return response;
  }
  await write(env,retryKey,{digest,count:d.updates.length});return reply({ok:true,count:d.updates.length});
 }
 const isRecord=d.targetType==='record';let list,target,key;
 if(isRecord){list=await read(env,prefix+'records',[]);if(!Number.isInteger(d.recordIndex)||d.recordIndex<0||d.recordIndex>=list.length)return reply({ok:false,error:'记录不存在'},404);target=list[d.recordIndex];if(!equal(target,d.expectedRecord))return reply({ok:false,error:'历史记录已变化，请刷新'},409);key=prefix+'records';}
 else {if(typeof d.id!=='string'||!/^[a-z0-9-]{1,80}$/i.test(d.id))return reply({ok:false,error:'订单编号无效'},400);key=prefix+'o:'+d.id;target=await read(env,key);if(!target||target.cancelled)return reply({ok:false,error:'订单不存在或已取消'},404);}
 const proofKey=prefix+'proof:'+(isRecord?'record-'+d.recordIndex:d.id);
 if(path==='/admin/api/payment-proof')return reply({ok:true,proof:await read(env,proofKey,target.payment?.proof?.data?target.payment.proof:null)});
 const before=structuredClone(target);
 if(path==='/admin/api/order-update'){
  if(d.eventId!==ev.id)return reply({ok:false,error:'漫展不匹配'},409);
  const limits={cn:30,phone:11,character:50,remark:100},changes=d.changes||{};
  if(Object.keys(changes).length!==1)return reply({ok:false,error:'每次修改一个字段'},400);
  const [field,value]=Object.entries(changes)[0];
  if(field==='photos'&&!isRecord){
   const conflict=changePhotos(target,d);
   if(conflict)return conflict;
  }else{
   if(!Object.hasOwn(limits,field)||typeof value!=='string'||value.length>limits[field]||(field!=='remark'&&!value.trim())||(field==='phone'&&(isRecord||!/^1[3-9]\d{9}$/.test(value))))return reply({ok:false,error:'字段内容无效'},400);
   if((target[field]||'')!==d.expected?.[field])return reply({ok:false,error:'记录已变化，请刷新'},409);target[field]=value;
  }
 }else{
  const p=d.payment||{},config=await read(env,prefix+'config',{});
  if(!['normal','free','discount'].includes(p.mode)||!['paid','deposit','unpaid'].includes(p.status)||!amount(p.amount))return reply({ok:false,error:'收款内容无效'},400);
  if(p.mode==='normal'&&p.amount!==(target.photos?.total??config.price??0)&&!(options.batch&&before.payment?.mode==='normal'&&before.payment.amount===p.amount))return reply({ok:false,error:'单价已更新，请重新确认'},409);
  if(p.mode==='free'&&(p.amount!==0||p.status!=='paid'))return reply({ok:false,error:'免单必须为0元'},400);
  if(p.mode==='discount'&&(typeof p.reason!=='string'||!p.reason.trim()||p.reason.length>300))return reply({ok:false,error:'请填写优惠原因'},400);
  if(p.status==='deposit'&&(!amount(p.depositAmount)||p.depositAmount<=0||p.depositAmount>p.amount))return reply({ok:false,error:'定金无效'},400);
  let proof=target.payment?.proof||null;
  if(!options.batch||p.mode!=='discount'){
   let image;
   try{image=p.mode==='discount'?validateProof(p.proof):null;}catch(e){return reply({ok:false,error:e.message},400);}
   if(!options.batch||proof)await write(env,proofKey,image);
   proof=image?{name:image.name,type:image.type,remote:true}:null;
  }
  target.payment={mode:p.mode,status:p.status,amount:p.amount,depositAmount:p.status==='deposit'?p.depositAmount:null,reason:p.mode==='discount'?p.reason.trim():'',proof,updatedAt:new Date().toISOString()};
  if(!isRecord){target.paid=p.status==='paid';target.amount=p.amount;if(target.paid)target.paidAt=target.payment.updatedAt;else delete target.paidAt;}
 }
 await write(env,prefix+'audit:'+crypto.randomUUID(),{at:new Date().toISOString(),action:path.split('/').pop(),id:d.id||d.recordIndex,before});
 await write(env,key,isRecord?list:target);return reply({ok:true,target,order:target});
}

// All API requests use one durable coordinator. Changes are staged, then atomically
// committed; the old KV namespace remains a read-only source for lazy migration.
export class TransactionalStore {
 constructor(ctx,env,handler){this.ctx=ctx;this.env=env;this.handler=handler;this.queue=Promise.resolve();}
 fetch(request){const task=this.queue.then(()=>this.run(request));this.queue=task.catch(()=>{});return task;}
 // Network delivery must not hold up booking requests. Queue updates use storage transactions.
 alarm(){return watchAlarm(this.ctx.storage,this.env);}
 async run(request){
  const storage=this.ctx.storage,staged=new Map(),readCache=new Map();
  const watchResponse=await watchRoute(request,this.env,storage);if(watchResponse)return watchResponse;
  const load=async key=>{if(staged.has(key))return staged.get(key);if(readCache.has(key))return readCache.get(key);const meta=await storage.get('v:'+key);let value=null;
   if(meta)value=await readStored(storage,this.env,this.ctx,key,meta);
   else value=await this.env.PAIDAN_KV.get(key,{type:'arrayBuffer'}).then(v=>v===null?null:(key.includes('/ab:')?v:new TextDecoder().decode(v)));
   readCache.set(key,value);return value;
  };
  if(new URL(request.url).pathname==='/service/images'){await cleanImages(storage,this.env,this.ctx);return imageMaintenance(request,this.env,this.ctx,load);}
  const adapter={get:async(key,options)=>{const value=await load(key);if(value===null)return null;if(options?.type==='arrayBuffer')return typeof value==='string'?new TextEncoder().encode(value).buffer:value;return typeof value==='string'?value:new TextDecoder().decode(value);},put:async(key,value)=>{staged.set(key,value);}};
  let response;try{response=await this.handler.fetch(request,{...this.env,PAIDAN_KV:adapter});}catch(e){console.error('Booking request failed',e.name);return reply({ok:false,error:'保存未完成，请重试'},500);}
  if(response.ok&&staged.size){
   // Load the pre-change order before comparing; newly staged values must not hide it.
   for(const key of [...staged.keys()])if(/^e:[^/]+\/o:/.test(key)&&!readCache.has(key)){const value=staged.get(key);staged.delete(key);await load(key);staged.set(key,value);}
   const notices=await watchStage(storage,staged,readCache,load);
   await enforceCommitQuota(storage,staged,readCache,notices,true);
   await cleanImages(storage,this.env,this.ctx).catch(()=>{});
   const prepared=await prepareImages(storage,this.env,this.ctx,staged);
   try{await storage.transaction(async tx=>{await enforceCommitQuota(tx,staged,readCache,notices);await commitImages(tx,prepared);await watchCommit(tx,notices);});}
   catch(error){await cleanImages(storage,this.env,this.ctx).catch(()=>{});throw error;}
   await cleanImages(storage,this.env,this.ctx).catch(()=>{});}

  return response;
 }
}
