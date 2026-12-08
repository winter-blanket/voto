// design.md(원본/SSOT)의 frontmatter 토큰을 파싱해
//   ① globals.css 의 스퀘어클 clip-path 변수 (Safari 는 corner-shape 미지원이라 직접 깎는다)
//   ② app/globals.css 의 @theme 블록(코드 구현) — 마커 사이를 덮어씀
//   ③ lib/design-tokens.generated.ts (/design-system 페이지가 읽는 토큰 데이터)
// 를 생성한다. 값은 오직 design.md 한 곳에서만 온다.
//
// 원본은 공용 제품 개발 키트에서 복제한 docs/design-system/design.md 이다.
// 실행: npm run sync:design   (design.md 를 고칠 때마다 돌린다)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { parse as parseYaml } from "yaml";

const here = dirname(fileURLToPath(import.meta.url));
const DESIGN_MD = resolve(here, "../docs/design-system/design.md");
const GLOBALS_CSS = resolve(here, "../app/globals.css");
const GENERATED_TS = resolve(here, "../lib/design-tokens.generated.ts");

const START = "/* @design-tokens:start — design.md 에서 자동 생성. 직접 수정 금지 (npm run sync:design) */";
const END = "/* @design-tokens:end */";

// ── design.md frontmatter 파싱 ────────────────────────────
const md = readFileSync(DESIGN_MD, "utf8");
const fm = md.match(/^---\n([\s\S]*?)\n---/);
if (!fm) throw new Error(`frontmatter 를 찾지 못했습니다: ${DESIGN_MD}`);
const t = parseYaml(fm[1]);

const { colors, typography, spacing, rounded, cornerShape } = t;

// 굵기 변형 파생 — weightVariantsFor 의 각 본문 토큰에 fontWeights(regular/medium/bold)를
// 곱해 {token}-{weight} 토큰을 만든다. 크기·행간·서체는 원본 토큰을 그대로 상속한다.
// 예) body-lg + {bold:700} → body-lg-bold (text-body-lg-bold 유틸)
const fontWeights = t.fontWeights ?? {};
const weightVariantsFor = t.weightVariantsFor ?? [];
const typographyAll = { ...typography };
for (const base of weightVariantsFor) {
  const spec = typography[base];
  if (!spec) throw new Error(`weightVariantsFor 의 '${base}' 가 typography 에 없습니다.`);
  for (const [wname, wval] of Object.entries(fontWeights)) {
    typographyAll[`${base}-${wname}`] = {
      fontFamily: spec.fontFamily,
      fontSize: spec.fontSize,
      fontWeight: wval,
      lineHeight: spec.lineHeight,
    };
  }
}

// ── ① 스퀘어클 clip-path 생성 ────────────────────────────
// CSS corner-shape 는 Safari·Firefox 미지원이라(2026-08 기준 iOS Safari 전 버전) 모바일에선
// 스퀘어클이 전혀 보이지 않는다. 그래서 카드처럼 모양이 중요한 면은 clip-path: polygon() 으로 직접 깎는다.
//   - 좌표를 px 로 찍으므로 요소 크기가 달라져도 코너 모양이 안 찌그러진다(SVG border-image 방식의 문제).
//   - WebKit 은 border-image·mask-border 의 SVG 슬라이스를 제대로 못 그린다(이미지를 통째로 눌러 그림). 그래서 안 쓴다.
//   - clip-path 는 테두리·그림자까지 잘라내므로, 1px 테두리는 겉면(label-500) 위에 1px 안쪽 면(surface)을
//     겹치는 방식으로 만든다 → globals.css 의 .squircle / .squircle-inner.
const SQ_R = Number.parseInt(rounded.xl, 10); // 코너 크기 = rounded.xl (카드 반지름)
const SQ_SEGMENTS = 16; // 코너당 선분 수 (16px 코너라 곡선과 구분되지 않는다)
// cornerShape: superellipse(s) 의 곡선 |u|^k + |v|^k = 1, k = 2^s. superellipse(2) → k = 4.
const sMatch = String(cornerShape ?? "").match(/superellipse\(([\d.]+)\)/);
const SQ_K = sMatch ? 2 ** Number(sMatch[1]) : 4;

/** 코너 곡선을 (코너 꼭짓점에서 안쪽으로 들어온 거리) 쌍으로 만든다. */
const sqCurve = () =>
  Array.from({ length: SQ_SEGMENTS + 1 }, (_, i) => {
    const th = (Math.PI / 2) * (i / SQ_SEGMENTS);
    return [
      SQ_R * (1 - Math.cos(th) ** (2 / SQ_K)),
      SQ_R * (1 - Math.sin(th) ** (2 / SQ_K)),
    ];
  });

/** 코너 반지름 r 짜리 스퀘어클 polygon(). r 이 작을수록 각진다. */
function squircleClip(r) {
  const near = (d) => `${((d * r) / SQ_R).toFixed(2)}px`;
  const far = (d) => `calc(100% - ${((d * r) / SQ_R).toFixed(2)}px)`;
  const curve = sqCurve();

  // 좌상 → 우상 → 우하 → 좌하 순서로 한 바퀴 돈다. 각 코너는 앞 코너가 끝난 변에서 이어져야
  // 도형이 어긋나지 않는다(순서가 틀리면 모서리끼리 대각선으로 이어져 카드가 기울어 보인다).
  const pts = [
    ...curve.map(([a, b]) => [near(a), near(b)]), // 좌상: (0,R) → (R,0)
    ...curve.map(([a, b]) => [far(b), near(a)]), // 우상: (100%-R,0) → (100%,R)
    ...curve.map(([a, b]) => [far(a), far(b)]), // 우하: (100%,100%-R) → (100%-R,100%)
    ...curve.map(([a, b]) => [near(b), far(a)]), // 좌하: (R,100%) → (0,100%-R)
  ];
  return `polygon(${pts.map(([x, y]) => `${x} ${y}`).join(", ")})`;
}

// 겉면(테두리 색)과 안쪽 면(surface). 안쪽 면은 테두리만큼 작으니 코너도 그만큼 작게 깎는다.
// 2px 짜리는 '진행중' 카드처럼 테두리를 두껍게 두르는 면이 쓴다.
const squircleVars = `:root {
  --squircle-clip: ${squircleClip(SQ_R)};
  --squircle-clip-inner: ${squircleClip(SQ_R - 1)};
  --squircle-clip-inner-2: ${squircleClip(SQ_R - 2)};
}`;

// ── ② @theme 블록 생성 ───────────────────────────────────
// @theme static — 이 페이지는 var(--token) 을 동적으로 참조하므로
// 사용 여부와 무관하게 모든 토큰을 :root 로 항상 내보내야 한다.
const lines = ["@theme static {"];

lines.push("  /* 색 */");
for (const [k, v] of Object.entries(colors)) lines.push(`  --color-${k}: ${v};`);

lines.push("\n  /* 타이포 (Pretendard, 굵기 변형 포함) */");
for (const [k, spec] of Object.entries(typographyAll)) {
  lines.push(`  --text-${k}: ${spec.fontSize};`);
  lines.push(`  --text-${k}--line-height: ${spec.lineHeight};`);
  lines.push(`  --text-${k}--font-weight: ${spec.fontWeight};`);
  if (spec.letterSpacing != null) lines.push(`  --text-${k}--letter-spacing: ${spec.letterSpacing};`);
}

lines.push("\n  /* 간격 (8px 그리드) */");
for (const [k, v] of Object.entries(spacing)) lines.push(`  --spacing-${k}: ${v};`);

lines.push("\n  /* 모서리 */");
for (const [k, v] of Object.entries(rounded)) {
  if (k === "full") continue; // Tailwind 기본 rounded-full 사용
  lines.push(`  --radius-${k}: ${v};`);
}

if (cornerShape) {
  lines.push("\n  /* 모서리 곡률 — 스퀘어클(초타원). globals.css 가 라운드 요소 전체에 적용 */");
  lines.push(`  --corner-shape: ${cornerShape};`);
}
lines.push("}");
const themeBlock = lines.join("\n");

// 데이터 기반 text-* 유틸은 코드에서 리터럴로 등장하지 않으므로, 모든 타이포 토큰의
// 유틸 클래스를 @source inline 으로 강제 생성한다(특히 /design-system 쇼케이스용).
const sourceLine = `@source inline("${Object.keys(typographyAll)
  .map((k) => `text-${k}`)
  .join(" ")}");`;

const css = readFileSync(GLOBALS_CSS, "utf8");
const re = new RegExp(`${escapeRe(START)}[\\s\\S]*?${escapeRe(END)}`);
const newTheme = `${START}\n${themeBlock}\n${sourceLine}\n${squircleVars}\n${END}`;
if (!re.test(css)) throw new Error(`globals.css 에 @design-tokens 마커가 없습니다.`);
writeFileSync(GLOBALS_CSS, css.replace(re, newTheme));

// ── ③ 페이지용 토큰 데이터 생성 ──────────────────────────
const data = {
  meta: { name: t.name, version: t.version, description: t.description },
  colors,
  typography: typographyAll,
  spacing,
  rounded,
  cornerShape: cornerShape ?? null,
};
const ts = `// design.md 에서 자동 생성된 파일입니다. 직접 수정하지 마세요. (npm run sync:design)
// 원본: docs/design-system/design.md
export const designTokens = ${JSON.stringify(data, null, 2)} as const;

export type DesignTokens = typeof designTokens;
`;
writeFileSync(GENERATED_TS, ts);

console.log("✓ design.md → globals.css @theme + 스퀘어클 clip-path + lib/design-tokens.generated.ts 동기화 완료");

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
