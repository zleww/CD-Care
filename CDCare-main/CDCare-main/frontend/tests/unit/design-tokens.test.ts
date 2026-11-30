import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// WCAG 2.x contrast checks for the token pairs the UI kit uses.
const css = readFileSync(
  new URL('../../src/app/tokens.css', import.meta.url),
  'utf8',
);

function block(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`missing ${selector}`);
  const open = css.indexOf('{', start);
  const body = css.slice(open + 1, css.indexOf('}', open));
  const vars: Record<string, string> = {};
  for (const m of body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)) {
    vars[m[1]] = m[2];
  }
  return vars;
}

function luminance(hex: string): number {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = ch.map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// [foreground, background, minimum ratio]
const PAIRS: Array<[string, string, number]> = [
  ['ink', 'canvas', 4.5],
  ['ink', 'surface', 4.5],
  ['ink-muted', 'canvas', 4.5],
  ['ink-muted', 'surface', 4.5],
  ['ink-muted', 'neutral-soft', 4.5],
  ['accent', 'surface', 4.5],
  ['accent', 'canvas', 4.5],
  ['accent', 'info-soft', 4.5],
  ['on-accent', 'accent', 4.5],
  ['on-accent', 'accent-hover', 4.5],
  ['on-accent', 'bad', 4.5],
  ['ok', 'ok-soft', 4.5],
  ['warn', 'warn-soft', 4.5],
  ['bad', 'bad-soft', 4.5],
  ['bad', 'surface', 4.5],
  ['info', 'info-soft', 4.5],
  // Non-text: input borders and focus rings need 3:1.
  ['line-strong', 'surface', 3],
  ['accent', 'surface', 3],
];

const THEMES = {
  light: block(':root {'),
  dark: block(':root[data-theme="dark"]'),
};

describe('design tokens', () => {
  it('defines the same tokens in both themes', () => {
    expect(Object.keys(THEMES.dark).sort()).toEqual(
      Object.keys(THEMES.light).sort(),
    );
  });

  it('keeps the OS dark block in sync with data-theme="dark"', () => {
    expect(block(':root:not([data-theme="light"])')).toEqual(THEMES.dark);
  });

  for (const [name, vars] of Object.entries(THEMES)) {
    for (const [fg, bg, min] of PAIRS) {
      it(`${name}: ${fg} on ${bg} >= ${min}:1`, () => {
        expect(vars[fg], fg).toBeDefined();
        expect(vars[bg], bg).toBeDefined();
        expect(contrast(vars[fg], vars[bg])).toBeGreaterThanOrEqual(min);
      });
    }
  }
});
