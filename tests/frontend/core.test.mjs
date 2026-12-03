// Offline unit checks: these do not replace browser/UI integration tests.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cents,money,addDays,timeLabel,request,all,values} from '../../backend/app/static/js/core.js';

test('exact money formatting preserves maximum DECIMAL precision',()=>{
  assert.equal(money('9999999999999999.99'),'$9,999,999,999,999,999.99');
  assert.equal(money('-490.00'),'−$490.00');
  assert.equal(money('0'),'$0.00');
});
test('payment comparison uses exact cents',()=>{
  assert.equal(cents('12.5'),1250n);
  assert.ok(cents('490.01')>cents('490.00'));
  assert.equal(cents('0.01'),1n);
  assert.equal(cents('12.50'),1250n);
});

test('mutation requests carry the rendered CSRF token',async()=>{
  const originalFetch=globalThis.fetch,originalDocument=globalThis.document;
  try{globalThis.document={querySelector:()=>({content:'test-csrf-token'})};
    globalThis.fetch=async(url,options)=>{assert.equal(options.headers['X-CSRF-Token'],'test-csrf-token');return {status:204};};
    assert.equal(await request('/auth/logout',{method:'POST',body:{}}),null);
  }finally{globalThis.fetch=originalFetch;globalThis.document=originalDocument;}
});
test('invalid monetary input is rejected',()=>{
  for(const value of ['NaN','Infinity','12.001','-1','1e3',''])assert.throws(()=>cents(value));
});
test('date range includes the through-date using next-day boundary',()=>{
  assert.equal(addDays('2026-12-31',1),'2027-01-01');
  assert.equal(addDays('2028-02-28',1),'2028-02-29');
  assert.equal(timeLabel('2026-10-10T18:30:00'),'10 Oct, 18:30');
});
test('form conversion keeps price strings and types API IDs/flags correctly',()=>{
  const result=values([
    {spec:{name:'customer_id',numeric:true,nullable:true},input:{value:''}},
    {spec:{name:'quantity',numeric:true},input:{value:'2'}},
    {spec:{name:'amount'},input:{value:'12.50'}},
    {spec:{name:'is_active',type:'checkbox'},input:{value:'on',checked:true}},
    {spec:{name:'starts_at',type:'datetime-local'},input:{value:'2045-04-01T18:00'}},
  ]);
  assert.deepEqual(result,{customer_id:null,quantity:2,amount:'12.50',is_active:true,starts_at:'2045-04-01T18:00:00'});
});
test('API wrapper sends mutation as same-origin JSON and handles 204',async()=>{
  const original=globalThis.fetch;
  try{
    globalThis.fetch=async(url,options)=>{assert.equal(url,'/api/customers/23');assert.equal(options.method,'DELETE');assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');return {status:204};};
    assert.equal(await request('/customers/23',{method:'DELETE'}),null);
    globalThis.fetch=async(url,options)=>{assert.equal(options.body,'{"amount":"12.50"}');assert.equal(options.headers['Content-Type'],'application/json');return {status:201,ok:true,json:async()=>({data:{payment_id:1}})};};
    assert.deepEqual(await request('/payments',{method:'POST',body:{amount:'12.50'}}),{payment_id:1});
  }finally{globalThis.fetch=original;}
});
test('API wrapper sends multipart files without overriding the browser boundary',async()=>{
  const originalFetch=globalThis.fetch,originalDocument=globalThis.document;
  try{globalThis.document={querySelector:()=>({content:'test-csrf-token'})};const body=new FormData();body.append('image',new Blob(['image-bytes']), 'upload');
    globalThis.fetch=async(url,options)=>{assert.equal(url,'/api/menu-items/1/image');assert.equal(options.headers['X-CSRF-Token'],'test-csrf-token');assert.equal(options.headers['Content-Type'],undefined);assert.equal(options.body,body);return {status:200,ok:true,json:async()=>({data:{image_path:'uploads/menu/example.png'}})};};
    assert.deepEqual(await request('/menu-items/1/image',{method:'POST',body}),{image_path:'uploads/menu/example.png'});
  }finally{globalThis.fetch=originalFetch;globalThis.document=originalDocument;}
});
test('API business rejection retains server message',async()=>{
  const original=globalThis.fetch;
  try{globalThis.fetch=async()=>({status:409,ok:false,json:async()=>({error:{message:'Reservation overlaps an active booking'}})});
    await assert.rejects(request('/reservations',{method:'POST',body:{}}),/overlaps an active booking/);
  }finally{globalThis.fetch=original;}
});
test('connection failure does not silently retry mutations',async()=>{
  const original=globalThis.fetch;let calls=0;
  try{globalThis.fetch=async()=>{calls++;throw new TypeError('Network failed');};
    await assert.rejects(request('/payments',{method:'POST',body:{}}),/may have completed/);assert.equal(calls,1);
    await assert.rejects(request('/customers'),/Cannot reach the server/);
  }finally{globalThis.fetch=original;}
});
test('list loading reads every API page instead of treating one page as all data',async()=>{
  const original=globalThis.fetch;let calls=0;
  try{globalThis.fetch=async url=>{calls++;assert.equal(url,`/api/customers?limit=500&offset=${(calls-1)*500}`);return {status:200,ok:true,json:async()=>({data:calls===1?Array.from({length:500},(_,i)=>({id:i})): [{id:500}]})};};
    const rows=await all('/customers');assert.equal(rows.length,501);assert.equal(calls,2);
  }finally{globalThis.fetch=original;}
});


test('password form conversion preserves leading and trailing spaces',()=>{
  assert.deepEqual(values([{spec:{name:'temporary_password',type:'password'},input:{value:'  secret with spaces  '}}]),{temporary_password:'  secret with spaces  '});
});

test('segmented control reveals the selected option when it overflows sideways',async()=>{
  const {segmented}=await import('../../backend/app/static/js/core.js');
  class Node{constructor(tag){this.tag=tag;this.children=[];this.attrs={};}append(...n){this.children.push(...n);}setAttribute(k,v){this.attrs[k]=v;}getAttribute(k){return this.attrs[k];}addEventListener(){}}
  const saved={document:globalThis.document,Node:globalThis.Node};globalThis.Node=Node;
  globalThis.document={createElement:t=>new Node(t),createTextNode:t=>Object.assign(new Node('#text'),{text:t})};
  try{
    const group=segmented('Test',[{value:'a',label:'A'},{value:'b',label:'B'},{value:'c',label:'C'}],'c',()=>{});
    Object.assign(group,{scrollWidth:400,clientWidth:200,scrollLeft:0});
    group.children.forEach((b,i)=>Object.assign(b,{offsetLeft:i*150,offsetWidth:100}));
    group.reveal();assert.equal(group.scrollLeft,250);
    Object.assign(group,{scrollWidth:200,scrollLeft:0});group.reveal();assert.equal(group.scrollLeft,0,'no scrolling when everything fits');
  }finally{Object.assign(globalThis,saved);}
});

test('sheet focus: small screens make the page inert, trap Tab and return focus to the opener',async()=>{
  const {sheetFocus}=await import('../../backend/app/static/js/core.js');
  const saved={document:globalThis.document,matchMedia:globalThis.matchMedia};
  const node=(name,extra={})=>({name,inert:false,offsetParent:{},isConnected:true,focused:0,focus(){this.focused++;globalThis.document.activeElement=this;},...extra});
  const sidebar=node('sidebar'),content=node('content'),opener=node('opener'),first=node('first'),last=node('last');
  const listeners={};const panel={addEventListener:(k,f)=>{listeners[k]=f;},querySelectorAll:()=>[first,last]};
  globalThis.document={querySelector:s=>s==='.sidebar'?sidebar:null,getElementById:id=>id==='content'?content:null,activeElement:null};
  try{
    let small=true;globalThis.matchMedia=()=>({matches:small});
    const sheet=sheetFocus(panel);sheet.open(opener);
    assert.equal(sidebar.inert,true);assert.equal(content.inert,true);
    globalThis.document.activeElement=last;let prevented=false;listeners.keydown({key:'Tab',shiftKey:false,preventDefault(){prevented=true;}});
    assert.equal(prevented,true);assert.equal(globalThis.document.activeElement,first);
    assert.equal(sheet.close(),true);assert.equal(opener.focused,1);assert.equal(sidebar.inert,false);assert.equal(content.inert,false);
    small=false;sheet.open(opener);assert.equal(content.inert,false,'desktop side panel is not modal');
    opener.offsetParent=null;assert.equal(sheet.close(),false,'hidden opener is not focused');
  }finally{Object.assign(globalThis,saved);}
});

test('durations read as minutes, hours and minutes, or days and hours',async()=>{
  const {durationLabel,elapsedLabel}=await import('../../backend/app/static/js/core.js');
  assert.equal(durationLabel(0),'0 min');assert.equal(durationLabel(42),'42 min');assert.equal(durationLabel(59),'59 min');
  assert.equal(durationLabel(60),'1 h');assert.equal(durationLabel(82),'1 h 22 min');assert.equal(durationLabel(1439),'23 h 59 min');
  assert.equal(durationLabel(1440),'1 d');assert.equal(durationLabel(2*1440+5*60+40),'2 d 5 h');assert.equal(durationLabel(1223*60+34),'50 d 23 h');
  assert.equal(durationLabel(-1),null);assert.equal(durationLabel(null),null);
  assert.equal(elapsedLabel('2026-11-19T10:00:00','2026-11-19T11:22:00'),'1 h 22 min');
  assert.equal(elapsedLabel('2026-09-30T10:00:00','2026-11-19T11:22:00'),'50 d 1 h');
  assert.equal(elapsedLabel('2026-11-19T12:00:00','2026-11-19T11:00:00'),null);
});

test('money is shown in US dollars with en-US grouping',async()=>{
  const {money}=await import('../../backend/app/static/js/core.js');
  assert.equal(money('26'),'$26.00');assert.equal(money('1787.5'),'$1,787.50');assert.equal(money('0.05'),'$0.05');
  assert.equal(money('-430.00'),'−$430.00');
});

test('phone display: +1 numbers as (212) 555-0147, Turkish and other numbers as before',async()=>{
  const {phoneLabel}=await import('../../backend/app/static/js/core.js');
  assert.equal(phoneLabel('+12125550147'),'(212) 555-0147');
  assert.equal(phoneLabel('+1 917 555 0123'),'(917) 555-0123');
  assert.equal(phoneLabel('+1 (718) 555-0199'),'(718) 555-0199');
  assert.equal(phoneLabel('+905324187730'),'+90 532 418 77 30');
  assert.equal(phoneLabel('+44 20 7946 0958'),'+44 20 7946 0958');
  assert.equal(phoneLabel('2125550147'),'2125550147');
  assert.equal(phoneLabel('+1212555014'),'+1212555014');
  assert.equal(phoneLabel(null),'');
});
