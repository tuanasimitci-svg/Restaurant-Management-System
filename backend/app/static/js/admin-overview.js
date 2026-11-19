import {el,svg,money,cents,today,addDays,timeLabel,request,all,button,empty,panel,table,field,values} from './core.js';
import {dateRange,categoryPie} from './admin-reporting.js';

export const dashboardMoney=value=>`${money(value).replace('₺ ','')} ₺`;
export const dateLabel=value=>String(value).slice(0,10).split('-').reverse().join('.');
const decimal=value=>`${value/100n}.${String(value%100n).padStart(2,'0')}`;
export function presetRange(preset,day=today()) {
  if(preset==='week')return {preset,start:addDays(day,-6),end:day};
  if(preset==='month')return {preset,start:`${day.slice(0,7)}-01`,end:day};
  return {preset:'today',start:day,end:day};
}
export function groupedCategories(rows,maxSlices=6) {
  const sorted=rows.filter(r=>cents(r.revenue)>0n).map(r=>({...r})).sort((a,b)=>cents(a.revenue)>cents(b.revenue)?-1:cents(a.revenue)<cents(b.revenue)?1:a.category.localeCompare(b.category,'tr'));
  if(sorted.length<=maxSlices)return sorted;
  const total=sorted.reduce((sum,r)=>sum+cents(r.revenue),0n);
  const primary=[],other=[];
  for(const row of sorted)(primary.length<maxSlices-1&&cents(row.revenue)*100n>=total*3n?primary:other).push(row);
  const existing=primary.findIndex(r=>r.category==='Diğer');
  if(existing>=0)other.push(...primary.splice(existing,1));
  if(other.length)primary.push({category:'Diğer',revenue:decimal(other.reduce((sum,r)=>sum+cents(r.revenue),0n))});
  return primary;
}
export function validateSnapshot(data) {
  const total=cents(data.summary.total_revenue);
  if(data.categories.reduce((n,r)=>n+cents(r.revenue),0n)!==total || data.daily.reduce((n,r)=>n+cents(r.sales_amount),0n)!==total)throw new Error('Ciro dağılımı ile toplam uyuşmuyor. Veriler incelenmeli; grafik gösterilmedi.');
}
function dailyChart(rows,range) {
  if(!rows.length)return el('div',{className:'dashboard-chart-empty',role:'status'},'Bu tarih aralığında tamamlanmış satış yok');
  const map=new Map(rows.map(r=>[r.sales_date,r]));
  const days=Math.round((Date.parse(`${range.end}T00:00:00Z`)-Date.parse(`${range.start}T00:00:00Z`))/86400000)+1;
  const series=days<=366?Array.from({length:days},(_,i)=>{const day=addDays(range.start,i);return map.get(day)||{sales_date:day,sales_amount:'0.00',order_count:0};}):rows;
  const max=Math.max(...series.map(r=>Number(r.sales_amount)),1),step=540/series.length;
  const chart=svg('svg',{class:'chart dashboard-daily-chart',viewBox:'0 0 600 230',role:'img','aria-label':'Günlük ciro değişimi. Ayrıntılar veri tablosunda.'});
  [40,90,140,190].forEach(y=>chart.append(svg('line',{class:'chart-grid',x1:40,x2:580,y1:y,y2:y})));
  series.forEach((r,i)=>{const h=Number(r.sales_amount)/max*150;chart.append(svg('rect',{class:'chart-bar',x:40+i*step+step*.15,y:190-h,width:Math.max(step*.7,.2),height:h,rx:2,tabindex:0},svg('title',{},`${dateLabel(r.sales_date)} · ${dashboardMoney(r.sales_amount)} · ${r.order_count} sipariş`)));if(i%Math.ceil(series.length/7)===0)chart.append(svg('text',{class:'chart-label',x:40+i*step+step/2,y:215,'text-anchor':'middle'},dateLabel(r.sales_date).slice(0,5)));});
  return el('div',{},chart,el('details',{},el('summary',{},'Günlük verileri göster'),table(['Tarih','Sipariş','Ciro'],series.map(r=>[dateLabel(r.sales_date),r.order_count,dashboardMoney(r.sales_amount)]))));
}
const loading=()=>el('div',{className:'dashboard-loading',role:'status'},'Yükleniyor…');
const failure=(error,retry)=>el('div',{className:'dashboard-error',role:'alert'},el('strong',{},'Veriler alınamadı'),el('p',{},error.message),button('Yeniden Dene',retry));
function slot(title,description,action=null){const body=el('div',{'aria-busy':'true'},loading());return {body,node:panel(title,description,body,action)};}
function fill(slot,node){slot.body.replaceChildren(node);slot.body.setAttribute('aria-busy','false');}

export async function createDashboard(state,render) {
  const currentDay=today();
  const range={...(state.dashboardRange||presetRange('today',currentDay))};
  const preset=field({name:'dashboard_preset',label:'Dönem',options:[['today','Bugün'],['week','Son 7 Gün'],['month','Bu Ay'],['custom','Özel Tarih Aralığı']]},range.preset);
  const dates=[field({name:'dashboard_start',label:'Başlangıç',type:'date',required:true},range.start),field({name:'dashboard_end',label:'Bitiş (dahil)',type:'date',required:true},range.end)];
  const error=el('p',{role:'alert',className:'form-error'});
  preset.input.addEventListener('change',()=>{if(preset.input.value==='custom')return;state.dashboardRange=presetRange(preset.input.value);render();});
  dates.forEach(f=>f.input.addEventListener('change',()=>{preset.input.value='custom';}));
  const form=el('form',{className:'dashboard-filters'},preset.wrapper,dates.map(f=>f.wrapper),el('button',{type:'submit',className:'button primary'},'Uygula'),error);
  form.addEventListener('submit',event=>{event.preventDefault();if(!form.reportValidity())return;try{const d=values(dates);dateRange(d.dashboard_start,d.dashboard_end);state.dashboardRange={preset:preset.input.value,start:d.dashboard_start,end:d.dashboard_end};render();}catch(e){error.textContent=e.message;}});
  const metricNames=['Seçilen Dönemin Cirosu','Tahsil Edilen Ödeme','Tamamlanan Sipariş','Ortalama Sipariş'];
  const metrics=metricNames.map(title=>{const body=el('div',{'aria-busy':'true'},loading());return {body,node:el('div',{className:'stat'},el('div',{className:'stat-label'},title),body)};});
  const pie=slot('Kategoriye Göre Ciro','Dolu pasta grafiği · kategori, tutar ve yüzde');
  const daily=slot('Günlük Ciro Değişimi','Kapanış tarihine göre · Türkiye saati (UTC+03)');
  const top=slot('En Çok Satılan 5 Ürün','Satış anındaki fiyatlarla');
  const recent=slot('Son Ödemeler','Seçilen dönem · ödeme tarihine göre',el('a',{href:'/payments',className:'button secondary'},'Tüm ödemeler'));
  const live=slot('Şu An ve Bugün','Bu bilgiler seçilen geçmiş dönemden bağımsızdır.');
  const body=el('div',{className:'admin-overview'},el('div',{className:'dashboard-intro'},el('h2',{},'Yönetici Paneli'),el('p',{},`${dateLabel(range.start)} – ${dateLabel(range.end)} · Türkiye saati`)),form,
    el('div',{className:'stats dashboard-metrics'},metrics.map(s=>s.node)),
    el('div',{className:'dashboard-visuals'},pie.node,daily.node),
    el('p',{className:'dashboard-accounting-note'},'Ciro: tamamen ödenmiş, kapanmış siparişler. Tahsilat: ödeme tarihinde alınan tutarlar; kısmi ödemeler dahildir. İptal/açık siparişler ciroya dahil değildir.'),
    el('div',{className:'dashboard-tables'},top.node,recent.node),live.node);
  const query=new URLSearchParams({start:`${range.start}T00:00:00`,end:`${addDays(range.end,1)}T00:00:00`});
  const periodSlots=[...metrics,pie,daily,top,recent];
  const period=request(`/reports/dashboard?${query}`).then(data=>{
    const s=data.summary;
    for(const key of ['total_revenue','collected_amount','average_order_amount'])cents(s[key]);
    if(!/^\d+$/.test(String(s.order_count))||!['categories','daily','top_items','recent_payments'].every(key=>Array.isArray(data[key])))throw new Error('Sunucudan eksik rapor verisi geldi.');
    const metricValues=[dashboardMoney(s.total_revenue),dashboardMoney(s.collected_amount),s.order_count,dashboardMoney(s.average_order_amount)];
    metrics.forEach((slot,i)=>fill(slot,el('div',{className:'stat-value'},metricValues[i])));
    try{validateSnapshot(data);fill(pie,categoryPie(groupedCategories(data.categories),{formatMoney:dashboardMoney,emptyMessage:'Bu tarih aralığında tamamlanmış satış yok'}));fill(daily,dailyChart(data.daily,range));}
    catch(e){fill(pie,failure(e,render));fill(daily,failure(e,render));}
    fill(top,data.top_items.length?table(['Ürün','Adet','Satış Tutarı'],data.top_items.map(r=>[r.item_name,r.quantity_sold,dashboardMoney(r.item_revenue)]),'En çok satılan beş ürün'):empty('Satış kaydı yok','Bu tarih aralığında tamamlanmış satış yok'));
    fill(recent,data.recent_payments.length?table(['Masa','Tutar','Yöntem','Tarih / Saat'],data.recent_payments.map(r=>[r.table_number==null?'Masa yok':`Masa ${r.table_number}`,dashboardMoney(r.amount),{CASH:'Nakit',CARD:'Kart',BANK_TRANSFER:'Havale'}[r.method]||r.method,`${dateLabel(r.paid_at)} ${timeLabel(r.paid_at).slice(11)}`])):empty('Ödeme kaydı yok','Seçilen dönemde tahsilat bulunmuyor.'));
  }).catch(e=>periodSlots.forEach(s=>fill(s,failure(e,render))));
  const current=Promise.all([all('/tables'),all(`/reservations?date=${currentDay}`)]).then(([tables,reservations])=>fill(live,el('div',{className:'dashboard-live'},el('span',{},`Şu an aktif masa: ${tables.filter(t=>t.is_active).length}`),el('span',{},`Bugünkü rezervasyon: ${reservations.filter(r=>!['CANCELLED','NO_SHOW'].includes(r.status)).length}`)))).catch(e=>fill(live,failure(e,render)));
  // Return immediately: every section has a visible loading state. Detached
  // containers from an older SPA render cannot overwrite the current view.
  return {actions:[],body,settled:Promise.all([period,current])};
}
