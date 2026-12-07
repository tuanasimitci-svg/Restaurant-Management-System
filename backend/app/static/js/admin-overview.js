import {t as trText,language,translatedMap,translatedLabels,itemName} from './i18n.js';
import {el,svg,money,cents,today,addDays,request,all,empty,field,values,segmented,nowStamp,clock,dayMonth,percentLabel,sumAmounts,timeLabel} from './core.js';
import {dateRange,quantityLabel} from './admin-reporting.js';
import {categoryLabel} from './menu-management.js';

// One money format across the app ($1,787.50); kept as an alias for existing callers.
export const dashboardMoney=money;
export const dateLabel=value=>String(value).slice(0,10).split('-').reverse().join('.');
const decimal=value=>`${value/100n}.${String(value%100n).padStart(2,'0')}`;
export function presetRange(preset,day=today()) {
  // Bu hafta: Monday of the current Istanbul week through today.
  if(preset==='week'){const weekday=(new Date(`${day}T12:00:00Z`).getUTCDay()+6)%7;return {preset,start:addDays(day,-weekday),end:day};}
  if(preset==='month')return {preset,start:`${day.slice(0,7)}-01`,end:day};
  return {preset:'today',start:day,end:day};
}
// The menu has seven categories; all of them get their own bar. Only an unusually long list is folded into Other.
export function groupedCategories(rows,maxSlices=8) {
  const sorted=rows.filter(r=>cents(r.revenue)>0n).map(r=>({...r})).sort((a,b)=>cents(a.revenue)>cents(b.revenue)?-1:cents(a.revenue)<cents(b.revenue)?1:a.category.localeCompare(b.category,'en'));
  if(sorted.length<=maxSlices)return sorted;
  const total=sorted.reduce((sum,r)=>sum+cents(r.revenue),0n);
  const primary=[],other=[];
  for(const row of sorted)(primary.length<maxSlices-1&&cents(row.revenue)*100n>=total*3n?primary:other).push(row);
  const existing=primary.findIndex(r=>r.category===trText('Other'));
  if(existing>=0)other.push(...primary.splice(existing,1));
  if(other.length)primary.push({category:trText('Other'),revenue:decimal(other.reduce((sum,r)=>sum+cents(r.revenue),0n))});
  return primary;
}
export function validateSnapshot(data) {
  const total=cents(data.summary.total_revenue);
  if(data.categories.reduce((n,r)=>n+cents(r.revenue),0n)!==total || data.daily.reduce((n,r)=>n+cents(r.sales_amount),0n)!==total)throw new Error(trText('Category revenue does not match the total. Check the data; the chart is not shown.'));
}
const PERIODS=translatedLabels([{value:'today',label:'Today'},{value:'week',label:'This week'},{value:'month',label:'This month'},{value:'custom',label:'Custom range'}]);
const SUMMARY_TITLES=translatedMap({today:'Today\'s summary',week:'This week\'s summary',month:'This month\'s summary',custom:'Selected period summary'});
const METHODS=translatedMap({CASH:'Cash',CARD:'Card',BANK_TRANSFER:'Bank transfer'});
const loading=()=>el('div',{className:'dashboard-loading',role:'status'},trText('Loading…'));
const failure=(error,retry)=>el('div',{className:'dashboard-error',role:'alert'},el('strong',{},trText('Could not load data')),el('p',{},error.message),el('button',{type:'button',className:'button secondary',onclick:retry},trText('Try again')));
function slot(){const body=el('div',{'aria-busy':'true'},loading());return body;}
function fill(node,...children){node.replaceChildren(...children.filter(Boolean));node.setAttribute('aria-busy','false');}
const cell=(key,value,sub)=>el('div',{className:'now-cell'},el('p',{className:'kpi-label'},key),value,sub?el('div',{className:'kpi-sub'},sub):null);
const sectionHead=(title,link)=>el('div',{className:'section-head'},el('h2',{},title),link);
const days=range=>Math.round((Date.parse(`${range.end}T00:00:00Z`)-Date.parse(`${range.start}T00:00:00Z`))/86400000)+1;

// Horizontal bars, one colour: category, bar, amount, share.
export function categoryBars(rows) {
  const shares=groupedCategories(rows);
  if(!shares.length)return el('div',{className:'dashboard-chart-empty',role:'status'},trText('No completed sales in this period'));
  const total=shares.reduce((sum,r)=>sum+cents(r.revenue),0n),max=shares.reduce((m,r)=>cents(r.revenue)>m?cents(r.revenue):m,0n);
  return el('div',{className:'bar-list',role:'list','aria-label':trText('Revenue by category')},shares.map(r=>el('div',{className:'bar-row',role:'listitem'},
    el('span',{className:'bar-name'},categoryLabel(r.category)),
    el('span',{className:'bar-track','aria-hidden':'true'},el('span',{className:'bar-fill',style:`width:${Number(cents(r.revenue)*10000n/max)/100}%`})),
    el('span',{className:'num bar-amount'},money(r.revenue)),el('span',{className:'num bar-share'},percentLabel(Number(cents(r.revenue))/Number(total))))));
}
function topSellers(rows){
  if(!rows.length)return empty(trText('No sales'),trText('No completed sales in this period'));
  return el('ol',{className:'rank-list'},rows.slice(0,5).map((r,i)=>el('li',{},el('span',{className:'num rank-no'},i+1),el('span',{},itemName(r)),el('span',{className:'num muted ra'},trText("{0} sold", [quantityLabel(r.quantity_sold)])),el('span',{className:'num ra'},money(r.item_revenue)))));
}
function dailyChart(rows,range) {
  const map=new Map(rows.map(r=>[r.sales_date,r]));
  const series=days(range)<=366?Array.from({length:days(range)},(_,i)=>{const d=addDays(range.start,i);return map.get(d)||{sales_date:d,sales_amount:'0.00',order_count:0};}):rows;
  const max=Math.max(...series.map(r=>Number(r.sales_amount)),1),step=560/series.length;
  const chart=svg('svg',{class:'chart dashboard-daily-chart',viewBox:'0 0 600 200',role:'img','aria-label':trText('Daily revenue')});
  chart.append(svg('line',{class:'chart-axis',x1:20,x2:580,y1:170,y2:170}));
  series.forEach((r,i)=>{const h=Number(r.sales_amount)/max*150;chart.append(svg('rect',{class:'chart-bar',x:20+i*step+step*.15,y:170-h,width:Math.max(step*.7,.2),height:h,rx:2},svg('title',{},`${dayMonth(r.sales_date)} · ${money(r.sales_amount)}`)));if(i%Math.ceil(series.length/7)===0)chart.append(svg('text',{class:'chart-label',x:20+i*step+step/2,y:190,'text-anchor':'middle'},dayMonth(r.sales_date)));});
  const data=el('table',{className:'visually-hidden'},el('caption',{},trText('Daily revenue')),el('tbody',{},series.map(r=>el('tr',{},el('th',{scope:'row'},dayMonth(r.sales_date)),el('td',{},money(r.sales_amount))))));
  return el('div',{},chart,data);
}

export async function createDashboard(state,render) {
  const currentDay=today(),now=nowStamp();
  const range={...(state.dashboardRange||presetRange('today',currentDay))};
  const periodSeg=segmented(trText('Period'),PERIODS.map(({value,label})=>({value,label})),range.preset,value=>{
    if(value==='custom'){state.dashboardRange={...range,preset:'custom'};render();return;}
    state.dashboardRange=presetRange(value,currentDay);render();});
  // "Custom range": the existing start/end fields, applied as soon as both are valid.
  const dates=[field({name:'dashboard_start',label:trText('Start'),type:'date',required:true},range.start),field({name:'dashboard_end',label:trText('End'),type:'date',required:true},range.end)];
  const dateError=el('p',{role:'alert',className:'form-error'});
  const applyDates=()=>{try{const d=values(dates);if(!d.dashboard_start||!d.dashboard_end)return;dateRange(d.dashboard_start,d.dashboard_end);dateError.textContent='';state.dashboardRange={preset:'custom',start:d.dashboard_start,end:d.dashboard_end};render();}catch(e){dateError.textContent=e.message;}};
  dates.forEach(f=>f.input.addEventListener('change',applyDates));
  const custom=range.preset==='custom'?el('div',{className:'dashboard-dates'},dates.map(f=>f.wrapper),dateError):null;

  const nowStrip=el('div',{className:'now-strip',role:'group','aria-label':trText('Now')},slot());
  const kpis=el('div',{className:'kpis'},slot());
  const categories=slot(),sellers=slot(),payments=slot();
  const multiDay=days(range)>1,daily=multiDay?slot():null;
  const body=el('div',{className:'overview'},custom,nowStrip,
    el('h2',{className:'summary-title'},SUMMARY_TITLES[range.preset]||SUMMARY_TITLES.custom),kpis,
    el('div',{className:'overview-columns'},
      el('section',{},sectionHead(trText('Revenue by category')),categories),
      el('section',{},sectionHead(trText('Top sellers'),el('a',{href:'/reports'},trText('Sales report'))),sellers)),
    daily?el('section',{className:'overview-daily'},sectionHead(trText('Daily revenue')),daily):null,
    el('section',{className:'overview-payments'},sectionHead(trText('Recent payments'),el('a',{href:'/payments'},trText('All payments'))),payments));

  const live=Promise.all([all('/tables'),all('/orders'),all(`/reservations?date=${currentDay}`),all('/customers')]);
  const query=new URLSearchParams({start:`${range.start}T00:00:00`,end:`${addDays(range.end,1)}T00:00:00`});
  const snapshot=request(`/reports/dashboard?${query}`).then(data=>{
    const s=data.summary;
    for(const key of ['total_revenue','collected_amount','average_order_amount'])cents(s[key]);
    if(!/^\d+$/.test(String(s.order_count))||!['categories','daily','top_items'].every(key=>Array.isArray(data[key])))throw new Error(trText('The server returned incomplete report data.'));
    return data;
  });

  // "Now" strip: always the present moment, independent of the selected period.
  const nowPart=live.then(([tables,orders,reservations,customers])=>{
    const open=orders.filter(o=>o.status==='OPEN'),billed=orders.filter(o=>o.status==='BILLED');
    const tableNo=new Map(tables.map(t=>[t.table_id,t.table_number])),customer=new Map(customers.map(c=>[c.customer_id,c]));
    const next=reservations.filter(r=>r.status==='CONFIRMED'&&r.starts_at>=now).sort((a,b)=>a.starts_at.localeCompare(b.starts_at))[0];
    const billedNames=billed.map(o=>o.table_number==null?'takeaway':trText("Table {0}", [o.table_number]));
    const nextGuest=next?[customer.get(next.customer_id)?.last_name,trText("{0} guests", [next.party_size])].filter(Boolean).join(', '):null;
    fill(nowStrip,
      cell(trText('Occupied tables'),el('div',{className:'kpi-value'},String(tables.filter(t=>t.is_occupied).length),el('span',{className:'kpi-of'},` / ${tables.length}`)),el('a',{href:'/tables'},trText('Go to tables'))),
      cell(trText('Open orders'),el('div',{className:'kpi-value'},String(open.length)),el('span',{className:'num'},trText("{0} in the kitchen / at tables", [money(sumAmounts(open.map(o=>o.total_amount)))]))),
      cell(trText('Awaiting payment'),el('div',{className:'kpi-value is-due'},money(sumAmounts(billed.map(o=>o.balance_due)))),[`${billed.length} ${language()==='tr'?'hesap':billed.length===1?'bill':'bills'}`,billedNames.join(', ')].filter(Boolean).join(' · ')),
      cell(trText('Next reservation'),el('div',{className:'kpi-value'},next?clock(next.starts_at):'—'),next?[trText("Table {0}", [tableNo.get(next.table_id)??next.table_id]),nextGuest].filter(Boolean).join(' · '):null));
    return orders;
  }).catch(e=>{fill(nowStrip,failure(e,render));return null;});

  const periodPart=Promise.all([snapshot,nowPart]).then(([data,orders])=>{
    const s=data.summary;
    const cancelled=orders?orders.filter(o=>o.status==='CANCELLED'&&String(o.ordered_at).slice(0,10)>=range.start&&String(o.ordered_at).slice(0,10)<=range.end).length:0;
    const kpi=(label,value,sub)=>el('div',{},el('p',{className:'kpi-label'},label),el('div',{className:'kpi-value'},value),sub?el('div',{className:'kpi-sub'},sub):null);
    fill(kpis,kpi(trText('Revenue'),money(s.total_revenue),trText('closed orders')),kpi(trText('Collected'),money(s.collected_amount),trText('including partial payments')),
      kpi(trText('Closed orders'),String(s.order_count),cancelled?trText("{0} cancelled", [cancelled]):null),kpi(trText('Average bill'),money(s.average_order_amount)));
    try{validateSnapshot(data);fill(categories,categoryBars(data.categories));if(daily)fill(daily,dailyChart(data.daily,range));}
    catch(e){fill(categories,failure(e,render));if(daily)fill(daily,failure(e,render));}
    fill(sellers,topSellers(data.top_items));
  }).catch(e=>{for(const node of [kpis,categories,sellers,daily].filter(Boolean))fill(node,failure(e,render));});

  // Son ödemeler: payment history for the period; partial payments are marked from order totals.
  const paymentsPart=Promise.all([request(`/reports/payments?${new URLSearchParams({limit:'6',offset:'0',start_date:range.start,end_date:range.end})}`),nowPart]).then(([rows,orders])=>{
    if(!rows.length){fill(payments,empty(trText('No payments'),trText('No payments in the selected period.')));return;}
    const totals=new Map((orders||[]).map(o=>[o.order_id,o.total_amount]));
    const when=value=>multiDay?timeLabel(value):clock(value);
    fill(payments,el('div',{className:'table-wrap'},el('table',{className:'overview-table'},
      el('thead',{},el('tr',{},[trText('Time'),trText('Bill'),trText('Method'),trText('Note')].map(h=>el('th',{scope:'col'},h)),el('th',{scope:'col',className:'ra'},trText('Amount')))),
      el('tbody',{},rows.slice(0,6).map(p=>el('tr',{},el('td',{className:'num'},when(p.paid_at)),el('td',{},p.table_number==null?trText("Takeaway #{0}", [p.order_id]):trText("Table {0}", [p.table_number])),
        el('td',{},METHODS[p.method]||p.method),el('td',{className:'muted'},totals.has(p.order_id)&&cents(p.amount)<cents(totals.get(p.order_id))?trText('Partial'):''),el('td',{className:'num ra'},money(p.amount))))))));
  }).catch(e=>fill(payments,failure(e,render)));

  return {actions:[periodSeg],body,settled:Promise.all([nowPart,periodPart,paymentsPart])};
}
