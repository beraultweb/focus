// The server functions' setup, checked from the files: what a redeploy would use.
import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';

const FUNCTIONS = 'supabase/functions';

test('every server function pins the exact version of each dependency', () => {
  const dirs = readdirSync(FUNCTIONS).filter((d) => !d.startsWith('_'));
  expect(dirs.length).toBeGreaterThan(0);
  for (const dir of dirs) {
    const { imports } = JSON.parse(readFileSync(`${FUNCTIONS}/${dir}/deno.json`, 'utf8')) as {
      imports: Record<string, string>;
    };
    for (const [name, spec] of Object.entries(imports)) {
      expect(spec, `${dir}: ${name}`).toMatch(/@\d+\.\d+\.\d+$/);
    }
  }
});

test('the functions called without a user sign-in skip the JWT check, whatever the deploy command', () => {
  const { config } = ts.parseConfigFileTextToJson(
    'config.jsonc',
    readFileSync('supabase/config.jsonc', 'utf8'),
  ) as { config: { functions?: Record<string, { verify_jwt?: boolean }> } };
  // The cron calls send-reminders with its secret, the Chrome extension calls focus-status with
  // its token: neither has a Supabase session. push-test is called by the signed-in app.
  expect(config.functions?.['send-reminders']?.verify_jwt).toBe(false);
  expect(config.functions?.['focus-status']?.verify_jwt).toBe(false);
  expect(config.functions?.['push-test']?.verify_jwt ?? true).toBe(true);
});
