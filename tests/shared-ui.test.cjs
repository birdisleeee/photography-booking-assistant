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
test('the redundant action is hidden only in the open all-orders list',()=>{
 for(const {admin} of pages){
  assert.match(admin,/#pageOrders\.show\.all-orders\)\s+#desktopOrders\s*{\s*display:none/);
  const toggle=section(admin,"$('pageOrders').classList.toggle('all-orders'",';');
  for(const [desktopOrderScope,payFilter,expected] of [['all',null,true],['valid',null,false],['all','paid',false],['all','unpaid',false]]){
   let actual;
   vm.runInNewContext(toggle,{desktopOrderScope,payFilter,$:id=>{
    assert.equal(id,'pageOrders');
    return {classList:{toggle:(name,on)=>{assert.equal(name,'all-orders');actual=on;}}};
   }});
   assert.equal(actual,expected);
  }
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
