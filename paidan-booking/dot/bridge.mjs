// One photographer per process. Only POST /inbox belongs behind the public HTTPS proxy.
// The private MCP endpoint is for a dedicated Secure MCP Tunnel, never the public proxy.
import { createServer } from 'node:http';
import { request } from 'node:https';
import { BlockList } from 'node:net';
import { resolve4 } from 'node:dns/promises';
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';

const name='booking.notice';
const schema=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const kinds=['booking','cancel','payment','test'];
const event={name,description:'新预约、取消预约、付款待核对和测试提醒。只含事件类型、日期和时段。',delivery:['webhook'],
 inputSchema:schema({}),payloadSchema:schema({type:{type:'string',enum:kinds},date:{type:'string'},time:{type:'string'}})};
const digest=s=>createHash('sha256').update(s).digest();
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&timingSafeEqual(digest(a),digest(b));
const blocked=new BlockList();
for(const cidr of ['0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16',
 '172.16.0.0/12','192.0.0.0/24','192.0.2.0/24','192.88.99.0/24','192.168.0.0/16',
 '198.18.0.0/15','198.51.100.0/24','203.0.113.0/24','224.0.0.0/3']){
 const [ip,bits]=cidr.split('/');blocked.addSubnet(ip,Number(bits));
}
function callback(value){
 const u=new URL(value);
 if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||!/(^|\.)(openai|chatgpt)\.com$/.test(u.hostname))
  throw Error('Unexpected callback');
 return u;
}
async function deliver(url,headers,body){
 const u=callback(url);
 // Check all IPv4 results on every delivery. Dial only a checked IP, keeping TLS hostname verification.
 const signal=AbortSignal.timeout(5500);
 const ips=await resolve4(u.hostname,{ttl:false});
 if(!ips.length||ips.some(ip=>blocked.check(ip)))throw Error('Invalid address');
 return new Promise((ok,fail)=>{
  const req=request(u,{method:'POST',agent:false,signal,headers,family:4,
   lookup:(_host,_opts,cb)=>cb(null,ips[0],4)},res=>{
   if(res.statusCode<200||res.statusCode>=300){res.resume();fail(Object.assign(Error('Rejected'),{status:res.statusCode}));return;}
   let data='';res.setEncoding('utf8');
   res.on('data',s=>{data+=s;if(data.length>8192)res.destroy(Error('Response too large'));});
   res.on('error',fail);res.on('end',()=>ok(data));
  });
  req.on('error',fail);req.end(body);
 });
}
function key(value){
 if(typeof value!=='string'||!/^whsec_[a-zA-Z0-9+/]{32,86}={0,2}$/.test(value))throw Error('Invalid secret');
 const bytes=Buffer.from(value.slice(6),'base64');
 if(bytes.length<24||bytes.length>64)throw Error('Invalid key length');
 return bytes;
}
function post(sub,payload,send){
 const id=payload.eventId||randomUUID(),stamp=String(Math.floor(Date.now()/1000)),body=JSON.stringify(payload);
 const keys=[sub.secret];
 if(sub.previous&&sub.rotateUntil>Date.now())keys.push(sub.previous);
 const signatures=keys.map(k=>'v1,'+createHmac('sha256',key(k)).update(id+'.'+stamp+'.'+body).digest('base64'));
 return send(sub.url,{'Content-Type':'application/json','webhook-id':id,'webhook-timestamp':stamp,
  'webhook-signature':signatures.join(' '),'X-MCP-Subscription-Id':sub.id},body);
}
function eventData(d){
 if(!d||typeof d.id!=='string'||!/^[\w-]{1,100}$/.test(d.id)||!kinds.includes(d.type)||
    typeof d.date!=='string'||!/^(\d{4}-\d\d-\d\d|\d{1,2}月\d{1,2}日)?$/.test(d.date)||
    typeof d.time!=='string'||!/^(\d\d:\d\d([-–—]\d\d:\d\d)?)?$/.test(d.time)||
    typeof d.occurredAt!=='string'||!Number.isFinite(Date.parse(d.occurredAt)))return null;
 return {eventId:d.id,name,timestamp:new Date(d.occurredAt).toISOString(),data:{type:d.type,date:d.date,time:d.time},cursor:null};
}
export function createBridge({token,route,dir,send=deliver}){
 if(![token,route].every(v=>typeof v==='string'&&/^[\w-]{32,128}$/.test(v))||token===route)
  throw Error('Use two different random values of 32–128 URL-safe characters.');
 mkdirSync(dir,{recursive:true,mode:0o700});
 const file=join(dir,'subscription.json');
 let state=null;
 try{state=JSON.parse(readFileSync(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 function save(next){
  const tmp=file+'.'+randomUUID();
  writeFileSync(tmp,JSON.stringify(next),{mode:0o600,flag:'wx'});renameSync(tmp,file);state=next;
 }
 const active=()=>state?.expires>Date.now();
 const metadata={capabilities:{events:{},tools:{}},serverInfo:{name:'photo-booking',version:'1.0.0'}};
 const error=(code,message,data)=>({error:{code,message,data}});
 let verifiedAt=0;
 async function rpc(method,p){
  switch(method){
   case 'initialize':return {result:{protocolVersion:['2024-11-05','2025-03-26','2025-06-18','2025-11-25'].includes(p.protocolVersion)?p.protocolVersion:'2025-11-25',...metadata}};
   case 'server/discover':return {result:{resultType:'complete',supportedVersions:['2026-07-28'],...metadata}};
   case 'ping':return {result:{}};
   case 'tools/list':return {result:{tools:[{name:'booking_status',description:'检查拍摄排单提醒的订阅状态。',inputSchema:schema({}),annotations:{readOnlyHint:true,openWorldHint:false,destructiveHint:false}}]}};
   case 'tools/call':return p.name==='booking_status'?{result:{content:[{type:'text',text:active()?'已订阅':'未订阅'}]}}:error(-32602,'Unknown tool');
   case 'events/list':return {result:{events:[event]}};
   case 'events/subscribe':
   case 'events/unsubscribe':break;
   default:return error(-32601,'Unknown method');
  }
  const d=p.delivery;
  if(p.name!==name||d?.mode!=='webhook'||typeof d.url!=='string'||d.url.length>4096||
     (p.arguments!==undefined&&(!p.arguments||typeof p.arguments!=='object'||Array.isArray(p.arguments)||Object.keys(p.arguments).length)))
   return error(-32602,'Invalid subscription');
  if(method==='events/unsubscribe'){
   if(state?.url===d.url){save(null);verifiedAt=0;}
   return {result:{}};
  }
  if(active()&&state.url!==d.url)return error(-32602,'Stop the current subscription first');
  if(p.ttlMs!=null&&(!Number.isSafeInteger(p.ttlMs)||p.ttlMs<=0))return error(-32602,'Invalid ttlMs');
  try{key(d.secret);callback(d.url);}catch{return error(-32602,'Invalid webhook');}
  const id='sub_'+digest(route+'\n'+name+'\n'+d.url).toString('hex');
  const same=active()&&state.id===id;
  const next={id,url:d.url,secret:d.secret,sent:same?state.sent:[]};
  if(same&&state.secret!==d.secret){next.previous=state.secret;next.rotateUntil=Date.now()+60000;}
  else if(same&&state.rotateUntil>Date.now()){next.previous=state.previous;next.rotateUntil=state.rotateUntil;}
  if(!same||state.secret!==d.secret||Date.now()-verifiedAt>300000){
   const challenge=randomUUID();
   try{
    const reply=await post({id,url:d.url,secret:d.secret},{type:'verification',challenge},send);
    if(!equal(JSON.parse(reply).challenge,challenge))throw Error('Mismatch');
   }catch{return error(-32015,'Callback verification failed',{reason:'challenge_failed'});}
   verifiedAt=Date.now();
  }
  next.expires=Date.now()+Math.min(p.ttlMs??86400000,86400000);
  save(next);
  return {result:{id,refreshBefore:new Date(next.expires).toISOString(),cursor:null}};
 }
 async function inbox(d){
  const payload=eventData(d);if(!payload)return [400,{accepted:false}];
  if(!active())return [409,{accepted:false}];
  if(state.sent.includes(payload.eventId))return [200,{accepted:true}];
  try{await post(state,payload,send);}
  catch(e){
   if(e.status===410)save(null);
   return [e.status===410||e.status===413?e.status:502,{accepted:false}];
  }
  save({...state,sent:[...state.sent.slice(-999),payload.eventId]});
  return [200,{accepted:true}];
 }
 // One subscriber per private tunnel. Serialize refresh, delivery and unsubscribe.
 let pending=Promise.resolve();
 return createServer(async(req,res)=>{
  const reply=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
  try{
   const notify=req.url==='/inbox';
   if(!notify&&!equal(req.url,'/mcp/'+route))return reply(404);
   if(req.method!=='POST')return reply(405);
   if(notify&&!equal(req.headers.authorization,'Bearer '+token))return reply(401);
   if(!notify&&req.headers.origin)return reply(403);
   if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return reply(415);
   let raw='';req.setEncoding('utf8');
   for await(const chunk of req){raw+=chunk;if(raw.length>16384)return reply(413);}
   let data;
   try{data=JSON.parse(raw);}catch{return reply(400);}
   if(!notify){
    if(data?.jsonrpc!=='2.0'||typeof data.method!=='string')return reply(400);
    if(data.id===undefined)return reply(202);
   }
   const task=pending.then(async()=>notify?inbox(data):[200,{jsonrpc:'2.0',id:data.id,...await rpc(data.method,data.params||{})}]);
   pending=task.catch(()=>{});
   reply(...await task);
  }catch{reply(500,{accepted:false});}
 });
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const server=createBridge({token:process.env.BOOKING_TOKEN,route:process.env.MCP_ROUTE,
  dir:process.env.STATE_DIR||join(homedir(),'.booking-dot')});
 server.listen(Number(process.env.PORT||8789),'127.0.0.1',()=>console.log('Booking relay listening on loopback.'));
}
