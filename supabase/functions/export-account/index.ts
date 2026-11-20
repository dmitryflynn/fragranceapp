// Authenticated, portable account export. RLS does the scoping; the edge
// function only adds account metadata. Deploy with JWT verification enabled.
// deno-lint-ignore-file no-explicit-any
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.118.0';
import { cors, errorResponse, json, log, preflight } from '../_shared/http.ts';

Deno.serve(async (request: Request) => {
  const allowed = cors(request, Deno.env.get('ALLOWED_ORIGINS'));
  if (!allowed.ok) return new Response('Origin not allowed', { status: 403 });
  if (request.method === 'OPTIONS') return preflight(allowed.headers);
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, allowed.headers);

  try {
    const authorization = request.headers.get('Authorization');
    if (!authorization) return json({ error: 'Unauthorized' }, 401, allowed.headers);
    const url = Deno.env.get('SUPABASE_URL');
    const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
    if (!url || !anon) return json({ error: 'Export is not configured' }, 503, allowed.headers);

    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) return json({ error: 'Unauthorized' }, 401, allowed.headers);

    const exported = await userClient.rpc('export_library');
    if (exported.error) return json({ error: 'Could not export the library' }, 500, allowed.headers);

    const document: any = exported.data ?? {};
    log('account_exported', { records: Array.isArray(document.records) ? document.records.length : 0 });
    return json({
      schema: 1,
      exportedAt: document.exportedAt ?? new Date().toISOString(),
      account: {
        id: authData.user.id,
        email: authData.user.email ?? null,
        createdAt: authData.user.created_at ?? null,
      },
      records: Array.isArray(document.records) ? document.records : [],
      entitlement: document.entitlement ?? null,
      format: 'scent-library-account',
    }, 200, allowed.headers);
  } catch (error) {
    return errorResponse(error, allowed.headers);
  }
});
