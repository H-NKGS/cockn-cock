// 글자 크기·굵기 (DESIGN.md 2): every font size of the club screens, the share pages, the sign-in page, the 총괄 콘솔 and the
// intro home is one of the four steps (22, 16, 14, 12px) or the 입력칸 글자 (--t-field 16px), and every font weight is 400
// or 600. 환씨 picked the 2px-smaller scale on 2026-12-09 (제목 22 and the 확인 창 21 kept; 18, 16, 14 became 16, 14, 12).
// Nothing smaller than 14px but 보조 글: 12px only as var(--t4), never written as a number. Text fields and 고르는 상자
// stay 16px: iPhone Safari zooms in on a field under 16px. The intro home joined on 2026-12-01.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const files = ['styles.css', 'share.css', 'worker/public/live.css', 'platform/platform.css'];
// 입력칸 (환씨 결정 2026-12-09): the element a selector styles, its :not(…) set aside, is a text field (input unless typed
// checkbox, radio, hidden or range; select; textarea) or a 고르는 상자 (.picker-trigger).
const subjects = selector => selector.split(/,(?![^()]*\))/).map(part => part.trim().replace(/\s+/g, ' ')).filter(Boolean)
  .map(one => ({ one, subject: one.split(/ (?![^()]*\))/).pop() }));
const isField = subject => {
  const plain = subject.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, '');
  if (/::?placeholder|picker-native/.test(plain)) return false;
  if (/\[type="?(?:checkbox|radio|hidden|range)"?\]/.test(plain)) return false;
  return /(?:^|[^\w-])(?:input|select|textarea)(?![\w-])|\.picker-trigger(?![\w-])/.test(plain);
};
// What may stay a literal, each with its reason.
const exceptions = [
  [/^:root$/, /^16px$/, 'rem 기준 (본문은 body의 var(--t3)를 물려받는다)'],
  [/\.share-close/, /^1\.6rem$/, '닫기 × 기호의 크기'],
  [/\.share-art/, /^[\d.]+cqw$/, '공유 그림 안의 글자, 그림 폭에 비례'],
  [/\.hero h1/, /^clamp\(2rem, 6vw, 3\.1rem\)$/, '총괄 로그인 코트 장면의 큰 제목 (DESIGN.md 2 예외)'],
  [/^\.hero h1$/, /^clamp\(3rem, 8\.8vw, 6\.6rem\)$/, '소개 홈 코트 장면의 큰 제목 "콕콕콕!" (DESIGN.md 2 예외)'],
  [/^\.dialog-hero-title$/, /^1\.3125rem$/, '로그인 창 B안·확인 창의 큰 제목 21px (환씨 결정 2026-12-09, DESIGN.md 2 예외)'],
];
// Weights other than 400 and 600, each with its reason.
const weightExceptions = [
  [/^\.today-label$/, /^700$/, '오늘 일정 표시 "TODAY" (영문 대문자 굵은 글자, DESIGN.md)'],
  [/^\.dialog-hero-title$/, /^700$/, '로그인 창 B안·확인 창의 큰 제목 (환씨 결정 2026-12-09, DESIGN.md 2 예외)'],
];

test('every font size is one of the four type steps', async () => {
  const theme = await readFile('platform/theme.css', 'utf8');
  assert.deepEqual([...theme.matchAll(/--t(\d):\s*([\d.]+)rem/g)].map(([, step, rem]) => [Number(step), Number(rem) * 16]), [[1, 22], [2, 16], [3, 14], [4, 12]]);
  const stray = [];
  for (const file of files) {
    const css = (await readFile(file, 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const rule of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      const selector = rule[1].trim().replace(/\s+/g, ' ');
      for (const [, value] of rule[2].matchAll(/(?<![-\w])font-size\s*:\s*([^;}]+)/g)) {
        const raw = value.trim().replace(/\s*!important$/, '');
        if (/^(?:var\(--t[1234]\)|inherit)$/.test(raw)) continue;
        // --t-field only where every element the rule styles is a field (적대적 검증 L3).
        if (raw === 'var(--t-field)' && subjects(rule[1]).every(({ subject }) => isField(subject))) continue;
        if (exceptions.some(([where, what]) => where.test(selector) && what.test(raw))) continue;
        stray.push(`${file}: ${selector.slice(-60)} { font-size: ${raw} }`);
      }
    }
  }
  assert.deepEqual(stray, [], `off the type scale:\n${stray.join('\n')}`);
});

test('every font weight is 400 or 600', async () => {
  const stray = [];
  for (const file of files) {
    const css = (await readFile(file, 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const rule of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      const selector = rule[1].trim().replace(/\s+/g, ' ');
      for (const [, value] of rule[2].matchAll(/(?<![-\w])font-weight\s*:\s*([^;}]+)/g)) {
        const raw = value.trim().replace(/\s*!important$/, '');
        if (/^(?:400|600|normal|inherit)$/.test(raw)) continue;
        if (weightExceptions.some(([where, what]) => where.test(selector) && what.test(raw))) continue;
        stray.push(`${file}: ${selector.slice(-60)} { font-weight: ${raw} }`);
      }
    }
  }
  assert.deepEqual(stray, [], `off the two weights:\n${stray.join('\n')}`);
});

// 보조 글 (사용자 결정 2026-12-09): a rule that sets --t4 writes color: var(--subtle) itself (never inherited, 환씨 승인
// 2026-12-09) and, if it states a weight, 400.
test('--t4 is only 보조 글: 400 and --subtle', async () => {
  const stray = [];
  for (const file of files) {
    const css = (await readFile(file, 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const rule of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      if (!/font-size\s*:\s*var\(--t4\)/.test(rule[2])) continue;
      const selector = rule[1].trim().replace(/\s+/g, ' ');
      const weight = /(?<![-\w])font-weight\s*:\s*([^;}]+)/.exec(rule[2])?.[1].trim();
      const color = /(?<![-\w])color\s*:\s*([^;}]+)/.exec(rule[2])?.[1].trim();
      if ((weight && weight !== '400') || color !== 'var(--subtle)') stray.push(`${file}: ${selector.slice(-60)} (${weight ?? ''} ${color ?? ''})`);
    }
  }
  assert.deepEqual(stray, [], `--t4 outside 보조 글:\n${stray.join('\n')}`);
});

// 입력칸 글자 (환씨 결정 2026-12-09): a rule that styles a text field or a 고르는 상자 and sets its font size, or resets it with
// the font shorthand (font: inherit sets the size too, and wins over an earlier rule of the same weight; 적대적 검증 H1·M1),
// writes font-size: var(--t-field) itself, after any font shorthand. So no field drops under 16px and iPhone Safari never
// zooms in. The value is 1rem (16px). The count is pinned: a new field rule is looked at, not slipped in.
const fieldRuleCount = 9;
// The one reset that may leave the size to the next rule: styles.css's base field rule follows it at once.
const fieldExceptions = [['styles.css', /^button, input, select, textarea$/, 'font: inherit 초기화, 바로 아래 기본 입력칸 규칙이 --t-field']];
test('text fields and 고르는 상자 use the 입력칸 글자 size', async () => {
  const theme = await readFile('platform/theme.css', 'utf8');
  assert.equal(/--t-field:\s*([\d.]+)rem/.exec(theme)?.[1], '1');
  const stray = [];
  let rules = 0;
  for (const file of files) {
    const css = (await readFile(file, 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const rule of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      const body = rule[2];
      const sizes = [...body.matchAll(/(?<![-\w])font-size\s*:\s*([^;}]+)/g)];
      const shorthand = [...body.matchAll(/(?<![-\w])font\s*:\s*([^;}]+)/g)];
      if (!sizes.length && !shorthand.length) continue;
      const fields = subjects(rule[1]).filter(({ subject }) => isField(subject));
      if (!fields.length) continue;
      rules += 1;
      const last = sizes.at(-1);
      const ok = last && last[1].trim() === 'var(--t-field)' && shorthand.every(item => item.index < last.index);
      if (!ok && !fieldExceptions.some(([where, what]) => file === where && what.test(rule[1].trim().replace(/\s+/g, ' ')))) stray.push(`${file}: ${fields.map(({ one }) => one).join(', ').slice(-70)} { ${sizes.length ? `font-size: ${last[1].trim()}` : `font: ${shorthand[0][1].trim()}`} }`);
    }
  }
  assert.deepEqual(stray, [], `a field off --t-field:\n${stray.join('\n')}`);
  assert.equal(rules, fieldRuleCount, 'the number of field rules changed: check the new one and update fieldRuleCount');
});

// A page that loads no styles.css (the intro home: theme.css + platform.css) has its own base field rule at --t-field,
// so a field with no rule of its own is 16px there too. The club screens, the sign-in and the 총괄 콘솔 load the live
// bundle (styles.css + share.css + live.css), whose base rule is in styles.css.
test('every stylesheet bundle has the base 16px field rule', async () => {
  const base = /input:not\(\[type=checkbox\], \[type=radio\], \[type=hidden\], \[type=range\]\), select, textarea(?:, \.picker-trigger)? \{ font-size: var\(--t-field\); \}/;
  for (const file of ['styles.css', 'platform/platform.css']) assert.match(await readFile(file, 'utf8'), base, file);
  const prepare = await readFile('worker/prepare.mjs', 'utf8');
  assert.match(prepare, /\['\.\.\/styles\.css', '\.\.\/share\.css'\]/, 'the live bundle starts with styles.css');
});

// A section that opens with its own h2 (모임 규칙's 게스트 비용 and 기본 신청 정원, 회원 번호 …) is titled by a rule of its
// own: the browser's default h2 is 21px with no gap above (적대적 검증 2026-12-10: 기본 신청 정원 sat on 비용 안내 저장).
test('every section with its own h2 title has a styled h2', async () => {
  const markup = (await Promise.all(['worker/public/views.mjs', 'worker/public/member-label.mjs', 'screens.js', 'app.js', 'share.js']
    .map(file => readFile(file, 'utf8')))).join('\n');
  const css = (await Promise.all(files.map(file => readFile(file, 'utf8')))).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)].filter(rule => /(?<![-\w])font-size\s*:/.test(rule[2])).map(rule => rule[1]);
  const sections = new Set([...markup.matchAll(/<section class="([\w-]+)[^"]*"[^>]*>\s*<h2/g)].map(match => match[1]));
  assert.ok(sections.size >= 2, 'found the titled sections');
  const bare = [...sections].filter(name => !rules.some(selector => new RegExp(`\\.${name}(?![\\w-])[^{]*?\\bh2\\b`).test(selector)));
  assert.deepEqual(bare, [], `a section h2 with no size of its own:\n${bare.join('\n')}`);
});
