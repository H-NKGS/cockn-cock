import assert from 'node:assert/strict';
import { test } from 'node:test';
import { awaitingVote, eventBoxes, eventStage, eventStatus, flowOrder, koreanNow, memberBox, memberOrder, statusCounts } from './public/flow.mjs';
import { boxLine, boxTitles, deadlineFact, eventWhen, homeTop, rowTag, stageTag, statusLabels } from './public/member-label.mjs';

// FLOW.md 7장의 상황들. 지금은 2026-11-26(목) 12:00, 한국 시각.
const now = { day: '2026-11-26', minute: '2026-11-26T12:00' };
const event = (id, date, fields = {}) => ({
  id, date, time: '10:00', published: true, open: true, deadline: `${date}T09:00`, settled: false, ...fields
});

test('stages come from what is saved', () => {
  assert.equal(eventStage(event('a', '2026-11-29', { published: false }), now), 'draft');
  // 투표 대기 is gone (환씨 결정 2026-12-11, FLOW.md 21): a published vote that is not open is 투표 마감.
  assert.equal(eventStage(event('a', '2026-11-29', { open: false }), now), 'closed');
  assert.equal(eventStage(event('a', '2026-11-29'), now), 'voting');
  // 9: the deadline passed while the vote was left open: closed, as members see it.
  assert.equal(eventStage(event('a', '2026-11-29', { deadline: '2026-11-26T11:59' }), now), 'closed');
  assert.equal(eventStage(event('a', '2026-11-26'), now), 'today');
  assert.equal(eventStage(event('a', '2026-11-22'), now), 'wrapup');
  // 8: a confirmed 마무리 ends the flow, whatever the date.
  assert.equal(eventStage(event('a', '2026-11-22', { settled: true }), now), 'done');
  // 10: a cancelled event has left the flow, before or after its day.
  assert.equal(eventStage(event('a', '2026-11-29', { cancelled: true }), now), 'cancelled');
  assert.equal(eventStage(event('a', '2026-11-22', { cancelled: true }), now), 'cancelled');
});

test('the 운영 홈 order: today, a vote closing within a day, wrap-ups oldest first, open votes, drafts, the rest', () => {
  const order = flowOrder([
    event('later-vote', '2026-12-06', { deadline: '2026-12-05T20:00' }),
    event('closing-vote', '2026-11-29', { deadline: '2026-11-27T09:00' }),
    event('draft', '2026-12-13', { published: false }),
    event('wrapup-new', '2026-11-22'),
    event('today', '2026-11-26'),
    event('wrapup-old', '2026-11-15'),
    event('done', '2026-11-08', { settled: true }),
    event('closed', '2026-11-28', { deadline: '2026-11-26T08:00' }),
    event('cancelled', '2026-11-27', { cancelled: true }),
    event('cancelled-past', '2026-11-20', { cancelled: true, pinnedAt: 5 }),
  ], now).map(item => item.id);
  assert.deepEqual(order, ['today', 'closing-vote', 'wrapup-old', 'wrapup-new', 'later-vote', 'draft', 'closed']);
});

test('two open votes in one week both show, the earlier deadline first (1)', () => {
  const order = flowOrder([
    event('sunday', '2026-11-29', { deadline: '2026-11-28T20:00' }),
    event('wednesday', '2026-12-02', { deadline: '2026-11-28T18:00' }),
  ], now).map(item => item.id);
  assert.deepEqual(order, ['wednesday', 'sunday']);
});

test('every draft shows, not only the earliest (6)', () => {
  const order = flowOrder([
    event('draft-2', '2026-12-13', { published: false }),
    event('draft-1', '2026-12-06', { published: false }),
  ], now).map(item => item.id);
  assert.deepEqual(order, ['draft-1', 'draft-2']);
});

test('pinned events come first in the order they were pinned, then the rest by urgency (3)', () => {
  const order = flowOrder([
    event('vote', '2026-11-29'),
    event('today', '2026-11-26'),
    event('year-end', '2026-12-13', { published: false, pinnedAt: 200 }),
    event('trip', '2026-12-20', { pinnedAt: 100 }),
    // A confirmed 마무리 leaves the list even if a pin was left on it.
    event('done', '2026-11-08', { settled: true, pinnedAt: 50 }),
  ], now).map(item => item.id);
  assert.deepEqual(order, ['trip', 'year-end', 'today', 'vote']);
});

test('Korean time is nine hours ahead of UTC', () => {
  assert.deepEqual(koreanNow(Date.parse('2026-11-25T15:30:00Z')), { day: '2026-11-26', minute: '2026-11-26T00:30' });
});

// The member's own listing (worker/api.mjs listPublic): canVote, eligible and mySlot are theirs.
const listed = (id, date, fields = {}) => ({
  id, date, time: '10:00', deadline: `${date}T09:00`, canVote: true, eligible: true, mySlot: null, pinnedAt: null, ...fields
});

test('the member home: pinned, today, votes still to answer by deadline, answered votes, then the rest by date (4)', () => {
  const order = memberOrder([
    listed('later', '2026-12-20', { canVote: false }),
    listed('answered', '2026-11-28', { mySlot: 'early' }),
    listed('sunday', '2026-11-29', { deadline: '2026-11-28T20:00' }),
    listed('wednesday', '2026-12-02', { deadline: '2026-11-28T18:00' }),
    listed('today', '2026-11-26', { canVote: false }),
    listed('year-end', '2026-12-13', { canVote: false, pinnedAt: 10 }),
    listed('not-on-roster', '2026-11-30', { eligible: false }),
    listed('rained-off', '2026-11-27', { canVote: false, cancelled: true }),
  ], now).map(item => item.id);
  assert.deepEqual(order, ['year-end', 'today', 'wednesday', 'sunday', 'answered', 'not-on-roster', 'later', 'rained-off']);
});

test('a vote waits for this member only while it is open, they are on its roster and have not answered', () => {
  assert.equal(awaitingVote(listed('a', '2026-11-29')), true);
  assert.equal(awaitingVote(listed('a', '2026-11-29', { mySlot: 'late' })), false);
  assert.equal(awaitingVote(listed('a', '2026-11-29', { eligible: false })), false);
  assert.equal(awaitingVote(listed('a', '2026-11-29', { canVote: false })), false);
});

// 일정 탭 상자 (환씨 결정 2026-12-11): 오늘 → 투표 중 (마감 임박 first) → 마무리할 일정 → 다가오는 일정 (투표 마감, 비공개,
// 투표 없음), empty boxes left out, the nearest date first inside a box; a pinned event keeps its box.
test('the 일정 tab sorts events into four boxes, nearest first and 마감 임박 first in 투표 중', () => {
  const boxes = eventBoxes([
    event('vote-far', '2026-12-13', { deadline: '2026-12-12T20:00' }),
    event('vote-near', '2026-12-06', { deadline: '2026-12-05T20:00', pinnedAt: 3 }),
    event('soon', '2026-11-29', { deadline: '2026-11-27T11:00' }),
    event('closed', '2026-11-28', { deadline: '2026-11-26T08:00' }),
    event('wrapup', '2026-11-22'),
    event('draft', '2026-12-20', { published: false }),
    event('not-open', '2026-12-27', { open: false }),
    event('no-vote', '2026-12-24', { open: false, voteEnabled: false }),
    event('today', '2026-11-26'),
    event('done', '2026-11-08', { settled: true }),
    event('cancelled', '2026-11-27', { cancelled: true }),
  ], now).map(([box, list]) => [box, list.map(item => item.id)]);
  assert.deepEqual(boxes, [['today', ['today']], ['voting', ['soon', 'vote-near', 'vote-far']], ['wrapup', ['wrapup']],
    ['upcoming', ['closed', 'draft', 'no-vote', 'not-open']]]);
  assert.deepEqual(boxes.map(([box]) => boxTitles[box]), ['오늘', '투표 중', '마무리할 일정', '다가오는 일정']);
  // 마감 임박 comes first in 투표 중 even when its day is later.
  const vote = eventBoxes([event('near', '2026-11-28', { deadline: '2026-11-27T20:00' }), event('late-soon', '2026-12-05', { deadline: '2026-11-27T10:00' })], now);
  assert.deepEqual(vote.map(([box, list]) => [box, list.map(item => item.id)]), [['voting', ['late-soon', 'near']]]);
  // 마감 임박 is flowOrder's 24 hours: 2026-11-27T12:00 is in, a minute later is not.
  assert.equal(eventStatus(event('a', '2026-11-29', { deadline: '2026-11-27T12:00' }), now), 'soon');
  assert.equal(eventStatus(event('a', '2026-11-29', { deadline: '2026-11-27T12:01' }), now), 'voting');
  // A vote left open with 투표 받기 off is 투표 없음, not 투표 중.
  assert.equal(eventStatus(event('a', '2026-11-29', { voteEnabled: false }), now), 'novote');
  assert.equal(eventStatus(event('a', '2026-12-20', { published: false }), now), 'draft');
  assert.equal(statusLabels.draft, '비공개');
  assert.equal(eventStatus(event('a', '2026-11-08', { settled: true }), now), null);
});

// 운영 홈 타일 (환씨 결정 2026-12-11): 마감 임박 · 투표 중 · 마무리 중 never count one event twice.
test('the 운영 홈 tiles count each event once', () => {
  const events = [
    event('soon', '2026-11-29', { deadline: '2026-11-27T11:00' }),
    event('vote', '2026-12-06', { deadline: '2026-12-05T20:00' }),
    event('vote-2', '2026-12-13', { deadline: '2026-12-12T20:00' }),
    event('wrapup', '2026-11-22'),
    event('closed', '2026-11-28', { deadline: '2026-11-26T08:00' }),
  ];
  const counts = statusCounts(events, now);
  assert.deepEqual([counts.soon, counts.voting, counts.wrapup], [1, 2, 1]);
  assert.equal(Object.values(counts).reduce((sum, n) => sum + n, 0), events.length);
  const html = homeTop('2026-11-26', [], counts, (box, inner) => `<button data-id="${box}">${inner}</button>`, '', value => value);
  // 마감 임박 and 투표 중 open the 투표 중 box, 마무리 중 the 마무리할 일정 box; each tile has the tag, not a square.
  assert.deepEqual([...html.matchAll(/data-id="(\w+)"/g)].map(match => match[1]), ['voting', 'voting', 'wrapup']);
  assert.match(html, /<span class="home-tile-name"><span class="stage-tag" data-box="soon">마감 임박<\/span><\/span><strong>1개<\/strong>/);
  assert.doesNotMatch(html, /tile-mark/);
});

test('members see a tag only for what they can act on', () => {
  const listed = (fields) => ({ id: 'a', date: '2026-11-29', deadline: '2026-11-28T20:00', canVote: true, ...fields });
  assert.equal(memberBox(listed({}), now), 'voting');
  assert.equal(memberBox(listed({ deadline: '2026-11-26T20:00' }), now), 'soon');
  assert.equal(memberBox(listed({ canVote: false, deadline: '2026-11-26T08:00' }), now), 'closed');
  // A vote not open before its deadline (closed early, or an older row never opened) is 투표 마감 too (FLOW.md 21).
  assert.equal(memberBox(listed({ canVote: false }), now), 'closed');
  assert.equal(memberBox(listed({ canVote: false, voteEnabled: false }), now), null);
  assert.equal(memberBox(listed({ date: '2026-11-26' }), now), null);
  assert.equal(memberBox(listed({ cancelled: true }), now), null);
});

test('a box row says what that state needs', () => {
  const plain = value => value;
  // 줄임 (환씨 결정 2026-12-11): no 미응답, no 마감 date on a row; only 투표 마감's numbers and 마무리 중's 지금 단계 stay.
  for (const box of ['soon', 'voting', 'draft', 'novote']) assert.equal(boxLine(box, { coming: 1, absent: 1, step: '출석 체크 전' }, plain), '');
  assert.equal(boxLine('closed', { coming: 12, absent: 3 }, plain), '참석 12명 · 불참 3명');
  assert.equal(boxLine('wrapup', { late: 2, step: '마무리 기록 전' }, plain), '마무리 기록 전');
  assert.equal(boxLine('today', {}, plain), '출석 체크');
  // 출석 체크 off (FLOW.md 21): the 오늘 row says nothing after the place.
  assert.equal(boxLine('today', { attendance: false }, plain), '');
  // The tag says the time with it (deadlineRemain), one line: 마감 임박 · 22시간 남음, 투표 중 · 4일 남음, 마무리 중 · 1일 지남.
  const tagNow = { day: '2026-11-26', minute: '2026-11-26T12:00' };
  assert.equal(rowTag('soon', { deadline: '2026-11-27T10:00' }, tagNow), '<span class="stage-tag" data-box="soon">마감 임박<span class="tag-dot"> · </span>22시간 남음</span>');
  assert.match(rowTag('voting', { deadline: '2026-11-30T15:30' }, tagNow), />투표 중<span class="tag-dot"> · <\/span>4일 남음<\/span>$/);
  assert.match(rowTag('soon', { deadline: '2026-11-26T12:40' }, tagNow), /40분 남음/);
  assert.match(rowTag('wrapup', { late: 1 }, tagNow), />마무리 중<span class="tag-dot"> · <\/span>1일 지남<\/span>$/);
  for (const box of ['closed', 'draft', 'novote']) assert.doesNotMatch(rowTag(box, { deadline: '2026-11-30T15:30', late: 1 }, tagNow), /tag-dot/);
  assert.match(stageTag('soon'), /<span class="stage-tag" data-box="soon">마감 임박<\/span>/);
  assert.match(stageTag('today'), /TODAY/);
  // 마무리 전 → 마무리 중 (환씨 결정 2026-12-11); the 지금 단계 words keep 전.
  assert.match(stageTag('wrapup'), /<span class="stage-tag" data-box="wrapup">마무리 중<\/span>/);
});

// 적대적 검증 (2026-12-10), 투표 대기 없앰 (환씨 결정 2026-12-11, FLOW.md 21): a vote the organisers closed before its
// deadline (voteClosed) and an older row never opened are both 투표 마감 in tag, 일정 tab box and head; no 투표 대기 tag.
test('a vote not open before its deadline is 투표 마감 in tag, box and head, never 투표 대기', () => {
  const at = Date.parse(`${now.minute}:00+09:00`);
  const waiting = event('waiting', '2026-12-13', { open: false, deadline: '2026-12-12T20:00' });
  assert.equal(eventStatus(waiting, now), 'closed');
  assert.equal(stageTag('waiting'), '');
  assert.equal(deadlineFact(waiting, waiting.deadline, at), '투표 마감');
  const open = event('open', '2026-12-13', { deadline: '2026-12-12T20:00' });
  assert.match(deadlineFact(open, open.deadline, at), /^마감 12월 12일 \(토\) 20:00 · \d+일 남음$/);
  const early = event('early', '2026-12-13', { open: false, voteClosed: true, deadline: '2026-12-12T20:00' });
  assert.equal(eventStatus(early, now), 'closed');
  assert.match(stageTag(eventStatus(early, now)), />투표 마감</);
  assert.equal(deadlineFact(early, early.deadline, at), '투표 마감');
  assert.deepEqual(eventBoxes([early, waiting], now).map(([box, list]) => [box, list.map(item => item.id)]), [['upcoming', ['early', 'waiting']]]);
  assert.equal(memberBox({ id: 'early', date: '2026-12-13', deadline: '2026-12-12T20:00', canVote: false, voteClosed: true }, now), 'closed');
  // A passed deadline reads 투표 마감 whether or not the vote is still marked open.
  assert.equal(deadlineFact(open, '2026-11-20T10:00', at), '투표 마감');
});

test('an empty 운영 홈 tile is not a link', () => {
  const html = homeTop('2026-11-26', [], { voting: 2 }, (box, inner) => `<button data-id="${box}">${inner}</button>`, '', value => value);
  assert.match(html, /<button data-id="voting">/);
  assert.doesNotMatch(html, /data-id="soon"|data-id="wrapup"/);
  assert.equal((html.match(/<div class="home-tile home-tile-empty">/g) ?? []).length, 2);
});

// 일정 줄 둘째 줄 (환씨 결정 2026-12-11): "날짜 시간 · 장소", the "·" held to the part before it so a wrapped line never
// starts with it; the 운영진 and the members' rows share it.
test("a row's date line keeps its dot with the part before it", () => {
  assert.equal(eventWhen('2026-11-26', '19:00', '예시 체육관', '', '번개'),
    '<span class="event-when"><time datetime="2026-11-26T19:00">11월 26일 (목) 19:00</time>&nbsp;· 예시 체육관&nbsp;· 번개</span>');
  assert.equal(eventWhen('2026-11-26', '19:00'), '<span class="event-when"><time datetime="2026-11-26T19:00">11월 26일 (목) 19:00</time></span>');
});
