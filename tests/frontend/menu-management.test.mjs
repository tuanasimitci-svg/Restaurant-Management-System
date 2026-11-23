import test from 'node:test';
import assert from 'node:assert/strict';
import {NEW_CATEGORY,categorySelection,imageUploadFailureMessage,menuCategories,menuItemMatches,resolveCategory} from '../../backend/app/static/js/menu-management.js';

const rows=[
  {item_name:'Iskender Kebab',item_code:'ISK',category:'  Main   Courses '},
  {item_name:'Manti',item_code:'MNT',category:'main courses'},
  {item_name:'Ayran',item_code:'AYR',category:'Drinks'},
];

test('category filter matches normalized category and search text',()=>{
  assert.equal(menuItemMatches(rows[0],'main courses'),true);
  assert.equal(menuItemMatches(rows[1],'MAIN COURSES','manti'),true);
  assert.equal(menuItemMatches(rows[2],'main courses'),false);
  assert.equal(menuItemMatches(rows[2],'','AYR'),true);
});

test('category choices are normalized, deduplicated, and preserve an existing selection',()=>{
  const categories=menuCategories(rows);
  assert.equal(categories.length,2);
  assert.equal(categories.includes('Main Courses'),true);
  assert.equal(categorySelection(categories,' MAIN   COURSES '),'Main Courses');
  assert.equal(categorySelection(categories,'Desserts'),NEW_CATEGORY);
});

test('category selection supports a new label and enforces normalized 60-character limit',()=>{
  assert.equal(resolveCategory(NEW_CATEGORY,'  New   Category  '),'New Category');
  assert.equal(resolveCategory(' Main   Courses ',''),'Main Courses');
  assert.throws(()=>resolveCategory(NEW_CATEGORY,'   '),/must not be empty/);
  assert.throws(()=>resolveCategory(NEW_CATEGORY,'x'.repeat(61)),/60 characters/);
  assert.equal(resolveCategory(NEW_CATEGORY,'x'.repeat(60)).length,60);
});

test('image upload failure clearly reports that the existing product record remains',()=>{
  assert.equal(imageUploadFailureMessage(new Error('File is too large.')),
    'The item was saved; the photo could not be uploaded. File is too large.');
});
