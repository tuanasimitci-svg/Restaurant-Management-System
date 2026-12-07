import {itemName} from '../../backend/app/static/js/i18n.js';
import {payableLines,clampSelection,selectionDollars,selectionItems,allRemaining,paidNote} from '../../backend/app/static/js/item-payments.js';
import {searchText} from '../../backend/app/static/js/menu-management.js';
import {setExchangeRate,exchangeRate,currencySymbol,displayAmountInput,paymentDollars} from '../../backend/app/static/js/core.js';
import {translatedMap,translatedLabels} from '../../backend/app/static/js/i18n.js';
import {categoryLabel,menuMedia} from '../../backend/app/static/js/menu-management.js';
import {t as trText,language,locale} from '../../backend/app/static/js/i18n.js';
// Offline ADMIN table creation UI checks using the existing form and API helpers.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import {lineAmount} from '../../backend/app/static/js/order-management.js';
import {el,button,all,addDays,timeLabel,request,formDialog,closeDialog,dialogIsBusy,dayMonth,icon,segmented,nowStamp,clock,elapsedLabel,toggleClass,sumAmounts,sheetFocus} from '../../backend/app/static/js/core.js';
const source=fs.readFileSync(new URL('../../backend/app/static/js/dashboard.js',import.meta.url),'utf8');
const helpers=source.slice(source.indexOf('const name='),source.indexOf('async function mutate('));
const renderers=source.slice(source.indexOf('function reservationDayLabel('),source.indexOf('async function createOrder('));
const descendants=n=>[n,...n.children.flatMap(descendants)];
class NodeDouble{
  constructor(tag,text=''){Object.assign(this,{tag,text,children:[],attrs:{},events:{},disabled:false,open:false});this.value='';}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=[];this.text='';this.append(...nodes);}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,v){this.events[k]=v;}
  get value(){return this.rawValue;}set value(v){this.rawValue=String(v);}
  get textContent(){return this.text+this.children.map(c=>c.textContent).join('');}
  set textContent(v){this.text=String(v);this.children=[];}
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
    return true;
  }
  showModal(){this.open=true;}close(){this.open=false;}
}
const turn=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
async function fixture(run,{admin=true}={}){
  const saved={fetch:globalThis.fetch,document:globalThis.document,Node:globalThis.Node};
  const roots=Object.fromEntries(['editor-dialog','dialog-body','dialog-title','dialog-close'].map(id=>[id,new NodeDouble('div')]));
  const get=id=>roots[id]||Object.values(roots).flatMap(descendants).find(n=>n.attrs.id===id)||null;
  const doc={createElement:t=>new NodeDouble(t),createElementNS:(_,t)=>new NodeDouble(t),createTextNode:s=>new NodeDouble('#text',s),getElementById:get,
    querySelector:s=>s==='meta[name="csrf-token"]'?{content:'synthetic-create-csrf'}:roots['dialog-body'].querySelector(s)};
  globalThis.Node=NodeDouble;globalThis.document=doc;
  const rows=[{table_id:40,table_number:3,capacity:2,is_active:1}],calls=[],toasts=[];
  const control={fail:false,gate:null};let renders=0,lastView;
  globalThis.fetch=async(url,options)=>{
    const path=new URL(url,'http://offline.invalid').pathname;
    const body=options.body?JSON.parse(options.body):undefined;calls.push({url,method:options.method,body,csrf:options.headers['X-CSRF-Token']});
    if(options.method==='POST'){
      assert.equal(path,'/api/tables');if(control.gate)await control.gate.promise;
      if(control.fail)return {status:409,ok:false,json:async()=>({error:{message:'This table number is already in use.'}})};
      const row={...body,table_id:1001,is_active:Number(body.is_active)};rows.push(row);
      return {status:201,ok:true,json:async()=>({data:row})};
    }
    assert.equal(options.method,'GET');assert.ok(['/api/tables','/api/reservations'].includes(path));
    return {status:200,ok:true,json:async()=>({data:path==='/api/tables'?rows:[]})};
  };
  const state={reservationDate:'',generation:0};
  const context={translatedMap,translatedLabels,payableLines,clampSelection,selectionDollars,selectionItems,allRemaining,paidNote,itemName,searchText,setExchangeRate,exchangeRate,currencySymbol,displayAmountInput,paymentDollars,categoryLabel,menuMedia,trText,language,locale,sheetFocus,toggleClass,sumAmounts,lineAmount,dayMonth,icon,segmented,nowStamp,clock,elapsedLabel,editOrder:async()=>{},admin,state,el,button,all,addDays,timeLabel,request,formDialog,dialogIsBusy,document:doc,Intl,Date,Promise,Map,encodeURIComponent,
    today:()=> '2026-10-20',titles:{reservations:'Reservations'},toast:(...a)=>toasts.push(a)};
  vm.createContext(context);vm.runInContext(helpers+renderers,context);
  context.render=async()=>{renders++;lastView=await vm.runInContext('floor()',context);};
  context.mutate=async(path,method,body)=>{await request(path,{method,body});context.toast('Saved.');await context.render();};
  const floor=()=>vm.runInContext('floor()',context);
  const open=async()=>{const view=await floor(),action=view.actions.find(n=>n.textContent==='Add table');assert.ok(action);action.events.click();};
  const field=name=>roots['dialog-body'].querySelector(`[name=${name}]`);
  const submit=()=>roots['dialog-body'].querySelector('form').events.submit({preventDefault(){}});
  const writes=()=>calls.filter(c=>c.method!=='GET');
  try{await run({floor,open,field,submit,writes,roots,control,toasts,rows,get renders(){return renders;},get lastView(){return lastView;}});}
  finally{await turn();if(!dialogIsBusy())closeDialog();Object.assign(globalThis,saved);}
}

test('only ADMIN sees the new table action while shared tiles remain available',async()=>{
  for(const admin of [true,false])await fixture(async f=>{
    const view=await f.floor();assert.equal(view.actions.some(n=>n.textContent==='Add table'),admin);
    assert.equal(descendants(view.body).filter(n=>n.tag==='button'&&String(n.className).includes('table-tile')).length,1);
    assert.ok(view.body.textContent.includes('Table 3'));
  },{admin});
});

test('creation form has bounded numeric fields, active default and sends nothing on open',async()=>{
  await fixture(async f=>{
    await f.open();assert.equal(f.roots['dialog-title'].textContent,'Add table');
    assert.equal(f.field('table_number').attrs.min,'1');assert.equal(f.field('table_number').attrs.max,'65535');
    assert.equal(f.field('capacity').attrs.min,'1');assert.equal(f.field('capacity').attrs.max,'100');
    assert.equal(f.field('capacity').value,'4');assert.equal(f.field('is_active').checked,true);
    assert.equal(f.writes().length,0);
  });
});

test('successful form sends typed payload and CSRF, then refreshes the actual table renderer',async()=>{
  await fixture(async f=>{
    await f.open();f.field('table_number').value='12';f.field('capacity').value='6';f.field('is_active').checked=false;
    await f.submit();assert.equal(f.writes().length,1);
    assert.deepEqual(f.writes()[0].body,{table_number:12,capacity:6,is_active:false});
    assert.equal(f.writes()[0].csrf,'synthetic-create-csrf');assert.equal(f.renders,1);
    const card=descendants(f.lastView.body).find(n=>n.tag==='button'&&String(n.className).includes('table-tile')&&n.textContent.includes('Table 12'));
    assert.ok(card);assert.ok(card.textContent.includes('6 guests'));assert.ok(card.className.includes('is-inactive'));
    assert.equal(f.roots['editor-dialog'].open,false);
  });
});

test('cancel and invalid native fields do not submit a new table',async()=>{
  await fixture(async f=>{
    await f.open();await f.submit();assert.equal(f.writes().length,0);
    f.field('table_number').value='65536';await f.submit();assert.equal(f.writes().length,0);
    f.field('table_number').value='12';f.field('capacity').value='0';await f.submit();assert.equal(f.writes().length,0);
    descendants(f.roots['dialog-body']).find(n=>n.tag==='button'&&n.textContent==='Cancel').events.click();
    assert.equal(f.roots['editor-dialog'].open,false);assert.equal(f.rows.length,1);
  });
});

test('duplicate server message stays visible and the form can be used again',async()=>{
  await fixture(async f=>{
    await f.open();f.field('table_number').value='3';f.control.fail=true;await f.submit();
    assert.equal(f.writes().length,1);assert.equal(f.rows.length,1);
    assert.ok(f.roots['dialog-body'].querySelector('.form-error').textContent.includes('already in use'));
    assert.equal(f.roots['editor-dialog'].open,true);assert.equal(dialogIsBusy(),false);
    assert.equal(f.roots['dialog-body'].querySelector('button[type=submit]').disabled,false);
  });
});

test('pending creation is submitted once and controls are restored after completion',async()=>{
  await fixture(async f=>{
    await f.open();f.field('table_number').value='12';f.control.gate=deferred();
    const pending=f.submit();await f.submit();assert.equal(f.writes().length,1);assert.equal(dialogIsBusy(),true);
    f.control.gate.resolve();await pending;assert.equal(dialogIsBusy(),false);assert.equal(f.rows.length,2);
    assert.equal(f.roots['dialog-close'].disabled,false);
  });
});

test('Masa ekle keeps its accessible name when shown as an icon-only button',async()=>{
  await fixture(async f=>{
    const view=await f.floor(),action=view.actions.find(n=>n.textContent==='Add table');
    assert.equal(action.attrs['aria-label'],'Add table');assert.ok(action.className.includes('collapse-label'));
    assert.ok(descendants(action).some(n=>n.tag==='svg'));
  });
});
