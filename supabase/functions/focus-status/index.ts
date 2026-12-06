// Asked every 30 seconds by the Chrome extension (extension/). Deployed with --no-verify-jwt: the
// extension has no Supabase session; it proves itself with its token in the x-focus-token header.
import { createClient } from '@supabase/supabase-js';
import { focusStatus } from '../_shared/focusStatus.ts';
import { focusStatusStore } from '../_shared/store.ts';

const HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'x-focus-token',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Cache-Control': 'no-store',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEADERS });
  const db = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } },
  );
  try {
    const { status, body } = await focusStatus(
      req.headers.get('x-focus-token'),
      new Date(),
      focusStatusStore(db),
    );
    return Response.json(body ?? { error: 'unauthorized' }, { status, headers: HEADERS });
  } catch (e) {
    console.error(`focus-status: ${e instanceof Error ? e.message : 'error'}`);
    return Response.json({ error: 'unavailable' }, { status: 503, headers: HEADERS });
  }
});
