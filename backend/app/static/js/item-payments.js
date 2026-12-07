// Item-based payments (migration 005): pick how many of each order line a guest pays.
// Amounts are exact US-dollar cents from the line unit prices; the server prices them again.
import {t as trText} from './i18n.js';
import {cents} from './core.js';

const dollars = total => `${total / 100n}.${String(total % 100n).padStart(2, '0')}`;

// Lines that still have something left to pay by item.
export const payableLines = order => (order?.items || []).filter(item => Number(item.remaining_quantity ?? item.quantity) > 0);

// Keep a selection inside 0..remaining for each line; unknown lines are dropped.
export function clampSelection(order, selection) {
  const next = new Map();
  for (const item of payableLines(order)) {
    const quantity = Math.min(Number(item.remaining_quantity ?? item.quantity), Math.max(0, Math.trunc(Number(selection.get(item.line_number)) || 0)));
    if (quantity) next.set(item.line_number, quantity);
  }
  return next;
}

export function selectionCents(order, selection) {
  let total = 0n;
  for (const item of payableLines(order)) total += cents(item.unit_price) * BigInt(selection.get(item.line_number) || 0);
  return total;
}

// The dollar amount to send for a selection. Throws a user-facing message when nothing is
// selected or when, after earlier amount payments, the items cost more than the balance.
export function selectionDollars(order, selection) {
  const total = selectionCents(order, selection);
  if (total <= 0n) throw new Error(trText('Select the items to pay.'));
  if (total > cents(order.balance_due)) throw new Error(trText('The selected items cost more than the remaining balance. Pay the rest with Custom amount.'));
  return dollars(total);
}

export const selectionItems = selection => [...selection].filter(([, quantity]) => quantity > 0)
  .sort(([a], [b]) => a - b).map(([line_number, quantity]) => ({line_number, quantity}));

// Every line still open, at its full remaining quantity.
export const allRemaining = order => new Map(payableLines(order).map(item => [item.line_number, Number(item.remaining_quantity ?? item.quantity)]));

// "Paid · Card · Büşra" for a fully paid line, "1 of 2 paid · Cash · Yusuf" for a partly paid one.
export function paidNote(item, methodLabel) {
  const paid = Number(item.paid_quantity || 0);
  if (!paid) return '';
  const who = [...new Set((item.payments || []).map(p => [methodLabel(p.method), p.employee_first_name].filter(Boolean).join(' · ')))].join(', ');
  if (paid >= Number(item.quantity)) return who ? trText('Paid · {0}', [who]) : trText('Paid in full');
  return [trText('{0} of {1} paid', [paid, item.quantity]), who].filter(Boolean).join(' · ');
}
