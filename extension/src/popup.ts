// Link this computer with the code from Focus → Réglages → Focus, or unlink it.
import { parseLinkCode } from '../../supabase/functions/_shared/focus.ts';
import { load, type Message } from './storage.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const PHASES: Record<string, string> = {
  focus: 'Session en cours : tes sites de distraction sont bloqués.',
  paused: 'Session en pause.',
  break: 'Pause entre deux sessions.',
};

async function render(note = ''): Promise<void> {
  const { link, status } = await load();
  $('linked').hidden = !link;
  $('link-form').hidden = !!link;
  $('note').textContent = note;
  if (link) {
    $('state').textContent =
      (status && PHASES[status.phase]) ?? 'Pas de session en cours. Lance-la depuis Focus.';
  }
}

$<HTMLFormElement>('link-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const parsed = parseLinkCode($<HTMLTextAreaElement>('code').value);
  if (!parsed) {
    await render('Ce code ne ressemble pas à un code Focus. Copie-le à nouveau.');
    return;
  }
  // Every site: to ask Focus about the session, and because Chrome only lets an extension send a
  // page to its block page on sites it has access to.
  const granted = await chrome.permissions.request({ origins: ['<all_urls>'] }).catch(() => false);
  if (!granted) {
    await render(
      "Sans cette autorisation, l'extension ne peut ni savoir quand tu es en session, ni bloquer tes sites.",
    );
    return;
  }
  await chrome.storage.local.set({ link: parsed, status: null, allowed: null });
  await chrome.runtime.sendMessage({ type: 'poll' } satisfies Message);
  const { link } = await load();
  $<HTMLTextAreaElement>('code').value = '';
  await render(
    link
      ? 'Relié. Pendant une session, tes sites de distraction sont bloqués.'
      : "Ce code n'est plus valable. Crée-en un nouveau dans Focus → Réglages → Focus.",
  );
});

$('unlink').addEventListener('click', async () => {
  await chrome.storage.local.remove(['link', 'status', 'allowed']);
  await chrome.runtime.sendMessage({ type: 'poll' } satisfies Message);
  await render('Ordinateur délié. Pense à le retirer aussi dans Focus → Réglages.');
});

void render();
