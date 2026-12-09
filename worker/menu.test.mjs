// 메뉴 줄 (사용자 결정 2026-12-09): the rows of a menu in a dialog (.action-menu: 일정·공지·회원 메뉴, 회원 필터) are words
// alone, no icon in front, so every row's words start on one line (DESIGN.md 더보기 메뉴), in the live views and the demo.
// Read from the source: views.mjs needs the built shuttlecock module, which this suite runs before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const body = (source, start) => {
  const from = source.indexOf(start);
  assert(from >= 0, `${start} is there`);
  const end = source.indexOf('\n}\n', from);
  return source.slice(from, end);
};

test('menu rows carry no icon', async () => {
  const views = await readFile('worker/public/views.mjs', 'utf8');
  for (const name of ['export function eventMenu', 'export function noticeMenu', 'export function memberRowMenu', 'export function memberFilterMenu']) {
    assert.doesNotMatch(body(views, name), /icon\(/, `${name} has no icon`);
  }
  const screens = await readFile('screens.js', 'utf8');
  const demoMenus = screens.slice(screens.indexOf("if (dialog.kind === 'member-filter')"), screens.indexOf("'일정 메뉴', `<div class=\"menu-actions action-menu\">"));
  assert(demoMenus.length > 0, 'the demo menus are there');
  assert.doesNotMatch(demoMenus, /symbol:|icon\(/, 'the demo menus have no icon');
});
