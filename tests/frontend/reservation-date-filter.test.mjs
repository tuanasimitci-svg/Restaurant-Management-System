import {itemName} from '../../backend/app/static/js/i18n.js';
import {payableLines,clampSelection,selectionDollars,selectionItems,allRemaining,paidNote} from '../../backend/app/static/js/item-payments.js';
import {searchText} from '../../backend/app/static/js/menu-management.js';
import {setExchangeRate,exchangeRate,currencySymbol,displayAmountInput,paymentDollars} from '../../backend/app/static/js/core.js';
import {translatedMap,translatedLabels} from '../../backend/app/static/js/i18n.js';
import {categoryLabel,menuMedia} from '../../backend/app/static/js/menu-management.js';
import {t as trText,language,locale} from '../../backend/app/static/js/i18n.js';
// Offline Reservations screen tests: real list/panel helpers, synthetic DOM and mocked fetch only.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import {el,button,buttonClass,all,icon,addDays,dayShort,weekday,weekdayShort,clock,elapsedLabel,segmented,toggleClass,dotStatus,detailPanel,panelRow,listView,phoneLabel,phoneHref,empty} from '../../backend/app/static/js/core.js';

const source=fs.readFileSync(new URL('../../backend/app/static/js/dashboard.js',import.meta.url),'utf8');
const dayControlSource=source.slice(source.indexOf('function reservationDayLabel('),source.indexOf('// Masalar day control'));
const bookingsSource=dayControlSource+source.slice(source.indexOf('function reservationStatus('),source.indexOf('async function createOrder('));
const TODAY='2026-10-20',NOW=`${TODAY}T15:00:00`;
class NodeDouble{
  constructor(tag,text=''){Object.assign(this,{tag,text,children:[],attrs:{},events:{},value:''});}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=[...nodes];}
  setAttribute(key,value){this.attrs[key]=value;}
  getAttribute(key){return this.attrs[key];}
  addEventListener(key,value){this.events[key]=value;}
  reportValidity(){return this.valid!==false;}
  get textContent(){return this.text+this.children.map(c=>c.textContent).join('');}
}
const find=(node,tag)=>[...(node.tag===tag?[node]:[]),...node.children.flatMap(n=>find(n,tag))];
const byText=(node,tag,text)=>find(node,tag).find(n=>n.textContent===text);
const byLabel=(node,label)=>find(node,'button').find(n=>n.attrs['aria-label']===label);
const reservation=(id,starts,ends,status='CONFIRMED',extra={})=>({reservation_id:id,customer_id:1,table_id:1,starts_at:`${TODAY}T${starts}:00`,ends_at:`${TODAY}T${ends}:00`,party_size:2,status,...extra});
async function fixture(run,{admin=false,date='',rows=null,allRows=null,pageSize=0}={}){
  const saved={fetch:globalThis.fetch,document:globalThis.document,Node:globalThis.Node};
  const calls=[],edits=[],confirms=[],state={reservationDate:date};let renders=0;
  globalThis.Node=NodeDouble;
  globalThis.document={createElement:t=>new NodeDouble(t),createElementNS:(_,t)=>new NodeDouble(t),createTextNode:s=>new NodeDouble('#text',s)};
  globalThis.fetch=async(url,options)=>{
    assert.equal(options.method,'GET');calls.push(url);
    const u=new URL(url,'http://offline.invalid');let data=[];
    if(u.pathname==='/api/reservations'){
      const offset=Number(u.searchParams.get('offset'));
      if(pageSize)data=offset===0?Array.from({length:500},(_,i)=>reservation(i,'12:00','14:00','COMPLETED')):offset===500?[reservation(500,'12:00','14:00','COMPLETED')]:[];
      else if(offset===0)data=(u.searchParams.has('date')?rows:(allRows??rows))??[];
    }else if(u.pathname==='/api/customers')data=[{customer_id:1,first_name:'Synthetic',last_name:'Customer',phone:'+905324187730',email:null}];
    else if(u.pathname==='/api/tables')data=[{table_id:1,table_number:11,is_active:1,capacity:4}];
    else assert.fail('Unexpected API endpoint');
    return {status:200,ok:true,json:async()=>({data})};
  };
  const context={translatedMap,translatedLabels,payableLines,clampSelection,selectionDollars,selectionItems,allRemaining,paidNote,itemName,searchText,setExchangeRate,exchangeRate,currencySymbol,displayAmountInput,paymentDollars,categoryLabel,menuMedia,trText,language,locale,state,admin,el,button,buttonClass,all,icon,addDays,dayShort,weekday,weekdayShort,clock,elapsedLabel,segmented,toggleClass,dotStatus,detailPanel,panelRow,listView,phoneLabel,phoneHref,empty,
    encodeURIComponent,Map,Promise,today:()=>TODAY,nowStamp:()=>NOW,cancelReservationOpening:()=>{},
    name:r=>`${r.first_name} ${r.last_name}`,render:()=>{renders++;},
    editReservation:(row,customers,tables,initial)=>edits.push({row,initial}),
    confirmDialog:(title,description,onConfirm,variant)=>confirms.push({title,description,variant}),mutate:async()=>{}};
  vm.createContext(context);
  const load=()=>vm.runInContext(bookingsSource+';bookings()',context);
  try{await run({load,calls,state,edits,confirms,get renders(){return renders;}});}
  finally{Object.assign(globalThis,saved);}
}
const dataRows=view=>find(view.body,'tbody')[0]?.children.filter(tr=>!String(tr.className).includes('group-row'))||[];

test('ADMIN and STAFF get the same day control and a single primary action',async()=>{
  for(const admin of [false,true])await fixture(async f=>{
    const view=await f.load(),input=find(view.body,'input')[0];
    assert.equal(input.attrs.type,'date');assert.equal(input.attrs['aria-label'],'Reservation date');
    assert.equal(input.attrs.min,'1000-01-01');assert.equal(input.attrs.max,'9999-12-30');
    assert.ok(byLabel(view.body,'Previous day'));assert.ok(byLabel(view.body,'Next day'));
    assert.ok(find(view.body,'button').some(b=>b.textContent==='Today, 20 Oct'));
    assert.deepEqual(Array.from(view.actions,a=>a.textContent),['New reservation']);
  },{admin});
});

test('previous and next day change the shared date; returning to today clears it',async()=>{
  await fixture(async f=>{
    let view=await f.load();byLabel(view.body,'Next day').events.click();
    assert.equal(f.state.reservationDate,'2026-10-21');assert.equal(f.renders,1);
    view=await f.load();assert.ok(find(view.body,'button').some(b=>b.textContent==='Tomorrow, 21 Oct'));
    byLabel(view.body,'Previous day').events.click();assert.equal(f.state.reservationDate,'');assert.equal(f.renders,2);
  });
});

test('selecting a date rerenders and sends backend date filtering',async()=>{
  await fixture(async f=>{
    const view=await f.load(),input=find(view.body,'input')[0];input.value='2026-10-25';input.events.change();
    assert.equal(f.state.reservationDate,'2026-10-25');assert.equal(f.renders,1);
    const filtered=await f.load();assert.equal(find(filtered.body,'input')[0].value,'2026-10-25');
    assert.ok(f.calls.includes('/api/reservations?date=2026-10-25&limit=500&offset=0'));
  });
});

test('an empty shared date always loads today for the day tabs',async()=>{
  await fixture(async f=>{
    await f.load();
    assert.deepEqual(f.calls.filter(u=>u.startsWith('/api/reservations?date')),[`/api/reservations?date=${TODAY}&limit=500&offset=0`]);
  });
});

test('invalid native date input does not change state or reload',async()=>{
  await fixture(async f=>{
    const input=find((await f.load()).body,'input')[0];input.value='bad';input.valid=false;input.events.change();
    assert.equal(f.state.reservationDate,'');assert.equal(f.renders,0);
  });
});

test('empty days keep the day control usable',async()=>{
  await fixture(async f=>{
    const view=await f.load();assert.equal(find(view.body,'tbody').length,0);
    assert.ok(view.body.textContent.includes('No reservations on this day'));
    assert.equal(find(view.body,'input')[0].value,'2035-01-01');assert.ok(byLabel(view.body,'Next day'));
  },{date:'2035-01-01'});
});

test('every list page is requested for the selected day and all rows render',async()=>{
  await fixture(async f=>{
    const view=await f.load();assert.equal(dataRows(view).length,501);
    assert.deepEqual(f.calls.filter(u=>u.startsWith('/api/reservations?date')),['/api/reservations?date=2026-10-20&limit=500&offset=0','/api/reservations?date=2026-10-20&limit=500&offset=500']);
  },{date:'2026-10-20',pageSize:501});
});

test('rows are sorted by start time, tabs count statuses and the Now line sits before the first later booking',async()=>{
  const rows=[reservation(3,'19:00','21:00'),reservation(1,'12:00','13:30','COMPLETED'),reservation(2,'14:00','16:00','SEATED'),reservation(4,'20:00','22:00','CANCELLED')];
  await fixture(async f=>{
    const view=await f.load(),body=find(view.body,'tbody')[0].children;
    assert.deepEqual(body.map(tr=>tr.textContent.slice(0,13)),['12:00 – 13:30','14:00 – 16:00','Now · 15:00','19:00 – 21:00','20:00 – 22:00']);
    const tabs=find(view.body,'div').find(n=>n.attrs['aria-label']==='Filter by status');
    assert.deepEqual(tabs.children.map(b=>b.textContent),['All4','Upcoming1','Seated1','Completed1','No-show0','Cancelled1']);
    assert.ok(String(body[4].className).includes('is-muted'));
    byText(tabs,'button','Upcoming1').events.click();assert.equal(f.state.reservationStatus,'CONFIRMED');
    const filtered=await f.load();assert.deepEqual(dataRows(filtered).map(tr=>tr.textContent.slice(0,13)),['19:00 – 21:00']);
  },{rows});
});

test('the Now line is not shown on other days',async()=>{
  await fixture(async f=>{
    const view=await f.load();assert.equal(view.body.textContent.includes('Now ·'),false);
  },{date:'2026-10-21',rows:[reservation(1,'12:00','13:00')].map(r=>({...r,starts_at:'2026-10-21T12:00:00',ends_at:'2026-10-21T13:00:00'}))});
});

test('opening a confirmed row shows details, contact link and edit/cancel actions',async()=>{
  for(const admin of [false,true])await fixture(async f=>{
    const view=await f.load();find(dataRows(view)[0],'button')[0].events.click({currentTarget:null});
    const panel=view.aside;assert.equal(panel.hidden,false);
    const text=panel.textContent;
    for(const part of ['Synthetic Customer','Table 11 · 2 guests','Confirmed','19:00 – 21:00','in 4 h','+90 532 418 77 30'])assert.ok(text.includes(part),part);
    assert.equal(find(panel,'a').find(a=>a.textContent==='+90 532 418 77 30').attrs.href,'tel:+905324187730');
    assert.equal(Boolean(find(panel,'a').find(a=>a.textContent==='View customer')),admin);
    byText(panel,'button','Edit reservation').events.click();assert.equal(f.edits[0].row.reservation_id,3);
    byText(panel,'button','Cancel reservation').events.click();assert.equal(f.confirms[0].variant,'danger');
    assert.equal(f.state.reservation,3);
  },{admin,rows:[reservation(3,'19:00','21:00')]});
});

test('reservations that cannot be changed show no edit or cancel buttons',async()=>{
  await fixture(async f=>{
    const view=await f.load();
    for(const tr of dataRows(view)){find(tr,'button')[0].events.click({});
      assert.equal(byText(view.aside,'button','Edit reservation'),undefined);assert.equal(byText(view.aside,'button','Cancel reservation'),undefined);}
  },{rows:[reservation(1,'12:00','13:00','COMPLETED'),reservation(2,'13:00','14:00','SEATED'),reservation(3,'16:00','17:00','CANCELLED'),reservation(4,'11:00','12:00','NO_SHOW')]});
});

test('new reservation starts on the selected day',async()=>{
  await fixture(async f=>{
    const view=await f.load();view.actions[0].events.click();
    assert.equal(f.edits[0].row,null);assert.equal(f.edits[0].initial.day,'2026-10-23');
  },{date:'2026-10-23'});
});

// Upcoming: every confirmed reservation from now on, across days, grouped by day.
const at=(id,dayValue,starts,ends,status='CONFIRMED')=>({...reservation(id,starts,ends,status),starts_at:`${dayValue}T${starts}:00`,ends_at:`${dayValue}T${ends}:00`});
const ACROSS=[at(1,'2026-10-19','19:00','21:00'),at(2,TODAY,'12:00','14:00'),at(3,TODAY,'18:00','20:00'),at(4,TODAY,'19:00','21:00','CANCELLED'),
  at(5,'2026-10-21','13:00','15:00'),at(6,'2026-10-24','20:00','22:00'),at(7,'2026-10-21','12:30','14:00','CANCELLED'),at(8,TODAY,'13:00','15:30','SEATED')];
const upcomingView=async f=>{f.state.reservationStatus='CONFIRMED';return f.load();};
test('Upcoming lists confirmed reservations from now on, across days, without past or cancelled ones',async()=>{
  await fixture(async f=>{
    const view=await upcomingView(f);
    assert.deepEqual(dataRows(view).map(tr=>tr.textContent.slice(0,13)),['18:00 – 20:00','13:00 – 15:00','20:00 – 22:00']);
    assert.equal(view.body.textContent.includes('Now ·'),false);
  },{rows:ACROSS.filter(r=>r.starts_at.startsWith(TODAY)),allRows:ACROSS});
});
test('Upcoming groups by day: Today, Tomorrow, then the weekday name',async()=>{
  await fixture(async f=>{
    const view=await upcomingView(f),body=find(view.body,'tbody')[0].children;
    assert.deepEqual(body.filter(tr=>String(tr.className).includes('group-row')).map(tr=>tr.textContent),['Today · 20 Oct','Tomorrow · 21 Oct','Saturday · 24 Oct']);
    const list=find(view.body,'ul')[0];
    assert.deepEqual(list.children.filter(li=>String(li.className).includes('order-list-group')).map(li=>li.textContent),['Today · 20 Oct','Tomorrow · 21 Oct','Saturday · 24 Oct']);
  },{rows:ACROSS.filter(r=>r.starts_at.startsWith(TODAY)),allRows:ACROSS});
});
test('Upcoming keeps the day control visible but disabled, and counts all future reservations',async()=>{
  await fixture(async f=>{
    const view=await upcomingView(f);
    assert.equal(byLabel(view.body,'Previous day').disabled,true);assert.equal(byLabel(view.body,'Next day').disabled,true);
    assert.equal(find(view.body,'input')[0].disabled,true);
    const tabs=find(view.body,'div').find(n=>n.attrs['aria-label']==='Filter by status');
    assert.equal(tabs.children[1].textContent,'Upcoming3');
    byText(tabs,'button','All4').events.click();assert.equal(f.state.reservationStatus,'all');
    const day=await f.load();
    assert.equal(byLabel(day.body,'Previous day').disabled,false);assert.equal(find(day.body,'input')[0].disabled,false);
  },{rows:ACROSS.filter(r=>r.starts_at.startsWith(TODAY)),allRows:ACROSS});
});
test('the other tabs still show only the selected day, with that day\'s counts',async()=>{
  await fixture(async f=>{
    const view=await f.load(),tabs=find(view.body,'div').find(n=>n.attrs['aria-label']==='Filter by status');
    assert.deepEqual(tabs.children.map(b=>b.textContent),['All4','Upcoming3','Seated1','Completed0','No-show0','Cancelled1']);
    assert.deepEqual(dataRows(view).map(tr=>tr.textContent.slice(0,13)),['12:00 – 14:00','13:00 – 15:30','18:00 – 20:00','19:00 – 21:00']);
    f.state.reservationStatus='CANCELLED';
    const cancelled=await f.load();assert.deepEqual(dataRows(cancelled).map(tr=>tr.textContent.slice(0,13)),['19:00 – 21:00']);
  },{rows:ACROSS.filter(r=>r.starts_at.startsWith(TODAY)),allRows:ACROSS});
});
