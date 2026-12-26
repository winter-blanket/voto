# Winter Blanket Design System

겨울이불(winterblanket)의 모든 서비스가 함께 쓰는 디자인 시스템.
정본: https://claude.ai/code/artifact/f4afd32d-94cd-42bb-b61f-39de2e99af21 의 `project/` 폴더. 수정은 정본에서만 한다.

## 1. 로컬에 만들 파일

프로젝트의 `design-system/` 폴더에 아래 파일을 **내용을 바꾸지 않고 그대로** 복사한다. 보드를 보고 새로 작성하지 않는다.

| 정본 파일 | 역할 |
|---|---|
| `project/winterblanket.css` | 토큰 값과 컴포넌트. 값의 유일한 기준 |
| `project/fonts.css` | 글꼴 불러오기 |
| `project/font-licenses.txt` | 글꼴 저작권 안내. 배포물에 함께 넣는다 |
| `project/build-tokens.mjs` | `tokens.json`을 만드는 스크립트 |
| `project/README.md` | 이 문서 |

복사한 뒤 `node design-system/build-tokens.mjs`를 실행하면 `tokens.json`이 생긴다. CSS를 쓰지 않는 곳(iOS, Android, 차트 등)은 이 파일의 값을 쓴다. `tokens.json`은 직접 고치지 않는다.

`*.dc.html`은 보드(설명과 예시)이고 `canvas.json`은 보드 배치다. 복사하지 않는다. 쓰는 규칙이 궁금할 때만 읽는다.

| 보드 | 담긴 규칙 |
|---|---|
| `Material.dc.html` | Surface Level을 고르는 기준 |
| `Color.dc.html`, `ColorRules.dc.html` | 색 값, Primary 사용법, 지켜야 할 대비 |
| `Type.dc.html` | 글자, Spacing, Radius |
| `Icons.dc.html` | 뜻마다 정해진 이모지, 접근성 |
| `Navigation.dc.html` | GNB, Sidebar, LNB, Breadcrumb, Tab Bar와 고르는 기준 |
| `Controls.dc.html`, `Containers.dc.html` | 그 밖의 컴포넌트의 모양과 역할 |
| `Compact.dc.html` | 데스크탑 전용 촘촘한 크기(`is-compact`)와 쓰는 규칙 |
| `Responsive.dc.html` | 화면 너비에 따른 변화 |
| `Desktop` / `Tablet` / `Mobile` / `Post*.dc.html` | 적용 예시 |

## 2. 적용

`fonts.css`를 먼저, `winterblanket.css`를 그다음에 불러온다.

```html
<link rel="stylesheet" href="/design-system/fonts.css">
<link rel="stylesheet" href="/design-system/winterblanket.css">
<body class="wb-page">
```

어두운 모드는 `<html data-theme="dark">`로 켠다. 기기 설정을 따르려면 `<head>`에 넣는다.

```html
<script>
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const apply = () => { document.documentElement.dataset.theme = dark.matches ? 'dark' : 'light'; };
  apply(); dark.addEventListener('change', apply);
</script>
```

`fonts.css`는 글꼴을 외부 CDN에서 가져온다. 직접 호스팅하려면 주소만 바꾸고 글꼴 파일은 변형하지 않는다.

## 3. 컴포넌트

반투명한 요소에는 `wb-surface`와 Level을 함께 쓴다: `wb-level-1`, `wb-level-2`, `wb-level-3`, `wb-level-primary`.
Surface 안에 Surface를 넣지 않는다. 안쪽 버튼은 `is-tertiary`, `is-grouped`, `is-link`, `is-danger`나 `wb-surface` 없는 `wb-level-primary`를 쓴다.

```html
<!-- Button: Primary는 한 화면에 하나. 크기 is-lg 56 / 기본 48 / is-sm 44 -->
<button class="wb-surface wb-level-primary wb-button">저장</button>
<button class="wb-surface wb-level-2 wb-button">취소</button>
<button class="wb-button is-tertiary">패널 안의 보조</button>
<button class="wb-button is-danger">앨범 지우기</button>
<button class="wb-button is-link">자세히 보기</button>
<button class="wb-surface wb-level-2 wb-button is-icon" aria-label="공유"><span class="wb-icon" aria-hidden="true">📤</span></button>

<!-- Segmented Control: 고른 항목만 aria-pressed="true" -->
<div class="wb-surface wb-level-2 wb-segmented-control" role="group" aria-label="보기 방식">
  <button aria-pressed="true">일</button><button aria-pressed="false">주</button>
</div>

<!-- Switch -->
<label class="wb-switch"><input type="checkbox" role="switch" aria-label="알림"></label>

<!-- Slider: 값이 바뀔 때 --v도 함께 바꾼다 -->
<input class="wb-slider" type="range" min="0" max="100" value="60" aria-label="밝기" style="--v: 60%"
  oninput="this.style.setProperty('--v', this.value + '%')">

<!-- Text Field: 오류일 때 is-error와 aria-invalid -->
<div class="wb-text-field is-error">
  <label for="email">이메일</label>
  <input id="email" type="email" aria-invalid="true" aria-describedby="email-help">
  <small id="email-help">@ 뒤에 주소를 마저 입력해 주세요.</small>
</div>

<!-- Global Navigation (GNB): 웹사이트의 주 메뉴. body의 첫 요소로 둔다.
     첫 이미지 위에 겹칠 때만 is-overlay를 더한다. panel은 bar 밖에 둔다 -->
<header class="wb-global-navigation">
  <div class="wb-surface wb-level-2 wb-global-navigation-bar">
    <a class="wb-global-navigation-brand" href="/">서비스 이름</a>
    <nav class="wb-global-navigation-menu" aria-label="주요 메뉴">
      <a class="wb-navigation-link" href="/" aria-current="page">홈</a>
      <button class="wb-navigation-link" popovertarget="gnb-posts" aria-expanded="false">글</button>
      <a class="wb-navigation-link" href="/about">소개</a>
    </nav>
    <div class="wb-global-navigation-actions">
      <button class="wb-button is-grouped is-icon is-wide" aria-label="찾기"><span class="wb-icon" aria-hidden="true">🔍</span></button>
      <a class="wb-button is-grouped is-wide" href="/login">로그인</a>
      <a class="wb-button wb-level-primary is-sm" href="/join">시작하기</a>
      <button class="wb-button is-tertiary is-sm is-narrow" popovertarget="gnb-all" aria-expanded="false">메뉴</button>
    </div>
  </div>
  <!-- 넓은 화면: 하위 메뉴마다 하나 -->
  <div class="wb-surface wb-level-3 wb-global-navigation-panel is-wide" id="gnb-posts" popover>
    <div class="wb-navigation-group">
      <p class="wb-navigation-group-title">주제</p>
      <a class="wb-list-item" href="/posts/sea">바다</a>
    </div>
  </div>
  <!-- 좁은 화면: 위의 메뉴와 로그인, 찾기를 모두 담는다 -->
  <div class="wb-surface wb-level-3 wb-global-navigation-panel is-narrow" id="gnb-all" popover>
    <nav class="wb-navigation-group" aria-label="전체 메뉴">
      <a class="wb-list-item" href="/" aria-current="page">홈</a>
      <a class="wb-list-item" href="/posts">글</a>
      <a class="wb-list-item" href="/about">소개</a>
      <a class="wb-list-item" href="/login">로그인</a>
    </nav>
  </div>
</header>
<script>
  // 열림 상태를 화살표와 화면 읽기 프로그램에 알린다
  document.querySelectorAll('.wb-global-navigation-panel[popover]').forEach((panel) =>
    panel.addEventListener('toggle', (e) =>
      document.querySelectorAll(`[popovertarget="${panel.id}"]`).forEach((b) => b.setAttribute('aria-expanded', e.newState === 'open'))));
</script>

<!-- App Navigation: 도구형 서비스의 주 메뉴. 데스크탑 Sidebar, 태블릿과 모바일 Tab Bar로 바뀐다. 현재 화면만 aria-current="page" -->
<nav class="wb-surface wb-level-2 wb-tab-bar wb-navigation" aria-label="주요 메뉴">
  <span class="wb-sidebar-brand">서비스 이름</span>
  <a class="wb-list-item" href="/" aria-current="page"><span class="wb-icon" aria-hidden="true">🏠</span>홈</a>
  <a class="wb-list-item" href="/map"><span class="wb-icon" aria-hidden="true">📍</span>지도</a>
  <div class="wb-sidebar-footer"><a class="wb-list-item" href="/account"><span class="wb-icon" aria-hidden="true">👤</span>내 계정</a></div>
</nav>

<!-- Sidebar: 묶음이 필요한 데스크탑 전용 메뉴. 접으려면 is-collapsed를 더한다. 이름은 wb-list-item-label로 감싼다 -->
<nav class="wb-surface wb-level-2 wb-sidebar" aria-label="보관함 메뉴">
  <div class="wb-navigation-group">
    <p class="wb-navigation-group-title">보관함</p>
    <a class="wb-list-item" href="/albums" title="앨범"><span class="wb-icon" aria-hidden="true">🖼</span><span class="wb-list-item-label">앨범</span><span class="wb-badge">3</span></a>
  </div>
</nav>

<!-- Breadcrumb -->
<nav aria-label="현재 위치">
  <ol class="wb-breadcrumb"><li><a href="/">홈</a></li><li><a href="/posts">글</a></li><li aria-current="page">바다</li></ol>
</nav>

<!-- Local Navigation (LNB): 고른 메뉴 안의 하위 화면. 본문 옆 차례는 is-vertical -->
<nav class="wb-local-navigation" aria-label="글 하위 메뉴">
  <a href="/posts" aria-current="page">모든 글</a><a href="/posts/popular">많이 읽은 글</a>
</nav>

<!-- Toolbar -->
<div class="wb-toolbar">
  <button class="wb-surface wb-level-2 wb-button is-icon" aria-label="뒤로"><span class="wb-icon" aria-hidden="true">⬅</span></button>
  <div class="wb-toolbar-actions">
    <div class="wb-surface wb-level-2 wb-toolbar-group">
      <button class="wb-button is-grouped is-icon is-sm" aria-label="공유"><span class="wb-icon" aria-hidden="true">📤</span></button>
      <button class="wb-button is-grouped is-icon is-sm" aria-label="찜"><span class="wb-icon" aria-hidden="true">❤</span></button>
    </div>
    <button class="wb-surface wb-level-primary wb-button is-icon" aria-label="추가"><span class="wb-icon" aria-hidden="true">➕</span></button>
  </div>
</div>

<!-- Toast -->
<div class="wb-surface wb-level-3 wb-toast" role="status">
  <span class="wb-icon" aria-hidden="true">✅</span>앨범에 담았습니다<button class="wb-button is-link is-sm">되돌리기</button>
</div>

<!-- Menu -->
<div class="wb-surface wb-level-3 wb-menu">
  <button class="wb-list-item"><span class="wb-icon" aria-hidden="true">✏</span>이름 바꾸기</button>
  <hr class="wb-menu-divider">
  <button class="wb-list-item is-danger"><span class="wb-icon" aria-hidden="true">🗑</span>지우기</button>
</div>

<!-- Sheet: showModal()로 연다 -->
<dialog class="wb-surface wb-level-3 wb-sheet" aria-labelledby="sheet-title">
  <div class="wb-sheet-header">
    <h2 class="wb-sheet-title" id="sheet-title">새 앨범</h2>
    <button class="wb-button is-tertiary is-icon is-sm" aria-label="닫기"><span class="wb-icon" aria-hidden="true">✖</span></button>
  </div>
  <button class="wb-button wb-level-primary">만들기</button>
</dialog>

<!-- Dialog: showModal()로 연다 -->
<dialog class="wb-surface wb-level-3 wb-dialog" aria-labelledby="dialog-title">
  <div class="wb-dialog-text">
    <h2 class="wb-dialog-title" id="dialog-title">앨범을 지울까요?</h2>
    <p class="wb-dialog-message">되돌릴 수 없습니다.</p>
  </div>
  <div class="wb-dialog-actions">
    <button class="wb-button is-tertiary">그대로 두기</button><button class="wb-button is-danger">지우기</button>
  </div>
</dialog>

<!-- Card, Media, Badge, Progress, Link -->
<div class="wb-card"><h3 class="wb-heading-3">제목</h3><p class="wb-body">본문</p></div>
<img class="wb-media" src="photo.jpg" alt="사진 설명">
<span class="wb-badge">3</span>
<div class="wb-progress" role="progressbar" aria-label="올리는 중" aria-valuemin="0" aria-valuemax="100" aria-valuenow="64" style="--v: 64%"></div>
<a class="wb-link" href="/help">도움말</a>

<!-- Compact: 한 화면에 항목을 많이 띄우는 데스크탑 도구용 촘촘한 크기. Button과 Card에 is-compact를 더한다.
     데스크탑(1200px 이상, 마우스·트랙패드)에서만 줄어들고, 태블릿·모바일·터치 화면에서는 기본 크기 그대로다.
     Card 안쪽 여백은 4px, 모서리는 12, 그 안의 버튼 모서리는 8(= 12 − 4). 줄마다 반복되는 버튼에 Primary를 쓰지 않는다 -->
<div class="wb-card is-compact" style="display: flex; align-items: center; gap: var(--wb-space-2)">
  <span class="wb-label" style="flex: 1; padding-inline: var(--wb-space-2)">할 일 이름</span>
  <button class="wb-button is-tertiary is-compact">완료</button>
  <button class="wb-button is-tertiary is-icon is-compact" aria-label="내리기"><span class="wb-icon" aria-hidden="true" style="font-size: 16px">✖</span></button>
</div>
```

글자: `wb-display`, `wb-heading-1`, `wb-heading-2`, `wb-heading-3`, `wb-body`, `wb-label`, `wb-caption`.
주 메뉴 고르기: 블로그, 위키, 소개 사이트는 Global Navigation. 로그인해서 쓰는 도구는 App Navigation. 둘 다 필요하면 GNB는 서비스 이동, Sidebar는 그 안의 메뉴로 나누고, 좁은 화면에서는 Sidebar의 메뉴를 GNB의 메뉴 패널에 넣는다.
Global Navigation은 폭이 960px보다 좁으면 메뉴를 접는다. 페이지 안의 링크가 GNB에 가리지 않도록 이동할 제목에 `scroll-margin-top: 112px`을 준다.
`wb-navigation`은 콘텐츠 위에 뜬다. 본문에 데스크탑은 왼쪽 296px, 태블릿은 위 96px, 모바일은 아래 96px의 여백을 둔다.
배치: `wb-grid`(열 수, 여백, 간격이 너비에 따라 바뀜), `--wb-space-1`부터 `--wb-space-8`.
밀도: 기본 크기는 터치 대상 44px 이상(Button 44·48·56)이다. 한 화면에 항목이 많은 데스크탑 도구만 `is-compact`를 쓴다. Button은 높이 32(Icon Button은 32×32), Card는 안쪽 여백 4와 모서리 12다. 새 컴포넌트가 아니므로 Compact 줄(한 줄 카드)은 Card와 Button을 조합해 만든다. 네이티브 앱은 `tokens.json`의 `compact-control`, `radius-compact`, `radius-compact-control` 값을 쓰고, 마우스·트랙패드가 기본 입력인 데스크탑 앱에서만 쓴다.

## 4. 정해지지 않은 것

Checkbox, Radio, Select, Textarea, Tooltip, Table, Pagination, Loading, Empty State, 드래그 앤 드롭 상태는 아직 규격이 없다.
필요하면 임의로 만들지 말고 정본에 추가할 것을 제안한다. 새 규격은 데스크탑을 먼저 정하고 태블릿과 모바일의 모습을 함께 정한다. iOS와 Android의 컴포넌트 코드도 아직 없으며 `tokens.json`의 값까지만 공유한다.

## 5. 저작권

- Tossface는 변형하지 않는다. 서비스마다 출처를 적는다: "Tossface: Copyright (c) 2022, 2023 Viva Republica, with Reserved Font Name Tossface." 이모지가 들어간 로고는 상표나 디자인으로 등록할 수 없다.
- 소개 문구에 다른 회사의 디자인 시스템 이름을 쓰지 않는다.

## 6. 각 프로젝트의 CLAUDE.md에 넣을 내용

```
## 디자인 시스템
- 정본: https://claude.ai/code/artifact/f4afd32d-94cd-42bb-b61f-39de2e99af21
- 시작할 때 정본의 project/README.md를 읽고, 1절의 파일을 design-system/ 폴더에 그대로 복사한 뒤 build-tokens.mjs를 실행한다.
- design-system/ 폴더는 복사본이다. 직접 수정하지 않는다.
- "디자인 시스템 동기화" 요청을 받으면 1절의 파일을 다시 덮어쓴다. 이름이 바뀐 클래스나 변수를 쓰는 코드를 찾아 함께 고친다.
- UI는 wb- 클래스와 --wb- 변수로 만든다. 색, 글자 크기, 모서리 값을 직접 적지 않는다.
- 화면은 데스크탑, 태블릿, 모바일을 함께 만든다. 모바일 화면만 만들고 끝내지 않는다.
- 필요한 규격이 없으면 새로 만들지 말고 정본에 추가할 것을 제안한다.
- 마지막 동기화: (날짜)
```
