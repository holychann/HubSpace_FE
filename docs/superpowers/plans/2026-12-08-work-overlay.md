# 작업 중 화면 전체 오버레이 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 이벤트 삭제·종료·이름 수정·파일 변경을 요청한 때부터 끝날 때까지 화면 전체를 막고, 무엇을 처리 중인지 보여 주는 오버레이를 만든다.

**Architecture:** 시간 규칙을 가진 작은 저장소(`workOverlayStore.js`)와, 어디서나 부르는 `runWork(options, task)` 를 둔다. `App` 에 한 번 둔 `<WorkOverlay />` 가 저장소를 구독해 `document.body` 로 포털을 띄운다. 오버레이가 부르는 컴포넌트 밖에 있으므로, 카드가 지워지거나 페이지가 바뀌어도 최소 표시 시간을 지킨다.

**Tech Stack:** React 19(`useSyncExternalStore`, `createPortal`), Vite, plain CSS, `node --test`(jsdom 없음).

**Spec:** `docs/superpowers/specs/2026-12-08-work-overlay-design.md`

## Global Constraints

- 작업 폴더: `/private/tmp/claude-501/-Users-holychan-Desktop-project-------/eeb9b57a-f8b8-4c47-ab1b-538056c9f7a3/scratchpad/wt-work-overlay` (브랜치 `feat/work-overlay`). 명령은 모두 여기서 실행한다.
- 시간: 보이기 시작 0.3초(`SHOW_DELAY_MS = 300`), 페이드인 0.2초, 한 번 보이면 최소 0.6초(`MIN_VISIBLE_MS = 600`), 늦어짐 문구 15초(`SLOW_NOTICE_MS = 15000`).
- 문구(그대로): "이벤트를 삭제하고 있어요", "이벤트를 종료하고 있어요", "이벤트 이름을 바꾸고 있어요", "명단을 새 파일로 바꾸고 있어요", 늦어짐 "응답이 평소보다 늦어지고 있어요. 조금만 기다려 주세요."
- 모양(라이트): `rgba(240, 244, 255, 0.68)` + `backdrop-filter: blur(4px)` + `LoadingSpinner` size 48 + 15px medium 문구 + 그 아래 13px 한 줄 보조 문구(넘치면 말줄임, 색 `#667196`).
- 모양(다크): `body:has(.adminLayout[data-theme='dark']) .workOverlay` 에서 `--home-dark-*` 색을 쓴다(`src/styles/palette.css`).
- 오버레이 z-index 는 1100(모달 1000, 푸터 200, 헤더 100 위).
- 건드리지 않는 것: 생성 흐름(`CsvCreatePage`, `FormCreatePage`, `EventButton`, `EventCreateConfirmModal`)과 `ConfirmModal` 의 `isProcessing` 기능. 브라우저 뒤로 가기·새로고침(Cmd+R 등)은 막지 않는다.
- 주석·커밋 메시지는 한국어, 기존 형식(`feat: ...` + 본문 `- ` 줄 + 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`).

## Review Focus

1. 금방 실패하는 요청(로컬 미리보기의 삭제·이름 수정은 바로 거절됨): 오버레이가 번쩍이지 않고, 실패 토스트가 뜨고, `#root` 의 `inert` 가 풀려 화면을 다시 누를 수 있어야 한다. → Task 1 테스트 `빠르게 실패하면 보이지 않고 오류를 그대로 던진다`, Task 6 브라우저 확인.
2. 삭제 성공으로 카드가 목록에서 사라지는 순간에도 오버레이가 남아 최소 시간을 지켜야 한다. → Task 3 Step 4 브라우저 확인(종료로 확인).
3. 오버레이가 떠 있는 동안 Tab·Space·방향키·휠·터치 스크롤로 뒤 화면이 움직이거나 포커스가 빠지지 않아야 한다. → Task 2 Step 5.
4. 이름 수정이 실패하면 모달이 입력한 이름 그대로 다시 보이고 입력칸에 포커스가 있어야 한다. → Task 6 브라우저 확인.
5. 이미 작업 중일 때 `runWork` 가 또 불리면 오버레이 상태가 꼬이지 않아야 한다. → Task 1 테스트 `작업 중에 또 부르면 거절한다`.

---

### Task 1: 오버레이 시간 규칙 저장소

**Files:**
- Create: `src/components/workOverlay/workOverlayStore.js`
- Test: `src/components/workOverlay/workOverlayStore.test.js`

**Interfaces:**
- Produces:
  - `SHOW_DELAY_MS`, `MIN_VISIBLE_MS`, `SLOW_NOTICE_MS` (number), `SLOW_NOTICE` (string, 늦어짐 문구)
  - `createWorkOverlayStore({ setTimer = setTimeout, clearTimer = clearTimeout, now = Date.now } = {})` → `{ getState, subscribe, run }`
    - `getState(): { active: boolean, visible: boolean, slow: boolean, message: string, detail: string | null }` — 바뀔 때마다 새 객체, 안 바뀌면 같은 객체(`useSyncExternalStore` 용). 처음 값은 `{ active: false, visible: false, slow: false, message: '', detail: null }`.
    - `subscribe(listener: () => void): () => void`
    - `run({ message: string, detail?: string | null }, task: () => Promise<T>): Promise<T>`
  - `workOverlay` = 기본 타이머로 만든 저장소 하나, `runWork(options, task)` = `workOverlay.run(options, task)`

- [ ] **Step 1: 실패하는 테스트 작성**

가짜 시계를 테스트 파일 안에 둔다. `advance(ms)` 는 시간을 옮기며 기한이 된 타이머를 시각 순서대로 실행하고, 하나 실행할 때마다 `await flush()`(= `new Promise((r) => setTimeout(r, 0))`) 로 Promise 콜백을 비운다. 작업은 `deferred()`(밖에서 resolve/reject 하는 Promise)로 만든다.

```js
test('0.3초 안에 끝나면 막기만 하고 보이지 않는다', async () => {
  // task 를 200ms 에 resolve('ok')
  // 시작 직후: active true, visible false, message '이벤트를 삭제하고 있어요', detail '간식행사'
  // run 결과 'ok', 끝난 뒤 state 는 처음 값과 같다(deepEqual)
  // subscribe 로 모은 state 중 visible true 가 한 번도 없다
})
test('0.3초가 지나면 보이고, 보인 뒤 최소 0.6초 유지한다', async () => {
  // task 400ms 에 resolve. 299ms: visible false / 300ms: visible true
  // 400ms~899ms: active true, run 아직 안 끝남 / 900ms: active false, run 끝남
})
test('보인 지 0.6초가 넘은 작업은 끝나는 즉시 걷힌다', async () => {
  // task 2000ms 에 resolve → 2000ms 에 active false
})
test('늦게 실패해도 최소 시간 뒤 걷히고 오류를 그대로 던진다', async () => {
  // task 500ms 에 reject(err) → 899ms: active true / 900ms: active false, run 이 같은 err 로 reject
})
test('빠르게 실패하면 보이지 않고 오류를 그대로 던진다', async () => {
  // task 50ms 에 reject(err) → 50ms: active false, visible 한 번도 true 아님, 같은 err
})
test('15초가 지나면 늦어짐을 알리고, 끝나면 되돌린다', async () => {
  // 14999ms: slow false / 15000ms: slow true / 끝난 뒤 slow false
})
test('작업 중에 또 부르면 거절한다', async () => {
  // 첫 run 진행 중 두 번째 run → Error('이미 처리 중인 작업이 있습니다.') 로 reject, 첫 run 의 state 는 그대로
})
test('기본 저장소와 runWork 를 내보낸다', () => {
  // SHOW_DELAY_MS 300, MIN_VISIBLE_MS 600, SLOW_NOTICE_MS 15000,
  // SLOW_NOTICE '응답이 평소보다 늦어지고 있어요. 조금만 기다려 주세요.', typeof runWork === 'function'
})
```

- [ ] **Step 2: 테스트가 실패하는지 확인**

Run: `node --test src/components/workOverlay/workOverlayStore.test.js`
Expected: FAIL (모듈을 찾을 수 없음)

- [ ] **Step 3: `workOverlayStore.js` 구현**

`run` 은 이렇게 동작한다: 작업 중이면 거절 → `active` 로 바꾸고 0.3초 타이머(보이기, 보인 시각 기록)와 15초 타이머(slow)를 건다 → `task()` 를 기다린다(성공·실패 모두) → 보였다면 `MIN_VISIBLE_MS - (now() - 보인 시각)` 만큼 더 기다린다(0 이하면 바로) → 두 타이머를 지우고 처음 상태로 되돌린 뒤 결과를 돌려주거나 오류를 다시 던진다. 상태가 바뀔 때마다 리스너를 부른다.

- [ ] **Step 4: 테스트 통과 확인**

Run: `node --test src/components/workOverlay/workOverlayStore.test.js`
Expected: 8 pass, 0 fail. 이어서 `npm run test` 전체도 fail 0.

- [ ] **Step 5: 커밋**

```bash
git add src/components/workOverlay/workOverlayStore.js src/components/workOverlay/workOverlayStore.test.js
git commit -m "feat: 화면 전체 작업 오버레이의 시간 규칙을 만듦" # 본문과 Co-Authored-By 줄 포함
```

---

### Task 2: 오버레이 화면과 App 연결

**Files:**
- Create: `src/components/workOverlay/WorkOverlay.jsx`, `src/components/workOverlay/WorkOverlay.css`
- Modify: `src/App.jsx` (`<Toaster ... />` 바로 앞에 `<WorkOverlay />`)
- Modify: `src/mocks/localPreview.js` (`getLocalPreviewPrivatePost` 의 성공 응답을 1200ms 늦춤)
- Modify: `DESIGN_GUIDE.md` 5.6 "화면 전체 작업" 항목

**Interfaces:**
- Consumes: `workOverlay.subscribe`, `workOverlay.getState` (Task 1)
- Produces: `export default function WorkOverlay()` — props 없음

- [ ] **Step 1: `WorkOverlay.jsx` 구현**

- `useSyncExternalStore(workOverlay.subscribe, workOverlay.getState)`. `active` 가 false 면 `null`.
- `createPortal(..., document.body)`. 최상위 `<div className='workOverlay' data-visible={visible} role='status' aria-live='polite' aria-busy='true' tabIndex={-1}>` 안에 `LoadingSpinner`(size 48, `color='currentColor'`, `className='workOverlay__spinner'`), `<p className='workOverlay__message'>{message}</p>`, `detail` 이 있으면 `<p className='workOverlay__detail' title={detail}>`, `slow` 면 `<p className='workOverlay__slow'>{SLOW_NOTICE}</p>`.
- `active` 동안 effect: 이전 `document.activeElement` 를 기억 → `document.getElementById('root').inert = true` → 오버레이에 `focus({ preventScroll: true })` → 오버레이에 `wheel`·`touchmove` 를 `{ passive: false }` 로 걸어 `preventDefault` → `document` keydown 에서 `Tab`, `' '`, `PageUp`, `PageDown`, `Home`, `End`, `ArrowUp`, `ArrowDown`, `ArrowLeft`, `ArrowRight` 만 `preventDefault`(Cmd+R 같은 단축키는 그대로). 정리할 때 `inert = false`, 리스너 제거, 이전 요소가 `isConnected` 면 포커스를 되돌린다.

- [ ] **Step 2: `WorkOverlay.css` 작성**

- `.workOverlay`: `position: fixed; inset: 0; z-index: 1100;` 가운데 세로 정렬, 바깥 여백 24px, `cursor: progress`, 배경과 블러는 Global Constraints 값, `color: var(--color-text)`, `opacity: 0`(보이지 않아도 클릭은 막는다), `outline: none`.
- `.workOverlay[data-visible='true']`: `opacity: 1; transition: opacity 0.2s ease;`
- `.workOverlay__spinner`: `margin: 0 0 16px` (`LoadingSpinner` 기본 `margin: 100px auto` 를 덮어쓴다).
- `.workOverlay__message`: 15px, font-weight 500, margin 0. `.workOverlay__detail`·`.workOverlay__slow`: 13px, `#667196`, margin-top 6px, `max-width: min(360px, 100%)`. detail 은 `white-space: nowrap; overflow: hidden; text-overflow: ellipsis`. slow 는 줄바꿈 허용, 가운데 정렬.
- 다크: `body:has(.adminLayout[data-theme='dark']) .workOverlay` 배경 `rgba(16, 21, 34, 0.72)`(`--home-dark-page` #101522), 글자 `var(--home-dark-text-strong)`, detail·slow `var(--home-dark-text-muted)`.
- `@media (prefers-reduced-motion: reduce)`: transition 없음.
- 파일 머리 주석에 규격 출처(DESIGN_GUIDE 5.6)를 적는다.

- [ ] **Step 3: App 에 두고, 미리보기 종료 응답을 늦춘다**

`App.jsx` 에서 `<RouterProvider ...>` 와 `<Toaster>` 사이에 `<WorkOverlay />`. `localPreview.js` 의 종료 성공은 `new Promise((resolve) => setTimeout(() => resolve({ success: true }), 1200))` 로 바꾸고, 주석에 "오버레이를 눈으로 확인할 수 있게 1.2초 늦춘다"를 더한다.

- [ ] **Step 4: DESIGN_GUIDE 5.6 "화면 전체 작업" 항목 갱신**

"지금은 이 방식을 쓰는 화면이 없다"를 지우고 다음을 적는다: `runWork(options, task)` 로 쓴다, 적용 작업 네 가지, 0.3초·0.2초·0.6초·15초 규칙, 보조 문구 13px 한 줄, 다크 색, 클릭·키보드·스크롤을 모두 막는다(`#root` inert, 스크롤바는 숨기지 않음).

- [ ] **Step 5: 확인**

Run: `npm run lint && npm run build && npm run test`
Expected: lint 출력 없음, `✓ built`, fail 0.
브라우저 확인은 호출하는 곳이 생기는 Task 3 Step 4 에서 한다.

- [ ] **Step 6: 커밋** (`feat: 화면 전체 작업 오버레이를 앱에 둠`)

---

### Task 3: 이벤트 삭제·종료에 적용

**Files:**
- Modify: `src/pages/dashBoardPage/component/EventItem.jsx` (`handleDelete`, `handleCloseEvent`, `finishDeleteWithError`, `finishCloseWithError`, 두 `ConfirmModal`, 더보기 메뉴의 `isBusy`·"삭제 중...")
- Modify: `src/pages/closedEventsPage/component/ClosedEventRow.jsx` (`handleDelete`, `finishDeleteWithError`, `ConfirmModal`, 메뉴 버튼 `disabled={isDeleting}`)
- Modify: `DESIGN_GUIDE.md` 5.6 "확인 모달에서 시작한 작업" 항목

**Interfaces:**
- Consumes: `runWork({ message, detail }, task)` (Task 1, `src/components/workOverlay/workOverlayStore.js`)

- [ ] **Step 1: 대시보드 카드의 삭제·종료를 바꾼다**

- 확인을 누르면 ref 로 두 번 실행을 막은 뒤 바로 확인 모달을 닫고(`setIsDeleteConfirmOpen(false)` / `setIsCloseConfirmOpen(false)`), 요청을 `runWork` 로 감싼다.
  - 삭제: `{ message: '이벤트를 삭제하고 있어요', detail: event.eventTitle }`
  - 종료: `{ message: '이벤트를 종료하고 있어요', detail: event.eventTitle }`
- 성공 토스트와 `onDeleted`·`onClosed` 는 `runWork` 가 끝난 뒤에 부른다. `isSuccess` 판정과 실패 문구는 지금 그대로 둔다.
- 오버레이가 막으므로 `isDeleting`·`isClosing` state, `isBusy`, 메뉴의 "삭제 중..." 분기, 두 모달의 `isProcessing`·`processingText` 를 지운다. ref 는 남긴다. "실패하면 모달을 닫아..." 주석은 "확인하면 모달을 닫고 오버레이가 진행을 보여준다"로 고친다.

- [ ] **Step 2: 종료된 이벤트 목록의 삭제를 같은 방식으로 바꾼다**

`ClosedEventRow` 도 Step 1 과 같은 문구와 순서로 바꾼다. `isDeleting` state 와 메뉴 버튼의 `disabled={isDeleting}`, 모달의 `isProcessing`·`processingText` 를 지운다.

- [ ] **Step 3: DESIGN_GUIDE 5.6 "확인 모달에서 시작한 작업" 갱신**

"확인 모달에서 시작한 작업(이벤트 삭제·종료, 파일 변경)은 확인하면 모달을 닫고 화면 전체 작업 오버레이가 진행을 보여준다. 모달의 `isProcessing` 은 생성 확인처럼 모달 안에서 진행을 보여야 하는 곳만 쓴다."로 바꾼다.

- [ ] **Step 4: 확인**

Run: `npm run lint && npm run build && npm run test` → 위와 같은 결과.
브라우저(`npm run dev`, Orca 내장 브라우저, 워크스페이스 공유 폴더라 `orca tab create` 에 `--worktree "id:<worktreeId>"`)에서 `/dashboard` 카드 더보기 → 이벤트 종료 → 종료:
- 0.3초쯤 뒤 오버레이가 서서히 보이고 "이벤트를 종료하고 있어요" + 카드 이름이 나온다.
- 1.2초 뒤 카드가 목록에서 빠져도 오버레이는 걷힐 때까지 남아 있고, 걷힌 뒤 "이벤트가 종료되었습니다!" 토스트가 뜬다.
- 떠 있는 동안 헤더 링크 클릭, Tab, Space, 휠이 아무것도 바꾸지 않는다.
- 다크 테마로 바꿔 같은 동작을 한 번 더 본다.
- 이벤트 삭제(미리보기는 바로 거절): 오버레이가 보이지 않고 실패 토스트만 뜨며, 그 뒤 화면을 정상적으로 누를 수 있다.

- [ ] **Step 5: 커밋** (`feat: 이벤트 삭제·종료 중에는 화면 전체를 막고 진행을 보여 줌`)

---

### Task 4: 이벤트 이름 수정에 적용

**Files:**
- Modify: `src/pages/dashBoardPage/component/EventTitleEditModal.jsx` (`handleSubmit`, 렌더 조건)

**Interfaces:**
- Consumes: `runWork` (Task 1)

- [ ] **Step 1: 수정 요청을 `runWork` 로 감싸고, 처리 중에는 모달을 숨긴다**

- `apiPatchPrivate` 호출을 `runWork({ message: '이벤트 이름을 바꾸고 있어요', detail: trimmedTitle }, ...)` 로 감싼다.
- `if (!event) return null` 을 `if (!event || isSubmitting) return null` 로 바꾼다. 컴포넌트는 남아 있으므로 입력한 이름(state)이 유지되고, 실패해서 다시 그릴 때 입력칸의 `autoFocus` 로 포커스가 돌아온다. 이 이유를 주석으로 적는다.
- 성공·실패 처리(토스트, `onUpdated`, `onClose`, `finally` 의 `setIsSubmitting(false)`)는 지금 그대로 둔다. 버튼의 "수정 중..." 분기는 보이지 않게 되므로 지운다.

- [ ] **Step 2: 확인**

Run: `npm run lint && npm run build && npm run test` → 위와 같은 결과.
브라우저 `/dashboard` 카드 더보기 → 이름 수정 → 새 이름 입력 → 수정(미리보기는 바로 거절): 실패 토스트가 뜬 뒤 모달이 입력한 새 이름 그대로 다시 보이고 입력칸에 포커스가 있다.

- [ ] **Step 3: 커밋** (`feat: 이벤트 이름을 바꾸는 동안 화면 전체를 막음`)

---

### Task 5: 파일 변경에 적용

**Files:**
- Modify: `src/pages/csvDetailPage/entry/CsvDetailPage.jsx` (`handleSubmit`, `ConfirmModal`, "제출은 확인 모달에서만..." 주석)

**Interfaces:**
- Consumes: `runWork` (Task 1)

- [ ] **Step 1: 파일 교체 요청을 `runWork` 로 감싼다**

- `handleSubmit` 에서 `isSubmittingRef`·`setIsSubmitting(true)`·`setSubmitError(null)` 다음에 `setIsConfirmOpen(false)` 로 모달을 닫고, `replaceFileDataset(...)` 를 `runWork({ message: '명단을 새 파일로 바꾸고 있어요', detail: event.eventTitle }, ...)` 로 감싼다.
- 성공 토스트와 `navigate('/dashboard')` 는 `runWork` 가 끝난 뒤. 실패 처리에서는 이미 닫혔으므로 `setIsConfirmOpen(false)` 를 지우고 나머지(`setSubmitError`, ref·state 되돌리기)는 그대로 둔다.
- `ConfirmModal` 의 `isProcessing`·`processingText` 를 지운다. `isSubmitting` state 는 다른 버튼의 `disabled` 와 `canSubmit` 이 쓰므로 남긴다. 화면 아래 주석은 "제출은 확인 모달에서 시작하고, 진행 상태는 화면 전체 작업 오버레이가 보여준다"로 고친다.

- [ ] **Step 2: 확인**

Run: `npm run lint && npm run build && npm run test` → 위와 같은 결과.
브라우저 `/editcsv/preview-file-002` 에서 엑셀 파일을 골라 파일 변경 → 변경(미리보기는 바로 거절): 오버레이가 번쩍이지 않고, 기존 오류 영역에 실패 문구가 나오며, 화면을 다시 누를 수 있다.

- [ ] **Step 3: 커밋** (`feat: 파일을 변경하는 동안 화면 전체를 막음`)

---

### Task 6: 전체 확인

- [ ] **Step 1:** `npm run lint && npm run build && npm run test` → lint 출력 없음, `✓ built`, fail 0.
- [ ] **Step 2:** `git diff main --stat` 에 `CsvCreatePage`, `FormCreatePage`, `EventButton`, `EventCreateConfirmModal`, `ConfirmModal` 이 없는지 확인한다.
- [ ] **Step 3:** 모바일 폭(390px)에서 `/dashboard` 이벤트 종료를 한 번 더 보고, 보조 문구가 한 줄 말줄임으로 화면 안에 들어오는지 확인한다.
