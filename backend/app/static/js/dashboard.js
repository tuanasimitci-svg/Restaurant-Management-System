import {createDashboard} from './admin-overview.js';
import {createReportsPage} from './admin-reporting.js';
import {paymentGroups,selectedPayment,paymentGroupKey,paymentGroupLabel,acceptsPayment,paymentTableHint} from './payment-management.js';
import {filterOrders,previewTotal,orderPayload,orderCategory,orderCategories,productCard,editPayload,editPreview,lineAmount} from './order-management.js';
import {el,money,cents,today,addDays,timeLabel,status,request,all,button,buttonClass,empty,panel,table,toast,field,values,formDialog,confirmDialog,closeDialog,dialogIsBusy,infoDialog,icon,headerStamp,nowStamp,clock,elapsedLabel,dayMonth,weekday,dayMonthYear,segmented,toggleClass,sumAmounts,sheetFocus,dotStatus,personCell,moreMenu,detailPanel,panelRow,listView,phoneLabel,phoneHref,dayShort,weekdayShort} from './core.js';
import {NEW_CATEGORY,categorySelection,imageUploadFailureMessage,menuCategories,menuItemMatches,resolveCategory} from './menu-management.js';
const admin=document.querySelector('meta[name="account-role"]').content==='ADMIN';
const employeeId=Number(document.querySelector('meta[name="employee-id"]').content)||null;
const titles={dashboard:'Overview',reports:'Sales reports',menu:'Menu',employees:'Staff',tables:'Tables',reservations:'Reservations',orders:'Orders',payments:'Payments',customers:'Customers'};
const state={order:null,paymentOrder:null,generation:0,reservationDate:'',reservationOpening:false,reservationRequest:null};
const menuState={category:'',search:''};
const name=r=>`${r.first_name} ${r.last_name}`;
const options=(rows,key,display)=>[['','Select'],...rows.map(r=>[r[key],display(r)])];
const select=(key,title,rows,id,display,nullable=false)=>({name:key,label:title,options:options(rows,id,display),numeric:true,nullable,required:!nullable});
const numeric=(key,title,min=1,max=999)=>({name:key,label:title,type:'number',numeric:true,min,maximum:max,required:true,step:'1'});
const text=(key,title,max,required=true)=>({name:key,label:title,max,required});
const date=(key,title)=>({name:key,label:title,type:'date',required:true});
const checkbox=(key,title)=>({name:key,label:title,type:'checkbox'});
const go=(page,title)=>el('a',{href:`/${page}`,className:'button secondary'},title||titles[page]);
async function mutate(path,method,body,message='Saved.'){await request(path,{method,body});toast(message);await render();}
const names=rows=>new Map(rows.map(r=>[r.employee_id,name(r)]));
const job={MANAGER:'Manager',WAITER:'Waiter',CASHIER:'Cashier',CHEF:'Chef'};
function errors(error){return el('div',{className:'error-state',role:'alert'},el('h3',{},'Could not complete the action'),el('p',{},error.message),button('Try again',render,'primary'));}
function stepper(value,onChange){const input=el('input',{type:'number',min:1,max:999,value,'aria-label':'Item quantity'});const minus=button(null,()=>change(-1),'secondary','minus');const plus=button(null,()=>change(1),'secondary','plus');minus.setAttribute('aria-label','Decrease quantity');plus.setAttribute('aria-label','Increase quantity');let busy=false;
 async function save(){if(busy||!input.reportValidity())return;busy=true;minus.disabled=plus.disabled=input.disabled=true;try{await onChange(Number(input.value));}catch(e){toast(e.message,true);input.value=value;}finally{busy=false;minus.disabled=plus.disabled=input.disabled=false;}}
 function change(delta){input.value=Math.min(999,Math.max(1,Number(input.value)+delta));save();}input.addEventListener('change',save);return el('div',{className:'quantity-stepper'},minus,input,plus);}
const customerSpecs=[text('first_name','First name',80),text('last_name','Last name',80),{...text('phone','Phone',25,false),nullable:true},{...text('email','Email',254,false),type:'email',nullable:true}];
function newCustomer(after=render){cancelReservationOpening();formDialog('New customer',customerSpecs,{},async data=>{await request('/customers',{method:'POST',body:data});toast('Customer added.');await after();});}
async function overview(){return createDashboard(state,render);}
async function entities(kind){return kind==='menu'?menuEntities(await all('/menu-items')):customersPage(await all('/customers'));}
function customersPage(rows){
 const sorted=[...rows].sort((a,b)=>name(a).localeCompare(name(b),'tr'));
 const edit=row=>formDialog(row?'Edit customer':'New customer',customerSpecs,row||{},data=>mutate(row?`/customers/${row.customer_id}`:'/customers',row?'PATCH':'POST',data,row?'Customer updated.':'Customer added.'));
 const remove=row=>confirmDialog(`Delete ${name(row)}`,'Customers with past reservations or orders cannot be deleted. Delete this customer?',()=>mutate(`/customers/${row.customer_id}`,'DELETE',undefined,'Customer deleted.'),'danger');
 const holder=el('div',{});
 const search=el('input',{type:'search',placeholder:'Name, phone or email','aria-label':'Search customers',value:state.customerSearch||'',oninput:e=>{state.customerSearch=e.target.value;draw();}});
 function draw(){
  const q=String(state.customerSearch||'').trim().toLocaleLowerCase('tr-TR'),digits=q.replace(/\D/g,'');
  const visible=sorted.filter(r=>!q||[name(r),r.email||''].some(v=>v.toLocaleLowerCase('tr-TR').includes(q))||(digits.length>=3&&String(r.phone||'').replace(/\D/g,'').includes(digits)));
  const list=listView('Customers',['Name','Phone','Email'],visible.map(row=>{
   const more=()=>moreMenu(name(row),[{label:'Delete',danger:true,action:()=>remove(row)}]);
   return {key:row.customer_id,open:()=>edit(row),
    cells:[[personCell(name(row))],[row.phone?phoneLabel(row.phone):el('span',{className:'muted'},'—'),'num'],[row.email||el('span',{className:'muted'},'—')]],
    actions:el('div',{},el('button',{type:'button',className:'text-button','aria-label':`Edit ${name(row)}`,onclick:()=>edit(row)},'Edit'),more()),
    mobile:{title:personCell(name(row)),lines:[[row.phone?phoneLabel(row.phone):null,row.email].filter(Boolean).join(' · ')||'—']},mobileActions:more()};
  }),empty(rows.length?'No customers match this search':'No customers yet'));
  holder.replaceChildren(list.node);
 }
 draw();
 return {meta:`${rows.length} ${rows.length===1?'customer':'customers'}`,actions:[button('Add customer',()=>edit(null),'primary','plus')],
  body:el('div',{className:'customers'},el('div',{className:'list-toolbar'},el('label',{className:'search-field'},icon('search'),search)),holder)};
}
// "On sale" switch: a real button with role="switch" and aria-checked.
function saleSwitch(on){
 const control=el('button',{type:'button',role:'switch',id:'field-is_available','aria-checked':String(on),className:`switch${on?'':' is-off'}`,'aria-label':'On sale'});
 control.addEventListener('click',()=>{const next=control.getAttribute('aria-checked')!=='true';control.setAttribute('aria-checked',String(next));toggleClass(control,'is-off',!next);});
 control.isOn=()=>control.getAttribute('aria-checked')==='true';
 return control;
}
function menuEntities(rows){
 const categories=menuCategories(rows),categoryOf=row=>categorySelection(categories,row.category);
 const hidden=rows.filter(r=>!r.is_available).length;
 const panel=detailPanel('Menu item');
 let list=null;
 if(!categories.some(c=>c.toLocaleLowerCase('en-US')===String(menuState.category).toLocaleLowerCase('en-US')))menuState.category='';
 function closePanel(){const id=state.menuItem;state.menuItem=undefined;state.closePanel=null;for(const tr of list?.rows.values()||[])toggleClass(tr,'is-selected',false);if(!panel.close())list?.rows.get(id)?.querySelector?.('button')?.focus?.();}
 function editItem(row,{opener=null,focus=true}={}){
  state.menuItem=row?row.menu_item_id:null;state.closePanel=closePanel;
  for(const [id,tr] of list?.rows||[])toggleClass(tr,'is-selected',id===row?.menu_item_id);
  const nameField=field(text('item_name','Name',120),row?.item_name);
  const codeField=field(text('item_code','Code',30),row?.item_code);
  const priceField=field({...text('current_price','Price',20),inputmode:'decimal'},row?.current_price);
  const priceWrap=el('div',{className:'field'},el('label',{for:'field-current_price'},'Price'),el('div',{className:'money-input'},el('span',{'aria-hidden':'true'},'$'),priceField.input));
  const categoryField=field({name:'category',label:'Category',options:[...categories.map(value=>[value,value]),[NEW_CATEGORY,'New category…']]},row?categorySelection(categories,row.category):(menuState.category||categories[0]||NEW_CATEGORY));
  const newCategoryField=field({...text('new_category','New category name',60,false),max:60},'');
  const syncCategory=()=>{const custom=categoryField.input.value===NEW_CATEGORY;newCategoryField.wrapper.hidden=!custom;newCategoryField.input.required=custom;newCategoryField.input.disabled=!custom;};
  categoryField.input.addEventListener('change',syncCategory);syncCategory();
  const sale=saleSwitch(row?Boolean(row.is_available):true);
  // Photo: the real file input stays in the tab order but is visually hidden; the label opens it.
  const fileInput=el('input',{type:'file',id:'field-image',name:'image',className:'visually-hidden file-input',accept:'image/png,image/jpeg,image/webp'});
  const currentPhoto=row?.image_path?'Current photo':'';
  const fileName=el('span',{className:'muted file-name','aria-live':'polite'},currentPhoto);
  fileInput.addEventListener('change',()=>{fileName.textContent=fileInput.files?.[0]?.name||currentPhoto;});
  const imageField={spec:{name:'image',type:'file'},input:fileInput,wrapper:el('div',{className:'field photo-field'},el('span',{className:'field-label'},'Photo (optional)'),
   el('div',{className:'photo-pick'},fileInput,el('label',{for:'field-image',className:`${buttonClass('secondary')} upload-label`},'Upload photo'),fileName))};
  const fields=[nameField,codeField,priceField,categoryField,newCategoryField,imageField];
  const error=el('p',{role:'alert',className:'form-error'}),save=el('button',{type:'submit',className:'button primary'},'Save changes');
  const cancel=button('Cancel',closePanel,'secondary');let busy=false;
  const form=el('form',{className:'panel-form','aria-label':row?`Edit ${row.item_name}`:'New item'},
   nameField.wrapper,el('div',{className:'field-pair'},codeField.wrapper,priceWrap),categoryField.wrapper,newCategoryField.wrapper,
   el('div',{className:'switch-row'},el('div',{},el('label',{for:'field-is_available',className:'field-label'},'On sale'),el('p',{className:'muted switch-note'},"Hidden items can't be added to orders")),sale),
   el('div',{className:'panel-actions'},save,cancel),error,
   el('div',{className:'panel-section photo-row'},imageField.wrapper),
   row?el('div',{className:'panel-section'},button('Delete item',()=>removeItem(row),'danger')):null);
  form.addEventListener('submit',async e=>{
   e.preventDefault();if(busy||!form.reportValidity())return;error.textContent='';
   try{
    const data=values(fields),image=data.image;
    const payload={item_code:data.item_code,item_name:data.item_name,category:resolveCategory(data.category,data.new_category),current_price:data.current_price,is_available:sale.isOn()};
    busy=true;save.disabled=true;save.textContent='Saving…';
    let saved;
    if(image&&!row){const upload=new FormData();upload.append('payload',JSON.stringify(payload));upload.append('image',image,'upload');saved=await request('/menu-items',{method:'POST',body:upload});}
    else{saved=await request(row?`/menu-items/${row.menu_item_id}`:'/menu-items',{method:row?'PATCH':'POST',body:payload});
     if(image){const upload=new FormData();upload.append('image',image,'upload');try{await request(`/menu-items/${saved.menu_item_id}/image`,{method:'POST',body:upload});}catch(err){if(row)throw new Error(imageUploadFailureMessage(err));throw err;}}}
    toast(row?'Item updated.':'Item added.');closePanel();await render();
   }catch(err){error.textContent=err.message;}
   finally{busy=false;save.disabled=false;save.textContent='Save changes';}
  });
  panel.open([panel.head(row?row.item_name:'New item',row?`${row.item_code} · ${categoryOf(row)}`:null,closePanel),form],{opener,focus});
  if(focus)nameField.input.focus?.();
 }
 const removeItem=row=>confirmDialog('Delete item',`Delete ${row.item_name}? Items used in past orders cannot be deleted.`,async()=>{await request(`/menu-items/${row.menu_item_id}`,{method:'DELETE'});toast('Item deleted.');if(state.menuItem===row.menu_item_id){state.menuItem=undefined;state.closePanel=null;}await render();},'danger');
 const toggleSale=row=>mutate(`/menu-items/${row.menu_item_id}`,'PATCH',{is_available:!row.is_available},row.is_available?'Item hidden.':'Item on sale.');
 const tabsHolder=el('div',{className:'order-tabs'}),holder=el('div',{});
 const search=el('input',{type:'search',placeholder:'Search items','aria-label':'Search menu',value:menuState.search,oninput:e=>{menuState.search=e.target.value;draw();}});
 function draw(){
  const searched=rows.filter(r=>menuItemMatches(r,'',menuState.search));
  const count=c=>searched.filter(r=>categoryOf(r)===c).length;
  tabsHolder.replaceChildren(segmented('Filter by category',[{value:'',label:'All',count:searched.length},...categories.map(c=>({value:c,label:c,count:count(c)}))],menuState.category,value=>{menuState.category=value;draw();}));
  const visible=searched.filter(r=>!menuState.category||categoryOf(r)===menuState.category);
  const entries=[];
  for(const category of categories){
   const items=visible.filter(r=>categoryOf(r)===category);if(!items.length)continue;
   entries.push({group:category});
   for(const row of items){
    const status=()=>row.is_available?dotStatus('On sale','on'):dotStatus('Hidden');
    const more=()=>moreMenu(row.item_name,[{label:row.is_available?'Hide':'Show',action:()=>toggleSale(row)},{label:'Delete',danger:true,action:()=>removeItem(row)}]);
    entries.push({key:row.menu_item_id,className:row.is_available?null:'is-muted',open:opener=>editItem(row,{opener}),
     cells:[[el('div',{className:'menu-item-name'},el('span',{},row.item_name),el('small',{className:'muted'},row.item_code))],[money(row.current_price),'num ra'],[status()]],
     actions:el('div',{},el('button',{type:'button',className:'text-button','aria-label':`Edit ${row.item_name}`,onclick:e=>editItem(row,{opener:e?.currentTarget})},'Edit'),more()),
     mobile:{title:row.item_name,aside:el('span',{className:'num'},money(row.current_price)),meta:row.item_code,status:status()},mobileActions:more()});
   }
  }
  list=listView('Menu items',['Item',['Price','ra'],'Status'],entries,empty(rows.length?'No items match this search':'No menu items yet'));
  holder.replaceChildren(list.node);
  if(state.menuItem)for(const [id,tr] of list.rows)toggleClass(tr,'is-selected',id===state.menuItem);
 }
 draw();
 const reopen=rows.find(r=>r.menu_item_id===state.menuItem);if(reopen)editItem(reopen,{focus:false});else state.menuItem=undefined;
 return {meta:`${rows.length} ${rows.length===1?'item':'items'}${hidden?` · ${hidden} hidden`:''}`,actions:[button('Add item',e=>editItem(null,{opener:e?.currentTarget}),'primary','plus')],
  body:el('div',{className:'menu-management'},el('div',{className:'list-toolbar'},tabsHolder,el('label',{className:'search-field'},icon('search'),search)),holder),aside:panel.aside};
}
// Reservations day control: previous day / "Today, 19 Nov" (opens the date picker) / next day.
function reservationDayLabel(day,current=today()){
 const prefix=day===current?'Today':day===addDays(current,1)?'Tomorrow':day===addDays(current,-1)?'Yesterday':weekdayShort(day);
 return `${prefix}, ${dayShort(day)}`;
}
// Upcoming list day headings: "Today · 3 Dec", "Tomorrow · 4 Dec", then "Saturday · 5 Dec".
function upcomingDayLabel(day,current=today()){
 const prefix=day===current?'Today':day===addDays(current,1)?'Tomorrow':weekday(day);
 return `${prefix} · ${dayShort(day)}`;
}
// disabled: shown but inactive (the Upcoming tab lists every future day, not the selected one).
function reservationDayControl(selectedDate,disabled=false){
 const current=today(),day=selectedDate||current;
 const setDay=value=>{cancelReservationOpening();state.reservationDate=value===current?'':value;state.reservation=null;render();};
 const dateInput=el('input',{id:'reservation-date-filter',className:'date-input',type:'date',min:'1000-01-01',max:'9999-12-30',value:day,'aria-label':'Reservation date',onchange:()=>{if(!dateInput.value||!dateInput.reportValidity())return;setDay(dateInput.value);}});
 const openPicker=()=>{try{dateInput.showPicker();}catch{dateInput.focus?.();}};
 const prev=el('button',{type:'button',className:'icon-button day-step','aria-label':'Previous day',onclick:()=>setDay(addDays(day,-1))},icon('chevron-left'));
 const next=el('button',{type:'button',className:'icon-button day-step','aria-label':'Next day',onclick:()=>setDay(addDays(day,1))},icon('chevron'));
 const picker=button(reservationDayLabel(day,current),openPicker,'secondary','calendar');picker.setAttribute('aria-haspopup','dialog');picker.className+=' day-picker';
 for(const control of [prev,picker,next,dateInput])control.disabled=disabled;
 return el('div',{className:`day-control${disabled?' is-disabled':''}`},prev,picker,next,dateInput);
}
// Masalar day control: "Today" opens the date picker; with a chosen day a second
// "Today" button (first in the group) returns to today.
function floorDayControl(selectedDate){
 const dateInput=el('input',{id:'reservation-date-filter',className:'date-input',type:'date',min:'1000-01-01',max:'9999-12-30',value:selectedDate,'aria-label':'Reservation date',onchange:()=>{if(!dateInput.reportValidity())return;cancelReservationOpening();state.reservationDate=dateInput.value;render();}});
 const openPicker=()=>{try{dateInput.showPicker();}catch{dateInput.focus?.();}};
 const picker=button(selectedDate?dayMonth(selectedDate):'Today',openPicker,'secondary','calendar');picker.setAttribute('aria-haspopup','dialog');
 const clearFilter=selectedDate?button('Today',()=>{cancelReservationOpening();state.reservationDate='';render();},'ghost'):null;
 return el('div',{className:'date-filter'},clearFilter,picker,dateInput);
}
function cancelReservationOpening(){
 const pending=state.reservationRequest;if(!pending)return;
 state.reservationRequest=null;state.reservationOpening=false;
 if(pending.trigger){pending.trigger.disabled=false;pending.trigger.textContent=pending.label;}
 pending.cancelButton?.remove();
}
function editReservation(row,customers,tables,initial={}){
 cancelReservationOpening();
 const initialTable=tables.find(t=>t.table_id===initial.table_id);const start=row?.starts_at||`${initial.day||today()}T18:00:00`,end=row?.ends_at||`${initial.day||today()}T20:00:00`;const customerFields=row?[select('customer_id','Customer',customers,'customer_id',name)]:[{name:'customer_mode',label:'Customer',options:[['existing','Existing customer'],['new','New customer']]},select('customer_id','Customer',customers,'customer_id',name),...customerSpecs.filter(spec=>spec.name!=='email').map(spec=>({...spec,name:`new_${spec.name}`,label:`New customer · ${spec.label}`}))];const specs=[...customerFields,date('day','Date'),{name:'start',label:'Start time',type:'time',required:true},date('endday','End date'),{name:'end',label:'End time',type:'time',required:true},numeric('party_size','Party size',1,100),select('table_id','Table',tables.filter(t=>t.is_active),'table_id',t=>`Table ${t.table_number} · ${t.capacity} guests`)];
 formDialog(row?'Edit reservation':'New reservation',specs,{...row,customer_mode:'existing',table_id:row?.table_id??initial.table_id,day:start.slice(0,10),endday:end.slice(0,10),start:start.slice(11,16),end:end.slice(11,16),party_size:row?.party_size||Math.min(2,initialTable?.capacity||2)},async data=>{const {day,endday,start,end,customer_mode,customer_id,new_first_name,new_last_name,new_phone,...rest}=data;const starts_at=`${day}T${start}:00`,ends_at=`${endday}T${end}:00`;if(ends_at<=starts_at)throw new Error('The end time must be after the start.');
  const payload={...rest,starts_at,ends_at};if(!row&&customer_mode==='new'){if(!new_first_name||!new_last_name)throw new Error('Enter the new customer\'s first and last name.');payload.new_customer={first_name:new_first_name,last_name:new_last_name,phone:new_phone??null};}else payload.customer_id=customer_id;
  await mutate(row?`/reservations/${row.reservation_id}`:'/reservations',row?'PATCH':'POST',payload);});
 const dialog=document.getElementById('dialog-body');
 if(!row){const mode=dialog.querySelector('[name=customer_mode]');const syncCustomerMode=()=>{const isNew=mode.value==='new',existing=dialog.querySelector('[name=customer_id]');existing.disabled=isNew;existing.closest('.field').hidden=isNew;
  for(const key of ['first_name','last_name','phone']){const input=dialog.querySelector(`[name=new_${key}]`);input.disabled=!isNew;input.required=isNew&&['first_name','last_name'].includes(key);input.closest('.field').hidden=!isNew;}};mode.addEventListener('change',syncCustomerMode);syncCustomerMode();}
 let generation=0;async function availability(){const token=++generation,day=dialog.querySelector('[name=day]').value,endday=dialog.querySelector('[name=endday]').value,start=dialog.querySelector('[name=start]').value,end=dialog.querySelector('[name=end]').value,party=Number(dialog.querySelector('[name=party_size]').value),selection=dialog.querySelector('[name=table_id]');if(!day||!endday||!start||!end)return;
 try{const results=await Promise.all(tables.filter(t=>t.is_active).map(async t=>[t,await request(`/tables/${t.table_id}/availability?starts_at=${day}T${start}:00&ends_at=${endday}T${end}:00`)]));if(token!==generation)return;for(const [t,a] of results){const option=[...selection.options].find(o=>Number(o.value)===t.table_id);if(!option)continue;const ownOnly=row&&a.conflicting_reservations.every(r=>r.reservation_id===row.reservation_id);option.disabled=t.capacity<party||(!a.available&&!ownOnly);option.textContent=`Table ${t.table_number} · ${t.capacity} guests${option.disabled?' · Unavailable':''}`;}if(selection.selectedOptions[0]?.disabled)selection.value='';}catch(e){toast(e.message,true);}}
 for(const key of ['day','endday','start','end','party_size'])dialog.querySelector(`[name=${key}]`).addEventListener('change',availability);availability();}
async function reserveTable(tableId,trigger=null){
 if(dialogIsBusy()||document.getElementById('editor-dialog')?.open)return;
 const page=location.pathname,date=state.reservationDate,generation=state.generation,previous=state.reservationRequest;
 if(previous&&previous.tableId===tableId&&previous.page===page&&previous.date===date&&previous.generation===generation)return;
 cancelReservationOpening();
 const pending={tableId,page,date,generation,trigger,label:trigger?.textContent,cancelButton:null};
 state.reservationRequest=pending;state.reservationOpening=true;if(trigger){trigger.disabled=true;trigger.textContent='Opening…';}
 const actions=document.getElementById('page-actions');if(actions){pending.cancelButton=button('Cancel opening',cancelReservationOpening);actions.append(pending.cancelButton);}
 const valid=()=>state.reservationRequest===pending&&location.pathname===page&&state.reservationDate===date&&state.generation===generation&&!dialogIsBusy()&&!document.getElementById('editor-dialog')?.open;
 const selectedDay=date||today();
 try{const [customers,tables]=await Promise.all([all('/customers'),all('/tables')]);
  if(!valid())return;
  const selected=tables.find(t=>t.table_id===tableId);if(!selected?.is_active)throw new Error('The selected table is not available.');
  cancelReservationOpening();editReservation(null,customers,tables,{table_id:tableId,day:selectedDay});
 }catch(error){if(valid())toast(error.message,true);}finally{if(state.reservationRequest===pending)cancelReservationOpening();}
}
function createTable(){
 cancelReservationOpening();formDialog('Add table',[numeric('table_number','Table number',1,65535),numeric('capacity','Capacity',1,100),checkbox('is_active','Active')],{capacity:4,is_active:true},data=>mutate('/tables','POST',data));
}
async function openTablePayments(tableId,tableNumber){
 if(dialogIsBusy())return;
 cancelReservationOpening();closeDialog();
 state.paymentGroup=`table:${tableId}`;state.paymentOrder=null;state.paymentHint=null;
 state.paymentTableContext={table_id:tableId,table_number:tableNumber};
 history.pushState({},'',`/payments?table_id=${tableId}`);await render();
}
function surname(customer){return customer?String(customer.last_name||customer.first_name||'').trim():'';}
function firstName(full){return String(full||'').trim().split(/\s+/)[0]||'';}
async function floor(){const TABLE_FILTERS=[['all','All'],['occupied','Occupied'],['empty','Free'],['reserved','Reserved'],['inactive','Out of service']];const selectedDate=state.reservationDate,currentDay=today(),effectiveDate=selectedDate||currentDay;
 const dayStart=`${effectiveDate}T00:00:00`,dayEnd=`${addDays(effectiveDate,1)}T00:00:00`;
 // Tables and reservations decide status; orders and customers only add detail, so their failure hides that detail.
 const [tables,reservations,currentReservations,orders,customers]=await Promise.all([all('/tables'),all(`/reservations?date=${encodeURIComponent(effectiveDate)}`),effectiveDate===currentDay?null:all(`/reservations?date=${encodeURIComponent(currentDay)}`),all('/orders').catch(()=>null),all('/customers').catch(()=>null)]);
 const now=nowStamp(),customerById=new Map((customers||[]).map(c=>[c.customer_id,c]));
 const info=tables.map(t=>{
  const bookings=reservations.filter(r=>r.table_id===t.table_id&&['CONFIRMED','SEATED'].includes(r.status)&&r.starts_at<dayEnd&&r.ends_at>dayStart).sort((a,b)=>a.starts_at.localeCompare(b.starts_at));
  const reserved=Boolean(t.is_active&&bookings.length),occupied=Boolean(t.is_occupied);
  const active=(orders||[]).filter(o=>o.table_id===t.table_id&&['OPEN','BILLED'].includes(o.status)).sort((a,b)=>String(a.ordered_at).localeCompare(String(b.ordered_at)));
  const kind=!t.is_active?'inactive':occupied?'occupied':reserved?'reserved':'empty';
  const statusText=!t.is_active?'Out of service':occupied?'Occupied':'Free';
  const next=bookings.find(b=>b.ends_at>now)||bookings[0];
  return {t,bookings,reserved,occupied,active,kind,statusText,next,opened:active[0]?.ordered_at||null,waiter:active.find(o=>o.order_employee_name)?.order_employee_name||null,
   total:active.length?sumAmounts(active.map(o=>o.total_amount)):null,billed:active.some(o=>o.status==='BILLED')};
 });
 const tileBody=x=>{
  if(x.kind==='inactive')return el('span',{className:'tile-line'},'Out of service');
  if(x.kind==='empty')return el('span',{className:'tile-line'},'Free');
  if(x.kind==='reserved'){const b=x.next;return el('span',{className:'tile-bottom'},el('span',{className:'tile-line tile-reservation'},icon('clock'),[clock(b.starts_at),surname(customerById.get(b.customer_id))].filter(Boolean).join(' · ')),el('span',{className:'tile-line'},`${b.party_size} guests`));}
  const meta=[x.opened?elapsedLabel(x.opened,now):null,firstName(x.waiter)||null,x.reserved?'reserved':null].filter(Boolean).join(' · ');
  return el('span',{className:'tile-bottom'},meta?el('span',{className:'tile-line'},meta):null,x.total!==null?el('span',{className:'tile-amount'},money(x.total),x.billed?el('span',{className:'tile-bill'},'Bill'):null):null);
 };
 const tiles=new Map(info.map(x=>[x.t.table_id,el('button',{type:'button',className:`table-tile is-${x.kind}`,'data-table-id':x.t.table_id,'data-kind':x.kind,'data-reserved':String(x.reserved),'aria-pressed':'false',onclick:()=>selectTable(x.t.table_id)},
  el('span',{className:'tile-top'},el('span',{className:'tile-no'},el('span',{className:'visually-hidden'},'Table '),x.t.table_number),el('span',{className:'tile-cap'},icon('guests'),x.t.capacity,el('span',{className:'visually-hidden'},' guests'))),
  el('span',{className:'visually-hidden'},`Status: ${x.statusText}`,x.reserved?', reserved':''),tileBody(x))]));
 const counts=Object.fromEntries(TABLE_FILTERS.map(([key])=>[key,key==='all'?info.length:info.filter(x=>x.kind===key).length]));
 const filter=TABLE_FILTERS.some(([key])=>key===state.tableFilter)?state.tableFilter:'all';
 const grid=el('div',{className:'table-grid'},[...tiles.values()]);
 const applyFilter=key=>{state.tableFilter=key;for(const x of info)tiles.get(x.t.table_id).hidden=!(key==='all'||x.kind===key);for(const b of seg.children||[]){const on=(b.dataset?.value??b.attrs?.['data-value'])===key;toggleClass(b,'is-on',on);b.setAttribute('aria-pressed',String(on));}seg.reveal?.();};
 const seg=segmented('Filter by status',TABLE_FILTERS.map(([value,label])=>({value,label,count:counts[value]})),filter,applyFilter);
 const swatch=cls=>el('span',{className:`legend-swatch ${cls}`,'aria-hidden':'true'});
 const legend=el('p',{className:'table-legend'},el('span',{},swatch('is-occupied'),'Occupied'),el('span',{},swatch('is-reserved'),'Reserved today'),el('span',{},el('span',{className:'tile-bill'},'Bill'),'Bill prepared, awaiting payment'));
 // Detail panel: side panel on desktop, bottom sheet on small screens.
 const aside=el('aside',{className:'detail-panel',hidden:true,'aria-label':'Selected table',tabindex:'-1'});
 const sheet=sheetFocus(aside);
 function closePanel(){const id=state.selectedTable;aside.hidden=true;aside.replaceChildren();state.selectedTable=null;state.closePanel=null;for(const tile of tiles.values()){toggleClass(tile,'is-selected',false);tile.setAttribute('aria-pressed','false');}if(!sheet.close())tiles.get(id)?.focus?.();}
 async function selectTable(tableId,{focus=true}={}){
  const x=info.find(i=>i.t.table_id===tableId);if(!x)return;
  state.selectedTable=tableId;state.closePanel=closePanel;
  for(const [id,tile] of tiles){const on=id===tableId;toggleClass(tile,'is-selected',on);tile.setAttribute('aria-pressed',String(on));}
  aside.hidden=false;if(focus)sheet.open(tiles.get(tableId));await fillPanel(x);if(focus)aside.focus?.();
 }
 async function fillPanel(x){
  const t=x.t,row=(label,value,cls='')=>el('div',{className:`panel-row ${cls}`},el('span',{className:'panel-label'},label),el('span',{className:'panel-value'},value));
  const close=el('button',{type:'button',className:'icon-button','aria-label':'Close panel',onclick:closePanel},icon('x'));
  const head=el('div',{className:'panel-head'},el('div',{},el('h2',{className:'panel-title'},`Table ${t.table_number}`),el('p',{className:'muted'},`Seats ${t.capacity}`)),close);
  const kindLabel={occupied:'Occupied',reserved:'Reserved',empty:'Free',inactive:'Out of service'}[x.kind];
  const facts=el('div',{className:'panel-facts'},row('Status',el('span',{className:`tag is-${x.kind}`},kindLabel)),
   x.occupied&&x.opened?row('Opened',[clock(x.opened),elapsedLabel(x.opened,now)].filter(Boolean).join(' · ')):null,x.occupied&&x.waiter?row('Waiter',x.waiter):null);
  const settings=admin?button('Table settings',()=>{cancelReservationOpening();formDialog('Table settings',[numeric('capacity','Capacity',1,100),checkbox('is_active','Active')],t,data=>mutate(`/tables/${t.table_id}`,'PATCH',data));},'ghost'):null;
  if(x.kind==='inactive'){aside.replaceChildren(...[head,facts,settings?el('div',{className:'panel-links'},settings):null].filter(Boolean));return;}
  const dayTitle=effectiveDate===currentDay?'Today\'s reservations':`Reservations on ${dayMonth(effectiveDate)}`;
  const bookingList=x.bookings.length?el('ul',{className:'panel-list'},x.bookings.map(b=>el('li',{},el('span',{className:'num'},`${clock(b.starts_at)}–${clock(b.ends_at)}`),el('span',{},[surname(customerById.get(b.customer_id)),`${b.party_size} guests`].filter(Boolean).join(' · '))))):el('p',{className:'muted'},'No reservations for this table.');
  const reservationsSection=el('div',{className:'panel-section'},el('h3',{},dayTitle),bookingList,el('div',{className:'panel-links'},button('New reservation',event=>reserveTable(t.table_id,event?.currentTarget),'ghost'),settings));
  if(!x.occupied){
   const open=button('Open order',()=>createOrder(t.table_id),'primary');
   if(t.has_seated_party){open.disabled=true;open.setAttribute('title','A new order cannot be opened until the seated reservation is finished.');}
   aside.replaceChildren(head,facts,el('div',{className:'panel-actions'},open),reservationsSection);return;
  }
  const ordersBox=el('div',{className:'panel-orders'},el('p',{role:'status'},'Loading orders…'));
  const actions=el('div',{className:'panel-actions'});
  aside.replaceChildren(head,facts,ordersBox,actions,reservationsSection);
  await loadTableOrders(t,ordersBox,actions);
 }
 async function loadTableOrders(t,box,actions){
  box.replaceChildren(el('p',{role:'status'},'Loading orders…'));actions.replaceChildren();
  try{
   const list=await all(`/tables/${t.table_id}/orders`);
   if(list.some(order=>order.table_id!==t.table_id))throw new Error('Order details do not match the table.');
   const details=await Promise.all(list.map(async order=>{
    try{const row=await request(`/orders/${order.order_id}`);
     if(row.order_id!==order.order_id||row.table_id!==t.table_id)throw new Error('Order details do not match the table.');
     return ['OPEN','BILLED'].includes(row.status)&&!(row.status==='BILLED'&&cents(row.balance_due)===0n)?row:null;
    }catch(error){return {error,order_id:order.order_id};}
   }));
   const visible=details.filter(Boolean);
   if(!visible.length){box.replaceChildren(empty('No active orders at this table.'));return;}
   box.replaceChildren(...visible.map(row=>row.error?el('p',{role:'alert',className:'form-error'},`Could not load order #${row.order_id}: ${row.error.message}`):orderBlock(row)));
   // Open order: prepare the bill first (existing bill flow); billed order: take payment.
   const open=visible.find(row=>!row.error&&row.status==='OPEN'&&cents(row.paid_amount)===0n);
   const billed=visible.find(row=>!row.error&&row.status==='BILLED'&&cents(row.balance_due)>0n);
   const prepare=open?button('Prepare bill',()=>confirmDialog('Prepare bill','Items can no longer be changed. Continue?',()=>mutate(`/orders/${open.order_id}/bill`,'POST',{})),'primary'):null;
   const pay=billed?button('Take payment',()=>openTablePayments(t.table_id,t.table_number),open?'secondary':'primary'):null;
   actions.replaceChildren(...[prepare,pay,open?button('Add items',()=>editOrder(open.order_id),'secondary','plus'):null].filter(Boolean));
  }catch(error){box.replaceChildren(el('p',{role:'alert',className:'form-error'},`Could not load orders: ${error.message}`),button('Try again',()=>loadTableOrders(t,box,actions)));}
 }
 function orderBlock(row){
  const editable=row.status==='OPEN'&&cents(row.paid_amount)===0n;
  const totals=el('div',{className:'panel-totals'},el('div',{className:'panel-row'},el('span',{className:'panel-label'},'Paid'),el('span',{className:'num'},money(row.paid_amount))),el('div',{className:'panel-row is-total'},el('span',{},'Remaining'),el('span',{className:'num'},money(row.balance_due))));
  return el('section',{className:'panel-order'},el('div',{className:'panel-row'},el('h3',{},`Order #${row.order_id}`),editable?button('Edit',()=>editOrder(row.order_id),'ghost'):null),
   row.items.length?el('ul',{className:'line-items'},row.items.map(item=>el('li',{},el('span',{className:'line-qty'},`${item.quantity}×`),el('span',{},item.item_name||'Item'),el('span',{className:'num'},money(lineAmount(item)))))):empty('No items on this order yet.'),totals);
 }
 if(state.selectedTable&&tiles.has(state.selectedTable))selectTable(state.selectedTable,{focus:false});
 applyFilter(filter);
 return {actions:[floorDayControl(selectedDate),...(admin?[el('button',{type:'button',className:'button secondary collapse-label','aria-label':'Add table',onclick:createTable},icon('plus'),el('span',{className:'button-label'},'Add table'))]:[])],body:el('div',{className:'floor'},seg,grid,legend),aside,selectTable};
}
function reservationStatus(value){const [text,tone]={CONFIRMED:['Confirmed','confirmed'],SEATED:['Seated','seated'],COMPLETED:['Completed',''],NO_SHOW:['No-show','noshow'],CANCELLED:['Cancelled','']}[value]||[value,''];return dotStatus(text,tone);}
async function bookings(){
 const selectedDate=state.reservationDate,current=today(),day=selectedDate||current,now=nowStamp();
 // The selected day drives every tab except Upcoming, which lists all confirmed reservations from now on.
 const [rows,everything,customers,tables]=await Promise.all([all(`/reservations?date=${encodeURIComponent(day)}`),all('/reservations'),all('/customers'),all('/tables')]);
 const customerById=new Map(customers.map(c=>[c.customer_id,c]));const tableNames=new Map(tables.map(t=>[t.table_id,t.table_number]));
 const guest=r=>{const c=customerById.get(r.customer_id);return c?name(c):'Guest';};
 const tableLabel=r=>`Table ${tableNames.get(r.table_id)??r.table_id}`;
 const timeRange=r=>`${clock(r.starts_at)} – ${clock(r.ends_at)}`;
 const sorted=[...rows].sort((a,b)=>String(a.starts_at).localeCompare(String(b.starts_at))||a.reservation_id-b.reservation_id);
 const TABS=[['all','All'],['CONFIRMED','Upcoming'],['SEATED','Seated'],['COMPLETED','Completed'],['NO_SHOW','No-show'],['CANCELLED','Cancelled']];
 const filter=TABS.some(([key])=>key===state.reservationStatus)?state.reservationStatus:'all';
 const upcoming=everything.filter(r=>r.status==='CONFIRMED'&&String(r.starts_at).replace(' ','T')>=now)
  .sort((a,b)=>String(a.starts_at).localeCompare(String(b.starts_at))||a.reservation_id-b.reservation_id);
 const upcomingMode=filter==='CONFIRMED';
 const counts=Object.fromEntries(TABS.map(([key])=>[key,key==='all'?sorted.length:key==='CONFIRMED'?upcoming.length:sorted.filter(r=>r.status===key).length]));
 const tabs=segmented('Filter by status',TABS.map(([value,label])=>({value,label,count:counts[value]})),filter,value=>{state.reservationStatus=value;render();});
 const visible=upcomingMode?upcoming:sorted.filter(r=>filter==='all'||r.status===filter);
 const edit=row=>editReservation(row,customers,tables,{day});
 const panel=detailPanel('Selected reservation');
 let list=null;
 function closePanel(){const id=state.reservation;state.reservation=null;state.closePanel=null;for(const tr of list?.rows.values()||[])toggleClass(tr,'is-selected',false);if(!panel.close())list?.rows.get(id)?.querySelector?.('button')?.focus?.();}
 function openReservation(r,{opener=null,focus=true}={}){
  state.reservation=r.reservation_id;state.closePanel=closePanel;
  for(const [id,tr] of list.rows)toggleClass(tr,'is-selected',id===r.reservation_id);
  const c=customerById.get(r.customer_id),editable=r.status==='CONFIRMED';
  const startsIn=r.starts_at>now?elapsedLabel(now,r.starts_at):null;
  const viewCustomer=admin&&c?el('a',{href:'/customers',className:buttonClass('ghost'),onclick:()=>{state.customerSearch=name(c);}},'View customer'):null;
  const guestRows=c?el('div',{className:'panel-section'},el('h3',{},'Guest'),el('div',{className:'panel-facts'},
   panelRow('Phone',c.phone?el('a',{href:phoneHref(c.phone),className:'num'},phoneLabel(c.phone)):el('span',{className:'muted'},'—')),
   panelRow('Email',c.email?el('span',{},c.email):el('span',{className:'muted'},'—'))),viewCustomer?el('div',{className:'panel-links'},viewCustomer):null):null;
  const actions=editable?el('div',{className:'panel-actions'},button('Edit reservation',()=>edit(r),'secondary'),
   button('Cancel reservation',()=>confirmDialog('Cancel reservation',`Cancel the reservation for ${guest(r)}?`,()=>mutate(`/reservations/${r.reservation_id}/cancel`,'POST',{},'Reservation cancelled.'),'danger'),'danger')):null;
  panel.open([panel.head(guest(r),`${tableLabel(r)} · ${r.party_size} ${r.party_size===1?'guest':'guests'}`,closePanel),
   el('div',{className:'panel-facts'},panelRow('Status',reservationStatus(r.status)),panelRow('Time',el('span',{className:'num'},timeRange(r))),
    startsIn?panelRow('Starts',el('span',{className:'num'},`in ${startsIn}`)):null),guestRows,actions],{opener,focus});
 }
 // Upcoming: grouped by day, no Now line (the list already starts now). Other tabs: one day with the Now line.
 const entries=[];let nowShown=upcomingMode||day!==current,group=null;
 const nowEntry={group:`Now · ${clock(now)}`,className:'now-row'};
 for(const r of visible){
  if(upcomingMode){const d=String(r.starts_at).slice(0,10);if(d!==group){group=d;entries.push({group:upcomingDayLabel(d,current)});}}
  if(!nowShown&&r.starts_at>now){entries.push(nowEntry);nowShown=true;}
  const cancelled=r.status==='CANCELLED';
  entries.push({key:r.reservation_id,className:cancelled?'is-muted':null,link:`${guest(r)}, ${timeRange(r)}`,open:opener=>openReservation(r,{opener}),
   cells:[[timeRange(r),'num'],[el('span',{className:cancelled?'is-cancelled':null},guest(r))],[tableLabel(r)],[r.party_size,'num'],[reservationStatus(r.status)]],
   mobile:{title:el('span',{className:cancelled?'is-cancelled':null},guest(r)),aside:el('span',{className:'num'},timeRange(r)),meta:`${tableLabel(r)} · ${r.party_size} ${r.party_size===1?'guest':'guests'}`,status:reservationStatus(r.status)}});
 }
 if(!nowShown&&visible.length)entries.push(nowEntry);
 list=listView('Reservations',['Time','Guest','Table',['Party','num'],'Status'],entries,empty(upcomingMode?'No upcoming reservations':rows.length?'No reservations with this status':'No reservations on this day'));
 const preselected=visible.find(r=>r.reservation_id===state.reservation);if(preselected)openReservation(preselected,{focus:false});else state.reservation=null;
 return {actions:[button('New reservation',()=>edit(null),'primary','plus')],
  body:el('div',{className:'reservations'},el('div',{className:'orders-toolbar'},reservationDayControl(selectedDate,upcomingMode),el('div',{className:'order-tabs'},tabs)),list.node),aside:panel.aside};
}
async function createOrder(tableId=null){
 const [tables,employees,reservations,menu]=await Promise.all([all('/tables'),request('/employee-options'),all('/reservations'),all('/menu-items')]);
 if(dialogIsBusy())return;
 const available=menu.filter(m=>m.is_available),quantities=new Map();
 const total=el('p',{role:'status','aria-live':'polite'},'Estimated total: '+money('0'));
 const grid=el('div',{className:'order-category-list'});
 const categories=orderCategories(available);
 const category=el('select',{'aria-label':'Item category'},el('option',{value:''},'All categories'),categories.map(c=>el('option',{value:c},c)));
 const cards=available.map(m=>({category:orderCategory(m.category),node:productCard(m,0,quantity=>{
  quantities.set(m.menu_item_id,quantity);
  try{total.textContent='Estimated total: '+money(previewTotal(menu,quantities));}catch(error){total.textContent=[...quantities.values()].every(q=>q===0)?'Estimated total: '+money('0'):error.message;}
 })}));
 const show=()=>grid.replaceChildren(...categories.filter(c=>!category.value||c===category.value).map(c=>el('section',{className:'order-category-section'},el('h3',{},c),el('div',{className:'order-product-grid'},cards.filter(card=>card.category===c).map(card=>card.node)))));
 category.addEventListener('change',show);show();
 const specs=[select('table_id','Table (leave empty for takeaway)',tables.filter(t=>t.is_active&&!t.is_occupied&&!t.has_seated_party),'table_id',t=>`Table ${t.table_number}`,true),select('reservation_id','Reservation (optional)',reservations.filter(r=>r.status==='CONFIRMED'),'reservation_id',r=>`#${r.reservation_id} · ${timeLabel(r.starts_at)}`,true)];
 if(admin)specs.push(select('employee_id','Taken by',employees,'employee_id',e=>`${name(e)} · ${job[e.role]}`));
 formDialog('New order',specs,{table_id:tableId,employee_id:employeeId||employees[0]?.employee_id},async data=>{
  if(!admin)data.employee_id=employeeId;
  const payload=orderPayload(data,menu,quantities,reservations);
  const order=await request('/orders',{method:'POST',body:payload});state.order=order.order_id;history.pushState({},'','/orders');toast(`Order created. Total: ${money(order.total_amount)}`);await render();
 },null,null,el('div',{},category,available.length?grid:empty('No items on sale'),total));
}
async function editOrder(orderId,trigger){
 if(dialogIsBusy())return;
 const generation=state.generation,editRequest={};state.editRequest=editRequest;
 if(trigger)trigger.disabled=true;
 try{
  const [row,menu]=await Promise.all([request(`/orders/${orderId}`),all('/menu-items')]);
  if(state.generation!==generation||state.editRequest!==editRequest)return;
  if(row.order_id!==orderId)throw new Error('Order details do not match.');
  if(row.status!=='OPEN'||cents(row.paid_amount)>0n)throw new Error('Only open orders without payments can be edited.');
  const quantities=new Map(row.items.map(item=>[item.line_number,item.quantity])),additions=new Map();
  const total=el('p',{role:'status','aria-live':'polite'},'Estimated total: '+money(row.total_amount));
  const update=()=>{try{total.textContent='Estimated total: '+money(editPreview(row,quantities,menu,additions));}catch(error){total.textContent=error.message;}};
  const existing=el('div',{className:'order-product-grid'},row.items.map(item=>productCard({...menu.find(m=>m.menu_item_id===item.menu_item_id),...item},item.quantity,q=>{quantities.set(item.line_number,q);update();})));
  const available=menu.filter(m=>m.is_available),categories=orderCategories(available);
  const cards=available.map(item=>({category:orderCategory(item.category),node:productCard(item,0,q=>{additions.set(item.menu_item_id,q);update();})}));
  const grid=el('div',{className:'order-category-list'});
  const category=el('select',{'aria-label':'Category of items to add'},el('option',{value:''},'All categories'),categories.map(c=>el('option',{value:c},c)));
  const show=()=>grid.replaceChildren(...categories.filter(c=>!category.value||category.value===c).map(c=>el('section',{className:'order-category-section'},el('h3',{},c),el('div',{className:'order-product-grid'},cards.filter(card=>card.category===c).map(card=>card.node)))));
  category.addEventListener('change',show);show();
  formDialog(`Edit order #${orderId}`,[],{},async()=>{
   const payload=editPayload(row,quantities,menu,additions);
   const saved=await request(`/orders/${orderId}/items`,{method:'PUT',body:payload});
   state.order=orderId;toast(`Order updated. Total: ${money(saved.total_amount)}`);await render();
  },null,'Set the quantity to 0 to remove an item.',el('div',{},el('h3',{},'Current items'),row.items.length?existing:empty('No items on the order'),el('h3',{},'Add items'),category,available.length?grid:empty('No items on sale'),total),'Save changes');
 }catch(error){toast(error.message,true);}finally{if(trigger)trigger.disabled=false;}
}
const ORDER_STATUS={OPEN:['Open','is-open'],BILLED:['Awaiting payment','is-billed'],CLOSED:['Completed','is-closed'],CANCELLED:['Cancelled','is-cancelled']};
function orderStatusLabel(value){const [text,cls]=ORDER_STATUS[value]||[value,''];return el('span',{className:`order-status ${cls}`},el('i',{'aria-hidden':'true'}),text);}
function orderTableLabel(order){return order.table_number==null?'Takeaway':`Table ${order.table_number}`;}
function orderDayLabel(day,current=today()){
 if(day===current)return `Today · ${dayMonth(day)}`;
 if(day===addDays(current,-1))return `Yesterday · ${dayMonth(day)}`;
 return `${weekday(day)}, ${day.slice(0,4)===current.slice(0,4)?dayMonth(day):dayMonthYear(day)}`;
}
function summaryNodes(summary){return [el('span',{},summary.text),...(summary.more?[el('span',{className:'muted'},` +${summary.more}`)]:[])];}
function itemsSummary(items){
 const parts=items.map(item=>`${item.item_name||'Item'} ×${item.quantity}`);
 return {text:parts.slice(0,3).join(', '),more:Math.max(0,parts.length-3)};
}
// Popover form used by the date and filter buttons; values merge into state.orderFilters.
function orderFilterPopover(id,specs){
 const current=state.orderFilters||{},fields=specs.map(s=>field(s,current[s.name]||'')),error=el('p',{role:'alert',className:'form-error'});
 const close=el('button',{type:'button',className:'icon-button popover-close','aria-label':'Close filter',onclick:()=>{form.hidden=true;form.onclosepopover?.();}},icon('x'));
 const form=el('form',{className:'filter-popover',id,hidden:true},close,el('div',{className:'filter-fields'},fields.map(f=>f.wrapper)),
  el('div',{className:'filter-actions'},el('button',{type:'submit',className:buttonClass('primary')},'Apply'),button('Clear',()=>{const next={...current};for(const s of specs)delete next[s.name];state.orderFilters=next;render();},'ghost')),error);
 form.addEventListener('submit',e=>{e.preventDefault();if(!form.reportValidity())return;try{const next={...current,...values(fields)};filterOrders([],next);state.orderFilters=next;render();}catch(err){error.textContent=err.message;}});
 return form;
}
async function ordersPage(){
 const allOrders=await all('/orders');
 const sorted=[...allOrders].sort((a,b)=>String(b.ordered_at).localeCompare(String(a.ordered_at))||b.order_id-a.order_id);
 const ranged=filterOrders(sorted,state.orderFilters),now=nowStamp(),day=today();
 const openCount=allOrders.filter(o=>o.status==='OPEN').length,billedCount=allOrders.filter(o=>o.status==='BILLED').length;
 const STATUS_TABS=[['all','All'],['OPEN','Open'],['BILLED','Awaiting payment'],['CLOSED','Completed'],['CANCELLED','Cancelled']];
 const statusFilter=STATUS_TABS.some(([key])=>key===state.orderStatus)?state.orderStatus:'all';
 const summaries=state.orderItemSummaries||(state.orderItemSummaries=new Map());
 const headers=['No','Table','Time','Duration','Items',...(admin?['Waiter']:[]),'Amount','Status'];
 const columns=headers.length+1;
 const search=el('input',{type:'search',placeholder:'Order no., table or waiter','aria-label':'Search orders',value:state.orderSearch||'',oninput:e=>{state.orderSearch=e.target.value;draw();}});
 const matches=order=>{const q=String(state.orderSearch||'').trim().toLocaleLowerCase('en-US');if(!q)return true;
  return [`#${order.order_id}`,String(order.order_id),orderTableLabel(order),admin?String(order.order_employee_name||''):''].some(v=>v.toLocaleLowerCase('en-US').includes(q));};
 const range=state.orderFilters||{};
 const dateLabel=range.start||range.end?[range.start?dayMonth(range.start):'…',range.end?dayMonth(range.end):'…'].join(' – '):'All dates';
 const datePopover=orderFilterPopover('order-date-filter',[{name:'start',label:'Start',type:'date'},{name:'end',label:'End',type:'date'}]);
 const morePopover=admin?orderFilterPopover('order-more-filter',[{name:'table',label:'Table number',type:'number',min:1,step:'1'},{name:'minimum',label:'Minimum amount ($)',inputmode:'decimal'},{name:'maximum',label:'Maximum amount ($)',inputmode:'decimal'}]):null;
 const toggleFor=(label,symbol,popover)=>{const control=button(label,()=>{const opening=popover.hidden;for(const p of [datePopover,morePopover].filter(Boolean))p.hidden=true;for(const b of toggles)b.setAttribute('aria-expanded','false');popover.hidden=!opening;control.setAttribute('aria-expanded',String(opening));},'secondary',symbol);control.setAttribute('aria-expanded','false');control.setAttribute('aria-controls',popover.attrs?.id??popover.id);return control;};
 const toggles=[toggleFor(dateLabel,'calendar',datePopover),...(morePopover?[toggleFor('Filter','filter',morePopover)]:[])];
 const tabs=el('div',{className:'order-tabs'});
 const tbody=el('tbody',{}),wrap=el('div',{className:'table-wrap'});
 const aside=el('aside',{className:'detail-panel',hidden:true,'aria-label':'Selected order',tabindex:'-1'});
 const rows=new Map();let panelVersion=0;
 const sheet=sheetFocus(aside);
 function closePanel(){panelVersion++;const id=state.order;aside.hidden=true;aside.replaceChildren();state.order=null;state.closePanel=null;for(const r of rows.values())toggleClass(r,'is-selected',false);if(!sheet.close())rows.get(id)?.querySelector?.('button')?.focus?.();}
 async function openOrder(order,{focus=true,opener=null}={}){
  const version=++panelVersion;state.order=order.order_id;state.closePanel=closePanel;
  for(const [id,r] of rows)toggleClass(r,'is-selected',id===order.order_id);
  aside.hidden=false;
  const close=el('button',{type:'button',className:'icon-button','aria-label':'Close panel',onclick:closePanel},icon('x'));
  const head=el('div',{className:'panel-head'},el('div',{},el('h2',{className:'panel-title'},`Order #${order.order_id}`),el('p',{className:'muted'},`${orderTableLabel(order)} · ${dayMonth(order.ordered_at)} ${clock(order.ordered_at)}`)),close);
  const body=el('div',{className:'panel-orders'},el('p',{role:'status'},'Loading items…'));
  aside.replaceChildren(head,body);if(focus){sheet.open(opener||rows.get(order.order_id)?.querySelector?.('button'));aside.focus?.();}
  try{
   const row=await request(`/orders/${order.order_id}`);
   if(version!==panelVersion)return;
   if(row.order_id!==order.order_id)throw new Error('Order details do not match.');
   const editable=row.status==='OPEN'&&cents(row.paid_amount)===0n,unpaid=cents(row.paid_amount)===0n;
   const facts=el('div',{className:'panel-facts'},el('div',{className:'panel-row'},el('span',{className:'panel-label'},'Status'),orderStatusLabel(row.status)),
    admin?el('div',{className:'panel-row'},el('span',{className:'panel-label'},'Waiter'),el('span',{},order.order_employee_name?.trim()||'Not set')):null,
    ['OPEN','BILLED'].includes(row.status)?el('div',{className:'panel-row'},el('span',{className:'panel-label'},'Duration'),el('span',{className:'num'},elapsedLabel(order.ordered_at,now)||'—')):null);
   const lines=row.items.length?el('ul',{className:'line-items'},row.items.map(item=>el('li',{},el('span',{className:'line-qty'},`${item.quantity}×`),el('span',{},item.item_name||'Item'),el('span',{className:'num'},money(lineAmount(item)))))):empty('No items on this order yet.');
   const totals=el('div',{className:'panel-totals'},
    el('div',{className:'panel-row'},el('span',{className:'panel-label'},'Total'),el('span',{className:'num'},money(row.total_amount))),
    el('div',{className:'panel-row'},el('span',{className:'panel-label'},'Paid'),el('span',{className:'num'},money(row.paid_amount))),
    el('div',{className:'panel-row is-total'},el('span',{},'Remaining'),el('span',{className:'num'},money(row.balance_due))));
   const actions=el('div',{className:'panel-actions'},
    editable?button('Prepare bill',()=>confirmDialog('Prepare bill','Items can no longer be changed. Continue?',()=>mutate(`/orders/${row.order_id}/bill`,'POST',{})),'primary'):null,
    row.status==='BILLED'?(row.table_id?button('Take payment',()=>openTablePayments(row.table_id,row.table_number??order.table_number),'primary'):el('a',{href:'/payments',className:buttonClass('primary')},'Take payment')):null,
    editable?button('Edit',()=>editOrder(row.order_id),'secondary'):null,
    ['OPEN','BILLED'].includes(row.status)&&unpaid?button('Cancel order',()=>confirmDialog('Cancel order','Cancel this unpaid order?',()=>mutate(`/orders/${row.order_id}/cancel`,'POST',{}),'danger'),'danger'):null);
   body.replaceChildren(facts,lines,totals,actions);
  }catch(error){if(version!==panelVersion)return;body.replaceChildren(el('p',{role:'alert',className:'form-error'},`Could not load items: ${error.message}`),button('Try again',()=>openOrder(order,{focus:false})));}
 }
 function orderRow(order){
  const open=['OPEN','BILLED'].includes(order.status);
  const link=el('button',{type:'button',className:'row-link','aria-label':`Order #${order.order_id} details`,onclick:e=>openOrder(order,{opener:e?.currentTarget})},`#${order.order_id}`);
  const items=el('td',{className:'items'});const cached=summaries.get(order.order_id);
  if(Array.isArray(order.item_lines))items.append(...summaryNodes(itemsSummary(order.item_lines)));
  else if(cached&&cached.key===`${order.status}|${order.total_amount}`)items.append(...summaryNodes(cached));
  const tr=el('tr',{className:'order-row',onclick:e=>{if(e?.target?.closest?.('button'))return;openOrder(order);}},
   el('td',{},link),el('td',{},orderTableLabel(order)),el('td',{className:'num'},clock(order.ordered_at)),
   el('td',{className:'num muted'},open?(elapsedLabel(order.ordered_at,now)||'—'):'—'),items,
   ...(admin?[el('td',{},order.order_employee_name?.trim()||'Not set')]:[]),
   el('td',{className:`num ra${order.status==='CANCELLED'?' is-cancelled':''}`},money(order.total_amount)),
   el('td',{},orderStatusLabel(order.status)),el('td',{className:'chevron-cell'},icon('chevron')));
  rows.set(order.order_id,tr);
  // Small screens: the same order as one tappable list row (three lines).
  const mobileItems=el('span',{className:'oi-items'});
  if(Array.isArray(order.item_lines))mobileItems.append(...summaryNodes(itemsSummary(order.item_lines)));
  else if(cached&&cached.key===`${order.status}|${order.total_amount}`)mobileItems.append(...summaryNodes(cached));
  const meta=[clock(order.ordered_at),open?elapsedLabel(order.ordered_at,now):null,admin?order.order_employee_name?.trim():null].filter(Boolean).join(' · ');
  const li=el('li',{},el('button',{type:'button',className:'order-item',onclick:e=>openOrder(order,{opener:e?.currentTarget})},
   el('span',{className:'oi-line'},el('span',{className:'oi-title'},`#${order.order_id} · ${orderTableLabel(order)}`),el('span',{className:`oi-amount num${order.status==='CANCELLED'?' is-cancelled':''}`},money(order.total_amount))),
   mobileItems,
   el('span',{className:'oi-line'},el('span',{className:'oi-meta'},meta),orderStatusLabel(order.status))));
  return {tr,items:[items,mobileItems],li};
 }
 async function fillSummaries(list){
  // GET /orders carries item_lines; per-order detail requests are only a fallback for responses without it.
  const queue=list.filter(o=>{if(Array.isArray(o.item_lines))return false;const c=summaries.get(o.order_id);return !(c&&c.key===`${o.status}|${o.total_amount}`);});
  const worker=async()=>{for(let o=queue.shift();o;o=queue.shift()){try{const row=await request(`/orders/${o.order_id}`);if(row.order_id!==o.order_id)continue;
   const s=itemsSummary(row.items||[]);summaries.set(o.order_id,{key:`${o.status}|${o.total_amount}`,...s});for(const cell of cells.get(o.order_id)||[])cell.replaceChildren(...summaryNodes(s));}catch{/* summary is optional */}}};
  await Promise.all(Array.from({length:Math.min(6,queue.length)},worker));
 }
 const cells=new Map();
 function draw(){
  const searched=ranged.filter(matches);
  const counts=Object.fromEntries(STATUS_TABS.map(([key])=>[key,key==='all'?searched.length:searched.filter(o=>o.status===key).length]));
  tabs.replaceChildren(segmented('Filter by status',STATUS_TABS.map(([value,label])=>({value,label,count:counts[value]})),statusFilter,value=>{state.orderStatus=value;render();}));
  const visible=searched.filter(o=>statusFilter==='all'||o.status===statusFilter);
  rows.clear();cells.clear();tbody.replaceChildren();
  const list=el('ul',{className:'order-list','aria-label':'Orders'});
  let group=null;
  for(const order of visible){
   const d=String(order.ordered_at).slice(0,10);
   if(d!==group){group=d;tbody.append(el('tr',{className:'group-row'},el('td',{colspan:columns},orderDayLabel(d,day))));list.append(el('li',{className:'order-list-group'},orderDayLabel(d,day)));}
   const {tr,items,li}=orderRow(order);cells.set(order.order_id,items);tbody.append(tr);list.append(li);
  }
  wrap.replaceChildren(...(visible.length?[list]:[]),visible.length?el('table',{className:'orders-table','aria-label':'Orders'},el('thead',{},el('tr',{},headers.map(title=>el('th',{scope:'col',className:['Amount'].includes(title)?'ra':null},title)),el('th',{scope:'col'},el('span',{className:'visually-hidden'},'Open')))),tbody):empty('No orders match these filters'));
  fillSummaries(visible);
  return visible;
 }
 const visible=draw();
 // A table-screen navigation or successful save may preselect one order.
 const preselected=visible.find(o=>o.order_id===state.order);if(preselected)openOrder(preselected,{focus:false});
 for(const popover of [datePopover,morePopover].filter(Boolean))popover.onclosepopover=()=>toggles.forEach(b=>b.setAttribute('aria-expanded','false'));
 const toolbar=el('div',{className:'orders-toolbar'},tabs,el('div',{className:`orders-tools${toggles.length>1?' has-two':''}`},el('label',{className:'search-field'},icon('search'),search),...toggles));
 return {meta:`${openCount} open · ${billedCount} awaiting payment`,actions:[button('New order',()=>createOrder(),'primary','plus')],
  body:el('div',{className:'orders'},toolbar,datePopover,morePopover,wrap),aside,openOrder};
}
async function paymentHistoryTable(payments){
 // Receiver names for a list of payments (one attribution request per payment).
 return Promise.all(payments.map(p=>request(`/payments/${p.payment_id}/attribution`).then(a=>[a.first_name,a.last_name].filter(Boolean).join(' ')).catch(()=>'')));
}
async function sendPayment(payload){
 if(!state.paymentAttempt)state.paymentAttempt={...payload,payment_reference:`POS-${crypto.randomUUID()}`};
 const attempt=state.paymentAttempt;
 try{
  await request('/payments',{method:'POST',body:attempt});
 }catch(error){
  // A response lost after commit must be retried with the original reference/body.
  if(error.status>=400&&error.status<500&&error.status!==408)state.paymentAttempt=null;
  throw error;
 }
 state.paymentAttempt=null;state.paymentHistoryOrder=attempt.order_id;
 toast('Payment recorded. Updating the remaining balance.');await render();
}
function paymentMethodLabel(value){return {CASH:'Cash',CARD:'Card',BANK_TRANSFER:'Bank transfer'}[value]||value;}
function paymentOrderStatus(value){const [text,tone]={OPEN:['Open','open'],BILLED:['Awaiting payment','billed'],CLOSED:['Completed',''],CANCELLED:['Cancelled','']}[value]||[value||'—',''];return dotStatus(text,tone);}
function paymentBillLabel(row){return `${row.table_number==null?'Takeaway':`Table ${row.table_number}`} · #${row.order_id}`;}
// Payment history rows for both roles: {payment, bill, receiver, status}.
async function paymentHistoryRows(orders,range){
 const inRange=p=>{const d=String(p.paid_at).slice(0,10);return (!range.start_date||d>=range.start_date)&&(!range.end_date||d<=range.end_date);};
 if(admin){
  const query=new URLSearchParams();for(const key of ['start_date','end_date'])if(range[key])query.set(key,range[key]);
  const rows=await all(`/reports/payments${query.size?`?${query}`:''}`);
  return rows.map(p=>({payment:p,bill:paymentBillLabel(p),receiver:[p.first_name,p.last_name].filter(Boolean).join(' ')||'Legacy record',status:p.order_status}));
 }
 // Waiters and cashiers can only read payments per order, so history is built from the paid orders.
 const paid=orders.filter(o=>cents(o.paid_amount)>0n);const rows=[];
 const queue=[...paid];
 const worker=async()=>{for(let o=queue.shift();o;o=queue.shift()){const list=(await all(`/payments?order_id=${o.order_id}`)).filter(inRange);const names=await paymentHistoryTable(list);
  list.forEach((p,i)=>rows.push({payment:p,bill:paymentBillLabel({...p,table_number:o.table_number}),receiver:names[i]||'—',status:o.status}));}};
 await Promise.all(Array.from({length:Math.min(6,queue.length)},worker));
 return rows.sort((a,b)=>String(b.payment.paid_at).localeCompare(String(a.payment.paid_at))||b.payment.payment_id-a.payment.payment_id);
}
function paymentRangePopover(range){
 const fields=[{name:'start_date',label:'Start',type:'date'},{name:'end_date',label:'End',type:'date'}].map(s=>field(s,range[s.name]||'')),error=el('p',{role:'alert',className:'form-error'});
 const close=el('button',{type:'button',className:'icon-button popover-close','aria-label':'Close filter',onclick:()=>{form.hidden=true;form.onclosepopover?.();}},icon('x'));
 const form=el('form',{className:'filter-popover',id:'payment-date-filter',hidden:true},close,el('div',{className:'filter-fields'},fields.map(f=>f.wrapper)),
  el('div',{className:'filter-actions'},el('button',{type:'submit',className:buttonClass('primary')},'Apply'),button('Clear',()=>{state.paymentFilters={};state.paymentPage=0;render();},'ghost')),error);
 form.addEventListener('submit',e=>{e.preventDefault();if(!form.reportValidity())return;const next=values(fields);
  if(next.start_date&&next.end_date&&next.start_date>next.end_date){error.textContent='Choose a valid date range. The start cannot be after the end.';return;}
  state.paymentFilters=next;state.paymentPage=0;render();});
 return form;
}
async function paymentHistorySection(orders){
 const range=state.paymentFilters||{},PAGE=20;
 const head=el('div',{className:'list-toolbar history-head'},el('h2',{className:'section-title'},'Payment history'));
 const section=el('section',{className:'payment-history','aria-label':'Payment history'},head);
 let rows;
 try{rows=await paymentHistoryRows(orders,range);}
 catch(error){section.append(el('div',{role:'alert',className:'error-state'},el('p',{},error.message),button('Try again',()=>render())));return section;}
 const search=el('input',{type:'search',placeholder:'Table, order or reference','aria-label':'Search payments',value:state.paymentSearch||'',oninput:e=>{state.paymentSearch=e.target.value;state.paymentPage=0;draw();}});
 const dateLabel=range.start_date||range.end_date?[range.start_date?dayShort(range.start_date):'…',range.end_date?dayShort(range.end_date):'…'].join(' – '):'All dates';
 const popover=paymentRangePopover(range);
 const toggle=button(dateLabel,()=>{const opening=popover.hidden;popover.hidden=!opening;toggle.setAttribute('aria-expanded',String(opening));},'secondary','calendar');
 toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls','payment-date-filter');popover.onclosepopover=()=>toggle.setAttribute('aria-expanded','false');
 head.append(el('div',{className:'orders-tools has-two'},el('label',{className:'search-field'},icon('search'),search),toggle));
 const holder=el('div',{});section.append(popover,holder);
 function draw(){
  const q=String(state.paymentSearch||'').trim().toLocaleLowerCase('en-US');
  const found=rows.filter(r=>!q||[r.bill,`#${r.payment.order_id}`,String(r.payment.payment_reference||'')].some(v=>v.toLocaleLowerCase('en-US').includes(q)));
  const pages=Math.max(1,Math.ceil(found.length/PAGE)),page=Math.min(state.paymentPage||0,pages-1),start=page*PAGE,visible=found.slice(start,start+PAGE);
  const list=listView('Payment history',['Time','Bill','Reference','Method','Received by',['Amount','ra'],'Order'],visible.map(r=>({
   cells:[[timeLabel(r.payment.paid_at),'num'],[r.bill],[r.payment.payment_reference||'—','muted'],[paymentMethodLabel(r.payment.method)],[r.receiver],[money(r.payment.amount),'num ra'],[paymentOrderStatus(r.status)]],
   mobile:{title:r.bill,aside:el('span',{className:'oi-amount num'},money(r.payment.amount)),lines:[[timeLabel(r.payment.paid_at),paymentMethodLabel(r.payment.method),r.receiver].join(' · ')],meta:r.payment.payment_reference||'',status:paymentOrderStatus(r.status)}})),
   empty(rows.length?'No payments match this search':'No payments yet'));
  const nodes=[list.node];
  if(found.length>PAGE){
   const prev=button('Previous',()=>{state.paymentPage=page-1;draw();},'secondary');prev.disabled=page===0;
   const next=button('Next',()=>{state.paymentPage=page+1;draw();},'secondary');next.disabled=page>=pages-1;
   nodes.push(el('nav',{className:'pager','aria-label':'Payment history pages'},el('span',{className:'muted num','aria-live':'polite'},`${start+1}–${start+visible.length} of ${found.length}`),el('div',{className:'pager-buttons'},prev,next)));
  }else if(found.length)nodes.push(el('p',{className:'pager muted'},`${found.length} ${found.length===1?'payment':'payments'}`));
  holder.replaceChildren(...nodes);
 }
 draw();
 return section;
}
async function paymentsPage(){
 const orders=await all('/orders'),groups=paymentGroups(orders),bills=groups.flatMap(g=>g.orders);
 if(state.paymentAttempt){
  const attempt=state.paymentAttempt,error=el('p',{role:'alert',className:'form-error'});let busy=false;
  const retry=button('Verify the same payment',async()=>{if(busy)return;busy=true;retry.disabled=true;error.textContent='';try{await sendPayment(attempt);}catch(e){error.textContent=e.message;if(!state.paymentAttempt){toast(e.message,true);await render();}}finally{busy=false;if(state.paymentAttempt)retry.disabled=false;}},'primary');
  return {actions:[],body:el('section',{className:'collect is-pending'},el('div',{className:'bill-body'},el('p',{},`The ${money(attempt.amount)} payment for order #${attempt.order_id} is not verified yet.`),retry,error))};
 }
 // A table route hint (from the Tables screen) selects that table's bill when it has exactly one.
 const hint=typeof location!=='undefined'?paymentTableHint(location.search):null;
 if(hint&&state.paymentHint!==location.search){state.paymentHint=location.search;state.paymentGroup=hint;const hinted=selectedPayment(groups,hint,null);state.paymentOrder=hinted?.order_id??null;}
 if(state.paymentOrder&&!bills.some(o=>o.order_id===state.paymentOrder))state.paymentOrder=null;
 const hintedGroup=state.paymentGroup&&!groups.some(g=>g.key===state.paymentGroup)?state.paymentGroup:null;
 if(!state.paymentOrder&&!hintedGroup&&bills.length&&!(state.paymentGroup&&groups.find(g=>g.key===state.paymentGroup)?.orders.length>1))state.paymentOrder=bills[0].order_id;
 const selected=bills.find(o=>o.order_id===state.paymentOrder)||null;
 const list=el('div',{className:'bill-list'},el('h2',{className:'bill-list-title'},`Bills awaiting payment · ${bills.length}`),
  bills.map(o=>el('button',{type:'button',className:`bill${o===selected?' is-selected':''}`,'aria-pressed':String(o===selected),onclick:()=>{state.paymentOrder=o.order_id;state.paymentGroup=paymentGroupKey(o);if(typeof history!=='undefined')history.replaceState({},'','/payments');render();}},
   el('span',{className:'oi-line'},el('span',{className:'oi-title'},paymentGroupLabel(o)),el('span',{className:'oi-amount num'},money(o.balance_due))),
   el('span',{className:'oi-line bill-meta'},el('span',{className:'num'},`#${o.order_id}`),el('span',{className:'num'},cents(o.paid_amount)>0n?`${money(o.paid_amount)} paid of ${money(o.total_amount)}`:'Nothing paid yet')))));
 const detail=el('div',{className:'bill-body'});
 if(selected){
  const row=await request(`/orders/${selected.order_id}`);
  if(row.order_id!==selected.order_id||paymentGroupKey(row)!==paymentGroupKey(selected))throw new Error('Bill details do not match the selected table. Refresh the page.');
  const previous=await all(`/payments?order_id=${row.order_id}`),receivers=await paymentHistoryTable(previous);
  const title=`${paymentGroupLabel(row.table_id==null?row:{...row,table_number:row.table_number??selected.table_number})} · Order #${row.order_id}`;
  const summary=el('div',{className:'bill-summary'},
   el('div',{className:'panel-head'},el('h3',{className:'bill-title'},title),el('a',{href:'/orders',className:'text-button',onclick:()=>{state.order=row.order_id;}},'View order')),
   el('ul',{className:'line-items'},row.items.map(item=>el('li',{},el('span',{className:'line-qty'},`${item.quantity}×`),el('span',{},item.item_name||'Item'),el('span',{className:'num'},money(lineAmount(item)))))),
   el('div',{className:'panel-totals'},panelRow('Total',el('span',{className:'num'},money(row.total_amount))),
    previous.map((p,i)=>panelRow(`Paid · ${paymentMethodLabel(p.method)}, ${clock(p.paid_at)}${receivers[i]?`, ${receivers[i]}`:''}`,el('span',{className:'num'},`−${money(p.amount)}`)))),
   el('div',{className:'panel-totals'},panelRow('Remaining',el('span',{className:'num'},money(row.balance_due)),'is-total is-remaining')));
  detail.append(summary);
  if(acceptsPayment(row)){
   const employees=await request('/employee-options').catch(()=>[]);
   const amountField=field({...text('amount','Amount',24),inputmode:'decimal'},row.balance_due);
   const amountWrap=el('div',{className:'field'},el('label',{for:'field-amount'},'Amount'),el('div',{className:'money-input'},el('span',{'aria-hidden':'true'},'$'),amountField.input));
   let method='CASH';
   const methodGroup=el('div',{});
   const drawMethod=()=>methodGroup.replaceChildren(segmented('Method',[{value:'CASH',label:'Cash'},{value:'CARD',label:'Card'}],method,value=>{method=value;drawMethod();}));drawMethod();
   const methodWrap=el('div',{className:'field'},el('span',{className:'field-label'},'Method'),methodGroup);
   const employeeField=admin?field(select('employee_id','Received by',employees,'employee_id',e=>`${name(e)} · ${job[e.role]}`),employeeId||employees[0]?.employee_id):null;
   const self=employees.find(e=>e.employee_id===employeeId);
   const receiverWrap=employeeField?employeeField.wrapper:el('div',{className:'field'},el('span',{className:'field-label'},'Received by'),el('p',{className:'field-static'},self?`${name(self)} · ${job[self.role]}`:'You'));
   const fields=[amountField,...(employeeField?[employeeField]:[])];
   const error=el('p',{role:'alert',className:'form-error'}),submit=el('button',{type:'submit',className:'button primary'});let busy=false;
   const submitLabel=()=>{const raw=amountField.input.value.trim().replace(',','.');submit.textContent=/^\d+(\.\d{1,2})?$/.test(raw)&&cents(raw)>0n?`Record ${money(raw)} payment`:'Record payment';};
   amountField.input.addEventListener('input',submitLabel);submitLabel();
   const form=el('form',{className:'pay-form','aria-label':'Record payment'},amountWrap,methodWrap,receiverWrap,error,submit);
   form.method_value=()=>method;
   form.addEventListener('submit',async e=>{
    e.preventDefault();if(busy||(!state.paymentAttempt&&!form.reportValidity()))return;error.textContent='';
    try{
     const data=state.paymentAttempt?null:{...values(fields),method};
     if(data&&(!/^\d+(\.\d{1,2})?$/.test(data.amount)||cents(data.amount)<=0n||cents(data.amount)>cents(row.balance_due)))throw new Error('The amount must be greater than zero and not exceed the remaining balance.');
     busy=true;submit.disabled=true;fields.forEach(f=>f.input.disabled=true);
     await sendPayment(data?{...data,order_id:row.order_id,expected_table_id:row.table_id}:state.paymentAttempt);
    }catch(err){error.textContent=err.message;}
    finally{busy=false;submit.disabled=false;submitLabel();if(state.paymentAttempt)submit.textContent='Verify the same payment';fields.forEach(f=>f.input.disabled=!!state.paymentAttempt);}
   });
   detail.append(form);
  }else detail.append(el('div',{className:'pay-form'},el('p',{role:'status'},'This bill no longer accepts payments.'),button('Refresh list',()=>render())));
 }else if(hintedGroup){
  const context=state.paymentTableContext&&`table:${state.paymentTableContext.table_id}`===hintedGroup?state.paymentTableContext:null;
  detail.append(empty(`${context?`Table ${context.table_number}`:'This table'} has no bill awaiting payment`,'Prepare the bill on the Orders screen first.'));
 }else if(bills.length)detail.append(empty('Select a bill'));
 const top=bills.length||hintedGroup?el('section',{className:'collect','aria-label':'Take payment'},list,detail):el('section',{className:'collect is-empty'},empty('No bills awaiting payment'));
 return {actions:[],body:el('div',{className:'payments'},top,await paymentHistorySection(orders))};
}
async function reportsPage(){return createReportsPage(state,render);}
async function render(){cancelReservationOpening();const generation=++state.generation,page=location.pathname.slice(1)|| (admin?'dashboard':'tables');if(!titles[page])return;document.title=`${titles[page]} · TURQUOISE`;document.getElementById('page-title').textContent=titles[page];
 const meta=document.getElementById('page-meta'),slot=document.getElementById('detail-slot');state.closePanel=null;slot?.replaceChildren();
 document.querySelectorAll('.nav-group a').forEach(a=>{const active=a.dataset.page===page;a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
 const body=document.getElementById('page-body');body.setAttribute('aria-busy','true');body.replaceChildren(el('p',{role:'status'},'Loading…'));document.getElementById('page-actions').replaceChildren();
 try{const loader={dashboard:overview,customers:()=>entities('customers'),menu:()=>entities('menu'),employees:employeesPage,tables:floor,reservations:bookings,orders:ordersPage,payments:paymentsPage,reports:reportsPage}[page];const view=await loader();if(generation!==state.generation)return;
  body.replaceChildren(view.body);document.getElementById('page-actions').replaceChildren(...view.actions);
  state.pageMeta=view.meta??null;if(meta)meta.textContent=view.meta??(state.stamp?state.stamp():'');
  if(view.aside)slot?.replaceChildren(view.aside);
 }catch(e){if(generation===state.generation)body.replaceChildren(errors(e));}finally{if(generation===state.generation){body.setAttribute('aria-busy','false');state.afterRender?.();}}}
const mobile=window.matchMedia('(max-width: 768px)');
function closeNav(){const toggle=document.getElementById('mobile-toggle');document.getElementById('sidebar').classList.remove('is-open');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Open menu');}
document.getElementById('mobile-toggle').addEventListener('click',()=>{const sidebar=document.getElementById('sidebar'),toggle=document.getElementById('mobile-toggle');if(sidebar.classList.contains('is-open')){closeNav();return;}sidebar.classList.add('is-open');toggle.setAttribute('aria-expanded','true');toggle.setAttribute('aria-label','Close menu');document.querySelector('.nav-group a')?.focus();});
mobile.addEventListener('change',closeNav);closeNav();
document.querySelectorAll('.nav-group a[data-icon]').forEach(a=>a.prepend(icon(a.dataset.icon)));
// Live sidebar counts: occupied/total tables, open + billed orders, today's active reservations.
async function refreshNavCounts(){
 try{const [tables,orders,reservations]=await Promise.all([all('/tables'),all('/orders'),all(`/reservations?date=${today()}`)]);
  const counts={tables:`${tables.filter(t=>t.is_occupied).length}/${tables.length}`,orders:orders.filter(o=>['OPEN','BILLED'].includes(o.status)).length,reservations:reservations.filter(r=>!['CANCELLED','NO_SHOW'].includes(r.status)).length};
  document.querySelectorAll('.nav-count').forEach(n=>{n.textContent=counts[n.dataset.count]??'';});
 }catch{/* counts are optional; the page itself reports load errors */}
}
state.stamp=headerStamp;state.afterRender=refreshNavCounts;
setInterval(()=>{const meta=document.getElementById('page-meta');if(meta&&state.pageMeta===null)meta.textContent=headerStamp();},30000);
document.addEventListener('keydown',e=>{if(e.key==='Escape'){cancelReservationOpening();if(state.closePanel&&!document.getElementById('editor-dialog')?.open){state.closePanel();return;}const wasOpen=document.getElementById('sidebar').classList.contains('is-open');closeNav();if(wasOpen)document.getElementById('mobile-toggle').focus();}});
document.getElementById('dialog-close').addEventListener('click',()=>{cancelReservationOpening();closeDialog();});document.getElementById('editor-dialog').addEventListener('cancel',e=>{if(dialogIsBusy())e.preventDefault();});document.getElementById('logout').addEventListener('click',async e=>{const control=e.currentTarget;control.disabled=true;try{await request('/auth/logout',{method:'POST',body:{}});location.assign('/login');}catch(err){toast(err.message,true);control.disabled=false;}});
document.addEventListener('click',e=>{const a=e.target.closest('a');if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0||a.getAttribute?.('href')?.startsWith('#'))return;const url=new URL(a.href);if(url.origin!==location.origin||!titles[url.pathname.slice(1)])return;e.preventDefault();if(dialogIsBusy())return;closeDialog();history.pushState({},'',url.pathname);closeNav();render();document.getElementById('content').focus();});window.addEventListener('popstate',render);
render();


async function employeesPage(){
 const rows=await request('/staff-accounts');
 const basics=[text('full_name','Name',161),{name:'role',label:'Role',options:[['WAITER','Waiter'],['CASHIER','Cashier']]}];
 const accountFields=[text('username','Username',80),{name:'temporary_password',label:'Temporary password (at least 12 characters)',type:'password',minLength:12,max:256,required:true},
 {name:'is_active',label:'Status',options:[['1','Active'],['0','Inactive']]}];
 const normalize=data=>({...data,is_active:data.is_active==='1'});
 const create=()=>formDialog('Add staff member', [...basics,...accountFields],{},data=>mutate('/staff-accounts','POST',normalize(data),'Staff member and account created.'));
 const attach=row=>formDialog(`Create account for ${name(row)}`,accountFields,{},data=>mutate('/staff-accounts','POST',{...normalize(data),employee_id:row.employee_id},'Account created.'));
 const edit=row=>formDialog('Edit staff member',[...basics,...(row.user_id?[text('username','Username',80)]:[]),accountFields[2]],
  {full_name:name(row),role:row.role,username:row.username,is_active:row.is_active&&row.account_active!==0?'1':'0'},
  data=>mutate(`/staff-accounts/${row.employee_id}`,'PATCH',normalize(data)));
 const reset=row=>formDialog('Reset password',[accountFields[1]],{},data=>mutate(`/staff-accounts/${row.employee_id}/password`,'POST',data,'Password reset. Existing sessions were signed out.'));
 const isActive=row=>Boolean(row.is_active&&(row.account_active??1));
 const toggle=row=>confirmDialog(isActive(row)?`Deactivate ${name(row)}`:`Activate ${name(row)}`,'Open sessions of this account are signed out. Past records are kept.',
  ()=>mutate(`/staff-accounts/${row.employee_id}`,'PATCH',{is_active:!isActive(row)}));
 const password=row=>!row.user_id?el('span',{className:'muted'},'—'):row.must_change_password?el('span',{className:'text-warning'},'Must change at next sign-in'):el('span',{},'Personal password');
 const statusDot=row=>isActive(row)?dotStatus('Active','active'):dotStatus('Inactive');
 const sorted=[...rows].sort((a,b)=>Number(isActive(b))-Number(isActive(a)));
 const active=rows.filter(isActive).length,inactive=rows.length-active;
 const list=listView('Staff',['Name','Role','Username','Status','Password'],sorted.map(row=>{
  const open=row.user_id?()=>edit(row):()=>attach(row);
  const more=()=>moreMenu(name(row),[row.user_id?{label:'Reset password',action:()=>reset(row)}:null,{label:isActive(row)?'Deactivate':'Activate',danger:isActive(row),action:()=>toggle(row)}]);
  return {key:row.employee_id,className:isActive(row)?null:'is-muted',open,
   cells:[[personCell(name(row))],[job[row.role]||row.role],[row.username||el('span',{className:'muted'},'No account')],[statusDot(row)],[password(row)]],
   actions:el('div',{},el('button',{type:'button',className:'text-button','aria-label':row.user_id?`Edit ${name(row)}`:`Create account for ${name(row)}`,onclick:open},row.user_id?'Edit':'Create account'),more()),
   mobile:{title:personCell(name(row)),meta:[job[row.role]||row.role,row.username||'No account'].join(' · '),status:statusDot(row)},mobileActions:more()};
 }),empty('No staff members yet'));
 return {meta:`${active} active · ${inactive} inactive`,actions:[button('Add staff member',create,'primary','plus')],body:el('div',{className:'staff'},list.node)};
}
