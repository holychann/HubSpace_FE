# 다른 탭의 토큰 갱신으로 대시보드 목록이 사라지는 문제 수정 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 다른 탭이 같은 세션의 토큰을 갱신해도 대시보드 목록이 "조회 페이지 목록을 불러오지 못했습니다."로 바뀌지 않게 하고, 다른 탭에서 로그인·로그아웃했을 때 목록을 다시 불러오는 동작은 그대로 둔다.

**Architecture:** `src/utils/authStorage.js` 한 파일을 고친다. (1) 로그인 때 세션 id 를 토큰 다음, 맨 마지막에 쓴다. (2) 다른 탭의 `storage` 이벤트는 세션 id 가 바뀌었을 때(또는 저장소가 통째로 지워졌을 때)만 목록 캐시를 비운다. 테스트는 `node --test` 에서 `window`·`localStorage` 를 흉내 내 실제 리스너와 저장 순서를 확인하고, 마지막에 프로덕션 빌드 + 가짜 API + 헤드리스 Chrome 두 탭으로 실제 동작을 확인한다.

**Tech Stack:** React 19, Vite, axios, `node --test`(jsdom 없음), Node 22 내장 `WebSocket`(CDP).

**Spec:** 별도 문서 없음. 아래 "원인과 결정" 절이 근거다(2026-12-16 조사).

## 원인과 결정

- 원인(재현 완료): 한 탭이 토큰을 갱신하면 `writeAuthSession` 이 `accessToken`, `authExpiresAt` 을 차례로 쓴다. 다른 탭은 이를 `storage` 이벤트 두 번으로 받고, `authStorage.js:28` 리스너가 받을 때마다 `clearEventListCache()` 를 부른다. 첫 이벤트로 `/v1/events` 를 다시 요청하는 중에 두 번째 이벤트가 캐시를 또 비우고 같은 요청을 보낸다. 이 요청은 `ApiClient.js:100` 의 중복 요청 차단에 걸려 `'중복 요청 차단됨'` 으로 실패한다. 첫 응답은 `eventListCache` 의 version 검사로 버려진다. 캐시가 빈 채 실패했으므로 화면에는 "총 0개"와 오류 문구가 뜬다. `useFetchEvents` 는 세션이 바뀔 때만 다시 조회하므로 새로고침 전까지 그대로 남는다. 탭이 하나뿐이면 생기지 않는다(같은 탭의 쓰기는 `storage` 이벤트를 만들지 않음).
- 결정 1: 같은 세션의 토큰 갱신은 목록과 관계없다. 같은 탭에서 갱신할 때는 이미 캐시를 유지한다(`authStorage.js:107` 주석). 그러므로 다른 탭 리스너는 세션 id(`authSessionId`) 변경과 `key === null`(저장소 전체 삭제)에만 캐시를 비운다. 로그인(`setAuthSession`)과 로그아웃(`clearAuthSession`)은 항상 세션 id 를 새로 쓰므로 세션이 바뀌는 경우를 놓치지 않는다.
- 결정 2: 지금 `setAuthSession` 은 세션 id 를 토큰보다 먼저 쓴다. 결정 1만 적용하면, 다른 탭에서 다른 계정으로 로그인할 때 이 탭이 세션 id 이벤트를 받은 시점에 아직 이전 계정 토큰이 보일 수 있다. 그러면 이전 계정 목록을 새 세션 캐시에 넣는다. 다른 탭에는 변경이 쓴 순서대로 전달되므로, 세션 id 를 맨 마지막에 쓰면 그 이벤트를 받을 때 새 토큰이 이미 보인다. `clearAuthSession` 은 이미 세션 id 를 마지막에 쓴다.
  - 최종 리뷰 뒤 변경: 세션 id 를 마지막에 쓰면 다른 탭이 "새 토큰 + 이전 세션 id"를 보는 순간이 생긴다. 그 순간 401 을 받은 이전 계정의 요청이 새 계정 토큰으로 재전송될 수 있다. 그래서 로그인도 로그아웃처럼 이전 토큰을 지우고 → 세션 id 를 바꾸고 → 새 토큰을 쓴다. 이렇게 하면 토큰과 세션 id 가 어긋나 보이는 순간이 없다.

## Global Constraints

- 작업 폴더: 실행하는 세션의 스크래치패드 아래 `wt-cross-tab-refresh` 에 만든 git worktree(이하 `<WT>`), 브랜치 `fix/dashboard-cross-tab-refresh`, 기준은 실행 시점의 `main`(계획 작성 때 `9f59187`). Desktop 은 iCloud 동기화라 `node_modules` 를 두지 않는다. 공유 트리(`frontend/HubSpace_FE`)에서는 작업하지 않는다.
- 확인용 가짜 API·CDP 스크립트는 저장소 밖, 스크래치패드 아래 `cross-tab-harness`(이하 `<H>`)에 둔다. 저장소에 넣지 않는다.
- 바꾸지 않는 것: `ApiClient.js` 의 중복 요청 차단, `fetchEvents.js` 의 실패 처리, `eventListCache.js`, `App.jsx` 의 자동 갱신 타이머, `authRefresh.js`.
- 주석·커밋 메시지는 한국어. 형식은 `fix: ...` + 빈 줄 + `- ` 줄 본문 + 빈 줄 + `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- 푸시와 main 병합은 사용자 확인 뒤에 한다(main push 는 Amplify 가 바로 배포한다).

## Review Focus

1. 다른 탭에서 다른 계정으로 로그인: 이 탭 목록은 새 계정 것으로 바뀌어야 하고, 이전 계정 목록이 새 세션에 남으면 안 된다. → Task 1 `로그인하면 토큰을 모두 저장한 뒤 마지막에 세션 id 를 바꾼다`, Task 3 시나리오 B.
2. 다른 탭에서 로그아웃: 이 탭도 로그인 화면으로 가야 한다(기존 동작 유지). → Task 2 `다른 탭에서 세션 id 가 바뀌면 목록 캐시를 비운다`, Task 3 시나리오 C.
3. 이 탭이 직접 토큰을 갱신한 뒤에도 자동 갱신이 다시 예약돼야 한다. `App.jsx` 는 `auth-session-changed` 알림을 받아 다시 예약하므로, 알림을 보내는 위치를 옮긴 뒤에도 갱신마다 정확히 한 번 나가야 한다. → Task 1 `토큰 갱신은 세션 id 를 바꾸지 않고 알림을 한 번 보낸다`, Task 3 시나리오 A 의 `/jwt/refresh` 반복.
4. 갱신이 여러 번 이어져도 목록이 유지되고, 갱신 때문에 `/v1/events` 를 다시 부르지 않아야 한다. → Task 3 시나리오 A(40초, 갱신 3회 이상).
5. 다른 탭에서 저장소를 통째로 지움(`key === null`): 목록 캐시를 비운다. → Task 2 `다른 탭에서 저장소를 통째로 지우면 목록 캐시를 비운다`.

범위 밖(알고 남겨 두는 것): `/v1/events` 조회가 진행 중일 때 다른 탭에서 로그인·로그아웃하면 같은 중복 차단 경합이 남는다. 드물고, 고치려면 중복 차단이나 재시도 쪽을 바꿔야 하므로 별도 작업으로 한다. 다른 탭에서 계정을 바꿨을 때 이 탭 헤더의 닉네임이 그대로인 것도 기존 동작이며 이번 범위가 아니다.

---

### Task 1: 로그인 때 세션 id 를 토큰 다음에 저장

**Files:**
- Modify: `src/utils/authStorage.js:1-3`(import 에 `.js` 붙이기), `:34-57`(`writeAuthSession`, `setAuthSession`), `:106-112`(`refreshAuthSession`)
- Create: `src/utils/authStorage.test.js`

**Interfaces:**
- Produces:
  - 내보내는 함수의 이름·인자는 그대로: `setAuthSession({ accessToken, refreshToken? })`, `refreshAuthSession(accessToken)`, `clearAuthSession()`, `getAuthSessionId()`, `getStoredAccessToken()`, `getAuthEventName()`.
  - 내부 함수 `writeAuthTokens({ accessToken, refreshToken })`: 지금 `writeAuthSession` 에서 `emitAuthChange()` 만 뺀 것. 알림은 부르는 쪽(`setAuthSession`, `refreshAuthSession`)이 쓰기를 모두 마친 뒤 한 번 보낸다.
  - 테스트 파일의 준비 코드와 도우미 `makeToken(expSeconds)`, `fireStorage(key)`, `writes`(쓰기 기록 배열). Task 2 가 같은 파일에 테스트를 더한다.

- [ ] **Step 1: worktree 준비**

```bash
SHARED=/Users/holychan/Desktop/project/허브스페이스/frontend/HubSpace_FE
git -C "$SHARED" status --short   # 남의 변경이 있어도 건드리지 않는다
git -C "$SHARED" worktree add -b fix/dashboard-cross-tab-refresh "<WT>" main
cp "$SHARED/.env" "<WT>/.env"
cd "<WT>" && npm ci
mkdir -p docs/superpowers/plans
mv "$SHARED/docs/superpowers/plans/2026-12-16-dashboard-cross-tab-refresh.md" docs/superpowers/plans/
git add docs/superpowers/plans/2026-12-16-dashboard-cross-tab-refresh.md
git commit -m "docs: 다른 탭 토큰 갱신으로 대시보드 목록이 사라지는 문제 수정 계획"   # 본문 없이, 끝에 Co-Authored-By 줄
```

계획 파일은 공유 트리에 추적되지 않은 채 놓여 있으므로 옮겨서 지운다. 남겨 두면 나중에 ff 병합할 때 같은 경로 충돌이 난다.

- [ ] **Step 2: import 에 확장자 붙이기**

`authStorage.js` 1~3행의 `'./eventListCache'`, `'./authToken'`, `'./nicknameCache'` 를 `.js` 를 붙인 경로로 바꾼다. Node ESM 은 확장자가 없으면 모듈을 찾지 못한다. Vite 동작은 같다.

- [ ] **Step 3: 실패하는 테스트 작성** (`src/utils/authStorage.test.js`)

파일 머리에서 전역을 흉내 낸 뒤 동적 import 한다. `authStorage.js` 는 불러올 때 `window` 에 리스너를 달기 때문에 정적 import 를 쓰면 안 된다.

```js
// node --test 로 실행한다. 브라우저 window·localStorage 를 흉내 낸 뒤 authStorage 를 불러온다(불러올 때 storage 리스너를 단다).
globalThis.window = new EventTarget()
const store = new Map()
const writes = []   // 'set <key>' / 'remove <key>' 를 쓴 순서대로
globalThis.localStorage = { getItem, setItem(기록 + 저장), removeItem(기록 + 삭제) }
const auth = await import('./authStorage.js')
const cache = await import('./eventListCache.js')
// eslint 전역이 globals.browser 뿐이므로 Buffer 대신 btoa 를 쓴다(getTokenExpiresAt 은 패딩이 있어도 읽는다).
const makeToken = (expSeconds) => `${btoa(JSON.stringify({ alg: 'none' }))}.${btoa(JSON.stringify({ exp: expSeconds }))}.sig`
const fireStorage = (key) => window.dispatchEvent(Object.assign(new Event('storage'), { key }))
// beforeEach: store.clear(); writes.length = 0; cache.clearEventListCache()
```

테스트(토큰은 `makeToken(지금 초 + 3600)`):

```js
test('로그인하면 토큰을 모두 저장한 뒤 마지막에 세션 id 를 바꾼다', () => {
  // auth.setAuthSession({ accessToken: token })
  // const sets = writes.filter((w) => w.startsWith('set '))
  // assert.equal(sets.at(-1), 'set authSessionId')
  // assert.ok(sets.indexOf('set accessToken') < sets.indexOf('set authSessionId'))
  // assert.ok(sets.indexOf('set authExpiresAt') < sets.indexOf('set authSessionId'))
})
test('로그인 알림을 받을 때는 새 토큰과 새 세션 id 가 이미 저장돼 있다', () => {
  // 이전 세션 id 를 적어 두고, auth.getAuthEventName() 리스너({ once: true })에서 getStoredAccessToken()·getAuthSessionId() 를 기록
  // setAuthSession 뒤: 기록된 토큰 === token, 기록된 세션 id 는 null 아니고 이전 값과 다름
})
test('토큰 갱신은 세션 id 를 바꾸지 않고 알림을 한 번 보낸다', () => {
  // setAuthSession({ accessToken: token1 }) 뒤 세션 id 를 적어 둠, 알림 횟수 세기 시작
  // auth.refreshAuthSession(token2)
  // assert: getAuthSessionId() 그대로, getStoredAccessToken() === token2, 알림 횟수 === 1
})
test('로그아웃하면 토큰을 지운 뒤 마지막에 세션 id 를 바꾼다', () => {
  // setAuthSession 뒤 writes 비우고 auth.clearAuthSession()
  // assert.equal(writes.at(-1), 'set authSessionId')
  // 'remove accessToken', 'remove authExpiresAt' 이 그보다 앞에 있음
})
```

- [ ] **Step 4: 실패 확인**

Run: `node --test src/utils/authStorage.test.js`
Expected: 첫 테스트만 FAIL(`'set authExpiresAt'` 이 `'set authSessionId'` 와 다르다는 AssertionError). 나머지 셋은 지금 동작을 고정하는 테스트라 PASS. 모듈을 못 찾는다는 오류가 나면 Step 2 가 빠진 것이다.

- [ ] **Step 5: 구현**

- `writeAuthSession` 을 `writeAuthTokens` 로 바꾸고 `emitAuthChange()` 를 뺀다.
- `setAuthSession`: 캐시 비우기 두 줄 → `writeAuthTokens(session)` → `localStorage.setItem(SESSION_ID_KEY, crypto.randomUUID())` → `emitAuthChange()`. 세션 id 줄 위에 이유를 주석으로 남긴다(다른 탭은 세션 id 변경을 보고 목록을 다시 조회하므로 그때 새 토큰이 이미 보여야 한다).
- `refreshAuthSession`: `writeAuthTokens(...)` 뒤 `emitAuthChange()`.

- [ ] **Step 6: 통과 확인**

Run: `node --test src/utils/authStorage.test.js && npm run test && npm run lint`
Expected: 새 파일 4개 PASS, 전체 테스트 실패 0, lint 오류 0.

- [ ] **Step 7: 커밋**

```bash
git add src/utils/authStorage.js src/utils/authStorage.test.js
git commit   # fix: 로그인할 때 세션 id 를 토큰 다음에 저장
             # 본문: 다른 탭이 세션 id 변경을 받을 때 새 토큰이 이미 보이게 함 / 알림은 쓰기를 모두 마친 뒤 한 번 / authStorage 단위 테스트 추가
```

### Task 2: 다른 탭의 storage 이벤트는 세션 변경에만 목록 캐시를 비움

**Files:**
- Modify: `src/utils/authStorage.js:26-32`(storage 리스너와 그 주석)
- Test: `src/utils/authStorage.test.js`

**Interfaces:**
- Consumes: Task 1 테스트 파일의 `fireStorage(key)`, `cache`(`loadEventList`, `getEventListCache`).
- Produces: 없음(모듈 동작만 바뀜).

- [ ] **Step 1: 실패하는 테스트 추가**

목록 채우기: `await cache.loadEventList(async () => ({ events: [{ id: 'e1' }], count: 1 }))`.

```js
test('다른 탭이 같은 세션의 토큰을 갱신해도 목록 캐시를 그대로 둔다', async () => {
  // 채운 뒤 const before = cache.getEventListCache()
  // fireStorage('accessToken'); fireStorage('authExpiresAt'); fireStorage('refreshToken'); fireStorage('userNickname')
  // assert.equal(cache.getEventListCache(), before)   // 같은 객체: 비우지도 바꾸지도 않음
})
test('다른 탭에서 세션 id 가 바뀌면 목록 캐시를 비운다', async () => {
  // 채운 뒤 session 을 적어 두고 fireStorage('authSessionId')
  // assert.equal(events, null); assert.equal(session, 이전 + 1)
})
test('다른 탭에서 저장소를 통째로 지우면 목록 캐시를 비운다', async () => {
  // fireStorage(null) → events null, session + 1
})
```

- [ ] **Step 2: 실패 확인**

Run: `node --test src/utils/authStorage.test.js`
Expected: `다른 탭이 같은 세션의 토큰을 갱신해도 목록 캐시를 그대로 둔다` 만 FAIL(다른 객체). 나머지는 PASS.

- [ ] **Step 3: 구현**

조건을 `e.key === null || e.key === SESSION_ID_KEY` 로 바꾼다. 위 주석은 "다른 탭에서 로그인·로그아웃해 세션이 바뀌면 비운다. 같은 세션의 토큰 갱신에는 비우지 않는다(갱신 한 번에 이벤트가 여러 번 와 다시 조회하던 요청이 중복 차단에 걸렸다)."는 뜻으로 고친다.

- [ ] **Step 4: 통과 확인**

Run: `node --test src/utils/authStorage.test.js && npm run test && npm run lint && npm run build`
Expected: 새 파일 7개 PASS, 전체 실패 0, lint 오류 0, build 성공.

- [ ] **Step 5: 커밋**

```bash
git add src/utils/authStorage.js src/utils/authStorage.test.js
git commit   # fix: 다른 탭의 토큰 갱신으로 대시보드 목록이 사라지던 문제 수정
             # 본문: 원인 한 줄(갱신 한 번에 storage 이벤트 두 번 → 두 번째 조회가 중복 차단) / 세션 id 변경·저장소 전체 삭제에만 비움 / 테스트 추가
```

### Task 3: 두 탭으로 실제 동작 확인

**Files:** 저장소 파일 없음. `<H>/api.mjs`, `<H>/drive.mjs` 를 새로 만든다.

**Interfaces:**
- Consumes: Task 2 까지 커밋된 `<WT>`.

- [ ] **Step 1: 가짜 API 작성** (`<H>/api.mjs`, node `http`, 포트 8787)

- CORS: `Access-Control-Allow-Origin` 은 요청 Origin 그대로, `Allow-Credentials: true`, `Allow-Headers: Content-Type, Authorization`, `Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS`. `OPTIONS` 는 204.
- 토큰: `base64url({"alg":"none"}).base64url({"sub":<계정>,"exp":<지금 초 + 70>}).sig`. 수명이 70초이므로 자동 갱신이 약 10초마다 일어난다.
- 상태: `account = 'alice'`, `loggedOut = false`.
- `GET /token` → `{ accessToken: token('alice') }`(로그인 상태 만들기용). `POST /jwt/refresh` → `loggedOut` 이면 401, 아니면 `{ accessToken: token(account) }`. `POST /jwt/exchange` → `account = 'bob'`, `loggedOut = false`, `{ accessToken: token('bob') }`. `POST /logout` → `loggedOut = true`, 200 `{}`.
- `GET /v1/events` → 300ms 뒤 응답. Authorization 토큰의 `sub` 가 alice 면 제목 `alice 이벤트`, bob 이면 `bob 이벤트` 인 이벤트 1건(`eventType: 'FILE'`, `isActive: true`, `createdAt`·`activeUntil` 오늘, `count: 3`, `viewCount: 1`) + `count: 1`. `GET /user` → `{ nickname: sub }`.
- 요청마다 `[+초] METHOD URL sub=<sub>` 를 출력한다.

- [ ] **Step 2: CDP 스크립트 작성** (`<H>/drive.mjs <시나리오>`)

- 헤드리스 Chrome: `--headless=new --remote-debugging-port=9333 --user-data-dir=<H>/profile-<시나리오>-<시각>`. 탭은 `PUT http://localhost:9333/json/new?about:blank` 로 만들고, 각 탭의 `webSocketDebuggerUrl` 에 Node 22 `WebSocket` 으로 붙는다.
- 탭마다 `Page.addScriptToEvaluateOnNewDocument` 로 기록을 심는다: `storage` 이벤트(capture)의 key, `XMLHttpRequest.prototype.open` 의 method·url 을 시각과 함께 `window.__log` 에 넣는다.
- 탭 A: `http://localhost:4199/login` → `/token` 으로 받은 토큰을 `localStorage.accessToken` 에, `crypto.randomUUID()` 를 `authSessionId` 에 넣고 → `/dashboard`. 탭 B: `/dashboard`.
- 2초마다 탭별로 읽는다: `location.pathname`, `.dashBoard-header__info` 글자, `.dashBoard-eventList` 글자, `useFetchEvents` 의 실패 상태. 실패 상태는 `.dashBoard-eventList` 요소의 `__reactFiber$…` 키에서 `.return` 을 따라 올라가며 `memoizedState` 훅 목록 중 `session`·`message` 키를 가진 객체를 찾는다.
- 시나리오:
  - `A`: 그대로 40초 관찰.
  - `B`: 15초 관찰 뒤 탭 B 를 `/cookie` 로 보내고 10초 더 관찰.
  - `C`: 15초 관찰 뒤 탭 B 에서 `fetch('http://localhost:8787/logout', { method: 'POST' })` 를 보내고, `clearAuthSession` 과 같은 순서로 `userNickname`·`accessToken`·`refreshToken`·`authExpiresAt` 을 지운 뒤 `authSessionId` 에 새 값을 쓴다. 그다음 5초 관찰.
- 끝나면 탭별 `__log` 와 마지막 실패 상태를 출력한다.

- [ ] **Step 3: 수정 전 빌드로 하네스가 버그를 잡는지 확인**

```bash
cd "<WT>"
git checkout "$(git merge-base HEAD main)" -- src/utils/authStorage.js   # 브랜치 기준 커밋의 수정 전 파일
VITE_SERVER_DOMAIN=http://localhost:8787 npx vite build --outDir "<H>/dist-before" --emptyOutDir
git checkout HEAD -- src/utils/authStorage.js && git status --short   # 출력이 비어야 한다
VITE_SERVER_DOMAIN=http://localhost:8787 npx vite build --outDir "<H>/dist-after" --emptyOutDir
```

`dist-before` 를 `npx vite preview --outDir <H>/dist-before --port 4199 --strictPort` 로 띄우고 시나리오 A 를 돌린다.
Expected: 한쪽 탭이 갱신 직후 "총 0개" + "조회 페이지 목록을 불러오지 못했습니다."가 되고, 실패 상태 `message` 가 `'중복 요청 차단됨'` 이다. 이렇게 되지 않으면 하네스가 잘못된 것이니 고친 뒤 진행한다.

- [ ] **Step 4: 수정 후 빌드로 세 시나리오 확인**

`dist-after` 를 같은 포트로 띄우고, 시나리오마다 가짜 API 를 다시 시작한 뒤 돌린다.
Expected:
- A: 두 탭 모두 매번 "총 1개" + `alice 이벤트`, 실패 상태 `{ session: -1, message: null }`. API 로그에 `/jwt/refresh` 가 3회 이상 있다. 갱신을 받은 탭의 `__log` 에는 `storage accessToken`·`storage authExpiresAt` 이 있지만, 그 뒤에 `GET …/v1/events` 가 없다(첫 진입 1건뿐).
- B: 탭 A 목록이 `bob 이벤트` 로 바뀌고, 오류 문구가 한 번도 보이지 않는다. 탭 A 의 `__log` 에서 `storage authSessionId` 뒤 `/v1/events` 가 1건이다. API 로그에서 그 요청은 `sub=bob` 이다. 바뀐 뒤 `alice 이벤트` 가 다시 보이지 않는다.
- C: 탭 A 가 5초 안에 `/login` 으로 이동하고, API 로그에 `/jwt/refresh` 401 이 있다.

- [ ] **Step 5: 정리**

띄운 Chrome·preview·API 프로세스를 PID 로 끝낸다. 결과(시나리오별 탭 상태 줄, API 로그 요약)는 사용자 보고에 붙인다. 커밋할 것은 없다.

### Task 4: 마무리

- [ ] **Step 1:** `superpowers:finishing-a-development-branch` 를 따른다. main 이 움직였으면 `<WT>` 에서 `git merge main` 후 `npm run test && npm run lint && npm run build`.
- [ ] **Step 2:** 사용자에게 결과를 보고하고, main 병합·푸시 여부를 묻는다. 승인되면 공유 트리에서 `git merge --ff-only fix/dashboard-cross-tab-refresh`(안 되면 `<WT>` 에서 다시 main 을 받는다) → `git push`.
- [ ] **Step 3:** `git worktree remove "<WT>"`(브랜치는 남긴다).
