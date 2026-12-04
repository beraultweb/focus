// @vitest-environment node
import { readFileSync } from 'node:fs';
import { buildTokensCss } from './build-tokens.ts';

const tokens = JSON.parse(readFileSync('design/encre/tokens.json', 'utf8'));

describe('buildTokensCss', () => {
  const css = buildTokensCss(tokens);

  test('light theme is the root default', () => {
    expect(css).toMatch(/:root\s*\{[^}]*--surface-000:\s*#f6f6f4;/);
  });

  test('dark theme applies through data-theme', () => {
    expect(css).toMatch(/\[data-theme="dark"\]\s*\{[^}]*--surface-000:\s*#0f0f0e;/);
  });

  test('non-color token groups are present', () => {
    expect(css).toContain('--space-4: 16px;');
    expect(css).toContain('--radius-lg: 28px;');
    expect(css).toMatch(/--shadow-card: 0 1px 2px/);
    expect(css).toMatch(/--font-display: "Fraunces"/);
    expect(css).toMatch(/--font-sans: "DM Sans"/);
  });

  test('dark shadows override light shadows', () => {
    expect(css).toMatch(
      /\[data-theme="dark"\]\s*\{[^}]*--shadow-card: 0 0 0 1px rgba\(255,255,255,0.06\);/,
    );
  });
});
