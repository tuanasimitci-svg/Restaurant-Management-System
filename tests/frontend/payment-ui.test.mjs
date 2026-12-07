import {itemName} from '../../backend/app/static/js/i18n.js';
import {payableLines,clampSelection,selectionDollars,selectionItems,allRemaining,paidNote} from '../../backend/app/static/js/item-payments.js';
import {searchText} from '../../backend/app/static/js/menu-management.js';
import {setExchangeRate,exchangeRate,currencySymbol,displayAmountInput,paymentDollars} from '../../backend/app/static/js/core.js';
import {translatedMap,translatedLabels} from '../../backend/app/static/js/i18n.js';
import {categoryLabel,menuMedia} from '../../backend/app/static/js/menu-management.js';
import {t as trText,language,locale,setLanguage} from '../../backend/app/static/js/i18n.js';
// Production renderer with offline DOM/API doubles; no real payment writes.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {el,button,buttonClass,field,values,empty,money,cents,timeLabel,clock,icon,dayShort,segmented,dotStatus,panelRow,listView,toggleClass} from '../../backend/app/static/js/core.js';
import {paymentGroups,selectedPayment,paymentGroupKey,paymentGroupLabel,acceptsPayment,paymentTableHint} from '../../backend/app/static/js/payment-management.js';
import {lineAmount} from '../../backend/app/static/js/order-management.js';
const source=fs.readFileSync(new URL('../../backend/app/static/js/dashboard.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('async function paymentHistoryTable('),source.indexOf('async function reportsPage('));
class NodeDouble{
 constructor(tag,text=''){Object.assign(this,{tag,text,children:[],attrs:{},events:{},value:''});}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=[...nodes];this.text='';}
 setAttribute(key,value){this.attrs[key]=value;}
 getAttribute(key){return this.attrs[key];}
 addEventListener(key,value){this.events[key]=value;}
 reportValidity(){return true;}
 click(){return this.events.click?.({});}
 get textContent(){return this.text+this.children.map(n=>n.textContent).join('');}
 set textContent(text){this.text=text;this.children=[];}
}
const find=(node,tag)=>[...(node.tag===tag?[node]:[]),...node.children.flatMap(n=>find(n,tag))];
const bills=view=>find(view.body,'button').filter(b=>String(b.className).split(' ').includes('bill'));
const methodButton=(form,label)=>find(form,'button').find(b=>b.textContent===label);
async function fixture(run){
 const saved={document:globalThis.document,Node:globalThis.Node};globalThis.Node=NodeDouble;
 globalThis.document={createElement:t=>new NodeDouble(t),createElementNS:(_,t)=>new NodeDouble(t),createTextNode:t=>new NodeDouble('#text',String(t))};
 const orders=[{order_id:50,table_id:9,table_number:42,status:'BILLED',total_amount:'100.00',paid_amount:'30.00',balance_due:'70.00',ordered_at:'2026-10-18T12:00:00'}];
 const payments={50:[{payment_id:5,order_id:50,amount:'30.00',method:'CARD',paid_at:'2026-10-18T12:30:00',payment_reference:'PAY-50-01'}]};
 const report=[];
 const state={},calls=[],notices=[];let renders=0,posts=0;
 const context={translatedMap,translatedLabels,payableLines,clampSelection,selectionDollars,selectionItems,allRemaining,paidNote,itemName,searchText,setExchangeRate,exchangeRate,currencySymbol,displayAmountInput,paymentDollars,categoryLabel,menuMedia,trText,language,locale,admin:false,state,employeeId:7,el,button,buttonClass,field,values,empty,money,cents,timeLabel,clock,icon,dayShort,segmented,dotStatus,panelRow,listView,toggleClass,lineAmount,
  paymentGroups,selectedPayment,paymentGroupKey,paymentGroupLabel,acceptsPayment,paymentTableHint,URLSearchParams,
  Map,Number,String,Promise,crypto:{randomUUID:()=>`synthetic-${++posts}`},
  text:(name,label,max)=>({name,label,max,required:true}),toast:(...args)=>notices.push(args),render:async()=>{renders++;},
  name:e=>`${e.first_name} ${e.last_name}`,job:{WAITER:'Waiter'},select:(name,label,rows,key,display)=>({name,label,options:rows.map(row=>[row[key],display(row)]),numeric:true}),
  all:async path=>{calls.push({path});if(path==='/orders')return structuredClone(orders);
   if(path.startsWith('/payments?order_id='))return structuredClone(payments[Number(path.split('=').at(-1))]||[]);
   if(path.startsWith('/reports/payments'))return structuredClone(report);throw Error('Unexpected list '+path);},
  request:async(path,options)=>{calls.push({path,options});if(path==='/employee-options')return [{employee_id:7,first_name:'Synthetic',last_name:'Staff',role:'WAITER'}];
   if(path.endsWith('/attribution'))return {first_name:'Synthetic',last_name:'Cashier'};
   if(options?.method==='POST')return {payment_id:1};
   if(path.startsWith('/orders/')){const row=orders.find(o=>o.order_id===Number(path.split('/').at(-1)));return {...row,items:[{item_name:'Synthetic meal',quantity:2,unit_price:'50.00',line_total:'100.00'}]};}
   throw Error('Unexpected request '+path);}
 };
 vm.createContext(context);vm.runInContext(code,context);
 try{await run({context,state,orders,payments,report,calls,notices,get renders(){return renders;},load:()=>vm.runInContext('paymentsPage()',context)});}finally{Object.assign(globalThis,saved);}
}
test('bills awaiting payment are listed as buttons and the first one opens with its balance and items',async()=>fixture(async f=>{
 const view=await f.load();
 assert.ok(view.body.textContent.includes('Bills awaiting payment · 1'));
 const [bill]=bills(view);assert.equal(bill.attrs['aria-pressed'],'true');
 assert.ok(bill.textContent.includes('Table 42'));assert.ok(bill.textContent.includes('$70.00'));assert.ok(bill.textContent.includes('$30.00 paid of $100.00'));
 assert.equal(f.state.paymentOrder,50);assert.ok(view.body.textContent.includes('Synthetic meal'));
 assert.ok(view.body.textContent.includes('Paid · Card, 12:30, Synthetic Cashier'));assert.ok(view.body.textContent.includes('−$30.00'));
 assert.equal(find(view.body,'select').some(n=>n.attrs.name==='employee_id'),false);
 assert.ok(view.body.textContent.includes('Synthetic Staff · Waiter'));
}));
test('every payable bill is its own button; choosing one selects it and takeaway stays separate',async()=>fixture(async f=>{
 f.orders.push({...f.orders[0],order_id:51,paid_amount:'0.00',balance_due:'100.00'},{...f.orders[0],order_id:52,table_id:null,table_number:null});
 let view=await f.load();const labels=bills(view).map(b=>b.textContent);
 assert.equal(labels.length,3);assert.ok(labels[1].includes('Nothing paid yet'));assert.ok(labels[2].startsWith('Takeaway'));
 bills(view)[1].click();assert.equal(f.state.paymentOrder,51);view=await f.load();assert.ok(f.calls.some(c=>c.path==='/orders/51'));
 bills(view)[2].click();view=await f.load();assert.equal(f.state.paymentOrder,52);assert.ok(view.body.textContent.includes('Takeaway · Order #52'));
}));
test('payment posts correct order and method without employee override, prevents double submit and refreshes',async()=>fixture(async f=>{
 const view=await f.load(),form=find(view.body,'form').find(n=>n.attrs['aria-label']==='Record payment');
 find(form,'button').find(b=>b.textContent==='Custom amount').click();const amount=find(form,'input').find(n=>n.attrs.name==='amount');amount.value='20.00';amount.events.input();
 assert.equal(find(form,'button').find(b=>b.attrs.type==='submit').textContent,'Record $20.00 payment');
 methodButton(form,'Card').click();
 const fresh=find(form,'form').length?form:find(view.body,'form').find(n=>n.attrs['aria-label']==='Record payment');
 let release;f.context.request=async(path,options)=>{f.calls.push({path,options});return new Promise(r=>{release=r;});};
 const event={preventDefault(){}};const pending=fresh.events.submit(event);await fresh.events.submit(event);
 const requests=f.calls.filter(c=>c.options?.method==='POST');assert.equal(requests.length,1);
 assert.equal(requests[0].options.body.order_id,50);assert.equal(requests[0].options.body.employee_id,undefined);
 assert.equal(requests[0].options.body.expected_table_id,9);assert.equal(requests[0].options.body.method,'CARD');assert.equal(requests[0].options.body.amount,'20.00');
 release({payment_id:1});await pending;assert.equal(f.state.paymentAttempt,null);assert.equal(f.state.paymentHistoryOrder,50);assert.ok(f.renders>0);
}));
test('overpayment never posts and closed/cancelled/full bills are not listed',async()=>fixture(async f=>{
 f.orders.push({...f.orders[0],order_id:51,status:'CANCELLED'},{...f.orders[0],order_id:52,status:'CLOSED',balance_due:'0'},{...f.orders[0],order_id:53,status:'OPEN'});
 const view=await f.load(),form=find(view.body,'form').find(n=>n.attrs['aria-label']==='Record payment');
 assert.equal(bills(view).length,1);
 find(form,'button').find(b=>b.textContent==='Custom amount').click();find(form,'input').find(n=>n.attrs.name==='amount').value='70.01';await form.events.submit({preventDefault(){}});
 assert.ok(form.textContent.includes('not exceed the remaining balance'));assert.equal(f.calls.some(c=>c.options?.method==='POST'),false);
}));
test('ambiguous payment retries preserve original reference and payload',async()=>fixture(async f=>{
 const view=await f.load(),form=find(view.body,'form').find(n=>n.attrs['aria-label']==='Record payment');
 let attempts=0;f.context.request=async(path,options)=>{f.calls.push({path,options:structuredClone(options)});if(++attempts===1)throw Error('Response lost');return {};};
 await form.events.submit({preventDefault(){}});assert.ok(f.state.paymentAttempt);
 await form.events.submit({preventDefault(){}});
 const requests=f.calls.filter(c=>c.options?.method==='POST');assert.deepEqual(requests[0].options.body,requests[1].options.body);assert.equal(f.state.paymentAttempt,null);
}));
test('after partial payment balance refreshes; after full payment the bill leaves the list and history keeps it',async()=>fixture(async f=>{
 Object.assign(f.orders[0],{paid_amount:'50.00',balance_due:'50.00'});
 let view=await f.load();assert.equal(find(view.body,'input').find(n=>n.attrs.name==='amount').value,'50.00');
 Object.assign(f.orders[0],{paid_amount:'100.00',balance_due:'0',status:'CLOSED'});
 view=await f.load();assert.equal(find(view.body,'form').filter(n=>n.attrs['aria-label']==='Record payment').length,0);assert.equal(f.state.paymentOrder,null);
 assert.ok(view.body.textContent.includes('No bills awaiting payment'));
 assert.ok(view.body.textContent.includes('Table 42 · #50'));assert.ok(view.body.textContent.includes('PAY-50-01'));
}));
test('ADMIN keeps employee selection and loads the global history',async()=>fixture(async f=>{
 f.context.admin=true;const view=await f.load();
 assert.ok(find(view.body,'select').some(n=>n.attrs.name==='employee_id'));
 assert.ok(f.calls.some(c=>c.path==='/reports/payments'));
}));
test('fresh detail recheck prevents paying a bill closed after list loading',async()=>fixture(async f=>{
 f.context.request=async path=>path.endsWith('/attribution')?{}:path==='/employee-options'?[]:({...f.orders[0],status:'CLOSED',balance_due:'0',items:[]});
 const view=await f.load();assert.equal(find(view.body,'form').filter(n=>n.attrs['aria-label']==='Record payment').length,0);assert.ok(view.body.textContent.includes('no longer accepts payments'));
}));
test('pending reference survives SPA rerender and blocks new selection',async()=>fixture(async f=>{
 f.state.paymentAttempt={order_id:50,amount:'20.00',method:'CASH',payment_reference:'synthetic-existing'};
 const view=await f.load();assert.equal(bills(view).length,0);
 await find(view.body,'button').find(n=>n.textContent==='Verify the same payment').click();
 const posted=f.calls.find(c=>c.options?.method==='POST');assert.equal(posted.options.body.payment_reference,'synthetic-existing');
 assert.equal(posted.options.body.amount,'20.00');
}));
test('table route hint preselects a single bill without posting a payment',async()=>fixture(async f=>{
 f.orders.push({...f.orders[0],order_id:60,table_id:3,table_number:3});
 f.context.location={search:'?table_id=9'};const view=await f.load();
 assert.equal(f.state.paymentGroup,'table:9');assert.equal(f.state.paymentOrder,50);
 assert.equal(bills(view).find(b=>b.attrs['aria-pressed']==='true').textContent.includes('#50'),true);
 assert.ok(!f.calls.some(c=>c.options?.method==='POST'));
}));
test('OPEN-only table stays selected with an explanation and no payment form',async()=>fixture(async f=>{
 f.orders[0].status='OPEN';f.state.paymentGroup='table:9';f.state.paymentTableContext={table_id:9,table_number:42};
 const view=await f.load();assert.equal(find(view.body,'form').filter(n=>n.attrs['aria-label']==='Record payment').length,0);
 assert.ok(view.body.textContent.includes('Table 42 has no bill awaiting payment'));
 assert.ok(view.body.textContent.includes('Prepare the bill on the Orders screen first'));
}));
test('submit label follows the amount and falls back for invalid input',async()=>fixture(async f=>{
 const view=await f.load(),form=find(view.body,'form').find(n=>n.attrs['aria-label']==='Record payment');
 const amount=find(form,'input').find(n=>n.attrs.name==='amount'),submit=find(form,'button').find(b=>b.attrs.type==='submit');
 assert.equal(submit.textContent,'Record $70.00 payment');assert.equal(amount.readOnly,true);
 find(form,'button').find(b=>b.textContent==='Custom amount').click();assert.equal(amount.readOnly,false);
 amount.value='12,5';amount.events.input();assert.equal(submit.textContent,'Record $12.50 payment');
 amount.value='1234,5';amount.events.input();assert.equal(submit.textContent,'Record payment');
 amount.value='abc';amount.events.input();assert.equal(submit.textContent,'Record payment');
}));
test('Turkish: full bill sends the remaining dollars exactly; a custom amount is typed in lira and sent in dollars',async()=>fixture(async f=>{
 setLanguage('tr');setExchangeRate('51');
 try{
  let view=await f.load(),form=find(view.body,'form').find(n=>n.attrs['aria-label']==='Ödemeyi kaydet');
  const submit=()=>find(form,'button').find(b=>b.attrs.type==='submit');
  assert.equal(find(form,'input').find(n=>n.attrs.name==='amount').value,'3570,00');
  assert.equal(submit().textContent,'₺3.570,00 ödemeyi kaydet');
  await form.events.submit({preventDefault(){}});
  let post=f.calls.filter(c=>c.options?.method==='POST').at(-1);assert.equal(post.options.body.amount,'70.00');
  f.calls.length=0;f.state.paymentAttempt=null;
  view=await f.load();form=find(view.body,'form').find(n=>n.attrs['aria-label']==='Ödemeyi kaydet');
  find(form,'button').find(b=>b.textContent==='Özel tutar').click();
  const amount=find(form,'input').find(n=>n.attrs.name==='amount');amount.value='1.020';amount.events.input();
  assert.equal(submit().textContent,'₺1.020,00 ödemeyi kaydet');
  await form.events.submit({preventDefault(){}});
  post=f.calls.filter(c=>c.options?.method==='POST').at(-1);assert.equal(post.options.body.amount,'20.00');
 }finally{setLanguage('en');}
}));
// Item-based payments: Lahmacun fully paid by card (Büşra), soup unpaid, 1 of 4 teas paid in cash (Yusuf).
const ITEM_LINES=[
 {line_number:1,item_name:'Lahmacun',item_name_tr:'Lahmacun',quantity:2,unit_price:'15.00',line_total:'30.00',paid_quantity:2,remaining_quantity:0,payments:[{method:'CARD',employee_first_name:'Büşra',quantity:2}]},
 {line_number:2,item_name:'Lentil Soup',item_name_tr:'Mercimek Çorbası',quantity:3,unit_price:'9.50',line_total:'28.50',paid_quantity:0,remaining_quantity:3,payments:[]},
 {line_number:3,item_name:'Turkish Tea',item_name_tr:'Çay',quantity:4,unit_price:'4.00',line_total:'16.00',paid_quantity:1,remaining_quantity:3,payments:[{method:'CASH',employee_first_name:'Yusuf',quantity:1}]}];
function itemBill(f,{paid='34.00',balance='40.50'}={}){
 Object.assign(f.orders[0],{total_amount:'74.50',paid_amount:paid,balance_due:balance});
 const base=f.context.request;
 f.context.request=async(path,options)=>{if(path==='/orders/50'){f.calls.push({path});return {...f.orders[0],items:structuredClone(ITEM_LINES),payments:[]};}return base(path,options);};
}
const payForm=(view,label='Record payment')=>find(view.body,'form').find(n=>n.attrs['aria-label']===label);
const byLabel=(node,test)=>find(node,'button').find(b=>test(b.attrs['aria-label']||''));
const lineRow=(view,text)=>find(view.body,'li').find(li=>li.textContent.includes(text));
test('By items: paid lines are muted with who paid; steppers stop at the remaining quantity; the exact dollars and lines are sent',async()=>fixture(async f=>{
 itemBill(f);const view=await f.load(),form=payForm(view);
 assert.deepEqual(find(form,'button').filter(b=>b.attrs['aria-pressed']!==undefined).map(b=>b.textContent).slice(0,3),['Full bill','By items','Custom amount']);
 const paidRow=lineRow(view,'Lahmacun');assert.equal(paidRow.className,'is-paid');assert.ok(paidRow.textContent.includes('Paid · Card · Büşra'));
 assert.ok(lineRow(view,'Turkish Tea').textContent.includes('1 of 4 paid · Cash · Yusuf'));
 find(form,'button').find(b=>b.textContent==='By items').click();
 assert.equal(byLabel(view.body,l=>l==='Increase Lahmacun quantity'),undefined,'a fully paid line has no stepper');
 assert.ok(lineRow(view,'Lentil Soup').textContent.includes('3 left · $9.50 each'));
 const submit=()=>find(form,'button').find(b=>b.attrs.type==='submit');
 assert.equal(submit().textContent,'Record payment');assert.ok(form.textContent.includes('Select the items to pay.'));
 for(let i=0;i<2;i++)byLabel(view.body,l=>l==='Increase Lentil Soup quantity').click();
 for(let i=0;i<5;i++){const plus=byLabel(view.body,l=>l==='Increase Turkish Tea quantity');if(!plus.disabled)plus.click();}
 assert.ok(byLabel(view.body,l=>l==='Increase Turkish Tea quantity').disabled,'stops at 3 left');
 byLabel(view.body,l=>l==='Decrease Turkish Tea quantity').click();byLabel(view.body,l=>l==='Decrease Turkish Tea quantity').click();
 assert.equal(find(form,'input').find(n=>n.attrs.name==='amount').value,'23.00');
 assert.equal(submit().textContent,'Record $23.00 payment');
 assert.equal(lineRow(view,'Lentil Soup').className,'is-picking is-selected');
 await form.events.submit({preventDefault(){}});
 const post=f.calls.filter(c=>c.options?.method==='POST').at(-1).options.body;
 assert.equal(post.amount,'23.00');assert.deepEqual(post.items,[{line_number:2,quantity:2},{line_number:3,quantity:1}]);assert.equal(post.order_id,50);
}));
test('By items after an amount payment: items that cost more than the balance are refused with a hint, nothing is posted',async()=>fixture(async f=>{
 itemBill(f,{paid:'54.50',balance:'20.00'});const view=await f.load(),form=payForm(view);
 find(form,'button').find(b=>b.textContent==='By items').click();
 find(form,'button').find(b=>b.textContent==='Select everything left').click();
 assert.ok(form.textContent.includes('Pay the rest with Custom amount'));
 assert.equal(find(form,'button').find(b=>b.attrs.type==='submit').textContent,'Record payment');
 await form.events.submit({preventDefault(){}});assert.equal(f.calls.some(c=>c.options?.method==='POST'),false);
 find(form,'button').find(b=>b.textContent==='Clear selection').click();
 byLabel(view.body,l=>l==='Increase Lentil Soup quantity').click();
 assert.equal(find(form,'button').find(b=>b.attrs.type==='submit').textContent,'Record $9.50 payment');
}));
test('Turkish By items shows lira and Turkish names, and sends the exact dollar price of the lines',async()=>fixture(async f=>{
 setLanguage('tr');setExchangeRate('51');
 try{
  itemBill(f);const view=await f.load(),form=payForm(view,'Ödemeyi kaydet');
  assert.ok(lineRow(view,'Lahmacun').textContent.includes('Ödendi · Kart · Büşra'));
  find(form,'button').find(b=>b.textContent==='Ürüne göre').click();
  assert.ok(lineRow(view,'Mercimek Çorbası').textContent.includes('3 kaldı · tanesi ₺484,50'));
  byLabel(view.body,l=>l==='Mercimek Çorbası adedini artır').click();
  assert.equal(find(form,'button').find(b=>b.attrs.type==='submit').textContent,'₺484,50 ödemeyi kaydet');
  assert.equal(find(form,'input').find(n=>n.attrs.name==='amount').value,'484,50');
  await form.events.submit({preventDefault(){}});
  const post=f.calls.filter(c=>c.options?.method==='POST').at(-1).options.body;
  assert.equal(post.amount,'9.50');assert.deepEqual(post.items,[{line_number:2,quantity:1}]);
 }finally{setLanguage('en');}
}));
test('opening from the table panel selects By items; a bill with every line paid by item offers no By items',async()=>fixture(async f=>{
 itemBill(f);f.state.paymentMode='items';let view=await f.load();
 assert.equal(find(payForm(view),'button').find(b=>b.textContent==='By items').attrs['aria-pressed'],'true');
 assert.equal(f.state.paymentMode,null);
 view=await f.load();assert.equal(find(payForm(view),'button').find(b=>b.textContent==='Full bill').attrs['aria-pressed'],'true');
 ITEM_LINES.forEach(l=>{l._remaining=l.remaining_quantity;l.remaining_quantity=0;});
 try{view=await f.load();assert.equal(find(payForm(view),'button').some(b=>b.textContent==='By items'),false);}
 finally{ITEM_LINES.forEach(l=>{l.remaining_quantity=l._remaining;delete l._remaining;});}
}));
test('history search narrows rows and pages 20 at a time with a range label',async()=>fixture(async f=>{
 f.context.admin=true;
 for(let i=0;i<45;i++)f.report.push({payment_id:100+i,order_id:2000+i,table_number:i%5?i:null,amount:'10.00',method:i%2?'CARD':'CASH',paid_at:`2026-10-18T12:${String(i).padStart(2,'0')}:00`,payment_reference:`PAY-${2000+i}-01`,order_status:'CLOSED',first_name:'Synthetic',last_name:'Cashier'});
 const view=await f.load(),history=find(view.body,'section').find(n=>n.attrs['aria-label']==='Payment history');
 assert.ok(history.textContent.includes('1–20 of 45'));
 const next=find(history,'button').find(b=>b.textContent==='Next');next.click();assert.ok(history.textContent.includes('21–40 of 45'));
 const search=find(history,'input').find(n=>n.attrs.type==='search');search.events.input({target:{value:'PAY-2007'}});
 assert.equal(f.state.paymentSearch,'PAY-2007');assert.ok(history.textContent.includes('1 payment'));assert.ok(history.textContent.includes('Table 7 · #2007'));
 search.events.input({target:{value:'Takeaway'}});assert.ok(history.textContent.includes('9 payments'));
}));
test('in Turkish the history rows and page range are Turkish too',async()=>fixture(async f=>{
 f.context.admin=true;setLanguage('tr');
 try{
  for(let i=0;i<25;i++)f.report.push({payment_id:300+i,order_id:3000+i,table_number:i%5?i:null,amount:'10.00',method:'CASH',paid_at:`2026-10-18T12:${String(i).padStart(2,'0')}:00`,payment_reference:`PAY-${3000+i}-01`,order_status:'CLOSED',first_name:'Ada',last_name:'Kaya'});
  const view=await f.load(),text=view.body.textContent;
  assert.ok(text.includes('1–20 / 25'));assert.ok(text.includes('Masa 7 · #3007'));assert.ok(text.includes('Paket sipariş · #3000'));
  assert.equal(/\bTable \d|Takeaway| of \d/.test(text),false);
 }finally{setLanguage('en');}
}));
test('history date range is sent to the report and invalid ranges are refused',async()=>fixture(async f=>{
 f.context.admin=true;f.state.paymentFilters={start_date:'2026-10-01',end_date:'2026-10-18'};
 let view=await f.load();assert.ok(f.calls.some(c=>c.path==='/reports/payments?start_date=2026-10-01&end_date=2026-10-18'));
 assert.ok(find(view.body,'button').some(b=>b.textContent==='1 Oct – 18 Oct'));
 const form=find(view.body,'form').find(n=>n.attrs.id==='payment-date-filter');
 find(form,'input').find(n=>n.attrs.name==='start_date').value='2026-10-20';
 const renders=f.renders;form.events.submit({preventDefault(){}});assert.equal(f.renders,renders);assert.ok(form.textContent.includes('start cannot be after the end'));
}));
test('STAFF history is built from the paid orders without the manager report',async()=>fixture(async f=>{
 const view=await f.load();
 assert.equal(f.calls.some(c=>c.path.startsWith('/reports/')),false);
 assert.ok(f.calls.some(c=>c.path==='/payments?order_id=50'));
 const history=find(view.body,'section').find(n=>n.attrs['aria-label']==='Payment history');
 for(const part of ['Table 42 · #50','PAY-50-01','Card','Synthetic Cashier','$30.00','Awaiting payment'])assert.ok(history.textContent.includes(part),part);
}));
test('no payable bills shows a plain empty state',async()=>fixture(async f=>{
 f.orders[0].status='CLOSED';f.orders[0].balance_due='0';
 const view=await f.load();assert.ok(view.body.textContent.includes('No bills awaiting payment'));assert.equal(bills(view).length,0);
}));

test('the payment form uses a $ prefix and a dollar amount on the submit button',async()=>fixture(async f=>{
 const view=await f.load(),form=find(view.body,'form').find(n=>n.attrs['aria-label']==='Record payment');
 assert.ok(find(form,'span').find(n=>n.attrs['aria-hidden']==='true'&&n.textContent==='$'));
 assert.equal(find(form,'span').some(n=>n.textContent==='₺'),false);
 assert.equal(find(form,'button').find(b=>b.attrs.type==='submit').textContent,'Record $70.00 payment');
}));
