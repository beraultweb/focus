// « Envoyer une notification de test » in Réglages: pushes one message to the signed-in user's
// subscriptions. The JWT is verified by Supabase; row level security limits the rows to theirs.
import { createClient } from '@supabase/supabase-js';
import type { PushSub } from '../_shared/run.ts';
import { createSender } from '../_shared/webpush.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    auth: { persistSession: false },
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: user } = await db.auth.getUser();
  if (!user.user) return new Response('Unauthorized', { status: 401, headers: CORS });

  const { data, error } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth');
  if (error) return Response.json({ sent: 0 }, { status: 500, headers: CORS });

  const sender = await createSender(Deno.env.get('VAPID_KEYS')!, Deno.env.get('APP_URL')!);
  const payload = {
    title: 'Focus',
    body: 'Notification de test : si tu lis ceci, les rappels marchent.',
    tag: 'test',
    url: '/',
  };
  let sent = 0;
  for (const sub of data as PushSub[]) {
    const { outcome } = await sender.send(sub, payload);
    if (outcome === 'ok') sent++;
    if (outcome === 'gone') await db.from('push_subscriptions').delete().eq('id', sub.id);
  }
  return Response.json({ sent }, { headers: CORS });
});
