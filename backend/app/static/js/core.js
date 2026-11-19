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
  if (!match) throw new Error('Enter a positive amount with at most two decimals.');
  return BigInt(match[1]) * 100n + BigInt((match[2] || '').padEnd(2, '0'));
}
export function money(value) {
  const raw = String(value ?? '0');
  const negative = raw.startsWith('-');
  const amount = cents(negative ? raw.slice(1) : raw);
  return `${negative ? '−' : ''}₺${(amount / 100n).toLocaleString('en-US')}.${String(amount % 100n).padStart(2, '0')}`;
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
export function elapsedLabel(from, now = nowStamp()) {
  const minutes = elapsedMinutes(from, now);
  if (minutes === null) return null;
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  return hours ? `${hours} h${rest ? ` ${rest} min` : ''}` : `${rest} min`;
}
const dayFormat = options => day => new Intl.DateTimeFormat('en-GB', {timeZone: 'UTC', ...options}).format(new Date(`${String(day).slice(0, 10)}T12:00:00Z`));
export const dayMonth = dayFormat({day: 'numeric', month: 'long'});
export const weekday = dayFormat({weekday: 'long'});
export const dayMonthYear = dayFormat({day: 'numeric', month: 'long', year: 'numeric'});
export function headerStamp(now = nowStamp()) {
  return `${weekday(now)}, ${dayMonth(now)} · ${clock(now)}`;
}
export function percentLabel(fraction) {
  return `${(Math.round(fraction * 1000) / 10).toFixed(1)}%`;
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
  const labels={OPEN:'Open',BILLED:'Awaiting payment',CLOSED:'Completed',CANCELLED:'Cancelled',CONFIRMED:'Confirmed',SEATED:'Seated',COMPLETED:'Completed',NO_SHOW:'No-show',AVAILABLE:'Free',OCCUPIED:'Occupied',RESERVED:'Reserved'};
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
    try { payload = await response.json(); } catch { throw new Error('Unexpected response from the server.'); }
    if (!response.ok) {
      if(payload.error?.code==='password_change_required'&&globalThis.location)globalThis.location.assign('/change-password');
      if(response.status===401&&!path.startsWith('/auth/')&&globalThis.location)globalThis.location.assign('/login');
      const error = new Error(payload.error?.message || `Request failed (${response.status}).`);
      error.status = response.status;
      throw error;
    }
    return payload.data;
  } catch (error) {
    if (error.name === 'AbortError' || error instanceof TypeError) {
      throw new Error(method === 'GET' ? 'Cannot reach the server. Check your connection.' : 'Connection lost. The action may have completed; refresh and check before trying again. Do not change the payment reference.');
    }
    throw error;
  } finally { clearTimeout(timeout); }
}
export async function all(path) {
  const result = [];
  for (let offset = 0; offset <= 1000000; offset += 500) {
    const rows = await request(`${path}${path.includes('?') ? '&' : '?'}limit=500&offset=${offset}`);
    if (!Array.isArray(rows)) throw new Error('The server did not return a list.');
    result.push(...rows);
    if (rows.length < 500) return result;
  }
  throw new Error('The list is larger than supported.');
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
export function table(headers, rows, label = 'Restaurant records') {
  if (!rows.length) return empty('No records');
  return el('div', {className:'table-wrap'}, el('table', {className:'data-table', 'aria-label':label}, el('thead', {}, el('tr', {}, headers.map(h => el('th', {scope:'col'}, h)))), el('tbody', {}, rows.map(row => el('tr', {}, row.map(cell => el('td', {}, cell)))))));
}
export function toast(message, isError = false) {
  const node = el('div', {className:`toast ${isError ? 'error' : ''}`, role:isError ? 'alert' : 'status'}, message, el('button', {'aria-label':'Dismiss notification', onclick:() => node.remove()}, icon('x')));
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
export function formDialog(title, specs, initial, onSave, validate = null, description = null, content = null, saveLabel = 'Save') {
  const dialog = document.getElementById('editor-dialog');
  document.getElementById('dialog-title').textContent = title;
  const fields = specs.map(spec => field(spec, initial?.[spec.name]));
  const error = el('div', {className:'form-error', role:'alert'});
  const save = el('button', {type:'submit', className:'button primary'}, saveLabel);
  const cancel = button('Cancel', closeDialog);
  const form = el('form', {}, description ? el('p', {className:'dialog-description'}, description) : null, el('div', {className:'form-grid'}, fields.map(f => f.wrapper)), content, error, el('div', {className:'form-actions'}, cancel, save));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (dialogBusy || !form.reportValidity()) return;
    error.textContent = '';
    try {
      const data = values(fields);
      if (validate) validate(data);
      dialogBusy = true; save.disabled = true; cancel.disabled = true;
      document.getElementById('dialog-close').disabled = true;
      save.textContent = 'Saving…';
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
  submit.textContent = 'Confirm';
  submit.className = buttonClass(variant);
}
export function dialogIsBusy() { return dialogBusy; }
export function infoDialog(title, content) {
  if (dialogBusy) return;
  const dialog = document.getElementById('editor-dialog');
  document.getElementById('dialog-title').textContent = title;
  document.getElementById('dialog-body').replaceChildren(content, el('div', {className:'form-actions'}, button('Close', closeDialog)));
  if (!dialog.open) dialog.showModal();
}
export function revenueChart(rows, title = 'Daily sales') {
  if (!rows.length) return empty('No sales in this period');
  // Chart coordinates use Number only for visualization; no financial writes/calculations use it.
  const maximum = Math.max(...rows.map(r => Number(r.sales_amount)), 1);
  const width = 600, height = 180, padding = 32, inner = width - padding * 2;
  const chart = svg('svg', {class:'chart', viewBox:`0 0 ${width} ${height}`, role:'img', 'aria-label':title}, svg('title', {}, title));
  for (const y of [20,60,100,140]) chart.append(svg('line', {class:'chart-grid',x1:padding,x2:width-padding,y1:y,y2:y}));
  const step = inner / rows.length;
  rows.forEach((row, index) => {
    const barHeight = Number(row.sales_amount) / maximum * 115;
    const x = padding + index * step + step * .2;
    chart.append(svg('rect', {class:'chart-bar', x,y:140-barHeight,width:Math.max(step*.6,1),height:barHeight,rx:4}, svg('title', {}, `${row.sales_date}: ${money(row.sales_amount)}, ${row.order_count} orders`)));
    if (rows.length <= 10 || index % Math.ceil(rows.length/8) === 0) chart.append(svg('text', {class:'chart-label',x:padding+index*step+step/2,y:163,'text-anchor':'middle'}, row.sales_date.slice(5)));
  });
  return el('div', {}, chart, el('details', {}, el('summary', {}, 'Show table'), table(['Date','Order','Revenue'],rows.map(r => [r.sales_date,r.order_count,money(r.sales_amount)]),'Daily sales data')));
}
