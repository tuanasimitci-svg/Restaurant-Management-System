// EN | TR control: switching updates server-rendered text in place and tells screens to redraw.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {t,setLanguage,language,translatedMap,translatedLabels} from '../../backend/app/static/js/i18n.js';

const partial=fs.readFileSync(new URL('../../backend/app/templates/language_bar.html',import.meta.url),'utf8');
const dashboard=fs.readFileSync(new URL('../../backend/app/templates/dashboard.html',import.meta.url),'utf8');
const login=fs.readFileSync(new URL('../../backend/app/templates/login.html',import.meta.url),'utf8');
const switcher=fs.readFileSync(new URL('../../backend/app/static/js/language-switcher.js',import.meta.url),'utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'');

test('the control is a small EN | TR segmented control, not a select or a top bar',()=>{
 assert.match(partial,/class="seg lang-seg" role="group"/);
 assert.match(partial,/data-lang="en"[^>]*>EN</);assert.match(partial,/data-lang="tr"[^>]*>TR</);
 assert.equal(/<select|language-bar|TL|₺/.test(partial),false);
});
test('it sits at the bottom of the side menu, above the user, and top right on sign-in pages',()=>{
 assert.ok(dashboard.indexOf('class="sidebar-lang"')<dashboard.indexOf('<div class="me">'));
 assert.equal(dashboard.includes('{% include "language_bar.html" %}\n  <a class="skip-link"'),false);
 assert.match(login,/<div class="auth-lang">\{% include "language_bar.html" %\}<\/div>/);
 for(const page of ['change_password.html','forbidden.html'])assert.match(fs.readFileSync(new URL(`../../backend/app/templates/${page}`,import.meta.url),'utf8'),/class="auth-lang"/);
});
test('server-rendered text carries its English key so it can be translated in place',()=>{
 assert.match(dashboard,/data-i18n="\{\{ label \}\}">\{\{ tr\(label\) \}\}/);
 assert.match(login,/data-i18n="Sign in">/);assert.match(login,/data-i18n-aria="Account type"/);
});
function fakePage(){
 const make=(attrs={})=>({...attrs,textContent:attrs.textContent??'',attributes:{},classes:new Set(),
  setAttribute(k,v){this.attributes[k]=v;},classList:{toggle(c,on){/* replaced below */}},addEventListener(k,f){this.listeners[k]=f;},listeners:{}});
 const nav=make({dataset:{i18n:'Orders'},textContent:'Orders'}),aside=make({dataset:{i18nAria:'Main menu'}});
 const en=make({dataset:{lang:'en'}}),tr=make({dataset:{lang:'tr'}});
 for(const b of [en,tr])b.classList={toggle:(c,on)=>on?b.classes.add(c):b.classes.delete(c)};
 const events=[];
 const document={documentElement:{lang:'en'},cookie:'',dispatchEvent:e=>events.push(e.type),
  querySelectorAll:sel=>sel==='[data-i18n]'?[nav]:sel==='[data-i18n-aria]'?[aside]:sel==='.lang-seg button'?[en,tr]:[]};
 return {document,nav,aside,en,tr,events};
}
test('choosing TR translates the page in place, marks TR pressed and announces the change; EN switches back',()=>{
 setLanguage('en');const page=fakePage(),saved=globalThis.document;globalThis.document=page.document;
 try{
  const context={document:page.document,language,setLanguage,t};vm.createContext(context);vm.runInContext(switcher,context);
  page.tr.listeners.click();
  assert.equal(language(),'tr');assert.equal(page.nav.textContent,'Siparişler');assert.equal(page.aside.attributes['aria-label'],'Ana menü');
  assert.equal(page.document.documentElement.lang,'tr');assert.equal(page.tr.attributes['aria-pressed'],'true');assert.equal(page.en.attributes['aria-pressed'],'false');
  assert.ok(page.events.includes('turquoise:language'));assert.match(page.document.cookie,/turquoise_language=tr/);
  page.en.listeners.click();assert.equal(page.nav.textContent,'Orders');
 }finally{globalThis.document=saved;setLanguage('en');}
});
test('labels defined once at load follow the current language when read',()=>{
 const titles=translatedMap({orders:'Orders'}),specs=translatedLabels([{name:'first_name',label:'First name'}]);
 setLanguage('tr');assert.equal(titles.orders,'Siparişler');assert.equal(specs[0].label,t('First name'));assert.equal([...specs][0].name,'first_name');
 setLanguage('en');assert.equal(titles.orders,'Orders');assert.equal(specs.map(s=>s.label)[0],'First name');
});
