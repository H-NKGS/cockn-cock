(() => {
  const model = window.clubModel;
  const {today, dateLabel, counts, waitingPosition, saveResponse, attendanceCounts, stats, addDays, deadlinePassed, settlement, qualification} = model;
  const app = document.querySelector('#app');
  const modal = document.querySelector('#dialog');
  const mobileNav = document.querySelector('#mobile-navigation');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const menuIcon = '<svg class="menu-icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 9h16"/><path d="M4 15h16"/></svg>';
  let menuClosing = null;
  const toast = document.querySelector('#toast');
  const state = model.load();
  const emptyMemberFilter = {staff:false, inactive:false, gender:'', grade:'', age:'', affiliation:''};
  const ui = {memberQuery:'', memberFilter:{...emptyMemberFilter}, statsMonth:today.slice(0, 7), statsGender:'all', publicReceipts:{}, calendarDate:''};
  // The live menu names (ROLES.md 3단계: worker/public/views.mjs organizerSections) where the demo has the same screen;
  // 반복 설정 is the demo's own (the live club has 모임 규칙 instead).
  const pages = [
    ['home','홈','home'], ['events','일정','calendar'], ['notices','공지','megaphone'],
    ['members','회원 관리','users'], ['stats','반기 집계','chart'], ['repeat','반복 설정','repeat']
  ];
  // 회원 보기: the live member menus (memberSections). The demo has no sign-in, so the top bar switches between views.
  // 회원 (시안 2026-11-29): the fourth tab is the club's 회원 명단 with each person's 출석 현황; 내 기록 is my own row in it.
  const memberPages = [['member','홈','home'], ['member-events','일정','calendar'], ['member-notices','공지','megaphone'], ['member-people','회원','users']];
  // 'members' (회원 관리) is an organiser page: only 'member' and 'member-…' are the member view.
  const memberView = route => route.page === 'member' || route.page.startsWith('member-') || route.page.startsWith('public-');
  const paths = {
    home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-13 5h2m4 0h2"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    pin:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
    user:'<circle cx="12" cy="7" r="3.5"/><path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"/>',
    users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M16 3.2a4 4 0 0 1 0 7.6"/><circle cx="9" cy="7" r="4"/>',
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
    bell:'<path d="M18 8a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>',
    settings:'<circle cx="12" cy="12" r="3"/><path d="m10 3-.6 2.5-2 .9L5 5.2 3.2 7l1.2 2.4-.9 2L1 12l.6 2.5 2.5.5 1 2-1.2 2.5L6 21.2l2.4-1.2 2 .8.6 2.2H14l.6-2.4 2-.9 2.4 1.2 1.8-1.8-1.2-2.4.9-2 2.5-.6v-2.5l-2.5-.6-.9-2 1.2-2.4L19 5l-2.4 1.2-2-.9L14 3z" transform="translate(1 0) scale(.92)"/>',
    repeat:'<path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15m-14 16-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3"/>',
    chart:'<path d="M3 3v18h18M8 16v-4m5 4V8m5 8V5"/>',
    clipboard:'<rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="m9 14 2 2 4-4"/>',
    check:'<path d="m5 12 4 4L19 6"/>',
    x:'<path d="m6 6 12 12M18 6 6 18"/>',
    'chevron-right':'<path d="m9 6 6 6-6 6"/>',
    'chevron-left':'<path d="m15 6-6 6 6 6"/>',
    copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    'arrow-left':'<path d="m12 19-7-7 7-7m-7 7h15"/>',
    edit:'<path d="m14 5 5 5M4 20l4.5-1 12-12-3.5-3.5-12 12z"/>',
    megaphone:'<path d="m3 11 15-6v14L3 15v-4Zm3 5 2.5 5h3l-2-4m11-6 1-1m-1 5 1 1"/>',
    share:'<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/><path d="M8 12h.01M12 12h.01M16 12h.01"/>',
    // 상단 고정: a push pin, as the live views.mjs (the map marker above is `pin`, for places).
    pushpin:'<path d="M12 16v6M8 3h8l-1.5 6.5L18 13v3H6v-3l3.5-3.5z"/>',
    info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
    more:'<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
    mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
    'check-circle':'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    plus:'<path d="M12 5v14M5 12h14"/>'
  };

  function icon(name, size=20) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.info}</svg>`;
  }
  function escape(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
  }
  function avatar(member, extra='') {
    return `<span class="avatar ${escape(extra)}" aria-hidden="true">${escape((member?.name || '?').slice(0, 1))}</span>`;
  }

  const platformHome = document.querySelector('meta[name=platform-home]')?.content;
  const brandAsset = `${platformHome ?? ''}assets/shuttlecock-icon-96.png`;
  // 일정 흐름 rules shared with the live club (see flowEvent below).
  const flow = window.clubFlow;
  const flowNow = {day: today, minute: model.demoNow};
  const pinLimit = 3;
  const kindLabels = {regular:'정기', flash:'번개', match:'대회', social:'모임'};
  const helpers = {escape, icon, dateLabel, addDays, today, counts, attendanceCounts, stats, avatar, deadlinePassed, settlement, qualification, brandAsset,
    flowEvents, flowFacts, stageLine, finishedEvents, eventBoxes, boxOf, boxRowLine, statusTag, pinMark, kindPrefix, kindLabels, defaultTab, pinLimit, flowNow, calendar, selectedCalendarDate, eventDone, onlyUnmarked, othersOpen, justChecked};
  let currentRoute = {page:'home'};
  let dialogTrigger;
  let toastTimer;
  let navScroll = null;
  let navTrigger;

  function routeFromHash() {
    let hash = location.hash;
    const pastedLink = hash.indexOf(`${location.origin}${location.pathname}#`);
    if (pastedLink > 1) {
      hash = hash.slice(0, pastedLink);
      history.replaceState(history.state, '', hash);
    }
    const [page, id, tab] = hash.slice(1).split('/');
    // #event alone is the 일정 list, as in the live club (DESIGN.md 4).
    if (page === 'event' && !id) return {page:'events'};
    if (page === 'event' || page === 'public-notice' || page === 'public-vote') return {page, id, tab:['attendance','settlement'].includes(tab) ? tab : 'poll'};
    // #members/:id one member's page, #members/new 회원 추가 (the live memberScreen: a page, not a dialog).
    // #members/:id/edit its 정보 수정 form (the live memberScreen), past the member's page.
    if (page === 'members' && id) return {page, id, tab: id !== 'new' && tab === 'edit' ? 'edit' : ''};
    if (page === 'member-people' && id) return {page, id};
    // The old 내 기록 address opens the 회원 tab, with my own row first in it.
    if (page === 'member-record') return {page:'member-people'};
    return {page:[...pages, ...memberPages].some(([key]) => key === page) ? page : 'home'};
  }
  function routeTo(target) {
    const before = currentRoute;
    const fromDialog = modal.open;
    const sameRoute = location.hash === '#' + target;
    if (mobileNav.open) closeMobileMenu(sameRoute, !sameRoute);
    if (sameRoute) {
      if (fromDialog) modal.close();
      return;
    }
    location.hash = target;
  }
  // The side a page comes in from (the live goTo): a later menu or an item opened from its list from the right, an
  // earlier menu or back to the list from the left; another tab of the same event does not move.
  function arriveSide(before, after) {
    const order = [...pages, ...memberPages].map(([key]) => key);
    const menu = route => ({event:'events', 'public-vote':'member-events', 'public-notice':'member-notices'})[route.page] ?? route.page;
    // A member's page and its 정보 수정 form trade places like a deeper page (the live goTo swap).
    if (before.page === 'members' && after.page === 'members' && before.id === after.id && (before.tab ?? '') !== (after.tab ?? '')) return after.tab ? 'next' : 'back';
    if (menu(before) === menu(after) && (before.id ?? '') === (after.id ?? '')) return '';
    const step = order.indexOf(menu(after)) - order.indexOf(menu(before));
    return step > 0 || (!step && after.id) ? 'next' : 'back';
  }
  function currentLabel(route) {
    if (route.page === 'event' || route.page === 'public-vote') return '일정';
    if (route.page === 'public-notice') return '공지';
    return [...pages, ...memberPages].find(([key]) => key === route.page)?.[1] || '홈';
  }
  function persist(message) {
    showToast(model.save(state) ? message : message + ' · 브라우저 저장 공간을 사용할 수 없어요.');
  }
  function showToast(message) {
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add('visible');
    toastTimer = setTimeout(() => toast.classList.remove('visible'), 3700);
  }
  function readPeriod(date) {
    const [, month, day] = date.split('-').map(Number);
    return `${month}월 ${day}일`;
  }
  function fullDate(date) {
    const label = dateLabel(date);
    return label.replace(/ \(([일월화수목금토])\)$/, ' $1요일');
  }
  function brand() {
    return `<a class="brand" href="#home" data-route="home"><img class="brand-mark" width="43" height="43" src="${escape(brandAsset)}" alt=""><span><strong>썬콕19</strong><small>배드민턴 모임</small></span></a>`;
  }
  function navLink([key, label, glyph], active) {
    return `<a class="nav-link${active === key ? ' active' : ''}" href="#${key}" data-route="${key}"${active === key ? ' aria-current="page"' : ''}>${icon(glyph,19)}<span>${label}</span>${active === key ? '<i aria-hidden="true"></i>' : ''}</a>`;
  }
  function menuLinks(active, member) {
    if (member) {
      return `<nav class="navigation" aria-label="모임 메뉴"><div class="nav-heading">모임</div>${memberPages.map(item => navLink(item, active)).join('')}</nav>`;
    }
    return `<nav class="navigation" aria-label="모임 메뉴">
      <div class="nav-heading">모임 운영</div>
      ${pages.slice(0, 5).map(item => navLink(item, active)).join('')}
      <div class="nav-heading nav-heading-settings">설정</div>
      ${navLink(pages[5], active)}
    </nav>`;
  }
  function menuPage() {
    return {event:'events', 'public-vote':'member-events', 'public-notice':'member-notices'}[currentRoute.page] ?? currentRoute.page;
  }
  // Phones: the first four sections stay one tap away; 더보기 opens the full menu (DESIGN.md 4).
  // Same markup as the live app (worker/public/views.mjs adminTabBar): four icons with their names; the menu opens from the top bar.
  function tabBar(active, member) {
    const current = (member ? memberPages : pages).slice(0, 4).findIndex(([key]) => key === active);
    return `<nav class="tab-bar" aria-label="바로가기"${current < 0 ? '' : ` data-current="${current}"`}>
      ${current < 0 ? '' : '<span class="tab-bar-mark" aria-hidden="true"></span>'}${(member ? memberPages : pages).slice(0, 4).map(([key, label, glyph]) => `<a class="tab-bar-link" href="#${key}" data-route="${key}"${active === key ? ' aria-current="page"' : ''}>${icon(glyph,23)}<span class="tab-bar-name">${label}</span></a>`).join('')}
    </nav>`;
  }
  // Same drawer as the live app (worker/public/app.mjs openAdminMenu): the top bar's two lines turn into × in place.
  function openMobileMenu(trigger) {
    if (mobileNav.open) return;
    mobileNav.innerHTML = `<button class="icon-button menu-toggle" type="button" data-action="close-menu" aria-label="메뉴 닫기" autofocus>${menuIcon}</button>
    <div class="menu-panel"><header class="mobile-nav-header">${brand()}</header><div class="mobile-nav-links">
      ${platformHome ? `<a class="platform-link" href="${escape(platformHome)}">콕콕콕! 모임 목록</a>` : ''}
      ${menuLinks(menuPage(), memberView(currentRoute))}
      <div class="mobile-nav-account">${viewSwitch(memberView(currentRoute))}${demoReset()}</div>
    </div></div>`;

    navScroll = Math.max(window.scrollY, 0);
    navTrigger = trigger;
    document.body.style.setProperty('--menu-scroll-top', `-${navScroll}px`);
    document.documentElement.classList.add('menu-locked');
    mobileNav.showModal();
    trigger.setAttribute('aria-expanded', 'true');
  }
  function unlockMobileMenu(restoreFocus) {
    if (navScroll === null) return;
    const scroll = navScroll;
    navScroll = null;
    document.documentElement.classList.remove('menu-locked');
    document.body.style.removeProperty('--menu-scroll-top');
    window.scrollTo(0, scroll);
    if (navTrigger?.isConnected) {
      navTrigger.setAttribute('aria-expanded', 'false');
      if (restoreFocus) navTrigger.focus({preventScroll:true});
    }
  }
  // ×, Esc and the dim area slide the drawer back out; moving to another page closes it at once.
  function closeMobileMenu(restoreFocus = true, instant = false) {
    if (menuClosing) {
      if (!instant) return;
      clearTimeout(menuClosing);
      menuClosing = null;
    }
    const finish = () => {
      mobileNav.classList.remove('is-closing');
      if (mobileNav.open) mobileNav.close();
      unlockMobileMenu(restoreFocus);
    };
    if (!instant && mobileNav.open && !reducedMotion.matches) {
      mobileNav.classList.add('is-closing');
      menuClosing = setTimeout(() => {
        menuClosing = null;
        finish();
      }, 220);
      return;
    }
    finish();
  }
  // 보기 전환 (ROLES.md 3단계): in the live club the sign-in decides the menus; here the visitor picks a view.
  // 체험 처음부터 다시 (환씨 결정 2026-12-11): under 운영진·회원 in the menu (both views); asks once (screens.js demoResetDialog).
  function demoReset() {
    return '<button class="btn btn-text btn-small demo-reset" type="button" data-action="open-demo-reset">체험 처음부터 다시</button>';
  }
  function viewSwitch(member) {
    return `<nav class="view-switch" aria-label="보기 전환">${[['home', '운영진', !member], ['member', '회원', member]].map(([route, label, on]) =>
      `<a class="btn btn-small ${on ? 'btn-secondary' : 'btn-text'}" href="#${route}" data-route="${route}"${on ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>`;
  }
  function renderShell() {
    const member = memberView(currentRoute);
    const schedule = !member && menuPage() === 'events';
    const eventDetail = schedule && currentRoute.page === 'event';
    app.innerHTML = `
      <aside class="sidebar">
        ${brand()}
        ${platformHome ? `<a class="platform-link" href="${escape(platformHome)}">콕콕콕! 모임 목록</a>` : ''}
        ${menuLinks(menuPage(), member)}
        <div class="sidebar-footer">
          <div class="sidebar-user">
            <span class="operator-mark">${icon('user',18)}</span>
            <span class="sidebar-user-info"><strong>${member ? escape(state.members.find(item => item.id === model.demoMe)?.name ?? '회원') : '모임 운영진'}</strong><small>가상 데이터 체험</small></span>
          </div>
          ${viewSwitch(member)}
          ${demoReset()}
        </div>
      </aside>
      <div class="main-shell${schedule ? ' schedule-shell' : ''}">
        <header class="topbar"><div class="topbar-inner">
          <a class="topbar-brand" href="#home" data-route="home"><img class="brand-mark" width="32" height="32" src="${escape(brandAsset)}" alt=""><strong>썬콕19</strong></a>
          <button type="button" class="icon-button topbar-menu" data-action="open-menu" aria-label="메뉴 열기" aria-haspopup="dialog" aria-controls="mobile-navigation" aria-expanded="false">${menuIcon}</button>
        </div></header>
        ${schedule ? `<div class="topbar-sub">
          ${eventDetail ? `<a class="member-back" href="#events" data-route="events">일정</a>` : `<span class="sr-only">${currentLabel(currentRoute)}</span>`}
          ${eventDetail ? '' : `<button class="btn btn-text" type="button" data-action="open-event">${icon('plus', 16)} 새 일정</button>`}
        </div>` : ''}
        <main class="main-content" id="main-content" tabindex="-1"></main>
        ${tabBar(menuPage(), member)}
      </div>`;
  }
  // arrive (DESIGN.md 6 섹션 도착, as the live render): 'next' or 'back' slides the page in from that side, 'enter' rises it.
  function renderPage({focus = false, arrive = ''} = {}) {
    const member = memberView(currentRoute);
    const label = currentLabel(currentRoute);
    // The shell is redrawn when the breadcrumb or the view changes; the menus follow the view.
    const section = `${member ? 'member' : 'organizer'}:${currentRoute.page}`;
    document.title = `${label} · 썬콕19 · 콕콕콕!`;
    const lastTab = app.querySelector('.tab-bar')?.dataset.current;
    if (!app.querySelector('.main-shell') || app.dataset.section !== section) renderShell();
    // The lime mark slides from the tab the last page was on (the live render).
    const bar = app.querySelector('.tab-bar');
    if (bar?.dataset.current && lastTab && lastTab !== bar.dataset.current) {
      bar.style.setProperty('--tab-from', lastTab);
      bar.dataset.slide = '';
    }
    const content = app.querySelector('#main-content');
    if (arrive) content.dataset.arrive = arrive;
    else delete content.dataset.arrive;
    ui.othersOpen = Boolean(content.querySelector('#attendance .att-others[open]'));
    content.innerHTML = member ? window.clubShare.renderMember(currentRoute, state, {...helpers, publicReceipts:ui.publicReceipts, ui})
      : currentRoute.page === 'home' ? renderHome()
      : window.clubScreens.renderScreen(currentRoute, state, ui, helpers);
    // The check just made was drawn once (screens.js attendance); a later redraw shows it as it is.
    ui.justChecked = null;
    app.dataset.section = section;
    if (focus) app.querySelector('#main-content')?.focus({preventScroll:true});
  }

  // 일정 흐름 (FLOW.md), read through the live rules (worker/public/flow.mjs, built into flow.js as window.clubFlow).
  // The demo's events in the live terms: the demo has no 비공개 회차, its 마감 is a date and a time, and 출석·게스트 확정
  // (finalized) closes a session as the live 마무리 확정 does.
  function flowEvent(event) {
    return {id:event.id, date:event.date, time:event.time, published:true, open:event.pollOpen,
      deadline:`${event.deadline}T${event.deadlineTime || '23:59'}`, settled:event.finalized, cancelled:event.cancelled,
      pinnedAt:event.pinnedAt, kind:event.kind, voteEnabled:event.voteEnabled, voteClosed:event.voteClosed, source:event};
  }
  // 일정 탭 상자 (the live eventList, 환씨 결정 2026-12-11): [[box, events]] in the box order, nearest first.
  function eventBoxes() {
    return flow.eventBoxes(state.events.map(flowEvent), flowNow).map(([box, list]) => [box, list.map(item => item.source)]);
  }
  // An event's state (flow.mjs eventStatus): its tag's name.
  function boxOf(event) {
    return flow.eventStatus(flowEvent(event), flowNow);
  }
  // A row's third line in a box (the live boxRowLine, FLOW.md 22): its state tag with the time left and nothing after it;
  // none in the 오늘 box, and 투표 없음 only at the head of the event.
  function boxRowLine(event, box) {
    return box === 'today' ? '' : statusTag(event, boxOf(event));
  }
  // The tag of a row (the live statusTag, member-label.mjs rowTag): 마감 임박 · 22시간 남음, 마무리 중 · 1일 지남.
  function statusTag(event, status) {
    if (status === 'novote') return '';
    return window.clubMemberLabel.rowTag(status, {deadline:`${event.deadline}T${event.deadlineTime || '23:59'}`,
      late:Math.round((Date.parse(today) - Date.parse(event.date)) / 86400000)}, flowNow);
  }
  // Every unfinished event in the 운영 홈 order: pinned first, then today, a vote closing within a day, wrap-ups...
  function flowEvents() {
    return flow.flowOrder(state.events.map(flowEvent), flowNow).map(item => item.source);
  }
  // 마무리 확정 or 취소, the latest first (the 일정 list folds them under 끝난 일정).
  function finishedEvents() {
    return state.events.filter(event => flow.finished(flowEvent(event), flowNow))
      .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
  }
  function pill(label, tone) {
    return `<span class="pill pill-${tone}">${label}</span>`;
  }
  // 상단 고정: a push pin by the title wherever a pinned event or notice shows (the live pinMark).
  function pinMark(item) {
    return item?.pinnedAt ? `<span class="pin-mark" title="상단 고정">${icon('pushpin', 15)}<span class="sr-only">상단 고정</span></span>` : '';
  }
  // 일정 종류 in a line of facts: only the ones other than 정기, and not when the title already says it.
  function kindPrefix(event) {
    const label = kindLabels[event.kind];
    return label && event.kind !== 'regular' && !event.title.includes(label) ? `${label} · ` : '';
  }
  // The tab a session opens on, as the live defaultTab: the vote before the day, check-in on the day, wrap-up after it.
  function defaultTab(event) {
    return event.date > today ? 'poll' : event.date === today ? (event.attendanceEnabled === false ? 'poll' : 'attendance') : 'settlement';
  }
  // What one unfinished event shows in the 운영 홈 rows and the 일정 list (the live flowFacts).
  // 시안 (일정 섹션 정보 순서): the row says what to do first; when it is (date, day and start) moves to its own column
  // (member-label.mjs eventWhen). due: today, a vote closing within a day, or a wrap-up still open — said in black 600
  // (.state-due), the rest grey. Each part keeps its words together and the line breaks only at " · ".
  // 마감 is said one way (투표·공지 화면 규칙 2026-12-09): "마감 11월 28일 (토) 15:30" (the live deadlineWords).
  function deadlineText(event) {
    return `마감 ${window.clubMemberLabel.whenLabel(event.deadline, event.deadlineTime || '23:59')}`;
  }
  function stageParts(event, head = false) {
    const stage = flow.eventStage(flowEvent(event), flowNow);
    const late = Math.round((Date.parse(today) - Date.parse(event.date)) / 86400000);
    const waiting = counts(event).pending;
    const deadline = `${event.deadline}T${event.deadlineTime || '23:59'}`;
    const soon = stage === 'voting' && deadline <= new Date(Date.parse(`${flowNow.minute}:00Z`) + 86400000).toISOString().slice(0, 16);
    const parts = {
      cancelled:[head ? '취소한 일정' : '취소'], done:['정산 완료'],
      draft:head ? ['공개 전', '회원에게 보이지 않아요'] : ['공개 전'],
      voting:head ? ['투표 중', deadlineText(event)] : [`미응답 ${waiting}명`, deadlineText(event)],
      closed:head ? ['투표 마감'] : ['투표 마감', `미응답 ${waiting}명`],
      today:event.attendanceEnabled === false ? ['오늘'] : ['오늘', '출석 체크'],
      wrapup:['정산 중', `${late}일 지남`]
    }[event.voteEnabled === false && ['voting', 'closed'].includes(stage) ? 'plain' : stage] ?? ['투표 없음'];
    const due = soon || stage === 'today' || stage === 'wrapup';
    return {stage, due, html:parts.map(part => `<span class="state-word ${due ? 'state-due' : 'state-quiet'}">${escape(part)}</span>`).join(' · ')};
  }
  function flowFacts(event) {
    const { stage, due, html } = stageParts(event);
    return {stage, due, title:`${pinMark(event)}${escape(event.title)}`, detail:`${kindPrefix(event) ? escape(kindPrefix(event)) : ''}${html}`};
  }
  // 일정 머리의 지금 상황 (시안): the row's words, with the deadline of an open vote.
  function stageLine(event) {
    return stageParts(event, true).html;
  }
  // 일정 달력 (worker/public/calendar.mjs, built into calendar.js): the live month grid; the past, the finished and the
  // cancelled quiet. ui.calendarMonth is the month picked, this month when none was.
  function calendar(events) {
    const marks = events.map(event => ({date:event.date, title:event.title, kind:kindLabels[event.kind] ?? kindLabels.regular,
      done:eventDone(event)}));
    return window.clubCalendar.calendarBlock(marks, {month:ui.calendarMonth ?? today.slice(0, 7), selected:ui.calendarDate, today, icon});
  }
  function selectedCalendarDate() { return ui.calendarDate; }
  // An event that is over for the calendar (the live calendarEvents done): ended, or 마무리 확정, or cancelled.
  function eventDone(event) { return `${event.date}T${event.endTime}` <= flowNow.minute || flow.finished(flowEvent(event), flowNow); }
  // The 달력 dialog (the live showCalendar): the month and the chosen date's rows; a month arrow or a date redraws its body.
  function showCalendar(month, selected, trigger) {
    const open = modal.open && modal.classList.contains('calendar-dialog');
    const shown = open ? modal.querySelector('.calendar')?.dataset.month : null;
    Object.assign(ui, {calendarMonth:month, calendarDate:selected});
    const body = memberView(currentRoute) ? window.clubShare.calendarBody(state, {...helpers, publicReceipts:ui.publicReceipts, ui})
      : window.clubScreens.calendarBody(state, helpers);
    if (open) {
      modal.querySelector('.dialog-body').innerHTML = body;
      if (shown && month !== shown) modal.querySelector('.calendar-days').dataset.slide = month > shown ? 'next' : 'back';
      return;
    }
    modal.innerHTML = `<header class="dialog-head"><h2 id="dialog-title">달력</h2><button class="icon-btn" type="button" data-action="close-dialog" aria-label="닫기">${icon('x')}</button></header>
      <div class="dialog-body">${body}</div>`;
    modal.classList.add('calendar-dialog');
    dialogTrigger = trigger;
    showModal();
  }
  // 당일 출석 (screens.js attendance): 미출석만 보기, the fold of 참석 예정이 아닌 회원 kept open through a redraw, and the
  // member just checked, whose check is drawn once.
  function onlyUnmarked() { return Boolean(ui.onlyUnmarked); }
  function othersOpen() { return Boolean(ui.othersOpen); }
  function justChecked() { return ui.justChecked; }
  // 불참 or 응답 취소 takes back the guests this member asked for that are still 신청 (the live memberVote).
  function releaseGuests(event, member) {
    for (const guest of event.guests ?? []) if (guest.invitedMember === member && guest.status === 'pending') guest.status = 'cancelled';
  }
  function pollIsOpen(event) {
    return event.pollOpen && !event.finalized && !event.cancelled && !deadlinePassed(event);
  }
  // 운영 홈 (the live adminHome, DESIGN.md 4): the 지금 할 일 card, then 다른 일정, 최근 공지 and 지난 일정 as rows.
  function renderHome() {
    const flows = flowEvents();
    // The first card is the members' vote card (the live adminHome): organisers vote as members.
    const card = window.clubShare.homeVoteCard(state, {...helpers, publicReceipts:ui.publicReceipts, ui});
    const last = state.events.filter(event => event.finalized && !event.cancelled).sort((a,b) => b.date.localeCompare(a.date))[0];
    const latest = state.notices.filter(notice => !notice.archived).sort((a,b) => (a.pinnedAt ?? Infinity) - (b.pinnedAt ?? Infinity) || b.date.localeCompare(a.date)).slice(0,3);
    // With no event members can see, the 지금 할 일 card of the first 진행 중인 일정 (공개하기, 마무리하기).
    const pending = card ? null : flows[0];
    // 운영 홈 윗부분 (the live homeHead, member-label.mjs homeTop): TODAY, the date, today's events, the three tiles and
    // 새 일정 만들기.
    const boxCounts = flow.statusCounts(state.events.map(flowEvent), flowNow);
    const todays = state.events.filter(event => event.date === today && !event.cancelled).sort((a, b) => a.time.localeCompare(b.time)).map(event => event.title);
    const head = window.clubMemberLabel.homeTop(today, todays, boxCounts,
      (box, inner) => `<a class="home-tile" href="#events" data-route="events" data-box="${box}">${inner}</a>`,
      `<button class="btn btn-secondary home-new" type="button" data-action="open-event">${icon('plus',17)} 새 일정 만들기</button>`, escape);
    return `<div class="home-page"><h1 class="sr-only">운영 홈</h1>${head}
      <div id="home-now">${card ? card.html : renderNow(pending)}</div>
      <div id="home-flows">${renderFlows(flows, (card ?? pending)?.id)}</div>
      ${homeList('최근 공지', 'home-notices-title', latest.map(notice => homeRow(`public-notice/${notice.id}`, `${pinMark(notice)}${escape(notice.title)}`,
        `<time datetime="${escape(notice.date)}">${dateLabel(notice.date)}</time>`)), '아직 등록한 공지가 없어요.', moreLink('notices'))}
      ${renderLast(last)}
    </div>`;
  }
  function sessionStage(event) {
    return event.finalized ? 4 : event.date < today ? 3 : event.date === today ? 2 : 1;
  }
  // 출석 체크 off (the live nowSteps, FLOW.md 21): the third step is 당일 진행.
  function nowSteps(stage, event = {}) {
    const at = Math.min(stage, 3);
    const stepNames = ['일정 준비', '참석 투표', event.attendanceEnabled === false ? '당일 진행' : '출석 체크', '정산'];
    return `<ol class="now-steps" aria-label="일정 진행 ${at + 1}/4단계: ${stepNames[at]}">${stepNames.map((name, index) => {
      const step = stage === 4 || index < at ? 'done' : index === at ? 'now' : 'next';
      return `<li data-step="${step}"${step === 'now' ? ' aria-current="step"' : ''}><i></i>${name}</li>`;
    }).join('')}</ol>`;
  }
  function nowStats(items, value, total, label) {
    return `<dl class="now-stats">${items.map(([name, n]) => `<div><dt>${escape(name)}</dt><dd>${n}명</dd></div>`).join('')}</dl>
      <svg class="now-meter" viewBox="0 0 ${Math.max(total, 1)} 1" preserveAspectRatio="none" role="img" aria-label="${label}"><rect width="${Math.min(value, total)}" height="1"/></svg>`;
  }
  // 지금 할 일 (the live homeNow): the first of the 진행 중인 일정, where it stands, its numbers and the one thing to do.
  function renderNow(event) {
    if (!event) {
      return `<section class="panel now-card" aria-labelledby="next-event-title"><p class="now-when">지금 할 일</p>
        <h2 id="next-event-title">예정된 일정이 없어요</h2>
        <div class="now-actions"><button class="btn btn-primary" type="button" data-action="open-event">새 일정 만들기</button></div></section>`;
    }
    const id = escape(event.id);
    const stage = sessionStage(event);
    const report = counts(event);
    const {yes, no, pending, total, lunch, waiting} = report;
    const present = attendanceCounts(event).present;
    const arrived = event.guests.filter(guest => guest.arrived).length;
    const open = (label, tab, roster = '') => `<a class="btn btn-primary" href="#event/${id}/${tab}" data-route="event/${id}/${tab}"${roster ? ` data-roster="${roster}"` : ''}>${label}</a>`;
    const noCheck = event.attendanceEnabled === false;
    const attendance = () => noCheck ? `<p class="now-note">출석 체크 없이 진행하는 일정이에요.${event.voteEnabled === false ? '' : ` 참석 예정 ${yes}명`}${arrived ? ` · 게스트 ${arrived}명` : ''}</p>` : nowStats(stage === 2 ? [['참석 예정', yes], ['출석', present], ['게스트', arrived]]
      : [['출석', present], ['게스트', arrived], ['참석 예정', yes]], present, yes, `출석 ${present}/${yes}명`);
    const closed = !pollIsOpen(event) && (event.voteClosed || deadlinePassed(event) || Object.values(event.votes).some(Boolean));
    const vote = pollIsOpen(event) ? deadlineText(event) : closed ? '투표가 마감됐어요' : '투표가 닫혀 있어요';
    const [kicker, fact, numbers, actions] = {
      // 투표 없는 일정 (the live homeNow, FLOW.md 17): nothing to count before the day.
      1:() => event.voteEnabled === false ? ['다음 일정', `${escape(event.place)} · 투표 없음`, `<p class="now-note">투표 없이 진행하는 일정이에요.${noCheck ? '' : ' 출석은 당일 현장 참석으로 체크해요.'}</p>`,
        `<button class="btn btn-secondary" type="button" data-action="copy-link" data-kind="vote" data-id="${id}">일정 링크 복사</button>`] : ['다음 일정', `${escape(event.place)} · ${escape(vote)}`,
        nowStats([...window.clubMemberLabel.voteOptions(event).map(option => [option.label, report[option.key] ?? 0]), ...(event.mealVote ? [['식사', lunch]] : []), ...window.clubMemberLabel.noneCells(event, no), ...(event.capacity ? [['대기', waiting]] : []), ['미응답', pending]], yes + no + waiting, total, `응답 ${yes + no + waiting}/${total}명`),
        open(pending > 0 ? `미응답 ${pending}명 보기` : '응답 명단 보기', 'poll', pending > 0 ? 'silent' : '')
          + `<button class="btn btn-secondary" type="button" data-action="${closed ? 'copy-vote-closed' : 'copy-link'}" data-kind="vote" data-id="${id}">${closed ? '마감 안내 복사' : '투표 링크 복사'}</button>`],
      2:() => ['오늘 일정', escape(event.place), attendance(), noCheck ? open('일정 보기', 'poll') : open('출석 체크', 'attendance')],
      3:() => ['정산할 일정', '운동이 끝났어요. 정산만 남았어요.', attendance(), open('정산하기', 'settlement')],
      4:() => ['정산한 일정', '정산을 확정했어요.', attendance(), open('정산 보기', 'settlement')]
    }[stage]();
    return `<section class="panel now-card" aria-labelledby="next-event-title" data-fresh>
      ${event.date === today ? `<div class="today-in">${window.clubMemberLabel.todayHead(today)}</div><p class="now-when">${escape(kindPrefix(event))}${escape(event.time)}${event.endTime ? '–'+escape(event.endTime) : ''}</p>`
        : `<p class="now-when">${kicker} · ${escape(kindPrefix(event))}${dateLabel(event.date)} ${escape(event.time)}${event.endTime ? '–'+escape(event.endTime) : ''}</p>`}
      <h2 id="next-event-title">${pinMark(event)}${escape(event.title)}</h2>
      <p class="now-fact">${fact}</p>${nowSteps(stage, event)}${numbers}
      <div class="now-actions">${actions}</div></section>`;
  }
  // A list on the page itself (the live homeList and homeRow): a quiet label with one action, then whole rows.
  function homeList(title, titleId, rows, empty, action = '') {
    return `<section class="home-list" aria-labelledby="${titleId}"><header class="list-tools"><h2 id="${titleId}">${title}</h2>${action}</header>
      ${rows.length ? `<ul class="event-list">${rows.join('')}</ul>` : `<p class="muted home-empty">${empty}</p>`}</section>`;
  }
  function homeRow(path, title, detail) {
    return `<li><a class="event-link" href="#${escape(path)}" data-route="${escape(path)}"><span><strong>${title}</strong><small>${detail}</small></span>${icon('chevron-right',18)}</a></li>`;
  }
  function moreLink(route) {
    return `<a class="btn btn-text btn-small" href="#${route}" data-route="${route}">전체 보기</a>`;
  }
  // The live homeFlows count and schedule shortcut, with the demo's schedule hash.
  function renderFlows(flows, featuredId) {
    const count = flows.filter(event => event.id !== featuredId).length;
    return `<div class="home-flows"><a class="event-link" href="#events" data-route="events"><span><strong>다른 일정</strong></span><small>${count}개</small>${icon('chevron-right',18)}</a></div>`;
  }
  // 지난 일정 (the live homeLast): the latest session whose 출석·게스트 확정 is done.
  function renderLast(event) {
    if (!event) return '';
    const present = attendanceCounts(event).present;
    const arrived = event.guests.filter(guest => guest.arrived).length;
    // 출석 안 누름 = 불참 (사용자 결정 2026-12-09).
    const skipped = event.roster.filter(id => model.participates(event.votes[id]) && event.attendance[id] !== 'present').length;
    return homeList('지난 일정', 'home-last-title', [homeRow(`event/${event.id}/settlement`, escape(event.title),
      escape(`${dateLabel(event.date)} · 출석 ${present}명 · 게스트 ${arrived}명 · 응답 후 불참 ${skipped}명`))], '');
  }

  // A step inside an open dialog (a row menu → 비밀번호 재설정, or a 더보기 menu → 공지 초안) took the pressed button
  // away: focus starts again at ×.
  function showModal() {
    if (!modal.open) return modal.showModal();
    modal.querySelector('[data-action="close-dialog"]')?.focus();
  }
  function openDialog(type,id,trigger,kind,onDate) {
    const data = {type,id,kind,onDate,ui};
    modal.classList.remove('calendar-dialog');
    modal.innerHTML = type === 'share'
      ? window.clubShare.renderShare(data,state,helpers)
      : window.clubScreens.renderDialog(data,state,helpers);
    if (!modal.innerHTML.trim()) return;
    dialogTrigger = trigger;
    showModal();
  }
  function openEventNotice(event,trigger) {
    const draft = {
      title:`${readPeriod(event.date)} ${event.title} 안내`,
      body:[`${fullDate(event.date)} ${event.time}–${event.endTime}`, event.place, event.notes,
        // 참석 선택지 (FLOW.md 17): "선발 09:30 · 후발 09:50 · 불참"; an event without a vote asks nothing.
        event.voteEnabled === false ? '' : `${[...window.clubMemberLabel.voteOptions(event).map(option => `${option.label}${option.time ? ` ${option.time}` : ''}`), ...[window.clubMemberLabel.noneLabel(event)].filter(Boolean)].join(' · ')}${event.mealVote ? ' · 식사 여부도 선택' : ''}`,
        event.voteEnabled !== false && event.deadline ? `${readPeriod(event.deadline)} ${event.deadlineTime}까지 웹에서 응답해 주세요.` : ''].filter(Boolean).join('\n')
    };
    modal.innerHTML = window.clubScreens.renderDialog({type:'notice',draft}, state, helpers);
    dialogTrigger = trigger;
    showModal();
  }
  function idFor(prefix) {
    return prefix + '-' + (globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2));
  }
  function generateNext(trigger) {
    const {repeat} = state;
    if (!repeat.enabled) return openDialog('repeat',undefined,trigger);
    const weekdayOf = (date) => new Date(date+'T12:00:00Z').getUTCDay();
    const latest = state.events.filter(event => event.title === repeat.title && event.place === repeat.place
        && event.date >= today && weekdayOf(event.date) === repeat.weekday)
      .map(event => event.date).sort().at(-1);
    const firstWithLeadTime = addDays(today,repeat.deadlineDays);
    const afterLatest = latest ? addDays(latest,1) : today;
    const start = afterLatest > firstWithLeadTime ? afterLatest : firstWithLeadTime;
    const date = addDays(start,(repeat.weekday - weekdayOf(start) + 7) % 7);
    // 식사 옵션 (FLOW.md 16): the next one asks 식사 as the series' last one did.
    const previous = state.events.filter(event => event.title === repeat.title && event.place === repeat.place).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
    const event = {
      id:idFor('event'), title:repeat.title, date, time:repeat.time, endTime:repeat.endTime, place:repeat.place,
      voteEnabled:true, attendanceEnabled:true, voteOptions:[{key:'o1',label:'선발',time:repeat.earlyTime},{key:'o2',label:'후발',time:repeat.lateTime}], deadline:addDays(date,-repeat.deadlineDays),
      deadlineTime:repeat.deadlineTime, notes:'', pollOpen:true, finalized:false, kind:'regular', pinnedAt:null, cancelled:false, mealVote:Boolean(previous?.mealVote),
      roster:state.members.filter(member => member.status === 'active').map(member => member.id),
      votes:{}, lunch:{}, attendance:{}, recognized:{}, guests:[], settlement:{}
    };
    state.events.push(event);
    persist(dateLabel(date) + ' 모임을 만들었어요.');
    routeTo('event/'+event.id+'/poll');
  }
  async function copy(value) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable');
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      const field = document.createElement('textarea');
      field.value = value;
      field.setAttribute('readonly','');
      field.style.cssText = 'position:fixed;left:0;top:0;opacity:0;pointer-events:none';
      const focused = document.activeElement;
      (modal.open ? modal : document.body).append(field);
      field.select();
      let copied = false;
      try { copied = document.execCommand('copy'); } catch {}
      field.remove();
      focused?.focus();
      return copied;
    }
  }
  // 마무리 글 (the live reportText): copied by 저장하고 글 복사 and, once finalized, 마무리 글 복사.
  // 정산 글 (FLOW.md 23, member-label.mjs settlementText as the live reportText): members checked in, or with 출석 체크 off
  // those who answered 참석 (대기 aside); the guests who came.
  function settlementText(event) {
    const people = ids => ids.map(memberId => state.members.find(item => item.id === memberId)).filter(Boolean);
    const members = event.attendanceEnabled !== false ? people(event.roster.filter(memberId => event.attendance[memberId] === 'present'))
      : event.voteEnabled === false ? null
      : people(event.roster.filter(memberId => window.clubMemberLabel.attending(event.votes[memberId]) && !waitingPosition(event, memberId)));
    return window.clubMemberLabel.settlementText({clubName: '썬콕19', event, members, guests: event.guests.filter(guest => guest.arrived),
      stock: settlement(event), courtDonation: settlement(event).courtDonation});
  }
  function notifyCopy(copied, success) {
    const message = copied ? success : '자동 복사를 사용할 수 없어요. 내용을 선택해 직접 복사해 주세요.';
    const shareFeedback = modal.open && modal.querySelector('.share-feedback');
    if (shareFeedback) shareFeedback.textContent = message;
    else showToast(message);
  }
  app.addEventListener('click', handleClick);
  modal.addEventListener('click', handleClick);
  mobileNav.addEventListener('click', handleClick);
  // The dialog fills the screen, so a tap on its own surface is a tap on the dim area beside the drawer.
  mobileNav.addEventListener('click', event => {
    if (event.target === mobileNav) closeMobileMenu();
  });
  mobileNav.addEventListener('cancel', event => {
    event.preventDefault();
    closeMobileMenu();
  });
  mobileNav.addEventListener('close', () => {
    if (!mobileNav.open) unlockMobileMenu(true);
  });
  let roleSwitchFocus = null;
  app.addEventListener('focusin', event => {
    roleSwitchFocus = event.target.closest('.view-switch [data-route]');
  });
  window.matchMedia('(max-width: 700px)').addEventListener('change', event => {
    if (!event.matches) closeMobileMenu(false, true);
    if (roleSwitchFocus?.isConnected && !roleSwitchFocus.getClientRects().length) {
      // On a phone the switch lives in the menu: focus goes to the menu button that opens it.
      (event.matches ? app.querySelector('.topbar-menu')
        : app.querySelector(`.sidebar .view-switch [data-route="${CSS.escape(roleSwitchFocus.dataset.route)}"]`))?.focus({preventScroll:true});
    }
  });
  async function handleClick(ev) {
    const control = ev.target.closest('[data-route], [data-action]');
    if (!control) return;
    if (control.dataset.route) {
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      ev.preventDefault();
      // 운영 홈 "미응답 n명 보기" (사용자 결정 2026-12-09): the 참석 투표 tab opens with the 미응답 dialog (hashchange below).
      ui.openRoster = control.dataset.roster || null;
      ui.openBox = control.dataset.box || null;
      routeTo(control.dataset.route);
      return;
    }
    const {action,id,kind,member,value} = control.dataset;
    const controlLabel = control.getAttribute('aria-label');
    const event = state.events.find(item => item.id === id);
    const openTypes = ['event','notice','repeat','vote','attendance','guest','share','actions','roster','status'];
    if (action === 'clear-line') {
      // 줄서기 해제 (the live clear-line): the 줄서기 goes, 출석 stays.
      const lineForm = modal.querySelector('form[data-form="line"]');
      const lineEvent = state.events.find(item => item.id === lineForm?.closest('[data-event]')?.dataset.event);
      const who = lineForm?.dataset.id;
      if (!lineEvent || lineEvent.finalized || !lineEvent.roster.includes(who)) return;
      delete lineEvent.recognized[who];
      delete lineEvent.substituteFor?.[who];
      modal.close();
      persist(`${state.members.find(item => item.id === who)?.name ?? ''} 줄서기를 해제했어요.`);
      renderPage();
      return;
    }
    if (action === 'open-member') return routeTo(`members/${id || 'new'}`);
    // 체험 처음부터 다시: the menu closes at once and the ask takes its place; closing the ask goes back to the menu button.
    if (action === 'open-demo-reset') {
      const opener = mobileNav.contains(control) ? app.querySelector('.topbar-menu') : control;
      if (mobileNav.open) closeMobileMenu(false, true);
      return openDialog('demo-reset', '', opener);
    }
    if (action === 'confirm-demo-reset') {
      model.reset();
      window.location.hash = '#home';
      return window.location.reload();
    }
    // 게스트 신청 (the live add-guest, remove-guest): + 게스트 추가 unfolds the add row; × takes back one's own 신청.
    if (action === 'add-guest') {
      const row = app.querySelector(`#${CSS.escape(control.getAttribute('aria-controls'))}`);
      if (!row) return;
      row.hidden = false;
      control.setAttribute('aria-expanded', 'true');
      control.hidden = true;
      // The whole row above the 투표하기 bar and the tab bar (its scroll-margin-bottom, share.css), as the live add-guest.
      row.querySelector('input[name="name"]')?.focus({preventScroll:true});
      return row.scrollIntoView({block:'nearest'});
    }
    if (action === 'remove-guest') {
      const owner = state.events.find(item => item.guests.some(guest => guest.id === id));
      const guest = owner?.guests.find(item => item.id === id);
      const own = owner && ui.publicReceipts[owner.id];
      if (!guest || !own || guest.invitedMember !== own.member) return showToast('내가 추가한 게스트만 뺄 수 있어요.');
      if (!pollIsOpen(owner)) return showToast('투표가 마감됐거나 일정이 바뀌어서 게스트를 바꿀 수 없어요.');
      if (guest.status !== 'pending') return showToast('운영진이 확정한 게스트예요. 빼려면 운영진에게 말해 주세요.');
      guest.status = 'cancelled';
      persist(`${guest.name} 님을 게스트에서 뺐어요.`);
      renderPage();
      return (app.querySelector('.vote-guest-open') ?? app.querySelector('.vote-guest-remove') ?? app.querySelector('.vote-guests h3'))?.focus({preventScroll:true});
    }
    if (action === 'edit-member-form') {
      ui.memberEditFrom = id;
      return routeTo(`members/${id}/edit`);
    }
    // 회원 관리's chips (the live membersScreen): 운영진 and 활동 중지 switch; 성별 · 급수 · 나이대 pick from a short menu.
    if (action === 'toggle-member-filter') {
      ui.memberFilter = {...ui.memberFilter, [id]: !ui.memberFilter[id]};
      renderPage();
      return app.querySelector(`[data-action="toggle-member-filter"][data-id="${id}"]`)?.focus({preventScroll:true});
    }
    if (action === 'set-member-filter') {
      const kindName = id.slice(0, id.indexOf(':'));
      const value = id.slice(id.indexOf(':') + 1);
      ui.memberFilter = {...ui.memberFilter, [kindName]: value};
      dialogTrigger = null;
      modal.close();
      renderPage();
      return app.querySelector(`[data-kind="member-filter"][data-id="${kindName}"]`)?.focus({preventScroll:true});
    }
    // A row's menu (long press, right click): 운영 권한 and 활동 without opening the member's page.
    if (action === 'toggle-member-role' || action === 'toggle-member-active') {
      const found = state.members.find(item => item.id === id);
      if (!found) return;
      ui.memberFilter = {...emptyMemberFilter};
      if (action === 'toggle-member-role') found.role = found.role === '운영진' ? '회원' : '운영진';
      else found.status = found.status === 'active' ? 'inactive' : 'active';
      dialogTrigger = null;
      modal.close();
      persist(action === 'toggle-member-role' ? `${found.name}님의 운영 권한을 ${found.role === '운영진' ? '켰어요' : '껐어요'}.` : `${found.name}님을 ${found.status === 'active' ? '활동 회원으로' : '활동 중지로'} 바꿨어요.`);
      renderPage();
      return app.querySelector(`.member-row[data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
    }
    // 더보기 (DESIGN.md 6 UX 점검표 15): a dialog opened from the menu takes its place and gives focus back to 더보기 when
    // it closes; a button that saves closes the menu first (the live app does the same in app.mjs).
    // A name in the 응답 명단 dialog (2026-12-09) opens 응답 조정 in its place, so the roster button stays the opener too.
    const inMenu = Boolean(control.closest('.action-menu, .roster-names'));
    const trigger = inMenu ? dialogTrigger : control;
    const opensDialog = openTypes.includes(action.replace(/^open-/, '')) || ['cancel-event', 'open-event-notice', 'close-dialog'].includes(action);
    if (inMenu && !opensDialog) modal.close();
    if (openTypes.includes(action.replace(/^open-/, ''))) {
      openDialog(action.slice(5),id,trigger,kind);
      return;
    }
    // From the 달력 dialog's 일정 추가 the 달력 button stays the opener, so closing returns there (the live dialogOpener).
    if (action === 'new-event') return openDialog('event', '', modal.contains(control) ? dialogTrigger : trigger, '', id);
    // 달력 (the live doAction): this month in a dialog; in it the asked month slides in from its side and a date shows
    // its rows under the month.
    if (action === 'calendar-open') return showCalendar(today.slice(0, 7), '', control);
    if (action === 'calendar-month') {
      const shown = modal.querySelector('.calendar')?.dataset.month;
      const month = shown && window.clubCalendar.calendarTarget(shown, id);
      if (!month || month === shown) return;
      showCalendar(month, '');
      modal.querySelector(`.calendar [data-action="calendar-month"][data-id="${id}"]`)?.focus({preventScroll:true});
      return;
    }
    // 미출석만 보기 (the live att-filter): hides the checked rows in place, no redraw.
    if (action === 'att-filter') {
      ui.onlyUnmarked = !ui.onlyUnmarked;
      app.querySelector('#attendance')?.toggleAttribute('data-only', ui.onlyUnmarked);
      control.setAttribute('aria-pressed', String(ui.onlyUnmarked));
      return;
    }
    if (action === 'calendar-day') {
      showCalendar(id.slice(0, 7), id === ui.calendarDate ? '' : id);
      modal.querySelector(`.calendar-date[data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
      return;
    }
    if (action === 'close-dialog') modal.close();
    // 비밀번호 재설정 (the live reset-member): asked once more, then a made-up temporary number. The 연필 that opened 회원 수정
    // gets the focus back however the dialog closes.
    // On the member's page (no dialog behind it) focus comes back to the pressed 비밀번호 재설정.
    // From a row's menu, focus returns to the row (trigger), not to the menu button the dialog replaces.
    if (action === 'reset-member') return openDialog('reset', id, trigger);
    // 비밀번호 재설정 goes back to the member's birthday (the live resetMember); the 가상 체험 changes nobody's number.
    if (action === 'delete-member') return openDialog('delete-member', id, control);
    // 회원 삭제 (the live deleteMember): the member and their place, 투표, 출석 and 인정 on every event go.
    if (action === 'confirm-delete-member') {
      const found = state.members.find(item => item.id === id);
      if (!found) return modal.close();
      state.members = state.members.filter(item => item.id !== id);
      for (const event of state.events) {
        event.roster = event.roster.filter(member => member !== id);
        for (const map of [event.votes, event.lunch, event.attendance, event.recognized]) if (map) delete map[id];
        if (event.signupOrder) event.signupOrder = event.signupOrder.filter(member => member !== id);
      }
      dialogTrigger = null;
      modal.close();
      persist(`${found.name}님을 삭제했어요.`);
      return routeTo('members');
    }
    if (action === 'confirm-reset-member') {
      const found = state.members.find(item => item.id === id);
      modal.close();
      return showToast(`${found?.name ?? '회원'}님의 비밀번호를 초기화했어요.`);
    }
    if (action === 'open-menu') openMobileMenu(control);
    if (action === 'close-menu') closeMobileMenu();
    if (action === 'generate-next') generateNext(control);
    // 링크 복사 (the live copy-vote-link / copy-notice-link): the link the share dialog would show, copied at once.
    if (action === 'copy-link') {
      const item = kind === 'notice' ? state.notices.find(entry => entry.id === id) : event;
      if (!item) return;
      const {href, published} = window.clubShare.linkFor(kind === 'notice' ? 'notice' : 'vote', item);
      const what = kind === 'notice' ? '공지' : '투표';
      copy(href).then(result => notifyCopy(result, published ? `${what} 공개 예시 링크를 복사했어요.` : `${what} 링크(이 브라우저 미리보기)를 복사했어요.`));
      return;
    }
    if (action === 'copy-vote-closed' && event && !pollIsOpen(event) && !event.cancelled) {
      const {href} = window.clubShare.linkFor('vote', event);
      copy(`${event.title} 투표가 마감됐어요. 일정과 내 응답은 아래 링크에서 확인해 주세요.\n${href}`)
        .then(result => notifyCopy(result, '가상 모임 마감 안내를 복사했어요.'));
      return;
    }
    if (action === 'copy-event-update' && event) {
      const status = event.cancelled ? '취소' : '변경';
      const {href} = window.clubShare.linkFor('vote', event);
      copy(`「${event.title}」 일정이 ${status}됐어요. 자세한 내용은 아래 링크에서 확인해 주세요.\n${href}`)
        .then(result => notifyCopy(result, `${status} 안내와 가상 체험 링크를 복사했어요.`));
      return;
    }
    // 다시 투표하기 on the member vote screen, as the live one (worker/public/app.mjs revote).
    if (action === 'revote') {
      const form = app.querySelector('.vote-form');
      if (!form) return;
      form.dataset.mode = 'edit';
      form.querySelector('.vote-lock').disabled = false;
      (form.querySelector('.vote-lock input:checked') ?? form.querySelector('.vote-lock input')).focus({preventScroll:true});
      return;
    }
    if (action === 'copy-share') {
      const href = modal.querySelector('#share-link').value;
      const message = control.hasAttribute('data-published-link')
        ? '공개 예시 링크를 복사했어요.'
        : '이 브라우저 미리보기 링크를 복사했어요.';
      copy(href).then(result => notifyCopy(result, message));
      return;
    }
    // 보관 / 다시 공개 (the live archive-notice): off the member view and unpinned, or back on it.
    if (action === 'archive-notice' || action === 'restore-notice') {
      const notice = state.notices.find(item => item.id === id);
      if (!notice) return;
      notice.archived = action === 'archive-notice';
      if (notice.archived) notice.pinnedAt = null;
      persist(notice.archived ? '공지를 보관했어요. 회원 화면에서 내려갔어요.' : '공지를 다시 공개했어요.');
      renderPage();
      return;
    }
    if (action === 'copy-notice') {
      const notice = state.notices.find(item => item.id === id);
      if (notice) copy(`${notice.title}\n\n${notice.body}`).then(result => notifyCopy(result,'공지 내용을 복사했어요.'));
    }
    // 상단 고정 (FLOW.md 5): three events and three notices at most; a fourth asks before letting go of the oldest.
    if (action === 'toggle-pin' || action === 'confirm-pin') {
      const list = kind === 'notice' ? state.notices : state.events;
      const item = list.find(entry => entry.id === id);
      if (!item || item.finalized || item.cancelled) return;
      const pinned = () => list.filter(entry => entry.pinnedAt && !entry.finalized && !entry.cancelled).sort((a, b) => a.pinnedAt - b.pinnedAt);
      let message = '상단 고정을 풀었어요.';
      if (action === 'toggle-pin' && item.pinnedAt) item.pinnedAt = null;
      else if (action === 'toggle-pin' && pinned().length >= pinLimit) return openDialog('pin', id, control, kind);
      else {
        // Pin first, then let go of whatever is over the limit, oldest first (the live setPinned).
        item.pinnedAt = Math.max(0, ...list.map(entry => entry.pinnedAt ?? 0)) + 1;
        const released = pinned().slice(0, Math.max(0, pinned().length - pinLimit));
        for (const entry of released) entry.pinnedAt = null;
        message = released.length ? `"${released[0].title}"의 고정을 풀고 맨 위에 고정했어요.` : '맨 위에 고정했어요.';
      }
      if (modal.open) { dialogTrigger = null; modal.close(); }
      persist(message);
      renderPage();
      app.querySelector(`[data-action="toggle-pin"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
      return;
    }
    if (!event) return;
    // 일정 취소 (FLOW.md 10): asked once, undone with 취소 풀기; the answers stay.
    if (action === 'cancel-event' && !event.finalized && !event.cancelled) return openDialog('cancel', id, trigger);
    if ((action === 'confirm-cancel-event' && !event.finalized && !event.cancelled) || (action === 'restore-event' && event.cancelled)) {
      const cancelling = action === 'confirm-cancel-event';
      Object.assign(event, cancelling ? {cancelled:true, pollOpen:false, pinnedAt:null} : {cancelled:false});
      if (modal.open) { dialogTrigger = null; modal.close(); }
      persist(cancelling ? '일정을 취소했어요.' : '취소를 풀었어요. 투표는 닫혀 있으니 필요하면 다시 열어 주세요.');
      renderPage();
      app.querySelector(`[data-action="${cancelling ? 'copy-event-update' : 'cancel-event'}"]`)?.focus({preventScroll:true});
      return;
    }
    if (action === 'open-event-notice') return openEventNotice(event,trigger);
    if (action === 'copy-settlement' && event.finalized) {
      if (!settlement(event).recorded) return showToast('콕과 찬조금 기록을 먼저 입력해 주세요.');
      copy(settlementText(event)).then(result => notifyCopy(result,'가상 모임 정산 공지를 복사했어요.'));
      return;
    }
    if (action === 'toggle-poll' && event.voteEnabled !== false && !event.finalized && !event.cancelled && !deadlinePassed(event)) {
      event.pollOpen = !event.pollOpen;
      event.voteClosed = !event.pollOpen;
      persist(pollIsOpen(event) ? '투표를 다시 열었어요.' : '투표를 마감했어요.');
    } else if (action === 'mark-attendance' && event.attendanceEnabled !== false && event.date <= today && !event.finalized && event.roster.includes(member)) {
      // 출석 or not (사용자 결정 2026-12-09: no 결석); a 현장 참석 is the same 출석.
      if (value === 'present') event.attendance[member] = value;
      else delete event.attendance[member];
      if (value !== 'present' && event.recognized[member] !== 'approved') {
        delete event.recognized[member];
        delete event.substituteFor?.[member];
      }
      if (value !== 'present') delete event.shuttles?.[member];
      ui.justChecked = value === 'present' ? `${member}:${action}` : null;
      if (!model.save(state)) showToast('브라우저 저장 공간을 사용할 수 없어요.');
    } else if (action === 'mark-line' && event.date <= today && !event.finalized && event.roster.includes(member)) {
      // 줄서기 (FLOW.md 23, the live mark-line): the 줄서기 창 — 직접 줄서기 or 대타 — and tapping again changes or clears it.
      return openDialog('line', id, control, member);
    } else if (action === 'finalize' && event.date <= today && !event.finalized && !event.cancelled) {
      event.finalized = true;
      event.pollOpen = false;
      persist('출석을 마감했어요. 통계에 반영됩니다.');
    } else if (action === 'reopen-attendance' && event.finalized) {
      event.finalized = false;
      persist('출석 기록을 다시 수정할 수 있어요.');
    } else if (action === 'cancel-public-vote' && pollIsOpen(event) && ui.publicReceipts[id]) {
      // 응답 취소 on the member vote screen, as the live one (worker/public/app.mjs cancel-vote).
      const {member: own} = ui.publicReceipts[id];
      saveResponse(event, own, null);
      releaseGuests(event, own);
      delete event.lunch[own];
      delete ui.publicReceipts[id];
      persist('응답을 취소했어요.');
    } else return;
    renderPage();
    if (action === 'cancel-public-vote') return app.querySelector('[data-form="public-vote"] select[name="member"]')?.focus({preventScroll:true});
    Array.from(app.querySelectorAll('[data-action]')).find(button => button.dataset.action === action
      && button.dataset.id === id && button.dataset.member === member
      && button.getAttribute('aria-label') === controlLabel)?.focus({preventScroll:true})
      // 현장 참석 moved the row up (or 출석 off moved it down): focus that member's first button.
      ?? (action === 'mark-attendance' ? app.querySelector(`#attendance .att-mark[data-member="${CSS.escape(member)}"]`)?.focus({preventScroll:true}) : undefined);
  }

  function fieldError(form, key, message) {
    const field = form.elements.namedItem(key);
    field.setCustomValidity(message);
    field.reportValidity();
  }

  function filterMembers(input) {
    if (input.dataset.filter !== 'member-query') return;
    ui.memberQuery = input.value;
    const view = document.createElement('template');
    // 회원 관리 or the members' 회원 탭 (the same list, share.js renderMember).
    view.innerHTML = currentRoute.page === 'member-people'
      ? window.clubShare.renderMember(currentRoute, state, {...helpers, publicReceipts:ui.publicReceipts, ui})
      : window.clubScreens.renderScreen(currentRoute,state,ui,helpers);
    app.querySelector('.member-rows').replaceWith(view.content.querySelector('.member-rows'));
  }
  document.addEventListener('compositionend', ev => {
    if (ev.target instanceof HTMLInputElement && window.clubMemberLabel.cleanNumberField(ev.target)) {
      ev.target.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }, true);
  document.addEventListener('input', ev => {
    const input = ev.target;
    if (input.form && input.setCustomValidity) input.setCustomValidity('');
    // 숫자 칸 (member-label.mjs cleanNumberField, as the live app.mjs): digits only (전화번호 also "-"), not while 한글 is
    // being composed; compositionend below cleans what it left.
    if (!ev.isComposing && input instanceof HTMLInputElement) window.clubMemberLabel.cleanNumberField(input);
    if (!ev.isComposing) filterMembers(input);
    const target = input.form?.querySelector('[data-stock-total]');
    if (target) {
      const fields = input.form.elements;
      // 합계 = 이전 잔여콕 + 당일 잔여콕 (FLOW.md 23); an earlier form's record keeps 이월 + 추가 − 사용.
      const total = fields.dayShuttles ? Number(fields.openingShuttles.value) + Number(fields.dayShuttles.value)
        : Number(fields.openingShuttles.value) + Number(fields.addedShuttles.value) - Number(fields.usedShuttles.value);
      target.textContent = total < 0 ? '사용 수량을 확인해 주세요' : `${total}개`;
    }
  });
  document.addEventListener('compositionend', ev => filterMembers(ev.target));
  document.addEventListener('change', ev => {
    const input = ev.target;
    // How two fields fit (종료 시간, 선발·후발, 투표 마감) is platform/form-pickers.js 일정 시간 (the live app's too); the
    // other messages of the 일정 창 go when their field changes.
    if (['event','repeat'].includes(input.form?.dataset.form) && ['time','date','capacity'].includes(input.name)) input.setCustomValidity('');
    const filter = {'stats-month':'statsMonth', 'stats-gender':'statsGender'}[input.dataset.filter];
    if (filter) {
      ui[filter] = input.value;
      renderPage();
      const next = app.querySelector(`[data-filter="${input.dataset.filter}"]`);
      requestAnimationFrame(() => {
        if (!next?.isConnected) return;
        (next.nextElementSibling?.querySelector('.picker-trigger') ?? next).focus({preventScroll:true});
      });
    }
  });

  // 전화번호 as the live memberPhone keeps it: digits with dashes (010-1234-5678, 02-123-4567); anything else as typed.
  function phoneOf(text) {
    const digits = text.replace(/[\s.()-]/g, '').replace(/^\+82(?=[1-9])/, '0').replace(/^\+820/, '0');
    if (!/^0\d{8,10}$/.test(digits)) return text;
    const head = digits.startsWith('02') ? 2 : /^050\d/.test(digits) ? 4 : 3;
    return [digits.slice(0, head), digits.slice(head, -4), digits.slice(-4)].join('-');
  }
  document.addEventListener('submit', ev => {
    const form = ev.target;
    const type = form.dataset.form;
    if (!type) return;
    ev.preventDefault();
    const id = form.dataset.id;
    const formData = new FormData(form);
    const value = (key) => String(formData.get(key) ?? '').trim();
    const required = {
      event:['title','date','time','place'], notice:['title','body'],
      member:['name','joined'], repeat:['title','time','place','earlyTime','lateTime','deadlineTime'], guest:['guestName']
    };
    for (const key of required[type] || []) {
      if (!value(key)) return fieldError(form,key,'이 항목을 입력해 주세요.');
    }
    let message;
    let target;
    let stepBack = false;
    let copyAfter = '';
    if (type === 'event') {
      let event = state.events.find(item => item.id === id);
      // 새 일정은 지금 이후로만 (the live addEvent); 일정 수정 keeps a past record editable.
      if (!event && `${value('date')}T${value('time')}` <= model.demoNow) return fieldError(form, 'time', '일정은 지금 이후 시각으로만 만들 수 있어요.');
      const capacity = value('capacity') === '' ? null : Number(value('capacity'));
      if (capacity != null && (!Number.isInteger(capacity) || capacity < 1 || capacity > 10000)) return fieldError(form, 'capacity', '정원을 확인해 주세요.');
      const date = value('date');
      const inactiveSignups = event && capacity != null && date >= today && (!event.capacity || event.date < today)
        ? state.members.filter(member => member.status === 'inactive' && event.votes[member.id] && event.votes[member.id] !== 'no')
        : [];
      if (event && capacity !== (event.capacity ?? null)) {
        const confirmed = inactiveSignups.length
          ? Math.min(event.capacity ?? Infinity, counts({...event, capacity:null}).yes - inactiveSignups.length)
          : counts(event).yes;
        if (event.finalized || (capacity && capacity < confirmed)) {
          return fieldError(form, 'capacity', '확정 인원보다 정원을 줄이거나 정산한 일정의 정원을 바꿀 수 없어요.');
        }
      }
      if (event?.finalized && value('date') > today) return fieldError(form,'date','출석을 확정한 모임은 미래 날짜로 옮길 수 없어요.');
      // 참석 응답이 있는 투표는 끌 수 없다 (the live updateEvent, 적대적 검증 M2).
      if (event?.voteEnabled !== false && !formData.has('voteEnabled') && Object.values(event?.votes ?? {}).some(model.participates)) {
        return fieldError(form, 'voteEnabled', '참석 응답이 있어 투표를 끌 수 없어요. 투표를 그만 받으려면 일정 메뉴의 투표 마감을 쓰세요.');
      }
      // 출석 기록이 있으면 출석 체크를 끌 수 없다 (the live refuseAttendanceOff, FLOW.md 21).
      if (event?.attendanceEnabled !== false && !formData.has('attendanceEnabled')
        && (Object.values(event?.attendance ?? {}).some(Boolean) || Object.values(event?.recognized ?? {}).some(Boolean))) {
        return fieldError(form, 'attendanceEnabled', '출석 기록이 있어 출석 체크를 끌 수 없어요.');
      }
      // 항목 이름 (the live voteOptionsOrThrow, voteNoneOrThrow): "불참" is the 불참 줄's alone, and no two alike.
      if (formData.has('voteEnabled')) {
        const labels = window.clubMemberLabel.voteOptionsFrom(form).map(option => option.label);
        const named = labels.indexOf('불참');
        if (named >= 0) return fieldError(form, `optionLabel-${named}`, '"불참"은 참석으로 세지 않는 불참 줄의 이름이에요. 다른 이름을 써 주세요.');
        const twice = labels.findIndex((label, index) => labels.indexOf(label) !== index);
        if (twice >= 0) return fieldError(form, `optionLabel-${twice}`, '항목 이름이 겹쳐요. 서로 다르게 써 주세요.');
        if (labels.includes(window.clubMemberLabel.voteNoneFrom(form))) return fieldError(form, 'voteNone', '항목 이름이 겹쳐요. 서로 다르게 써 주세요.');
        // 불참 줄 with answers stays (the editor keeps it; the live refuseNone).
        if (event && window.clubMemberLabel.noneLabel(event) && window.clubMemberLabel.voteNoneFrom(form) === null && Object.values(event.votes).includes('no')) {
          return showToast(`"${window.clubMemberLabel.noneLabel(event)}"에 응답이 있어 지울 수 없어요. 이름만 고칠 수 있어요.`);
        }
      }
      if (!event) {
        event = {id:idFor('event'),finalized:false,pinnedAt:null,cancelled:false,roster:state.members.filter(member => member.status === 'active').map(member => member.id),
          votes:{},lunch:{},attendance:{},recognized:{},guests:[],settlement:{}};
        state.events.push(event);
      }
      Object.assign(event, Object.fromEntries(['title','date','time','endTime','place','notes'].map(key => [key,value(key)])));
      // 투표 (FLOW.md 17): with 참석 투표 off the 투표 설정 is not sent: the deadline is the start, 정원·식사 off; the
      // options stay as they were typed (or 참석, with a name left empty), as the live buildEvent and validateEvent.
      const wasOn = Boolean(id) && event.voteEnabled !== false;
      event.voteEnabled = formData.has('voteEnabled');
      event.attendanceEnabled = formData.has('attendanceEnabled');
      const optionsNow = window.clubMemberLabel.voteOptionsFrom(form);
      const noneNow = window.clubMemberLabel.voteNoneFrom(form);
      const usable = optionsNow.every(option => option.label) && noneNow !== '';
      // A new option never takes the key of answers still held (the live voteOptionsOrThrow reserved).
      const held = new Set(Object.values(event.votes));
      const free = window.clubMemberLabel.optionKeys.filter(key => !optionsNow.some(option => option.key === key)).sort((a, b) => held.has(a) - held.has(b));
      if (event.voteEnabled || usable) Object.assign(event, {voteOptions: optionsNow.map(option => ({key: option.key ?? free.shift(), label: option.label, time: option.time})), voteNone: noneNow});
      else event.voteOptions ??= [{key:'o1', label:'참석', time:''}];
      if (event.voteEnabled) Object.assign(event, {deadline:value('deadline'), deadlineTime:value('deadlineTime')});
      else Object.assign(event, {deadline:event.date, deadlineTime:event.time});
      // An option taken out had no answers (the editor keeps answered ones); answers to a key no longer there go.
      for (const [member, slot] of Object.entries(event.votes)) if (slot !== 'no' && !event.voteOptions.some(option => option.key === slot)) saveResponse(event, member, null);
      for (const member of inactiveSignups) {
        saveResponse(event, member.id, null);
        delete event.lunch[member.id];
      }
      event.capacity = event.voteEnabled ? capacity : null;
      event.kind = kindLabels[value('kind')] ? value('kind') : 'regular';
      event.mealVote = event.voteEnabled && formData.has('mealVote');
      // 투표는 공개와 함께 열린다 (the live voteOpenOnSave, FLOW.md 21; 가상 체험의 일정은 늘 공개): a new event, or one whose
      // 참석 투표 was just turned on, opens while its deadline is ahead; otherwise 투표 마감·다시 열기 stay the menu's.
      const open = event.voteEnabled && !event.finalized && !event.cancelled && (wasOn ? Boolean(event.pollOpen) : !deadlinePassed(event));
      if (open || event.pollOpen) event.voteClosed = !open;
      event.pollOpen = open;
      target = 'event/'+event.id+'/poll';
      message = id && !event.cancelled ? '일정을 저장했어요. 일정 메뉴에서 변경 안내를 복사할 수 있어요.' : '모임 일정을 저장했어요.';
    } else if (type === 'notice') {
      const notice = state.notices.find(item => item.id === id) || {id:idFor('notice'),date:today};
      if (!id) state.notices.unshift(notice);
      Object.assign(notice,{title:value('title'),body:value('body'),pinnedAt:notice.pinnedAt ?? null});
      target = 'notices';
      message = '공지를 저장했어요.';
    } else if (type === 'member') {
      const isNew = !id;
      const member = state.members.find(item => item.id === id) || {id:idFor('member'),joined:today};
      if (isNew) state.members.push(member);
      Object.assign(member,{name:value('name'),role:value('role'),status:value('status'),joined:value('joined'),gender:value('gender') || (member.gender ?? ''),grade:value('grade'),affiliation:value('affiliation'),phone:phoneOf(value('phone')),birthday:value('birthday'),birthYear:/^\d{6}$/.test(value('birthday')) ? (Number(value('birthday').slice(0, 2)) + (Number(value('birthday').slice(0, 2)) > 16 ? 1900 : 2000)) : (member.birthYear ?? null),notes:value('notes')});
      if (member.status === 'inactive') {
        for (const event of state.events) {
          if (event.capacity && event.date >= today && !event.finalized && event.votes[member.id] && event.votes[member.id] !== 'no') {
            saveResponse(event, member.id, null);
            delete event.lunch[member.id];
          }
        }
      }
      ui.memberQuery = '';
      ui.memberFilter = {...emptyMemberFilter};
      if (isNew) {
        // Back on the list, focus goes to the saved member's row (the live doSubmit member).
        ui.focusMember = member.id;
        target = 'members';
      } else if (ui.memberEditFrom === member.id && location.hash === `#members/${member.id}/edit`) {
        // 정보 수정 opened from the member's page: the browser steps back to it, so its back button then goes on to
        // 회원 관리 (the live doSubmit member).
        ui.memberEditFrom = null;
        stepBack = true;
      } else target = `members/${member.id}`;
      message = '저장했어요.';
    } else if (type === 'repeat') {
      // 기본 신청 정원 (FLOW.md 19): 정원 설정 off leaves the number out (a disabled field), as the live 모임 규칙.
      const defaultCapacity = value('defaultCapacity') === '' ? null : Number(value('defaultCapacity'));
      if (defaultCapacity != null && (!Number.isInteger(defaultCapacity) || defaultCapacity < 1 || defaultCapacity > 10000)) return fieldError(form, 'defaultCapacity', '정원을 확인해 주세요.');
      Object.assign(state.repeat,{enabled:formData.has('enabled'),weekday:Number(value('weekday')),title:value('title'),time:value('time'),endTime:value('endTime'),
        earlyTime:value('earlyTime'),lateTime:value('lateTime'),deadlineTime:value('deadlineTime'),place:value('place'),deadlineDays:Number(value('deadlineDays'))});
      state.defaultCapacity = defaultCapacity;
      message = '반복 일정 설정을 저장했어요.';
    } else if (type === 'guest' || type === 'settlement') {
      const event = state.events.find(item => item.id === id);
      if (!event || event.finalized || (type === 'settlement' && event.date > today)) return showToast('현재는 이 기록을 수정할 수 없어요.');
      if (type === 'guest') {
        // 게스트 등록·수정 (screens.js guestDialog): 도착 only from the day of the event, as the live guest record.
        // 게스트 비용 (FLOW.md 23): 미납·계좌이체·콕 3개, kept in 비용 확인·이체액·받은 콕 as the live guest record; an
        // unchanged choice keeps what was recorded.
        const saved = event.guests.find(item => item.id === value('guest'));
        const guest = saved ?? {id:idFor('guest')};
        const pay = window.clubMemberLabel.guestPayChoices.some(([choice]) => choice === value('pay')) ? value('pay') : 'unpaid';
        const gender = ['male', 'female'].includes(value('gender')) ? value('gender') : '';
        Object.assign(guest, {name:value('guestName'), level:value('level'), gender, arrived:event.date <= today && formData.has('arrived'),
          ...(saved && window.clubMemberLabel.guestPayOf(saved) === pay ? {} : window.clubMemberLabel.guestPayFields(pay, state.guestFee))});
        // A member's 신청 (게스트 신청) stays one until the organisers confirm it or it arrives.
        if (guest.status === 'pending' && (formData.has('confirm') || guest.arrived)) guest.status = 'confirmed';
        if (!saved) event.guests.push(guest);
        message = saved ? '게스트를 저장했어요.' : '게스트를 추가했어요.';
      } else {
        // 이전 잔여콕 + 당일 잔여콕 (FLOW.md 23); an earlier form's record is saved in its own fields.
        const modern = formData.has('openingShuttles') && formData.has('addedShuttles');
        const fields = formData.has('dayShuttles') ? ['openingShuttles','dayShuttles','courtDonation']
          : modern ? ['openingShuttles','addedShuttles','usedShuttles','courtDonation']
          : ['priorSingles','priorTubes','remainingSingles','courtDonation'];
        for (const key of fields) {
          const number = Number(value(key));
          if (!Number.isSafeInteger(number) || number < 0 || number > 10000000) return fieldError(form,key,'0에서 1천만 사이의 숫자를 입력해 주세요.');
        }
        if (formData.has('dayShuttles') && Number(value('openingShuttles')) + Number(value('dayShuttles')) > 10000000) return fieldError(form,'dayShuttles','합계 콕 수량을 확인해 주세요.');
        if (modern) {
          const total = Number(value('openingShuttles')) + Number(value('addedShuttles')) - Number(value('usedShuttles'));
          if (total < 0 || total > 10000000) return fieldError(form,'usedShuttles','최종 콕 수량을 확인해 주세요.');
        }
        event.settlement = Object.fromEntries(fields.map(key => [key,Number(value(key))]));
        message = '정산 기록을 저장했어요.';
        // 저장하고 글 복사 (사용자 결정 2026-12-09): saved above, copied below while the press still counts as the user's.
        copyAfter = settlementText(event);
      }
    } else if (type === 'line') {
      // 줄서기 창 (the live line submit): 직접 줄서기 or 대타 (and whom for); either checks the member in.
      const event = state.events.find(item => item.id === form.closest('[data-event]')?.dataset.event);
      if (!event || event.date > today || event.finalized || !event.roster.includes(id)) return showToast('지금은 출석을 고칠 수 없어요.');
      const choice = window.clubMemberLabel.lineChoice(form);
      if (choice.problem) {
        const error = form.querySelector('[data-line-error]');
        error.textContent = choice.problem;
        error.hidden = false;
        return;
      }
      if (choice.recognition === 'substitute' && (choice.substituteFor === id || !state.members.some(item => item.id === choice.substituteFor))) return showToast('대타 대상을 다시 골라 주세요.');
      event.attendance[id] = 'present';
      event.recognized[id] = choice.recognition;
      event.substituteFor ??= {};
      if (choice.recognition === 'substitute') event.substituteFor[id] = choice.substituteFor;
      else delete event.substituteFor[id];
      message = `${state.members.find(item => item.id === id)?.name ?? ''} ${choice.recognition === 'direct' ? '줄서기를' : '대타를'} 기록했어요.`;
    } else if (type === 'attendance') {
      // 출석 상세 (screens.js attendanceDialog): 직접·대타 인정 stays only with 출석, as the row tap keeps it.
      const event = state.events.find(item => item.id === id);
      const member = value('member');
      if (!event || event.date > today || event.finalized || !event.roster.includes(member)) return showToast('지금은 출석을 고칠 수 없어요.');
      // 줄서기 인정 only (사용자 결정 2026-12-09): 직접·대타 check the member in; 별도 승인 needs no 출석.
      const recognition = value('recognition');
      if (['direct','substitute'].includes(recognition)) event.attendance[member] = 'present';
      if (recognition) event.recognized[member] = recognition;
      else delete event.recognized[member];
      message = '출석 기록을 저장했어요.';
    } else if (type === 'vote-guest') {
      // 게스트 신청 (the live memberGuest): the visitor's own answer is 참석 and the vote is open; two at a time.
      const event = state.events.find(item => item.id === id);
      const own = ui.publicReceipts[id];
      if (!event || !pollIsOpen(event) || !own) return showToast('투표가 마감됐거나 일정이 바뀌어서 게스트를 바꿀 수 없어요.');
      if (!event.votes[own.member] || event.votes[own.member] === 'no') return showToast('참석으로 투표한 뒤에 게스트를 추가할 수 있어요.');
      const name = value('name');
      if (!name || name.length > 20) return fieldError(form, 'name', '게스트 이름을 1~20자로 입력해 주세요.');
      if (!['', 'S', 'A', 'B', 'C', 'D', 'E', 'F'].includes(value('level'))) return fieldError(form, 'level', '급수를 확인해 주세요.');
      const mine = event.guests.filter(guest => guest.invitedMember === own.member && guest.status !== 'cancelled');
      if (mine.length >= window.clubMemberLabel.guestLimit) return showToast(`게스트는 한 사람당 ${window.clubMemberLabel.guestLimit}명까지 추가할 수 있어요.`);
      event.guests.push({id:idFor('guest'), name, level:value('level'), invitedMember:own.member, status:'pending', arrived:false, paid:false});
      persist(`${name} 님을 게스트로 신청했어요.`);
      renderPage();
      (app.querySelector('.vote-guest-open') ?? app.querySelector('.vote-guest-remove'))?.focus({preventScroll:true});
      return;
    } else if (type === 'vote' || type === 'public-vote') {
      const event = state.events.find(item => item.id === id);
      const member = value('member');
      const vote = value('vote');
      if (!event || event.finalized || (type === 'public-vote' && !pollIsOpen(event))) return showToast('이 모임의 투표가 마감됐어요.');
      if (type === 'public-vote' && !ui.publicReceipts[id] && value('demoPin') !== '190019') {
        return fieldError(form,'demoPin','화면에 보이는 체험 번호 190019를 입력해 주세요.');
      }
      if (!event.roster.includes(member) || !window.clubMemberLabel.voteSlots(event).includes(vote) || event.voteEnabled === false
          || (type === 'public-vote' && ui.publicReceipts[id] && ui.publicReceipts[id].member !== member)) {
        return showToast('회원과 응답을 선택해 주세요.');
      }
      const lunch = formData.has('lunch');
      saveResponse(event, member, vote);
      if (vote === 'no') releaseGuests(event, member);
      // 식사 옵션 (the live memberVote): an event that does not ask keeps it off.
      event.lunch[member] = lunch && Boolean(event.mealVote);
      if (type === 'public-vote') ui.publicReceipts[id] = {member,vote,lunch:event.lunch[member]};
      // Answered on the 홈's first card: the card stays with its result until the page changes (the live homeVote).
      if (type === 'public-vote' && ['member', 'home'].includes(currentRoute.page)) ui.homeCard = id;
      const waiting = waitingPosition(event, member);
      message = waiting ? `대기 ${waiting}번으로 신청했어요.` : vote === 'no' ? '불참을 기록했어요.' : `${window.clubMemberLabel.optionName(event, vote)}(으)로 응답했어요.`;
    } else return;
    if (modal.open) modal.close();
    persist(message);
    if (copyAfter) copy(copyAfter).then(result => notifyCopy(result, '정산 기록을 저장하고 글을 복사했어요.'));
    renderPage();
    if (stepBack) history.back();
    else if (target) routeTo(target);
  });

  // 줄서기 창: 대타 shows the member list, the search narrows it (member-label.mjs lineFormInput, as the live dialog).
  modal.addEventListener('input', ev => window.clubMemberLabel.lineFormInput(ev));
  modal.addEventListener('change', ev => window.clubMemberLabel.lineFormInput(ev));
  modal.addEventListener('click', ev => {
    if (ev.target !== modal) return;
    const bounds = modal.getBoundingClientRect();
    if (ev.clientX < bounds.left || ev.clientX > bounds.right || ev.clientY < bounds.top || ev.clientY > bounds.bottom) modal.close();
  });
  // Focus goes back to what opened the dialog; when a save from a 더보기 menu redrew the page, to the same 더보기.
  modal.addEventListener('close', () => {
    modal.classList.remove('calendar-dialog');
    // A save redraws the page: the opener's twin (same action and id, like the 연필 of the row just saved) takes the focus,
    // as the live matchingControl does.
    // data-kind names which row of the event it was (a guest, a member), so the twin is that row and not the first one.
    const {action, id, kind, member} = dialogTrigger?.dataset ?? {};
    const twin = !dialogTrigger?.isConnected && action && id
      ? app.querySelector(`[data-action="${CSS.escape(action)}"][data-id="${CSS.escape(id)}"]${kind ? `[data-kind="${CSS.escape(kind)}"]` : ':not([data-kind])'}${member ? `[data-member="${CSS.escape(member)}"]` : ''}`) : null;
    // A roster button gone after a save (미응답 down to 0): the first roster button left on the line.
    const fallback = !twin && action === 'open-roster' ? app.querySelector('.vote-roster button') : null;
    (dialogTrigger?.isConnected ? dialogTrigger : twin ?? fallback)?.focus({preventScroll:true});
  });
  // A member row's menu on a right click, the menu key, or a long press (500ms, kept still); the tap that ends a long
  // press does not also open the page (the live app.mjs openMemberMenu).
  let rowPress = null;
  let pressedRow = null;
  const openMemberMenu = row => { if (!modal.open) openDialog('actions', row.dataset.id, row, 'member'); };
  app.addEventListener('contextmenu', ev => {
    const row = ev.target.closest('.member-row');
    if (!row) return;
    ev.preventDefault();
    openMemberMenu(row);
  });
  app.addEventListener('pointerdown', ev => {
    const row = ev.target.closest('.member-row');
    if (!row || ev.pointerType === 'mouse') return;
    pressedRow = null;
    rowPress = {start:[ev.clientX, ev.clientY], timer:setTimeout(() => {
      pressedRow = row;
      setTimeout(() => { if (pressedRow === row) pressedRow = null; }, 700);
      openMemberMenu(row);
    }, 500)};
  });
  app.addEventListener('pointermove', ev => {
    if (rowPress && Math.hypot(ev.clientX - rowPress.start[0], ev.clientY - rowPress.start[1]) > 10) clearTimeout(rowPress.timer);
  });
  for (const type of ['pointerup', 'pointercancel']) app.addEventListener(type, () => rowPress && clearTimeout(rowPress.timer));
  app.addEventListener('click', ev => {
    if (!pressedRow || !pressedRow.contains(ev.target)) return;
    pressedRow = null;
    ev.preventDefault();
    ev.stopImmediatePropagation();
  }, true);
  window.addEventListener('hashchange', () => {
    if (location.hash === '#main-content') return;
    if (modal.open) modal.close();
    const before = currentRoute;
    const beforeMenu = menuPage();
    currentRoute = routeFromHash();
    ui.homeCard = null;
    if (beforeMenu !== menuPage()) Object.assign(ui, {calendarMonth:null, calendarDate:''});
    if (mobileNav.open) closeMobileMenu(false);
    renderPage({focus:true, arrive:arriveSide(before, currentRoute)});
    window.scrollTo(0,0);
    if (ui.focusMember) {
      app.querySelector(`[data-action="open-member"][data-id="${CSS.escape(ui.focusMember)}"]`)?.focus({preventScroll:true});
      ui.focusMember = null;
    }
    // 운영 홈 타일 (the live event-box): the 일정 tab at that state's box.
    if (ui.openBox) {
      const box = app.querySelector(`#box-${CSS.escape(ui.openBox)}`);
      ui.openBox = null;
      if (box) {
        box.focus({preventScroll:true});
        box.scrollIntoView({block:'start'});
      }
    }
    if (ui.openRoster) {
      const opener = app.querySelector(`.vote-roster [data-action="open-roster"][data-kind="${CSS.escape(ui.openRoster)}"]`);
      ui.openRoster = null;
      if (opener) openDialog('roster', opener.dataset.id, opener, opener.dataset.kind);
    }
  });
  window.addEventListener('storage', ev => {
    if (ev.key !== model.storageKey) return;
    Object.assign(state,model.load());
    if (!modal.open) renderPage();
  });
  currentRoute = routeFromHash();
  renderPage({arrive:'enter'});
})();
