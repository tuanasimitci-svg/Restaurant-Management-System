import {test} from 'node:test';
import assert from 'node:assert/strict';
import {quantityLabel,topItemCategories,dateRange,salesPeriod,periodDays,rangeLabel,wholeMoney,bestDay,dailyColumns,createReportsPage} from '../../backend/app/static/js/admin-reporting.js';
import {today} from '../../backend/app/static/js/core.js';

class NodeDouble {
  constructor(tag,text=''){Object.assign(this,{tag,text,children:[],attrs:{},events:{},value:''});}
  append(...nodes){this.children.push(...nodes);}
  setAttribute(key,value){this.attrs[key]=value;}
  getAttribute(key){return this.attrs[key];}
  addEventListener(key,value){this.events[key]=value;}
  reportValidity(){return true;}
  get textContent(){return this.text+this.children.map(n=>n.textContent).join('');}
  set textContent(text){this.text=text;this.children=[];}
}
const find=(n,tag)=>[...(n.tag===tag?[n]:[]),...n.children.flatMap(c=>find(c,tag))];
const byClass=(n,name)=>[...(String(n.className||'').split(' ').includes(name)?[n]:[]),...n.children.flatMap(c=>byClass(c,name))];
async function fixture(run){
 const saved={Node:globalThis.Node,document:globalThis.document,fetch:globalThis.fetch};
 globalThis.Node=NodeDouble;globalThis.document={createElement:t=>new NodeDouble(t),createElementNS:(_,t)=>new NodeDouble(t),createTextNode:t=>new NodeDouble('#text',String(t))};
 const calls=[],state={},data={revenue:{order_count:0,total_revenue:'0.00',average_order_amount:'0.00'},daily:[],categories:[],top:[],menu:[],orders:[]};let fail=false,renders=0;
 globalThis.fetch=async(url,options)=>{calls.push(url);assert.equal(options.method,'GET');if(fail)throw Error('Synthetic failure');
  const path=new URL(url,'http://offline.invalid').pathname;
  const offset=Number(new URL(url,'http://offline.invalid').searchParams.get('offset')||0);
  const page=rows=>offset?[]:rows;
  const body={'/api/reports/revenue':data.revenue,'/api/reports/daily-sales':page(data.daily),'/api/reports/category-revenue':data.categories,'/api/reports/top-items':data.top,'/api/menu-items':page(data.menu),'/api/orders':page(data.orders)}[path];
  return {ok:true,status:200,json:async()=>({data:body})};};
 try{await run({calls,state,data,render:()=>{renders++;},get renders(){return renders;},set fail(value){fail=value;}});}finally{Object.assign(globalThis,saved);}
}

test('date ranges reject impossible and reversed dates',()=>{
 assert.deepEqual(dateRange('2026-10-01','2026-10-22'),{start:'2026-10-01',end:'2026-10-22'});
 assert.throws(()=>dateRange('2026-10-23','2026-10-22'));assert.throws(()=>dateRange('2026-02-30',''));assert.throws(()=>dateRange('','9999-12-31'));
});
test('periods are whole calendar weeks (Monday–Sunday) and months',()=>{
 assert.deepEqual(salesPeriod('week','2026-11-19'),{preset:'week',start:'2026-11-16',end:'2026-11-22'});
 assert.deepEqual(salesPeriod('week','2026-11-16'),{preset:'week',start:'2026-11-16',end:'2026-11-22'});
 assert.deepEqual(salesPeriod('week','2026-11-22'),{preset:'week',start:'2026-11-16',end:'2026-11-22'});
 assert.deepEqual(salesPeriod('month','2026-02-10'),{preset:'month',start:'2026-02-01',end:'2026-02-28'});
 assert.deepEqual(salesPeriod('month','2026-12-31'),{preset:'month',start:'2026-12-01',end:'2026-12-31'});
 assert.deepEqual(salesPeriod('today','2026-11-19'),{preset:'today',start:'2026-11-19',end:'2026-11-19'});
 assert.deepEqual(salesPeriod('custom','2026-11-19',{start:'2026-10-01',end:'2026-10-05'}),{preset:'custom',start:'2026-10-01',end:'2026-10-05'});
 assert.equal(periodDays({start:'2026-10-25',end:'2026-10-26'}),2);
});
test('range labels, whole-lira values and best day',()=>{
 assert.equal(rangeLabel('2026-11-16','2026-11-22'),'16–22 November');
 assert.equal(rangeLabel('2026-10-28','2026-11-03'),'28 October – 3 November');
 assert.equal(rangeLabel('2026-11-19','2026-11-19'),'19 November');
 assert.equal(rangeLabel('2025-12-30','2026-01-02'),'30 December 2025 – 2 January 2026');
 assert.equal(wholeMoney('6120.40'),'$6,120');
 assert.equal(bestDay([{sales_date:'2026-11-16',sales_amount:'10.00'},{sales_date:'2026-11-18',sales_amount:'30.00'}]).sales_date,'2026-11-18');
 assert.equal(bestDay([{sales_date:'2026-11-16',sales_amount:'0.00'}]),null);
});
test('daily columns: value above, day below, today marked, later days dashed and values in aria-label',()=>fixture(async()=>{
 const chart=dailyColumns([{sales_date:'2026-11-16',sales_amount:'6120.00'},{sales_date:'2026-11-18',sales_amount:'6725.00'}],{start:'2026-11-16',end:'2026-11-22'},'2026-11-19');
 const cols=byClass(chart,'dcol');assert.equal(cols.length,7);
 assert.deepEqual(cols.map(c=>byClass(c,'dl')[0].textContent),['Mon 16','Tue 17','Wed 18','Thu 19 · today','Fri 20','Sat 21','Sun 22']);
 assert.deepEqual(cols.map(c=>byClass(c,'dv')[0].textContent),['$6,120','$0','$6,725','$0','','','']);
 assert.deepEqual(cols.map(c=>String(c.className).includes('is-future')),[false,false,false,false,true,true,true]);
 assert.ok(String(cols[3].className).includes('is-today'));
 assert.equal(byClass(cols[2],'dfill')[0].attrs.style,'height:100%');
 const img=byClass(chart,'day-chart')[0];assert.equal(img.attrs.role,'img');
 assert.ok(img.attrs['aria-label'].includes('Mon 16: $6,120.00'));assert.ok(img.attrs['aria-label'].includes('Wed 18: $6,725.00'));assert.equal(img.attrs['aria-label'].includes('Fri 20'),false);
}));
test('report shows KPIs without boxes, cancelled count, best day, daily chart, single-colour bars and top items',()=>fixture(async f=>{
 const day=today(),week=salesPeriod('week',day);
 f.data.revenue={order_count:22,total_revenue:'23480.00',average_order_amount:'1067.27'};
 f.data.daily=[{sales_date:week.start,sales_amount:'6120.00',order_count:5}];
 f.data.categories=[{category:'Grills',revenue:'100.00'},{category:'Drinks',revenue:'50.00'}];
 f.data.top=[{menu_item_id:3,item_name:'Chicken Shish',quantity_sold:18,item_revenue:'6210.00'}];
 f.data.menu=[{menu_item_id:3,item_name:'Chicken Shish',category:'Grills'}];
 f.data.orders=[{order_id:1,status:'CANCELLED',ordered_at:`${day}T12:00:00`},{order_id:2,status:'CANCELLED',ordered_at:'1999-01-01T12:00:00'},{order_id:3,status:'CLOSED',ordered_at:`${day}T12:00:00`}];
 const view=await createReportsPage(f.state,f.render),text=view.body.textContent;
 assert.equal(view.meta.startsWith('This week · '),true);
 for(const part of ['Revenue','$23,480.00','Completed orders','22','1 cancelled','Average bill','$1,067.27','Best day','$6,120.00','Daily revenue','Revenue by category','Top items','Chicken Shish','Grills','18','$6,210.00'])assert.ok(text.includes(part),part);
 assert.equal(find(view.body,'path').length,0);assert.equal(byClass(view.body,'bar-fill').length,2);
 assert.equal(byClass(view.body,'dcol').length,7);
 assert.equal(find(view.body,'form').length,0);
 assert.ok(f.calls.some(u=>u.startsWith(`/api/reports/revenue?start=${week.start}T00%3A00%3A00&end=`)));
}));
test('Today hides the daily chart and best day; segmented control switches the period',()=>fixture(async f=>{
 f.state.salesPeriod='today';const view=await createReportsPage(f.state,f.render);
 assert.equal(byClass(view.body,'dcol').length,0);assert.equal(view.body.textContent.includes('Best day'),false);
 const seg=find(view.body,'div').find(n=>n.attrs['aria-label']==='Period');
 assert.deepEqual(seg.children.map(b=>b.textContent),['Today','This week','This month','Custom range']);
 seg.children[2].events.click();assert.equal(f.state.salesPeriod,'month');assert.equal(f.renders,1);
 seg.children[3].events.click();assert.equal(f.state.salesPeriod,'custom');assert.deepEqual(f.state.salesCustom,{start:today(),end:today()});
}));
test('custom range shows the date fields and refuses a reversed range',()=>fixture(async f=>{
 f.state.salesPeriod='custom';f.state.salesCustom={start:'2026-10-01',end:'2026-10-05'};
 const view=await createReportsPage(f.state,f.render),inputs=find(view.body,'input');
 assert.equal(view.meta,'Custom range · 1–5 October');
 const start=inputs.find(n=>n.attrs.name==='start_date'),end=inputs.find(n=>n.attrs.name==='end_date');
 start.value='2026-10-09';start.events.change();assert.ok(view.body.textContent.includes('The start cannot be after the end'));assert.equal(f.renders,0);
 start.value='2026-10-02';start.events.change();assert.deepEqual(f.state.salesCustom,{start:'2026-10-02',end:'2026-10-05'});assert.equal(f.renders,1);
}));
test('empty and failed reports give meaningful feedback and keep the period control',()=>fixture(async f=>{
 let view=await createReportsPage(f.state,f.render);assert.ok(view.body.textContent.includes('No completed sales in this period'));assert.ok(view.body.textContent.includes('No sales in this period'));
 f.fail=true;view=await createReportsPage(f.state,f.render);
 assert.ok(find(view.body,'div').some(n=>n.attrs['aria-label']==='Period'));assert.ok(view.body.textContent.includes('Synthetic failure'));assert.ok(view.body.textContent.includes('Try again'));
}));

test('top item categories match by id, then by an unambiguous item name',()=>{
 const menu=[{menu_item_id:1,item_name:'Adana Kebab',category:'Grills'},{menu_item_id:2,item_name:'Ayran',category:'Drinks'},
  {menu_item_id:3,item_name:'Special',category:'Starters'},{menu_item_id:4,item_name:'special ',category:'Desserts'}];
 assert.deepEqual(topItemCategories([{menu_item_id:1,item_name:'Renamed'},{item_name:'  ayran '},{item_name:'Special'},{item_name:'Gone'},{menu_item_id:99,item_name:'Adana Kebab'}],menu),
  ['Grills','Drinks',null,null,'Grills']);
});
test('Top items without a menu item id still show the category; with no match the column is removed',()=>fixture(async f=>{
 f.data.top=[{item_name:'Chicken Shish',quantity_sold:18,item_revenue:'6210.00'}];
 f.data.menu=[{menu_item_id:3,item_name:'Chicken Shish',category:'Grills'}];
 let view=await createReportsPage(f.state,f.render);
 const heads=v=>find(v.body,'table').find(t=>t.attrs['aria-label']==='Top items');
 assert.ok(heads(view).textContent.includes('Category'));assert.ok(heads(view).textContent.includes('Grills'));
 f.data.menu=[];view=await createReportsPage(f.state,f.render);
 assert.equal(heads(view).textContent.includes('Category'),false);assert.equal(heads(view).textContent.includes('—'),false);
}));

test('item quantities from SQL DECIMAL strings are shown as whole numbers',()=>fixture(async f=>{
 assert.equal(quantityLabel('46.00'),'46');assert.equal(quantityLabel(18),'18');assert.equal(quantityLabel('1234.00'),'1,234');assert.equal(quantityLabel(null),'—');
 f.data.top=[{menu_item_id:5,item_name:'Lahmacun',quantity_sold:'46.00',item_revenue:'8510.00'}];
 f.data.menu=[{menu_item_id:5,item_name:'Lahmacun',category:'Pide'}];
 const view=await createReportsPage(f.state,f.render),top=find(view.body,'table').find(t=>t.attrs['aria-label']==='Top items');
 assert.ok(top.textContent.includes('46'));assert.equal(top.textContent.includes('46.00'),false);
}));
