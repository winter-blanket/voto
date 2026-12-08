---
version: alpha
name: Voto
description: 로컬 마크다운으로 관리하는 할 일·기록 시스템 Voto 의 웹 뷰
colors:
  primary: "#F54871"
  primary-light: "#F87795"
  primary-dark: "#D32B54"
  secondary: "#FFC94A"
  secondary-light: "#FFF0C7"
  background: "#F7F7F9"
  surface: "#FFFFFF"
  disabled: "#F2F3F5"
  foreground: "#262626"
  muted: "#6B7280"
  success: "#16A34A"
  danger: "#DC2626"
  label-000: "#000000"
  label-100: "#171719"
  label-200: "#46474B"
  label-300: "#818184"
  label-400: "#C0C1C2"
  label-500: "#D7D7D8"
  label-600: "#E4E4E4"
typography:
  title-1:
    fontFamily: Pretendard
    fontSize: 3rem
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.03em"
  title-2:
    fontFamily: Pretendard
    fontSize: 2.5rem
    fontWeight: 800
    lineHeight: 1.25
    letterSpacing: "-0.03em"
  title-3:
    fontFamily: Pretendard
    fontSize: 2rem
    fontWeight: 800
    lineHeight: 1.3
    letterSpacing: "-0.03em"
  h1:
    fontFamily: Pretendard
    fontSize: 1.75rem
    fontWeight: 800
    lineHeight: 1.35
    letterSpacing: "-0.03em"
  h2:
    fontFamily: Pretendard
    fontSize: 1.375rem
    fontWeight: 800
    lineHeight: 1.4
    letterSpacing: "-0.03em"
  h3:
    fontFamily: Pretendard
    fontSize: 1.1875rem
    fontWeight: 700
    lineHeight: 1.45
    letterSpacing: "-0.03em"
  body-lg:
    fontFamily: Pretendard
    fontSize: 1.0625rem
    fontWeight: 400
    lineHeight: 1.65
  body-md:
    fontFamily: Pretendard
    fontSize: 0.9375rem
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: Pretendard
    fontSize: 0.8125rem
    fontWeight: 500
    lineHeight: 1.4
# 굵기 변형 — 아래 본문 토큰에 대해 {토큰}-regular/medium/bold 파생 (크기·행간은 원본 그대로).
#   예) body-lg → body-lg-light(300) / body-lg-regular(400) / body-lg-medium(500) / body-lg-bold(700)
# 제목(title-1~3·h1·h2·h3)은 자체 굵기(title 800 · h1 800 · h2 800 · h3 700)를 가지므로 변형을 두지 않는다.
fontWeights:
  light: 300
  regular: 400
  medium: 500
  bold: 700
weightVariantsFor:
  - body-lg
  - body-md
  - label
rounded:
  sm: 6px
  md: 10px
  lg: 16px
  xl: 24px
  full: 9999px
cornerShape: "superellipse(2)"
spacing:
  xs: 4px
  sm: 8px
  # lg(24px)의 절반. 카드처럼 촘촘하게 담아야 하는 면의 안쪽 여백에 쓴다.
  compact: 12px
  md: 16px
  lg: 24px
  xl: 32px
  "2xl": 48px
  "3xl": 64px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    typography: "{typography.body-md-bold}"
    rounded: "{rounded.xl}"
    height: 52px
    padding: "{spacing.md}"
  button-primary-hovered:
    backgroundColor: "{colors.primary-light}"
    textColor: "{colors.surface}"
  button-primary-pressed:
    backgroundColor: "{colors.primary-light}"
    textColor: "{colors.surface}"
  button-primary-disabled:
    backgroundColor: "{colors.disabled}"
    textColor: "{colors.muted}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.primary}"
    typography: "{typography.body-md-bold}"
    rounded: "{rounded.xl}"
    height: 52px
    padding: "{spacing.md}"
  button-secondary-hovered:
    # 흰(surface) 배경이라 hover 는 옅은 회색(label-500). 다른 secondary형 링크의 hover 와 동일한 결.
    backgroundColor: "{colors.label-500}"
    textColor: "{colors.primary}"
  button-secondary-pressed:
    backgroundColor: "{colors.label-500}"
    textColor: "{colors.primary}"
  button-secondary-disabled:
    backgroundColor: "{colors.disabled}"
    textColor: "{colors.muted}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.foreground}"
    typography: "{typography.body-lg}"
    rounded: "{rounded.md}"
    height: 52px
    padding: "{spacing.md}"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.xl}"
    padding: "{spacing.compact}"
---

## Overview

Voto 는 로컬 마크다운(`voto/`)으로 굴러가는 개인 할 일·기록 시스템이다. 이 웹은 그 기록을 읽기 좋게 보여주는 뷰이며, 데스크톱 앱 Voto 와 같은 브랜드를 쓴다.

- 브랜드 색은 앱 로고의 로즈 핑크(`#F54871`), 바탕은 가장 옅은 회색(`#F7F7F9`), 글자는 잉크(`#262626`).
- 내 기록을 내가 보는 개인용 화면이다. 화려함보다 한눈에 읽히는 밀도를 우선한다.

## Colors

- 코드에서 **hex 직접 지정은 금지**한다. 아래 별도 지정 색을 제외한 모든 색은 **Tailwind CSS 팔레트**를 쓴다.
- 이 문서의 토큰이 색상의 SSOT다 — 브랜드 색과, Tailwind로 매핑할 중립·의미색을 한자리에 모은다.
- **토큰 이름은 색의 역할·성질로 짓는다.** '어디에 쓰는지'(위치·용도)는 이름에 넣지 않는다 — 예전 `border` 토큰처럼 하면 테두리에 쓸 때 `border-border`가 되어 접두사와 토큰명이 겹쳐 혼란스럽다. 그래서 `border`를 없애고, 중립 회색은 역할 기반 `label-*` 스케일로 쓴다(테두리·구분선은 `label-500`).

| 토큰 | 값 | 용도 |
| --- | --- | --- |
| `primary` | `#F54871` | 주요 버튼·강조·헤드라인. Voto 로고의 로즈 핑크 |
| `primary-light` | `#F87795` | primary의 hover/press(버튼), 보조 강조 |
| `primary-dark` | `#D32B54` | primary보다 어두운 단계. 선택지 카드 hover 등 |
| `secondary` | `#FFC94A` | 포인트·하이라이트·배지. 채도 높은 쨍한 노랑(흰 배경에서도 또렷). 텍스트 색으로는 쓰지 않는다(명암비 부족) |
| `secondary-light` | `#FFF0C7` | secondary의 옅은 톤. 하이라이트 배경·연한 강조 |
| `background` | `#F7F7F9` | 기본 배경 — 가장 옅은 회색 캔버스. 흰 카드가 떠 보이게 한다 |
| `surface` | `#FFFFFF` | 카드·입력 등 한 단 올라온 흰 면 |
| `foreground` | `#262626` | 본문 텍스트 — Voto 앱의 잉크색 |
| `muted` | `#6B7280` | 보조 텍스트·캡션·placeholder |
| `success` / `danger` | `#16A34A` / `#DC2626` | 성공·오류 상태 |
| `label-000` ~ `label-600` | `#000000` `#171719` `#46474B` `#818184` `#C0C1C2` `#D7D7D8` `#E4E4E4` | 중립 회색 스케일(진함→옅음). 텍스트·구분선·테두리 등. 테두리는 `label-500`, 카드형 UI hover 배경은 `label-600` |

## Typography

- 서체는 **Pretendard** 하나로 통일한다. 제목(`h1`·`h2`)·본문(`body-*`)·라벨 모두 Pretendard를 쓴다. 각 토큰의 `fontFamily`가 이를 정한다.
- **제목은 굵게.** `title-1~3`·`h1`·`h2`는 800(ExtraBold), `h3`는 700(Bold)으로 렌더한다. (Pretendard Variable이 해당 weight를 지원)
- **제목은 자간을 좁힌다.** `title-1~3`·`h1`·`h2`·`h3` 에 `letterSpacing: -0.03em` 을 주어 촘촘하고 단단한 인상을 낸다. (본문은 자간을 건드리지 않는다)
- **제목은 어절 단위로 줄바꿈한다.** `title-1~3`·`h1`·`h2`·`h3` 에 `word-break: keep-all` 을 적용해, 한글이 글자 단위로 끊기지 않고 띄어쓰기에서만 줄바꿈되게 한다("문제가 / 무엇인가요"). `globals.css` 의 `.text-title-1 … .text-h3` 규칙.
- **본문 토큰은 굵기 변형을 파생한다.** `body-lg`·`body-md`·`label` 각각에 `-light`(300)·`-regular`(400)·`-medium`(500)·`-bold`(700)를 붙인 유틸이 생긴다. 예) `text-body-lg-bold`, `text-label-medium`. frontmatter 의 `fontWeights` × `weightVariantsFor` 로 생성기가 만들며, 크기·행간은 원본 토큰 그대로다.
- 구현 메모: 모든 텍스트가 `body` 기본 서체(`--font-sans` = Pretendard)를 상속한다. 제목 전용 서체 바인딩은 없다.

| 토큰 | 서체 | 크기 / 굵기 | 용도 |
| --- | --- | --- | --- |
| `title-1` | Pretendard | 48px / 800 | 최상위 디스플레이 제목(랜딩 hero 등) |
| `title-2` | Pretendard | 40px / 800 | 디스플레이 제목 |
| `title-3` | Pretendard | 32px / 800 | 디스플레이 제목(소) |
| `h1` | Pretendard | 28px / 800 | 화면 제목 |
| `h2` | Pretendard | 22px / 800 | 섹션 제목 |
| `h3` | Pretendard | 19px / 700 | 하위 섹션 제목 |
| `body-lg` | Pretendard | 17px / 400 | 주 본문·입력값 |
| `body-md` | Pretendard | 15px / 400 | 보조 본문·버튼 |
| `label` | Pretendard | 13px / 500 | 라벨·캡션 |

### 아이콘 · 이모지

- 컬러 아이콘·이모지는 토스페이스(Toss Face) 폰트 `TossFaceFontMac.ttf`를 쓴다.
- 기호적/조형적 의미 전달이 더 중요한 경우, Lucid 아이콘을 사용한다.
- `globals.css` 가 `@font-face` 로 `Tossface` 를 등록하고 `--font-tossface` 토큰(→ `font-tossface` 유틸)을 제공한다. 아이콘·이모지 문자에 `font-tossface` 를 붙여 그대로 렌더한다.
- 원본이 12MB라 앱이 쓰는 아이콘만 담아 **서브셋**해서 쓴다. 아이콘 집합의 원본은 `lib/tossface-icons.ts` 이며, `npm run subset:tossface` 로 `TossFace-subset.woff2`(~57KB)를 만든다. **즉 토스페이스는 임의의 모든 이모지가 아니라 이 목록에 등록된 아이콘만 렌더된다** — 새 아이콘을 쓰려면 목록에 추가하고 재서브셋한다.
- 이모지를 이 폰트로 통일해, 플랫폼(iOS·Android·Windows)마다 모양이 달라지는 문제를 없앤다.

## Layout

- 간격은 **8px 그리드**를 따른다: `xs 4 / sm 8 / md 16 / lg 24 / xl 32 / 2xl 48 / 3xl 64`. 여기에 `compact 12`(= `lg`의 절반)를 예외로 둔다 — 카드 안쪽 여백처럼 24px이 헐거운 자리에 쓴다.
- 화면 좌우 기본 여백은 `md`(16px), 섹션 간 간격은 `lg`(24px) 이상을 권장한다.
- 터치 영역(버튼·입력)의 최소 높이는 **52px**로, 손가락으로 누르기 쉽게 한다.

### 너비(컨테이너 폭) — t-shirt `max-w-*` 는 쓰지 않는다

- 간격 스케일이 `xs sm md lg xl 2xl 3xl` 이름을 쓰는데, 이 이름은 Tailwind v4 의 너비 t-shirt 스케일과 겹친다. Tailwind v4 는 `max-w-*`·`w-*`·`min-w-*` 를 `--spacing-*` 로 먼저 해석하므로, `max-w-md` 가 28rem(너비)이 아니라 16px(간격)이 된다. `--container-md` 를 따로 선언해도 `--spacing-*` 가 이긴다(검증됨).
- 증상: 컨테이너·버튼이 몇 px 폭으로 쭈그러들고, 그 안의 한글이 글자마다 줄바꿈돼 세로로 쌓인다.
- 그래서 t-shirt 이름의 `max-w-{xs,sm,md,lg,xl,2xl,3xl}`(및 같은 이름의 `w-`·`min-w-`)은 쓰지 않는다. 대신 겹치지 않는 이름의 전용 컨테이너 폭 토큰을 쓴다. `globals.css` 의 보조 `@theme` 가 정의한다.
  - `--container-mobile`(28rem) → `max-w-mobile` : 화면 전체를 가두는 폰 폭 (Voto 웹은 mobile only)
  - `--container-narrow`(20rem) → `max-w-narrow` : 폼·버튼 등 좁게 가두는 폭
  - `--container-content`(48rem) → `max-w-content` : 상세·읽기 중심 폭
  - `--container-wide`(72rem) → `max-w-wide` : 목록·그리드 폭
- 폭이 더 필요하면 겹치지 않는 이름의 `--container-*` 토큰을 새로 추가해 쓴다(임의 px 직접 지정 대신).

## Elevation & Depth

- 그림자는 최소한으로. 면 구분은 우선 `surface` 배경색과 `label-500`(옅은 회색 구분선)으로 처리한다.
- 떠 있는 요소(바텀시트·모달·고정 CTA)만 부드러운 그림자를 쓴다: `0 4px 16px rgba(30, 16, 78, 0.08)`.
- 과한 그림자·글로우는 쓰지 않는다(신뢰감·차분함 우선).

## Shapes

- 둥근 모서리 스케일: `sm 6 / md 10 / lg 16 / xl 24 / full`.
- 버튼 = `xl`(24px), 카드·바텀시트 = `xl`(24px), 입력 = `md`(10px), 배지·칩 = `full`.
- 날카로운 직각(0px)은 쓰지 않는다 — 친근함을 해친다.
- **모서리 곡률은 스퀘어클(초타원)로 부드럽게 한다.** `cornerShape: superellipse(2)` — 애플 앱 아이콘 같은 부드러운 스퀘어클. 라운드(반지름 > 0)를 쓰는 **모든 요소**에 전역 적용한다.
  - `superellipse(s)` 값 방향: `1` = 일반 원호(round, 기본 border-radius와 동일), `2` = 스퀘어클(현재 값), **값이 커질수록 사각형(square)에 가까워짐**(예: `4.5`면 거의 직각). `0` = 빗면(bevel), 음수 = 오목(scoop). 더 강조하려면 `2` → `2.2` 정도까지만 올린다(그 이상은 각져 보인다).
  - 구현 ①(기본): `globals.css` 가 `*, ::before, ::after { corner-shape: var(--corner-shape) }` 로 전역 적용. 다만 `corner-shape` 는 Chrome 계열만 지원한다 — Safari·Firefox 는 이 선언을 무시하고 일반 라운드로 폴백한다(깨지지는 않지만 스퀘어클은 안 보인다).
  - 구현 ②(모양이 중요한 면): 카드처럼 스퀘어클이 브랜드 인상을 좌우하는 면은 `clip-path: polygon()` 으로 직접 깎아 어느 브라우저에서나 같게 그린다. `npm run sync:design` 이 `cornerShape` 값에서 `--squircle-clip`·`--squircle-clip-inner` 를 생성하고, `.squircle`(겉면=테두리색) + `.squircle-inner`(1px 안쪽 면=surface) 조합이 1px 테두리까지 만든다.
    - polygon 좌표가 px 라 요소 크기가 달라져도 코너가 안 찌그러진다.
    - `clip-path` 는 `border`·`box-shadow` 를 함께 잘라내므로, 이 면에는 CSS 테두리·그림자를 따로 주지 않는다.
    - SVG 를 `border-image`·`mask-border` 로 9-slice 하는 방법은 WebKit 이 이미지를 조각내지 않고 통째로 눌러 그려서 쓸 수 없다(검증됨).

## Components

| 컴포넌트 | 요약 |
| --- | --- |
| `button-primary` | primary 배경 + 흰 글씨, 높이 52px, radius 24px. 화면당 주 행동 1개 |
| `button-secondary` | surface 배경 + primary 글씨. 보조 행동 |
| `input` | 흰 배경 + border, 높이 52px, body-lg. placeholder는 muted |
| `card` | surface 배경, radius 24px(스퀘어클 `clip-path`), 1px `label-500` 테두리, 안쪽 여백 12px(`compact`) |
| `icon-button` | 아이콘 하나만 담는 정사각 탭 버튼. `size` = sm/md/lg(36/40/44px), 아이콘색 label-100. **상태별 디자인 변화 없음**, hover 시 커서만 pointer |

- 한 화면에는 **주 버튼(primary) 하나**만 둔다. 나머지는 secondary로.

### Button 상태

버튼은 상태별 규격을 별도 토큰으로 둔다. 규격에 없는 속성(높이·radius·padding·typography)은 default를 그대로 상속한다.

**Primary**

| 상태 | 토큰 | 배경 | 글씨 | 비고 |
| --- | --- | --- | --- | --- |
| default | `button-primary` | `primary` `#F54871` | white | 기본 |
| hovered | `button-primary-hovered` | `primary-light` `#F87795` | white | 마우스 오버(데스크톱) |
| pressed | `button-primary-pressed` | `primary-light` `#F87795` | white | 누르는 순간 `scale(0.98)` 추가 |
| disabled | `button-primary-disabled` | `disabled` `#F2F3F5` | `muted` `#6B7280` | 비활성. 클릭 불가 |

**Secondary**

| 상태 | 토큰 | 배경 | 글씨 | 비고 |
| --- | --- | --- | --- | --- |
| default | `button-secondary` | `surface` `#FFFFFF` | `primary` | 기본 |
| hovered | `button-secondary-hovered` | `label-500` `#D7D7D8` | `primary` | 마우스 오버(데스크톱) |
| pressed | `button-secondary-pressed` | `label-500` `#D7D7D8` | `primary` | 누르는 순간 `scale(0.98)` 추가 |
| disabled | `button-secondary-disabled` | `disabled` `#F2F3F5` | `muted` `#6B7280` | 비활성. 클릭 불가 |

- **모바일이 기본**이므로 hovered는 데스크톱 포인터에서만 적용한다(터치는 hover 없음).
- disabled 버튼은 배경을 `disabled`(옅은 회색)로, 글씨를 `muted`로. 커서·터치 이벤트를 막는다.
  - 활성 secondary(흰 `surface`)와 비활성이 나란히 있을 때 상태 차이가 보이도록, 비활성은 흰색이 아닌 옅은 회색을 쓴다. 이 회색이 페이지 배경에 묻히지 않게 `background`도 흰색에서 옅은 회색(`#E4E6EA`)으로 낮췄다(흰 카드·활성 버튼의 경계도 함께 또렷해진다).

## Do's and Don'ts

**Do**

- 본문은 크고 여유 있게.

**Don't**

- 한 화면에 주 버튼(primary) 2개 이상 두지 않기.

## 동기화 (이 문서가 SSOT)

이 문서의 **frontmatter가 디자인 토큰의 유일한 원본(SSOT)**이다. 코드와 점검 페이지는 여기서 파생된다.

```
design.md (frontmatter)                    ← 원본. 값은 여기서만 고친다.
   │  npm run sync:design  (web 에서 실행)
   ├─▶ app/globals.css  @theme 블록      코드 구현 (마커 사이 자동 생성)
   └─▶ lib/design-tokens.generated.ts   /design-system 페이지가 읽는 데이터
```

- **토큰 값을 바꿀 때는 이 문서를 고친 뒤 `web/` 에서 `npm run sync:design` 을 돌린다.** `globals.css`의 `@theme`나 생성된 `.ts`를 손으로 고치지 않는다.
- **`/design-system`** 페이지(`app/design-system/`)는 이 문서에서 생성된 값과 실제 적용된 CSS를 실시간 대조해 **일치/불일치를 눈으로 보여준다.** Figma 대신 디자인 시스템을 점검하는 곳이다.
- 색·타이포·간격·모서리만 파생 대상이다. `component`(button/input/card) 스펙은 컴포넌트 코드(`web/components/`)로 구현하고, 점검 페이지에서 실물로 확인한다.