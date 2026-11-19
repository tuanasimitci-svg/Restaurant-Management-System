export const NEW_CATEGORY = '__new_category__';

export function normalizeCategory(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

// The one menu category order used by every category list (menu filter and form, order composer).
// Categories not listed here come after Tatlılar in alphabetical order; İçecekler is always last.
export const CATEGORY_ORDER = ['Çorbalar', 'Ara Sıcaklar', 'Salatalar', 'Izgaralar', 'Pideler', 'Tatlılar', 'İçecekler'];
const categoryKey = value => normalizeCategory(value).toLocaleLowerCase('tr-TR');
export function categoryRank(value) {
  const index = CATEGORY_ORDER.findIndex(name => categoryKey(name) === categoryKey(value));
  return index >= 0 ? index : CATEGORY_ORDER.length - 1.5;
}
export function compareCategories(a, b) {
  return categoryRank(a) - categoryRank(b) || normalizeCategory(a).localeCompare(normalizeCategory(b), 'tr');
}

export function menuCategories(rows) {
  const unique = new Map();
  for (const row of rows) {
    const value = normalizeCategory(row.category);
    const key = value.toLocaleLowerCase('tr-TR');
    if (value && !unique.has(key)) unique.set(key, value);
  }
  return [...unique.values()].sort(compareCategories);
}

export function categorySelection(categories, currentCategory) {
  const normalized = normalizeCategory(currentCategory);
  const match = categories.find(value => value.toLocaleLowerCase('tr-TR') === normalized.toLocaleLowerCase('tr-TR'));
  return match ?? NEW_CATEGORY;
}

export function resolveCategory(selection, customCategory) {
  const normalized = normalizeCategory(selection === NEW_CATEGORY ? customCategory : selection);
  if (!normalized || normalized.length > 60) throw new Error('Category must not be empty or longer than 60 characters.');
  return normalized;
}

export function menuItemMatches(row, selectedCategory, search = '') {
  const category = normalizeCategory(selectedCategory).toLocaleLowerCase('tr-TR');
  const query = String(search).trim().toLocaleLowerCase('tr-TR');
  const itemCategory = normalizeCategory(row.category).toLocaleLowerCase('tr-TR');
  const searchable = `${row.item_name} ${row.item_code} ${row.category}`.toLocaleLowerCase('tr-TR');
  return (!category || category === itemCategory) && (!query || searchable.includes(query));
}

export function imageUploadFailureMessage(error) {
  const detail = error instanceof Error && error.message ? ` ${error.message}` : '';
  return `The item was saved; the photo could not be uploaded.${detail}`;
}
