// The one blocking rule: during the focus time, a page of a blocked site opens the block page
// instead, with the original address after the « # ». Sites let through this session are left out.
import type { FocusStatusBody } from '../../supabase/functions/_shared/focusStatus.ts';

type Rule = chrome.declarativeNetRequest.Rule;

export const RULE_ID = 1;

export function blockingRules(
  status: FocusStatusBody | null,
  allowed: string[],
  now: Date,
  blockedPage: string,
): Rule[] {
  if (!status || status.phase !== 'focus' || !status.phaseEndsAt) return [];
  if (Date.parse(status.phaseEndsAt) <= now.getTime()) return [];
  const domains = status.blockedSites.filter((d) => !allowed.includes(d));
  if (!domains.length) return [];
  return [
    {
      id: RULE_ID,
      priority: 1,
      action: {
        type: 'redirect' as chrome.declarativeNetRequest.RuleActionType,
        redirect: { regexSubstitution: `${blockedPage}#\\0` },
      },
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
