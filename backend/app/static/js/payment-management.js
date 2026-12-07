import {t as trText} from './i18n.js';
import {cents} from './core.js';

export const paymentGroupKey = order => order.table_id == null ? 'takeaway' : `table:${order.table_id}`;
export const paymentGroupLabel = order => order.table_id == null ? trText('Takeaway') : trText("Table {0}", [order.table_number ?? order.table_id]);
export const acceptsPayment = order => order.status === 'BILLED' && cents(order.balance_due) > 0n;

export function paymentTableHint(search) {
  const value=new URLSearchParams(search).get('table_id');
  return value && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)) ? `table:${Number(value)}` : null;
}

export function paymentGroups(orders) {
  const groups = new Map();
  for (const order of orders.filter(acceptsPayment)) {
    const key = paymentGroupKey(order);
    if (!groups.has(key)) groups.set(key, {key, label:paymentGroupLabel(order), orders:[]});
    groups.get(key).orders.push(order);
  }
  return [...groups.values()].sort((a,b) => (a.key === 'takeaway') - (b.key === 'takeaway') || a.label.localeCompare(b.label,'en',{numeric:true}));
}

export function selectedPayment(groups, key, orderId) {
  const group = groups.find(group => group.key === key);
  if (!group) return null;
  return group.orders.find(order => order.order_id === orderId) || (group.orders.length === 1 ? group.orders[0] : null);
}
