// Item-based payment math: exact cents from line prices, quantity limits, balance cap, paid notes.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setLanguage} from '../../backend/app/static/js/i18n.js';
import {money, setExchangeRate} from '../../backend/app/static/js/core.js';
import {payableLines, clampSelection, selectionCents, selectionDollars, selectionItems, allRemaining, paidNote} from '../../backend/app/static/js/item-payments.js';

const order = {balance_due: '40.50', items: [
  {line_number: 1, quantity: 2, unit_price: '15.00', paid_quantity: 2, remaining_quantity: 0,
   payments: [{method: 'CARD', employee_first_name: 'Büşra', quantity: 2}]},
  {line_number: 2, quantity: 3, unit_price: '9.50', paid_quantity: 0, remaining_quantity: 3, payments: []},
  {line_number: 3, quantity: 4, unit_price: '4.00', paid_quantity: 1, remaining_quantity: 3,
   payments: [{method: 'CASH', employee_first_name: 'Yusuf', quantity: 1}]}]};
const methods = {CARD: 'Card', CASH: 'Cash'};

test('only lines with something left are payable; a selection is kept inside 0..remaining', () => {
  assert.deepEqual(payableLines(order).map(i => i.line_number), [2, 3]);
  const kept = clampSelection(order, new Map([[1, 1], [2, 9], [3, -2], [99, 1]]));
  assert.deepEqual([...kept], [[2, 3]]);
});

test('the amount is exact cents of unit price x quantity, never floating point', () => {
  const tricky = {balance_due: '1.00', items: [{line_number: 1, quantity: 10, remaining_quantity: 10, unit_price: '0.10'}]};
  assert.equal(selectionCents(tricky, new Map([[1, 3]])), 30n);
  assert.equal(selectionDollars(tricky, new Map([[1, 10]])), '1.00');
  assert.equal(selectionDollars(order, new Map([[2, 2], [3, 1]])), '23.00');
});

test('nothing selected, or items above the balance after amount payments, is refused with a hint', () => {
  assert.throws(() => selectionDollars(order, new Map()), /Select the items to pay/);
  assert.throws(() => selectionDollars({...order, balance_due: '20.00'}, allRemaining(order)), /Pay the rest with Custom amount/);
  assert.equal(selectionDollars(order, allRemaining(order)), '40.50');
});

test('the request lists each selected line once, in line order', () => {
  assert.deepEqual(selectionItems(new Map([[3, 1], [2, 2], [4, 0]])), [{line_number: 2, quantity: 2}, {line_number: 3, quantity: 1}]);
});

test('paid notes say who took the payment, in both languages', () => {
  const label = value => methods[value];
  setLanguage('en');
  assert.equal(paidNote(order.items[0], label), 'Paid · Card · Büşra');
  assert.equal(paidNote(order.items[2], label), '1 of 4 paid · Cash · Yusuf');
  assert.equal(paidNote(order.items[1], label), '');
  setLanguage('tr');
  try {
    assert.equal(paidNote(order.items[0], value => ({CARD: 'Kart'})[value]), 'Ödendi · Kart · Büşra');
    assert.equal(paidNote({...order.items[0], payments: []}, label), 'Ödendi');
  } finally { setLanguage('en'); }
});

test('Turkish shows the selected dollars as lira; the dollar amount itself is unchanged', () => {
  setLanguage('tr'); setExchangeRate('51');
  try {
    const usd = selectionDollars(order, new Map([[2, 1]]));
    assert.equal(usd, '9.50');
    assert.equal(money(usd), '₺484,50');
  } finally { setLanguage('en'); }
});
