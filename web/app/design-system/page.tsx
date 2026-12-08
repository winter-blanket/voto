"use client";

import { useEffect, useState } from "react";
import { designTokens } from "@/lib/design-tokens.generated";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import { Card } from "@/components/Card";
import { IconButton } from "@/components/IconButton";
import { Search } from "lucide-react";

const { colors, typography, spacing, rounded, cornerShape } = designTokens;

/*
 * /design-system — 디자인 시스템 점검용 페이지 (Figma 대체).
 *
 * 동기화 구조:
 *   원본(SSOT) = docs/design-system/design.md
 *     → npm run sync:design 이 globals.css @theme(코드) + design-tokens.generated.ts(이 페이지 데이터) 생성
 *   이 페이지는 생성된 데이터(=design.md)를 렌더하고, 렌더된 실제 CSS 값과 대조해
 *   'design.md ↔ 코드' 일치 여부를 실시간으로 보여준다.
 */

// 용도 설명 — design.md 의 표에서 옮긴 사람용 라벨 (값 아님).
const colorUsage: Record<string, string> = {
  primary: "주요 버튼·강조·헤드라인",
  "primary-light": "primary 의 hover/press",
  secondary: "포인트·하이라이트·배지 (텍스트 색 X)",
  "secondary-light": "secondary 의 옅은 톤 (하이라이트 배경 등)",
  background: "기본 배경",
  surface: "카드·입력 그룹 등 올라온 면",
  foreground: "본문 텍스트",
  muted: "보조 텍스트·캡션·placeholder",
  success: "성공 상태",
  danger: "오류 상태",
  "label-000": "중립 회색 스케일 (가장 진함)",
  "label-100": "중립 회색",
  "label-200": "중립 회색",
  "label-300": "중립 회색",
  "label-400": "중립 회색",
  "label-500": "중립 회색 (가장 옅음 · 구분선·테두리)",
};
const typeUsage: Record<string, string> = {
  h1: "화면 제목",
  h2: "섹션 제목",
  h3: "하위 섹션 제목",
  "body-lg": "주 본문·입력값",
  "body-md": "보조 본문·버튼",
  label: "라벨·캡션",
};
// 굵기 변형 토큰인지 (base 와 분리 표시). 생성기가 {base}-regular/medium/bold 로 만든다.
const isWeightVariant = (k: string) => /-(regular|medium|bold)$/.test(k);

type Check = { ok: boolean; expected: string; actual: string };
type TypoSpec = {
  fontFamily: string;
  fontSize: string;
  fontWeight: number;
  lineHeight: number;
  letterSpacing?: string;
};

const readVar = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// 3자리 hex 를 6자리로 펴서 비교 (#fff === #ffffff)
const normColor = (s: string) => {
  const v = s.trim().toLowerCase();
  const m = v.match(/^#([0-9a-f]{3})$/);
  return m ? `#${[...m[1]].map((c) => c + c).join("")}` : v;
};

// design.md 값(expected)과 실제 CSS 값(actual)이 같은지 — 빌드 최소화(#FFFFFF→#fff,
// 0.9375rem→.9375rem)나 표기 차이(700 vs "700")를 흡수해 의미상 동치를 판정한다.
const eq = (expected: string | number, actual: string): boolean => {
  const a = String(expected).trim();
  const b = actual.trim();
  if (a === b) return true;
  if (a.startsWith("#") || b.startsWith("#")) return normColor(a) === normColor(b);
  const na = a.match(/^(-?[\d.]+)([a-z%]*)$/i);
  const nb = b.match(/^(-?[\d.]+)([a-z%]*)$/i);
  if (na && nb) return Number(na[1]) === Number(nb[1]) && na[2].toLowerCase() === nb[2].toLowerCase();
  return a.toLowerCase() === b.toLowerCase();
};

export default function DesignSystemPage() {
  const [checks, setChecks] = useState<Record<string, Check> | null>(null);

  useEffect(() => {
    const r: Record<string, Check> = {};
    for (const [k, v] of Object.entries(colors)) {
      const actual = readVar(`--color-${k}`);
      r[`color.${k}`] = { ok: eq(v, actual), expected: v, actual };
    }
    for (const [k, spec] of Object.entries(typography) as [string, TypoSpec][]) {
      const aSize = readVar(`--text-${k}`);
      const aLh = readVar(`--text-${k}--line-height`);
      const aW = readVar(`--text-${k}--font-weight`);
      const hasLs = spec.letterSpacing != null;
      const aLs = hasLs ? readVar(`--text-${k}--letter-spacing`) : "";
      const ok =
        eq(spec.fontSize, aSize) &&
        eq(spec.lineHeight, aLh) &&
        eq(spec.fontWeight, aW) &&
        (!hasLs || eq(spec.letterSpacing!, aLs));
      r[`type.${k}`] = {
        ok,
        expected: `${spec.fontSize} / ${spec.lineHeight} / ${spec.fontWeight}${hasLs ? ` / ls ${spec.letterSpacing}` : ""}`,
        actual: `${aSize} / ${aLh} / ${aW}${hasLs ? ` / ls ${aLs}` : ""}`,
      };
      // 서체 대조 — 실제 클래스를 붙인 프로브의 계산된 font-family 에 design.md 서체명이 들어있는지.
      const probe = document.createElement("span");
      probe.className = `text-${k}`;
      probe.style.cssText = "position:absolute;visibility:hidden";
      document.body.appendChild(probe);
      const aFam = getComputedStyle(probe).fontFamily;
      probe.remove();
      r[`font.${k}`] = {
        ok: aFam.toLowerCase().includes(spec.fontFamily.toLowerCase()),
        expected: spec.fontFamily,
        actual: aFam,
      };
    }
    for (const [k, v] of Object.entries(spacing)) {
      const actual = readVar(`--spacing-${k}`);
      r[`space.${k}`] = { ok: eq(v, actual), expected: v, actual };
    }
    for (const [k, v] of Object.entries(rounded)) {
      if (k === "full") continue;
      const actual = readVar(`--radius-${k}`);
      r[`radius.${k}`] = { ok: eq(v, actual), expected: v, actual };
    }
    if (cornerShape) {
      const actual = readVar("--corner-shape");
      r["cornerShape"] = { ok: eq(cornerShape, actual), expected: cornerShape, actual };
    }
    // 외부 시스템(브라우저가 적용한 실제 CSS)에서 값을 읽어 오는 동기화라 effect + setState 가 맞다.
    // SSR 에는 getComputedStyle 이 없어 마운트 후 1회만 읽는다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChecks(r);
  }, []);

  const mismatches = checks ? Object.entries(checks).filter(([, c]) => !c.ok) : [];

  return (
    <main className="mx-auto flex max-w-content flex-1 flex-col gap-xl px-md py-xl">
      {/* 헤더 */}
      <header className="flex flex-col gap-sm">
        <p className="text-label text-primary">Design System</p>
        <h1 className="text-h1 text-foreground">디자인 시스템</h1>
        <p className="text-body-md text-muted">
          원본은 <code className="text-foreground">docs/design-system/design.md</code> 예요.
          이 페이지와 코드(globals.css)는 <code className="text-foreground">npm run sync:design</code> 으로 그
          원본에서 함께 생성돼요.
        </p>
        <ConsistencyBanner ready={checks !== null} mismatches={mismatches} />
      </header>

      {/* 색 */}
      <Section title="색" caption={`${Object.keys(colors).length}개 토큰`}>
        <div className="flex flex-col gap-sm">
          {Object.entries(colors).map(([k, v]) => (
            <div key={k} className="flex items-center gap-md">
              <div
                className="size-12 shrink-0 rounded-md border border-label-500"
                style={{ backgroundColor: `var(--color-${k})` }}
              />
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-center gap-sm">
                  <span className="text-body-md text-foreground">{k}</span>
                  <StatusTag check={checks?.[`color.${k}`]} />
                </div>
                <span className="text-label text-muted">
                  {v || "(미정 · TBD)"} · {colorUsage[k]}
                </span>
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* 타이포 (기본) */}
      <Section title="타이포" caption="전부 Pretendard · 제목 h1 800 · h2 800 · h3 700">
        <div className="flex flex-col gap-lg">
          {Object.entries(typography)
            .filter(([k]) => !isWeightVariant(k))
            .map(([k, spec]) => (
              <TypoSample key={k} tokenKey={k} spec={spec} checks={checks} />
            ))}
        </div>
      </Section>

      {/* 굵기 변형 */}
      <Section title="굵기 변형" caption="regular 400 · medium 500 · bold 700">
        <p className="text-body-md text-muted">
          본문 토큰(<code className="text-foreground">body-lg</code>·<code className="text-foreground">body-md</code>·
          <code className="text-foreground">label</code>)에서 파생한 굵기별 클래스예요. 예:{" "}
          <code className="text-foreground">text-body-lg-bold</code>.
        </p>
        <div className="flex flex-col gap-lg">
          {Object.entries(typography)
            .filter(([k]) => isWeightVariant(k))
            .map(([k, spec]) => (
              <TypoSample key={k} tokenKey={k} spec={spec} checks={checks} />
            ))}
        </div>
      </Section>

      {/* 간격 */}
      <Section title="간격" caption="8px 그리드">
        <div className="flex flex-col gap-sm">
          {Object.entries(spacing).map(([k, v]) => (
            <div key={k} className="flex items-center gap-md">
              <span className="w-8 shrink-0 text-label text-muted">{k}</span>
              <div
                className="h-4 rounded-sm bg-primary"
                style={{ width: `var(--spacing-${k})` }}
              />
              <span className="text-label text-muted">{v}</span>
              <StatusTag check={checks?.[`space.${k}`]} />
            </div>
          ))}
        </div>
      </Section>

      {/* 모서리 */}
      <Section title="모서리" caption={cornerShape ? `rounded · ${cornerShape}` : "rounded"}>
        <div className="flex flex-wrap gap-lg">
          {Object.entries(rounded)
            .filter(([k]) => k !== "full")
            .map(([k, v]) => (
              <div key={k} className="flex flex-col items-center gap-xs">
                <div
                  className="size-16 border border-label-500 bg-surface"
                  style={{ borderRadius: `var(--radius-${k})` }}
                />
                <span className="text-label text-muted">
                  {k} · {v}
                </span>
                <StatusTag check={checks?.[`radius.${k}`]} />
              </div>
            ))}
        </div>
        {cornerShape && (
          <div className="flex flex-col gap-xs">
            <div className="flex items-center gap-sm">
              <span className="text-body-md text-foreground">곡률 (corner-shape)</span>
              <StatusTag check={checks?.["cornerShape"]} />
              <span className="text-label text-muted">{cornerShape}</span>
            </div>
            <p className="text-label text-muted">
              위 상자·아래 버튼에 스퀘어클(초타원) 곡률이 이미 적용돼 있어요. 반지름이 클수록 더 뚜렷하게 보여요.
              corner-shape 미지원 브라우저(Safari·Firefox)에선 일반 라운드로 보여요.
            </p>
          </div>
        )}
      </Section>

      {/* 컴포넌트 */}
      <Section title="컴포넌트" caption="design.md 구현체">
        <div className="flex flex-col gap-lg">
          <ComponentRow label="Button · primary (한 화면에 하나)">
            <Button>이번 달 기록 보기</Button>
          </ComponentRow>
          <ComponentRow label="Button · primary · disabled">
            <Button disabled>이번 달 기록 보기</Button>
          </ComponentRow>
          <ComponentRow label="Button · secondary">
            <Button variant="secondary">지난 달로 이동</Button>
          </ComponentRow>
          <ComponentRow label="Button · secondary · disabled">
            <Button variant="secondary" disabled>
              지난 달로 이동
            </Button>
          </ComponentRow>
          <p className="text-label text-muted">
            hover 는 데스크톱 포인터에서만, pressed 는 누르는 순간 살짝 작아져요(scale 0.98). 직접 마우스로
            올려보거나 눌러서 확인해 주세요.
          </p>

          <ComponentRow label="Input">
            <Input placeholder="예: 할 일 이름" />
          </ComponentRow>

          <ComponentRow label="Card">
            <Card>
              <p className="text-body-md text-foreground">
                surface 배경에 24px 여백을 둔 카드예요. 한 단 올라온 면을 표현할 때 써요.
              </p>
            </Card>
          </ComponentRow>

          <ComponentRow label="IconButton · sm / md / lg (상태별 디자인 변화 없음 · hover 커서만 pointer)">
            <div className="flex items-center gap-md">
              {(["sm", "md", "lg"] as const).map((s) => (
                <IconButton
                  key={s}
                  size={s}
                  aria-label={`아이콘 버튼 ${s}`}
                  className="outline outline-1 outline-label-400"
                >
                  <Search size={20} />
                </IconButton>
              ))}
            </div>
            <p className="text-label text-muted">
              (테두리는 탭 영역 크기를 보이려는 표시일 뿐, 실제 컴포넌트엔 없어요)
            </p>
          </ComponentRow>
        </div>
      </Section>
    </main>
  );
}

function ConsistencyBanner({
  ready,
  mismatches,
}: {
  ready: boolean;
  mismatches: [string, Check][];
}) {
  if (!ready) {
    return (
      <div className="rounded-md bg-surface p-md text-body-md text-muted">
        브라우저에서 design.md ↔ 코드 일치 여부를 확인하는 중이에요…
      </div>
    );
  }
  if (mismatches.length === 0) {
    return (
      <div className="rounded-md border border-success p-md text-body-md text-success">
        design.md ↔ 코드 완전 일치 — 모든 토큰이 원본과 같아요.
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-xs rounded-md border border-danger p-md text-body-md text-danger">
      <span>불일치 {mismatches.length}건 — design.md 와 코드가 달라요. `npm run sync:design` 을 실행하세요.</span>
      <ul className="text-label">
        {mismatches.map(([id, c]) => (
          <li key={id}>
            {id}: 원본 {c.expected || "(없음)"} ≠ 코드 {c.actual || "(없음)"}
          </li>
        ))}
      </ul>
    </div>
  );
}

function TypoSample({
  tokenKey,
  spec,
  checks,
}: {
  tokenKey: string;
  spec: TypoSpec;
  checks: Record<string, Check> | null;
}) {
  return (
    <div className="flex flex-col gap-xs">
      <div className="flex flex-wrap items-center gap-sm">
        <span className="text-label text-muted">{tokenKey}</span>
        <StatusTag check={checks?.[`type.${tokenKey}`]} />
        <span className="text-label text-muted">{spec.fontFamily}</span>
        <StatusTag check={checks?.[`font.${tokenKey}`]} />
        <span className="text-label text-muted">
          {spec.fontSize} · {spec.fontWeight} · lh {spec.lineHeight}
          {spec.letterSpacing ? ` · 자간 ${spec.letterSpacing}` : ""}
          {typeUsage[tokenKey] ? ` · ${typeUsage[tokenKey]}` : ""}
        </span>
      </div>
      <p className={`text-${tokenKey} text-foreground`}>
        다람쥐 헌 쳇바퀴에 타고파 · The quick brown fox
      </p>
    </div>
  );
}

function StatusTag({ check }: { check?: Check }) {
  if (!check) return null;
  return check.ok ? (
    <span className="rounded-full bg-surface px-sm text-label text-success">일치</span>
  ) : (
    <span className="rounded-full px-sm text-label text-danger">불일치</span>
  );
}

function Section({
  title,
  caption,
  children,
}: {
  title: string;
  caption?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-md">
      <div className="flex items-baseline gap-sm border-b border-label-500 pb-sm">
        <h2 className="text-h2 text-foreground">{title}</h2>
        {caption && <span className="text-label text-muted">{caption}</span>}
      </div>
      {children}
    </section>
  );
}

function ComponentRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-sm">
      <span className="text-label text-muted">{label}</span>
      {children}
    </div>
  );
}
