import { shuttlecockMark } from './shuttlecock.mjs';
import { loadingCenter, shellSkeleton } from './skeleton.mjs';
import { awaitingVote, eventBoxes, eventStatus, finished, flowOrder, koreanNow, memberBox, memberOrder, statusCounts } from './flow.mjs';
import { calendarBlock, calendarButton, calendarDayPanel } from './calendar.mjs';
import { boxTitles, deadlineFact, homeTop, rowTag, stageTag, eventWhen, whenLabel, genderChoices, gradeChoices, memberFacts, memberNameTag, todayBox, todayHead, voteStatusLine, nameNotes, nameBox, guestSection, guestFeeLine, guestLevelChoices, guestInviter, newVoteOptions, voteOptions, noneLabel, noneCells, voteSlots, optionLabel, optionName, attending, comingCount, optionKeys, voteOptionsEditor, firstTabLabel, deadlinePicker, deadlinePresetOf, capacityStepper, settlementForm, lineLabel, lineForm, guestPayChoices, guestPayOf, guestPayWord, guestGenderChoices, settlementText } from './member-label.mjs';
export { lineForm };

// Markup follows the demo (app.js, screens.js, share.js) so both share styles.css and share.css. See DESIGN.md.
const escapeChars = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => escapeChars[char]);
}

const dateFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });

export function today() {
  return dateFormatter.format(new Date());
}

// event.deadline is 'YYYY-MM-DDTHH:MM' in 한국 시간. A closed vote has canVote=false whatever its deadline, so the screen
// needs this to tell "열면 받을 수 있음" from "마감 시각이 지나 열어도 못 받음". For an open vote the server's canVote decides.
export function deadlinePassed(event) {
  return event.deadline <= new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 16);
}

// The one date shape (투표·공지 화면 규칙, 사용자 결정 2026-12-09): "11월 29일 (일)" (member-label.mjs whenLabel).
export function dateLabel(date) {
  return date ? whenLabel(date) : '';
}

function addDays(date, daysToAdd) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + daysToAdd);
  return value.toISOString().slice(0, 10);
}

// defaultCapacity: 모임 규칙's 기본 신청 정원 (환씨 결정 2026-12-10, FLOW.md 19; null: 정원 없이). 정원 설정 (환씨 결정
// 2026-12-13): a new event and 다음 주 일정 start with no 정원 (the check off); turning it on starts from this number.
// The argument stays so the screens keep one call.
export function eventDefaults(previous = null, defaultPlace = '', { keepFuture = false, onDate = null, defaultCapacity = null } = {}) {
  if (previous) {
    const weeks = keepFuture ? Math.max(1, Math.floor((Date.parse(today()) - Date.parse(previous.date)) / 604800000) + 1) : 1;
    const daysToAdd = weeks * 7;
    return {
      ...previous,
      date: addDays(previous.date, daysToAdd),
      deadline: `${addDays(previous.deadline.slice(0, 10), daysToAdd)}${previous.deadline.slice(10)}`,
      // 다음 주 일정 (반복 일정, 환씨 결정 2026-12-11, FLOW.md 21): 공개, 참석 투표·출석 체크 둘 다 켜진 채로 — the vote
      // opens when it is saved (api.mjs voteOpenOnSave). 일정 수정은 저장된 값 그대로.
      published: true, voteEnabled: true, attendanceEnabled: true,
      capacity: null,
    };
  }
  const base = today();
  const day = new Date(`${base}T00:00:00Z`).getUTCDay();
  const sunday = addDays(base, (7 - day) % 7);
  // 새 일정은 지금 이후로만 (사용자 결정 2026-11-29): on a Sunday past its 10:00 the default is next Sunday.
  const date = onDate ?? (`${sunday}T10:00` > koreanNow().minute ? sunday : addDays(sunday, 7));
  return {
    title: '', date, time: '10:00', endTime: '13:00',
    place: defaultPlace,
    // 옵션 (환씨 결정 2026-12-11, FLOW.md 21): 일정은 일정만 — 참석 투표 off, 출석 체크 on. Turning 참석 투표 on finds
    // the 항목 참석 and 불참 for any kind (FLOW.md 17); 종류 does not change the list.
    voteEnabled: false, attendanceEnabled: true, voteOptions: newVoteOptions(),
    // 투표 마감 빠른 선택 (FLOW.md 19): 하루 전, from the start.
    deadline: `${addDays(date, -1)}T10:00`, notes: '', published: true, kind: 'regular', capacity: null,
    // 식사 옵션 (FLOW.md 16): a new event asks no 식사 unless 식사 여부도 묻기 is checked; 다음 주 일정 keeps the copied value.
    mealVote: false,
  };
}

// 일정 종류 (worker/migrations/0008_pins_kinds.sql). 정기 is the usual one, so lists name only the others.
export const eventKindLabels = { regular: '정기', flash: '번개', match: '대회', social: '모임' };

const paths = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-13 5h2m4 0h2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  user: '<circle cx="12" cy="7" r="3.5"/><path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M16 3.2a4 4 0 0 1 0 7.6"/><circle cx="9" cy="7" r="4"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  chart: '<path d="M3 3v18h18M8 16v-4m5 4V8m5 8V5"/>',
  clipboard: '<rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="m9 14 2 2 4-4"/>',
  repeat: '<path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15m-14 16-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  'chevron-right': '<path d="m9 6 6 6-6 6"/>',
  'chevron-left': '<path d="m15 6-6 6 6 6"/>',
  more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  edit: '<path d="m14 5 5 5M4 20l4.5-1 12-12-3.5-3.5-12 12z"/>',
  megaphone: '<path d="m3 11 15-6v14L3 15v-4Zm3 5 2.5 5h3l-2-4m11-6 1-1m-1 5 1 1"/>',
  // 카톡 미리보기: a chat bubble, the same in the demo (app.js icons).
  share: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/><path d="M8 12h.01M12 12h.01M16 12h.01"/>',
  // 상단 고정: a push pin (the map marker above is `pin`, for places).
  pushpin: '<path d="M12 16v6M8 3h8l-1.5 6.5L18 13v3H6v-3l3.5-3.5z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3m-5-3 5-5-5-5m5 5H3"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.9-4M4 4v4h4m-4 5a8 8 0 0 0 14.9 4M20 20v-4h-4"/>',
  sliders: '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4"/>',
};

export function icon(name, size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] ?? paths.info}</svg>`;
}

export function loader(text, css = '') {
  return `<div class="shuttle-loader${css ? ` ${css}` : ''}" role="status">${shuttlecockMark()}<span>${esc(text)}</span></div>`;
}

// kind: the screen's skeleton (skeleton.mjs loadingKind) in the one shell everyone has (ROLES.md 2단계). club: the top
// bar's name, so the top bar and the four tabs (the role's own) stand as they will on the screen.
export function loadingPage(kind, operating = false, text = undefined, club = null) {
  const shell = club?.name ? { name: esc(club.name), menu: menuIcon,
    tabs: (operating ? organizerSections : memberSections).slice(0, 4).map(([, title, glyph]) => ({ title, icon: icon(glyph, 23) })) } : {};
  return shellSkeleton(kind, operating, shell) + loadingCenter(shuttlecockMark(), text);
}

const tones = { primary: 'btn-primary', secondary: 'btn-secondary', quiet: 'btn-text', text: 'btn-text' };

// css takes a tone (secondary, quiet/text, lime, glass) and "compact"/"small"; other words pass through.
// The phone menu button: two lines that cross into × inside the open menu (styles.css .menu-toggle).
export const menuIcon = '<svg class="menu-icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 9h16"/><path d="M4 15h16"/></svg>';

// tab opens a session on that tab (poll, attendance, settlement) with open-event.
// An icon-only button (css 'btn-icon') takes its name from label, shown on hover as the title too.
export function button(text, action, { id = '', css = '', disabled = false, label = '', tab = '', roster = '' } = {}) {
  const words = css.split(/\s+/).filter(Boolean);
  const tone = words.find(word => tones[word]) ?? 'primary';
  const extra = words.filter(word => !tones[word]).map(word => word === 'compact' || word === 'small' ? 'btn-small' : word);
  return `<button type="button" class="${['btn', tones[tone], ...extra].join(' ')}" data-action="${action}"${id ? ` data-id="${esc(id)}"` : ''}${tab ? ` data-tab="${tab}"` : ''}${roster ? ` data-roster="${roster}"` : ''}${label ? ` aria-label="${esc(label)}"` : ''}${label && words.includes('btn-icon') ? ` title="${esc(label)}"` : ''}${disabled ? ' disabled' : ''}>${text}</button>`;
}

// 박스 오른쪽 위 아이콘 (DESIGN.md 5 박스 동작): no border or fill at rest, a filled square on hover (.icon-button), the
// name in aria-label and title. pressed: a toggle that is on (상단 고정), drawn filled in --court.
export function iconAction(glyph, action, { id = '', label, pressed = null, disabled = false } = {}) {
  return `<button type="button" class="icon-button box-action" data-action="${action}"${id ? ` data-id="${esc(id)}"` : ''} aria-label="${esc(label)}" title="${esc(label)}"${pressed === null ? '' : ` aria-pressed="${pressed}"`}${disabled ? ' disabled' : ''}>${icon(glyph, 20)}</button>`;
}

// The icons of one box at its top-right corner, 더보기 (점 세 개) last.
function boxActions(...actions) {
  return `<div class="box-actions">${actions.filter(Boolean).join('')}</div>`;
}

// A state said in words (단순화 7, DESIGN.md 5 상태 글자): plain, 'due' for the one to act on (--court, 600), 'quiet' for
// the usual state (--muted). No coloured chips.
function word(text, tone = '') {
  return `<span class="state-word${tone ? ` state-${tone}` : ''}">${esc(text)}</span>`;
}

function option(value, label, selected) {
  return `<option value="${esc(value)}"${String(selected ?? '') === String(value) ? ' selected' : ''}>${esc(label)}</option>`;
}

// What a label ends with in brackets is grey (입력칸 시안 v1). "(선택)" is 보조 글 (.field-aside, --t4; 기준 6: most fields are
// required, so only the optional ones are marked). Any other tail, a unit "(회)" or "(낱개)", is part of the label: two fields
// can differ only by it ("이전 이월 (낱개)" / "(타)"), so it stays the label size (.field-unit, --t3; DESIGN.md 2장).
function fieldName(label) {
  return label.replace(/( \([^()]*\))+$/, tails => tails.replace(/ \(([^()]*)\)/g,
    (_, tail) => ` <span class="${tail === '선택' ? 'field-aside' : 'field-unit'}">(${tail})</span>`));
}

// pair: one of two that sit side by side even on a phone (시작·종료, 선발·후발; 입력칸 시안 v1, 기준 9).
// help is 보조 글 (--t4); rule is a condition to keep or a warning ("~는 피해주세요", "~는 적지 마세요"), which stays 16px
// (DESIGN.md 2장, 환씨 승인 2026-12-09).
function field(label, name, value = '', { type = 'text', attrs = '', wide = false, pair = false, help = '', rule = '' } = {}) {
  return `<label class="form-field${wide ? ' form-field-full' : pair ? ' form-field-pair' : ''}"><span>${fieldName(label)}</span><input name="${name}" type="${type}" value="${esc(value)}" ${attrs}>${help ? `<small class="form-note aux-note">${help}</small>` : ''}${rule ? `<small class="form-note">${rule}</small>` : ''}</label>`;
}

function textarea(label, name, value, attrs = '') {
  return `<label class="form-field form-field-full"><span>${fieldName(label)}</span><textarea name="${name}" ${attrs}>${esc(value)}</textarea></label>`;
}

function check(label, name, checked = false) {
  return `<label class="form-check"><input type="checkbox" name="${name}"${checked ? ' checked' : ''}><span>${label}</span></label>`;
}

function select(label, name, choices, current, attrs = '') {
  return `<label class="form-field"><span>${fieldName(label)}</span><select name="${name}" ${attrs}>${choices.map(([value, text]) => option(value, text, current)).join('')}</select></label>`;
}

function note(text) {
  return `<p class="form-note">${text}</p>`;
}

// 확인 창 (사용자 결정 2026-12-09, DESIGN.md 5 대화창): the 로그인 창 B안 shape. The dialog's own title is for readers;
// the eye reads the question, its grey explanation (16px --muted), a 보조 글 note, and the one full-width button.
export function confirmBody(question, text, note, action) {
  return `<div class="confirm"><p class="dialog-hero-title">${question}</p>${text ? `<p class="confirm-text">${text}</p>` : ''}${note ? `<p class="aux-note">${note}</p>` : ''}${action}</div>`;
}

function form(kind, body, label, id = '', css = '', extra = '') {
  return `<form class="form${css ? ` ${css}` : ''}" data-form="${kind}"${id ? ` data-id="${esc(id)}"` : ''}>${body}
    <div class="form-actions"><button type="submit" class="btn btn-primary">${label}</button>${extra}</div></form>`;
}

// The head of a screen (단순화 5): the top bar already names it, so the h1 is for reading programs and focus; what shows
// is one quiet line (a count or what the screen is for) and one action.
function pageHead(title, description = '', actions = '') {
  return `<header class="list-tools"><h1 tabindex="-1" class="sr-only">${title}</h1>${description ? `<p>${description}</p>` : ''}${actions}</header>`;
}

function table(columns, rows, empty, css = '') {
  if (!rows.length) return `<p class="empty-state">${empty}</p>`;
  return `<div class="data-table-wrap"><table class="data-table${css ? ` ${css}` : ''}"><thead><tr>${columns.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}


function search(target) {
  return `<label class="search-field">${icon('search', 18)}<input type="search" data-filter="${target}" aria-label="회원 이름 검색" placeholder="이름 검색" maxlength="80" autocomplete="off"></label>`;
}

export function dateLine(event) {
  return `${dateLabel(event.date)} ${event.time}–${event.endTime}`;
}

export function deadlineLabel(deadline) {
  const [day, time] = String(deadline ?? '').split('T');
  return day && time ? `${dateLabel(day)} ${time}` : '운영진에게 확인';
}

// 마감 in rows and the 운영 화면 (사용자 결정 2026-12-09): "마감 11월 28일 (토) 15:30". The vote card says how long is left
// instead (member-label.mjs deadlineLeft, 4단계) and keeps this exact time for its 투표 현황.
export function deadlineWords(deadline) {
  return `마감 ${deadlineLabel(deadline)}`;
}

function voteLabel(slot, event) {
  return optionLabel(event, slot);
}

// 선발, 후발, 불참 for members and for the organisers' 회원 응답 변경 alike (사용자 결정 2026-11-27). Each answer is one
// full-width row with a round mark at the left, as in the 카카오톡 투표 화면 (사용자 요청 2026-11-29: easier to read than
// three small boxes); 식사 is the same row as a check, only on an event that asks it (식사 옵션, FLOW.md 16). Given the counts, a row also says how many chose it and a bar
// behind it shows that share of everyone who answered. The live CSP blocks style attributes, so the bar is an SVG sized
// by its viewBox (countsBlock). The demo's share.js draws the same markup.
// One answer row as in 카카오톡 투표 (사용자 요청 2026-11-29). With counts (the result, after one's own vote) the row is a
// bar of that answer's share with "2명" at the right (투표·공지 화면 규칙 2026-12-09: the count alone, no percent and no
// outlined top answer; one's own answer is the lime check). Before voting the form shows no numbers
// (share.css .vote-form[data-mode="edit"]).
function choiceRow(type, name, value, checked, label, n, total) {
  const bar = total ? `<svg class="choice-bar" viewBox="0 0 ${total} 1" preserveAspectRatio="none" aria-hidden="true"><rect width="${n}" height="1"/></svg>` : '';
  return `<label class="public-choice"><input type="${type}" name="${name}"${value ? ` value="${value}"` : ''}${checked ? ' checked' : ''}${type === 'radio' ? ' required' : ''}><span>${bar}<i class="choice-mark" aria-hidden="true"></i><b>${esc(label)}</b>${total ? `<small>${n}명</small>` : ''}</span></label>`;
}

function choiceFields(event, vote, lunchLabel, slots = voteSlots(event), counts = null) {
  // The bars are each answer's share of everyone who answered. 참석 names the group for reading programs only.
  const total = counts ? comingCount(counts) + counts.no : 0;
  return `<fieldset class="public-choices"><legend class="sr-only">참석</legend><div class="public-choice-list">${slots.map(slot =>
    choiceRow('radio', 'slot', slot, vote?.slot === slot, voteLabel(slot, event), counts?.[slot] ?? 0, total)).join('')}</div></fieldset>
    ${event.mealVote ? `<div class="public-choice-list">${choiceRow('checkbox', 'lunch', '', vote?.lunch, lunchLabel, counts?.lunch ?? 0, total)}</div>` : ''}`;
}

/* Member screens: the demo's public share card (share.css). */

const courtLines = '<div class="share-art-decoration" aria-hidden="true"><span></span><span></span><span></span></div>';

// titleId: on the 홈 the title is an h2 under the page's hidden h1, and names the card; elsewhere it is the page's h1.
// type: what shows above the title — TODAY, 취소된 일정, the pin — or '' (투표·공지 화면 규칙 2026-12-09: the app's own
// labels 참석 투표 · 다음 일정 · 모임 공지 are not shown); spoken names the card for reading programs either way.
function memberCard(kind, type, title, head, content, css = '', titleId = '', spoken = '') {
  const heading = titleId ? `<h2 id="${titleId}">${esc(title)}</h2>` : `<h1 tabindex="-1">${esc(title)}</h1>`;
  return `<article class="public-share-card${css ? ` ${css}` : ''}"${titleId ? ` aria-labelledby="${titleId}"` : ''}>
    <header class="public-story-head share-art--${kind}">${courtLines}${type ? `<span class="public-share-type">${type}</span>` : ''}${spoken ? `<span class="sr-only">${spoken}</span>` : ''}${heading}${head}</header>
    <div class="public-share-content">${content}</div></article>`;
}

// The member screens sit in the one shell (ROLES.md 2단계) as a single column of cards (DESIGN.md 4). Links are the
// shell's own addresses (#event/<id>), so they open in place (app.mjs follows the address); back names the list
// they came from as [section, label].
function memberPage(content, { back = null } = {}) {
  return `<div class="public-share-page member-page">
    ${back ? `<a class="member-back" href="#${back[0]}">${back[1]}</a>` : ''}${content}</div>`;
}

// organizer: the organiser's own number (PLATFORM.md 인증).
export function pinForm({ organizer = false } = {}) {
  const pin = 'inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required';
  const word = organizer ? '번호' : 'PIN';
  return form('pin', field(organizer ? '지금 번호' : '현재 로그인 번호', 'currentPin', '', {
    type: 'password', wide: true, attrs: `autocomplete="off" enterkeyhint="next" ${pin}`,
    help: organizer ? '지금 로그인할 때 쓰는 번호를 입력해 주세요. 생년월일 6자리나 받은 임시 번호도 돼요.' : '지금 로그인할 때 쓰는 생년월일, PIN 또는 임시 번호를 입력해 주세요.',
  }) + field(`새 ${word}`, 'newPin', '', {
    type: 'password', wide: true, attrs: `autocomplete="new-password" enterkeyhint="next" ${pin}`,
    rule: '숫자 6자리를 사용해 주세요. 생년월일과 연속·반복 숫자는 피해주세요.',
  }) + field(`새 ${word} 확인`, 'confirmPin', '', {
    type: 'password', wide: true, attrs: `autocomplete="new-password" enterkeyhint="done" ${pin}`,
  }), `새 ${word} 저장`, '', 'form-grid');
}

// Someone signed in with a birthday or a temporary number (mustChange). With the 운영 권한 the 운영 메뉴 opens only after
// they set their own number (ROLES.md 계정·데이터); the member menus are open meanwhile.
function pinCard(user) {
  if (!user?.mustChange) return '';
  if (user.organizer) {
    return `<section class="member-pin" aria-labelledby="member-pin-title"><h2 id="member-pin-title">내 번호 정하기</h2>
    <p>운영 권한이 있어요. 운영 메뉴는 나만 아는 번호 6자리를 정한 뒤에 열려요.</p>
    <button type="button" class="share-button share-button--secondary" data-action="pin">내 번호 정하기</button></section>`;
  }
  return `<section class="member-pin" aria-labelledby="member-pin-title"><h2 id="member-pin-title">내 로그인</h2>
    <p>지금은 생년월일 6자리나 임시 번호로 로그인해요. 원하면 나만 아는 PIN 6자리로 바꿀 수 있어요.</p>
    <button type="button" class="share-button share-button--secondary" data-action="pin">PIN 만들기</button></section>`;
}

// Before sign-in (홈, 내 기록): one 로그인 button and nothing else (사용자 결정 2026-11-29: how long it lasts and what it
// opens need no telling).
const signInCard = `<section class="member-pin member-sign-in" aria-label="로그인">
    <button type="button" class="share-button share-button--primary" data-action="sign-in">로그인</button></section>`;

// 응답 현황: how many answered each way, never who (worker/api.mjs countColumns), drawn like the club's 카카오톡 투표:
// a bar per 참석 선택지 as a share of everyone coming (every option); 불참 is said beside the total. The live CSP blocks style
// attributes, so each bar is an SVG sized by its viewBox, as the organisers' .poll-track is. The demo's share.js
// draws the same markup.
function countsBlock(counts, event) {
  if (!counts) return '';
  const coming = comingCount(counts);
  if (!coming && !counts.lunch && !counts.no && !counts.waiting) return '<div class="member-counts"><p class="member-counts-head"><strong>응답 현황</strong><span>아직 응답이 없어요</span></p></div>';
  const rows = [...voteOptions(event).map(option => [voteLabel(option.key, event), counts[option.key] ?? 0, 'slot']), ...(event.mealVote ? [['식사 함께', counts.lunch, 'lunch']] : [])];
  return `<div class="member-counts"><p class="member-counts-head"><strong>응답 현황</strong><span>참석 ${coming}명${counts.waiting ? ` · 대기 ${counts.waiting}명` : ''}${counts.no ? ` · ${esc(noneLabel(event) ?? '불참')} ${counts.no}명` : ''}</span></p>
    <ul>${rows.map(([label, n, tone]) => `<li><span>${esc(label)}</span><strong>${n}명</strong><svg class="member-count-bar" viewBox="0 0 ${Math.max(coming, counts.lunch, 1)} 1" preserveAspectRatio="none" aria-hidden="true"><rect class="member-count-${tone}" width="${n}" height="1"/></svg></li>`).join('')}</ul></div>`;
}

// 로그인 없이 보기 (사용자 결정, 2026-11-26): before sign-in (signedIn false) the place reads 로그인 후 보여요, there are no
// notes, and answering offers sign-in instead of the form.
function capacityInfo(event, counts = event.counts) {
  if (!event.capacity) return '';
  const confirmed = comingCount(counts);
  return `정원 ${event.capacity}명${counts ? ` · 확정 ${confirmed}명${counts.waiting ? ` · 대기 ${counts.waiting}명` : ''}` : ''}`;
}

// staff: an organiser who came by the 카톡 link (#vote/:id) sees what members see, and under it the way to the 운영 화면.
export function memberVoteScreen(event, vote, eligible, voteSaved = false, signedIn = true, { staff = false } = {}) {
  return memberPage(voteCard(event, vote, eligible, voteSaved, signedIn)
    + (staff ? `<p class="vote-staff"><a href="#event/${encodeURIComponent(event.id)}">운영 화면에서 보기</a></p>` : ''), { back: ['event', '일정'] });
}

// One vote as in 카카오톡 투표: the vote screen, and the 홈's first card (사용자 요청 2026-11-29: the home shows the vote
// itself, answered in place, not a summary with a button to it). home: today's event says TODAY before its label.
function voteCard(event, vote, eligible, voteSaved = false, signedIn = true, { home = false } = {}) {
  if (event.voteEnabled === false) return plainCard(event, { home });
  const answering = event.canVote && eligible && signedIn && !event.cancelled;
  const answered = event.counts ? comingCount(event.counts) + event.counts.no + (event.counts.waiting ?? 0) : 0;
  // 카카오톡 투표의 머리 (사용자 요청 2026-11-29): the title large (no 참석 투표 above it since 2026-12-09), then one line for
  // when and one for where, all centred. Date and place on lines of their own: together they overflow a phone's line
  // (the grey place bar is 112px) and left a lone "·" at the end of the first line (점검 2026-11-29).
  const head = `<p class="vote-when">${esc(dateLabel(event.date))} <span class="nowrap">${esc(event.time)}–${esc(event.endTime)}</span></p>
    <p class="vote-when">${placeText(event)}</p>`;
  // 마감 한 줄 (사용자 결정 2026-12-09): "20명 참여 · 마감 3시간 남음 ›" left the head for the foot of the card, under the
  // button row on the right, in every state (마감, 결과, 로그인 전); it opens 투표 현황 (app.mjs, member-label.mjs).
  const status = voteStatusLine(event.id, answered, event.deadline, event.canVote && !event.cancelled, Date.now(), icon('chevron-right', 16), esc,
    'vote-status', event.counts?.guests ?? 0);
  const notes = event.notes ? `<p class="public-share-body">${esc(event.notes)}</p>` : '';
  // 취소된 일정 is a state, so it shows; 참석 투표 only names the card for reading programs (2026-12-09).
  const label = event.cancelled ? '취소된 일정' : '';
  const type = home ? `${event.date === today() ? '<span class="today-label">TODAY</span>' : ''}${label}${pinMark(event)}` : label;
  return memberCard('vote', type, event.title, head, notes
    + (capacityInfo(event) ? `<p class="public-form-note">${capacityInfo(event)}</p>` : '')
    + voteResponse(event, vote, eligible, voteSaved, signedIn, status)
    + (answering ? '' : countsBlock(event.counts, event)), 'vote-card', home ? 'member-next-title' : '', '참석 투표');
}

// 투표 없는 일정 (환씨 결정 2026-12-09, FLOW.md 17): the same card head — title, when, where — and the 공개 안내, then one
// line that there is no vote; no choices, no counts, no 마감. 출석 is the organisers' 현장 참석.
const noVoteWords = '투표 없이 진행하는 일정이에요. 출석은 현장에서 운영진이 확인해요.';
function plainCard(event, { home = false } = {}) {
  const head = `<p class="vote-when">${esc(dateLabel(event.date))} <span class="nowrap">${esc(event.time)}–${esc(event.endTime)}</span></p>
    <p class="vote-when">${placeText(event)}</p>`;
  const notes = event.notes ? `<p class="public-share-body">${esc(event.notes)}</p>` : '';
  const label = event.cancelled ? '취소된 일정' : '';
  const type = home ? `${event.date === today() ? '<span class="today-label">TODAY</span>' : ''}${label}${pinMark(event)}` : label;
  return memberCard('vote', type, event.title, head, `${notes}<div class="public-form"><p class="public-status">${event.cancelled ? '<strong>이 일정은 취소됐어요.</strong>' : noVoteWords}</p></div>`,
    'vote-card', home ? 'member-next-title' : '', '일정 안내');
}

// The answer part of a vote: the member's own form (or why there is none). The organisers' 일정 상세 shows the same
// part as 내 응답, since organisers vote as members (ROLES.md 2단계).
// statusLine: the vote card's 마감 한 줄, at the foot of whichever part shows (the organisers' 내 응답 has none).
function voteResponse(event, vote, eligible, voteSaved = false, signedIn = true, statusLine = '') {
  const status = vote?.waitingPosition ? ` · 대기 ${vote.waitingPosition}번` : event.capacity && vote?.slot !== 'no' ? ' · 참석 확정' : '';
  const current = vote ? `<p class="public-receipt" role="status">내 응답 <strong>${esc(voteLabel(vote.slot, event))}${vote.lunch && event.mealVote ? ' · 식사 함께' : ''}${event.cancelled ? '' : status}</strong>${voteSaved ? ' <span class="member-confirmed">저장 완료</span>' : ''}</p>` : '';
  const closed = event.voteClosed || deadlinePassed(event);
  const foot = statusLine ? `<div class="vote-foot">${statusLine}</div>` : '';
  let response = `<div class="public-form">${current}<p class="public-status">${closed ? '투표가 마감됐어요.' : '현재는 참석 투표를 받고 있지 않아요.'}</p>
    ${closed && !signedIn ? '<button class="share-button share-button--secondary" type="button" data-action="sign-in">로그인하고 내 응답 보기</button>' : ''}${foot}</div>`;
  if (event.cancelled) {
    response = `<div class="public-form">${current}<p class="public-status"><strong>이 일정은 취소됐어요.</strong>${event.notes ? '위 안내를 확인해 주세요.' : ''}</p>${foot}</div>`;
  } else if (event.canVote && !signedIn) {
    response = `<div class="public-form"><p class="public-status"><strong>투표하려면 로그인해 주세요.</strong></p>
      <button class="share-button share-button--primary" type="button" data-action="sign-in">로그인하고 투표하기</button>${foot}</div>`;
  } else if (event.canVote && eligible) {
    // After one's own vote the form shows the result, locked; 다시 투표하기 opens it again (app.mjs revote).
    // The checked row already says one's own answer (투표·공지 화면 규칙 2026-12-09: no "내 응답 …" line over it); only
    // what the rows cannot say stays — 대기 n번 or 참석 확정 under a 정원 — and 저장 완료 right after saving.
    const said = `${vote?.waitingPosition ? `대기 ${vote.waitingPosition}번` : event.capacity && vote && vote.slot !== 'no' ? '참석 확정' : ''}`;
    const receipt = said || voteSaved ? `<p class="public-receipt" role="status">${said ? `<strong>${said}</strong>` : ''}${voteSaved ? ' <span class="member-confirmed">저장 완료</span>' : ''}</p>` : '';
    response = `<form class="public-form vote-form" data-form="vote" data-id="${esc(event.id)}" data-mode="${vote ? 'result' : 'edit'}">${receipt}
      ${event.capacity ? '<p class="public-form-note">정원이 차면 참석 응답은 대기로 등록돼요. 자리가 나면 순서대로 확정돼요.</p>' : ''}
      <fieldset class="vote-lock"${vote ? ' disabled' : ''}>${choiceFields(event, vote, '식사 함께해요', undefined, event.counts)}</fieldset>
      ${vote && vote.slot !== 'no' ? guestSection(event.id, vote.guests ?? [], vote.guestFee, esc) : ''}
      <p class="inline-error" role="alert" hidden></p>
      <div class="vote-bar"><button class="share-button vote-submit" type="submit">투표하기</button>
      ${vote ? '<button class="share-button vote-again" type="button" data-action="revote">다시 투표하기</button>' : ''}${statusLine}</div>
      ${vote ? '<button class="vote-cancel" type="button" data-action="cancel-vote">응답 취소</button>' : ''}</form>
      ${vote && vote.slot !== 'no' ? `<form id="vote-guest-form-${esc(event.id)}" data-form="vote-guest" data-id="${esc(event.id)}" hidden></form>` : ''}`;
  } else if (event.canVote) {
    response = `<div class="public-form"><p class="public-status"><strong>이 일정에 응답할 수 없어요.</strong>운영진에게 참석 명단을 확인해 주세요.</p>${foot}</div>`;
  }
  return response;
}

// Before sign-in the body is null and only its start (preview) shows, with the way to the whole notice when the start
// was cut (worker/api.mjs noticePreview ends it with …); a short notice is whole in its preview.
export function noticeScreen(notice) {
  const date = `<time datetime="${esc(notice.date)}">${esc(dateLabel(notice.date))}</time>`;
  const more = notice.body === null && notice.preview.endsWith('…');
  const body = `<p class="public-share-body">${esc(notice.body ?? notice.preview)}</p>${more ? `
      <div class="public-form"><p class="public-status"><strong>전체 내용은 로그인 후 볼 수 있어요.</strong></p>
      <button class="share-button share-button--primary" type="button" data-action="sign-in">로그인하고 전체 보기</button></div>` : ''}`;
  return memberPage(memberCard('notice', '', notice.title, date, body, '', '', '모임 공지'), { back: ['notices', '공지'] });
}

// The place before sign-in (worker/api.mjs listPublic, fetchPublic give null): grey words "장소는 로그인 후 보여요" that open the
// 로그인 dialog when pressed (50대 사용자 점검 2026-12-09: the empty grey bar of 2026-11-29 read as a page still loading).
function placeText(event) {
  return event.place === null
    ? '<button type="button" class="member-locked member-locked-text" data-action="sign-in">장소는 로그인 후 보여요</button>'
    : esc(event.place);
}


// What the member can do with one event: 투표하기 / 응답 변경 / 일정 확인 and the sentence that explains it.
function memberEventState(event, signedIn = true) {
  if (event.cancelled) return { action: '일정 확인', primary: false, note: '이 일정은 취소됐어요.' };
  if (event.voteEnabled === false) return { action: '일정 확인', primary: false, note: noVoteWords };
  if (event.myWaitingPosition) return { action: event.canVote ? '응답 변경' : '일정 확인', primary: false,
    note: `내 응답 <strong>대기 ${event.myWaitingPosition}번</strong>` };
  if (event.canVote && !signedIn) return { action: '투표하기', primary: true, note: '' };
  if (event.canVote && event.eligible) {
    return event.mySlot
      ? { action: '응답 변경', primary: false, note: `내 응답 <strong>${esc(optionName(event, event.mySlot))}</strong>` }
      : { action: '투표하기', primary: true, note: '' };
  }
  if (event.mySlot) return { action: '일정 확인', primary: false, note: `내 응답 <strong>${esc(optionName(event, event.mySlot))}</strong>` };
  if (event.canVote) return { action: '일정 확인', primary: false, note: '이 일정에 응답할 수 없어요. 운영진에게 참석 명단을 확인해 주세요.' };
  return { action: '일정 확인', primary: false, note: event.voteClosed || deadlinePassed(event) ? '투표가 마감됐어요.' : '현재는 참석 투표를 받고 있지 않아요.' };
}

function nextEventCard(event, signedIn) {
  const state = memberEventState(event, signedIn);
  // Today's event card opens with TODAY and the date instead of a label.
  const isToday = event.date === today();
  // 취소된 일정 shows; 참석 투표 · 다음 일정 name the card for reading programs only (2026-12-09).
  const kind = event.cancelled ? '취소된 일정' : '';
  const spoken = `<span class="sr-only">${event.canVote ? '참석 투표' : '다음 일정'}</span>`;
  const deadline = event.deadline && event.voteEnabled !== false ? `<div><dt>마감</dt><dd>${esc(deadlineLabel(event.deadline))}</dd></div>` : '';
  return `<article class="public-share-card member-next" aria-labelledby="member-next-title">
    <header class="public-story-head share-art--vote">${courtLines}${spoken}${isToday ? `<div class="today-in">${todayHead(today())}</div>${pinMark(event)}` : kind || event.pinnedAt ? `<span class="public-share-type">${kind}${pinMark(event)}</span>` : ''}
      <h2 id="member-next-title" class="public-title">${esc(event.title)}</h2><time datetime="${esc(event.date)}">${esc(isToday ? `${event.time}–${event.endTime}` : dateLine(event))}</time></header>
    <div class="public-share-content">
      <dl class="public-event-facts"><div><dt>장소</dt><dd>${placeText(event)}</dd></div>${deadline}</dl>${event.voteEnabled === false ? '' : countsBlock(event.counts, event)}
      ${state.note ? `<p class="member-answer">${state.note}</p>` : ''}
      <a class="share-button ${state.primary ? 'share-button--primary' : 'share-button--secondary'} member-next-action" href="#event/${encodeURIComponent(event.id)}">${state.action}</a>
    </div></article>`;
}

// The months of each 구간 of a half under the 모임 규칙 (worker/api.mjs periodOf): ['7~9월', '10~12월'], ['7월', …].
export function periodMonths(half, periods) {
  const length = 6 / periods;
  return Array.from({ length: periods }, (_, index) => {
    const from = (half === 1 ? 1 : 7) + index * length;
    return length === 1 ? `${from}월` : `${from}~${from + length - 1}월`;
  });
}

const periodName = (periods, index) => periods === 1 ? '반기' : `${index + 1}차 구간`;

// One 구간 of 내 기록 as the club's 출석완료자 명단 sheet keeps it: a date slot per 줄서기 인정 the 모임 규칙 asks for
// (more if earned), a filled slot with its kind when it was not direct. Empty slots are only drawn; the count says how
// many are filled.
function markSlots(label, months, marks, goal) {
  const filled = marks.map(mark => `<li class="member-mark"><span>${Number(mark.date.slice(5, 7))}/${Number(mark.date.slice(8, 10))}</span>${mark.kind === 'direct' ? '' : `<small>${recognitionLabel[mark.kind]}</small>`}</li>`);
  const empty = Array.from({ length: Math.max(0, goal - marks.length) }, () => '<li class="member-mark member-mark-empty" aria-hidden="true"></li>');
  return `<div class="member-marks"><p class="member-marks-head"><strong>${label}</strong><span>${months}</span><span class="member-marks-count">${marks.length} / ${goal}회</span></p>
    <ol class="member-mark-slots">${filled.join('')}${empty.join('')}</ol></div>`;
}

// 출석 in 내 기록: this year by month as bars and the count in all. The live CSP blocks style attributes, so each bar
// is an SVG sized by its viewBox, as 응답 현황 draws them; the numbers are spoken once by the group's label.
function attendanceMonths(year, { months, total }) {
  const max = Math.max(1, ...months);
  const now = today().startsWith(year + '-') ? Number(today().slice(5, 7)) : 0;
  const spoken = months.map((n, index) => `${index + 1}월 ${n}회`).join(', ');
  const bars = months.map((n, index) => `<span class="member-month${index + 1 === now ? ' member-month-now' : ''}"><small>${n || ''}</small>
      <svg viewBox="0 0 1 ${max}" preserveAspectRatio="none"><rect y="${max - n}" width="1" height="${n}"/></svg><span>${index + 1}</span></span>`);
  return `<div class="member-marks"><p class="member-marks-head"><strong>출석</strong><span>${year}년 ${months.reduce((sum, n) => sum + n, 0)}회</span><span class="member-marks-count">전체 ${total}회</span></p>
    <div class="member-months" role="img" aria-label="${year}년 월별 출석: ${spoken}">${bars.join('')}</div></div>`;
}

// 내 기록: this member's 출석 and row of this half's 반기 집계 (progressScreen), so they need not ask an organiser.
// detail: the dates (출석·인정 상세) — only on one's own record; someone else's 출석 현황 is counts (worker/api.mjs
// rosterPerson). title: 내 기록, or '' when the person's name heads the page. attended: this half's 출석, on the 회원 탭.
function recordCard(record, { detail = true, title = '내 기록', attended = null } = {}) {
  if (!record) return '';
  const months = periodMonths(record.half, record.periods.length);
  const reward = record.rewarded ? '수령 완료' : record.eligible ? '수령 대상' : '미수령';
  return `<section class="public-share-card member-list member-record-card" aria-labelledby="member-record"><div class="public-share-content">
    ${title ? `<h1 id="member-record" tabindex="-1">${esc(title)}</h1>` : `<h2 id="member-record" class="sr-only">${record.year}년 ${record.half === 1 ? '상반기' : '하반기'} 출석 현황</h2>`}
    <dl class="public-event-facts"><div><dt>콕 수령</dt><dd><strong>${reward}</strong></dd></div>
      ${record.periods.map((marks, index) => {
        const remaining = Math.max(0, record.goal - marks.length);
        // The 구간 alone names the row ("7~9월 인정" broke into "인 / 정" in the narrow name column).
        return `<div><dt>${months[index]}</dt><dd>줄서기 인정 ${marks.length}/${record.goal}회 · <strong>${remaining ? `${remaining}회 남음` : '목표 달성'}</strong></dd></div>`;
      }).join('')}${attended === null ? '' : `<div><dt>출석</dt><dd>이번 반기 ${attended}회</dd></div>`}</dl>
    <p class="public-form-note aux-note">${record.year}년 ${record.half === 1 ? '상반기' : '하반기'} · 확정된 일정의 기록이에요.</p>
    ${detail ? `<details class="event-past"><summary>출석·인정 상세</summary>
    ${attendanceMonths(record.year, record.attendance)}
    ${record.periods.map((marks, index) => markSlots(periodName(record.periods.length, index), months[index], marks, record.goal)).join('')}
    </details>` : ''}</div></section>`;
}

// One event or notice in the member lists (홈, 일정, 공지); the whole row opens it in the shell. 투표·공지 화면 규칙
// (사용자 결정 2026-12-09, 줄 모양 환씨 결정 2026-12-11, as the 운영진 rows): the title, then "날짜 시간 · 장소" (and the
// kind when it is not 정기, member-label.mjs eventWhen), then the tag with the time left and nothing after it (환씨 결정
// 2026-12-11, FLOW.md 22: no 응답 완료·대기 n번·취소됨 on the row; the event itself says them); the row ends in › alone.
// 회원 일정 줄의 딱지 (환씨 결정 2026-12-10): only 마감 임박, 투표 중 and 투표 마감 (flow.mjs memberBox); the 운영 states
// (마무리 중, 비공개 …) never show here.
function memberTag(event) {
  const now = koreanNow();
  const box = memberBox(event, now);
  return box ? `<span class="record-tag">${rowTag(box, { deadline: event.deadline }, now)}</span>` : '';
}

function memberEventRow(event) {
  const line = memberTag(event);
  return `<li class="member-record" data-date="${esc(event.date)}"><a class="member-record-link" href="#event/${encodeURIComponent(event.id)}">
    <span><strong>${pinMark(event)}${esc(event.title)}</strong>${eventWhen(esc(event.date), esc(event.time), esc(event.place ?? ''), esc(kindPrefix(event).replace(/ · $/, '')))}${line ? `<span class="member-record-meta member-record-parts"><span>${line}</span></span>` : ''}</span>
    <span class="member-record-arrow" aria-hidden="true">${icon('chevron-right', 18)}</span></a></li>`;
}

function memberNoticeRow(notice) {
  return `<li class="member-record"><a class="member-record-link" href="#notices/${encodeURIComponent(notice.id)}">
    <span><strong>${pinMark(notice)}${esc(notice.title)}</strong><time class="member-record-meta" datetime="${esc(notice.date)}">${esc(dateLabel(notice.date))}</time></span>
    <span class="member-record-arrow" aria-hidden="true">${icon('chevron-right', 18)}</span></a></li>`;
}

// heading: 'h1' where the list is the whole screen (일정, 공지), 'h2' among the cards of 홈.
function memberListCard(id, title, rows, empty, heading = 'h2') {
  return `<section class="public-share-card member-list" aria-labelledby="${id}"><div class="public-share-content">
    <${heading} id="${id}"${heading === 'h1' ? ' tabindex="-1"' : ''}>${title}</${heading}>${rows.length ? `<ul class="member-records">${rows.join('')}</ul>` : `<p class="public-form-note">${empty}</p>`}</div></section>`;
}

const noEvents = '게시된 일정이 없어요. 운영진이 일정을 올리면 여기에 보여요.';

// No event yet: the big card still holds its place, as the 운영 홈 does (DESIGN.md 4 회원 화면), with a line instead of 새 회차.
function noNextCard() {
  return `<article class="public-share-card member-next" aria-labelledby="member-next-title">
    <header class="public-story-head share-art--vote">${courtLines}<span class="sr-only">다음 일정</span>
      <h2 id="member-next-title" class="public-title">예정된 일정이 없어요.</h2></header></article>`;
}

// 회원 홈 (FLOW.md 4·5): the big card is the member's first event (memberOrder), the votes they still have to answer
// follow it as one bundle ("응답할 투표 n개"), then the rest in the same order. 내 기록 and the PIN 안내 have their own
// menu (ROLES.md 2단계); an organiser who has yet to set their number sees that first, as it opens the 운영 메뉴.
// first: the first event's own vote ({ event, vote, eligible, voteSaved }, app.mjs loads it); without it (it could not
// load) the card is the summary with a way to the vote.
export function homeScreen({ events, notices }, club, user = null, first = null) {
  const [next, ...others] = memberOrder(events, koreanNow());
  const waiting = others.filter(awaitingVote);
  const later = others.filter(event => !awaitingVote(event));
  const signedIn = Boolean(user);
  const big = !next ? noNextCard() : first?.event?.id === next.id
    ? // The vote's own fields win, but the pin is the listing's (the public vote has none).
    voteCard({ ...next, ...first.event, pinnedAt: next.pinnedAt }, first.vote, first.eligible, first.voteSaved, signedIn, { home: true })
    : nextEventCard(next, signedIn);
  const day = today();
  const todays = events.filter(event => event.date === day && !event.cancelled).length;
  const box = next?.date === day ? '' : todayBox(day, todays, '<a class="today-more" href="#event">일정 더 보기</a>');
  return memberPage(`<h1 class="sr-only" tabindex="-1">${esc(club.name)} 모임 홈</h1>${box}${user?.organizer ? pinCard(user) : ''}${big}
    ${waiting.length ? memberListCard('member-waiting', `응답할 투표 ${waiting.length}개`, waiting.map(event => memberEventRow(event)), '') : ''}
    ${later.length ? memberListCard('member-events', '이후 일정', later.map(event => memberEventRow(event)), '') : ''}
    ${memberListCard('member-notices', '공지', notices.map(memberNoticeRow), '게시된 공지가 없어요.')}${signedIn ? '' : signInCard}`);
}

// 일정 달력 (calendar.mjs): every event on its date; the past, the finished and the cancelled ones quiet.
function calendarEvents(events, now) {
  return events.map(event => ({ date: event.date, title: event.title, kind: eventKindLabels[event.kind] ?? eventKindLabels.regular,
    done: `${event.date}T${event.endTime}` <= now.minute || finished(event, now) }));
}

// 계획된 일정 n개 with the 달력 button at its right end (사용자 요청 2026-11-29: no count line, no folding calendar on the
// page; the month opens in a dialog, calendarScreen).
function plannedHead(count) {
  return `<header class="list-tools"><h2 id="calendar-list-title">계획된 일정 ${count}개</h2>${calendarButton(icon)}</header>`;
}

// The 달력 dialog (app.mjs showCalendar): the month, and the chosen date's events under it, as the 일정 rows of whoever
// opened it (organiser: the 일정 상세 rows and 일정 추가 from today on; member: the vote rows). events: the month's.
export function calendarScreen(events, { month, selected = '', organizer = false }) {
  const now = koreanNow();
  const day = events.filter(event => event.date === selected).sort((a, b) => a.time.localeCompare(b.time));
  const rows = day.map(event => organizer ? eventRow(event, now) : memberEventRow(event));
  const action = organizer && selected && selected >= now.day ? button(`${icon('plus', 16)} 일정 추가`, 'new-event', { id: selected, css: 'text small' }) : '';
  return calendarBlock(calendarEvents(events, now), { month, selected, today: now.day, icon })
    + calendarDayPanel(selected, rows, { listClass: organizer ? 'event-list' : 'member-records', action,
      done: calendarEvents(day, now).every(event => event.done) });
}

// 일정 (회원): every published upcoming event in the member order (FLOW.md 4), each opening its vote.
export function memberEventsScreen({ events }, user) {
  const now = koreanNow();
  const rows = memberOrder(events, now).map(event => memberEventRow(event));
  const content = `<section class="public-share-card member-list" aria-labelledby="member-events"><div class="public-share-content">
    <h1 id="member-events" class="sr-only" tabindex="-1">일정</h1>
    <div class="calendar-other-dates">${plannedHead(rows.length)}${rows.length ? `<ul class="member-records">${rows.join('')}</ul>` : `<p class="public-form-note">${noEvents}</p>`}</div>
    </div></section>`;
  // Before sign-in (사용자 결정 2026-11-29) the 일정 tab shows behind frosted glass, out of reach, with one pill in the
  // middle that opens 로그인. A vote link from the 단체방 (#event/<id>) still opens without sign-in (로그인 없이 보기).
  if (!user) return memberPage(`<div class="locked-view" inert>${content}</div>
    <button type="button" class="locked-pill" data-action="sign-in">${icon('lock')}로그인해야 볼 수 있어요</button>`);
  return memberPage(content);
}

export function memberNoticesScreen({ notices }) {
  return memberPage(memberListCard('member-notices', '공지', notices.map(memberNoticeRow), '게시된 공지가 없어요.', 'h1'));
}

// 내 기록: the record, then the PIN 안내 for a birthday or temporary sign-in; before sign-in what signing in adds.
export function memberRecordScreen({ record }, user = null) {
  // 내 기록 before sign-in (사용자 지적 2026-11-29: a lone button looked bare): the common empty state, one card with
  // the tab's icon, one line of what it holds and 로그인; the tab's name is for reading programs only (사용자 결정 2026-11-29).
  if (!user) return memberPage(`<section class="public-share-card member-empty" aria-labelledby="member-empty-title">
    <span class="member-empty-mark">${icon('user', 28)}</span><h1 id="member-empty-title" class="sr-only" tabindex="-1">내 기록</h1>
    <p>로그인하면 내 출석과 줄서기 기록을 볼 수 있어요.</p>
    <button type="button" class="share-button share-button--primary" data-action="sign-in">로그인</button></section>`);
  // 로그아웃 at the very bottom (사용자 요청 2026-11-29: the menu's own was hard to find from the member screens).
  return memberPage(recordCard(record) + pinCard(user)
    + '<div class="member-logout"><button type="button" class="share-button share-button--secondary" data-action="logout">로그아웃</button></div>');
}

// 회원 탭 (사용자 결정 2026-11-29, docs/superpowers/plans/2026-11-29-member-roster.md): the club's active members in the
// organisers' 회원 관리 list (membersScreen, people mode). Before sign-in the list waits behind frosted glass with the
// 로그인 pill in the middle, as the 일정 탭 does; there is nothing of anyone's to blur, so grey rows stand in for it.
export function peopleScreen(roster, user, filter) {
  if (!user) {
    const rows = Array.from({ length: 6 }, () => '<li><span class="event-link"><span><span class="member-locked-bar"></span></span></span></li>').join('');
    return `<div class="plain-page"><h1 tabindex="-1" class="sr-only">회원</h1><div class="locked-view" inert>
      <div class="list-search"><label class="search-field">${icon('search', 18)}<input type="search" aria-label="회원 이름 검색" placeholder="이름 검색"></label></div>
      <ul class="event-list">${rows}</ul></div>
      <button type="button" class="locked-pill" data-action="sign-in">${icon('lock')}로그인해야 볼 수 있어요</button></div>`;
  }
  const members = roster.members.map(member => ({ ...member, active: true }));
  return membersScreen(members, members.filter(member => member.organizer), user.id, filter, true);
}

// On my own page the lime dot of the lists becomes a pill that says so (사용자 결정 2026-11-29), after the name.
const myPill = '<span class="me-pill">내 정보</span>';

// One person's 출석 현황 (#people/:id): back to 회원, the name (내 정보 on my own, the 운영진 pill), 나이 · 급수 · 소속, then the 내 기록
// card — counts for anyone, the dates and 내 로그인 · 로그아웃 only on my own (사용자 결정 2026-11-29).
export function personScreen({ member, record }, user) {
  const self = member.id === user.id;
  const facts = memberFacts(member, Number(today().slice(0, 4)));
  return memberPage(`<h1 tabindex="-1" class="member-page-title"><span class="name-row">${esc(member.name)}${self ? myPill : ''}${member.organizer ? '<span class="role-pill">운영진</span>' : ''}</span></h1>
    ${facts.length ? `<p class="member-person-facts">${esc(facts.join(' · '))}</p>` : ''}
    ${recordCard(record, { detail: self, title: '', attended: member.attended })}
    ${self ? pinCard(user) + '<div class="member-logout"><button type="button" class="share-button share-button--secondary" data-action="logout">로그아웃</button></div>' : ''}`,
  { back: ['people', '회원'] });
}

// 로그인 창 B안 (환씨 결정 2026-12-09): no ? help and no ← row. The head is only × (the dialog title stays for readers);
// the body is centred: a big title and one grey line, then the field, then the one action. 1단계 is 로그인 · 성함을 입력해
// 주세요 · the name field · 다음; 2단계 is "○○님, 반가워요" · 생년월일 6자리 또는 내 PIN · the six cells · the two-line hint
// · 로그인 중 / the error · 이름 다시 입력 (login-back). The field names are for readers only (the grey line says them).
export function loginForm(name, numberStep) {
  // 생년월일 6자리 (50대 사용자 점검 2026-12-09): the old words with 뒤 read as the back of a 주민번호, so it is never said.
  const label = numberStep ? '생년월일 6자리 또는 내 PIN' : '성함';
  const input = !numberStep
    ? `<input id="login-value" name="name" type="text" value="${esc(name)}" autocomplete="off" autocapitalize="off"
      spellcheck="false" maxlength="64" enterkeyhint="next" required>`
    : `<span class="login-code">
      <input id="login-value" name="credential" type="password" inputmode="numeric" autocomplete="off" enterkeyhint="go"
        maxlength="6" pattern="[0-9]{6}" data-login-code aria-describedby="login-hint" required>
      <span class="login-code-cells" aria-hidden="true">${'<span></span>'.repeat(6)}</span>
    </span>
    <p class="login-hint aux-note" id="login-hint"><span>처음이면 생년월일 6자리예요</span> <span>예: 1965년 3월 5일생 → 650305</span></p>`;
  const heading = numberStep
    ? `<p class="dialog-hero-title" id="login-greeting">${esc(name)}님, 반가워요</p>`
    : '<p class="dialog-hero-title" aria-hidden="true">로그인</p>';
  return `<form class="form login-form" aria-label="로그인" data-form="${numberStep ? 'login' : 'login-name'}">
      <div class="login-intro">${heading}<p class="login-lead"${numberStep ? ' aria-hidden="true"' : ''}>${numberStep ? '생년월일 6자리 또는 내 PIN' : '성함을 입력해 주세요'}</p></div>
      <div class="login-field">
        <label for="login-value" class="sr-only">${label}</label>
        ${input}
        ${numberStep ? `<p class="login-pending" role="status" hidden>${shuttlecockMark('shuttle-spin shuttle-inline')}로그인 중…</p>` : ''}
        <p id="login-error" class="inline-error" role="alert" hidden></p>
      </div>
      <button type="submit" class="btn btn-primary login-submit"${numberStep ? ' hidden' : ''}>${numberStep ? '로그인' : '다음'}</button>
      ${numberStep ? '<button type="button" class="login-retry aux-button" data-action="login-back">이름 다시 입력</button>' : ''}
    </form>`;
}

// The login dialog's title is for readers only (로그인 창 B안, 환씨 결정 2026-12-09: it replaces the ? beside 로그인 of
// 2026-11-29); the eye reads the big title in the body. Closing is ×, Esc or the backdrop.
export const loginTitle = '로그인';

export function messagePage(title, body, actions = '') {
  return `<main id="main-content" class="public-share-page" tabindex="-1"><div class="public-share-card"><h1>${title}</h1>
    <p class="public-share-body">${body}</p>${actions ? `<div class="form-actions message-actions">${actions}</div>` : ''}</div></main>`;
}

/* The shell: the demo's operations shell and dashboard (styles.css), for everyone since ROLES.md 2단계. */

// The same frame and menu names for everyone; the 운영 권한 adds menus (ROLES.md 권한 표). The first four are the
// phone's tab bar.
const organizerSections = [
  ['home', '홈', 'home'], ['event', '일정', 'calendar'], ['notices', '공지', 'megaphone'],
  ['members', '회원 관리', 'users'], ['progress', '반기 집계', 'chart'], ['rules', '모임 규칙', 'sliders'], ['record', '내 기록', 'user'],
];
// 회원 (사용자 결정 2026-11-29): the members' fourth tab is the club's 회원 명단; 내 기록 is their own row in it.
const memberSections = [['home', '홈', 'home'], ['event', '일정', 'calendar'], ['notices', '공지', 'megaphone'], ['people', '회원', 'users']];

// The 운영 메뉴 open with the 운영 권한 and the member's own number (ROLES.md 계정·데이터); the API refuses them otherwise.
export function operating(user) {
  return Boolean(user?.organizer && !user.mustChange);
}

export function appSections(user) {
  return operating(user) ? organizerSections : memberSections;
}

// 카톡 미리보기 (운영 화면 더보기): the chat preview members will see, read from the share page's own tags (app.mjs
// openSharePreview), then the link to paste. The same parts as the demo's share dialog (share.js renderShare).
export function sharePreview(link, preview) {
  const chat = preview ? `<div class="share-chat"><div class="share-chat-head"><strong>카카오톡 미리보기</strong><span>단체방에 이렇게 보여요</span></div>
      <div class="share-chat-thread"><img class="share-brand-mark" width="35" height="35" src="/assets/shuttlecock-icon-96.png" alt="">
        <div class="share-chat-message">${preview.image ? `<img class="share-chat-image" src="${esc(preview.image)}" width="1200" height="630" alt="${esc(preview.alt)}">` : ''}
          <div class="share-chat-caption"><strong>${esc(preview.title)}</strong><span>${esc(preview.description)}</span><small>${esc(new URL(link).host)}</small></div></div></div></div>`
    : '<p class="form-note">미리보기를 불러오지 못했어요. 링크는 그대로 복사할 수 있어요.</p>';
  return `<div class="share-preview">${chat}
    <label class="share-link-field"><span>단체방에 붙여 넣을 링크</span><input type="text" value="${esc(link)}" readonly></label>
    <div class="share-dialog-actions"><button type="button" class="share-button share-button--primary" data-action="copy-share-link" data-id="${esc(link)}">링크 복사</button>
      <a class="share-button share-button--secondary" href="${esc(link)}" target="_blank" rel="noopener">링크 열기</a></div></div>`;
}

export function brand(club) {
  return `<a class="brand" href="${esc(club.home)}"><img class="brand-mark" width="43" height="43" src="/assets/shuttlecock-icon-96.png" alt="">
    <span><strong>${esc(club.name)}</strong>${club.subtitle ? `<small>${esc(club.subtitle)}</small>` : ''}</span></a>`;
}

export function adminMenu(section, user) {
  return `<nav class="navigation" aria-label="모임 메뉴"><div class="nav-heading">${operating(user) ? '모임 운영' : '모임'}</div>
    ${appSections(user).map(([name, title, glyph]) => `<button type="button" class="nav-link${section === name ? ' active' : ''}" data-action="tab" data-id="${name}"${section === name ? ' aria-current="page"' : ''}>${icon(glyph, 19)}<span>${title}</span>${section === name ? '<i aria-hidden="true"></i>' : ''}</button>`).join('')}
  </nav>`;
}

// Phones: a floating bar of four icons, each named under it, follows the screen; the full menu opens from the top bar (DESIGN.md 4).
// The lime mark sits under the current one of the four (DESIGN.md 6 하단 메뉴); app.mjs slides it from the last one.
// data-current places it (styles.css): the live CSP (style-src 'self') drops style attributes written in markup.
function adminTabBar(section, user) {
  const current = appSections(user).slice(0, 4).findIndex(([name]) => name === section);
  return `<nav class="tab-bar" aria-label="바로가기"${current < 0 ? '' : ` data-current="${current}"`}>
    ${current < 0 ? '' : '<span class="tab-bar-mark" aria-hidden="true"></span>'}${appSections(user).slice(0, 4).map(([name, title, glyph]) => `<button type="button" class="tab-bar-link" data-action="tab" data-id="${name}"${section === name ? ' aria-current="page"' : ''}>${icon(glyph, 23)}<span class="tab-bar-name">${title}</span></button>`).join('')}
  </nav>`;
}

// Signed in: 번호 바꾸기 and 로그아웃 (in the ☰ menu on a phone). Before sign-in: 로그인, on every width.
export function accountActions(user) {
  return user ? button(`${icon('lock', 17)} 번호 바꾸기`, 'pin', { css: 'text small' }) + button(`${icon('logout', 17)} 로그아웃`, 'logout', { css: 'text small' })
    : button('로그인', 'sign-in', { css: 'text small' });
}

function sidebarAccount(user) {
  const avatar = `<span class="operator-mark">${icon('user', 18)}</span>`;
  if (!user) {
    return `<button type="button" class="sidebar-user" data-action="sign-in">${avatar}<strong>로그인</strong></button>`;
  }
  return `<details class="profile-menu"><summary class="sidebar-user" id="profile-toggle">${avatar}
    <span class="sidebar-user-info"><strong>${esc(user.name)}</strong><small>${operating(user) ? '운영진' : '회원'}</small></span>
    <span class="profile-caret">${icon('chevron-right', 16)}</span></summary>
    <div class="profile-actions">${accountActions(user)}</div></details>`;
}

export function adminShell(section, contents, club, user, hasEvent = false) {
  const sections = appSections(user);
  // The members' vote opened from a 카톡 link (#vote/:id) is part of 일정 for the menus.
  const menu = section === 'vote' ? 'event' : section;
  const title = sections.find(([name]) => name === menu)?.[1] ?? sections[0][1];
  const schedule = section === 'event' && operating(user);
  const eventDetail = schedule && hasEvent;
  return `<div class="admin-app">
    <aside class="sidebar">${brand(club)}${adminMenu(menu, user)}
      <div class="sidebar-footer">${sidebarAccount(user)}</div>
    </aside>
    <div class="main-shell${schedule ? ' schedule-shell' : ''}">
      <header class="topbar"><div class="topbar-inner">
        <a class="topbar-brand" href="${esc(club.home)}"><img class="brand-mark" width="32" height="32" src="/assets/shuttlecock-icon-96.png" alt=""><strong>${esc(club.name)}</strong></a>
        <button type="button" class="icon-button topbar-menu" data-action="admin-menu" aria-label="메뉴 열기" aria-haspopup="dialog" aria-controls="dialog">${menuIcon}</button>
      </div></header>
      ${schedule ? `<div class="topbar-sub">
        ${eventDetail ? '<button type="button" class="member-back" data-action="event-list">일정</button>' : `<span class="sr-only">${title}</span>`}
        ${hasEvent ? '' : button(`${icon('plus', 16)} 새 일정`, 'new-event', { css: 'text' })}
      </div>` : ''}
      <main class="main-content admin-content" id="main-content" tabindex="-1">${contents}</main>
      ${adminTabBar(menu, user)}
    </div>
  </div>`;
}

// Where a session stands (DESIGN.md 5 회차 진행): 0 회차 준비, 1 참석 투표, 2 당일 출석, 3 마무리, 4 마무리 확정.
export function sessionStage({ event, settlement }) {
  const day = today();
  return settlement?.confirmed ? 4 : event.date < day ? 3 : event.date === day ? 2 : event.published ? 1 : 0;
}

// The tab a session opens on when none was picked: the vote before the day, check-in on the day, wrap-up after it.
export function defaultTab(event) {
  const day = today();
  // 출석 체크 off (FLOW.md 21): there is no 출석 체크 tab, so the day opens on the first tab.
  return event.date > day ? 'poll' : event.date === day ? (event.attendanceEnabled === false ? 'poll' : 'attendance') : 'settlement';
}

// The tabs an event has: 출석 체크 only while its 출석 체크 option is on (FLOW.md 21).
export function eventTabs(event) {
  return sessionTabs.filter(([name]) => name !== 'attendance' || event.attendanceEnabled !== false);
}

// 실제 참석 회원 (FLOW.md 21): 출석 체크 on — those checked in; off — the 참석 answers (대기 aside) when there is a vote;
// null when there is neither, and the 마무리 leaves the members' number empty.
export function actualMembers(event, counts) {
  if (event?.attendanceEnabled !== false) return counts.members;
  return event.voteEnabled === false ? null : comingCount(counts);
}

// 지금 할 일 (DESIGN.md 4 운영 홈): one white card for the first of the 진행 중인 일정 (FLOW.md, flow.mjs): when, the title,
// one fact, where it stands in four steps, that step's numbers and the one thing to do now. No photo, no big number.
// 출석 체크 off (FLOW.md 21): the third step is the day itself, 당일 진행.
function nowSteps(stage, event = {}) {
  const at = Math.min(stage, 3);
  const stepNames = ['일정 준비', '참석 투표', event.attendanceEnabled === false ? '당일 진행' : '출석 체크', '정산'];
  return `<ol class="now-steps" aria-label="일정 진행 ${at + 1}/4단계: ${stepNames[at]}">${stepNames.map((name, index) => {
    const step = stage === 4 || index < at ? 'done' : index === at ? 'now' : 'next';
    return `<li data-step="${step}"${step === 'now' ? ' aria-current="step"' : ''}><i></i>${name}</li>`;
  }).join('')}</ol>`;
}

// The live CSP blocks style attributes, so the bar is an SVG sized by its viewBox (as .member-count-bar is).
function nowStats(items, value, total, label) {
  return `<dl class="now-stats">${items.map(([name, n]) => `<div><dt>${esc(name)}</dt><dd>${n}명</dd></div>`).join('')}</dl>
    <svg class="now-meter" viewBox="0 0 ${Math.max(total, 1)} 1" preserveAspectRatio="none" role="img" aria-label="${label}"><rect width="${Math.min(value, total)}" height="1"/></svg>`;
}

// listing: the organiser's own member listing (worker/api.mjs listPublic), to say when their own answer is missing
// (ROLES.md 결정 5: organisers vote as members). fresh: the first paint, when the bar grows in; the 15-second refresh
// redraws the card without it.
export function homeNow(detail, listing = null, fresh = false) {
  const event = detail?.event;
  if (!event) {
    return `<section class="panel now-card" aria-labelledby="next-event-title"><p class="now-when">지금 할 일</p>
      <h2 id="next-event-title">예정된 일정이 없어요</h2>
      <div class="now-actions">${button('새 일정 만들기', 'new-event')}</div></section>`;
  }
  const stage = sessionStage(detail);
  const active = detail.roster.filter(member => member.active);
  const counts = countEvent(active, []);
  const going = comingCount(counts);
  const responded = going + counts.no + counts.waiting;
  const waiting = active.length - responded;
  const present = detail.roster.filter(row => row.present === true).length;
  const arrived = (detail.guests ?? []).filter(guest => guest.status === 'arrived').length;
  const open = (label, tab, roster = '') => button(label, 'open-event', { id: event.id, tab, roster });
  const noCheck = event.attendanceEnabled === false;
  const attendance = () => noCheck ? `<p class="now-note">출석 체크 없이 진행하는 일정이에요.${event.voteEnabled === false ? '' : ` 참석 예정 ${going}명`}${arrived ? ` · 게스트 ${arrived}명` : ''}</p>` : nowStats(stage === 2 ? [['참석 예정', going], ['출석', present], ['게스트', arrived]]
    : [['출석', present], ['게스트', arrived], ['참석 예정', going]], present, going, `출석 ${present}/${going}명`);
  const vote = event.canVote ? deadlineWords(event.deadline) : event.voteClosed || event.open || deadlinePassed(event) ? '투표가 마감됐어요' : '투표가 닫혀 있어요';
  const [kicker, fact, numbers, actions] = [
    () => ['다음 일정', '아직 회원에게 보이지 않아요. 공개해야 투표할 수 있어요.', '', open('일정 열어 공개하기', 'poll')],
    () => event.voteEnabled === false ? ['다음 일정', `${esc(event.place)} · 투표 없음`, `<p class="now-note">투표 없이 진행하는 일정이에요.${noCheck ? '' : ' 출석은 당일 현장 참석으로 체크해요.'}</p>`,
      button('일정 링크 복사', 'copy-vote-link', { id: event.id, css: 'secondary' })] : ['다음 일정', `${esc(event.place)} · ${esc(vote)}`,
      active.length ? nowStats([...voteOptions(event).map(option => [option.label, counts[option.key] ?? 0]), ...(event.mealVote ? [['식사', counts.lunch]] : []), ...noneCells(event, counts.no), ...(event.capacity ? [['대기', counts.waiting]] : []), ['미응답', waiting]],
        responded, active.length, `응답 ${responded}/${active.length}명`)
        : '<p class="now-note">투표 대상 회원이 없어요. 회원 관리에서 활동 회원을 확인해 주세요.</p>',
      voteClosedForSharing(event, active)
        ? button('마감 안내 복사', 'copy-vote-closed', { id: event.id }) + open('응답 명단 보기', 'poll')
        : open(waiting > 0 ? `미응답 ${waiting}명 보기` : '응답 명단 보기', 'poll', waiting > 0 ? 'silent' : '') + button('투표 링크 복사', 'copy-vote-link', { id: event.id, css: 'secondary' })],
    () => ['오늘 일정', esc(event.place), attendance(), noCheck ? open('일정 보기', 'poll') : open('출석 체크', 'attendance')],
    () => ['정산할 일정', '운동이 끝났어요. 정산만 남았어요.', attendance(), open('정산하기', 'settlement')],
    () => ['정산한 일정', '정산을 확정했어요.', attendance(), open('정산 보기', 'settlement')],
  ][stage]();
  const own = (listing?.events ?? []).some(item => item.id === event.id && awaitingVote(item))
    ? button('내 응답은 아직이에요 · 지금 하기', 'my-vote', { id: event.id, css: 'text now-own' }) : '';
  return `<section class="panel now-card" aria-labelledby="next-event-title"${fresh ? ' data-fresh' : ''}>
    ${event.date === today() ? `<div class="today-in">${todayHead(today())}</div><p class="now-when"><time datetime="${esc(`${event.date}T${event.time}`)}">${esc(`${kindPrefix(event)}${event.time}–${event.endTime}`)}</time></p>`
      : `<p class="now-when">${kicker} · <time datetime="${esc(`${event.date}T${event.time}`)}">${esc(`${kindPrefix(event)}${dateLabel(event.date)} ${event.time}–${event.endTime}`)}</time></p>`}
    <h2 id="next-event-title">${pinMark(event)}${esc(event.title)}</h2>
    <p class="now-fact">${fact}</p>${nowSteps(stage, event)}${numbers}
    <div class="now-actions">${actions}</div>${own}</section>`;
}

// 상단 고정 (FLOW.md 5): a push pin by the title wherever a pinned event or notice shows; pinning itself is on the
// 회차 화면 and the 공지 list.
function pinMark(item) {
  return item?.pinnedAt ? `<span class="pin-mark" title="상단 고정">${icon('pushpin', 15)}<span class="sr-only">상단 고정</span></span>` : '';
}

// 일정 종류 in a line of facts: only the ones other than the usual 정기, and not when the title already says it
// ("수요 번개").
function kindPrefix(event) {
  const label = eventKindLabels[event.kind];
  return label && event.kind !== 'regular' && !event.title.includes(label) ? `${label} · ` : '';
}

// A list on the page itself: a quiet label with one action, then whole rows (.event-link), no box around them.
function homeList(title, titleId, rows, empty, action = '') {
  return `<section class="home-list" aria-labelledby="${titleId}"><header class="list-tools"><h2 id="${titleId}">${title}</h2>${action}</header>
    ${rows.length ? `<ul class="event-list">${rows.join('')}</ul>` : `<p class="muted home-empty">${empty}</p>`}</section>`;
}

function homeRow(action, id, title, detail, { tab = '' } = {}) {
  return `<li><button type="button" class="event-link" data-action="${action}" data-id="${esc(id)}"${tab ? ` data-tab="${tab}"` : ''}><span><strong>${title}</strong><small>${detail}</small></span>${icon('chevron-right', 18)}</button></li>`;
}

// The count excludes the featured event and links to the full schedule (DESIGN.md 4).
export function homeFlows(events, featuredId, now = koreanNow()) {
  const count = flowOrder(events, now).filter(event => event.id !== featuredId).length;
  return `<div class="home-flows"><button type="button" class="event-link" data-action="event-list"><span><strong>다른 일정</strong></span><small>${count}개</small>${icon('chevron-right', 18)}</button></div>`;
}

// 지난 일정: the latest event whose 마무리 is confirmed (unfinished ones are among the 진행 중인 일정), with its counts
// and the 마무리 글 to paste into the group chat.
function homeLast(last) {
  if (!last) return '';
  if (last.failed) return homeList('지난 일정', 'home-last-title', [], '정산한 일정을 불러오지 못했어요. 잠시 뒤 홈을 다시 열어 주세요.');
  const { event, roster, guests } = last;
  const c = countEvent(roster, guests);
  const skipped = roster.filter(row => !row.waitingPosition && attending(row.slot) && row.present === false).length;
  return homeList('지난 일정', 'home-last-title', [homeRow('open-event', event.id, esc(event.title),
    esc(`${dateLabel(event.date)} · 출석 ${c.members}명 · 게스트 ${c.guests}명 · 응답 후 불참 ${skipped}명`), { tab: 'settlement' })], '',
  button('정산 글 복사', 'copy-last-report', { css: 'text small' }));
}


// 운영 홈 윗부분 (member-label.mjs homeTop): TODAY and the date, today's events, the 마감 임박 · 투표 중 · 마무리 중 tiles
// that open those boxes of the 일정 tab, and 새 일정 만들기.
function homeHead(events, day) {
  const now = koreanNow();
  const counts = statusCounts(events, now);
  const titles = events.filter(event => event.date === day && !event.cancelled).sort((a, b) => a.time.localeCompare(b.time)).map(event => event.title);
  return homeTop(day, titles, counts, (box, inner) => `<button type="button" class="home-tile" data-action="event-box" data-id="${box}">${inner}</button>`,
    button(`${icon('plus', 17)} 새 일정 만들기`, 'new-event', { css: 'secondary home-new' }), esc);
}

// 운영 홈: 지금 할 일 card → 다른 일정 → 최근 공지 → 지난 일정, one column (단순화 3). The current menu names the view.
// first: the vote card's event ({ event, vote, eligible, voteSaved }, app.mjs loadHomeVote), the members' home card.
// upcoming: with no event members can see, the first 진행 중인 일정's detail for the 지금 할 일 card (공개하기, 마무리하기).
export function adminHome({ events, notices }, first = null, last = null, listing = null, upcoming = null) {
  // 최근 공지: what members see now; a notice in 보관 is not one of them.
  const recent = notices.filter(notice => notice.published).slice(0, 3).map(notice => homeRow('edit-notice', notice.id, `${pinMark(notice)}${esc(notice.title)}`,
    `<time datetime="${esc(notice.date)}">${esc(dateLabel(notice.date))}</time>`));
  const day = today();
  const [next] = listing ? memberOrder(listing.events, koreanNow()) : [];
  const big = !next ? homeNow(upcoming, listing, true) : first?.event?.id === next.id
    ? voteCard({ ...next, ...first.event, pinnedAt: next.pinnedAt }, first.vote, first.eligible, first.voteSaved, true, { home: true })
    : nextEventCard(next, true);
  const featured = next ?? upcoming?.event;
  return `<div class="home-page"><h1 tabindex="-1" class="sr-only">운영 홈</h1>${homeHead(events, day)}
    <div id="home-now">${big}</div>
    <div id="home-flows">${homeFlows(events, featured?.id)}</div>
    ${homeList('최근 공지', 'home-notices-title', recent, '아직 등록한 공지가 없어요.', button('전체 보기', 'tab', { id: 'notices', css: 'text small' }))}
    ${homeLast(last)}
  </div>`;
}

function voteClosedForSharing(event, roster) {
  return event.voteEnabled !== false && event.published && !event.cancelled && !event.canVote && (event.voteClosed || deadlinePassed(event) || roster.some(person => person.slot));
}

// 일정 단계 화면 공통 뼈대 (사용자 결정 2026-12-09): 투표 링크 복사 is no longer a big button here but the first line of
// the 일정 메뉴 (eventMenu), as 링크 복사 heads the 공지 메뉴; what stays is publishing and, once closed, 마감 안내 복사.
export function voteShareAction(event, roster) {
  if (!event.published) return button('회원에게 공개하기', 'publish-event');
  return voteClosedForSharing(event, roster) ? button('마감 안내 복사', 'copy-vote-closed', { id: event.id }) : '';
}

// The bar under a stage's numbers (the 참석 투표 box's .now-meter): part of a whole, never past it.
function stageMeter(part, whole, label) {
  return `<svg class="now-meter" viewBox="0 0 ${Math.max(whole, part, 1)} 1" preserveAspectRatio="none" role="img" aria-label="${esc(label)}"><rect width="${part}" height="1"/></svg>`;
}

// 출석 체크's numbers at the top, the 참석 투표 box's shape, counted as the bar at the bottom (attendanceCount): members
// here of the 참석 명단 (참석 예정 + 현장 참석 = 출석 + 미출석), then 미출석 and the guests apart, and the bar. Redrawn after
// each tap (app.mjs refreshAttendanceRow).
export function attendanceSummary(roster, guests, counts = countEvent(roster, guests)) {
  const invited = guests.filter(guest => guest.status !== 'cancelled').length;
  const listed = counts.members + counts.missing;
  return `<p class="vote-total">출석 ${counts.members} / ${listed}명</p>
    <p class="muted">미출석 ${counts.missing} · 게스트 도착 ${counts.guests} / ${invited}</p>
    ${stageMeter(counts.members, listed, `출석 ${counts.members}/${listed}명`)}`;
}

export function countEvent(roster, guests) {
  return {
    ...Object.fromEntries(optionKeys.map(key => [key, roster.filter(row => row.slot === key && !row.waitingPosition).length])),
    no: roster.filter(row => row.slot === 'no').length,
    lunch: roster.filter(row => row.lunch && !row.waitingPosition).length,
    waiting: roster.filter(row => row.waitingPosition).length,
    members: roster.filter(row => row.present === true).length,
    // 미출석 (사용자 결정 2026-12-09): on the 참석 명단 and not checked in; those folded below are not counted.
    missing: roster.filter(row => attendanceListed(row) && row.present !== true).length,
    guests: guests.filter(row => row.status === 'arrived').length,
  };
}

// One labelled group of a form (.form-group): a small heading and space, no box (DESIGN.md 5 폼).
function formGroup(legend, body) {
  return `<fieldset class="form-group"><legend>${legend}</legend>${body}</fieldset>`;
}

// 일정과 투표를 나눈다 (환씨 결정 2026-12-09, FLOW.md 17; 옵션 2026-12-11, FLOW.md 21): what and where, when, what
// members see — the 일정 — then the 옵션 묶음: 참석 투표 and 출석 체크 side by side, and under them the 투표 설정 (the
// 참석 선택지 (voteOptionsEditor), 투표 마감, 신청 정원, 식사 여부). With 참석 투표 off the 설정 is hidden and not sent (a
// disabled fieldset; platform/form-pickers.js 투표 선택지 편집). No 투표 열기 칸: a vote opens when the event is public. answered: answers per option key, so an answered option is not taken out.
// defaultCapacity: the number the 정원 칸 starts from when 정원 설정 is turned on (모임 규칙's, or 20).
// waiting: 일정 수정's 대기 count, for "대기 n명이 바로 확정돼요." while 정원 설정 is off.
export function eventForm(event, id = '', answered = {}, defaultCapacity = null, waiting = 0) {
  const time = { type: 'time', attrs: 'required', pair: true };
  const on = event.voteEnabled !== false;
  const options = voteOptions(event).length ? voteOptions(event) : newVoteOptions();
  return form('event',
    formGroup('기본 정보', `<div class="form-grid">
      ${field('일정 제목', 'title', event.title, { wide: true, attrs: 'required maxlength="120"' })}
      ${field('장소', 'place', event.place, { wide: true, attrs: 'required maxlength="120"' })}
      ${select('일정 종류', 'kind', Object.entries(eventKindLabels), event.kind ?? 'regular')}
    </div>`)
    + formGroup('날짜와 시간', `<div class="form-grid">
      ${field('날짜', 'date', event.date, { type: 'date', wide: true, attrs: 'required' })}
      ${field('시작 시간', 'time', event.time, time)}
      ${field('종료 시간', 'endTime', event.endTime, time)}
    </div>`)
    + formGroup('공개 설정', `<div class="form-grid">
      ${textarea('공개 안내 (선택)', 'notes', event.notes, 'maxlength="3000" placeholder="날짜별 준비물이나 안내를 적어 주세요."')}
    </div>`
      + check('회원에게 일정 공개', 'published', event.published))
    + formGroup('옵션', `<div class="option-checks">${check('참석 투표', 'voteEnabled', on)}${check('출석 체크', 'attendanceEnabled', event.attendanceEnabled !== false)}</div>`
      + `<small class="form-note aux-note vote-off-note"${on ? ' hidden' : ''}>참석 투표를 켜면 항목·마감·정원·식사를 정해요. 공개하면 바로 투표가 열려요.</small>
      <fieldset class="vote-settings" data-vote-settings${on ? '' : ' disabled hidden'}><legend class="sr-only">투표 설정</legend><div class="form-grid">
      ${voteOptionsEditor(options, { escape: esc, answered, x: icon('x', 18), none: noneLabel(event) })}
      ${deadlinePicker(deadlinePresetOf(event.date, event.time, event.deadline), event.deadline,
        field('투표 마감 (한국 시간)', 'deadline', event.deadline, { type: 'datetime-local', wide: true, attrs: 'required' }))}
      ${capacityStepper({ value: event.capacity ?? defaultCapacity ?? 20, none: event.capacity == null, help: '정원이 차면 대기로 등록돼요.', waiting })}
    </div>`
      // 식사 옵션 (환씨 결정 2026-12-09, FLOW.md 16): off for a new event; 일정 수정 and 다음 주 일정 keep the event's value.
      + check('식사 여부도 묻기', 'mealVote', event.mealVote) + '</fieldset>'),
    id ? '일정 저장' : '일정 만들기', id);
}

const sessionTabs = [['poll', '참석 투표'], ['attendance', '출석 체크'], ['settlement', '정산']];

// One event in the 일정 list: the whole row opens its detail (FLOW.md 5 운영 일정 화면). 줄 위계 (환씨 결정 2026-12-11):
// the title at --t2 600, "날짜 시간 · 장소" (and the kind when it is not 정기) in the text colour, then the tag line.
function eventLink(event, title, detail) {
  return `<li data-date="${esc(event.date)}"><button type="button" class="event-link" data-action="open-event" data-id="${esc(event.id)}"><span><strong>${title}</strong>${eventWhen(esc(event.date), esc(event.time), esc(event.place ?? ''), esc(kindPrefix(event).replace(/ · $/, '')))}${detail ? `<small>${detail}</small>` : ''}</span>${icon('chevron-right', 18)}</button></li>`;
}

// 일정 (#event): 계획된 일정 n개 with the 달력 button, then the unfinished events in four groups (환씨 결정 2026-12-11,
// flow.mjs eventBoxes): each its words and a grey "n개" on the page, then a white box of its rows, each row's third line
// led by its state tag;
// then the finished ones (마무리 확정 or 취소) folded under 끝난 일정, latest first. Each box has an id (#box-voting) the
// 운영 홈's tiles scroll to.
function eventList(events) {
  const now = koreanNow();
  const boxes = eventBoxes(events, now);
  const count = boxes.reduce((sum, [, list]) => sum + list.length, 0);
  const past = events.filter(event => finished(event, now))
    .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
  return `<h1 tabindex="-1" class="sr-only">일정</h1>
    <div class="calendar-other-dates">${plannedHead(count)}
    ${count ? boxes.map(([box, list]) => eventBoxSection(box, list.map(event => eventLink(event, `${pinMark(event)}${esc(event.title)}`, boxRowLine(event, box, now))))).join('')
      : '<p class="muted home-empty">진행 중인 일정이 없어요.</p>'}
    ${past.length ? `<details class="event-past"><summary>끝난 일정 ${past.length}개${icon('chevron-right', 16)}</summary><ul class="event-list">${past.map(event => eventRow(event, now)).join('')}</ul></details>` : ''}</div>`;
}

// One 일정 묶음 (screens.js eventBoxSection has the same markup): the head on the grey page, the rows in a white box.
function eventBoxSection(box, rows) {
  return `<section class="event-group" id="box-${box}" aria-labelledby="box-${box}-title" tabindex="-1"><header class="event-box-head"><h2 id="box-${box}-title">${boxTitles[box]}</h2><span class="event-box-count">${rows.length}개</span></header>
    <div class="event-box"><ul class="event-list">${rows.join('')}</ul></div></section>`;
}

// 일정 목록 줄 단순화 (환씨 결정 2026-12-11, FLOW.md 22): a row is 제목 / 날짜 시간 · 장소 / 딱지, nothing after the tag.
// The third line of a row in a box is its state tag with the time left (member-label.mjs rowTag); the 오늘 box has none,
// and 투표 없음 shows only at the head of the event, so those rows are two lines.
function boxRowLine(event, box, now) {
  return box === 'today' ? '' : statusTag(event, eventStatus(event, now), now);
}

function statusTag(event, status, now) {
  if (status === 'novote') return '';
  return rowTag(status, { deadline: event.deadline, late: Math.round((Date.parse(now.day) - Date.parse(event.date)) / 86400000) }, now);
}

// One row of a date in the 달력 dialog or of 끝난 일정: an unfinished event's third line is its state tag (TODAY on the
// day), as in the boxes; a finished one says it was wrapped up or cancelled.
export function eventRow(event, now = koreanNow()) {
  const status = eventStatus(event, now);
  if (status) return eventLink(event, `${pinMark(event)}${esc(event.title)}`, statusTag(event, status, now));
  return eventLink(event, esc(event.title), event.cancelled ? '취소' : '정산 완료');
}

// 일정 상세 머리 (환씨 결정 2026-12-10): one white box — the state tag and the 일정 메뉴 (···) on one line, the title at
// --t1, then three lines with an icon each: 날짜·시간, 장소, and 마감 with how long is left ("투표 마감" once it has
// passed; none for 투표 없는 일정). A finished or cancelled event has no box tag, so its head says so in the quiet tag.
function eventHead(event, box, tools, closed) {
  const tag = box ? stageTag(box) : `<span class="stage-tag">${event.cancelled ? '취소' : '정산 완료'}</span>`;
  const facts = [['calendar', `${kindPrefix(event)}${dateLabel(event.date)} ${event.time}–${event.endTime}`], ['pin', event.place],
    ...(event.voteEnabled === false ? [] : [['clock', deadlineFact({ ...event, voteClosed: closed }, event.deadline)]])];
  return `<header class="event-head stage-card"><div class="event-head-top">${tag}${tools}</div><h1 tabindex="-1">${pinMark(event)}${esc(event.title)}</h1>
    <ul class="event-facts">${facts.map(([glyph, text]) => `<li>${icon(glyph, 18)}<span>${esc(text)}</span></li>`).join('')}</ul></header>`;
}

// own: the organiser's own answer ({ vote, eligible, saved }); 내 응답 shows when they are on the roster or answered.
// month: the list's calendar month (calendar.mjs); calendarOpen: whether the list shows it.
// view: tab (the tab picked), own (the organiser's own answer, below), month and calendarOpen (the list's calendar,
// calendar.mjs), onlyUnmarked (당일 출석 shows only the members not yet checked), myVoteOpen (내 응답 is unfolded).
export function eventScreen(events, detail, { tab = null, own = null, onlyUnmarked = false, myVoteOpen = false, othersOpen = false } = {}) {
  const event = detail?.event;
  if (!event) {
    return `<div class="event-page">${eventList(events)}</div>`;
  }
  const { roster, guests, settlement } = detail;
  const counts = countEvent(roster, guests);
  // A cancelled event says so with the way back in sight; 일정 취소 itself is in the 회차 메뉴 (eventMenu).
  const cancelled = event.cancelled && !settlement?.confirmed
    ? `<div class="event-cancelled"><p><strong>취소한 일정이에요.</strong> ${event.published ? '같은 링크에서 취소 상태를 확인할 수 있어요.' : '회원에게 공개되지 않은 일정이에요.'}
      받은 응답은 그대로 있어요.</p>
      ${event.published ? button('취소 안내 복사', 'copy-event-update', { id: event.id, css: 'secondary small' }) : ''}
      ${button('취소 풀기', 'restore-event', { id: event.id, css: 'text small' })}</div>` : '';
  // 박스 동작 (DESIGN.md 5): one 더보기 (점 세 개) at the head's top-right holds them all, 상단 고정 and 일정 수정 first
  // (사용자 요청 2026-11-29: the icons crowded the title). A pinned event shows its mark before the title.
  const open = !settlement?.confirmed && !event.cancelled;
  const tools = boxActions(iconAction('more', 'event-menu', { id: event.id, label: `${event.title} 일정 메뉴` }));
  // The event names the screen: its title, one line of when and where, one line of where it stands — the words of its
  // row in the list (일정 섹션 정보 순서, 사용자 승인 2026-11-30: a past event says 마무리 중 · n일 지남, not 공개 중 ·
  // 투표 마감), black when it is due. No box.
  const box = eventStatus({ ...event, settled: Boolean(settlement?.confirmed) }, koreanNow());
  const head = eventHead(event, box, tools, deadlinePassed(event) || event.voteClosed) + cancelled;
  // The three steps of a session are tabs, as in the demo (screens.js eventDetail), so the gym check-in is one tap away.
  const current = tab === 'attendance' && event.attendanceEnabled === false ? defaultTab(event) : tab ?? defaultTab(event);
  const nav = `<nav class="tabs" aria-label="일정 단계">${eventTabs(event).map(([name, label]) => [name, name === 'poll' ? firstTabLabel(event) : label]).map(([name, label]) => `<button type="button" data-action="event-tab" data-id="${name}"${name === current ? ' aria-current="page"' : ''}>${label}</button>`).join('')}</nav>`;
  const guestList = guestsPanel(guests, settlement?.confirmed, detail.guestFee);
  // 내 응답 (ROLES.md 2단계: organisers vote as members): one line under the numbers that says the answer and unfolds
  // the same form the members get, so the names to chase stay on the first screen. app.mjs keeps it open through a save.
  const mine = own && (own.eligible || own.vote)
    ? `<details class="event-past my-vote" id="my-vote"${myVoteOpen ? ' open' : ''}><summary>내 응답 · ${own.vote ? esc(`${voteLabel(own.vote.slot, event)}${own.vote.waitingPosition ? ` · 대기 ${own.vote.waitingPosition}번` : ''}${own.vote.lunch && event.mealVote ? ' · 식사' : ''}`)
      : event.canVote ? '아직 안 했어요' : '응답하지 않았어요'}${icon('chevron-right', 16)}</summary>${voteResponse(event, own.vote, own.eligible, own.saved, true)}</details>` : '';
  const late = !event.canVote && deadlinePassed(event) && (event.open || event.date >= today())
    ? '<p class="form-note">투표 마감 시각이 지났습니다. 다시 받으려면 마감 시각을 먼저 변경해 주세요.</p>' : '';
  // 카톡 공유 is copying the vote link (DESIGN.md 5 카톡 공유); the KakaoTalk preview waits in 더보기.
  // 응답 흰 상자 (환씨 결정 2026-12-10): the numbers, the bar, a grey cell per 선택지 (불참, 식사 too), then 미응답 ·
  // 응답한 side by side, all in one white box.
  const vote = `<section class="vote-box stage-card" aria-label="참석 투표 현황"><div id="vote-counts">${voteSummary(roster, event)}</div>
    ${voteRoster(event, roster)}${late}<div class="now-actions" id="vote-share">${voteShareAction(event, roster)}</div></section>`;
  // 투표 없는 일정 (FLOW.md 17): no numbers, names or 내 응답; the 출석 체크 tab takes everyone by 현장 참석.
  const poll = event.voteEnabled === false
    ? `<section class="vote-box stage-card" aria-label="참석 투표"><p class="vote-total">투표 없음</p><p class="muted">투표 없이 진행하는 일정이에요.${event.attendanceEnabled === false ? '' : ' 출석은 출석 체크에서 현장 참석으로 기록해요.'}</p>
      <div class="now-actions" id="vote-share">${event.published ? '' : button('회원에게 공개하기', 'publish-event')}</div></section>`
    : vote + mine;
  // 공개 안내 is what members read with the vote: last on 참석 투표 (일정 섹션 정보 순서), not above the numbers.
  const notes = event.notes ? `<section class="event-notes-box stage-card" aria-labelledby="event-notes-title"><header class="list-tools"><h2 id="event-notes-title" class="stage-title">공개 안내</h2></header>
    <p class="event-notes">${esc(event.notes)}</p></section>` : '';
  const content = current === 'attendance' ? attendancePanel(event, roster, counts, settlement?.confirmed, onlyUnmarked, guestList, guests, othersOpen)
    : current === 'settlement' ? settlementPanel(settlement, counts, detail.carryStock, guests, roster, event) : poll + guestList + notes;
  return `<div class="event-page event-detail">${head}${nav}${content}</div>`;
}

// 참석 투표 현황: how many of the active members answered, then each way, and the bar (the 운영 홈 card's numbers).
// Redrawn every 15 seconds (app.mjs refreshVoteCounts).
export function voteSummary(roster, event = {}) {
  const active = roster.filter(member => member.active);
  const counts = countEvent(active, []);
  const responded = comingCount(counts) + counts.no + counts.waiting;
  const cells = [...voteOptions(event).map(option => [option.label, counts[option.key] ?? 0]), ...noneCells(event, counts.no), ...(event.mealVote ? [['식사', counts.lunch]] : [])];
  return `<div class="vote-box-top"><p class="vote-total">응답 ${responded} / ${active.length}명</p>${event.capacity ? `<p class="muted">${capacityInfo(event, countEvent(roster, []))}</p>` : ''}</div>
    <svg class="now-meter" viewBox="0 0 ${Math.max(active.length, 1)} 1" preserveAspectRatio="none" role="img" aria-label="응답 ${responded}/${active.length}명"><rect width="${responded}" height="1"/></svg>
    <ul class="vote-cells">${cells.map(([label, count]) => `<li><span>${esc(label)}</span><strong>${count}명</strong></li>`).join('')}</ul>`;
}

// 응답 명단 (사용자 결정 2026-12-09): the names are not spread on the page. One quiet line of text buttons —
// "미응답 n명 ›", "대기 n명 ›", "응답한 n명 ›" — each opens the names in a dialog (rosterList); a button with no one behind it
// is not there, and with no one left to answer the line says "모두 응답했어요." instead. In the dialog the names wrap as
// tags (.name-chips) and one tap on a name opens 회원 응답 변경 for that member in the same dialog (never two layers);
// the answered come in one group per 참석 선택지 in its order, then 불참. A locked roster shows the names only.
const rosterLabels = { silent: '미응답', waiting: '대기', answered: '응답한' };
function rosterGroups(roster, event = {}) {
  const byName = (a, b) => a.name.localeCompare(b.name, 'ko');
  const answered = roster.filter(person => person.slot && !person.waitingPosition);
  return {
    silent: roster.filter(person => person.active && !person.slot).sort(byName),
    waiting: roster.filter(person => person.waitingPosition).sort((a, b) => a.waitingPosition - b.waitingPosition),
    answered,
    groups: voteSlots(event).map(slot => [slot, optionName(event, slot)])
      .map(([slot, label]) => [label, answered.filter(person => person.slot === slot).sort(byName)]).filter(([, people]) => people.length),
  };
}

export function voteRoster(event, roster) {
  const lists = rosterGroups(roster, event);
  const open = kind => lists[kind].length ? `<button type="button" class="roster-open" data-action="roster" data-id="${kind}" aria-haspopup="dialog">${rosterLabels[kind]} ${lists[kind].length}명${icon('chevron-right', 16)}</button>` : '';
  const none = `<p class="muted roster-empty">${roster.some(person => person.active) ? '모두 응답했어요.' : '이 일정에 등록된 회원이 없습니다.'}</p>`;
  return `<section class="vote-roster" aria-label="응답 명단">${lists.silent.length ? open('silent') : none}${open('waiting')}${open('answered')}</section>`;
}

// The roster dialog's title ("미응답 4명") and names, for app.mjs openRoster.
export function rosterTitle(roster, kind) {
  return `${rosterLabels[kind]} ${rosterGroups(roster)[kind]?.length ?? 0}명`;
}
export function rosterList(event, roster, kind, locked = false) {
  const chip = (person, note = '') => {
    const body = `${memberNameTag(person, esc)}${nameNotes(note.split(' · '), esc)}`;
    return `<li>${locked ? `<span class="name-chip">${body}</span>`
      : `<button type="button" class="name-chip" data-action="vote-override" data-id="${esc(person.id)}" aria-label="${esc(`${person.name}${note ? ` ${note}` : ''} 응답 변경`)}">${body}</button>`}</li>`;
  };
  const chips = items => nameBox('', `<ul class="name-chips">${items.join('')}</ul>`);
  const lists = rosterGroups(roster, event);
  const note = person => [person.lunch && event.mealVote ? '식사' : '', person.active ? '' : '비활성'].filter(Boolean).join(' · ');
  const body = kind === 'answered'
    ? lists.groups.map(([label, people]) => nameBox(`${esc(label)} ${people.length}명`, `<ul class="name-chips">${people.map(person => chip(person, note(person))).join('')}</ul>`)).join('')
    : kind === 'waiting' ? chips(lists.waiting.map(person => chip(person, `대기 ${person.waitingPosition}번 · ${voteLabel(person.slot, event)}`)))
      : chips(lists.silent.map(person => chip(person)));
  return `<div class="roster-names">${body || '<p class="muted">해당하는 회원이 없어요.</p>'}</div>`;
}

// 회차 메뉴 (eventScreen 더보기): the session's rarely used actions, the same ones and rules as before they moved here.
// 상단 고정 and 회차 수정 are icons on the box.
export function eventMenu({ event, settlement }) {
  const open = !settlement?.confirmed && !event.cancelled;
  return `<div class="menu-actions action-menu">${[
    // 투표 링크 복사 first, as 링크 복사 heads the 공지 메뉴 (사용자 결정 2026-12-09); only a published event has a link.
    button('투표 링크 복사', 'copy-vote-link', { id: event.id, css: 'secondary', disabled: !event.published }),
    open ? button(event.pinnedAt ? '상단 고정 풀기' : '상단 고정', 'pin-event', { id: event.id, css: 'secondary' }) : '',
    button('일정 수정', 'edit-event', { css: 'secondary' }),
    button(event.published ? '공개 내리기' : '링크 공개', 'publish-event', { css: 'secondary' }),
    // 투표 마감 (마감 전에 닫기) and 투표 다시 열기 (환씨 결정 2026-12-11, FLOW.md 21): a vote opens when the event is
    // published, so the menu only closes it early or opens it again. Opening a vote whose deadline has passed would say
    // "열었어요" while members still cannot answer, so it waits for a new deadline.
    button(event.open ? '투표 마감' : '투표 다시 열기', 'toggle-vote', { css: 'secondary', disabled: event.voteEnabled === false || !event.published || event.cancelled || (!event.open && deadlinePassed(event)) }),
    button('다음 주 복제', 'clone-event', { css: 'secondary' }),
    // The KakaoTalk preview of the link the copy icon gives (worker/index.mjs shareTags).
    button('카톡 미리보기', 'copy-vote', { id: event.id, css: 'secondary', disabled: !event.published }),
    event.published && !event.cancelled ? button('변경 안내 복사', 'copy-event-update', { id: event.id, css: 'secondary' }) : '',
    // 일정 취소 (FLOW.md 10): asked once more in its own dialog.
    open ? button('일정 취소', 'cancel-event', { id: event.id, css: 'text' }) : '',
  ].join('')}</div>`;
}

// 공지 메뉴 (사용자 요청 2026-11-29): 링크 복사, 상단 고정, 공지 수정, 카톡 미리보기 and, last and quiet, 보관 in the one
// 더보기. A notice in 보관 has 다시 공개 and 공지 수정 only: no link to copy, nothing to pin.
export function noticeMenu(notice) {
  const actions = notice.published ? [
    button('링크 복사', 'copy-notice-link', { id: notice.id, css: 'secondary' }),
    button(notice.pinnedAt ? '상단 고정 풀기' : '상단 고정', 'pin-notice', { id: notice.id, css: 'secondary' }),
    button('공지 수정', 'edit-notice', { id: notice.id, css: 'secondary' }),
    button('카톡 미리보기', 'copy-notice', { id: notice.id, css: 'secondary' }),
    button('보관', 'archive-notice', { id: notice.id, css: 'text' }),
  ] : [
    button('다시 공개', 'restore-notice', { id: notice.id, css: 'secondary' }),
    button('공지 수정', 'edit-notice', { id: notice.id, css: 'secondary' }),
  ];
  return `<div class="menu-actions action-menu">${actions.join('')}</div>`;
}

const recognitionLabel = { approved: '별도 승인' };

// 출석은 운영진만 체크한다 (사용자 결정 2026-12-09): a member not checked in did not come; there is no 불참 확인 (a stored
// present false reads as not checked in). The 참석 명단 is who said they come (any 참석 선택지, not waiting) and whoever is
// checked in, so a 현장 참석 moves up and moves back down when the check is taken off.
export function attendanceListed(row) {
  return row.present === true || (!row.waitingPosition && attending(row.slot));
}

// One row of 당일 출석: the name, then three checks of one tap each, as on the club's paper sheet (사용자 결정 2026-11-29):
// 출석, 콕 2개 (handed in two shuttlecocks) and 줄서기 (줄서기 인정: 직접; 대타·별도 승인 in 출석 상세). 콕 2개 and 줄서기
// mark the member present too. The name (with a small ›, as a 게스트 row) opens 출석 상세 (사용자 결정 2026-12-09: no ⋯ at
// the row's end). A member folded below (not on the 참석 명단) has one button, 현장 참석, which checks them in and moves
// them up. The live app redraws only this row after a tap (app.mjs markAttendance), or the panel when the row moves.
// 정산 개편 (환씨 결정 2026-12-11, FLOW.md 23): 콕 2개 is no longer a check (what was recorded stays in the data); 줄서기
// opens the 줄서기 창 (직접 줄서기 / 대타, member-label.mjs lineForm) and its label goes under the name.
const attendanceMarks = [['mark-present', '출석'], ['mark-line', '줄서기']];

export function attendanceRow(event, person, confirmed) {
  const present = person.present === true;
  const listed = attendanceListed(person);
  const pressed = { 'mark-present': present, 'mark-line': person.recognition === 'direct' || person.recognition === 'substitute' };
  const answer = person.slot ? voteLabel(person.slot, event) : '투표 미참여';
  const facts = [person.waitingPosition ? `대기 ${person.waitingPosition}번` : '', answer, person.lunch && event.mealVote ? '식사' : ''].filter(Boolean).join(' · ');
  const line = lineLabel(person);
  const off = confirmed ? ' disabled' : '';
  const mark = ([action, label]) => `<button type="button" class="att-mark" data-action="${action}" data-id="${esc(person.id)}" aria-pressed="${pressed[action]}" aria-label="${esc(person.name)} ${label}"${off}><span class="att-check" aria-hidden="true"></span>${label}</button>`;
  const marks = listed ? attendanceMarks.map(mark).join('')
    : `<button type="button" class="att-mark att-walk-in" data-action="mark-present" data-id="${esc(person.id)}" aria-pressed="false" aria-label="${esc(person.name)} 현장 참석"${off}>현장 참석</button>`;
  return `<li data-member="${esc(person.id)}" data-search="${esc(person.name)}" data-selected="${present}">
      <button type="button" class="att-name" data-action="attendance" data-id="${esc(person.id)}" aria-label="${esc(person.name)} 출석 상세"${off}>
        <span>${memberNameTag(person, esc)}${line ? `<small class="att-line-label">${esc(line)}</small>` : ''}<small>${esc(facts)}</small></span>${confirmed ? '' : icon('chevron-right', 18)}</button>
      <div class="att-marks${listed ? '' : ' att-marks-one'}">${marks}</div>
    </li>`;
}

export function attendanceCount(counts) {
  return `출석 ${counts.members}명 · 미출석 ${counts.missing}명`;
}

// 당일 출석: the names first in the order of the 참석 선택지 (선발, then 후발), a tap each; then the 게스트, who come to the gym too (guestList,
// 일정 섹션 정보 순서 2026-11-30: they were under every member); the members who said 불참 or nothing wait folded
// below, a 현장 참석 joining the names above. The count stays in sight at the bottom with 미출석만 보기.
function attendancePanel(event, roster, counts, confirmed, onlyUnmarked = false, guestList = '', guests = [], othersOpen = false) {
  const order = voteSlots(event);
  const favor = row => row.slot && order.includes(row.slot) ? order.indexOf(row.slot) : order.length;
  const byOrder = (a, b) => favor(a) - favor(b) || a.name.localeCompare(b.name, 'ko');
  const coming = roster.filter(attendanceListed).sort(byOrder);
  const others = roster.filter(row => !coming.includes(row)).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const list = people => `<ul class="att-list">${people.map(person => attendanceRow(event, person, confirmed)).join('')}</ul>`;
  return `<section id="attendance" class="att" aria-label="출석 체크"${onlyUnmarked ? ' data-only="unmarked"' : ''}>
    <section class="vote-box stage-card" id="att-summary" aria-label="출석 현황">${attendanceSummary(roster, guests, counts)}</section>
    <div class="stage-card att-card"><div class="list-tools">${search('attendance')}${button(`${icon('refresh', 16)} 새로고침`, 'refresh', { css: 'text small' })}</div>
    ${confirmed ? '<p class="form-note">정산한 일정입니다. 출석을 고치려면 정산 확인을 먼저 해제해 주세요.</p>' : ''}
    ${roster.length ? '' : '<p class="muted home-empty">이 일정에 등록된 회원이 없습니다.</p>'}
    ${coming.length ? list(coming) : roster.length ? `<p class="muted home-empty">${event.voteEnabled === false ? '투표 없는 일정이에요. 온 회원은 아래에서 현장 참석을 눌러 주세요.' : '참석한다고 응답한 회원이 아직 없어요.'}</p>` : ''}</div>
    ${guestList}
    ${others.length ? `<details class="event-past att-others stage-card"${coming.length && !othersOpen ? '' : ' open'}><summary><span class="stage-title">참석 예정이 아닌 회원 ${others.length}명</span>${icon('chevron-right', 16)}</summary>${list(others)}</details>` : ''}
    <div class="att-foot"><strong id="att-count" role="status">${attendanceCount(counts)}</strong>
      <button type="button" class="btn btn-text btn-small" data-action="att-filter" aria-pressed="${onlyUnmarked}">미출석만 보기</button></div>
  </section>`;
}

// kinds: the 인정 방식 this club counts (모임 규칙); a kind already recorded stays listed so saving keeps it.
// 출석 상세 holds 줄서기 인정 only (사용자 결정 2026-12-09: no 실제 출석 choice); 직접·대타 check the member in too, as the
// row's 줄서기 does, and 별도 승인 needs no 출석 (app.mjs attendance).
// 정산 개편 (FLOW.md 23): 직접 줄서기·대타 are the row's 줄서기 창; here only 별도 승인, and a 줄서기 already recorded stays
// one of the choices (by its label) so saving keeps it.
export function attendanceForm(person, kinds) {
  const shown = Object.entries(recognitionLabel).filter(([kind]) => kinds.includes(kind) || kind === person.recognition);
  const line = person.recognition === 'direct' || person.recognition === 'substitute' ? [[person.recognition, lineLabel(person)]] : [];
  return form('attendance',
    `<div class="form-grid">${select('별도 인정', 'recognition', [['', '해당 없음'], ...line, ...shown], person.recognition)}</div>
    <p class="form-note aux-note">직접 줄서기와 대타는 출석 줄의 줄서기 버튼에서 기록해요.</p>`, '기록 저장', person.id);
}

export function overrideForm(event, person) {
  return form('vote-override', choiceFields(event, person, '식사 함께해요'), '응답 저장', person.id)
    + (person.slot ? `<div class="form-actions">${button('응답 삭제', 'clear-vote', { id: person.id, css: 'text' })}</div>` : '');
}

const guestStatus = { pending: '신청', confirmed: '확정', arrived: '도착', cancelled: '취소' };

const guestGenderWord = { male: '남', female: '여' };

// 게스트 (단순화 7): a list on the page like the 회원 명단: the whole row opens 게스트 수정, and the state and cost are
// words on the line under the name (no chips). Once 마무리 is confirmed the rows are read only.
// 게스트 신청 (FLOW.md 14): "신청 · 표은솔 초대 · B급" first — who brings them (the member who asked, else the name an
// organiser typed), then the 급수 — and the cost after; under the list, the club's 게스트 비용 in one grey line.
export function guestsPanel(guests, confirmed, fee = null) {
  const facts = guest => [guestStatus[guest.status] ?? '', (guest.invitedMember?.name || guest.invitedBy) && `${guest.invitedMember?.name || guest.invitedBy} 초대`,
    guestGenderWord[guest.gender] ?? '', guest.level && (/^[SA-F]$/.test(guest.level) ? `${guest.level}급` : guest.level), `비용 ${guestPayWord(guest)}`].filter(Boolean).join(' · ');
  const rows = guests.map(guest => `<li><button type="button" class="event-link" data-action="edit-guest" data-id="${esc(guest.id)}" aria-label="${esc(guest.name)} 게스트 수정"${confirmed ? ' disabled' : ''}>
    <span><strong>${esc(guest.name)}</strong><small>${esc(facts(guest))}</small></span>${confirmed ? '' : icon('chevron-right', 18)}</button></li>`);
  const arrived = guests.filter(guest => guest.status === 'arrived').length;
  return `<section id="guests" class="home-list guest-list stage-card" aria-labelledby="guests-title"><header class="list-tools"><h2 id="guests-title" class="stage-title">게스트 ${guests.length}명${guests.length ? `<span class="stage-title-meta"> · 도착 ${arrived}명</span>` : ''}</h2>
      ${button(`${icon('plus', 16)} 게스트 추가`, 'new-guest', { css: 'secondary small', disabled: confirmed })}</header>
    ${rows.length ? `<ul class="event-list">${rows.join('')}</ul>` : ''}${guestFeeLine(fee, esc)}</section>`;
}

// 게스트 수정 (50대 사용자 점검 2026-12-09): a guest a member asked for names that member in one read-only line ("남궁부 (회원이
// 직접 신청)") instead of an empty 초대한 회원 box; 급수 is the members' choice (미기재·S~F급), with a level typed before kept.
export function guestForm(guest = null) {
  const inviter = guest?.invitedMember
    ? `<div class="form-field guest-inviter"><span>초대한 회원</span><p>${esc(guestInviter(guest.invitedMember.name))}</p>
      <input type="hidden" name="invitedBy" value="${esc(guest.invitedBy ?? '')}"></div>`
    : field('초대한 회원 (선택)', 'invitedBy', guest?.invitedBy, { attrs: 'maxlength="60"' });
  return form('guest', `<div class="form-grid">
    ${field('이름', 'name', guest?.name, { attrs: 'required maxlength="60"' })}
    ${select('급수 (선택)', 'level', guestLevelChoices(guest?.level ?? ''), guest?.level ?? '')}
    ${inviter}
    ${select('성별 (선택)', 'gender', guestGenderChoices(), guest?.gender ?? '')}
    ${select('상태', 'status', Object.entries(guestStatus), guest?.status ?? 'pending')}
    ${select('게스트 비용', 'pay', guestPayChoices, guestPayOf(guest))}</div>
    <p class="form-note aux-note">계좌이체는 모임 규칙의 게스트 비용으로 기록해요.</p>`, guest ? '게스트 저장' : '게스트 등록', guest?.id);
}

function guestPaymentSummary(guests) {
  const counted = guests.filter(guest => guest.status !== 'cancelled');
  const count = choice => counted.filter(guest => guestPayOf(guest) === choice).length;
  return counted.length ? `게스트 비용 이체 ${count('transfer')} · 콕 3개 ${count('shuttles')} · 미납 ${count('unpaid')}` : '';
}

export function settlementPanel(value, counts, carry = null, guests = [], roster = [], event = {}) {
  const s = value ?? {};
  // A confirmed record of an earlier form (낱개·타, 이월·추가·사용) is shown as it was saved; anything else is 이전 잔여콕 +
  // 당일 잔여콕 (FLOW.md 23, member-label.mjs settlementForm), an unconfirmed earlier record turned into the new form.
  const shape = settlementForm(value, carry?.shuttles ?? null);
  const legacy = shape.kind === 'legacy';
  const added = shape.kind === 'added';
  const numberField = (label, key, amount) => field(label, key, amount,
    { attrs: 'inputmode="numeric" pattern="[0-9]*" maxlength="8" min="0" max="10000000" autocomplete="off" required' });
  const opening = added ? s.openingShuttles : shape.opening;
  const numbers = (legacy ? [
    ['이전 이월 (낱개)', 'priorSingles', s.priorSingles], ['이전 이월 (타)', 'priorTubes', s.priorTubes],
    ['당일 잔여 (낱개)', 'remainingSingles', s.remainingSingles],
  ] : added ? [
    ['이전 이월 (개)', 'openingShuttles', opening], ['이번에 추가 (개)', 'addedShuttles', s.addedShuttles ?? 0],
    ['이번에 사용 (개)', 'usedShuttles', s.usedShuttles ?? 0],
  ] : [
    ['이전 잔여콕 (개)', 'openingShuttles', opening], ['당일 잔여콕 (개)', 'dayShuttles', shape.day],
  ]).map(([label, key, amount]) => numberField(label, key, amount)).join('');
  const stock = legacy ? '' : added ? `<p class="stock-total" aria-live="polite">최종 잔량 <strong data-stock-total>${s.closingShuttles ?? opening}개</strong></p>`
    : `${!value && carry ? `<p class="form-note aux-note">${dateLabel(carry.date)} ${esc(carry.time)} 정산의 합계를 이전 잔여콕으로 불러왔어요.</p>` : ''}
    <p class="stock-total" aria-live="polite">합계 <strong data-stock-total>${opening + shape.day}개</strong></p>`;
  const payment = guestPaymentSummary(guests);
  // 일정 단계 화면 공통 뼈대 (사용자 결정 2026-12-09): the numbers at the top as 참석 투표 and 출석 체크 have them — the
  // bold line, the grey details (게스트 비용 확인 joined at their end, no line of its own), the bar of who came of those
  // expected.
  // 출석 체크 off (FLOW.md 21): 실제 참석 counts the 참석 answers (대기 aside) and the guests who came; with no vote either,
  // the members' number stays empty and only the guests are counted.
  const members = actualMembers(event, counts);
  const checked = event.attendanceEnabled !== false;
  const present = (members ?? 0) + counts.guests;
  const expected = roster.filter(row => !row.waitingPosition && attending(row.slot)).length
    + guests.filter(guest => guest.status !== 'cancelled').length;
  const top = members == null
    ? `<p class="vote-total">게스트 ${counts.guests}명</p><p class="muted">${esc(['출석 체크·참석 투표가 없어 회원 인원은 비워 둬요', s.confirmed ? '정산 확정' : '', payment].filter(Boolean).join(' · '))}</p>`
    : `<p class="vote-total">실제 참석 ${present}명</p>
    <p class="muted">${esc([`회원 ${members}명${checked ? '' : '(참석 응답 기준)'}`, `게스트 ${counts.guests}명`, s.confirmed ? '정산 확정' : '', payment].filter(Boolean).join(' · '))}</p>
    ${stageMeter(present, expected, `실제 참석 ${present}/${expected}명`)}`;
  // 단순화 7: the numbers read as one line, as 참석 투표 does; the form follows on the page with no box around it.
  // 일정 섹션 정보 순서 (2026-11-30): in the order it is done — the count, what is missing, the numbers and the check.
  // 저장하고 글 복사 (사용자 결정 2026-12-09) is the one button: it saves, then copies the 마무리 글 (app.mjs settlement);
  // before, 마무리 글 복사 stayed locked under the form until 마무리 기록 저장 had saved a confirmed record.
  return `<section id="settlement" class="settle-box" aria-labelledby="settlement-title">
    <h2 id="settlement-title" class="sr-only">모임 정산</h2>
    <div class="vote-box stage-card">${top}</div>
    <div class="stage-card settle-card">${checked && counts.missing ? note(`참석 예정이었는데 출석 안 한 ${counts.missing}명은 불참으로 처리돼요.`) : ''}
    ${form('settlement', `<div class="form-grid">${numbers}${numberField('코트 찬조금 (원)', 'courtDonation', s.courtDonation ?? 0)}</div>`
      + stock + check('정산 집계를 확인했어요', 'confirmed', s.confirmed), '저장하고 글 복사', '', 'settlement-form')}</div>
  </section>`;
}

// 정산 글 (FLOW.md 23, member-label.mjs settlementText): the members counted are those checked in, or with 출석 체크 off
// those who answered 참석 (대기 aside); the guests are those who came.
export function reportText(detail, clubName) {
  const { event, roster, guests, settlement: s } = detail;
  const members = event.attendanceEnabled !== false ? roster.filter(row => row.present === true)
    : event.voteEnabled === false ? null : roster.filter(row => !row.waitingPosition && attending(row.slot));
  return settlementText({ clubName, event, members, guests: guests.filter(guest => guest.status === 'arrived'), stock: s, courtDonation: s.courtDonation });
}

// The 회원 명단 as one list (사용자 결정 2026-11-29): 운영진 (shown as a 운영진 pill, not Staff since 2026-12-09) is something a member is, not a list of its own.
// Me first with a lime dot, then 운영진, then everyone else in the order they came. Under the search: small filter chips
// (사용자 지적 2026-11-29: the big ones took too much room, and one filter was not enough). 운영진 and 활동 중지 switch on
// and off; 성별, 급수 and 나이대 open a short menu of the values the club has (memberFilterMenu). All of them and the name
// search narrow the list together (app.mjs applyFilter). A row's page opens on a tap; a long press or right click opens
// its menu (memberRowMenu).
export const emptyMemberFilter = { staff: false, inactive: false, gender: '', grade: '', age: '', affiliation: '' };
const ageBand = (member, year) => member.birthYear ? String(Math.min(60, Math.floor((year - member.birthYear) / 10) * 10)) : '';
const ageWord = band => band === '60' ? '60대 이상' : `${band}대`;
const filterKinds = { gender: '성별', grade: '급수', age: '나이대', affiliation: '소속' };

export function memberFilterChoices(members, kind) {
  const year = Number(today().slice(0, 4));
  if (kind === 'gender') return genderChoices().filter(([value]) => members.some(member => member.gender === value));
  if (kind === 'grade') return gradeChoices().filter(([value]) => value && members.some(member => member.grade === value));
  // 소속 (0018): the clubs or teams the members have, in Korean order.
  if (kind === 'affiliation') return [...new Set(members.map(member => member.affiliation ?? '').filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko-KR')).map(value => [value, value]);
  return [...new Set(members.map(member => ageBand(member, year)).filter(Boolean))].sort().map(band => [band, ageWord(band)]);
}

export function memberFilterMenu(members, kind, current) {
  const choices = [['', '전체'], ...memberFilterChoices(members, kind)];
  return `<div class="menu-actions action-menu">${choices.map(([value, label]) =>
    `<button type="button" class="btn btn-secondary" data-action="set-member-filter" data-id="${kind}:${esc(value)}" aria-pressed="${value === current}">${esc(label)}</button>`).join('')}</div>`;
}

// The menu a long press or right click on a row opens: the same actions as the member's page, without opening it.
export function memberRowMenu(member, organizer, me) {
  const self = member.id === me;
  return `<div class="menu-actions action-menu">${[
    button('회원 정보', 'edit-member', { id: member.id, css: 'secondary' }),
    !self && organizer ? button('운영 권한 끄기', 'remove-organizer', { id: member.id, css: 'secondary' }) : '',
    !self && !organizer && member.active ? button('운영 권한 켜기', 'grant-organizer', { id: member.id, css: 'secondary' }) : '',
    self ? button('비밀번호 변경', 'pin', { css: 'secondary' }) : member.active ? button('비밀번호 초기화', 'reset-member', { id: member.id, css: 'secondary' }) : '',
    !self ? button(member.active ? '활동 중지' : '활동으로 되돌리기', 'toggle-member-active', { id: member.id, css: 'text' }) : '',
  ].join('')}</div>`;
}

// people: the members' 회원 탭 (peopleScreen) reads the same list — no + and no 활동 중지 (only active members come),
// rows open that person's 출석 현황 instead of 회원 정보 and carry this half's 출석 under the name.
export function membersScreen(members, organizers = [], me = null, filter = emptyMemberFilter, people = null) {
  const organizerIds = new Set(organizers.map(organizer => organizer.id));
  const rank = member => member.id === me ? 0 : organizerIds.has(member.id) ? 1 : 2;
  const ordered = members.map((member, index) => ({ member, index })).sort((a, b) => rank(a.member) - rank(b.member) || a.index - b.index);
  const year = Number(today().slice(0, 4));
  // The 회원 탭 has no 활동 중지 chip: a 활동 중지 filter left on in 회원 관리 does not empty it.
  const matches = (member, staff) => (!filter.staff || staff) && (people || !filter.inactive || !member.active)
    && (!filter.gender || member.gender === filter.gender) && (!filter.grade || member.grade === filter.grade)
    && (!filter.age || ageBand(member, year) === filter.age) && (!filter.affiliation || member.affiliation === filter.affiliation);
  // On the name's line: a lime "나" pill after my own name (2026-12-09), a grey 운영진 pill after an organiser's; under it 급수 · 나이 and
  // 활동 중지 when so.
  const rows = ordered.map(({ member }) => {
    const staff = organizerIds.has(member.id);
    const facts = [...memberFacts(member, year), member.active ? '' : '활동 중지', people ? `이번 반기 출석 ${member.attended ?? 0}회` : ''].filter(Boolean);
    const open = people ? `class="event-link" data-action="open-person" data-id="${esc(member.id)}" aria-label="${esc(member.name)} 출석 현황"`
      : `class="event-link member-row" data-action="edit-member" data-id="${esc(member.id)}" aria-label="${esc(member.name)} 회원 정보"`;
    return `<li data-search="${esc(member.name)}" data-staff="${staff}" data-active="${member.active}" data-gender="${esc(member.gender ?? '')}" data-grade="${esc(member.grade ?? '')}" data-age="${ageBand(member, year)}" data-affiliation="${esc(member.affiliation ?? '')}"${matches(member, staff) ? '' : ' hidden'}><button type="button" ${open}><span><span class="name-row">${memberNameTag(member, esc)}${member.id === me ? '<span class="me-pill">나</span>' : ''}${staff ? '<span class="role-pill">운영진</span>' : ''}</span>
    ${facts.length ? `<small>${esc(facts.join(' · '))}</small>` : ''}</span>${icon('chevron-right', 18)}</button></li>`;
  });
  const inactive = members.some(member => !member.active);
  const toggle = (key, label) => `<button type="button" class="filter-chip" data-action="toggle-member-filter" data-id="${key}" aria-pressed="${filter[key]}">${label}</button>`;
  // A chip with nothing to choose (no one has a 급수 yet) is left out.
  const choose = kind => {
    if (!filter[kind] && !memberFilterChoices(members, kind).length) return '';
    const picked = filter[kind] ? (memberFilterChoices(members, kind).find(([value]) => value === filter[kind])?.[1] ?? filter[kind]) : filterKinds[kind];
    return `<button type="button" class="filter-chip filter-chip-menu" data-action="member-filter-menu" data-id="${kind}" aria-pressed="${Boolean(filter[kind])}" aria-haspopup="dialog">${esc(picked)}</button>`;
  };
  const chips = `<div class="filter-chips" role="group" aria-label="회원 걸러 보기">${toggle('staff', '운영진')}${choose('affiliation')}${choose('gender')}${choose('grade')}${choose('age')}${!people && (inactive || filter.inactive) ? toggle('inactive', '활동 중지') : ''}</div>`;
  // + beside the search (사용자 요청 2026-11-29: 회원 추가 took a row of its own); the count lives in the search's hint.
  const searchRow = `<div class="search-add"><label class="search-field">${icon('search', 18)}<input type="search" data-filter="members" aria-label="회원 이름 검색" placeholder="이름 검색 · ${members.length}명" maxlength="80" autocomplete="off"></label>
    ${people ? '' : button(icon('plus', 20), 'new-member', { css: 'secondary btn-icon', label: '회원 추가' })}</div>`;
  return `<div class="plain-page"><h1 tabindex="-1" class="sr-only">${people ? '회원' : '회원 관리'}</h1>
    <div class="list-search">${searchRow}${chips}</div>
    ${rows.length ? `<ul class="event-list">${rows.join('')}</ul><p class="empty-state" role="status" data-filter-empty${rows.some(row => !row.includes(' hidden><button')) ? ' hidden' : ''}>조건에 맞는 회원이 없어요.</p>` : '<p class="muted home-empty">등록된 회원이 없습니다.</p>'}</div>`;
}

// 운영 권한 on a member's page (사용자 결정 2026-11-29, was its own 운영진 list): the state in words and the two actions for an
// organiser other than me; a way to turn it on for an active member without it.
function organizerAccess(member, organizer, me) {
  if (member.id === me) return '';
  if (!organizer && !member.active) return '';
  const body = organizer
    ? `<p>${organizer.mustChange ? word('자기 번호 정하기 전', 'due') : word('운영 메뉴 사용 중', 'quiet')}</p>
      <div class="name-actions">${button('운영 권한 끄기', 'remove-organizer', { id: member.id, css: 'text small', label: `${member.name} 운영 권한 끄기` })}</div>`
    : button('운영 권한 켜기', 'grant-organizer', { id: member.id, css: 'secondary small', label: `${member.name} 운영 권한 켜기` });
  return `<section class="member-access" aria-labelledby="member-organizer-title"><h3 id="member-organizer-title">운영 권한</h3>${body}</section>`;
}

// 성별: two buttons, 남성 and 여성, and nothing else (사용자 결정 2026-11-29). A member saved with none keeps none until
// one is pressed.
function genderPick(current) {
  return `<fieldset class="form-field gender-pick"><legend>성별</legend><div>${genderChoices().map(([value, label]) =>
    `<label><input type="radio" name="gender" value="${value}"${current === value ? ' checked' : ''}><span>${label}</span></label>`).join('')}</div></fieldset>`;
}

// 회원 정보 (사용자 결정 2026-11-29): 상태 and 역할 are dropdowns like the others, and the button just says 저장.
function memberForm(member = null, me = null) {
  // The six birthday digits: the first login number, and what 비밀번호 재설정 goes back to (사용자 결정 2026-11-29). Kept and
  // shown to organisers; required for a new member, may be blank for one registered before they were kept.
  const birthday = field('생년월일 6자리', 'birthday', member ? member.birthday ?? '' : '', {
      wide: true, attrs: `inputmode="numeric" pattern="[0-9]{6}([0-9]{2})?" maxlength="8" autocomplete="off"${member ? '' : ' required'}`,
  });
  return form('member', `<div class="form-grid">${field('이름', 'name', member?.name, { wide: true, attrs: 'maxlength="60" required' })}
    ${birthday}
    ${field('전화번호', 'phone', member?.phone ?? '', { type: 'tel', wide: true, attrs: 'inputmode="tel" maxlength="20" autocomplete="off" placeholder="010-1234-5678"' })}
    ${genderPick(member?.gender ?? '')}
    ${select('급수', 'grade', gradeChoices(), member?.grade ?? '')}
    ${field('소속', 'affiliation', member?.affiliation ?? '', { attrs: 'maxlength="40" autocomplete="off"' })}
    ${member ? select('상태', 'active', [['true', '활동 중'], ['false', '활동 중지']], String(member.active)) : select('역할', 'role', [['member', '회원'], ['organizer', '운영진']], 'member')}
    ${textarea('메모 (운영진만 볼 수 있어요)', 'memo', member?.memo, 'rows="3" maxlength="500"')}</div>`, '저장', member?.id);
}

// 비밀번호 재설정 for a member without stored birthday digits: asked once in the confirm, kept from then on.
export function resetBirthdayForm(memberId) {
  return form('reset-member', `<div class="form-grid">${field('생년월일 6자리', 'birthday', '', {
    wide: true, attrs: 'inputmode="numeric" pattern="[0-9]{6}([0-9]{2})?" maxlength="8" autocomplete="off" required',
  })}</div>`, '초기화', memberId);
}

// Beside 수정 on the member's page (사용자 지적 2026-11-29: no section or explanation of its own): 비밀번호 재설정 for someone else
// (the confirm says what it does, app.mjs reset-member), 비밀번호 변경 on my own page (번호 바꾸기, the 'pin' dialog). A reset
// of one's own number is refused here and by the server (api.mjs: it locked the only organiser out on 2026-11-29).
function passwordAction(member, me) {
  if (!member) return '';
  if (member.id === me) return button('비밀번호 변경', 'pin', { css: 'secondary' });
  return button('비밀번호 초기화', 'reset-member', { id: member.id, css: 'secondary', disabled: !member.active, label: `${member.name} 비밀번호 초기화` });
}

// 회원 추가 (#members/new) or 정보 수정 (#members/:id/edit): the form alone with 저장. 수정 goes back to the member's page,
// 추가 to 회원 관리 (사용자 결정 2026-11-29: a page, not a dialog).
export function memberScreen(member, organizer, me) {
  const back = member ? `<a class="member-back" href="#members/${esc(member.id)}">${esc(member.name)}</a>` : '<a class="member-back" href="#members">회원 관리</a>';
  return `<div class="plain-page member-page-detail">${back}
    <h1 tabindex="-1" class="member-page-title">${member ? '정보 수정' : '회원 추가'}</h1>
    ${memberForm(member, me)}</div>`;
}

// A member's page (#members/:id). Tapping a member opens what the club keeps in order first, the form only after 수정
// (사용자 요청 2026-11-29: not straight into the inputs). The name with 내 정보 or the 운영진 pill, 나이 · 급수 · 소속 ·
// 활동 중지 under it as on the 회원 탭's page (personScreen), then 전화번호 (a tap calls), 생년월일, 성별, 메모, with
// nothing for what is not kept; 수정 and the password button; 운영 권한 and 회원 삭제 last.
export function memberDetailScreen(member, organizer, me) {
  const self = member.id === me;
  const facts = [...memberFacts(member, Number(today().slice(0, 4))), member.active ? '' : '활동 중지'].filter(Boolean);
  const birthday = /^\d{6}$/.test(member.birthday ?? '')
    ? `${member.birthYear ?? `'${member.birthday.slice(0, 2)}`}년 ${Number(member.birthday.slice(2, 4))}월 ${Number(member.birthday.slice(4, 6))}일` : '';
  const gender = genderChoices().find(([value]) => value === member.gender)?.[1] ?? (member.gender === 'other' ? '기타' : '');
  const info = [
    ['전화번호', member.phone ? `<a class="member-phone" href="tel:${esc(member.phone.replace(/[^\d+]/g, ''))}">${esc(member.phone)}</a>` : ''],
    ['생년월일', esc(birthday)], ['성별', gender], ['메모', esc(member.memo ?? '')],
  ].filter(([, value]) => value);
  return `<div class="plain-page member-page-detail"><a class="member-back" href="#members">회원 관리</a>
    <h1 tabindex="-1" class="member-page-title"><span class="name-row">${esc(member.name)}${self ? myPill : ''}${organizer ? '<span class="role-pill">운영진</span>' : ''}</span></h1>
    ${facts.length ? `<p class="member-person-facts">${esc(facts.join(' · '))}</p>` : ''}
    ${info.length ? `<dl class="member-info">${info.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>` : ''}
    <div class="form-actions member-detail-actions">${button('수정', 'edit-member-form', { id: member.id, label: `${member.name} 정보 수정` })}${passwordAction(member, me)}</div>
    ${organizerAccess(member, organizer, me)}${memberDelete(member, organizer, me)}</div>`;
}

// 회원 삭제 (사용자 요청 2026-11-29), apart from 활동 중지: last on the page, quiet, asked again before anything goes
// (app.mjs delete-member). Not on one's own page, and not while the 운영 권한 is on (worker/api.mjs deleteMember).
function memberDelete(member, organizer, me) {
  if (member.id === me || organizer) return '';
  return `<section class="member-access" aria-labelledby="member-delete-title"><h3 id="member-delete-title">회원 삭제</h3>
    ${button('회원 삭제', 'delete-member', { id: member.id, css: 'secondary small', label: `${member.name} 회원 삭제` })}</section>`;
}

// 공지 쓰기 (사용자 결정 2026-11-29): no 공개 box. Saving publishes; 보관 in the notice's 더보기 takes it down.
export function noticeForm(notice = null) {
  return form('notice', `<div class="form-grid">${field('제목', 'title', notice?.title, { wide: true, attrs: 'required maxlength="120"' })}
    ${textarea('공지 내용', 'body', notice?.body, 'required maxlength="4000" rows="6"')}</div>`
, '공지 저장', notice?.id);
}

export function noticesScreen(notices) {
  // 박스 동작 (DESIGN.md 5): one 더보기 at the notice's top-right holds 링크 복사 · 상단 고정 · 공지 수정 · 카톡 미리보기 · 보관
  // (사용자 요청 2026-11-29: four icons squeezed the date and the title into broken lines). A pinned notice shows its mark.
  // 공지는 제목 → 날짜 → 본문 (사용자 결정 2026-12-09), as the notice itself and the members' list read: the 더보기 sits on
  // the title's line.
  const item = notice => `<article class="notice-item">
    <div class="box-top"><h2>${pinMark(notice)}${esc(notice.title)}</h2>
      ${boxActions(iconAction('more', 'notice-menu', { id: notice.id, label: `${notice.title} 공지 메뉴` }))}</div>
    <div class="notice-date"><time datetime="${esc(notice.date)}">${esc(dateLabel(notice.date))}</time></div>
    ${notice.body ? `<p class="preserve-lines">${esc(notice.body)}</p>` : ''}
  </article>`;
  // 공지 is what members see; 보관 (사용자 결정 2026-11-29) folds under it, off the members' screens, for the organisers only.
  const shown = notices.filter(notice => notice.published);
  const kept = notices.filter(notice => !notice.published);
  const archive = kept.length ? `<details class="notice-archive"><summary>보관 ${kept.length}개</summary>
    <div class="notice-list">${kept.map(item).join('')}</div></details>` : '';
  return `<div class="plain-page">${pageHead('공지', `공지 ${shown.length}개`, button(`${icon('plus', 17)} 새 공지`, 'new-notice', { css: 'secondary small' }))}
    ${shown.length ? `<div class="notice-list">${shown.map(item).join('')}</div>` : '<p class="muted home-empty">등록된 공지가 없습니다.</p>'}${archive}</div>`;
}

// rules: the 모임 규칙 this table was counted under (worker/api.mjs progress): its 구간, goal and 콕 수령 대상.
// 모임 규칙: how this club counts 줄서기 인정 and shows 콕 수령 (worker/api.mjs readRules, saveRules). The defaults are
// how the app counted before a club could choose; 줄서기 인정 시각 and 출석 체크 방식 come with QR 체크인.
// guestFee: 게스트 비용 안내 (FLOW.md 14), its own form under the rules: won per guest and how to pay, both optional;
// members read them under their guests (member-label.mjs guestSection), organisers under the 게스트 list. No account
// numbers (PRODUCT.md 개인정보 원칙), said where it is typed.
// defaultCapacity: 기본 신청 정원 (환씨 결정 2026-12-10, FLOW.md 19), its own form: the number a new event's 정원 starts at,
// or none (정원 설정 off).
export function rulesScreen(rules, guestFee = { won: null, how: '' }, defaultCapacity = 20) {
  const periods = [[1, '반기 통째로 (6개월)'], [2, '반기를 2구간 (3개월씩)'], [3, '반기를 3구간 (2개월씩)'], [6, '매달 (1개월씩)']];
  const kinds = Object.entries(recognitionLabel).map(([kind, label]) => `<label class="form-check"><input type="checkbox" name="kinds" value="${kind}"${rules.kinds.includes(kind) ? ' checked' : ''}><span>${label}</span></label>`);
  const eventKinds = Object.entries(eventKindLabels).map(([kind, label]) => `<label class="form-check"><input type="checkbox" name="eventKinds" value="${kind}"${rules.eventKinds.includes(kind) ? ' checked' : ''}><span>${label}</span></label>`);
  const rewards = [['manual', '운영진이 직접 체크해요'], ['goal', '모든 구간에서 목표를 채운 회원을 반기 집계에 "수령 대상"으로 표시해요']]
    .map(([value, label]) => `<label class="form-check"><input type="radio" name="reward" value="${value}"${rules.reward === value ? ' checked' : ''} required><span>${label}</span></label>`);
  const body = `<div class="form-grid">${select('집계 구간', 'periods', periods, rules.periods)}
      ${field('구간 목표 (회)', 'goal', rules.goal, { attrs: 'inputmode="numeric" pattern="[0-9]*" maxlength="2" min="1" max="20" autocomplete="off" required' })}</div>
    <fieldset class="rule-choices"><legend>세는 줄서기 인정</legend>${kinds.join('')}</fieldset>
    <fieldset class="rule-choices"><legend>세는 일정 종류</legend>${eventKinds.join('')}</fieldset>
    <fieldset class="rule-choices"><legend>콕 수령</legend>${rewards.join('')}</fieldset>
`;
  const fee = `<div class="form-grid">${field('게스트 비용 (원) (선택)', 'won', guestFee.won ?? '', { wide: true, attrs: 'inputmode="numeric" pattern="[0-9]*" maxlength="7" min="0" max="1000000" step="100" data-unit="원" autocomplete="off"', help: '비우면 회원 화면에 비용 줄이 보이지 않아요.' })}
      ${field('내는 방법 (선택)', 'how', guestFee.how ?? '', { wide: true, attrs: 'maxlength="40" autocomplete="off" placeholder="당일 현장에서 운영진에게"', rule: '계좌번호는 적지 마세요.' })}</div>`;
  return `<div class="plain-page">${pageHead('모임 규칙')}
    ${form('rules', body, '규칙 저장', '', 'rules-form')}
    <section class="rules-guest-fee" aria-labelledby="guest-fee-title"><h2 id="guest-fee-title">게스트 비용</h2>
    ${form('guest-fee', fee, '비용 안내 저장', '', 'rules-form')}</section>
    <section class="rules-capacity" aria-labelledby="capacity-title"><h2 id="capacity-title">기본 신청 정원</h2>
    ${form('default-capacity', `<div class="form-grid">${capacityStepper({ name: 'defaultCapacity', label: '기본 신청 정원', value: defaultCapacity ?? 20, none: defaultCapacity == null, help: '새 일정을 만들 때 이 숫자로 시작해요.' })}</div>`, '기본 정원 저장', '', 'rules-form')}</section></div>`;
}

export function progressScreen(year, half, members, rules, gender) {
  const months = periodMonths(Number(half), rules.periods);
  // 콕 수령 as words (단순화 7): 수령 대상 is the one to act on, so it alone is in --court.
  const reward = row => row.rewarded ? word('수령') : row.eligible ? word('수령 대상', 'due') : word('미수령', 'quiet');
  // Every 구간 sits in one cell as a box, green once its goal is met, so a month-by-month club does not push the table
  // past a phone's edge (live.css .period-counts).
  const counts = periods => `<ul class="period-counts">${periods.map((count, index) => `<li${count >= rules.goal ? ' class="period-met"' : ''}><span>${months[index]}</span><strong>${count}<small>/${rules.goal}</small></strong></li>`).join('')}</ul>`;
  const rows = members.map(row => `<tr data-search="${esc(row.name)}" data-gender="${esc(row.gender)}"><td>${memberNameTag(row, esc)}</td>
    <td class="progress-periods">${counts(row.periods)}</td><td>${reward(row)}</td>
    <td class="table-actions">${button(row.rewarded ? '수령 취소' : '수령 기록', 'reward', { id: row.id, css: row.rewarded ? 'text small' : 'secondary small', label: `${row.name} ${row.rewarded ? '수령 취소' : '수령 기록'}` })}</td></tr>`);
  const period = form('progress', `<div class="form-grid">${field('연도', 'year', year, { attrs: 'inputmode="numeric" pattern="[0-9]*" maxlength="4" min="2000" max="2100" autocomplete="off" required' })}
    ${select('기간', 'half', [[1, '상반기'], [2, '하반기']], half)}</div>`, '집계 조회', '', 'progress-form');
  const columns = ['회원', `구간별 인정 (목표 ${rules.goal}회)`, '콕 수령', '<span class="sr-only">기록</span>'];
  const genderFilter = `<select data-progress-gender aria-label="성별 필터">
    ${[['all', '전체 성별'], ...genderChoices()].map(([value, label]) => option(value, label, gender)).join('')}
  </select>`;
  const emptyFilter = rows.length ? '<p class="empty-state" role="status" data-filter-empty hidden>조건에 맞는 회원이 없어요.</p>' : '';
  return `<div class="plain-page">${pageHead('반기 집계', `구간마다 줄서기 인정 ${rules.goal}회가 목표예요.`,
    button(`${icon('sliders', 17)} 모임 규칙`, 'tab', { id: 'rules', css: 'secondary small' }))}
    <div class="progress-period">${period}</div>
    <section class="progress-list" aria-labelledby="progress-title"><header class="list-tools"><h2 id="progress-title">${esc(year)}년 ${Number(half) === 1 ? '상반기' : '하반기'} 줄서기 인정 · ${members.length}명</h2></header>
      <div class="progress-filters">${genderFilter}${search('progress')}</div>
      ${table(columns, rows, '해당 기간에 확인할 회원이 없습니다.', 'stack-table progress-table') + emptyFilter}</section></div>`;
}
