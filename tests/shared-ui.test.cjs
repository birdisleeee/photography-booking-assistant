// Both builds expose the same schedule controls, even though account flows differ.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const pages=['paidan-booking','public-service/core'].map(dir=>{
 const read=name=>fs.readFileSync(path.join(__dirname,'..',dir,name+'.html'),'utf8').replace(/\r\n/g,'\n');
 return {admin:read('admin'),index:read('index')};
});
function section(s,start,end){
 const i=s.indexOf(start),j=s.indexOf(end,i+start.length);
 assert.ok(i>=0 && j>i,start);
 return s.slice(i,j);
}
test('shared header, preview, clipboard controls and guest link states match',()=>{
 for(const [file,start,end] of [
  ['admin','<header class="admin-topbar">','</header>'],
  ['admin','.admin-topbar {','@media'],
  ['admin','.builder-head {','.builder-preview {'],
  ['admin','function resetCopyFeedback(button)','function renderYearNavigation'],
  ['index','const sharedEventId=','</script>']
 ]){
  assert.equal(section(pages[0][file],start,end),section(pages[1][file],start,end),start);
 }
});
test('each event opens the existing settings rather than the new event draft',()=>{
 for(const {admin} of pages){
  assert.doesNotMatch(admin,/desktopOrders|查看全部订单/);
  assert.match(admin,/id="editEvent">修改本届订单情况/);
  assert.ok(admin.includes("$('editEvent').onclick=()=>openEventBuilder(currentViewEvent())"));
  assert.match(admin,/id="includeCancelled"/);
  const code=section(admin,'function savedEventDraft','function openEventBuilder');
  const draft=vm.runInNewContext(code+'\nsavedEventDraft',{eventYear:()=>2026});
  const old=draft({name:'Old',dates:['1月2日'],slots:[]},0);
  assert.equal(old.isoDates[0],'2026-01-02');
  assert.equal(old.duration,'');
  const active=draft({name:'Current',dates:['1月2日'],shootDates:{'1月2日':'2027-01-02'},
   slots:['13:30-14:00','12:00-12:30'],publicConfig:{location:'Saved'}},75);
  assert.equal(active.isoDates[0],'2027-01-02');
  assert.equal(active.location,'Saved');
  assert.deepEqual([active.start,active.end,active.duration,active.price],['12:00','14:00',30,75]);
 }
});
test('copying a link retains the studio path but drops admin parameters',async()=>{
 for(const {admin} of pages){
  const code=section(admin,'async function copyEventLink','function renderShareAction');
  for(const root of ['/','/t/demo/']){
   let url;
   const location=new URL('https://studio.example'+root+'admin?key=private#secret');
   const copy=vm.runInNewContext(code+'\ncopyEventLink',{URL,location,navigator:{clipboard:{writeText:x=>{url=x;}}}});
   // Switching events while copying must not change the new event's button.
   await copy({dataset:{eventId:'new'}},'spring 1');
   assert.equal(url,'https://studio.example'+root+'?event=spring+1');
  }
 }
});

test('shared dashboard, payment, editor, guest form and picker behaviour stay in sync',()=>{
 for(const [file,start,end] of [
  ['admin','<style id="admin-overview-style">','</style>'],
  ['admin','<section id="pageOverview"','<div id="pageMain"'],
  ['admin','function overviewSummary(','function syncOverviewChrome('],
  ['admin','const nickname=event=>','function openAdminOverview('],
  ['admin','function hideOverviewTooltip()','async function startAdminScreen('],
  ['admin','async function startAdminScreen(','\n}'],
  ['admin','function moneyCents(','const unifiedBaseChrome='],
  ['admin','renderOrders=function(){if(!DATA?.ok)return;renderOrderMoneyCards','addAdminLinkControls(list);'],
  ['admin','async function openBatchPaymentDialog()','saving=true;back.disabled=next.disabled=true;try{const result=await scopedDesktopApi'],
  ['admin','function savedEventDraft(','function ensureSettingsEntry('],
  ['admin','async function openAppSettings()','// A fresh installation'],
  ['admin','/* Keep card edges','</script>'],
  ['index','function captureBookingReceipt(', '      if (receipt.payment)'],
  ['index',"document.getElementById('copyOrderId').addEventListener", "document.getElementById('copyWechat').addEventListener"],
  ['index','const photoChoice=document','// ============ 动态加载'],
  ['index','const slotViewport=','document.addEventListener(\'click\',dismissCompactSlots);'],
  ['index','<section id="posterGallery"','id="submitBtn"']
 ]){
  const shared=pages.map(page=>section(page[file],start,end).trim());
  assert.ok(shared[0]===shared[1],file+' diverged at '+start);
 }
 for(const {admin,index} of pages){
  assert.ok(admin.includes('startAdminScreen(refresh)')&&admin.includes('if(ADMIN_HOME)return refreshAdminOverview()'));
  assert.ok(admin.includes("textContent='你好！'")&&admin.includes('复用上次信息'));
  assert.doesNotMatch(admin,/settingsPrice|价格与消息通知/);
  assert.match(index,/我已知晓拍摄须知[^]*id="posterGallery" hidden><h3>接单条图例<\/h3>[^]*id="submitBtn"/);
 }
});

test('shared motion, year arrows and centered removal controls stay consistent',()=>{
 const portal=fs.readFileSync(path.join(__dirname,'..','public-service','app.html'),'utf8').replace(/\r\n/g,'\n');
 const style=(html,id)=>section(html,'<style id="'+id+'">','</style>');
 const theme=style(portal,'booking-motion');
 assert.match(theme,/prefers-reduced-motion:reduce/);
 for(const {admin,index} of pages){
  for(const html of [admin,index]){
   assert.equal(style(html,'booking-motion'),theme);
   assert.equal(style(html,'booking-panels'),style(pages[0].admin,'booking-panels'));
  }
  const year=section(admin,'function renderYearNavigation()', '    events.sort(');
  assert.match(year,/uiIcon\('chevron'\)/);
  assert.match(year,/aria-expanded/);
  assert.doesNotMatch(year,/onclick=[^;]+;renderYearNavigation\(/);
  assert.match(admin,/\.builder-date button:before,[^{]+\{[^}]*position:absolute; inset:0; margin:auto;/);
  assert.doesNotMatch(admin,/aria-label="移除第 [^\n]+>−<\/button>/);
  assert.match(index,/slotPanel.toggleAttribute\('inert',!open\)/);
 }
});
