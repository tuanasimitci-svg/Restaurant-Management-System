import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dateRange,paymentQuery,categoryShares,categoryPie,createPaymentHistory,createReportsPage} from '../../backend/app/static/js/admin-reporting.js';

class NodeDouble {
  constructor(tag,text=''){Object.assign(this,{tag,text,children:[],attrs:{},events:{},value:''});}
  append(...nodes){this.children.push(...nodes);}
  setAttribute(key,value){this.attrs[key]=value;}
  addEventListener(key,value){this.events[key]=value;}
  reportValidity(){return true;}
  get textContent(){return this.text+this.children.map(n=>n.textContent).join('');}
  set textContent(text){this.text=text;this.children=[];}
}
const find=(n,tag)=>[...(n.tag===tag?[n]:[]),...n.children.flatMap(c=>find(c,tag))];
async function fixture(run){
 const saved={Node:globalThis.Node,document:globalThis.document,fetch:globalThis.fetch};
 globalThis.Node=NodeDouble;globalThis.document={createElement:t=>new NodeDouble(t),createElementNS:(_,t)=>new NodeDouble(t),createTextNode:t=>new NodeDouble('#text',String(t))};
 const calls=[],state={};let rows=[],fail=false,renders=0;
 globalThis.fetch=async(url,options)=>{calls.push(url);assert.equal(options.method,'GET');if(fail)throw Error('Synthetic failure');
  const data=url.includes('reports/payments')?rows:url.includes('category-revenue')?[]:url.includes('/revenue?')?{order_count:0,total_revenue:'0.00',average_order_amount:'0.00'}:[];
  return {ok:true,status:200,json:async()=>({data})};};
 try{await run({calls,state,render:()=>{renders++;},get renders(){return renders;},set rows(value){rows=value;},set fail(value){fail=value;}});}finally{Object.assign(globalThis,saved);}
}

test('combined filters retain values and API pagination parameters',()=>{
 const query=new URLSearchParams(paymentQuery({table_number:'42',start_date:'2026-10-01',end_date:'2026-10-22'},50));
 assert.equal(query.get('table_number'),'42');assert.equal(query.get('start_date'),'2026-10-01');assert.equal(query.get('end_date'),'2026-10-22');assert.equal(query.get('offset'),'50');assert.equal(query.get('limit'),'51');
 assert.throws(()=>paymentQuery({table_number:'-1'}));assert.throws(()=>dateRange('2026-10-23','2026-10-22'));assert.throws(()=>dateRange('2026-02-30',''));assert.throws(()=>dateRange('','9999-12-31'));
});
test('pie percentages use exact monetary cents and never invent a category',()=>{
 assert.deepEqual(categoryShares([]),[]);
 const shares=categoryShares([{category:'A',revenue:'0.01'},{category:'B',revenue:'0.03'},{category:'Empty',revenue:'0.00'}]);
 assert.deepEqual(shares.map(r=>r.percentage),['25,00%','75,00%']);assert.equal(shares.length,2);
});
test('pie renders labels, amounts and percentages, including one full slice',()=>fixture(async()=>{
 const chart=categoryPie([{category:'Yemek <script>',revenue:'75.00'},{category:'İçecek',revenue:'25.00'}]);
 assert.equal(find(chart,'path').length,2);assert.ok(chart.textContent.includes('75,00%'));assert.ok(chart.textContent.includes('Yemek <script>'));assert.ok(chart.textContent.includes('₺ 75,00'));
 assert.equal(find(categoryPie([{category:'Only',revenue:'1.00'}]),'circle').length,1);
 assert.ok(categoryPie([]).textContent.includes('Ciro dağılımı yok'));
}));
test('payment history pages 50 rows, preserves no-table records and clears all filters',()=>fixture(async f=>{
 f.state.paymentFilters={table_number:'42',start_date:'2026-10-22',end_date:'2026-10-22'};
 f.rows=Array.from({length:51},(_,i)=>({payment_id:i+1,order_id:i+1,table_number:null,amount:'10.00',method:'CASH',order_status:'CLOSED',paid_at:'2026-10-22T23:59:59',payment_reference:`ref-${i}`}));
 const view=await createPaymentHistory(f.state,f.render);
 assert.equal(find(view,'tbody')[0].children.length,50);assert.ok(view.textContent.includes('Masa bağlantısı yok'));
 const next=find(view,'button').find(n=>n.textContent==='Sonraki');assert.equal(next.disabled,false);next.events.click();assert.equal(f.state.paymentOffset,50);
 find(view,'button').find(n=>n.textContent==='Filtreleri Temizle').events.click();assert.deepEqual(f.state.paymentFilters,{});assert.equal(f.state.paymentOffset,0);
}));
test('invalid history form shows message without applying or fetching again',()=>fixture(async f=>{
 const view=await createPaymentHistory(f.state,f.render),inputs=find(view,'input');
 inputs.find(n=>n.attrs.name==='start_date').value='2026-10-23';inputs.find(n=>n.attrs.name==='end_date').value='2026-10-22';
 find(view,'form')[0].events.submit({preventDefault(){}});assert.ok(view.textContent.includes('Başlangıç bitişten sonra olamaz'));assert.equal(f.renders,0);assert.equal(f.calls.length,1);
}));
test('empty and failed reports retain filters and give meaningful feedback',()=>fixture(async f=>{
 let view=await createReportsPage(f.state,f.render);assert.ok(view.body.textContent.includes('Toplam Ciro'));assert.ok(view.body.textContent.includes('Ciro dağılımı yok'));assert.ok(view.body.textContent.includes('Bu dönemde satış yok'));
 f.fail=true;view=await createReportsPage(f.state,f.render);assert.equal(find(view.body,'form').length,1);assert.ok(view.body.textContent.includes('Synthetic failure'));assert.ok(view.body.textContent.includes('Yeniden Dene'));
 const history=await createPaymentHistory(f.state,f.render);assert.equal(find(history,'form').length,1);assert.ok(history.textContent.includes('Synthetic failure'));
}));
