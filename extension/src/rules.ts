// The one blocking rule: during the focus time, a page of a blocked site opens the block page
// instead, with the original address after the « # ». Sites let through this session are left out.
// Chrome only redirects for an extension that has access to the site; without it (access refused
// or limited in Chrome), the rule simply blocks: Chrome's own error page instead of ours.
import type { FocusStatusBody } from '../../supabase/functions/_shared/focusStatus.ts';

type Rule = chrome.declarativeNetRequest.Rule;

export const RULE_ID = 1;

// One bad entry would make Chrome refuse the whole rule, and so block nothing.
const DOMAIN = /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/;

export function blockingRules(
  status: FocusStatusBody | null,
  allowed: string[],
  now: Date,
  /** The block page, or null when the extension has no access to the sites. */
  blockedPage: string | null,
): Rule[] {
  if (!status || status.phase !== 'focus' || !status.phaseEndsAt) return [];
  if (Date.parse(status.phaseEndsAt) <= now.getTime()) return [];
  const domains = status.blockedSites.filter((d) => DOMAIN.test(d) && !allowed.includes(d));
  if (!domains.length) return [];
  return [
    {
      id: RULE_ID,
      priority: 1,
      action: blockedPage
        ? {
            type: 'redirect' as chrome.declarativeNetRequest.RuleActionType,
            redirect: { regexSubstitution: `${blockedPage}#\\0` },
          }
        : { type: 'block' as chrome.declarativeNetRequest.RuleActionType },
      condition: {
        regexFilter: '^.*$',
        // A domain here also covers its subdomains (www., m., …).
        requestDomains: domains,
        resourceTypes: ['main_frame' as chrome.declarativeNetRequest.ResourceType],
      },
    },
  ];
}

/** The blocked site a host belongs to: « m.youtube.com » → « youtube.com ». */
export function matchingSite(host: string, sites: string[]): string | null {
  const h = host.toLowerCase();
  return sites.find((d) => h === d || h.endsWith(`.${d}`)) ?? null;
}
