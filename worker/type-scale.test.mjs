// 글자 크기·굵기 (DESIGN.md 2): every font size of the club screens, the share pages, the sign-in page, the 총괄 콘솔 and the
// intro home is one of the four steps (22, 18, 16, 14px), and every font weight is 400 or 600. Nothing smaller than 16px
// but 보조 글: 14px only as var(--t4), never written as a number (사용자 결정 2026-12-09, part of 2026-11-28 changed).
// The intro home joined on 2026-12-01 (35% of its text was smaller).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const files = ['styles.css', 'share.css', 'worker/public/live.css', 'platform/platform.css'];
// What may stay a literal, each with its reason.
const exceptions = [
  [/^:root$/, /^16px$/, '바탕 글자 크기 (--t3과 같다)'],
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
  assert.deepEqual([...theme.matchAll(/--t(\d):\s*([\d.]+)rem/g)].map(([, step, rem]) => [Number(step), Number(rem) * 16]), [[1, 22], [2, 18], [3, 16], [4, 14]]);
  const stray = [];
  for (const file of files) {
    const css = (await readFile(file, 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const rule of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      const selector = rule[1].trim().replace(/\s+/g, ' ');
      for (const [, value] of rule[2].matchAll(/(?<![-\w])font-size\s*:\s*([^;}]+)/g)) {
        const raw = value.trim().replace(/\s*!important$/, '');
        if (/^(?:var\(--t[1234]\)|inherit)$/.test(raw)) continue;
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
