// Offline unit checks: these do not replace browser/UI integration tests.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cents,money,addDays,timeLabel,request,all,values} from '../../backend/app/static/js/core.js';

test('exact money formatting preserves maximum DECIMAL precision',()=>{
  assert.equal(money('9999999999999999.99'),'₺9.999.999.999.999.999,99');
  assert.equal(money('-490.00'),'−₺490,00');
  assert.equal(money('0'),'₺0,00');
});
test('payment comparison uses exact cents',()=>{
  assert.equal(cents('12.5'),1250n);
  assert.ok(cents('490.01')>cents('490.00'));
  assert.equal(cents('0.01'),1n);
  assert.equal(cents('12,50'),1250n);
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
  assert.equal(timeLabel('2026-10-10T18:30:00'),'2026-10-10 18:30');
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
    await assert.rejects(request('/payments',{method:'POST',body:{}}),/tamamlanmış olabilir/);assert.equal(calls,1);
    await assert.rejects(request('/customers'),/Sunucuya erişilemiyor/);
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
