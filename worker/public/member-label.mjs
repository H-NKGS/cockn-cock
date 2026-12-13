const genders = { '': '미기재', male: '남성', female: '여성', other: '기타' };

// The choices are 남성 and 여성 only (사용자 결정 2026-11-29); a member saved before with none (or 기타) keeps it until one
// is picked, and the name tag still reads it (genders).
export function genderChoices() {
  return [['male', genders.male], ['female', genders.female]];
}

// 급수 (사용자 결정 2026-11-29): S, then A to F; '' is 미기재.
const grades = ['S', 'A', 'B', 'C', 'D', 'E', 'F'];
export function gradeChoices() {
  return [['', '미기재'], ...grades.map(grade => [grade, `${grade}급`])];
}

// What the 회원 명단 and a member's page say under a name: age, 급수 and 소속, in that order (사용자 결정 2026-11-29,
// "46세 · B급 · 썬콕"). The age is this year minus the year of birth (연 나이).
export function memberFacts(member, year) {
  return [member.birthYear ? `${year - member.birthYear}세` : '', member.grade ? `${member.grade}급` : '', member.affiliation ?? ''].filter(Boolean);
}

// 게스트 수정 (50대 사용자 점검 2026-12-09): 급수 is the members' choice (미기재·S~F급) in the organisers' window too; a level
// typed there before is kept as one more choice. A guest a member asked for names them in one read-only line.
export function guestLevelChoices(level = '') {
  const choices = gradeChoices();
  return level && !choices.some(([value]) => value === level) ? [...choices, [level, level]] : choices;
}
export function guestInviter(name) {
  return `${name} (회원이 직접 신청)`;
}

// 성별은 이름표 모양으로만 보인다(사용자 결정 2026-11-27, 색은 2026-11-28): 남성 회색 면·여성 진회색 테두리·기타 점선,
// 미기재는 이름만. 화면에는 이름만 있고, 읽기 프로그램은 이름 뒤에 성별을 듣는다(.sr-only).
export function memberNameTag(member, escape) {
  const gender = Object.hasOwn(genders, member.gender) ? member.gender : '';
  const label = gender ? `<span class="sr-only">, ${genders[gender]}</span>` : '';
  return `<strong class="member-label" data-gender="${gender}">${escape(member.name)}${label}</strong>`;
}

// TODAY inside the first card of both homes (사용자 결정 2026-11-29): a grey TODAY and today's date in the one date shape
// (2026-12-09), the month and day bold ("11월 29일 (일)"). It heads today's event card; with nothing on today it is a card of its
// own: 일정 n개 and a way to the 일정 tab (todayBox). With nothing on today there is no card, only one line on the page
// (사용자 결정 2026-11-29: a card for 일정 없음 alone was too much). That line has no 일정 더 보기: on a 375px phone the
// two need 342px of 311px, and the tab bar right below already goes to 일정. day is today's YYYY-MM-DD (Asia/Seoul).
const weekdays = '일월화수목금토';
export function todayHead(day) {
  return `<p class="today-date"><span class="today-label">TODAY</span> <strong>${Number(day.slice(5, 7))}월 ${Number(day.slice(8, 10))}일</strong> (${weekdays[new Date(`${day}T00:00:00Z`).getUTCDay()]})</p>`;
}
export function todayBox(day, count, more) {
  if (!count) return `<section class="today-line" aria-label="오늘 일정">${todayHead(day).replace('</p>', ' <span class="today-empty">· 일정 없음</span></p>')}</section>`;
  return `<section class="today-card" aria-label="오늘 일정">${todayHead(day)}<p class="today-empty">일정 ${count}개</p>${more}</section>`;
}

// 날짜는 한 모양 (투표·공지 화면 규칙, 사용자 결정 2026-12-09): "11월 29일 (일) 10:00", or "11월 29일 (일)" without a
// time. Every date the 일정·공지 screens show is this one shape: the 일정 rows (운영진 and 회원 alike, under the title),
// the vote card's head, 마감 ("마감 11월 28일 (토) 15:30", whenLabel of the deadline), the notices and TODAY.
// date is YYYY-MM-DD, time HH:MM.
export function whenLabel(date, time = '') {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date ?? ''))) return String(date ?? '');
  return `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일 (${weekdays[new Date(`${date}T00:00:00Z`).getUTCDay()]})${time ? ` ${time}` : ''}`;
}
// The 일정 row's second line, under its title (it was a column of "11.29" over "일 10:00" before 2026-12-09): the date and
// time, then the place (환씨 결정 2026-12-11: "11월 28일 (토) 10:00 · 장소") and the other facts given. Arguments come
// escaped. The "·" holds on to the part before it (a no-break space), so a narrow row never starts a line with it.
export function eventWhen(date, time, ...facts) {
  const rest = facts.filter(Boolean).map(fact => `&nbsp;· ${fact}`).join('');
  return `<span class="event-when"><time datetime="${date}T${time}">${whenLabel(date, time)}</time>${rest}</span>`;
}

// 일정 상태 딱지 (환씨 결정 2026-12-10, 정리 2026-12-11, DESIGN.md 5): a square tag, not a pill, for an event's state
// (flow.mjs eventStatus) — first on the grey line of each row in the 일정 tab's boxes and the 달력 rows, at the head of
// an event, on the 운영 홈 tiles, and on the members' rows only 투표 중, 마감 임박 and 투표 마감 (flow.mjs memberBox).
// 오늘 is the TODAY mark the home already uses. Colour means only 마감 임박, 투표 중 and 마무리 중; the rest are grey.
export const statusLabels = { today: '오늘', soon: '마감 임박', voting: '투표 중', closed: '투표 마감', wrapup: '정산 중', draft: '비공개', novote: '투표 없음' };
// extra: what the tag says after a "·" in the same colour at 400 — "22시간 남음", "1일 지남" (rowTag).
export function stageTag(status, extra = '') {
  if (!statusLabels[status]) return '';
  if (status === 'today') return '<span class="today-label stage-today">TODAY</span>';
  return `<span class="stage-tag" data-box="${status}">${statusLabels[status]}${extra ? `<span class="tag-dot"> · </span>${extra}` : ''}</span>`;
}
// A row's tag (환씨 결정 2026-12-11): 마감 임박 and 투표 중 with the time left (deadlineRemain: n일 from 24 hours, then
// n시간, n분), 마무리 중 with the days since; 투표 마감, 비공개 and 투표 없음 the words alone. facts: { deadline,
// late }; now: { minute } in Korean time (flow.mjs koreanNow).
export function rowTag(status, facts, now) {
  const at = Date.parse(`${now.minute}:00+09:00`);
  const extra = status === 'soon' || status === 'voting' ? deadlineRemain(facts.deadline, at) : status === 'wrapup' ? `${facts.late}일 지남` : '';
  return stageTag(status, extra ?? '');
}
// The 일정 tab's four boxes (flow.mjs eventBoxes): their heads are words and a grey "n개", no tag.
export const boxTitles = { today: '오늘', voting: '투표 중', wrapup: '정산할 일정', upcoming: '다가오는 일정' };

// 운영 홈 윗부분 (환씨 결정 2026-12-10, 딱지 2026-12-11): TODAY, the date at --t1 600, a grey line of today's events
// ("오늘 일정 없음"), then three white tiles — 마감 임박 / 투표 중 / 마무리 중 — each the state's tag (as long as its words)
// over "n개" at --t1 600; 0 is grey. counts is flow.mjs statusCounts, so 투표 중 is the open votes that are not 마감 임박.
// A tile goes to its box on the 일정 tab — 마감 임박 and 투표 중 to 투표 중, 마무리 중 to 마무리할 일정 (tile(box, inner)
// gives the element: a button on the live club, a link in the 가상 체험). Then 새 일정 만들기 across the width.
const tileBox = { soon: 'voting', voting: 'voting', wrapup: 'wrapup' };
export function homeTop(day, todayTitles, counts, tile, newEvent, escape) {
  const date = `${Number(day.slice(5, 7))}월 ${Number(day.slice(8, 10))}일 (${weekdays[new Date(`${day}T00:00:00Z`).getUTCDay()]})`;
  // A tile with nothing in it is not a link (it would only open the top of the 일정 tab): a plain cell, same look.
  const tiles = ['soon', 'voting', 'wrapup'].map(status => (counts[status] ? tile : (_, inner) => `<div class="home-tile home-tile-empty">${inner}</div>`)(tileBox[status], `<span class="home-tile-name">${stageTag(status)}</span><strong${counts[status] ? '' : ' class="tile-zero"'}>${counts[status] ?? 0}개</strong>`));
  return `<section class="home-today" aria-label="오늘"><span class="today-label">TODAY</span><p class="home-today-date">${date}</p>
    <p class="home-today-sub">${todayTitles.length ? todayTitles.map(escape).join(' · ') : '오늘 일정 없음'}</p></section>
    <nav class="home-tiles" aria-label="일정 상태">${tiles.join('')}</nav>${newEvent}`;
}

// The event head's 시계 줄: "마감 12월 12일 (토) 10:00 · 2일 남음" while the vote is open, "투표 마감" once it has passed or
// the vote is not open (closed early, or an older row never opened: 투표 대기 is gone, FLOW.md 21).
export function deadlineFact(event, deadline, now = Date.now()) {
  const [day, time] = String(deadline ?? '').split('T');
  if (!event.open || !deadlineRemain(deadline, now)) return '투표 마감';
  return `마감 ${whenLabel(day, time)} · ${deadlineRemain(deadline, now)}`;
}

// How long a vote has left, for the event head's 시계 줄: "n일 남음" (whole days) from 24 hours on, "n시간 남음", "n분 남음";
// null once it has passed. deadline "YYYY-MM-DDTHH:MM" in Asia/Seoul, now epoch ms.
export function deadlineRemain(deadline, now = Date.now()) {
  const at = Date.parse(`${String(deadline ?? '').slice(0, 16)}:00+09:00`);
  const minutes = Math.floor((at - now) / 60000);
  if (!Number.isFinite(at) || at <= now) return null;
  if (minutes < 60) return `${Math.max(minutes, 1)}분 남음`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}시간 남음`;
  return `${Math.floor(minutes / (24 * 60))}일 남음`;
}


// 마감 한 줄 (사용자 결정 2026-12-09, 말 맞춤 환씨 결정 2026-12-11): under the vote card's buttons, "20명 참여 · 마감 3시간
// 남음 ›" in grey, which opens 투표 현황 (voteStatusBody). How long is left, in Korean time, as the row tags say it
// (deadlineRemain): 24시간 이상 "마감 n일 남음" (whole days, rounded down), 1–24시간 "마감 n시간 남음", under an hour
// "마감 n분 남음" (never 0분), and once it has passed "투표 마감". Within 24 hours (soon) the
// 마감 part is the text colour at 600, never red. deadline is "YYYY-MM-DDTHH:MM" in Asia/Seoul; now is epoch ms.
export function deadlineLeft(deadline, now = Date.now()) {
  const at = Date.parse(`${String(deadline ?? '').slice(0, 16)}:00+09:00`);
  const minutes = Math.floor((at - now) / 60000);
  if (!Number.isFinite(at) || at <= now) return { text: '투표 마감', soon: false };
  return { text: `마감 ${deadlineRemain(deadline, now)}`, soon: minutes < 24 * 60 };
}

// The line itself, a text button like the 응답 명단's "미응답 n명 ›" (arrow: the chevron icon). open: the vote still takes
// answers; a closed or cancelled vote says 투표 마감 whatever its deadline. While it is open the 마감 part carries its
// deadline, so refreshDeadlines can say it again every minute. action: the 가상 체험 opens its dialogs as open-….
// guests: how many guests come (게스트 신청, FLOW.md 14), apart from the members: "20명 참여 · 게스트 3명 · 마감 …" when any.
export function voteStatusLine(id, answered, deadline, open, now, arrow, escape, action = 'vote-status', guests = 0) {
  const left = open ? deadlineLeft(deadline, now) : { text: '투표 마감', soon: false };
  const live = open && left.text !== '투표 마감' ? ` data-deadline="${escape(deadline)}"${left.soon ? ' data-soon' : ''}` : '';
  const dot = '<span aria-hidden="true">·</span>';
  return `<button type="button" class="vote-status" data-action="${action}" data-id="${escape(id)}" aria-haspopup="dialog"><span>${answered}명 참여</span>${dot}${
    guests ? `<span>게스트 ${guests}명</span>${dot}` : ''}<span class="vote-left"${live}>${left.text}</span>${arrow}</button>`;
}

// Every minute the page is shown, and at once when it comes back from hidden (worker/public/app.mjs).
export function refreshDeadlines(root, now = Date.now()) {
  for (const node of root.querySelectorAll('.vote-left[data-deadline]')) {
    const left = deadlineLeft(node.dataset.deadline, now);
    if (node.textContent !== left.text) node.textContent = left.text;
    node.toggleAttribute('data-soon', left.soon);
    if (left.text === '투표 마감') node.removeAttribute('data-deadline');
  }
}

// The notes beside a name in a 명단 (식사, 비활성, 대기 n번), one grey pill each (사용자 결정 2026-12-09, styles.css .name-note).
export function nameNotes(notes, escape) {
  const shown = notes.filter(Boolean);
  return shown.length ? `<span class="name-notes">${shown.map(note => `<small class="name-note">${escape(note)}</small>`).join('')}</span>` : '';
}

// One group of a 명단 창 (선발 n명, 투표 미참여 n명, or the whole 미응답 list): a pale box of its own, the title at its top,
// then the names (사용자 결정 2026-12-09, styles.css .name-box). A dialog with one list has no title in the box.
export function nameBox(title, names = '') {
  return `<section class="name-box">${title ? `<h3 class="name-group">${title}</h3>` : ''}${names}</section>`;
}

// 투표 선택지 (환씨 결정 2026-12-09, 2026-12-13 단순화, FLOW.md 17): an event with 투표 받기 has one list of 항목 — 1~4
// 참석 선택지, each a short name and an optional time, then the 불참 줄. The slots are the options' keys (o1~o4) and 'no';
// a key stays with its option for good, so a renamed option keeps its answers. 참석 is any option, 불참 is 'no': 정원·대기,
// 게스트, 출석, 마무리 and the 반기 집계 only ever ask which of the two. The 불참 줄 (voteNone) is there unless taken out and
// its name can change; without it the event has no 불참 answer and who does not answer is 미참여. A new event starts as
// 참석 + 불참, whatever its kind; one saved as 선발·후발 (0022 included) opens as those rows, 불참 below. The live screens
// and the 가상 체험 both use these; the server keeps the 불참 줄 the same way (worker/api.mjs readOptions).
export const optionKeys = ['o1', 'o2', 'o3', 'o4'];
export const optionLimit = 4;
export const optionLabelLimit = 12;
export const noneDefault = '불참';
// A new event's options (any kind): 참석, with the 불참 줄 (noneLabel) below.
export function newVoteOptions() {
  return [{ key: optionKeys[0], label: '참석', time: '' }];
}
// An event's options, keyed; one saved before 2026-12-09 in the 가상 체험 (earlyTime·lateTime) reads as 선발·후발.
export function voteOptions(event) {
  if (Array.isArray(event?.voteOptions) && event.voteOptions.length) return event.voteOptions;
  if (event?.earlyTime || event?.lateTime) return [{ key: 'o1', label: '선발', time: event.earlyTime ?? '' }, { key: 'o2', label: '후발', time: event.lateTime ?? '' }];
  return [{ key: 'o1', label: '참석', time: '' }];
}
// The 불참 줄's name, or null when the event has none (an event from before 2026-12-13 has the plain 불참).
export function noneLabel(event) {
  return event?.voteNone === undefined ? noneDefault : event.voteNone;
}
export function voteSlots(event) {
  return [...voteOptions(event).map(option => option.key), ...(noneLabel(event) ? ['no'] : [])];
}
// What a choice reads as: "09:30 선발" with a time, "참석" without; 불참 (or its new name) and 미응답 as they are.
export function optionLabel(event, slot) {
  if (slot === 'no') return noneLabel(event) ?? noneDefault;
  if (!slot) return '미응답';
  const option = voteOptions(event).find(item => item.key === slot);
  return option ? (option.time ? `${option.time} ${option.label}` : option.label) : '참석';
}
// The option's name alone ("선발"), for counts and the 출석 명단.
export function optionName(event, slot) {
  if (slot === 'no') return noneLabel(event) ?? noneDefault;
  return voteOptions(event).find(item => item.key === slot)?.label ?? '참석';
}
export function attending(slot) {
  return Boolean(slot) && slot !== 'no';
}
// Everyone coming (every option, waiting aside) from counts {o1..o4, no, …}.
export function comingCount(counts) {
  return optionKeys.reduce((sum, key) => sum + (counts?.[key] ?? 0), 0);
}
// The 불참 cell of a count line ([name, count]): none for an event without the 불참 줄 and no 불참 answer.
export function noneCells(event, count = 0) {
  const name = noneLabel(event);
  return name || count ? [[name ?? noneDefault, count ?? 0]] : [];
}

// 일정 창의 투표 묶음 (FLOW.md 17): one list of 항목. The 참석 선택지 one row each — 이름 (필수, 12자), 시간 (선택), × to take
// it out — then the 불참 줄 (data-none: 이름 only, no time; × takes it out, "+ 불참 넣기" brings it back as 불참), "+ 항목
// 추가" up to four 참석 선택지 (new rows go in above the 불참 줄), and the line that every row but 불참 counts as 참석
// (정원·출석·불참 처리, 적대적 검증 U3). answered: how many answered each key ('no' included); a row with answers keeps its ×
// but says why it stays (form-pickers.js 투표 선택지 편집). The rows are numbered in order (optionKey-0, optionLabel-0,
// optionTime-0 …); the live app and the 가상 체험 read them the same way (voteOptionsFrom, voteNoneFrom).
export function voteOptionRow(option, index, answered, escape, x) {
  const n = answered?.[option.key] ?? 0;
  const name = option.label ? `${option.label} 항목` : `${index + 1}번째 항목`;
  return `<li class="vote-option" data-key="${escape(option.key ?? '')}" data-answered="${n}">
    <input type="hidden" name="optionKey-${index}" value="${escape(option.key ?? '')}">
    <input name="optionLabel-${index}" value="${escape(option.label ?? '')}" required maxlength="${optionLabelLimit}" autocomplete="off" aria-label="${index + 1}번째 항목 이름" data-option-label>
    <input name="optionTime-${index}" type="time" value="${escape(option.time ?? '')}" aria-label="${index + 1}번째 항목 시간 (선택)" data-option-time>
    <button type="button" class="icon-btn vote-option-remove" data-vote-edit="remove" aria-label="${escape(name)} 빼기">${x}</button></li>`;
}
export function voteNoneRow(label, answered, escape, x) {
  return `<li class="vote-option vote-option-none" data-none data-answered="${answered?.no ?? 0}">
    <input name="voteNone" value="${escape(label)}" required maxlength="${optionLabelLimit}" autocomplete="off" aria-label="불참 줄 이름 (참석으로 세지 않아요)" data-option-label>
    <span class="vote-option-none-note" aria-hidden="true">참석 아님</span>
    <button type="button" class="icon-btn vote-option-remove" data-vote-edit="remove" aria-label="${escape(label || noneDefault)} 줄 빼기">${x}</button></li>`;
}
export function voteOptionsEditor(options, { escape, answered = {}, x = '×', none = noneDefault }) {
  return `<div class="form-field form-field-full vote-options" data-vote-options-editor><div class="vote-option-head" aria-hidden="true"><span>항목</span><span>시간 <span class="field-aside">(선택)</span></span></div>
    <ol class="vote-option-list" data-vote-options>${options.map((option, index) => voteOptionRow(option, index, answered, escape, x)).join('')}${none ? voteNoneRow(none, answered, escape, x) : ''}</ol>
    <template data-vote-none-row>${voteNoneRow(noneDefault, {}, escape, x)}</template>
    <p class="form-note" data-vote-note role="status" hidden></p>
    <div class="vote-option-foot"><small class="form-note aux-note">불참 줄만 참석으로 세지 않아요. 불참 줄을 빼면 응답하지 않은 사람은 미참여예요.</small><span class="vote-option-adds"><button type="button" class="btn btn-text btn-small" data-vote-edit="add-none"${none ? ' hidden' : ''}>+ 불참 넣기</button><button type="button" class="btn btn-text btn-small" data-vote-edit="add"${options.length >= optionLimit ? ' hidden' : ''}>+ 항목 추가</button></span></div></div>`;
}
// 일정 단계의 첫 탭 (U2): 참석 투표, or 일정 안내 for an event without a vote.
export function firstTabLabel(event) {
  return event?.voteEnabled === false ? '일정 안내' : '참석 투표';
}

// The options as the form has them now, in order (empty time is ''); keys kept, a new row's key '' (the server gives one).
export function voteOptionsFrom(form) {
  return [...form.querySelectorAll('.vote-option:not([data-none])')].map(row => ({
    ...(row.dataset.key ? { key: row.dataset.key } : {}),
    label: row.querySelector('[data-option-label]').value.trim(),
    time: row.querySelector('[data-option-time]').value,
  }));
}
// The 불참 줄's name as the form has it, or null once it was taken out.
export function voteNoneFrom(form) {
  const row = form.querySelector('.vote-option[data-none]');
  return row ? row.querySelector('[data-option-label]').value.trim() : null;
}

// 투표 현황 (사용자 결정 2026-12-09), the members' twin of the organisers' "응답한 n명" dialog: "선발 10명" and the name tags
// under it (식사 beside a name, only on an event that asks it: the server sends no lunch otherwise), 후발, 불참 and 대기 the same, then "투표 미참여 n명", each group in its box (nameBox), and the exact deadline below them, right-aligned "마감기한: 11월 28일 (토) 15:30" whether or not it has passed.
// The names are words, not buttons (no 응답 변경 here). people is absent for someone not signed in to this club
// (worker/api.mjs voteResponses): then each group is its number alone. 투표 미참여 is always a number.
const slotNames = { no: noneDefault, waiting: '대기' };
export function voteStatusBody({ groups, silent, deadline, guests = 0 }, escape) {
  const notes = person => [person.waitingPosition ? `대기 ${person.waitingPosition}번` : '', person.lunch ? '식사' : '', person.inactive ? '비활성' : ''];
  const chip = person => `<li><span class="name-chip">${memberNameTag(person, escape)}${nameNotes(notes(person), escape)}</span></li>`;
  const block = group => nameBox(`${escape(group.label ?? slotNames[group.slot] ?? '')} ${group.count}명`, group.people?.length ? `<ul class="name-chips">${group.people.map(chip).join('')}</ul>` : '');
  // 게스트 (FLOW.md 14): a number for everyone, never names; members' 정원 apart.
  return `<div class="roster-names vote-status-names">${groups.map(block).join('')}${guests ? nameBox(`게스트 ${guests}명`) : ''}${nameBox(`투표 미참여 ${silent}명`)}
    <p class="vote-status-deadline">마감기한: ${escape(whenLabel(deadline.slice(0, 10), deadline.slice(11, 16)))}</p></div>`;
}

// 게스트 신청 (사용자 결정 2026-12-09, FLOW.md 14): under 식사 함께해요 (or 불참 when the event does not ask it), once one's own answer is 참석 (선발·후발, 대기 included) and
// the vote takes answers. "함께 올 게스트 n명" and a small "+ 게스트 추가" (up to guestLimit), the guests one grey row each
// (이름, 급수 grey; × takes back a 신청, a confirmed one says so instead), the add row (이름 + 급수, 입력칸 A안) folded until
// asked for, then the cost in a grey box: "게스트 비용 1인 5,000원" (hidden while the club has none), how to pay, and that
// it can change until the deadline. The add row's fields sit in the vote form but belong to their own form after it
// (form="…"), as forms cannot nest: 투표하기 never sends them and 추가 never sends the vote. The 가상 체험 draws the same
// markup (share.js, through window.clubMemberLabel).
export const guestLimit = 2;
// 회원 게스트 구역 (50대 사용자 점검 2026-12-09): each guest says where it stands in a grey pill after the name —
// 확인 전 (신청), 확정, 도착 — and only 확인 전 has × to take it back. The line under the list fits what can still be done.
const guestStateWords = { pending: '확인 전', confirmed: '확정', arrived: '도착' };
export function guestSection(eventId, guests, fee, escape, form = `vote-guest-form-${eventId}`) {
  const grades = gradeChoices();
  const title = `vote-guests-title-${escape(eventId)}`;
  const rows = guests.map(guest => `<li class="vote-guest"><span class="vote-guest-name"><b>${escape(guest.name)}</b>${guest.level ? `<small>${escape(guest.level)}급</small>` : ''}${guestStateWords[guest.status] ? `<span class="pill vote-guest-state">${guestStateWords[guest.status]}</span>` : ''}</span>
      ${guest.status === 'pending' ? `<button type="button" class="vote-guest-remove" data-action="remove-guest" data-id="${escape(guest.id)}" aria-label="${escape(guest.name)} 게스트 빼기"><span aria-hidden="true">×</span></button>` : ''}</li>`).join('');
  const removable = guests.some(guest => guest.status === 'pending');
  const rule = removable || !guests.length ? '운영진 확인 전에는 마감 전까지 뺄 수 있어요.' : '확정된 게스트를 빼려면 운영진에게 말해 주세요.';
  const full = guests.length >= guestLimit;
  const add = full ? '' : `<button type="button" class="share-button share-button--secondary vote-guest-open" data-action="add-guest" aria-expanded="false" aria-controls="${escape(form)}-row">+ 게스트 추가</button>`;
  const row = full ? '' : `<div class="vote-guest-add" id="${escape(form)}-row" hidden>
      <label class="public-field"><span>이름</span><input name="name" form="${escape(form)}" maxlength="20" autocomplete="off" enterkeyhint="done" required></label>
      <label class="public-field vote-guest-level"><span>급수</span><select name="level" form="${escape(form)}">${grades.map(([value, label]) => `<option value="${escape(value)}">${escape(label)}</option>`).join('')}</select></label>
      <button class="share-button share-button--secondary vote-guest-submit" type="submit" form="${escape(form)}">추가</button></div>
    <p class="inline-error" role="alert" data-for="${escape(form)}" hidden></p>`;
  const cost = fee?.won != null ? `<p><strong>게스트 비용 1인 ${Number(fee.won).toLocaleString('ko-KR')}원</strong></p>` : '';
  return `<section class="vote-guests" aria-labelledby="${title}"><header class="vote-guests-head"><h3 id="${title}" tabindex="-1">함께 올 게스트 <span class="vote-guests-count">${guests.length}명</span></h3>${add}</header>
    ${rows ? `<ul class="vote-guest-list">${rows}</ul>` : ''}${row}
    <div class="vote-guest-fee">${cost}${fee?.how ? `<p>${escape(fee.how)}</p>` : ''}<p>${rule}</p></div></section>`;
}

// 게스트 비용 안내 (모임 규칙) as one grey line: "게스트 비용 1인 5,000원 · 당일 현장에서 운영진에게". Nothing while unset.
export function guestFeeLine(fee, escape) {
  const words = [fee?.won != null ? `게스트 비용 1인 ${Number(fee.won).toLocaleString('ko-KR')}원` : '', fee?.how ?? ''].filter(Boolean);
  return words.length ? `<p class="guest-fee-line">${escape(words.join(' · '))}</p>` : '';
}

// 숫자 칸 (환씨 실기기 아이폰 점검 2026-12-09: 마무리 칸에 한글이 들어갔다): a field with inputmode="numeric" keeps only
// digits, a 전화번호 (type="tel") digits and "-". Called on input (not while 한글 is being composed) and at compositionend, in
// app.mjs and the demo's app.js; caret is where the cursor stays, counted in what is kept, so it does not jump to the end.
export function keepDigits(value, caret = value.length, allowed = /[0-9]/) {
  let kept = '';
  let at = 0;
  for (const [index, char] of [...value].entries()) {
    if (!allowed.test(char)) continue;
    kept += char;
    if (index < caret) at++;
  }
  return { value: kept, caret: at };
}

// The range a number field had as type="number" (min, max), said at 저장 under the field (platform/form-pickers.js shows a
// custom validity there); '' when it fits or is empty (an empty required field is the browser's own check).
// step (the 게스트 비용's 100원 단위) and its unit word: "100원 단위로 입력해 주세요." once in range.
export function numberRangeProblem(value, min, max, step = null, unit = '') {
  if (value === '') return '';
  const number = Number(value);
  const low = min === null || min === '' ? null : Number(min);
  const high = max === null || max === '' ? null : Number(max);
  const every = step === null || step === '' ? null : Number(step);
  if ((low === null || number >= low) && (high === null || number <= high)) {
    return every && (number - (low ?? 0)) % every !== 0 ? `${every}${unit} 단위로 입력해 주세요.` : '';
  }
  if (low !== null && high !== null) return `${low}부터 ${high}까지 입력해 주세요.`;
  return low !== null ? `${low} 이상으로 입력해 주세요.` : `${high} 이하로 입력해 주세요.`;
}

// The two together for one field: what app.mjs and app.js run on each input. Returns true when the value changed.
export function cleanNumberField(input) {
  const allowed = input.inputMode === 'numeric' ? /[0-9]/ : input.type === 'tel' ? /[0-9-]/ : null;
  if (!allowed) return false;
  const before = input.value;
  const { value, caret } = keepDigits(before, input.selectionStart ?? before.length, allowed);
  if (value !== before) {
    input.value = value;
    try { input.setSelectionRange(caret, caret); } catch { /* not every type takes a selection */ }
  }
  if (input.inputMode === 'numeric' && ['min', 'max', 'step'].some(name => input.hasAttribute(name))) {
    input.setCustomValidity(numberRangeProblem(input.value, input.getAttribute('min'), input.getAttribute('max'),
      input.getAttribute('step'), input.dataset?.unit ?? ''));
  }
  return value !== before;
}

// 투표 마감 빠른 선택 (환씨 결정 2026-12-10, FLOW.md 19): 3시간 전 / 하루 전 / 이틀 전 from the event's start, or 직접 with
// the date and time fields as before. What is saved is still the one deadline: an event whose deadline is its start minus
// one of these opens on that cell, any other on 직접. A new event starts on 하루 전. The rules that move or refuse a deadline
// (platform/form-pickers.js 일정 시간이 따라온다) are as before; one that has to move it leaves the presets for 직접.
export const deadlinePresets = [['180', '3시간 전'], ['1440', '하루 전'], ['2880', '이틀 전'], ['custom', '직접']];
export function deadlineFrom(date, time, minutes) {
  return new Date(Date.parse(`${date}T${time}:00Z`) - minutes * 60000).toISOString().slice(0, 16);
}
export function deadlinePresetOf(date, time, deadline) {
  if (!date || !time || !deadline) return 'custom';
  return deadlinePresets.find(([value]) => value !== 'custom' && deadlineFrom(date, time, Number(value)) === deadline.slice(0, 16))?.[0] ?? 'custom';
}
export function deadlineResult(stamp) {
  return stamp ? `${whenLabel(stamp.slice(0, 10), stamp.slice(11, 16))}에 마감돼요` : '';
}
// fields: the 직접 fields (the demo's 마감일·마감 시간, the live 투표 마감 (한국 시간)), shown only on 직접.
export function deadlinePicker(preset, stamp, fields) {
  const custom = preset === 'custom';
  return `<label class="form-field form-field-full deadline-preset"><span>투표 마감</span><select name="deadlinePreset" data-segment data-deadline-preset>${deadlinePresets
    .map(([value, label]) => `<option value="${value}"${value === preset ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
    <p class="deadline-result form-field-full" data-deadline-result role="status"${custom ? ' hidden' : ''}>${custom ? '' : deadlineResult(stamp)}</p>
    <div class="deadline-custom form-field-full" data-deadline-custom${custom ? '' : ' hidden'}><div class="form-grid">${fields}</div></div>`;
}

// 신청 정원 버튼 칸 (환씨 결정 2026-12-10, FLOW.md 19; 정원 설정 2026-12-13): a check "정원 설정", off unless a 정원 is set.
// Off: no number (no 정원 is sent, the field is disabled) and no −·+. On: − and + one by one (never under 1, up to the
// server's 10000) and the number typed straight in, starting from value (the club's 기본 신청 정원, else 20). The 일정 창
// and 모임 규칙's (체험: 반복 설정's) 기본 신청 정원 use it; none: no 정원 set, so the check is off.
export const capacityLimit = 10000;
// waiting: 일정 수정's 대기 count; with any, turning 정원 설정 off says "대기 n명이 바로 확정돼요.".
// − is off at 1 and + at the limit (platform/form-pickers.js keeps it so as the number moves).
// label: the 칸's name above the check, left out for the 일정 창's own 신청 정원 (the check says 정원 설정).
export function capacityStepper({ name = 'capacity', label = '신청 정원', value = 20, none = false, help = '', waiting = 0 }) {
  const id = `${name}-label`;
  const number = Math.min(Math.max(Number(value) || 20, 1), capacityLimit);
  const heading = label === '신청 정원' ? '' : `<span id="${name}-heading">${label}</span>`;
  return `<div class="form-field form-field-full capacity-field" role="group" aria-labelledby="${heading ? `${name}-heading` : id}" data-stepper>
    ${heading}<label class="form-check"><input type="checkbox" name="${name}On" data-stepper-on${none ? '' : ' checked'}><span id="${id}">정원 설정</span></label>
    <div class="stepper-body" data-stepper-body${none ? ' hidden' : ''}>
    <div class="stepper"><button type="button" class="stepper-button" data-step="-1" aria-label="${label} 1명 줄이기"${none || number <= 1 ? ' disabled' : ''}>−</button>
    <input name="${name}" value="${number}" inputmode="numeric" pattern="[0-9]*" maxlength="5" autocomplete="off" required aria-label="${label}" data-stepper-input data-max="${capacityLimit}"${none ? ' disabled' : ''}>
    <button type="button" class="stepper-button" data-step="1" aria-label="${label} 1명 늘리기"${none || number >= capacityLimit ? ' disabled' : ''}>+</button></div>
    ${help ? `<small class="form-note aux-note">${help}</small>` : ''}</div>
    ${waiting ? `<small class="form-note" data-stepper-waiting role="status"${none ? '' : ' hidden'}>대기 ${waiting}명이 바로 확정돼요.</small>` : ''}</div>`;
}

// 정산 개편 (환씨 결정 2026-12-11, FLOW.md 23) — shared by the live app and the 가상 체험 (window.clubMemberLabel), so the
// 줄서기 창, the 게스트 비용 choice and the 정산 글 read the same in both.

// 줄서기 (출석 체크 줄): what the row says under the name once it is recorded — "줄서기", "대타 · 홍길동 대신", or
// "별도 승인" (출석 상세 only). person.substituteFor is { id, name } (the live API) or a name.
export function lineLabel(person) {
  if (person.recognition === 'direct') return '줄서기';
  if (person.recognition === 'substitute') {
    const name = typeof person.substituteFor === 'string' ? person.substituteFor : person.substituteFor?.name;
    return name ? `대타 · ${name} 대신` : '대타';
  }
  return person.recognition === 'approved' ? '별도 승인' : '';
}

// 줄서기 창: opens as 줄서기 is tapped. 직접 줄서기 or 대타; 대타 asks whose turn, from a list with a name search — this
// event's other members first, then the rest of the club. Saving puts the label under the name; tapping 줄서기 again opens
// the same window to change it or take it off (줄서기 해제). 별도 승인 stays in 출석 상세.
// people: [{ id, name }] in the order to show, with inEvent for this event's members. escape: the page's HTML escape.
export function lineForm(person, people, escape) {
  const kind = person.recognition === 'substitute' ? 'substitute' : person.recognition === 'direct' ? 'direct' : '';
  const chosen = typeof person.substituteFor === 'string' ? '' : person.substituteFor?.id ?? '';
  const others = people.filter(other => other.id !== person.id);
  const group = (list, title) => list.length ? `<li class="line-pick-head" aria-hidden="true">${title}</li>${list.map(other => `
      <li data-search="${escape(other.name)}"><label class="line-pick-row"><input type="radio" name="substituteFor" value="${escape(other.id)}"${other.id === chosen ? ' checked' : ''}><span>${escape(other.name)}</span></label></li>`).join('')}` : '';
  return `<form class="form line-form" data-form="line" data-id="${escape(person.id)}">
    <fieldset class="gender-pick line-kind"><legend class="sr-only">줄서기 방식</legend><div>
      <label><input type="radio" name="kind" value="direct"${kind === 'direct' ? ' checked' : ''}><span>직접 줄서기</span></label>
      <label><input type="radio" name="kind" value="substitute"${kind === 'substitute' ? ' checked' : ''}><span>대타</span></label>
    </div></fieldset>
    <fieldset class="line-who" data-line-who${kind === 'substitute' ? '' : ' hidden disabled'}><legend>누구 대신인가요?</legend>
      <label class="search-field line-search"><input type="search" data-line-search aria-label="회원 이름 검색" placeholder="이름 검색" maxlength="80" autocomplete="off"></label>
      <ul class="line-pick" data-line-list>${group(others.filter(other => other.inEvent), '이 일정 회원')}${group(others.filter(other => !other.inEvent), '다른 회원')}</ul>
      <p class="form-note" data-line-empty hidden>찾는 회원이 없어요.</p>
    </fieldset>
    <p class="field-error" data-line-error role="alert" hidden></p>
    <div class="form-actions"><button type="submit" class="btn btn-primary">저장</button>${person.recognition === 'direct' || person.recognition === 'substitute'
      ? '<button type="button" class="btn btn-text" data-action="clear-line">줄서기 해제</button>' : ''}</div></form>`;
}

// What the 줄서기 창 sends: { recognition, substituteFor } or a problem to show. form is its <form>.
export function lineChoice(form) {
  const kind = form.querySelector('input[name="kind"]:checked')?.value;
  if (!kind) return { problem: '직접 줄서기나 대타를 골라 주세요.' };
  if (kind === 'direct') return { recognition: 'direct', substituteFor: null };
  const who = form.querySelector('input[name="substituteFor"]:checked')?.value;
  return who ? { recognition: 'substitute', substituteFor: who } : { problem: '누구 대신인지 골라 주세요.' };
}

// The 줄서기 창 as it is used: 대타 shows the list, the search narrows it. One listener for both apps.
export function lineFormInput(event) {
  const form = event.target.closest?.('form[data-form="line"]');
  if (!form) return;
  const who = form.querySelector('[data-line-who]');
  if (event.target.name === 'kind') {
    const substitute = event.target.value === 'substitute';
    who.hidden = who.disabled = !substitute;
  }
  if (event.target.matches('[data-line-search]')) {
    const words = event.target.value.trim().toLocaleLowerCase('ko-KR');
    let shown = 0;
    for (const row of form.querySelectorAll('[data-line-list] li[data-search]')) {
      row.hidden = Boolean(words) && !row.dataset.search.toLocaleLowerCase('ko-KR').includes(words);
      if (!row.hidden) shown++;
    }
    for (const head of form.querySelectorAll('.line-pick-head')) head.hidden = Boolean(words);
    form.querySelector('[data-line-empty]').hidden = shown > 0;
  }
  const error = form.querySelector('[data-line-error]');
  if (error) error.hidden = true;
}

// 게스트 비용 (FLOW.md 23): each guest is 계좌이체, 콕 3개 or 미납 (미납 first for a new one). Saved in the fields kept
// before: 이체 is paid with the club's 게스트 비용 (모임 규칙) as the amount, 콕 3개 is paid with 3 received.
export const guestPayChoices = [['unpaid', '미납'], ['transfer', '계좌이체'], ['shuttles', '콕 3개']];
export function guestPayOf(guest) {
  if (!guest?.paid) return 'unpaid';
  return guest.receivedShuttles && !guest.transferWon ? 'shuttles' : 'transfer';
}
export function guestPayFields(choice, fee) {
  if (choice === 'transfer') return { paid: true, transferWon: fee?.won ?? null, receivedShuttles: null };
  if (choice === 'shuttles') return { paid: true, transferWon: null, receivedShuttles: 3 };
  return { paid: false, transferWon: null, receivedShuttles: null };
}
export function guestPayWord(guest) {
  return { unpaid: '미납', transfer: '이체', shuttles: '콕 3개' }[guestPayOf(guest)];
}

// 게스트 성별 (FLOW.md 23): 남·여, or none (미입력).
export function guestGenderChoices() {
  return [['', '미입력'], ['male', '남'], ['female', '여']];
}
// "남 3 · 여 2", with " · 미입력 1" only when someone has none.
export function genderCount(people) {
  const count = gender => people.filter(person => person.gender === gender).length;
  const none = people.length - count('male') - count('female');
  return [`남 ${count('male')}`, `여 ${count('female')}`, none ? `미입력 ${none}` : ''].filter(Boolean).join(' · ');
}

// 정산 폼의 콕 칸 (FLOW.md 23): a confirmed record of an earlier form keeps its own fields (낱개·타 or 이월·추가·사용);
// anything not confirmed opens as 이전 잔여콕 + 당일 잔여콕 — an earlier form's 이월 turned into a count (1타 = 12개) as
// 이전 잔여콕 and 당일 잔여콕 at 0, or with no record the 합계 carried from the last confirmed 정산.
// record: the 정산 as saved (null for none) with confirmed; carry: the carried 합계 or null.
export function settlementForm(record, carry = null) {
  if (record?.confirmed && record.openingShuttles == null) return { kind: 'legacy' };
  if (record?.confirmed && record.dayShuttles == null) return { kind: 'added' };
  const opening = !record ? carry ?? 0
    : record.openingShuttles ?? (record.priorSingles ?? 0) + (record.priorTubes ?? 0) * 12;
  return { kind: 'day', opening, day: record?.dayShuttles ?? 0 };
}

// 정산 콕: 이전 잔여콕 + 당일 잔여콕 = 합계 (the next 정산's 이전). A record of an earlier form reads as it was saved.
export function stockLine(stock) {
  if (stock.dayShuttles != null) return `콕: 이전 잔여 ${stock.openingShuttles}개 + 당일 잔여 ${stock.dayShuttles}개 = 합계 ${stock.openingShuttles + stock.dayShuttles}개`;
  if (stock.openingShuttles != null) return `콕 최종 잔량 ${stock.closingShuttles}개 (이월 ${stock.openingShuttles} + 추가 ${stock.addedShuttles} − 사용 ${stock.usedShuttles})`;
  return `콕 이월 ${stock.priorSingles + stock.remainingSingles}개 + ${stock.priorTubes}타 (이전 ${stock.priorSingles}개 + ${stock.priorTubes}타, 당일 잔여 ${stock.remainingSingles}개)`;
}

// 정산 글 (카톡방에 보낼 글, 저장하고 글 복사): members are the members counted — checked in, or with 출석 체크 off those who
// answered 참석 — or null when the event has neither (the line is left out); guests are the guests who came or were
// expected (not cancelled).
export function settlementText({ clubName, event, members, guests, stock, courtDonation }) {
  return [
    `${clubName} ${event.title} 정산`,
    `${whenLabel(event.date, event.time)} / ${event.place}`,
    members ? `회원 출석 ${members.length}명 (${genderCount(members)})${event.attendanceEnabled === false ? ' · 참석 응답 기준' : ''}` : '',
    `게스트 ${guests.length}명 (${genderCount(guests)})`,
    guests.length ? `게스트 비용: ${guests.map(guest => `${guest.name} ${guestPayWord(guest)}`).join(' · ')}` : '',
    stockLine(stock),
    Number(courtDonation) ? `코트 찬조금 ${Number(courtDonation).toLocaleString('ko-KR')}원` : '',
  ].filter(Boolean).join('\n');
}
