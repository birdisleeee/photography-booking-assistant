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
