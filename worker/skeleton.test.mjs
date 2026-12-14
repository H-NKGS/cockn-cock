import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { loadingKind, shellSkeleton } from './public/skeleton.mjs';

const body = html => /<div class="main-content admin-content">([\s\S]*?)<\/div>\s*<div class="tab-bar"/.exec(html)[1];
const kinds = ['home', 'event-list', 'event', 'notices', 'members', 'progress', 'rules',
  'member-home', 'member-events', 'member-vote', 'member-notices', 'notice', 'record'];

// Each address opens the skeleton of the screen it will show (DESIGN.md 6 로딩), for a member and for an organiser:
// 공지·회원 관리·반기 집계·모임 규칙 each have their own (환씨 2026-12-15), not one shared list.
test('the skeleton follows the address and the role', () => {
  const member = {
    '': 'member-home', '#home': 'member-home', '#event': 'member-events', '#event/e1': 'member-vote',
    '#notices': 'member-notices', '#notices/n1': 'notice', '#record': 'record', '#people': 'members', '#people/p1': 'record',
  };
  const organiser = {
    '': 'home', '#home': 'home', '#event': 'event-list', '#event/e1': 'event', '#event/e1/attendance': 'event',
    '#notices': 'notices', '#notices/n1': 'notice', '#record': 'record', '#members': 'members', '#progress': 'progress', '#rules': 'rules',
  };
  for (const [hash, kind] of Object.entries(member)) assert.equal(loadingKind(hash, false), kind, `member ${hash}`);
  for (const [hash, kind] of Object.entries(organiser)) assert.equal(loadingKind(hash, true), kind, `organiser ${hash}`);
  // A section only an organiser has opens its own screen even before the role is known.
  assert.equal(loadingKind('#progress', false), 'progress');
});

test('every kind has its own body, and the first paint is the bare shell', () => {
  const bodies = kinds.map(kind => body(shellSkeleton(kind, true)));
  for (const [index, html] of bodies.entries()) assert(html.trim(), `${kinds[index]} has a body`);
  assert.equal(new Set(bodies).size, kinds.length, 'no two screens share a skeleton');
  assert.equal(body(shellSkeleton()), '');
  // The menu bars follow the role: four for a member, seven with the 운영 권한.
  assert.equal(shellSkeleton('member-home').match(/sk-nav-item/g).length, 4);
  assert.equal(shellSkeleton('home', true).match(/sk-nav-item/g).length, 7);
  // Only shapes: hidden from screen readers and out of reach of taps and Tab.
  assert.match(shellSkeleton('home', true), /<div class="admin-app admin-skeleton" aria-hidden="true" inert>/);
});

// 실제 화면과 같은 틀 (환씨 2026-12-15): each body is the real screen's markup with its classes, words as bars in the real
// text elements; scripts/skeleton-check.mjs measures the blocks against the screen in a browser.
test('each skeleton is built from the real screen’s blocks', () => {
  const has = (kind, ...parts) => { for (const part of parts) assert(shellSkeleton(kind, true).includes(part), `${kind}: ${part}`); };
  // 운영 홈: TODAY, the three state tiles, 새 일정 만들기, the vote card — not the old 지금 할 일 panel and its steps.
  has('home', 'class="home-today"', 'class="home-tiles"', 'class="btn btn-secondary home-new"', 'class="public-share-card vote-card"', 'class="home-flows"');
  assert.equal(shellSkeleton('home', true).match(/class="home-tile"/g).length, 3);
  assert.doesNotMatch(shellSkeleton('home', true), /sk-steps|sk-now|sk-row/);
  // 일정: + 새 일정 in the top bar's second line, 계획된 일정 with the 달력 button, a box's head over its white box of rows.
  has('event-list', 'class="topbar-sub"', 'class="icon-button calendar-open"', 'class="event-box-head"', 'class="event-box"', 'class="event-when"');
  // 일정 하나: ← 일정, the head card with its tag, title and facts, the three tabs, the 참석 투표 box.
  has('event', 'class="member-back"', 'class="event-head stage-card"', 'class="event-facts"', 'class="tabs"', 'class="vote-box stage-card"');
  assert.equal(body(shellSkeleton('event', true)).match(/<nav class="tabs">([\s\S]*?)<\/nav>/)[1].match(/<button/g).length, 3);
  has('notices', 'class="list-tools"', 'class="notice-list"', 'class="notice-item"', 'class="notice-date"');
  has('members', 'class="search-add"', 'class="filter-chips"', 'class="event-link member-row"');
  has('progress', 'class="progress-period"', 'class="form-actions"', 'class="progress-filters"');
  has('rules', 'class="form rules-form"', 'class="rule-choices"');
  has('member-home', 'class="today-line"', 'class="public-share-card vote-card"', 'class="member-records"');
  has('member-events', 'class="calendar-other-dates"', 'class="member-record-link"');
  has('member-vote', 'class="member-back"', 'class="public-share-card vote-card"', 'class="public-choice-list"');
  has('member-notices', 'class="member-records"');
  has('notice', 'share-art--notice', 'class="public-share-body"');
  has('record', 'class="member-page-title"', 'class="member-person-facts"', 'member-record-card');
  // + 회원 추가 only with the 운영 권한 (a member's 회원 list has none).
  assert.match(shellSkeleton('members', true), /btn-icon/);
  assert.doesNotMatch(shellSkeleton('members', false), /btn-icon/);
  // Words are bars (in the CSP's way: classes, no style attributes).
  assert.doesNotMatch(shellSkeleton('home', true), /style=/);
});

test('the top bar and the tab bar stand as the real ones once the club is known', () => {
  const tabs = ['홈', '일정', '공지', '회원 관리'].map(title => ({ title, icon: '<svg></svg>' }));
  const html = shellSkeleton('notices', true, { name: '썬콕19', menu: '<svg class="menu-icon"></svg>', tabs });
  assert.match(html, /<span class="topbar-brand"><img class="brand-mark"[^>]*><strong>썬콕19<\/strong><\/span>/);
  assert.match(html, /<div class="tab-bar" data-current="2"><span class="tab-bar-mark"><\/span>/);
  assert.equal(html.match(/class="tab-bar-name"/g).length, 4);
  // 반기 집계 is not one of the four: no lit tab. A member's 내 기록 lights 회원.
  assert.doesNotMatch(shellSkeleton('progress', true, { name: 'x', tabs }), /data-current/);
  assert.match(shellSkeleton('record', false, { name: 'x', tabs }), /data-current="3"/);
  // app.mjs hands the club to the skeleton (views.mjs loadingPage builds the name, menu and tabs).
  const app = readFileSync(new URL('public/app.mjs', import.meta.url), 'utf8');
  assert.match(app, /loadingPage\(loadingKind\(location\.hash, organiser\), organiser, undefined, club\)/);
});

// The CSS keeps a bar the height of its line, so a tag or a button sized by its words keeps the real size.
test('a word bar takes its line’s height', () => {
  const css = readFileSync(new URL('public/live.css', import.meta.url), 'utf8');
  assert.match(css, /\.sk-t \{[^}]*border-block-width: calc\(\(1lh - \.78em\) \/ 2\);[^}]*background-clip: padding-box;/);
  assert.match(css, /\.admin-skeleton :is\(\.stage-tag, \.today-label\) \{ background: none;/);
});
