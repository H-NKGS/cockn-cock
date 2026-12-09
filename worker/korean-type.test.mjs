// 한글 조판 (DESIGN.md 2, 사용자 지정 2026-11-30): 한글이 들어가는 글자에 영문식 자간·줄 간격을 걸지 않는다.
// - 자간은 0. 음수·양수 자간은 영문·숫자만 있는 요소에만 쓴다 (W3C klreq 7.3.1, 원티드 산스 문서, KRDS).
// - 두 줄 이상 접힐 수 있는 한글의 줄 간격 하한은 "한글 잉크 높이 + 0.47em"이다. assets/fonts 파일에서 잰 잉크 높이
//   (가·한·를 평균)는 넥센타이어 0.886em, 원티드 산스 400 0.848em · 600 0.867em이라 하한은 1.36 / 1.32 / 1.34다.
//   20px보다 작은 글이 두 줄 이상 접히면 1.5 이상이다(KRDS). 이 검사는 1.32 밑의 줄 간격을 막는다.
// 측정과 전후 비교: .claude/ux-compare/korean-type (로컬 전용).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const files = ['styles.css', 'share.css', 'worker/public/live.css', 'platform/platform.css', 'platform/theme.css'];
// 자간을 둬도 되는 곳: 영문·숫자만 있는 글자. 이유를 함께 적는다.
const latinOnly = [
  [/^\.today-label$/, '오늘 일정 표시 "TODAY" (영문 대문자)'],
];
// 1.32보다 낮아도 되는 곳: 한 줄로만 쓰는 글자. 이유를 함께 적는다.
const oneLine = [
  [/^\.event-when$/, '날짜 칸: "12.2"와 "수 19:00"이 4rem 폭에서 각각 한 줄'],
  [/\.picker-caption$/, '선택 칸 이름(날짜·시간 같은 칸 이름) 한 줄'],
  [/^\.current-club$/, '총괄 콘솔 머리의 고정 글자 "총괄"·"콕콕콕!"'],
  [/^\.period-counts li$/, '반기 집계 구간 칸: 안의 글자가 모두 white-space: nowrap'],
  [/^\.hero h1$/, '소개 홈 큰 제목은 브랜드 이름 "콕콕콕!" 한 줄 (platform.css)'],
];

function rules(css) {
  return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]*)\{([^{}]*)\}/g)]
    .map(([, selector, body]) => [selector.trim().replace(/\s+/g, ' '), body]);
}

test('no letter-spacing other than 0 on text that can hold Korean', async () => {
  const stray = [];
  for (const file of files) {
    for (const [selector, body] of rules(await readFile(file, 'utf8'))) {
      for (const [, value] of body.matchAll(/(?<![-\w])letter-spacing\s*:\s*([^;}]+)/g)) {
        if (/^(?:0(?:\.0+)?(?:em|rem|px)?|normal)$/.test(value.trim()) || latinOnly.some(([where]) => where.test(selector))) continue;
        stray.push(`${file}: ${selector.slice(-60)} { letter-spacing: ${value.trim()} }`);
      }
    }
  }
  assert.deepEqual(stray, [], `한글 자간은 0 (영문·숫자만 있는 요소라면 그 요소를 따로 골라 이유와 함께 예외로 둔다):\n${stray.join('\n')}`);
});

test('no line-height under the Korean floor except one-line text', async () => {
  const stray = [];
  for (const file of files) {
    for (const [selector, body] of rules(await readFile(file, 'utf8'))) {
      for (const [, value] of body.matchAll(/(?<![-\w])line-height\s*:\s*([\d.]+)\s*(?:;|$)/g)) {
        if (Number(value) >= 1.32 || oneLine.some(([where]) => where.test(selector))) continue;
        stray.push(`${file}: ${selector.slice(-60)} { line-height: ${value} }`);
      }
    }
  }
  assert.deepEqual(stray, [], `두 줄로 접힐 수 있는 한글의 줄 간격 하한 (넥센 1.36 · 원티드 1.32~1.34 · 20px 미만 1.5):\n${stray.join('\n')}`);
});
