// 정산 개편 (환씨 결정 2026-12-11, FLOW.md 23): the 정산 글, the 줄서기 label, the three 게스트 비용 choices, the gender
// counts and the 콕 line of each record form. The helpers are shared by the live app and the 가상 체험
// (member-label.mjs, window.clubMemberLabel), so both copy the same 글. All names are made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { settlementForm, settlementText, lineLabel, guestPayChoices, guestPayOf, guestPayFields, guestPayWord, genderCount, stockLine, guestGenderChoices } from './public/member-label.mjs';

const event = { title: '정기 운동', date: '2026-12-14', time: '10:00', place: '가상 체육관' };
const fee = { won: 8000, how: '현장에서' };
const guests = [
  { name: '가상하나', gender: 'male', ...guestPayFields('transfer', fee) },
  { name: '가상둘', gender: 'female', ...guestPayFields('shuttles', fee) },
  { name: '가상셋', gender: '', ...guestPayFields('unpaid', fee) },
];

test('the 정산 글 reads as the club decided, line by line', () => {
  const members = [{ gender: 'male' }, { gender: 'male' }, { gender: 'female' }];
  const stock = { openingShuttles: 12, dayShuttles: 7 };
  assert.equal(settlementText({ clubName: '썬콕19', event, members, guests, stock, courtDonation: 10000 }), [
    '썬콕19 정기 운동 정산',
    '12월 14일 (월) 10:00 / 가상 체육관',
    '회원 출석 3명 (남 2 · 여 1)',
    '게스트 3명 (남 1 · 여 1 · 미입력 1)',
    '게스트 비용: 가상하나 이체 · 가상둘 콕 3개 · 가상셋 미납',
    '콕: 이전 잔여 12개 + 당일 잔여 7개 = 합계 19개',
    '코트 찬조금 10,000원',
  ].join('\n'));
});

test('the 정산 글 leaves out 찬조금 0, the cost line with no guest, and says 참석 응답 기준 with 출석 체크 off', () => {
  const stock = { openingShuttles: 0, dayShuttles: 5 };
  const text = settlementText({ clubName: '썬콕19', event: { ...event, attendanceEnabled: false }, members: [{ gender: 'female' }], guests: [], stock, courtDonation: 0 });
  assert.equal(text, ['썬콕19 정기 운동 정산', '12월 14일 (월) 10:00 / 가상 체육관', '회원 출석 1명 (남 0 · 여 1) · 참석 응답 기준',
    '게스트 0명 (남 0 · 여 0)', '콕: 이전 잔여 0개 + 당일 잔여 5개 = 합계 5개'].join('\n'));
  // Neither 출석 체크 nor 참석 투표: no member line at all.
  assert.doesNotMatch(settlementText({ clubName: '썬콕19', event, members: null, guests: [], stock, courtDonation: 0 }), /회원 출석/);
});

test('줄서기 reads 줄서기 or 대타 · 이름 대신 under the name', () => {
  assert.equal(lineLabel({ recognition: 'direct' }), '줄서기');
  assert.equal(lineLabel({ recognition: 'substitute', substituteFor: { id: 'x', name: '홍길동' } }), '대타 · 홍길동 대신');
  assert.equal(lineLabel({ recognition: 'substitute', substituteFor: '홍길동' }), '대타 · 홍길동 대신');
  assert.equal(lineLabel({ recognition: 'substitute' }), '대타');
  assert.equal(lineLabel({ recognition: 'approved' }), '별도 승인');
  assert.equal(lineLabel({ recognition: null }), '');
});

test('게스트 비용 is 미납 (first and the default), 계좌이체 at the club fee, or 콕 3개, in the fields kept before', () => {
  assert.deepEqual(guestPayChoices.map(([choice]) => choice), ['unpaid', 'transfer', 'shuttles']);
  assert.deepEqual(guestPayFields('transfer', fee), { paid: true, transferWon: 8000, receivedShuttles: null });
  assert.deepEqual(guestPayFields('shuttles', fee), { paid: true, transferWon: null, receivedShuttles: 3 });
  assert.deepEqual(guestPayFields('unpaid', fee), { paid: false, transferWon: null, receivedShuttles: null });
  assert.equal(guestPayOf(null), 'unpaid');
  assert.deepEqual(guests.map(guestPayOf), ['transfer', 'shuttles', 'unpaid']);
  assert.deepEqual(guests.map(guestPayWord), ['이체', '콕 3개', '미납']);
  // An earlier record: 비용 확인 with no amount reads as 이체; with both, 이체 wins.
  assert.equal(guestPayOf({ paid: true }), 'transfer');
  assert.equal(guestPayOf({ paid: true, transferWon: 5000, receivedShuttles: 2 }), 'transfer');
});

test('성별 counts say 미입력 only when someone has none', () => {
  assert.deepEqual(guestGenderChoices(), [['', '미입력'], ['male', '남'], ['female', '여']]);
  assert.equal(genderCount([{ gender: 'male' }, { gender: 'female' }, { gender: 'female' }]), '남 1 · 여 2');
  assert.equal(genderCount([{ gender: 'male' }, {}, { gender: '' }]), '남 1 · 여 0 · 미입력 2');
  assert.equal(genderCount([]), '남 0 · 여 0');
});

test('earlier 정산 records read as they were saved', () => {
  assert.equal(stockLine({ openingShuttles: 17, addedShuttles: 2, usedShuttles: 5, closingShuttles: 14 }), '콕 최종 잔량 14개 (이월 17 + 추가 2 − 사용 5)');
  assert.equal(stockLine({ priorSingles: 2, priorTubes: 1, remainingSingles: 3 }), '콕 이월 5개 + 1타 (이전 2개 + 1타, 당일 잔여 3개)');
  assert.equal(stockLine({ openingShuttles: 3, dayShuttles: 4, closingShuttles: 7 }), '콕: 이전 잔여 3개 + 당일 잔여 4개 = 합계 7개');
});

// The two apps keep the same screens: 콕 2개 is off the 출석 줄 in both, 줄서기 opens the 줄서기 창, the 정산 form keeps the
// fields of an earlier record and asks 이전·당일 잔여콕 for a new one.
test('live and demo show the same 출석 줄, 게스트 창 and 정산 form', async () => {
  const [views, app, screens, demo] = await Promise.all(['./public/views.mjs', './public/app.mjs', '../screens.js', '../app.js']
    .map(path => readFile(new URL(path, import.meta.url), 'utf8')));
  for (const source of [views, screens]) {
    assert.doesNotMatch(source, /'콕 2개'/, '콕 2개 is no longer a check on the row');
    assert.match(source, /att-line-label/);
    assert.match(source, /이전 잔여콕 \(개\)/);
    assert.match(source, /당일 잔여콕 \(개\)/);
    assert.match(source, /이번에 추가 \(개\)/, "an earlier record's 추가·사용 still show");
    assert.match(source, /이전 이월 \(타\)/, 'the first form still shows');
    assert.match(source, /성별 \(선택\)/);
    assert.match(source, /'게스트 비용'/);
  }
  assert.match(app, /lineForm\(/);
  assert.match(screens, /lineForm\(/);
  for (const source of [app, demo]) {
    assert.match(source, /lineChoice\(/);
    assert.match(source, /clear-line/);
  }
});

// 확정 안 된 옛 기록은 새 양식으로 (환씨 확인 2026-12-13): 옛 칸은 확정된 기록에만 남는다.
test('an earlier-form record opens in its own fields only once confirmed; otherwise as 이전·당일 잔여콕', () => {
  const firstForm = { priorSingles: 21, priorTubes: 4, remainingSingles: 6, courtDonation: 0 };
  const addedForm = { openingShuttles: 17, addedShuttles: 2, usedShuttles: 5, closingShuttles: 14, courtDonation: 0 };
  assert.deepEqual(settlementForm({ ...firstForm, confirmed: true }), { kind: 'legacy' });
  assert.deepEqual(settlementForm({ ...addedForm, confirmed: true }), { kind: 'added' });
  // Not confirmed: the 이월 as a count (21 + 4타 = 69개) and 당일 잔여콕 at 0; the carry does not replace what was saved.
  assert.deepEqual(settlementForm({ ...firstForm, confirmed: false }, 99), { kind: 'day', opening: 69, day: 0 });
  assert.deepEqual(settlementForm({ ...addedForm, confirmed: false }, 99), { kind: 'day', opening: 17, day: 0 });
  // A new record, confirmed or not, and no record at all (the carried 합계, or 0).
  assert.deepEqual(settlementForm({ openingShuttles: 75, dayShuttles: 12, confirmed: true }), { kind: 'day', opening: 75, day: 12 });
  assert.deepEqual(settlementForm(null, 23), { kind: 'day', opening: 23, day: 0 });
  assert.deepEqual(settlementForm(null), { kind: 'day', opening: 0, day: 0 });
});

// 줄서기 창의 오류 줄 (환씨 확인 2026-12-13): with no words (before a save), neither the line nor its ! shows.
test('an error line with no words is not drawn', async () => {
  const css = await readFile(new URL('../styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.field-error\[hidden\], \.field-error:empty \{ display: none; \}/);
});
