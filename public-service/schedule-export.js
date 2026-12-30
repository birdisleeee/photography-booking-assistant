import {readStored} from './core/image-storage.js';
import {bad,json} from './security.js';

// Only schedule fields travel to the browser. Never include account settings,
// notification destinations, raw attachments, proof data or internal references.
function booking(o,ev,imported=false){
 const p=o.payment||{};
 return {
  id:o.id||'',date:ev.shootDates?.[o.date]||o.date,timeSlot:o.timeSlot||o.time,
  cn:o.cn,phone:o.phone||'',character:o.character,remark:o.remark||'',
  photos:o.photos,source:imported?'import':o.manual?'manual':'online',createdAt:o.createdAt||null,
  cancelled:!!o.cancelled,cancelledAt:o.cancelledAt||null,hasReference:!!o.hasAttach,
  payment:{
   status:p.status||(o.paid?'paid':'unpaid'),mode:p.mode||null,amount:p.amount??o.amount??null,
   depositAmount:p.depositAmount??null,reason:p.reason||'',hasProof:!!p.proof,
   updatedAt:p.updatedAt||null,paidAt:o.paidAt||null,reportedAt:o.paymentReportedAt||null
  }
 };
}

// The dashboard uses the same bounded, revision-checked traversal as export.
// Only the authenticated overview route selects this projection, never a request field.
function overviewItem(o){
 const {id,cn,date,cancelled,paid,amount,payment,deposit,balance,depositStatus,balanceStatus}=o;
 return {id,cn,date,cancelled,paid,amount,deposit,balance,depositStatus,balanceStatus,
  payment:payment&&{status:payment.status,mode:payment.mode,amount:payment.amount,depositAmount:payment.depositAmount}};
}

export async function exportSchedule(ctx,env,params,{overview=false}={}){
 const s=ctx.storage,revision=(await s.get('service:usage'))?.dataRevision||0;
 const cursor=params?.cursor||{event:0,offset:0,revision};
 if(cursor.revision!==revision)bad(overview?'排单有更新，请刷新统计':'排单有更新，请重新导出以获取完整数据',409);
 if(![cursor.event,cursor.offset].every(v=>Number.isSafeInteger(v)&&v>=0))bad('导出位置无效');
 async function read(key,fallback){
  const meta=await s.get('v:'+key);
  if(!meta){
   if(fallback!==undefined)return fallback;
   bad('预约记录不完整，未生成文件，请联系运营者',409);
  }
  const raw=await readStored(s,env,ctx,key,{...meta,proofs:undefined});
  return JSON.parse(raw);
 }
 const list=await read('events',[]),events=[];
 const project=overview?overviewItem:booking;
 let {event,offset}=cursor,remaining=200;
 // Bound work per request and reject mixed snapshots if orders change between pages.
 while(event<list.length&&remaining>0&&events.length<20){
  const ev=list[event],prefix='e:'+ev.id+'/';
  const ids=await read(prefix+'orders',[]),records=ev.imported?await read(prefix+'records',[]):[];
  const orders=[],history=[],end=Math.min(ids.length+records.length,offset+remaining);
  if(offset>end)bad('导出位置无效');
  for(let i=offset;i<Math.min(end,ids.length);i+=20){
   const batch=ids.slice(i,Math.min(end,i+20));
   orders.push(...await Promise.all(batch.map(async id=>project(await read(prefix+'o:'+id),ev))));
  }
  for(let i=Math.max(ids.length,offset);i<end;i++){
   const item=records[i-ids.length];
   if(overview)history.push({...overviewItem(item),remark:item.remark});
   else orders.push(booking(item,ev,true));
  }
  if(overview){
   events.push({event:ev,orders,records:history});
  }else{
   const {id,name,year,status,dates,shootDates,slots,daySlots,rates,price,createdAt}=ev;
   events.push({id,name,year,status,dates,shootDates,slots,daySlots,rates,price,createdAt,booked:await read(prefix+'booked',{}),orders});
  }
  remaining-=orders.length+history.length;
  if(end===ids.length+records.length){event++;offset=0;}else offset=end;
 }
 return json({ok:true,events,next:event<list.length?{event,offset,revision}:null});
}
