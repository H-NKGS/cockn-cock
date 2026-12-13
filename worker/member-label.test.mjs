import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deadlineLeft, refreshDeadlines, voteStatusBody, voteStatusLine, newVoteOptions, voteOptionsEditor, noneLabel, noneCells, voteSlots, optionLabel } from './public/member-label.mjs';

// 마감 한 줄 (사용자 결정 2026-12-09): how long is left, in Korean time, at each edge.
test('the 마감 line says days, hours, minutes and 투표 마감 at their edges in Korean time', () => {
  const deadline = '2026-11-28T15:30';
  const at = Date.parse('2026-11-28T15:30:00+09:00');
  const minute = 60_000;
  const left = ms => deadlineLeft(deadline, at - ms);
  assert.deepEqual(left(3 * 24 * 60 * minute + 5 * minute), { text: '마감 3일 남음', soon: false });
  assert.deepEqual(left(47 * 60 * minute), { text: '마감 1일 남음', soon: false });
  assert.deepEqual(left(24 * 60 * minute), { text: '마감 1일 남음', soon: false });
  assert.deepEqual(left(23 * 60 * minute + 59 * minute), { text: '마감 23시간 남음', soon: true });
  assert.deepEqual(left(60 * minute), { text: '마감 1시간 남음', soon: true });
  assert.deepEqual(left(59 * minute), { text: '마감 59분 남음', soon: true });
  assert.deepEqual(left(30_000), { text: '마감 1분 남음', soon: true });
  assert.deepEqual(left(0), { text: '투표 마감', soon: false });
  assert.deepEqual(left(-minute), { text: '투표 마감', soon: false });
  // 15:30 in Seoul is 06:30 UTC, whatever the device's own zone.
  assert.equal(deadlineLeft(deadline, Date.parse('2026-11-28T06:00:00Z')).text, '마감 30분 남음');
});

test('the 마감 line is a text button; a closed vote says 투표 마감 and is not refreshed', () => {
  const escape = value => String(value);
  const now = Date.parse('2026-11-28T12:30:00+09:00');
  const open = voteStatusLine('e1', 20, '2026-11-28T15:30', true, now, '›', escape);
  assert.match(open, /^<button type="button" class="vote-status" data-action="vote-status" data-id="e1"/);
  assert.match(open, /<span>20명 참여<\/span><span aria-hidden="true">·<\/span><span class="vote-left" data-deadline="2026-11-28T15:30" data-soon>마감 3시간 남음<\/span>›<\/button>$/);
  const closed = voteStatusLine('e1', 3, '2026-11-30T15:30', false, now, '›', escape);
  assert.match(closed, /<span class="vote-left">투표 마감<\/span>/);
  // Every minute: the text moves on and, past the deadline, stops being refreshed.
  const node = { textContent: '마감 3시간 남음', dataset: { deadline: '2026-11-28T15:30' }, attributes: new Set(['data-soon', 'data-deadline']),
    toggleAttribute(name, on) { if (on) this.attributes.add(name); else this.attributes.delete(name); },
    removeAttribute(name) { this.attributes.delete(name); } };
  const root = { querySelectorAll: () => (node.attributes.has('data-deadline') ? [node] : []) };
  refreshDeadlines(root, Date.parse('2026-11-28T15:00:00+09:00'));
  assert.equal(node.textContent, '마감 30분 남음');
  refreshDeadlines(root, Date.parse('2026-11-28T15:31:00+09:00'));
  assert.equal(node.textContent, '투표 마감');
  assert.deepEqual([...node.attributes], []);
});

test('투표 현황 shows names only when the server sent them, and the exact deadline', () => {
  const escape = value => String(value);
  const counts = voteStatusBody({ groups: [{ slot: 'o1', label: '선발', count: 10 }, { slot: 'o2', label: '후발', count: 0 }, { slot: 'no', count: 2 }], silent: 4, deadline: '2026-11-28T15:30' }, escape);
  assert.match(counts, /<section class="name-box"><h3 class="name-group">선발 10명<\/h3><\/section><section class="name-box"><h3 class="name-group">후발 0명/);
  assert.doesNotMatch(counts, /name-chip/);
  assert.match(counts, /<section class="name-box"><h3 class="name-group">투표 미참여 4명<\/h3><\/section>\s*<p class="vote-status-deadline">/);
  assert.match(counts, /<p class="vote-status-deadline">마감기한: 11월 28일 \(토\) 15:30<\/p>/);
  const named = voteStatusBody({ groups: [{ slot: 'o1', label: '선발', count: 1, people: [{ name: '가상 회원', gender: 'male', lunch: true }] }], silent: 0, deadline: '2026-11-28T15:30' }, escape);
  assert.match(named, /<span class="name-chip"><strong class="member-label" data-gender="male">가상 회원<span class="sr-only">, 남성<\/span><\/strong><span class="name-notes"><small class="name-note">식사<\/small><\/span><\/span>/);
  assert.doesNotMatch(named, /<button/);
});

// 숫자 칸 (환씨 실기기 아이폰 점검 2026-12-09): 한글, letters, signs, a dot and an exponent go; the digits stay in order.
test('a number field keeps only digits', async () => {
  const { keepDigits, numberRangeProblem, cleanNumberField } = await import('./public/member-label.mjs');
  assert.deepEqual(keepDigits('ㄱ가a1-2.3e'), { value: '123', caret: 3 });
  // The cursor stays after what was typed before it (here between 1 and 2), not at the end.
  assert.deepEqual(keepDigits('1가2', 2), { value: '12', caret: 1 });
  // 전화번호 keeps "-".
  assert.equal(keepDigits('010-12가34', undefined, /[0-9-]/).value, '010-1234');
  assert.equal(numberRangeProblem('', '0', '10'), '');
  assert.equal(numberRangeProblem('11', '0', '10'), '0부터 10까지 입력해 주세요.');
  assert.equal(numberRangeProblem('0', '1', null), '1 이상으로 입력해 주세요.');
  // 게스트 비용: 100원 단위.
  assert.equal(numberRangeProblem('5050', '0', '1000000', '100', '원'), '100원 단위로 입력해 주세요.');
  assert.equal(numberRangeProblem('5000', '0', '1000000', '100', '원'), '');
  // The field itself, as app.mjs and app.js run it on input.
  const field = (inputMode, type = 'text') => ({ inputMode, type, value: 'ㄱ가a1-2.3e', selectionStart: 10, min: '0', max: '10000000', validity: '',
    hasAttribute(name) { return name === 'min' || name === 'max'; }, dataset: {}, getAttribute(name) { return this[name]; },
    setSelectionRange(start) { this.selectionStart = start; }, setCustomValidity(text) { this.validity = text; } });
  const settle = field('numeric');
  assert.equal(cleanNumberField(settle), true);
  assert.equal(settle.value, '123');
  assert.equal(settle.selectionStart, 3);
  assert.equal(settle.validity, '');
  const phone = field('tel', 'tel');
  cleanNumberField(phone);
  assert.equal(phone.value, '1-23');
  const name = field('text');
  assert.equal(cleanNumberField(name), false);
  assert.equal(name.value, 'ㄱ가a1-2.3e');
});

// 투표 항목 단순화 (환씨 결정 2026-12-13, FLOW.md 17): one list, no 방식 빠르게 고르기. A new event has 참석 and the
// 불참 줄; the 불참 줄 can be renamed or taken out (then no 불참 answer), and an event saved before reads as 불참.
test('the vote list is one list: 참석 then a 불참 줄 that can be renamed or taken out', () => {
  assert.deepEqual(newVoteOptions(), [{ key: 'o1', label: '참석', time: '' }]);
  const split = [{ key: 'o1', label: '선발', time: '09:30' }, { key: 'o2', label: '후발', time: '09:50' }];
  const html = voteOptionsEditor(split, { escape: value => String(value), answered: { no: 2 } });
  assert.doesNotMatch(html, /방식 빠르게 고르기|votePreset|직접 입력|data-segment/);
  assert.match(html, /value="선발"/);
  assert.match(html, /value="09:50"/);
  // The 불참 줄 is a row of the same list, last: a name to change (no time), a × to take it out, its answers counted.
  assert.match(html, /<li class="vote-option vote-option-none" data-none data-answered="2">\s*<input name="voteNone" value="불참" required maxlength="12"[^>]*data-option-label>/);
  assert.match(html, /data-none[^]*<\/li><\/ol>/);
  assert.doesNotMatch(html.slice(html.indexOf('data-none'), html.indexOf('</ol>')), /type="time"/);
  assert.match(html, /data-vote-edit="add-none" hidden>\+ 불참 넣기</);
  assert.match(html, />\+ 항목 추가</);
  assert.doesNotMatch(html, /늘 자동으로|고칠 수 없어요|불참 말고 어떤 항목을/);
  assert.match(html, /불참 줄만 참석으로 세지 않아요\./);
  // Taken out: no row, + 불참 넣기 shown; the template brings back the plain 불참.
  const without = voteOptionsEditor(split, { escape: value => String(value), none: null });
  assert.doesNotMatch(without.replace(/<template[^]*<\/template>/, ''), /data-none/);
  assert.match(without, /data-vote-edit="add-none">\+ 불참 넣기</);
  assert.match(voteOptionsEditor(split, { escape: value => String(value), none: '못 가요' }), /name="voteNone" value="못 가요"/);
  // The event's slots and words follow its 불참 줄.
  const old = { voteOptions: split };
  assert.equal(noneLabel(old), '불참');
  assert.deepEqual(voteSlots(old), ['o1', 'o2', 'no']);
  assert.deepEqual(voteSlots({ ...old, voteNone: null }), ['o1', 'o2']);
  assert.equal(optionLabel({ ...old, voteNone: '못 가요' }, 'no'), '못 가요');
  assert.deepEqual(noneCells(old, 3), [['불참', 3]]);
  assert.deepEqual(noneCells({ ...old, voteNone: null }, 0), []);
  assert.deepEqual(noneCells({ ...old, voteNone: '못 가요' }, 0), [['못 가요', 0]]);
});

// 투표 마감 빠른 선택과 신청 정원 버튼 (환씨 결정 2026-12-10, FLOW.md 19).
test('deadline presets read a saved deadline back, and the stepper shows only while 정원 설정 is on', async () => {
  const { deadlinePresetOf, deadlineFrom, deadlineResult, deadlinePicker, capacityStepper } = await import('./public/member-label.mjs');
  assert.equal(deadlineFrom('2026-12-13', '10:00', 1440), '2026-12-12T10:00');
  assert.equal(deadlineFrom('2026-12-13', '01:00', 180), '2026-12-12T22:00');
  assert.equal(deadlinePresetOf('2026-12-13', '10:00', '2026-12-13T07:00'), '180');
  assert.equal(deadlinePresetOf('2026-12-13', '10:00', '2026-12-12T10:00'), '1440');
  assert.equal(deadlinePresetOf('2026-12-13', '10:00', '2026-12-11T10:00'), '2880');
  assert.equal(deadlinePresetOf('2026-12-13', '10:00', '2026-12-12T15:30'), 'custom');
  assert.equal(deadlineResult('2026-12-12T10:00'), '12월 12일 (토) 10:00에 마감돼요');
  const picker = deadlinePicker('1440', '2026-12-12T10:00', '<input name="deadline">');
  assert.match(picker, /<select name="deadlinePreset" data-segment[^>]*>.*3시간 전.*value="1440" selected>하루 전.*이틀 전.*직접/s);
  assert.match(picker, /data-deadline-custom hidden/);
  assert.doesNotMatch(deadlinePicker('custom', '', ''), /data-deadline-custom hidden/);
  // 정원 설정 (환씨 결정 2026-12-13): a check, on only where a 정원 is set; the −·+ and the number only while it is on.
  const on = capacityStepper({ value: 24, help: '정원이 차면 대기로 등록돼요.' });
  assert.match(on, /<input type="checkbox" name="capacityOn" data-stepper-on checked><span id="capacity-label">정원 설정<\/span>/);
  assert.match(on, /<div class="stepper-body" data-stepper-body>/);
  assert.match(on, /name="capacity" value="24"[^>]*inputmode="numeric"/);
  assert.doesNotMatch(on, /disabled|hidden/);
  assert.doesNotMatch(on, /정원 없이 받기/);
  const off = capacityStepper({ name: 'defaultCapacity', label: '기본 신청 정원', value: 20, none: true });
  assert.match(off, /<span id="defaultCapacity-heading">기본 신청 정원<\/span><label class="form-check"><input type="checkbox" name="defaultCapacityOn" data-stepper-on><span/);
  assert.match(off, /data-stepper-body hidden/);
  assert.match(off, /name="defaultCapacity" value="20"[^>]*disabled/);
  // − is off at 1 and + at the limit (적대적 검증 2026-12-10), not just a press that changes nothing.
  const low = capacityStepper({ value: 1 });
  assert.match(low, /data-step="-1"[^>]*disabled/);
  assert.doesNotMatch(low, /data-step="1"[^>]*disabled/);
  const top = capacityStepper({ value: 10000 });
  assert.match(top, /data-step="1"[^>]*disabled/);
  assert.doesNotMatch(top, /data-step="-1"[^>]*disabled/);
  // 일정 수정 with people waiting: turning 정원 설정 off says they are confirmed at once, a 14px form-note shown while off.
  assert.match(capacityStepper({ value: 12, waiting: 3 }), /<small class="form-note" data-stepper-waiting role="status" hidden>대기 3명이 바로 확정돼요\.<\/small>/);
  assert.doesNotMatch(capacityStepper({ value: 12 }), /data-stepper-waiting/);
});
