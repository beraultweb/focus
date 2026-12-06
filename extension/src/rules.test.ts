import type { FocusStatusBody } from '../../supabase/functions/_shared/focusStatus.ts';
import { blockingRules, matchingSite } from './rules.ts';

const NOW = new Date('2026-12-07T10:10:00Z');
const PAGE = 'chrome-extension://abc/blocked.html';
const status = (over: Partial<FocusStatusBody> = {}): FocusStatusBody => ({
  phase: 'focus',
  phaseEndsAt: '2026-12-07T10:25:00Z',
  sessionId: 'f1',
  taskTitle: 'Dossier',
  blockedSites: ['youtube.com', 'reddit.com'],
  ...over,
});

test('no rule outside a focus phase', () => {
  for (const phase of ['none', 'paused', 'break', 'over'] as const) {
    expect(blockingRules(status({ phase }), [], NOW, PAGE)).toEqual([]);
  }
  expect(blockingRules(null, [], NOW, PAGE)).toEqual([]);
});

test('an expired status gives no rule', () => {
  expect(blockingRules(status({ phaseEndsAt: '2026-12-07T10:10:00Z' }), [], NOW, PAGE)).toEqual([]);
  expect(blockingRules(status({ phaseEndsAt: null }), [], NOW, PAGE)).toEqual([]);
});

test('blocked sites minus the ones allowed this session', () => {
  const [rule] = blockingRules(status(), ['reddit.com'], NOW, PAGE);
  expect(rule.condition.requestDomains).toEqual(['youtube.com']);
});

test('nothing to block gives no rule', () => {
  expect(blockingRules(status({ blockedSites: [] }), [], NOW, PAGE)).toEqual([]);
  expect(blockingRules(status(), ['youtube.com', 'reddit.com'], NOW, PAGE)).toEqual([]);
});

test('the rule redirects main frames to the block page', () => {
  const [rule] = blockingRules(status(), [], NOW, PAGE);
  expect(rule).toMatchObject({
    id: 1,
    action: { type: 'redirect', redirect: { regexSubstitution: `${PAGE}#\\0` } },
    condition: { regexFilter: '^.*$', resourceTypes: ['main_frame'] },
  });
});

test('a subdomain is allowed through its blocked site', () => {
  const sites = ['youtube.com', 'x.com'];
  expect(matchingSite('www.youtube.com', sites)).toBe('youtube.com');
  expect(matchingSite('m.youtube.com', sites)).toBe('youtube.com');
  expect(matchingSite('x.com', sites)).toBe('x.com');
  expect(matchingSite('notyoutube.com', sites)).toBeNull();
});

test('without access to the sites, Chrome only lets a rule block, so the rule blocks', () => {
  const [rule] = blockingRules(status(), [], NOW, null);
  expect(rule.action).toEqual({ type: 'block' });
  expect(rule.condition.requestDomains).toEqual(['youtube.com', 'reddit.com']);
});

test('a malformed site is left out instead of breaking every rule', () => {
  const [rule] = blockingRules(
    status({ blockedSites: ['youtube.com.', 'bad site', '-x.com', 'a..com', 'reddit.com'] }),
    [],
    NOW,
    PAGE,
  );
  expect(rule.condition.requestDomains).toEqual(['reddit.com']);
});
