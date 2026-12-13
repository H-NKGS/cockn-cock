// 터치로 고르기 (환씨 실기기 보고 2026-12-11): the rules the finger taps of scripts/touch-check.mjs found missing, kept in
// the shared platform/form-pickers.js (the 가상 체험 and the live app load the same file).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../platform/form-pickers.js', import.meta.url), 'utf8');

test('a tap on a field name opens its 고르기 칸, and a tap inside it never reaches the label', () => {
  const guard = source.slice(source.indexOf('function guardLabel'), source.indexOf('function guardLabel') + 400);
  assert.match(guard, /wrapper\.addEventListener\('click', event => event\.preventDefault\(\)\)/);
  assert.match(guard, /field\.addEventListener\('click', event => \{\s*event\.preventDefault\(\);\s*event\.stopPropagation\(\);\s*open\(\);/);
  // Both kinds call it: the list button (opens it) and the 둘·셋 중 고르기 cells (focus the chosen cell).
  assert.equal(source.match(/guardLabel\(field, wrapper, \(\)/g).length, 2);
  assert.match(source, /guardLabel\(field, wrapper, \(\) => \{\s*if \(trigger\.disabled\) return;\s*if \(popup\.matches\(':popover-open'\)\) return trigger\.focus\(\);\s*trigger\.click\(\);/);
});

test('a 고르기 칸 reads its field again when the field or its fieldset is turned on or off', () => {
  assert.equal(source.match(/refreshers\.set\(field, refresh\)/g).length, 2);
  assert.match(source, /attributeFilter: \['disabled', 'readonly'\]/);
  assert.match(source, /if \(record\.type === 'attributes'\) refreshWithin\(record\.target\)/);
});
