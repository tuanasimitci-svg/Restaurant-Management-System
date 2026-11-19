import test from 'node:test';
import assert from 'node:assert/strict';
import {NEW_CATEGORY,categorySelection,imageUploadFailureMessage,menuCategories,menuItemMatches,resolveCategory} from '../../backend/app/static/js/menu-management.js';

const rows=[
  {item_name:'İskender',item_code:'ISK',category:'  Ana   Yemekler '},
  {item_name:'Mantı',item_code:'MNT',category:'ana yemekler'},
  {item_name:'Ayran',item_code:'AYR',category:'İçecek'},
];

test('category filter matches normalized Turkish category and search text',()=>{
  assert.equal(menuItemMatches(rows[0],'ana yemekler'),true);
  assert.equal(menuItemMatches(rows[1],'ANA YEMEKLER','mantı'),true);
  assert.equal(menuItemMatches(rows[2],'ana yemekler'),false);
  assert.equal(menuItemMatches(rows[2],'','AYR'),true);
});

test('category choices are normalized, deduplicated, and preserve an existing selection',()=>{
  const categories=menuCategories(rows);
  assert.equal(categories.length,2);
  assert.equal(categories.includes('Ana Yemekler'),true);
  assert.equal(categorySelection(categories,' ANA   YEMEKLER '),'Ana Yemekler');
  assert.equal(categorySelection(categories,'Tatlılar'),NEW_CATEGORY);
});

test('category selection supports a new label and enforces normalized 60-character limit',()=>{
  assert.equal(resolveCategory(NEW_CATEGORY,'  Yeni   Kategori  '),'Yeni Kategori');
  assert.equal(resolveCategory(' Ana   Yemekler ',''),'Ana Yemekler');
  assert.throws(()=>resolveCategory(NEW_CATEGORY,'   '),/must not be empty/);
  assert.throws(()=>resolveCategory(NEW_CATEGORY,'x'.repeat(61)),/60 characters/);
  assert.equal(resolveCategory(NEW_CATEGORY,'x'.repeat(60)).length,60);
});

test('image upload failure clearly reports that the existing product record remains',()=>{
  assert.equal(imageUploadFailureMessage(new Error('Dosya boyutu çok büyük.')),
    'The item was saved; the photo could not be uploaded. Dosya boyutu çok büyük.');
});
