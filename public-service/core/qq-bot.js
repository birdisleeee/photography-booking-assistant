// Shared by the single-studio and hosted editions. All recipient IDs stay in one
// dedicated coordinator, outside the booking stores and the operator's chats.
import qrcode from './qq-qr.js';
const api='https://api.bot.qq.com',hubURL='https://booking.internal/qq-hub';
const enc=new TextEncoder(),FIVE=300000;
const hex=a=>Array.from(new Uint8Array(a),b=>b.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(16)));
function digits(n){
 const max=10**n,limit=Math.floor(2**32/max)*max;
 let v;do{v=crypto.getRandomValues(new Uint32Array(1))[0];}while(v>=limit);
 return String(v%max).padStart(n,'0');
}
const hash=async v=>hex(await crypto.subtle.digest('SHA-256',enc.encode(v)));
const fail=(error,status=400)=>{throw Object.assign(new Error(error),{publicMessage:error,status});};
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const active=e=>/^\d{5,18}$/.test(e.QQ_BOT_ID||'')&&typeof e.QQ_BOT_SECRET==='string'&&e.QQ_BOT_SECRET.length>=16;
const relay=e=>!!(e.QQ_RELAY_KEY?.length>=32&&/^https:\/\/[a-zA-Z0-9.-]+\/qq\/relay$/.test(e.QQ_RELAY_URL||''));
export const qqReady=e=>active(e)||(!e.TENANTS&&relay(e));
const hub=e=>{const namespace=e.REGISTRY||e.BOOKING_STORE;return namespace.get(namespace.idFromName('qq-notifications-v1'));};
const local=(env,body)=>hub(env).fetch(new Request(hubURL,{method:'POST',headers:{'X-QQ-Hub-Key':env.QQ_BOT_SECRET},body:JSON.stringify(body)}));
const openId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(id);
const labels={booking:'新预约',payment:'客人提交了付款通知，请核对',cancel:'预约已取消',test:'这是一条测试通知'};
function minimal(item){
 if(typeof item?.type!=='string'||!Object.hasOwn(labels,item.type)||typeof item.id!=='string'||!/^[a-f0-9-]{32,36}$/i.test(item.id))fail('无效提醒');
 return {id:item.id,type:item.type,date:/^(?:\d{4}-\d\d-\d\d|\d{1,2}月\d{1,2}日)$/.test(item.date)&&typeof item.date==='string'?item.date:'',
  time:/^\d\d:\d\d(?:[-–—]\d\d:\d\d)?$/.test(item.time)&&typeof item.time==='string'?item.time:''};
}
// The account is always resolved from the authenticated store. Client input
// never chooses the studio, contact or destination URL.
export async function qqCall(env,storage,action,params={}){
 if(!qqReady(env))fail('站点尚未开通排单助手 QQ 通知。',503);
 const payload={action,...params};
 let response;
 if(!active(env)){
  response=await fetch(env.QQ_RELAY_URL,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(12500),
   headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.QQ_RELAY_KEY},body:JSON.stringify(payload)});
 }else{
  let account='single';
  if(env.TENANTS){
   const g=await storage.get('service:grant');
   if(g?.status!=='active'||!g.userId)fail('账号暂不可用',403);
   account='tenant:'+g.userId;
  }
  response=await local(env,{account,payload});
 }
 const data=await response.json();
 if(!response.ok||!data.ok)fail(data.error||'请稍后重试',response.ok?502:response.status);
 return data;
}
export const qqSend=(env,storage,binding,item)=>qqCall(env,storage,'send',{binding,item:minimal(item)});

async function read(r,max){
 if(!r.body||Number(r.headers.get('Content-Length'))>max)fail('无效请求',400);
 const reader=r.body.getReader(),parts=[];let size=0;
 for(;;){const {value,done}=await reader.read();if(done)break;
  size+=value.length;if(size>max){await reader.cancel();fail('请求过大',413);}parts.push(value);}
 return new TextDecoder('utf-8',{fatal:true}).decode(await new Blob(parts).arrayBuffer());
}
async function signingKey(secret){
 const seed=enc.encode(secret.repeat(Math.ceil(32/secret.length))).slice(0,32);
 const prefix=Uint8Array.from([48,46,2,1,0,48,5,6,3,43,101,112,4,34,4,32]);
 return crypto.subtle.importKey('pkcs8',new Uint8Array([...prefix,...seed]),'Ed25519',true,['sign']);
}
async function verified(r,secret,body){
 const ts=r.headers.get('X-Signature-Timestamp'),sig=r.headers.get('X-Signature-Ed25519');
 if(!/^\d{10}$/.test(ts||'')||Math.abs(Date.now()-Number(ts)*1000)>FIVE||!/^[a-fA-F0-9]{128}$/.test(sig||''))return false;
 const {x}=await crypto.subtle.exportKey('jwk',await signingKey(secret));
 const key=await crypto.subtle.importKey('jwk',{kty:'OKP',crv:'Ed25519',x},'Ed25519',false,['verify']);
 return crypto.subtle.verify('Ed25519',key,Uint8Array.from(sig.match(/../g),x=>parseInt(x,16)),enc.encode(ts+body));
}
// Called at the public boundary. No user-provided service headers or account IDs
// are forwarded. Verification also covers the unmodified UTF-8 request body.
export async function qqEntry(request,env){
 const path=new URL(request.url).pathname;
 if(!['/qq/callback','/qq/relay'].includes(path))return null;
 if(!active(env)||request.method!=='POST')return new Response(null,{status:404});
 if(env.PRIVATE_EDGE_RATE&&!env.REGISTRY){
  const result=await env.PRIVATE_EDGE_RATE.limit({key:request.headers.get('CF-Connecting-IP')||'unknown'});
  if(!result.success)return new Response(null,{status:429});
 }
 try{
  if(path==='/qq/relay'){
   const auth=request.headers.get('Authorization')||'';
   if(!env.REGISTRY||!(env.QQ_RELAY_KEY?.length>=32)||await hash(auth)!==await hash('Bearer '+env.QQ_RELAY_KEY))return new Response(null,{status:403});
   return await local(env,{account:'linked-single',payload:JSON.parse(await read(request,2048))});
  }
  const body=await read(request,65536),event=JSON.parse(body),d=event?.d||{};
  if(event.op===13){
   const ts=String(d.event_ts),token=d.plain_token;
   if(!/^\d{10}$/.test(ts)||Math.abs(Number(ts)*1000-Date.now())>FIVE||typeof token!=='string'||!/^[A-Za-z0-9_=+./-]{1,256}$/.test(token))return new Response(null,{status:400});
   const sig=await crypto.subtle.sign('Ed25519',await signingKey(env.QQ_BOT_SECRET),enc.encode(ts+token));
   return reply({plain_token:token,signature:hex(sig)});
  }
  if(!await verified(request,env.QQ_BOT_SECRET,body))return new Response(null,{status:401});
  const ack=()=>reply({op:12,d:0});
  if(event.op!==0)return ack();
  const type=event.t,isDM=type==='C2C_MESSAGE_CREATE';
  if(!isDM&&!['FRIEND_DEL','C2C_MSG_REJECT','C2C_MSG_RECEIVE'].includes(type))return ack();
  const from=isDM?d.author?.user_openid:d.openid;
  if(!openId(from))return ack();
  const command=isDM&&typeof d.content==='string'?d.content.trim().match(/^绑定\s*([0-9]{8})$/):null;
  if(isDM&&(!command||typeof d.id!=='string'||!d.id||d.id.length>256||d.group_openid||d.guild_id))return ack();
  const result=await local(env,{event:{type,from,code:command?.[1],msgId:isDM?d.id:undefined,
   key:await hash(type+'|'+from+'|'+(isDM?d.id:event.id||body))}});
  return result.ok?ack():reply({op:12,d:1},503);
 }catch(e){return reply({ok:false},e instanceof SyntaxError?400:e.status||503);}
}

async function post(path,body,token){
 const headers={'Content-Type':'application/json'};
 if(token)headers.Authorization='QQBot '+token;
 const r=await fetch(api+path,{method:'POST',headers,body:JSON.stringify(body),redirect:'manual',signal:AbortSignal.timeout(4500)});
 if(!r.ok)fail('QQ 未受理，请检查机器人状态和发消息权限。',502);
 const data=await r.json();
 if(!data||data.code&&Number(data.code)!==0)fail('QQ 未受理，请检查机器人状态和发消息权限。',502);
 return data;
}
// Cache only within this Worker instance, scoped to the credentials.
let access;
async function getToken(env){
 const key=await hash(env.QQ_BOT_ID+'/'+env.QQ_BOT_SECRET);
 if(access?.key===key&&access.until>Date.now())return access.token;
 const data=await post('/app/getAppAccessToken',{appId:env.QQ_BOT_ID,clientSecret:env.QQ_BOT_SECRET});
 if(typeof data.access_token!=='string'||!data.access_token)fail('QQ 机器人暂不可用，请联系站点管理员。',502);
 access={token:data.access_token,key,until:Date.now()+Math.max(0,Number(data.expires_in)-60)*1000};
 return access.token;
}
async function invite(env){
 try{
  const info=await post('/v2/generate_url_link',{callback_data:'booking'},await getToken(env));
  const url=new URL(info.data?.url||info.url);
  if(url.protocol!=='https:'||!url.hostname.endsWith('.qq.com')||url.username||url.password||url.port||url.href.length>1024)return {};
  const qr=qrcode(0,'M');qr.addData(url.href);qr.make();
  return {link:url.href,qr:qr.createDataURL(4,16)};
 }catch{return {};} // Existing friends can still use the private chat.
}
async function message(token,who,content,msgId){
 if(!openId(who))fail('请重新绑定 QQ');
 const data=await post('/v2/users/'+who+'/messages',{msg_type:0,content,...(msgId?{msg_id:msgId,msg_seq:1}:{})},token);
 if(!data.id&&!data.data?.id)fail('QQ 未确认接收消息。',502);
}
function throttle(state,id,max){
 const v=state.rate[id]??={expires:Date.now()+FIVE,count:0};
 return ++v.count<=max;
}
const unbound='当前 QQ 绑定已失效，请重新绑定。';
const invalid='确认码无效或已过期，请核对私聊中的确认码或重新生成绑定码。';
async function operate(env,storage,{account,payload,event}){
 const key='qq:v1:'+env.QQ_BOT_ID;
 // Keep the binding and reverse uniqueness check in a single atomic state.
 // Only the dedicated bot object handles these entries. No network I/O inside.
 const update=fn=>storage.transaction(async tx=>{
  const s=await tx.get(key)||{pairs:{},pending:{},seen:{},rate:{},blocked:{}};
  for(const group of [s.pending,s.seen,s.rate])for(const [k,v] of Object.entries(group))if(v.expires<=Date.now())delete group[k];
  const result=fn(s);
  await tx.put(key,s);
  return result;
 });
 const owner=(s,who)=>Object.keys(s.pairs).find(k=>s.pairs[k].who===who);
 if(event){
  const {type,from,code,msgId}=event,contact='qq:'+from;
  const codeHash=code&&await hash(code),proof=digits(6),proofHash=await hash(proof);
  const claimed=await update(s=>{
   if(s.seen[event.key])return;
   if(type==='C2C_MESSAGE_CREATE'&&!throttle(s,contact,8))return;
   s.seen[event.key]={expires:Date.now()+2*FIVE};
   if(type!=='C2C_MESSAGE_CREATE'){
    const k=owner(s,from);
    if(type==='C2C_MSG_RECEIVE')delete s.blocked[contact];
    else{
     for(const [name,p] of Object.entries(s.pending))if(p.who===from)delete s.pending[name];
     if(type==='FRIEND_DEL'){if(k)delete s.pairs[k];delete s.blocked[contact];}
     else s.blocked[contact]=true;
    }
    return;
   }
   if(s.blocked[contact]||Object.values(s.pending).some(p=>p.proofHash===proofHash))return;
   const k=Object.keys(s.pending).find(k=>s.pending[k].codeHash===codeHash);
   if(!k||s.pending[k].who||owner(s,from)&&owner(s,from)!==k)return;
   Object.assign(s.pending[k],{who:from,proofHash});
   return {k,ticket:s.pending[k].ticket};
  });
  if(!claimed)return {};
  try{await message(await getToken(env),from,'摄影排单助手 · 确认码 '+proof+'\n请填回您刚才生成绑定码的排单后台。请勿转发，非本人操作请忽略。',msgId);}
  catch(e){
   // Allow a fresh DM if QQ did not accept the reply. Never reassign the ticket.
   await update(s=>{
    const p=s.pending[claimed.k];
    if(p?.ticket===claimed.ticket&&p.proofHash===proofHash){delete p.who;delete p.proofHash;}
   });
   throw e;
  }
  return {};
 }
 if(!account||!payload)fail('无效操作');
 const {action,binding,revision,ticket,proof}=payload;
 if(['issue','confirm'].includes(action)&&!Number.isSafeInteger(revision))fail('无效设置版本');
 const matches=s=>!!binding&&s.pairs[account]?.binding===binding;
 if(action==='issue'){
  const code=digits(8),codeHash=await hash(code),ticket=random(),expires=Date.now()+FIVE;
  const result=await update(s=>{
   if(!throttle(s,'account:'+account,6))return false;
   if(Object.values(s.pending).some(p=>p.codeHash===codeHash))return false;
   s.pending[account]={ticket,codeHash,expires,revision,attempts:0};return true;
  });
  if(!result)fail('生成过于频繁，请稍后再试。',429);
  return {code,ticket,expires,...await invite(env)};
 }
 if(action==='confirm'){
  if(typeof proof!=='string'||!/^\d{6}$/.test(proof))fail(invalid);
  const proofHash=await hash(proof),newBinding=random();
  const ok=await update(s=>{
   const p=s.pending[account];
   if(!p||!p.who||p.ticket!==ticket||p.revision!==revision)return false;
   if(p.proofHash!==proofHash){if(++p.attempts>=5)delete s.pending[account];return false;}
   const previous=owner(s,p.who);
   if(previous&&previous!==account||s.blocked['qq:'+p.who])return false;
   s.pairs[account]={binding:newBinding,who:p.who};
   delete s.pending[account];return true;
  });
  if(!ok)fail(invalid);
  return {binding:newBinding};
 }
 if(action==='revoke'){
  await update(s=>{
   if(matches(s))delete s.pairs[account];
   if(s.pending[account]?.revision===revision)delete s.pending[account];
  });
  return {};
 }
 if(action==='status'){
  const s=await storage.get(key);
  return {bound:!!(s&&matches(s)&&!s.blocked['qq:'+s.pairs[account].who])};
 }
 if(action==='send'||action==='check'){
  const state=await storage.get(key);
  if(!state||!matches(state)||state.blocked['qq:'+state.pairs[account].who])fail(unbound,409);
  if(action==='check')return {};
  const item=minimal(payload.item),token=await getToken(env);
  const id='delivery:'+binding+':'+item.id;
  const who=await update(s=>{
   if(!matches(s)||s.blocked['qq:'+s.pairs[account].who])fail(unbound,409);
   if(s.seen[id]?.sent)return '';
   if(s.seen[id])fail('消息正在发送中。',503);
   s.seen[id]={expires:Date.now()+20000};
   return s.pairs[account].who;
  });
  if(!who)return {};
  const text=['摄影排单助手 · '+labels[item.type],[item.date,item.time].filter(Boolean).join(' '),item.type==='test'?'收到此消息表示测试成功。':'请到排单后台查看详情。'].filter(Boolean).join('\n');
  await message(token,who,text);
  await update(s=>{s.seen[id]={sent:true,expires:Date.now()+FIVE};});
  return {};
 }
 fail('无效操作');
}
export async function qqHub(request,env,storage){
 if(!active(env)||request.url!==hubURL||request.method!=='POST'||request.headers.get('X-QQ-Hub-Key')!==env.QQ_BOT_SECRET)return new Response(null,{status:403});
 try{return reply({ok:true,...await operate(env,storage,await request.json())});}
 catch(e){return reply({ok:false,error:e.publicMessage||'QQ 服务暂不可用，请稍后重试。'},e.status||503);}
}
