// Checks that the production build is an installable PWA. Run after `npm run build`.
import { existsSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const manifestPath = 'dist/manifest.webmanifest';
assert.ok(existsSync(manifestPath), 'dist/manifest.webmanifest is missing');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
assert.equal(manifest.name, 'Focus');
assert.equal(manifest.lang, 'fr');
assert.equal(manifest.display, 'standalone');
const sizes = (manifest.icons ?? []).map((i: { sizes: string }) => i.sizes);
assert.ok(sizes.includes('192x192') && sizes.includes('512x512'), 'icons 192 and 512 are required');

assert.ok(existsSync('dist/sw.js'), 'dist/sw.js is missing');
const sw = readFileSync('dist/sw.js', 'utf8');
assert.ok(sw.includes('index.html'), 'the service worker must precache index.html');

const html = readFileSync('dist/index.html', 'utf8');
for (const needle of [
  'apple-mobile-web-app-capable',
  'apple-touch-icon',
  'viewport-fit=cover',
  'manifest.webmanifest',
]) {
  assert.ok(html.includes(needle), `index.html must contain ${needle}`);
}
console.log('PWA build OK');
