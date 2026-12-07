import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createDashboard,presetRange,groupedCategories,validateSnapshot,dashboardMoney} from '../../backend/app/static/js/admin-overview.js';
import {cents,today,addDays,nowStamp} from '../../backend/app/static/js/core.js';

class NodeDouble{
 constructor(tag,text=''){Object.assign(this,{tag,text,children:[],attrs:{},events:{},value:''});}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=[];this.append(...nodes);}
 setAttribute(key,value){this.attrs[key]=value;}
 addEventListener(key,value){this.events[key]=value;}
 reportValidity(){return true;}
 get textContent(){return this.text+this.children.map(n=>n.textContent).join('');}
 set textContent(text){this.text=text;this.children=[];}
}
const find=(n,tag)=>[...(n.tag===tag?[n]:[]),...n.children.flatMap(c=>find(c,tag))];
const snapshot=()=>({summary:{total_revenue:'150.00',collected_amount:'190.00',order_count:2,average_order_amount:'75.00'},categories:[{category:'Yemek',revenue:'100.00'},{category:'İçecek',revenue:'50.00'}],daily:[{sales_date:'2026-10-22',sales_amount:'150.00',order_count:2}],top_items:[{item_name:'Historical meal',quantity_sold:3,item_revenue:'150.00'}],recent_payments:[{payment_id:1,table_number:42,amount:'190.00',method:'CARD',paid_at:'2026-10-22T12:30:00'}]});
async function fixture(run){
 const saved={Node:globalThis.Node,document:globalThis.document,fetch:globalThis.fetch};globalThis.Node=NodeDouble;
 globalThis.document={createElement:t=>new NodeDouble(t),createElementNS:(_,t)=>new NodeDouble(t),createTextNode:t=>new NodeDouble('#text',String(t))};
 let data=snapshot(),fail=false,liveFail=false,release;
 let live={tables:[{table_id:1,table_number:42,is_active:true,is_occupied:1}],orders:[{order_id:7,table_number:42,status:'CLOSED',total_amount:'250.00',ordered_at:'2026-10-22T12:00:00'}],reservations:[],customers:[],
  payments:[{payment_id:1,order_id:7,table_number:42,amount:'190.00',method:'CARD',paid_at:'2026-10-22T12:30:00'}]};const calls=[],state={dashboardRange:{preset:'custom',start:'2026-10-22',end:'2026-10-22'}};let renders=0;
 const hold=new Promise(resolve=>{release=resolve;});
 globalThis.fetch=async(url,options)=>{calls.push(url);assert.equal(options.method,'GET');await hold;if((url.includes('/reports/dashboard')&&fail)||(!url.includes('/reports/dashboard')&&liveFail))throw Error('Synthetic query failure');const key=url.includes('/reports/dashboard')?null:url.includes('/reports/payments')?'payments':['tables','orders','reservations','customers'].find(k=>url.startsWith(`/api/${k}`));return {ok:true,status:200,json:async()=>({data:key===null?data:(url.includes('offset=500')?[]:live[key]||[])})};};
 try{await run({state,calls,render:()=>{renders++;},release,get renders(){return renders;},set data(d){data=d;},set live(v){live={...live,...v};},set fail(v){fail=v;},set liveFail(v){liveFail=v;}});}finally{Object.assign(globalThis,saved);}
}

test('period presets use inclusive Istanbul calendar days and the shared Turkish money format',()=>{
 assert.deepEqual(presetRange('week','2026-03-01'),{preset:'week',start:'2026-02-23',end:'2026-03-01'});
 assert.equal(presetRange('month','2026-10-22').start,'2026-10-01');assert.equal(presetRange('today','2026-10-22').end,'2026-10-22');
 assert.equal(dashboardMoney('1234.56'),'$1,234.56');
});
test('the seven menu categories each keep their own bar, even small ones (no Other)',()=>{
 const rows=['Grills','Drinks','Soups','Desserts','Pide','Starters','Salads'].map((category,i)=>({category,revenue:['385.56','114.75','53.30','45.90','38.25','36.00','26.00'][i]}));
 const grouped=groupedCategories(rows);assert.equal(grouped.length,7);assert.ok(!grouped.some(r=>r.category==='Other'));
});
test('a long list of small categories becomes Other without losing a cent or exceeding eight bars',()=>{
 const rows=Array.from({length:12},(_,i)=>({category:`Category ${i}`,revenue:i?'0.01':'100.00'}));
 const grouped=groupedCategories(rows);assert.ok(grouped.length<=8);assert.ok(grouped.some(r=>r.category==='Other'));
 assert.equal(grouped.reduce((s,r)=>s+cents(r.revenue),0n),rows.reduce((s,r)=>s+cents(r.revenue),0n));
 assert.doesNotThrow(()=>validateSnapshot(snapshot()));const broken=snapshot();broken.categories[0].revenue='99.99';assert.throws(()=>validateSnapshot(broken),/does not match the total/);
});
test('overview first shows section loading, then the now strip, summary, category bars, top items and payments',()=>fixture(async f=>{
 const view=await createDashboard(f.state,f.render);assert.ok(view.body.textContent.includes('Loading'));
 f.release();await view.settled;const text=view.body.textContent;
 for(const expected of ['Revenue by category','$150.00','$190.00','$75.00','66.7%','Table 42','Card','12:30','Partial','Historical meal','Occupied tables','1 / 1'])assert.ok(text.includes(expected),expected);
 assert.equal(find(view.body,'span').filter(n=>n.className==='bar-fill').length,2);assert.equal(find(view.body,'path').length,0);
 assert.equal(find(view.body,'svg').length,0,'single-day period has no daily chart');
 assert.equal(find(view.body,'a').find(n=>n.textContent==='All payments').attrs.href,'/payments');
 assert.equal(find(view.body,'a').find(n=>n.textContent==='Sales report').attrs.href,'/reports');
 assert.equal(f.calls.filter(url=>url.includes('/reports/dashboard')).length,1);
 const query=new URL('http://fixture'+f.calls.find(url=>url.includes('/reports/dashboard'))).searchParams;
 assert.equal(query.get('start'),'2026-10-22T00:00:00');assert.equal(query.get('end'),'2026-10-23T00:00:00');
 const payments=new URL('http://fixture'+f.calls.find(url=>url.includes('/reports/payments'))).searchParams;
 assert.equal(payments.get('start_date'),'2026-10-22');assert.equal(payments.get('end_date'),'2026-10-22');
 assert.ok(f.calls.some(url=>url.includes('/reservations?date=')));
}));
test('empty dataset keeps chart area/message and generates no fake pie slice',()=>fixture(async f=>{
 f.data={summary:{total_revenue:'0.00',collected_amount:'0.00',order_count:0,average_order_amount:'0.00'},categories:[],daily:[],top_items:[],recent_payments:[]};
 const view=await createDashboard(f.state,f.render);f.release();await view.settled;
 assert.ok(view.body.textContent.includes('No completed sales in this period'));assert.equal(find(view.body,'path').filter(n=>n.attrs.d?.startsWith('M120 120')).length,0);assert.equal(find(view.body,'circle').length,0);
 assert.equal(find(view.body,'div').filter(n=>n.className==='dashboard-chart-empty').length,1);
}));
test('query failures keep every period section in error and do not show zero as success',()=>fixture(async f=>{
 f.fail=true;const view=await createDashboard(f.state,f.render);f.release();await view.settled;
 assert.ok(view.body.textContent.includes('Could not load data'));assert.ok(!find(view.body,'div').find(n=>n.className==='kpis').textContent.includes('$0.00'));assert.ok(view.body.textContent.includes('Occupied tables'));
 assert.ok(find(view.body,'button').some(n=>n.textContent==='Try again'));
}));
test('live-query error does not erase successful financial snapshot',()=>fixture(async f=>{
 f.liveFail=true;const view=await createDashboard(f.state,f.render);f.release();await view.settled;
 assert.ok(view.body.textContent.includes('$150.00'));assert.ok(view.body.textContent.includes('Could not load data'));
}));
test('snapshot mismatch shows an error instead of inconsistent category bars',()=>fixture(async f=>{
 const data=snapshot();data.categories[0].revenue='99.00';f.data=data;const view=await createDashboard(f.state,f.render);f.release();await view.settled;
 assert.ok(view.body.textContent.includes('does not match the total'));assert.equal(find(view.body,'span').filter(n=>n.className==='bar-fill').length,0);
}));
test('custom dates are validated as they change and period buttons refresh the common range',()=>fixture(async f=>{
 const view=await createDashboard(f.state,f.render),inputs=find(view.body,'input');
 const start=inputs.find(n=>n.attrs.name==='dashboard_start');start.value='2026-10-23';start.events.change();
 assert.equal(f.renders,0);assert.ok(view.body.textContent.includes('The start cannot be after the end'));
 const week=find(view.actions[0],'button').find(n=>n.textContent==='This week');assert.equal(find(view.actions[0],'button').find(n=>n.textContent==='Custom range').attrs['aria-pressed'],'true');
 week.events.click();assert.equal(f.state.dashboardRange.preset,'week');assert.equal(f.renders,1);
 f.release();await view.settled;
}));
test('SPA overview dispatches the new component',()=>{
 const source=fs.readFileSync(new URL('../../backend/app/static/js/dashboard.js',import.meta.url),'utf8');
 assert.match(source,/async function overview\(\)\{return createDashboard\(state,render\);\}/);
});
test('missing monetary fields are errors rather than fabricated zero cards',()=>fixture(async f=>{
 const data=snapshot();delete data.summary.collected_amount;f.data=data;const view=await createDashboard(f.state,f.render);f.release();await view.settled;
 assert.ok(view.body.textContent.includes('Could not load data'));assert.ok(!find(view.body,'div').find(n=>n.className==='kpis').textContent.includes('$0.00'));
}));
test('valid custom dates update the one shared snapshot request for all period panels',()=>fixture(async f=>{
 let view=await createDashboard(f.state,f.render);f.release();await view.settled;
 const inputs=find(view.body,'input');inputs.find(n=>n.attrs.name==='dashboard_end').value='2026-10-21';const start=inputs.find(n=>n.attrs.name==='dashboard_start');start.value='2026-10-01';
 start.events.change();assert.equal(f.state.dashboardRange.start,'2026-10-01');assert.equal(f.renders,1);
 view=await createDashboard(f.state,f.render);await view.settled;
 const query=new URL('http://fixture'+f.calls.filter(url=>url.includes('/reports/dashboard')).at(-1)).searchParams;
 assert.equal(query.get('start'),'2026-10-01T00:00:00');assert.equal(query.get('end'),'2026-10-22T00:00:00');
}));

test('Bu hafta starts on Monday of the current week',()=>{
 assert.deepEqual(presetRange('week','2026-11-19'),{preset:'week',start:'2026-11-16',end:'2026-11-19'});
 assert.deepEqual(presetRange('week','2026-11-16'),{preset:'week',start:'2026-11-16',end:'2026-11-16'});
});
test('now strip shows occupancy, open total, billed accounts and the next reservation',()=>fixture(async f=>{
 const day=today(),later=`${day}T23:59:59`;
 f.live={tables:[{table_id:1,table_number:3,is_active:1,is_occupied:1},{table_id:2,table_number:8,is_active:1,is_occupied:1},{table_id:3,table_number:9,is_active:1,is_occupied:0}],
  orders:[{order_id:1,table_number:9,status:'OPEN',total_amount:'172.50'},{order_id:2,table_number:3,status:'BILLED',total_amount:'530.00',balance_due:'430.00'},{order_id:3,table_number:null,status:'BILLED',total_amount:'50.00',balance_due:'50.00'},{order_id:4,table_number:8,status:'CANCELLED',total_amount:'10.00',ordered_at:'2026-10-22T13:00:00'}],
  reservations:[{reservation_id:1,table_id:2,customer_id:5,starts_at:later,ends_at:later,party_size:4,status:'CONFIRMED'},{reservation_id:2,table_id:3,customer_id:5,starts_at:`${day}T00:00:00`,ends_at:later,party_size:2,status:'CONFIRMED'}],
  customers:[{customer_id:5,first_name:'Oğuzhan',last_name:'Yıldırım'}]};
 const view=await createDashboard(f.state,f.render);f.release();await view.settled;
 const strip=find(view.body,'div').find(n=>n.className==='now-strip').textContent;
 for(const expected of ['2 / 3','$172.50 in the kitchen / at tables','$480.00','2 bills · Table 3, takeaway','23:59','Table 8 · Yıldırım, 4 guests'])assert.ok(strip.includes(expected),expected);
 assert.ok(find(view.body,'div').find(n=>n.className==='kpis').textContent.includes('1 cancelled'));
}));
test('multi-day periods add a daily chart and payments show date with time; package bills are named',()=>fixture(async f=>{
 f.state.dashboardRange={preset:'custom',start:'2026-10-20',end:'2026-10-22'};
 f.live={payments:[{payment_id:2,order_id:12,table_number:null,amount:'697.50',method:'CASH',paid_at:'2026-10-21T17:05:00'}],orders:[{order_id:12,table_number:null,status:'CLOSED',total_amount:'697.50'}]};
 const view=await createDashboard(f.state,f.render);f.release();await view.settled;
 assert.equal(find(view.body,'svg').length,1);assert.ok(find(view.body,'rect').length>=3);
 const text=view.body.textContent;assert.ok(text.includes('Takeaway #12'));assert.ok(text.includes('21 Oct, 17:05'));assert.ok(!text.includes('Partial'));assert.ok(!text.includes('No table'));
 assert.ok(text.includes('Selected period summary'));
}));
