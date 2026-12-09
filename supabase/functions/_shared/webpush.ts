// Sends Web Push with VAPID (Deno only: @negrel/webpush relies on SubtleCrypto).
import * as webpush from '@negrel/webpush';
import type { PushSender } from './run.ts';

/**
 * `vapidKeysJson` is the VAPID_KEYS secret ({ publicKey, privateKey } as JWK, made by
 * scripts/setup-push.ts). `subject` is the app URL: the push services' contact, never an e-mail.
 */
export async function createSender(vapidKeysJson: string, subject: string): Promise<PushSender> {
  const vapidKeys = await webpush.importVapidKeys(JSON.parse(vapidKeysJson), {
    extractable: false,
  });
  const server = await webpush.ApplicationServer.new({ contactInformation: subject, vapidKeys });
  return {
    async send(sub, payload) {
      try {
        await server
          .subscribe({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } })
          .pushTextMessage(JSON.stringify(payload), { ttl: 1800, urgency: webpush.Urgency.High });
        return { outcome: 'ok' };
      } catch (e) {
        if (e instanceof webpush.PushMessageError && e.isGone()) return { outcome: 'gone' };
        const status = e instanceof webpush.PushMessageError ? e.response.status : 'network';
        console.error(`push failed (${status})`);
        return { outcome: 'error', status };
      }
    },
  };
}
