// The page shown instead of a blocked site. Going back is one click; getting through takes
// 10 seconds of waiting, then the site stays open until the end of the session.
import { matchingSite } from './rules.ts';
import { load, type Message } from './storage.ts';

const WAIT_S = 10;
// The rule puts the blocked address, as it was, after the « # ».
const original = location.hash.slice(1);

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function show(): Promise<void> {
  const { status } = await load();
  const left = status?.phaseEndsAt
    ? Math.max(1, Math.ceil((Date.parse(status.phaseEndsAt) - Date.now()) / 60_000))
    : null;
  const task = status?.taskTitle ? ` : « ${status.taskTitle} »` : '';
  $('message').textContent = `Tu es en session${task}${left ? `, encore ${left} min` : ''}.`;

  let host = '';
  try {
    host = new URL(original).hostname;
  } catch {
    // No address to go back to: only « Retour au travail » is useful.
  }
  $('site').textContent = host.replace(/^www\./, '');
  const site = host ? matchingSite(host, status?.blockedSites ?? []) : null;

  const pass = $<HTMLButtonElement>('pass');
  if (!site) {
    pass.hidden = true;
    return;
  }
  let wait = WAIT_S;
  const label = "J'en ai besoin pour bosser";
  pass.textContent = `${label} (${wait})`;
  const timer = setInterval(() => {
    wait -= 1;
    if (wait > 0) {
      pass.textContent = `${label} (${wait})`;
      return;
    }
    clearInterval(timer);
    pass.textContent = label;
    pass.disabled = false;
  }, 1000);
  pass.addEventListener('click', async () => {
    pass.disabled = true;
    await chrome.runtime.sendMessage({ type: 'allow', domain: site } satisfies Message);
    location.replace(original);
  });
}

$('back').addEventListener('click', () => {
  if (history.length > 1) history.back();
  else window.close();
});

void show();
