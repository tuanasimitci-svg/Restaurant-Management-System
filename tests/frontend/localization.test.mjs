import fs from 'node:fs';
import {test,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {t,setLanguage,language} from '../../backend/app/static/js/i18n.js';
import {TR} from '../../backend/app/static/js/translations.js';
import {money,cents,dayMonth,durationLabel,setExchangeRate,exchangeRate,paymentDollars,displayAmountInput,percentLabel} from '../../backend/app/static/js/core.js';
import {wholeMoney} from '../../backend/app/static/js/admin-reporting.js';
import {menuCategories,categoryLabel} from '../../backend/app/static/js/menu-management.js';
afterEach(()=>setLanguage('en'));
test('English labels and USD formatting are the default',()=>{setLanguage('en');assert.equal(t('Orders'),'Orders');assert.equal(money('1234.56'),'$1,234.56');});
test('Turkish translates navigation, staff and operation labels',()=>{setLanguage('tr');for(const [en,tr] of Object.entries({Overview:'Genel Bakış',Tables:'Masalar',Orders:'Siparişler',Reservations:'Rezervasyonlar',Payments:'Ödemeler',Menu:'Menü','Sales reports':'Satış Raporları',Staff:'Çalışanlar',Customers:'Müşteriler','Sign in':'Giriş yap'}))assert.equal(t(en),tr);});
test('English shows dollars; Turkish shows lira at the fixed rate, and stored values and API cents never change',()=>{
 setExchangeRate('42.5');setLanguage('en');assert.equal(money('1787.50'),'$1,787.50');
 setLanguage('tr');assert.equal(money('1787.50'),'₺75.968,75');assert.equal(cents('1234.56'),123456n);assert.equal(cents('12,34'),1234n);
 setExchangeRate('51');});
test('lira is rounded half up to the kuruş; large values stay exact and negatives keep the sign in front',()=>{
 setLanguage('tr');setExchangeRate('51.0001');assert.equal(money('0.01'),'₺0,51');assert.equal(money('0.05'),'₺2,55');
 setExchangeRate('1');assert.equal(money('9007199254740993.01'),'₺9.007.199.254.740.993,01');
 setExchangeRate('51');assert.equal(money('-12.50'),'−₺637,50');});
test('chart labels use the same formatter: whole dollars in English, whole lira in Turkish',()=>{
 setExchangeRate('51');setLanguage('tr');assert.equal(wholeMoney('1234.50'),'₺62.960');setLanguage('en');assert.equal(wholeMoney('1234.50'),'$1,235');});
test('a manager rate must be positive with at most four decimals',()=>{
 assert.throws(()=>setExchangeRate('0'));assert.throws(()=>setExchangeRate('-3'));assert.throws(()=>setExchangeRate('51.12345'));assert.throws(()=>setExchangeRate('abc'));
 setExchangeRate('42,50');assert.equal(exchangeRate(),'42.5000');setExchangeRate('51');});
test('a lira payment is converted to dollars (2 decimals) and never leaves a 1-cent leftover or exceeds the balance',()=>{
 setLanguage('tr');setExchangeRate('51');
 assert.equal(paymentDollars('510','20.00'),'10.00');
 assert.equal(paymentDollars('1.020,00','20.00'),'20.00');
 assert.equal(paymentDollars('100','20.00'),'1.96');
 // Within one cent of the remaining balance: exactly the balance, so the bill closes.
 assert.equal(paymentDollars('1019,40','20.00'),'20.00');assert.equal(paymentDollars('1020,60','20.00'),'20.00');
 // Paying the rest after a partial lira payment closes the bill exactly.
 const first=paymentDollars('333','20.00');assert.equal(first,'6.53');
 const rest=(2000-653)/100;assert.equal(paymentDollars(displayAmountInput(rest.toFixed(2)),rest.toFixed(2)),'13.47');
 assert.throws(()=>paymentDollars('1100','20.00'));assert.throws(()=>paymentDollars('0,10','20.00'));assert.throws(()=>paymentDollars('abc','20.00'));
 setLanguage('en');assert.equal(paymentDollars('12.5','20.00'),'12.50');assert.throws(()=>paymentDollars('20.01','20.00'));
});
test('category names follow the language (menu, Overview and Sales reports share one label)',()=>{
 const tr={Soups:'Çorbalar',Starters:'Ara Sıcaklar',Salads:'Salatalar',Grills:'Izgaralar',Pide:'Pideler',Desserts:'Tatlılar',Drinks:'İçecekler'};
 setLanguage('tr');for(const [en,name] of Object.entries(tr))assert.equal(categoryLabel(en),name);
 setLanguage('en');for(const en of Object.keys(tr))assert.equal(categoryLabel(en),en);});
test('percentages: 66.7% in English, %66,7 in Turkish',()=>{setLanguage('en');assert.equal(percentLabel(2/3),'66.7%');setLanguage('tr');assert.equal(percentLabel(2/3),'%66,7');setLanguage('en');});
test('Turkish date and duration labels keep restaurant timestamps unchanged',()=>{setLanguage('tr');assert.match(dayMonth('2026-12-06'),/Aralık/);assert.equal(durationLabel(82),'1 sa 22 dk');});
test('dynamic messages preserve record names and HTML-looking user text as plain values',()=>{setLanguage('tr');assert.equal(t('Table {0}',[4]),'Masa 4');assert.equal(t('Edit {0}',['<img src=x>'] ),'<img src=x> düzenle');assert.equal(t('Unknown user product name'),'Unknown user product name');});
test('invalid language values are rejected',()=>{assert.throws(()=>setLanguage('de'));assert.throws(()=>setLanguage('<script>'));});
test('all translations retain exactly the source interpolation slots',()=>{for(const [key,tr] of Object.entries(TR)){const slots=s=>[...s.matchAll(/\{(\d+)\}/g)].map(m=>m[1]).sort();assert.deepEqual(slots(tr),slots(key),key);}});
test('canonical category values used by the API are not translated',()=>{setLanguage('tr');assert.deepEqual(menuCategories([{category:'Drinks'},{category:'Soups'}]),['Soups','Drinks']);assert.equal(t('Soups'),'Çorbalar');});

test('server and browser use the same complete translation catalog',()=>{assert.deepEqual(TR,JSON.parse(fs.readFileSync(new URL('../../backend/app/translations.json',import.meta.url),'utf8')));});

test('one symbol per language: $ only in English, ₺ only in Turkish',()=>{
 setExchangeRate('51');
 for(const [lang,sign,other] of [['en','$','₺'],['tr','₺','$']]){setLanguage(lang);
  for(const value of ['0','27','1787.5','-430','9999999.99']){const shown=money(value);assert.ok(shown.includes(sign),shown);assert.equal(shown.includes(other),false,shown);}
  assert.ok(wholeMoney('6120.4').includes(sign));}
 setLanguage('en');
});
