import {itemName} from '../../backend/app/static/js/i18n.js';
import {payableLines,clampSelection,selectionDollars,selectionItems,allRemaining,paidNote} from '../../backend/app/static/js/item-payments.js';
import {searchText} from '../../backend/app/static/js/menu-management.js';
import {setExchangeRate,exchangeRate,currencySymbol,displayAmountInput,paymentDollars} from '../../backend/app/static/js/core.js';
import {translatedMap,translatedLabels} from '../../backend/app/static/js/i18n.js';
import {categoryLabel,menuMedia} from '../../backend/app/static/js/menu-management.js';
import {t as trText,language,locale} from '../../backend/app/static/js/i18n.js';
// Real formDialog/request helpers; synthetic DOM and intercepted fetch, no live services.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import {lineAmount} from '../../backend/app/static/js/order-management.js';
import {el,button,all,addDays,timeLabel,request,formDialog,closeDialog,dialogIsBusy,dayMonth,icon,segmented,nowStamp,clock,elapsedLabel,toggleClass,sumAmounts,sheetFocus,dotStatus,detailPanel,panelRow,listView,phoneLabel,phoneHref,dayShort,weekdayShort,buttonClass,empty} from '../../backend/app/static/js/core.js';

const source=fs.readFileSync(new URL('../../backend/app/static/js/dashboard.js',import.meta.url),'utf8');
const helpers=source.slice(source.indexOf('const name='),source.indexOf('async function mutate('));
const customerFieldsSource=source.slice(source.indexOf('const customerSpecs='),source.indexOf('function newCustomer('));
const renderers=source.slice(source.indexOf('function reservationDayLabel('),source.indexOf('async function createOrder('));
const date='2026-10-20';
const openEdit=async view=>{descendants(view.body).find(n=>n.tag==='button'&&n.attrs?.class==='row-link'||n.className==='row-link').events.click({});descendants(view.aside).find(n=>n.tag==='button'&&n.textContent==='Edit reservation').events.click();};
const descendants=n=>[n,...n.children.flatMap(descendants)];
class NodeDouble{
  constructor(tag,text=''){Object.assign(this,{tag,text,children:[],attrs:{},events:{},disabled:false,open:false});this.value='';}
  append(...nodes){for(const node of nodes)node.parentNode=this;this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=[];this.text='';this.append(...nodes);}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,v){this.events[k]=v;}
  get value(){return this.rawValue;}set value(v){this.rawValue=String(v);}
  get textContent(){return this.text+this.children.map(c=>c.textContent).join('');}
  set textContent(v){this.text=String(v);this.children=[];}
  closest(selector){let n=this;while(n){if(selector.startsWith('.')&&(n.className||'').split(' ').includes(selector.slice(1)))return n;n=n.parentNode;}return null;}
  get options(){return this.children.filter(n=>n.tag==='option');}
  get selectedOptions(){return this.options.filter(n=>n.value===this.value);}
  querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
  querySelectorAll(selector){return descendants(this).slice(1).filter(n=>{
    if(selector.startsWith('[name='))return n.attrs.name===selector.slice(6,-1);
    if(selector.startsWith('.'))return (n.className||'').split(' ').includes(selector.slice(1));
    const match=selector.match(/^([a-z]+)\[type=["']?([^"'\]]+)["']?\]$/);
    return match?n.tag===match[1]&&n.attrs.type===match[2]:n.tag===selector;
  });}
  reportValidity(){
    if(this.tag==='form')return descendants(this).filter(n=>['input','select'].includes(n.tag)).every(n=>n.reportValidity());
    if(this.disabled)return true;
    if(this.required&&!this.value)return false;
    if(this.attrs.type==='number'&&this.value)return Number.isFinite(Number(this.value))&&Number(this.value)>=Number(this.attrs.min??-Infinity)&&Number(this.value)<=Number(this.attrs.max??Infinity);
    if(this.attrs.type==='email'&&this.value)return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.value);
    return true;
  }
  showModal(){this.open=true;}close(){this.open=false;}
}
class FixedDate extends Date{constructor(...args){super(...(args.length?args:['2026-10-19T22:30:00Z']));}}
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const turn=()=>new Promise(resolve=>setImmediate(resolve));
const response=(data,status=200)=>({status,ok:status<400,json:async()=>({data})});
async function fixture(run,{admin=false,selectedDate=date,capacity=4}={}){
  const saved={fetch:globalThis.fetch,document:globalThis.document,Node:globalThis.Node};
  const roots=Object.fromEntries(['editor-dialog','dialog-body','dialog-title','dialog-close'].map(id=>[id,new NodeDouble('div')]));
  const get=id=>roots[id]||Object.values(roots).flatMap(descendants).find(n=>n.attrs.id===id)||null;
  const document={createElement:t=>new NodeDouble(t),createElementNS:(_,t)=>new NodeDouble(t),createTextNode:s=>new NodeDouble('#text',s),getElementById:get,
    querySelector:s=>s==='meta[name="csrf-token"]'?{content:'synthetic-test-csrf'}:roots['dialog-body'].querySelector(s)};
  globalThis.Node=NodeDouble;globalThis.document=document;
  const tables=[{table_id:31,table_number:101,capacity,is_active:1},{table_id:32,table_number:102,capacity:6,is_active:1},{table_id:33,table_number:103,capacity:4,is_active:0}];
  const customers=[{customer_id:51,first_name:'Synthetic',last_name:'Customer'}];
  const existing={reservation_id:77,table_id:31,customer_id:51,starts_at:'2026-10-22T17:00:00',ends_at:'2026-10-22T19:00:00',party_size:2,status:'CONFIRMED'};
  const reservations=[existing];
  const calls=[],toasts=[];const control={readGate:null,postGate:null,failReads:false,failPost:false};let renders=0;
  globalThis.fetch=async(url,options)=>{
    calls.push({url,method:options.method,body:options.body?JSON.parse(options.body):undefined,csrf:options.headers['X-CSRF-Token']});
    const path=new URL(url,'http://offline.invalid').pathname;
    if(options.method!=='GET'){
      assert.ok(path==='/api/reservations'||path==='/api/reservations/77');assert.ok(['POST','PATCH'].includes(options.method));
      if(control.postGate)await control.postGate.promise;
      if(control.failPost)return {status:409,ok:false,json:async()=>({error:{message:'Synthetic overlap'}})};
      const payload=JSON.parse(options.body);
      if(options.method==='POST'){
        let customerId=payload.customer_id;
        if(payload.new_customer){customerId=52;customers.push({...payload.new_customer,customer_id:customerId});}
        const {new_customer,...fields}=payload;reservations.push({...fields,customer_id:customerId,reservation_id:88,status:'CONFIRMED'});
        return response(reservations.at(-1),201);
      }
      return response({...existing,...payload},200);
    }
    if(path==='/api/customers'||path==='/api/tables'){
      if(control.readGate)await control.readGate.promise;
      if(control.failReads)return {status:503,ok:false,json:async()=>({error:{message:'Synthetic read error'}})};
      return response(path==='/api/tables'?tables:customers);
    }
    if(path.endsWith('/availability'))return response({available:true,conflicting_reservations:[]});
    if(path==='/api/reservations')return response(reservations);
    assert.fail('Unexpected request '+url);
  };
  const state={reservationDate:selectedDate,reservationOpening:false,generation:0};
  const context={translatedMap,translatedLabels,payableLines,clampSelection,selectionDollars,selectionItems,allRemaining,paidNote,itemName,searchText,setExchangeRate,exchangeRate,currencySymbol,displayAmountInput,paymentDollars,categoryLabel,menuMedia,trText,language,locale,empty,dotStatus,detailPanel,panelRow,listView,phoneLabel,phoneHref,dayShort,weekdayShort,buttonClass,sheetFocus,toggleClass,sumAmounts,lineAmount,dayMonth,icon,segmented,nowStamp,clock,elapsedLabel,editOrder:async()=>{},state,admin,el,button,all,addDays,timeLabel,request,formDialog,dialogIsBusy,document,Intl,Date:FixedDate,Promise,Map,encodeURIComponent,
    today:()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul'}).format(new FixedDate()),
    titles:{customers:'Customers',reservations:'Reservations'},toast:(...a)=>toasts.push(a),
    table:(headers,rows)=>el('div',{},rows.flat()),status:v=>v,
    render:async()=>{renders++;},createOrder:async()=>{},location:{pathname:'/tables'},history:{pushState:()=>{}}};
  context.mutate=async(path,method,body)=>{await request(path,{method,body});await context.render();};
  vm.createContext(context);vm.runInContext(helpers+customerFieldsSource+renderers,context);
  const load=()=>vm.runInContext('floor()',context),bookings=()=>vm.runInContext('bookings()',context);
  const reserve=(id=31,trigger=null)=>context.reserveTable(id,trigger);
  const field=name=>roots['dialog-body'].querySelector(`[name=${name}]`);
  const writes=()=>calls.filter(c=>c.method!=='GET');
  const submit=()=>roots['dialog-body'].querySelector('form').events.submit({preventDefault(){}});
  try{await run({roots,calls,toasts,control,state,tables,customers,existing,context,load,bookings,reserve,field,writes,submit,get renders(){return renders;}});}
  finally{await turn();if(!dialogIsBusy())closeDialog();Object.assign(globalThis,saved);}
}

test('ADMIN and STAFF table action opens the existing form with table/date/capacity and no writes',async()=>{
  for(const admin of [false,true])await fixture(async f=>{
    const view=await f.load(),tiles=descendants(view.body).filter(n=>n.tag==='button'&&String(n.className).includes('table-tile'));
    await tiles[0].events.click();
    const action=descendants(view.aside).find(n=>n.tag==='button'&&n.textContent==='New reservation');
    assert.ok(action);await action.events.click({currentTarget:action});await turn();
    assert.equal(f.roots['editor-dialog'].open,true);assert.equal(f.roots['dialog-title'].textContent,'New reservation');
    assert.equal(f.field('table_id').value,'31');assert.equal(f.field('day').value,date);assert.equal(f.field('endday').value,date);
    assert.equal(f.field('new_email'),null);assert.equal(f.field('email'),null);
    assert.ok(f.roots['dialog-body'].textContent.includes('Table 101 · 4 guests'));
    for(const name of ['customer_id','party_size','start','end'])assert.ok(f.field(name));
    assert.equal(f.writes().length,0);assert.equal(action.disabled,false);
    await tiles[2].events.click();
    assert.equal(descendants(view.aside).some(n=>n.tag==='button'&&n.textContent==='New reservation'),false);
  },{admin});
});

test('empty selected date defaults to Istanbul today even when UTC is yesterday',async()=>{
  await fixture(async f=>{await f.reserve();assert.equal(f.field('day').value,'2026-10-20');assert.equal(f.state.reservationDate,'');},{selectedDate:''});
});

test('one-person capacity keeps the selected table valid',async()=>{
  await fixture(async f=>{await f.reserve();await turn();assert.equal(f.field('table_id').value,'31');assert.equal(f.field('party_size').value,'1');},{capacity:1});
});

test('table and dates remain editable; submit preserves the existing reservation POST shape',async()=>{
  await fixture(async f=>{
    await f.reserve();await turn();f.field('table_id').value='32';f.field('customer_id').value='51';
    f.field('day').value='2026-10-23';f.field('endday').value='2026-10-24';f.field('start').value='23:00';f.field('end').value='01:00';
    assert.equal(f.field('table_id').disabled,false);await f.submit();
    assert.equal(f.writes().length,1);assert.deepEqual(f.writes()[0].body,{customer_id:51,party_size:2,table_id:32,starts_at:'2026-10-23T23:00:00',ends_at:'2026-10-24T01:00:00'});
    assert.equal(f.writes()[0].csrf,'synthetic-test-csrf');assert.equal(f.state.reservationDate,date);assert.equal(f.renders,1);
  });
});

test('cancel closes without sending a reservation',async()=>{
  await fixture(async f=>{await f.reserve();await turn();const cancel=descendants(f.roots['dialog-body']).find(n=>n.tag==='button'&&n.textContent==='Cancel');cancel.events.click();assert.equal(f.roots['editor-dialog'].open,false);assert.equal(f.writes().length,0);});
});

test('real formDialog suppresses duplicate submit while POST is pending',async()=>{
  await fixture(async f=>{
    await f.reserve();await turn();f.field('customer_id').value='51';f.control.postGate=deferred();
    const first=f.submit();assert.equal(dialogIsBusy(),true);await f.submit();assert.equal(f.writes().length,1);
    assert.equal(f.roots['dialog-close'].disabled,true);closeDialog();assert.equal(f.roots['editor-dialog'].open,true);
    f.control.postGate.resolve();await first;assert.equal(dialogIsBusy(),false);assert.equal(f.roots['editor-dialog'].open,false);
  });
});

test('missing customer, invalid party size and reversed times cannot send a reservation',async()=>{
  await fixture(async f=>{
    await f.reserve();await turn();await f.submit();assert.equal(f.writes().length,0);
    f.field('customer_id').value='51';f.field('party_size').value='0';await f.submit();assert.equal(f.writes().length,0);
    f.field('party_size').value='2';f.field('end').value='17:00';await f.submit();
    assert.equal(f.writes().length,0);assert.ok(f.roots['dialog-body'].querySelector('.form-error').textContent.includes('end time'));
  });
});

test('server conflict stays visible and releases save controls without automatic resubmission',async()=>{
  await fixture(async f=>{
    await f.reserve();await turn();f.field('customer_id').value='51';f.control.failPost=true;await f.submit();
    assert.equal(f.writes().length,1);assert.equal(f.roots['editor-dialog'].open,true);
    assert.equal(dialogIsBusy(),false);assert.equal(f.roots['dialog-close'].disabled,false);
    assert.ok(f.roots['dialog-body'].querySelector('.form-error').textContent.includes('Synthetic overlap'));
  });
});

test('loading guard suppresses duplicate form opening and recovers after read failure',async()=>{
  await fixture(async f=>{
    f.control.readGate=deferred();const first=f.reserve();await f.reserve();
    assert.equal(f.calls.filter(c=>c.url.startsWith('/api/customers')).length,1);
    f.control.failReads=true;f.control.readGate.resolve();await first;assert.equal(f.state.reservationOpening,false);
    assert.equal(f.roots['editor-dialog'].open,false);assert.ok(f.toasts.length);
    f.control.readGate=null;f.control.failReads=false;await f.reserve();assert.equal(f.roots['editor-dialog'].open,true);
  });
});

test('missing or inactive selected table cannot open the reservation form',async()=>{
  await fixture(async f=>{await f.reserve(33);await f.reserve(999);assert.equal(f.roots['editor-dialog'].open,false);assert.equal(f.writes().length,0);assert.equal(f.toasts.length,2);});
});

test('list editing still uses original values and PATCH for ADMIN and STAFF',async()=>{
  for(const admin of [false,true])await fixture(async f=>{
    const view=await f.bookings();await openEdit(view);await turn();
    assert.equal(f.roots['dialog-title'].textContent,'Edit reservation');assert.equal(f.field('table_id').value,'31');
    assert.equal(f.field('day').value,'2026-10-22');assert.equal(f.field('start').value,'17:00');assert.equal(f.field('customer_id').value,'51');
    assert.equal(f.field('new_email'),null);assert.equal(f.field('email'),null);
    await f.submit();assert.equal(f.writes()[0].method,'PATCH');assert.equal(f.writes()[0].url,'/api/reservations/77');
  },{admin});
});

test('new customer mode submits exactly one customer method for ADMIN and STAFF',async()=>{
  for(const admin of [false,true])await fixture(async f=>{
    await f.reserve();await turn();
    assert.equal(f.field('new_first_name').disabled,true);assert.equal(f.field('new_first_name').closest('.field').hidden,true);
    f.field('customer_mode').value='new';f.field('customer_mode').events.change();
    assert.equal(f.field('customer_id').disabled,true);assert.equal(f.field('new_first_name').required,true);
    assert.equal(f.field('new_phone').required,false);assert.equal(f.field('new_email'),null);
    assert.deepEqual(descendants(f.roots['dialog-body']).filter(n=>n.attrs.name?.startsWith('new_')).map(n=>n.attrs.name),['new_first_name','new_last_name','new_phone']);
    f.field('new_first_name').value='Synthetic';f.field('new_last_name').value='NewCustomer';
    await f.submit();const payload=f.writes()[0].body;
    assert.equal(Object.hasOwn(payload,'customer_id'),false);
    assert.deepEqual(payload.new_customer,{first_name:'Synthetic',last_name:'NewCustomer',phone:null});
    assert.equal(f.writes()[0].url,'/api/reservations');assert.equal(f.writes()[0].method,'POST');
    assert.equal(f.writes().length,1);assert.equal(f.renders,1);
    assert.ok((await f.bookings()).body.textContent.includes('Synthetic NewCustomer'));
    assert.equal(f.writes().some(c=>c.url==='/api/customers'),false);
  },{admin});
});

test('switching back to existing customer excludes all entered new-customer fields',async()=>{
  await fixture(async f=>{
    await f.reserve();await turn();const mode=f.field('customer_mode');mode.value='new';mode.events.change();
    f.field('new_first_name').value='Unused';f.field('new_last_name').value='Unused';mode.value='existing';mode.events.change();
    assert.equal(f.field('customer_id').disabled,false);assert.equal(f.field('new_first_name').disabled,true);
    f.field('customer_id').value='51';await f.submit();
    const payload=f.writes()[0].body;assert.equal(payload.customer_id,51);assert.equal(Object.hasOwn(payload,'new_customer'),false);
    assert.equal(Object.keys(payload).some(k=>k.startsWith('new_')||k==='customer_mode'),false);
  });
});

test('new customer required names prevent invalid submissions without an email field',async()=>{
  await fixture(async f=>{
    await f.reserve();await turn();f.field('customer_mode').value='new';f.field('customer_mode').events.change();
    await f.submit();assert.equal(f.writes().length,0);
    assert.equal(f.field('new_email'),null);
    f.field('new_last_name').value='Customer';f.field('new_first_name').value='   ';await f.submit();assert.equal(f.writes().length,0);
    assert.ok(f.roots['dialog-body'].querySelector('.form-error').textContent.includes('first and last name'));
  });
});

test('new customer duplicate submit and cancellation retain shared form protections',async()=>{
  await fixture(async f=>{
    await f.reserve();await turn();f.field('customer_mode').value='new';f.field('customer_mode').events.change();
    f.field('new_first_name').value='Synthetic';f.field('new_last_name').value='Customer';
    descendants(f.roots['dialog-body']).find(n=>n.tag==='button'&&n.textContent==='Cancel').events.click();
    assert.equal(f.writes().length,0);
    await f.reserve();await turn();f.field('customer_mode').value='new';f.field('customer_mode').events.change();
    f.field('new_first_name').value='Synthetic';f.field('new_last_name').value='Customer';f.control.postGate=deferred();
    const pending=f.submit();await f.submit();assert.equal(f.writes().length,1);
    f.control.postGate.resolve();await pending;assert.equal(dialogIsBusy(),false);
  });
});

test('editing keeps existing-customer PATCH without exposing a new-customer mode',async()=>{
  await fixture(async f=>{
    const view=await f.bookings();await openEdit(view);await turn();
    assert.equal(f.field('customer_mode'),null);assert.equal(f.field('new_first_name'),null);
    await f.submit();assert.equal(f.writes()[0].method,'PATCH');assert.equal(Object.hasOwn(f.writes()[0].body,'new_customer'),false);
  });
});

test('new customer contact fields are sent after trimming and conflict preserves the form',async()=>{
  await fixture(async f=>{
    await f.reserve();await turn();f.field('customer_mode').value='new';f.field('customer_mode').events.change();
    f.field('new_first_name').value=' Synthetic ';f.field('new_last_name').value=' Customer ';
    f.field('new_phone').value=' synthetic-phone ';
    f.control.failPost=true;await f.submit();
    assert.deepEqual(f.writes()[0].body.new_customer,{first_name:'Synthetic',last_name:'Customer',phone:'synthetic-phone'});
    assert.equal(f.customers.length,1);assert.equal(f.roots['editor-dialog'].open,true);
    assert.equal(f.field('customer_mode').value,'new');assert.equal(f.field('new_first_name').disabled,false);
    assert.equal(dialogIsBusy(),false);assert.equal(f.writes().length,1);
    assert.ok(f.roots['dialog-body'].querySelector('.form-error').textContent.includes('Synthetic overlap'));
  });
});

test('standalone customer creation retains the optional email input',async()=>{
  await fixture(async f=>{
    const standalone=source.slice(source.indexOf('function newCustomer('),source.indexOf('async function overview('));
    vm.runInContext(standalone+'newCustomer();',f.context);
    assert.equal(f.roots['dialog-title'].textContent,'New customer');
    assert.equal(f.field('email').attrs.type,'email');assert.equal(f.field('email').required,false);
    assert.equal(f.writes().length,0);
  },{admin:true});
});
