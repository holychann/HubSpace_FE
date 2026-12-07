# 이벤트 생성 로딩 애니메이션 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** FILE·FORM 이벤트 생성 요청 중 화면을 덮는 막 위에 Jitter 로딩 애니메이션(시작 → 반복 → 완성)을 재생하고, 완성 장면이 끝나면 대시보드로 이동한다.

**Architecture:** Jitter 아트보드 두 개(라이트·다크)를 Lottie JSON으로 내보내 `lottie-web` 으로 구간 재생한다. 어떤 구간을 다음에 재생할지는 순수 함수(`createLoadingSequence.js`)가 정하고, 막 컴포넌트(`CreateLoadingOverlay`)가 그 함수로 재생을 이어 간다. 두 생성 화면은 `loadingStatus`('idle' | 'creating' | 'created')만 넘기고, 이동은 컴포넌트의 `onFinish` 에서 한다.

**Tech Stack:** React 19, Vite, `lottie-web`(`lottie-web/build/player/lottie_svg`), `node --test`

**Spec:** `docs/superpowers/specs/2026-12-08-event-create-loading-design.md`

작업 폴더(worktree): `/private/tmp/claude-501/-Users-holychan-Desktop-project-------/b141e0e5-8ff7-4766-8269-8cecd8116f63/scratchpad/fe-loading` (브랜치 `feat/event-create-loading`). 모든 명령은 이 폴더에서 실행한다. 공유 트리(`frontend/HubSpace_FE`)는 건드리지 않는다.

## Global Constraints

- 구간(ms): 시작 `[0, 1000]`, 반복 `[1000, 2200]`, 완성 `[2200, 3200]`. 프레임은 Lottie 파일의 `fr` 로 바꾼다(60fps 면 `[0, 60]`, `[60, 132]`, `[132, 192]`).
- 화면 낭독기 문구: 진행 중 `조회 페이지가 만들어지고 있어요`, 완성 `조회 페이지가 만들어졌어요`.
- 막 배경: 라이트 `rgba(240, 244, 255, 0.68)`, 다크 `rgb(16 21 34 / 0.72)`, 둘 다 `backdrop-filter: blur(4px)`.
- 애니메이션 상자: 데스크톱 320px, `max-width: 767px` 에서 260px.
- 동작 줄이기: 반복 구간 첫 프레임에 멈춤. 완성되면 마지막 프레임을 보여주고 600ms 뒤 `onFinish`.
- 성공 토스트 없앰: FILE `파일 이벤트가 생성되었습니다!`, FORM `formUrl` 없는 경우의 `이벤트 폼이 생성되었습니다!`.
- 실패·구글 권한 필요: 막을 바로 닫고(`loadingStatus` 를 `'idle'` 로) 기존 오류 토스트·권한 모달을 그대로 띄운다.
- 코드 주석·문서는 한국어. 새 색을 만들지 않는다(`DESIGN_GUIDE.md` 2절).
- 의존성을 추가하지 않는다(`lottie-web` 은 이미 있다).

## Review Focus

1. 응답이 시작 구간 안에 오는 빠른 요청: 반복 없이 시작 → 완성으로 바로 이어지고 약 2.0초 뒤 이동해야 한다. (Task 1 테스트 `시작 구간이 끝났을 때 이미 완성됐으면 완성 구간으로 간다`)
2. 애니메이션 파일을 못 불러온 경우(청크 로드 실패): 사용자가 막에 갇히면 안 된다. 기존 `LoadingSpinner`(size 48)와 진행 문구를 보여주고, 완성되면 바로 `onFinish`. (Task 3 Step 4 수동 확인)
3. 재생 중 요청 실패: 막이 즉시 사라지고, 사라진 뒤 `onFinish`(이동)가 절대 불리지 않아야 한다. 정리 함수가 애니메이션을 `destroy` 하고 타이머를 지운다. (Task 4 Step 5 수동 확인)
4. 30fps 처럼 60이 아닌 `fr`: 구간 프레임이 `fr` 에 맞게 바뀌어야 한다. (Task 1 테스트 `프레임 수는 파일의 fr 을 따른다`)
5. 막이 떠 있는 동안 Tab·Enter: 뒤 입력칸과 '이벤트 생성' 버튼으로 포커스가 가지 않아야 한다(컨테이너 `inert`). (Task 4 Step 5 수동 확인)

---

### Task 1: 구간 순서 규칙

**Files:**
- Create: `src/components/createLoading/createLoadingSequence.js`
- Test: `src/components/createLoading/createLoadingSequence.test.js`

**Interfaces:**
- Produces:
  - `CREATE_LOADING_SEGMENTS_MS: { intro: [0, 1000], loop: [1000, 2200], outro: [2200, 3200] }`
  - `toFrameSegment(rangeMs: [number, number], frameRate: number): [number, number]` — `Math.round(ms * frameRate / 1000)`
  - `getNextSegment(finished: 'intro' | 'loop' | 'outro', isCreated: boolean): 'loop' | 'outro' | null`

- [ ] **Step 1: 실패하는 테스트 작성** (파일 첫 줄 `// node --test 로 실행한다.`, `methodProgress.test.js` 형식)

```js
test('시작 구간이 끝났을 때 아직 응답이 없으면 반복 구간으로 간다', () => {
  assert.equal(getNextSegment('intro', false), 'loop')
})
test('시작 구간이 끝났을 때 이미 완성됐으면 완성 구간으로 간다', () => {
  assert.equal(getNextSegment('intro', true), 'outro')
})
test('반복 구간은 완성될 때까지 되풀이하고, 완성되면 완성 구간으로 간다', () => {
  assert.equal(getNextSegment('loop', false), 'loop')
  assert.equal(getNextSegment('loop', true), 'outro')
})
test('완성 구간 다음은 없다', () => {
  assert.equal(getNextSegment('outro', true), null)
})
test('60fps 파일의 구간 프레임', () => {
  assert.deepEqual(toFrameSegment(CREATE_LOADING_SEGMENTS_MS.intro, 60), [0, 60])
  assert.deepEqual(toFrameSegment(CREATE_LOADING_SEGMENTS_MS.loop, 60), [60, 132])
  assert.deepEqual(toFrameSegment(CREATE_LOADING_SEGMENTS_MS.outro, 60), [132, 192])
})
test('프레임 수는 파일의 fr 을 따른다', () => {
  assert.deepEqual(toFrameSegment(CREATE_LOADING_SEGMENTS_MS.loop, 30), [30, 66])
})
```

- [ ] **Step 2: 실패 확인**

Run: `node --test src/components/createLoading/createLoadingSequence.test.js`
Expected: FAIL (모듈 없음)

- [ ] **Step 3: `createLoadingSequence.js` 구현** — 위 Interfaces 그대로. 파일 머리 주석에 구간이 Jitter 파일 "이벤트 생성 로딩 (초안)"의 타임라인 그룹(①②③)과 같다고 적는다.

- [ ] **Step 4: 통과 확인**

Run: `node --test src/components/createLoading/createLoadingSequence.test.js`
Expected: 6 tests pass

- [ ] **Step 5: Commit**

```bash
git add src/components/createLoading/createLoadingSequence.js src/components/createLoading/createLoadingSequence.test.js
git commit -m "feat: 이벤트 생성 로딩 구간 순서 규칙 추가"
```

---

### Task 2: Lottie 파일 내보내기

사람(사용자)이 내보내기 링크를 열어 받아야 하는 단계다. 받은 파일을 넣는 것까지가 이 Task다.

**Files:**
- Create: `src/assets/animations/event-create-loading.json` (라이트)
- Create: `src/assets/animations/event-create-loading-dark.json` (다크)

**Interfaces:**
- Produces: 위 두 파일. `fr` 60, `w`·`h` 360, `op` 192, 배경 레이어 없음.

- [ ] **Step 1: Jitter에 내보내기용 아트보드 만들기** — fileId `MTTVkRl1T82c7JzCTR4KwCEz` 의 '이벤트 생성 로딩 - 라이트'·'- 다크'를 `actions.clone` 으로 복제해 아래 줄에 두고, 이름 끝에 ` (내보내기·투명)` 을 붙이고 `background: false` 로 바꾼다. 원본 아트보드는 그대로 둔다.

- [ ] **Step 2: 내보내기 링크 받기** — `get_export_url` (profile `lottie`, size `1x`)로 두 아트보드 링크를 만들어 사용자에게 주고, 받은 파일 이름을 알려 달라고 한다.

- [ ] **Step 3: 파일 넣고 확인** — 받은 파일을 위 두 경로로 복사한 뒤:

Run: `python3 -c "import json;[print(f,(lambda d:(d['fr'],d['w'],d['h'],d['op'],len(d['layers'])))(json.load(open(f)))) for f in ['src/assets/animations/event-create-loading.json','src/assets/animations/event-create-loading-dark.json']]"`
Expected: 두 줄 모두 `(60, 360, 360, 192, …)`. 다르면 Task 1의 테스트 값이 아니라 `fr` 로 계산되므로 문제없지만, `op` 가 192가 아니면 Jitter 아트보드 길이(3200ms)를 확인한다.

- [ ] **Step 4: Commit**

```bash
git add src/assets/animations/event-create-loading.json src/assets/animations/event-create-loading-dark.json
git commit -m "feat: 이벤트 생성 로딩 Lottie 파일 추가"
```

---

### Task 3: 막 컴포넌트 `CreateLoadingOverlay`

**Files:**
- Create: `src/components/createLoading/CreateLoadingOverlay.jsx`
- Create: `src/components/createLoading/CreateLoadingOverlay.css`

**Interfaces:**
- Consumes: Task 1 의 `CREATE_LOADING_SEGMENTS_MS`, `toFrameSegment`, `getNextSegment`. Task 2 의 두 JSON. `src/components/loadingSpinner/LoadingSpinner.jsx`.
- Produces: `export default function CreateLoadingOverlay({ status, theme, onFinish })`
  - `status: 'idle' | 'creating' | 'created'` — `'idle'` 이면 아무것도 그리지 않는다(`null`).
  - `theme: 'light' | 'dark'` — 불러올 파일을 고른다.
  - `onFinish: () => void` — 완성 구간(또는 동작 줄이기·불러오기 실패 대체 경로)이 끝났을 때 한 번 부른다.

- [ ] **Step 1: 불러오기와 재생 구현**
  - 파일 선택은 `FileCreateGuide.jsx` 처럼 `{ light: () => import(...event-create-loading.json), dark: () => import(...-dark.json) }`.
  - 화면에 들어오자마자(마운트 때, `status` 와 상관없이) 해당 테마 파일을 미리 `import` 해 둔다(실패는 무시).
  - `status` 가 `'idle'` 이 아니게 되면 `lottie.loadAnimation({ renderer: 'svg', loop: false, autoplay: false, animationData: structuredClone(data) })`. `DOMLoaded` 에서 시작 구간을 `playSegments(frames, true)` 로 재생하고, `complete` 마다 `getNextSegment(지금 구간, 최신 status === 'created')` 로 다음 구간을 재생한다. `null` 이면 `onFinish()`.
  - `complete` 처리기에서 최신 `status`·`onFinish` 를 읽도록 ref 에 담는다.
  - 정리 함수: 애니메이션 `destroy`, 타이머 해제, 늦게 끝난 `import` 결과는 버린다. 정리된 뒤에는 `onFinish` 가 불리면 안 된다.

- [ ] **Step 2: 동작 줄이기와 불러오기 실패 대체 경로 구현**
  - `prefers-reduced-motion: reduce` 면 `DOMLoaded` 에서 반복 구간 첫 프레임에 `goToAndStop(frame, true)`. `status` 가 `'created'` 가 되면 마지막 프레임(`op - 1`)으로 `goToAndStop` 하고 600ms 뒤 `onFinish()`.
  - 파일을 못 불러오면 애니메이션 대신 `<LoadingSpinner size={48} />` 와 보이는 문구를 그리고, `status` 가 `'created'` 가 되면 바로 `onFinish()`.

- [ ] **Step 3: 마크업과 CSS**
  - 구조: 루트 `div.createLoading`(`role='status'`) 안에 애니메이션 상자 `div.createLoading__animation`(`aria-hidden='true'`)과 문구 `span.createLoading__caption`. 문구는 Global Constraints 의 두 문장 중 `status` 에 맞는 것. 평소에는 화면에서 숨기고(`ClosedEventsPage.css` 의 `.closedEvents-visuallyHidden` 과 같은 방식) 대체 경로에서만 보이게 한다(15px `--font-medium`, 라이트 `var(--color-text)`, 다크 `var(--home-dark-text)`).
  - `.createLoading`: `position: fixed; inset: 0; z-index: 200`(헤더 100 위, `ConfirmModal` 1000 아래), 가운데 정렬, `padding: 24px`, 막 배경은 Global Constraints 값, 다크는 `[data-theme='dark'] .createLoading`. 나타날 때 0.2초 페이드(동작 줄이기에서는 없음).
  - `.createLoading__animation`: 320px 정사각형, `@media (max-width: 767px)` 260px.

- [ ] **Step 4: 정적 검사와 빌드**

Run: `npm run lint && npm run build`
Expected: 오류 없음. (화면 확인은 Task 4에서 페이지에 붙인 뒤 한다. 대체 경로는 Task 4 Step 5에서 JSON import 경로를 잠깐 틀리게 바꿔 확인하고 되돌린다.)

- [ ] **Step 5: Commit**

```bash
git add src/components/createLoading/CreateLoadingOverlay.jsx src/components/createLoading/CreateLoadingOverlay.css
git commit -m "feat: 이벤트 생성 로딩 막 컴포넌트 추가"
```

---

### Task 4: 생성 화면에 붙이기, 미리보기 응답, 문서

**Files:**
- Modify: `src/pages/csvCreatePage/entry/CsvCreatePage.jsx` (`handleCreateCsv` 약 281–320행, JSX 324–330행)
- Modify: `src/pages/formCreatePage/entry/FormCreatePage.jsx` (`handleCreateForm` 89–130행, JSX 137–139행)
- Modify: `src/mocks/localPreview.js` (`getLocalPreviewPrivatePost` 194행)
- Modify: `src/mocks/localPreview.test.js`
- Modify: `src/utils/ApiUtil.js` (`apiPostPrivate`)
- Modify: `src/pages/csvCreatePage/apis/createFileEvent.js`
- Modify: `DESIGN_GUIDE.md` (5.5, 5.6, 5.7절)

**Interfaces:**
- Consumes: Task 3 의 `CreateLoadingOverlay({ status, theme, onFinish })`.
- Produces: `getLocalPreviewPrivatePost(url, { delayMs }?)` 가 `/v1/events/file` 과 `/v1/events/form` 에 성공을 돌려준다. 기본 지연 `LOCAL_PREVIEW_CREATE_DELAY_MS = 1500`(반복 구간이 한 번은 보이는 길이).

- [ ] **Step 1: 미리보기 생성 응답 테스트 작성** (`localPreview.test.js` 에 추가)

```js
test('로컬 미리보기에서 이벤트 생성은 서버 데이터를 바꾸지 않고 성공을 돌려준다', async () => {
  assert.deepEqual(await getLocalPreviewPrivatePost('/v1/events/file', { delayMs: 0 }), { success: true, data: {} })
  assert.deepEqual(await getLocalPreviewPrivatePost('/v1/events/form', { delayMs: 0 }), {
    success: true,
    data: { formUrl: 'https://forms.google.com/example-summer-seminar' },
  })
})
```

- [ ] **Step 2: 실패 확인**

Run: `node --test src/mocks/localPreview.test.js`
Expected: 새 테스트만 FAIL (`로컬 미리보기 응답이 없는 요청`)

- [ ] **Step 3: 미리보기 응답 구현**
  - `getLocalPreviewPrivatePost(url, { delayMs = LOCAL_PREVIEW_CREATE_DELAY_MS } = {})`: 위 두 주소면 `delayMs` 뒤 위 값으로 resolve. FORM 의 `formUrl` 은 기존 샘플(`preview-form-001`)의 주소라 대시보드가 그 카드를 강조한다. 이벤트 종료 처리는 그대로.
  - `ApiUtil.js` 의 `apiPostPrivate`: 미리보기 모드에서 `/v1/events/form` 도 `getLocalPreviewPrivatePost` 로 보낸다.
  - `createFileEvent.js`: 미리보기 모드(`isLocalPreviewMode`)면 `api.post` 대신 `getLocalPreviewPrivatePost('/v1/events/file')`.

Run: `node --test src/mocks/localPreview.test.js`
Expected: PASS

- [ ] **Step 4: 두 생성 화면에 붙이기** (두 화면 같은 방식)
  - `const theme = useOutletContext()?.theme === 'dark' ? 'dark' : 'light'`, `const [loadingStatus, setLoadingStatus] = useState('idle')`, `const finishCreateRef = useRef(null)`.
  - 요청 직전 `setLoadingStatus('creating')`. 성공하면 기존 이동을 `finishCreateRef.current = () => navigate(...)` 로 옮기고(FORM 의 `state: { createdForm }` 그대로) `setLoadingStatus('created')`. 성공 토스트 두 개는 지운다. 성공 경로에서는 `isSubmitting` 을 되돌리지 않는다(`finally` 의 `setIsSubmitting(false)` 를 실패·권한 경로로 옮긴다).
  - 실패·권한 필요: `setLoadingStatus('idle')` 후 기존 처리.
  - JSX: 루트(`csvCreate` / `formCreate`) 바로 안, 컨테이너 앞에 `<CreateLoadingOverlay status={loadingStatus} theme={theme} onFinish={() => finishCreateRef.current?.()} />`. 컨테이너(`csvCreate-container` / `formCreate-container`)에 `inert={loadingStatus !== 'idle'}`.

- [ ] **Step 5: 화면 확인** — `npm run dev` 후 Orca 브라우저(`orca tab create` 에 `--worktree "id:<worktreeId>"`)로 `/newcsv`, `/newform` 을 연다. 라이트·다크 각각(푸터·헤더 스위치):
  - 생성 → 막 + 시작 → 반복 한 번 → 완성 → 대시보드 이동, 성공 토스트 없음. FORM 은 대시보드 카드 강조가 뜬다.
  - `getLocalPreviewPrivatePost` 지연을 잠깐 `0` 으로 바꿔 시작 → 완성 바로 이어짐(약 2초) 확인 후 되돌린다.
  - 지연 중 Tab: 포커스가 막 뒤로 가지 않는다.
  - 실패: 미리보기 응답을 잠깐 reject 로 바꿔 막이 바로 닫히고 오류 토스트가 뜨며 이동하지 않는지 확인 후 되돌린다.
  - 동작 줄이기(시스템 설정): 빈 틀 장면에 멈춰 있다가 완성 장면을 잠깐 보이고 이동.
  - 대체 경로: JSON import 경로를 잠깐 틀리게 바꿔 스피너와 문구가 보이고 완성 때 바로 이동하는지 확인 후 되돌린다.
  - 767px 이하 폭에서 상자 260px.

- [ ] **Step 6: `DESIGN_GUIDE.md` 고치기**
  - 5.6절: `CreateLoadingOverlay`(`src/components/createLoading`) 항목 추가 — 이벤트 생성 요청 중 화면을 덮는 막과 Jitter Lottie 애니메이션, 시작·반복·완성 구간, 테마별 파일, 동작 줄이기 처리. '화면 전체 작업' 줄의 "지금은 이 방식을 쓰는 화면이 없다"를 이벤트 생성이 쓴다고 고친다.
  - 5.5절 끝 문장과 5.7절 이벤트 생성 문단: 진행 중 버튼 문구에 더해 막 애니메이션이 뜨고, 완성 장면 뒤 대시보드로 이동하며 성공 토스트는 띄우지 않는다고 고친다.

- [ ] **Step 7: 전체 검사**

Run: `npm run test && npm run lint && npm run build`
Expected: 모두 통과

- [ ] **Step 8: Commit**

```bash
git add src/pages/csvCreatePage src/pages/formCreatePage src/mocks src/utils/ApiUtil.js DESIGN_GUIDE.md
git commit -m "feat: 이벤트 생성 중 로딩 애니메이션을 띄우고 완성 뒤 이동"
```

---

푸시·main 병합은 사용자 확인 뒤에 한다(main push 는 Amplify 가 바로 배포한다). 끝나면 `git worktree remove` 로 작업 폴더를 정리한다(브랜치는 남는다).
