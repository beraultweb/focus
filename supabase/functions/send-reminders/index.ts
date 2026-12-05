// Called every minute by pg_cron (supabase/migrations/20261206120100_reminders_cron.sql).
// Deployed with --no-verify-jwt: the cron proves itself with the x-cron-secret header instead.
import { createClient } from '@supabase/supabase-js';
import { runReminders, sameSecret } from '../_shared/run.ts';
import { supabaseStore } from '../_shared/store.ts';
import { createSender } from '../_shared/webpush.ts';

Deno.serve(async (req) => {
  if (!sameSecret(req.headers.get('x-cron-secret'), Deno.env.get('CRON_SECRET'))) {
    return new Response('Unauthorized', { status: 401 });
  }
  const db = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    {
      auth: { persistSession: false },
    },
  );
  const sender = await createSender(Deno.env.get('VAPID_KEYS')!, Deno.env.get('APP_URL')!);
  const result = await runReminders(new Date(), supabaseStore(db), sender);
  return Response.json(result);
});
