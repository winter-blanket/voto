// design.md 에서 자동 생성된 파일입니다. 직접 수정하지 마세요. (npm run sync:design)
// 원본: docs/design-system/design.md
export const designTokens = {
  "meta": {
    "name": "Voto",
    "version": "alpha",
    "description": "로컬 마크다운으로 관리하는 할 일·기록 시스템 Voto 의 웹 뷰"
  },
  "colors": {
    "primary": "#F54871",
    "primary-light": "#F87795",
    "primary-dark": "#D32B54",
    "secondary": "#FFC94A",
    "secondary-light": "#FFF0C7",
    "background": "#F7F7F9",
    "surface": "#FFFFFF",
    "disabled": "#F2F3F5",
    "foreground": "#262626",
    "muted": "#6B7280",
    "success": "#16A34A",
    "danger": "#DC2626",
    "label-000": "#000000",
    "label-100": "#171719",
    "label-200": "#46474B",
    "label-300": "#818184",
    "label-400": "#C0C1C2",
    "label-500": "#D7D7D8",
    "label-600": "#E4E4E4"
  },
  "typography": {
    "title-1": {
      "fontFamily": "Pretendard",
      "fontSize": "3rem",
      "fontWeight": 800,
      "lineHeight": 1.2,
      "letterSpacing": "-0.03em"
    },
    "title-2": {
      "fontFamily": "Pretendard",
      "fontSize": "2.5rem",
      "fontWeight": 800,
      "lineHeight": 1.25,
      "letterSpacing": "-0.03em"
    },
    "title-3": {
      "fontFamily": "Pretendard",
      "fontSize": "2rem",
      "fontWeight": 800,
      "lineHeight": 1.3,
      "letterSpacing": "-0.03em"
    },
    "h1": {
      "fontFamily": "Pretendard",
      "fontSize": "1.75rem",
      "fontWeight": 800,
      "lineHeight": 1.35,
      "letterSpacing": "-0.03em"
    },
    "h2": {
      "fontFamily": "Pretendard",
      "fontSize": "1.375rem",
      "fontWeight": 800,
      "lineHeight": 1.4,
      "letterSpacing": "-0.03em"
    },
    "h3": {
      "fontFamily": "Pretendard",
      "fontSize": "1.1875rem",
      "fontWeight": 700,
      "lineHeight": 1.45,
      "letterSpacing": "-0.03em"
    },
    "body-lg": {
      "fontFamily": "Pretendard",
      "fontSize": "1.0625rem",
      "fontWeight": 400,
      "lineHeight": 1.65
    },
    "body-md": {
      "fontFamily": "Pretendard",
      "fontSize": "0.9375rem",
      "fontWeight": 400,
      "lineHeight": 1.6
    },
    "label": {
      "fontFamily": "Pretendard",
      "fontSize": "0.8125rem",
      "fontWeight": 500,
      "lineHeight": 1.4
    },
    "body-lg-light": {
      "fontFamily": "Pretendard",
      "fontSize": "1.0625rem",
      "fontWeight": 300,
      "lineHeight": 1.65
    },
    "body-lg-regular": {
      "fontFamily": "Pretendard",
      "fontSize": "1.0625rem",
      "fontWeight": 400,
      "lineHeight": 1.65
    },
    "body-lg-medium": {
      "fontFamily": "Pretendard",
      "fontSize": "1.0625rem",
      "fontWeight": 500,
      "lineHeight": 1.65
    },
    "body-lg-bold": {
      "fontFamily": "Pretendard",
      "fontSize": "1.0625rem",
      "fontWeight": 700,
      "lineHeight": 1.65
    },
    "body-md-light": {
      "fontFamily": "Pretendard",
      "fontSize": "0.9375rem",
      "fontWeight": 300,
      "lineHeight": 1.6
    },
    "body-md-regular": {
      "fontFamily": "Pretendard",
      "fontSize": "0.9375rem",
      "fontWeight": 400,
      "lineHeight": 1.6
    },
    "body-md-medium": {
      "fontFamily": "Pretendard",
      "fontSize": "0.9375rem",
      "fontWeight": 500,
      "lineHeight": 1.6
    },
    "body-md-bold": {
      "fontFamily": "Pretendard",
      "fontSize": "0.9375rem",
      "fontWeight": 700,
      "lineHeight": 1.6
    },
    "label-light": {
      "fontFamily": "Pretendard",
      "fontSize": "0.8125rem",
      "fontWeight": 300,
      "lineHeight": 1.4
    },
    "label-regular": {
      "fontFamily": "Pretendard",
      "fontSize": "0.8125rem",
      "fontWeight": 400,
      "lineHeight": 1.4
    },
    "label-medium": {
      "fontFamily": "Pretendard",
      "fontSize": "0.8125rem",
      "fontWeight": 500,
      "lineHeight": 1.4
    },
    "label-bold": {
      "fontFamily": "Pretendard",
      "fontSize": "0.8125rem",
      "fontWeight": 700,
      "lineHeight": 1.4
    }
  },
  "spacing": {
    "xs": "4px",
    "sm": "8px",
    "compact": "12px",
    "md": "16px",
    "lg": "24px",
    "xl": "32px",
    "2xl": "48px",
    "3xl": "64px"
  },
  "rounded": {
    "sm": "6px",
    "md": "10px",
    "lg": "16px",
    "xl": "24px",
    "full": "9999px"
  },
  "cornerShape": "superellipse(2)"
} as const;

export type DesignTokens = typeof designTokens;
