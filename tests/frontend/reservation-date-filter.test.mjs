// Offline bookings render tests: actual list helper, synthetic DOM and mocked fetch only.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import {el,button,all} from '../../backend/app/static/js/core.js';

const source=fs.readFileSync(new URL('../../backend/app/static/js/dashboard.js',import.meta.url),'utf8');
const filterSource=source.slice(source.indexOf('function reservationDateFilter('),source.indexOf('async function floor()'));
const bookingsSource=filterSource+source.slice(source.indexOf('async function bookings()'),source.indexOf('async function createOrder('));
class NodeDouble{
  constructor(tag,text=''){Object.assign(this,{tag,text,children:[],attrs:{},events:{},value:''});}
  append(...nodes){this.children.push(...nodes);}
  setAttribute(key,value){this.attrs[key]=value;}
  addEventListener(key,value){this.events[key]=value;}
  reportValidity(){return this.valid!==false;}
  get textContent(){return this.text+this.children.map(c=>c.textContent).join('');}
}
const find=(node,tag)=>[...(node.tag===tag?[node]:[]),...node.children.flatMap(n=>find(n,tag))];
async function fixture(run,{admin=false,date='',pageSize=0}={}){
  const saved={fetch:globalThis.fetch,document:globalThis.document,Node:globalThis.Node};
  const calls=[],tableRows=[],state={reservationDate:date};let renders=0;
  globalThis.Node=NodeDouble;
  globalThis.document={createElement:t=>new NodeDouble(t),createTextNode:s=>new NodeDouble('#text',s)};
  globalThis.fetch=async(url,options)=>{
    assert.equal(options.method,'GET');calls.push(url);
    const u=new URL(url,'http://offline.invalid');let data=[];
    if(u.pathname==='/api/reservations'){
      const offset=Number(u.searchParams.get('offset'));
      data=pageSize&&offset===0?Array.from({length:500},(_,i)=>({reservation_id:i,customer_id:1,table_id:1,starts_at:'2026-10-20T12:00:00',ends_at:'2026-10-20T14:00:00',party_size:2,status:'COMPLETED'})):[];
      if(pageSize&&offset===500)data=[{reservation_id:500,customer_id:1,table_id:1,starts_at:'2026-10-20T12:00:00',ends_at:'2026-10-20T14:00:00',party_size:2,status:'COMPLETED'}];
    }else if(u.pathname==='/api/customers')data=[{customer_id:1,first_name:'Synthetic',last_name:'Customer'}];
    else if(u.pathname==='/api/tables')data=[{table_id:1,table_number:11,is_active:1}];
    else assert.fail('Unexpected API endpoint');
    return {status:200,ok:true,json:async()=>({data})};
  };
  const context={state,admin,el,button,all,encodeURIComponent,Map,Promise,
    name:r=>`${r.first_name} ${r.last_name}`,timeLabel:v=>v,status:v=>v,
    table:(headers,rows)=>{tableRows.push(rows);return el('div',{},rows.length?'Rows':'Empty');},
    render:()=>{renders++;},go:p=>el('a',{href:`/${p}`},p)};
  vm.createContext(context);
  const load=()=>vm.runInContext(bookingsSource+';bookings()',context);
  try{await run({load,calls,state,tableRows,get renders(){return renders;}});}
  finally{Object.assign(globalThis,saved);}
}

test('ADMIN and STAFF get the same labelled date and clear controls',async()=>{
  for(const admin of [false,true])await fixture(async f=>{
    const view=await f.load(),input=find(view.body,'input')[0],label=find(view.body,'label')[0];
    assert.equal(input.attrs.type,'date');assert.equal(label.attrs.for,input.attrs.id);
    assert.equal(input.attrs.min,'1000-01-01');assert.equal(input.attrs.max,'9999-12-30');
    assert.equal(find(view.body,'button')[0].disabled,true);
    assert.equal(view.actions.length,admin?3:2);
  },{admin});
});

test('selecting a date rerenders and sends backend date filtering',async()=>{
  await fixture(async f=>{
    const view=await f.load(),input=find(view.body,'input')[0];input.value='2026-10-20';input.events.change();
    assert.equal(f.state.reservationDate,'2026-10-20');assert.equal(f.renders,1);
    const filtered=await f.load();assert.equal(find(filtered.body,'input')[0].value,'2026-10-20');
    assert.ok(f.calls.includes('/api/reservations?date=2026-10-20&limit=500&offset=0'));
  });
});

test('clearing a selected date restores the original unfiltered request',async()=>{
  await fixture(async f=>{
    const view=await f.load(),clear=find(view.body,'button')[0];assert.equal(clear.disabled,false);
    clear.events.click();assert.equal(f.state.reservationDate,'');assert.equal(f.renders,1);
    await f.load();assert.ok(f.calls.includes('/api/reservations?limit=500&offset=0'));
  },{date:'2026-10-20'});
});

test('invalid native date input does not change state or reload',async()=>{
  await fixture(async f=>{
    const input=find((await f.load()).body,'input')[0];input.value='bad';input.valid=false;input.events.change();
    assert.equal(f.state.reservationDate,'');assert.equal(f.renders,0);
  });
});

test('empty results retain usable filter controls',async()=>{
  await fixture(async f=>{
    const view=await f.load();assert.equal(f.tableRows[0].length,0);
    assert.equal(find(view.body,'input')[0].value,'2035-01-01');
    assert.equal(find(view.body,'button')[0].disabled,false);
  },{date:'2035-01-01'});
});

test('date filter is retained on every list page and all rows render',async()=>{
  await fixture(async f=>{
    await f.load();assert.equal(f.tableRows[0].length,501);
    assert.deepEqual(f.calls.filter(u=>u.startsWith('/api/reservations')),['/api/reservations?date=2026-10-20&limit=500&offset=0','/api/reservations?date=2026-10-20&limit=500&offset=500']);
  },{date:'2026-10-20',pageSize:501});
});
