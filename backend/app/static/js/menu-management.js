import {t as trText,language,itemName} from './i18n.js';
import {el,icon} from './core.js';
export const NEW_CATEGORY = '__new_category__';

export function normalizeCategory(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

// The one menu category order used by every category list (menu filter, tabs and form, order composer).
// Older shared-database names sort in the place of their current name. Categories not listed come
// before Drinks in alphabetical order; Drinks is always last.
export const CATEGORY_ORDER = ['Soups', 'Starters', 'Salads', 'Local Dishes', 'Grills', 'Pide', 'Desserts', 'Hot Drinks', 'Cold Drinks', 'Soft Drinks', 'Drinks'];
const LEGACY_CATEGORY = {starter: 'Starters', main: 'Grills', dessert: 'Desserts', drink: 'Drinks'};
const categoryKey = value => normalizeCategory(value).toLocaleLowerCase('en-US');
export function categoryRank(value) {
  const key = categoryKey(value), name = LEGACY_CATEGORY[key] || value;
  const index = CATEGORY_ORDER.findIndex(item => categoryKey(item) === categoryKey(name));
  return index >= 0 ? index : CATEGORY_ORDER.length - 1.5;
}
export function compareCategories(a, b) {
  return categoryRank(a) - categoryRank(b) || normalizeCategory(a).localeCompare(normalizeCategory(b), 'en');
}

export function menuCategories(rows) {
  const unique = new Map();
  for (const row of rows) {
    const value = normalizeCategory(row.category);
    const key = value.toLocaleLowerCase('en-US');
    if (value && !unique.has(key)) unique.set(key, value);
  }
  return [...unique.values()].sort(compareCategories);
}

export function categorySelection(categories, currentCategory) {
  const normalized = normalizeCategory(currentCategory);
  const match = categories.find(value => value.toLocaleLowerCase('en-US') === normalized.toLocaleLowerCase('en-US'));
  return match ?? NEW_CATEGORY;
}

export function resolveCategory(selection, customCategory) {
  const normalized = normalizeCategory(selection === NEW_CATEGORY ? customCategory : selection);
  if (!normalized || normalized.length > 60) throw new Error(trText('Category must not be empty or longer than 60 characters.'));
  return normalized;
}

export function menuItemMatches(row, selectedCategory, search = '') {
  const category = normalizeCategory(selectedCategory).toLocaleLowerCase('en-US');
  const query = String(search).trim().toLocaleLowerCase('en-US');
  const itemCategory = normalizeCategory(row.category).toLocaleLowerCase('en-US');
  // Either language's name finds the product; Turkish letters fold the same way in both.
  const searchable = searchText(`${row.item_name} ${row.item_name_tr ?? ''} ${row.item_code} ${row.category} ${categoryLabel(row.category)}`);
  return (!category || category === itemCategory) && (!query || searchable.includes(searchText(query)));
}

export const searchText = value => String(value ?? '').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');

export function imageUploadFailureMessage(error) {
  const detail = error instanceof Error && error.message ? ` ${error.message}` : '';
  return trText("The item was saved; the photo could not be uploaded.{0}", [detail]);
}

// Display aliases only: never change a stored category, API filter value or item code.
const categoryAliasKey=value=>normalizeCategory(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').toLowerCase();
const DISPLAY_CATEGORIES={starter:'Starters',starters:'Starters',baslangic:'Starters',baslangiclar:'Starters','ara sicaklar':'Starters',main:'Main Dishes','main course':'Main Dishes','main dishes':'Main Dishes','ana yemek':'Main Dishes','ana yemekler':'Main Dishes',dessert:'Desserts',desert:'Desserts',desserts:'Desserts',tatlilar:'Desserts',drink:'Drinks',drinks:'Drinks',icecekler:'Drinks',beverages:'Drinks',soups:'Soups',corbalar:'Soups',salads:'Salads',salatalar:'Salads',grills:'Grills',izgaralar:'Grills',pide:'Pide',pideler:'Pide','hot drinks':'Hot Drinks','sicak icecekler':'Hot Drinks','cold drinks':'Cold Drinks','soguk icecekler':'Cold Drinks','soft drinks':'Soft Drinks','gazli icecekler':'Soft Drinks','local dishes':'Local Dishes','yoresel yemekler':'Local Dishes'};
export function categoryLabel(value){
 const raw=normalizeCategory(value),canonical=DISPLAY_CATEGORIES[categoryAliasKey(raw)]||raw;
 // Retain existing English labels in the default language for backward compatibility.
 return language()==='tr'?trText(canonical):raw;
}
export function safeMenuImageUrl(value){
 if(typeof value!=='string'||!/^uploads\/menu\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp|gif)$/i.test(value))return null;
 return '/static/'+value;
}
export function menuMedia(product,{compact=false}={}){
 const placeholder=el('span',{className:'menu-photo-fallback','aria-label':trText('No photo')},icon('image'),el('small',{},trText('No photo')));
 const box=el('div',{className:compact?'menu-photo is-compact':'menu-photo'},placeholder);
 const src=safeMenuImageUrl(product.image_path);
 if(src){const image=el('img',{src,alt:itemName(product)||trText('Item'),loading:'lazy',decoding:'async',onload:()=>{placeholder.hidden=true;},onerror:event=>{event.target.hidden=true;placeholder.hidden=false;}});box.append(image);}
 return box;
}
