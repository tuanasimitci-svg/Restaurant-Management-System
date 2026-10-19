import {paymentGroups,selectedPayment,paymentGroupKey,paymentGroupLabel,acceptsPayment,paymentTableHint} from './payment-management.js';
import {filterOrders,previewTotal,orderPayload,orderCategory,orderCategories,productCard,productMedia,editPayload,editPreview} from './order-management.js';
import {el,money,cents,today,addDays,timeLabel,status,request,all,button,empty,panel,table,toast,field,values,formDialog,confirmDialog,closeDialog,dialogIsBusy,infoDialog,revenueChart} from './core.js';
import {NEW_CATEGORY,categorySelection,imageUploadFailureMessage,menuCategories,menuItemMatches,resolveCategory} from './menu-management.js';
const admin=document.querySelector('meta[name="account-role"]').content==='ADMIN';
const employeeId=Number(document.querySelector('meta[name="employee-id"]').content)||null;
const titles={dashboard:'Genel Bakış',reports:'Satış Raporları',menu:'Menü Yönetimi',employees:'Çalışanlar',tables:'Masalar',reservations:'Rezervasyonlar',orders:'Siparişler',payments:'Ödemeler',customers:'Müşteriler'};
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
const go=(page,title)=>el('a',{href:`/${page}`,className:'button'},title||titles[page]);
async function mutate(path,method,body,message='İşlem kaydedildi.'){await request(path,{method,body});toast(message);await render();}
const names=rows=>new Map(rows.map(r=>[r.employee_id,name(r)]));
const job={MANAGER:'Yönetici',WAITER:'Garson',CASHIER:'Kasiyer',CHEF:'Aşçı'};
function errors(error){return el('div',{className:'error-state',role:'alert'},el('h3',{},'İşlem tamamlanamadı'),el('p',{},error.message),button('Yeniden Dene',render,'primary'));}
function stepper(value,onChange){const input=el('input',{type:'number',min:1,max:999,value,'aria-label':'Ürün adedi'});const minus=button('−',()=>change(-1));const plus=button('+',()=>change(1));minus.setAttribute('aria-label','Adedi azalt');plus.setAttribute('aria-label','Adedi artır');let busy=false;
 async function save(){if(busy||!input.reportValidity())return;busy=true;minus.disabled=plus.disabled=input.disabled=true;try{await onChange(Number(input.value));}catch(e){toast(e.message,true);input.value=value;}finally{busy=false;minus.disabled=plus.disabled=input.disabled=false;}}
 function change(delta){input.value=Math.min(999,Math.max(1,Number(input.value)+delta));save();}input.addEventListener('change',save);return el('div',{className:'quantity-stepper'},minus,input,plus);}
const customerSpecs=[text('first_name','Ad',80),text('last_name','Soyad',80),{...text('phone','Telefon',25,false),nullable:true},{...text('email','E-posta',254,false),type:'email',nullable:true}];
function newCustomer(after=render){cancelReservationOpening();formDialog('Yeni Müşteri',customerSpecs,{},async data=>{await request('/customers',{method:'POST',body:data});toast('Müşteri eklendi.');await after();});}
async function overview(){const day=today(),end=addDays(day,1),query=`start=${day}T00:00:00&end=${end}T00:00:00`;const [revenue,orders,payments,tables,reservations,top]=await Promise.all([request(`/reports/revenue?${query}`),all('/orders'),all('/payments'),all('/tables'),all('/reservations'),all(`/reports/top-items?${query}`)]);
 const dailyPaid=payments.filter(p=>p.paid_at.slice(0,10)===day).reduce((n,p)=>n+cents(p.amount),0n);const metrics=[['Günlük Ciro',money(revenue.total_revenue)],['Toplam Sipariş',orders.length],['Günlük Ödeme Tutarı',money(`${dailyPaid/100n}.${String(dailyPaid%100n).padStart(2,'0')}`)],['Aktif Masa',tables.filter(t=>t.is_active).length],['Bugünkü Rezervasyon',reservations.filter(r=>r.starts_at.slice(0,10)===day&&r.status!=='CANCELLED').length]];
 return {actions:[],body:el('div',{},el('p',{className:'notice'},'Ciro kapanan hesaplara, ödeme tutarı tahsilat tarihine göre hesaplanır.'),el('div',{className:'stats'},metrics.map(([title,value])=>el('div',{className:'stat'},el('div',{className:'stat-label'},title),el('div',{className:'stat-value'},value)))),panel('En Çok Satılan Ürünler','Bugün tamamlanan siparişler',table(['Ürün','Adet','Ciro'],top.map(r=>[r.item_name,r.quantity_sold,money(r.item_revenue)]))))};}
async function entities(kind){const endpoint={menu:'/menu-items',employees:'/employees',customers:'/customers'}[kind],rows=await all(endpoint);if(kind==='menu')return menuEntities(rows);let specs,key,headers,cells;
 if(kind==='customers'){key='customer_id';specs=customerSpecs;headers=['Ad Soyad','Telefon','E-posta'];cells=r=>[name(r),r.phone||'—',r.email||'—'];}
 if(kind==='employees'){key='employee_id';specs=[text('employee_code','Çalışan Kodu',30),...customerSpecs.filter(s=>s.name!=='phone'),{name:'role',label:'Görev',options:Object.entries(job)},date('hired_on','İşe Başlama'),checkbox('is_active','Aktif')];headers=['Ad Soyad','Görev','Durum'];cells=r=>[name(r),job[r.role],r.is_active?'Aktif':'Pasif'];}
 const edit=row=>formDialog(row?'Düzenle':'Yeni Kayıt',specs,row||{is_active:true,is_available:true,hired_on:today()},data=>mutate(row?`${endpoint}/${row[key]}`:endpoint,row?'PATCH':'POST',data));
 const body=table([...headers,'İşlemler'],rows.map(r=>[...cells(r),el('div',{className:'row-actions'},button('Düzenle',()=>edit(r)),kind!=='customers'?button((r.is_active??r.is_available)?'Pasif Yap':'Aktif Yap',()=>confirmDialog('Durumu Değiştir','Bu kaydın durumunu değiştirmek istiyor musunuz?',()=>mutate(`${endpoint}/${r[key]}`,'PATCH',{[kind==='menu'?'is_available':'is_active']:!(r.is_active??r.is_available)}))):null,button('Sil',()=>confirmDialog('Kaydı Sil','Geçmiş işlemlerde kullanılan kayıtlar silinemez. Silmek istiyor musunuz?',()=>mutate(`${endpoint}/${r[key]}`,'DELETE'))))]));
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
  el('div',{className:'row-actions'},button('Düzenle',()=>edit(row)),button(row.is_available?'Pasif Yap':'Aktif Yap',()=>confirmDialog('Durumu Değiştir','Bu ürünün satış durumunu değiştirmek istiyor musunuz?',()=>mutate(`/menu-items/${row.menu_item_id}`,'PATCH',{is_available:!row.is_available}))),button('Sil',()=>confirmDialog('Menü Ürününü Sil','Geçmiş siparişlerde kullanılan ürünler silinemez. Silmek istiyor musunuz?',()=>mutate(`/menu-items/${row.menu_item_id}`,'DELETE'))))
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
  await mutate(row?`/reservations/${row.reservation_id}`:'/reservations',row?'PATCH':'POST',payload);},null,initialTable?`İlk seçim: Masa ${initialTable.table_number} · ${initialTable.capacity} kişi. Masa ve zamanı değiştirebilirsiniz.`:null);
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
async function viewTableOrders(tableId,tableNumber){
 if(dialogIsBusy())return;
 cancelReservationOpening();
 const content=el('div',{className:'table-orders-modal'});infoDialog(`Masa ${tableNumber} · Aktif Siparişler`,content);
 let busy=false;
 const load=async()=>{
  if(busy)return;busy=true;content.replaceChildren(el('p',{role:'status'},'Siparişler yükleniyor…'));
  try{
   const [orders,menu]=await Promise.all([all(`/tables/${tableId}/orders`),all('/menu-items')]);
   if(orders.some(order=>order.table_id!==tableId))throw new Error('Masa ile sipariş bilgileri eşleşmiyor.');
   const panels=await Promise.all(orders.map(async order=>{
    try{
     const row=await request(`/orders/${order.order_id}`);
     if(row.order_id!==order.order_id||row.table_id!==tableId)throw new Error('Masa ile sipariş bilgileri eşleşmiyor.');
     if(!['OPEN','BILLED'].includes(row.status)||(row.status==='BILLED'&&cents(row.balance_due)===0n))return null;
     return panel(`Sipariş #${row.order_id}`,null,el('div',{},orderProductsTable(row,menu),label('Sipariş Toplamı',money(row.total_amount)),label('Ödenen Tutar',money(row.paid_amount)),label('Kalan Borç',money(row.balance_due))));
    }catch(error){return el('p',{role:'alert',className:'form-error'},`Sipariş #${order.order_id} alınamadı: ${error.message}`);}
   }));
   const visible=panels.filter(Boolean);content.replaceChildren(...(visible.length?visible:[empty('Bu masada aktif sipariş bulunmuyor.','Sipariş kapanmış, ödenmiş veya iptal edilmiş olabilir.')]));
   content.append(button('Bilgileri Yenile',load));
  }catch(error){content.replaceChildren(el('p',{role:'alert',className:'form-error'},`Siparişler yüklenemedi: ${error.message}`),button('Yeniden Dene',load));}
  finally{busy=false;}
 };
 await load();
}
async function openTablePayments(tableId,tableNumber){
 if(dialogIsBusy())return;
 cancelReservationOpening();closeDialog();
 state.paymentGroup=`table:${tableId}`;state.paymentOrder=null;
 state.paymentTableContext={table_id:tableId,table_number:tableNumber};
 history.pushState({},'',`/payments?table_id=${tableId}`);await render();
}
async function floor(){const selectedDate=state.reservationDate,currentDay=today(),effectiveDate=selectedDate||currentDay;
 const dayStart=`${effectiveDate}T00:00:00`,dayEnd=`${addDays(effectiveDate,1)}T00:00:00`;
 const [tables,reservations,currentReservations]=await Promise.all([all('/tables'),all(`/reservations?date=${encodeURIComponent(effectiveDate)}`),effectiveDate===currentDay?null:all(`/reservations?date=${encodeURIComponent(currentDay)}`)]);const now=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date()).replace(' ','T');
 const cards=tables.map(t=>{const bookings=reservations.filter(r=>r.table_id===t.table_id&&['CONFIRMED','SEATED'].includes(r.status)&&r.starts_at<dayEnd&&r.ends_at>dayStart);const reserved=Boolean(t.is_active&&bookings.length);const current=(currentReservations||reservations).some(r=>r.table_id===t.table_id&&['CONFIRMED','SEATED'].includes(r.status)&&r.starts_at<=now&&r.ends_at>now);const occupied=Boolean(t.is_occupied);const statusText=!t.is_active?'Kullanım Dışı':occupied?'Dolu':'Boş';
 const orderAction=button('Sipariş Aç',()=>createOrder(t.table_id),'primary');if(t.has_seated_party&&!occupied){orderAction.disabled=true;orderAction.setAttribute('title','Oturan rezervasyonun mevcut iş akışı tamamlanmadan yeni sipariş açılamaz.');}
  const titleId=`table-title-${t.table_id}`;
  return el('article',{className:`table-card${t.is_active?'':' is-inactive'}${reserved?' is-reserved':''}`,'aria-labelledby':titleId,'aria-describedby':reserved?'table-reservation-help':null},
   el('header',{className:'table-card-header'},el('h3',{id:titleId},`Masa ${t.table_number}`),el('span',{className:'table-card-status'},el('span',{className:'visually-hidden'},'Durum: '),statusText)),reserved?el('span',{className:'table-reservation-badge'},'Rezerve'):null,
   current?el('p',{className:'notice'},'Bu saat için rezervasyon var.'):null,t.has_seated_party?el('p',{className:'notice'},'Oturan rezervasyon var; rezervasyon iş kuralları geçerlidir.'):null,el('dl',{className:'table-card-capacity'},el('dt',{},'Kapasite'),el('dd',{},`${t.capacity} kişi`)),bookings.length?el('details',{},el('summary',{},'Rezervasyonlar'),bookings.map(r=>el('p',{},`${timeLabel(r.starts_at)} · ${r.party_size} kişi`))):null,el('div',{className:'table-card-actions'},t.is_active?(occupied?[button('Siparişi Görüntüle',()=>viewTableOrders(t.table_id,t.table_number),'primary'),button('Ödeme Al',()=>openTablePayments(t.table_id,t.table_number))]:orderAction):null,admin?button('Masa Ayarları',()=>{cancelReservationOpening();formDialog('Masa Ayarları',[numeric('capacity','Kapasite',1,100),checkbox('is_active','Aktif')],t,data=>mutate(`/tables/${t.table_id}`,'PATCH',data));}):null,t.is_active?button('Rezervasyon Oluştur',event=>reserveTable(t.table_id,event?.currentTarget)):null));});
 return {actions:[go('reservations'),button('Masaları Yenile',()=>render()),...(admin?[button('Yeni Masa Ekle',createTable,'primary')]:[])],body:el('div',{},reservationDateFilter(selectedDate),el('p',{className:'notice',id:'table-reservation-help'},`${effectiveDate} günü için rezervasyonlar gösteriliyor. Rezerve etiketi masanın bütün gün dolu olduğu anlamına gelmez; saatleri rezervasyon ayrıntılarından kontrol edin. Tarih seçilmediğinde bugün gösterilir.`),el('div',{className:'floor-grid'},cards))};}
async function bookings(){const selectedDate=state.reservationDate;const [rows,customers,tables]=await Promise.all([all(selectedDate?`/reservations?date=${encodeURIComponent(selectedDate)}`:'/reservations'),all('/customers'),all('/tables')]);
 const filters=reservationDateFilter(selectedDate);
 const customerNames=new Map(customers.map(c=>[c.customer_id,name(c)]));const tableNames=new Map(tables.map(t=>[t.table_id,t.table_number]));
 const edit=row=>editReservation(row,customers,tables);
 return {actions:[button('Rezervasyon Oluştur',()=>edit(null),'primary'),button('Yeni Müşteri',()=>newCustomer()),admin?go('customers'):null].filter(Boolean),body:el('div',{},filters,table(['Müşteri','Masa','Saat','Kişi','Durum','İşlemler'],rows.map(r=>[customerNames.get(r.customer_id)||'Müşteri',`Masa ${tableNames.get(r.table_id)||r.table_id}`,`${timeLabel(r.starts_at)} – ${timeLabel(r.ends_at)}`,r.party_size,status(r.status),r.status==='CONFIRMED'?el('div',{className:'row-actions'},button('Düzenle',()=>edit(r)),button('İptal',()=>confirmDialog('Rezervasyon İptali','Bu rezervasyonu iptal etmek istiyor musunuz?',()=>mutate(`/reservations/${r.reservation_id}/cancel`,'POST',{})))):'—'])))};}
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
 },null,'Tahmini tutar güncel menü fiyatlarına dayanır. Kesin tutarı veritabanı hesaplar; kayıt sırasında fiyat değişmiş olabilir.',el('div',{},category,available.length?grid:empty('Satışa açık ürün yok'),total));
}
function orderFilters(){
 const current=state.orderFilters||{};
 const specs=[{name:'start',label:'Başlangıç Tarihi',type:'date'},{name:'end',label:'Bitiş Tarihi',type:'date'},...(admin?[{name:'table',label:'Masa Numarası',type:'number',min:1,step:'1'},{name:'minimum',label:'Minimum Tutar (TL)',inputmode:'decimal'},{name:'maximum',label:'Maksimum Tutar (TL)',inputmode:'decimal'}]:[])];
 const fields=specs.map(s=>field(s,current[s.name]||'')),error=el('p',{role:'alert',className:'form-error'});
 const form=el('form',{className:'order-filters'},fields.map(f=>f.wrapper),el('button',{type:'submit',className:'button primary'},'Filtrele'),button('Temizle',()=>{state.orderFilters={};render();}),error);
 form.addEventListener('submit',e=>{e.preventDefault();if(!form.reportValidity())return;try{const data=values(fields);filterOrders([],data);state.orderFilters=data;render();}catch(err){error.textContent=err.message;}});
 return form;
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
  const total=el('p',{className:'notice',role:'status','aria-live':'polite'},'Tahmini toplam: '+money(row.total_amount));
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
   state.order=orderId;toast(`Sipariş güncellendi. Kesin toplam: ${money(saved.total_amount)}`);await render();
  },null,'Mevcut ürünün adedini 0 yaparak çıkarabilirsiniz. Eski birim fiyatlar korunur; yeni ürünler güncel fiyatıyla eklenir. Vazgeç ile hiçbir değişiklik kaydedilmez.',el('div',{},el('h3',{},'Mevcut Ürünler'),row.items.length?existing:empty('Siparişte ürün yok'),el('h3',{},'Yeni Ürün Ekle'),category,available.length?grid:empty('Satışa açık ürün yok'),total),'Değişiklikleri Kaydet');
 }catch(error){toast(error.message,true);}finally{if(trigger)trigger.disabled=false;}
}
function orderProductsTable(row,menu){
 return row.items.length?table(['Ürün','Adet','Birim Fiyat','Satır Toplamı'],row.items.map(item=>{
  const product={...menu.find(m=>m.menu_item_id===item.menu_item_id),...item};
  const lineTotal=item.line_total??`${cents(item.unit_price)*BigInt(item.quantity)/100n}.${String(cents(item.unit_price)*BigInt(item.quantity)%100n).padStart(2,'0')}`;
  return [el('div',{className:'order-detail-product'},productMedia(product),el('span',{},item.item_name||'Ürün')),item.quantity,money(item.unit_price),money(lineTotal)];
 })):empty('Bu siparişte henüz ürün bulunmuyor.','Açık siparişe Siparişi Düzenle ile ürün ekleyebilirsiniz.');
}
function orderLinePanel(row,menu){
 const lines=orderProductsTable(row,menu);
 const actions=el('div',{className:'row-actions'});
 if(row.status==='OPEN'&&cents(row.paid_amount)===0n)actions.append(button('Hesabı Hazırla',()=>confirmDialog('Hesabı Hazırla','Ürünler artık değiştirilemeyecek. Devam edilsin mi?',()=>mutate(`/orders/${row.order_id}/bill`,'POST',{})),'primary'));
 if(['OPEN','BILLED'].includes(row.status)&&cents(row.paid_amount)===0n)actions.append(button('Siparişi İptal Et',()=>confirmDialog('Sipariş İptali','Ödenmemiş sipariş iptal edilsin mi?',()=>mutate(`/orders/${row.order_id}/cancel`,'POST',{}))));
 if(row.status==='BILLED')actions.append(go('payments','Ödeme Al'));
 return el('div',{className:'order-inline-panel'},el('h3',{},`Sipariş #${row.order_id} Ürünleri`),lines,label('Sipariş Toplamı',money(row.total_amount)),label('Kalan',money(row.balance_due)),actions);
}
async function ordersPage(){
 const [allOrders,menu]=await Promise.all([all('/orders'),all('/menu-items')]);
 const orders=filterOrders(allOrders,state.orderFilters),filters=orderFilters();
 const headers=['Sipariş','Masa',...(admin?['Garson']:[]),'Tarih','Toplam','Durum','Ürünler','İşlemler'];
 const tbody=el('tbody',{}),openers=new Map();
 for(const order of orders){
  const content=el('td',{colspan:headers.length}),detailRow=el('tr',{hidden:true,id:`order-detail-${order.order_id}`},content);
  let expanded=false,version=0;
  const toggle=button('Ürünleri Göster',async()=>{
   expanded=!expanded;const current=++version;detailRow.hidden=!expanded;
   toggle.textContent=expanded?'Ürünleri Gizle':'Ürünleri Göster';toggle.setAttribute('aria-expanded',String(expanded));
   if(!expanded){if(state.order===order.order_id)state.order=null;return;}
   state.order=order.order_id;content.replaceChildren(el('p',{role:'status'},'Ürünler yükleniyor…'));
   try{
    const row=await request(`/orders/${order.order_id}`);
    if(current!==version)return;
    if(row.order_id!==order.order_id)throw new Error('Sipariş bilgisi eşleşmiyor.');
    content.replaceChildren(orderLinePanel(row,menu));
   }catch(error){if(current===version)content.replaceChildren(el('p',{role:'alert',className:'form-error'},`Ürünler yüklenemedi: ${error.message}. Yeniden denemek için paneli kapatıp açın.`));}
  });
  toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls',`order-detail-${order.order_id}`);
  const edit=button('Siparişi Düzenle',()=>editOrder(order.order_id,edit));
  edit.disabled=order.status!=='OPEN'||cents(order.paid_amount??'0')>0n;
  if(edit.disabled)edit.setAttribute('title','Yalnızca ödeme alınmamış açık siparişler düzenlenebilir.');
  const cells=[`#${order.order_id}`,order.table_number==null?'Paket':`Masa ${order.table_number}`,...(admin?[order.order_employee_name?.trim()||'Belirtilmemiş']:[]),timeLabel(order.ordered_at),money(order.total_amount),status(order.status),toggle,edit];
  tbody.append(el('tr',{},cells.map(cell=>el('td',{},cell))),detailRow);
  openers.set(order.order_id,()=>toggle.click());
 }
 const listing=orders.length?el('div',{className:'table-wrap'},el('table',{className:'data-table','aria-label':'Siparişler'},el('thead',{},el('tr',{},headers.map(title=>el('th',{scope:'col'},title)))),tbody)):empty('Bu filtrelere uygun sipariş yok');
 // A table-screen navigation or successful save may preselect one order.
 if(state.order&&openers.has(state.order))openers.get(state.order)();
 return {actions:[button('Sipariş Aç',()=>createOrder(),'primary')],body:el('div',{},filters,listing)};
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
  content.append(el('p',{className:'notice'},`Sipariş #${attempt.order_id} için ${money(attempt.amount)} ödeme sonucunu doğrulayın. Aynı referans kullanılır; doğrulanana kadar yeni ödeme başlatılmaz.`),retry,error);
  return {actions:[go('orders')],body:panel('Ödeme Al','Önceki ödeme isteğinin sonucunu doğrulayın.',content)};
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
 if(unavailable)content.append(el('p',{className:'notice'},'Seçilen masada ödeme için hazırlanmış borçlu hesap bulunmuyor. Açık siparişin hesabını önce Siparişler ekranında hazırlayın.'));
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
   const form=el('form',{className:'payment-form'},!admin?el('p',{className:'notice'},'Ödemeyi alan çalışan giriş yaptığınız hesaptan otomatik belirlenir.'):null,el('div',{className:'form-grid'},fields.map(f=>f.wrapper)),error,submit);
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
  }else content.append(el('p',{className:'notice'},'Bu hesap artık ödeme kabul etmiyor. Güncel masaları görmek için yenileyin.'),button('Listeyi Yenile',()=>render()));
  content.append(panel('Bu Hesabın Ödemeleri','Kısmi ödemeler kalan borca dahildir.',await paymentHistoryTable(history)));
 }else content.append(empty(groups.length?(group?'Ödenecek hesabı seçin':'Ödeme almak için masa seçin'):'Ödeme bekleyen hesap yok','Yalnızca hazırlanmış ve borcu bulunan hesaplar listelenir. Açık siparişin hesabını önce Siparişler ekranında hazırlayın.'));
 if(admin){
  content.append(panel('Ödeme Geçmişi','Eski kayıtların çalışan ve hesap bilgisi korunur.',await paymentHistoryTable(await all('/payments'))));
 }else{
  const paidOrders=orders.filter(o=>cents(o.paid_amount)>0n);
  const historyPicker=field({name:'payment_history_order',label:'Geçmiş Ödemeler (salt okunur)',options:[['','Geçmiş hesabı seçin'],...paidOrders.map(o=>[o.order_id,`${paymentGroupLabel(o)} · Sipariş #${o.order_id}`])]},state.paymentHistoryOrder||'');
  historyPicker.input.addEventListener('change',e=>{state.paymentHistoryOrder=Number(e.target.value)||null;render();});
  const historical=el('div',{},historyPicker.wrapper);
  if(paidOrders.some(o=>o.order_id===state.paymentHistoryOrder))historical.append(await paymentHistoryTable(await all(`/payments?order_id=${state.paymentHistoryOrder}`)));
  content.append(panel('Ödeme Geçmişi','Tamamlanan hesaplar buradan görüntülenebilir; tekrar ödeme alınamaz.',historical));
 }
 return {actions:[go('orders')],body:panel('Ödeme Al','Masa seçin; kesin toplam ve kalan borç sunucudan alınır.',content)};
}
async function reportsPage(){const filters=[field(date('start','Başlangıç'),state.start||today()),field(date('end','Bitiş'),state.end||today())];const form=el('form',{className:'report-filters'},filters.map(f=>f.wrapper),el('button',{type:'submit',className:'button primary'},'Göster'));const error=el('p',{role:'alert',className:'form-error'});form.addEventListener('submit',e=>{e.preventDefault();if(!form.reportValidity())return;const d=values(filters);if(d.end<d.start||d.end==='9999-12-31'){error.textContent='Geçerli bir tarih aralığı seçin.';return;}state.start=d.start;state.end=d.end;render();});const query=`start=${state.start||today()}T00:00:00&end=${addDays(state.end||today(),1)}T00:00:00`;const [sales,top]=await Promise.all([all(`/reports/daily-sales?${query}`),all(`/reports/top-items?${query}`)]);return {actions:[],body:el('div',{},form,error,panel('Günlük Ciro','Tamamlanmış siparişler',revenueChart(sales)),panel('En Çok Satılan Ürünler','Seçilen dönem',table(['Ürün','Adet','Ciro'],top.map(r=>[r.item_name,r.quantity_sold,money(r.item_revenue)]))))};}
async function render(){cancelReservationOpening();const generation=++state.generation,page=location.pathname.slice(1)|| (admin?'dashboard':'tables');if(!titles[page])return;document.title=`${titles[page]} · TURQUOISE`;document.getElementById('page-title').textContent=titles[page];document.getElementById('breadcrumb-page').textContent=titles[page];document.querySelectorAll('#navigation a').forEach(a=>{const active=a.dataset.page===page;a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});const body=document.getElementById('page-body');body.setAttribute('aria-busy','true');body.replaceChildren(el('p',{role:'status'},'Yükleniyor…'));document.getElementById('page-actions').replaceChildren();try{const loader={dashboard:overview,customers:()=>entities('customers'),menu:()=>entities('menu'),employees:employeesPage,tables:floor,reservations:bookings,orders:ordersPage,payments:paymentsPage,reports:reportsPage}[page];const view=await loader();if(generation!==state.generation)return;body.replaceChildren(view.body);document.getElementById('page-actions').replaceChildren(...view.actions);}catch(e){if(generation===state.generation)body.replaceChildren(errors(e));}finally{if(generation===state.generation)body.setAttribute('aria-busy','false');}}
const mobile=window.matchMedia('(max-width: 700px)');function closeNav(){document.getElementById('sidebar').classList.remove('is-open');document.getElementById('mobile-shade').hidden=true;document.getElementById('mobile-toggle').setAttribute('aria-expanded','false');document.getElementById('sidebar').inert=mobile.matches;document.querySelector('.main-shell').inert=false;}
document.getElementById('mobile-toggle').addEventListener('click',()=>{document.getElementById('sidebar').classList.add('is-open');document.getElementById('sidebar').inert=false;document.querySelector('.main-shell').inert=mobile.matches;document.getElementById('mobile-shade').hidden=false;document.getElementById('mobile-toggle').setAttribute('aria-expanded','true');document.querySelector('#navigation a')?.focus();});document.getElementById('nav-close').addEventListener('click',()=>{closeNav();document.getElementById('mobile-toggle').focus();});document.getElementById('mobile-shade').addEventListener('click',closeNav);mobile.addEventListener('change',closeNav);closeNav();document.addEventListener('keydown',e=>{if(e.key==='Escape'){cancelReservationOpening();const wasOpen=document.getElementById('sidebar').classList.contains('is-open');closeNav();if(wasOpen)document.getElementById('mobile-toggle').focus();}});
document.getElementById('dialog-close').addEventListener('click',()=>{cancelReservationOpening();closeDialog();});document.getElementById('editor-dialog').addEventListener('cancel',e=>{if(dialogIsBusy())e.preventDefault();});document.getElementById('logout').addEventListener('click',async e=>{e.target.disabled=true;try{await request('/auth/logout',{method:'POST',body:{}});location.assign('/login');}catch(err){toast(err.message,true);e.target.disabled=false;}});
document.addEventListener('click',e=>{const a=e.target.closest('a');if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;const url=new URL(a.href);if(url.origin!==location.origin||!titles[url.pathname.slice(1)])return;e.preventDefault();if(dialogIsBusy())return;closeDialog();history.pushState({},'',url.pathname);closeNav();render();document.getElementById('content').focus();});window.addEventListener('popstate',render);
request('/health').then(()=>document.getElementById('connection-status').textContent='Bağlı').catch(()=>document.getElementById('connection-status').textContent='Bağlantı yok');render();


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
 button(row.is_active&&(row.account_active??1)?'Pasif Yap':'Aktif Yap',()=>confirmDialog('Hesap Durumu','Pasifleştirme mevcut oturumları kapatır. Geçmiş sipariş ve ödemeler korunur.',
 ()=>mutate(`/staff-accounts/${row.employee_id}`,'PATCH',{is_active:!(row.is_active&&(row.account_active??1))}))))]));
 return {actions:[button('Yeni Çalışan',create,'primary')],body:el('div',{},el('p',{},'Her garson ve kasiyer için ayrı hesap oluşturun. Eski çalışanları silmek yerine pasifleştirin.'),body)};
}
