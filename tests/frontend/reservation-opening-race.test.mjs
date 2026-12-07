import {itemName} from '../../backend/app/static/js/i18n.js';
import {payableLines,clampSelection,selectionDollars,selectionItems,allRemaining,paidNote} from '../../backend/app/static/js/item-payments.js';
import {searchText} from '../../backend/app/static/js/menu-management.js';
import {setExchangeRate,exchangeRate,currencySymbol,displayAmountInput,paymentDollars} from '../../backend/app/static/js/core.js';
import {translatedMap,translatedLabels} from '../../backend/app/static/js/i18n.js';
import {categoryLabel,menuMedia} from '../../backend/app/static/js/menu-management.js';
import {t as trText,language,locale} from '../../backend/app/static/js/i18n.js';
// Delayed API responses exercise actual opening, render, navigation and cancel hooks offline.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import {el,button,all,addDays,timeLabel,request,icon,dayMonth,dayShort,weekdayShort} from '../../backend/app/static/js/core.js';

const source=fs.readFileSync(new URL('../../backend/app/static/js/dashboard.js',import.meta.url),'utf8');
const helpers=source.slice(source.indexOf('const name='),source.indexOf('async function mutate('));
const customerSpecs=source.slice(source.indexOf('const customerSpecs='),source.indexOf('function newCustomer('));
const renderers=source.slice(source.indexOf('function reservationDayLabel('),source.indexOf('async function createOrder('));
const renderSource=source.slice(source.indexOf('async function render()'),source.indexOf('const mobile='));
const keyboard=source.slice(source.indexOf("document.addEventListener('keydown'"),source.indexOf("document.getElementById('dialog-close').addEventListener"));
const closeHooks=source.slice(source.indexOf("document.getElementById('dialog-close').addEventListener"),source.indexOf("document.getElementById('logout').addEventListener"));
const navigation=source.slice(source.indexOf("document.addEventListener('click',e=>"),source.indexOf("request('/health')"));
const descendants=n=>[n,...n.children.flatMap(descendants)];
class NodeDouble{
  constructor(tag,text=''){Object.assign(this,{tag,text,children:[],attrs:{},events:{},disabled:false,open:false,value:'',classList:{contains:()=>false}});}
  append(...nodes){for(const node of nodes)node.parentNode=this;this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=[];this.text='';this.append(...nodes);}
  remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(n=>n!==this);this.parentNode=null;}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,v){this.events[k]=v;}
  get textContent(){return this.text+this.children.map(c=>c.textContent).join('');}
  set textContent(v){this.text=String(v);this.children=[];}
  get options(){return this.children.filter(n=>n.tag==='option');}
  get selectedOptions(){return this.options.filter(n=>n.value===this.value);}
  closest(selector){let n=this;while(n){if(selector==='a'&&n.tag==='a')return n;if(selector.startsWith('.')&&(n.className||'').split(' ').includes(selector.slice(1)))return n;n=n.parentNode;}return null;}
  querySelector(selector){return descendants(this).find(n=>selector.startsWith('[name=')?n.attrs.name===selector.slice(6,-1):n.tag===selector)||null;}
  reportValidity(){return true;}focus(){}close(){this.open=false;}
}
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const turn=()=>new Promise(resolve=>setImmediate(resolve));
const response=data=>({status:200,ok:true,json:async()=>({data})});
async function fixture(run,{admin=false}={}){
  const saved={fetch:globalThis.fetch,document:globalThis.document,Node:globalThis.Node};
  const roots=Object.fromEntries(['editor-dialog','dialog-body','dialog-title','dialog-close','page-actions','page-body','page-title','breadcrumb-page','sidebar','mobile-toggle','content'].map(id=>[id,new NodeDouble('div')]));
  const document={events:{},createElement:t=>new NodeDouble(t),createElementNS:(_,t)=>new NodeDouble(t),createTextNode:s=>new NodeDouble('#text',s),
    getElementById:id=>roots[id]||null,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(k,v){this.events[k]=v;}};
  globalThis.document=document;globalThis.Node=NodeDouble;
  const queues={'/api/customers':[],'/api/tables':[]},calls=[],forms=[],toasts=[];
  const tables=[{table_id:1,table_number:11,capacity:4,is_active:1},{table_id:2,table_number:12,capacity:6,is_active:1}];
  const customers=[{customer_id:1,first_name:'Synthetic',last_name:'Customer'}];
  function batch(){
    const c=deferred(),t=deferred();queues['/api/customers'].push(c.promise);queues['/api/tables'].push(t.promise);
    return {finish(){c.resolve(response(customers));t.resolve(response(tables));},fail(){c.resolve({status:503,ok:false,json:async()=>({error:{message:'Synthetic failure'}})});t.resolve(response(tables));}};
  }
  globalThis.fetch=async(url,options)=>{
    assert.equal(options.method,'GET','Opening or cancelling must never write');calls.push(url);
    const path=new URL(url,'http://offline.invalid').pathname;
    if(path.endsWith('/availability'))return response({available:true,conflicting_reservations:[]});
    assert.ok(queues[path]?.length,'Unexpected or duplicate request '+path);return queues[path].shift();
  };
  const state={reservationDate:'2026-10-20',generation:0,reservationOpening:false,reservationRequest:null};
  const window={events:{},addEventListener(k,v){this.events[k]=v;}};
  const context={translatedMap,translatedLabels,payableLines,clampSelection,selectionDollars,selectionItems,allRemaining,paidNote,itemName,searchText,setExchangeRate,exchangeRate,currencySymbol,displayAmountInput,paymentDollars,categoryLabel,menuMedia,trText,language,locale,icon,dayMonth,dayShort,weekdayShort,state,admin,document,window,el,button,all,addDays,timeLabel,request,Intl,Date,Promise,Map,URL,encodeURIComponent,
    location:{pathname:'/tables',origin:'http://offline.invalid'},titles:{tables:'Tables',orders:'Orders',reservations:'Reservations',customers:'Customers'},
    today:()=> '2026-10-20',dialogIsBusy:()=>false,closeNav:()=>{},toast:(...args)=>toasts.push(args),
    closeDialog:()=>roots['editor-dialog'].close(),errors:e=>el('p',{},e.message),
    formDialog(title,specs,initial,onSave){
      forms.push({title,specs,initial,onSave});roots['dialog-title'].textContent=title;roots['editor-dialog'].open=true;
      const fields=specs.map(spec=>{const input=new NodeDouble('input');input.attrs.name=spec.name;input.value=String(initial[spec.name]??'');input.required=Boolean(spec.required);
        if(spec.options){input.tag='select';input.append(...spec.options.map(([value,label])=>{const o=new NodeDouble('option',label);o.value=String(value);return o;}));}
        const wrapper=new NodeDouble('div');wrapper.className='field';wrapper.append(input);return wrapper;});
      roots['dialog-body'].replaceChildren(...fields);
    }};
  context.history={pushState:(obj,title,path)=>{context.location.pathname=path;}};
  vm.createContext(context);vm.runInContext(helpers+customerSpecs+renderers+renderSource+keyboard+closeHooks+navigation,context);
  const emptyView=async()=>({actions:[],body:el('p',{},'Synthetic page')});
  context.floor=emptyView;context.ordersPage=emptyView;context.bookings=emptyView;
  const trigger=()=>button('New reservation',()=>{});
  const open=(id=1,node=trigger())=>({promise:context.reserveTable(id,node),trigger:node});
  try{await run({context,state,roots,document,window,batch,open,forms,calls,toasts,trigger,tables,customers});}
  finally{Object.assign(globalThis,saved);}
}

test('normal opening captures table and date for ADMIN and STAFF without writes',async()=>{
  for(const admin of [false,true])await fixture(async f=>{
    const batch=f.batch(),op=f.open();assert.equal(op.trigger.disabled,true);
    batch.finish();await op.promise;await turn();
    assert.equal(f.forms.length,1);assert.equal(f.forms[0].initial.table_id,1);assert.equal(f.forms[0].initial.day,'2026-10-20');
    assert.equal(f.state.reservationOpening,false);assert.equal(op.trigger.disabled,false);assert.equal(op.trigger.textContent,'New reservation');
    assert.equal(f.roots['page-actions'].children.length,0);
  },{admin});
});

test('actual render invalidates pending opening on navigation and returning to the same page',async()=>{
  await fixture(async f=>{
    const batch=f.batch(),op=f.open();f.context.location.pathname='/orders';await f.context.render();
    assert.equal(op.trigger.disabled,false);f.context.location.pathname='/tables';await f.context.render();
    batch.finish();await op.promise;assert.equal(f.forms.length,0);assert.equal(f.state.reservationRequest,null);
  });
});

test('actual link navigation and popstate invalidate the request',async()=>{
  await fixture(async f=>{
    const batch=f.batch(),op=f.open();const link=new NodeDouble('a');link.href='http://offline.invalid/orders';
    f.document.events.click({target:link,button:0,preventDefault(){}});await turn();
    assert.equal(f.context.location.pathname,'/orders');f.context.location.pathname='/tables';await f.window.events.popstate();
    batch.finish();await op.promise;assert.equal(f.forms.length,0);
  });
});

test('changing date away and back invalidates the original request',async()=>{
  await fixture(async f=>{
    const batch=f.batch(),op=f.open();const controls=f.context.reservationDayControl(f.state.reservationDate);
    const input=descendants(controls).find(n=>n.tag==='input');input.value='2026-10-21';input.events.change();await turn();
    assert.equal(op.trigger.disabled,false);input.value='2026-10-20';input.events.change();await turn();
    batch.finish();await op.promise;assert.equal(f.forms.length,0);
  });
});

test('moving to another day invalidates opening and restores controls immediately',async()=>{
  await fixture(async f=>{
    const batch=f.batch(),op=f.open(),controls=f.context.reservationDayControl(f.state.reservationDate);
    descendants(controls).find(n=>n.tag==='button'&&n.attrs['aria-label']==='Previous day').events.click();await turn();
    assert.equal(f.state.reservationDate,'2026-10-19');assert.equal(op.trigger.disabled,false);
    batch.finish();await op.promise;assert.equal(f.forms.length,0);
  });
});

test('two different table selections: old completion cannot clear the newer pending operation',async()=>{
  await fixture(async f=>{
    const a=f.batch(),first=f.open(1),b=f.batch(),second=f.open(2);
    assert.equal(first.trigger.disabled,false);assert.equal(second.trigger.disabled,true);
    a.finish();await first.promise;assert.equal(f.forms.length,0);assert.equal(f.state.reservationOpening,true);assert.equal(second.trigger.disabled,true);
    b.finish();await second.promise;assert.equal(f.forms[0].initial.table_id,2);assert.equal(f.forms.length,1);
  });
});

test('late old response cannot overwrite a newer already-open form',async()=>{
  await fixture(async f=>{
    const a=f.batch(),first=f.open(1),b=f.batch(),second=f.open(2);b.finish();await second.promise;
    const title=f.roots['dialog-title'].textContent;a.finish();await first.promise;
    assert.equal(f.forms.length,1);assert.equal(f.forms[0].initial.table_id,2);assert.equal(f.roots['dialog-title'].textContent,title);
  });
});

test('late old error cannot toast or release newer controls',async()=>{
  await fixture(async f=>{
    const a=f.batch(),first=f.open(1),b=f.batch(),second=f.open(2);a.fail();await first.promise;
    assert.equal(f.toasts.length,0);assert.equal(f.state.reservationOpening,true);assert.equal(second.trigger.disabled,true);
    b.finish();await second.promise;assert.equal(f.forms.length,1);
  });
});

test('pending cancel action prevents opening and permits a new request before the old response',async()=>{
  await fixture(async f=>{
    const a=f.batch(),first=f.open();const cancel=f.roots['page-actions'].children.find(n=>n.textContent==='Cancel opening');
    assert.ok(cancel);cancel.events.click();assert.equal(first.trigger.disabled,false);assert.equal(f.state.reservationOpening,false);
    const b=f.batch(),second=f.open();a.finish();await first.promise;assert.equal(f.forms.length,0);assert.equal(second.trigger.disabled,true);
    b.finish();await second.promise;assert.equal(f.forms.length,1);
  });
});

test('Escape and close hooks cancel pending requests without opening a form',async()=>{
  for(const action of ['escape','close'])await fixture(async f=>{
    const batch=f.batch(),op=f.open();
    if(action==='escape')f.document.events.keydown({key:'Escape'});else f.roots['dialog-close'].events.click();
    assert.equal(op.trigger.disabled,false);batch.finish();await op.promise;assert.equal(f.forms.length,0);
  });
});

test('read error restores button and an explicit new attempt succeeds',async()=>{
  await fixture(async f=>{
    const a=f.batch(),first=f.open();a.fail();await first.promise;
    assert.equal(first.trigger.disabled,false);assert.equal(f.state.reservationOpening,false);assert.equal(f.toasts.length,1);
    const b=f.batch(),second=f.open();b.finish();await second.promise;assert.equal(f.forms.length,1);
  });
});

test('same-table double click sends one request pair and opening again cannot replace an open form',async()=>{
  await fixture(async f=>{
    const batch=f.batch(),first=f.open(),duplicate=f.open();await duplicate.promise;assert.equal(f.calls.length,2);
    batch.finish();await first.promise;const repeat=f.open(2);await repeat.promise;assert.equal(f.forms.length,1);
    assert.equal(f.calls.filter(p=>p.startsWith('/api/customers')).length,1);
  });
});

test('opening edit form invalidates older card opening and retains original edit values',async()=>{
  await fixture(async f=>{
    const batch=f.batch(),op=f.open();f.context.editReservation({reservation_id:77,table_id:2,customer_id:1,starts_at:'2026-10-22T17:00:00',ends_at:'2026-10-22T19:00:00',party_size:3},f.customers,f.tables);
    await turn();batch.finish();await op.promise;
    assert.equal(f.forms.length,1);assert.equal(f.forms[0].title,'Edit reservation');assert.equal(f.forms[0].initial.table_id,2);assert.equal(f.forms[0].initial.day,'2026-10-22');
  });
});

test('ADMIN table creation is not replaced by an older reservation opening',async()=>{
  await fixture(async f=>{
    const batch=f.batch(),op=f.open();f.context.createTable();batch.finish();await op.promise;
    assert.equal(f.forms.length,1);assert.equal(f.forms[0].title,'Add table');
  },{admin:true});
});
