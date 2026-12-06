// Asks Focus every 30 seconds (and right at the end of each phase) whether a session is on, and
// keeps the blocking rule in step. Sites let through on the block page stay open for the session.
import { allowedFor, fetchStatus, nextStatus } from './poll.ts';
import { blockingRules } from './rules.ts';
import { load, type Message } from './storage.ts';

const BLOCKED_PAGE = chrome.runtime.getURL('blocked.html');

async function apply(): Promise<void> {
  const { status, allowed } = await load();
  const now = new Date();
  const access = await chrome.permissions.contains({ origins: ['<all_urls>'] });
  const rules = blockingRules(
    status,
    allowedFor(status?.sessionId ?? null, allowed),
    now,
    access ? BLOCKED_PAGE : null,
  );
  const removeRuleIds = (await chrome.declarativeNetRequest.getDynamicRules()).map((r) => r.id);
  try {
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules: rules });
  } catch {
    // A rule Chrome refuses must not keep an old one blocking: clear it at least.
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds });
  }
  const end = status?.phaseEndsAt ? Date.parse(status.phaseEndsAt) : NaN;
  if (end > now.getTime()) await chrome.alarms.create('edge', { when: end + 1000 });
  else await chrome.alarms.clear('edge');
}

async function poll(): Promise<void> {
  // First drop what has ended (after sleep or a restart), without waiting for the network.
  await apply();
  const { link, status } = await load();
  if (!link) {
    await chrome.storage.local.set({ status: null });
  } else {
    const result = await fetchStatus(link);
    if (!result.ok && result.unauthorized) {
      // Unlinked from the app (or the code was replaced): forget everything.
      await chrome.storage.local.remove(['link', 'status', 'allowed']);
    } else {
      await chrome.storage.local.set({ status: nextStatus(status, result, new Date()) });
    }
  }
  await apply();
}

async function allow(domain: string): Promise<void> {
  const { status, allowed } = await load();
  if (!status?.sessionId) return;
  const domains = allowedFor(status.sessionId, allowed);
  if (!domains.includes(domain)) {
    await chrome.storage.local.set({
      allowed: { sessionId: status.sessionId, domains: [...domains, domain] },
    });
  }
  await apply();
}

function start(): void {
  void chrome.alarms.create('poll', { periodInMinutes: 0.5 });
  void poll();
}

chrome.runtime.onInstalled.addListener(start);
chrome.runtime.onStartup.addListener(start);
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'poll' || alarm.name === 'edge') void poll();
});
chrome.runtime.onMessage.addListener((message: Message, _sender, reply) => {
  const done = message.type === 'allow' ? allow(message.domain) : poll();
  done.then(
    () => reply(true),
    () => reply(false),
  );
  return true; // the reply comes later
});
