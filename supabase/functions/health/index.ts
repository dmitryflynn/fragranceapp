// Uptime/readiness probe. Public by design and safe to expose: it reports
// whether capabilities are configured, never their values, and performs one
// RLS-protected read to prove the database is reachable.
// deno-lint-ignore-file no-explicit-any
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.118.0';
import { cors, json, preflight } from '../_shared/http.ts';

Deno.serve(async (request: Request) => {
  const allowed = cors(request, Deno.env.get('ALLOWED_ORIGINS'));
  if (!allowed.ok) return new Response('Origin not allowed', { status: 403 });
  if (request.method === 'OPTIONS') return preflight(allowed.headers);
  if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405, allowed.headers);

  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
  const checks: Record<string, string> = {
    database: 'unavailable',
    billing: Deno.env.get('REVENUECAT_SECRET_KEY') ? 'configured' : 'disabled',
    webhook: Deno.env.get('REVENUECAT_WEBHOOK_AUTH') ? 'configured' : 'disabled',
    reconciliation: Deno.env.get('CRON_SECRET') ? 'configured' : 'disabled',
  };

  let ok = false;
  if (url && anon) {
    try {
      const client = createClient(url, anon, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const result = await client.from('catalog').select('id').limit(1);
      if (!result.error) {
        checks.database = 'ok';
        ok = true;
      }
    } catch {
      checks.database = 'unavailable';
    }
  }

  return json({
    ok,
    service: 'scent-library-backend',
    version: Deno.env.get('RELEASE_VERSION') ?? 'development',
    time: new Date().toISOString(),
    checks,
  }, ok ? 200 : 503, allowed.headers);
});
