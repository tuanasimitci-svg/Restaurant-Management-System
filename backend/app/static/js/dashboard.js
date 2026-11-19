import {createDashboard} from './admin-overview.js';
import {createReportsPage,createPaymentHistory} from './admin-reporting.js';
import {paymentGroups,selectedPayment,paymentGroupKey,paymentGroupLabel,acceptsPayment,paymentTableHint} from './payment-management.js';
import {filterOrders,previewTotal,orderPayload,orderCategory,orderCategories,productCard,productMedia,editPayload,editPreview,lineAmount} from './order-management.js';
import {el,money,cents,today,addDays,timeLabel,status,request,all,button,buttonClass,empty,panel,table,toast,field,values,formDialog,confirmDialog,closeDialog,dialogIsBusy,infoDialog,revenueChart,icon,headerStamp,nowStamp,clock,elapsedLabel,dayMonth,weekday,dayMonthYear,segmented,toggleClass,sumAmounts} from './core.js';
import {NEW_CATEGORY,categorySelection,imageUploadFailureMessage,menuCategories,menuItemMatches,resolveCategory} from './menu-management.js';
const admin=document.querySelector('meta[name="account-role"]').content==='ADMIN';
const employeeId=Number(document.querySelector('meta[name="employee-id"]').content)||null;
const titles={dashboard:'Genel Bakış',reports:'Satış Raporları',menu:'Menü',employees:'Çalışanlar',tables:'Masalar',reservations:'Rezervasyonlar',orders:'Siparişler',payments:'Ödemeler',customers:'Müşteriler'};
const state={order:null,paymentOrder:null,generation:0,reservationDate:'',reservationOpening:false,reservationRequest:null};
const menuState={category:'',search:''};
const name=r=>`${r.first_name} ${r.last_name}`;
const label=(text,value)=>el('div',{className:'bill-row'},text,value);
const options=(rows,key,display)=>[['','Seçin'],...rows.map(r=>[r[key],display(r)])];
const select=(key,title,rows,id,display,nullable=false)=>({name:key,label:title,options:options(rows,id,display),numeric:true,nullable,required:!nullable});
const numeric=(key,title,min=1,max=999)=>({name:key,label:title,type:'number',numeric:true,min,maximum:max,required:true,step:'1'});
const text=(key,title,max,required=true)=>({name:key,label:title,max,required});
const date=(key,title)=>({name:key,label:title,type:'date',required:true});
const checkbox=(key,title)=>({name:key,label:title,type:'checkbox'});
const go=(page,title)=>el('a',{href:`/${page}`,className:'button secondary'},title||titles[page]);
async function mutate(path,method,body,message='İşlem kaydedildi.'){await request(path,{method,body});toast(message);await render();}
const names=rows=>new Map(rows.map(r=>[r.employee_id,name(r)]));
const job={MANAGER:'Yönetici',WAITER:'Garson',CASHIER:'Kasiyer',CHEF:'Aşçı'};
function errors(error){return el('div',{className:'error-state',role:'alert'},el('h3',{},'İşlem tamamlanamadı'),el('p',{},error.message),button('Yeniden Dene',render,'primary'));}
function stepper(value,onChange){const input=el('input',{type:'number',min:1,max:999,value,'aria-label':'Ürün adedi'});const minus=button(null,()=>change(-1),'secondary','minus');const plus=button(null,()=>change(1),'secondary','plus');minus.setAttribute('aria-label','Adedi azalt');plus.setAttribute('aria-label','Adedi artır');let busy=false;
 async function save(){if(busy||!input.reportValidity())return;busy=true;minus.disabled=plus.disabled=input.disabled=true;try{await onChange(Number(input.value));}catch(e){toast(e.message,true);input.value=value;}finally{busy=false;minus.disabled=plus.disabled=input.disabled=false;}}
 function change(delta){input.value=Math.min(999,Math.max(1,Number(input.value)+delta));save();}input.addEventListener('change',save);return el('div',{className:'quantity-stepper'},minus,input,plus);}
const customerSpecs=[text('first_name','Ad',80),text('last_name','Soyad',80),{...text('phone','Telefon',25,false),nullable:true},{...text('email','E-posta',254,false),type:'email',nullable:true}];
function newCustomer(after=render){cancelReservationOpening();formDialog('Yeni Müşteri',customerSpecs,{},async data=>{await request('/customers',{method:'POST',body:data});toast('Müşteri eklendi.');await after();});}
async function overview(){return createDashboard(state,render);}
async function entities(kind){const endpoint={menu:'/menu-items',employees:'/employees',customers:'/customers'}[kind],rows=await all(endpoint);if(kind==='menu')return menuEntities(rows);let specs,key,headers,cells;
 if(kind==='customers'){key='customer_id';specs=customerSpecs;headers=['Ad Soyad','Telefon','E-posta'];cells=r=>[name(r),r.phone||'—',r.email||'—'];}
 if(kind==='employees'){key='employee_id';specs=[text('employee_code','Çalışan Kodu',30),...customerSpecs.filter(s=>s.name!=='phone'),{name:'role',label:'Görev',options:Object.entries(job)},date('hired_on','İşe Başlama'),checkbox('is_active','Aktif')];headers=['Ad Soyad','Görev','Durum'];cells=r=>[name(r),job[r.role],r.is_active?'Aktif':'Pasif'];}
 const edit=row=>formDialog(row?'Düzenle':'Yeni Kayıt',specs,row||{is_active:true,is_available:true,hired_on:today()},data=>mutate(row?`${endpoint}/${row[key]}`:endpoint,row?'PATCH':'POST',data));
 const body=table([...headers,'İşlemler'],rows.map(r=>[...cells(r),el('div',{className:'row-actions'},button('Düzenle',()=>edit(r)),kind!=='customers'?button((r.is_active??r.is_available)?'Pasif Yap':'Aktif Yap',()=>confirmDialog('Durumu Değiştir','Bu kaydın durumunu değiştirmek istiyor musunuz?',()=>mutate(`${endpoint}/${r[key]}`,'PATCH',{[kind==='menu'?'is_available':'is_active']:!(r.is_active??r.is_available)}))):null,button('Sil',()=>confirmDialog('Kaydı Sil','Geçmiş işlemlerde kullanılan kayıtlar silinemez. Silmek istiyor musunuz?',()=>mutate(`${endpoint}/${r[key]}`,'DELETE'),'danger'),'danger'))]));
 const search=el('input',{type:'search',placeholder:'Ara…','aria-label':'Kayıtlarda ara',oninput:e=>body.querySelectorAll?.('tbody tr').forEach(tr=>{tr.hidden=!tr.textContent.toLocaleLowerCase('tr-TR').includes(e.target.value.toLocaleLowerCase('tr-TR'));})});
 return {actions:[button('Yeni Kayıt',()=>edit(null),'primary')],body:el('div',{},search,body)};}
function menuEntities(rows){
 const categories=menuCategories(rows);
 const edit=row=>{
  const specs=[text('item_code','Ürün Kodu',30),text('item_name','Ürün Adı',120),
   {name:'category',label:'Kategori',options:[...categories.map(value=>[value,value]),[NEW_CATEGORY,'Yeni kategori oluştur…']],default:categorySelection(categories,row?.category)},
   {...text('new_category','Yeni kategori adı',60,false),max:60},
   {...text('current_price','Fiyat (TL)',20),inputmode:'decimal'},checkbox('is_available','Satışta'),
   {name:'image',label:'Ürün görseli (isteğe bağlı)',type:'file',accept:'image/png,image/jpeg,image/webp',help:'PNG, JPEG veya WebP · en fazla 5 MB'}];
  formDialog(row?'Ürünü Düzenle':'Yeni Menü Ürünü',specs,{...row,is_available:row?.is_available??true},async data=>{
   const categoryValue=resolveCategory(data.category,data.new_category),image=data.image;
   const payload={item_code:data.item_code,item_name:data.item_name,category:categoryValue,current_price:data.current_price,is_available:data.is_available};
   let saved;
   if(data.description!==undefined)payload.description=data.description;
   if(image&&!row){const form=new FormData();form.append('payload',JSON.stringify(payload));form.append('image',image,'upload');saved=await request('/menu-items',{method:'POST',body:form});}
   else {saved=await request(row?`/menu-items/${row.menu_item_id}`:'/menu-items',{method:row?'PATCH':'POST',body:payload});
    if(image){const form=new FormData();form.append('image',image,'upload');try{await request(`/menu-items/${saved.menu_item_id}/image`,{method:'POST',body:form});}catch(error){if(row)throw new Error(imageUploadFailureMessage(error));throw error;}}}
   toast(row?'Menü ürünü güncellendi.':'Menü ürünü eklendi.');await render();
  });
  const categoryInput=document.getElementById('field-category');
  const customWrapper=document.getElementById('field-new_category').parentElement;
  const customInput=document.getElementById('field-new_category');
  const syncCategory=()=>{const custom=categoryInput.value===NEW_CATEGORY;customWrapper.hidden=!custom;customInput.required=custom;customInput.disabled=!custom;};
  categoryInput.addEventListener('change',syncCategory);syncCategory();
  const imageInput=document.getElementById('field-image');
  const preview=el('img',{className:'menu-image-preview',alt:'Seçilen ürün görseli önizlemesi'});
  const fallback='/static/img/turquoise-emblem.png';
  preview.src=row?.image_path?`/static/${row.image_path}`:fallback;
  imageInput.parentElement.append(preview);
  let previewUrl=null;
  imageInput.addEventListener('change',()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);const file=imageInput.files?.[0];previewUrl=file?URL.createObjectURL(file):null;preview.src=previewUrl||(row?.image_path?`/static/${row.image_path}`:fallback);});
  const dialog=document.getElementById('editor-dialog');dialog.addEventListener('close',()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);},{once:true});
 };
 const imageCell=row=>{
  const fallbackNode=()=>el('span',{className:'menu-image-fallback'},el('img',{src:'/static/img/turquoise-emblem.png',alt:''}),el('span',{},'Görsel yok'));
  if(!row.image_path)return fallbackNode();
  const image=el('img',{className:'menu-thumbnail',src:`/static/${row.image_path}`,alt:`${row.item_name} görseli`,onerror:()=>image.replaceWith(fallbackNode())});
  return image;
 };
 const body=table(['Görsel','Ürün','Kategori','Fiyat','Durum','İşlemler'],rows.map(row=>[
  imageCell(row),el('div',{className:'menu-item-name'},el('strong',{},row.item_name),el('small',{},row.item_code)),row.category,money(row.current_price),row.is_available?'Satışta':'Pasif',
  el('div',{className:'row-actions'},button('Düzenle',()=>edit(row)),button(row.is_available?'Pasif Yap':'Aktif Yap',()=>confirmDialog('Durumu Değiştir','Bu ürünün satış durumunu değiştirmek istiyor musunuz?',()=>mutate(`/menu-items/${row.menu_item_id}`,'PATCH',{is_available:!row.is_available}))),button('Sil',()=>confirmDialog('Menü Ürününü Sil','Geçmiş siparişlerde kullanılan ürünler silinemez. Silmek istiyor musunuz?',()=>mutate(`/menu-items/${row.menu_item_id}`,'DELETE'),'danger'),'danger'))
 ]));
 const categoryFilter=el('select',{'aria-label':'Kategoriye göre filtrele'},el('option',{value:''},'Tüm kategoriler'),categories.map(value=>el('option',{value},value)));
 categoryFilter.value=menuState.category;
 const search=el('input',{type:'search',placeholder:'Ürün ara…','aria-label':'Menü ürünlerinde ara',value:menuState.search});
 const count=el('span',{className:'menu-result-count','aria-live':'polite'});
 const apply=()=>{menuState.category=categoryFilter.value;menuState.search=search.value;let visible=0;body.querySelectorAll('tbody tr').forEach((tr,index)=>{tr.hidden=!menuItemMatches(rows[index],categoryFilter.value,search.value);if(!tr.hidden)visible++;});count.textContent=`${visible} / ${rows.length} ürün`;};
 categoryFilter.addEventListener('change',apply);search.addEventListener('input',apply);apply();
 return {actions:[button('Menü Ürünü Ekle',()=>edit(null),'primary')],body:el('div',{className:'menu-management'},el('div',{className:'menu-toolbar'},search,categoryFilter,count),body)};
}
function reservationDateFilter(selectedDate){
 const dateInput=el('input',{id:'reservation-date-filter',type:'date',min:'1000-01-01',max:'9999-12-30',value:selectedDate,onchange:()=>{if(!dateInput.reportValidity())return;cancelReservationOpening();state.reservationDate=dateInput.value;render();}});
 const clearFilter=button('Filtreyi Temizle',()=>{cancelReservationOpening();state.reservationDate='';render();});clearFilter.disabled=!selectedDate;
 const filters=el('div',{className:'toolbar'},el('div',{className:'field'},el('label',{for:'reservation-date-filter'},'Rezervasyon tarihi'),dateInput),clearFilter);
 return filters;
}
// Masalar day control: "Bugün" opens the date picker; with a chosen day a second
// "Bugün" button (first in the group) returns to today.
function floorDayControl(selectedDate){
 const dateInput=el('input',{id:'reservation-date-filter',className:'date-input',type:'date',min:'1000-01-01',max:'9999-12-30',value:selectedDate,'aria-label':'Rezervasyon tarihi',onchange:()=>{if(!dateInput.reportValidity())return;cancelReservationOpening();state.reservationDate=dateInput.value;render();}});
 const openPicker=()=>{try{dateInput.showPicker();}catch{dateInput.focus?.();}};
 const picker=button(selectedDate?dayMonth(selectedDate):'Bugün',openPicker,'secondary','calendar');picker.setAttribute('aria-haspopup','dialog');
 const clearFilter=selectedDate?button('Bugün',()=>{cancelReservationOpening();state.reservationDate='';render();},'ghost'):null;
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
 const initialTable=tables.find(t=>t.table_id===initial.table_id);const start=row?.starts_at||`${initial.day||today()}T18:00:00`,end=row?.ends_at||`${initial.day||today()}T20:00:00`;const customerFields=row?[select('customer_id','Müşteri',customers,'customer_id',name)]:[{name:'customer_mode',label:'Müşteri seçeneği',options:[['existing','Mevcut müşteriyi seç'],['new','Yeni müşteri oluştur']]},select('customer_id','Müşteri',customers,'customer_id',name),...customerSpecs.filter(spec=>spec.name!=='email').map(spec=>({...spec,name:`new_${spec.name}`,label:`Yeni müşteri · ${spec.label}`}))];const specs=[...customerFields,date('day','Tarih'),{name:'start',label:'Başlangıç Saati',type:'time',required:true},date('endday','Bitiş Tarihi'),{name:'end',label:'Bitiş Saati',type:'time',required:true},numeric('party_size','Kişi Sayısı',1,100),select('table_id','Masa',tables.filter(t=>t.is_active),'table_id',t=>`Masa ${t.table_number} · ${t.capacity} kişi`)];
 formDialog(row?'Rezervasyonu Düzenle':'Rezervasyon Oluştur',specs,{...row,customer_mode:'existing',table_id:row?.table_id??initial.table_id,day:start.slice(0,10),endday:end.slice(0,10),start:start.slice(11,16),end:end.slice(11,16),party_size:row?.party_size||Math.min(2,initialTable?.capacity||2)},async data=>{const {day,endday,start,end,customer_mode,customer_id,new_first_name,new_last_name,new_phone,...rest}=data;const starts_at=`${day}T${start}:00`,ends_at=`${endday}T${end}:00`;if(ends_at<=starts_at)throw new Error('Bitiş zamanı başlangıçtan sonra olmalı.');
  const payload={...rest,starts_at,ends_at};if(!row&&customer_mode==='new'){if(!new_first_name||!new_last_name)throw new Error('Yeni müşterinin adı ve soyadı zorunludur.');payload.new_customer={first_name:new_first_name,last_name:new_last_name,phone:new_phone??null};}else payload.customer_id=customer_id;
  await mutate(row?`/reservations/${row.reservation_id}`:'/reservations',row?'PATCH':'POST',payload);});
 const dialog=document.getElementById('dialog-body');
 if(!row){const mode=dialog.querySelector('[name=customer_mode]');const syncCustomerMode=()=>{const isNew=mode.value==='new',existing=dialog.querySelector('[name=customer_id]');existing.disabled=isNew;existing.closest('.field').hidden=isNew;
  for(const key of ['first_name','last_name','phone']){const input=dialog.querySelector(`[name=new_${key}]`);input.disabled=!isNew;input.required=isNew&&['first_name','last_name'].includes(key);input.closest('.field').hidden=!isNew;}};mode.addEventListener('change',syncCustomerMode);syncCustomerMode();}
 let generation=0;async function availability(){const token=++generation,day=dialog.querySelector('[name=day]').value,endday=dialog.querySelector('[name=endday]').value,start=dialog.querySelector('[name=start]').value,end=dialog.querySelector('[name=end]').value,party=Number(dialog.querySelector('[name=party_size]').value),selection=dialog.querySelector('[name=table_id]');if(!day||!endday||!start||!end)return;
 try{const results=await Promise.all(tables.filter(t=>t.is_active).map(async t=>[t,await request(`/tables/${t.table_id}/availability?starts_at=${day}T${start}:00&ends_at=${endday}T${end}:00`)]));if(token!==generation)return;for(const [t,a] of results){const option=[...selection.options].find(o=>Number(o.value)===t.table_id);if(!option)continue;const ownOnly=row&&a.conflicting_reservations.every(r=>r.reservation_id===row.reservation_id);option.disabled=t.capacity<party||(!a.available&&!ownOnly);option.textContent=`Masa ${t.table_number} · ${t.capacity} kişi${option.disabled?' · Uygun değil':''}`;}if(selection.selectedOptions[0]?.disabled)selection.value='';}catch(e){toast(e.message,true);}}
 for(const key of ['day','endday','start','end','party_size'])dialog.querySelector(`[name=${key}]`).addEventListener('change',availability);availability();}
async function reserveTable(tableId,trigger=null){
 if(dialogIsBusy()||document.getElementById('editor-dialog')?.open)return;
 const page=location.pathname,date=state.reservationDate,generation=state.generation,previous=state.reservationRequest;
 if(previous&&previous.tableId===tableId&&previous.page===page&&previous.date===date&&previous.generation===generation)return;
 cancelReservationOpening();
 const pending={tableId,page,date,generation,trigger,label:trigger?.textContent,cancelButton:null};
 state.reservationRequest=pending;state.reservationOpening=true;if(trigger){trigger.disabled=true;trigger.textContent='Açılıyor…';}
 const actions=document.getElementById('page-actions');if(actions){pending.cancelButton=button('Form Açılışını İptal Et',cancelReservationOpening);actions.append(pending.cancelButton);}
 const valid=()=>state.reservationRequest===pending&&location.pathname===page&&state.reservationDate===date&&state.generation===generation&&!dialogIsBusy()&&!document.getElementById('editor-dialog')?.open;
 const selectedDay=date||today();
 try{const [customers,tables]=await Promise.all([all('/customers'),all('/tables')]);
  if(!valid())return;
  const selected=tables.find(t=>t.table_id===tableId);if(!selected?.is_active)throw new Error('Seçilen masa kullanılamıyor.');
  cancelReservationOpening();editReservation(null,customers,tables,{table_id:tableId,day:selectedDay});
 }catch(error){if(valid())toast(error.message,true);}finally{if(state.reservationRequest===pending)cancelReservationOpening();}
}
function createTable(){
 cancelReservationOpening();formDialog('Yeni Masa Ekle',[numeric('table_number','Masa Numarası',1,65535),numeric('capacity','Kapasite',1,100),checkbox('is_active','Aktif')],{capacity:4,is_active:true},data=>mutate('/tables','POST',data));
}
async function openTablePayments(tableId,tableNumber){
 if(dialogIsBusy())return;
 cancelReservationOpening();closeDialog();
 state.paymentGroup=`table:${tableId}`;state.paymentOrder=null;
 state.paymentTableContext={table_id:tableId,table_number:tableNumber};
 history.pushState({},'',`/payments?table_id=${tableId}`);await render();
}
function surname(customer){return customer?String(customer.last_name||customer.first_name||'').trim():'';}
function firstName(full){return String(full||'').trim().split(/\s+/)[0]||'';}
async function floor(){const TABLE_FILTERS=[['all','Tümü'],['occupied','Dolu'],['empty','Boş'],['reserved','Rezerve'],['inactive','Kapalı']];const selectedDate=state.reservationDate,currentDay=today(),effectiveDate=selectedDate||currentDay;
 const dayStart=`${effectiveDate}T00:00:00`,dayEnd=`${addDays(effectiveDate,1)}T00:00:00`;
 // Tables and reservations decide status; orders and customers only add detail, so their failure hides that detail.
 const [tables,reservations,currentReservations,orders,customers]=await Promise.all([all('/tables'),all(`/reservations?date=${encodeURIComponent(effectiveDate)}`),effectiveDate===currentDay?null:all(`/reservations?date=${encodeURIComponent(currentDay)}`),all('/orders').catch(()=>null),all('/customers').catch(()=>null)]);
 const now=nowStamp(),customerById=new Map((customers||[]).map(c=>[c.customer_id,c]));
 const info=tables.map(t=>{
  const bookings=reservations.filter(r=>r.table_id===t.table_id&&['CONFIRMED','SEATED'].includes(r.status)&&r.starts_at<dayEnd&&r.ends_at>dayStart).sort((a,b)=>a.starts_at.localeCompare(b.starts_at));
  const reserved=Boolean(t.is_active&&bookings.length),occupied=Boolean(t.is_occupied);
  const active=(orders||[]).filter(o=>o.table_id===t.table_id&&['OPEN','BILLED'].includes(o.status)).sort((a,b)=>String(a.ordered_at).localeCompare(String(b.ordered_at)));
  const kind=!t.is_active?'inactive':occupied?'occupied':reserved?'reserved':'empty';
  const statusText=!t.is_active?'Kullanım Dışı':occupied?'Dolu':'Boş';
  const next=bookings.find(b=>b.ends_at>now)||bookings[0];
  return {t,bookings,reserved,occupied,active,kind,statusText,next,opened:active[0]?.ordered_at||null,waiter:active.find(o=>o.order_employee_name)?.order_employee_name||null,
   total:active.length?sumAmounts(active.map(o=>o.total_amount)):null,billed:active.some(o=>o.status==='BILLED')};
 });
 const tileBody=x=>{
  if(x.kind==='inactive')return el('span',{className:'tile-line'},'Kullanım dışı');
  if(x.kind==='empty')return el('span',{className:'tile-line'},'Boş');
  if(x.kind==='reserved'){const b=x.next;return el('span',{className:'tile-bottom'},el('span',{className:'tile-line tile-reservation'},icon('clock'),[clock(b.starts_at),surname(customerById.get(b.customer_id))].filter(Boolean).join(' · ')),el('span',{className:'tile-line'},`${b.party_size} kişi`));}
  const meta=[x.opened?elapsedLabel(x.opened,now):null,firstName(x.waiter)||null,x.reserved?'rez.':null].filter(Boolean).join(' · ');
  return el('span',{className:'tile-bottom'},meta?el('span',{className:'tile-line'},meta):null,x.total!==null?el('span',{className:'tile-amount'},money(x.total),x.billed?el('span',{className:'tile-bill'},'Hesap'):null):null);
 };
 const tiles=new Map(info.map(x=>[x.t.table_id,el('button',{type:'button',className:`table-tile is-${x.kind}`,'data-table-id':x.t.table_id,'data-kind':x.kind,'data-reserved':String(x.reserved),'aria-pressed':'false',onclick:()=>selectTable(x.t.table_id)},
  el('span',{className:'tile-top'},el('span',{className:'tile-no'},el('span',{className:'visually-hidden'},'Masa '),x.t.table_number),el('span',{className:'tile-cap'},icon('guests'),x.t.capacity,el('span',{className:'visually-hidden'},' kişi'))),
  el('span',{className:'visually-hidden'},`Durum: ${x.statusText}`,x.reserved?', rezerve':''),tileBody(x))]));
 const counts=Object.fromEntries(TABLE_FILTERS.map(([key])=>[key,key==='all'?info.length:info.filter(x=>x.kind===key).length]));
 const filter=TABLE_FILTERS.some(([key])=>key===state.tableFilter)?state.tableFilter:'all';
 const grid=el('div',{className:'table-grid'},[...tiles.values()]);
 const applyFilter=key=>{state.tableFilter=key;for(const x of info)tiles.get(x.t.table_id).hidden=!(key==='all'||x.kind===key);for(const b of seg.children||[]){const on=(b.dataset?.value??b.attrs?.['data-value'])===key;toggleClass(b,'is-on',on);b.setAttribute('aria-pressed',String(on));}seg.reveal?.();};
 const seg=segmented('Duruma göre filtrele',TABLE_FILTERS.map(([value,label])=>({value,label,count:counts[value]})),filter,applyFilter);
 const swatch=cls=>el('span',{className:`legend-swatch ${cls}`,'aria-hidden':'true'});
 const legend=el('p',{className:'table-legend'},el('span',{},swatch('is-occupied'),'Dolu'),el('span',{},swatch('is-reserved'),'Bugün rezervasyonlu'),el('span',{},el('span',{className:'tile-bill'},'Hesap'),'Hesap hazırlandı, ödeme bekliyor'));
 // Detail panel: side panel on desktop, bottom sheet on small screens.
 const aside=el('aside',{className:'detail-panel',hidden:true,'aria-label':'Seçili masa',tabindex:'-1'});
 function closePanel(){const id=state.selectedTable;aside.hidden=true;aside.replaceChildren();state.selectedTable=null;state.closePanel=null;for(const tile of tiles.values()){toggleClass(tile,'is-selected',false);tile.setAttribute('aria-pressed','false');}tiles.get(id)?.focus?.();}
 async function selectTable(tableId,{focus=true}={}){
  const x=info.find(i=>i.t.table_id===tableId);if(!x)return;
  state.selectedTable=tableId;state.closePanel=closePanel;
  for(const [id,tile] of tiles){const on=id===tableId;toggleClass(tile,'is-selected',on);tile.setAttribute('aria-pressed',String(on));}
  aside.hidden=false;await fillPanel(x);if(focus)aside.focus?.();
 }
 async function fillPanel(x){
  const t=x.t,row=(label,value,cls='')=>el('div',{className:`panel-row ${cls}`},el('span',{className:'panel-label'},label),el('span',{className:'panel-value'},value));
  const close=el('button',{type:'button',className:'icon-button','aria-label':'Paneli kapat',onclick:closePanel},icon('x'));
  const head=el('div',{className:'panel-head'},el('div',{},el('h2',{className:'panel-title'},`Masa ${t.table_number}`),el('p',{className:'muted'},`${t.capacity} kişilik`)),close);
  const kindLabel={occupied:'Dolu',reserved:'Rezerve',empty:'Boş',inactive:'Kullanım dışı'}[x.kind];
  const facts=el('div',{className:'panel-facts'},row('Durum',el('span',{className:`tag is-${x.kind}`},kindLabel)),
   x.occupied&&x.opened?row('Açılış',[clock(x.opened),elapsedLabel(x.opened,now)].filter(Boolean).join(' · ')):null,x.occupied&&x.waiter?row('Garson',x.waiter):null);
  const settings=admin?button('Masa ayarları',()=>{cancelReservationOpening();formDialog('Masa Ayarları',[numeric('capacity','Kapasite',1,100),checkbox('is_active','Aktif')],t,data=>mutate(`/tables/${t.table_id}`,'PATCH',data));},'ghost'):null;
  if(x.kind==='inactive'){aside.replaceChildren(...[head,facts,settings?el('div',{className:'panel-links'},settings):null].filter(Boolean));return;}
  const dayTitle=effectiveDate===currentDay?'Bugünkü rezervasyonlar':`${dayMonth(effectiveDate)} rezervasyonları`;
  const bookingList=x.bookings.length?el('ul',{className:'panel-list'},x.bookings.map(b=>el('li',{},el('span',{className:'num'},`${clock(b.starts_at)}–${clock(b.ends_at)}`),el('span',{},[surname(customerById.get(b.customer_id)),`${b.party_size} kişi`].filter(Boolean).join(' · '))))):el('p',{className:'muted'},'Bu masa için rezervasyon yok.');
  const reservationsSection=el('div',{className:'panel-section'},el('h3',{},dayTitle),bookingList,el('div',{className:'panel-links'},button('Rezervasyon oluştur',event=>reserveTable(t.table_id,event?.currentTarget),'ghost'),settings));
  if(!x.occupied){
   const open=button('Sipariş aç',()=>createOrder(t.table_id),'primary');
   if(t.has_seated_party){open.disabled=true;open.setAttribute('title','Oturan rezervasyonun mevcut iş akışı tamamlanmadan yeni sipariş açılamaz.');}
   aside.replaceChildren(head,facts,el('div',{className:'panel-actions'},open),reservationsSection);return;
  }
  const ordersBox=el('div',{className:'panel-orders'},el('p',{role:'status'},'Siparişler yükleniyor…'));
  const actions=el('div',{className:'panel-actions'});
  aside.replaceChildren(head,facts,ordersBox,actions,reservationsSection);
  await loadTableOrders(t,ordersBox,actions);
 }
 async function loadTableOrders(t,box,actions){
  box.replaceChildren(el('p',{role:'status'},'Siparişler yükleniyor…'));actions.replaceChildren();
  try{
   const list=await all(`/tables/${t.table_id}/orders`);
   if(list.some(order=>order.table_id!==t.table_id))throw new Error('Masa ile sipariş bilgileri eşleşmiyor.');
   const details=await Promise.all(list.map(async order=>{
    try{const row=await request(`/orders/${order.order_id}`);
     if(row.order_id!==order.order_id||row.table_id!==t.table_id)throw new Error('Masa ile sipariş bilgileri eşleşmiyor.');
     return ['OPEN','BILLED'].includes(row.status)&&!(row.status==='BILLED'&&cents(row.balance_due)===0n)?row:null;
    }catch(error){return {error,order_id:order.order_id};}
   }));
   const visible=details.filter(Boolean);
   if(!visible.length){box.replaceChildren(empty('Bu masada aktif sipariş yok.'));return;}
   box.replaceChildren(...visible.map(row=>row.error?el('p',{role:'alert',className:'form-error'},`Sipariş #${row.order_id} alınamadı: ${row.error.message}`):orderBlock(row)));
   // Open order: prepare the bill first (existing bill flow); billed order: take payment.
   const open=visible.find(row=>!row.error&&row.status==='OPEN'&&cents(row.paid_amount)===0n);
   const billed=visible.find(row=>!row.error&&row.status==='BILLED'&&cents(row.balance_due)>0n);
   const prepare=open?button('Hesabı hazırla',()=>confirmDialog('Hesabı Hazırla','Ürünler artık değiştirilemeyecek. Devam edilsin mi?',()=>mutate(`/orders/${open.order_id}/bill`,'POST',{})),'primary'):null;
   const pay=billed?button('Ödeme al',()=>openTablePayments(t.table_id,t.table_number),open?'secondary':'primary'):null;
   actions.replaceChildren(...[prepare,pay,open?button('Ürün ekle',()=>editOrder(open.order_id),'secondary','plus'):null].filter(Boolean));
  }catch(error){box.replaceChildren(el('p',{role:'alert',className:'form-error'},`Siparişler yüklenemedi: ${error.message}`),button('Yeniden Dene',()=>loadTableOrders(t,box,actions)));}
 }
 function orderBlock(row){
  const editable=row.status==='OPEN'&&cents(row.paid_amount)===0n;
  const totals=el('div',{className:'panel-totals'},el('div',{className:'panel-row'},el('span',{className:'panel-label'},'Ödenen'),el('span',{className:'num'},money(row.paid_amount))),el('div',{className:'panel-row is-total'},el('span',{},'Kalan'),el('span',{className:'num'},money(row.balance_due))));
  return el('section',{className:'panel-order'},el('div',{className:'panel-row'},el('h3',{},`Sipariş #${row.order_id}`),editable?button('Düzenle',()=>editOrder(row.order_id),'ghost'):null),
   row.items.length?el('ul',{className:'line-items'},row.items.map(item=>el('li',{},el('span',{className:'line-qty'},`${item.quantity}×`),el('span',{},item.item_name||'Ürün'),el('span',{className:'num'},money(lineAmount(item)))))):empty('Bu siparişte henüz ürün yok.'),totals);
 }
 if(state.selectedTable&&tiles.has(state.selectedTable))selectTable(state.selectedTable,{focus:false});
 applyFilter(filter);
 return {actions:[floorDayControl(selectedDate),...(admin?[el('button',{type:'button',className:'button secondary collapse-label','aria-label':'Masa ekle',onclick:createTable},icon('plus'),el('span',{className:'button-label'},'Masa ekle'))]:[])],body:el('div',{className:'floor'},seg,grid,legend),aside,selectTable};
}
async function bookings(){const selectedDate=state.reservationDate;const [rows,customers,tables]=await Promise.all([all(selectedDate?`/reservations?date=${encodeURIComponent(selectedDate)}`:'/reservations'),all('/customers'),all('/tables')]);
 const filters=reservationDateFilter(selectedDate);
 const customerNames=new Map(customers.map(c=>[c.customer_id,name(c)]));const tableNames=new Map(tables.map(t=>[t.table_id,t.table_number]));
 const edit=row=>editReservation(row,customers,tables);
 return {actions:[button('Rezervasyon Oluştur',()=>edit(null),'primary'),button('Yeni Müşteri',()=>newCustomer()),admin?go('customers'):null].filter(Boolean),body:el('div',{},filters,table(['Müşteri','Masa','Saat','Kişi','Durum','İşlemler'],rows.map(r=>[customerNames.get(r.customer_id)||'Müşteri',`Masa ${tableNames.get(r.table_id)||r.table_id}`,`${timeLabel(r.starts_at)} – ${timeLabel(r.ends_at)}`,r.party_size,status(r.status),r.status==='CONFIRMED'?el('div',{className:'row-actions'},button('Düzenle',()=>edit(r)),button('İptal',()=>confirmDialog('Rezervasyon İptali','Bu rezervasyonu iptal etmek istiyor musunuz?',()=>mutate(`/reservations/${r.reservation_id}/cancel`,'POST',{}),'danger'),'danger')):'—'])))};}
async function createOrder(tableId=null){
 const [tables,employees,reservations,menu]=await Promise.all([all('/tables'),request('/employee-options'),all('/reservations'),all('/menu-items')]);
 if(dialogIsBusy())return;
 const available=menu.filter(m=>m.is_available),quantities=new Map();
 const total=el('p',{role:'status','aria-live':'polite'},'Tahmini toplam: '+money('0'));
 const grid=el('div',{className:'order-category-list'});
 const categories=orderCategories(available);
 const category=el('select',{'aria-label':'Ürün kategorisi'},el('option',{value:''},'Tüm Kategoriler'),categories.map(c=>el('option',{value:c},c)));
 const cards=available.map(m=>({category:orderCategory(m.category),node:productCard(m,0,quantity=>{
  quantities.set(m.menu_item_id,quantity);
  try{total.textContent='Tahmini toplam: '+money(previewTotal(menu,quantities));}catch(error){total.textContent=[...quantities.values()].every(q=>q===0)?'Tahmini toplam: '+money('0'):error.message;}
 })}));
 const show=()=>grid.replaceChildren(...categories.filter(c=>!category.value||c===category.value).map(c=>el('section',{className:'order-category-section'},el('h3',{},c),el('div',{className:'order-product-grid'},cards.filter(card=>card.category===c).map(card=>card.node)))));
 category.addEventListener('change',show);show();
 const specs=[select('table_id','Masa (boş bırakılırsa paket sipariş)',tables.filter(t=>t.is_active&&!t.is_occupied&&!t.has_seated_party),'table_id',t=>`Masa ${t.table_number}`,true),select('reservation_id','Rezervasyon (isteğe bağlı)',reservations.filter(r=>r.status==='CONFIRMED'),'reservation_id',r=>`#${r.reservation_id} · ${timeLabel(r.starts_at)}`,true)];
 if(admin)specs.push(select('employee_id','Siparişi Alan',employees,'employee_id',e=>`${name(e)} · ${job[e.role]}`));
 formDialog('Ürünlerle Sipariş Oluştur',specs,{table_id:tableId,employee_id:employeeId||employees[0]?.employee_id},async data=>{
  if(!admin)data.employee_id=employeeId;
  const payload=orderPayload(data,menu,quantities,reservations);
  const order=await request('/orders',{method:'POST',body:payload});state.order=order.order_id;history.pushState({},'','/orders');toast(`Sipariş oluşturuldu. Güncel toplam: ${money(order.total_amount)}`);await render();
 },null,null,el('div',{},category,available.length?grid:empty('Satışa açık ürün yok'),total));
}
async function editOrder(orderId,trigger){
 if(dialogIsBusy())return;
 const generation=state.generation,editRequest={};state.editRequest=editRequest;
 if(trigger)trigger.disabled=true;
 try{
  const [row,menu]=await Promise.all([request(`/orders/${orderId}`),all('/menu-items')]);
  if(state.generation!==generation||state.editRequest!==editRequest)return;
  if(row.order_id!==orderId)throw new Error('Sipariş bilgisi eşleşmiyor.');
  if(row.status!=='OPEN'||cents(row.paid_amount)>0n)throw new Error('Yalnızca ödeme alınmamış açık siparişler düzenlenebilir.');
  const quantities=new Map(row.items.map(item=>[item.line_number,item.quantity])),additions=new Map();
  const total=el('p',{role:'status','aria-live':'polite'},'Tahmini toplam: '+money(row.total_amount));
  const update=()=>{try{total.textContent='Tahmini toplam: '+money(editPreview(row,quantities,menu,additions));}catch(error){total.textContent=error.message;}};
  const existing=el('div',{className:'order-product-grid'},row.items.map(item=>productCard({...menu.find(m=>m.menu_item_id===item.menu_item_id),...item},item.quantity,q=>{quantities.set(item.line_number,q);update();})));
  const available=menu.filter(m=>m.is_available),categories=orderCategories(available);
  const cards=available.map(item=>({category:orderCategory(item.category),node:productCard(item,0,q=>{additions.set(item.menu_item_id,q);update();})}));
  const grid=el('div',{className:'order-category-list'});
  const category=el('select',{'aria-label':'Eklenecek ürün kategorisi'},el('option',{value:''},'Tüm Kategoriler'),categories.map(c=>el('option',{value:c},c)));
  const show=()=>grid.replaceChildren(...categories.filter(c=>!category.value||category.value===c).map(c=>el('section',{className:'order-category-section'},el('h3',{},c),el('div',{className:'order-product-grid'},cards.filter(card=>card.category===c).map(card=>card.node)))));
  category.addEventListener('change',show);show();
  formDialog(`Sipariş #${orderId} Düzenle`,[],{},async()=>{
   const payload=editPayload(row,quantities,menu,additions);
   const saved=await request(`/orders/${orderId}/items`,{method:'PUT',body:payload});
   state.order=orderId;toast(`Sipariş güncellendi. Toplam: ${money(saved.total_amount)}`);await render();
  },null,'Ürünü çıkarmak için adedini 0 yapın.',el('div',{},el('h3',{},'Mevcut Ürünler'),row.items.length?existing:empty('Siparişte ürün yok'),el('h3',{},'Yeni Ürün Ekle'),category,available.length?grid:empty('Satışa açık ürün yok'),total),'Değişiklikleri Kaydet');
 }catch(error){toast(error.message,true);}finally{if(trigger)trigger.disabled=false;}
}
const ORDER_STATUS={OPEN:['Açık','is-open'],BILLED:['Ödeme bekliyor','is-billed'],CLOSED:['Tamamlandı','is-closed'],CANCELLED:['İptal','is-cancelled']};
function orderStatusLabel(value){const [text,cls]=ORDER_STATUS[value]||[value,''];return el('span',{className:`order-status ${cls}`},el('i',{'aria-hidden':'true'}),text);}
function orderTableLabel(order){return order.table_number==null?'Paket':`Masa ${order.table_number}`;}
function orderDayLabel(day,current=today()){
 if(day===current)return `Bugün · ${dayMonth(day)}`;
 if(day===addDays(current,-1))return `Dün · ${dayMonth(day)}`;
 return `${day.slice(0,4)===current.slice(0,4)?dayMonth(day):dayMonthYear(day)} ${weekday(day)}`;
}
function summaryNodes(summary){return [el('span',{},summary.text),...(summary.more?[el('span',{className:'muted'},` +${summary.more}`)]:[])];}
function itemsSummary(items){
 const parts=items.map(item=>`${item.item_name||'Ürün'} ×${item.quantity}`);
 return {text:parts.slice(0,3).join(', '),more:Math.max(0,parts.length-3)};
}
// Popover form used by the date and filter buttons; values merge into state.orderFilters.
function orderFilterPopover(id,specs){
 const current=state.orderFilters||{},fields=specs.map(s=>field(s,current[s.name]||'')),error=el('p',{role:'alert',className:'form-error'});
 const close=el('button',{type:'button',className:'icon-button popover-close','aria-label':'Filtreyi kapat',onclick:()=>{form.hidden=true;form.onclosepopover?.();}},icon('x'));
 const form=el('form',{className:'filter-popover',id,hidden:true},close,el('div',{className:'filter-fields'},fields.map(f=>f.wrapper)),
  el('div',{className:'filter-actions'},el('button',{type:'submit',className:buttonClass('primary')},'Uygula'),button('Temizle',()=>{const next={...current};for(const s of specs)delete next[s.name];state.orderFilters=next;render();},'ghost')),error);
 form.addEventListener('submit',e=>{e.preventDefault();if(!form.reportValidity())return;try{const next={...current,...values(fields)};filterOrders([],next);state.orderFilters=next;render();}catch(err){error.textContent=err.message;}});
 return form;
}
async function ordersPage(){
 const allOrders=await all('/orders');
 const sorted=[...allOrders].sort((a,b)=>String(b.ordered_at).localeCompare(String(a.ordered_at))||b.order_id-a.order_id);
 const ranged=filterOrders(sorted,state.orderFilters),now=nowStamp(),day=today();
 const openCount=allOrders.filter(o=>o.status==='OPEN').length,billedCount=allOrders.filter(o=>o.status==='BILLED').length;
 const STATUS_TABS=[['all','Tümü'],['OPEN','Açık'],['BILLED','Ödeme bekliyor'],['CLOSED','Tamamlandı'],['CANCELLED','İptal']];
 const statusFilter=STATUS_TABS.some(([key])=>key===state.orderStatus)?state.orderStatus:'all';
 const summaries=state.orderItemSummaries||(state.orderItemSummaries=new Map());
 const headers=['No','Masa','Saat','Süre','Ürünler',...(admin?['Garson']:[]),'Tutar','Durum'];
 const columns=headers.length+1;
 const search=el('input',{type:'search',placeholder:'Sipariş no, masa veya garson','aria-label':'Siparişlerde ara',value:state.orderSearch||'',oninput:e=>{state.orderSearch=e.target.value;draw();}});
 const matches=order=>{const q=String(state.orderSearch||'').trim().toLocaleLowerCase('tr-TR');if(!q)return true;
  return [`#${order.order_id}`,String(order.order_id),orderTableLabel(order),admin?String(order.order_employee_name||''):''].some(v=>v.toLocaleLowerCase('tr-TR').includes(q));};
 const range=state.orderFilters||{};
 const dateLabel=range.start||range.end?[range.start?dayMonth(range.start):'…',range.end?dayMonth(range.end):'…'].join(' – '):'Tüm tarihler';
 const datePopover=orderFilterPopover('order-date-filter',[{name:'start',label:'Başlangıç',type:'date'},{name:'end',label:'Bitiş',type:'date'}]);
 const morePopover=admin?orderFilterPopover('order-more-filter',[{name:'table',label:'Masa numarası',type:'number',min:1,step:'1'},{name:'minimum',label:'En az tutar (₺)',inputmode:'decimal'},{name:'maximum',label:'En çok tutar (₺)',inputmode:'decimal'}]):null;
 const toggleFor=(label,symbol,popover)=>{const control=button(label,()=>{const opening=popover.hidden;for(const p of [datePopover,morePopover].filter(Boolean))p.hidden=true;for(const b of toggles)b.setAttribute('aria-expanded','false');popover.hidden=!opening;control.setAttribute('aria-expanded',String(opening));},'secondary',symbol);control.setAttribute('aria-expanded','false');control.setAttribute('aria-controls',popover.attrs?.id??popover.id);return control;};
 const toggles=[toggleFor(dateLabel,'calendar',datePopover),...(morePopover?[toggleFor('Filtre','filter',morePopover)]:[])];
 const tabs=el('div',{className:'order-tabs'});
 const tbody=el('tbody',{}),wrap=el('div',{className:'table-wrap'});
 const aside=el('aside',{className:'detail-panel',hidden:true,'aria-label':'Seçili sipariş',tabindex:'-1'});
 const rows=new Map();let panelVersion=0;
 function closePanel(){panelVersion++;const id=state.order;aside.hidden=true;aside.replaceChildren();state.order=null;state.closePanel=null;for(const r of rows.values())toggleClass(r,'is-selected',false);rows.get(id)?.querySelector?.('button')?.focus?.();}
 async function openOrder(order,{focus=true}={}){
  const version=++panelVersion;state.order=order.order_id;state.closePanel=closePanel;
  for(const [id,r] of rows)toggleClass(r,'is-selected',id===order.order_id);
  aside.hidden=false;
  const close=el('button',{type:'button',className:'icon-button','aria-label':'Paneli kapat',onclick:closePanel},icon('x'));
  const head=el('div',{className:'panel-head'},el('div',{},el('h2',{className:'panel-title'},`Sipariş #${order.order_id}`),el('p',{className:'muted'},`${orderTableLabel(order)} · ${dayMonth(order.ordered_at)} ${clock(order.ordered_at)}`)),close);
  const body=el('div',{className:'panel-orders'},el('p',{role:'status'},'Ürünler yükleniyor…'));
  aside.replaceChildren(head,body);if(focus)aside.focus?.();
  try{
   const row=await request(`/orders/${order.order_id}`);
   if(version!==panelVersion)return;
   if(row.order_id!==order.order_id)throw new Error('Sipariş bilgisi eşleşmiyor.');
   const editable=row.status==='OPEN'&&cents(row.paid_amount)===0n,unpaid=cents(row.paid_amount)===0n;
   const facts=el('div',{className:'panel-facts'},el('div',{className:'panel-row'},el('span',{className:'panel-label'},'Durum'),orderStatusLabel(row.status)),
    admin?el('div',{className:'panel-row'},el('span',{className:'panel-label'},'Garson'),el('span',{},order.order_employee_name?.trim()||'Belirtilmemiş')):null,
    ['OPEN','BILLED'].includes(row.status)?el('div',{className:'panel-row'},el('span',{className:'panel-label'},'Süre'),el('span',{className:'num'},elapsedLabel(order.ordered_at,now)||'—')):null);
   const lines=row.items.length?el('ul',{className:'line-items'},row.items.map(item=>el('li',{},el('span',{className:'line-qty'},`${item.quantity}×`),el('span',{},item.item_name||'Ürün'),el('span',{className:'num'},money(lineAmount(item)))))):empty('Bu siparişte henüz ürün yok.');
   const totals=el('div',{className:'panel-totals'},
    el('div',{className:'panel-row'},el('span',{className:'panel-label'},'Toplam'),el('span',{className:'num'},money(row.total_amount))),
    el('div',{className:'panel-row'},el('span',{className:'panel-label'},'Ödenen'),el('span',{className:'num'},money(row.paid_amount))),
    el('div',{className:'panel-row is-total'},el('span',{},'Kalan'),el('span',{className:'num'},money(row.balance_due))));
   const actions=el('div',{className:'panel-actions'},
    editable?button('Hesabı hazırla',()=>confirmDialog('Hesabı Hazırla','Ürünler artık değiştirilemeyecek. Devam edilsin mi?',()=>mutate(`/orders/${row.order_id}/bill`,'POST',{})),'primary'):null,
    row.status==='BILLED'?(row.table_id?button('Ödeme al',()=>openTablePayments(row.table_id,row.table_number??order.table_number),'primary'):el('a',{href:'/payments',className:buttonClass('primary')},'Ödeme al')):null,
    editable?button('Düzenle',()=>editOrder(row.order_id),'secondary'):null,
    ['OPEN','BILLED'].includes(row.status)&&unpaid?button('Siparişi iptal et',()=>confirmDialog('Sipariş İptali','Ödenmemiş sipariş iptal edilsin mi?',()=>mutate(`/orders/${row.order_id}/cancel`,'POST',{}),'danger'),'danger'):null);
   body.replaceChildren(facts,lines,totals,actions);
  }catch(error){if(version!==panelVersion)return;body.replaceChildren(el('p',{role:'alert',className:'form-error'},`Ürünler yüklenemedi: ${error.message}`),button('Yeniden Dene',()=>openOrder(order,{focus:false})));}
 }
 function orderRow(order){
  const open=['OPEN','BILLED'].includes(order.status);
  const link=el('button',{type:'button',className:'row-link','aria-label':`Sipariş #${order.order_id} ayrıntıları`,onclick:()=>openOrder(order)},`#${order.order_id}`);
  const items=el('td',{className:'items'});const cached=summaries.get(order.order_id);
  if(Array.isArray(order.item_lines))items.append(...summaryNodes(itemsSummary(order.item_lines)));
  else if(cached&&cached.key===`${order.status}|${order.total_amount}`)items.append(...summaryNodes(cached));
  const tr=el('tr',{className:'order-row',onclick:e=>{if(e?.target?.closest?.('button'))return;openOrder(order);}},
   el('td',{},link),el('td',{},orderTableLabel(order)),el('td',{className:'num'},clock(order.ordered_at)),
   el('td',{className:'num muted'},open?(elapsedLabel(order.ordered_at,now)||'—'):'—'),items,
   ...(admin?[el('td',{},order.order_employee_name?.trim()||'Belirtilmemiş')]:[]),
   el('td',{className:`num ra${order.status==='CANCELLED'?' is-cancelled':''}`},money(order.total_amount)),
   el('td',{},orderStatusLabel(order.status)),el('td',{className:'chevron-cell'},icon('chevron')));
  rows.set(order.order_id,tr);
  // Small screens: the same order as one tappable list row (three lines).
  const mobileItems=el('span',{className:'oi-items'});
  if(Array.isArray(order.item_lines))mobileItems.append(...summaryNodes(itemsSummary(order.item_lines)));
  else if(cached&&cached.key===`${order.status}|${order.total_amount}`)mobileItems.append(...summaryNodes(cached));
  const meta=[clock(order.ordered_at),open?elapsedLabel(order.ordered_at,now):null,admin?order.order_employee_name?.trim():null].filter(Boolean).join(' · ');
  const li=el('li',{},el('button',{type:'button',className:'order-item',onclick:()=>openOrder(order)},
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
  tabs.replaceChildren(segmented('Duruma göre filtrele',STATUS_TABS.map(([value,label])=>({value,label,count:counts[value]})),statusFilter,value=>{state.orderStatus=value;render();}));
  const visible=searched.filter(o=>statusFilter==='all'||o.status===statusFilter);
  rows.clear();cells.clear();tbody.replaceChildren();
  const list=el('ul',{className:'order-list','aria-label':'Siparişler'});
  let group=null;
  for(const order of visible){
   const d=String(order.ordered_at).slice(0,10);
   if(d!==group){group=d;tbody.append(el('tr',{className:'group-row'},el('td',{colspan:columns},orderDayLabel(d,day))));list.append(el('li',{className:'order-list-group'},orderDayLabel(d,day)));}
   const {tr,items,li}=orderRow(order);cells.set(order.order_id,items);tbody.append(tr);list.append(li);
  }
  wrap.replaceChildren(...(visible.length?[list]:[]),visible.length?el('table',{className:'orders-table','aria-label':'Siparişler'},el('thead',{},el('tr',{},headers.map(title=>el('th',{scope:'col',className:['Tutar'].includes(title)?'ra':null},title)),el('th',{scope:'col'},el('span',{className:'visually-hidden'},'Aç')))),tbody):empty('Bu filtrelere uygun sipariş yok'));
  fillSummaries(visible);
  return visible;
 }
 const visible=draw();
 // A table-screen navigation or successful save may preselect one order.
 const preselected=visible.find(o=>o.order_id===state.order);if(preselected)openOrder(preselected,{focus:false});
 for(const popover of [datePopover,morePopover].filter(Boolean))popover.onclosepopover=()=>toggles.forEach(b=>b.setAttribute('aria-expanded','false'));
 const toolbar=el('div',{className:'orders-toolbar'},tabs,el('div',{className:`orders-tools${toggles.length>1?' has-two':''}`},el('label',{className:'search-field'},icon('search'),search),...toggles));
 return {meta:`${openCount} açık · ${billedCount} ödeme bekliyor`,actions:[button('Yeni sipariş',()=>createOrder(),'primary','plus')],
  body:el('div',{className:'orders'},toolbar,datePopover,morePopover,wrap),aside,openOrder};
}
async function paymentHistoryTable(payments){
 const actors=await Promise.all(payments.map(p=>request(`/payments/${p.payment_id}/attribution`)));
 return table(['Sipariş','Ödeme','Tür','Tutar','Alan Çalışan',...(admin?['İşlemi Yapan Hesap']:[]),'Tarih'],payments.map((p,i)=>[`#${p.order_id}`,p.payment_reference,p.method==='CASH'?'Nakit':p.method==='CARD'?'Kart':'Havale',money(p.amount),`${actors[i].first_name} ${actors[i].last_name}`,...(admin?[actors[i].username||'Eski kayıt · hesap bilgisi yok']:[]),timeLabel(p.paid_at)]));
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
 toast('Ödeme kaydedildi. Kalan borç güncelleniyor.');await render();
}
async function paymentsPage(){
 const orders=await all('/orders'),groups=paymentGroups(orders);
 const content=el('div',{});
 if(state.paymentAttempt){
  const attempt=state.paymentAttempt,error=el('p',{role:'alert',className:'form-error'});let busy=false;
  const retry=button('Aynı Ödemeyi Doğrula',async()=>{if(busy)return;busy=true;retry.disabled=true;error.textContent='';try{await sendPayment(attempt);}catch(e){error.textContent=e.message;if(!state.paymentAttempt){toast(e.message,true);await render();}}finally{busy=false;if(state.paymentAttempt)retry.disabled=false;}},'primary');
  content.append(el('p',{className:'help-text'},`Sipariş #${attempt.order_id} için ${money(attempt.amount)} ödemesi henüz doğrulanmadı.`),retry,error);
  return {actions:[go('orders')],body:panel('Ödeme Al',null,content)};
 }
 if(state.paymentGroup===undefined&&typeof location!=='undefined')state.paymentGroup=paymentTableHint(location.search)||'';
 const group=groups.find(g=>g.key===state.paymentGroup);
 const tableContext=state.paymentTableContext&&`table:${state.paymentTableContext.table_id}`===state.paymentGroup?state.paymentTableContext:null;
 const unavailable=!group&&state.paymentGroup?.startsWith('table:');
 const selected=selectedPayment(groups,state.paymentGroup,state.paymentOrder);state.paymentOrder=selected?.order_id??null;
 const tablePicker=field({name:'payment_table',label:'Masa Seç',options:[['','Masa seçin'],...groups.map(g=>[g.key,g.label]),...(unavailable?[[state.paymentGroup,tableContext?`Masa ${tableContext.table_number} (uygun hesap yok)`:'Seçilen masa (uygun hesap yok)']]:[])]},group?.key||(unavailable?state.paymentGroup:''));
 tablePicker.input.addEventListener('change',e=>{state.paymentGroup=e.target.value;state.paymentOrder=null;state.paymentTableContext=null;if(typeof history!=='undefined')history.replaceState({},'','/payments');render();});
 content.append(tablePicker.wrapper);
 const pickers=[tablePicker.input];
 if(group&&group.orders.length>1){
  const orderPicker=field({name:'payment_order',label:'Ödenecek Hesabı Seç',options:[['','Bu masanın hesabını seçin'],...group.orders.map(o=>[o.order_id,`Sipariş #${o.order_id} · ${money(o.balance_due)} kalan · ${timeLabel(o.ordered_at)}`])]},state.paymentOrder||'');
  orderPicker.input.addEventListener('change',e=>{state.paymentOrder=Number(e.target.value)||null;render();});content.append(orderPicker.wrapper);pickers.push(orderPicker.input);
 }
 if(unavailable)content.append(el('p',{className:'help-text'},'Bu masada ödenecek hesap yok. Önce Siparişler ekranında hesabı hazırlayın.'));
 if(selected){
  const row=await request(`/orders/${selected.order_id}`);
  if(row.order_id!==selected.order_id||paymentGroupKey(row)!==group.key)throw new Error('Seçilen masa ile hesap bilgileri eşleşmiyor. Sayfayı yenileyin.');
  const history=await all(`/payments?order_id=${row.order_id}`);
  content.append(el('h3',{},`${group.label} · Sipariş #${row.order_id}`),table(['Ürün','Adet','Birim Fiyat','Satır Toplamı'],row.items.map(item=>[item.item_name,item.quantity,money(item.unit_price),money(item.line_total)])),label('Toplam',money(row.total_amount)),label('Önceden Ödenen',money(row.paid_amount)),label('Kalan Borç',money(row.balance_due)));
  if(acceptsPayment(row)){
   const employees=admin?await request('/employee-options'):[];
   const specs=[...(admin?[select('employee_id','Ödemeyi Alan Çalışan',employees,'employee_id',e=>`${name(e)} · ${job[e.role]}`)]:[]),{...text('amount','Tutar (TL)',24),inputmode:'decimal'},{name:'method',label:'Ödeme Türü',options:[['CASH','Nakit'],['CARD','Kart']]}];
   const fields=specs.map(s=>field(s,s.name==='employee_id'?employeeId||employees[0]?.employee_id:s.name==='amount'?row.balance_due:undefined));
   const error=el('p',{role:'alert',className:'form-error'}),submit=el('button',{type:'submit',className:'button primary'},'Ödemeyi Kaydet');let busy=false;
   const form=el('form',{className:'payment-form'},el('div',{className:'form-grid'},fields.map(f=>f.wrapper)),error,submit);
   form.addEventListener('submit',async e=>{
    e.preventDefault();if(busy||(!state.paymentAttempt&&!form.reportValidity()))return;error.textContent='';
    try{
     const data=state.paymentAttempt?null:values(fields);
     if(data&&(cents(data.amount)<=0n||cents(data.amount)>cents(row.balance_due)))throw new Error('Ödeme tutarı sıfırdan büyük olmalı ve kalan borcu aşmamalıdır.');
     busy=true;submit.disabled=true;pickers.forEach(p=>p.disabled=true);fields.forEach(f=>f.input.disabled=true);
     await sendPayment(data?{...data,amount:data.amount.replace(',','.'),order_id:row.order_id,expected_table_id:row.table_id}:state.paymentAttempt);
    }catch(err){error.textContent=err.message;}
    finally{busy=false;submit.disabled=false;submit.textContent=state.paymentAttempt?'Aynı Ödemeyi Doğrula':'Ödemeyi Kaydet';pickers.forEach(p=>p.disabled=!!state.paymentAttempt);fields.forEach(f=>f.input.disabled=!!state.paymentAttempt);}
   });content.append(form);
  }else content.append(el('p',{className:'help-text'},'Bu hesap artık ödeme kabul etmiyor.'),button('Listeyi Yenile',()=>render()));
  content.append(panel('Bu Hesabın Ödemeleri',null,await paymentHistoryTable(history)));
 }else content.append(empty(groups.length?(group?'Ödenecek hesabı seçin':'Ödeme almak için masa seçin'):'Ödeme bekleyen hesap yok','Önce Siparişler ekranında hesabı hazırlayın.'));
 if(admin){
  content.append(await createPaymentHistory(state,render));
 }else{
  const paidOrders=orders.filter(o=>cents(o.paid_amount)>0n);
  const historyPicker=field({name:'payment_history_order',label:'Geçmiş Ödemeler',options:[['','Geçmiş hesabı seçin'],...paidOrders.map(o=>[o.order_id,`${paymentGroupLabel(o)} · Sipariş #${o.order_id}`])]},state.paymentHistoryOrder||'');
  historyPicker.input.addEventListener('change',e=>{state.paymentHistoryOrder=Number(e.target.value)||null;render();});
  const historical=el('div',{},historyPicker.wrapper);
  if(paidOrders.some(o=>o.order_id===state.paymentHistoryOrder))historical.append(await paymentHistoryTable(await all(`/payments?order_id=${state.paymentHistoryOrder}`)));
  content.append(panel('Ödeme Geçmişi',null,historical));
 }
 return {actions:[go('orders')],body:panel('Ödeme Al',null,content)};
}
async function reportsPage(){return createReportsPage(state,render);}
async function render(){cancelReservationOpening();const generation=++state.generation,page=location.pathname.slice(1)|| (admin?'dashboard':'tables');if(!titles[page])return;document.title=`${titles[page]} · TURQUOISE`;document.getElementById('page-title').textContent=titles[page];
 const meta=document.getElementById('page-meta'),slot=document.getElementById('detail-slot');state.closePanel=null;slot?.replaceChildren();
 document.querySelectorAll('.nav-group a').forEach(a=>{const active=a.dataset.page===page;a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
 const body=document.getElementById('page-body');body.setAttribute('aria-busy','true');body.replaceChildren(el('p',{role:'status'},'Yükleniyor…'));document.getElementById('page-actions').replaceChildren();
 try{const loader={dashboard:overview,customers:()=>entities('customers'),menu:()=>entities('menu'),employees:employeesPage,tables:floor,reservations:bookings,orders:ordersPage,payments:paymentsPage,reports:reportsPage}[page];const view=await loader();if(generation!==state.generation)return;
  body.replaceChildren(view.body);document.getElementById('page-actions').replaceChildren(...view.actions);
  state.pageMeta=view.meta??null;if(meta)meta.textContent=view.meta??(state.stamp?state.stamp():'');
  if(view.aside)slot?.replaceChildren(view.aside);
 }catch(e){if(generation===state.generation)body.replaceChildren(errors(e));}finally{if(generation===state.generation){body.setAttribute('aria-busy','false');state.afterRender?.();}}}
const mobile=window.matchMedia('(max-width: 768px)');
function closeNav(){const toggle=document.getElementById('mobile-toggle');document.getElementById('sidebar').classList.remove('is-open');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Menüyü aç');}
document.getElementById('mobile-toggle').addEventListener('click',()=>{const sidebar=document.getElementById('sidebar'),toggle=document.getElementById('mobile-toggle');if(sidebar.classList.contains('is-open')){closeNav();return;}sidebar.classList.add('is-open');toggle.setAttribute('aria-expanded','true');toggle.setAttribute('aria-label','Menüyü kapat');document.querySelector('.nav-group a')?.focus();});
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
document.addEventListener('click',e=>{const a=e.target.closest('a');if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;const url=new URL(a.href);if(url.origin!==location.origin||!titles[url.pathname.slice(1)])return;e.preventDefault();if(dialogIsBusy())return;closeDialog();history.pushState({},'',url.pathname);closeNav();render();document.getElementById('content').focus();});window.addEventListener('popstate',render);
render();


async function employeesPage(){
 const rows=await request('/staff-accounts');
 const basics=[text('full_name','Ad Soyad',161),{name:'role',label:'Görev',options:[['WAITER','Garson'],['CASHIER','Kasiyer']]}];
 const accountFields=[text('username','Kullanıcı Adı',80),{name:'temporary_password',label:'Geçici Şifre (en az 12 karakter)',type:'password',minLength:12,max:256,required:true},
 {name:'is_active',label:'Durum',options:[['1','Aktif'],['0','Pasif']]}];
 const normalize=data=>({...data,is_active:data.is_active==='1'});
 const create=()=>formDialog('Yeni Çalışan', [...basics,...accountFields],{},data=>mutate('/staff-accounts','POST',normalize(data),'Çalışan ve hesabı oluşturuldu.'));
 const attach=row=>formDialog(`${name(row)} için Hesap Oluştur`,accountFields,{},data=>mutate('/staff-accounts','POST',{...normalize(data),employee_id:row.employee_id},'Hesap oluşturuldu.'));
 const edit=row=>formDialog('Çalışanı Düzenle',[...basics,...(row.user_id?[text('username','Kullanıcı Adı',80)]:[]),accountFields[2]],
  {full_name:name(row),role:row.role,username:row.username,is_active:row.is_active&&row.account_active!==0?'1':'0'},
  data=>mutate(`/staff-accounts/${row.employee_id}`,'PATCH',normalize(data)));
 const reset=row=>formDialog('Geçici Şifre Belirle',[accountFields[1]],{},data=>mutate(`/staff-accounts/${row.employee_id}/password`,'POST',data,'Şifre sıfırlandı. Eski oturumlar kapatıldı.'));
 const body=table(['Ad Soyad','Görev','Kullanıcı Adı','Durum','Şifre Durumu','İşlemler'],rows.map(row=>[
 name(row),job[row.role],row.username||'Hesap yok',row.is_active&&(row.account_active??1)?'Aktif':'Pasif',
 row.user_id?(row.must_change_password?'İlk girişte değişecek':'Kişisel şifre'):'—',
 el('div',{className:'row-actions'},button('Düzenle',()=>edit(row)),row.user_id?button('Şifre Sıfırla',()=>reset(row)):button('Hesap Oluştur',()=>attach(row)),
 button(row.is_active&&(row.account_active??1)?'Pasif Yap':'Aktif Yap',()=>confirmDialog('Hesap Durumu','Hesabın açık oturumları kapanır. Geçmiş kayıtlar korunur.',
 ()=>mutate(`/staff-accounts/${row.employee_id}`,'PATCH',{is_active:!(row.is_active&&(row.account_active??1))}))))]));
 return {actions:[button('Yeni Çalışan',create,'primary')],body:el('div',{},body)};
}
