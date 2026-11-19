// Production renderer with offline DOM/API doubles; no real payment writes.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {el,button,field,values,panel,empty,table,money,cents,timeLabel} from '../../backend/app/static/js/core.js';
import {paymentGroups,selectedPayment,paymentGroupKey,paymentGroupLabel,acceptsPayment,paymentTableHint} from '../../backend/app/static/js/payment-management.js';
const source=fs.readFileSync(new URL('../../backend/app/static/js/dashboard.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('async function paymentHistoryTable('),source.indexOf('async function reportsPage('));
class NodeDouble{
 constructor(tag,text=''){Object.assign(this,{tag,text,children:[],attrs:{},events:{},value:''});}
 append(...nodes){this.children.push(...nodes);}
 setAttribute(key,value){this.attrs[key]=value;}
 addEventListener(key,value){this.events[key]=value;}
 reportValidity(){return true;}
 click(){return this.events.click?.();}
 get textContent(){return this.text+this.children.map(n=>n.textContent).join('');}
 set textContent(text){this.text=text;this.children=[];}
}
const find=(node,tag)=>[...(node.tag===tag?[node]:[]),...node.children.flatMap(n=>find(n,tag))];
async function fixture(run){
 const saved={document:globalThis.document,Node:globalThis.Node};globalThis.Node=NodeDouble;
 globalThis.document={createElement:t=>new NodeDouble(t),createElementNS:(_,t)=>new NodeDouble(t),createTextNode:t=>new NodeDouble('#text',String(t))};
 const orders=[{order_id:50,table_id:9,table_number:42,status:'BILLED',total_amount:'100.00',paid_amount:'30.00',balance_due:'70.00',ordered_at:'2026-10-18T12:00:00'}];
 const state={},calls=[],notices=[];let renders=0,posts=0;
 const context={admin:false,state,employeeId:7,el,button,field,values,panel,empty,table,money,cents,timeLabel,paymentGroups,selectedPayment,paymentGroupKey,paymentGroupLabel,acceptsPayment,paymentTableHint,
  createPaymentHistory:async()=>{calls.push({path:'/reports/payments'});return el('section',{},'Payment history');},
  Map,Number,String,Promise,crypto:{randomUUID:()=>`synthetic-${++posts}`},label:(text,value)=>el('div',{},text,value),go:()=>el('a',{},'Orders'),
  text:(name,label,max)=>({name,label,max,required:true}),toast:(...args)=>notices.push(args),render:async()=>{renders++;},
  name:e=>`${e.first_name} ${e.last_name}`,job:{WAITER:'Waiter'},select:(name,label,rows,key,display)=>({name,label,options:rows.map(row=>[row[key],display(row)]),numeric:true}),
  all:async path=>{calls.push({path});if(path==='/orders')return structuredClone(orders);if(path==='/payments'||path.startsWith('/payments?'))return [];throw Error('Unexpected list '+path);},
  request:async(path,options)=>{calls.push({path,options});if(path==='/employee-options')return [{employee_id:7,first_name:'Synthetic',last_name:'Staff',role:'WAITER'}];if(options?.method==='POST')return {payment_id:1};if(path.startsWith('/orders/')){const row=orders.find(o=>o.order_id===Number(path.split('/').at(-1)));return {...row,items:[{item_name:'Synthetic meal',quantity:2,unit_price:'50.00',line_total:'100.00'}]};}throw Error('Unexpected request '+path);}
 };
 vm.createContext(context);vm.runInContext(code,context);
 try{await run({context,state,orders,calls,notices,get renders(){return renders;},load:()=>vm.runInContext('paymentsPage()',context)});}finally{Object.assign(globalThis,saved);}
}
test('STAFF first selection is a table, and choosing a single bill shows its balance/items',async()=>fixture(async f=>{
 let view=await f.load();assert.ok(view.body.textContent.includes('Select table'));
 assert.equal(f.calls.some(c=>c.path==='/orders/50'),false);
 const picker=find(view.body,'select').find(n=>n.attrs.name==='payment_table');
 assert.deepEqual(find(picker,'option').map(n=>n.textContent),['Select a table','Table 42']);
 picker.events.change({target:{value:'table:9'}});view=await f.load();
 assert.equal(f.state.paymentOrder,50);assert.ok(view.body.textContent.includes('Synthetic meal'));
 assert.ok(view.body.textContent.includes('70.00'));assert.ok(view.body.textContent.includes('30.00'));
 assert.equal(find(view.body,'select').some(n=>n.attrs.name==='employee_id'),false);
 assert.equal(find(view.body,'select').some(n=>n.attrs.name==='payment_order'),false);
}));
test('multiple bills require a secondary account selection; package orders stay separate',async()=>fixture(async f=>{
 f.orders.push({...f.orders[0],order_id:51},{...f.orders[0],order_id:52,table_id:null,table_number:null});
 f.state.paymentGroup='table:9';let view=await f.load();assert.equal(f.state.paymentOrder,null);
 const picker=find(view.body,'select').find(n=>n.attrs.name==='payment_order');picker.events.change({target:{value:'51'}});
 view=await f.load();assert.ok(f.calls.some(c=>c.path==='/orders/51'));assert.equal(f.state.paymentOrder,51);
 f.state.paymentGroup='takeaway';f.state.paymentOrder=null;view=await f.load();assert.equal(f.state.paymentOrder,52);assert.ok(view.body.textContent.includes('Takeaway'));
}));
test('payment posts correct order without employee override, prevents double submit and refreshes',async()=>fixture(async f=>{
 f.state.paymentGroup='table:9';const view=await f.load(),form=find(view.body,'form')[0];
 const amount=find(form,'input').find(n=>n.attrs.name==='amount');amount.value='20.00';
 const method=find(form,'select').find(n=>n.attrs.name==='method');method.value='CASH';
 let release;f.context.request=async(path,options)=>{f.calls.push({path,options});return new Promise(r=>{release=r;});};
 const event={preventDefault(){}};const pending=form.events.submit(event);await form.events.submit(event);
 const requests=f.calls.filter(c=>c.options?.method==='POST');assert.equal(requests.length,1);
 assert.equal(requests[0].options.body.order_id,50);assert.equal(requests[0].options.body.employee_id,undefined);
 assert.equal(requests[0].options.body.expected_table_id,9);
 release({payment_id:1});await pending;assert.equal(f.state.paymentAttempt,null);assert.equal(f.state.paymentHistoryOrder,50);assert.ok(f.renders>0);
}));
test('overpayment never posts and closed/cancelled/full bills cannot be selected',async()=>fixture(async f=>{
 f.orders.push({...f.orders[0],order_id:51,status:'CANCELLED'},{...f.orders[0],order_id:52,status:'CLOSED',balance_due:'0'});
 f.state.paymentGroup='table:9';const view=await f.load(),form=find(view.body,'form')[0];
 find(form,'input').find(n=>n.attrs.name==='amount').value='70.01';await form.events.submit({preventDefault(){}});
 assert.ok(form.textContent.includes('not exceed the remaining balance'));assert.equal(f.calls.some(c=>c.options?.method==='POST'),false);
 assert.equal(find(view.body,'select').some(n=>n.attrs.name==='payment_order'),false);
}));
test('ambiguous payment retries preserve original reference and payload',async()=>fixture(async f=>{
 f.state.paymentGroup='table:9';const view=await f.load(),form=find(view.body,'form')[0];
 find(form,'select').find(n=>n.attrs.name==='method').value='CARD';
 let attempts=0;f.context.request=async(path,options)=>{f.calls.push({path,options:structuredClone(options)});if(++attempts===1)throw Error('Response lost');return {};};
 await form.events.submit({preventDefault(){}});assert.ok(f.state.paymentAttempt);
 await form.events.submit({preventDefault(){}});
 const requests=f.calls.filter(c=>c.options?.method==='POST');assert.deepEqual(requests[0].options.body,requests[1].options.body);assert.equal(f.state.paymentAttempt,null);
}));
test('after partial payment balance refreshes; after full payment only read-only history remains',async()=>fixture(async f=>{
 f.state.paymentGroup='table:9';f.state.paymentOrder=50;
 Object.assign(f.orders[0],{paid_amount:'50.00',balance_due:'50.00'});
 let view=await f.load();assert.equal(find(view.body,'input').find(n=>n.attrs.name==='amount').value,'50.00');
 Object.assign(f.orders[0],{paid_amount:'100.00',balance_due:'0',status:'CLOSED'});
 view=await f.load();assert.equal(find(view.body,'form').length,0);assert.equal(f.state.paymentOrder,null);
 const history=find(view.body,'select').find(n=>n.attrs.name==='payment_history_order');assert.ok(find(history,'option').some(n=>n.textContent.includes('#50')));
}));

test('ADMIN keeps employee selection and global history',async()=>fixture(async f=>{
 f.context.admin=true;f.state.paymentGroup='table:9';const view=await f.load();
 assert.ok(find(view.body,'select').some(n=>n.attrs.name==='employee_id'));
 assert.ok(f.calls.some(c=>c.path==='/reports/payments'));
}));

test('fresh detail recheck prevents paying a bill closed after list loading',async()=>fixture(async f=>{
 f.state.paymentGroup='table:9';f.context.request=async()=>({...f.orders[0],status:'CLOSED',balance_due:'0',items:[]});
 const view=await f.load();assert.equal(find(view.body,'form').length,0);assert.ok(view.body.textContent.includes('no longer accepts payments'));
}));

test('pending reference survives SPA rerender and blocks new selection',async()=>fixture(async f=>{
 f.state.paymentAttempt={order_id:50,amount:'20.00',method:'CASH',payment_reference:'synthetic-existing'};
 const view=await f.load();assert.equal(find(view.body,'select').length,0);
 await find(view.body,'button').find(n=>n.textContent==='Verify the same payment').click();
 const posted=f.calls.find(c=>c.options?.method==='POST');assert.equal(posted.options.body.payment_reference,'synthetic-existing');
 assert.equal(posted.options.body.amount,'20.00');
}));

test('table route hint preselects a single bill without posting a payment',async()=>fixture(async f=>{
 f.context.location={search:'?table_id=9'};const view=await f.load();
 assert.equal(f.state.paymentGroup,'table:9');assert.equal(f.state.paymentOrder,50);
 assert.equal(find(view.body,'select').find(n=>n.attrs.name==='payment_table').value,'table:9');
 assert.ok(!f.calls.some(c=>c.options?.method==='POST'));
}));

test('OPEN-only table stays preselected with an explanation and no payment form',async()=>fixture(async f=>{
 f.orders[0].status='OPEN';f.state.paymentGroup='table:9';f.state.paymentTableContext={table_id:9,table_number:42};
 const view=await f.load();assert.equal(find(view.body,'form').length,0);
 assert.equal(find(view.body,'select').find(n=>n.attrs.name==='payment_table').value,'table:9');
 assert.ok(view.body.textContent.includes('Table 42 (no payable bill)'));
 assert.ok(view.body.textContent.includes('Prepare the bill on the Orders screen first'));
}));
