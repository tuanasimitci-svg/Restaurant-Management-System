import {el,svg,money,cents,today,addDays,timeLabel,status,request,all,button,empty,panel,table,field,values,revenueChart} from './core.js';

export function dateRange(start, end) {
  const valid = value => !value || (/^\d{4}-\d{2}-\d{2}$/.test(value) && value >= '1000-01-01' && value <= '9999-12-30' && new Date(`${value}T12:00:00Z`).toISOString().slice(0,10) === value);
  if (!valid(start) || !valid(end) || (start && end && start > end)) throw new Error('Geçerli bir tarih aralığı seçin. Başlangıç bitişten sonra olamaz.');
  return {start, end};
}

export function paymentQuery(filters, offset = 0) {
  dateRange(filters.start_date, filters.end_date);
  if (filters.table_number && (!/^\d+$/.test(filters.table_number) || Number(filters.table_number) < 1 || Number(filters.table_number) > 65535)) throw new Error('Masa numarası 1–65535 arasında olmalıdır.');
  const query = new URLSearchParams({limit:'51',offset:String(offset)});
  for (const name of ['table_number','start_date','end_date']) if (filters[name]) query.set(name,filters[name]);
  return query.toString();
}

const colors = ['#087f8c','#d17b32','#7456a6','#b64265','#3275b5','#668533','#8c563f','#4a7a73'];
export function categoryShares(rows) {
  const positive = rows.filter(row => cents(row.revenue) > 0n);
  const total = positive.reduce((sum,row) => sum+cents(row.revenue),0n);
  return positive.map((row,index) => ({...row,color:colors[index%colors.length],fraction:Number(cents(row.revenue))/Number(total),percentage:`${(cents(row.revenue)*10000n+total/2n)/total/100n},${String((cents(row.revenue)*10000n+total/2n)/total%100n).padStart(2,'0')}%`}));
}

export function categoryPie(rows,{formatMoney=money,emptyMessage='Seçilen dönemde tamamlanmış ve tamamen ödenmiş satış bulunamadı.'}={}) {
  const shares=categoryShares(rows);
  if (!shares.length) return el('div',{className:'dashboard-chart-empty',role:'status'},el('strong',{},'Ciro dağılımı yok'),el('p',{},emptyMessage));
  const chart=svg('svg',{viewBox:'0 0 240 240',class:'revenue-pie',role:'img','aria-label':'Kategorilere göre ciro dağılımı. Tutarlar ve yüzdeler yanındaki tabloda.'});
  let angle=-Math.PI/2;
  for (const row of shares) {
    const end=angle+row.fraction*Math.PI*2;
    const shape=shares.length===1?svg('circle',{cx:120,cy:120,r:105,fill:row.color}):svg('path',{d:`M120 120 L${120+105*Math.cos(angle)} ${120+105*Math.sin(angle)} A105 105 0 ${row.fraction>0.5?1:0} 1 ${120+105*Math.cos(end)} ${120+105*Math.sin(end)} Z`,fill:row.color,tabindex:0});
    shape.append(svg('title',{},`${row.category}: ${formatMoney(row.revenue)} (${row.percentage})`));chart.append(shape);angle=end;
  }
  return el('div',{className:'category-revenue'},chart,table(['Kategori','Ciro','Pay'],shares.map(row=>[
    el('span',{className:'category-key'},svg('svg',{width:16,height:16,'aria-hidden':'true'},svg('rect',{width:16,height:16,rx:3,fill:row.color})),row.category),formatMoney(row.revenue),row.percentage
  ]),'Kategori ciro dağılımı'));
}

function rangeForm(specs, initial, onApply, onClear) {
  const fields=specs.map(spec=>field(spec,initial[spec.name]||''));
  const error=el('p',{role:'alert',className:'form-error'});
  const form=el('form',{className:'report-filters'},fields.map(f=>f.wrapper),el('button',{type:'submit',className:'button primary'},'Filtrele'),button('Filtreleri Temizle',onClear),error);
  form.addEventListener('submit',event=>{event.preventDefault();if(!form.reportValidity())return;try{onApply(values(fields));error.textContent='';}catch(e){error.textContent=e.message;}});
  return form;
}
const dates=[{name:'start_date',label:'Başlangıç Tarihi',type:'date'},{name:'end_date',label:'Bitiş Tarihi (dahil)',type:'date'}];
const failure=(error,retry)=>el('div',{role:'alert',className:'error-state'},el('p',{},error.message),button('Yeniden Dene',retry));

export async function createPaymentHistory(state, render) {
  const filters=state.paymentFilters||{},offset=state.paymentOffset||0;
  const apply=data=>{paymentQuery(data);state.paymentFilters=data;state.paymentOffset=0;render();};
  const form=rangeForm([{name:'table_number',label:'Masa Numarası',type:'number',min:1,maximum:65535},...dates],filters,apply,()=>apply({}));
  const result=el('div',{},form);
  try {
    const rows=await request(`/reports/payments?${paymentQuery(filters,offset)}`),visible=rows.slice(0,50);
    result.append(visible.length?table(['Masa','Sipariş','Ödeme Referansı','Yöntem','Tutar','Sipariş Durumu','Alan Çalışan','Hesap','Ödeme Tarihi'],visible.map(p=>[
      p.table_number==null?'Masa bağlantısı yok':`Masa ${p.table_number}`,`#${p.order_id}`,p.payment_reference,
      {CASH:'Nakit',CARD:'Kart',BANK_TRANSFER:'Havale'}[p.method]||p.method,money(p.amount),p.order_status?status(p.order_status):'—',
      [p.first_name,p.last_name].filter(Boolean).join(' ')||'Eski kayıt',p.username||'Eski kayıt · hesap bilgisi yok',timeLabel(p.paid_at)
    ]),'Filtrelenmiş ödeme geçmişi'):empty('Ödeme kaydı yok','Masa veya tarih filtresini değiştirin ya da filtreleri temizleyin.'));
    const prev=button('Önceki',()=>{state.paymentOffset=Math.max(0,offset-50);render();});prev.disabled=offset===0;
    const next=button('Sonraki',()=>{state.paymentOffset=offset+50;render();});next.disabled=rows.length<=50||offset>=1000000;
    result.append(el('nav',{'aria-label':'Ödeme geçmişi sayfaları',className:'report-pagination'},prev,el('span',{'aria-live':'polite'},`Sayfa ${offset/50+1}`),next));
  } catch(e) { result.append(failure(e,render)); }
  return panel('Ödeme Geçmişi','Bitiş günü tamamen dahildir · Türkiye saati (UTC+03). Masa bağlantısı olmayan kayıtlar filtresiz listede korunur.',result);
}

export async function createReportsPage(state, render) {
  const filters=state.salesFilters||{start_date:today(),end_date:today()};
  const apply=data=>{dateRange(data.start_date,data.end_date);state.salesFilters=data;render();};
  const form=rangeForm(dates,filters,apply,()=>apply({}));
  const body=el('div',{},form,el('p',{className:'notice'},'Ciro, kapanış tarihine göre tamamen ödenmiş kapanan siparişlerden hesaplanır. İptal ve açık hesaplar dahil değildir. Kategori adları güncel menüden, tutarlar satış anındaki birim fiyatlardan alınır. Ayrı iade/ödeme durumu bu modelde bulunmuyor.'));
  try {
    dateRange(filters.start_date,filters.end_date);
    const query=new URLSearchParams();
    if(filters.start_date)query.set('start',`${filters.start_date}T00:00:00`);
    if(filters.end_date)query.set('end',`${addDays(filters.end_date,1)}T00:00:00`);
    const [summary,sales,categories,top]=await Promise.all([request(`/reports/revenue?${query}`),all(`/reports/daily-sales?${query}`),request(`/reports/category-revenue?${query}`),all(`/reports/top-items?${query}`)]);
    body.append(el('div',{className:'stats'},[['Toplam Ciro',money(summary.total_revenue)],['Tamamlanan Sipariş',summary.order_count],['Ortalama Sipariş',money(summary.average_order_amount)]].map(([title,value])=>el('div',{className:'stat'},el('div',{className:'stat-label'},title),el('div',{className:'stat-value'},value)))),
      panel('Kategoriye Göre Ciro','Tutarlar ve yüzdeler seçilen tarih aralığına aittir.',categoryPie(categories)),
      panel('Günlük Satış Raporu','Türkiye saati (UTC+03) · kapanış tarihi',revenueChart(sales)),
      panel('Ürün Satışları','Satış anındaki fiyatlarla',table(['Ürün','Adet','Ciro'],top.map(r=>[r.item_name,r.quantity_sold,money(r.item_revenue)]),'Ürün satış raporu')));
  } catch(e) { body.append(failure(e,render)); }
  return {actions:[],body};
}
