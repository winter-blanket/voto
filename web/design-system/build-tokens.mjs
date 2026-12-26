// winterblanket.css에서 토큰 값을 읽어 tokens.json을 만듭니다. 값의 정본은 CSS 하나뿐입니다.
// 사용법: node build-tokens.mjs   (이 파일과 winterblanket.css가 같은 폴더에 있어야 합니다)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(dir, 'winterblanket.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

const read = (block) => Object.fromEntries(
  [...block.matchAll(/--wb-([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]));
const pick = (label, pattern) => {
  const found = css.match(pattern);
  if (!found) throw new Error(`${label} 토큰을 찾지 못했습니다. winterblanket.css의 구조를 확인하세요.`);
  return read(found[1]);
};

const tokens = {
  light: pick('기본', /^:root\s*{([^}]*)}/m),
  dark: pick('어두운 모드', /\[data-theme="dark"\]\s*{([^}]*)}/),
  tablet: { minWidth: '744px', ...pick('태블릿', /@media \(min-width: 744px\)\s*{\s*:root\s*{([^}]*)}/) },
  desktop: { minWidth: '1200px', ...pick('데스크탑', /@media \(min-width: 1200px\)\s*{\s*:root\s*{([^}]*)}/) },
  cornerSmoothing: pick('Corner Smoothing', /@supports \(corner-shape: squircle\)\s*{\s*:root\s*{([^}]*)}/),
};
writeFileSync(join(dir, 'tokens.json'), JSON.stringify(tokens, null, 2) + '\n');
console.log(`tokens.json: ${Object.entries(tokens).map(([k, v]) => `${k} ${Object.keys(v).length}`).join(', ')}`);
