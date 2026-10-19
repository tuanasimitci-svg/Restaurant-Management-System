// No server or database: exercise shared renderers with the real paginated list helper.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import {el,button,all,addDays,request,table,panel,empty,money,cents,infoDialog,closeDialog,dialogIsBusy} from '../../backend/app/static/js/core.js';

import {productMedia} from '../../backend/app/static/js/order-management.js';
const source=fs.readFileSync(new URL('../../backend/app/static/js/dashboard.js',import.meta.url),'utf8');
const renderers=source.slice(source.indexOf('function reservationDateFilter('),source.indexOf('async function createOrder('));
const day='2026-10-20';
const tableRow=(id=1,extra={})=>({table_id:id,table_number:id+10,capacity:4,is_active:1,...extra});
const booking=(id=1,extra={})=>({reservation_id:id,table_id:1,customer_id:1,starts_at:`${day}T18:00:00`,ends_at:`${day}T20:00:00`,party_size:2,status:'CONFIRMED',...extra});
class NodeDouble{
  constructor(tag,text=''){Object.assign(this,{tag,text,children:[],attrs:{},events:{},value:''});}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}
  showModal(){this.open=true;}
  close(){this.open=false;}
  setAttribute(key,value){this.attrs[key]=value;}
  addEventListener(key,value){this.events[key]=value;}
  reportValidity(){return this.valid!==false;}
  get textContent(){return this.text+this.children.map(c=>c.textContent).join('');}
  set textContent(text){this.text=text;this.children=[];}
}
const find=(node,tag)=>[...(node.tag===tag?[node]:[]),...node.children.flatMap(c=>find(c,tag))];
const badge=card=>find(card,'span').find(n=>n.className==='table-reservation-badge');
const statusText=card=>find(card,'span').find(n=>n.className==='table-card-status').textContent;
const buttons=card=>find(card,'button');
class FixedDate extends Date{constructor(...args){super(...(args.length?args:['2026-10-20T09:00:00Z']));}}
async function fixture(run,{admin=false,date=day,tables=[tableRow()],reservations=[],ignoreDate=false,failOffset=null,orders=null}={}){
  const saved={fetch:globalThis.fetch,document:globalThis.document,Node:globalThis.Node};
  const roots=Object.fromEntries(['editor-dialog','dialog-title','dialog-body'].map(id=>[id,new NodeDouble('div')]));
  const orderRows=orders||tables.map(t=>({table_id:t.table_id,order_id:t.table_id+100,status:'OPEN',total_amount:'10.00',paid_amount:'0',balance_due:'10.00'}));
  globalThis.Node=NodeDouble;globalThis.document={getElementById:id=>roots[id],createElementNS:(_,t)=>new NodeDouble(t),createElement:t=>new NodeDouble(t),createTextNode:s=>new NodeDouble('#text',s)};
  const calls=[],effects=[],state={reservationDate:date,order:null};let renders=0;
  globalThis.fetch=async(url,options)=>{
    assert.equal(options.method,'GET');calls.push(url);
    const u=new URL(url,'http://offline.invalid'),offset=Number(u.searchParams.get('offset')),limit=Number(u.searchParams.get('limit'));
    let rows;
    if(u.pathname==='/api/reservations'){
      if(offset===failOffset)return {status:503,ok:false,json:async()=>({error:{message:'Synthetic read failure'}})};
      rows=reservations;
      if(!ignoreDate&&u.searchParams.has('date')){
        const selected=u.searchParams.get('date'),start=`${selected}T00:00:00`,end=`${addDays(selected,1)}T00:00:00`;
        rows=rows.filter(r=>r.starts_at<end&&r.ends_at>start);
      }
    }else if(u.pathname==='/api/tables')rows=tables;
    else if(u.pathname==='/api/customers')rows=[{customer_id:1,first_name:'Synthetic',last_name:'Customer'}];
    else if(u.pathname==='/api/orders')rows=orderRows;
    else if(/^\/api\/tables\/\d+\/orders$/.test(u.pathname))rows=orderRows.filter(o=>o.table_id===Number(u.pathname.split('/')[3]));
    else if(u.pathname==='/api/menu-items')rows=[{menu_item_id:1,image_path:'uploads/menu/synthetic.png'}];
    else if(/^\/api\/orders\/\d+$/.test(u.pathname)){const order=orderRows.find(o=>o.order_id===Number(u.pathname.split('/').at(-1)));return {status:200,ok:true,json:async()=>({data:{...order,items:order.items??[{menu_item_id:1,item_name:`Synthetic item ${order.order_id}`,quantity:2,unit_price:'5.00',line_total:'10.00'}]}})};}
    else assert.fail('Unexpected endpoint '+u.pathname);
    return {status:200,ok:true,json:async()=>({data:rows.slice(offset,offset+limit)})};
  };
  const context={admin,state,el,button,all,request,panel,empty,money,cents,productMedia,infoDialog,closeDialog,dialogIsBusy,label:(text,value)=>el('div',{},text,value),addDays,Intl,Date:FixedDate,Promise,Map,encodeURIComponent,
    today:()=>day,timeLabel:v=>v,name:r=>`${r.first_name} ${r.last_name}`,status:v=>v,
    table,go:p=>el('a',{href:`/${p}`},p),
    render:()=>{renders++;},createOrder:async id=>effects.push(['createOrder',id]),
    location:{},history:{pushState:(...args)=>effects.push(['navigate',...args])},
    numeric:()=>({}),checkbox:()=>({}),formDialog:(title,specs,row,submit)=>submit({capacity:6,is_active:true}),
    mutate:async(...args)=>effects.push(['mutate',...args])};
  vm.createContext(context);vm.runInContext(renderers+source.slice(source.indexOf('function orderProductsTable('),source.indexOf('function orderLinePanel(')),context);
  const load=()=>vm.runInContext('floor()',context),loadBookings=()=>vm.runInContext('bookings()',context);
  try{await run({load,loadBookings,calls,effects,state,context,roots,get renders(){return renders;}});}
  finally{Object.assign(globalThis,saved);}
}

test('CONFIRMED and SEATED get a text marker for both roles; no booking stays normal',async()=>{
  for(const admin of [false,true])await fixture(async f=>{
    const cards=find((await f.load()).body,'article');
    assert.deepEqual(cards.map(c=>Boolean(badge(c))),[true,true,false]);
    for(const card of cards.slice(0,2)){
      assert.equal(badge(card).textContent,'Rezerve');assert.ok(card.className.includes('is-reserved'));
      assert.equal(card.attrs['aria-describedby'],'table-reservation-help');
    }
    assert.equal(statusText(cards[0]),'Durum: Boş');
  },{admin,tables:[tableRow(1),tableRow(2),tableRow(3)],reservations:[booking(),booking(2,{table_id:2,status:'SEATED'})]});
});

test('cancelled, completed and no-show reservations do not reserve a table',async()=>{
  await fixture(async f=>{
    for(const card of find((await f.load()).body,'article'))assert.equal(badge(card),undefined);
  },{tables:[tableRow(1),tableRow(2),tableRow(3)],reservations:['CANCELLED','COMPLETED','NO_SHOW'].map((status,i)=>booking(i+1,{table_id:i+1,status}))});
});

test('day overlap includes overnight bookings but excludes both midnight boundary non-overlaps',async()=>{
  await fixture(async f=>{
    assert.deepEqual(find((await f.load()).body,'article').map(c=>Boolean(badge(c))),[true,false,false,false]);
  },{ignoreDate:true,tables:[1,2,3,4].map(id=>tableRow(id)),reservations:[
    booking(1,{starts_at:'2026-10-19T23:00:00',ends_at:'2026-10-20T01:00:00'}),
    booking(2,{table_id:2,starts_at:'2026-10-19T23:00:00',ends_at:'2026-10-20T00:00:00'}),
    booking(3,{table_id:3,starts_at:'2026-10-21T00:00:00',ends_at:'2026-10-21T01:00:00'}),
    booking(4,{table_id:4,starts_at:'2026-10-22T18:00:00',ends_at:'2026-10-22T20:00:00'})]});
});

test('inactive table keeps its inactive state and has no daily green marker or order action',async()=>{
  for(const admin of [false,true])await fixture(async f=>{
    const card=find((await f.load()).body,'article')[0];
    assert.ok(card.className.includes('is-inactive'));assert.ok(!card.className.includes('is-reserved'));
    assert.equal(badge(card),undefined);assert.equal(statusText(card),'Durum: Kullanım Dışı');
    assert.deepEqual(buttons(card).map(b=>b.textContent),admin?['Masa Ayarları']:[]);
  },{admin,tables:[tableRow(1,{is_active:0})],reservations:[booking()]});
});

test('orders determine Dolu; seated reservations remain separate and prevent order creation',async()=>{
  await fixture(async f=>{
    const cards=find((await f.load()).body,'article');
    assert.equal(statusText(cards[0]),'Durum: Dolu');assert.equal(buttons(cards[0])[0].textContent,'Siparişi Görüntüle');
    assert.equal(statusText(cards[1]),'Durum: Boş');assert.equal(buttons(cards[1])[0].disabled,true);
    for(const card of cards)assert.equal(badge(card).textContent,'Rezerve');
  },{tables:[tableRow(1,{is_occupied:1}),tableRow(2,{has_seated_party:1})],reservations:[booking(),booking(2,{table_id:2,status:'SEATED'})]});
});

test('changing date updates markers and shares selection with the bookings screen',async()=>{
  await fixture(async f=>{
    const view=await f.load();assert.ok(badge(find(view.body,'article')[0]));
    const input=find(view.body,'input')[0];input.value='2026-10-21';input.events.change();assert.equal(f.renders,1);
    const next=await f.load();assert.equal(badge(find(next.body,'article')[0]),undefined);
    assert.equal(find((await f.loadBookings()).body,'input')[0].value,'2026-10-21');
    assert.ok(f.calls.includes('/api/reservations?date=2026-10-21&limit=500&offset=0'));
  },{reservations:[booking()]});
});

test('empty shared date shows today on floor without forcing a filter on bookings',async()=>{
  await fixture(async f=>{
    const view=await f.load();assert.ok(badge(find(view.body,'article')[0]));assert.equal(f.state.reservationDate,'');
    assert.equal(find(view.body,'input')[0].value,'');
    assert.ok(view.body.textContent.includes('bütün gün dolu olduğu anlamına gelmez'));
    await f.loadBookings();assert.ok(f.calls.includes('/api/reservations?limit=500&offset=0'));
  },{date:'',reservations:[booking()]});
});

test('clearing a future date restores today indicators and preserves shared empty state',async()=>{
  await fixture(async f=>{
    const view=await f.load();assert.equal(badge(find(view.body,'article')[0]),undefined);
    const clear=find(view.body,'button').find(b=>b.textContent==='Filtreyi Temizle');clear.events.click();
    assert.equal(f.state.reservationDate,'');assert.ok(badge(find((await f.load()).body,'article')[0]));
  },{date:'2026-10-21',reservations:[booking()]});
});

test('future daily reservation does not erase current reservation status',async()=>{
  await fixture(async f=>{
    const card=find((await f.load()).body,'article')[0];
    assert.equal(statusText(card),'Durum: Boş');assert.equal(badge(card).textContent,'Rezerve');
    assert.ok(f.calls.includes('/api/reservations?date=2026-10-20&limit=500&offset=0'));
    assert.ok(f.calls.includes('/api/reservations?date=2026-10-21&limit=500&offset=0'));
  },{date:'2026-10-21',reservations:[booking(1,{starts_at:'2026-10-20T11:00:00',ends_at:'2026-10-20T13:00:00'}),booking(2,{starts_at:'2026-10-21T18:00:00',ends_at:'2026-10-21T20:00:00'})]});
});

test('second API page is evaluated rather than showing a falsely unreserved table',async()=>{
  const rows=Array.from({length:500},(_,i)=>booking(i+1,{table_id:999,status:'CANCELLED'}));rows.push(booking(501));
  await fixture(async f=>{
    assert.ok(badge(find((await f.load()).body,'article')[0]));
    assert.deepEqual(f.calls.filter(x=>x.startsWith('/api/reservations')),['/api/reservations?date=2026-10-20&limit=500&offset=0','/api/reservations?date=2026-10-20&limit=500&offset=500']);
  },{reservations:rows});
});

test('API page failure rejects the floor load instead of using an incomplete reservation list',async()=>{
  await fixture(async f=>{
    await assert.rejects(f.load(),/Synthetic read failure/);
  },{reservations:Array.from({length:501},(_,i)=>booking(i+1)),failOffset:500});
});

test('order and ADMIN settings actions retain table IDs and role restrictions',async()=>{
  for(const admin of [false,true])await fixture(async f=>{
    const cards=find((await f.load()).body,'article');
    assert.deepEqual(buttons(cards[0]).map(b=>b.textContent),admin?['Sipariş Aç','Masa Ayarları','Rezervasyon Oluştur']:['Sipariş Aç','Rezervasyon Oluştur']);
    await buttons(cards[0])[0].events.click();assert.deepEqual(f.effects[0],['createOrder',1]);
    await buttons(cards[1])[1].events.click();assert.equal(f.state.paymentGroup,'table:2');assert.equal(f.state.paymentOrder,null);
    assert.equal(f.effects.find(e=>e[0]==='navigate')[3],'/payments?table_id=2');
    if(admin){await buttons(cards[0])[1].events.click();assert.equal(f.effects.at(-1)[1],'/tables/1');assert.equal(f.effects.at(-1)[2],'PATCH');}
  },{admin,tables:[tableRow(1),tableRow(2,{is_occupied:1})],reservations:[booking()]});
});

test('occupied table modal lists only its own multiple orders and closes without navigation',async()=>{
 const orders=[{order_id:101,table_id:1,status:'OPEN',total_amount:'10',paid_amount:'0',balance_due:'10'},
  {order_id:102,table_id:1,status:'BILLED',total_amount:'20',paid_amount:'5',balance_due:'15'},
  {order_id:201,table_id:2,status:'OPEN',total_amount:'10',paid_amount:'0',balance_due:'10'}];
 await fixture(async f=>{
  const card=find((await f.load()).body,'article')[0];
  await buttons(card).find(b=>b.textContent==='Siparişi Görüntüle').events.click();
  assert.equal(f.roots['editor-dialog'].open,true);assert.equal(f.roots['dialog-title'].textContent,'Masa 11 · Aktif Siparişler');
  const body=f.roots['dialog-body'];assert.ok(body.textContent.includes('Synthetic item 101'));assert.ok(body.textContent.includes('Synthetic item 102'));assert.ok(!body.textContent.includes('Synthetic item 201'));
  assert.ok(body.textContent.includes('Ödenen Tutar'));assert.ok(body.textContent.includes('15,00'));assert.equal(find(body,'img').length,2);
  assert.equal(f.effects.some(e=>e[0]==='navigate'),false);
  find(body,'button').find(b=>b.textContent==='Kapat').events.click();assert.equal(f.roots['editor-dialog'].open,false);
 },{tables:[tableRow(1,{is_occupied:1}),tableRow(2,{is_occupied:1})],orders});
});

test('modal has explicit empty items and API failure/retry states',async()=>{
 await fixture(async f=>{
  let fail=true;const realFetch=globalThis.fetch;
  globalThis.fetch=async(url,options)=>url.startsWith('/api/tables/1/orders')&&fail?{status:503,ok:false,json:async()=>({error:{message:'Synthetic failure'}})}:realFetch(url,options);
  const card=find((await f.load()).body,'article')[0];await buttons(card)[0].events.click();
  assert.ok(f.roots['dialog-body'].textContent.includes('Siparişler yüklenemedi: Synthetic failure'));
  fail=false;await find(f.roots['dialog-body'],'button').find(b=>b.textContent==='Yeniden Dene').events.click();
  assert.ok(f.roots['dialog-body'].textContent.includes('henüz ürün bulunmuyor'));
 },{tables:[tableRow(1,{is_occupied:1})],orders:[{order_id:101,table_id:1,status:'OPEN',total_amount:'0',paid_amount:'0',balance_due:'0',items:[]}]});
});

test('modal rejects mismatched table details instead of showing another table products',async()=>{
 await fixture(async f=>{
  f.context.request=async()=>({order_id:101,table_id:2,items:[{item_name:'Wrong table item'}]});
  const card=find((await f.load()).body,'article')[0];await buttons(card)[0].events.click();
  assert.ok(f.roots['dialog-body'].textContent.includes('eşleşmiyor'));assert.ok(!f.roots['dialog-body'].textContent.includes('Wrong table item'));
 },{tables:[tableRow(1,{is_occupied:1})]});
});

test('fresh floor load reflects closed orders without losing reservation information',async()=>{
 const tables=[tableRow(1,{is_occupied:1})];
 await fixture(async f=>{
  assert.equal(statusText(find((await f.load()).body,'article')[0]),'Durum: Dolu');
  tables[0].is_occupied=0;
  const card=find((await f.load()).body,'article')[0];assert.equal(statusText(card),'Durum: Boş');assert.equal(badge(card).textContent,'Rezerve');assert.equal(buttons(card)[0].textContent,'Sipariş Aç');
 },{tables,reservations:[booking()]});
});
