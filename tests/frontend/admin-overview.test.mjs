import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createDashboard,presetRange,groupedCategories,validateSnapshot,dashboardMoney} from '../../backend/app/static/js/admin-overview.js';
import {cents} from '../../backend/app/static/js/core.js';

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
 let data=snapshot(),fail=false,liveFail=false,release;const calls=[],state={dashboardRange:{preset:'custom',start:'2026-10-22',end:'2026-10-22'}};let renders=0;
 const hold=new Promise(resolve=>{release=resolve;});
 globalThis.fetch=async(url,options)=>{calls.push(url);assert.equal(options.method,'GET');await hold;if((url.includes('/reports/dashboard')&&fail)||(!url.includes('/reports/dashboard')&&liveFail))throw Error('Synthetic query failure');return {ok:true,status:200,json:async()=>({data:url.includes('/reports/dashboard')?data:url.includes('/tables')?[{is_active:true}]:[]})};};
 try{await run({state,calls,render:()=>{renders++;},release,get renders(){return renders;},set data(d){data=d;},set fail(v){fail=v;},set liveFail(v){liveFail=v;}});}finally{Object.assign(globalThis,saved);}
}

test('period presets use inclusive Istanbul calendar days and suffix Turkish money',()=>{
 assert.deepEqual(presetRange('week','2026-03-01'),{preset:'week',start:'2026-02-23',end:'2026-03-01'});
 assert.equal(presetRange('month','2026-10-22').start,'2026-10-01');assert.equal(presetRange('today','2026-10-22').end,'2026-10-22');
 assert.equal(dashboardMoney('1234.56'),'1.234,56 ₺');
});
test('small categories become Other without losing a cent or exceeding six slices',()=>{
 const rows=Array.from({length:12},(_,i)=>({category:`Category ${i}`,revenue:i?'0.01':'100.00'}));
 const grouped=groupedCategories(rows);assert.ok(grouped.length<=6);assert.ok(grouped.some(r=>r.category==='Diğer'));
 assert.equal(grouped.reduce((s,r)=>s+cents(r.revenue),0n),rows.reduce((s,r)=>s+cents(r.revenue),0n));
 assert.doesNotThrow(()=>validateSnapshot(snapshot()));const broken=snapshot();broken.categories[0].revenue='99.99';assert.throws(()=>validateSnapshot(broken),/uyuşmuyor/);
});
test('overview first shows section loading, then a full pie, daily bars, top five and recent payments',()=>fixture(async f=>{
 const view=await createDashboard(f.state,f.render);assert.ok(view.body.textContent.includes('Yükleniyor'));
 f.release();await view.settled;const text=view.body.textContent;
 for(const expected of ['Yönetici Paneli','Kategoriye Göre Ciro','150,00 ₺','190,00 ₺','75,00 ₺','66,67%','Masa 42','Kart','22.10.2026 12:30','Historical meal','Şu an aktif masa: 1'])assert.ok(text.includes(expected),expected);
 const slices=find(view.body,'path').filter(n=>n.attrs.d?.startsWith('M120 120'));assert.equal(slices.length,2);assert.equal(find(view.body,'circle').length,0);assert.ok(find(view.body,'rect').length>=1);
 assert.equal(find(view.body,'a').find(n=>n.textContent==='Tüm ödemeler').attrs.href,'/payments');
 assert.equal(f.calls.filter(url=>url.includes('/reports/dashboard')).length,1);
 const query=new URL('http://fixture'+f.calls.find(url=>url.includes('/reports/dashboard'))).searchParams;
 assert.equal(query.get('start'),'2026-10-22T00:00:00');assert.equal(query.get('end'),'2026-10-23T00:00:00');
 assert.ok(f.calls.some(url=>url.includes('/reservations?date=')));
}));
test('empty dataset keeps chart area/message and generates no fake pie slice',()=>fixture(async f=>{
 f.data={summary:{total_revenue:'0.00',collected_amount:'0.00',order_count:0,average_order_amount:'0.00'},categories:[],daily:[],top_items:[],recent_payments:[]};
 const view=await createDashboard(f.state,f.render);f.release();await view.settled;
 assert.ok(view.body.textContent.includes('Bu tarih aralığında tamamlanmış satış yok'));assert.equal(find(view.body,'path').filter(n=>n.attrs.d?.startsWith('M120 120')).length,0);assert.equal(find(view.body,'circle').length,0);
 assert.equal(find(view.body,'div').filter(n=>n.className==='dashboard-chart-empty').length,2);
}));
test('query failures keep every period section in error and do not show zero as success',()=>fixture(async f=>{
 f.fail=true;const view=await createDashboard(f.state,f.render);f.release();await view.settled;
 assert.ok(view.body.textContent.includes('Veriler alınamadı'));assert.ok(!view.body.textContent.includes('0,00 ₺'));assert.ok(view.body.textContent.includes('Şu an aktif masa: 1'));
 assert.ok(find(view.body,'button').some(n=>n.textContent==='Yeniden Dene'));
}));
test('live-query error does not erase successful financial snapshot',()=>fixture(async f=>{
 f.liveFail=true;const view=await createDashboard(f.state,f.render);f.release();await view.settled;
 assert.ok(view.body.textContent.includes('150,00 ₺'));assert.ok(view.body.textContent.includes('Veriler alınamadı'));
}));
test('snapshot mismatch shows an error instead of an inconsistent pie',()=>fixture(async f=>{
 const data=snapshot();data.categories[0].revenue='99.00';f.data=data;const view=await createDashboard(f.state,f.render);f.release();await view.settled;
 assert.ok(view.body.textContent.includes('uyuşmuyor'));assert.equal(find(view.body,'path').length,0);
}));
test('custom filter validates range and preset selection refreshes common range',()=>fixture(async f=>{
 const view=await createDashboard(f.state,f.render),inputs=find(view.body,'input');
 inputs.find(n=>n.attrs.name==='dashboard_start').value='2026-10-23';find(view.body,'form')[0].events.submit({preventDefault(){}});assert.equal(f.renders,0);assert.ok(view.body.textContent.includes('Başlangıç bitişten sonra olamaz'));
 const preset=find(view.body,'select')[0];preset.value='week';preset.events.change();assert.equal(f.state.dashboardRange.preset,'week');assert.equal(f.renders,1);
 f.release();await view.settled;
}));
test('SPA overview dispatches the new component',()=>{
 const source=fs.readFileSync(new URL('../../backend/app/static/js/dashboard.js',import.meta.url),'utf8');
 assert.match(source,/async function overview\(\)\{return createDashboard\(state,render\);\}/);
});
test('missing monetary fields are errors rather than fabricated zero cards',()=>fixture(async f=>{
 const data=snapshot();delete data.summary.collected_amount;f.data=data;const view=await createDashboard(f.state,f.render);f.release();await view.settled;
 assert.ok(view.body.textContent.includes('Veriler alınamadı'));assert.ok(!view.body.textContent.includes('0,00 ₺'));
}));
test('valid custom dates update the one shared snapshot request for all period panels',()=>fixture(async f=>{
 let view=await createDashboard(f.state,f.render);f.release();await view.settled;
 const inputs=find(view.body,'input');inputs.find(n=>n.attrs.name==='dashboard_start').value='2026-10-01';inputs.find(n=>n.attrs.name==='dashboard_end').value='2026-10-21';
 find(view.body,'form')[0].events.submit({preventDefault(){}});assert.equal(f.state.dashboardRange.start,'2026-10-01');assert.equal(f.renders,1);
 view=await createDashboard(f.state,f.render);await view.settled;
 const query=new URL('http://fixture'+f.calls.filter(url=>url.includes('/reports/dashboard')).at(-1)).searchParams;
 assert.equal(query.get('start'),'2026-10-01T00:00:00');assert.equal(query.get('end'),'2026-10-22T00:00:00');
}));
