import {t as trText,language,locale,translatedMap,translatedLabels,itemName} from './i18n.js';
import {el,money,cents,today,addDays,request,all,button,empty,field,values,segmented,listView,dayMonth,dayShort,weekdayShort} from './core.js';
import {categoryBars} from './admin-overview.js';
import {categoryLabel} from './menu-management.js';

export function dateRange(start, end) {
  const valid = value => !value || (/^\d{4}-\d{2}-\d{2}$/.test(value) && value >= '1000-01-01' && value <= '9999-12-30' && new Date(`${value}T12:00:00Z`).toISOString().slice(0,10) === value);
  if (!valid(start) || !valid(end) || (start && end && start > end)) throw new Error(trText('Choose a valid date range. The start cannot be after the end.'));
  return {start, end};
}

const PERIODS=translatedLabels([{value:'today',label:'Today'},{value:'week',label:'This week'},{value:'month',label:'This month'},{value:'custom',label:'Custom range'}]);
const periodName = value => PERIODS.find(p => p.value === value)?.label;
// Whole calendar periods: a week runs Monday–Sunday, a month from the 1st to its last day.
export function salesPeriod(preset, day = today(), custom = {}) {
  if (preset === 'week') { const offset = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7; return {preset, start: addDays(day, -offset), end: addDays(day, 6 - offset)}; }
  if (preset === 'month') { const next = new Date(`${day.slice(0, 7)}-01T12:00:00Z`); next.setUTCMonth(next.getUTCMonth() + 1); return {preset, start: `${day.slice(0, 7)}-01`, end: addDays(next.toISOString().slice(0, 10), -1)}; }
  if (preset === 'custom' && custom.start && custom.end) return {preset, start: custom.start, end: custom.end};
  if (preset === 'custom') return {preset, start: day, end: day};
  return {preset: 'today', start: day, end: day};
}
export function periodDays(range) {
  return Math.round((Date.parse(`${range.end}T12:00:00Z`) - Date.parse(`${range.start}T12:00:00Z`)) / 86400000) + 1;
}
// "16–22 November", "28 October – 3 November", "19 November"
export function rangeLabel(start, end) {
  if (start === end) return dayMonth(start);
  const [sy, sm] = start.split('-'), [ey, em] = end.split('-');
  if (sy === ey && sm === em) return `${Number(start.slice(8))}–${dayMonth(end)}`;
  if (sy === ey) return `${dayMonth(start)} – ${dayMonth(end)}`;
  return `${dayMonth(start)} ${sy} – ${dayMonth(end)} ${ey}`;
}
// Quantities may arrive as SQL DECIMAL strings ("46.00"); show them as whole numbers ("46").
export function quantityLabel(value) {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n).toLocaleString(locale()) : String(value);
}
export const wholeMoney = value => money((Math.round((Number(value) || 0) * 100) / 100).toFixed(2), {whole: true});
export function bestDay(rows) {
  return rows.filter(r => cents(r.sales_amount) > 0n).reduce((best, r) => !best || cents(r.sales_amount) > cents(best.sales_amount) ? r : best, null);
}
// Vertical bars per day: value on top, "Mon 16" below; today in bold; days after today dashed and empty.
export function dailyColumns(rows, range, currentDay = today()) {
  const map = new Map(rows.map(r => [String(r.sales_date).slice(0, 10), r]));
  const length = periodDays(range);
  const series = length <= 62 ? Array.from({length}, (_, i) => addDays(range.start, i)) : [...map.keys()].sort();
  const max = series.reduce((m, d) => { const c = cents(map.get(d)?.sales_amount ?? '0'); return c > m ? c : m; }, 1n);
  const label = d => `${weekdayShort(d)} ${Number(d.slice(8))}`;
  const spoken = series.filter(d => d <= currentDay).map(d => `${label(d)}: ${money(map.get(d)?.sales_amount ?? '0')}`).join(', ');
  const chart = el('div', {className: 'day-chart', role: 'img', 'aria-label': trText("Daily revenue. {0}.", [spoken || trText('No days yet')]), style: `--days:${series.length}`},
    series.map(d => {
      const future = d > currentDay, amount = map.get(d)?.sales_amount ?? '0';
      const height = future ? 0 : Number(cents(amount) * 10000n / max) / 100;
      return el('div', {className: `dcol${future ? ' is-future' : ''}${d === currentDay ? ' is-today' : ''}`, 'aria-hidden': 'true'},
        el('span', {className: 'dv num'}, future ? '' : wholeMoney(amount)),
        el('span', {className: 'dtrack'}, future ? null : el('span', {className: 'dfill', style: `height:${height}%`})),
        el('span', {className: 'dl'}, label(d), d === currentDay ? trText(' · today') : ''));
    }));
  return el('div', {className: 'day-chart-wrap'}, chart);
}
// Category for each top-item row: by menu item id, otherwise by item name when that name belongs to
// exactly one category on the menu. Rows that cannot be matched reliably get null.
export function topItemCategories(top, menu) {
  const byId = new Map(menu.map(m => [m.menu_item_id, m.category]));
  const key = value => String(value ?? '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('en-US');
  const byName = new Map();
  for (const m of menu) { const k = key(m.item_name), c = String(m.category ?? '').trim(); if (!k || !c) continue; byName.set(k, byName.has(k) && byName.get(k) !== c ? null : c); }
  return top.map(r => (r.menu_item_id != null && byId.has(r.menu_item_id) ? byId.get(r.menu_item_id) : byName.get(key(r.item_name))) || null);
}
const failure = (error, retry) => el('div', {role: 'alert', className: 'error-state'}, el('p', {}, error.message), button(trText('Try again'), retry));
const sectionHead = title => el('div', {className: 'section-head'}, el('h2', {}, title));

export async function createReportsPage(state, render) {
  const currentDay = today();
  const preset = periodName(state.salesPeriod) ? state.salesPeriod : 'week';
  const range = salesPeriod(preset, currentDay, state.salesCustom || {});
  const periodSeg = segmented(trText('Period'), PERIODS.map(({value, label}) => ({value, label})), preset, value => {
    if (value === 'custom' && !state.salesCustom) state.salesCustom = {start: range.start, end: range.end};
    state.salesPeriod = value; render();
  });
  // "Custom range" shows the existing start/end fields; a change applies as soon as both are valid.
  let custom = null;
  if (preset === 'custom') {
    const dates = [field({name: 'start_date', label: trText('Start'), type: 'date', required: true}, range.start), field({name: 'end_date', label: trText('End'), type: 'date', required: true}, range.end)];
    const error = el('p', {role: 'alert', className: 'form-error'});
    const apply = () => { try { const d = values(dates); if (!d.start_date || !d.end_date) return; dateRange(d.start_date, d.end_date); error.textContent = ''; state.salesCustom = {start: d.start_date, end: d.end_date}; render(); } catch (e) { error.textContent = e.message; } };
    dates.forEach(f => f.input.addEventListener('change', apply));
    custom = el('div', {className: 'dashboard-dates'}, dates.map(f => f.wrapper), error);
  }
  const meta = `${periodName(preset)} · ${rangeLabel(range.start, range.end)}`;
  const body = el('div', {className: 'reports'}, el('div', {className: 'order-tabs'}, periodSeg), custom);
  try {
    dateRange(range.start, range.end);
    const query = new URLSearchParams({start: `${range.start}T00:00:00`, end: `${addDays(range.end, 1)}T00:00:00`});
    const [summary, sales, categories, top, menu, orders] = await Promise.all([
      request(`/reports/revenue?${query}`), all(`/reports/daily-sales?${query}`), request(`/reports/category-revenue?${query}`),
      request(`/reports/top-items?${query}&limit=10`), all('/menu-items').catch(() => []), all('/orders').catch(() => null)]);
    const multiDay = periodDays(range) > 1;
    const cancelled = orders ? orders.filter(o => o.status === 'CANCELLED' && String(o.ordered_at).slice(0, 10) >= range.start && String(o.ordered_at).slice(0, 10) <= range.end).length : null;
    const best = multiDay ? bestDay(sales) : null;
    const kpi = (label, value, sub) => el('div', {}, el('p', {className: 'kpi-label'}, label), el('div', {className: 'kpi-value num'}, value), sub ? el('div', {className: 'kpi-sub'}, sub) : null);
    body.append(el('div', {className: 'kpis'},
      kpi(trText('Revenue'), money(summary.total_revenue), trText('closed orders')),
      kpi(trText('Completed orders'), String(summary.order_count), cancelled === null ? null : trText("{0} cancelled", [cancelled])),
      kpi(trText('Average bill'), money(summary.average_order_amount)),
      multiDay ? kpi(trText('Best day'), best ? weekdayShort(best.sales_date) : '—', best ? money(best.sales_amount) : null) : null));
    if (multiDay) body.append(el('section', {className: 'report-section'}, sectionHead(trText('Daily revenue')), dailyColumns(sales, range, currentDay)));
    const categoryOf = topItemCategories(top, menu), withCategory = top.some((_, i) => categoryOf[i]);
    const topList = listView(trText('Top items'), [['#', 'num'], trText('Item'), ...(withCategory ? [trText('Category')] : []), [trText('Sold'), 'num ra'], [trText('Revenue'), 'ra']], top.map((r, i) => ({
      cells: [[String(i + 1), 'num muted'], [itemName(r)], ...(withCategory ? [[categoryOf[i] ? categoryLabel(categoryOf[i]) : '—', 'muted']] : []), [quantityLabel(r.quantity_sold), 'num ra'], [money(r.item_revenue), 'num ra']],
      mobile: {title: `${i + 1}. ${itemName(r)}`, aside: el('span', {className: 'num'}, money(r.item_revenue)), meta: [categoryOf[i] && categoryLabel(categoryOf[i]), trText("{0} sold", [quantityLabel(r.quantity_sold)])].filter(Boolean).join(' · ')}})),
      empty(trText('No sales in this period')));
    body.append(el('div', {className: 'overview-columns'},
      el('section', {}, sectionHead(trText('Revenue by category')), categoryBars(categories)),
      el('section', {}, sectionHead(trText('Top items')), topList.node)));
  } catch (e) { body.append(failure(e, render)); }
  return {meta, actions: [], body};
}
