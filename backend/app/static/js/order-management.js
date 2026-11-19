import {cents,el,button,money,icon} from './core.js';

export function productMedia(product) {
  const placeholder=el('div',{className:'order-image-placeholder','aria-label':'Ürün görseli bulunmuyor'},icon('image'),el('small',{},'Görsel yok'));
  const media=el('div',{className:'order-product-media'},placeholder);
  if(product.image_path) media.append(el('img',{src:`/static/${product.image_path}`,alt:product.item_name,loading:'lazy',onload:()=>{placeholder.hidden=true;},onerror:e=>{e.target.hidden=true;placeholder.hidden=false;}}));
  return media;
}

// Line amount: API line_total when present, otherwise exact unit price × quantity.
export function lineAmount(item) {
  if (item.line_total !== undefined && item.line_total !== null) return item.line_total;
  const total = cents(item.unit_price) * BigInt(item.quantity);
  return `${total / 100n}.${String(total % 100n).padStart(2, '0')}`;
}

export function productCard(product, initialQuantity, onChange) {
  const input=el('input',{type:'number',min:0,max:999,step:1,value:initialQuantity,'aria-label':`${product.item_name} adedi`,oninput:()=>onChange(input.value===''?0:Number(input.value))});
  const change=delta=>{input.value=String(Math.min(999,Math.max(0,(Number(input.value)||0)+delta)));onChange(Number(input.value));};
  const minus=button(null,()=>change(-1),'secondary','minus'),plus=button(null,()=>change(1),'secondary','plus');
  minus.setAttribute('aria-label',`${product.item_name} adedini azalt`);plus.setAttribute('aria-label',`${product.item_name} adedini artır`);
  return el('article',{className:'order-product'},productMedia(product),el('small',{className:'order-product-category'},orderCategory(product.category)),el('strong',{},product.item_name),el('span',{className:'order-product-price'},money(product.unit_price??product.current_price)),el('div',{className:'order-quantity'},minus,input,plus));
}

export function editPayload(order, quantities, menu, additions) {
  const items=order.items.map(item=>({line_number:item.line_number,quantity:quantities.get(item.line_number)??item.quantity}));
  if(items.some(item=>!Number.isInteger(item.quantity)||item.quantity<0||item.quantity>999))throw new Error('Adet 0–999 arasında olmalıdır.');
  return {expected_items:order.items.map(({line_number,quantity,menu_item_id,unit_price})=>({line_number,quantity,menu_item_id,unit_price:String(unit_price)})),items,
    additions:[...additions.values()].some(q=>q!==0)?basketItems(menu,additions):[]};
}

export function editPreview(order, quantities, menu, additions) {
  const payload=editPayload(order,quantities,menu,additions);
  let total=payload.items.reduce((sum,item)=>sum+cents(order.items.find(row=>row.line_number===item.line_number).unit_price)*BigInt(item.quantity),0n);
  for(const item of payload.additions)total+=cents(menu.find(row=>row.menu_item_id===item.menu_item_id).current_price)*BigInt(item.quantity);
  return `${total/100n}.${String(total%100n).padStart(2,'0')}`;
}

// Normalize display categories without changing stored menu data.
export function orderCategory(value) {
  const key=String(value || '').trim().toLocaleLowerCase('tr-TR');
  if (['main','main course','main courses','ana yemek','ana yemekler'].includes(key)) return 'Ana Yemekler';
  if (['drink','drinks','beverage','beverages','içecek','içecekler'].includes(key)) return 'İçecekler';
  if (['dessert','desert','tatlı','tatlılar'].includes(key)) return 'Tatlılar';
  if (['starter','starters','başlangıç','başlangıçlar'].includes(key)) return 'Başlangıçlar';
  return String(value || '').trim() || 'Diğer';
}

export function orderCategories(menu) {
  const rank=category=>category==='Ana Yemekler'?0:category==='İçecekler'?1:2;
  return [...new Set(menu.map(item=>orderCategory(item.category)))].sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b,'tr'));
}

// Filters operate on the complete, paginated API result, never fabricated rows.
export function filterOrders(rows, filters = {}) {
  const {start='', end='', table='', minimum='', maximum=''} = filters;
  if (start && end && start > end) throw new Error('Başlangıç tarihi bitiş tarihinden sonra olamaz.');
  const low = minimum === '' ? null : cents(minimum);
  const high = maximum === '' ? null : cents(maximum);
  if (low !== null && high !== null && low > high) throw new Error('Minimum tutar maksimum tutarı aşamaz.');
  return rows.filter(row => {
    const day = String(row.ordered_at || '').slice(0, 10), total = cents(row.total_amount);
    return (!start || day >= start) && (!end || day <= end) &&
      (!table || String(row.table_number) === String(table)) &&
      (low === null || total >= low) && (high === null || total <= high);
  });
}

export function basketItems(menu, quantities) {
  const items = [];
  for (const [id, quantity] of quantities) {
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 999) throw new Error('Adet 0–999 arasında olmalıdır.');
    const product = menu.find(item => item.menu_item_id === id && item.is_available);
    if (!product) throw new Error('Seçilen ürün artık mevcut değil.');
    if (quantity) items.push({menu_item_id:id, quantity});
  }
  if (!items.length) throw new Error('En az bir ürün seçin.');
  if (items.length > 100) throw new Error('En fazla 100 farklı ürün seçin.');
  return items;
}

export function previewTotal(menu, quantities) {
  let total = 0n;
  for (const item of basketItems(menu, quantities)) total += cents(menu.find(m => m.menu_item_id === item.menu_item_id).current_price) * BigInt(item.quantity);
  return `${total / 100n}.${String(total % 100n).padStart(2,'0')}`;
}

export function orderPayload(data, menu, quantities, reservations) {
  const tableId = data.table_id || null;
  const reservation = data.reservation_id ? reservations.find(r => r.reservation_id === data.reservation_id && r.status === 'CONFIRMED') : null;
  if (data.reservation_id && (!reservation || reservation.table_id !== tableId)) throw new Error('Rezervasyon seçilen masaya ait olmalıdır.');
  return {employee_id:data.employee_id, table_id:tableId, order_type:tableId ? 'DINE_IN' : 'TAKEAWAY',
    customer_id:reservation?.customer_id ?? null, reservation_id:reservation?.reservation_id ?? null,
    items:basketItems(menu, quantities)};
}
