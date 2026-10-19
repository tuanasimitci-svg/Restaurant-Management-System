// Production renderer, offline DOM/API doubles: no browser or real database writes.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {el,button,empty,panel,table,field,values,money,cents,timeLabel} from '../../backend/app/static/js/core.js';
import {filterOrders,previewTotal,orderPayload,orderCategory,orderCategories,productCard,productMedia,editPayload,editPreview} from '../../backend/app/static/js/order-management.js';
const source=fs.readFileSync(new URL('../../backend/app/static/js/dashboard.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('async function createOrder('),source.indexOf('async function paymentsPage('));
class NodeDouble{
 constructor(tag,text=''){Object.assign(this,{tag,text,children:[],attrs:{},events:{},value:''});}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
 setAttribute(key,value){this.attrs[key]=value;}
 addEventListener(key,value){this.events[key]=value;}
 dispatchEvent(event){this.events[event.type]?.({target:this});}
 click(){return this.events.click?.();}
 reportValidity(){return true;}
 get textContent(){return this.text+this.children.map(c=>c.textContent).join('');}
 set textContent(text){this.text=text;this.children=[];}
}
const find=(node,tag)=>[...(node.tag===tag?[node]:[]),...node.children.flatMap(c=>find(c,tag))];
async function fixture(run,admin=false){
 const saved={Node:globalThis.Node,document:globalThis.document};
 globalThis.Node=NodeDouble;globalThis.document={createElement:t=>new NodeDouble(t),createElementNS:(_,t)=>new NodeDouble(t),createTextNode:t=>new NodeDouble('#text',String(t))};
 const requests=[],notices=[],state={order:null};let dialog;
 const rows=[{order_id:50,table_id:9,table_number:42,status:'OPEN',ordered_at:'2026-10-18T12:00:00',total_amount:'70.00'}];
 const menu=[{menu_item_id:1,item_name:'Çorba',category:'Drink',current_price:'10.00',image_path:'uploads/menu/synthetic.png',is_available:1},{menu_item_id:2,item_name:'Pilav',category:'Main',current_price:'25.00',is_available:1}];
 const data={'/tables':[{table_id:9,table_number:42,is_active:1}],'/reservations':[],'/menu-items':menu,'/orders':rows};
 const context={admin,state,employeeId:7,el,button,empty,panel,table,field,values,money,cents,timeLabel,filterOrders,previewTotal,orderPayload,orderCategory,orderCategories,productCard,productMedia,editPayload,editPreview,Event,
  Map,Set,Number,String,Promise,label:(text,value)=>el('div',{},text,value),job:{WAITER:'Garson'},name:()=> 'Synthetic Staff',status:v=>v,
  options:(rows,key,label)=>[['','Seçin'],...rows.map(r=>[r[key],label(r)])],
  select:(name,label,rows,key,display,nullable)=>({name,label,options:[['','Seçin'],...rows.map(r=>[r[key],display(r)])],numeric:true,nullable}),
  all:async path=>structuredClone(data[path]),request:async(path,options)=>{
   requests.push({path,options});if(path==='/employee-options')return [{employee_id:7,role:'WAITER'}];
   if(path==='/orders')return {order_id:50,total_amount:'75.00'};
   if(path==='/orders/50')return {...rows[0],paid_amount:'0.00',balance_due:'70.00',items:[{line_number:1,menu_item_id:1,item_name:'Çorba',quantity:2,unit_price:'10.00'},{line_number:2,menu_item_id:2,item_name:'Pilav',quantity:2,unit_price:'25.00'}]};
   throw Error('Unexpected request '+path);
  },formDialog:(title,specs,initial,onSave,validate,description,content)=>{dialog={title,specs,initial,onSave,content};},
  dialogIsBusy:()=>false,history:{pushState:()=>{}},toast:message=>notices.push(message),render:async()=>{},
  stepper:(quantity,onChange)=>{const node=el('input',{type:'number',value:quantity});node.addEventListener('change',e=>onChange(Number(e.target.value)));return node;},
  mutate:async(...args)=>requests.push({mutation:args}),confirmDialog:()=>{},go:()=>el('a',{},'Ödeme')};
 vm.createContext(context);vm.runInContext(code,context);
 try{await run({context,requests,notices,state,rows,menu,get dialog(){return dialog;},create:()=>vm.runInContext('createOrder(9)',context),load:()=>vm.runInContext('ordersPage()',context)});}finally{Object.assign(globalThis,saved);}
}
test('STAFF table carries through composer, basket POST and authoritative response',async()=>fixture(async f=>{
 await f.create();assert.equal(f.dialog.initial.table_id,9);
 assert.ok(!f.dialog.specs.some(s=>['customer_id','order_type','employee_id'].includes(s.name)));
 assert.equal(find(f.dialog.content,'img')[0].attrs.src,'/static/uploads/menu/synthetic.png');
 const inputs=find(f.dialog.content,'input');
 for(const input of inputs){input.value='2';input.events.input({target:input});}
 assert.ok(f.dialog.content.textContent.includes('70,00'));
 await f.dialog.onSave({table_id:9,reservation_id:null});
 const posted=f.requests.find(r=>r.path==='/orders').options.body;
 assert.equal(posted.order_type,'DINE_IN');assert.equal(posted.employee_id,7);
 assert.equal(posted.items.length,2);assert.equal(posted.items[0].quantity,2);
 assert.equal(posted.total_amount,undefined);assert.ok(f.notices[0].includes('75,00'));assert.equal(f.state.order,50);
}));
test('ADMIN employee choice remains, while filters are role specific',async()=>{
 for(const admin of [false,true])await fixture(async f=>{
  await f.create();assert.equal(f.dialog.specs.some(s=>s.name==='employee_id'),admin);
  const view=await f.load();const names=find(view.body,'input').map(n=>n.attrs.name);
  assert.ok(names.includes('start')&&names.includes('end'));
  assert.equal(names.includes('minimum'),admin);assert.equal(names.includes('table'),admin);
 },admin);
});
test('inline order details toggle and editor saves the same order atomically',async()=>fixture(async f=>{
 const view=await f.load();const toggle=find(view.body,'button').find(n=>n.textContent==='Ürünleri Göster');
 await toggle.click();assert.equal(toggle.textContent,'Ürünleri Gizle');
 assert.ok(view.body.textContent.includes('Çorba'));assert.ok(view.body.textContent.includes('Pilav'));
 const detail=find(view.body,'tr').find(n=>n.attrs.id==='order-detail-50');assert.equal(detail.hidden,false);
 await toggle.click();assert.equal(toggle.textContent,'Ürünleri Göster');assert.equal(detail.hidden,true);
 await find(view.body,'button').find(n=>n.textContent==='Siparişi Düzenle').click();
 const existing=find(f.dialog.content,'input')[0];existing.value='3';existing.events.input({target:existing});
 f.context.request=async(path,options)=>{f.requests.push({path,options});return {order_id:50,total_amount:'80.00'};};
 await f.dialog.onSave();
 const save=f.requests.find(r=>r.options?.method==='PUT');assert.equal(save.path,'/orders/50/items');
 assert.equal(save.options.body.items[0].quantity,3);assert.equal(save.options.body.expected_items[0].quantity,2);
}));
test('empty filtered results keep usable filters and order creation action',async()=>fixture(async f=>{
 f.state.orderFilters={start:'2027-01-01'};const view=await f.load();
 assert.ok(view.body.textContent.includes('Bu filtrelere uygun sipariş yok'));
 assert.ok(find(view.body,'input').some(n=>n.attrs.name==='start'));
 assert.equal(view.actions.length,1);
}));

test('ADMIN lists the order creator safely with an aligned detail panel; STAFF columns stay unchanged',async()=>{
 for(const admin of [true,false])await fixture(async f=>{
  f.rows[0].order_employee_name='<img onerror=alert(1)> Synthetic Creator';
  f.rows[0].payment_employee_name='Different Receiver';
  const view=await f.load(),headers=find(view.body,'th').map(n=>n.textContent);
  assert.equal(headers.includes('Garson'),admin);
  assert.equal(headers.length,admin?8:7);
  assert.equal(view.body.textContent.includes('Synthetic Creator'),admin);
  assert.ok(!view.body.textContent.includes('Different Receiver'));
  assert.equal(find(view.body,'img').length,0);
  const detail=find(view.body,'tr').find(n=>n.attrs.id==='order-detail-50');
  assert.equal(find(detail,'td')[0].attrs.colspan,String(headers.length));
 },admin);
});

test('ADMIN missing or blank order-creator names show Belirtilmemiş',async()=>{
 for(const value of [undefined,null,'','   '])await fixture(async f=>{
  f.rows[0].order_employee_name=value;
  const view=await f.load();assert.ok(view.body.textContent.includes('Belirtilmemiş'));
 },true);
});

test('ADMIN and STAFF composer use the identical menu image path',async()=>{
 const images=[];
 for(const admin of [true,false])await fixture(async f=>{
  await f.create();images.push(find(f.dialog.content,'img').map(n=>n.attrs.src));
 },admin);
 assert.deepEqual(images[0],images[1]);
 assert.deepEqual(images[0],['/static/uploads/menu/synthetic.png']);
});

test('STAFF sections and filter put main dishes before drinks and preserve quantities',async()=>fixture(async f=>{
 await f.create();const content=f.dialog.content;
 assert.deepEqual(find(content,'h3').map(n=>n.textContent),['Ana Yemekler','İçecekler']);
 const select=find(content,'select')[0];
 assert.deepEqual(find(select,'option').map(n=>n.textContent),['Tüm Kategoriler','Ana Yemekler','İçecekler']);
 const plus=find(content,'button').find(n=>n.attrs['aria-label']==='Pilav adedini artır');
 plus.events.click();plus.events.click();
 assert.ok(content.textContent.includes('50,00'));
 select.value='İçecekler';select.events.change();assert.deepEqual(find(content,'h3').map(n=>n.textContent),['İçecekler']);
 select.value='';select.events.change();
 assert.equal(find(content,'input')[0].value,'2');
 const minus=find(content,'button').find(n=>n.attrs['aria-label']==='Pilav adedini azalt');minus.events.click();
 assert.ok(content.textContent.includes('25,00'));
 await f.dialog.onSave({table_id:9});
 assert.deepEqual(structuredClone(f.requests.find(r=>r.path==='/orders').options.body.items),[{menu_item_id:2,quantity:1}]);
}));

test('missing and failed images show a placeholder, valid load hides it',async()=>fixture(async f=>{
 await f.create();const cards=find(f.dialog.content,'article');
 assert.equal(find(cards[0],'img').length,0);
 assert.ok(cards[0].textContent.includes('Görsel yok'));
 const image=find(cards[1],'img')[0],placeholder=find(cards[1],'div').find(n=>n.className==='order-image-placeholder');
 image.events.load();assert.equal(placeholder.hidden,true);
 image.events.error({target:image});assert.equal(image.hidden,true);assert.equal(placeholder.hidden,false);
}));

test('two expanded rows fetch their own IDs and keep safe product text separate',async()=>fixture(async f=>{
 f.rows.push({...f.rows[0],order_id:51});
 f.context.request=async path=>{f.requests.push({path});const id=Number(path.split('/').at(-1));return {order_id:id,status:'OPEN',paid_amount:'0',balance_due:'10',total_amount:'10',items:[{item_name:`<img onerror=alert(1)> item-${id}`,quantity:1,unit_price:'10',menu_item_id:999}]};};
 const view=await f.load(),toggles=find(view.body,'button').filter(n=>n.textContent==='Ürünleri Göster');
 await toggles[0].click();await toggles[1].click();
 const first=find(view.body,'tr').find(n=>n.attrs.id==='order-detail-50');
 const second=find(view.body,'tr').find(n=>n.attrs.id==='order-detail-51');
 assert.ok(first.textContent.includes('item-50'));assert.ok(!first.textContent.includes('item-51'));
 assert.ok(second.textContent.includes('item-51'));assert.equal(find(first,'img').length,0);
 assert.deepEqual(f.requests.map(r=>r.path),['/orders/50','/orders/51']);
}));

test('detail errors stay visible and retry works; empty items have an explicit message',async()=>fixture(async f=>{
 let failed=true;f.context.request=async()=>{if(failed)throw Error('Bağlantı kesildi');return {order_id:50,status:'OPEN',paid_amount:'0',balance_due:'0',total_amount:'0',items:[]};};
 const view=await f.load(),toggle=find(view.body,'button').find(n=>n.textContent==='Ürünleri Göster');
 await toggle.click();assert.ok(view.body.textContent.includes('Ürünler yüklenemedi: Bağlantı kesildi'));
 await toggle.click();failed=false;await toggle.click();assert.ok(view.body.textContent.includes('Bu siparişte henüz ürün bulunmuyor.'));
}));

test('closing during a pending request ignores late content',async()=>fixture(async f=>{
 let resolve;f.context.request=()=>new Promise(r=>{resolve=r;});
 const view=await f.load(),toggle=find(view.body,'button').find(n=>n.textContent==='Ürünleri Göster');
 const pending=toggle.click();await toggle.click();resolve({order_id:51});await pending;
 assert.equal(toggle.textContent,'Ürünleri Göster');assert.equal(f.state.order,null);
 assert.equal(find(view.body,'tr').find(n=>n.attrs.id==='order-detail-50').hidden,true);
 assert.ok(!view.body.textContent.includes('eşleşmiyor'));
}));

test('terminal/paid orders disable editing and direct editor access is rejected',async()=>{
 for(const [status,paid] of [['CLOSED','0'],['CANCELLED','0'],['BILLED','0'],['OPEN','1']])await fixture(async f=>{
  Object.assign(f.rows[0],{status,paid_amount:paid});const view=await f.load();
  assert.equal(find(view.body,'button').find(n=>n.textContent==='Siparişi Düzenle').disabled,true);
  f.context.request=async()=>({...f.rows[0],items:[]});await vm.runInContext('editOrder(50)',f.context);
  assert.equal(f.dialog,undefined);assert.ok(f.notices[0].includes('Yalnızca ödeme alınmamış'));
 });
});

test('canceling edit does not write, missing menu items retain their historical data',async()=>fixture(async f=>{
 f.menu.splice(0,1);
 await vm.runInContext('editOrder(50)',f.context);
 assert.ok(f.dialog.content.textContent.includes('Mevcut Ürünler'));
 assert.ok(f.dialog.content.textContent.includes('Çorba'));
 assert.equal(f.requests.filter(r=>r.options?.method).length,0);
}));
