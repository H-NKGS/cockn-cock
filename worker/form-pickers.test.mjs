// 터치로 고르기 (환씨 실기기 보고 2026-12-11, 재보고 2026-12-13): the rules the finger taps of scripts/touch-check.mjs and the
// iPhone found missing, kept in the shared platform/form-pickers.js (the 가상 체험 and the live app load the same file).
// scripts/touch-check.mjs taps them in a browser; these read the source, so `npm run live:test` keeps the structure.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../platform/form-pickers.js', import.meta.url), 'utf8');
const pickers = source.slice(0, source.indexOf('// 입력칸 오류 문구'));
const styles = await readFile(new URL('../styles.css', import.meta.url), 'utf8');
const enhance = pickers.slice(pickers.indexOf('  function enhance(field) {'), pickers.indexOf('  function scan(root) {'));

test('a tap on a field name opens its 고르기 칸, and a tap inside it never reaches the label', () => {
  const guard = source.slice(source.indexOf('function guardLabel'), source.indexOf('function guardLabel') + 400);
  assert.match(guard, /wrapper\.addEventListener\('click', event => event\.preventDefault\(\)\)/);
  assert.match(guard, /field\.addEventListener\('click', event => \{\s*event\.preventDefault\(\);\s*event\.stopPropagation\(\);\s*open\(\);/);
  // Both kinds call it: the list button (opens it) and the 둘·셋 중 고르기 cells (focus the chosen cell).
  assert.equal(source.match(/guardLabel\(field, wrapper, \(\)/g).length, 2);
  assert.match(source, /guardLabel\(field, wrapper, \(\) => \{\s*if \(trigger\.disabled\) return;\s*if \(isOpen\(\)\) return trigger\.focus\(\);\s*open\(\);/);
});

test('a 고르기 칸 reads its field again when the field or its fieldset is turned on or off', () => {
  assert.equal(source.match(/refreshers\.set\(field, refresh\)/g).length, 2);
  assert.match(source, /attributeFilter: \['disabled', 'readonly'\]/);
  assert.match(source, /if \(record\.type === 'attributes'\) refreshWithin\(record\.target\)/);
});

// 환씨 실기기 재보고 2026-12-13: in WebKit a popover=auto inside the modal 창 and a <label> came up with every hour and minute
// disabled, or shut before 적용. The list, calendar and hours open as a panel in the page flow, outside any label.
test('the panel is no popover: in the page under its field, outside any <label>', () => {
  assert.doesNotMatch(pickers, /showPopover|hidePopover|popover: 'auto'|:popover-open/);
  assert.match(enhance, /const popup = make\('div', '', \{ class: 'picker-popup', role: 'group', hidden: '' \}\)/);
  // Made in the 고르기 칸's own box, then put under the field's whole row when it opens (placePanel, 2026-12-13).
  assert.match(enhance, /wrapper\.append\(trigger, problem, popup\);\s*field\.after\(wrapper\);/);
  // The label goes before anything is added: a 고르기 칸's <label class="form-field"> becomes a <div> with the same
  // children, and the name is tied by aria-labelledby.
  assert.ok(enhance.indexOf('const title = unlabel(field);') < enhance.indexOf('field.after(wrapper)'));
  const unlabel = pickers.slice(pickers.indexOf('function unlabel'), pickers.indexOf('function nameId'));
  assert.match(unlabel, /document\.createElement\('div'\)/);
  assert.match(unlabel, /label\.replaceWith\(box\)/);
  assert.match(enhance, /popup\.setAttribute\('aria-labelledby', nameId\(title\)\)/);
  assert.match(styles, /\.picker-popup \{\s*\/\*[^]*?\*\/\s*position: relative;/);
  assert.doesNotMatch(styles, /popover-open/);
});

test('the panel closes on 적용, ×, a choice, another field, Esc or a tap outside — never on focus leaving', () => {
  assert.doesNotMatch(enhance, /focusout|blur/);
  assert.doesNotMatch(pickers, /addEventListener\('focusout'/);
  // A tap outside is a click (not a press, so a finger scrolling the 창 does not shut it), outside this 고르기 칸 only.
  assert.match(pickers, /document\.addEventListener\('click', event => \{\s*if \(opened && event\.target instanceof Node && !opened\.wrapper\.contains\(event\.target\) && !opened\.popup\.contains\(event\.target\)/);
  // Opening one closes the other; the hours and minutes only mark a choice, 적용 saves it.
  assert.match(enhance, /if \(opened && opened\.wrapper !== wrapper\) opened\.close\(false\);/);
  assert.match(enhance, /clockChoices\('시', 24, 1, hour, value => \{ hour = value; error\.textContent = ''; refreshClock\(\); \}, 6\)/);
  assert.match(enhance, /clockChoices\('분', 6, 10, minute, value => \{ minute = value; error\.textContent = ''; \}, 0, true\)/);
  assert.match(enhance, /button\('적용', \{ class: 'btn btn-primary picker-apply' \}\)/);
  assert.doesNotMatch(source, /선택 적용/);
  // Esc closes the panel, not the 창 around it.
  assert.match(enhance, /if \(event\.key !== 'Escape'\) return moveWithin\(event\);\s*event\.preventDefault\(\);\s*event\.stopPropagation\(\);\s*close\(\);/);
});

// 환씨 아이폰 실기기 확인 2026-12-13 (#185 배포 뒤): in a 항목 줄's narrow time cell the panel was squeezed — its title one
// letter a line, the 이름 칸 pushed to the middle, three hours in sight. The panel goes under the whole row at the form's
// width, its title one short line, and the hours and minutes are boards of six with nothing to scroll.
test('the panel opens under the whole row at full width, a one-line title, and a 시·분 버튼판', () => {
  const place = enhance.slice(enhance.indexOf('function placePanel'), enhance.indexOf('function heading'));
  assert.match(place, /field\.closest\('\.vote-option'\)/);
  assert.match(place, /if \(row\) \{ row\.append\(popup\); return; \}/);
  assert.match(place, /last\.after\(popup\)/);
  assert.match(enhance, /placePanel\(\);\s*popup\.hidden = false;/);
  assert.match(styles, /\.picker-popup \{[^}]*grid-column: 1 \/ -1;/);
  assert.match(styles, /\.vote-option > \.picker-popup \{ grid-column: 1 \/ -1;/);
  // "참석 시간", or the field's name without (선택); one line, … if long.
  assert.match(enhance, /if \(row\) return `\$\{label \|\| name\.replace\(\/ 시간\.\*\$\/, ''\)\} 시간`;/);
  assert.match(enhance, /header\.append\(make\('strong', heading\(\)\), shut\)/);
  assert.match(styles, /\.picker-heading > strong \{[^}]*white-space: nowrap;/);
  // Six to a row, buttons of 40px, no scrolling list; 00~05 behind 새벽 보기 unless the value is one of them.
  assert.match(styles, /\.picker-clock-options \{ display: grid; grid-template-columns: repeat\(6, minmax\(0, 1fr\)\);/);
  assert.match(styles, /\.picker-clock-options button \{\s*min-height: 40px;/);
  assert.doesNotMatch(styles, /\.picker-clock-options \{[^}]*overflow-y/);
  const clock = pickers.slice(pickers.indexOf('function clockChoices'), pickers.indexOf('function unlabel'));
  assert.match(clock, /'새벽 접기' : '새벽 보기'/);
  // 분은 10·20·30·40·50·00 (환씨 2026-12-13): 00 last; a minute off the steps in its own place.
  assert.match(clock, /const order = value => \(zeroLast && value === '00' \? 60 : Number\(value\)\);/);
  assert.match(clock, /values\.sort\(\(a, b\) => order\(a\) - order\(b\)\)/);
  assert.match(enhance, /clockChoices\('분', 6, 10, minute, [^\n]*, 0, true\);/);
  assert.match(clock, /show\(Boolean\(selected\) && Number\(selected\) < early\)/);
  // 시간 없음 (optional only) beside 적용, 적용 last and the main button.
  assert.match(enhance, /if \(!date && !field\.required\) \{\s*const none = button\('시간 없음', \{ class: 'btn picker-none' \}\);[^]*?actions\.append\(none\);\s*\}\s*actions\.append\(apply\);/);
  // No edges (환씨 2026-12-13, DESIGN.md 1장 6): the 시·분 buttons a pale grey face, the chosen one the lime face; 시간 없음 filled.
  assert.match(styles, /\.picker-clock-options button \{[^}]*border: 0;[^}]*background: var\(--gray-100\);/);
  assert.match(styles, /\.picker-popup :is\(\.picker-option, \.picker-clock-options button\)\[aria-pressed="true"\] \{ background: var\(--field-picked\);/);
  assert.match(styles, /\.picker-none \{ border-color: transparent; background: var\(--gray-100\);/);
});

test('a date-and-time 칸 (투표 마감) goes in two steps: the 달력 folds to one line once a day is chosen', () => {
  assert.match(pickers, /const both = date && time;/);
  assert.match(pickers, /button\('바꾸기', \{ class: 'btn btn-text btn-small picker-date-change'/);
  // A day chosen folds the 달력 and shows the 버튼판; a value already there opens folded.
  assert.match(pickers, /if \(both\) \{\s*fold\(true\);/);
  assert.match(pickers, /fold\(Boolean\(day\)\);/);
  assert.match(pickers, /part\.hidden = !folded;/);
  assert.match(pickers, /summary\.firstChild\.textContent = pickedValue\(day, 'date'\);/);
  assert.match(styles, /\.picker-popup \[hidden\] \{ display: none; \}/);
});
