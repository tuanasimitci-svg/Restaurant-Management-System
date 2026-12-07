import fs from 'node:fs';
import {test,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {t,setLanguage,language} from '../../backend/app/static/js/i18n.js';
import {TR} from '../../backend/app/static/js/translations.js';
import {money,cents,dayMonth,durationLabel} from '../../backend/app/static/js/core.js';
import {wholeMoney} from '../../backend/app/static/js/admin-reporting.js';
import {menuCategories} from '../../backend/app/static/js/menu-management.js';
afterEach(()=>setLanguage('en'));
test('English labels and USD formatting are the default',()=>{setLanguage('en');assert.equal(t('Orders'),'Orders');assert.equal(money('1234.56'),'$1,234.56');});
test('Turkish translates navigation, staff and operation labels',()=>{setLanguage('tr');for(const [en,tr] of Object.entries({Overview:'Genel Bakış',Tables:'Masalar',Orders:'Siparişler',Reservations:'Rezervasyonlar',Payments:'Ödemeler',Menu:'Menü','Sales reports':'Satış Raporları',Staff:'Çalışanlar',Customers:'Müşteriler','Sign in':'Giriş yap'}))assert.equal(t(en),tr);});
test('Turkish shows US dollars with Turkish separators and changes neither decimal data nor API cents',()=>{setLanguage('tr');assert.equal(money('1234.56'),'$1.234,56');assert.equal(cents('1234.56'),123456n);assert.equal(cents('12,34'),1234n);});
test('integer formatting preserves exact large monetary values and negatives',()=>{setLanguage('tr');assert.equal(money('9007199254740993.01'),'$9.007.199.254.740.993,01');assert.equal(money('-12.50'),'−$12,50');});
test('charts use dollars in both languages with the language\'s separators',()=>{setLanguage('tr');assert.equal(wholeMoney('1234.50'),'$1.235');setLanguage('en');assert.equal(wholeMoney('1234.50'),'$1,235');});
test('Turkish date and duration labels keep restaurant timestamps unchanged',()=>{setLanguage('tr');assert.match(dayMonth('2026-12-06'),/Aralık/);assert.equal(durationLabel(82),'1 sa 22 dk');});
test('dynamic messages preserve record names and HTML-looking user text as plain values',()=>{setLanguage('tr');assert.equal(t('Table {0}',[4]),'Masa 4');assert.equal(t('Edit {0}',['<img src=x>'] ),'<img src=x> düzenle');assert.equal(t('Unknown user product name'),'Unknown user product name');});
test('invalid language values are rejected',()=>{assert.throws(()=>setLanguage('de'));assert.throws(()=>setLanguage('<script>'));});
test('all translations retain exactly the source interpolation slots',()=>{for(const [key,tr] of Object.entries(TR)){const slots=s=>[...s.matchAll(/\{(\d+)\}/g)].map(m=>m[1]).sort();assert.deepEqual(slots(tr),slots(key),key);}});
test('canonical category values used by the API are not translated',()=>{setLanguage('tr');assert.deepEqual(menuCategories([{category:'Drinks'},{category:'Soups'}]),['Soups','Drinks']);assert.equal(t('Soups'),'Çorbalar');});

test('server and browser use the same complete translation catalog',()=>{assert.deepEqual(TR,JSON.parse(fs.readFileSync(new URL('../../backend/app/translations.json',import.meta.url),'utf8')));});

test('no Turkish lira sign in either language, only dollars',()=>{
 for(const lang of ['en','tr']){setLanguage(lang);
  for(const value of ['0','27','1787.5','-430','9999999.99']){const shown=money(value);assert.equal(shown.includes('₺'),false,shown);assert.ok(shown.includes('$'),shown);}
  assert.equal(wholeMoney('6120.4').includes('₺'),false);}
 setLanguage('en');assert.equal(money('1787.5'),'$1,787.50');setLanguage('tr');assert.equal(money('1787.5'),'$1.787,50');
 for(const [key,value] of Object.entries(TR))assert.equal(value.includes('₺'),false,key);
});
