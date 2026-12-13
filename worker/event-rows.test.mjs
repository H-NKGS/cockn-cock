// 일정 목록 줄 단순화 (환씨 결정 2026-12-11, FLOW.md 22): a row in the 일정 tab, the members' 일정 and the 달력 rows is
// 제목 / 날짜 시간 · 장소 / 딱지 — nothing after the tag (no 마무리 단계, no 참석·불참, no 응답 완료·대기·취소됨), and no
// 투표 없음 tag in a list (that event's row is two lines; its head still says 투표 없음). Live and demo alike.
// Read from the source: views.mjs needs the built shuttlecock module (menu.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as label from './public/member-label.mjs';

const body = (source, start) => {
  const from = source.indexOf(start);
  assert(from >= 0, `${start} is there`);
  return source.slice(from, source.indexOf('\n}', from));
};

test('a row is title, when and where, and its tag alone', async () => {
  const views = await readFile('worker/public/views.mjs', 'utf8');
  // The grey words after the tag are gone with their helpers.
  for (const name of ['boxLine', 'wrapupStep', 'taggedLine']) assert.equal(name in label, false, `${name} is gone`);
  assert.match(body(views, 'function boxRowLine'), /box === 'today' \? '' : statusTag\(/);
  assert.match(body(views, 'function statusTag'), /status === 'novote'\) return ''/);
  assert.match(body(views, 'export function eventRow'), /statusTag\(event, status, now\)\);/);
  assert.match(body(views, 'function memberEventRow'), /const line = memberTag\(event\);/);
  assert.doesNotMatch(views, /\brow: '(응답 완료|취소됨|일정 안내)'/);
  // The demo does the same (app.js boxRowLine and statusTag, screens.js eventRow, share.js eventRow).
  const app = await readFile('app.js', 'utf8');
  assert.match(body(app, '  function boxRowLine'), /box === 'today' \? '' : statusTag\(/);
  assert.match(body(app, '  function statusTag'), /status === 'novote'\) return ''/);
  const screens = await readFile('screens.js', 'utf8');
  assert.match(body(screens, '    function eventRow'), /statusTag\(event, status\)\);/);
  const share = await readFile('share.js', 'utf8');
  assert.match(share, /const line = tag\(event\);/);
  assert.doesNotMatch(share, /\brow: '(응답 완료|취소됨|일정 안내)'/);
  // The head keeps 투표 없음 (stageTag), and the list tags keep their time left.
  assert.match(label.stageTag('novote'), />투표 없음</);
  assert.match(label.rowTag('voting', { deadline: '2026-11-30T15:30' }, { day: '2026-11-26', minute: '2026-11-26T12:00' }), /투표 중<span class="tag-dot"> · <\/span>4일 남음/);
});
