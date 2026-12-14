// @vitest-environment node
import { EventEmitter } from 'node:events';
import { existsSync } from 'node:fs';
import { generateVapidJwk, secretDir, secretsEnv, vapidPublicKeyFromJwk } from './setup-push.ts';

test('the public key is 65 bytes starting with 0x04, in base64url', async () => {
  const { publicKey } = await generateVapidJwk();
  const key = vapidPublicKeyFromJwk(publicKey);
  expect(key).toMatch(/^[A-Za-z0-9_-]+$/);
  const bytes = Buffer.from(key, 'base64url');
  expect(bytes).toHaveLength(65);
  expect(bytes[0]).toBe(4);
});

test('the private key never ends up in the public key', async () => {
  const keys = await generateVapidJwk();
  expect(keys.privateKey.d).toBeTruthy();
  expect(vapidPublicKeyFromJwk(keys.publicKey)).not.toContain(keys.privateKey.d!);
});

test('secretsEnv writes VAPID_KEYS, CRON_SECRET and APP_URL, the JSON value single-quoted on one line', () => {
  const env = secretsEnv({
    VAPID_KEYS: JSON.stringify({ publicKey: { x: '1' }, privateKey: { d: '2' } }),
    CRON_SECRET: 'abc',
    APP_URL: 'https://focus.example',
  });
  expect(env.trim().split('\n')).toEqual([
    `VAPID_KEYS='{"publicKey":{"x":"1"},"privateKey":{"d":"2"}}'`,
    "CRON_SECRET='abc'",
    "APP_URL='https://focus.example'",
  ]);
});

describe('the temporary folder holding a secret', () => {
  const fakeProcess = () => Object.assign(new EventEmitter(), { exit: vi.fn() });

  test('is gone when the script is stopped with Ctrl+C, at a question or not', () => {
    for (const where of ['process', 'question'] as const) {
      const proc = fakeProcess();
      const question = new EventEmitter();
      const dir = secretDir(proc, question);
      expect(existsSync(dir.path)).toBe(true);
      (where === 'process' ? proc : question).emit('SIGINT');
      expect(existsSync(dir.path)).toBe(false);
      expect(proc.exit).toHaveBeenCalledWith(130);
    }
  });

  test('is gone when the script ends, however it ends', () => {
    const proc = fakeProcess();
    const dir = secretDir(proc, new EventEmitter());
    proc.emit('exit');
    expect(existsSync(dir.path)).toBe(false);
    dir.remove(); // twice is fine
  });
});
