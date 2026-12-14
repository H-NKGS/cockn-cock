// 로딩 스켈레톤 대조 (환씨 2026-12-15): the skeleton a screen loads with (worker/public/skeleton.mjs) must stand where the
// screen will, so the change from loading to the screen does not jump. For each screen, as an organiser and as a member,
// at 390 and 360px in a touch phone profile, this opens the real screen on a running live app, reads where its main blocks
// start (the first card, the first row, the buttons that do not depend on the data), then draws the same address's
// skeleton (views.mjs loadingPage, as app.mjs does) in its place and reads the same blocks. A block more than
// --tolerance px (12) away fails. Run after `npm run live:build` with the app running (npm run live:dev) and two saved
// sessions (Playwright storageState): an organiser's and a member's.
//   npm run skeleton:check -- --live http://127.0.0.1:8787/clubs/suncok19/ --state organiser.json --member-state member.json
// It needs Playwright with a Chromium (not a dependency of this repository; present on the Claude Code cloud machines),
// and at least one event and one notice in the club.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch {
  console.log('skeleton-check: Playwright is not installed here; skipped.');
  process.exit(process.env.SKELETON_REQUIRED ? 1 : 0);
}

const args = process.argv.slice(2);
const option = name => { const at = args.indexOf(name); return at < 0 ? '' : args[at + 1]; };
const live = option('--live');
const states = { organiser: option('--state'), member: option('--member-state') };
const widths = (option('--widths') || '390,360').split(',').map(Number);
const tolerance = Number(option('--tolerance') || 12);
const only = option('--only');
if (!live || !states.organiser || !states.member) {
  console.log('skeleton-check: --live URL --state organiser.json --member-state member.json are needed.');
  process.exit(1);
}

// The blocks compared on every screen: the top bar's name and the tab bar.
const shell = ['.topbar-brand', '.tab-bar'];
// Each screen: who opens it, its address (an item: the first one its list opens), and its blocks. Blocks inside a card
// whose height follows the data (the 투표하기 button under the 정원 안내 and the choices) are not compared; the card's
// own top and its head are.
const screens = [
  ['organiser', 'home', '#home', ['.home-today', '.home-today-date', '.home-tiles', '.home-new', '#home-now .public-share-card', '#home-now .public-story-head h2']],
  ['organiser', 'event-list', '#event', ['.topbar-sub .btn', '.calendar-other-dates > .list-tools', '.event-box-head', '.event-box', '.event-box .event-link']],
  ['organiser', 'event', '#event>[data-action=open-event]', ['.topbar-sub .member-back', '.event-head', '.event-head h1', '.event-facts', '.tabs', '.vote-box']],
  ['organiser', 'notices', '#notices', ['.plain-page > .list-tools', '.list-tools .btn', '.notice-list', '.notice-item .notice-date', '.preserve-lines']],
  ['organiser', 'members', '#members', ['.search-add', '.search-add .btn-icon', '.filter-chips', '.plain-page > .event-list', '.member-row']],
  ['organiser', 'progress', '#progress', ['.plain-page > .list-tools', '.list-tools .btn', '.progress-period .form-grid', '.form-actions .btn', '.progress-list .list-tools', '.progress-filters']],
  ['organiser', 'rules', '#rules', ['.rules-form .form-grid', '.rules-form .form-field + .form-field', '.rule-choices']],
  ['member', 'member-home', '#home', ['.today-line', '.vote-card', '.vote-card .public-story-head h2', '.vote-card .public-form-note']],
  ['member', 'member-events', '#event', ['.member-list', '.calendar-other-dates > .list-tools', '.member-record', '.member-record .event-when']],
  ['member', 'member-vote', '#event>.member-record-link', ['.member-back', '.vote-card', '.vote-card .public-story-head h1', '.vote-card .public-form-note']],
  ['member', 'member-notices', '#notices', ['.member-list', '.member-list h1', '.member-record']],
  ['member', 'notice', '#notices>.member-record-link', ['.member-back', '.public-share-card', '.public-story-head h1', '.public-share-body']],
  ['member', 'members', '#people', ['.search-add', '.filter-chips', '.plain-page > .event-list']],
  ['member', 'record', '#record', ['.member-back', '.member-page-title', '.member-person-facts', '.member-record-card']],
];

// Where each block starts (its top, in the page), and the left of the shell's blocks; null when the screen has none.
const measure = (page, selectors) => page.evaluate(list => list.map(selector => {
  const node = document.querySelector(`#main ${selector}`);
  if (!node) return null;
  const box = node.getBoundingClientRect();
  return { top: Math.round(box.top + scrollY), left: Math.round(box.left), height: Math.round(box.height) };
}), selectors);

const results = [];
const browser = await playwright.chromium.launch();
try {
  for (const width of widths) {
    for (const role of ['organiser', 'member']) {
      const context = await browser.newContext({ ...playwright.devices['iPhone 13'], viewport: { width, height: 740 }, screen: { width, height: 844 }, storageState: states[role] });
      const page = await context.newPage();
      page.setDefaultTimeout(6000);
      for (const [who, kind, address, blocks] of screens) {
        if (who !== role || (only && only !== kind)) continue;
        const [hash, opener] = address.split('>');
        // A fresh load each time (a hash change alone would keep the screen before it until the new one draws).
        await page.goto('about:blank');
        await page.goto(new URL(hash, live).href);
        await page.waitForSelector('#main .main-content:not(.loading-center) > :not(.admin-skeleton)', { state: 'attached' });
        await page.waitForLoadState('networkidle');
        if (opener) {
          await page.locator(`#main ${opener}`).first().click();
          await page.waitForLoadState('networkidle');
          await page.waitForTimeout(400);
        }
        await page.evaluate(() => window.scrollTo(0, 0));
        const selectors = [...shell, ...blocks];
        const real = await measure(page, selectors);
        // The skeleton app.mjs would draw for this address and role (showLoading), in the same page and width.
        const drawn = await page.evaluate(async ([operating]) => {
          const base = document.querySelector('script[type=module][src$="app.mjs"]').src.replace(/app\.mjs$/, '');
          const [{ loadingKind }, { loadingPage }] = await Promise.all([import(`${base}skeleton.mjs`), import(`${base}views.mjs`)]);
          const kind = loadingKind(location.hash, operating);
          const name = document.querySelector('.topbar-brand strong')?.textContent ?? '';
          document.querySelector('#main').innerHTML = loadingPage(kind, operating, undefined, { name });
          document.querySelector('#main .loading-center')?.remove();
          window.scrollTo(0, 0);
          return kind;
        }, [role === 'organiser']);
        const skeleton = await measure(page, selectors);
        const problems = [];
        if (drawn !== kind) problems.push(`스켈레톤 종류 ${drawn} ≠ ${kind}`);
        selectors.forEach((selector, index) => {
          const [a, b] = [real[index], skeleton[index]];
          if (!a) return problems.push(`실제 화면에 ${selector} 없음`);
          if (!b) return problems.push(`스켈레톤에 ${selector} 없음`);
          if (Math.abs(a.top - b.top) > tolerance) problems.push(`${selector} 위 ${a.top} vs ${b.top}`);
          if (shell.includes(selector) && Math.abs(a.left - b.left) > tolerance) problems.push(`${selector} 왼쪽 ${a.left} vs ${b.left}`);
        });
        const worst = Math.max(0, ...selectors.map((_, index) => real[index] && skeleton[index] ? Math.abs(real[index].top - skeleton[index].top) : 0));
        results.push({ width, role, kind, ok: !problems.length, note: problems.join(', ') || `최대 ${worst}px` });
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
}

for (const { width, role, kind, ok, note } of results) console.log(`${width}px\t${role === 'organiser' ? '운영진' : '회원'}\t${kind}\t${ok ? '맞음' : '어긋남'}\t${note}`);
const passed = results.filter(result => result.ok).length;
console.log(`skeleton-check: ${passed}/${results.length} 맞음 (허용 ±${tolerance}px)`);
process.exit(passed === results.length && results.length ? 0 : 1);
