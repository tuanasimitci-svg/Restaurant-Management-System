import {test} from 'node:test';
import assert from 'node:assert/strict';
import {paymentGroups,selectedPayment,paymentTableHint} from '../../backend/app/static/js/payment-management.js';
test('table URL hints accept only positive safe integers',()=>{
 assert.equal(paymentTableHint('?table_id=9'),'table:9');
 for(const query of ['?table_id=-1','?table_id=0','?table_id=abc','?table_id=9 OR 1=1','?table_id=999999999999999999999',''])assert.equal(paymentTableHint(query),null);
});
const bill=(id,table_id,extra={})=>({order_id:id,table_id,table_number:table_id,status:'BILLED',balance_due:'100.00',...extra});
test('only payable unpaid tables appear, numerically sorted, takeaway last',()=>{
 const groups=paymentGroups([bill(1,12),bill(2,2),bill(3,null),bill(4,1,{status:'OPEN'}),bill(5,3,{status:'CLOSED'}),bill(6,4,{status:'CANCELLED'}),bill(7,5,{balance_due:'0'})]);
 assert.deepEqual(groups.map(g=>g.label),['Masa 2','Masa 12','Paket Siparişler']);
});
test('single bill auto-selects; multiple bills require explicit valid order selection',()=>{
 const groups=paymentGroups([bill(1,2),bill(2,3),bill(3,3)]);
 assert.equal(selectedPayment(groups,'table:2',null).order_id,1);
 assert.equal(selectedPayment(groups,'table:3',null),null);
 assert.equal(selectedPayment(groups,'table:3',3).order_id,3);
 assert.equal(selectedPayment(groups,'table:3',1),null);
 assert.equal(selectedPayment(groups,'table:99',1),null);
});
