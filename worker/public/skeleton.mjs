// Loading skeletons (DESIGN.md 6): the still shape of the screen that is coming, with one moving shuttlecock in the
// middle of the screen. app.mjs draws the one for the address and the role (loadingKind); prepare.mjs puts the bare shell
// into the HTML, since the server cannot see the address after # nor who will open it.
// No imports, so prepare.mjs can run this module in Node.
//
// 실제 화면과 같은 틀 (환씨 2026-12-15): each body is the real screen's markup (views.mjs, member-label.mjs) with the
// same classes, so the real rules place every box — the white cards on the grey page, the buttons, the rows — and only
// the words are grey bars (t) sitting in the real text elements, so each line keeps the real line height. When a screen
// changes, its body here changes with it (AGENTS.md, DESIGN.md 6); scripts/skeleton-check.mjs measures the two against
// each other. The whole skeleton is inert and aria-hidden: its buttons are only shapes.

const bar = css => `<span class="sk ${css}"></span>`;
const bars = (count, css) => Array.from({ length: count }, () => bar(css)).join('');
// A word as a bar inside the real text element, `em` wide (a class each, the live CSP drops style attributes).
const t = em => `<i class="sk-t sk-w${em}"></i>`;
const times = (count, make) => Array.from({ length: count }, (_, index) => make(index)).join('');
const tag = em => `<span class="stage-tag">${t(em)}</span>`;

// The vote card (views.mjs voteCard): its 참석 투표 head (title, date, place), a note, the choices and the vote bar.
const voteCard = heading => `<article class="public-share-card vote-card">
    <header class="public-story-head share-art--vote"><div class="share-art-decoration"><span></span><span></span><span></span></div><span class="sr-only">&nbsp;</span><${heading}>${t(8)}</${heading}><p class="vote-when">${t(10)}</p>
    <p class="vote-when">${t(8)}</p></header>
    <div class="public-share-content"><p class="public-form-note">${t(8)}</p><div class="public-form vote-form">
      <div class="public-choice-list">${times(2, () => `<label class="public-choice"><input type="radio"><span><i class="choice-mark"></i><b>${t(2)}</b></span></label>`)}</div>
      <div class="vote-bar"><button type="button" class="share-button vote-submit">${t(4)}</button>
      <span class="vote-status"><span>${t(10)}</span></span></div></div></div></article>`;
// A row of the 일정 lists (views.mjs eventList, member-label.mjs memberEventRows): title, date · place, the state tag.
const eventRow = () => `<li><button type="button" class="event-link"><span><strong>${t(7)}</strong><span class="event-when">${t(14)}</span><small>${tag(7)}</small></span></button></li>`;
const recordRow = (meta = tag(7)) => `<li class="member-record"><a class="member-record-link"><span><strong>${t(7)}</strong>${meta}</span></a></li>`;
const eventRecord = () => recordRow(`<span class="event-when">${t(14)}</span><span class="member-record-meta member-record-parts"><span><span class="record-tag">${tag(7)}</span></span></span>`);
const listTools = (title, action = '') => `<header class="list-tools">${title}${action}</header>`;
const memberPage = (body, back = false) => `<div class="public-share-page member-page">${back ? `<a class="member-back">${t(2)}</a>` : ''}${body}</div>`;
// A box (form field) the size of the real input or 고르기 칸, under its label.
const field = (label, wide = '') => `<div class="form-field${wide}"><span>${t(label)}</span><span class="sk-field"></span></div>`;

const bodies = {
  // 운영 권한 ─────────────────────────────────────────────────────────────────────────────────────────────────────
  // 운영 홈 (views.mjs adminHome, member-label.mjs homeTop): TODAY · date · today's line, the three state tiles,
  // 새 일정 만들기, the vote card, 다른 일정, 최근 공지.
  home: `<div class="home-page"><section class="home-today"><span class="today-label">${t(4)}</span><p class="home-today-date">${t(7)}</p>
    <p class="home-today-sub">${t(6)}</p></section>
    <nav class="home-tiles">${times(3, () => `<button type="button" class="home-tile"><span class="home-tile-name">${tag(4)}</span><strong>${t(2)}</strong></button>`)}</nav>
    <button type="button" class="btn btn-secondary home-new">${t(7)}</button>
    <div id="home-now">${voteCard('h2')}</div>
    <div class="home-flows"><button type="button" class="event-link"><span><strong>${t(4)}</strong></span><small>${t(2)}</small></button></div>
    <section class="home-list">${listTools(`<h2>${t(4)}</h2>`)}<ul class="event-list">${times(2, () => `<li><button type="button" class="event-link"><span><strong>${t(8)}</strong><small>${t(6)}</small></span></button></li>`)}</ul></section></div>`,
  // 일정 (views.mjs eventList): 계획된 일정 n개 with the 달력 button, then a box's title and count over its white box of
  // rows (+ 새 일정 stands in the top bar's second line, shellSkeleton).
  'event-list': `<div class="event-page"><div class="calendar-other-dates">${listTools(`<h2>${t(7)}</h2>`, '<button type="button" class="icon-button calendar-open"><i class="sk-icon-mark"></i></button>')}
    <section class="event-group"><header class="event-box-head"><h2>${t(3)}</h2><span class="event-box-count">${t(2)}</span></header>
    <div class="event-box"><ul class="event-list">${times(4, eventRow)}</ul></div></section></div></div>`,
  // 일정 하나 (views.mjs eventScreen): the head card (state tag and menu, title, date · place · 마감), the three tabs, then
  // the 참석 투표 box (← 일정 stands in the top bar's second line).
  event: `<div class="event-page event-detail"><header class="event-head stage-card"><div class="event-head-top">${tag(4)}<div class="box-actions"><button type="button" class="icon-button box-action"></button></div></div><h1>${t(8)}</h1>
    <ul class="event-facts">${times(3, index => `<li><i class="sk-icon-mark"></i><span>${t([10, 8, 12][index])}</span></li>`)}</ul></header>
    <nav class="tabs">${times(3, () => `<button type="button">${t(4)}</button>`)}</nav>
    <section class="vote-box stage-card"><div class="vote-box-top"><p class="vote-total">${t(6)}</p><p class="muted">${t(8)}</p></div>
    <svg class="now-meter" viewBox="0 0 1 1" preserveAspectRatio="none"></svg>
    <ul class="vote-cells">${times(2, () => `<li><span>${t(2)}</span><strong>${t(2)}</strong></li>`)}</ul>
    <section class="vote-roster"><button type="button" class="roster-open">${t(5)}</button></section></section></div>`,
  // 공지 (views.mjs noticeScreen): 공지 n개 with 새 공지, then the white box of notices (title and menu, date, lines).
  notices: `<div class="plain-page">${listTools(`<p>${t(4)}</p>`, `<button type="button" class="btn btn-secondary btn-small">${t(4)}</button>`)}
    <div class="notice-list">${times(2, () => `<article class="notice-item"><div class="box-top"><h2>${t(8)}</h2><div class="box-actions"><button type="button" class="icon-button box-action"></button></div></div>
    <div class="notice-date">${t(6)}</div><p class="preserve-lines">${t(16)}<br>${t(10)}</p></article>`)}</div></div>`,
  // 반기 집계 (views.mjs progressScreen): the goal line with 모임 규칙, 연도 · 기간, 집계 조회, the list's title and filters.
  progress: `<div class="plain-page">${listTools(`<p>${t(12)}</p>`, `<button type="button" class="btn btn-secondary btn-small">${t(5)}</button>`)}
    <div class="progress-period"><div class="form progress-form"><div class="form-grid">${field(2)}${field(2)}</div>
    <div class="form-actions"><button type="button" class="btn btn-primary">${t(4)}</button></div></div></div>
    <section class="progress-list">${listTools(`<h2>${t(12)}</h2>`)}<div class="progress-filters"><span class="sk-field"></span><span class="sk-field"></span></div>
    <ul class="event-list">${times(2, () => `<li><button type="button" class="event-link"><span><strong>${t(5)}</strong><small>${t(10)}</small></span></button></li>`)}</ul></section></div>`,
  // 모임 규칙 (views.mjs rulesScreen): 집계 구간 and 구간 목표, then the choices.
  rules: `<div class="plain-page">${listTools('')}<div class="form rules-form"><div class="form-grid">${field(4, ' form-field-full')}${field(4, ' form-field-full')}</div>
    ${[1, 4].map(count => `<fieldset class="rule-choices"><legend>${t(6)}</legend>${times(count, () => `<label class="form-check"><input type="checkbox"><span>${t(3)}</span></label>`)}</fieldset>`).join('')}</div></div>`,

  // 회원·로그인 전 (and 내 기록·공지 하나, the same screens for everyone) ─────────────────────────────────────────────
  // 홈 (views.mjs memberHome): TODAY line, the next event's vote card, then 응답할 투표 as rows in a white card.
  'member-home': memberPage(`<section class="today-line"><p class="today-date"><span class="today-label">${t(4)}</span> ${t(8)}</p></section>${voteCard('h2')}
    <section class="public-share-card member-list"><div class="public-share-content"><h2>${t(6)}</h2><ul class="member-records">${times(2, eventRecord)}</ul></div></section>`),
  // 일정 (views.mjs memberEvents): one white card, 계획된 일정 n개 with the 달력 button over its rows.
  'member-events': memberPage(`<section class="public-share-card member-list"><div class="public-share-content"><div class="calendar-other-dates">
    ${listTools(`<h2>${t(7)}</h2>`, '<button type="button" class="icon-button calendar-open"><i class="sk-icon-mark"></i></button>')}<ul class="member-records">${times(4, eventRecord)}</ul></div></div></section>`),
  // 투표 하나 (views.mjs memberVoteScreen): ← 일정, then the vote card.
  'member-vote': memberPage(voteCard('h1'), true),
  // 공지 (views.mjs memberNotices): one white card, 공지 and its rows (title, date).
  'member-notices': memberPage(`<section class="public-share-card member-list"><div class="public-share-content"><h1>${t(2)}</h1>
    <ul class="member-records">${times(3, () => recordRow(`<span class="member-record-meta">${t(6)}</span>`))}</ul></div></section>`),
  // 공지 하나 (views.mjs noticeScreen): ← 공지, the notice card (its head, then the lines).
  notice: memberPage(`<article class="public-share-card"><header class="public-story-head share-art--notice"><div class="share-art-decoration"><span></span><span></span><span></span></div><span class="sr-only">&nbsp;</span><h1>${t(8)}</h1><time>${t(6)}</time></header>
    <div class="public-share-content"><p class="public-share-body">${t(16)}<br>${t(10)}</p></div></article>`, true),
  // 회원 · 회원 관리 (views.mjs memberList, peopleList): 이름 검색 (and + with the 운영 권한), the filter chips, then the
  // white box of names. The operator's screen has the + (shellSkeleton passes operating).
  members: `<div class="plain-page"><div class="list-search"><div class="search-add"><span class="search-field"><span class="sk-field"><i class="sk-icon-mark"></i>${t(6)}</span></span><!--add--></div>
    <div class="filter-chips">${times(2, () => `<button type="button" class="filter-chip">${t(3)}</button>`)}</div></div>
    <ul class="event-list">${times(4, () => `<li><button type="button" class="event-link member-row"><span><span class="name-row"><strong class="member-label">${t(5)}</strong></span><small>${t(6)}</small></span></button></li>`)}</ul></div>`,
  // 내 기록 · 회원 한 명 (views.mjs personScreen): ← 회원, the name and its facts, then the record card.
  record: memberPage(`<h1 class="member-page-title"><span class="name-row">${t(5)}</span></h1><p class="member-person-facts">${t(3)}</p>
    <section class="public-share-card member-list member-record-card"><div class="public-share-content"><dl class="public-event-facts">${times(4, () => `<div><dt>${t(3)}</dt><dd>${t(10)}</dd></div>`)}</dl>
    <p class="public-form-note aux-note">${t(14)}</p><details class="event-past"><summary>${t(6)}</summary></details></div></section>`, true),
};

// The four tabs of the bar under the screen, and which is lit, for each kind (views.mjs appSections).
const tabOf = { home: 0, 'member-home': 0, 'event-list': 1, event: 1, 'member-events': 1, 'member-vote': 1, notices: 2, 'member-notices': 2, notice: 2, members: 3 };

// kind: one of the bodies above; '' draws the shell alone (the HTML's first paint). operating: seven menu bars, else four.
// shell (views.mjs loadingPage): the club's name and the four tabs ({ title, icon }) the real bar has, so the top bar and
// the tab bar do not change when the screen arrives; without it (the first paint) they are bars.
export function shellSkeleton(kind = '', operating = false, shell = {}) {
  const schedule = operating && (kind === 'event-list' || kind === 'event');
  const current = shell.tabs ? tabOf[kind] ?? (kind === 'record' && !operating ? 3 : -1) : -1;
  const brand = shell.name ? `<strong>${shell.name}</strong>` : `<strong>${t(4)}</strong>`;
  const tabs = shell.tabs ? shell.tabs.map(({ title, icon }, index) => `<span class="tab-bar-link"${index === current ? ' aria-current="page"' : ''}>${icon}<span class="tab-bar-name">${title}</span></span>`).join('')
    : times(4, () => `<span class="tab-bar-link">${bar('sk-icon')}</span>`);
  const body = (bodies[kind] ?? '').replace('<!--add-->', operating ? '<button type="button" class="btn btn-secondary btn-icon"></button>' : '');
  return `<div class="admin-app admin-skeleton" aria-hidden="true" inert>
    <aside class="sidebar"><div class="brand"><img class="brand-mark" width="43" height="43" src="/assets/shuttlecock-icon-96.png" alt="">${bar('sk-brand')}</div>
      <div class="sk-nav">${bars(operating ? 7 : 4, 'sk-nav-item')}</div></aside>
    <div class="main-shell${schedule ? ' schedule-shell' : ''}">
      <header class="topbar"><div class="topbar-inner"><span class="topbar-brand"><img class="brand-mark" width="32" height="32" src="/assets/shuttlecock-icon-96.png" alt="">${brand}</span>
        <button type="button" class="icon-button topbar-menu">${shell.menu ?? bar('sk-icon')}</button></div></header>
      ${schedule ? `<div class="topbar-sub">${kind === 'event' ? `<button type="button" class="member-back">${t(2)}</button>` : `<span></span><button type="button" class="btn btn-text">${t(4)}</button>`}</div>` : ''}
      <div class="main-content admin-content">${body}</div>
      <div class="tab-bar"${current >= 0 ? ` data-current="${current}"` : ''}>${current >= 0 ? '<span class="tab-bar-mark"></span>' : ''}${tabs}</div>
    </div>
  </div>`;
}

// The skeleton for an address (#section/item) and a role, before the screen's data arrives. A section only an organiser
// has opens its own screen even when the role is not known yet.
export function loadingKind(hash, operating) {
  const [section = '', item = ''] = hash.replace(/^#/, '').split('/');
  if (section === 'notices' && item) return 'notice';
  if (section === 'record' || (section === 'people' && item)) return 'record';
  if (section === 'members' || section === 'people') return 'members';
  if (section === 'progress' || section === 'rules') return section;
  if (operating) return section === 'event' ? (item ? 'event' : 'event-list') : section === 'notices' ? 'notices' : 'home';
  return section === 'event' || section === 'vote' ? (item ? 'member-vote' : 'member-events') : section === 'notices' ? 'member-notices' : 'member-home';
}

// The one moving thing while a screen loads: the shuttlecock in the middle of the viewport, with its sentence.
export function loadingCenter(shuttle, text = '모임을 불러오는 중이에요.') {
  return `<main id="main-content" class="loading-center" tabindex="-1"><div class="shuttle-loader" role="status">${shuttle}<span>${text}</span></div></main>`;
}
