import {itemName} from '../../backend/app/static/js/i18n.js';
import {payableLines,clampSelection,selectionDollars,selectionItems,allRemaining,paidNote} from '../../backend/app/static/js/item-payments.js';
import {searchText} from '../../backend/app/static/js/menu-management.js';
import {setExchangeRate,exchangeRate,currencySymbol,displayAmountInput,paymentDollars} from '../../backend/app/static/js/core.js';
import {translatedMap,translatedLabels} from '../../backend/app/static/js/i18n.js';
import {categoryLabel,menuMedia} from '../../backend/app/static/js/menu-management.js';
import {t as trText,language,locale} from '../../backend/app/static/js/i18n.js';
// Production renderer, offline DOM/API doubles: no browser or real database writes.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {el,button,empty,panel,table,field,values,money,cents,timeLabel,toggleClass,sumAmounts,icon,segmented,nowStamp,clock,elapsedLabel,dayMonth,weekday,dayMonthYear,buttonClass,today,addDays,sheetFocus} from '../../backend/app/static/js/core.js';
import {filterOrders,previewTotal,orderPayload,orderCategory,orderCategories,productCard,editPayload,editPreview,lineAmount} from '../../backend/app/static/js/order-management.js';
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
// Orders open in a side panel (view.aside) from the order-number button of each row.
const rowLink=(view,id)=>find(view.body,'button').find(n=>n.textContent===`#${id}`);
const panelButton=(view,text)=>find(view.aside,'button').find(n=>n.textContent===text);
const closeButton=view=>find(view.aside,'button').find(n=>n.attrs['aria-label']==='Close panel');
const settle=()=>new Promise(resolve=>setTimeout(resolve,0));
async function fixture(run,admin=false){
 const saved={Node:globalThis.Node,document:globalThis.document};
 globalThis.Node=NodeDouble;globalThis.document={createElement:t=>new NodeDouble(t),createElementNS:(_,t)=>new NodeDouble(t),createTextNode:t=>new NodeDouble('#text',String(t))};
 const requests=[],notices=[],state={order:null};let dialog;
 const rows=[{order_id:50,table_id:9,table_number:42,status:'OPEN',ordered_at:'2026-10-18T12:00:00',total_amount:'70.00'}];
 const menu=[{menu_item_id:1,item_name:'Çorba',category:'Drink',current_price:'10.00',image_path:'uploads/menu/synthetic.png',is_available:1},{menu_item_id:2,item_name:'Pilav',category:'Main',current_price:'25.00',is_available:1}];
 const data={'/tables':[{table_id:9,table_number:42,is_active:1}],'/reservations':[],'/menu-items':menu,'/orders':rows};
 const context={translatedMap,translatedLabels,payableLines,clampSelection,selectionDollars,selectionItems,allRemaining,paidNote,itemName,searchText,setExchangeRate,exchangeRate,currencySymbol,displayAmountInput,paymentDollars,categoryLabel,menuMedia,trText,language,locale,sheetFocus,toggleClass,sumAmounts,icon,segmented,nowStamp,clock,elapsedLabel,dayMonth,weekday,dayMonthYear,buttonClass,today,addDays,lineAmount,admin,state,employeeId:7,el,button,empty,panel,table,field,values,money,cents,timeLabel,filterOrders,previewTotal,orderPayload,orderCategory,orderCategories,productCard,editPayload,editPreview,Event,
  Map,Set,Number,String,Promise,label:(text,value)=>el('div',{},text,value),job:{WAITER:'Waiter'},name:()=> 'Synthetic Staff',status:v=>v,
  options:(rows,key,label)=>[['','Select'],...rows.map(r=>[r[key],label(r)])],
  select:(name,label,rows,key,display,nullable)=>({name,label,options:[['','Select'],...rows.map(r=>[r[key],display(r)])],numeric:true,nullable}),
  all:async path=>structuredClone(data[path]),request:async(path,options)=>{
   requests.push({path,options});if(path==='/employee-options')return [{employee_id:7,role:'WAITER'}];
   if(path==='/orders')return {order_id:50,total_amount:'75.00'};
   if(path==='/orders/50')return {...rows[0],paid_amount:'0.00',balance_due:'70.00',items:[{line_number:1,menu_item_id:1,item_name:'Çorba',quantity:2,unit_price:'10.00'},{line_number:2,menu_item_id:2,item_name:'Pilav',quantity:2,unit_price:'25.00'}]};
   throw Error('Unexpected request '+path);
  },formDialog:(title,specs,initial,onSave,validate,description,content,saveLabel,options={})=>{dialog={title,specs,initial,onSave,content:el('div',{},content,options.summary),saveLabel,options};},
  dialogIsBusy:()=>false,history:{pushState:()=>{}},toast:message=>notices.push(message),render:async()=>{},
  stepper:(quantity,onChange)=>{const node=el('input',{type:'number',value:quantity});node.addEventListener('change',e=>onChange(Number(e.target.value)));return node;},
  mutate:async(...args)=>requests.push({mutation:args}),confirmDialog:()=>{},go:()=>el('a',{},'Payment')};
 vm.createContext(context);vm.runInContext(code,context);
 try{await run({context,requests,notices,state,rows,menu,get dialog(){return dialog;},create:()=>vm.runInContext('createOrder(9)',context),load:()=>vm.runInContext('ordersPage()',context)});}finally{Object.assign(globalThis,saved);}
}
test('STAFF table carries through composer, basket POST and authoritative response',async()=>fixture(async f=>{
 await f.create();assert.equal(f.dialog.initial.table_id,9);
 assert.ok(!f.dialog.specs.some(s=>['customer_id','order_type','employee_id'].includes(s.name)));
 assert.equal(find(f.dialog.content,'img').length,1);
 const inputs=find(f.dialog.content,'input');
 for(const input of inputs){input.value='2';input.events.input({target:input});}
 assert.ok(f.dialog.content.textContent.includes('70.00'));
 await f.dialog.onSave({table_id:9,reservation_id:null});
 const posted=f.requests.find(r=>r.path==='/orders').options.body;
 assert.equal(posted.order_type,'DINE_IN');assert.equal(posted.employee_id,7);
 assert.equal(posted.items.length,2);assert.equal(posted.items[0].quantity,2);
 assert.equal(posted.total_amount,undefined);assert.ok(f.notices[0].includes('75.00'));assert.equal(f.state.order,50);
}));
test('ADMIN employee choice remains, while filters are role specific',async()=>{
 for(const admin of [false,true])await fixture(async f=>{
  await f.create();assert.equal(f.dialog.specs.some(s=>s.name==='employee_id'),admin);
  const view=await f.load();const names=find(view.body,'input').map(n=>n.attrs.name);
  assert.ok(names.includes('start')&&names.includes('end'));
  assert.equal(names.includes('minimum'),admin);assert.equal(names.includes('table'),admin);
 },admin);
});
test('order panel opens from the row, closes, and its editor saves the same order atomically',async()=>fixture(async f=>{
 const view=await f.load();
 await rowLink(view,50).click();assert.equal(view.aside.hidden,false);assert.equal(f.state.order,50);
 assert.ok(view.aside.textContent.includes('Çorba'));assert.ok(view.aside.textContent.includes('Pilav'));
 closeButton(view).click();assert.equal(view.aside.hidden,true);assert.equal(f.state.order,null);
 await rowLink(view,50).click();
 await panelButton(view,'Edit').click();
 find(f.dialog.options.summary,'button').find(n=>n.attrs['aria-label']==='Increase Çorba quantity').events.click();
 f.context.request=async(path,options)=>{f.requests.push({path,options});return {order_id:50,total_amount:'80.00'};};
 await f.dialog.onSave();
 const save=f.requests.find(r=>r.options?.method==='PUT');assert.equal(save.path,'/orders/50/items');
 assert.equal(save.options.body.items[0].quantity,3);assert.equal(save.options.body.expected_items[0].quantity,2);
}));
test('empty filtered results keep usable filters and order creation action',async()=>fixture(async f=>{
 f.state.orderFilters={start:'2027-01-01'};const view=await f.load();
 assert.ok(view.body.textContent.includes('No orders match these filters'));
 assert.ok(find(view.body,'input').some(n=>n.attrs.name==='start'));
 assert.equal(view.actions.length,1);
}));

test('ADMIN lists the order creator safely with aligned day groups; STAFF has no waiter column',async()=>{
 for(const admin of [true,false])await fixture(async f=>{
  f.rows[0].order_employee_name='<img onerror=alert(1)> Synthetic Creator';
  f.rows[0].payment_employee_name='Different Receiver';
  const view=await f.load(),headers=find(view.body,'th').map(n=>n.textContent);
  assert.equal(headers.includes('Waiter'),admin);
  assert.equal(headers.length,admin?9:8);
  assert.equal(view.body.textContent.includes('Synthetic Creator'),admin);
  assert.ok(!view.body.textContent.includes('Different Receiver'));
  assert.equal(find(view.body,'img').length,0);
  const group=find(view.body,'tr').find(n=>n.className==='group-row');
  assert.equal(find(group,'td')[0].attrs.colspan,String(headers.length));
 },admin);
});

test('ADMIN missing or blank order-creator names show Belirtilmemiş',async()=>{
 for(const value of [undefined,null,'','   '])await fixture(async f=>{
  f.rows[0].order_employee_name=value;
  const view=await f.load();assert.ok(view.body.textContent.includes('Not set'));
 },true);
});

test('ADMIN and STAFF composer show real image paths and missing-image placeholders',async()=>{
 for(const admin of [true,false])await fixture(async f=>{
  await f.create();assert.equal(find(f.dialog.content,'img').length,1);assert.equal(f.dialog.content.textContent.includes('No photo'),true);
  assert.ok(find(f.dialog.content,'article').length>0);
 },admin);
});

test('STAFF sections and filter put main dishes before drinks and preserve quantities',async()=>fixture(async f=>{
 await f.create();const content=f.dialog.content,main=content.children[0];
 assert.deepEqual(find(main,'h3').map(n=>n.textContent),['Main','Drink']);
 const tabs=()=>find(main,'div').find(n=>n.attrs['aria-label']==='Filter by category');
 assert.deepEqual(tabs().children.map(n=>n.textContent),['All2','Main1','Drink1']);
 const plus=find(main,'button').find(n=>n.attrs['aria-label']==='Increase Pilav quantity');
 plus.events.click();plus.events.click();
 assert.ok(content.textContent.includes('50.00'));
 tabs().children.find(n=>n.textContent==='Drink1').events.click();assert.deepEqual(find(main,'h3').map(n=>n.textContent),['Drink']);
 tabs().children.find(n=>n.textContent==='All2').events.click();
 assert.equal(find(main,'input').find(n=>n.attrs['aria-label']==='Pilav quantity').value,'2');
 const minus=find(main,'button').find(n=>n.attrs['aria-label']==='Decrease Pilav quantity');minus.events.click();
 assert.ok(content.textContent.includes('25.00'));
 await f.dialog.onSave({table_id:9});
 assert.deepEqual(structuredClone(f.requests.find(r=>r.path==='/orders').options.body.items),[{menu_item_id:2,quantity:1}]);
}));

test('two opened rows fetch their own IDs and keep safe product text separate',async()=>fixture(async f=>{
 f.rows.push({...f.rows[0],order_id:51});
 f.context.request=async path=>{f.requests.push({path});const id=Number(path.split('/').at(-1));return {order_id:id,status:'OPEN',paid_amount:'0',balance_due:'10',total_amount:'10',items:[{item_name:`<img onerror=alert(1)> item-${id}`,quantity:1,unit_price:'10',menu_item_id:999}]};};
 const view=await f.load();await settle();const before=f.requests.length;
 await rowLink(view,50).click();const first=view.aside.textContent;
 assert.ok(first.includes('item-50'));assert.ok(!first.includes('item-51'));assert.equal(find(view.aside,'img').length,0);
 await rowLink(view,51).click();const second=view.aside.textContent;
 assert.ok(second.includes('item-51'));assert.ok(!second.includes('item-50'));
 assert.deepEqual(f.requests.slice(before).map(r=>r.path),['/orders/50','/orders/51']);
}));

test('detail errors stay visible and retry works; empty items have an explicit message',async()=>fixture(async f=>{
 let failed=true;f.context.request=async()=>{if(failed)throw Error('Bağlantı kesildi');return {order_id:50,status:'OPEN',paid_amount:'0',balance_due:'0',total_amount:'0',items:[]};};
 const view=await f.load();
 await rowLink(view,50).click();assert.ok(view.aside.textContent.includes('Could not load items: Bağlantı kesildi'));
 failed=false;await panelButton(view,'Try again').click();assert.ok(view.aside.textContent.includes('No items on this order yet.'));
}));

test('closing during a pending request ignores late content',async()=>fixture(async f=>{
 let resolve;f.context.request=()=>new Promise(r=>{resolve=r;});
 const view=await f.load();
 const pending=rowLink(view,50).click();closeButton(view).click();resolve({order_id:51});await pending;
 assert.equal(view.aside.hidden,true);assert.equal(f.state.order,null);
 assert.ok(!view.aside.textContent.includes('do not match'));
}));

test('terminal/paid orders disable editing and direct editor access is rejected',async()=>{
 for(const [status,paid] of [['CLOSED','0'],['CANCELLED','0'],['BILLED','0'],['OPEN','1']])await fixture(async f=>{
  Object.assign(f.rows[0],{status,paid_amount:paid});f.context.request=async()=>({...f.rows[0],items:[]});
  const view=await f.load();await rowLink(view,50).click();
  assert.equal(panelButton(view,'Edit'),undefined);assert.ok(view.aside.textContent.includes('Order #50'));
  await vm.runInContext('editOrder(50)',f.context);
  assert.equal(f.dialog,undefined);assert.ok(f.notices[0].includes('Only open orders without payments'));
 });
});

test('canceling edit does not write, missing menu items retain their historical data',async()=>fixture(async f=>{
 f.menu.splice(0,1);
 await vm.runInContext('editOrder(50)',f.context);
 assert.ok(f.dialog.options.summary.textContent.includes('Çorba'));
 assert.ok(f.dialog.options.summary.textContent.includes('Order'));
 assert.equal(f.requests.filter(r=>r.options?.method).length,0);
}));

test('status tabs, search and day groups follow the list; cancelled totals are struck through',async()=>fixture(async f=>{
 const now=today(),yesterday=addDays(now,-1),older='2026-01-06';
 f.rows.splice(0,1,
  {order_id:61,table_id:9,table_number:4,status:'OPEN',ordered_at:`${now}T19:35:00`,total_amount:'172.50',order_employee_name:'Büşra Erdem'},
  {order_id:62,table_id:null,table_number:null,status:'BILLED',ordered_at:`${now}T19:10:00`,total_amount:'930.00',order_employee_name:'Selin Arıkan'},
  {order_id:63,table_id:9,table_number:4,status:'CANCELLED',ordered_at:`${yesterday}T14:05:00`,total_amount:'165.00',order_employee_name:'Yusuf Kılıç'},
  {order_id:64,table_id:9,table_number:7,status:'CLOSED',ordered_at:`${older}T13:00:00`,total_amount:'612.50',order_employee_name:'Büşra Erdem'});
 const view=await f.load();
 assert.equal(view.meta,'1 open · 1 awaiting payment');
 const groups=find(view.body,'tr').filter(n=>n.className==='group-row').map(n=>n.textContent);
 assert.equal(groups[0],`Today · ${dayMonth(now)}`);assert.equal(groups[1],`Yesterday · ${dayMonth(yesterday)}`);assert.equal(groups[2],`${weekday(older)}, ${now.slice(0,4)===older.slice(0,4)?dayMonth(older):dayMonthYear(older)}`);
 const tabs=find(view.body,'div').find(n=>n.attrs.role==='group');
 assert.deepEqual(find(tabs,'button').map(b=>b.textContent),['All4','Open1','Awaiting payment1','Completed1','Cancelled1']);
 const cancelled=find(view.body,'td').find(n=>String(n.className).includes('is-cancelled'));assert.ok(cancelled.textContent.includes('165.00'));
 assert.ok(find(view.body,'td').some(n=>n.textContent==='Takeaway'));
 const search=find(view.body,'input').find(n=>n.attrs.type==='search');
 search.value='table 4';search.events.input({target:search});
 assert.deepEqual(find(view.body,'button').filter(n=>n.className==='row-link').map(n=>n.textContent),['#61','#63']);
 search.value='Selin';search.events.input({target:search});
 assert.deepEqual(find(view.body,'button').filter(n=>n.className==='row-link').map(n=>n.textContent),['#62']);
 search.value='';search.events.input({target:search});
 find(tabs,'button').find(b=>b.textContent.startsWith('Cancelled')).events.click();assert.equal(f.state.orderStatus,'CANCELLED');
},true));

test('date and filter buttons toggle their popovers; table and amount fields are ADMIN only',async()=>{
 for(const admin of [true,false])await fixture(async f=>{
  const view=await f.load(),forms=find(view.body,'form');
  assert.equal(forms.length,admin?2:1);assert.ok(forms.every(form=>form.hidden));
  const dateButton=find(view.body,'button').find(n=>n.textContent==='All dates');
  dateButton.events.click();assert.equal(forms[0].hidden,false);assert.equal(dateButton.attrs['aria-expanded'],'true');
  assert.deepEqual(find(forms[0],'input').map(n=>n.attrs.name),['start','end']);
  if(admin){
   const more=find(view.body,'button').find(n=>n.textContent==='Filter');more.events.click();
   assert.equal(forms[0].hidden,true);assert.equal(forms[1].hidden,false);
   assert.deepEqual(find(forms[1],'input').map(n=>n.attrs.name),['table','minimum','maximum']);
  }else assert.equal(find(view.body,'button').some(n=>n.textContent==='Filter'),false);
 },admin);
});

test('item summaries come from item_lines in the list without per-order requests',async()=>fixture(async f=>{
 f.rows[0].item_lines=[{item_name:'Adana Kebap',quantity:2},{item_name:'Lahmacun',quantity:2},{item_name:'Ayran',quantity:3},{item_name:'Fırın Sütlaç',quantity:2},{item_name:'Çay',quantity:1}];
 f.rows.push({...f.rows[0],order_id:51,item_lines:[]});
 const view=await f.load();await settle();
 assert.equal(f.requests.filter(r=>/^\/orders\/\d+$/.test(r.path)).length,0);
 const cells=find(view.body,'td').filter(n=>n.className==='items');
 assert.equal(cells[0].textContent,'','#51 (newest first) has no lines');
 assert.equal(cells[1].textContent,'Adana Kebap ×2, Lahmacun ×2, Ayran ×3 +2');
}));

test('small-screen list repeats each order as one tappable three-line row with day groups',async()=>fixture(async f=>{
 f.rows[0].item_lines=[{item_name:'Adana Kebap',quantity:2}];f.rows[0].order_employee_name='Selin Arıkan';
 const view=await f.load(),list=find(view.body,'ul').find(n=>n.className==='order-list');
 const groups=find(list,'li').filter(n=>n.className==='order-list-group');assert.equal(groups.length,1);
 const item=find(list,'button').find(n=>n.className==='order-item');
 assert.ok(item.textContent.startsWith('#50 · Table 42'));assert.ok(item.textContent.includes('$70.00'));
 assert.ok(item.textContent.includes('Adana Kebap ×2'));assert.ok(item.textContent.includes('12:00'));assert.ok(item.textContent.includes('Selin Arıkan'));
 assert.ok(item.textContent.endsWith('Open'));
 await item.events.click();assert.equal(view.aside.hidden,false);assert.equal(f.state.order,50);
},true));

test('filter popover close button hides it and resets the toggle state',async()=>fixture(async f=>{
 const view=await f.load(),form=find(view.body,'form')[0],toggle=find(view.body,'button').find(n=>n.textContent==='All dates');
 toggle.events.click();assert.equal(form.hidden,false);
 find(form,'button').find(n=>n.attrs['aria-label']==='Close filter').events.click();
 assert.equal(form.hidden,true);assert.equal(toggle.attrs['aria-expanded'],'false');
},true));

test('new orders keep the create button and total in a separate fixed footer',async()=>fixture(async f=>{await f.create();assert.equal(f.dialog.saveLabel,'Create order');assert.equal(f.dialog.options.layout,'order');assert.ok(f.dialog.options.summary);assert.match(f.dialog.options.summary.textContent,/Total/);assert.match(f.dialog.options.bar.textContent,/0 items · .*0\.00 · View order/);}));
test('editing an order uses the same persistent footer without creating a new order',async()=>fixture(async f=>{await vm.runInContext('editOrder(50)',f.context);assert.equal(f.dialog.options.layout,'order');assert.equal(f.dialog.saveLabel,'Save changes');assert.ok(f.dialog.options.summary);}));

test('order window: categories in menu order, items by name, hidden items left out, search narrows the cards',async()=>fixture(async f=>{
 f.menu.push({menu_item_id:3,item_name:'Ayran',category:'Drink',current_price:'5.00',is_available:1},{menu_item_id:4,item_name:'Hidden soup',category:'Main',current_price:'9.00',is_available:0});
 await f.create();const main=f.dialog.content.children[0];
 const cardNames=()=>find(main,'article').map(a=>find(a,'strong')[0].textContent);
 assert.deepEqual(cardNames(),['Pilav','Ayran','Çorba']);
 assert.equal(cardNames().includes('Hidden soup'),false);
 const search=find(main,'input').find(n=>n.attrs.type==='search');search.events.input({target:{value:'ayr'}});
 assert.deepEqual(cardNames(),['Ayran']);
 search.events.input({target:{value:'zzz'}});assert.ok(main.textContent.includes('No items match this search'));
}));
test('order summary lists chosen lines with −/+ and the mobile bar reads "N items · total · View order"',async()=>fixture(async f=>{
 await f.create();const main=f.dialog.content.children[0],summary=f.dialog.options.summary,bar=f.dialog.options.bar;
 const plus=find(main,'button').find(n=>n.attrs['aria-label']==='Increase Pilav quantity');plus.events.click();plus.events.click();
 assert.ok(summary.textContent.includes('Pilav'));assert.match(bar.textContent,/^2 items · .*50\.00 · View order$/);
 find(summary,'button').find(n=>n.attrs['aria-label']==='Decrease Pilav quantity').events.click();
 assert.match(bar.textContent,/^1 item · .*25\.00 · View order$/);
 assert.equal(find(main,'input').find(n=>n.attrs['aria-label']==='Pilav quantity').value,'1');
 await f.dialog.onSave({table_id:9});
 assert.deepEqual(structuredClone(f.requests.find(r=>r.path==='/orders').options.body.items),[{menu_item_id:2,quantity:1}]);
}));
