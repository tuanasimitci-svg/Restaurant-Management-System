export const NEW_CATEGORY = '__new_category__';

export function normalizeCategory(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

// The one menu category order used by every category list (menu filter, tabs and form, order composer).
// Older shared-database names sort in the place of their current name. Categories not listed come
// before Drinks in alphabetical order; Drinks is always last.
export const CATEGORY_ORDER = ['Soups', 'Starters', 'Salads', 'Grills', 'Pide', 'Desserts', 'Drinks'];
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
  if (!normalized || normalized.length > 60) throw new Error('Category must not be empty or longer than 60 characters.');
  return normalized;
}

export function menuItemMatches(row, selectedCategory, search = '') {
  const category = normalizeCategory(selectedCategory).toLocaleLowerCase('en-US');
  const query = String(search).trim().toLocaleLowerCase('en-US');
  const itemCategory = normalizeCategory(row.category).toLocaleLowerCase('en-US');
  const searchable = `${row.item_name} ${row.item_code} ${row.category}`.toLocaleLowerCase('en-US');
  return (!category || category === itemCategory) && (!query || searchable.includes(query));
}

export function imageUploadFailureMessage(error) {
  const detail = error instanceof Error && error.message ? ` ${error.message}` : '';
  return `The item was saved; the photo could not be uploaded.${detail}`;
}
