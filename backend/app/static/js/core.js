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

const paths = {
  grid: ['M3 3h7v7H3z','M14 3h7v7h-7z','M3 14h7v7H3z','M14 14h7v7h-7z'],
  receipt: ['M6 3h12v18l-3-2-3 2-3-2-3 2z','M9 8h6','M9 12h6'],
  table: ['M4 8h16v8H4z','M7 4v4','M17 4v4','M7 16v4','M17 16v4'],
  calendar: ['M4 5h16v16H4z','M8 3v4','M16 3v4','M4 10h16','M8 14h2','M14 14h2'],
  users: ['M15 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2','M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0','M17 4a4 4 0 0 1 0 8','M18 14a4 4 0 0 1 3 4v2'],
  menu: ['M4 6h16','M4 12h16','M4 18h16'],
  wallet: ['M3 5h16v15H3z','M15 10h6v6h-6z','M17 13h1'],
  staff: ['M8 7a4 4 0 1 0 8 0 4 4 0 0 0-8 0','M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2','M9 13l3 5 3-5'],
  chart: ['M4 3v18h17','M8 16v-5','M13 16V6','M18 16v-8'],
  plus: ['M12 5v14','M5 12h14'], search: ['M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0','M15 15l5 5'],
  arrow: ['M5 12h14','M14 7l5 5-5 5'], refresh: ['M20 7v5h-5','M4 17v-5h5','M5 8a8 8 0 0 1 14-2l1 6','M19 16A8 8 0 0 1 5 18l-1-6'],
};
export function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  for (const child of children.flat(Infinity)) node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  return node;
}
export function icon(name) {
  return svg('svg', {class: 'icon', viewBox: '0 0 24 24', 'aria-hidden': 'true'}, (paths[name] || paths.grid).map(d => svg('path', {d})));
}
export function cents(value) {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(String(value));
  if (!match) throw new Error('En fazla iki ondalık basamaklı, pozitif bir tutar girin.');
  return BigInt(match[1]) * 100n + BigInt((match[2] || '').padEnd(2, '0'));
}
export function money(value) {
  const raw = String(value ?? '0');
  const negative = raw.startsWith('-');
  const amount = cents(negative ? raw.slice(1) : raw);
  return `${negative ? '−' : ''}₺ ${(amount / 100n).toLocaleString('tr-TR')},${String(amount % 100n).padStart(2, '0')}`;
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
export function timeLabel(value) {
  if (!value) return '—';
  return String(value).replace('T', ' ').slice(0, 16);
}
export function status(value) {
  const text = String(value);
  const allowed = ['OPEN','BILLED','CLOSED','CANCELLED','CONFIRMED','SEATED','COMPLETED','NO_SHOW','AVAILABLE','OCCUPIED','RESERVED','INACTIVE','UNAVAILABLE'];
  const labels={OPEN:'Açık',BILLED:'Ödeme Bekliyor',CLOSED:'Tamamlandı',CANCELLED:'İptal',CONFIRMED:'Onaylı',SEATED:'Oturan',COMPLETED:'Tamamlandı',NO_SHOW:'Gelmedi',AVAILABLE:'Boş',OCCUPIED:'Dolu',RESERVED:'Rezerve'};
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
    try { payload = await response.json(); } catch { throw new Error('Sunucudan beklenmeyen yanıt alındı.'); }
    if (!response.ok) {
      if(payload.error?.code==='password_change_required'&&globalThis.location)globalThis.location.assign('/change-password');
      if(response.status===401&&!path.startsWith('/auth/')&&globalThis.location)globalThis.location.assign('/login');
      const error = new Error(payload.error?.message || `İstek başarısız (${response.status}).`);
      error.status = response.status;
      throw error;
    }
    return payload.data;
  } catch (error) {
    if (error.name === 'AbortError' || error instanceof TypeError) {
      throw new Error(method === 'GET' ? 'Sunucuya erişilemiyor. Bağlantınızı kontrol edin.' : 'Bağlantı kesildi. İşlem tamamlanmış olabilir; tekrar denemeden önce yenileyip kontrol edin. Ödeme referansını değiştirmeyin.');
    }
    throw error;
  } finally { clearTimeout(timeout); }
}
export async function all(path) {
  const result = [];
  for (let offset = 0; offset <= 1000000; offset += 500) {
    const rows = await request(`${path}${path.includes('?') ? '&' : '?'}limit=500&offset=${offset}`);
    if (!Array.isArray(rows)) throw new Error('Sunucu liste döndürmedi.');
    result.push(...rows);
    if (rows.length < 500) return result;
  }
  throw new Error('Kayıt listesi desteklenen sınırı aşıyor.');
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
export function empty(title, description = 'Yeni kayıtlar burada görünecek.') {
  return el('div', {className: 'empty-state'}, icon('receipt'), el('h3', {}, title), el('p', {}, description));
}
export function panel(title, description, content, action = null) {
  return el('section', {className:'panel'}, el('div', {className:'panel-header'}, el('div', {}, el('h3', {}, title), description ? el('p', {}, description) : null), action), el('div', {className:'panel-body'}, content));
}
export function table(headers, rows, label = 'Restoran kayıtları') {
  if (!rows.length) return empty('Kayıt yok', 'Bu görünümde kayıt bulunamadı.');
  return el('div', {className:'table-wrap'}, el('table', {className:'data-table', 'aria-label':label}, el('thead', {}, el('tr', {}, headers.map(h => el('th', {scope:'col'}, h)))), el('tbody', {}, rows.map(row => el('tr', {}, row.map(cell => el('td', {}, cell)))))));
}
export function toast(message, isError = false) {
  const node = el('div', {className:`toast ${isError ? 'error' : ''}`, role:isError ? 'alert' : 'status'}, message, el('button', {'aria-label':'Bildirimi kapat', onclick:() => node.remove()}, '×'));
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
export function formDialog(title, specs, initial, onSave, validate = null, description = null, content = null, saveLabel = 'Kaydet') {
  const dialog = document.getElementById('editor-dialog');
  document.getElementById('dialog-title').textContent = title;
  const fields = specs.map(spec => field(spec, initial?.[spec.name]));
  const error = el('div', {className:'form-error', role:'alert'});
  const save = el('button', {type:'submit', className:'button primary'}, saveLabel);
  const cancel = button('Vazgeç', closeDialog);
  const form = el('form', {}, description ? el('p', {className:'notice'}, description) : null, el('div', {className:'form-grid'}, fields.map(f => f.wrapper)), content, error, el('div', {className:'form-actions'}, cancel, save));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (dialogBusy || !form.reportValidity()) return;
    error.textContent = '';
    try {
      const data = values(fields);
      if (validate) validate(data);
      dialogBusy = true; save.disabled = true; cancel.disabled = true;
      document.getElementById('dialog-close').disabled = true;
      save.textContent = 'Kaydediliyor…';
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
  submit.textContent = 'Onayla';
  submit.className = buttonClass(variant);
}
export function dialogIsBusy() { return dialogBusy; }
export function infoDialog(title, content) {
  if (dialogBusy) return;
  const dialog = document.getElementById('editor-dialog');
  document.getElementById('dialog-title').textContent = title;
  document.getElementById('dialog-body').replaceChildren(content, el('div', {className:'form-actions'}, button('Kapat', closeDialog)));
  if (!dialog.open) dialog.showModal();
}
export function revenueChart(rows, title = 'Günlük satış') {
  if (!rows.length) return empty('Bu dönemde satış yok', 'Tamamlanmış siparişlerin olduğu bir dönem seçin.');
  // Chart coordinates use Number only for visualization; no financial writes/calculations use it.
  const maximum = Math.max(...rows.map(r => Number(r.sales_amount)), 1);
  const width = 600, height = 180, padding = 32, inner = width - padding * 2;
  const chart = svg('svg', {class:'chart', viewBox:`0 0 ${width} ${height}`, role:'img', 'aria-label':title}, svg('title', {}, title));
  for (const y of [20,60,100,140]) chart.append(svg('line', {class:'chart-grid',x1:padding,x2:width-padding,y1:y,y2:y}));
  const step = inner / rows.length;
  rows.forEach((row, index) => {
    const barHeight = Number(row.sales_amount) / maximum * 115;
    const x = padding + index * step + step * .2;
    chart.append(svg('rect', {class:'chart-bar', x,y:140-barHeight,width:Math.max(step*.6,1),height:barHeight,rx:4}, svg('title', {}, `${row.sales_date}: ${money(row.sales_amount)}, ${row.order_count} sipariş`)));
    if (rows.length <= 10 || index % Math.ceil(rows.length/8) === 0) chart.append(svg('text', {class:'chart-label',x:padding+index*step+step/2,y:163,'text-anchor':'middle'}, row.sales_date.slice(5)));
  });
  return el('div', {}, chart, el('details', {}, el('summary', {}, 'Tabloyu göster'), table(['Tarih','Sipariş','Ciro'],rows.map(r => [r.sales_date,r.order_count,money(r.sales_amount)]),'Günlük satış verileri')));
}
