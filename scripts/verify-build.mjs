import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { PLATFORM_NAME, CLUBS, SHARE_IMAGE_VERSION } from '../platform/clubs.mjs';

const dist = fileURLToPath(new URL('../dist', import.meta.url));
const remote = process.argv[2] ? new URL(process.argv[2]) : null;
if (remote && !remote.pathname.endsWith('/')) remote.pathname += '/';

async function read(path = '') {
  if (!remote) return readFile(join(dist, path, !path || path.endsWith('/') ? 'index.html' : ''));
  const url = new URL(path, remote);
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, 200, url.href);
  if (path.endsWith('.png')) assert.match(response.headers.get('content-type') || '', /^image\/png\b/);
  return Buffer.from(await response.arrayBuffer());
}

const club = CLUBS.find(item => item.slug === 'suncok19');
const clubPath = `clubs/${club.slug}/`;
const catalog = (await read()).toString();
// One club address for both views, as the live club (ROLES.md 3단계); the old 운영 화면 address leads to it.
const home = (await read(clubPath)).toString();
const adminPath = clubPath + 'admin/';
const moved = (await read(adminPath)).toString();
assert(catalog.includes(PLATFORM_NAME));
assert(!catalog.includes('id="clubs"') && !catalog.includes(club.name), 'the intro home lists no clubs (PLATFORM.md)');
for (const view of ['#member', '#home']) {
  assert(catalog.includes(`href="${remote?.pathname ?? ''}${clubPath}${view}"`) ||
    (!remote && catalog.includes(`${clubPath}${view}"`)), `the demo try links open the club page at ${view}`);
}
assert.doesNotMatch(catalog, /CLUB_AUTH_PEPPER|CLUB_ADMIN_ID|CLUB_ADMIN_PIN|CLUB_ADMIN_PASSWORD|표은솔|제갈윤슬|roster/);
assert(home.includes(`<title>${club.name} · ${PLATFORM_NAME}</title>`));
assert.match(moved, new RegExp(`location\\.replace\\("[^"]*/${clubPath}" \\+ location\\.search \\+ location\\.hash\\)`), 'the old 운영 화면 address moves to the club page');
const basePath = /<meta name="platform-home" content="([^"]+)">/.exec(home)?.[1];
assert(basePath, 'the club demo links back to the directory');
assert((await read('platform.css')).length > 0);
assert(catalog.includes(`src="${basePath}shuttlecock.js"`));
assert(catalog.includes(`src="${basePath}recent-club.js"`));
assert((await read('recent-club.js')).length > 0);
assert((await read('shuttlecock.js')).length > 0);
const legacy = (await read('legacy-links.js')).toString();
let redirect;
const oldHash = '#public-vote/e-nov28';
runInNewContext(legacy, { location: { hash: oldHash, search: '', replace: target => { redirect = target; } } });
assert.equal(redirect, basePath + clubPath + oldHash);
redirect = undefined;
runInNewContext(legacy, { location: { hash: '#clubs', search: '', replace: target => { redirect = target; } } });
assert.equal(redirect, undefined);
const required = ['styles.css', 'share.css', 'flow.js', 'calendar.js', 'member-label.js', 'state.js', 'screens.js', 'share.js', 'published-shares.js', 'form-pickers.js', 'app.js'];
const runtime = new Map();
for (const file of required) {
  assert(home.includes(`="${basePath}${file}"`), `${file} is referenced by the demo`);
  const content = await read(file);
  assert(content.length > 0, `${file} is available`);
  if (file.endsWith('.js')) runtime.set(file, content.toString());
}
assert(home.includes(`src="${basePath}form-pickers.js"`));
assert(home.indexOf(`src="${basePath}published-shares.js"`) < home.indexOf(`src="${basePath}app.js"`));
assert((await read('assets/court.webp')).length > 0);
for (const file of ['styles.css', 'platform.css']) {
  const css = (await read(file)).toString();
  const urls = [...css.matchAll(/url\("(assets\/fonts\/[^"]+\.(?:woff2|ttf))"\)/g)].map(match => match[1]);
  assert.equal(urls.length, 3, `${file} references the title, body and fallback fonts`);
  await Promise.all(urls.map(async url => {
    const bytes = await read(url);
    assert.equal(bytes.subarray(0, 4).toString('hex'), url.endsWith('.woff2') ? '774f4632' : '00010000');
  }));
}

const window = { localStorage: { getItem: () => null } };
assert(home.indexOf(`src="${basePath}flow.js"`) < home.indexOf(`src="${basePath}app.js"`), 'the flow rules load before the demo');
for (const file of ['flow.js', 'calendar.js', 'member-label.js', 'state.js', 'screens.js', 'share.js']) {
  runInNewContext(runtime.get(file), { URL, window }, { filename: file });
}
assert.equal(typeof window.clubFlow.flowOrder, 'function', 'flow.js gives the demo the live flow rules');
assert.equal(typeof window.clubCalendar.calendarBlock, 'function', 'calendar.js gives the demo the live month grid');
const seed = window.clubModel.load();

// 체험 데이터 버전 (state.js dataVersion, 환씨 결정 2026-12-11): an old save (version 2, events without voteOptions, as a
// browser that tried the demo before keeps) starts over from the seed — 목요 번개 asks 참석·불참, not 선발·후발 — and is
// taken out of storage; a save of this version is kept as it is.
function loadWith(saved) {
  const store = new Map([[window.clubModel.storageKey, JSON.stringify(saved)]]);
  const sandbox = { localStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) } };
  runInNewContext(runtime.get('state.js'), { URL, window: sandbox }, { filename: 'state.js' });
  return { state: sandbox.clubModel.load(), store, model: sandbox.clubModel };
}
{
  const old = JSON.parse(JSON.stringify(seed));
  for (const event of old.events) { delete event.voteOptions; event.voteEnabled = undefined; event.earlyTime = '18:50'; event.lateTime = '19:30'; }
  old.version = 2;
  const { state, store, model } = loadWith(old);
  const flash = state.events.find(event => event.id === 'e-nov26-flash');
  assert.equal(flash.voteOptions.map(option => option.label).join(','), '참석', 'an old save starts over: 목요 번개 asks 참석·불참');
  assert.equal(store.has(model.storageKey), false, 'the old save is taken out of storage');
  assert.equal(model.dataVersion, 5);
  const kept = JSON.parse(JSON.stringify(seed));
  kept.events.find(event => event.id === 'e-nov26-flash').title = '가상 바꾼 번개';
  kept.version = model.dataVersion;
  assert.equal(loadWith(kept).state.events.find(event => event.id === 'e-nov26-flash').title, '가상 바꾼 번개', 'a save of this version is kept');
  // 체험 처음부터 다시: reset takes the save out, so the next load is the seed.
  const again = loadWith(kept);
  again.model.reset();
  assert.equal(again.store.size, 0, '체험 처음부터 다시 empties the save');
}
// 정산 개편 (FLOW.md 23): the 정산 중 example (not confirmed) is in the new form and its 이전 잔여콕 is the 합계 of the last
// confirmed 정산, which stays in the first form (낱개·타) to show how an earlier confirmed record reads.
{
  const practice = seed.events.find(event => event.id === 'e-nov23');
  const last = seed.events.find(event => event.id === 'e-nov21');
  assert.equal(practice.finalized, false);
  assert.equal(last.finalized, true);
  assert.equal(window.clubModel.settlement(last).legacy, true);
  assert.equal(practice.settlement.openingShuttles, window.clubModel.settlement(last).closingShuttles);
  assert.equal(window.clubModel.settlement(practice).closingShuttles, practice.settlement.openingShuttles + practice.settlement.dayShuttles);
}
const { linkFor } = window.clubShare;

function openDemo(suffix) {
  const address = new URL(basePath + clubPath, remote ?? 'http://localhost:4173/');
  const location = new URL(suffix(address.href), address);
  const content = { innerHTML: '', dataset: {}, querySelector: () => null };
  const app = {
    innerHTML: '', dataset: {}, addEventListener() {},
    querySelector: selector => selector === '#main-content' ? content : null,
  };
  const document = {
    addEventListener() {},
    querySelector: selector => selector === '#app' ? app : { addEventListener() {} },
  };
  const history = { replaceState: (_, __, hash) => { location.hash = hash; } };
  runInNewContext(runtime.get('app.js'), {
    location, history, document,
    window: { ...window, location, addEventListener() {}, matchMedia: () => ({ addEventListener() {} }) },
  }, { filename: 'app.js' });
  return { html: app.innerHTML + content.innerHTML, hash: location.hash };
}

const joinedVote = openDemo(address => `${oldHash}${address}#home`);
assert.equal(joinedVote.hash, oldHash, 'recover the vote from two pasted demo URLs');
assert.match(joinedVote.html, /<h1 tabindex="-1">일요 정기 운동<\/h1>/);
// 회원 보기 in the one shell: the member menus and the way back to the 일정 list (worker/public/views.mjs memberPage).
assert.match(joinedVote.html, /class="member-back"[^>]*data-route="member-events">일정<\/a>/);
for (const label of ['홈', '일정', '공지', '회원']) assert.match(joinedVote.html, new RegExp(`<span>${label}<\/span>`), `the member menu has ${label}`);
assert.doesNotMatch(joinedVote.html, /<span>회원 관리<\/span>/);
assert.match(openDemo(() => '#home').html, /<h1 class="sr-only">운영 홈<\/h1>/);
// 성별은 알약 색으로만 보이고, 성별 글자는 읽기 프로그램에만 있다(사용자 결정 2026-11-27).
assert.match(openDemo(() => '#members').html, /class="member-label" data-gender="female">[^<]+<span class="sr-only">, 여성<\/span><\/strong>/);
// 응답 명단 (사용자 결정 2026-12-09): no names on the 참석 투표 tab, only 미응답 · 응답한 buttons that open them in a dialog.
const demoPoll = openDemo(() => '#event/e-nov28/poll').html;
assert.match(demoPoll, /class="roster-open"[^>]*data-action="open-roster"[^>]*data-kind="silent"[^>]*>미응답 4명/);
assert.match(demoPoll, /data-kind="answered"[^>]*>응답한 20명/);
assert.doesNotMatch(demoPoll, /class="name-chips"|누르면 응답 변경/);
// 공지는 제목 → 날짜 → 본문 (사용자 결정 2026-12-09): the organisers' notice list reads as the notice itself.
assert.match(openDemo(() => '#notices').html, /<article class="notice-item">\s*<div class="box-top"><h2>[^]*?<\/h2>[^]*?<\/div>\s*<div class="notice-date"><time/);
// 일정 단계 화면 공통 뼈대 (사용자 결정 2026-12-09): no copy button in the poll tab, a summary atop the attendance.
assert.doesNotMatch(demoPoll, /data-action="copy-link"[^>]*>투표 링크 복사/);
assert.match(openDemo(() => '#event/e-nov23/attendance').html, /id="att-summary"[^>]*>[^]*?class="vote-total">출석 16 \/ 22명[^]*?미출석 6 · 게스트 도착 1 \/ 2[^]*?출석 16명 · 미출석 6명[^]*?미출석만 보기/);
// 출석은 운영진만, 안 누르면 불참 (사용자 결정 2026-12-09): no 결석, no 미확인 모두 결석, no ⋯ at a row's end; the name opens 출석 상세.
assert.doesNotMatch(openDemo(() => '#event/e-nov23/attendance').html, /결석|미확인 |미확인만|mark-pending-absent|icon-button" type="button" data-action="open-attendance/);
assert.match(openDemo(() => '#event/e-nov23/attendance').html, /<button class="att-name" type="button" data-action="open-attendance"/);
// 성별 choices are 남성 and 여성 only (사용자 결정 2026-11-29).
assert.match(openDemo(() => '#stats').html, /data-filter="stats-gender"[^]*?전체 성별[^]*?남성[^]*?여성<\/option>\s*<\/select>/);
for (const label of ['홈', '일정', '공지', '회원 관리', '반기 집계']) {
  assert.match(openDemo(() => '#home').html, new RegExp(`<span>${label}<\/span>`), `the organiser menu has ${label} as the live club names it`);
}
// 일정 흐름 (FLOW.md): the demo home holds the first of the 진행 중인 일정 in the 지금 할 일 card and links the remaining
// count to 일정; the member home bundles the votes still to answer.
const demoHome = openDemo(() => '#home').html;
// 운영 홈 윗부분 (환씨 결정 2026-12-10): TODAY and the date, then the 마감 임박 · 투표 중 · 마무리 중 tiles to the 일정 boxes
// (환씨 결정 2026-12-11: 마감 임박 and 투표 중 open 투표 중, 마무리 중 opens 마무리할 일정; each tile carries the tag).
assert.match(demoHome, /<section class="home-today" aria-label="오늘"><span class="today-label">TODAY<\/span><p class="home-today-date">\d+월 \d+일 \([일월화수목금토]\)<\/p>/);
assert.equal([...demoHome.matchAll(/<a class="home-tile" href="#events" data-route="events" data-box="(\w+)"><span class="home-tile-name"><span class="stage-tag" data-box="(\w+)">/g)].map(match => match.slice(1).join(':')).join(), 'voting:soon,voting:voting,wrapup:wrapup');
// 일정 탭 상자 (환씨 결정 2026-12-11): four at most, in order, their heads words without a tag; the rows' grey line starts
// with the tag, except in 오늘.
const demoEvents = openDemo(() => '#events').html;
const boxHeads = [...demoEvents.matchAll(/<h2 id="box-(\w+)-title">([^<]*)<\/h2>/g)].map(match => `${match[1]}:${match[2]}`);
const boxOrder = ['today:오늘', 'voting:투표 중', 'wrapup:정산할 일정', 'upcoming:다가오는 일정'];
assert(boxHeads.length >= 2 && boxHeads.every((head, index) => index === 0 || boxOrder.indexOf(head) > boxOrder.indexOf(boxHeads[index - 1])) && boxHeads.every(head => boxOrder.includes(head)), `the 일정 boxes: ${boxHeads}`);
// 묶음 머리는 흰 상자 밖, 줄은 제목 / 날짜 시간 · 장소 / 남은 시간이 든 딱지 (환씨 결정 2026-12-11), 미응답 없음.
assert.match(demoEvents, /<section class="event-group" id="box-voting"[^>]*><header class="event-box-head"><h2 id="box-voting-title">투표 중<\/h2><span class="event-box-count">\d+개<\/span><\/header>\s*<div class="event-box"><ul class="event-list">/);
assert.match(demoEvents, /<span class="event-when"><time datetime="[^"]+">[^<]+<\/time>&nbsp;· [^<]+<\/span><small><span class="stage-tag" data-box="(soon|voting)">(마감 임박|투표 중)<span class="tag-dot"> · <\/span>\d+(일|시간|분) 남음<\/span><\/small>/);
// 줄 단순화 (FLOW.md 22): the tag alone on the third line — no 마무리 단계 after it, no 투표 없음 tag in the list.
assert.match(demoEvents, /data-box="wrapup">정산 중<span class="tag-dot"> · <\/span>\d+일 지남<\/span><\/small>/);
assert.doesNotMatch(demoEvents, /(출석 체크|정산 기록|정산 확정) 전|참석 \d+명 · 불참 \d+명/);
assert.doesNotMatch(demoEvents, /data-box="novote"/);
assert.doesNotMatch(demoEvents, /미응답 \d+명/);
assert.doesNotMatch(demoEvents, /data-box="(planned|draft)">(예정|준비 중)/);
// 회원 화면 (환씨 결정 2026-12-11): only 마감 임박, 투표 중 and 투표 마감, first on the row's grey line; no 운영 state.
for (const hash of ['#member', '#member-events']) {
  const page = openDemo(() => hash).html;
  const tags = [...page.matchAll(/class="stage-tag" data-box="(\w+)"/g)].map(match => match[1]);
  assert(tags.length && tags.every(tag => ['soon', 'voting', 'closed'].includes(tag)), `${hash} tags: ${tags}`);
  assert.equal([...page.matchAll(/<span class="member-record-meta member-record-parts"><span><span class="record-tag"><span class="stage-tag"/g)].length, tags.length, `${hash} puts each tag first on the grey line`);
  assert.doesNotMatch(page, /member-record-parts"><span>(?:(?!<\/a>)[^])*?<span>마감 \d+월/, `${hash} rows have no 마감 date line`);
}
assert.match(demoHome, /data-action="open-event">[^]*?새 일정 만들기<\/button>/);
// The 운영 홈's first card is the members' vote card (사용자 요청 2026-11-29).
assert.match(demoHome, /<div id="home-now">\s*<article class="public-share-card vote-card" aria-labelledby="member-next-title">/);
assert.match(demoHome, /<div id="home-flows"><div class="home-flows"><a class="event-link" href="#events" data-route="events"><span><strong>다른 일정<\/strong><\/span><small>\d+개<\/small><svg[^]*?<\/svg><\/a><\/div><\/div>/);
for (const gone of ['class="featured"', 'poll-dashboard', 'dashboard-metrics']) assert(!demoHome.includes(gone), `the home no longer draws ${gone}`);
// The member home shares the live member home's markup and stylesheet (worker/public/views.mjs homeScreen).
const memberHome = openDemo(() => '#member').html;
assert.match(memberHome, /<h2 id="member-waiting">응답할 투표 \d+개<\/h2>/);
// Its first card is the vote itself (사용자 요청 2026-11-29), answered in place as on the vote screen.
for (const marker of ['public-share-card vote-card" aria-labelledby="member-next-title"', 'data-form="public-vote" data-id="e-nov26-flash"', 'member-records', 'data-route="public-vote/e-nov28"']) {
  assert(memberHome.includes(marker), `the demo member home uses ${marker}`);
}
// 일정 (DESIGN.md 5, 사용자 요청 2026-11-29): both 일정 lists are 계획된 일정 n개 with the 달력 button over the rows; the
// month opens in a dialog (its grid is checked in worker/calendar.test.mjs).
for (const hash of ['#events', '#member-events']) {
  const page = openDemo(() => hash).html;
  assert.match(page, /<h2 id="calendar-list-title">계획된 일정 \d+개<\/h2><button type="button" class="icon-button calendar-open" data-action="calendar-open" aria-haspopup="dialog"/, `${hash} offers the 달력 dialog`);
  assert(!page.includes('class="calendar"'), `${hash} keeps the month grid off the page`);
}
assert(home.includes(`href="${basePath}share.css"`));
// 뒤로 자리 (사용자 결정 2026-12-09): on every screen with 뒤로 it is right under the header, the next block 24px below. It
// is the first thing in 일정's line under the header (.topbar-sub) or in the page (.plain-page, .member-page), and the one
// rule in share.css puts it there; screens without it keep their top room.
for (const hash of ['#event/e-nov28', '#event/e-nov28/attendance', '#members/m3', '#members/m3/edit', '#member-people/m3', '#public-vote/e-nov28', '#public-notice/n-schedule']) {
  const page = openDemo(() => hash).html;
  const backs = page.match(/class="member-back"/g) ?? [];
  assert.equal(backs.length, 1, `${hash} has one 뒤로`);
  assert.match(page, /<div class="(?:topbar-sub|plain-page[^"]*|public-share-page member-page)">\s*(?:<a|<button type="button") class="member-back"/, `${hash} opens with 뒤로 right under the header`);
}
const shareCss = (await read('share.css')).toString();
assert(shareCss.includes('.main-content:has(> :is(.plain-page, .member-page) > .member-back:first-child) { padding-top: 0; }'), '뒤로 drops the content area\'s top room');
assert.match(shareCss, /@media \(min-width: 701px\) \{\s*\.topbar-sub:has\(> \.member-back\), \.main-content:has\(> :is\(\.plain-page, \.member-page\) > \.member-back:first-child\) \{ padding-top: var\(--space-32\); \}/, 'on a wide screen 뒤로 keeps 32px above it, level with the side menu\'s mark');
assert(shareCss.includes(':is(.plain-page, .member-page) > .member-back:first-child { margin-bottom: calc(var(--space-24) - var(--stack-gap)); }'), 'the block after 뒤로 starts 24px below it');
assert.match(openDemo(() => '#public-vote/').html, /공유 내용을 찾을 수 없어요/);

for (const [kind, id, title] of [
  ['vote', 'e-nov28', '일요 정기 운동'],
  ['notice', 'n-schedule', '일요모임 이용 안내'],
]) {
  const oldPath = `share/${kind}/${id}/`;
  const path = clubPath + oldPath;
  const html = (await read(path)).toString();
  assert.equal((await read(oldPath)).toString(), html, 'legacy address returns the same preview');
  const head = /<head>([\s\S]+?)<\/head>/.exec(html)?.[1];
  assert(head, `${path} has a head element`);
  const og = Object.fromEntries(
    Array.from(head.matchAll(/<meta property="og:([\w:]+)" content="([^"]+)">/g), ([, name, value]) => [name, value]),
  );
  assert(og.title.includes(title), `${path} OG title`);
  assert(og.description.length > 0, `${path} OG description`);
  const canonical = new URL(og.url);
  assert(canonical.pathname.endsWith('/' + path));
  assert.equal(og.site_name, PLATFORM_NAME);
  const clubBase = new URL('../../../', canonical);
  const base = new URL('../../', clubBase);
  if (remote) assert.equal(base.href, remote.href);
  assert(head.includes(`<link rel="canonical" href="${og.url}">`));
  assert(head.includes(`href="${base.pathname}styles.css"`));
  assert(head.includes(`href="${base.pathname}share.css"`));

  const imagePath = `assets/kakao-${kind}.png`;
  assert.equal(og.image, new URL(`${imagePath}?v=${SHARE_IMAGE_VERSION}`, base).href);
  const png = await read(imagePath);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), Number(og['image:width']));
  assert.equal(png.readUInt32BE(20), Number(og['image:height']));
  assert.equal(og['image:width'], '1200');
  assert.equal(og['image:height'], '630');
  const demoHash = `#public-${kind}/${id}`;
  assert(html.includes(`href="${clubBase.pathname}${demoHash}"`));
  assert.doesNotMatch(html, /<script\b|<form\b|김서윤|localStorage/);

  const records = kind === 'vote' ? seed.events : seed.notices;
  const item = records.find(record => record.id === id);
  window.location = new URL('#home', clubBase);
  const localHref = new URL(demoHash, clubBase).href;
  delete window.clubPublishedShares;
  assert.equal(linkFor(kind, item).href, localHref);
  assert.equal(linkFor(kind, item).published, false);

  runInNewContext(runtime.get('published-shares.js'), { window }, { filename: 'published-shares.js' });
  const published = base.protocol === 'https:';
  const stockLink = linkFor(kind, item);
  assert.equal(stockLink.href, published ? og.url : localHref);
  assert.equal(stockLink.published, published);
  assert.doesNotMatch(runtime.get('published-shares.js'), /김서윤|roster|votes|attendance/);
  const publicFields = kind === 'vote'
    ? ['title', 'date', 'time', 'endTime', 'place', 'deadline', 'deadlineTime', 'voteEnabled', 'voteOptions', 'notes', 'pollOpen', 'finalized']
    : ['title', 'date', 'body'];
  for (const field of publicFields) {
    const changed = Array.isArray(item[field]) ? item[field].map((option, index) => index ? option : { ...option, label: option.label + '!' })
      : typeof item[field] === 'boolean' ? !item[field] : item[field] + '!';
    const modified = { ...item, [field]: changed };
    const link = linkFor(kind, modified);
    assert.equal(link.href, localHref, `${kind} modified ${field} uses local preview`);
    assert.equal(link.published, false);
  }
  const otherItem = records.find(record => record.id !== id);
  assert.equal(linkFor(kind, otherItem).published, false);

  const helpers = { escape: String, icon: () => '', dateLabel: window.clubModel.dateLabel };
  const dialog = window.clubShare.renderShare({ kind, id }, seed, helpers);
  assert(dialog.includes(`value="${stockLink.href}"`));
  assert(dialog.includes(published ? '카카오톡 공유용 예시 링크' : '이 브라우저 미리보기 링크'));
  console.log(`Verified ${og.url}: HTML head, OG PNG 1200×630, share dialog, modified-record fallback.`);
}
console.log('Verified demo routes and runtime assets.');
