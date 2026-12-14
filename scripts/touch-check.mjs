// 터치로 고르기 점검 (환씨 실기기 보고 2026-12-11): every 고르기 칸 of the club forms is pressed the way a phone does it
// (Playwright's touchscreen.tap on the spot, in a touch-enabled phone profile at 390 and 360px), never locator.click, and
// must change the value it stands for. Run after `npm run build`:
//   npm run touch:check                       the 가상 체험 (dist), every form below
//   npm run touch:check -- --live URL --state FILE   the same forms on a running live app (a saved 운영진 session)
// It needs Playwright with a Chromium (not a dependency of this repository; present on the Claude Code cloud machines).
// WebKit is used when it is installed (TOUCH_BROWSER=webkit); a real iPhone stays a check by hand (OPERATIONS.md).
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch {
  console.log('touch-check: Playwright is not installed here; skipped.');
  process.exit(process.env.TOUCH_REQUIRED ? 1 : 0);
}

const args = process.argv.slice(2);
const option = name => { const at = args.indexOf(name); return at < 0 ? '' : args[at + 1]; };
const live = option('--live');
const state = option('--state');
const widths = (option('--widths') || '390,360').split(',').map(Number);
const only = option('--only');

// The 가상 체험 is served from dist as GitHub Pages would.
const root = fileURLToPath(new URL('../dist/', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
async function serve() {
  const server = createServer(async (request, response) => {
    try {
      let path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
      let file = join(root, path);
      if ((await stat(file).catch(() => null))?.isDirectory()) file = join(file, 'index.html');
      const body = await readFile(file);
      response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
      response.end(body);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  return { server, base: `http://127.0.0.1:${server.address().port}/` };
}

const results = [];
const record = (width, form, name, outcome, note = '') => results.push({ width, form, name, outcome, note });

async function phone(browser, width) {
  const device = playwright.devices['iPhone 13'];
  const context = await browser.newContext({
    ...device, viewport: { width, height: 740 }, screen: { width, height: 844 },
    ...(live && state && { storageState: state }),
  });
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  page.on('pageerror', error => record(width, 'page', 'error', 'fail', error.message));
  return { context, page };
}

// A finger on the middle of what is seen of it.
async function tap(page, locator, wait = 300) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error('not on screen');
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(wait);
}

// 칸 아래 펼치는 패널 (환씨 실기기 재보고 2026-12-13): the open list, calendar or hours and minutes.
const openPopup = page => page.locator('.picker-popup:not([hidden])');
async function inView(page, locator) {
  const box = await locator.boundingBox();
  const { width, height } = page.viewportSize();
  return box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width + 0.5 && box.y + box.height <= height + 0.5;
}
// The native field a 고르기 칸 stands for, read in the page (it is hidden, so not through a locator).
const nativeValue = (trigger) => trigger.evaluate(button => {
  const field = button.closest('.form-picker').previousElementSibling;
  return field.type === 'checkbox' ? String(field.checked) : field.value;
});

// One 고르기 칸: open with a tap, choose something else with taps, see the value change and the list close.
async function picker(page, trigger) {
  const before = await nativeValue(trigger);
  // A 항목 줄's 이름 칸 stays where it was beside its time when the panel opens (환씨 실기기 확인 2026-12-13).
  const beside = () => trigger.evaluate(button => {
    const name = button.closest('.vote-option')?.querySelector('[data-option-label]');
    return name ? Math.round(name.getBoundingClientRect().top - button.getBoundingClientRect().top) : null;
  });
  const besideBefore = await beside();
  await tap(page, trigger);
  const popup = openPopup(page);
  if (!await popup.count()) return ['fail', '탭해도 열리지 않음'];
  // WebKit disabled or shut a popover in the 창's <label> (2026-12-13): the panel is in the page, outside any label, no popover.
  const shape = await popup.evaluate(panel => panel.closest('label') ? '패널이 <label> 안에 있음'
    : panel.hasAttribute('popover') || document.querySelector('[popover]') ? 'popover로 열림'
    : getComputedStyle(panel).position === 'fixed' ? '패널이 칸을 떠나 떠 있음' : '');
  if (shape) { await page.keyboard.press('Escape'); return ['fail', shape]; }
  // Under the whole row, as wide as the form; its title on one line; the 이름 칸 beside a 항목 time not moved.
  const layout = await popup.evaluate(panel => {
    // The form's width: the box its rows stand in (the fields' grid, the 항목 list, or the form's own body), not the cell.
    const box = panel.closest('.vote-option-list') ?? panel.parentElement;
    const style = getComputedStyle(box);
    const inner = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    if (panel.closest('.form-picker')) return '패널이 칸 안에 갇힘';
    const width = panel.getBoundingClientRect().width;
    const title = panel.querySelector('.picker-heading > strong');
    const tall = title.getBoundingClientRect().height > parseFloat(getComputedStyle(title).fontSize) * 2;
    return Math.abs(width - inner) > 1 ? `패널 폭 ${Math.round(width)}px ≠ 폼 폭 ${Math.round(inner)}px` : tall ? `제목이 한 줄이 아님 (${title.textContent})` : '';
  });
  if (layout) { await page.keyboard.press('Escape'); return ['fail', layout]; }
  if (besideBefore !== null && await beside() !== besideBefore) { await page.keyboard.press('Escape'); return ['fail', '패널을 열자 같은 줄의 이름 칸이 움직임']; }
  if (!await inView(page, popup)) return ['fail', '목록이 화면 밖으로 나감'];
  const options = popup.locator('.picker-option:enabled:not([aria-pressed=true])');
  if (await options.count()) {
    await tap(page, options.last());
  } else {
    // 날짜와 시간을 함께 고르는 칸 (실사용 투표 마감, 환씨 2026-12-13): two steps. With a value the 달력 opens folded to
    // "12월 20일 (일) · 바꾸기" and 적용 is in sight without scrolling; 바꾸기 opens the 달력 and hides the 버튼판, a day folds it.
    const change = popup.locator('.picker-date-change');
    if (await change.count()) {
      const apply = popup.getByRole('button', { name: '적용', exact: true });
      if (before && (!await apply.isVisible() || !await inView(page, apply))) { await page.keyboard.press('Escape'); return ['fail', '값이 있는데 적용 버튼이 스크롤 없이 보이지 않음'] }
      if (before && await popup.locator('.picker-days').isVisible()) { await page.keyboard.press('Escape'); return ['fail', '값이 있는데 달력이 펼쳐져 열림'] }
      if (await change.isVisible()) await tap(page, change);
      if (!await popup.locator('.picker-days').isVisible() || await popup.locator('.picker-clock').isVisible()) { await page.keyboard.press('Escape'); return ['fail', '바꾸기 뒤 달력이 펼쳐지지 않음'] }
    }
    const days = popup.locator('.picker-days button:enabled:not([aria-pressed=true])');
    // A 투표 마감 falls between today and the event: the day after today (today's hours may be gone, and a 마감 already
    // gone moves back on); any other date a few days on.
    const deadline = await trigger.evaluate(button => /deadline/i.test(button.closest('.form-picker').previousElementSibling.name));
    const count = await days.count();
    if (count) await tap(page, days.nth(Math.min(deadline ? 1 : 2, count - 1)));
    if (await change.count() && (await popup.locator('.picker-days').isVisible() || !await change.isVisible())) {
      await page.keyboard.press('Escape'); return ['fail', '날짜를 골라도 달력이 접히지 않음'];
    }
    if (await popup.count() && await popup.locator('.picker-clock').count()) {
      // A start and an end must keep their order, so the hours are tried from the latest down until one is taken.
      // 시·분 버튼판 (2026-12-13): 06~23 shown, 00~05 behind 새벽 보기; only the buttons in sight are tapped.
      const hours = popup.locator('.picker-clock-options[aria-label="시"] button:enabled:visible');
      const minutes = popup.locator('.picker-clock-options[aria-label="분"] button:enabled:visible');
      const apply = popup.getByRole('button', { name: '적용', exact: true });
      const count = await hours.count();
      for (let index = count - 1; index >= 0 && await popup.count(); index--) {
        await tap(page, hours.nth(index), 150);
        if (!await popup.count()) return ['fail', '시를 누르자 목록이 닫힘'];
        const free = popup.locator('.picker-clock-options[aria-label="분"] button:enabled:visible:not([aria-pressed=true])');
        await tap(page, (await free.count()) ? free.first() : minutes.first(), 150);
        if (!await popup.count()) return ['fail', '분을 누르자 목록이 닫힘'];
        if (!await apply.isVisible() || !await apply.isEnabled()) return ['fail', '시·분을 고른 뒤 적용 버튼이 보이지 않음'];
        await tap(page, apply);
        if ((await nativeValue(trigger)) !== before) break;
      }
    }
  }
  const after = await nativeValue(trigger);
  if (await popup.count()) {
    await page.keyboard.press('Escape');
    return ['fail', `고른 뒤에도 목록이 열려 있음 (${before} → ${after})`];
  }
  return after !== before ? ['ok', `${before || '빈 값'} → ${after}`] : ['fail', `값이 그대로 (${before})`];
}

// Every control of one open form, in order, each once: 고르기 칸, 둘·셋 중 고르기 cells, check boxes, −·+.
async function exercise(page, width, form, scope, skip = []) {
  const done = new Set(skip);
  for (let round = 0; round < 60; round++) {
    const next = await page.evaluate(([scopeSelector, seen]) => {
      const box = document.querySelector(scopeSelector);
      if (!box) return null;
      const shown = element => element.getClientRects().length && !element.closest('[hidden], fieldset:disabled') && getComputedStyle(element).visibility !== 'hidden';
      const label = element => element.closest('label, .form-field, fieldset')?.querySelector(':scope > span, :scope > legend, :scope > strong')?.textContent.trim().replace(/\s+/g, ' ') ?? '';
      const items = [];
      box.querySelectorAll('.picker-trigger').forEach((element, index) => {
        const field = element.closest('.form-picker').previousElementSibling;
        // Judged by the field it stands for: a button left off while its field is on is a fault, not something to skip.
        items.push({ kind: 'picker', key: `p:${field.name || index}`, name: field.getAttribute('aria-label') || label(element) || field.name, index, element, field });
      });
      box.querySelectorAll('.form-segment').forEach((element, index) => {
        const field = element.closest('.form-picker').previousElementSibling;
        items.push({ kind: 'segment', key: `s:${field.name || index}`, name: element.getAttribute('aria-label') || label(element) || field.name, index, element, field });
      });
      box.querySelectorAll('input[type=checkbox]').forEach((element, index) => {
        const target = element.closest('label') ?? element;
        items.push({ kind: 'check', key: `c:${element.name || index}`, name: label(element) || target.textContent.trim().replace(/\s+/g, ' ').slice(0, 20) || element.name, index, element: target, field: element });
      });
      // A group of radios (성별, 참석 응답): the first one not chosen, by its label.
      const groups = new Set();
      box.querySelectorAll('input[type=radio]').forEach((element, index) => {
        if (groups.has(element.name)) return;
        groups.add(element.name);
        const target = element.closest('fieldset, .gender-pick, [role=radiogroup]') ?? element.closest('label');
        items.push({ kind: 'radio', key: `r:${element.name}`, name: target?.querySelector('legend, :scope > span')?.textContent.trim().replace(/\s+/g, ' ') || element.name, index, element: target ?? element, field: element });
      });
      box.querySelectorAll('[data-stepper]').forEach((element, index) => {
        const input = element.querySelector('[data-stepper-input]');
        items.push({ kind: 'stepper', key: `n:${input?.name || index}`, name: label(input) || '정원', index, element, field: input });
      });
      const order = items.filter(item => !seen.includes(item.key) && shown(item.element) && !(item.field ?? item.element).matches(':disabled'))
        .sort((a, b) => a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
      const first = order[0];
      return first && { kind: first.kind, key: first.key, name: first.name, index: first.index };
    }, [scope, [...done]]);
    if (!next) return;
    done.add(next.key);
    const box = page.locator(scope);
    let outcome;
    try {
      if (next.kind === 'picker') {
        const trigger = box.locator('.picker-trigger').nth(next.index);
        outcome = await picker(page, trigger);
        // Its name above it opens it too, as a text field's name puts the caret in it.
        const words = trigger.locator("xpath=ancestor::*[contains(concat(' ', @class, ' '), ' form-field ')][1]/span[1]");
        if (outcome[0] === 'ok' && await words.count() && await words.isVisible()) {
          await tap(page, words);
          const open = await openPopup(page).count();
          if (open) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); }
          if (!open) outcome = ['fail', `${outcome[1]}; 칸 이름을 탭하면 열리지 않음`];
        }
      } else if (next.kind === 'segment') {
        const group = box.locator('.form-segment').nth(next.index);
        const before = await group.locator('[aria-checked=true]').textContent().catch(() => '');
        // 투표 마감 goes to 직접, so its own date and time are pressed too.
        const custom = group.locator('[role=radio]:enabled:not([aria-checked=true])', { hasText: /^직접$/ });
        const cell = (await custom.count()) ? custom.first() : group.locator('[role=radio]:enabled:not([aria-checked=true])').first();
        const name = await cell.textContent();
        await tap(page, cell);
        const after = await group.locator('[aria-checked=true]').textContent().catch(() => '');
        outcome = after === name ? ['ok', `${before || '없음'} → ${after}`] : ['fail', `탭해도 "${name}"이 골라지지 않음`];
      } else if (next.kind === 'radio') {
        const name = await box.locator('input[type=radio]').nth(next.index).getAttribute('name');
        const radios = box.locator(`input[type=radio][name="${name}"]`);
        const before = await radios.evaluateAll(list => list.find(radio => radio.checked)?.value ?? '');
        const choice = box.locator(`input[type=radio][name="${name}"]:not(:checked):enabled`).first();
        const value = await choice.getAttribute('value');
        await tap(page, (await choice.evaluate(element => Boolean(element.closest('label')))) ? choice.locator('xpath=ancestor::label[1]') : choice);
        const after = await radios.evaluateAll(list => list.find(radio => radio.checked)?.value ?? '');
        outcome = after === value ? ['ok', `${before || '없음'} → ${after}`] : ['fail', `탭해도 "${value}"가 골라지지 않음`];
      } else if (next.kind === 'check') {
        const input = box.locator('input[type=checkbox]').nth(next.index);
        const before = await input.isChecked();
        const target = (await input.evaluate(element => Boolean(element.closest('label')))) ? input.locator('xpath=ancestor::label[1]') : input;
        await tap(page, target);
        const after = await input.isChecked();
        outcome = after !== before ? ['ok', `${before ? '켜짐' : '꺼짐'} → ${after ? '켜짐' : '꺼짐'}`] : ['fail', '탭해도 체크가 그대로'];
      } else {
        const stepper = box.locator('[data-stepper]').nth(next.index);
        const input = stepper.locator('[data-stepper-input]');
        const before = await input.inputValue();
        await tap(page, stepper.locator('[data-step="1"]'));
        await tap(page, stepper.locator('[data-step="1"]'));
        await tap(page, stepper.locator('[data-step="-1"]'));
        const after = await input.inputValue();
        outcome = Number(after) === Number(before) + 1 ? ['ok', `+ + − : ${before} → ${after}`] : ['fail', `+ + − 뒤 ${before} → ${after}`];
      }
    } catch (error) {
      outcome = ['fail', error.message.split('\n')[0]];
      if (await openPopup(page).count()) await page.keyboard.press('Escape');
    }
    record(width, form, `${next.name}`, ...outcome);
  }
}

// While a list is open, the form under it is swiped: the list stays with its field and on screen, or closes cleanly.
async function scrollWhileOpen(page, width, form, scope) {
  const trigger = page.locator(`${scope} .picker-trigger`).first();
  await tap(page, trigger);
  const popup = openPopup(page);
  if (!await popup.count()) return record(width, form, '스크롤 중 목록', 'fail', '열리지 않음');
  const session = await page.context().newCDPSession(page).catch(() => null);
  const field = await trigger.boundingBox();
  if (session) {
    await session.send('Input.synthesizeScrollGesture', { x: 20, y: Math.min(field.y + 200, page.viewportSize().height - 40), yDistance: -160, gestureSourceType: 'touch', speed: 800 });
  } else {
    await page.mouse.wheel(0, 160);
  }
  await page.waitForTimeout(400);
  if (!await popup.count()) return record(width, form, '스크롤 중 목록', 'ok', '목록이 닫힘(다시 열 수 있음)');
  const list = await popup.boundingBox();
  const moved = await trigger.boundingBox();
  // The panel is in the page right under its field's row (the field's 8px and the row gap below it), so it moves with it.
  const gap = list.y - (moved.y + moved.height);
  const attached = gap >= 0 && gap <= 40;
  const ok = attached && await inView(page, popup);
  await page.keyboard.press('Escape');
  record(width, form, '스크롤 중 목록', ok ? 'ok' : 'fail', ok ? '칸을 따라 움직이고 화면 안' : `칸과 떨어지거나 화면 밖 (목록 ${Math.round(list.y)}, 칸 ${Math.round(moved.y)})`);
}

const demoDialog = 'dialog#dialog[open]';
async function opened(page, selector) {
  await page.waitForSelector(selector, { timeout: 4000 });
  await page.waitForTimeout(450);
}

// The 가상 체험's forms. The live app shows the same forms (worker/public/views.mjs) and is checked with --live.
const demoForms = [
  ['새 일정', async (page, base) => {
    await page.goto(base + '#events'); await page.waitForTimeout(700);
    await tap(page, page.locator('[data-action="open-event"]:visible').first());
    await opened(page, demoDialog);
    return [demoDialog, true];
  }],
  ['일정 수정', async (page, base) => {
    await page.goto(base + '#event/e-dec20-social/poll'); await page.waitForTimeout(700);
    await tap(page, page.locator('[data-action="open-actions"]:visible').first());
    await tap(page, page.locator(`${demoDialog} [data-action="edit-event"], ${demoDialog} button:has-text("일정 수정")`).first());
    await opened(page, `${demoDialog} form[data-form="event"]`);
    return [demoDialog];
  }],
  ['반복 설정', async (page, base) => {
    await page.goto(base + '#repeat'); await page.waitForTimeout(700);
    await tap(page, page.locator('[data-action="open-repeat"]:visible').first());
    await opened(page, `${demoDialog} form`);
    return [demoDialog];
  }],
  ['게스트 추가', async (page, base) => {
    await page.goto(base + '#event/e-nov28/poll'); await page.waitForTimeout(700);
    await tap(page, page.getByRole('button', { name: '게스트 추가' }).first());
    await opened(page, `${demoDialog} form`);
    return [demoDialog];
  }],
  ['출석 상세', async (page, base) => {
    await page.goto(base + '#event/e-nov23/attendance'); await page.waitForTimeout(700);
    await tap(page, page.locator('[data-action="open-attendance"]:visible').first());
    await opened(page, `${demoDialog} form`);
    return [demoDialog];
  }],
  ['회원 추가', async (page, base) => {
    await page.goto(base + '#members'); await page.waitForTimeout(700);
    await tap(page, page.getByRole('button', { name: '회원 추가' }).first());
    await opened(page, 'form[data-form="member"]');
    return ['form[data-form="member"]'];
  }],
  ['회원 수정', async (page, base) => {
    await page.goto(base + '#members'); await page.waitForTimeout(700);
    await tap(page, page.locator('[data-action="open-member"][data-id]:visible').first());
    await tap(page, page.locator('[data-action="edit-member-form"]:visible').first());
    await opened(page, 'form[data-form="member"]');
    return ['form[data-form="member"]'];
  }],
  ['회원 투표', async (page, base) => {
    await page.goto(base + 'share/vote/e-nov28/'); await page.waitForTimeout(900);
    await tap(page, page.getByText('투표 화면 체험하기').first(), 900);
    await opened(page, 'form.vote-form');
    return ['form.vote-form'];
  }],
];

const liveForms = [
  ['새 일정', async (page, base) => {
    await page.goto(base + '#home'); await page.waitForTimeout(1200);
    await tap(page, page.locator('[data-action="new-event"]:visible').first());
    await opened(page, 'dialog[open] form[data-form="event"]');
    return ['dialog[open]', true];
  }],
  ['일정 수정', async (page, base) => {
    await page.goto(base + '#event'); await page.waitForTimeout(1200);
    await tap(page, page.locator('[data-action="open-event"][data-id]:visible').first(), 900);
    await tap(page, page.locator('[data-action="event-menu"]:visible').first());
    await tap(page, page.locator('dialog[open] [data-action="edit-event"]').first(), 900);
    await opened(page, 'dialog[open] form[data-form="event"]');
    return ['dialog[open]'];
  }],
  ['회원 추가', async (page, base) => {
    await page.goto(base + '#members'); await page.waitForTimeout(1200);
    await tap(page, page.locator('[data-action="new-member"]:visible').first(), 900);
    await opened(page, 'form[data-form="member"]');
    return ['form[data-form="member"]'];
  }],
];

const browserType = process.env.TOUCH_BROWSER === 'webkit' ? playwright.webkit : playwright.chromium;
const browser = await browserType.launch();
const { server, base } = live ? { base: live.endsWith('/') ? live : live + '/' } : await serve();
try {
  for (const width of widths) {
    for (const [form, open] of live ? liveForms : demoForms) {
      if (only && !form.includes(only)) continue;
      const { context, page } = await phone(browser, width);
      try {
        const [scope, swipe] = await open(page, base);
        if (swipe) await scrollWhileOpen(page, width, form, scope);
        await exercise(page, width, form, scope);
      } catch (error) {
        record(width, form, '창 열기', 'fail', error.message.split('\n')[0]);
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
  server?.close();
}

for (const { width, form, name, outcome, note } of results) console.log(`${width}px\t${form}\t${name}\t${outcome === 'ok' ? '됨' : '안 됨'}\t${note}`);
const failed = results.filter(result => result.outcome !== 'ok');
console.log(`touch-check: ${results.length - failed.length}/${results.length} 됨`);
process.exit(failed.length ? 1 : 0);
