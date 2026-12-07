import {itemName} from '../../backend/app/static/js/i18n.js';
import {payableLines,clampSelection,selectionDollars,selectionItems,allRemaining,paidNote} from '../../backend/app/static/js/item-payments.js';
import {searchText} from '../../backend/app/static/js/menu-management.js';
import {setExchangeRate,exchangeRate,currencySymbol,displayAmountInput,paymentDollars} from '../../backend/app/static/js/core.js';
import {translatedMap,translatedLabels} from '../../backend/app/static/js/i18n.js';
import {categoryLabel,menuMedia} from '../../backend/app/static/js/menu-management.js';
import {t as trText,language,locale,setLanguage} from '../../backend/app/static/js/i18n.js';
import {menuItemMatches as matchItem} from '../../backend/app/static/js/menu-management.js';
// Menu screen: real list, panel and menu helpers with DOM/API doubles; no real writes.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {el,button,buttonClass,field,values,empty,money,icon,segmented,dotStatus,detailPanel,listView,moreMenu,toggleClass} from '../../backend/app/static/js/core.js';
import {NEW_CATEGORY,categorySelection,imageUploadFailureMessage,menuCategories,menuItemMatches,resolveCategory} from '../../backend/app/static/js/menu-management.js';
const source=fs.readFileSync(new URL('../../backend/app/static/js/dashboard.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('function saleSwitch('),source.indexOf('// Reservations day control'));
class NodeDouble{
 constructor(tag,text=''){Object.assign(this,{tag,text,children:[],attrs:{},events:{},value:''});}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=[...nodes];this.text='';}
 setAttribute(key,value){this.attrs[key]=value;}
 getAttribute(key){return this.attrs[key];}
 addEventListener(key,value){this.events[key]=value;}
 reportValidity(){return this.valid!==false;}
 contains(node){return node===this||this.children.some(c=>c.contains?.(node));}
 click(){return this.events.click?.({stopPropagation(){}});}
 get textContent(){return this.text+this.children.map(n=>n.textContent).join('');}
 set textContent(text){this.text=text;this.children=[];}
}
const find=(node,tag)=>[...(node.tag===tag?[node]:[]),...node.children.flatMap(n=>find(n,tag))];
const byLabel=(node,label)=>find(node,'button').find(b=>b.attrs['aria-label']===label);
const byText=(node,tag,text)=>find(node,tag).find(n=>n.textContent===text);
const input=(node,name)=>[...find(node,'input'),...find(node,'select')].find(n=>n.attrs.name===name);
const settle=()=>new Promise(resolve=>setTimeout(resolve,0));
async function fixture(run){
 const saved={document:globalThis.document,Node:globalThis.Node};globalThis.Node=NodeDouble;
 globalThis.document={createElement:t=>new NodeDouble(t),createElementNS:(_,t)=>new NodeDouble(t),createTextNode:t=>new NodeDouble('#text',String(t)),addEventListener(){},removeEventListener(){}};
 const rows=[
  {menu_item_id:1,item_code:'SOUP-01',item_name:'Lentil Soup',category:'Soups',current_price:'145.00',is_available:true},
  {menu_item_id:2,item_code:'DRINK-01',item_name:'Turkish Tea',category:'Drinks',current_price:'27.50',is_available:true},
  {menu_item_id:3,item_code:'MAIN-01',item_name:'Adana Kebab',category:'Grills',current_price:'420.00',is_available:true},
  {menu_item_id:4,item_code:'SPECIAL-01',item_name:'Cigar Börek',category:'Starters',current_price:'155.00',is_available:false},
 ];
 const state={},menuState={category:'',search:''},requests=[],confirms=[],mutations=[],notices=[];let renders=0;
 const context={translatedMap,translatedLabels,payableLines,clampSelection,selectionDollars,selectionItems,allRemaining,paidNote,itemName,searchText,setExchangeRate,exchangeRate,currencySymbol,displayAmountInput,paymentDollars,categoryLabel,menuMedia,trText,language,locale,state,menuState,el,button,buttonClass,field,values,empty,money,icon,segmented,dotStatus,detailPanel,listView,moreMenu,toggleClass,
  NEW_CATEGORY,categorySelection,imageUploadFailureMessage,menuCategories,menuItemMatches,resolveCategory,Map,String,Boolean,JSON,
  text:(name,label,max,required=true)=>({name,label,max,required}),toast:m=>notices.push(m),render:async()=>{renders++;},
  request:async(path,options)=>{requests.push({path,options});return {menu_item_id:options?.method==='POST'?9:Number(path.split('/').at(-1))};},
  mutate:async(...args)=>mutations.push(args),confirmDialog:(title,description,onConfirm,variant)=>confirms.push({title,description,onConfirm,variant})};
 vm.createContext(context);vm.runInContext(code,context);
 try{await run({context,state,menuState,rows,requests,confirms,mutations,notices,get renders(){return renders;},load:()=>vm.runInContext('menuEntities',context)(structuredClone(rows))});}
 finally{Object.assign(globalThis,saved);}
}
const groups=view=>find(view.body,'tbody')[0].children.map(tr=>String(tr.className).includes('group-row')?`[${tr.textContent}]`:find(tr,'div').find(n=>n.className==='menu-item-name').textContent);
test('category tabs count items and groups retain their order with image placeholders',()=>fixture(async f=>{
 const view=f.load();
 assert.equal(view.meta,'4 items · 1 hidden');
 const tabs=find(view.body,'div').find(n=>n.attrs['aria-label']==='Filter by category');
 assert.deepEqual(tabs.children.map(b=>b.textContent),['All4','Soups1','Starters1','Grills1','Drinks1']);
 assert.deepEqual(groups(view),['[Soups]','Lentil SoupSOUP-01','[Starters]','Cigar BörekSPECIAL-01','[Grills]','Adana KebabMAIN-01','[Drinks]','Turkish TeaDRINK-01']);
 assert.equal(find(view.body,'img').length,0);
 const hidden=find(view.body,'tbody')[0].children.find(tr=>tr.textContent.includes('Cigar'));
 assert.ok(String(hidden.className).includes('is-muted'));assert.ok(hidden.textContent.includes('Hidden'));
}));
test('category tab and search narrow the list and are remembered',()=>fixture(async f=>{
 const view=f.load();const tabs=find(view.body,'div').find(n=>n.attrs['aria-label']==='Filter by category');
 byText(tabs,'button','Grills1').click();assert.equal(f.menuState.category,'Grills');
 assert.deepEqual(groups(view),['[Grills]','Adana KebabMAIN-01']);
 const search=find(view.body,'input').find(n=>n.attrs.type==='search');search.events.input({target:{value:'tea'}});
 assert.equal(f.menuState.search,'tea');assert.ok(view.body.textContent.includes('No items match this search'));
}));
test('Edit opens the panel with name, code, price, category and the On sale switch',()=>fixture(async f=>{
 const view=f.load();byLabel(view.body,'Edit Adana Kebab').click();
 const panel=view.aside;assert.equal(panel.hidden,false);assert.equal(f.state.menuItem,3);
 assert.ok(panel.textContent.includes('MAIN-01 · Grills'));
 assert.equal(input(panel,'item_name').value,'Adana Kebab');assert.equal(input(panel,'item_code').value,'MAIN-01');
 assert.equal(input(panel,'current_price').value,'420.00');assert.equal(input(panel,'category').value,'Grills');
 const sw=find(panel,'button').find(b=>b.attrs.role==='switch');assert.equal(sw.attrs['aria-checked'],'true');
 sw.click();assert.equal(sw.attrs['aria-checked'],'false');
 assert.ok(byText(panel,'button','Delete item'));assert.ok(input(panel,'image'));
}));
test('the panel has an English and a Turkish name; the Turkish name is saved and shown in Turkish',()=>fixture(async f=>{
 const view=f.load();byLabel(view.body,'Edit Adana Kebab').click();const panel=view.aside;
 assert.ok(panel.textContent.includes('Name (English)'));assert.ok(panel.textContent.includes('Name (Turkish)'));
 input(panel,'item_name_tr').value=' Adana Kebap ';
 await find(panel,'form')[0].events.submit({preventDefault(){}});
 const write=f.requests.find(r=>r.options?.method==='PATCH');assert.equal(write.options.body.item_name_tr,'Adana Kebap');assert.equal(write.options.body.item_name,'Adana Kebab');
 setLanguage('tr');try{assert.equal(itemName({item_name:'Lentil Soup',item_name_tr:'Mercimek Çorbası'}),'Mercimek Çorbası');assert.equal(itemName({item_name:'Hummus',item_name_tr:null}),'Hummus');}finally{setLanguage('en');}
}));
test('the price is always typed in dollars; Turkish shows the lira value beside it',()=>fixture(async f=>{
 setLanguage('tr');setExchangeRate('51');
 try{const view=f.load();byLabel(view.body,'Adana Kebab düzenle').click();const panel=view.aside;
  assert.ok(panel.textContent.includes('$'));const price=input(panel,'current_price');price.value='10';price.events.input();
  assert.ok(panel.textContent.includes('≈ ₺510,00'));
 }finally{setLanguage('en');}
}));
test('search finds a product by either language\'s name',()=>{
 assert.equal(matchItem({item_name:'Lentil Soup',item_name_tr:'Mercimek Çorbası',item_code:'SOUP-01',category:'Soups'},'', 'mercimek'),true);
 assert.equal(matchItem({item_name:'Lentil Soup',item_name_tr:'Mercimek Çorbası',item_code:'SOUP-01',category:'Soups'},'', 'corba'),true);
 assert.equal(matchItem({item_name:'Lentil Soup',item_name_tr:'Mercimek Çorbası',item_code:'SOUP-01',category:'Soups'},'', 'lentil'),true);
 assert.equal(matchItem({item_name:'Lentil Soup',item_name_tr:null,item_code:'SOUP-01',category:'Soups'},'', 'kebab'),false);
});
test('saving sends the edited fields with PATCH and closes the panel',()=>fixture(async f=>{
 const view=f.load();byLabel(view.body,'Edit Adana Kebab').click();const panel=view.aside;
 input(panel,'item_name').value=' Adana Kebap ';input(panel,'current_price').value='430,50';
 find(panel,'button').find(b=>b.attrs.role==='switch').click();
 await find(panel,'form')[0].events.submit({preventDefault(){}});
 const write=f.requests.find(r=>r.options?.method==='PATCH');assert.equal(write.path,'/menu-items/3');
 assert.deepEqual(structuredClone(write.options.body),{item_code:'MAIN-01',item_name:'Adana Kebap',item_name_tr:null,category:'Grills',current_price:'430.50',is_available:false});
 assert.equal(view.aside.hidden,true);assert.equal(f.renders,1);
}));
test('Add item opens the same panel empty and posts a new item with a new category',()=>fixture(async f=>{
 const view=f.load();view.actions[0].click();const panel=view.aside;
 assert.ok(panel.textContent.includes('New item'));assert.equal(byText(panel,'button','Delete item'),undefined);
 input(panel,'item_name').value='Ayran';input(panel,'item_code').value='DRINK-02';input(panel,'current_price').value='47.50';
 const category=input(panel,'category');category.value=NEW_CATEGORY;category.events.change();
 input(panel,'new_category').value='  Cold   Drinks ';
 await find(panel,'form')[0].events.submit({preventDefault(){}});
 const write=f.requests.find(r=>r.options?.method==='POST');assert.equal(write.path,'/menu-items');
 assert.equal(write.options.body.category,'Cold Drinks');assert.equal(write.options.body.is_available,true);
}));
test('"…" menu hides or shows an item and delete asks for confirmation',()=>fixture(async f=>{
 const view=f.load();
 const more=byLabel(view.body,'More actions for Adana Kebab');more.click();
 assert.equal(more.attrs['aria-expanded'],'true');
 const menu=find(view.body,'div').find(n=>n.attrs.id===more.attrs['aria-controls']);
 assert.deepEqual(menu.children.map(b=>b.textContent),['Hide','Delete']);
 byText(menu,'button','Hide').click();assert.deepEqual(structuredClone(f.mutations[0]),['/menu-items/3','PATCH',{is_available:false},'Item hidden.']);
 const hiddenMore=byLabel(view.body,'More actions for Cigar Börek');hiddenMore.click();
 const hiddenMenu=find(view.body,'div').find(n=>n.attrs.id===hiddenMore.attrs['aria-controls']);assert.equal(hiddenMenu.children[0].textContent,'Show');
 byText(hiddenMenu,'button','Delete').click();assert.equal(f.confirms[0].variant,'danger');assert.equal(f.requests.length,0);
 await f.confirms[0].onConfirm();assert.equal(f.requests[0].options.method,'DELETE');assert.equal(f.requests[0].path,'/menu-items/4');
}));

test('the photo row uses a hidden file input opened by an Upload photo label',()=>fixture(async f=>{
 const view=f.load();f.rows;byLabel(view.body,'Edit Adana Kebab').click();
 const panel=view.aside,file=input(panel,'image');
 assert.equal(file.attrs.type,'file');assert.ok(String(file.className).includes('visually-hidden'));
 const label=find(panel,'label').find(l=>l.textContent==='Upload photo');assert.equal(label.attrs.for,file.attrs.id);
 assert.ok(String(label.className).includes('button secondary'));
 const name=find(panel,'span').find(n=>String(n.className).includes('file-name'));assert.equal(name.textContent,'');
 file.files=[{name:'kebab.webp'}];file.events.change();assert.equal(name.textContent,'kebab.webp');
}));
test('items with a photo say Current photo until another file is chosen',()=>fixture(async f=>{
 const view=vm.runInContext('menuEntities',f.context)([{...f.rows[2],image_path:'uploads/menu/a.png'}]);
 byLabel(view.body,'Edit Adana Kebab').click();
 const name=find(view.aside,'span').find(n=>String(n.className).includes('file-name'));assert.equal(name.textContent,'Current photo');
 const file=input(view.aside,'image');file.files=[];file.events.change();assert.equal(name.textContent,'Current photo');
}));
