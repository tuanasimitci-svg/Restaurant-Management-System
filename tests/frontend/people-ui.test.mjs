import {itemName} from '../../backend/app/static/js/i18n.js';
import {payableLines,clampSelection,selectionDollars,selectionItems,allRemaining,paidNote} from '../../backend/app/static/js/item-payments.js';
import {searchText} from '../../backend/app/static/js/menu-management.js';
import {setExchangeRate,exchangeRate,currencySymbol,displayAmountInput,paymentDollars} from '../../backend/app/static/js/core.js';
import {translatedMap,translatedLabels} from '../../backend/app/static/js/i18n.js';
import {categoryLabel,menuMedia} from '../../backend/app/static/js/menu-management.js';
import {t as trText,language,locale} from '../../backend/app/static/js/i18n.js';
// Staff and Customers screens: real list and menu helpers with DOM/API doubles; no real writes.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {el,button,empty,icon,dotStatus,personCell,listView,moreMenu,toggleClass,phoneLabel,initials} from '../../backend/app/static/js/core.js';
const source=fs.readFileSync(new URL('../../backend/app/static/js/dashboard.js',import.meta.url),'utf8');
const staffCode=source.slice(source.indexOf('async function employeesPage('));
const customerCode=source.slice(source.indexOf('function customersPage('),source.indexOf('// "On sale" switch'));
class NodeDouble{
 constructor(tag,text=''){Object.assign(this,{tag,text,children:[],attrs:{},events:{},value:''});}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=[...nodes];this.text='';}
 setAttribute(key,value){this.attrs[key]=value;}
 getAttribute(key){return this.attrs[key];}
 addEventListener(key,value){this.events[key]=value;}
 contains(node){return node===this||this.children.some(c=>c.contains?.(node));}
 click(){return this.events.click?.({stopPropagation(){}});}
 get textContent(){return this.text+this.children.map(n=>n.textContent).join('');}
}
const find=(node,tag)=>[...(node.tag===tag?[node]:[]),...node.children.flatMap(n=>find(n,tag))];
const byLabel=(node,label)=>find(node,'button').find(b=>b.attrs['aria-label']===label);
const menuOf=(view,label)=>{const toggle=byLabel(view.body,label);toggle.click();return find(view.body,'div').find(n=>n.attrs.id===toggle.attrs['aria-controls']);};
const bodyRows=view=>find(view.body,'tbody')[0].children;
async function fixture(run,{staff=STAFF,customers=CUSTOMERS}={}){
 const saved={document:globalThis.document,Node:globalThis.Node};globalThis.Node=NodeDouble;
 globalThis.document={createElement:t=>new NodeDouble(t),createElementNS:(_,t)=>new NodeDouble(t),createTextNode:t=>new NodeDouble('#text',String(t)),addEventListener(){},removeEventListener(){}};
 const state={},forms=[],confirms=[],mutations=[];
 const context={translatedMap,translatedLabels,payableLines,clampSelection,selectionDollars,selectionItems,allRemaining,paidNote,itemName,searchText,setExchangeRate,exchangeRate,currencySymbol,displayAmountInput,paymentDollars,categoryLabel,menuMedia,trText,language,locale,state,el,button,empty,icon,dotStatus,personCell,listView,moreMenu,toggleClass,phoneLabel,String,Number,Boolean,
  name:r=>`${r.first_name} ${r.last_name}`,job:{WAITER:'Waiter',CASHIER:'Cashier'},customerSpecs:[{name:'first_name'},{name:'last_name'},{name:'phone'},{name:'email'}],
  text:(name,label,max)=>({name,label,max,required:true}),request:async path=>{assert.equal(path,'/staff-accounts');return structuredClone(staff);},
  formDialog:(title,specs,initial,onSave)=>forms.push({title,specs,initial,onSave}),confirmDialog:(title,description,onConfirm,variant)=>confirms.push({title,description,onConfirm,variant}),
  mutate:async(...args)=>mutations.push(args)};
 vm.createContext(context);vm.runInContext(staffCode+customerCode,context);
 try{await run({context,state,forms,confirms,mutations,staffPage:()=>vm.runInContext('employeesPage()',context),customersPage:()=>vm.runInContext('customersPage',context)(structuredClone(customers))});}
 finally{Object.assign(globalThis,saved);}
}
const STAFF=[
 {employee_id:1,first_name:'Yusuf',last_name:'Kılıç',role:'WAITER',is_active:true,account_active:1,user_id:2,username:'yusuf',must_change_password:false},
 {employee_id:2,first_name:'Büşra',last_name:'Erdem',role:'WAITER',is_active:true,account_active:1,user_id:3,username:'busra',must_change_password:true},
 {employee_id:3,first_name:'Cemal',last_name:'Ateş',role:'CASHIER',is_active:false,account_active:null,user_id:null,username:null,must_change_password:false},
];
test('initials use the first and last name',()=>{
 assert.equal(initials('Yusuf Kılıç'),'YK');assert.equal(initials('İsmail Çakır'),'İÇ');assert.equal(initials('Cher'),'C');
});
test('phone numbers are displayed in groups without changing other formats',()=>{
 assert.equal(phoneLabel('+905324187730'),'+90 532 418 77 30');assert.equal(phoneLabel('05324187730'),'+90 532 418 77 30');
 assert.equal(phoneLabel('5324187730'),'+90 532 418 77 30');assert.equal(phoneLabel('+44 20 7946 0958'),'+44 20 7946 0958');
 assert.equal(phoneLabel('+12125550147'),'(212) 555-0147');assert.equal(phoneLabel('+19175550123'),'(917) 555-0123');
});
test('staff table shows avatar, role, username, status dot and password state; header counts active staff',()=>fixture(async f=>{
 const view=await f.staffPage();
 assert.equal(view.meta,'2 active · 1 inactive');assert.deepEqual(Array.from(view.actions,a=>a.textContent),['Add staff member']);
 const rows=bodyRows(view);assert.equal(rows.length,3);
 assert.ok(rows[0].textContent.startsWith('YKYusuf KılıçWaiteryusufActivePersonal password'));
 assert.ok(rows[1].textContent.includes('Must change at next sign-in'));
 assert.ok(find(rows[1],'span').some(n=>n.className==='text-warning'));
 assert.ok(rows[2].textContent.includes('No account'));assert.ok(rows[2].textContent.includes('Inactive'));assert.ok(rows[2].textContent.includes('—'));
 assert.ok(String(rows[2].className).includes('is-muted'));
}));
test('staff with an account get Edit and Reset password; staff without one get Create account',()=>fixture(async f=>{
 const view=await f.staffPage();
 byLabel(view.body,'Edit Yusuf Kılıç').click();assert.equal(f.forms[0].title,'Edit staff member');
 const menu=menuOf(view,'More actions for Yusuf Kılıç');assert.deepEqual(menu.children.map(b=>b.textContent),['Reset password','Deactivate']);
 menu.children[0].click();assert.equal(f.forms[1].title,'Reset password');
 assert.equal(byLabel(view.body,'Edit Cemal Ateş'),undefined);
 byLabel(view.body,'Create account for Cemal Ateş').click();assert.equal(f.forms[2].title,'Create account for Cemal Ateş');
 const inactive=menuOf(view,'More actions for Cemal Ateş');assert.deepEqual(inactive.children.map(b=>b.textContent),['Activate']);
}));
test('deactivating asks first and then sends the status change',()=>fixture(async f=>{
 const view=await f.staffPage();menuOf(view,'More actions for Büşra Erdem').children[1].click();
 assert.equal(f.confirms[0].title,'Deactivate Büşra Erdem');assert.equal(f.mutations.length,0);
 await f.confirms[0].onConfirm();assert.deepEqual(structuredClone(f.mutations[0]),['/staff-accounts/2','PATCH',{is_active:false}]);
}),{staff:STAFF});
const CUSTOMERS=[
 {customer_id:1,first_name:'Kerem',last_name:'Aydemir',phone:'+905372219046',email:'kerem@example.test'},
 {customer_id:2,first_name:'Derya',last_name:'Sönmez',phone:'+905301257784',email:null},
 {customer_id:3,first_name:'İsmail',last_name:'Çakır',phone:null,email:null},
];
test('customers are sorted alphabetically with formatted phone and muted empty email',()=>fixture(async f=>{
 const view=f.customersPage();assert.equal(view.meta,'3 customers');assert.deepEqual(Array.from(view.actions,a=>a.textContent),['Add customer']);
 const rows=bodyRows(view);
 assert.deepEqual(rows.map(r=>r.textContent.split('+')[0].replace(/—.*/,'')),['DSDerya Sönmez','İÇİsmail Çakır','KAKerem Aydemir']);
 assert.ok(rows[0].textContent.includes('+90 530 125 77 84'));
 assert.ok(find(rows[0],'span').some(n=>n.className==='muted'&&n.textContent==='—'));
},{customers:CUSTOMERS}));
test('customer search matches name, email and phone digits and is kept in state',()=>fixture(async f=>{
 const view=f.customersPage(),search=find(view.body,'input')[0];
 search.events.input({target:{value:'kerem@'}});assert.equal(bodyRows(view).length,1);assert.equal(f.state.customerSearch,'kerem@');
 search.events.input({target:{value:'530 125'}});assert.ok(bodyRows(view)[0].textContent.includes('Derya'));
 search.events.input({target:{value:'zzz'}});assert.ok(view.body.textContent.includes('No customers match this search'));
},{customers:CUSTOMERS}));
test('a search set by another screen (View customer) is applied on load',()=>fixture(async f=>{
 f.state.customerSearch='İsmail Çakır';const view=f.customersPage();assert.equal(bodyRows(view).length,1);
},{customers:CUSTOMERS}));
test('customer Edit opens the form and Delete asks for confirmation',()=>fixture(async f=>{
 const view=f.customersPage();byLabel(view.body,'Edit Kerem Aydemir').click();
 assert.equal(f.forms[0].title,'Edit customer');assert.equal(f.forms[0].initial.customer_id,1);
 const menu=menuOf(view,'More actions for Kerem Aydemir');assert.deepEqual(menu.children.map(b=>b.textContent),['Delete']);
 menu.children[0].click();assert.equal(f.confirms[0].variant,'danger');assert.equal(f.mutations.length,0);
 await f.confirms[0].onConfirm();assert.deepEqual(structuredClone(f.mutations[0]).slice(0,2),['/customers/1','DELETE']);
 view.actions[0].click();assert.equal(f.forms[1].title,'New customer');
},{customers:CUSTOMERS}));
