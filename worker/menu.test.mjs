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

// 일정 단계 화면 공통 뼈대 (사용자 결정 2026-12-09): the vote link copy sits at the top of the event menu, not as a
// big button in the 참석 투표 tab; the three tabs open on the same summary shape (DESIGN.md 일정 단계 화면 공통 뼈대).
test('event stages share one frame', async () => {
  const views = await readFile('worker/public/views.mjs', 'utf8');
  const menu = body(views, 'export function eventMenu');
  const firstButton = menu.indexOf("button('");
  assert.equal(menu.indexOf("button('투표 링크 복사', 'copy-vote-link'"), firstButton, 'the menu starts with the vote link copy');
  assert.doesNotMatch(body(views, 'export function voteShareAction'), /copy-vote-link/, 'the vote tab has no copy button');
  assert.match(body(views, 'export function attendanceSummary'), /class="vote-total"/, 'attendance opens on the summary shape');
  assert.match(body(views, 'export function settlementPanel'), /class="vote-box stage-card"/, 'the settlement opens on the summary shape');
  // 일정 상세의 흰 상자 묶음 (환씨 결정 2026-12-10): the head, the numbers, the guests and 공개 안내 are white boxes, live and demo.
  const screen = body(views, 'export function eventScreen');
  assert.match(body(views, 'function eventHead'), /class="event-head stage-card"/, 'the head is a white box');
  assert.match(screen, /class="vote-box stage-card"/, 'the 참석 투표 numbers are a white box');
  assert.match(body(views, 'export function guestsPanel'), /guest-list stage-card/, 'the guests are a white box');
  const screens = await readFile('screens.js', 'utf8');
  assert.match(screens, /id="att-summary"/, 'the demo attendance has the summary');
  for (const shape of ['class="event-head stage-card"', 'class="vote-box stage-card" aria-label="참석 투표 현황"', 'guest-list stage-card', 'class="vote-cells"'])
    assert(screens.includes(shape) && views.includes(shape), `${shape} on both`);
});

// 공지는 제목 → 날짜 → 본문 (사용자 결정 2026-12-09): the organisers' notice list, live and demo, title line (with 더보기) first.
test('a notice reads title, date, body', async () => {
  const views = await readFile('worker/public/views.mjs', 'utf8');
  const screens = await readFile('screens.js', 'utf8');
  for (const [name, source] of [['live', body(views, 'export function noticesScreen')], ['demo', screens.slice(screens.indexOf('function notices(state)'))]]) {
    const item = source.slice(source.indexOf('<article class="notice-item">'));
    const title = item.indexOf('<h2>'), more = item.indexOf('boxActions('), date = item.indexOf('class="notice-date"'), text = item.indexOf('preserve-lines');
    assert(title >= 0 && title < more && more < date && date < text, `${name}: title and 더보기, then the date, then the body`);
  }
});

// 출석 체크 (사용자 결정 2026-12-09, FLOW.md 13): 출석은 운영진만, 안 누르면 불참. No 불참 확인 and no ⋯ at a row's end; the
// name opens 출석 상세, which holds 줄서기 인정 only; a member off the 참석 명단 has 현장 참석; 미출석, not 미확인.
test('attendance has no 불참 확인', async () => {
  const views = await readFile('worker/public/views.mjs', 'utf8');
  const row = body(views, 'export function attendanceRow');
  assert.doesNotMatch(row, /icon\('more'|불참 확인/, 'no ⋯ and no 불참 확인 on a row');
  assert.match(row, /class="att-name" data-action="attendance"/, 'the name opens 출석 상세');
  assert.match(row, /현장 참석/, 'a member off the list has 현장 참석');
  assert.doesNotMatch(body(views, 'export function attendanceForm'), /'present'|실제 출석/, '출석 상세 has no 실제 출석 choice');
  assert.match(body(views, 'export function attendanceCount'), /미출석/);
  assert.doesNotMatch(views, /미확인만 보기|unmarked:/, 'no 미확인 count');
  const api = await readFile('worker/api.mjs', 'utf8');
  assert.match(api, /present === true \? '출석' : '미출석'/, 'the change log reads 출석 or 미출석');
});
