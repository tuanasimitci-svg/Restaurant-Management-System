import {test} from 'node:test';
import assert from 'node:assert/strict';
import {filterOrders,basketItems,previewTotal,orderPayload,orderCategory,orderCategories,editPayload,editPreview} from '../../backend/app/static/js/order-management.js';
import {menuCategories} from '../../backend/app/static/js/menu-management.js';

test('edit preview preserves captured price and payload cannot alter line identity',()=>{
 const order={items:[{line_number:1,menu_item_id:99,quantity:2,unit_price:'10.00'}]};
 const quantities=new Map([[1,3]]),additions=new Map([[2,2]]);
 assert.equal(editPreview(order,quantities,[{menu_item_id:2,is_available:1,current_price:'25.00'}],additions),'80.00');
 const payload=editPayload(order,quantities,[],new Map());
 assert.deepEqual(payload.items,[{line_number:1,quantity:3}]);
 assert.equal(payload.expected_items[0].unit_price,'10.00');
 assert.throws(()=>editPayload(order,new Map([[1,0.5]]),[],new Map()));
});

test('actual database categories map to main dishes then drinks then other sections',()=>{
 assert.deepEqual(orderCategories(['DESERT','Drink','Main','Starter','Dessert'].map(category=>({category}))),['Starter','Main','Dessert','DESERT','Drink']);
 assert.equal(orderCategory('  Main   course '),'Main course');
 assert.equal(orderCategory('Drinks'),'Drinks');
 assert.equal(orderCategory(''),'Other');
});

const menu=[{menu_item_id:1,item_name:'Çorba',current_price:'0.10',is_available:1},{menu_item_id:2,item_name:'Izgara',current_price:'125.25',is_available:1},{menu_item_id:3,current_price:'10',is_available:0}];
const orders=[{order_id:1,table_number:7,total_amount:'100.00',ordered_at:'2026-10-18T23:59:59'}, {order_id:2,table_number:12,total_amount:'200.00',ordered_at:'2026-10-19T00:00:00'}, {order_id:3,table_number:null,total_amount:'0.00',ordered_at:'2026-10-18T12:00:00'}];
test('ADMIN filters use table numbers, not internal identifiers',()=>{
 assert.deepEqual(filterOrders(orders,{table:'12'}).map(o=>o.order_id),[2]);
 assert.equal(filterOrders(orders,{table:'1'}).length,0);
});
test('total range is exact and inclusive, including zero',()=>{
 assert.deepEqual(filterOrders(orders,{minimum:'100',maximum:'200'}).map(o=>o.order_id),[1,2]);
 assert.deepEqual(filterOrders(orders,{maximum:'0'}).map(o=>o.order_id),[3]);
 assert.throws(()=>filterOrders(orders,{minimum:'200',maximum:'100'}));
 assert.throws(()=>filterOrders(orders,{minimum:'1e3'}));
});
test('date range includes the final day and can combine with table/amount',()=>{
 assert.deepEqual(filterOrders(orders,{start:'2026-10-18',end:'2026-10-18'}).map(o=>o.order_id),[1,3]);
 assert.deepEqual(filterOrders(orders,{start:'2026-10-18',end:'2026-10-19',table:'12',minimum:'200'}).map(o=>o.order_id),[2]);
 assert.throws(()=>filterOrders(orders,{start:'2026-10-19',end:'2026-10-18'}));
 assert.equal(filterOrders(orders,{start:'2027-01-01'}).length,0);
});
test('multiple selected products retain their quantities without sending prices',()=>{
 const quantities=new Map([[1,3],[2,2]]);
 assert.deepEqual(basketItems(menu,quantities),[{menu_item_id:1,quantity:3},{menu_item_id:2,quantity:2}]);
 assert.equal(previewTotal(menu,quantities),'250.80');
});
test('empty/unavailable/invalid quantities are rejected',()=>{
 for(const q of [-1,0.5,1000,NaN])assert.throws(()=>basketItems(menu,new Map([[1,q]])));
 assert.throws(()=>basketItems(menu,new Map()));
 assert.throws(()=>basketItems(menu,new Map([[3,1]])));
 assert.throws(()=>basketItems(menu,new Map([[100,1]])));
 assert.deepEqual(basketItems(menu,new Map([[1,0],[2,1]])),[{menu_item_id:2,quantity:1}]);
});
test('table flow infers DINE_IN and keeps customer optional',()=>{
 assert.deepEqual(orderPayload({table_id:9,employee_id:7},menu,new Map([[1,2]]),[]),{table_id:9,employee_id:7,order_type:'DINE_IN',customer_id:null,reservation_id:null,items:[{menu_item_id:1,quantity:2}]});
 assert.equal(orderPayload({employee_id:7},menu,new Map([[1,1]]),[]).order_type,'TAKEAWAY');
});
test('reservation customer is derived and wrong-table booking is rejected',()=>{
 const reservations=[{reservation_id:4,table_id:9,customer_id:6,status:'CONFIRMED'}];
 const data={employee_id:7,table_id:9,reservation_id:4};
 assert.equal(orderPayload(data,menu,new Map([[1,1]]),reservations).customer_id,6);
 assert.throws(()=>orderPayload({...data,table_id:8},menu,new Map([[1,1]]),reservations));
});
test('refreshed menu price changes preview without changing payload shape',()=>{
 const fresh=menu.map(m=>({...m,current_price:'20.00'}));
 assert.equal(previewTotal(fresh,new Map([[1,2]])),'40.00');
 assert.deepEqual(basketItems(fresh,new Map([[1,2]])),[{menu_item_id:1,quantity:2}]);
});

test('menu categories follow the shared order; unknown ones come before Drinks alphabetically',()=>{
 const names=['Drinks','Desserts','Breakfast','Grills','Soups','Starters','Wraps','Pide','Salads'];
 const expected=['Soups','Starters','Salads','Grills','Pide','Desserts','Breakfast','Wraps','Drinks'];
 assert.deepEqual(orderCategories(names.map(category=>({category}))),expected);
 assert.deepEqual(menuCategories(names.map(category=>({category}))),expected);
});

test('older shared-database category names sort in the place of their current names',()=>{
 const legacy=['Drink','Dessert','Main','Starter','Soups','Specials'];
 assert.deepEqual(orderCategories(legacy.map(category=>({category}))),['Soups','Starter','Main','Dessert','Specials','Drink']);
 assert.deepEqual(menuCategories(legacy.map(category=>({category}))),['Soups','Starter','Main','Dessert','Specials','Drink']);
});
