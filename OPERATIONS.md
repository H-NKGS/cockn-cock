# 콕콕콕! 운영 환경

## 월 구독료 없이 구성하는 방법

공개 GitHub 저장소와 GitHub Pages는 가상 데이터로 데모를 운영합니다. 실사용 앱은 **Cloudflare Workers Free + D1 Free**를 사용합니다. 회원에게 공유할 주소는 [썬콕19](https://cockcockcock.pages.dev/clubs/suncok19/)입니다. 루트 [콕콕콕!](https://cockcockcock.pages.dev/)은 콕콕콕! 소개 홈이고, 등록 모임 목록은 두지 않습니다. 모임 화면을 연 적 있는 기기에는 그 모임 하나가 '최근 들어간 모임'으로 보입니다([PLATFORM.md](PLATFORM.md)). Cloudflare Pages가 같은 계정의 Worker에 요청을 전달하고, Worker가 모든 모임이 함께 쓰는 D1 하나에서 모임별로 나눠 로그인과 투표를 처리합니다.

Workers Free는 동적 요청 하루 10만 건과 요청당 CPU 10ms가 포함됩니다. D1 Free는 하루 읽기 500만 행, 쓰기 10만 행과 계정 전체 저장 공간 5GB가 포함됩니다. 무료 한도에 도달하면 해당 작업은 한도 갱신 때까지 오류가 날 수 있습니다. Free 요금제를 유지하고 유료 기능을 활성화하지 않습니다.

Vercel Hobby와 Supabase Free도 후보입니다. 다만 기존 Vercel Pro 팀을 배제하려면 별도 Hobby 팀이 필요하고, Supabase Free는 최근 7일간 활동이 적으면 일시 중지될 수 있습니다. GitHub Pages만으로는 브라우저 간에 응답을 공유할 수 없습니다.

[Workers 요금표](https://developers.cloudflare.com/workers/platform/pricing/) · [D1 요금표](https://developers.cloudflare.com/d1/platform/pricing/) · [Supabase Free 일시 중지 안내](https://supabase.com/docs/guides/platform/free-project-pausing) · [GitHub Pages 안내](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)

## 모임과 접근 권한

모임은 총괄 관리자가 `/console/`에서 만듭니다. D1 `clubs` 행 하나로 배포 없이 바로 열립니다([PLATFORM.md](PLATFORM.md)). [platform/clubs.mjs](platform/clubs.mjs)에는 콘솔 전에 있던 썬콕19가 쓰는 비밀값 이름만 남아 있습니다. 소개 홈의 로그인 구역에 모임 주소를 넣으면 그 모임 홈이 열립니다. 로그인은 회원과 운영진이 같은 대화상자를 씁니다. 서버가 입력한 계정을 확인하고 해당 역할의 화면을 엽니다. 공유 링크와 서버 요청도 같은 모임 경로 아래에 있습니다.

| 접근 주체 | 범위 |
| --- | --- |
| 배포 관리자 | Worker 비밀값(`CLUB_AUTH_PEPPER`, 총괄 로그인)과 배포를 관리합니다. 모임과 운영진은 콘솔에서 만듭니다. |
| 총괄 관리자 | `/console/`에서 모임을 만들고, 운영진을 추가·번호 재발급·해지하고, 모임을 정지·재개합니다. 모임마다 활동 회원 수, 운영진, 최근·다음 회차 날짜와 설정 상태, 그리고 운영진과 총괄이 바꾼 변경 기록(최근 200건, 1년 보관)을 봅니다. 회원 명단·응답 화면은 콘솔에 없지만, 변경 기록에는 회원 이름과 바뀐 응답·출석 내용이 나옵니다([PLATFORM.md](PLATFORM.md) 역할·변경 기록). |
| 모임 운영진 | 로그인한 모임의 회원·공지·투표·출석·게스트·정산을 관리합니다. |
| 회원 | 로그인한 모임에서 게시된 공지와 일정을 보고 본인 투표를 제출하거나 변경합니다. |
| 방문자 | 공개 일정과 공지의 일부를 볼 수 있습니다. |

새 모임은 콘솔의 + 버튼으로 주소(영문 슬러그)·이름·첫 운영진 성함을 넣어 만듭니다. 그 자리에서 첫 운영진의 임시 번호와 보낼 문구가 한 번 보입니다. 등록 모임은 공개 화면에 나열하지 않습니다. 서버는 URL에서 등록된 모임을 찾고, 모든 조회와 저장을 그 모임(`club_id`)으로 한정합니다. 다른 모임의 기록 id로 요청하면 없는 기록처럼 404를 돌려줍니다. 콘솔 전 모임끼리 인증 비밀이 같으면 두 모임 모두 열지 않습니다. 정지한 모임의 화면과 API는 "이 모임은 지금 쉬고 있어요"(403)만 답하고, 기록은 그대로 둡니다.

## 캐시 규칙

| 화면 또는 데이터 | 실사용 Worker 응답 규칙 |
| --- | --- |
| 루트 소개 홈 | 공개로 60초 저장할 수 있습니다. 모임 목록과 개인 데이터는 싣지 않습니다. '최근 들어간 모임'은 기기의 `cockcockcock-recent` 쿠키(모임 슬러그·이름·화면 종류, 180일)를 화면에서 읽어 보여 줍니다. |
| 회원·운영진 화면, 투표·공지 공유 HTML | `no-store`로 매번 새 응답을 받습니다. |
| 총괄 콘솔 `/console/` | `no-store`, 검색 제외(`X-Robots-Tag: noindex, nofollow`), `Referrer-Policy: same-origin`. 소개 홈 로그인 구역에서만 링크합니다. |
| 로그인·세션·회원 공지와 투표·운영진 API | `private, no-store`로 브라우저와 CDN에 저장하지 않습니다. |
| 공용 이미지와 홈 화면 앱 정보 | 1시간 다시 사용할 수 있습니다. |
| 버전이 붙은 웹폰트 파일 | 최대 1년 다시 사용합니다. 폰트를 교체할 때는 파일 이름을 바꿉니다. |
| 회원·운영진 화면의 스크립트와 스타일 | 내용의 해시를 주소로 사용해 최대 1년 다시 사용합니다. 새 배포에서 HTML은 새 파일 주소를 제공합니다. |

회원과 운영진은 각각의 로그인 쿠키를 사용합니다. 회원 로그인은 그 기기에서 최대 180일 유지됩니다(사용자 결정, 2026-11-26). PIN을 바꾸거나 운영진이 접속을 재설정하거나 활동을 중지하면 끝납니다. 회원 화면은 로그인 없이도 일정 제목·날짜·마감·상태·응답 수와 공지 제목·날짜·앞부분을 보여 주고, 장소·일정 안내·공지 전체·내 기록·투표는 로그인 뒤입니다. 운영진 로그인도 회원과 같이 최대 180일 유효합니다(환씨 결정, 2026-12-11). 운영진 성함이나 운영 번호를 변경하면 기존 운영 세션이 만료됩니다. GitHub Pages에는 가상 데이터로 만든 체험 화면을 배포합니다.

## 회원이 하는 일

1. 모임에서 로그인 버튼을 누르고, 열린 창에서 등록된 성함과 생년월일 6자리를 차례로 입력합니다. 로그인한 브라우저에서는 30일 동안 이름이 자동 입력됩니다.
2. 카톡에서 연 공지나 투표는 로그인 뒤 같은 주소에 표시됩니다. 그 일정의 참석 선택지(예: 참석, 또는 운영진이 직접 적은 선발·후발) 또는 불참 중 하나를 선택하고, 운영진이 식사를 묻는 일정이면 식사 여부도 선택할 수 있으며, 마감 전까지 기존 응답을 바꿀 수 있습니다.
3. 원하면 6자리 개인 PIN을 설정합니다. 다음 로그인부터 성함과 새 PIN을 입력합니다. PIN을 잊으면 운영진이 6자리 임시 번호를 발급할 수 있습니다.

서버는 생년월일이나 PIN 원문 대신 솔트와 별도 서버 비밀로 만든 검증값을 저장합니다. PIN 변경과 비밀번호 재설정 시 이전 로그인 세션은 종료됩니다. 같은 이름과 로그인 번호로 중복 등록을 시도하면 저장을 거절합니다. 기존 회원끼리 같은 이름과 로그인 번호로 겹치면 운영진이 해당 회원의 비밀번호를 재설정해 임시번호를 개별 전달합니다.

## 운영진이 하는 일

휴대전화 브라우저에서 모임 주소(회원과 같은 주소)를 열고 홈 화면에 추가합니다. 예전 운영 주소(`/admin/`)로 추가한 앱도 모임 주소로 넘어가 계속 열립니다. 총괄에게 받은 성함과 임시 번호로 처음 로그인하면 회원 메뉴만 열리고, 홈 맨 위 "내 번호 정하기"로 자기 번호를 정하면 운영 메뉴가 열립니다. 그다음부터 자기 번호로 로그인합니다. 번호는 데스크톱의 사이드바 아래 사용자 영역이나 휴대전화의 서랍 메뉴에서 "번호 바꾸기"를 눌러 바꿉니다. 로그아웃도 같은 곳에 있습니다. 잊으면 총괄이 콘솔에서, 또는 다른 운영진이 "회원 관리"의 운영진 패널에서 재발급합니다. 운영진 패널에서는 운영진 추가와 해지도 합니다(자기 계정 제외). 추가할 사람이 이미 회원이면 "회원 명단에서" 골라 운영 권한만 켭니다. 그 회원은 쓰던 계정·번호 그대로 들어오고, 생년월일로 로그인하던 회원은 자기 번호를 정하면 운영 메뉴가 열립니다. 회원 이름을 운영진과 같게 바꿨는데 번호까지 같으면 둘 다 로그인이 거절됩니다. 이때도 총괄이 그 운영진 번호를 재발급하면 풀립니다. 번호를 정하기 전에도 메뉴에 로그아웃이 있어, 남의 기기에서 임시 번호로 들어왔다면 바로 나올 수 있습니다. 로그인은 자동으로 최대 180일 유지되며 로그아웃하면 종료됩니다.

운영 홈에서 다음 모임, 투표 응답, 활동 회원 수와 최근 공지를 확인합니다. 회차를 공개하면 같은 화면에서 회원 투표를 열거나 카카오톡 공유 링크를 복사할 수 있습니다.

1. 이전 주 설정을 복제해 일시, 장소와 투표 마감을 확인합니다. 운영진이 게시한 뒤 복사한 링크를 채팅방에 올립니다.
2. 참석 선택지별·불참·식사 집계를 한 화면에서 봅니다. 투표는 일정 창 맨 아래 「옵션」 묶음의 참석 투표로 일정마다 켜고 끄며, 켜면 항목 목록 하나에서 참석으로 세는 항목 1~4개와 불참 줄을 정합니다. 새 일정은 종류와 상관없이 "참석"·"불참" 두 줄로 시작하고, 선발·후발은 항목 이름과 시간으로 적습니다. 불참 줄은 이름을 바꾸거나 뺄 수 있고(빼면 응답 안 한 사람은 미참여), "+ 불참 넣기"로 되살립니다(환씨 결정 2026-12-13, FLOW.md 17). 투표를 끈 일정은 출석 체크에서 현장 참석으로 기록합니다. 식사 여부는 일정 창 「투표」 묶음의 "식사 여부도 묻기"로 일정마다 켜고 끕니다(새 일정은 꺼짐, 일정 수정·다음 주 일정은 원래 값. FLOW.md 16). 게스트는 신청·확정·도착·취소와 납부 확인을 기록합니다. 회원이 투표하면서 직접 신청한 게스트는 "신청 · ○○ 초대"로 쌓이니 게스트 수정 창에서 확정합니다(FLOW.md 14). 게스트 비용과 내는 방법은 "모임 규칙" 아래 "게스트 비용"에 적습니다(계좌번호는 적지 않습니다). 투표와 현장 출석은 각각 기록합니다.
3. 직접·대타·별도 승인 등 인정 방식은 운영진이 확인합니다. 의료 증빙 원본 대신 승인 결과만 기록합니다. 반기 집계에 구간별 인정 횟수와 콕 수령 상태를 표시합니다. 구간 나누기, 구간 목표, 세는 인정 방식, 콕 수령 대상 표시는 운영 화면 "모임 규칙"에서 모임마다 정합니다(기본값은 반기 2구간·구간 3회·모든 인정 방식·운영진이 직접).
4. 실제 출석 인원, 게스트, 콕 잔여 수량, 코트 찬조금을 확인하고 정산 글을 복사합니다. 납부액이나 계좌는 별도 승인된 내부 경로로 안내합니다.

게스트비, 경기 순서와 예외 인정은 운영진이 적용합니다. 이전 회의 기록의 금액을 현재 회차에 자동 적용하는 기준은 두지 않았습니다.

## 로컬 검증과 클라우드 배포

```sh
npm ci
npm run live:test
npm run live:db
npm run live:dev
```

로컬에는 `worker/.dev.vars`에 운영진 성함 `CLUB_ADMIN_ID`, 6자리 운영 번호 `CLUB_ADMIN_PIN`, 32자 이상의 별도 난수 `CLUB_AUTH_PEPPER`를 둡니다. 총괄 콘솔을 확인하려면 `npm run console:password -- --local`로 시험용 아이디·비밀번호를 넣습니다(`PLATFORM_ADMIN_ID`, `PLATFORM_ADMIN_PASSWORD_HASH`). 로컬 파일은 Git에서 제외됩니다. 가상 회원으로 점검합니다.

운영 총괄 로그인은 원래 폴더 터미널에서 `npm run console:password`로 정합니다. 아이디와 12자 이상 비밀번호를 입력하면 비밀번호 원문 대신 PBKDF2 값만 운영 Worker 비밀값에 저장합니다. `wrangler secret put`이라 지금 배포된 코드로 새 버전이 하나 생깁니다. 비밀번호를 바꾸면 모든 총괄 로그인이 끊깁니다.

영구 운영 전에는 운영자가 Cloudflare에 로그인하고 **Workers Free**를 확인합니다. D1을 만들고 `worker/wrangler.jsonc`를 복사한 `worker/wrangler.production.local.json`에 반환된 `database_id`를 입력합니다. 운영용 초기 계정과 인증 비밀은 로컬용과 별개로 생성해 권한이 제한된 `worker/.dev.vars.production`에 저장합니다. 운영진에게는 성함과 운영 번호를 개인 경로로 전달합니다. 아래 명령은 각각의 별도 설정에서 마이그레이션과 초기 암호를 포함한 배포를 합니다.

```sh
npx wrangler login
npx wrangler d1 create cockcockcock --location apac
npx wrangler d1 migrations apply DB --config worker/wrangler.production.local.json --remote
npm run live:build
npx wrangler deploy --config worker/wrangler.production.local.json --secrets-file worker/.dev.vars.production
```

기존 설치의 화면을 업데이트할 때는 변경을 담은 커밋에서 Worker를 빌드하고 배포합니다. 화면·코드만 바뀐 릴리스는 `main`에 머지하면 GitHub Actions(`.github/workflows/deploy.yml`)가 `npm run deploy`를 돌려 자동으로 배포합니다(아래 「자동 배포」). Actions를 쓸 수 없을 때는 원래 폴더에서 같은 명령을 직접 실행합니다. 이 명령은 한 컴퓨터에서 한 번에 하나만 실행됩니다(작업 폴더가 함께 쓰는 `.git/cockcockcock-deploy.lock`). 커밋하지 않은 변경이 있거나, GitHub `main`과 다른 코드거나, 지금 실사용에 있는 `live` 커밋보다 오래된 코드면 배포를 거부합니다. `main` 확인은 빌드 전과 Worker 업로드 직전에 두 번 합니다. 그다음 이번에 들어가는 변경 목록을 보여 준 뒤 빌드·검증·실사용 테스트 → Worker 배포 → 운영 주소의 화면 해시와 `live:verify` 확인 → `live` 태그 갱신 순서로 진행합니다. 작업 폴더(worktree)에서 실행하면 운영 설정 파일을 원래 폴더에서 복사해 씁니다. 문제가 있으면 `npx wrangler rollback --config worker/wrangler.production.local.json`으로 이전 버전을 되돌립니다. 단, D1 하나로 옮기기(#17, 2026-11-26) 이전 버전은 지운 옛 DB를 가리키므로 고르지 않습니다. D1 마이그레이션과 비밀 갱신은 이 명령에 포함하지 않습니다. 다만 운영 D1에 적용하지 않은 마이그레이션이 있으면 빌드 전에 멈춥니다(아래 D1 구조 변경). 운영 계정 변경이 포함된 릴리스에서는 비밀 갱신을 따로 수행합니다. 기존 회원의 PIN을 유지하려면 `CLUB_AUTH_PEPPER`를 보존합니다. 콘솔에서 만든 모임의 회원 번호도 이 값에서 파생하므로 바꾸면 모든 모임의 로그인이 끊깁니다. 운영 번호는 비밀값이 아니라 운영진 본인(번호 바꾸기)이나 총괄(재발급)이 바꿉니다. 썬콕19의 `CLUB_ADMIN_ID`·`CLUB_ADMIN_PIN`은 첫 로그인 때 운영진 계정으로 옮겨진 뒤에는 쓰이지 않습니다.

## 자동 배포

`main`에 머지될 때마다 GitHub Actions `Deploy live Worker`가 위의 `npm run deploy`를 그대로 실행합니다. 확인·빌드·검증·배포·운영 주소 확인·`live` 태그 갱신은 PC에서 돌릴 때와 같습니다. 실행 중에 새 머지가 들어오면 앞선 실행은 배포하지 않고 성공으로 끝나며, 최신 머지의 실행이 함께 배포합니다. 운영 D1에 적용하지 않은 마이그레이션이 있으면 실패로 멈추므로, 아래 「D1 구조 변경」대로 운영 D1을 먼저 바꾼 뒤 Actions에서 그 실행을 다시 돌립니다(Re-run).

Actions가 PC 대신 쓰는 것은 두 가지이고, 저장소 Settings → Secrets and variables → Actions에 한 번 넣습니다.

| 비밀 | 넣을 값 |
| --- | --- |
| `CLOUDFLARE_WORKER_CONFIG` | 원래 폴더의 `worker/wrangler.production.local.json` 내용 전체 |
| `CLOUDFLARE_API_TOKEN` | 아래 순서로 만든 Cloudflare API 토큰 |
| `CLOUDFLARE_ACCOUNT_ID` (선택) | 토큰이 여러 계정에 걸치면 이 Worker의 계정 ID |

API 토큰은 Cloudflare → My Profile → API Tokens → Create token에서 만듭니다(2026-12-05 화면 기준).

1. 정책 목록에서 「Edit Cloudflare Workers」를 누릅니다. Zone policy·Account policy·User policy 세 개가 채워집니다.
2. Account policy의 계정 칸에서 이 Worker의 계정을 고릅니다. 비워 두면 요약으로 넘어가지 않습니다. 권한 검색에 `D1`을 넣어 Edit를 켭니다. 템플릿에는 D1이 없습니다.
3. Zone policy는 지웁니다. 운영 설정에 `routes`가 없고 `workers_dev` 주소로만 배포해서 도메인 권한을 쓰지 않습니다(이 구성의 토큰으로 2026-12-05 자동 배포 성공). 남겨 두면 도메인을 골라야 하고, 고른 도메인의 Workers Routes 쓰기 권한까지 토큰에 붙습니다.
4. 토큰 이름(필수)을 넣고 Client IP address filtering은 비워 둡니다.
5. Continue to summary → Create Token 뒤 토큰을 복사해 `CLOUDFLARE_API_TOKEN`에 넣습니다. 터미널에서는 복사한 상태로 `pbpaste | gh secret set CLOUDFLARE_API_TOKEN -R H-NKGS/cockn-cock`를 실행하고 `pbcopy < /dev/null`로 클립보드를 비웁니다.

회원 PIN 비밀값(`CLUB_AUTH_PEPPER` 등)과 총괄 로그인은 Worker에 이미 저장돼 있어 배포마다 보내지 않습니다. `worker/.dev.vars.production`은 Actions에 넣지 않습니다. 비밀이 없으면 실행은 어떤 비밀이 빠졌는지 적고 실패하며, 실사용 사이트는 바뀌지 않습니다. 주소 게이트웨이(`pages/`, 아래 「실사용 주소 배포」)는 자동 배포에 들어 있지 않습니다.

## D1 구조 변경

`worker/migrations/`에 새 파일이 들어간 릴리스는 코드보다 DB를 먼저 바꿉니다. 새 코드는 새 구조를 전제로 해서, 코드만 먼저 올리면 실사용 저장이 실패합니다.

1. 로컬에서 `npm run live:db`로 적용하고 `npm run live:test`와 화면으로 확인합니다. 마이그레이션은 기존 행을 넣은 상태에서 검사합니다(`worker/migrations.test.mjs`).
2. 기존 행을 바꾸거나 표를 다시 만드는 마이그레이션이면 운영 DB를 내보내 백업합니다. 표만 새로 만드는 마이그레이션(예: `0004_console_sessions.sql`)은 기존 행을 건드리지 않습니다. 그다음 `npx wrangler d1 migrations apply DB --config worker/wrangler.production.local.json --remote`를 실행합니다. 이 명령은 **새 마이그레이션 파일이 있는 체크아웃**(PR 브랜치 작업 폴더나 머지한 `main`)에서 실행합니다. 설정의 마이그레이션 폴더가 그 설정 파일 옆의 `migrations/`라서, 파일이 없는 폴더에서는 적용할 것이 있어도 "No migrations to apply"로 보입니다.
3. Actions의 배포 실행을 다시 돌리거나(Re-run) 원래 폴더에서 `npm run deploy`로 배포합니다.

**터미널 없이 웹 화면에서(칸 추가만 하는 마이그레이션):** GitHub Actions의 수동 실행 워크플로 「운영 DB 구조 변경 적용」(`.github/workflows/d1-migrate.yml`)이 2번의 명령을 대신합니다. 자동으로는 돌지 않습니다.

1. 새 마이그레이션이 든 PR을 머지합니다. 자동 배포 「Deploy live Worker」가 "운영 D1에 적용하지 않은 마이그레이션" 때문에 빨간 X로 멈춥니다. 실사용 사이트는 그대로입니다.
2. 저장소 → Actions → 왼쪽 목록의 「운영 DB 구조 변경 적용」 → 오른쪽 「Run workflow」 → Branch는 `main` 그대로, 확인 칸에 `적용`을 적고 초록 「Run workflow」를 누릅니다.
3. 실행을 열어 「List pending migrations」 단계에서 적용할 파일 이름(예: `0021_meal_vote.sql`)을 확인합니다. 다음 단계가 적용하고 "적용했어요"로 끝나면 초록 체크입니다. 대기 파일이 없으면 아무것도 바꾸지 않고 끝납니다.
4. Actions → 「Deploy live Worker」에서 1번의 멈춘 실행을 열고 「Re-run all jobs」를 누릅니다. 초록이 되면 배포가 끝난 것입니다.

이 워크플로는 자동 배포와 같은 비밀(`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_WORKER_CONFIG`, 선택 `CLOUDFLARE_ACCOUNT_ID`)을 쓰고, 같은 줄(`live-deploy`)에 서서 배포와 겹치지 않습니다. 토큰에는 위 「자동 배포」 2번의 **D1 Edit** 권한이 있어야 합니다. 권한이 없으면 3번에서 "Authentication error"로 실패하고 DB는 바뀌지 않으니, 토큰에 D1 Edit를 켠 뒤(Cloudflare → My Profile → API Tokens → 그 토큰 Edit) 다시 실행합니다. 기존 행을 바꾸거나 표를 다시 만드는 마이그레이션은 이 워크플로 대신 위 2번의 백업부터 합니다.

적용 기록: `0020_guest_invites.sql`(게스트 신청)과 `0021_meal_vote.sql`(식사 옵션, `events.meal_vote` 칸 하나, 기존 일정은 1)은 모두 칸 추가라 위 웹 화면 순서로 적용합니다. 0021은 머지 → 멈춘 「Deploy live Worker」 → 「운영 DB 구조 변경 적용」 → Re-run 순서입니다(FLOW.md 16).

`0022_vote_options.sql`(일정과 투표, 참석 선택지, 사용자 결정 2026-12-09, FLOW.md 17)은 **기존 행을 바꾸고 `votes` 표를 다시 만드는** 마이그레이션이다. `votes.slot`의 CHECK(`early·late·no`)가 새 응답 `o1`~`o4`를 막아, SQLite에서는 CHECK를 바꾸려면 표를 새로 만들어야 한다. 이 저장소의 규칙대로 머지 뒤 「운영 DB 구조 변경 적용」으로 적용하되, 아래 순서를 지킨다.

1. **적용 전 확인:** PR의 `live:test`가 초록인지(마이그레이션 전후 비교 `worker/migrations.test.mjs`). D1은 Time Travel로 지난 7일(D1 Free 기준)의 어느 시점으로든 되돌릴 수 있어 따로 내보내기 파일을 만들지 않는다(회원 정보가 GitHub로 나가지 않게). 되돌리면 같은 D1을 쓰는 **모든 모임**의 데이터와 로그인(세션)이 함께 그 시점으로 돌아간다.
2. **적용 순서:** 적용은 열린 투표가 없는 시간에 한다(적용과 재배포 사이에 들어온 응답은 저장이 실패하거나, 되돌릴 때 사라진다). 머지 → 멈춘 「Deploy live Worker」 → 「운영 DB 구조 변경 적용」을 `적용`으로 실행 → 「List pending migrations」에 `0022_vote_options.sql` 확인 → 「Record restore point」 단계 로그의 **적용 직전 시각(UTC)과 북마크를 복사해 둔다** → 적용 → 멈춘 배포를 Re-run. 재배포(Re-run)가 실패하면 고쳐서 다시 돌리기를 기다리지 말고 바로 4번대로 DB도 되돌린다(옛 Worker는 새 `o1`·`o2` 응답을 읽지 못한다). 0022 한 파일이 한 번에 적용된다(D1은 파일마다 한 묶음으로 실행해 중간에 실패하면 적용되지 않은 상태로 남는다).
3. **적용 뒤 확인:** 운영 메뉴의 일정에서 기존 일정이 "선발 n · 후발 n · 불참 n"으로 예전과 같은 숫자인지, 일정 수정 창의 「투표」 묶음이 선발·후발 두 항목(이름·시간 그대로)과 그 아래 불참 줄로 열리는지, 출석 체크의 명단 순서가 그대로인지 본다.
4. **되돌리기:** 화면만 문제면 GitHub에서 PR을 Revert하고 `npx wrangler rollback`으로 이전 Worker로 돌린다. 이전 코드는 옛 칸(`early_time`·`late_time`, 지우지 않고 첫 두 선택지 시간을 비춤)을 읽지만, `votes.slot`이 `o1`·`o2`라 예전 응답을 읽지 못하므로 **DB도 함께 되돌린다:** 원래 폴더에서 `npx wrangler d1 time-travel restore DB --config worker/wrangler.production.local.json --timestamp=<2번의 적용 직전 시각>`(또는 `--bookmark=<북마크>`). 되돌린 시점 뒤의 응답과 로그인은 모든 모임에서 사라지니 적용 직후 바로 판단한다(Time Travel 보존은 D1 Free 기준 7일). 터미널을 쓰지 않으면 에이전트에게 이 명령을 맡긴다.

`0023_default_capacity.sql`(기본 신청 정원, 환씨 결정 2026-12-10, FLOW.md 19)은 `clubs.default_capacity` 칸 하나를 더하는(기존 모임 20) 칸 추가라 0021처럼 머지 → 멈춘 「Deploy live Worker」 → 「운영 DB 구조 변경 적용」 → Re-run 순서입니다.

`0024_attendance_option.sql`(출석 체크 옵션, 환씨 결정 2026-12-11, FLOW.md 21)은 `events.attendance_enabled` 칸 하나를 더하는(기존 일정 모두 1 = 출석 체크 켜짐) 칸 추가라 0023과 같은 순서입니다. 새 Worker는 이 칸을 읽고 쓰므로 적용 전에 배포가 끝나면 일정 화면이 오류를 냅니다: 머지 → 멈춘 「Deploy live Worker」 → 「운영 DB 구조 변경 적용」(`0024_attendance_option.sql` 확인) → Re-run. 되돌릴 때 칸은 남겨 둬도 옛 Worker가 읽지 않으니 Worker만 `npx wrangler rollback`으로 돌리면 됩니다.

`0003_one_database.sql`(모든 모임이 D1 하나를 씀)은 이 순서 대신 [PLATFORM.md](PLATFORM.md)의 2단계 이전 절차로 새 D1에 옮깁니다.

## 화면 변경과 출시 검증

- 소개 홈, 실사용 화면, 가상 체험이 [공통 테마](platform/theme.css)를 사용합니다. 밝은 면의 주요 버튼은 운영 사이드바와 같은 어두운 회녹색을 쓰고, 로고의 연두색은 선택에 씁니다. 선명한 다홍색은 오프닝과 공유 이미지의 브랜드 포인트에 사용합니다. 마감과 서비스 상태는 문구와 중립색으로 알립니다. 투표·공지와 운영 화면은 제목과 실제 기록을 먼저 배치합니다.
- 넥센타이어체는 모임 이름과 제목, 원티드 산스는 본문·입력·버튼에 사용합니다. 원티드 산스는 기본 글자 묶음을 먼저 쓰고 그 밖의 글자가 화면에 있을 때 전체 파일을 불러옵니다. [서체 출처](assets/fonts/README.md)
- **가상 체험 저장본 버전(환씨 결정 2026-12-11):** 가상 체험은 바꾼 내용을 브라우저 `localStorage` `badminton-club-design-v1`에 저장하고, 저장본의 `version`이 `state.js`의 `dataVersion`과 같을 때만 불러옵니다. 다르면 옛 저장본을 지우고 새 예시로 처음부터 시작합니다(옛 저장본을 고쳐 쓰지 않음). **체험 데이터의 구조나 예시를 바꾸는 PR은 `dataVersion`을 1 올립니다.** 방문자는 메뉴(운영진·회원)의 "체험 처음부터 다시" → 확인으로 언제든 지우고 새로 시작할 수 있습니다.
- 데스크톱은 왼쪽 사이드바에서 탐색과 계정 관리를 합니다. 휴대전화는 상단 메뉴 버튼으로 서랍을 엽니다. 주요 조작 영역은 최소 44px입니다. 모달과 모바일 메뉴는 ×·배경·Esc로 닫고 포커스와 스크롤을 복구합니다.
- 운영 화면은 섹션 전환, 추가·수정 창 열기, 저장 중, 저장 완료에 각각 짧은 피드백을 줍니다. 모션 줄이기에서도 진행과 완료를 읽을 수 있습니다. 입력, 처리 중, 성공, 실패를 확인합니다. 투표는 서버가 저장한 응답을 표시하고, 저장이 실패하면 입력한 선택을 유지합니다. 일시·출석·집계는 운영 화면에서 가상 기록을 입력한 뒤 API 결과와 대조합니다.
- 로그인 정보가 일치하지 않으면 성함을 유지하고 번호칸만 비웁니다. 번호칸에 빨간 표시와 짧은 좌우 모션을 적용하며, 모션 줄이기에서는 빨간 표시와 안내만 표시합니다. 왼쪽 화살표로 성함을 수정할 수 있습니다.
- **터치로 고르기(환씨 실기기 보고 2026-12-11):** 고르기 칸(종류·날짜·시간·급수·회원 선택 등), 둘·셋 중 고르기 칸, 체크, 정원 −·+는 휴대폰처럼 손가락 탭으로 눌러 값이 바뀌는지 봅니다. `npm run build && npm run touch:check`가 가상 체험의 새 일정·일정 수정·반복 설정·게스트 추가·출석 상세·회원 추가·회원 수정·회원 투표를 390·360px 터치 기기 프로필(`touchscreen.tap`, `locator.click` 아님)로 칸마다 누르고, 칸 이름(라벨 글자) 탭으로도 열리는지, 목록이 화면 안에 있는지, 열린 채 스크롤해도 칸을 따라가는지 확인합니다. 2026-12-13부터 목록은 칸 바로 아래 인라인 패널이라 패널이 `<label>` 안·popover·떠 있는 상자가 아닌지, 시간은 시와 분을 각각 탭한 뒤에도 패널이 열려 있고 "적용" 뒤 값이 바뀌는지, 패널이 칸이 속한 줄 아래에 폼(항목 목록) 폭과 같은 너비로 열리는지, 제목이 한 줄인지(높이), 항목 줄의 이름 칸이 패널을 열어도 움직이지 않는지도 봅니다(2026-12-13 추천안). 날짜와 시간을 한 칸에서 고르는 투표 마감은 값이 있으면 달력이 접힌 채 열려 적용 버튼이 스크롤 없이 보이는지, 바꾸기로 달력이 펼쳐지고 날짜를 고르면 다시 접히는지도 봅니다(단위 시험 `worker/form-pickers.test.mjs`가 같은 구조를 소스에서 확인). 실사용은 운영진 세션을 저장해 `npm run touch:check -- --live http://127.0.0.1:8787/clubs/suncok19/ --state 세션.json`. PR 검사의 `touch` 작업이 같은 점검(Chromium)을 돌립니다. 아이폰 사파리 자체는 실제 기기에서 확인합니다.
- **로딩 스켈레톤 맞추기(환씨 2026-12-15):** 실사용 화면을 여는 동안 보이는 스켈레톤(`worker/public/skeleton.mjs`)은 실제 화면과 같은 마크업이라, 화면 블록을 바꾸면 스켈레톤도 같이 바꿉니다. 로컬 실사용을 켜고 운영진·회원 세션을 저장한 뒤 `npm run skeleton:check -- --live http://127.0.0.1:8787/clubs/suncok19/ --state 운영진세션.json --member-state 회원세션.json`이 13가지 화면을 390·360px에서 열어 첫 카드·첫 줄·버튼 위치를 스켈레톤과 견주고 ±12px(`--tolerance`)를 넘으면 실패합니다. 일정·공지가 하나 이상 있어야 일정 하나·투표·공지 하나 화면을 엽니다. 켜진 서버와 세션이 필요해 PR 검사에는 없고, 스켈레톤 소스 구조는 `worker/skeleton.test.mjs`가 봅니다.
- 작은 화면의 Chromium과 WebKit에서 가로 넘침과 스크롤, 키보드 포커스, 오류 후 재시도, 카톡 링크의 로그인 후 복귀를 확인합니다. 설치 동작과 카톡 자체 미리보기는 실제 기기에서 확인합니다.

```sh
npm run build && npm run verify
npm run live:test && npm run live:build
npm run live:verify -- https://cockcockcock.pages.dev
```

마지막 명령은 운영 HTML, 정적 파일 해시, API 접근과 홈 화면 앱 주소를 검사합니다. 운영 화면에서 복사한 공유 주소를 `CLUB_VOTE_PATH`, `CLUB_NOTICE_PATH`에 지정하면 미리보기 경로와 실제 이미지 크기도 확인합니다. GitHub Actions는 가상 체험을 배포하고, 머지마다 실사용 Worker도 배포합니다(「자동 배포」).

최초 공개 URL에서는 회원 세션 없이 열었을 때 장소·일정 안내·공지 전체·내 기록이 내려오지 않고 투표 저장이 막히는지, 카톡 미리보기에는 공개한 일정·공지의 제목과 날짜(일정은 마감, 공지는 앞부분)만 보이고 비공개 기록은 모임명과 공유 유형만 보이는지 확인합니다. 가상 회원으로 투표하고 같은 모임의 운영진 화면에 반영되는지 확인합니다. 실제 초대 전에는 휴대전화에서 홈 화면 아이콘으로 운영진 페이지를 열고 로그인 유지도 점검합니다.

[Wrangler 로그인](https://developers.cloudflare.com/workers/wrangler/commands/general/) · [D1 마이그레이션](https://developers.cloudflare.com/d1/reference/migrations/) · [Workers Secret 관리](https://developers.cloudflare.com/workers/configuration/secrets/)

## 실사용 주소 배포

주소를 제공하는 Pages 프로젝트는 [pages/wrangler.jsonc](pages/wrangler.jsonc)에서 기존 Worker 서비스를 연결합니다. 운영 DB와 인증 비밀은 Worker 설정에서 관리합니다. 저장소 루트에서 게이트웨이를 변경했을 때 다음 명령으로 배포합니다.

```sh
npx wrangler pages deploy --cwd pages --project-name cockcockcock --branch main
```

이전 `workers.dev` 주소의 페이지 링크를 새 주소로 연결할 때는 운영 Wrangler 설정의 `vars`에 실제 이전 주소를 `CLUB_LEGACY_ORIGIN`, 새 Pages 주소를 `CLUB_PUBLIC_ORIGIN`으로 지정합니다. 기존 링크의 경로와 쿼리는 유지됩니다. 로그인 쿠키는 호스트별로 발급되므로 새 주소에서는 한 번 로그인합니다.
