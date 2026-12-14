import './form-pickers.js';
import {
  accountActions, adminHome, adminMenu, adminShell, appSections, attendanceForm, attendanceListed, attendanceRow, attendanceCount, attendanceSummary, brand, button,
  calendarScreen, countEvent, deadlinePassed, esc, eventDefaults, eventForm, eventMenu, eventScreen, noticeMenu,
  icon, loader, loadingPage, menuIcon, messagePage,
  confirmBody, guestForm, guestsPanel, homeScreen, loginForm, loginTitle, memberEventsScreen, memberFilterMenu, memberNoticesScreen, memberRowMenu, memberDetailScreen, memberScreen, emptyMemberFilter, resetBirthdayForm, memberRecordScreen, membersScreen, peopleScreen, personScreen,
  memberVoteScreen, noticeForm, noticeScreen, noticesScreen, operating, overrideForm, pinForm, progressScreen, reportText,
  rosterList, rosterTitle, rulesScreen, sharePreview, today, voteRoster, voteShareAction, voteSummary, lineForm,
} from './views.mjs';
import { shuttlecockMark, spinShuttlecocks } from './shuttlecock.mjs';
import { loadingKind } from './skeleton.mjs';
import { flowOrder, koreanNow, memberOrder } from './flow.mjs';
import { calendarTarget } from './calendar.mjs';
import { cleanNumberField, refreshDeadlines, voteStatusBody, voteOptionsFrom, voteNoneFrom, lineChoice, lineFormInput, guestPayFields, guestPayOf } from './member-label.mjs';

const main = document.querySelector('#main');
const account = document.querySelector('#account');
const clubLink = document.querySelector('#club-home');
const brandLink = document.querySelector('.site-header .brand');
const dialog = document.querySelector('#dialog');
const message = document.querySelector('#message');
// Matches the width where styles.css shows the sidebar instead of the menu button.
const desktopNavigation = window.matchMedia('(min-width: 701px)');

// The skeleton of the screen being loaded (skeleton.mjs loadingKind): the one shell, shaped for the address and the role.
// organiser: whether the screen will be an organiser's; before the session says, the role this phone had last time.
function showLoading(organiser) {
  main.innerHTML = loadingPage(loadingKind(location.hash, organiser), organiser, undefined, club);
  spinShuttlecocks(main);
}

// The role this phone last opened the club with (a member's when unknown: most come from a 카톡 link), so the first
// skeleton already has the right shape. Only 'operating' or 'member' is kept, nothing about the person.
const viewKey = () => `cock-view:${club.home}`;
function lastOperating() {
  try {
    return localStorage.getItem(viewKey()) === 'operating';
  } catch {
    return false;
  }
}
// Keeps the role on screen for the next visit; true when it differs from the one kept.
function rememberView() {
  const now = operating(state.user);
  if (now === lastOperating()) return false;
  try {
    localStorage.setItem(viewKey(), now ? 'operating' : 'member');
  } catch {
    // Without storage every visit starts from a member's skeleton.
  }
  return true;
}

const meta = name => document.querySelector(`meta[name="${name}"]`)?.content.trim() ?? '';
const clubBase = meta('club-base');
const club = {
  home: `${clubBase}/`,
  name: meta('club-name'),
  subtitle: meta('club-subtitle'),
  defaultPlace: meta('club-default-place'),
};
const scopedPath = /^\/clubs\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(clubBase)
  && location.pathname.startsWith(club.home)
  ? location.pathname.slice(clubBase.length)
  : '';
// One club page for everyone (ROLES.md 2단계). 카톡 links (/vote/<id>, /notice/<id>) keep their address for the chat
// preview (worker/index.mjs shareTags); the page then opens that event or notice in the shell.
const sharedPath = scopedPath.match(/^\/(vote|notice)\/([^/]+)\/?$/);
const clubPage = Boolean(sharedPath) || scopedPath === '/';
const date = today();
const state = {
  user: null,
  section: 'home',
  selectedEvent: null,
  upcoming: null,
  selectedMember: null,
  selectedPerson: null,
  roster: null,
  person: null,
  memberDetail: null,
  // #members/:id/edit: the member's 정보 수정 form, past their page (memberDetailScreen).
  memberEdit: false,
  selectedNotice: null,
  eventTab: null,
  calendarMonth: null,
  calendarDate: '',
  memberCalendar: null,
  // 당일 출석 미확인만 보기 (views.mjs attendancePanel): kept through a redraw of the screen.
  onlyUnmarked: false,
  // 일정 화면의 내 응답 (views.mjs eventScreen): unfolded by the organiser or by 지금 하기 on the 운영 홈; a save redraws it open.
  myVoteOpen: false,
  admin: null,
  last: null,
  listing: { events: [], notices: [] },
  detail: null,
  event: null,
  notice: null,
  vote: null,
  // 게스트 신청 (FLOW.md 14): the guests this member asked for on the event in view, and the club's 게스트 비용.
  ownGuests: { guests: [], guestFee: null },
  eligible: false,
  period: { year: Number(date.slice(0, 4)), half: Number(date.slice(5, 7)) < 7 ? 1 : 2 },
  progress: [],
  progressGender: 'all',
  memberFilter: { ...emptyMemberFilter },
};
let busy = false;
let messageTimer;
let eventSnapshot = null;
let navigationVersion = 0;
let renderedAccount = null;
let dialogOpener = null;
let startedOnBackdrop = false;
let dialogScrollTop = null;
let responsiveFocus = null;
let loginPending = false;
const signIn = { name: null, numberStep: false };

const clubTitle = `${club.name} · 콕콕콕!`;
const savedNameKey = `cockcockcock:member-name:${clubBase}`;
const savedNameLifetime = 30 * 24 * 60 * 60 * 1000;

function rememberedName() {
  try {
    const saved = JSON.parse(localStorage.getItem(savedNameKey));
    if (typeof saved?.name === 'string' && saved.name.length <= 60 && saved.expiresAt > Date.now()) return saved.name;
    localStorage.removeItem(savedNameKey);
  } catch {
    // Signing in still works if browser storage is unavailable.
  }
  return '';
}

function rememberName(name) {
  try {
    localStorage.setItem(savedNameKey, JSON.stringify({ name, expiresAt: Date.now() + savedNameLifetime }));
  } catch {
    // Signing in still works if browser storage is unavailable.
  }
}

class RequestError extends Error {
  constructor(text, status) {
    super(text);
    this.status = status;
  }
}

async function request(url, method = 'GET', body = undefined) {
  const version = navigationVersion;
  let response;
  try {
    response = await fetch(`${clubBase}${url}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    });
  } catch {
    if (version !== navigationVersion) throw new DOMException('페이지가 이동했습니다.', 'AbortError');
    throw new RequestError('서버에 연결하지 못했어요. 네트워크를 확인한 뒤 다시 시도해 주세요.', 0);
  }
  const result = await response.json().catch(() => null);
  if (version !== navigationVersion) throw new DOMException('페이지가 이동했습니다.', 'AbortError');
  if (!response.ok) throw new RequestError(result?.error || '저장한 내용을 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.', response.status);
  if (!result) throw new RequestError('서버의 응답을 확인하지 못했어요.', response.status);
  return result;
}

const id = value => encodeURIComponent(value);
const adminEventPath = (eventId = state.selectedEvent) => `/api/admin/events/${id(eventId)}`;
// The vote on the screen: the event page's, or the 홈's first card (state.homeVote).
const votePath = () => `/api/votes/${id(state.section === 'home' && state.homeVote ? state.homeVote.event.id : state.selectedEvent)}`;

// Addresses use the demo's hash format (app.js): #home, #event, #event/:id[/:tab], #notices, #notices/:id, #record and,
// with the 운영 메뉴, #members, #progress and #rules (live only). A section the person cannot open shows #home.
// A refresh, the back button or the home-screen app reopened on an address shows the same section, event and tab.
const sessionTabNames = ['poll', 'attendance', 'settlement'];
let lostEvent = false;
let lostMember = false;

function readHash() {
  const [section, itemId = '', tab = ''] = location.hash.slice(1).split('/').map(part => {
    try {
      return decodeURIComponent(part);
    } catch {
      return '';
    }
  });
  // 내 기록's old address (#record) is my own row of the members' 회원 탭 now (views.mjs memberSections).
  if (section === 'record' && appSections(state.user).some(([name]) => name === 'people')) return { section: 'people', itemId: state.user?.id ?? 'me', tab: null };
  // #vote/<id> (a 카톡 vote link): an organiser gets the members' vote screen too, with a way to the 운영 화면
  // (사용자 결정 2026-11-29: the KakaoTalk-like vote is what the link shows); for anyone else it is the 일정 화면 itself.
  if (section === 'vote') return { section: itemId && operating(state.user) ? 'vote' : 'event', itemId: itemId || null, tab: null };
  if (!appSections(state.user).some(([name]) => name === section)) return { section: 'home', itemId: null, tab: null };
  const item = (section === 'event' || section === 'notices' || section === 'members' || section === 'people') && itemId ? itemId : null;
  if (section === 'members') return { section, itemId: item, tab: item && item !== 'new' && tab === 'edit' ? 'edit' : null };
  return { section, itemId: item, tab: section === 'event' && item && operating(state.user) && sessionTabNames.includes(tab) ? tab : null };
}

function applyHash() {
  const { section, itemId, tab } = readHash();
  state.section = section;
  state.eventTab = section === 'event' ? tab : null;
  state.memberEdit = section === 'members' && tab === 'edit';
  // #event is the 일정 list, #event/:id one event (FLOW.md 5); #notices/:id one notice; #vote/:id the members' vote.
  if (section === 'event' || section === 'vote') state.selectedEvent = itemId;
  if (section === 'notices') state.selectedNotice = itemId;
  // #members/:id one member's page, #members/new the 회원 추가 page (사용자 결정 2026-11-29: a page, not a dialog).
  if (section === 'members') state.selectedMember = itemId;
  // #people the members' 회원 탭, #people/:id one person's 출석 현황.
  if (section === 'people') state.selectedPerson = itemId;
}

function writeHash({ replace = false } = {}) {
  const hash = state.section === 'vote' && state.selectedEvent ? `#vote/${id(state.selectedEvent)}`
    : state.section === 'event' && state.selectedEvent ? `#event/${id(state.selectedEvent)}${state.eventTab ? `/${state.eventTab}` : ''}`
    : state.section === 'notices' && state.selectedNotice ? `#notices/${id(state.selectedNotice)}`
    : state.section === 'members' && state.selectedMember ? `#members/${id(state.selectedMember)}${state.memberEdit ? '/edit' : ''}`
    : state.section === 'people' && state.selectedPerson ? `#people/${id(state.selectedPerson)}` : `#${state.section}`;
  // The entry of a member's 정보 수정 form remembers whose it is: 저장 steps back to the page it was opened from.
  if (location.hash !== hash) history[replace ? 'replaceState' : 'pushState']({ memberEdit: state.memberEdit ? state.selectedMember : null }, '', hash);
}

function noteLostEvent() {
  if (lostMember) {
    lostMember = false;
    showMessage(state.section === 'people' ? '주소의 회원을 찾지 못해 회원 목록을 열었어요.' : '주소의 회원을 찾지 못해 회원 관리를 열었어요.');
  }
  if (!lostEvent) return;
  lostEvent = false;
  showMessage('주소의 일정을 찾지 못해 일정 목록을 열었어요.');
}

function hideMessage() {
  clearTimeout(messageTimer);
  message.textContent = '';
  message.hidden = true;
}

function showMessage(text, error = false, { visuallyHidden = false } = {}) {
  clearTimeout(messageTimer);
  message.textContent = text;
  message.classList.toggle('error', error);
  message.classList.toggle('visually-hidden', visuallyHidden);
  message.hidden = false;
  messageTimer = setTimeout(() => { message.hidden = true; }, 5000);
}

// The site header shows only where the shell does not (such as a page that failed to load); the shell
// carries its own menu and account.
function renderAccount() {
  document.title = operating(state.user) ? `${club.name} 운영진 · 콕콕콕!` : clubTitle;
  const key = state.user?.id ?? '';
  if (renderedAccount === key) return;
  renderedAccount = key;
  clubLink.hidden = !state.user;
  account.innerHTML = state.user ? button('로그아웃', 'logout', { css: 'text small' })
    : button('로그인', 'sign-in', { css: 'text small' });
}

function failedPage(error) {
  renderAccount();
  main.classList.add('narrow');
  main.innerHTML = messagePage(error.status === 404 ? '페이지를 찾을 수 없어요' : '모임을 불러오지 못했어요',
    error.status === 404 ? '공지나 투표 링크를 운영진에게 확인해 주세요.' : esc(error.message),
    `${button('다시 불러오기', 'reload', { css: 'secondary' })}<a class="btn btn-secondary" href="${esc(club.home)}">모임 홈으로</a>`);
}

async function loadEvent() {
  state.detail = state.selectedEvent ? await request(adminEventPath()) : null;
}

async function loadProgress(period = state.period) {
  const { year, half } = period;
  const response = await request(`/api/admin/progress?year=${year}&half=${half}`);
  state.period = period;
  state.progress = response.members;
  state.progressRules = response.rules;
}

// The own answer to one event (the members' vote, the organisers' 내 응답): 403/404 when not on its roster.
async function loadOwnVote(eventId) {
  state.vote = null;
  state.eligible = false;
  state.ownGuests = { guests: [], guestFee: null };
  if (!state.user) return;
  try {
    const own = await request(`/api/votes/${id(eventId)}`);
    state.ownGuests = { guests: own.guests ?? [], guestFee: own.guestFee ?? null };
    state.vote = ownAnswer(own.vote);
    state.eligible = true;
  } catch (error) {
    if (error.status !== 403 && error.status !== 404) throw error;
  }
}

// The 홈's first card is that event's vote, answered in place (views.mjs homeScreen). If it cannot load, the card is
// the summary with a way to the vote, and the rest of the home still shows.
async function loadHomeVote() {
  state.homeVote = null;
  const [next] = memberOrder(state.listing.events, koreanNow());
  if (!next) return;
  try {
    const { event } = await request(`/api/public/vote/${id(next.id)}`);
    await loadOwnVote(next.id);
    state.homeVote = { event, vote: state.vote, eligible: state.eligible };
  } catch (error) {
    if (error.name === 'AbortError') throw error;
  }
}

async function load() {
  // Without the 운영 메뉴 (before sign-in, members, an organiser yet to set their number): what /api/public opens
  // (worker/api.mjs fetchPublic), more once signed in.
  if (!operating(state.user)) {
    if (state.section === 'event' && state.selectedEvent) {
      ({ event: state.event } = await request(`/api/public/vote/${id(state.selectedEvent)}`));
      await loadOwnVote(state.selectedEvent);
    } else if (state.section === 'event') {
      state.listing = await request('/api/public');
    } else if (state.section === 'notices' && state.selectedNotice) {
      ({ notice: state.notice } = await request(`/api/public/notice/${id(state.selectedNotice)}`));
    } else if (state.section === 'people') {
      await loadPeople();
    } else {
      state.listing = await request('/api/public');
      await loadHomeVote();
    }
    return;
  }
  // A 카톡 notice link opens the notice as members read it, a 카톡 vote link the vote; 내 기록 is the organiser's own member listing.
  if (state.section === 'vote') {
    ({ event: state.event } = await request(`/api/public/vote/${id(state.selectedEvent)}`));
    await loadOwnVote(state.selectedEvent);
    return;
  }
  if (state.section === 'notices' && state.selectedNotice) {
    ({ notice: state.notice } = await request(`/api/public/notice/${id(state.selectedNotice)}`));
    return;
  }
  if (state.section === 'record') {
    state.listing = await request('/api/public');
    return;
  }
  // The 홈's 응답할 투표 reads the same listing (ROLES.md 결정 5).
  const [admin, listing] = await Promise.all([request('/api/admin'), state.section === 'home' ? request('/api/public') : null]);
  state.admin = admin;
  if (listing) state.listing = listing;
  const events = state.admin.events.sort((a, b) => b.date.localeCompare(a.date));
  // A session the address names but the club no longer has: the 일정 list opens instead, with a line saying so.
  if (state.selectedEvent && !events.some(event => event.id === state.selectedEvent)) {
    if (state.section === 'event') {
      lostEvent = true;
      state.eventTab = null;
    }
    state.selectedEvent = null;
  }
  if (state.section === 'home') {
    // The big card is the same vote card as the members' home (사용자 요청 2026-11-29): organisers vote as members.
    // With no event members can see (only 공개 전 or 마무리 중 ones), it is the 지금 할 일 card of the first of those.
    await loadHomeVote();
    const now = koreanNow();
    const [first] = memberOrder(state.listing.events, now).length ? [] : flowOrder(events, now);
    state.upcoming = first ? await request(adminEventPath(first.id)) : null;
    // 지난 회차 is the latest event whose 마무리 is confirmed; unfinished ones are among the 진행 중인 일정.
    // A side panel: if it cannot load, the rest of the home still shows (only that panel says so).
    const latest = events.find(event => event.settled);
    state.last = latest ? await request(adminEventPath(latest.id)).catch(error => {
      if (error.status === 401 || error.name === 'AbortError') throw error;
      return { failed: true };
    }) : null;
  }
  if (state.section === 'event') {
    await loadEvent();
    if (state.selectedEvent) await loadOwnVote(state.selectedEvent);
  }
  if (state.section === 'progress') await loadProgress();
  if (state.section === 'members') await loadMember();
}

// The members' 회원 탭 (worker/api.mjs roster): the list, or one person's 출석 현황. Nothing before sign-in (the tab
// shows its locked view); a person the club no longer lists opens the list with a line saying so.
async function loadPeople() {
  if (!state.user) {
    Object.assign(state, { roster: null, person: null });
    return;
  }
  // #people/me (내 기록's old address opened before sign-in) is my own page once signed in.
  if (state.selectedPerson === 'me') state.selectedPerson = state.user.id;
  // What was shown stays until the new answer arrives: a failed request leaves the list as it was (goTo restores the
  // address), and its chips keep working.
  if (!state.selectedPerson) {
    state.roster = await request('/api/roster');
    return;
  }
  try {
    state.person = await request(`/api/roster/${id(state.selectedPerson)}`);
  } catch (error) {
    if (error.status !== 404) throw error;
    state.selectedPerson = null;
    lostMember = true;
    state.roster = await request('/api/roster');
  }
}

// One member's page: a member the address names but the club no longer has opens the 회원 명단 instead.
async function loadMember() {
  state.memberDetail = null;
  if (!state.selectedMember || state.selectedMember === 'new') return;
  try {
    ({ member: state.memberDetail } = await request(`/api/admin/members/${id(state.selectedMember)}`));
  } catch (error) {
    if (error.status !== 404) throw error;
    state.selectedMember = null;
    lostMember = true;
  }
}

// The screen inside the shell for the section on the address and the person's permission (ROLES.md 권한 표).
function sectionScreen(voteSaved) {
  const { section, user } = state;
  if (section === 'notices' && state.selectedNotice) return noticeScreen(state.notice);
  if (section === 'record') return memberRecordScreen(state.listing, user);
  if (section === 'people') return user && state.selectedPerson && state.person ? personScreen(state.person, user) : peopleScreen(user ? state.roster : null, user, state.memberFilter);
  if (!operating(user)) {
    if (section === 'event') {
      return state.selectedEvent ? memberVoteScreen(state.event, state.vote, state.eligible, voteSaved, Boolean(user))
        : memberEventsScreen(state.listing, user);
    }
    return section === 'notices' ? memberNoticesScreen(state.listing) : homeScreen(state.listing, club, user, state.homeVote && { ...state.homeVote, voteSaved });
  }
  if (section === 'vote') return memberVoteScreen(state.event, state.vote, state.eligible, voteSaved, true, { staff: true });
  if (section === 'home') return adminHome(state.admin, state.homeVote && { ...state.homeVote, voteSaved }, state.last, state.listing, state.upcoming);
  if (section === 'members' && state.selectedMember) {
    const organizer = state.admin.organizers.find(person => person.id === state.selectedMember);
    return state.memberDetail && !state.memberEdit ? memberDetailScreen(state.memberDetail, organizer, state.user.id)
      : memberScreen(state.memberDetail, organizer, state.user.id);
  }
  if (section === 'members') return membersScreen(state.admin.members, state.admin.organizers, state.user.id, state.memberFilter);
  if (section === 'notices') return noticesScreen(state.admin.notices);
  if (section === 'progress') return progressScreen(state.period.year, state.period.half, state.progress, state.progressRules ?? state.admin.rules, state.progressGender);
  if (section === 'rules') return rulesScreen(state.admin.rules, state.admin.guestFee, state.admin.defaultCapacity);
  return eventScreen(state.admin.events, state.detail, {
    tab: state.eventTab, own: { vote: state.vote, eligible: state.eligible, saved: voteSaved },
    onlyUnmarked: state.onlyUnmarked, myVoteOpen: state.myVoteOpen,
    othersOpen: Boolean(main.querySelector('#attendance .att-others[open]')),
  });
}

// arrive (DESIGN.md 6 섹션 도착): 'next' or 'back' slides the new section in from that side, 'enter' rises the first one.
function render({ voteSaved = false, motion = '', arrive = '' } = {}) {
  rememberView();
  main.dataset.motion = motion;
  const lastTab = main.querySelector('.tab-bar')?.dataset.current;
  const search = main.querySelector('input[data-filter]');
  renderAccount();
  main.classList.remove('narrow');
  const back = main.querySelector('.topbar-sub > .member-back');
  main.innerHTML = adminShell(state.section, sectionScreen(voteSaved), club, state.user, Boolean(state.selectedEvent));
  leaveBack(back);
  if (arrive) main.querySelector('.admin-content').dataset.arrive = arrive;
  const bar = main.querySelector('.tab-bar');
  if (bar?.dataset.current && lastTab && lastTab !== bar.dataset.current) {
    bar.style.setProperty('--tab-from', lastTab);
    bar.dataset.slide = '';
  }
  for (const memberId of checking) {
    const pendingButton = checkButton(memberId);
    if (pendingButton) {
      pendingButton.disabled = true;
      pendingButton.setAttribute('data-pending', '');
    }
  }
  const newSearch = main.querySelector('input[data-filter]');
  const sameFilter = newSearch && search?.dataset.filter === newSearch.dataset.filter;
  if (sameFilter) newSearch.value = search.value;
  if (sameFilter || newSearch?.dataset.filter === 'progress') applyFilter(newSearch);
}

// 뒤로 leaving (환씨 실기기 점검 2026-12-09): 일정 상세 → 목록 redraws the header line, so the old 뒤로 comes back for
// one fade as the content arrives (--dur-arrive, live.css .is-leaving), unclickable and unread. With reduced motion, or
// when the new screen has its own 뒤로, it is simply gone.
function leaveBack(back) {
  const line = main.querySelector('.topbar-sub');
  if (!back || !line || line.querySelector(':scope > .member-back') || reducedMotion.matches) return;
  back.classList.add('is-leaving');
  back.setAttribute('aria-hidden', 'true');
  back.inert = true;
  line.prepend(back);
  const gone = () => back.remove();
  back.addEventListener('animationend', gone, { once: true });
  setTimeout(gone, 600);
}

function clearProtectedView() {
  navigationVersion++;
  busy = false;
  Object.assign(state, {
    user: null, section: 'home', upcoming: null, selectedEvent: null, selectedMember: null, memberDetail: null, memberEdit: false, selectedPerson: null, roster: null, person: null, selectedNotice: null, eventTab: null, admin: null, last: null, listing: { events: [], notices: [] },
    detail: null, event: null, notice: null, vote: null, eligible: false, progress: [], progressGender: 'all', memberFilter: { ...emptyMemberFilter }, calendarMonth: null, calendarDate: '', memberCalendar: null,
  });
  eventSnapshot = null;
  Object.assign(signIn, { name: null, numberStep: false });
  dialogOpener = null;
  closeDialog({ instant: true });
  dialog.replaceChildren();
  account.replaceChildren();
  clubLink.hidden = true;
  renderedAccount = null;
  document.title = clubTitle;
  hideMessage();
  main.classList.add('narrow');
  showLoading(false);
}

async function loginExpired() {
  clearProtectedView();
  applyHash();
  try {
    await load();
    render();
  } catch (error) {
    if (error.name === 'AbortError') return;
    failedPage(error);
  }
  showLoginStep();
  const alert = dialog.querySelector('.dialog-body > .inline-error');
  alert.textContent = '로그인이 만료됐어요. 다시 로그인해 주세요.';
  alert.hidden = false;
}

async function initialize() {
  try {
    ({ user: state.user } = await request('/api/session'));
    if (rememberView()) showLoading(operating(state.user));
    applyHash();
    await load();
    render({ arrive: 'enter' });
    writeHash({ replace: true });
    noteLostEvent();
  } catch (error) {
    if (error.name === 'AbortError') return;
    if (error.status === 401) return loginExpired();
    failedPage(error);
  }
}

async function openSignedInPage() {
  rememberView();
  showLoading(operating(state.user));
  try {
    applyHash();
    await load();
    render({ arrive: 'enter' });
    writeHash({ replace: true });
    noteLostEvent();
  } catch (error) {
    if (error.name === 'AbortError' || error.status === 401) throw error;
    failedPage(error);
  }
  // Focusing main would scroll its top under the sticky header (the member home lost its first 50px), so open at the top.
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
}

// An organiser's sign-in is checked when the screen comes back, so a 해지 (sessions deleted) shows at once.
async function checkSession() {
  const user = state.user;
  if (document.hidden || !user?.organizer) return;
  try {
    const { user: detected } = await request('/api/session');
    if (state.user === user && !detected?.organizer) loginExpired();
  } catch (error) {
    if (state.user === user && error.status === 401) loginExpired();
  }
}

function showDialog(markup, className, focusTarget) {
  startedOnBackdrop = false;
  if (menuClosing) closeDialog({ instant: true });
  dialog.className = className;
  dialog.innerHTML = markup;
  if (!dialog.open) {
    dialogScrollTop = window.scrollY;
    document.body.style.top = `-${dialogScrollTop}px`;
    document.body.classList.add('dialog-scroll-lock');
    dialog.showModal();
  }
  dialog.querySelector(focusTarget).focus({ preventScroll: true });
}

function openRoster(kind) {
  const { event, roster, settlement } = state.detail;
  openDialog(rosterTitle(roster, kind), rosterList(event, roster, kind, Boolean(event.capacity && (event.cancelled || settlement?.confirmed))), 'roster-dialog');
}

function openDialog(title, body, className = '', focusTarget = '#dialog-title') {
  showDialog(`<header class="dialog-head"><h2 id="dialog-title" tabindex="-1">${title}</h2>
    <button type="button" class="icon-button dialog-close" data-action="close" aria-label="닫기">${icon('x')}</button></header>
    <div class="dialog-body"><p class="inline-error" role="alert" hidden></p>${body}</div>`, `dialog ${className}`.trim(), focusTarget);
}

// The demo's full-screen mobile menu: brand, the same section links as the sidebar, and the account (or 로그인).
// The phone menu: a drawer from the right, with the top bar's button repeated at the same spot as × (styles.css).
function openAdminMenu() {
  showDialog(`<button type="button" class="icon-button menu-toggle" data-action="close" aria-label="메뉴 닫기">${menuIcon}</button>
    <div class="menu-panel"><header class="mobile-nav-header">${brand(club)}</header>
    <div class="mobile-nav-links"><h2 id="dialog-title" class="sr-only">모임 메뉴</h2>${adminMenu(state.section === 'vote' ? 'event' : state.section, state.user)}
      <div class="mobile-nav-account">${accountActions(state.user)}</div></div></div>`,
  'mobile-navigation admin-menu-dialog', '[aria-current="page"]');
}

function unlockDialogScroll() {
  if (dialogScrollTop === null) return;
  document.body.classList.remove('dialog-scroll-lock');
  document.body.style.removeProperty('top');
  window.scrollTo({ top: dialogScrollTop, behavior: 'instant' });
  dialogScrollTop = null;
}

// The phone menu slides back out (×, Esc, the dim area); instant closes are for moving to another section or signing out.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let menuClosing = null;

function closeDialog({ instant = false } = {}) {
  if (!dialog.open) return;
  if (menuClosing) {
    if (!instant) return;
    clearTimeout(menuClosing);
    menuClosing = null;
  }
  if (!instant && dialog.classList.contains('mobile-navigation') && !reducedMotion.matches) {
    dialog.classList.add('is-closing');
    menuClosing = setTimeout(() => {
      menuClosing = null;
      closeDialog({ instant: true });
    }, 220);
    return;
  }
  if (!instant && dialog.dataset.morph === 'pill' && morphs()) {
    // The sheet shrinks back into the pill it came from (사용자 결정 2026-11-29).
    const pill = main.querySelector('.locked-pill');
    if (pill) {
      const transition = document.startViewTransition(() => {
        dialog.close();
        pill.style.viewTransitionName = 'login-sheet';
      });
      transition.finished.finally(() => pill.style.removeProperty('view-transition-name'));
      return;
    }
  }
  dialog.close();
  unlockDialogScroll();
}

// The locked 일정 tab's pill grows into the 로그인 sheet: one named box moves from the pill's rectangle to the dialog's
// (share.css ::view-transition-group(login-sheet)). Without View Transitions, or with 모션 줄이기, the sheet just opens.
const morphs = () => Boolean(document.startViewTransition) && !reducedMotion.matches;
function morphFromPill(opener, open) {
  if (!opener?.classList.contains('locked-pill') || !morphs()) return open();
  opener.style.viewTransitionName = 'login-sheet';
  const transition = document.startViewTransition(() => {
    opener.style.removeProperty('view-transition-name');
    open();
    dialog.dataset.morph = 'pill';
  });
  return transition.updateCallbackDone;
}

function matchingControl(control) {
  if (control?.isConnected && control.getClientRects().length) return control;
  if (control?.id === 'profile-toggle') {
    return main.querySelector(desktopNavigation.matches ? '#profile-toggle' : '.topbar-menu');
  }
  if (control?.dataset.action === 'admin-menu' && desktopNavigation.matches) {
    return main.querySelector('#profile-toggle, .sidebar-user[data-action="sign-in"]');
  }
  if (!control?.dataset.action) return null;
  // A roster button gone after a save (미응답 down to 0): the first roster button left on the line.
  if (control.dataset.action === 'roster' && !main.querySelector(`.vote-roster [data-id="${control.dataset.id}"]`)) return main.querySelector('.vote-roster button');
  return [...document.querySelectorAll('button[data-action]')].find(candidate =>
    candidate.dataset.action === control.dataset.action && candidate.dataset.id === control.dataset.id
    && !candidate.disabled && candidate.getClientRects().length);
}

// The one-time 접속 안내. After a member's 비밀번호 재설정 and an organiser's 번호 재발급 it is titled "비밀번호 재설정"
// (사용자 요청 2026-11-27); 운영진 추가, a new account rather than a reset, is titled "운영진 추가" after its button.

// done: what the message says once copied (UX 점검표 10: the result in words).
async function copy(text, done = '복사했어요.') {
  try {
    await navigator.clipboard.writeText(text);
    showMessage(done);
  } catch {
    copyByHand(text);
  }
}

function copyByHand(text) {
  openDialog('직접 복사하기', `<label class="form-field"><span>아래 내용을 선택해 복사해 주세요.</span>
    <textarea readonly rows="6">${esc(text)}</textarea></label>`);
  const textarea = dialog.querySelector('textarea');
  textarea.focus();
  textarea.select();
}

// Copies text that is not known yet (저장하고 글 복사: the 마무리 글 after the save). The clipboard is asked at once, while the
// press still counts as the user's, with a promise of the text: iOS Safari refuses a write made after an awaited request
// (the gesture has expired by then), and takes a ClipboardItem whose content is a promise. Where ClipboardItem is missing,
// the text is written when it comes. Resolves true once copied, false when the text never came or the browser refused.
function copyWhenReady(text) {
  const written = window.ClipboardItem && navigator.clipboard?.write
    ? (() => {
        try {
          return navigator.clipboard.write([new ClipboardItem({ 'text/plain': text.then(value => new Blob([value], { type: 'text/plain' })) })]);
        } catch {
          return text.then(value => navigator.clipboard.writeText(value));
        }
      })()
    : text.then(value => navigator.clipboard.writeText(value));
  return Promise.resolve(written).then(() => true, () => false);
}

async function update(url, method, data, notice) {
  await request(url, method, data);
  await showSaved(notice);
}

async function showSaved(notice, motion = '') {
  try {
    await load();
    render({ motion });
    showMessage(notice);
  } catch (error) {
    if (error.status === 401 || error.name === 'AbortError') throw error;
    failedPage(new RequestError(`${notice} 화면을 다시 불러와 확인해 주세요.`, error.status === 404 ? 0 : error.status));
  } finally {
    closeDialog();
  }
}

// Focus stays on the same control inside the redrawn part (the vote panel has its own 카톡 공유 with the same id).
function replaceKeepingFocus(selector, html) {
  const current = main.querySelector(selector);
  if (!current) return;
  const focused = current.contains(document.activeElement) ? document.activeElement : null;
  current.outerHTML = html;
  if (!focused) return;
  const fresh = main.querySelector(selector);
  const same = [...(fresh?.querySelectorAll('button[data-action]') ?? [])]
    .find(control => control.dataset.action === focused.dataset.action && control.dataset.id === focused.dataset.id);
  (same ?? main.querySelector('#main-content'))?.focus({ preventScroll: true });
}

// Every 15 seconds on the organisers' 일정 상세: the 참석 투표 numbers with their names, and the 게스트 list on 참석 투표 and 출석
// 체크 (50대 사용자 점검 2026-12-09: a guest a member adds shows up without reloading). Skipped while a window is open or a
// field is being typed in; focus stays where it was.
async function refreshVoteCounts() {
  if (document.hidden || busy || dialog.open || !operating(state.user)) return;
  const target = main.querySelector('#vote-counts');
  if (!target && !main.querySelector('#guests')) return;
  const typing = () => document.activeElement?.matches?.('input:not([type="checkbox"], [type="radio"]), textarea, select, [contenteditable="true"]');
  if (typing()) return;
  const eventId = state.selectedEvent;
  try {
    const detail = await request(adminEventPath(eventId));
    if (busy || dialog.open || typing() || state.selectedEvent !== eventId || !state.detail) return;
    if (target?.isConnected) {
      // The names follow the numbers, so the list under them never disagrees; the fold stays as it was.
      state.detail = detail;
      target.innerHTML = voteSummary(detail.roster, detail.event);
      const share = main.querySelector('#vote-share');
      const actions = voteShareAction(detail.event, detail.roster);
      if (share && share.innerHTML !== actions) {
        const focused = share.contains(document.activeElement);
        share.innerHTML = actions;
        if (focused) share.querySelector('button')?.focus({ preventScroll: true });
      }
      replaceKeepingFocus('.vote-roster', voteRoster(detail.event, detail.roster));
    } else {
      // 출석 체크: only the guests are new; the members' rows keep what this screen saved.
      state.detail = { ...state.detail, guests: detail.guests };
      const { roster, guests } = state.detail;
      const count = main.querySelector('#att-count');
      if (count) count.textContent = attendanceCount(countEvent(roster, guests));
      const summary = main.querySelector('#att-summary');
      if (summary) summary.innerHTML = attendanceSummary(roster, guests);
    }
    const fresh = guestsPanel(detail.guests, detail.settlement?.confirmed, detail.guestFee);
    const current = main.querySelector('#guests');
    if (current && current.outerHTML !== fresh) replaceKeepingFocus('#guests', fresh);
  } catch (error) {
    if (error.status === 401 && main.querySelector('#vote-counts, #guests')) loginExpired();
    // The existing counts remain visible when a background refresh cannot reach the server.
  }
}

function findRoster(personId) {
  return state.detail?.roster.find(person => person.id === personId);
}

function shareLink(kind, itemId) {
  return new URL(`${club.home}${kind}/${id(itemId)}`, location.origin).href;
}

// 카톡 공유: the preview is read from the share page's own tags, fetched without this session's cookie as KakaoTalk
// fetches it, so it shows what the chat will show rather than a copy of the server's wording (worker/index.mjs shareTags).
async function openSharePreview(kind, itemId) {
  const link = shareLink(kind, itemId);
  let preview = null;
  try {
    const response = await fetch(link, { credentials: 'omit' });
    const page = new DOMParser().parseFromString(await response.text(), 'text/html');
    const tag = key => page.querySelector(`meta[property="${key}"]`)?.content ?? '';
    if (response.ok && tag('og:title')) {
      preview = { title: tag('og:title'), description: tag('og:description'), image: tag('og:image'), alt: tag('og:image:alt') };
    }
  } catch {
    preview = null;
  }
  openDialog(kind === 'vote' ? '참석 투표 공유' : '공지 공유', sharePreview(link, preview), 'share-preview-dialog');
}

function showLoginStep(motion = '') {
  hideMessage();
  const form = loginForm(signIn.name ?? rememberedName(), signIn.numberStep);
  if (dialog.open && dialog.classList.contains('club-login-dialog')) {
    dialog.dataset.motion = motion;
    const body = dialog.querySelector('.dialog-body');
    body.innerHTML = form;
    body.scrollTop = 0;
    dialog.querySelector('#login-value').focus({ preventScroll: true });
  } else {
    openDialog(loginTitle, form, 'club-login-dialog', '#login-value');
  }
}

function clearLoginRejection(input) {
  const field = input.closest('.login-rejected');
  if (!field || !input.value) return;
  field.classList.remove('login-rejected');
  field.querySelector('#login-error').hidden = true;
  input.removeAttribute('aria-invalid');
  input.removeAttribute('aria-describedby');
}

function updateLoginCode(input) {
  const cells = input.nextElementSibling.children;
  for (let index = 0; index < cells.length; index++) {
    cells[index].toggleAttribute('data-filled', index < input.value.length);
    cells[index].toggleAttribute('data-position', index === Math.min(input.selectionStart, cells.length - 1));
  }
}

function submitCompleteCode(input) {
  updateLoginCode(input);
  if (input.value.length === 6 && !busy) input.form.requestSubmit();
}

// Moves to a section, event, notice or tab. Only a new section, event or notice is fetched; a tab change redraws what is
// already here. list: the 일정 list (#event) rather than an event; noticeId: one notice (#notices/:id), null for the list.
async function goTo(section, { eventId = null, noticeId = null, memberId = null, personId = null, tab = null, push = true, list = false, refresh = false } = {}) {
  const previous = { section: state.section, selectedEvent: state.selectedEvent, selectedNotice: state.selectedNotice, selectedMember: state.selectedMember, selectedPerson: state.selectedPerson, eventTab: state.eventTab,
    memberEdit: state.memberEdit, calendarMonth: state.calendarMonth, calendarDate: state.calendarDate };
  // refresh: the same member's page again after 저장, with what the server kept.
  const reload = refresh || section !== previous.section
    || (section === 'event' && (list ? previous.selectedEvent !== null : eventId !== null && eventId !== previous.selectedEvent))
    || (section === 'vote' && eventId !== previous.selectedEvent)
    || (section === 'notices' && noticeId !== previous.selectedNotice)
    || (section === 'members' && memberId !== previous.selectedMember)
    || (section === 'people' && personId !== previous.selectedPerson);
  // A later menu (or deeper: an event, a notice) comes in from the right, an earlier one (or back to a list) from the left.
  const order = appSections(state.user).map(([name]) => name);
  const step = order.indexOf(section) - order.indexOf(previous.section);
  const memberEdit = section === 'members' && tab === 'edit' && Boolean(memberId) && memberId !== 'new';
  // A member's page and its 정보 수정 form trade places like a deeper page: in from the right, back from the left.
  const swap = section === 'members' && !reload && memberEdit !== previous.memberEdit;
  const arrive = (swap ? memberEdit : step > 0 || (!step && !list && !refresh && (eventId || noticeId || memberId || personId))) ? 'next' : 'back';
  if (section !== previous.section) Object.assign(state, { calendarMonth: null, calendarDate: '' });
  state.section = section;
  state.eventTab = section === 'event' ? tab : null;
  // 내 응답 folds again on another event or the list.
  if (list || (eventId && eventId !== state.selectedEvent)) state.myVoteOpen = false;
  if (eventId) state.selectedEvent = eventId;
  if (list) state.selectedEvent = null;
  if (section === 'notices') state.selectedNotice = noticeId;
  if (section === 'members') state.selectedMember = memberId;
  state.memberEdit = memberEdit;
  if (section === 'people') state.selectedPerson = personId;
  if (reload) {
    try {
      await load();
    } catch (error) {
      if (state.section === section) Object.assign(state, previous);
      writeHash({ replace: true });
      throw error;
    }
  }
  render(reload || swap ? { motion: 'section', arrive } : {});
  writeHash({ replace: !push });
  noteLostEvent();
  if (!reload && !swap) {
    main.querySelector('.tabs [aria-current]')?.focus({ preventScroll: true });
    return;
  }
  window.scrollTo(0, 0);
  const target = desktopNavigation.matches ? main.querySelector('.sidebar [aria-current="page"]') : main.querySelector('.admin-content h1');
  (target ?? main).focus({ preventScroll: true });
}

async function memberMonth(month) {
  const { events } = await request(`/api/public?month=${id(month)}`);
  return { month, events };
}

// The 달력 dialog (사용자 요청 2026-11-29): the month and the chosen date's events; members read the month from
// /api/public?month, organisers from their own list. A month arrow or a date redraws the dialog body only.
async function showCalendar(month, selected) {
  const organizer = operating(state.user);
  if (!organizer && state.memberCalendar?.month !== month) state.memberCalendar = await memberMonth(month);
  const events = organizer ? state.admin.events : state.memberCalendar.events;
  const html = calendarScreen(events, { month, selected, organizer });
  const open = dialog.open && dialog.classList.contains('calendar-dialog');
  const shown = open ? dialog.querySelector('.calendar')?.dataset.month : null;
  Object.assign(state, { calendarMonth: month, calendarDate: selected });
  if (!open) {
    openDialog('달력', html, 'calendar-dialog');
    return;
  }
  dialog.querySelector('.dialog-body').innerHTML = `<p class="inline-error" role="alert" hidden></p>${html}`;
  if (shown && month !== shown) dialog.querySelector('.calendar-days').dataset.slide = month > shown ? 'next' : 'back';
}

async function doAction(action, itemId, tab, roster = '') {
  switch (action) {
    case 'reload':
      await initialize();
      break;
    case 'close':
      closeDialog();
      break;
    case 'login-back':
      signIn.numberStep = false;
      showLoginStep('login-back');
      break;
    // Back to what is open before sign-in, on the same address where that section is open to everyone.
    case 'logout':
      await request('/api/logout', 'POST', {});
      clearProtectedView();
      applyHash();
      await load();
      render();
      writeHash({ replace: true });
      showMessage('로그아웃했어요.');
      // 로그인 on the page left behind: 내 기록's empty card at any width, else 홈's card on a phone or the sidebar's.
      (main.querySelector('.member-empty [data-action="sign-in"]') ?? main.querySelector('.locked-pill')
        ?? main.querySelector(desktopNavigation.matches ? '.sidebar-user[data-action="sign-in"]' : '.member-sign-in [data-action="sign-in"]'))?.focus({ preventScroll: true });
      break;
    // Keep the public screen in place while the member signs in over it.
    case 'sign-in':
      Object.assign(signIn, { name: null, numberStep: false });
      morphFromPill(dialogOpener, showLoginStep);
      break;
    case 'pin':
      openDialog(state.user?.organizer && state.user.mustChange ? '내 번호 정하기' : '번호 바꾸기', pinForm({ organizer: Boolean(state.user?.organizer) }));
      break;
    case 'admin-menu':
      openAdminMenu();
      break;
    // 운영 홈 "내 응답은 아직이에요 · 지금 하기": the event's 참석 투표 with 내 응답 unfolded.
    case 'my-vote':
      await doAction('open-event', itemId, 'poll');
      state.myVoteOpen = true;
      for (const fold of main.querySelectorAll('#my-vote')) {
        fold.open = true;
        fold.scrollIntoView({ block: 'nearest' });
      }
      break;
    case 'open-event':
    case 'tab': {
      const section = action === 'open-event' ? 'event' : itemId;
      const eventId = action === 'open-event' ? itemId : null;
      // 일정 in the menu opens the list, a session its detail (FLOW.md 5), 공지 the list; the screen already shown stays.
      const same = state.section === section
        && (section === 'event' ? state.selectedEvent === eventId : section === 'members' ? !state.selectedMember : section === 'people' ? !state.selectedPerson : section !== 'notices' || !state.selectedNotice);
      if (!same) dialogOpener = null;
      closeDialog({ instant: !same });
      if (same) break;
      await goTo(section, { eventId, tab: tab ?? null, list: section === 'event' && !eventId });
      // 운영 홈 "미응답 n명 보기" (사용자 결정 2026-12-09): the 참석 투표 tab with the 미응답 dialog already open.
      const rosterOpener = roster && main.querySelector(`.vote-roster [data-action="roster"][data-id="${roster}"]`);
      if (rosterOpener) {
        dialogOpener = rosterOpener;
        openRoster(roster);
      }
      break;
    }
    case 'event-list':
      await goTo('event', { list: true });
      break;
    // 운영 홈 타일 (환씨 결정 2026-12-10): the 일정 tab at that state's box (views.mjs eventBoxSection); with none, the top.
    case 'event-box': {
      await goTo('event', { list: true });
      const box = main.querySelector(`#box-${CSS.escape(itemId)}`);
      if (box) {
        box.focus({ preventScroll: true });
        box.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }
      break;
    }
    // 달력 (계획된 일정 n개's button): this month in a dialog. In it a month arrow keeps its focus and a date shows its
    // events under the month; pressing the chosen date again clears it.
    case 'calendar-open':
      state.memberCalendar = null;
      await showCalendar(koreanNow().day.slice(0, 7), '');
      break;
    case 'calendar-month': {
      const shown = dialog.querySelector('.calendar')?.dataset.month;
      const month = shown && calendarTarget(shown, itemId);
      if (!month || month === shown) break;
      await showCalendar(month, '');
      dialog.querySelector(`.calendar [data-action="calendar-month"][data-id="${itemId}"]`)?.focus({ preventScroll: true });
      break;
    }
    case 'calendar-day':
      await showCalendar(itemId.slice(0, 7), itemId === state.calendarDate ? '' : itemId);
      dialog.querySelector(`.calendar-date[data-id="${CSS.escape(itemId)}"]`)?.focus({ preventScroll: true });
      break;
    case 'event-tab':
      await goTo('event', { tab: itemId });
      break;
    // 미확인만 보기: hides the checked rows in place (CSS on #attendance[data-only]); no redraw, so a tap is never lost.
    case 'att-filter':
      state.onlyUnmarked = !state.onlyUnmarked;
      main.querySelector('#attendance')?.toggleAttribute('data-only', state.onlyUnmarked);
      main.querySelector('[data-action="att-filter"]')?.setAttribute('aria-pressed', String(state.onlyUnmarked));
      break;
    case 'refresh':
      await load();
      render();
      showMessage('응답과 출석을 다시 불러왔어요.');
      break;
    case 'new-event':
      openDialog('새 일정', eventForm(eventDefaults(null, club.defaultPlace, { onDate: itemId || null, defaultCapacity: state.admin.defaultCapacity }), '', {}, state.admin.defaultCapacity));
      break;
    case 'clone-event': {
      const event = itemId ? state.admin.events.find(event => event.id === itemId) : state.detail.event;
      openDialog('다음 주 일정', eventForm(eventDefaults(event, club.defaultPlace, { keepFuture: Boolean(itemId), defaultCapacity: state.admin.defaultCapacity }), '', {}, state.admin.defaultCapacity));
      break;
    }
    // 더보기 (DESIGN.md 5 더보기 메뉴): what the box shows no icon for. A save in it closes the menu with the redraw
    // (showSaved); 복제·카톡 미리보기·일정 취소 open their own dialog in its place.
    case 'event-menu':
      openDialog('일정 메뉴', eventMenu(state.detail), 'action-menu-dialog');
      break;
    case 'notice-menu': {
      const notice = state.admin.notices.find(entry => entry.id === itemId);
      if (!notice) return showSaved('목록이 바뀌어 새로 불러왔어요.');
      openDialog('공지 메뉴', noticeMenu(notice), 'action-menu-dialog');
      break;
    }
    case 'edit-event':
      eventSnapshot = { ...state.detail.event };
      // 응답이 있는 항목 (FLOW.md 17; 불참 줄 'no' too): its × says why it stays (platform/form-pickers.js), the server refuses it too.
      openDialog('일정 수정', eventForm(eventSnapshot, state.selectedEvent, Object.fromEntries(state.detail.roster
        .filter(row => row.slot).map(row => row.slot).reduce((map, slot) => map.set(slot, (map.get(slot) ?? 0) + 1), new Map())), state.admin.defaultCapacity,
        state.detail.roster.filter(row => row.waitingPosition != null).length));
      break;
    case 'publish-event': {
      const published = !state.detail.event.published;
      const change = published ? { published: true } : { published: false, open: false };
      await update(adminEventPath(), 'PATCH', change, published ? '링크를 공개했어요.' : '링크 공개를 내렸어요.');
      break;
    }
    case 'toggle-vote': {
      const open = !state.detail.event.open;
      if (open && deadlinePassed(state.detail.event)) {
        closeDialog();
        render();
        showMessage('투표 마감 시각이 지났어요. 일정 수정에서 마감 시각을 먼저 바꿔 주세요.', true);
        break;
      }
      await update(adminEventPath(), 'PATCH', { open }, open ? '투표를 다시 열었어요.' : '투표를 마감했어요.');
      if (open && !state.detail.event.canVote) showMessage('투표를 다시 열었지만 회원은 아직 응답할 수 없어요. 마감 시각을 확인해 주세요.', true);
      break;
    }
    case 'copy-vote':
      await openSharePreview('vote', itemId || state.selectedEvent);
      break;
    case 'copy-notice':
      await openSharePreview('notice', itemId);
      break;
    case 'copy-share-link':
      await copy(itemId);
      break;
    // 박스 동작 (DESIGN.md 5): 카톡 공유 is the link, copied at once; 카톡 미리보기 (copy-vote, copy-notice) is in 더보기.
    case 'copy-vote-link':
      await copy(shareLink('vote', itemId || state.selectedEvent), '투표 링크를 복사했어요. 카톡 단체방에 붙여 넣으세요.');
      // From the 일정 메뉴 (eventMenu's first line) the menu closes, as 공지 링크 복사 does.
      if (dialog.classList.contains('action-menu-dialog')) closeDialog();
      break;
    case 'copy-vote-closed': {
      const event = state.section === 'home' ? state.upcoming?.event : state.detail?.event;
      if (event?.id !== itemId || !event.published || event.canVote || event.cancelled) throw new Error('일정 상태가 바뀌었어요. 새로고침한 뒤 확인해 주세요.');
      await copy(`${event.title} 투표가 마감됐어요. 일정과 내 응답은 아래 링크에서 확인해 주세요.\n${shareLink('vote', event.id)}`,
        '마감 안내를 복사했어요. 카톡 단체방에 붙여 넣으세요.');
      break;
    }
    case 'copy-event-update': {
      const event = state.detail?.event;
      if (event?.id !== itemId || !event.published) throw new Error('공개된 일정만 안내를 복사할 수 있어요.');
      const status = event.cancelled ? '취소' : '변경';
      await copy(`「${event.title}」 일정이 ${status}됐어요. 자세한 내용은 아래 링크에서 확인해 주세요.\n${shareLink('vote', event.id)}`,
        `${status} 안내를 복사했어요. 카톡 단체방에 붙여 넣으세요.`);
      if (dialog.classList.contains('action-menu-dialog')) closeDialog();
      break;
    }
    case 'copy-notice-link':
      await copy(shareLink('notice', itemId), '공지 링크를 복사했어요. 카톡 단체방에 붙여 넣으세요.');
      if (dialog.classList.contains('action-menu-dialog')) closeDialog();
      break;
    // 상단 고정 (FLOW.md 5): three events and three notices at most; a fourth asks before letting go of the oldest.
    case 'pin-event':
    case 'pin-notice': {
      const notice = action === 'pin-notice';
      const list = notice ? state.admin.notices : state.admin.events;
      const item = list.find(entry => entry.id === itemId);
      if (!item) return showSaved('목록이 바뀌어 새로 불러왔어요.');
      const path = notice ? `/api/admin/notices/${id(itemId)}` : `/api/admin/events/${id(itemId)}`;
      if (item.pinnedAt) {
        await update(path, 'PATCH', { pinned: false }, '상단 고정을 풀었어요.');
        break;
      }
      const pinned = list.filter(entry => entry.pinnedAt && !entry.settled).sort((a, b) => a.pinnedAt - b.pinnedAt);
      if (pinned.length >= 3) {
        openDialog('상단 고정', confirmBody('바꿔서 고정할까요?', `"${esc(pinned[0].title)}"의 고정이 풀려요. 상단 고정은 3개까지예요.`, '',
          button('바꿔서 고정하기', notice ? 'confirm-pin-notice' : 'confirm-pin-event', { id: itemId, css: 'primary' })));
        break;
      }
      await update(path, 'PATCH', { pinned: true }, '맨 위에 고정했어요.');
      break;
    }
    // 일정 취소 (FLOW.md 10): asked once, undone with 취소 풀기.
    case 'cancel-event': {
      const event = state.detail?.event;
      if (!event || event.id !== itemId) return showSaved('일정이 바뀌어 새로 불러왔어요.');
      openDialog('일정 취소', confirmBody('일정을 취소할까요?',
        `"${esc(event.title)}" 투표가 닫혀요. 받은 응답은 남고, 취소 풀기로 되돌릴 수 있어요.`,
        '취소 사유는 일정 수정의 공개 안내에 적으면 회원에게 보여요.', button('일정 취소하기', 'confirm-cancel-event', { id: itemId, css: 'primary' })));
      break;
    }
    case 'confirm-cancel-event':
      dialogOpener = null;
      await update(`/api/admin/events/${id(itemId)}`, 'PATCH', { cancelled: true }, '일정을 취소했어요.');
      (main.querySelector('[data-action=copy-event-update]') ?? main.querySelector('[data-action=restore-event]'))?.focus({ preventScroll: true });
      break;
    case 'restore-event':
      await update(`/api/admin/events/${id(itemId)}`, 'PATCH', { cancelled: false }, '취소를 풀었어요. 투표는 닫혀 있으니 필요하면 다시 열어 주세요.');
      main.querySelector('[data-action=cancel-event]')?.focus({ preventScroll: true });
      break;
    case 'confirm-pin-event':
    case 'confirm-pin-notice': {
      const path = action === 'confirm-pin-notice' ? `/api/admin/notices/${id(itemId)}` : `/api/admin/events/${id(itemId)}`;
      const { released } = await request(path, 'PATCH', { pinned: true, replaceOldest: true });
      await showSaved(released ? `"${released.title}"의 고정을 풀고 맨 위에 고정했어요.` : '맨 위에 고정했어요.');
      break;
    }
    case 'attendance':
      openDialog('출석 상세 기록', attendanceForm(findRoster(itemId), state.admin.rules.kinds));
      break;
    // 줄서기 창 (환씨 결정 2026-12-11, FLOW.md 23): 직접 줄서기 or 대타, and for 대타 whose turn — this event's other
    // members first, then the rest of the club.
    case 'mark-line': {
      const roster = state.detail.roster;
      const inEvent = new Set(roster.map(person => person.id));
      const byName = (a, b) => a.name.localeCompare(b.name, 'ko');
      const people = [...roster.map(person => ({ id: person.id, name: person.name, inEvent: true })).sort(byName),
        ...(state.admin.members ?? []).filter(member => member.active !== false && !inEvent.has(member.id))
          .map(member => ({ id: member.id, name: member.name, inEvent: false })).sort(byName)];
      openDialog(`${findRoster(itemId).name} 줄서기`, lineForm(findRoster(itemId), people, esc));
      break;
    }
    case 'clear-line': {
      const formId = dialog.querySelector('form[data-form="line"]')?.dataset.id;
      const member = findRoster(formId);
      await update(`${adminEventPath()}/attendance/${id(formId)}`, 'PUT', { present: member.present === true ? true : null, recognition: null, shuttles: Boolean(member.shuttles) },
        `${member.name} 줄서기를 해제했어요.`);
      break;
    }
    // 응답 명단 (사용자 결정 2026-12-09): 미응답 · 대기 · 응답한 open their names in a dialog; a name in it opens 회원 응답 변경
    // in the same dialog, and the roster button stays the opener, so focus goes back there.
    case 'roster':
      openRoster(itemId);
      break;
    // 투표 현황 (사용자 결정 2026-12-09): the vote card's "n명 참여 · 마감 … ›". The server decides what is in it: names for a
    // signed-in member of this club, numbers for anyone else (worker/api.mjs voteResponses).
    case 'vote-status':
      openDialog('투표 현황', voteStatusBody(await request(`/api/public/vote/${id(itemId)}/responses`), esc), 'roster-dialog');
      break;
    case 'vote-override':
      openDialog('회원 응답 변경', overrideForm(state.detail.event, findRoster(itemId)));
      break;
    // 응답 취소 (the vote screen, 내 응답): the answer goes, the form stays for a new one.
    // 다시 투표하기: the result opens back into the choices, with the saved answer still picked (no request).
    case 'revote': {
      const form = main.querySelector('.vote-form');
      if (!form) break;
      form.dataset.mode = 'edit';
      form.querySelector('.vote-lock').disabled = false;
      (form.querySelector('.vote-lock input:checked') ?? form.querySelector('.vote-lock input')).focus({ preventScroll: true });
      break;
    }
    case 'cancel-vote': {
      const { vote: saved, counts } = await request(votePath(), 'PUT', { slot: null, lunch: false });
      // Taking the answer back takes back one's guests still at 신청 (worker/api.mjs memberVote).
      state.ownGuests.guests = state.ownGuests.guests.filter(guest => guest.status !== 'pending');
      const vote = ownAnswer(saved);
      state.vote = vote;
      if (state.section === 'home' && state.homeVote) Object.assign(state.homeVote, { vote, event: { ...state.homeVote.event, counts } });
      else if (operating(state.user) && state.section !== 'vote') await loadEvent();
      else state.event.counts = counts;
      render();
      main.querySelector('[data-form="vote"] input[name="slot"]')?.focus({ preventScroll: true });
      showMessage('응답을 취소했어요.');
      break;
    }
    // 게스트 신청 (member-label.mjs guestSection): + 게스트 추가 unfolds the add row (no request); × takes one back.
    case 'add-guest': {
      const opener = main.querySelector('.vote-guest-open');
      const row = opener && main.querySelector(`#${CSS.escape(opener.getAttribute('aria-controls'))}`);
      if (!row) break;
      row.hidden = false;
      opener.setAttribute('aria-expanded', 'true');
      opener.hidden = true;
      // The whole row (이름, 급수, 추가) above the 투표하기 bar and the tab bar, not under them (50대 사용자 점검 2026-12-09):
      // the row's scroll-margin-bottom is the bars' height (share.css).
      row.querySelector('input[name="name"]')?.focus({ preventScroll: true });
      row.scrollIntoView({ block: 'nearest' });
      break;
    }
    case 'remove-guest': {
      const eventId = state.section === 'home' && state.homeVote ? state.homeVote.event.id : state.selectedEvent;
      const result = await request(`/api/votes/${id(eventId)}/guests/${id(itemId)}/cancel`, 'POST', {});
      await guestsChanged(eventId, result.guests, -1);
      (main.querySelector('.vote-guest-open') ?? main.querySelector('.vote-guest-remove') ?? main.querySelector('.vote-guests h3'))
        ?.focus({ preventScroll: true });
      showMessage(`${result.guest.name} 님을 게스트에서 뺐어요.`);
      break;
    }
    case 'clear-vote':
      await update(`${adminEventPath()}/votes/${id(itemId)}`, 'PUT', { slot: null, lunch: false }, '응답을 삭제했어요.');
      break;
    case 'new-guest':
      openDialog('게스트 등록', guestForm());
      break;
    case 'edit-guest':
      openDialog('게스트 수정', guestForm(state.detail.guests.find(guest => guest.id === itemId)));
      break;
    case 'copy-last-report':
      await copy(reportText(state.last, club.name));
      break;
    // 회원 추가 and a member's own page open as pages of 회원 관리 (memberScreen), not dialogs.
    case 'new-member':
      await goTo('members', { memberId: 'new' });
      break;
    // A row of the members' 회원 탭 opens that person's 출석 현황.
    case 'open-person':
      await goTo('people', { personId: itemId });
      break;
    // 회원 관리's chips: 운영진 and 활동 중지 switch; 소속 · 성별 · 급수 · 나이대 open a short menu of the club's values.
    case 'toggle-member-filter':
      state.memberFilter = { ...state.memberFilter, [itemId]: !state.memberFilter[itemId] };
      render();
      main.querySelector(`[data-action="toggle-member-filter"][data-id="${CSS.escape(itemId)}"]`)?.focus({ preventScroll: true });
      break;
    case 'member-filter-menu':
      openDialog({ gender: '성별', grade: '급수', age: '나이대', affiliation: '소속' }[itemId], memberFilterMenu(state.section === 'people' ? state.roster.members : state.admin.members, itemId, state.memberFilter[itemId]), 'action-menu-dialog');
      break;
    case 'set-member-filter': {
      // The value is everything after the first ':' (a 소속 may have one).
      const kind = itemId.slice(0, itemId.indexOf(':'));
      const value = itemId.slice(itemId.indexOf(':') + 1);
      state.memberFilter = { ...state.memberFilter, [kind]: value };
      dialogOpener = null;
      closeDialog({ instant: true });
      render();
      main.querySelector(`[data-action="member-filter-menu"][data-id="${CSS.escape(kind)}"]`)?.focus({ preventScroll: true });
      break;
    }
    // 활동 중지 / 활동으로 되돌리기 from a row's menu, without opening the page.
    case 'toggle-member-active': {
      const member = state.admin.members.find(person => person.id === itemId);
      if (!member) return showSaved('회원 명단이 바뀌어 새로 불러왔어요.');
      dialogOpener = null;
      // The changed row stays in sight (a chip could hide it): the filters go back to 전체.
      state.memberFilter = { ...emptyMemberFilter };
      await update(`/api/admin/members/${id(itemId)}`, 'PATCH', { active: !member.active },
        `${member.name}님을 ${member.active ? '활동 중지로' : '활동 회원으로'} 바꿨어요.`);
      main.querySelector(`.member-row[data-id="${CSS.escape(itemId)}"]`)?.focus({ preventScroll: true });
      break;
    }
    case 'edit-member':
      // From a row's menu: the menu closes first, so the page is not opened behind it.
      if (dialog.open) {
        dialogOpener = null;
        closeDialog({ instant: true });
      }
      await goTo('members', { memberId: itemId });
      break;
    // 수정 on a member's page: the 정보 수정 form (#members/:id/edit).
    case 'edit-member-form':
      await goTo('members', { memberId: itemId, tab: 'edit' });
      break;
    // 비밀번호 재설정 (사용자 결정 2026-11-29): back to the member's stored birthday; without one, the digits are asked here
    // once (and kept). Every sign-in ends; votes and attendance stay.
    // 회원 삭제: asked once more, with what goes with it and the way to keep it (활동 중지).
    case 'delete-member': {
      const member = state.memberDetail;
      if (!member || member.id !== itemId) return showSaved('회원 명단이 바뀌어 새로 불러왔어요.');
      openDialog('회원 삭제', confirmBody(`${esc(member.name)}님을 삭제할까요?`, '투표·출석·줄서기 인정 기록이 모두 지워지고 되돌릴 수 없어요. 기록을 남기려면 활동 중지로 두세요.',
        '', button('삭제', 'confirm-delete-member', { id: itemId, css: 'primary' })));
      break;
    }
    case 'confirm-delete-member': {
      const { deleted } = await request(`/api/admin/members/${id(itemId)}/delete`, 'POST', {});
      dialogOpener = null;
      closeDialog({ instant: true });
      state.memberFilter = { ...emptyMemberFilter };
      await goTo('members');
      showMessage(`${deleted.name}님을 삭제했어요.`);
      main.querySelector('[data-filter="members"]')?.focus({ preventScroll: true });
      break;
    }
    case 'reset-member': {
      const { member } = await request(`/api/admin/members/${id(itemId)}`);
      openDialog('비밀번호 초기화', member.birthday
        ? confirmBody(`${esc(member.name)}님의 비밀번호를 초기화할까요?`, '비밀번호가 생년월일 6자리로 돌아가요.', '', button('초기화', 'confirm-reset-member', { id: itemId, css: 'primary' }))
        : resetBirthdayForm(itemId));
      break;
    }
    case 'confirm-reset-member': {
      const { name } = await request(`/api/admin/members/${id(itemId)}/reset`, 'POST', {});
      await showSaved(`${name}님의 비밀번호를 초기화했어요.`);
      break;
    }
    case 'remove-organizer': {
      const organizer = state.admin.organizers.find(person => person.id === itemId);
      if (!organizer) return showSaved('운영진 목록이 바뀌어 새로 불러왔어요.');
      openDialog('운영 권한 끄기', confirmBody(`${esc(organizer.name)}님의 운영 권한을 끌까요?`, '로그인이 바로 끊겨요. 회원으로는 남아 지금 번호로 다시 로그인해 투표할 수 있어요.',
        '', button('끄기', 'confirm-remove-organizer', { id: itemId, css: 'primary' })));
      break;
    }
    // 운영 권한 켜기 on a member's page (views.mjs organizerAccess).
    case 'grant-organizer': {
      const member = state.admin.members.find(person => person.id === itemId);
      if (!member) return showSaved('회원 명단이 바뀌어 새로 불러왔어요.');
      dialogOpener = null;
      state.memberFilter = { ...emptyMemberFilter };
      await update(`/api/admin/organizers/${id(itemId)}`, 'PATCH', { active: true },
        `${member.name}님의 운영 권한을 켰어요. 다음에 모임 화면을 열면 운영 메뉴가 보여요.`);
      // The page redraws with the 운영 권한 on: focus moves to its first action.
      // From a row's menu (no page open), focus goes back to that row.
      (main.querySelector('[data-action="remove-organizer"]') ?? main.querySelector(`.member-row[data-id="${CSS.escape(itemId)}"]`))?.focus({ preventScroll: true });
      break;
    }
    case 'confirm-remove-organizer': {
      // Focus goes back to that member's row in the redrawn list.
      const name = state.admin.organizers.find(person => person.id === itemId)?.name ?? '';
      dialogOpener = null;
      state.memberFilter = { ...emptyMemberFilter };
      await update(`/api/admin/organizers/${id(itemId)}`, 'PATCH', { active: false }, `${name}님의 운영 권한을 껐어요.`);
      (main.querySelector('[data-action="grant-organizer"]') ?? main.querySelector(`.member-row[data-id="${CSS.escape(itemId)}"]`))?.focus({ preventScroll: true });
      break;
    }
    case 'copy-invitation':
      await copy(dialog.querySelector('.copy-text').value);
      break;
    case 'new-notice':
      openDialog('새 공지', noticeForm());
      break;
    case 'edit-notice':
      openDialog('공지 수정', noticeForm(state.admin.notices.find(notice => notice.id === itemId)));
      break;
    // 보관 (사용자 결정 2026-11-29): off the members' screens and its link, unpinned, kept for the organisers; 다시 공개 undoes it.
    case 'archive-notice':
    case 'restore-notice': {
      const archive = action === 'archive-notice';
      await update(`/api/admin/notices/${id(itemId)}`, 'PATCH', { published: !archive },
        archive ? '공지를 보관했어요. 회원 화면에서 내려갔어요.' : '공지를 다시 공개했어요.');
      break;
    }
    case 'reward': {
      const member = state.progress.find(person => person.id === itemId);
      await update('/api/admin/progress', 'PUT', { ...state.period, memberId: itemId, rewarded: !member.rewarded }, '콕 수령 기록을 저장했어요.');
      break;
    }
  }
}

const raw = (data, key) => String(data.get(key) ?? '');
const read = (data, key) => raw(data, key).trim();

// 투표 (FLOW.md 17, 옵션 FLOW.md 21): with 참석 투표 off the 투표 설정 is a disabled fieldset, so 마감·정원·식사 are not in data;
// the 항목 (참석 선택지 and the 불참 줄) are still sent as they stand (so turning it on again finds them), unless one is left without a name.
function buildEvent(data, form) {
  const fields = ['title', 'kind', 'date', 'time', 'endTime', 'place', 'deadline', 'notes'];
  const event = Object.fromEntries(fields.map(key => [key, read(data, key)]));
  event.voteEnabled = data.has('voteEnabled');
  event.capacity = read(data, 'capacity') === '' ? null : Number(read(data, 'capacity'));
  // No 투표 열기 칸 (FLOW.md 21): the server opens the vote when the event is published (api.mjs voteOpenOnSave).
  event.attendanceEnabled = data.has('attendanceEnabled');
  event.published = data.has('published');
  event.mealVote = data.has('mealVote');
  // The 불참 줄 (FLOW.md 17): its name, or null once it was taken out (voteNoneFrom).
  const options = voteOptionsFrom(form);
  const none = voteNoneFrom(form);
  if (event.voteEnabled || (options.every(option => option.label) && none !== '')) Object.assign(event, { voteOptions: options, voteNone: none });
  else if (!form.dataset.id) event.voteOptions = [{ label: '참석', time: '' }];
  if (!event.voteEnabled) delete event.deadline;
  return event;
}

async function doSubmit(kind, itemId, data, form) {
  switch (kind) {
    case 'login-name': {
      const name = read(data, 'name');
      if (!name) throw new RequestError('성함을 입력해 주세요.', 400);
      signIn.name = name;
      signIn.numberStep = true;
      showLoginStep('login-next');
      break;
    }
    case 'login': {
      // Everyone signs in on the same screen and stays on the address they were reading (ROLES.md 결정 2).
      let signedIn;
      loginPending = true;
      try {
        signedIn = await request('/api/login', 'POST', { name: signIn.name, credential: raw(data, 'credential') });
      } finally {
        loginPending = false;
      }
      const { user } = signedIn;
      if (!user?.id) throw new Error('로그인 권한을 확인하지 못했어요.');
      rememberName(user.name);
      state.user = user;
      dialogOpener = null;
      closeDialog({ instant: true });
      await openSignedInPage();
      break;
    }
    case 'pin': {
      // Organisers through the 운영 API, which keeps it in the 변경 기록 (worker/api.mjs organizer.pin).
      const organizer = Boolean(state.user?.organizer);
      const newPin = read(data, 'newPin');
      if (newPin !== read(data, 'confirmPin')) throw new Error(`새 ${organizer ? '번호' : 'PIN'}이 서로 달라요. 다시 확인해 주세요.`);
      const firstPin = organizer && state.user.mustChange;
      ({ user: state.user } = await request(organizer ? '/api/admin/pin' : '/api/pin', 'POST', { currentPin: raw(data, 'currentPin'), newPin }));
      if (firstPin) {
        // The 운영 메뉴 open now; the screen reloads with them.
        dialogOpener = null;
        closeDialog({ instant: true });
        await openSignedInPage();
        showMessage('내 번호를 저장했어요. 운영 메뉴가 열렸어요.');
        break;
      }
      await showSaved(organizer ? '번호를 저장했어요.' : state.user ? 'PIN을 저장했어요.' : 'PIN을 저장했어요. 새 PIN으로 다시 로그인해 주세요.');
      break;
    }
    case 'vote': {
      const { vote: saved, counts } = await request(votePath(), 'PUT', { slot: read(data, 'slot'), lunch: data.has('lunch') });
      // 불참 takes back one's guests still at 신청 (worker/api.mjs memberVote).
      if (saved?.slot === 'no') state.ownGuests.guests = state.ownGuests.guests.filter(guest => guest.status !== 'pending');
      const vote = ownAnswer(saved);
      state.vote = vote;
      // The organisers' 일정 상세 shows the counts with names, so it reloads; members (and the 카톡 vote link, #vote) see counts only.
      if (state.section === 'home' && state.homeVote) Object.assign(state.homeVote, { vote, event: { ...state.homeVote.event, counts } });
      else if (operating(state.user) && state.section !== 'vote') await loadEvent();
      else state.event.counts = counts;
      render({ voteSaved: true });
      main.querySelector('[data-form="vote"] button[type="submit"]')?.focus({ preventScroll: true });
      showMessage('응답을 저장했어요.', false, { visuallyHidden: true });
      break;
    }
    case 'event': {
      const values = buildEvent(data, form);
      const same = (key, value) => key === 'voteOptions'
        ? JSON.stringify(value) === JSON.stringify(eventSnapshot.voteOptions.map(({ key: slot, label, time }) => ({ key: slot, label, time })))
        : value === (key === 'capacity' ? eventSnapshot.capacity ?? null : eventSnapshot[key]);
      const changed = itemId && eventSnapshot?.id === itemId
        ? Object.fromEntries(Object.entries(values).filter(([key, value]) => !same(key, value)))
        : values;
      if (!Object.keys(changed).length) {
        closeDialog();
        showMessage('변경된 내용이 없어요.');
        break;
      }
      const result = await request(itemId ? `/api/admin/events/${id(itemId)}` : '/api/admin/events',
        itemId ? 'PATCH' : 'POST', changed);
      const fromHome = state.section === 'home';
      if (fromHome) {
        state.section = 'event';
        dialogOpener = null;
      }
      state.selectedEvent = result.event.id;
      if (!itemId) state.eventTab = null;
      const updated = itemId && result.event.published && !result.event.cancelled;
      await showSaved(updated ? '일정을 저장했어요. 일정 메뉴에서 변경 안내를 복사할 수 있어요.' : '일정을 저장했어요.',
        fromHome ? 'section' : '');
      writeHash();
      if (fromHome) (main.querySelector('.admin-content h1') ?? main).focus({ preventScroll: true });
      break;
    }
    case 'attendance': {
      // 출석 상세 (사용자 결정 2026-12-09): 줄서기 인정 only. 직접·대타 check the member in, as the row's 줄서기 does; 별도
      // 승인 and 해당 없음 keep the check as it is (a stored 불참 확인 reads as not checked in and is sent as such).
      const member = findRoster(itemId);
      const recognition = read(data, 'recognition') || null;
      const present = recognition === 'substitute' || recognition === 'direct' || member?.present === true ? true : null;
      await update(`${adminEventPath()}/attendance/${id(itemId)}`, 'PUT', { present, recognition }, '출석 기록을 저장했어요.');
      break;
    }
    case 'line': {
      // 줄서기 창: 직접 줄서기 or 대타 (and whom for); either checks the member in, as the server asks.
      const choice = lineChoice(form);
      if (choice.problem) {
        const error = form.querySelector('[data-line-error]');
        error.textContent = choice.problem;
        error.hidden = false;
        return;
      }
      const member = findRoster(itemId);
      await update(`${adminEventPath()}/attendance/${id(itemId)}`, 'PUT', { present: true, ...choice, shuttles: Boolean(member.shuttles) },
        `${member.name} ${choice.recognition === 'direct' ? '줄서기를' : '대타를'} 기록했어요.`);
      break;
    }
    case 'vote-override':
      await update(`${adminEventPath()}/votes/${id(itemId)}`, 'PUT', { slot: read(data, 'slot'), lunch: data.has('lunch') }, '회원 응답을 저장했어요.');
      break;
    case 'guest': {
      // 게스트 비용 (FLOW.md 23): 계좌이체 / 콕 3개 / 미납, kept in paid·transferWon·receivedShuttles. A guest left on the
      // choice it had keeps what was recorded (an older amount stays).
      const before = itemId ? state.detail.guests.find(guest => guest.id === itemId) : null;
      const pay = read(data, 'pay');
      const kept = before && guestPayOf(before) === pay;
      const guest = {
        name: read(data, 'name'), level: read(data, 'level'), invitedBy: read(data, 'invitedBy'), gender: read(data, 'gender'),
        status: read(data, 'status'),
        ...(kept ? { paid: before.paid } : guestPayFields(pay, state.detail.guestFee)),
      };
      if (itemId) guest.id = itemId;
      // A stale new tab must get a 404 on the old Worker, whose guest route ignores the payment fields.
      await update(`${adminEventPath()}/guest-records`, 'POST', guest, '게스트 정보를 저장했어요.');
      break;
    }
    case 'settlement': {
      const fields = data.has('dayShuttles') ? ['openingShuttles', 'dayShuttles', 'courtDonation']
        : data.has('openingShuttles') ? ['openingShuttles', 'addedShuttles', 'usedShuttles', 'courtDonation']
        : ['priorSingles', 'priorTubes', 'remainingSingles', 'courtDonation'];
      const settlement = Object.fromEntries(fields.map(key => [key, Number(read(data, key))]));
      settlement.confirmed = data.has('confirmed');
      // 저장하고 글 복사 (사용자 결정 2026-12-09): save, then copy the 마무리 글 made from what the server kept. The copy is
      // asked for before the save (copyWhenReady); a failed save rejects the text, so nothing is copied and run() shows why.
      let give;
      let refuse;
      const text = new Promise((resolve, reject) => { give = resolve; refuse = reject; });
      const copied = copyWhenReady(text);
      let report;
      try {
        const { settlement: kept } = await request(`${adminEventPath()}/settlement`, 'PUT', settlement);
        report = reportText({ ...state.detail, settlement: kept }, club.name);
        give(report);
      } catch (error) {
        refuse(error);
        throw error;
      }
      const done = await copied;
      await showSaved(done ? '정산 기록을 저장하고 글을 복사했어요.' : '정산 기록을 저장했어요.');
      if (!done) copyByHand(report);
      break;
    }
    case 'reset-member': {
      const { name } = await request(`/api/admin/members/${id(itemId)}/reset`, 'POST', { birthday: read(data, 'birthday') });
      await showSaved(`${name}님의 비밀번호를 초기화했어요.`);
      break;
    }
    case 'member': {
      // A changed member stays in sight: the 걸러 보기 goes back to 전체, so their row (and focus on it) is not hidden.
      state.memberFilter = { ...emptyMemberFilter };
      const profile = { name: read(data, 'name'), gender: read(data, 'gender'), grade: read(data, 'grade'), affiliation: read(data, 'affiliation'), phone: read(data, 'phone'), memo: read(data, 'memo') };
      if (itemId) {
        const original = {
          name: form.elements.namedItem('name').defaultValue.trim(),
          active: form.querySelector('select[name="active"] option[selected]').value === 'true',
          gender: form.querySelector('input[name="gender"][checked]')?.value ?? '',
          grade: form.querySelector('select[name="grade"] option[selected]')?.value ?? '',
          affiliation: form.elements.namedItem('affiliation').defaultValue.trim(),
          phone: form.elements.namedItem('phone').defaultValue.trim(),
          birthday: form.elements.namedItem('birthday').defaultValue.trim(),
          memo: form.elements.namedItem('memo').defaultValue.trim(),
        };
        const updated = { ...profile, birthday: read(data, 'birthday'), active: read(data, 'active') === 'true' };
        const changes = Object.fromEntries(Object.entries(updated).filter(([key, value]) => value !== original[key]));
        if (Object.keys(changes).length) await request(`/api/admin/members/${id(itemId)}`, 'PATCH', changes);
        // Saved (or nothing changed): back to the member's page with what the server kept. When the form was opened from
        // that page, the browser steps back to it (followAddress), so its back button goes on to 회원 관리, not to the form
        // or to the page twice.
        const saved = Object.keys(changes).length ? '저장했어요.' : '바뀐 내용이 없어요.';
        if (history.state?.memberEdit === itemId) {
          await loadMember();
          history.back();
        } else {
          await goTo('members', { memberId: itemId, refresh: true, push: false });
        }
        showMessage(saved);
      } else {
        // 역할 운영진: the new member gets the 운영 권한 right away (the same switch as 운영 권한 켜기).
        const { member } = await request('/api/admin/members', 'POST', { ...profile, birthday: read(data, 'birthday') });
        // The member is saved either way; if the 운영 권한 cannot be turned on, say so (it can be turned on from their page).
        let grant = '';
        if (read(data, 'role') === 'organizer') {
          try {
            await request(`/api/admin/organizers/${id(member.id)}`, 'PATCH', { active: true });
          } catch (error) {
            if (error.status === 401 || error.name === 'AbortError') throw error;
            grant = ` 운영 권한은 켜지 못했어요: ${error.message}`;
          }
        }
        await goTo('members');
        showMessage(`저장했어요.${grant}`);
        main.querySelector(`[data-action="edit-member"][data-id="${CSS.escape(member.id)}"]`)?.focus({ preventScroll: true });
      }
      break;
    }
    case 'notice': {
      // Saving publishes a new notice (사용자 결정 2026-11-29); an edit keeps the notice where it is (공개 or 보관).
      const kept = itemId ? state.admin.notices.find(entry => entry.id === itemId) : null;
      const notice = { title: read(data, 'title'), body: read(data, 'body'), published: kept ? kept.published : true };
      if (itemId) notice.id = itemId;
      await update('/api/admin/notices', 'POST', notice, kept && !kept.published ? '공지를 저장했어요. 보관에 그대로 있어요.' : '공지를 저장했어요.');
      break;
    }
    case 'progress':
      await loadProgress({ year: Number(read(data, 'year')), half: Number(read(data, 'half')) });
      render();
      break;
    case 'rules':
      await update('/api/admin/rules', 'PUT', {
        periods: Number(read(data, 'periods')), goal: Number(read(data, 'goal')), kinds: data.getAll('kinds'), reward: read(data, 'reward'),
        eventKinds: data.getAll('eventKinds'),
      }, '모임 규칙을 저장했어요. 반기 집계와 회원 내 기록에 바로 반영돼요.');
      break;
    // 기본 신청 정원 (환씨 결정 2026-12-10, FLOW.md 19): 정원 설정 off turns the number off, so it is not sent.
    case 'default-capacity': {
      const capacity = read(data, 'defaultCapacity');
      await update('/api/admin/default-capacity', 'PUT', { capacity: capacity === '' ? null : Number(capacity) },
        '기본 신청 정원을 저장했어요. 새 일정을 만들 때 이 숫자로 시작해요.');
      break;
    }
    case 'guest-fee': {
      const won = read(data, 'won');
      await update('/api/admin/guest-fee', 'PUT', { won: won === '' ? null : Number(won), how: read(data, 'how') },
        '게스트 비용 안내를 저장했어요. 회원 투표 화면에 바로 보여요.');
      break;
    }
    // 게스트 신청 (FLOW.md 14): the member's own guest, from the add row under 식사 함께해요 (member-label.mjs guestSection).
    case 'vote-guest': {
      const result = await request(`/api/votes/${id(itemId)}/guests`, 'POST', { name: read(data, 'name'), level: read(data, 'level') });
      await guestsChanged(itemId, result.guests, 1);
      (main.querySelector('.vote-guest-open') ?? main.querySelector('.vote-guest-remove:last-of-type') ?? main.querySelector('.vote-guests h3'))
        ?.focus({ preventScroll: true });
      showMessage(`${result.guest.name} 님을 게스트로 신청했어요.`);
      break;
    }
  }
}

// 게스트 신청 (FLOW.md 14): one's own guests and the club's 게스트 비용 ride on the own answer, so the vote screen, the 홈's
// first card and the organisers' 내 응답 all draw them with the answer (views.mjs voteResponse).
function ownAnswer(vote) {
  return vote && { ...vote, guests: state.ownGuests.guests, guestFee: state.ownGuests.guestFee };
}

// After adding or taking back a guest: the list as the server keeps it, the card's 게스트 count, and for organisers the
// 게스트 list of the 일정 상세 too.
async function guestsChanged(eventId, guests, change) {
  state.ownGuests.guests = guests;
  state.vote = ownAnswer(state.vote);
  const bump = event => event && event.id === eventId && event.counts
    && (event.counts = { ...event.counts, guests: Math.max((event.counts.guests ?? 0) + change, 0) });
  if (state.section === 'home' && state.homeVote) {
    state.homeVote.vote = state.vote;
    bump(state.homeVote.event);
  } else if (operating(state.user) && state.section !== 'vote') await loadEvent();
  else bump(state.event);
  render();
}

async function run(work, control) {
  if (busy) return;
  busy = true;
  const version = navigationVersion;
  const initialFocus = document.activeElement;
  const saved = control.disabled;
  control.disabled = true;
  const form = control.matches('button[type="submit"]') ? control.form : null;
  // A form whose fields sit elsewhere (the 게스트 add row, form="…") says what went wrong in the line named for it.
  const inline = form?.querySelector('.inline-error') ?? (form?.id ? main.querySelector(`.inline-error[data-for="${CSS.escape(form.id)}"]`) : null)
    ?? (dialog.open ? dialog.querySelector('.inline-error') : null);
  const field = form?.querySelector('#login-value');
  const code = form?.querySelector('[data-login-code]');
  const pendingStatus = form?.querySelector('.login-pending');
  const section = ['tab', 'open-event'].includes(control.dataset.action) ? main.querySelector('.admin-content') : null;
  if (code) {
    code.readOnly = true;
    control.hidden = true;
  }
  const label = control.innerHTML;
  // DESIGN.md 6: after 180ms a shuttlecock shows the wait; it leaves as soon as the answer arrives.
  const pending = setTimeout(() => {
    if (form) {
      form.setAttribute('aria-busy', 'true');
      if (pendingStatus) pendingStatus.hidden = false;
      else control.innerHTML = shuttlecockMark('shuttle-spin shuttle-inline') + (form.dataset.form === 'progress' ? '조회 중…' : '저장 중…');
      spinShuttlecocks(pendingStatus ?? control);
    } else if (section) {
      section.setAttribute('aria-busy', 'true');
      section.insertAdjacentHTML('beforeend', loader('화면을 불러오는 중이에요.', 'section-loader'));
      spinShuttlecocks(section);
    } else {
      control.setAttribute('data-pending', '');
    }
  }, 180);
  function finishPending() {
    clearTimeout(pending);
    control.removeAttribute('data-pending');
    section?.removeAttribute('aria-busy');
    section?.querySelector('.section-loader')?.remove();
    if (pendingStatus) pendingStatus.hidden = true;
    if (form?.hasAttribute('aria-busy')) {
      form.removeAttribute('aria-busy');
      if (!pendingStatus) control.innerHTML = label;
    }
  }
  if (inline) inline.hidden = true;
  field?.removeAttribute('aria-invalid');
  field?.removeAttribute('aria-describedby');
  try {
    await work();
  } catch (error) {
    finishPending();
    if (error.name === 'AbortError') return;
    if (error.status === 401 && state.user) return loginExpired();
    // 일정 창 (50대 사용자 점검 2026-12-09): under the field the refusal names and above 만들기·저장, not at the window's top.
    if (form?.dataset.form === 'event' && form.isConnected
      && window.clubFormErrors?.refused(form, error.message, window.clubEventTimes?.fieldFor(form, error.message))) return;
    if (inline?.isConnected && (form?.contains(inline) || (form?.id && inline.dataset.for === form.id) || dialog.open)) {
      inline.textContent = error.message;
      inline.hidden = false;
      if (code && (error.status === 0 || error.status >= 500)) {
        control.textContent = '다시 시도';
        control.hidden = false;
      }
      if (field && (error.status === 400 || error.status === 401 || error.status === 403)) {
        if (form.dataset.form === 'login' && error.status === 401) {
          field.value = '';
          if (code) {
            code.readOnly = false;
            updateLoginCode(code);
          }
          field.closest('.login-field').classList.add('login-rejected');
        }
        field.setAttribute('aria-invalid', 'true');
        field.setAttribute('aria-describedby', inline.id);
        field.focus({ preventScroll: true });
      } else if (!field && form?.contains(inline)) {
        // A form on the page (내 번호 정하기): back to its first field so the retry starts where the error points.
        form.querySelector('input:not([type="hidden"])')?.focus({ preventScroll: true });
      }
    } else {
      showMessage(error.message, true);
    }
  } finally {
    finishPending();
    if (code) code.readOnly = false;
    if (control.isConnected) {
      control.disabled = saved;
      // Disabling the pressed button while it worked dropped its focus; an action that redraws nothing (링크 복사) gives
      // it back, so a keyboard keeps its place.
      if (!saved && !dialog.open && initialFocus === control && document.activeElement === document.body) control.focus({ preventScroll: true });
    } else if (!dialog.open && version === navigationVersion &&
      (document.activeElement === document.body || document.activeElement === initialFocus)) {
      matchingControl(control)?.focus({ preventScroll: true });
    }
    if (version === navigationVersion) busy = false;
    if (form?.dataset.form === 'login') followAddress();
  }
}

// 당일 출석: each row saves on its own, so the next name can be tapped while the previous one is still saving.
// Only that row and the panel's counts are redrawn; a whole-screen redraw could swallow a tap that is landing.
const checking = new Set();
const checkButton = (memberId, action) => main.querySelector(`#attendance button[data-action="${action}"][data-id="${CSS.escape(memberId)}"]`);

function refreshAttendanceRow(person, action = 'mark-present') {
  const row = main.querySelector(`#attendance li[data-member="${CSS.escape(person.id)}"]`);
  if (!row) return;
  const { event, roster, guests, settlement } = state.detail;
  // 현장 참석 moves the member up to the 참석 명단; taking a walk-in's 출석 off moves them back down (사용자 결정 2026-12-09):
  // the panel is drawn again (the search and the open fold are kept) and focus stays on that member's first button.
  if (attendanceListed(person) !== !row.closest('.att-others')) {
    const focusHere = document.activeElement === document.body || row.contains(document.activeElement);
    render();
    if (focusHere) main.querySelector(`#attendance li[data-member="${CSS.escape(person.id)}"] .att-mark`)?.focus({ preventScroll: true });
    return;
  }
  const focusHere = document.activeElement === document.body || row.contains(document.activeElement);
  const holder = document.createElement('ul');
  holder.innerHTML = attendanceRow(event, person, settlement?.confirmed);
  const fresh = holder.firstElementChild;
  fresh.hidden = row.hidden;
  row.replaceWith(fresh);
  const count = main.querySelector('#att-count');
  if (count) count.textContent = attendanceCount(countEvent(roster, guests));
  const summary = main.querySelector('#att-summary');
  if (summary) summary.innerHTML = attendanceSummary(roster, guests);
  if (focusHere) fresh.querySelector(`[data-action="${action}"]`)?.focus({ preventScroll: true });
}

// 출석 toggles the check-in (unchecking it also clears 콕 2개 and a 직접·대타 줄서기); 콕 2개 and 줄서기 toggle their own
// mark and check the member in when they turn on.
function nextAttendance(member, action) {
  if (action === 'mark-shuttles') {
    const shuttles = !member.shuttles;
    return { present: shuttles ? true : member.present, recognition: member.recognition, shuttles,
      done: shuttles ? '콕 2개를 기록했어요.' : '콕 2개 표시를 취소했어요.' };
  }
  if (action === 'mark-line') {
    const recognition = member.recognition ? null : 'direct';
    return { present: recognition ? true : member.present, recognition, shuttles: Boolean(member.shuttles),
      done: recognition ? '줄서기를 기록했어요.' : '줄서기 표시를 취소했어요.' };
  }
  const present = member.present === true ? null : true;
  return { present, recognition: present === null && member.recognition !== 'approved' ? null : member.recognition,
    shuttles: present === true && Boolean(member.shuttles), done: present ? '출석을 기록했어요.' : '출석 표시를 취소했어요.' };
}

async function markAttendance(control, memberId, action) {
  const detail = state.detail;
  const member = detail?.roster.find(person => person.id === memberId);
  if (!member || checking.has(memberId)) return;
  const { present, recognition, shuttles, done } = nextAttendance(member, action);
  checking.add(memberId);
  control.disabled = true;
  // The check answers the tap at once (DESIGN.md 6 UX 점검표 17); the row is redrawn from the saved record after.
  control.setAttribute('aria-pressed', control.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
  // DESIGN.md 6: a button outside a form shows a thin progress line after 180ms.
  const pending = setTimeout(() => checkButton(memberId, action)?.setAttribute('data-pending', ''), 180);
  try {
    const { attendance } = await request(`${adminEventPath(detail.event.id)}/attendance/${id(memberId)}`, 'PUT', { present, recognition, shuttles });
    Object.assign(member, attendance);
    showMessage(`${member.name} ${done}`);
  } catch (error) {
    if (error.name === 'AbortError') return;
    if (error.status === 401 && state.user) return loginExpired();
    showMessage(error.message, true);
  } finally {
    clearTimeout(pending);
    checking.delete(memberId);
    if (state.detail === detail) refreshAttendanceRow(member, action);
  }
}

document.addEventListener('keydown', event => {
  if (!['Escape', 'Tab'].includes(event.key) || dialog.open) return;
  const profile = main.querySelector('.profile-menu[open]');
  if (!profile) return;
  if (event.key === 'Tab') {
    requestAnimationFrame(() => {
      if (profile.open && !profile.contains(document.activeElement)) profile.open = false;
    });
    return;
  }
  profile.open = false;
  profile.querySelector('summary').focus({ preventScroll: true });
});

document.addEventListener('focusin', event => {
  responsiveFocus = event.target.closest('#profile-toggle, .profile-actions button, .sidebar-user[data-action="sign-in"], .topbar [data-action="sign-in"], .topbar-menu');
});

document.addEventListener('click', event => {
  const control = event.target.closest('button[data-action]');
  const profile = main.querySelector('.profile-menu[open]');
  const fromProfile = control && profile?.contains(control);
  if (fromProfile || (profile && !profile.contains(event.target))) {
    profile.open = false;
    if (fromProfile || !event.target.closest('a[href], button, input, select, textarea, summary, [tabindex="0"]')) {
      profile.querySelector('summary').focus({ preventScroll: true });
    }
  }
  if (!control) return;
  const { action, id: itemId, tab } = control.dataset;
  if (action === 'mark-present' || action === 'mark-shuttles') {
    void markAttendance(control, itemId, action);
    return;
  }
  void run(() => {
    if (!dialog.open) dialogOpener = fromProfile ? profile.querySelector('summary') : control;
    return doAction(action, itemId, tab, control.dataset.roster);
  }, control);
});

document.addEventListener('submit', event => {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  event.preventDefault();
  if (busy) return;
  const { form: kind, id: itemId } = form.dataset;
  const data = new FormData(form);
  const control = event.submitter || form.querySelector('button[type=submit]');
  void run(() => doSubmit(kind, itemId, data, form), control);
});

function applyFilter(control) {
  const term = control.value.trim().toLocaleLowerCase('ko-KR');
  const gender = control.dataset.filter === 'progress' ? state.progressGender : 'all';
  // 회원 관리's chips (views.mjs membersScreen): 운영진, 활동 중지, 성별, 급수 and 나이대 all at once.
  const f = control.dataset.filter === 'members' ? state.memberFilter : null;
  const member = item => !f || ((!f.staff || item.dataset.staff === 'true') && (state.section === 'people' || !f.inactive || item.dataset.active === 'false')
    && (!f.gender || item.dataset.gender === f.gender) && (!f.grade || item.dataset.grade === f.grade) && (!f.age || item.dataset.age === f.age)
    && (!f.affiliation || item.dataset.affiliation === f.affiliation));
  let matches = 0;
  for (const item of main.querySelectorAll('[data-search]')) {
    const visible = (gender === 'all' || item.dataset.gender === gender) && member(item)
      && item.dataset.search.toLocaleLowerCase('ko-KR').includes(term);
    item.hidden = !visible;
    if (visible) matches++;
  }
  const empty = main.querySelector('[data-filter-empty]');
  if (empty) empty.hidden = matches > 0;
  // A name looked for may be among the folded 참석 예정이 아닌 회원.
  if (term) for (const fold of main.querySelectorAll('#attendance details')) fold.open = true;
}

// A member row's menu (views.mjs memberRowMenu) on a right click, the menu key, or a long press (500ms, kept still) on a
// phone. The tap that ends a long press does not also open the page.
let rowPress = null;
let pressedRow = null;
function openMemberMenu(row) {
  if (dialog.open || busy) return;
  const member = state.admin?.members.find(person => person.id === row.dataset.id);
  if (!member) return;
  dialogOpener = row;
  openDialog(esc(member.name), memberRowMenu(member, state.admin.organizers.some(person => person.id === member.id), state.user.id), 'action-menu-dialog');
}
main.addEventListener('contextmenu', event => {
  const row = event.target.closest('.member-row');
  if (!row) return;
  event.preventDefault();
  openMemberMenu(row);
});
main.addEventListener('pointerdown', event => {
  const row = event.target.closest('.member-row');
  if (!row || event.pointerType === 'mouse') return;
  const start = [event.clientX, event.clientY];
  // The tap that ends this press is ignored; a later tap is not (the mark clears itself, and on the next press).
  pressedRow = null;
  rowPress = { start, timer: setTimeout(() => {
    pressedRow = row;
    setTimeout(() => { if (pressedRow === row) pressedRow = null; }, 700);
    openMemberMenu(row);
  }, 500) };
});
main.addEventListener('pointermove', event => {
  if (rowPress && Math.hypot(event.clientX - rowPress.start[0], event.clientY - rowPress.start[1]) > 10) clearTimeout(rowPress.timer);
});
for (const type of ['pointerup', 'pointercancel']) main.addEventListener(type, () => rowPress && clearTimeout(rowPress.timer));
main.addEventListener('click', event => {
  if (!pressedRow || !pressedRow.contains(event.target)) return;
  pressedRow = null;
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);

main.addEventListener('change', event => {
  if (!event.target.matches('[data-progress-gender]')) return;
  state.progressGender = event.target.value;
  applyFilter(main.querySelector('[data-filter="progress"]'));
});

// toggle does not bubble: the capture phase hears 내 응답 unfold, so a save redraws it as it was.
main.addEventListener('toggle', event => {
  if (event.target.id === 'my-vote') state.myVoteOpen = event.target.open;
}, true);

// 숫자 칸 (member-label.mjs cleanNumberField): every inputmode="numeric" field and 전화번호, in the page and the dialogs, keeps
// only digits (and "-") as typed or pasted. Capture, so the 최종 잔량 and the 로그인 code below see the clean value; while
// 한글 is being composed nothing is touched, and compositionend cleans what it left.
document.addEventListener('input', event => {
  if (!event.isComposing && event.target instanceof HTMLInputElement) cleanNumberField(event.target);
}, true);
document.addEventListener('compositionend', event => {
  if (event.target instanceof HTMLInputElement && cleanNumberField(event.target)) {
    event.target.dispatchEvent(new Event('input', { bubbles: true }));
  }
}, true);

dialog.addEventListener('input', event => {
  const input = event.target;
  if (!input.hasAttribute('data-login-code')) return;
  const digits = input.value.replace(/[^0-9]/g, '');
  if (input.value !== digits) input.value = digits;
  clearLoginRejection(input);
  submitCompleteCode(input);
});

main.addEventListener('input', event => {
  const input = event.target;
  if (input.dataset.filter) applyFilter(input);
  else if (input.form?.dataset.form === 'settlement') {
    const target = input.form.querySelector('[data-stock-total]');
    if (!target) return;
    const fields = input.form.elements;
    if (fields.dayShuttles) {
      target.textContent = `${Number(fields.openingShuttles.value) + Number(fields.dayShuttles.value)}개`;
      return;
    }
    const total = Number(fields.openingShuttles.value) + Number(fields.addedShuttles.value) - Number(fields.usedShuttles.value);
    target.textContent = total < 0 ? '사용 수량을 확인해 주세요' : `${total}개`;
  }
});

// 줄서기 창: 대타 shows the list, the search narrows it (member-label.mjs lineFormInput).
dialog.addEventListener('input', lineFormInput);
dialog.addEventListener('change', lineFormInput);

for (const type of ['focusin', 'click', 'keyup', 'select']) {
  dialog.addEventListener(type, event => {
    if (event.target.hasAttribute('data-login-code')) updateLoginCode(event.target);
  });
}

dialog.addEventListener('paste', event => {
  const input = event.target;
  if (!input.hasAttribute('data-login-code') || input.readOnly || !event.clipboardData) return;
  const digits = event.clipboardData.getData('text').replace(/[\s.-]/g, '');
  event.preventDefault();
  if (!/^[0-9]{1,6}$/.test(digits)) return;
  if (digits.length === 6) input.value = digits;
  else {
    const { selectionStart, selectionEnd } = input;
    const available = 6 - input.value.length + selectionEnd - selectionStart;
    input.setRangeText(digits.slice(0, available), selectionStart, selectionEnd, 'end');
  }
  clearLoginRejection(input);
  submitCompleteCode(input);
});

function onDialogBackdrop(event) {
  if (event.target !== dialog) return false;
  if (dialog.classList.contains('mobile-navigation')) return true;
  const { top, right, bottom, left } = dialog.getBoundingClientRect();
  return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
}

dialog.addEventListener('pointerdown', event => {
  startedOnBackdrop = event.button === 0 && onDialogBackdrop(event);
});
dialog.addEventListener('pointercancel', () => { startedOnBackdrop = false; });
dialog.addEventListener('click', event => {
  if (!busy && startedOnBackdrop && onDialogBackdrop(event)) closeDialog();
  startedOnBackdrop = false;
});
dialog.addEventListener('cancel', event => {
  event.preventDefault();
  if (!busy) closeDialog();
});
dialog.addEventListener('close', () => {
  if (dialog.open) return;
  unlockDialogScroll();
  dialog.className = 'dialog';
  dialog.removeAttribute('data-motion');
  dialog.removeAttribute('data-morph');
  dialog.replaceChildren();
  const opener = dialogOpener;
  dialogOpener = null;
  const target = matchingControl(opener);
  if (target) target.focus({ preventScroll: true });
  else if (opener && document.activeElement === document.body) main.focus({ preventScroll: true });
});
// Back, forward and the links in the member screens (#event/<id>) follow the address like a menu tap, with the same
// section loader, errors and focus as run(). An answer still on its way is dropped (as on pagehide); the screen that
// opens loads what the server kept. A link brings both popstate and hashchange; the second finds the screen moving.
function followAddress() {
  // A login response can have already set the session cookie. Apply it first, then read the address the browser shows.
  if (loginPending) return;
  const { section, itemId, tab } = readHash();
  if (state.section === section && (section !== 'event' || (state.selectedEvent === itemId && state.eventTab === tab))
    && (section !== 'vote' || state.selectedEvent === itemId)
    && (section !== 'notices' || state.selectedNotice === itemId) && (section !== 'members' || (state.selectedMember === itemId && state.memberEdit === (tab === 'edit')))
    && (section !== 'people' || state.selectedPerson === itemId)) return;
  navigationVersion++;
  busy = false;
  dialogOpener = null;
  closeDialog({ instant: true });
  const control = document.createElement('button');
  Object.assign(control.dataset, { action: 'tab', id: section });
  const event = section === 'event';
  void run(() => goTo(section, {
    eventId: event || section === 'vote' ? itemId : null, noticeId: section === 'notices' ? itemId : null, memberId: section === 'members' ? itemId : null, personId: section === 'people' ? itemId : null,
    tab, push: false, list: event && !itemId,
  }), control);
}
window.addEventListener('popstate', followAddress);
window.addEventListener('hashchange', followAddress);

// The skip link moves focus without changing the address: #main-content is not an admin route.
document.querySelector('.skip-link')?.addEventListener('click', event => {
  event.preventDefault();
  document.querySelector('#main-content')?.focus();
});

desktopNavigation.addEventListener('change', event => {
  const previous = responsiveFocus;
  if (!event.matches) {
    const profile = main.querySelector('.profile-menu[open]');
    if (profile) profile.open = false;
  }
  if (!dialog.open && previous?.isConnected && !previous.getClientRects().length) {
    const target = previous.closest('.profile-menu') && !event.matches ? main.querySelector('.topbar-menu') : matchingControl(previous);
    target?.focus({ preventScroll: true });
  }
  if (!event.matches || !dialog.open || !dialog.classList.contains('admin-menu-dialog')) return;
  dialogOpener = main.querySelector('.sidebar [aria-current="page"]');
  closeDialog({ instant: true });
});

if (clubPage && club.name) {
  // A 카톡 link opens its event's vote (#event/<id>) or the notice in the shell, on the shell's own address.
  // A 카톡 vote link opens #vote/<id>: the vote as members see it, organisers included (사용자 결정 2026-11-29, readHash).
  if (sharedPath) history.replaceState(null, '', `${club.home}#${sharedPath[1] === 'vote' ? 'vote' : 'notices'}/${sharedPath[2]}`);
  showLoading(lastOperating());
  document.title = clubTitle;
  clubLink.href = club.home;
  // The logo opens this club's first screen, as the sidebar logo does: never the intro home (DESIGN.md 로고).
  brandLink.href = club.home;
  brandLink.setAttribute('aria-label', `${club.name} 모임 홈`);
  document.querySelector('#club-name').textContent = club.name;
  document.querySelector('#club-subtitle').textContent = club.subtitle;
  window.addEventListener('pagehide', clearProtectedView);
  window.addEventListener('pageshow', event => {
    if (event.persisted) void initialize();
  });
  document.addEventListener('visibilitychange', checkSession);
  // 마감 한 줄: "마감 3시간 남음" says it again every minute the page is shown, and at once when it comes back.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshDeadlines(main); });
  await initialize();
  setInterval(refreshVoteCounts, 15_000);
  setInterval(() => { if (!document.hidden) refreshDeadlines(main); }, 60_000);
} else {
  main.classList.add('narrow');
  main.innerHTML = messagePage('모임을 찾을 수 없어요', '주소를 다시 확인해 주세요.', '<a class="btn btn-secondary" href="/">콕콕콕! 모임 목록으로</a>');
}
