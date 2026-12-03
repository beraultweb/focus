// Generates src/ui/encre/tokens.css from design/encre/tokens.json.
// Run: npm run tokens
import { readFileSync, writeFileSync } from 'node:fs';

type Themed = string | { light: string; dark: string };
interface Token {
  name: string;
  value: Themed;
}
interface Tokens {
  color: { tokens: Token[] };
  type: { families: Record<string, string> };
  spacing: { tokens: Token[] };
  radius: { tokens: Token[] };
  shadow: { tokens: Token[] };
}

export function buildTokensCss(input: unknown): string {
  const t = input as Tokens;
  const light: string[] = [];
  const dark: string[] = [];
  const add = (tok: Token) => {
    if (typeof tok.value === 'string') {
      light.push(`  --${tok.name}: ${tok.value};`);
    } else {
      light.push(`  --${tok.name}: ${tok.value.light};`);
      dark.push(`  --${tok.name}: ${tok.value.dark};`);
    }
  };
  t.color.tokens.forEach(add);
  t.shadow.tokens.forEach(add);
  t.spacing.tokens.forEach(add);
  t.radius.tokens.forEach(add);
  for (const [name, stack] of Object.entries(t.type.families)) {
    light.push(`  --font-${name}: ${stack};`);
  }
  return [
    '/* Generated from design/encre/tokens.json by scripts/build-tokens.ts. Do not edit. */',
    `:root {\n  color-scheme: light;\n${light.join('\n')}\n}`,
    `[data-theme="dark"] {\n  color-scheme: dark;\n${dark.join('\n')}\n}`,
    '',
  ].join('\n\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const src = JSON.parse(readFileSync('design/encre/tokens.json', 'utf8'));
  writeFileSync('src/ui/encre/tokens.css', buildTokensCss(src));
  console.log('Wrote src/ui/encre/tokens.css');
}
