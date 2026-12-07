import {t as trText,language,locale} from './i18n.js';
export function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (value === null || value === undefined) continue;
    if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (key === 'className') node.className = value;
    else if (['value', 'checked', 'disabled', 'hidden', 'required'].includes(key)) node[key] = value;
    else node.setAttribute(key, String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child !== null && child !== undefined) node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

// One icon set: Lucide (https://lucide.dev, ISC licence), 24px grid, drawn with
// the stroke width and size defined for svg.icon in dashboard.css.
// Lucide rect/circle primitives are expressed as path data so icon() only draws <path>.
const R = (x, y, w, h, r = 0) => r ? `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 -${r} ${r}h-${w - 2 * r}a${r} ${r} 0 0 1 -${r} -${r}v-${h - 2 * r}a${r} ${r} 0 0 1 ${r} -${r}z` : `M${x} ${y}h${w}v${h}h-${w}z`;
const C = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 -${2 * r} 0`;
export const ICON_PATHS = {
  menu: ['M4 6h16', 'M4 12h16', 'M4 18h16'],
  x: ['M18 6 6 18', 'm6 6 12 12'],
  minus: ['M5 12h14'],
  plus: ['M5 12h14', 'M12 5v14'],
  image: [R(3, 3, 18, 18, 2), C(9, 9, 2), 'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21'],
  receipt: ['M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z', 'M16 8h-6', 'M16 12H8'],
  grid: [R(3, 3, 7, 7, 1), R(14, 3, 7, 7, 1), R(14, 14, 7, 7, 1), R(3, 14, 7, 7, 1)],
  calendar: [R(3, 4, 18, 18, 2), 'M16 2v4', 'M8 2v4', 'M3 10h18'],
  card: [R(2, 5, 20, 14, 2), 'M2 10h20'],
  chart: ['M3 3v18h18', 'M18 17V9', 'M13 17V5', 'M8 17v-3'],
  report: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z', 'M14 2v6h6', 'M8 18v-2', 'M12 18v-5', 'M16 18v-3'],
  utensils: ['M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2', 'M7 2v20', 'M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7'],
  users: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', C(9, 7, 4), 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
  user: [C(12, 8, 5), 'M20 21a8 8 0 0 0-16 0'],
  guests: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', C(9, 7, 4)],
  logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'm16 17 5-5-5-5', 'M21 12H9'],
  clock: [C(12, 12, 10), 'M12 6v6l4 2'],
  search: [C(11, 11, 8), 'm21 21-4.3-4.3'],
  filter: ['M4 6h16', 'M7 12h10', 'M10 18h4'],
  chevron: ['m9 18 6-6-6-6'],
  'chevron-left': ['m15 18-6-6 6-6'],
  more: [C(12, 12, 1), C(19, 12, 1), C(5, 12, 1)],
  eye: ['M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0', C(12, 12, 3)],
  'eye-off': ['M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49', 'M14.084 14.158a3 3 0 0 1-4.242-4.242', 'M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143', 'm2 2 20 20'],
};
export function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  for (const child of children.flat(Infinity)) node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  return node;
}
export function icon(name) {
  return svg('svg', {class: 'icon', viewBox: '0 0 24 24', 'aria-hidden': 'true'}, (ICON_PATHS[name] || []).map(d => svg('path', {d})));
}
export function cents(value) {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(String(value));
  if (!match) throw new Error(trText('Enter a positive amount with at most two decimals.'));
  return BigInt(match[1]) * 100n + BigInt((match[2] || '').padEnd(2, '0'));
}
// Amounts are stored and sent in US dollars. English shows dollars; Turkish shows lira at the fixed rate a
// manager sets (lira per dollar, up to four decimals), rounded half up to the kuruş. This is the only money formatter.
let rateScaled = 510000n; // 51.0000 until the stored rate is loaded
const divRound = (value, by) => { const negative = value < 0n, a = negative ? -value : value, q = (a * 2n + by) / (2n * by); return negative ? -q : q; };
export function setExchangeRate(value) {
  const match = /^(\d+)(?:[.,](\d{1,4}))?$/.exec(String(value ?? '').trim());
  const scaled = match ? BigInt(match[1]) * 10000n + BigInt((match[2] || '').padEnd(4, '0')) : 0n;
  if (scaled <= 0n) throw new Error(trText('Enter a rate greater than zero with at most four decimals.'));
  rateScaled = scaled;
}
export function exchangeRate() {
  return `${rateScaled / 10000n}.${String(rateScaled % 10000n).padStart(4, '0')}`;
}
export const currencySymbol = () => language() === 'tr' ? '₺' : '$';
// Dollar cents -> cents of the display currency (kuruş in Turkish).
export function displayCents(usdCents) {
  return language() === 'tr' ? divRound(usdCents * rateScaled, 10000n) : usdCents;
}
const centsText = amount => `${amount / 100n}.${String(amount % 100n).padStart(2, '0')}`;
// One formatter: money('1787.50') -> "$1,787.50" in English, "₺91.162,50" in Turkish (at 51).
// options.whole rounds to whole units (chart labels); options.display means the value is already in the display currency.
export function money(value, {whole = false, display = false} = {}) {
  const raw = String(value ?? '0').trim();
  const negative = raw.startsWith('-');
  let amount = cents(negative ? raw.slice(1) : raw);
  if (!display) amount = displayCents(amount);
  const tr = language() === 'tr', sign = `${negative ? '−' : ''}${tr ? '₺' : '$'}`;
  if (whole) return `${sign}${divRound(amount, 100n).toLocaleString(locale())}`;
  return `${sign}${(amount / 100n).toLocaleString(locale())}${tr ? ',' : '.'}${String(amount % 100n).padStart(2, '0')}`;
}
// A display-currency amount for an input field ("1234,56" in Turkish, "1234.56" in English).
export function displayAmountInput(usdValue) {
  const text = centsText(displayCents(cents(String(usdValue ?? '0'))));
  return language() === 'tr' ? text.replace('.', ',') : text;
}
// The amount a cashier typed, in the display currency, as dollars to send ("12.34").
// Turkish accepts "1.234,56" or "1234,56". A converted amount within one cent of the remaining
// balance is taken as exactly the remaining balance, so a bill paid in lira never keeps a 1-cent
// leftover and never exceeds the balance (the server refuses overpayment).
export function paymentDollars(typed, remainingUsd) {
  let raw = String(typed ?? '').replace(/\s/g, '');
  const tr = language() === 'tr';
  raw = tr && (raw.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(raw)) ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(',', '.');
  const invalid = () => new Error(trText('The amount must be greater than zero and not exceed the remaining balance.'));
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) throw invalid();
  const entered = cents(raw);
  let usd = tr ? divRound(entered * 10000n, rateScaled) : entered;
  if (remainingUsd != null) {
    const remaining = cents(String(remainingUsd));
    if (tr && usd - remaining <= 1n && remaining - usd <= 1n) usd = remaining;
    if (usd > remaining) throw invalid();
  }
  if (entered <= 0n || usd <= 0n) throw invalid();
  return centsText(usd);
}
export function today() {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit'}).formatToParts(new Date());
  const part = type => parts.find(p => p.type === type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
export function addDays(day, count) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}
// Istanbul wall-clock helpers. API timestamps are naive Istanbul DATETIME strings
// ("2026-11-19T19:35:00"), so they are compared as plain local values.
const TZ = 'Europe/Istanbul';
export function nowStamp(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false}).format(date).replace(' ', 'T');
}
export function clock(value) {
  return value ? String(value).replace(' ', 'T').slice(11, 16) : '—';
}
const asUtc = value => Date.parse(`${String(value).replace(' ', 'T').slice(0, 19)}Z`);
export function elapsedMinutes(from, now = nowStamp()) {
  const minutes = Math.floor((asUtc(now) - asUtc(from)) / 60000);
  return Number.isFinite(minutes) && minutes >= 0 ? minutes : null;
}
// Durations: "42 min" under an hour, "1 h 22 min" under a day, "2 d 5 h" from one day on.
export function durationLabel(minutes) {
  if (!Number.isFinite(minutes) || minutes < 0) return null;
  if (minutes < 60) return language()==='tr'?`${minutes} dk`:`${minutes} min`;
  if (language()==='tr') {const h=Math.floor(minutes/60), m=minutes%60;return minutes<1440?`${h} sa${m?` ${m} dk`:''}`:`${Math.floor(minutes/1440)} g${h%24?` ${h%24} sa`:''}`;}
  if (minutes < 1440) { const h = Math.floor(minutes / 60), m = minutes % 60; return `${h} h${m ? ` ${m} min` : ''}`; }
  const d = Math.floor(minutes / 1440), h = Math.floor((minutes % 1440) / 60);
  return `${d} d${h ? ` ${h} h` : ''}`;
}
export function elapsedLabel(from, now = nowStamp()) {
  return durationLabel(elapsedMinutes(from, now));
}
const dayFormat = options => day => new Intl.DateTimeFormat(language()==='tr'?'tr-TR':'en-GB', {timeZone: 'UTC', ...options}).format(new Date(`${String(day).slice(0, 10)}T12:00:00Z`));
export const dayMonth = dayFormat({day: 'numeric', month: 'long'});
export const dayShort = dayFormat({day: 'numeric', month: 'short'});
export const weekdayShort = dayFormat({weekday: 'short'});
export const weekday = dayFormat({weekday: 'long'});
export const dayMonthYear = dayFormat({day: 'numeric', month: 'long', year: 'numeric'});
export function headerStamp(now = nowStamp()) {
  return `${weekday(now)}, ${dayMonth(now)} · ${clock(now)}`;
}
export function percentLabel(fraction) {
  // Turkish writes the percent sign first: %12,5.
  const value = (Math.round(fraction * 1000) / 10).toFixed(1);
  return language() === 'tr' ? `%${value.replace('.', ',')}` : `${value}%`;
}
// Segmented control: one real button per option, the current one marked with aria-pressed.
// On narrow screens the group scrolls sideways; reveal() keeps the selected option in view.
export function segmented(label, options, current, onChange) {
  const group = el('div', {className: 'seg', role: 'group', 'aria-label': label}, options.map(option => el('button', {
    type: 'button', className: option.value === current ? 'is-on' : '', 'aria-pressed': String(option.value === current),
    'data-value': option.value, onclick: () => onChange(option.value)},
    option.label, option.count === undefined ? null : el('span', {className: 'seg-count'}, option.count))));
  group.reveal = () => {
    const on = [...(group.children || [])].find(b => b.getAttribute?.('aria-pressed') === 'true');
    if (!on || group.scrollWidth <= group.clientWidth) return;
    group.scrollLeft = Math.max(0, on.offsetLeft - (group.clientWidth - on.offsetWidth) / 2);
  };
  // After the page has attached the group (also runs in background tabs, unlike requestAnimationFrame).
  if (typeof window !== 'undefined') setTimeout(group.reveal, 0);
  return group;
}
// Adds or removes one class name without needing classList (works with simple DOM doubles).
export function toggleClass(node, name, on) {
  const set = new Set(String(node.className || '').split(/\s+/).filter(Boolean));
  if (on) set.add(name); else set.delete(name);
  node.className = [...set].join(' ');
}
// Exact sum of decimal amounts as a "123.45" string.
export function sumAmounts(values) {
  const total = values.reduce((sum, value) => sum + cents(value ?? '0'), 0n);
  return `${total / 100n}.${String(total % 100n).padStart(2, '0')}`;
}
// Date and time in tables: "19 Nov, 16:56" (24-hour clock).
const shortDay = dayFormat({day: 'numeric', month: 'short'});
// Detail panels: on small screens they are bottom sheets, so the page behind becomes inert and Tab
// stays inside the sheet. On close, focus returns to the control that opened the panel.
const SMALL_SCREEN = '(max-width: 768px)';
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
export function sheetFocus(panel) {
  let opener = null;
  const isSheet = () => typeof matchMedia === 'function' && matchMedia(SMALL_SCREEN).matches;
  const background = () => [globalThis.document?.querySelector?.('.sidebar'), globalThis.document?.getElementById?.('content')].filter(Boolean);
  panel.addEventListener?.('keydown', event => {
    if (event.key !== 'Tab' || !isSheet() || !panel.querySelectorAll) return;
    const items = [...panel.querySelectorAll(FOCUSABLE)].filter(n => n.offsetParent !== null);
    if (!items.length) return;
    const first = items[0], last = items.at(-1), active = globalThis.document.activeElement;
    if (event.shiftKey && (active === first || active === panel)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus(); }
  });
  return {
    open(from) {
      opener = from || null;
      const sheet = isSheet();
      for (const node of background()) node.inert = sheet;
    },
    close() {
      for (const node of background()) node.inert = false;
      const target = opener && opener.isConnected !== false && opener.offsetParent !== null ? opener : null;
      opener = null;
      if (target) { target.focus?.(); return true; }
      return false;
    },
  };
}
export function timeLabel(value) {
  if (!value) return '—';
  const text = String(value).replace(' ', 'T');
  return text.length > 10 ? `${shortDay(text)}, ${text.slice(11, 16)}` : shortDay(text);
}
export function status(value) {
  const text = String(value);
  const allowed = ['OPEN','BILLED','CLOSED','CANCELLED','CONFIRMED','SEATED','COMPLETED','NO_SHOW','AVAILABLE','OCCUPIED','RESERVED','INACTIVE','UNAVAILABLE'];
  const labels={OPEN:trText('Open'),BILLED:trText('Awaiting payment'),CLOSED:trText('Completed'),CANCELLED:trText('Cancelled'),CONFIRMED:trText('Confirmed'),SEATED:trText('Seated'),COMPLETED:trText('Completed'),NO_SHOW:trText('No-show'),AVAILABLE:trText('Free'),OCCUPIED:trText('Occupied'),RESERVED:trText('Reserved')};
  return el('span', {className: `badge ${allowed.includes(text) ? text.toLowerCase() : ''}`}, labels[text]||text);
}
export async function request(path, {method = 'GET', body} = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const csrf = globalThis.document?.querySelector?.('meta[name="csrf-token"]')?.content;
    const multipart = typeof FormData !== 'undefined' && body instanceof FormData;
    const response = await fetch(`/api${path}`, {method, headers: {'Accept': 'application/json', ...(csrf && method !== 'GET' ? {'X-CSRF-Token':csrf} : {}), ...(body !== undefined && !multipart ? {'Content-Type':'application/json'} : {})},
      ...(body !== undefined ? {body: multipart ? body : JSON.stringify(body)} : {}), signal: controller.signal, cache: 'no-store', credentials: 'same-origin'});
    if (response.status === 204) return null;
    let payload;
    try { payload = await response.json(); } catch { throw new Error(trText('Unexpected response from the server.')); }
    if (!response.ok) {
      if(payload.error?.code==='password_change_required'&&globalThis.location)globalThis.location.assign('/change-password');
      if(response.status===401&&!path.startsWith('/auth/')&&globalThis.location)globalThis.location.assign('/login');
      const error = new Error(trText(payload.error?.message) || trText("Request failed ({0}).", [response.status]));
      error.status = response.status;
      throw error;
    }
    return payload.data;
  } catch (error) {
    if (error.name === 'AbortError' || error instanceof TypeError) {
      throw new Error(method === 'GET' ? trText('Cannot reach the server. Check your connection.') : trText('Connection lost. The action may have completed; refresh and check before trying again. Do not change the payment reference.'));
    }
    throw error;
  } finally { clearTimeout(timeout); }
}
export async function all(path) {
  const result = [];
  for (let offset = 0; offset <= 1000000; offset += 500) {
    const rows = await request(`${path}${path.includes('?') ? '&' : '?'}limit=500&offset=${offset}`);
    if (!Array.isArray(rows)) throw new Error(trText('The server did not return a list.'));
    result.push(...rows);
    if (rows.length < 500) return result;
  }
  throw new Error(trText('The list is larger than supported.'));
}
// Four button variants: primary (main action), secondary (outlined, default),
// ghost (text only) and danger (delete/cancel). Unknown values fall back to secondary.
export const BUTTON_VARIANTS = ['primary', 'secondary', 'ghost', 'danger'];
export function buttonClass(variant = 'secondary') {
  return `button ${BUTTON_VARIANTS.includes(variant) ? variant : 'secondary'}`;
}
export function button(label, action, variant = 'secondary', symbol = null) {
  return el('button', {type: 'button', className: buttonClass(variant), onclick: action}, symbol ? icon(symbol) : null, label);
}
export function empty(title, description = null) {
  return el('div', {className: 'empty-state'}, icon('receipt'), el('h3', {}, title), description ? el('p', {}, description) : null);
}
export function panel(title, description, content, action = null) {
  return el('section', {className:'panel'}, el('div', {className:'panel-header'}, el('div', {}, el('h3', {}, title), description ? el('p', {}, description) : null), action), el('div', {className:'panel-body'}, content));
}
export function table(headers, rows, label = trText('Restaurant records')) {
  if (!rows.length) return empty(trText('No records'));
  return el('div', {className:'table-wrap'}, el('table', {className:'data-table', 'aria-label':label}, el('thead', {}, el('tr', {}, headers.map(h => el('th', {scope:'col'}, h)))), el('tbody', {}, rows.map(row => el('tr', {}, row.map(cell => el('td', {}, cell)))))));
}
export function toast(message, isError = false) {
  const node = el('div', {className:`toast ${isError ? 'error' : ''}`, role:isError ? 'alert' : 'status'}, message, el('button', {'aria-label':trText('Dismiss notification'), onclick:() => node.remove()}, icon('x')));
  document.getElementById('toasts').append(node);
  setTimeout(() => node.remove(), isError ? 12000 : 6000);
}
export function field(spec, value) {
  const id = `field-${spec.name}`;
  const attrs = {id, name:spec.name, required:!!spec.required, ...(spec.max ? {maxLength:spec.max} : {}), ...(spec.min !== undefined ? {min:spec.min} : {}), ...(spec.maximum !== undefined ? {max:spec.maximum} : {})};
  let input;
  if (spec.options) {
    input = el('select', attrs, spec.options.map(([v, label]) => el('option', {value:v}, label)));
    input.value = value === null || value === undefined ? String(spec.default ?? spec.options[0]?.[0] ?? '') : String(value);
  } else if (spec.type === 'checkbox') input = el('input', {...attrs, type:'checkbox', checked:!!(value ?? spec.default)});
  else if (spec.type === 'textarea') input = el('textarea', attrs, value ?? '');
  else if (spec.type === 'file') input = el('input', {...attrs, type:'file', accept:spec.accept || undefined});
  else input = el('input', {...attrs, type:spec.type || 'text', step:spec.step || (spec.type === 'number' ? '1' : undefined), value:spec.type === 'datetime-local' ? String(value ?? '').slice(0,16) : value ?? spec.default ?? ''});
  if (spec.inputmode) input.setAttribute('inputmode', spec.inputmode);
  if (spec.type === 'password') input.setAttribute('autocomplete', 'new-password');
  if (spec.minLength) input.setAttribute('minlength', spec.minLength);
  const wrapper = spec.type === 'checkbox' ? el('div', {className:'checkbox-field'}, input, el('label', {for:id}, spec.label)) : el('div', {className:`field ${spec.full ? 'full' : ''}`}, el('label', {for:id}, spec.label), input, spec.help ? el('small', {}, spec.help) : null);
  return {wrapper, input, spec};
}
export function values(fields) {
  const result = {};
  for (const {spec, input} of fields) {
    if (spec.type === 'file') { result[spec.name] = input.files?.[0] || null; continue; }
    let value = spec.type === 'password' ? input.value : input.value.trim();
    if (spec.type === 'checkbox') value = input.checked;
    else if (spec.numeric) value = value === '' && spec.nullable ? null : Number(value);
    else if (spec.type === 'datetime-local') value = value.length === 16 ? `${value}:00` : value;
    else if (spec.nullable && value === '') value = null;
    if (spec.name === 'amount' || spec.name === 'current_price') value = value.replace(',', '.');
    result[spec.name] = value;
  }
  return result;
}
let dialogBusy = false;
export function closeDialog() { if (!dialogBusy) document.getElementById('editor-dialog').close(); }
export function formDialog(title, specs, initial, onSave, validate = null, description = null, content = null, saveLabel = trText('Save'), options = {}) {
  const dialog = document.getElementById('editor-dialog');
  document.getElementById('dialog-title').textContent = title;
  dialog.setAttribute('data-layout', options.layout || 'default');
  const fields = specs.map(spec => field(spec, initial?.[spec.name]));
  const error = el('div', {className:'form-error', role:'alert'});
  const save = el('button', {type:'submit', className:'button primary'}, saveLabel);
  const cancel = button(trText('Cancel'), closeDialog);
  const orderLayout = options.layout === 'order';
  const body = el('div', {className:orderLayout ? 'dialog-scroll-body' : 'dialog-form-body'}, description ? el('p', {className:'dialog-description'}, description) : null, el('div', {className:'form-grid'}, fields.map(f => f.wrapper)), content);
  // Order window: products scroll on the left; the summary, error and buttons stay in a fixed column on the
  // right (a bottom bar on phones), never inside the scroll area.
  const footer = orderLayout
    ? el('aside', {className:'order-side', 'aria-label':trText('Order summary')}, options.bar || null,
        el('div', {className:'order-side-body'}, options.summary || null), error, el('div', {className:'order-side-buttons'}, cancel, save))
    : el('div', {className:'form-actions'}, cancel, save);
  const form = orderLayout ? el('form', {className:'order-dialog-form'}, body, footer) : el('form', {}, ...body.children, error, footer);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (dialogBusy || !form.reportValidity()) return;
    error.textContent = '';
    try {
      const data = values(fields);
      if (validate) validate(data);
      dialogBusy = true; save.disabled = true; cancel.disabled = true;
      document.getElementById('dialog-close').disabled = true;
      save.textContent = trText('Saving…');
      await onSave(data);
      dialogBusy = false; dialog.close();
    } catch (err) { error.textContent = err.message; }
    finally { dialogBusy = false; save.disabled = false; cancel.disabled = false; document.getElementById('dialog-close').disabled = false; save.textContent = saveLabel; }
  });
  document.getElementById('dialog-body').replaceChildren(form);
  if (!dialog.open) dialog.showModal();
}
export function confirmDialog(title, description, onConfirm, variant = 'primary') {
  formDialog(title, [], {}, onConfirm, null, description);
  const submit = document.querySelector('#dialog-body button[type="submit"]');
  submit.textContent = trText('Confirm');
  submit.className = buttonClass(variant);
}
export function dialogIsBusy() { return dialogBusy; }
export function infoDialog(title, content) {
  if (dialogBusy) return;
  const dialog = document.getElementById('editor-dialog');
  dialog.setAttribute('data-layout','default');
  document.getElementById('dialog-title').textContent = title;
  document.getElementById('dialog-body').replaceChildren(content, el('div', {className:'form-actions'}, button(trText('Close'), closeDialog)));
  if (!dialog.open) dialog.showModal();
}

// Status with a coloured dot ("On sale", "Confirmed", …). tone picks the dot colour class.
export function dotStatus(text, tone = '') {
  return el('span', {className: `order-status${tone ? ` is-${tone}` : ''}`}, el('i', {'aria-hidden': 'true'}), text);
}
// Initials avatar followed by the full name.
export function initials(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts.at(-1)[0] : '')).toLocaleUpperCase('en-US');
}
export function personCell(fullName) {
  return el('span', {className: 'person'}, el('span', {className: 'avatar', 'aria-hidden': 'true'}, initials(fullName)), el('span', {}, fullName));
}
// "…" menu: a disclosure button with a short list of real buttons. Escape or an outside click closes it.
let menuSeq = 0;
export function moreMenu(subject, items) {
  const id = `more-menu-${++menuSeq}`;
  const list = el('div', {className: 'more-menu', id, hidden: true});
  const toggle = el('button', {type: 'button', className: 'icon-button more-toggle', 'aria-label': trText("More actions for {0}", [subject]), 'aria-expanded': 'false', 'aria-controls': id}, icon('more'));
  const wrapper = el('div', {className: 'more-wrap'}, toggle, list);
  const outside = event => { if (!wrapper.contains?.(event.target)) close(); };
  function close(focus = false) {
    list.hidden = true; toggle.setAttribute('aria-expanded', 'false');
    globalThis.document?.removeEventListener?.('click', outside, true);
    if (focus) toggle.focus?.();
  }
  function open() {
    list.hidden = false; toggle.setAttribute('aria-expanded', 'true');
    globalThis.document?.addEventListener?.('click', outside, true);
    list.querySelector?.('button')?.focus?.();
  }
  toggle.addEventListener('click', event => { event?.stopPropagation?.(); if (list.hidden) open(); else close(); });
  wrapper.addEventListener('keydown', event => { if (event.key === 'Escape' && !list.hidden) { event.stopPropagation?.(); close(true); } });
  for (const item of items.filter(Boolean)) {
    list.append(el('button', {type: 'button', className: `more-item${item.danger ? ' is-danger' : ''}`, onclick: event => { event?.stopPropagation?.(); close(); item.action(toggle); }}, item.label));
  }
  wrapper.close = close; wrapper.toggle = toggle;
  return wrapper;
}
// Right-hand detail panel (a bottom sheet on small screens). The page keeps the close function in
// state.closePanel so Escape and the close button behave the same way everywhere.
export function detailPanel(label) {
  const aside = el('aside', {className: 'detail-panel', hidden: true, 'aria-label': label, tabindex: '-1'});
  const sheet = sheetFocus(aside);
  let onClose = null;
  const api = {
    aside,
    get isOpen() { return !aside.hidden; },
    open(nodes, {opener = null, focus = true, close = null} = {}) {
      onClose = close;
      aside.hidden = false;
      aside.replaceChildren(...nodes.filter(Boolean));
      if (focus) { sheet.open(opener); aside.focus?.(); }
    },
    close() {
      if (aside.hidden) return false;
      aside.hidden = true; aside.replaceChildren();
      const done = onClose; onClose = null; done?.();
      return sheet.close();
    },
    head(title, subtitle, onCloseClick) {
      return el('div', {className: 'panel-head'},
        el('div', {}, el('h2', {className: 'panel-title'}, title), subtitle ? el('p', {className: 'muted'}, subtitle) : null),
        el('button', {type: 'button', className: 'icon-button', 'aria-label': trText('Close panel'), onclick: onCloseClick}, icon('x')));
    },
  };
  return api;
}
export function panelRow(labelText, value, className = '') {
  return el('div', {className: `panel-row${className ? ` ${className}` : ''}`}, el('span', {className: 'panel-label'}, labelText), value);
}
// One list, two layouts: a table on wide screens and tappable rows on small screens.
// entries: {group} headings or rows {key, cells:[[content, className?]], className, open(opener), link,
//  mobile:{title, aside, lines, meta, status}, actions:[nodes]}.
export function listView(label, headers, entries, emptyNode) {
  const rows = entries.filter(entry => !entry.group);
  if (!rows.length) return {node: emptyNode, rows: new Map(), items: new Map()};
  const columns = headers.length + 1, trs = new Map(), items = new Map();
  const tbody = el('tbody', {}), list = el('ul', {className: 'order-list', 'aria-label': label});
  for (const entry of entries) {
    if (entry.group) {
      tbody.append(el('tr', {className: `group-row${entry.className ? ` ${entry.className}` : ''}`}, el('td', {colspan: columns}, entry.group)));
      list.append(el('li', {className: `order-list-group${entry.className ? ` ${entry.className}` : ''}`}, entry.group));
      continue;
    }
    const cells = entry.cells.map(([content, className], index) => {
      const linked = index === 0 && entry.open && !entry.actions;
      return el('td', {className: className || null}, linked ? el('button', {type: 'button', className: 'row-link', 'aria-label': entry.link || null, onclick: event => entry.open(event?.currentTarget)}, content) : content);
    });
    const tr = el('tr', {className: ['order-row', entry.className].filter(Boolean).join(' '), onclick: event => {
      if (event?.target?.closest?.('button,a,input,select')) return;
      entry.open?.(tr.querySelector?.('button'));
    }}, cells, entry.actions ? el('td', {className: 'row-tools'}, entry.actions) : el('td', {className: 'chevron-cell'}, entry.open ? icon('chevron') : null));
    if (!entry.open) toggleClass(tr, 'order-row', false);
    const m = entry.mobile || {};
    const content = [
      el('span', {className: 'oi-line'}, el('span', {className: 'oi-title'}, m.title), m.aside ?? null),
      ...(m.lines || []).map(line => el('span', {className: 'oi-items'}, line)),
      m.meta || m.status ? el('span', {className: 'oi-line'}, el('span', {className: 'oi-meta'}, m.meta ?? ''), m.status ?? null) : null,
    ];
    const item = entry.open
      ? el('button', {type: 'button', className: 'order-item', onclick: event => entry.open(event?.currentTarget)}, content)
      : el('div', {className: 'order-item'}, content);
    const li = el('li', {className: ['list-entry', entry.className].filter(Boolean).join(' ')}, item, entry.mobileActions || null);
    tbody.append(tr); list.append(li);
    if (entry.key !== undefined) { trs.set(entry.key, tr); items.set(entry.key, item); }
  }
  const head = el('thead', {}, el('tr', {}, headers.map(h => {
    const [title, className] = Array.isArray(h) ? h : [h, null];
    return el('th', {scope: 'col', className}, title);
  }), el('th', {scope: 'col'}, el('span', {className: 'visually-hidden'}, trText('Actions')))));
  const node = el('div', {className: 'list-view table-wrap'}, list, el('table', {className: 'orders-table', 'aria-label': label}, head, tbody));
  return {node, rows: trs, items};
}
// Phone numbers for display only (stored values are unchanged): US/Canada (+1) numbers as
// "(212) 555-0147", Turkish numbers as "+90 532 418 77 30", anything else as entered.
export function phoneLabel(value) {
  const raw = String(value ?? '').trim();
  let digits = raw.replace(/\D/g, '');
  if (raw.startsWith('+1') && digits.length === 11 && digits[0] === '1') {
    return `(${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10 && digits[0] === '5') digits = `90${digits}`;
  else if (digits.length === 11 && digits[0] === '0') digits = `9${digits}`;
  if (digits.length !== 12 || !digits.startsWith('90')) return raw;
  return `+90 ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8, 10)} ${digits.slice(10)}`;
}
export function phoneHref(value) {
  const raw = String(value ?? '').trim();
  return `tel:${raw.startsWith('+') ? '+' : ''}${raw.replace(/\D/g, '')}`;
}
