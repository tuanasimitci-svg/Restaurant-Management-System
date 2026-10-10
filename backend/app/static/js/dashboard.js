import {el,icon,svg,money,cents,today,addDays,timeLabel,status,request,all,button,empty,panel,table,toast,field,values,formDialog,confirmDialog,closeDialog,dialogIsBusy,revenueChart} from './core.js';

const pages = {
  dashboard:['Service overview','YOUR RESTAURANT, AT A GLANCE',"A clear view of today's service and restaurant activity."],
  customers:['Your customers','GOOD SERVICE STARTS WITH PEOPLE','Manage guest details and keep their history connected.'],
  tables:['The restaurant floor','A PLACE FOR EVERY GUEST','Table capacity, live occupancy and reservation commitments.'],
  reservations:['Reservations','MAKE ROOM FOR THE NEXT VISIT','Plan the service with capacity-aware, conflict-free bookings.'],
  menu:['Menu collection','MADE FOR THE MENU','Manage dishes, prices and what is available for service.'],
  orders:['Order workspace','FROM THE KITCHEN TO THE BILL','Build an order and follow every line through to settlement.'],
  payments:['Payments','A CLEAR VIEW OF EVERY BILL','Record payments, track balances and preserve receipt history.'],
  employees:['The team','THE PEOPLE BEHIND THE SERVICE','Manage employee details and active business roles.'],
  reports:['Sales reports','THE NUMBERS BEHIND THE SERVICE','Explore actual closed-bill revenue and best-selling dishes.'],
};
const state = {page:'dashboard', generation:0, order:null, paymentOrder:null, reportStart:addDays(today(),-6), reportEnd:today()};
const customerName = r => `${r.first_name} ${r.last_name}`;
const lookup = (rows,key) => new Map(rows.map(r => [r[key],r]));
const nameFor = (map,id,fallback='Walk-in guest') => id == null ? fallback : map.has(id) ? customerName(map.get(id)) : `Customer #${id}`;
const caption = (primary,secondary) => el('div',{},el('strong',{},primary),el('small',{},secondary));
const rowActions = (...actions) => el('div',{className:'row-actions'},actions);
const notice = text => el('p',{className:'notice'},text);
const getPage = () => location.pathname.split('/')[1] || 'dashboard';
const navLink = (label, page, extra='') => el('a',{className:'button quiet',href:`/${page}${extra}`},label,icon('arrow'));
const options = (rows,key,label,includeNull=false) => [...(includeNull ? [['','None / walk-in']] : [['','Select an option']]),...rows.map(r => [r[key],label(r)])];
const idSpec = (name,label,rows,key,labeler,nullable=false) => ({name,label,options:options(rows,key,labeler,nullable),numeric:true,nullable,required:!nullable});
const nameSpecs = [ {name:'first_name',label:'First name',required:true,max:80}, {name:'last_name',label:'Last name',required:true,max:80} ];
const customerSpecs = [...nameSpecs,{name:'phone',label:'Phone',type:'tel',max:25,nullable:true},{name:'email',label:'Email',type:'email',max:254,nullable:true}];
const menuSpecs = [{name:'item_code',label:'Item code',required:true,max:30},{name:'item_name',label:'Item name',required:true,max:120},{name:'category',label:'Category',required:true,max:60},
  {name:'current_price',label:'Price (TRY)',required:true,inputmode:'decimal',help:'Exact amount, for example 120.00'}, {name:'description',label:'Description',type:'textarea',max:500,nullable:true,full:true}, {name:'is_available',label:'Available for new orders',type:'checkbox',default:true}];
const employeeSpecs = [{name:'employee_code',label:'Employee code',required:true,max:30},...nameSpecs,{name:'role',label:'Role',options:['MANAGER','WAITER','CASHIER','CHEF'].map(r=>[r,r])},
  {name:'hired_on',label:'Hired on',type:'date',required:true},{name:'email',label:'Email',type:'email',max:254,nullable:true},{name:'is_active',label:'Active employee',type:'checkbox',default:true}];

async function changed(path,method,data,message) {
  const result=await request(path,{method,...(data!==undefined?{body:data}:{})});
  toast(message); await render(); return result;
}
async function loadDialog(open) { try { await open(); } catch(error) { toast(error.message,true); } }
function searchBar(placeholder,onSearch,extra=null) {
  const input=el('input',{type:'search','aria-label':placeholder,placeholder,oninput:event=>onSearch(event.target.value.toLocaleLowerCase())});
  return el('div',{className:'toolbar'},el('div',{className:'search-control'},icon('search'),input),extra);
}
function filterMatches(row,query,keys) { return keys.some(key=>String(row[key]??'').toLocaleLowerCase().includes(query)); }
function statCard(label,value,note,symbol) {
  return el('div',{className:'stat'},el('div',{className:'stat-top'},label,el('span',{className:'stat-icon'},icon(symbol))),el('div',{className:'stat-value'},value),el('div',{className:'stat-note'},note));
}

async function overview() {
  const date=today(), start=addDays(date,-6);
  const [orders,reservations,tables,customers,sales,top,revenue]=await Promise.all([all('/orders'),all('/reservations'),all('/tables'),all('/customers'),
    all(`/reports/daily-sales?start=${start}T00:00:00&end=${addDays(date,1)}T00:00:00`),all('/reports/top-items'),request(`/reports/revenue?start=${date}T00:00:00&end=${addDays(date,1)}T00:00:00`)]);
  const names=lookup(customers,'customer_id'), tableNames=lookup(tables,'table_id');
  const now=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date()).replace(' ','T');
  const blocking=reservations.filter(r=>['CONFIRMED','SEATED'].includes(r.status));
  const available=tables.filter(t=>t.is_active&&!t.is_occupied&&!t.has_seated_party&&!blocking.some(r=>r.table_id===t.table_id&&r.starts_at<=now&&r.ends_at>now)).length;
  const todayBookings=blocking.filter(r=>r.starts_at.slice(0,10)===date);
  const byDay=new Map(sales.map(r=>[r.sales_date,r]));
  const chartDays=Array.from({length:7},(_,i)=>{const day=addDays(start,i);return byDay.get(day)||{sales_date:day,order_count:0,sales_amount:'0.00'};});
  const best=top.slice(0,4);
  const upcoming=blocking.filter(r=>r.ends_at>now).sort((a,b)=>a.starts_at.localeCompare(b.starts_at)).slice(0,5);
  const live=orders.filter(o=>['OPEN','BILLED'].includes(o.status)).slice(0,5);
  const bestRows=best.length?el('div',{},best.map((r,i)=>el('div',{className:'list-row'},el('div',{className:'rank-tile'},String(i+1).padStart(2,'0')),el('div',{className:'list-main'},el('strong',{},r.item_name),el('small',{},`${r.quantity_sold} portions served`)),el('div',{className:'list-end'},money(r.item_revenue))))):empty('No product sales yet');
  const reservationRows=upcoming.length?el('div',{},upcoming.map(r=>el('div',{className:'list-row'},el('div',{className:'rank-tile'},icon('calendar')),el('div',{className:'list-main'},el('strong',{},nameFor(names,r.customer_id)),el('small',{},`${timeLabel(r.starts_at)} · Table ${tableNames.get(r.table_id)?.table_number??r.table_id} · ${r.party_size} guests`)),status(r.status)))):empty('No upcoming reservations');
  return {actions:[button('Refresh',render,'','refresh'),navLink('New order','orders')],body:el('div',{},
    el('div',{className:'hero'},el('div',{},el('div',{className:'hero-title'},'A thoughtful service starts here.'),el('p',{},'Your floor, guests and sales — together in one workspace.')),el('span',{className:'hero-tag'},date)),
    el('div',{className:'stats'},statCard('Total orders',orders.length,`${live.length === 5 ? orders.filter(o=>['OPEN','BILLED'].includes(o.status)).length : live.length} currently open or billed`,'receipt'),statCard('Revenue today',money(revenue.total_revenue),`${revenue.order_count} closed bills · ${date}`,'wallet'),statCard('Reservations today',todayBookings.length,'Confirmed or seated bookings','calendar'),statCard('Available tables',`${available} / ${tables.filter(t=>t.is_active).length}`,'Current floor availability','table')),
    el('div',{className:'dashboard-grid'},panel('The week in sales','Last 7 days · closed bills',revenueChart(chartDays),navLink('Reports','reports')),panel('Guest arrivals','Upcoming confirmed and seated bookings',reservationRows,navLink('All bookings','reservations')),
      panel('Live orders','Open and billed orders',table(['Order','Guest','Status','Total',''],live.map(o=>[`#${o.order_id}`,nameFor(names,o.customer_id),status(o.status),money(o.total_amount),navLink('Open','orders',`?order=${o.order_id}`)]))),panel('Guest favorites','Best sellers across all closed orders',bestRows,navLink('Menu','menu'))))};
}

async function entities(kind) {
  const settings={customers:{path:'/customers',key:'customer_id',title:'customer',specs:customerSpecs},employees:{path:'/employees',key:'employee_id',title:'employee',specs:employeeSpecs},menu:{path:'/menu-items',key:'menu_item_id',title:'menu item',specs:menuSpecs}}[kind];
  const rows=await all(settings.path);
  const edit=row=>loadDialog(async()=>{
    const details=await request(`${settings.path}/${row[settings.key]}`);
    formDialog(`Edit ${settings.title}`,settings.specs,details,data=>changed(`${settings.path}/${row[settings.key]}`,'PATCH',data,'Changes saved.'),kind==='menu'?validateMenu:null);
  });
  const remove=row=>confirmDialog(`Delete ${settings.title}?`,'This permanently deletes an unreferenced record. Records used in restaurant history are protected and will be rejected.',()=>changed(`${settings.path}/${row[settings.key]}`,'DELETE',undefined,'Record deleted.'));
  const create=()=>formDialog(`Add ${settings.title}`,settings.specs,{},data=>changed(settings.path,'POST',data,'Record created.'),kind==='menu'?validateMenu:null);
  const content=el('div'); let query='',category='';
  const count=el('span',{className:'record-count'});
  function draw() {
    const found=rows.filter(r=>filterMatches(r,query,kind==='menu'?['item_name','item_code','category']:['first_name','last_name','email','phone','employee_code','role'])&&(!category||r.category===category));
    count.textContent=`${found.length} ${kind==='menu'?'items':'records'}`;
    if(kind==='menu') content.replaceChildren(found.length?el('div',{className:'menu-grid'},found.map(r=>el('article',{className:'menu-card'},el('div',{className:'floor-card-top'},el('div',{className:'menu-art'},icon('menu')),status(r.is_available?'AVAILABLE':'UNAVAILABLE')),el('div',{className:'eyebrow'},r.category),el('h3',{},r.item_name),el('small',{},r.item_code),el('p',{className:'description'},r.description||'No description provided.'),el('div',{className:'menu-card-footer'},el('span',{className:'menu-card-price'},money(r.current_price)),rowActions(button('Edit',()=>edit(r),'quiet'),button('Delete',()=>remove(r),'quiet')))))):empty('No menu items match'));
    else content.replaceChildren(el('section',{className:'panel'},table(kind==='customers'?['Customer','Contact','Added','Actions']:['Employee','Role','Hired','Status','Actions'],found.map(r=>kind==='customers'?[caption(customerName(r),`Customer #${r.customer_id}`),caption(r.email||'No email',r.phone||'No phone'),timeLabel(r.created_at),rowActions(button('Edit',()=>edit(r),'quiet'),button('Delete',()=>remove(r),'quiet'))]:[caption(customerName(r),r.employee_code),r.role,r.hired_on,status(r.is_active?'AVAILABLE':'INACTIVE'),rowActions(button('Details / edit',()=>edit(r),'quiet'),button('Delete',()=>remove(r),'quiet'))]),`${kind} records`)));
  }
  let categories=null;
  if(kind==='menu') categories=el('select',{'aria-label':'Filter category',onchange:event=>{category=event.target.value;draw();}},el('option',{value:''},'All categories'),[...new Set(rows.map(r=>r.category))].sort().map(c=>el('option',{value:c},c)));
  const toolbar=searchBar(`Search ${kind==='menu'?'menu items':kind}`,value=>{query=value;draw();},categories);
  toolbar.append(count);draw();
  return {actions:[button(`Add ${settings.title}`,create,'primary','plus')],body:el('div',{},toolbar,content)};
}
function validateMenu(data) { if(cents(data.current_price)<=0n||cents(data.current_price)>9999999999n)throw new Error('Price must be between 0.01 and 99,999,999.99 TRY.'); }

async function floor() {
  const [tables,reservations,customers]=await Promise.all([all('/tables'),all('/reservations'),all('/customers')]);
  const names=lookup(customers,'customer_id');
  const cards=tables.map(t=>{
    const bookings=reservations.filter(r=>r.table_id===t.table_id&&['CONFIRMED','SEATED'].includes(r.status)).sort((a,b)=>a.starts_at.localeCompare(b.starts_at));
    const current=t.is_occupied||t.has_seated_party?'OCCUPIED':!t.is_active?'INACTIVE':bookings.length?'RESERVED':'AVAILABLE';
    const drawing=svg('svg',{viewBox:'0 0 100 80','aria-hidden':'true'},svg('rect',{x:24,y:18,width:52,height:44,rx:10}),svg('rect',{x:34,y:6,width:32,height:6,rx:3}),svg('rect',{x:34,y:68,width:32,height:6,rx:3}),svg('rect',{x:10,y:27,width:6,height:26,rx:3}),svg('rect',{x:84,y:27,width:6,height:26,rx:3}));
    const edit=()=>formDialog(`Manage table ${t.table_number}`,[{name:'capacity',label:'Seat capacity',type:'number',numeric:true,min:1,maximum:100,required:true},{name:'is_active',label:'Active for service',type:'checkbox'}],t,data=>changed(`/tables/${t.table_id}`,'PATCH',data,'Table updated.'));
    const availability=()=>formDialog(`Availability · table ${t.table_number}`,[{name:'starts_at',label:'Start',type:'datetime-local',required:true},{name:'ends_at',label:'End',type:'datetime-local',required:true}],{},async data=>{
      const query=new URLSearchParams(data);const result=await request(`/tables/${t.table_id}/availability?${query}`);
      toast(result.available?'No booking conflict for this interval. Availability is advisory.':`Unavailable for this interval (${result.conflicting_reservations.length} conflicting bookings or inactive table).`,!result.available);
    },validateInterval,'Check reservation-window availability. Current occupancy is shown separately on the floor.');
    return el('article',{className:`floor-card ${t.is_active?'':'inactive'}`},el('div',{className:'floor-card-top'},el('h3',{},`Table ${t.table_number}`),status(current)),el('div',{className:'table-illustration'},drawing),el('p',{className:'capacity'},`${t.capacity} seats · ${t.is_active?'Active':'Out of service'}`),el('div',{className:'floor-reservation'},bookings.length?el('details',{},el('summary',{},`${bookings.length} active booking${bookings.length===1?'':'s'}`),bookings.map(r=>el('p',{},`${nameFor(names,r.customer_id)} · ${timeLabel(r.starts_at)}–${r.ends_at.slice(11,16)} · ${r.party_size} guests · ${r.status}`))):'No active reservation commitments'),el('div',{className:'card-actions'},button('Availability',availability,'quiet'),button('Manage',edit,'quiet')));
  });
  return {actions:[navLink('Make a reservation','reservations')],body:el('div',{},notice('Reserved indicates a confirmed or seated booking commitment, including future bookings. Occupied indicates a live order or seated party. Check an interval before booking.'),el('div',{className:'floor-grid'},cards.length?cards:empty('No tables configured')))};
}
function validateInterval(data) { if(data.ends_at<=data.starts_at)throw new Error('End time must be later than start time.'); }

async function bookings() {
  const [rows,customers,tables]=await Promise.all([all('/reservations'),all('/customers'),all('/tables')]);
  const names=lookup(customers,'customer_id'),tNames=lookup(tables,'table_id');
  const specs=[idSpec('customer_id','Customer',customers,'customer_id',customerName),idSpec('table_id','Table',tables,'table_id',t=>`Table ${t.table_number} · ${t.capacity} seats${t.is_active?'':' · inactive'}`),
    {name:'starts_at',label:'Start date & time',type:'datetime-local',required:true},{name:'ends_at',label:'End date & time',type:'datetime-local',required:true},{name:'party_size',label:'Number of guests',type:'number',numeric:true,min:1,maximum:100,required:true},
    {name:'notes',label:'Notes',type:'textarea',nullable:true,max:500,full:true}];
  const validate=data=>{validateInterval(data);const t=tNames.get(data.table_id);if(t&&data.party_size>t.capacity)throw new Error(`This table accommodates at most ${t.capacity} guests.`);};
  const create=()=>formDialog('New reservation',specs,{party_size:2},data=>changed('/reservations','POST',data,'Reservation confirmed.'),validate,'All times use Europe/Istanbul. Conflicts are checked again by the server.');
  const content=el('div');let query='',filter='';
  const draw=()=>{const found=rows.filter(r=>(!filter||r.status===filter)&&(`${nameFor(names,r.customer_id)} ${r.reservation_id} ${r.status}`.toLowerCase().includes(query)));content.replaceChildren(el('section',{className:'panel'},table(['Guest','Table / party','Arrival','Departure','Status','Actions'],found.map(r=>[
    caption(nameFor(names,r.customer_id),`Reservation #${r.reservation_id}`),`Table ${tNames.get(r.table_id)?.table_number??r.table_id} · ${r.party_size} guests`,timeLabel(r.starts_at),timeLabel(r.ends_at),status(r.status),
    r.status==='CONFIRMED'?rowActions(button('Edit',()=>formDialog('Edit reservation',specs,r,data=>changed(`/reservations/${r.reservation_id}`,'PATCH',data,'Reservation updated.'),validate),'quiet'),button('Cancel',()=>confirmDialog('Cancel reservation?','The booking will stop blocking this time window.',()=>changed(`/reservations/${r.reservation_id}/cancel`,'POST',{},'Reservation cancelled.')),'quiet')):el('small',{},r.status==='SEATED'?'Managed through linked order':'History retained')]),'Reservations')));};
  const filterSelect=el('select',{'aria-label':'Reservation status',onchange:event=>{filter=event.target.value;draw();}},el('option',{value:''},'All statuses'),['CONFIRMED','SEATED','COMPLETED','CANCELLED','NO_SHOW'].map(v=>el('option',{value:v},v)));
  draw();return {actions:[button('New reservation',create,'primary','plus')],body:el('div',{},searchBar('Search guest or reservation',value=>{query=value;draw();},filterSelect),content)};
}

async function ordersPage() {
  const [orders,customers,tables,employees,menu,reservations]=await Promise.all([all('/orders'),all('/customers'),all('/tables'),all('/employees'),all('/menu-items'),all('/reservations')]);
  const names=lookup(customers,'customer_id'),tNames=lookup(tables,'table_id');
  const create=()=>{
    const specs=[{name:'order_type',label:'Service type',options:[['DINE_IN','Dine in'],['TAKEAWAY','Takeaway']]},idSpec('table_id','Restaurant table',tables,'table_id',t=>`Table ${t.table_number} · ${t.capacity} seats${t.is_occupied?' · occupied':''}${t.is_active?'':' · inactive'}`,true),
      idSpec('customer_id','Customer',customers,'customer_id',customerName,true),idSpec('employee_id','Handling employee',employees.filter(e=>e.is_active&&['WAITER','MANAGER'].includes(e.role)),'employee_id',e=>`${customerName(e)} · ${e.role}`),
      idSpec('reservation_id','Optional reservation',reservations.filter(r=>r.status==='CONFIRMED'),'reservation_id',r=>`#${r.reservation_id} · ${nameFor(names,r.customer_id)} · Table ${tNames.get(r.table_id)?.table_number??r.table_id}`,true)];
    formDialog('Create an order',specs,{},async data=>{const order=await request('/orders',{method:'POST',body:data});state.order=order.order_id;history.replaceState({},'',`/orders?order=${order.order_id}`);toast('Order created. Add menu items to begin the bill.');await render();},data=>{
      if(data.order_type==='DINE_IN'&&!data.table_id)throw new Error('Choose a table for dine-in service.');
      if(data.order_type==='TAKEAWAY'&&(data.table_id||data.reservation_id))throw new Error('Takeaway orders cannot have a table or reservation.');
    });
  };
  const selected=new URLSearchParams(location.search).get('order');
  if(selected&&orders.some(o=>String(o.order_id)===selected))state.order=Number(selected);
  if(!orders.some(o=>o.order_id===state.order))state.order=orders.find(o=>o.status==='OPEN')?.order_id??orders[0]?.order_id??null;
  const detail=el('div');const list=el('div',{className:'order-list'});let query='',selection=0;
  function drawList(){list.replaceChildren(...orders.filter(o=>`${o.order_id} ${o.status} ${nameFor(names,o.customer_id)}`.toLowerCase().includes(query)).map(o=>el('button',{className:`order-button ${o.order_id===state.order?'selected':''}`,type:'button',onclick:()=>{state.order=o.order_id;history.replaceState({},'',`/orders?order=${o.order_id}`);drawList();loadDetail();}},el('div',{},el('strong',{},`Order #${o.order_id}`),el('small',{},nameFor(names,o.customer_id))),el('div',{},status(o.status),el('small',{},money(o.total_amount))))));if(!list.children.length)list.append(empty('No matching orders'));}
  async function loadDetail(){const token=++selection;detail.replaceChildren(el('div',{className:'loading-state',role:'status'},el('span',{className:'spinner'}),'Loading order…'));if(!state.order){detail.replaceChildren(empty('Create your first order'));return;}
    try{const row=await request(`/orders/${state.order}`);if(token!==selection)return;
      const lineRows=row.items.map(line=>{
        let controls=el('span',{},line.quantity);
        if(row.status==='OPEN'){
          const qty=el('input',{type:'number',min:1,max:999,value:line.quantity,required:true,'aria-label':`Quantity for ${line.item_name}`});
          const save=button('Update',async()=>{if(!qty.reportValidity())return;await act(save,()=>changed(`/orders/${row.order_id}/items/${line.line_number}`,'PATCH',{quantity:Number(qty.value)},'Quantity updated.'));},'small');
          const remove=button('Remove',()=>confirmDialog('Remove order item?',line.item_name,()=>changed(`/orders/${row.order_id}/items/${line.line_number}`,'DELETE',undefined,'Item removed.')),'quiet');
          controls=el('div',{className:'line-editor'},qty,save,remove);
        }
        return [caption(line.item_name,line.notes||`Line ${line.line_number}`),money(line.unit_price),controls,money(line.line_total)];
      });
      const content=el('div',{},el('div',{className:'order-detail-top'},el('h2',{},`Order #${row.order_id}`),status(row.status)),el('div',{className:'detail-meta'},row.order_type,`Guest: ${nameFor(names,row.customer_id)}`,row.table_id?`Table ${tNames.get(row.table_id)?.table_number??row.table_id}`:null,timeLabel(row.ordered_at)),table(['Item','Unit price','Quantity','Line total'],lineRows,'Order lines'),
        el('div',{className:'bill-summary'},el('div',{className:'bill-row'},'Paid',money(row.paid_amount)),el('div',{className:'bill-row'},'Remaining balance',money(row.balance_due)),el('div',{className:'bill-row total'},'Order total',el('span',{'data-testid':'order-total'},money(row.total_amount)))));
      if(row.status==='OPEN'){
        const fields=[field(idSpec('menu_item_id','Menu item',menu.filter(m=>m.is_available),'menu_item_id',m=>`${m.item_name} · ${money(m.current_price)}`)),field({name:'quantity',label:'Quantity',type:'number',numeric:true,min:1,maximum:999,required:true},1)];
        const add=el('button',{type:'submit',className:'button primary'},'Add item');let busy=false;const error=el('div',{className:'form-error',role:'alert'});
        const form=el('form',{className:'inline-form'},fields.map(f=>f.wrapper),add);form.addEventListener('submit',async event=>{event.preventDefault();if(busy||!form.reportValidity())return;busy=true;add.disabled=true;error.textContent='';try{await changed(`/orders/${row.order_id}/items`,'POST',values(fields),'Item added.');}catch(err){error.textContent=err.message;}finally{busy=false;add.disabled=false;}});content.append(form,error);
      }
      const actions=el('div',{className:'bill-actions'});
      if(row.status==='OPEN')actions.append(button('Bill order',()=>confirmDialog('Bill this order?','Billing freezes item edits. Confirm only when the order is complete.',()=>changed(`/orders/${row.order_id}/bill`,'POST',{},'Order billed. Ready for payment.')),'dark'));
      if(['OPEN','BILLED'].includes(row.status)&&cents(row.paid_amount)===0n)actions.append(button('Cancel order',()=>confirmDialog('Cancel this order?','An unpaid order and its linked reservation will be cancelled.',()=>changed(`/orders/${row.order_id}/cancel`,'POST',{},'Order cancelled.')),'danger'));
      if(row.status==='BILLED')actions.append(navLink('Record payment','payments',`?order=${row.order_id}`));
      content.append(actions);detail.replaceChildren(panel('Order detail','Totals come from the database',content));
    }catch(error){if(token===selection)detail.replaceChildren(errorView(error,loadDetail));}}
  drawList();await loadDetail();
  return {actions:[button('Create order',create,'primary','plus')],body:el('div',{className:'split-layout'},panel('Orders','Choose an order to manage',el('div',{},searchBar('Search order or guest',value=>{query=value;drawList();}),list)),detail)};
}
async function act(btn,operation){if(btn.disabled)return;btn.disabled=true;try{await operation();}catch(error){toast(error.message,true);}finally{btn.disabled=false;}}

async function paymentsPage() {
  const [orders,employees,payments]=await Promise.all([all('/orders'),all('/employees'),all('/payments')]);
  const candidates=orders.filter(o=>o.status==='BILLED');const cashiers=employees.filter(e=>e.is_active&&['CASHIER','MANAGER'].includes(e.role));
  const requested=new URLSearchParams(location.search).get('order');if(requested&&candidates.some(o=>String(o.order_id)===requested))state.paymentOrder=Number(requested);
  if(!candidates.some(o=>o.order_id===state.paymentOrder))state.paymentOrder=candidates[0]?.order_id??null;
  const target=el('div');const employeeNames=lookup(employees,'employee_id');let selection=0;
  const selector=el('select',{id:'payment-order','aria-label':'Select billed order',onchange:event=>{state.paymentOrder=event.target.value?Number(event.target.value):null;loadBill();}},el('option',{value:''},'Select a billed order'),candidates.map(o=>el('option',{value:o.order_id},`Order #${o.order_id} · ${money(o.balance_due)} due`)));selector.value=state.paymentOrder??'';
  async function loadBill(){const token=++selection;target.replaceChildren();if(!state.paymentOrder){target.append(empty('No bill selected','Choose a BILLED order. OPEN orders must be billed in the order workspace first.'));return;}
    target.append(el('div',{className:'loading-state',role:'status'},el('span',{className:'spinner'}),'Loading bill…'));
    try{const [row,history]=await Promise.all([request(`/orders/${state.paymentOrder}`),all(`/payments?order_id=${state.paymentOrder}`)]);if(token!==selection)return;
      const specs=[idSpec('employee_id','Recording employee',cashiers,'employee_id',e=>`${customerName(e)} · ${e.role}`),{name:'amount',label:'Amount (TRY)',required:true,inputmode:'decimal'},
        {name:'method',label:'Payment method',options:[['CASH','Cash'],['CARD','Card'],['BANK_TRANSFER','Bank transfer']]},{name:'payment_reference',label:'Unique receipt reference',required:true,max:80,help:'Keep this reference if a connection error requires a retry.'}];
      const fields=specs.map(spec=>field(spec,spec.name==='amount'?row.balance_due:spec.name==='payment_reference'?`POS-${crypto.randomUUID()}`:undefined));
      const submit=el('button',{type:'submit',className:'button primary'},'Record payment');const error=el('div',{className:'form-error',role:'alert'});let busy=false;
      const form=el('form',{},el('div',{className:'form-grid'},fields.map(f=>f.wrapper)),error,el('div',{className:'form-actions'},submit));
      form.addEventListener('submit',async event=>{event.preventDefault();if(busy||!form.reportValidity())return;error.textContent='';try{const data=values(fields);const amount=cents(data.amount);if(amount<=0n||amount>cents(row.balance_due))throw new Error('Amount must be positive and cannot exceed the remaining balance.');busy=true;submit.disabled=true;selector.disabled=true;await changed('/payments','POST',{order_id:row.order_id,...data},'Payment recorded.');}catch(err){error.textContent=err.message;}finally{busy=false;submit.disabled=false;selector.disabled=false;}});
      target.replaceChildren(el('div',{className:'bill-summary'},el('div',{className:'bill-row'},'Order total',money(row.total_amount)),el('div',{className:'bill-row'},'Previously paid',money(row.paid_amount)),el('div',{className:'bill-row total'},'Balance due',el('span',{'data-testid':'payment-balance'},money(row.balance_due)))),notice('Payments are append-only. A fully paid bill closes automatically. Refunds are not supported.'),row.status==='BILLED'?form:notice('This order is no longer billed. Refresh the page to select a current bill.'),el('h3',{style:'margin-top:24px'},'This bill’s receipts'),table(['Reference','Method','Amount'],history.map(p=>[p.payment_reference,p.method,money(p.amount)]),'Selected bill payments'));
    }catch(error){if(token===selection)target.replaceChildren(errorView(error,loadBill));}}
  await loadBill();
  return {actions:[navLink('Order workspace','orders')],body:el('div',{},el('div',{className:'split-layout'},panel('Record a payment','Only billed orders accept payments',el('div',{},el('div',{className:'field'},el('label',{for:'payment-order'},'Billed order'),selector),target)),panel('Payment history','All recorded receipts',table(['Receipt','Order / employee','Method','Amount','Recorded'],payments.map(p=>[p.payment_reference,caption(`#${p.order_id}`,nameFor(employeeNames,p.employee_id,'Employee')),p.method,money(p.amount),timeLabel(p.paid_at)]),'Payment history'))))};
}

async function reportsPage() {
  const filters=[field({name:'start',label:'From date',type:'date',required:true},state.reportStart),field({name:'end',label:'Through date',type:'date',required:true},state.reportEnd)];
  const submit=el('button',{className:'button primary',type:'submit'},'Apply range');
  const error=el('div',{className:'form-error',role:'alert'});
  const filterForm=el('form',{className:'report-filters'},filters.map(f=>f.wrapper),submit);
  filterForm.addEventListener('submit',event=>{event.preventDefault();if(!filterForm.reportValidity())return;const data=values(filters);if(data.end<data.start){error.textContent='Through date must be on or after the start date.';return;}if(data.end==='9999-12-31'){error.textContent='The maximum supported through date is 9999-12-30.';return;}state.reportStart=data.start;state.reportEnd=data.end;render();});
  const query=`start=${state.reportStart}T00:00:00&end=${addDays(state.reportEnd,1)}T00:00:00`;
  const [sales,revenue,top]=await Promise.all([all(`/reports/daily-sales?${query}`),request(`/reports/revenue?${query}`),all(`/reports/top-items?${query}`)]);
  const portions=top.reduce((sum,r)=>sum+Number(r.quantity_sold),0);
  return {actions:[button('Refresh',render,'','refresh')],body:el('div',{},filterForm,error,
    el('div',{className:'stats'},statCard('Closed revenue',money(revenue.total_revenue),'Recognized on bill closing date','wallet'),statCard('Closed orders',revenue.order_count,'Open and cancelled orders excluded','receipt'),statCard('Sales days',sales.length,'Days with at least one closed bill','calendar'),statCard('Portions served',portions,'From items on closed orders','menu')),
    el('div',{className:'dashboard-grid'},panel('Revenue by day',`${state.reportStart} through ${state.reportEnd}`,revenueChart(sales)),panel('Top-selling dishes','Actual quantity and historical price',table(['Product','Portions','Revenue'],top.map(r=>[r.item_name,r.quantity_sold,money(r.item_revenue)]),'Top-selling items')),panel('Daily order statistics','Closing date determines the reporting period',table(['Date','Closed orders','Revenue'],sales.map(r=>[r.sales_date,r.order_count,money(r.sales_amount)]),'Daily report'))))};
}

function errorView(error,retry=render){return el('div',{className:'error-state',role:'alert'},icon('refresh'),el('h3',{},'We couldn’t load this view'),el('p',{},error.message),button('Try again',retry,'primary'));}
async function render() {
  const generation=++state.generation;state.page=getPage();const page=state.page;
  const [title,eyebrow,description]=pages[page]||pages.dashboard;
  document.title=`${title} · Restaurant OS`;document.getElementById('page-title').textContent=title;document.getElementById('page-eyebrow').textContent=eyebrow;document.getElementById('page-description').textContent=description;document.getElementById('breadcrumb-page').textContent=page==='dashboard'?'Overview':title;
  document.querySelectorAll('#navigation a').forEach(a=>{const active=a.dataset.page===page;a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  document.getElementById('page-actions').replaceChildren();const body=document.getElementById('page-body');body.setAttribute('aria-busy','true');body.replaceChildren(el('div',{className:'stats'},Array.from({length:4},()=>el('div',{className:'skeleton','aria-hidden':'true'}))),el('div',{className:'loading-state',role:'status'},el('span',{className:'spinner'}),'Loading restaurant data…'));
  try{const loaders={dashboard:overview,customers:()=>entities('customers'),employees:()=>entities('employees'),menu:()=>entities('menu'),tables:floor,reservations:bookings,orders:ordersPage,payments:paymentsPage,reports:reportsPage};const view=await (loaders[page]||overview)();if(generation!==state.generation)return;body.replaceChildren(view.body);document.getElementById('page-actions').replaceChildren(...view.actions);}
  catch(error){if(generation===state.generation)body.replaceChildren(errorView(error));}
  finally{if(generation===state.generation)body.setAttribute('aria-busy','false');}
}
const mobileMedia=window.matchMedia('(max-width: 700px)');
function syncNavigation(){const open=document.getElementById('sidebar').classList.contains('is-open');document.getElementById('sidebar').inert=mobileMedia.matches&&!open;document.querySelector('.main-shell').inert=mobileMedia.matches&&open;}
function mobileClose(){const wasOpen=document.getElementById('sidebar').classList.contains('is-open');document.getElementById('sidebar').classList.remove('is-open');document.getElementById('mobile-shade').hidden=true;document.getElementById('mobile-toggle').setAttribute('aria-expanded','false');syncNavigation();if(wasOpen)document.getElementById('mobile-toggle').focus();}
document.getElementById('mobile-toggle').addEventListener('click',()=>{const open=document.getElementById('sidebar').classList.toggle('is-open');document.getElementById('mobile-shade').hidden=!open;document.getElementById('mobile-toggle').setAttribute('aria-expanded',String(open));syncNavigation();if(open)document.querySelector('#navigation a.active')?.focus();});
document.getElementById('nav-close').addEventListener('click',mobileClose);
mobileMedia.addEventListener('change',mobileClose);syncNavigation();
document.getElementById('mobile-shade').addEventListener('click',mobileClose);
document.addEventListener('keydown',event=>{if(event.key==='Escape'){mobileClose();}});
document.getElementById('dialog-close').addEventListener('click',closeDialog);
document.getElementById('editor-dialog').addEventListener('cancel',event=>{if(dialogIsBusy())event.preventDefault();});
document.querySelectorAll('[data-icon]').forEach(span=>span.append(icon(span.dataset.icon)));
document.addEventListener('click',event=>{const link=event.target.closest('a');if(!link||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return;const url=new URL(link.href);if(url.origin!==location.origin||!pages[url.pathname.slice(1)])return;event.preventDefault();if(dialogIsBusy())return;closeDialog();history.pushState({},'',url.pathname+url.search);state.order=null;state.paymentOrder=null;mobileClose();render();document.getElementById('content').focus();});
window.addEventListener('popstate',()=>{mobileClose();render();});
async function checkConnection(){const node=document.getElementById('connection-status');try{await request('/health');node.classList.remove('offline');node.replaceChildren(el('span',{className:'service-dot'}),'Connected');}catch{node.classList.add('offline');node.replaceChildren(el('span',{className:'service-dot'}),'Disconnected');}}
checkConnection();setInterval(checkConnection,60000);render();
