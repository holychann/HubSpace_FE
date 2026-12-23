# ListToFind 프론트엔드 디자인 가이드

현재 코드에 이미 쓰이고 있는 디자인 규칙을 정리한 문서다. 새 규칙을 만드는 문서가 아니라, 새 화면을 만들 때 기존 화면과 어긋나지 않도록 참고하는 기준이다. 값은 실제 CSS에서 가져왔으며, 출처 파일을 함께 적는다.

## 1. 화면 계열

| 계열 | 화면 | 특징 |
|---|---|---|
| 관리자 화면 | 대시보드, 종료된 이벤트, 이벤트 생성(CSV·폼), 조회 페이지 상세정보(FILE·FORM) | `AdminLayout` 안에서 회색 배경(`--color-background`) 위에 흰 카드 섹션을 쌓는다. 종료된 이벤트(`/dashboard/closed`)만 진행 중 목록과 헷갈리지 않게 카드 대신 한 장의 표를 쓰고 첫 열에 종료일을 둔다(`src/pages/closedEventsPage`, 767px 이하는 머리글 없이 종료일·제목·조회 수만 보이는 행 목록과 연도 묶음 머리). 모든 관리자 화면(대시보드·종료된 이벤트·이벤트 생성 `/newcsv`·`/newform`·상세정보 `/editcsv/:id`·`/editform/:id`)이 홈과 같은 다크 테마를 쓴다(`AdminLayout` 이 `homeTheme.js` 의 경로 목록을 보고 정함. 첫 화면 바탕색은 `index.html` 의 인라인 스크립트가 같은 목록으로 먼저 칠하므로 경로를 더할 때 둘 다 고친다, 다크 색 상수는 `palette.css` 의 `--home-dark-*`, 공통 헤더 다크는 `Header.css`) |
| 공개 화면 | 조회(`/search`), 결과(`/result`), 약관 | `GradientLayout`의 그라데이션 SVG 배경 위에 가운데 정렬된 좁은 카드(최대 411px). 조회·결과는 홈과 같은 다크 테마를 쓴다(`GradientLayout` 이 정함, 다크 배경은 `auth-gradient-background-dark.svg`). 약관(`/privacy`·`/terms`)은 `GradientLayout` 대신 회색 배경(`--color-background`) 위에 흰 문서 카드를 두고, 같은 다크 테마를 쓴다(`src/pages/policyPage`, 색은 `PolicyPage.css` 끝의 다크 블록). 767px 이하 조회 화면은 제목~조회 버튼을 로고와 푸터 사이 가운데에 두고, 입력칸과 조회 버튼은 최대 300px로 폭을 맞춘다(`LookupLayout.css` 의 `--lookup-form-max-width`). 조회 화면 제목은 22px semibold(1024px 이상 24px)이고, 그 아래 8px(768px 이상 10px) 떨어진 곳에 한 줄 안내 문구를 14px regular 보조 색(다크 `--home-dark-text-secondary`)으로 둔다(768px 이상 15px, 1024px 이상 16px). 문구는 조회 페이지 유형에 따라 다르다(`UserFieldConfig.js` 의 `getLookupDescription`). 입력칸은 높이 48px·모서리 10px에 옅은 면(라이트 `rgb(255 255 255 / 0.6)`, 다크 `rgb(28 38 56 / 0.72)`)을 깔고, 포커스를 받으면 라이트는 테두리 `#2d3b86` + 2px 링 `rgba(45, 59, 134, 0.16)`, 다크는 테두리 `--home-dark-border-open`으로 보여 준다. 조회 버튼은 모서리 10px·semibold다(`UserDetailPage.css`). 결과 화면의 본문~'다시 조회하기' 버튼 묶음은 조회 화면의 제목~조회 버튼 묶음과 같은 자리에 가운데 정렬하고(`LookupLayout`), 로딩 스피너도 그 중심 근처(화면 높이의 50%, 768~1023px 은 46%)에 두어 조회 → 로딩 → 결과의 중심이 흔들리지 않게 한다. 결과 카드는 조회 성공(조회된 정보)과 FORM 미조회('방금 신청하셨나요?')에 둔다. 카드~버튼 간격은 조회 화면의 입력칸~조회 버튼 간격과 같은 값(48px, 768px 이상 64px, `--lookup-group-gap`)을 쓰고, 카드가 없는 FILE 미조회는 모바일에서 본문~버튼 간격을 64px로 넓히고 768px 이상에서는 기본 간격(64px)을 유지한 채 상하 여백을 로고·푸터 기준 대칭으로 맞춰 화면 정중앙에 둔다(`wideGap`) |
| 홈 | 홈(`/`, 로그인 버튼 포함) | 흰 바탕의 소개 화면. 공통 헤더(`src/components/header`)와 자체 푸터를 쓰고, 공통 푸터는 붙이지 않는다. 첫 화면은 궤도 그림(`HomeOrbit`), 버튼은 알약 모양(`src/pages/homePage`). 홈만 다크 테마가 있다: 기본은 기기 설정을 따르고, 푸터의 자동·라이트·다크 스위치로 고르면 저장한다(`useHomeTheme`, 색은 `HomePage.css` 끝의 다크 블록) |
| 문의하기 | 문의하기(`/contact`) | 공통 헤더(`src/components/header`)와 흰 바탕에 FAQ·이메일 문의 영역. 아래에는 공통 푸터를 붙인다(`src/pages/contactPage`). 홈과 같은 다크 테마를 쓴다(색은 `ContactPage.css` 끝의 다크 블록, 떠 있는 공통 푸터는 `Footer.css`) |
| 이용 방법 | 이용 방법(`/guide`) | 공통 헤더와 흰 바탕에 Google Forms·파일 업로드 탭, 단계별 설명과 화면 예시. 화면 예시는 실제 화면을 단순하게 옮긴 그림이다. 아래에는 공통 푸터를 붙인다(`src/pages/guidePage`). 홈과 같은 다크 테마를 쓴다(색은 `GuidePage.css` 끝의 다크 블록) |
| 서비스 관리 | 회원·회원 상세·작업 기록(`/admin` 아래) | 서비스 관리자만 쓰는 화면. 위의 '관리자 화면'(회원이 자기 페이지를 관리하는 화면)과 다른 계열이라 배경·카드·색·헤더·푸터를 함께 쓰지 않는다. 왼쪽 사이드바(모바일은 하단 메뉴)와 카드 없는 표로 만들고, 홈과 같은 다크 테마를 쓴다. 규칙은 9절에 있다(`src/components/serviceAdmin`, `src/pages/serviceAdminPage`) |

관리자 화면을 새로 만들 때는 `src/pages/csvCreatePage`와 `src/pages/csvDetailPage`(FILE 상세정보)를 기준 화면으로 삼는다. 두 화면은 데이터 파일 업로드·컬럼 선택·미리보기를 공통 컴포넌트 `CsvFileUpload`, `CsvColumnSelect`, `CsvPreview`(`src/components`)로 함께 쓴다. 파일 검증(`src/utils/csvDatasetParser.js`), 화면 전체 끌어다 놓기(5.2절), 미저장 이탈 방지(5.7절)도 같은 코드를 쓴다. FORM 상세정보(`src/pages/formDetailPage`)는 FILE 상세정보의 `csvDetail-*` 클래스와 이름 편집 행(`EventTitleRow`)을 그대로 쓰고 '연결된 폼' 행만 따로 둔다(5.9절).

## 2. 색상

### 2.1 토큰 (`src/styles/palette.css`)

새 코드는 아래 변수를 우선 사용한다.

| 변수 | 값 | 용도 |
|---|---|---|
| `--color-white` | `#ffffff` | 카드 배경 |
| `--color-main` | `#3280ff` | 대표 파랑. `EventButton` 글자·테두리 |
| `--color-text` | `#050064` | 기본 글자, 진한 남색. 모달의 주요 버튼 배경 |
| `--color-text-additional` | `#43414f` | 설명 글자 |
| `--color-input` | `#a2a9b8` | placeholder, 비어 있는 선택값 |
| `--color-box-conditional` | `#f5f5f8` | 안내 박스, 선택(optional) 배지, 메뉴 hover |
| `--color-border` | `rgb(129 129 129 / 0.28)` | 입력·드롭다운 테두리, 구분선 |
| `--color-background` | `#f1f5f9` | 관리자 화면 배경 |
| `--color-box-view` / `--color-action-view` | `#effdfa` / `#1c7a72` | 조회용 링크 박스 |
| `--color-box-apply` / `--color-action-apply` | `#faf5ff` / `#7e22ce` | 폼(신청) 링크 박스 |
| `--color-active` / `--color-active-bg` | `#05cb45` / `#effdf4` | 활성 상태 |
| `--color-disabled` / `--color-disabled-bg` | `#959595` / `#f0f0f0` | 비활성 상태, 예시 문구 |
| `--color-exit` | `#e70000` | 삭제·종료·필수 표시·오류 |

### 2.2 토큰화되지 않았지만 반복되는 값

아래 값은 변수 없이 여러 파일에 직접 쓰여 있다. 같은 역할이면 같은 값을 그대로 쓰고, 다른 값을 새로 만들지 않는다.

| 값 | 역할 | 주로 쓰는 곳 |
|---|---|---|
| `#2d3b86` | 선택·포커스 강조 남색. 체크박스 `accent-color`, `focus-visible` 외곽선, 선택된 값 글자, 스피너 색, 7일 이내로 다가온 자동 종료 예정일(5.8절) | CsvColumnSelect, EventDropdown, EventItem, CsvDetailPage |
| `#e9f3ff` | 선택된 항목·칩 배경, 드롭다운 항목 hover | CsvColumnSelect, EventDropdown |
| `#4b5682` | 배지·파일명 같은 보조 글자 | CsvCreatePage 미리보기 |
| `rgba(183, 193, 231, a)` | 연한 파랑 테두리(배지, 안내 박스 왼쪽 선) | CsvCreatePage |
| `rgba(45, 59, 134, a)` | `#2d3b86`의 투명 버전(hover 그림자, 포커스 링) | CsvCreatePage |
| `rgba(224, 54, 54, a)` | 필수 배지 배경·테두리 | CsvCreatePage |

강조색이 두 갈래라는 점에 주의한다. 버튼 계열은 `--color-main`(밝은 파랑), 입력·선택 계열은 `#2d3b86`(남색)을 쓴다.

## 3. 타이포그래피

글꼴은 Pretendard 가변 폰트(`pretendard` 패키지의 dynamic subset) 하나이며, 글꼴 이름은 직접 쓰지 않고 `var(--font-family)`로 지정한다. 굵기는 `--font-light`(300), `--font-regular`(400), `--font-medium`(500), `--font-semibold`(600), `--font-bold`(700)만 쓴다 (`src/styles/font.css`). 제목은 `--font-semibold`를 쓰고, `--font-bold`는 홈 첫 화면과 이용 방법 시작하기의 큰 제목 줄(`.home-hero__solution`, `.guide-start__solution`)에만 쓴다.

| 역할 | 크기 / 굵기 | 예 |
|---|---|---|
| 대시보드 제목 | 28px / semibold, `letter-spacing: -0.025em` | `.dashBoard-header__title` |
| 모달 제목 | 22px / semibold | `.googlePermissionModal-title` |
| 생성·상세정보 화면 제목 | 24px / semibold, `letter-spacing: -0.02em` (모바일 22px) | `.csvCreate-title` |
| 섹션 제목, 카드 제목 | 18px / medium (모바일 16px) | `.csvFileUpload__title--title`, `.eventItem-title__title` |
| 본문, 버튼 | 14~15px / regular·medium | `.eventItem-info__info`, `.eventButton-button` |
| 표, 미리보기 설명 | 13px | `.csvPreview__table td` |
| 안내 문구, 입력값 | 12px / light | `.csvColumnSelect__info` |
| 배지·필수 표시 | 11~12px / medium | `.csvColumnSelect__title--notice` |

## 4. 레이아웃

### 4.1 관리자 화면 골격

- 헤더는 홈·문의하기와 같은 공통 헤더(`src/components/header`)를 쓰고, 오른쪽 끝에는 닉네임만 보인다. 높이는 `--admin-header-height` 변수로 관리한다: 767px 이하 56px, 768px 이상 72px (`AdminLayout.css`).
- 페이지 루트는 `height: calc(100svh - var(--admin-header-height, 100px))`로 잡고, 안쪽 컨테이너가 세로 스크롤한다.
- 생성·편집 화면의 콘텐츠 폭은 960px이다: `padding: 50px max(80px, calc((100% - 960px) / 2)) calc(88px + env(safe-area-inset-bottom))`.
- 대시보드의 콘텐츠 폭은 1112~1120px이다.

### 4.2 섹션 카드

| 속성 | 데스크톱 | 767px 이하 |
|---|---|---|
| 배경 | `--color-white` | 동일 |
| 안쪽 여백 | 40px | 20px |
| 모서리 | 10px | 12px |
| 섹션 간격 | 44px (마지막 필드 섹션 50px) | 24px |

미리보기처럼 "결과를 보여주는" 카드는 더 강조된 형태를 쓴다: 모서리 18px, 연한 파랑 테두리, 흰색→연파랑 그라데이션 배경, 넓은 그림자 (`.csvPreview`).

### 4.3 반응형 기준

`src/styles/screen.css`에 640/768/1024 변수가 있지만, 관리자 화면 CSS는 실제로 아래 값을 쓴다.

- `max-width: 960px`: 좌우 여백 24px로 축소, 표 글자 축소, 대시보드 링크 세로 배치
- `max-width: 767px`: 카드 여백 20px, 드롭다운 세로 배치, 터치 대상 높이 44~48px
- `max-width: 480px`: 모달을 하단 시트처럼 배치, 버튼 2열 그리드

## 5. 컴포넌트 패턴

### 5.1 섹션 머리

제목 옆에 보조 표시를 둔다. 필수·선택 여부는 참고 정보라 배경 없는 작은 글자로, 지금 해야 할 일은 알약 모양 배지로 보여준다. 제목과는 글자 아래선(`align-items: baseline`)에 맞추고 간격은 8px이다.

| 표시 | 모양 | 예 |
|---|---|---|
| 필수 | 배경 없음, 12px regular, 조금 부드러운 빨강 `#e04848` | "2개 이상 필수" |
| 선택 | 배경 없음, 12px regular, `--color-disabled` | "선택" |
| 단계 안내 | 알약 배지: `rgba(45, 59, 134, 0.08)` 배경 + `#2d3b86` 글자 | "먼저 파일을 첨부해주세요" |

제목 아래 설명은 옅은 회색 박스(`--color-box-conditional`, 모서리 8px, 안쪽 여백 12px 16px)에 둔다: 13px `--color-text-additional`, 다음 줄의 예시(`예: …`)는 `--color-disabled` 색 (`.csvColumnSelect__infoBox`). 한쪽에만 두꺼운 강조선을 넣은 박스는 새로 쓰지 않는다.

### 5.2 파일 업로드

시각적으로 숨긴 `<input type='file'>`과 전체 영역 `<label>` 오버레이를 둔다 (`CsvFileUpload`). 카드는 다른 섹션과 같은 흰 카드이고, 그라데이션과 그림자는 쓰지 않는다. 첫 단계라는 강조는 단계 안내 배지로만 하고, 수정 화면처럼 선택 항목(`optional`)이면 제목 옆에 배경 없는 `선택` 글자를 둔다.

- 파일 없음: 1.5px 점선(`#b1b8d6`), 모서리 12px, `--color-box-default` 배경의 넓은 영역 가운데에 흰 원 아이콘(48px, 모바일 44px), 한 줄 안내(15px medium), 형식 "엑셀 파일(.xlsx, .xls)"(13px `#667196`)를 세로로 둔다. 끌어다 놓기를 지원하는 화면(`allowDrop`, FILE 생성·수정 화면)만 "끌어다 놓거나"를 안내하고(`dropTitle`), 터치 화면에는 끌어다 놓기가 없으므로 767px 이하에서는 "눌러서 파일을 선택하세요"(`emptyTitle`)로 바꾼다.
- 파일 선택됨: 같은 영역이 흰 배경 + 1px 실선 테두리의 한 줄로 바뀐다. 파일 아이콘 타일, 파일명(한 줄 말줄임)과 상태 문구, 오른쪽 "파일 변경" 버튼 모양(모바일 "변경"). 줄 전체가 눌리는 영역이다. 첨부 취소를 지원하는 화면(`onClear`)에서는 파일명 바로 옆에 배경 없는 간결한 `×` 버튼을 `<label>` 위에 올려 누를 때 파일 선택 창이 열리지 않게 한다. 엑셀에서 데이터가 있는 시트가 여러 개면 상태 문구 자리에 읽은 시트를 `#2d3b86` medium 으로 알린다(`fileNote`, 다크는 `--home-dark-icon`).
- 오류: 점선만 빨강(`rgba(231, 0, 0, 0.45)`)으로 바꾸고, 영역 아래에 경고 아이콘 + `--color-exit` 글자로 이유를 보여준다. 배경 박스는 두지 않는다. 형식·읽기·검증 실패는 토스트가 아니라 여기에 `파일 이름: 이유`로 보여주고, 잘못된 파일을 올리면 앞서 첨부한 파일을 비워 그 파일이 전송되지 않게 한다.
- 화면 전체 끌어다 놓기: `useWindowFileDrop`(`src/utils`)이 `window` 의 드래그를 받아 파일 하나를 첨부로 넘기고, 끄는 동안 `FileDropOverlay`(`src/components/fileDropOverlay`)가 화면을 덮는다. 오버레이는 `WorkOverlay`와 같은 배경(`rgba(240, 244, 255, 0.68)`, 다크 `rgb(16 21 34 / 0.72)`) + blur 4px 가운데에 72px 십자(`#2d3b86`, 다크 `--home-dark-icon`)를 둔다. 불러오는 중·수정할 수 없는 상태·읽기 또는 저장 중·확인 모달이 떠 있을 때는 `disabled`로 받지 않고 오버레이도 띄우지 않는다. 여러 파일과 폴더는 토스트로 거절한다.

### 5.3 선택 입력

- 단일 선택: `EventDropdown`. 높이 40px(모바일 48px), 2px `--color-border` 테두리, 모서리 5px, 미선택은 `--color-input`, 선택되면 `#2d3b86` medium.
- 다중 선택: 토글 버튼 + 체크박스 목록 + 하단 "전체 해제 / 선택 완료" + 선택된 값 칩 (`.csvColumnSelect-display__*`). 칩은 `#e9f3ff` 배경, `#2d3b86` 글자, × 제거 버튼.
- 위 두 목록은 바깥을 누르거나 `Escape`를 누르면 닫힌다(`useDismissableList`, `src/utils`). `Escape`나 목록 안의 선택·'선택 완료'로 닫으면 포커스를 토글 버튼으로 돌려주고, 바깥을 눌러 닫거나 포커스가 이미 바깥에 있으면 돌려놓지 않는다.
- 텍스트 입력: `EventInput`. 높이 40px(모바일 48px), 오른쪽에 연필 아이콘.
- 조회 정보가 같은 행 안내(`CsvColumnSelect`의 `duplicateKeyGroups`, Figma '18 UX-7' `CsvDuplicateHint`): 고른 조회 항목(2~3개)의 값이 서로 같은 행이 명단에 있으면 '조회에 사용할 정보' 드롭다운 12px 아래에 한 줄로 알린다. 저장을 막지 않는 참고 정보라 배경·테두리·배지·목록 없이 16px 정보 아이콘(`create-info.svg`) + 6px 간격의 글자만 둔다. 강조 문장(어느 행인지)은 medium `#2d3b86`(다크 `--home-dark-icon`, 아이콘도 같은 색), 보조 문장(할 일)은 regular `--color-text-additional`(다크 `--home-dark-text-secondary`)이다. 데스크톱은 13px/20px로 두 문장을 8px 간격으로 나란히 두고, 767px 이하는 12px/18px로 줄을 나눈다. 다음 섹션까지의 간격(44px, 모바일 32px)은 그대로다. 문구는 겹치는 행 수와 묶음 수에 따라 달라지며(`getDuplicateKeyNotice`), 같은지는 백엔드 조회 규칙과 같은 정규화 값으로 판단한다(`src/utils/csvDuplicateKeys.js`). 조회 항목 값이 비어 있는 행은 알리지 않는다. `role='status'` 영역은 항상 두고 내용만 바꾼다.

### 5.4 미리보기 표

머리에 제목·설명과 메타 배지(파일명, 행 수, 컬럼 수)를 둔다. 표는 둥근 테두리 박스 안에 넣고, 표 영역만 `overflow-x: auto`로 가로 스크롤한다. 헤더 셀은 sticky, 짝수 행은 연파랑 줄무늬, 셀은 `white-space: nowrap`. 데이터가 없을 때는 점선 박스 + 막대 세 개 아이콘 + 제목 + 설명의 빈 상태를 보여준다.

### 5.5 버튼

| 종류 | 모양 | 쓰는 곳 |
|---|---|---|
| 페이지 주요 행동 | `EventButton`: 흰 배경, `--color-main` 글자·테두리, 모서리 14px. `disabled` 지원 | 생성·편집 화면 하단 오른쪽 |
| 페이지 보조 행동 | `EventButton`과 같은 크기, `--color-border` 테두리, `--color-text-additional` 글자 | 상세정보 화면의 "취소" (`.csvDetail-secondaryButton`) |
| 모달 확인 | `--color-text` 배경 흰 글자, 모서리 10px, 최소 높이 44px | `ConfirmModal`의 확인 |
| 모달 취소 | 테두리 없이 `--color-background` 배경, `--color-text-additional` 글자 | `ConfirmModal`의 취소 |
| 위험 행동 | `--color-exit` 글자 | 대시보드 더보기 메뉴의 "페이지 삭제" |

비활성 버튼은 `opacity: 0.45~0.6`과 `cursor: default` 또는 `not-allowed`로 표시한다. 이벤트 생성처럼 버튼에서 진행을 보여 주는 곳은 진행 중에 문구를 "생성 중..."처럼 바꾸고, 이벤트 생성은 여기에 더해 화면 전체를 덮는 `CreateLoadingOverlay`를 띄운다(5.6절). 이벤트 삭제·종료, 이름 수정, 파일 변경은 버튼 대신 5.6의 화면 전체 작업 오버레이가 진행을 보여 준다.

### 5.6 진행·알림

- `LoadingSpinner`(`src/components/loadingSpinner`): 점 4개가 가운데로 모였다 퍼지며(1.6초) 돈다(한 바퀴 2.4초). 로고 궤도 모티프(신청자 점이 가운데 조회창으로 모인다)에서 왔다. 색은 `color` 속성, 기본은 대표 남색 `--color-text`. 동작 줄이기 설정에서는 회전·이동 없이 점 진하기만 차례로 바뀐다. 로그인 확인·로그인 처리·조회 결과·이벤트 정보 로딩 화면이 size 48로 쓴다.
- 화면 전체 작업(`WorkOverlay`, `src/components/workOverlay`): 고정 오버레이 `rgba(240, 244, 255, 0.68)` + `backdrop-filter: blur(4px)` + `LoadingSpinner`(size 48) + 15px medium 문구, 그 아래 13px `#667196` 한 줄 보조 문구(이벤트 이름, 넘치면 말줄임). 다크 화면에서는 `rgba(16, 21, 34, 0.72)` 와 `--home-dark-*` 글자색. 이벤트 삭제·종료, 이벤트 이름 수정, 파일 변경이 `runWork({ message, detail }, task)` 로 쓴다. 시작하는 즉시 클릭·키보드·스크롤을 모두 막고(`#root` 에 `inert`, 스크롤바는 숨기지 않음) 0.2초 동안 서서히 보인다. 마우스 커서는 대기 모양(`progress`·`wait`)으로 바꾸지 않고 평소 화살표(`default`)로 둔다. 금방 끝나도 최소 0.6초는 유지해 깜빡이지 않게 한다. 15초가 지나면 "응답이 평소보다 늦어지고 있어요. 조금만 기다려 주세요."를 덧붙인다. 성공 토스트·화면 이동은 오버레이가 걷힌 뒤에 한다.
- `CreateLoadingOverlay`(`src/components/createLoading`): 이벤트 생성 요청 중에만 쓰는 화면 전체 막으로, `WorkOverlay`와 따로 둔다. 배경은 `WorkOverlay`와 같은 `rgba(240, 244, 255, 0.68)`(다크 `rgb(16 21 34 / 0.72)`) + `backdrop-filter: blur(4px)`이고, 헤더(100)·공통 푸터(200) 위·모달(1000) 아래인 z-index 300이다. 신청자 점이 모여 조회 페이지가 만들어지는 Jitter Lottie 애니메이션(320px, 767px 이하 260px)을 재생한다. 시작(0~1초) 뒤 응답이 올 때까지 반복(1~2.2초)하고, 응답이 오면 재생 중인 구간을 마저 끝낸 뒤 완성(2.2~3.2초) 장면을 보여주고 `onFinish`를 부른다. 그래서 응답이 빨라도 2초 남짓은 보인다. 문구("조회 페이지가 만들어지고 있어요" → "만들어졌어요!")는 애니메이션 안에 도형으로 들어 있어, 같은 뜻의 문구를 화면 낭독기용으로 따로 둔다(`role='status'`). 파일은 테마별로 `src/assets/animations/event-create-loading.json`(라이트)과 `event-create-loading-dark.json`(다크)이고, 원본은 Jitter "이벤트 생성 로딩 (초안)" 파일의 '(내보내기·투명)' 아트보드다. 동작 줄이기 설정에서는 빈 틀 장면에 멈춰 있다가 완성되면 마지막 장면을 0.6초 보여준다. 애니메이션을 불러오지 못하거나 lottie 오류가 나면 `LoadingSpinner`(size 48)와 15px medium 문구로 대신한다. 파일이 오지 않거나 재생이 멈춰도 갇히지 않도록, 응답 뒤 4초 안에 끝나지 않으면 막을 닫고 넘어간다. 재생 순서는 `createLoadingPlayer.js`가 맡고 테스트로 확인한다.
- 데이터 조회 대기: 내용이 들어올 자리에 `Skeleton`(`src/components/skeleton`)을 실제 요소와 같은 크기로 둔다. 감싸는 요소에 `role='status'`와 `aria-label`로 불러오는 중임을 알린다. 대시보드 카드 목록(`EventItemSkeleton`), 상세정보 화면의 '현재 설정' 카드(`CurrentSettingsSkeleton`, `eventType` 으로 FILE·FORM 행 구성을 고른다), 헤더 닉네임, 홈 시작 버튼이 이 방식이다. 버튼처럼 화면 폭마다 크기가 달라지는 요소는 크기 클래스를 그대로 두고 `skeleton-fill` 클래스로 칠한다.
- 확인 모달에서 시작한 작업(이벤트 삭제·종료, 파일 변경): 확인하면 모달을 닫고 화면 전체 작업 오버레이가 진행을 보여준다. 모달의 `isProcessing` 은 생성 확인처럼 모달 안에서 진행을 보여야 하는 곳만 쓴다.
- 결과 알림: `sonner` 토스트, 상단 가운데, 기본 2초, `richColors` (`src/App.jsx`).
- 문구 톤: 성공은 "~되었습니다!", 실패는 "~에 실패했습니다.", 요청은 "~해주세요." 화면 용어는 맥락을 여는 자리(화면 제목·빈 상태·조회자 안내)에 "조회 페이지", 반복 UI(버튼·입력 라벨·메뉴·모달·토스트·작업 오버레이)에 "페이지"를 쓴다(코드·URL·API 식별자는 `event` 유지).

### 5.7 모달

오버레이 `rgba(0, 0, 0, 0.34)`(다크 `0.52`) + blur 3px, 열릴 때 0.2초 페이드·살짝 올라오는 애니메이션. ESC와 바깥 클릭으로 닫히되, 저장 중에는 닫히지 않는다. 480px 이하에서는 화면 하단에 붙는다.

되돌리기 어려운 작업이나 미저장 이탈 확인은 공통 확인 모달 `ConfirmModal`(`src/components/confirmModal`)을 쓴다. 폭 최대 380px, 여백 `24px 24px 20px`, 모서리 16px, 1px 옅은 테두리를 두며, 기본 확인 모달에는 상단 닫기(`×`) 버튼을 두지 않는다(QR·내용 확인 모달처럼 필요한 곳만 `showCloseButton` 전달). 하단 버튼은 2열 균등 분할(최소 높이 44px)이고 취소 버튼에 처음 포커스를 두고 Tab 이동을 모달 안에 가둔다. `variant='danger'`(미저장 이탈·이벤트 삭제)는 부드러운 레드 틴트(`rgba(224, 54, 54, 0.07)` 배경 + 테두리 + `--color-exit`, 다크는 `rgb(255 143 143 / 0.1)` + `--home-dark-danger`)로 통일한다. API 호출과 오류 처리는 호출 화면이 맡는다. `children`(제목과 버튼 사이 본문), `cancelText`, `showCloseButton`, `className`(크기·배치 덮어쓰기)을 받는다.

미저장 이탈 방지는 생성(FILE·FORM)·상세정보(FILE·FORM) 화면이 `useLeaveGuard`(`src/utils`)로 함께 쓴다. 지킬 내용이 있으면 앱 안의 이동은 멈추고 위 `ConfirmModal`(`variant='danger'`, 확인 '나가기')을 띄우며, 새로고침·탭 닫기는 브라우저 확인창이 막는다. 문구는 생성 화면이 "작성을 그만두고 나갈까요?" / '계속 작성', 상세정보 화면이 "저장하지 않고 나갈까요?" / '계속 수정'이다. 지킬 내용은 생성 화면에서는 이름을 적었거나 파일 첨부·받을 정보 입력이 있을 때, 상세정보 화면에서는 저장하지 않은 변경이 있을 때다. 생성 요청을 보낸 뒤에는 막지 않고, 저장·생성에 성공해 대시보드로 옮기거나 Google 권한 화면으로 보낼 때는 이동 직전에 `allowLeaveRef.current = true`로 푼다. Google 권한 화면에서 돌아와 주소의 쿼리만 지우는 이동은 막지 않는다(`formCreateLeave.js`).

이벤트 생성(FORM·FILE)은 하단 '페이지 생성' 버튼이 입력값을 검사한 뒤 확인 모달 없이 바로 요청을 보내고, 진행 중에는 버튼 문구가 "생성 중..."으로 바뀌고 `CreateLoadingOverlay`가 화면을 덮는다(작성 화면은 `inert`). 성공하면 완성 장면이 끝난 뒤 대시보드로 이동하고, 성공 토스트는 띄우지 않는다. FORM은 대시보드에서 방금 만든 카드를 폼 색 2px 테두리와 바깥 빛, 폼 링크 아래 안내 말풍선으로 강조한다(`EventItem`). 테두리는 0.3초 페이드로, 말풍선은 살짝 내려오며 0.32초에 나타나고, '확인'을 누르면 말풍선이 0.16초, 테두리가 0.24초에 걸쳐 사라진 뒤 강조 상태를 지운다. 동작 줄이기 설정에서는 빛의 맥박과 말풍선의 움직임 없이 투명도만 바뀐다. 실패하면 막이 바로 닫히고 입력값을 유지해 다시 시도할 수 있다. 서비스 초기에는 생성 단계를 줄이려고 최종 확인 모달 `EventCreateConfirmModal`(`src/components/eventCreateConfirmModal`)을 쓰지 않고 코드만 남겨 두었다. 이 모달은 최대 560px, 여백 32px(모바일 20px), 모서리 16px이고 생성 정보 요약(`--color-box-default`)과 주의사항 박스를 담으며, 내용이 길면 본문만 스크롤하고 제목과 버튼은 계속 보인다. 작성 화면의 모션 그래픽 아래 안내('확인해주세요', 항목마다 앞에 대시. 첫 화면에서 입력칸이 가려지지 않게 항목 제목만 보이고, 오른쪽 '자세히 보기'로 설명을 한꺼번에 펼친다)와 모달의 '필수 확인'은 같은 `CreateNotice`(`src/components/createNotice`, `--color-box-conditional` 배경, 모서리 16px, 여백 24px·모바일 16px)를 쓴다.

### 5.8 대시보드 카드와 자동 종료 예정일

진행 중 카드(`EventItem`, Figma '20 · 대시보드 카드 간소화 · 상세 페이지 통일')는 유형 배지(FILE·FORM)를 제목 앞에 한 줄로 둔다: 간격 10px(모바일 8px), 세로 가운데 정렬. 대시보드에는 진행 중인 페이지만 나오므로 활성·비활성 배지는 두지 않는다. 767px 이하에서 긴 제목은 한 줄로 말줄임하고 배지는 줄이지 않는다.

제목·파일명 아래 한 줄에는 등록/응답 인원 · 조회 수 · 만료 예정일을 이 순서로 보여준다. 생성일은 상세정보 화면에서만 보여준다(5.9절). 아이콘·구분점·배지 없이 같은 크기의 글자(14px/22px regular, `--color-text-additional`, 다크 `--home-dark-text-secondary`)를 간격으로만 나눈다: `display: flex; flex-wrap: wrap; gap: 4px 13px`(모바일 `4px 10px`), 항목마다 `white-space: nowrap`. 390px에서는 한 줄에 들어가고, 더 좁으면 항목 단위로 줄이 바뀐다.

| 항목 | 표기 | 보이는 조건 |
|---|---|---|
| 인원 | FILE `명단 248명`, FORM `응답 128건`. 천 단위 쉼표, 0도 그대로 | `count`가 유한한 숫자일 때 |
| 조회 수 | `조회 94회` | 항상. 숫자가 아니면 0회 |
| 만료 예정일 | `2027.01.13 만료` | 진행 중(`isActive === true`)이고 `activeUntil`을 읽을 수 있을 때 |

만료 예정일은 날짜만 보여주고 D-day는 붙이지 않는다. 오늘부터 예정일까지 남은 날이 7일 이하이면 배지·테두리 없이 굵기(medium)와 강조색(`#2d3b86`, 다크 `--home-dark-icon`)으로만 강조한다. 당일도 강조하고, 종료 처리가 1시간마다 돌아 예정 시각을 막 넘긴 페이지가 잠시 진행 중으로 남을 때도 날짜를 그대로 두고 강조한다. 남은 날은 시각을 빼고 기기 날짜로 세며, 서버가 보내는 시간대 없는 시각은 날짜 부분만 읽는다(`src/utils/eventExpiration.js`). 항목의 문구와 표시 조건은 `getEventMetaItems`(`dashBoardPage/utils/formatStrings.js`)가 정한다.

링크 상자는 데스크톱에서 라벨 아래 주소를 두 줄로, 767px 이하에서는 주소 없이 라벨과 ↗ 아이콘만 한 줄로 보여준다(1줄 액션 바: 최소 높이 44px, 여백 `12px 16px`, 상자 사이 8px, 카드 여백 20px·간격 14px). 모바일에서도 라벨 링크와 QR·복사 버튼의 누르는 높이는 44px이다. 여는 링크는 하나만 두고 안의 내용만 CSS로 바꿔, 키보드 포커스와 화면 낭독기에 같은 링크가 두 번 나오지 않게 한다.

더보기 메뉴는 FILE·FORM 모두 `상세정보/수정` · `페이지 종료` · `페이지 삭제` 세 항목이다. 이름은 모달이 아니라 상세정보 화면에서 고친다.

예정일이 없는 예전 페이지는 대시보드 항목과 상세정보 화면의 `자동 종료 예정` 행을 모두 숨긴다. 생성 화면의 '확인해주세요'(`CreateNotice`)는 FILE·FORM 모두 마지막 항목으로 30일 뒤 자동 종료를 안내한다.

### 5.9 조회 페이지 상세정보 화면

`/editcsv/:id`(FILE)와 `/editform/:id`(FORM)는 제목(`조회 페이지 상세정보 - FILE`·`- FORM`), '현재 설정' 카드, 하단 취소·저장 버튼의 모양이 같다. 카드의 행은 아래 순서다.

| FILE | FORM | 표기 |
|---|---|---|
| 페이지 이름 | 페이지 이름 | 연필 버튼을 누르면 그 자리에서 고친다(`EventTitleRow`). Enter는 확인, Escape는 취소 |
| 현재 파일 | | 파일명. 모르면 안내 문구 |
| 페이지 ID | 페이지 ID | 복사 버튼은 모바일에서 숨긴다 |
| 생성일 | 생성일 | `2026.12.14`. 읽을 수 없으면 행을 숨긴다 |
| 현재 명단 | 현재 응답 | FILE `248개 행`, FORM `128건`. FORM은 숫자를 받지 못하면 행을 숨긴다 |
| 조회 수 | 조회 수 | `94회` |
| 자동 종료 예정 | 자동 종료 예정 | `2027.01.13`. 7일 이내이면 5.8절과 같은 강조색 |
| 조회에 사용할 정보 | 조회에 사용할 정보 | 칩 |
| 조회 결과에 표시할 정보 | | 칩 |
| | 연결된 폼 | 새 탭으로 여는 폼 주소(한 줄 말줄임, 폼 색) + ↗ 아이콘 + 복사 버튼. 767px 이하는 주소 대신 `Google Form 열기` |

값의 문구와 숨김 조건은 `getSettingTexts`(`csvDetailPage/utils/adminEventDetail.js`)가 정한다. FILE은 카드 아래에서 파일을 새로 첨부해 명단을 교체할 수 있고, FORM은 이름만 고칠 수 있다. 저장할 변경이 없으면 저장 버튼이 비활성이고, 저장에 실패하면 버튼 위 배너에 이유를 보여주고 입력값은 유지한다. 종료된 페이지나 유형이 다른 주소로 들어오면 카드 대신 이유와 '대시보드로 돌아가기'를 보여준다.

## 6. 접근성과 상호작용

- 키보드 포커스: `:focus-visible`에 `outline: 2px solid #2d3b86; outline-offset: 2px`. `<button>`은 `reset.css`가 이 외곽선을 기본으로 주고, 다크 테마에서는 색만 `--home-dark-accent`로 바꾼다. 버튼마다 따로 정한 `:focus-visible`이 기본값보다 우선하므로, 잘리는 자리(목록 안 등)나 다른 색이 필요한 버튼만 직접 정한다.
- hover 효과는 `@media (hover: hover)` 안에 둔다. 터치 기기에서 hover가 남지 않게 하기 위해서다.
- 모바일 터치 대상은 최소 44px 높이를 확보한다.
- 선택 가능한 요소는 `<button>` 또는 `<label>` + `<input>`으로 만든다. `aria-expanded`, `aria-controls`, `aria-live='polite'`(파일명 같은 동적 문구)를 기존 생성 화면처럼 붙인다.

## 7. 알려진 불일치

아래는 현재 코드에 남아 있는 차이다. 새 코드에서 그대로 따라 하지 말고, 관련 작업이 아니면 고치지도 않는다.

- `reset.css`가 `<button>`에는 기본 `:focus-visible` 외곽선을 주지만 `input`·`textarea`의 `outline`은 계속 없앤다. 새 입력칸에는 포커스 표시를 직접 넣는다.
- `EventButton`은 `<div>`로 감싸져 있어, 부모가 flex 일 때 크기를 바꾸려면 `.eventButton-button`을 직접 지정해야 한다.
- `--color-main`(`#3280ff`)과 `#2d3b86`이 모두 강조색으로 쓰인다. 2.2절의 역할 구분을 따른다.
- 반응형 기준이 `screen.css` 변수와 실제 미디어 쿼리(960/767/480)로 나뉘어 있다.

## 8. 새 관리자 화면 체크리스트

회원용 관리자 화면(1절의 '관리자 화면')에 쓴다. 서비스 관리 화면(`/admin`)은 카드와 2절의 색을 쓰지 않으므로 9절을 따른다.

1. 루트·컨테이너 구조와 960px 폭을 `CsvCreatePage.css`와 맞췄는가
2. 섹션마다 흰 카드 + 제목 + 배지 + 안내 박스 구조를 따르는가
3. 새 색을 만들지 않고 2절의 토큰 또는 반복 값을 썼는가
4. 767px 이하에서 카드 여백 20px, 입력 높이 48px, 터치 대상 44px를 확보했는가
5. 저장 중 진행 표시(버튼 문구, 확인 모달 버튼 또는 오버레이)·중복 클릭 방지를 넣었는가. 입력값이 사라질 수 있는 화면이면 미저장 이탈 방지(`useLeaveGuard`)를 넣었는가
6. 버튼과 선택 요소가 키보드로 조작되고 `focus-visible`이 보이는가

## 9. 서비스 관리 화면 (`/admin`)

서비스 관리자가 회원과 작업 기록을 보는 화면이다. 시안은 Figma '서비스 관리 · 디자인 시안'이고, 공통 틀과 색은 `src/components/serviceAdmin`, 화면은 `src/pages/serviceAdminPage`에 있다. 코드와 CSS는 관리자만 내려받도록 `React.lazy`로 나눴다. 모든 방문자가 받는 `palette.css`나 공통 컴포넌트에 이 화면의 색·문구를 넣지 않는다.

### 9.1 색 (`ServiceAdminLayout.css`의 `.serviceAdminTheme`)

| 변수 | 라이트 | 다크 | 용도 |
|---|---|---|---|
| `--sa-bg-page` | `#ffffff` | `#101522` | 본문 바탕 |
| `--sa-bg-sidebar` | `#f8f9fa` | `#0c1019` | 사이드바 |
| `--sa-bg-hover` | `#f6f7f9` | `#151c2b` | 행·버튼에 마우스를 올렸을 때 |
| `--sa-bg-selected` | `#eceef2` | `#1f2939` | 고른 메뉴·탭, 안내 상자, '진행 중' 배지 |
| `--sa-bg-raised` | `#ffffff` | `#1a2232` | 모달, 입력칸, 버튼 |
| `--sa-line` / `--sa-line-strong` | `#eceef1` / `#d8dce3` | `#212b3d` / `#38455d` | 구분선 / 입력칸·버튼 테두리 |
| `--sa-text-strong` / `--sa-text` / `--sa-text-muted` | `#191f28` / `#404956` / `#626a77` | `#f5f7fc` / `#c6cfe0` / `#93a1bc` | 제목·이름 / 본문 / 보조 |
| `--sa-accent` / `--sa-on-accent` | `#050064` / `#ffffff` | `#adb9f4` / `#101522` | 모달의 주요 버튼 면 / 글자 |
| `--sa-danger-text` · `--sa-danger` / `--sa-on-danger` | `#c4302b` / `#ffffff` | `#ff8f8f` / `#101522` | 탈퇴 처리와 이용 정지 상태 / 빨간 버튼의 글자 |
| `--sa-live` | `#1c9a6c` | `#7cdcc7` | '진행 중' 점 |
| `--sa-scrim` | `rgb(11 15 23 / 0.4)` | `rgb(0 0 0 / 0.6)` | 모달 뒤 막 |
| `--sa-focus` | `#2d3b86` | `#adb9f4` | 포커스 외곽선 |

- 색은 문제나 결정을 알릴 때만 쓴다. 빨강은 탈퇴 처리 버튼과 '이용 정지' 상태에만, 남색(`--sa-accent`)은 모달의 주요 버튼에만 쓴다. 주황은 동기화 이상을 보여 줄 때를 위해 비워 두고 다른 뜻으로 쓰지 않는다.
- 테마는 `useHomeTheme()`을 따르고 이 화면에는 테마 스위치를 두지 않는다. 모달은 `body`에 그리므로 바깥 요소에 `serviceAdminTheme` 클래스와 `data-theme`을 함께 준다.
- 다크 주소는 `homeTheme.js`와 `index.html`의 인라인 스크립트 두 곳에 있다. `/admin`과 `/admin/`으로 시작하는 주소만 해당한다.

### 9.2 틀과 치수

- 카드를 쓰지 않고 여백과 1px 선으로만 나눈다. 제목·탭·표의 첫 글자는 모두 본문 왼쪽 32px(`--sa-inset`, 모바일 20px)에서 시작한다. 탭은 안쪽 여백만큼 당겨 글자를 맞춘다.
- 사이드바 232px, 맨 윗줄 56px, 탭 줄 52px(탭 28px), 표의 행 44px, 버튼 32px, 검색칸 300×32px, 상세의 정보 영역 368px.
- 모서리는 메뉴·탭·버튼·입력칸 6px, 안내 상자 8px, 모달 12px.
- 글자(크기/줄 높이): 상세 제목 24/32, 모달 제목 17/24, 화면·구역 제목 15/22, 이름·메뉴 14/20, 표·버튼 13/18, 표 머리글·힌트 12/16.
- 숫자 열은 오른쪽으로 맞추고 `tabular-nums`를 쓴다. 0은 보조 색으로 낮춘다. 값이 없으면 `-`를 쓴다.
- 상태는 '정상'처럼 문제없는 값은 보조 색 글자만, 이용 정지는 빨간 점과 medium 글자, 페이지의 진행 중은 초록 점, 종료는 속이 빈 고리로 보인다(`ServiceAdminStatus`).
- 목록에서 긴 이름·이메일은 말줄임하고, 상세에서는 줄을 바꿔 모두 보여 준다. 이메일은 `@` 앞에서 먼저 줄을 바꾼다. 작업 기록의 사유(최대 200자)도 줄이지 않는다.
- 아이콘은 16px 인라인 SVG다(`ServiceAdminIcon`).

### 9.3 좁은 화면

| 폭 | 바뀌는 것 |
|---|---|
| 1279px 이하 | 상세의 정보 영역이 오른쪽에서 제목 아래로 내려온다 |
| 1239px 이하 | 회원 표의 열 너비를 줄인다 |
| 1023px 이하 | 표를 두 줄짜리 행 목록으로 바꾼다(`serviceAdmin-table__wideOnly`는 숨기고 `serviceAdmin-compactOnly`를 보인다). 머리글은 화면 낭독기에만 남긴다 |
| 767px 이하 | 사이드바 대신 하단 메뉴. 회원 상세에서는 하단 메뉴 자리에 조치 버튼(48px)을 둔다. 버튼·입력칸은 44px 이상, 탭과 기록의 이름 링크는 모양을 그대로 두고 누르는 영역만 44px로 넓힌다 |

### 9.4 모달과 조치

- 사유를 입력받는 모달이라 5.7절의 `ConfirmModal`을 쓰지 않고 `ServiceAdminModal`을 쓴다. 폭 440px, 여백 `24px 24px 20px`, 묶음 간격 20px, 버튼 36px. 480px 이하에서는 화면 아래에 붙는다.
- 열리면 사유 칸에 포커스를 두고, 닫히면 연 버튼으로 돌려준다. 되돌릴 수 없는 조치가 있어 Enter로는 보내지 않는다. 요청 중에는 입력과 버튼을 잠그고 ESC와 바깥 클릭으로 닫히지 않는다.
- 사유가 비어 있으면 확인 버튼을 누를 수 없다. 탈퇴 처리는 지워질 것을 먼저 보여 주고 회원 이메일을 대소문자까지 똑같이 입력해야 켜진다.
- 고쳐서 다시 보낼 수 있는 실패는 입력을 남긴 채 모달 안의 회색 상자로, 그 밖의 결과는 토스트로 알린다. 탈퇴가 끝났는지 모를 때는 모달을 닫지 않고 같은 내용으로 다시 시도하게 한다(`memberActionResult.js`).
- 누를 수 없는 조치는 숨기지 않고 비활성으로 두며, 이유를 이름 아래 회색 상자에 적는다.
- 정지·해제 뒤 상세를 새로 읽는 동안은 이전 상태의 조치를 다시 열 수 없게 조치 버튼을 흐리게 막는다. 돌아온 포커스가 사라지지 않게 `disabled` 대신 `aria-disabled`를 쓴다.
- 탈퇴 처리에서 이메일이 다르다는 응답(`ADMIN-422`)을 받으면 모달과 입력을 둔 채 회원 정보를 새로 읽는다. 이메일이 바뀌어 있으면 이메일 칸을 고른 상태로 만들어 바로 다시 입력하게 한다.
