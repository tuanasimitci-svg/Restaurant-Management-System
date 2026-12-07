import {itemName} from '../../backend/app/static/js/i18n.js';
import {payableLines,clampSelection,selectionDollars,selectionItems,allRemaining,paidNote} from '../../backend/app/static/js/item-payments.js';
import {searchText} from '../../backend/app/static/js/menu-management.js';
import {setExchangeRate,exchangeRate,currencySymbol,displayAmountInput,paymentDollars} from '../../backend/app/static/js/core.js';
import {translatedMap,translatedLabels} from '../../backend/app/static/js/i18n.js';
import {categoryLabel,menuMedia} from '../../backend/app/static/js/menu-management.js';
import {t as trText,language,locale} from '../../backend/app/static/js/i18n.js';
// No server or database: exercise shared renderers with the real paginated list helper.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import {el,button,all,addDays,request,table,panel,empty,money,cents,infoDialog,closeDialog,dialogIsBusy,dayMonth,icon,segmented,nowStamp,clock,elapsedLabel,toggleClass,sumAmounts,sheetFocus,dotStatus,detailPanel,panelRow,listView,phoneLabel,phoneHref,dayShort,weekdayShort,buttonClass} from '../../backend/app/static/js/core.js';

import {lineAmount} from '../../backend/app/static/js/order-management.js';
const source=fs.readFileSync(new URL('../../backend/app/static/js/dashboard.js',import.meta.url),'utf8');
const renderers=source.slice(source.indexOf('function reservationDayLabel('),source.indexOf('async function createOrder('));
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
// Masalar renders equal tiles (<button>) plus a detail panel (view.aside) instead of cards.
const tilesOf=view=>find(view.body,'button').filter(n=>String(n.className).includes('table-tile'));
const reserved=tile=>tile.attrs['data-reserved']==='true';
const statusText=tile=>find(tile,'span').find(n=>n.textContent.startsWith('Status: ')).textContent.split(',')[0];
const inActions=(view,tag)=>Array.from(view.actions).flatMap(node=>find(node,tag));
const panelButtons=view=>find(view.aside,'button').filter(b=>b.textContent);
const panelButton=(view,text)=>panelButtons(view).find(b=>b.textContent===text);
const openTile=(view,index)=>tilesOf(view)[index].events.click();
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
  const context={translatedMap,translatedLabels,payableLines,clampSelection,selectionDollars,selectionItems,allRemaining,paidNote,itemName,searchText,setExchangeRate,exchangeRate,currencySymbol,displayAmountInput,paymentDollars,categoryLabel,menuMedia,trText,language,locale,dotStatus,detailPanel,panelRow,listView,phoneLabel,phoneHref,dayShort,weekdayShort,buttonClass,sheetFocus,toggleClass,sumAmounts,lineAmount,dayMonth,icon,segmented,nowStamp,clock,elapsedLabel,editOrder:async()=>{},admin,state,el,button,all,request,panel,empty,money,cents,infoDialog,closeDialog,dialogIsBusy,label:(text,value)=>el('div',{},text,value),addDays,Intl,Date:FixedDate,Promise,Map,encodeURIComponent,
    today:()=>day,timeLabel:v=>v,name:r=>`${r.first_name} ${r.last_name}`,status:v=>v,
    table,go:p=>el('a',{href:`/${p}`},p),
    render:()=>{renders++;},createOrder:async id=>effects.push(['createOrder',id]),
    location:{},history:{pushState:(...args)=>effects.push(['navigate',...args])},
    numeric:()=>({}),checkbox:()=>({}),formDialog:(title,specs,row,submit)=>submit({capacity:6,is_active:true}),
    confirmDialog:(title,description,onConfirm)=>{effects.push(['confirm',title]);return onConfirm();},
    mutate:async(...args)=>effects.push(['mutate',...args])};
  vm.createContext(context);vm.runInContext(renderers,context);
  const load=()=>vm.runInContext('floor()',context),loadBookings=()=>vm.runInContext('bookings()',context);
  try{await run({load,loadBookings,calls,effects,state,context,roots,get renders(){return renders;}});}
  finally{Object.assign(globalThis,saved);}
}

test('CONFIRMED and SEATED get a text marker for both roles; no booking stays normal',async()=>{
  for(const admin of [false,true])await fixture(async f=>{
    const tiles=tilesOf(await f.load());
    assert.deepEqual(tiles.map(reserved),[true,true,false]);
    for(const tile of tiles.slice(0,2)){
      assert.ok(tile.className.includes('is-reserved'));
      assert.ok(find(tile,'span').some(n=>n.textContent.includes(', reserved')));
    }
    assert.equal(statusText(tiles[0]),'Status: Free');
  },{admin,tables:[tableRow(1),tableRow(2),tableRow(3)],reservations:[booking(),booking(2,{table_id:2,status:'SEATED'})]});
});

test('cancelled, completed and no-show reservations do not reserve a table',async()=>{
  await fixture(async f=>{
    for(const tile of tilesOf(await f.load()))assert.equal(reserved(tile),false);
  },{tables:[tableRow(1),tableRow(2),tableRow(3)],reservations:['CANCELLED','COMPLETED','NO_SHOW'].map((status,i)=>booking(i+1,{table_id:i+1,status}))});
});

test('day overlap includes overnight bookings but excludes both midnight boundary non-overlaps',async()=>{
  await fixture(async f=>{
    assert.deepEqual(tilesOf(await f.load()).map(reserved),[true,false,false,false]);
  },{ignoreDate:true,tables:[1,2,3,4].map(id=>tableRow(id)),reservations:[
    booking(1,{starts_at:'2026-10-19T23:00:00',ends_at:'2026-10-20T01:00:00'}),
    booking(2,{table_id:2,starts_at:'2026-10-19T23:00:00',ends_at:'2026-10-20T00:00:00'}),
    booking(3,{table_id:3,starts_at:'2026-10-21T00:00:00',ends_at:'2026-10-21T01:00:00'}),
    booking(4,{table_id:4,starts_at:'2026-10-22T18:00:00',ends_at:'2026-10-22T20:00:00'})]});
});

test('inactive table keeps its inactive state and has no daily marker or order action',async()=>{
  for(const admin of [false,true])await fixture(async f=>{
    const view=await f.load(),tile=tilesOf(view)[0];
    assert.ok(tile.className.includes('is-inactive'));assert.ok(!tile.className.includes('is-reserved'));
    assert.equal(reserved(tile),false);assert.equal(statusText(tile),'Status: Out of service');
    await openTile(view,0);
    assert.deepEqual(panelButtons(view).map(b=>b.textContent),admin?['Table settings']:[]);
  },{admin,tables:[tableRow(1,{is_active:0})],reservations:[booking()]});
});

test('orders determine Dolu; seated reservations remain separate and prevent order creation',async()=>{
  await fixture(async f=>{
    const view=await f.load(),tiles=tilesOf(view);
    assert.equal(statusText(tiles[0]),'Status: Occupied');
    await openTile(view,0);assert.ok(panelButton(view,'Prepare bill'));
    assert.equal(statusText(tiles[1]),'Status: Free');
    await openTile(view,1);assert.equal(panelButton(view,'Open order').disabled,true);
    for(const tile of tiles)assert.equal(reserved(tile),true);
  },{tables:[tableRow(1,{is_occupied:1}),tableRow(2,{has_seated_party:1})],reservations:[booking(),booking(2,{table_id:2,status:'SEATED'})]});
});

test('changing date updates markers and shares selection with the bookings screen',async()=>{
  await fixture(async f=>{
    const view=await f.load();assert.ok(reserved(tilesOf(view)[0]));
    const input=inActions(view,'input')[0];input.value='2026-10-21';input.events.change();assert.equal(f.renders,1);
    const next=await f.load();assert.equal(reserved(tilesOf(next)[0]),false);
    assert.equal(find((await f.loadBookings()).body,'input')[0].value,'2026-10-21');
    assert.ok(f.calls.includes('/api/reservations?date=2026-10-21&limit=500&offset=0'));
  },{reservations:[booking()]});
});

test('empty shared date shows today on floor and on the bookings screen',async()=>{
  await fixture(async f=>{
    const view=await f.load();assert.ok(reserved(tilesOf(view)[0]));assert.equal(f.state.reservationDate,'');
    assert.equal(inActions(view,'input')[0].value,'');
    assert.deepEqual(inActions(view,'button').map(b=>b.textContent),['Today']);
    await f.loadBookings();assert.ok(f.calls.includes(`/api/reservations?date=${f.context.today()}&limit=500&offset=0`));assert.equal(f.state.reservationDate,'');
  },{date:'',reservations:[booking()]});
});

test('clearing a future date restores today indicators and preserves shared empty state',async()=>{
  await fixture(async f=>{
    const view=await f.load();assert.equal(reserved(tilesOf(view)[0]),false);
    const clear=inActions(view,'button').find(b=>b.textContent==='Today');clear.events.click();
    assert.equal(f.state.reservationDate,'');assert.ok(reserved(tilesOf(await f.load())[0]));
  },{date:'2026-10-21',reservations:[booking()]});
});

test('future daily reservation does not erase current reservation status',async()=>{
  await fixture(async f=>{
    const tile=tilesOf(await f.load())[0];
    assert.equal(statusText(tile),'Status: Free');assert.equal(reserved(tile),true);
    assert.ok(f.calls.includes('/api/reservations?date=2026-10-20&limit=500&offset=0'));
    assert.ok(f.calls.includes('/api/reservations?date=2026-10-21&limit=500&offset=0'));
  },{date:'2026-10-21',reservations:[booking(1,{starts_at:'2026-10-20T11:00:00',ends_at:'2026-10-20T13:00:00'}),booking(2,{starts_at:'2026-10-21T18:00:00',ends_at:'2026-10-21T20:00:00'})]});
});

test('second API page is evaluated rather than showing a falsely unreserved table',async()=>{
  const rows=Array.from({length:500},(_,i)=>booking(i+1,{table_id:999,status:'CANCELLED'}));rows.push(booking(501));
  await fixture(async f=>{
    assert.ok(reserved(tilesOf(await f.load())[0]));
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
    const view=await f.load();
    await openTile(view,0);
    assert.deepEqual(panelButtons(view).map(b=>b.textContent),admin?['Open order','New reservation','Table settings']:['Open order','New reservation']);
    await panelButton(view,'Open order').events.click();assert.deepEqual(f.effects[0],['createOrder',1]);
    await openTile(view,1);
    await panelButton(view,'Take payment').events.click();assert.equal(f.state.paymentGroup,'table:2');assert.equal(f.state.paymentOrder,null);
    assert.equal(f.effects.find(e=>e[0]==='navigate')[3],'/payments?table_id=2');
    if(admin){await openTile(view,0);await panelButton(view,'Table settings').events.click();assert.equal(f.effects.at(-1)[1],'/tables/1');assert.equal(f.effects.at(-1)[2],'PATCH');}
  },{admin,tables:[tableRow(1),tableRow(2,{is_occupied:1})],reservations:[booking()],orders:[{order_id:102,table_id:2,status:'BILLED',total_amount:'10.00',paid_amount:'0',balance_due:'10.00'}]});
});

test('occupied table panel lists only its own multiple orders and closes without navigation',async()=>{
 const orders=[{order_id:101,table_id:1,status:'OPEN',total_amount:'10',paid_amount:'0',balance_due:'10'},
  {order_id:102,table_id:1,status:'BILLED',total_amount:'20',paid_amount:'5',balance_due:'15'},
  {order_id:201,table_id:2,status:'OPEN',total_amount:'10',paid_amount:'0',balance_due:'10'}];
 await fixture(async f=>{
  const view=await f.load();await openTile(view,0);
  assert.equal(view.aside.hidden,false);assert.ok(view.aside.textContent.includes('Table 11'));
  const text=view.aside.textContent;assert.ok(text.includes('Synthetic item 101'));assert.ok(text.includes('Synthetic item 102'));assert.ok(!text.includes('Synthetic item 201'));
  assert.ok(text.includes('Paid'));assert.ok(text.includes('15.00'));assert.equal(find(view.aside,'img').length,0);
  assert.equal(f.effects.some(e=>e[0]==='navigate'),false);
  find(view.aside,'button').find(b=>b.attrs['aria-label']==='Close panel').events.click();assert.equal(view.aside.hidden,true);
 },{tables:[tableRow(1,{is_occupied:1}),tableRow(2,{is_occupied:1})],orders});
});

test('panel has explicit empty items and API failure/retry states',async()=>{
 await fixture(async f=>{
  let fail=true;const realFetch=globalThis.fetch;
  globalThis.fetch=async(url,options)=>url.startsWith('/api/tables/1/orders')&&fail?{status:503,ok:false,json:async()=>({error:{message:'Synthetic failure'}})}:realFetch(url,options);
  const view=await f.load();await openTile(view,0);
  assert.ok(view.aside.textContent.includes('Could not load orders: Synthetic failure'));
  fail=false;await panelButton(view,'Try again').events.click();
  assert.ok(view.aside.textContent.includes('No items on this order yet'));
 },{tables:[tableRow(1,{is_occupied:1})],orders:[{order_id:101,table_id:1,status:'OPEN',total_amount:'0',paid_amount:'0',balance_due:'0',items:[]}]});
});

test('panel rejects mismatched table details instead of showing another table products',async()=>{
 await fixture(async f=>{
  f.context.request=async()=>({order_id:101,table_id:2,items:[{item_name:'Wrong table item'}]});
  const view=await f.load();await openTile(view,0);
  assert.ok(view.aside.textContent.includes('do not match'));assert.ok(!view.aside.textContent.includes('Wrong table item'));
 },{tables:[tableRow(1,{is_occupied:1})]});
});

test('fresh floor load reflects closed orders without losing reservation information',async()=>{
 const tables=[tableRow(1,{is_occupied:1})];
 await fixture(async f=>{
  assert.equal(statusText(tilesOf(await f.load())[0]),'Status: Occupied');
  tables[0].is_occupied=0;
  const view=await f.load(),tile=tilesOf(view)[0];assert.equal(statusText(tile),'Status: Free');assert.equal(reserved(tile),true);
  await openTile(view,0);assert.equal(panelButtons(view)[0].textContent,'Open order');
 },{tables,reservations:[booking()]});
});

test('status filter hides other tiles and shows a count per status',async()=>{
  await fixture(async f=>{
    const view=await f.load(),tiles=tilesOf(view),seg=find(view.body,'div').find(n=>n.attrs.role==='group');
    const labels=find(seg,'button').map(b=>b.textContent);
    assert.deepEqual(labels,['All4','Occupied1','Free1','Reserved1','Out of service1']);
    find(seg,'button').find(b=>b.textContent.startsWith('Occupied')).events.click();
    assert.deepEqual(tiles.map(t=>Boolean(t.hidden)),[false,true,true,true]);assert.equal(f.state.tableFilter,'occupied');
    assert.equal(find(seg,'button').find(b=>b.textContent.startsWith('Occupied')).attrs['aria-pressed'],'true');
    find(seg,'button').find(b=>b.textContent.startsWith('All')).events.click();
    assert.deepEqual(tiles.map(t=>Boolean(t.hidden)),[false,false,false,false]);
  },{tables:[tableRow(1,{is_occupied:1}),tableRow(2),tableRow(3),tableRow(4,{is_active:0})],reservations:[booking(1,{table_id:3})]});
});

test('selecting a tile marks it pressed, Escape hook closes the panel and selection survives a reload',async()=>{
  await fixture(async f=>{
    const view=await f.load(),tiles=tilesOf(view);
    await openTile(view,1);
    assert.equal(tiles[1].attrs['aria-pressed'],'true');assert.ok(tiles[1].className.includes('is-selected'));assert.equal(tiles[0].attrs['aria-pressed'],'false');
    assert.equal(f.state.selectedTable,2);assert.equal(typeof f.state.closePanel,'function');
    const again=await f.load();await new Promise(r=>setImmediate(r));
    assert.equal(again.aside.hidden,false);assert.ok(again.aside.textContent.includes('Table 12'));
    f.state.closePanel();assert.equal(again.aside.hidden,true);assert.equal(f.state.selectedTable,null);assert.equal(f.state.closePanel,null);
  },{tables:[tableRow(1),tableRow(2)]});
});

test('occupied tile derives elapsed time, waiter, bill amount and the Hesap marker from orders',async()=>{
  const opened=nowStamp(new Date(Date.now()-42*60000));
  const orders=[{order_id:101,table_id:1,status:'BILLED',ordered_at:opened,order_employee_name:'Yusuf Kılıç',total_amount:'530.00',paid_amount:'100.00',balance_due:'430.00'},
   {order_id:102,table_id:2,status:'OPEN',ordered_at:opened,total_amount:'172.50',paid_amount:'0',balance_due:'172.50'}];
  await fixture(async f=>{
    const tiles=tilesOf(await f.load());
    assert.ok(tiles[0].textContent.includes('42 min · Yusuf'));assert.ok(tiles[0].textContent.includes('$530.00'));
    assert.ok(find(tiles[0],'span').some(n=>n.className==='tile-bill'&&n.textContent==='Bill'));
    assert.ok(tiles[1].textContent.includes('$172.50'));assert.ok(!find(tiles[1],'span').some(n=>n.className==='tile-bill'));
    assert.ok(!tiles[1].textContent.includes('·'),'no waiter name without order_employee_name (STAFF)');
  },{tables:[tableRow(1,{is_occupied:1}),tableRow(2,{is_occupied:1})],orders});
});

test('reserved tile shows the next booking time, surname and party size',async()=>{
  await fixture(async f=>{
    const tile=tilesOf(await f.load())[0];
    assert.ok(tile.className.includes('is-reserved'));assert.ok(tile.textContent.includes('18:00 · Customer'));assert.ok(tile.textContent.includes('2 guests'));
  },{reservations:[booking()]});
});

test('open order offers Hesabı hazırla and Ürün ekle; a billed order offers only Ödeme al',async()=>{
  await fixture(async f=>{
    const view=await f.load();
    await openTile(view,0);
    const prepare=panelButton(view,'Prepare bill');assert.ok(prepare.className.includes('primary'));
    assert.ok(panelButton(view,'Add items'));assert.equal(panelButton(view,'Take payment'),undefined);
    await prepare.events.click();assert.deepEqual(structuredClone(f.effects.slice(-2)),[['confirm','Prepare bill'],['mutate','/orders/101/bill','POST',{}]]);
    await openTile(view,1);
    const pay=panelButton(view,'Take payment');assert.ok(pay.className.includes('primary'));
    assert.equal(panelButton(view,'Prepare bill'),undefined);assert.equal(panelButton(view,'Add items'),undefined);
  },{tables:[tableRow(1,{is_occupied:1}),tableRow(2,{is_occupied:1})],orders:[
    {order_id:101,table_id:1,status:'OPEN',total_amount:'10.00',paid_amount:'0',balance_due:'10.00'},
    {order_id:102,table_id:2,status:'BILLED',total_amount:'20.00',paid_amount:'5.00',balance_due:'15.00'}]});
});

test('a billed table offers Pay by items, which opens the same bill on Payments with By items selected',async()=>{
  await fixture(async f=>{
    const view=await f.load();
    await openTile(view,0);
    const byItems=panelButton(view,'Pay by items');assert.ok(byItems,'billed bill with unpaid lines offers Pay by items');
    assert.ok(byItems.className.includes('secondary'));
    await byItems.events.click();
    assert.equal(f.state.paymentMode,'items');assert.equal(f.state.paymentGroup,'table:2');
    assert.deepEqual(structuredClone(f.effects.at(-1)),['navigate',{},'','/payments?table_id=2']);
    await openTile(view,1);
    assert.ok(panelButton(view,'Take payment'));assert.equal(panelButton(view,'Pay by items'),undefined,'every line already paid by item');
  },{tables:[tableRow(2,{is_occupied:1}),tableRow(3,{is_occupied:1})],orders:[
    {order_id:102,table_id:2,status:'BILLED',total_amount:'20.00',paid_amount:'5.00',balance_due:'15.00'},
    {order_id:103,table_id:3,status:'BILLED',total_amount:'20.00',paid_amount:'10.00',balance_due:'10.00',
     items:[{line_number:1,item_name:'Paid item',quantity:2,unit_price:'5.00',line_total:'10.00',paid_quantity:2,remaining_quantity:0}]}]});
});
