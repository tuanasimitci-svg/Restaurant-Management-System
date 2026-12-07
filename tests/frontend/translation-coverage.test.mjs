// Every English text the code asks to translate has a Turkish entry, and Turkish text does not leak into English screens.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {TR} from '../../backend/app/static/js/translations.js';

const root = new URL('../../backend/app/', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');
const scripts = fs.readdirSync(new URL('static/js/', root)).filter(f => f.endsWith('.js') && f !== 'translations.js');
const templates = fs.readdirSync(new URL('templates/', root)).filter(f => f.endsWith('.html'));
const unescape = text => text.replace(/\\(['"\\`])/g, '$1');

export function requestedKeys() {
  const keys = new Map();
  const add = (key, where) => { if (key && !/\$\{/.test(key)) keys.set(key, where); };
  for (const file of scripts) {
    const source = read(`static/js/${file}`);
    // trText('…'), t('…'), and literal labels read through translatedMap/translatedLabels.
    for (const m of source.matchAll(/\b(?:trText|t)\(\s*(['"])((?:\\.|(?!\1).)+?)\1/g)) add(unescape(m[2]), file);
    for (const block of source.matchAll(/translated(?:Map|Labels)\(([\s\S]*?)\)\s*;/g))
      for (const m of block[1].matchAll(/(?:label|:)\s*'((?:\\.|[^'])+)'/g)) if (/^[A-Z]/.test(m[1]) && !/^[A-Z_]+$/.test(m[1])) add(unescape(m[1]), file);
  }
  for (const file of templates) {
    const source = read(`templates/${file}`);
    for (const m of source.matchAll(/\btr\(\s*(['"])((?:\\.|(?!\1).)+?)\1\s*\)/g)) add(unescape(m[2]), file);
    for (const m of source.matchAll(/data-i18n(?:-aria)?="([^"{}]+)"/g)) add(m[1], file);
  }
  return keys;
}

test('every requested English text has a Turkish translation', () => {
  const missing = [...requestedKeys()].filter(([key]) => !(key in TR)).map(([key, file]) => `${file}: ${key}`);
  assert.deepEqual(missing, []);
});

test('English source texts contain no Turkish-only letters, so English screens stay English', () => {
  const turkish = [...requestedKeys().keys()].filter(key => /[çğışöüÇĞİŞÖÜ₺]/.test(key));
  assert.deepEqual(turkish, []);
});

test('Turkish translations are real translations, not English copies, except names that are the same in both', () => {
  const same = new Set(['Menu', 'Pide', 'Status', 'Email', 'TURQUOISE', 'EN', 'TR', 'Ayran', 'Lahmacun', 'Adana Kebab', 'Not', 'Admin', 'Online', 'PIN', 'Takeaway', 'English']);
  const copies = Object.entries(TR).filter(([key, value]) => key === value && /[a-z]{3}/.test(key) && !same.has(key) && !/^\{\d+\}/.test(key));
  assert.deepEqual(copies.map(([key]) => key), []);
});
