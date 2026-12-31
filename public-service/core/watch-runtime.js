import {qqReady,qqCall,qqSend} from './qq-bot.js';
import { permitNotificationAttempt, canNotify } from '../quota.js';
import {preparePush,bindPush,sendPush} from './browser-push.js';
// Background notifications. No destination or credentials are bundled.
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
const WATCH_CONFIG='watch:config', WATCH_QUEUE='watch:q:', WATCH_STATUS='watch:status';
const watchDefaults=()=>({revision:0,enabled:false,channel:'',events:['booking','cancel','payment'],endpoint:'',token:'',chatId:'',emailFrom:'',emailTo:''});
const emailAddress=v=>typeof v==='string'&&v.length<=254&&/^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/.test(v);
const viaPushPlus=channel=>channel==='qq'||channel==='wechat';
const viaAssistant=channel=>channel==='agent'||channel==='dot';
function watchValidate(c){
 if(typeof c.enabled!=='boolean'||!Array.isArray(c.events)||c.events.some(v=>!['booking','cancel','payment'].includes(v)))throw Error('值守设置无效');
 if(!['','system','qqbot','webhook','wecom','feishu','telegram','email','qq','wechat','agent','dot'].includes(c.channel))throw Error('请选择通知渠道');
 if(c.enabled&&(!c.channel||!c.events.length))throw Error('请选择通知渠道和提醒事项');
 for(const k of ['endpoint','token','chatId'])if(typeof c[k]!=='string'||c[k].length>2048)throw Error('通知配置过长');
 if(c.channel==='qqbot')return;
 if(c.channel==='system'){
  if(c.enabled&&!c.browser)throw Error('请先在接收通知的设备上允许系统通知');
 }else if(viaPushPlus(c.channel)){
  if((c.enabled||c.token)&&!/^[A-Za-z0-9_-]{8,256}$/.test(c.token))throw Error('请填写 PushPlus 消息 Token');
 }else if(c.channel==='email'){
  if((c.enabled||c.token)&&!/^re_[A-Za-z0-9_-]{8,200}$/.test(c.token))throw Error('请填写 Resend API Key（不是邮箱密码）');
  if((c.enabled||c.emailFrom)&&!emailAddress(c.emailFrom))throw Error('请填写一个有效的发件邮箱地址');
  if((c.enabled||c.emailTo)&&!emailAddress(c.emailTo))throw Error('请填写一个有效的收件邮箱地址');
 }else if(c.channel==='telegram'){
  if((c.enabled||c.token)&&!/^\d{5,16}:[A-Za-z0-9_-]{20,100}$/.test(c.token))throw Error('请填写有效的 Bot Token');
  if((c.enabled||c.chatId)&&!/^(-?\d{1,20}|@[A-Za-z0-9_]{5,64})$/.test(c.chatId))throw Error('请填写有效的 Chat ID');
 }else if(c.endpoint||c.enabled){
  if(viaAssistant(c.channel)&&!/^[\x21-\x7e]{16,512}$/.test(c.token))throw Error('请填写接收端专用令牌（16 至 512 位，不含空格）');
  let u;try{u=new URL(c.endpoint);}catch{throw Error('请填写通知地址');}
  const host=u.hostname.toLowerCase();
  // Restrict generic destinations to public DNS names; never forward redirects or admin credentials.
  if(u.protocol!=='https:'||u.username||u.password||u.hash||(u.port&&u.port!=='443')||!host.includes('.')||!/[a-z]$/.test(host)||/(^|\.)(localhost|local|internal|lan|home|test|invalid|example)$/.test(host)||host.includes(':')||host.startsWith('['))throw Error('通知地址须为公网 HTTPS 域名');
  if(c.channel==='dot'&&!u.pathname.endsWith('/inbox'))throw Error('请填写以 /inbox 结尾的 Dot 接收地址');
  if(c.channel==='wecom'&&(host!=='qyapi.weixin.qq.com'||u.pathname!=='/cgi-bin/webhook/send'||!u.searchParams.get('key')))throw Error('请填写企业微信群机器人 Webhook');
  if(c.channel==='feishu'&&(host!=='open.feishu.cn'||!/^\/open-apis\/bot\/v2\/hook\/[a-zA-Z0-9-]+$/.test(u.pathname)))throw Error('请填写飞书自定义机器人 Webhook');
 }
}
function watchPublic(c){return {qqBound:!!c.qqBinding,device:c.browser?.device||'',revision:c.revision,enabled:c.enabled,channel:c.channel,events:c.events,chatId:c.chatId,emailFrom:c.emailFrom||'',emailTo:c.emailTo||'',hasEndpoint:!!c.endpoint,hasToken:!!c.token};}
async function watchDeliver(c,item,storage,env){
 if(c.channel==='qqbot')return qqSend(env,storage,c.qqBinding,item);
 if(c.channel==='system')return sendPush(storage,c.browser,item);
 const labels={booking:'新预约',cancel:'预约已取消',payment:'客人已提交付款通知（待核对）',test:'值守测试'};
 const text=['拍摄排单 · '+labels[item.type],item.eventName,item.cn?'CN：'+item.cn:'',item.date+' '+item.time,item.orderId?'订单：'+item.orderId:'','通知编号：'+item.id].filter(Boolean).join('\n');
 let url=c.endpoint,body,headers={'Content-Type':'application/json'};
 // External relays receive only timing and a fixed event description, never free-form user text.
 if(viaPushPlus(c.channel)||viaAssistant(c.channel)){
  const date=/^(?:\d{4}-\d\d-\d\d|\d{1,2}月\d{1,2}日)$/.test(item.date)?item.date:'';
  const time=/^\d\d:\d\d(?:[-–—]\d\d:\d\d)?$/.test(item.time)?item.time:'';
  const title='拍摄排单 · '+labels[item.type];
  const summary=[title,[date,time].filter(Boolean).join(' '),item.type==='test'?'收到此消息表示测试成功。':'请打开排单后台查看详情。'].filter(Boolean).join('\n');
  if(viaPushPlus(c.channel)){
   url='https://www.pushplus.plus/send';
   body={token:c.token,channel:c.channel==='qq'?'qq':'clawbot',template:'txt',title,content:summary};
  }else{
   headers.Authorization='Bearer '+c.token;
   headers['Idempotency-Key']=item.id;
   body={id:item.id,type:item.type,date,time,text:summary,occurredAt:item.occurredAt||new Date().toISOString()};
  }
 }else if(c.channel==='email'){url='https://api.resend.com/emails';headers.Authorization='Bearer '+c.token;headers['Idempotency-Key']='photo-booking/'+item.id;body={from:c.emailFrom,to:[c.emailTo],subject:'拍摄排单 · '+labels[item.type],text};}
 else if(c.channel==='telegram'){url='https://api.telegram.org/bot'+c.token+'/sendMessage';body={chat_id:c.chatId,text};}
 else if(c.channel==='wecom')body={msgtype:'text',text:{content:text}};
 else if(c.channel==='feishu')body={msg_type:'text',content:{text}};
 else {body={id:item.id,type:item.type,text,event:{name:item.eventName},order:{id:item.orderId,cn:item.cn,date:item.date,time:item.time}};if(c.token)headers.Authorization='Bearer '+c.token;}
 const r=await fetch(url,{method:'POST',headers,body:JSON.stringify(body),redirect:'manual',signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Object.assign(Error('通知渠道返回 HTTP '+r.status),{permanent:c.channel==='dot'&&[410,413].includes(r.status)});
 if(viaPushPlus(c.channel)){
  const result=await r.json();
  if(result?.code!==200||typeof result.data!=='string'||!result.data.trim())throw Error('PushPlus 未受理通知');
 }else if(c.channel==='dot'){
  if((await r.json())?.accepted!==true)throw Error('Dot 尚未接受通知');
 }else if(c.channel!=='webhook'&&c.channel!=='agent'){
  const j=await r.json();
  if(c.channel==='email'?(!j||typeof j.id!=='string'||!j.id||j.error):c.channel==='telegram'?!j.ok:c.channel==='wecom'?j.errcode!==0:(j.code??j.StatusCode)!==0)throw Error('通知渠道拒绝消息，请检查发送权限及配置');
 }
}
export async function watchRoute(request,env,storage){
 const url=new URL(request.url);if(!['/admin/api/watch-settings','/admin/api/watch-test'].includes(url.pathname))return null;
 if((request.headers.get('X-Admin-Key')||url.searchParams.get('key'))!==env.ADMIN_KEY)return reply({ok:false,error:'unauthorized'},401);
 const c=await storage.get(WATCH_CONFIG)||watchDefaults();
 if(request.method==='GET'&&url.pathname.endsWith('watch-settings')){
  const config=watchPublic(c),status=await storage.get(WATCH_STATUS)||{};
  if(c.channel==='qqbot'&&c.enabled&&c.qqBinding){
   try{
    config.qqBound=(await qqCall(env,storage,'status',{binding:c.qqBinding})).bound;
    if(!config.qqBound)status.lastError='QQ 绑定已失效或已拒收，请检查私聊权限并重新绑定。';
   }catch{config.qqBound=false;status.lastError='暂时无法核对 QQ 绑定，请稍后再试。';}
  }
  return reply({ok:true,qqAvailable:qqReady(env),config,status,pending:(await storage.list({prefix:WATCH_QUEUE})).size});
 }
 if(request.method!=='POST')return reply({ok:false,error:'method not allowed'},405);
 let d;try{d=await request.json();}catch{return reply({ok:false,error:'配置格式无效'},400);}
 if(!d||d.revision!==c.revision)return reply({ok:false,error:'设置已更新，请重新打开设置'},409);
 const qqError=e=>reply({ok:false,error:e.publicMessage||'QQ 服务暂不可用，请稍后重试。'},e.status||503);
 if(url.pathname.endsWith('watch-settings')&&d.operation==='qq-code'){
  try{return reply(await qqCall(env,storage,'issue',{revision:c.revision}));}catch(e){return qqError(e);}
 }
 if(url.pathname.endsWith('watch-settings')&&d.operation==='push-key'){
  return reply({ok:true,applicationKey:await preparePush(storage)});
 }
 if(url.pathname.endsWith('watch-test')){
  if(!c.enabled)return reply({ok:false,error:'请先保存并开启值守'},400);
  const s=await storage.get(WATCH_STATUS)||{};if(Date.now()-(s.lastTest||0)<30000)return reply({ok:false,error:'请稍等 30 秒再测试'},429);
  await storage.put(WATCH_STATUS,{...s,lastTest:Date.now()});
  try{if(!await permitNotificationAttempt(storage))return reply({ok:false,error:'通知额度不足，请向运营者申请额度'},429);await watchDeliver(c,{id:crypto.randomUUID(),type:'test',eventName:'这是一条测试消息，收到即表示渠道可用。',date:'',time:''},storage,env);return reply({ok:true});}catch(e){
   if(c.channel==='qqbot')return qqError(e);
   if(c.channel==='system'){
    if(e.expired)await expirePush(storage,c);
    return reply({ok:false,error:e.expired?expiredNotice:'系统推送未被受理，请检查网络或重新绑定设备。'},502);
   }
   return reply({ok:false,error:c.channel==='email'?'邮件发送服务未确认接受，请检查 API Key、发件域名验证、收件地址和发送额度':viaPushPlus(c.channel)?'PushPlus 未接受测试，请检查消息 Token、渠道绑定和发送额度':c.channel==='dot'?'请检查接收地址、令牌及 Dot 订阅是否生效':'测试发送失败，请检查地址、凭据和机器人安全设置'},502);}
 }
 const next={...c,enabled:d.enabled,channel:d.channel,events:d.events,chatId:d.chatId||'',revision:c.revision+1};
 for(const field of ['emailFrom','emailTo']){
  if(d[field]!==undefined&&typeof d[field]!=='string')return reply({ok:false,error:'邮箱地址格式无效'},400);
  next[field]=next.channel==='email'?(d[field]===undefined?(c[field]||''):d[field].trim()):'';
 }
 for(const k of ['token','endpoint','chatId'])if(d[k]!==undefined&&typeof d[k]!=='string')return reply({ok:false,error:'通知配置格式无效'},400);
 for(const key of ['endpoint','token'])next[key]=typeof d[key]==='string'&&d[key]?d[key].trim():(d.clearSecrets||c.channel!==d.channel?'':c[key]);
 if(viaPushPlus(next.channel)||next.channel==='telegram')next.endpoint='';
 if(next.channel!=='telegram')next.chatId='';
 if(next.channel==='wecom'||next.channel==='feishu')next.token='';
 // Never send an existing bearer credential to a newly entered destination.
 if(next.endpoint&&next.endpoint!==c.endpoint&&c.token&&next.channel===c.channel&&!d.token&&!d.clearSecrets){
  return reply({ok:false,error:'更换接收地址时，请重新填写令牌或勾选清除原有凭据'},400);
 }
 if(next.channel==='qqbot'){next.endpoint='';next.token='';}
 if(next.channel==='system'){
  next.endpoint='';next.token='';
  if(next.enabled&&d.subscription){
   try{next.browser=await bindPush(d,storage,url.origin);}catch{return reply({ok:false,error:'设备订阅无效，请在支持系统通知的浏览器中重新开启。'},400);}
  }
  if(next.enabled&&!d.subscription&&(!c.browser||c.browser.device!==d.device))return reply({ok:false,error:'请先绑定接收通知的设备'},400);
 }
 if(!next.enabled||next.channel!=='system')delete next.browser;
 try{watchValidate(next);}catch(e){return reply({ok:false,error:e.message},400);}
 try{
  if(next.channel==='qqbot'&&next.enabled){
   if(d.qqTicket){
    const result=await qqCall(env,storage,'confirm',{ticket:d.qqTicket,proof:d.qqProof,revision:c.revision});
    next.qqBinding=result.binding;
   }else if(c.qqBinding)await qqCall(env,storage,'check',{binding:c.qqBinding});
   else return reply({ok:false,error:'请先生成绑定码，完成 QQ 私聊确认。'},400);
  }else{
   if(c.qqBinding&&qqReady(env))await qqCall(env,storage,'revoke',{binding:c.qqBinding,revision:c.revision});
   delete next.qqBinding;
  }
 }catch(e){return qqError(e);}
 await storage.transaction(async tx=>{await tx.put(WATCH_CONFIG,next);const keys=[...(await tx.list({prefix:WATCH_QUEUE})).keys()];for(const key of keys)await tx.delete(key);await tx.deleteAlarm();await tx.put(WATCH_STATUS,{...await tx.get(WATCH_STATUS),lastError:'',changedAt:new Date().toISOString()});});
 return reply({ok:true,config:watchPublic(next)});
}
export async function watchStage(storage,staged,readCache,load){
 const c=await storage.get(WATCH_CONFIG)||watchDefaults();if(!c.enabled)return [];
 const items=[],events=JSON.parse(await load('events')||'[]');
 for(const [key,value] of staged){
  const m=key.match(/^e:([^/]+)\/o:(.+)$/);if(!m||typeof value!=='string')continue;
  const o=JSON.parse(value),old=JSON.parse(readCache.get(key)||'null');
  const type=!old&&!o.cancelled?'booking':old&&!old.cancelled&&o.cancelled?'cancel':old&&!old.paymentReportedAt&&o.paymentReportedAt?'payment':null;
  if(!type||!c.events.includes(type))continue;
  items.push({id:crypto.randomUUID(),revision:c.revision,type,occurredAt:new Date().toISOString(),eventName:events.find(e=>e.id===m[1])?.name||'拍摄预约',cn:String(o.cn||'').slice(0,30),date:String(o.date||''),time:String(o.timeSlot||o.slot||''),orderId:m[2],attempt:0,due:Date.now()});
 }
 return items;
}
export async function watchCommit(tx,items){
 if(!items.length)return;
 const pending=await tx.list({prefix:WATCH_QUEUE});let count=pending.size;
 for(const item of items){if(count>=500){const s=await tx.get(WATCH_STATUS)||{};await tx.put(WATCH_STATUS,{...s,dropped:(s.dropped||0)+1,lastError:'待发送队列已满，请检查通知渠道'});continue;}await tx.put(WATCH_QUEUE+item.id,item);count++;}
 const alarm=await tx.getAlarm(),soon=Date.now()+1000;if(!alarm||alarm>soon)await tx.setAlarm(soon);
}
const expiredNotice='设备订阅已失效。请重新开启系统通知并保存。';
async function expirePush(storage,c){
 // Do not invalidate a replacement device when a previous send finishes late.
 await storage.transaction(async tx=>{
  const current=await tx.get(WATCH_CONFIG);
  if(current?.channel!=='system'||current.revision!==c.revision)return;
  const status=await tx.get(WATCH_STATUS)||{};
  const pending=await tx.list({prefix:WATCH_QUEUE});
  for(const key of pending.keys())await tx.delete(key);
  await tx.deleteAlarm();
  delete current.browser;
  await tx.put(WATCH_CONFIG,{...current,enabled:false,revision:current.revision+1});
  await tx.put(WATCH_STATUS,{...status,lastError:expiredNotice,lastFailure:new Date().toISOString(),failed:(status.failed||0)+pending.size});
 });
}
export async function watchAlarm(storage,env){
 const c=await storage.get(WATCH_CONFIG)||watchDefaults();if(!c.enabled)return;
 const pending=await storage.list({prefix:WATCH_QUEUE}),now=Date.now();let sent=0;
 for(const [key,item] of pending){
  if(item.revision!==c.revision)continue;
  if(item.due>now||sent>=5)continue;sent++;
  const latest=await storage.get(WATCH_CONFIG);if(!latest?.enabled||latest.revision!==item.revision)break;
  if(!await permitNotificationAttempt(storage))break;
  let success=false;try{await watchDeliver(c,item,storage,env);success=true;}catch(e){
   if(e.expired){await expirePush(storage,c);return;}
   if(e.permanent)item.attempt=4;}
  await storage.transaction(async tx=>{
   const current=await tx.get(WATCH_CONFIG);if(!current?.enabled||current.revision!==item.revision||!await tx.get(key))return;
   const s=await tx.get(WATCH_STATUS)||{};
   if(success){await tx.delete(key);await tx.put(WATCH_STATUS,{...s,lastSuccess:new Date().toISOString(),lastError:''});}
   else{item.attempt++;await tx.put(WATCH_STATUS,{...s,lastFailure:new Date().toISOString(),lastError:item.attempt>=5?'消息发送失败，已停止重试；请检查通知渠道':'发送失败，稍后自动重试',failed:(s.failed||0)+(item.attempt>=5?1:0)});if(item.attempt>=5)await tx.delete(key);else{item.due=Date.now()+Math.min(3600000,30000*2**(item.attempt-1));await tx.put(key,item);}}
  });
 }
 await storage.transaction(async tx=>{const config=await tx.get(WATCH_CONFIG);if(!config?.enabled)return;const remaining=await tx.list({prefix:WATCH_QUEUE});if(remaining.size&&await canNotify(tx))await tx.setAlarm(Math.max(Date.now()+1000,Math.min(...[...remaining.values()].map(v=>v.due))));});
}
