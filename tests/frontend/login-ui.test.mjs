import {categoryLabel,menuMedia} from '../../backend/app/static/js/menu-management.js';
import {t as trText,language,locale} from '../../backend/app/static/js/i18n.js';
// Sign-in page: template structure and login.js behaviour with DOM/API doubles.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const template=fs.readFileSync(new URL('../../backend/app/templates/login.html',import.meta.url),'utf8').replace(/\{\{\s*tr\((["'])(.*?)\1\)\s*\}\}/g,(_,q,text)=>text);
const script=fs.readFileSync(new URL('../../backend/app/static/js/login.js',import.meta.url),'utf8').replace(/^import .*$/gm,'');

test('account type is a two-button segmented control that replaces the radios and keeps the role values',()=>{
 assert.equal(template.includes('type="radio"'),false);
 assert.match(template,/role="group" aria-label="Account type"/);
 assert.match(template,/data-value="ADMIN"[^>]*>Manager</);assert.match(template,/data-value="STAFF"[^>]*>Waiter \/ Cashier</);
 assert.match(template,/<input type="hidden" name="role" value="ADMIN">/);
 assert.match(template,/aria-label="Show password"/);
 assert.match(template,/Need an account\? Ask your manager\./);
});

function page(){
 const node=(extra={})=>({attrs:{},listeners:{},children:[],classes:new Set(),
  setAttribute(k,v){this.attrs[k]=v;},getAttribute(k){return this.attrs[k];},addEventListener(k,f){this.listeners[k]=f;},
  replaceChildren(...c){this.children=c;},focus(){this.focused=true;},classList:null,...extra});
 const mk=extra=>{const n=node(extra);n.classList={toggle:(c,on)=>on?n.classes.add(c):n.classes.delete(c)};return n;};
 const manager=mk({dataset:{value:'ADMIN'}}),staff=mk({dataset:{value:'STAFF'}}),toggle=mk(),submit=mk({disabled:false});
 const form=mk({role:{value:'ADMIN'},username:{value:' waiter '},password:mk({value:'secret',type:'password'}),reportValidity:()=>true,
  querySelectorAll:s=>s==='.auth-seg button'?[manager,staff]:[],querySelector:s=>s==='.password-toggle'?toggle:s==='button[type=submit]'?submit:null});
 const error=mk({textContent:''});
 const requests=[],assigned=[];
 const context={categoryLabel,menuMedia,trText,language,locale,document:{addEventListener(){},getElementById:id=>id==='login-form'?form:id==='login-error'?error:null},URLSearchParams,String,
  location:{search:'',assign:url=>assigned.push(url)},icon:name=>({icon:name}),
  request:async(path,options)=>{requests.push({path,options});return {role:'STAFF',must_change_password:false};}};
 vm.createContext(context);vm.runInContext(script,context);
 return {form,manager,staff,toggle,error,requests,assigned};
}
test('choosing an account type updates the submitted role and the pressed state',async()=>{
 const p=page();p.staff.listeners.click();
 assert.equal(p.form.role.value,'STAFF');assert.equal(p.staff.attrs['aria-pressed'],'true');assert.equal(p.manager.attrs['aria-pressed'],'false');
 await p.form.listeners.submit({preventDefault(){}});
 assert.deepEqual(structuredClone(p.requests[0].options.body),{username:'waiter',password:'secret',role:'STAFF'});assert.deepEqual(Array.from(p.assigned),['/tables']);
});
test('the password button shows and hides the password and says so',()=>{
 const p=page();assert.equal(p.toggle.attrs['aria-label'],'Show password');assert.equal(p.toggle.children[0].icon,'eye');
 p.toggle.listeners.click();assert.equal(p.form.password.type,'text');assert.equal(p.toggle.attrs['aria-label'],'Hide password');assert.equal(p.toggle.attrs['aria-pressed'],'true');
 p.toggle.listeners.click();assert.equal(p.form.password.type,'password');assert.equal(p.toggle.attrs['aria-label'],'Show password');
});
