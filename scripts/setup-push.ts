// Prepares the reminders' secrets without ever showing a private one:
//   npm run setup:push
// - generates the VAPID keys (Web Push) and the cron secret,
// - sends them straight to the Supabase function secrets (through a temporary file),
// - writes the public VAPID key into .env.local and prints it (it is public),
// - copies the cron secret to the clipboard for the Vault, then empties the clipboard.
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes, webcrypto } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';

type JsonWebKey = webcrypto.JsonWebKey;

export interface VapidJwk {
  publicKey: JsonWebKey;
  privateKey: JsonWebKey;
}

/** The same keys as @negrel/webpush's generateVapidKeys + exportVapidKeys (ECDSA P-256, JWK). */
export async function generateVapidJwk(): Promise<VapidJwk> {
  const pair = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ]);
  return {
    publicKey: await webcrypto.subtle.exportKey('jwk', pair.publicKey),
    privateKey: await webcrypto.subtle.exportKey('jwk', pair.privateKey),
  };
}

/** The browser's applicationServerKey: 0x04 || x || y, base64url. */
export function vapidPublicKeyFromJwk(jwk: JsonWebKey): string {
  const x = Buffer.from(jwk.x!, 'base64url');
  const y = Buffer.from(jwk.y!, 'base64url');
  return Buffer.concat([Buffer.from([4]), x, y]).toString('base64url');
}

/** An env file for `supabase secrets set --env-file`; single quotes keep the JSON as is. */
export function secretsEnv(values: Record<string, string>): string {
  return (
    Object.entries(values)
      .map(([name, value]) => `${name}='${value}'`)
      .join('\n') + '\n'
  );
}

/** What can stop the script: the process itself, and the readline asking a question. */
interface Stoppable {
  once(event: 'SIGINT' | 'exit', listener: () => void): unknown;
}

/**
 * A private temporary folder for a secret, removed however the script ends: normally, on an
 * error, or with Ctrl+C (at a question, readline gets the Ctrl+C instead of the process).
 */
export function secretDir(
  proc: Stoppable & { exit(code: number): void } = process,
  question?: Stoppable,
): { path: string; remove: () => void } {
  const path = mkdtempSync(join(tmpdir(), 'focus-'));
  const remove = () => rmSync(path, { recursive: true, force: true });
  const stop = () => {
    remove();
    proc.exit(130);
  };
  proc.once('exit', remove);
  proc.once('SIGINT', stop);
  question?.once('SIGINT', stop);
  return { path, remove };
}

function setEnvLocal(name: string, value: string) {
  const file = '.env.local';
  const lines = existsSync(file) ? readFileSync(file, 'utf8').split('\n') : [];
  const kept = lines.filter((l) => l && !l.startsWith(`${name}=`));
  writeFileSync(file, [...kept, `${name}=${value}`].join('\n') + '\n');
}

const copy = (text: string) => spawnSync('pbcopy', { input: text }).status === 0;

async function main() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const appUrl = (await rl.question('Adresse de ton app (ex. https://focus-xxx.vercel.app) : '))
    .trim()
    .replace(/\/$/, '');
  if (!/^https:\/\/\S+$/.test(appUrl)) {
    console.error("L'adresse doit commencer par https://");
    process.exit(1);
  }

  const keys = await generateVapidJwk();
  const cronSecret = randomBytes(32).toString('base64url');

  const dir = secretDir(process, rl);
  const file = join(dir.path, 'secrets.env');
  try {
    writeFileSync(
      file,
      secretsEnv({ VAPID_KEYS: JSON.stringify(keys), CRON_SECRET: cronSecret, APP_URL: appUrl }),
      { mode: 0o600 },
    );
    execFileSync('npx', ['supabase', 'secrets', 'set', '--env-file', file], { stdio: 'inherit' });
  } finally {
    dir.remove();
  }

  const publicKey = vapidPublicKeyFromJwk(keys.publicKey);
  setEnvLocal('VITE_VAPID_PUBLIC_KEY', publicKey);
  console.log('\nClés envoyées à Supabase. Clé publique (à mettre dans Vercel) :');
  console.log(`VITE_VAPID_PUBLIC_KEY=${publicKey}\n`);

  if (copy(cronSecret)) {
    console.log('Le secret du cron est dans ton presse-papiers (il ne s’affiche pas).');
    console.log('Colle-le maintenant dans le Vault Supabase, sous le nom cron_secret.');
    await rl.question('Appuie sur Entrée quand c’est fait… ');
    copy('');
    console.log('Presse-papiers vidé.');
  } else {
    const keep = secretDir(process, rl);
    const secretFile = join(keep.path, 'cron_secret.txt');
    writeFileSync(secretFile, cronSecret, { mode: 0o600 });
    console.log(`Copie le contenu de ${secretFile} dans le Vault, sous le nom cron_secret.`);
    await rl.question('Appuie sur Entrée quand c’est fait… ');
    keep.remove();
  }
  rl.close();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) void main();
