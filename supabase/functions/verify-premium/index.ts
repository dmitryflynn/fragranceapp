// Verify a signed-in user's store entitlement. Deploy with JWT verification
// enabled. The service-role key and RevenueCat secret stay server-side.
// deno-lint-ignore-file no-explicit-any
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.118.0';
import { cors, errorResponse, HttpError, json, log, preflight, readJson } from '../_shared/http.ts';
import {
  PRODUCT_ENTITLEMENT,
  getSubscriber,
  productIdFromSubscriber,
  stateFromSubscriber,
  type EntitlementState,
} from '../_shared/revenuecat.ts';

const CACHE_MS = 30_000;

function active(row: any): boolean {
  return !!row?.premium
    && !row?.revoked_at
    && (!row?.expires_at || Date.parse(row.expires_at) > Date.now());
}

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
    const serviceRole = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !anon || !serviceRole) {
      return json({ error: 'Billing verification is not configured' }, 503, allowed.headers);
    }

    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) return json({ error: 'Unauthorized' }, 401, allowed.headers);

    const body = await readJson(request, 4096);
    const force = body?.force === true;

    const admin = createClient(url, serviceRole, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const existing = await admin.from('entitlements')
      .select('premium,expires_at,source,environment,product_id,will_renew,revoked_at,checked_at')
      .eq('user_id', authData.user.id)
      .maybeSingle();
    if (existing.error) return json({ error: 'Could not read entitlement' }, 500, allowed.headers);

    const checkedAt = existing.data?.checked_at ? Date.parse(existing.data.checked_at) : 0;
    if (!force && checkedAt && Date.now() - checkedAt < CACHE_MS) {
      return json({
        premium: active(existing.data),
        expiresAt: existing.data?.expires_at ?? null,
        source: existing.data?.source ?? 'revenuecat',
        checkedAt: existing.data?.checked_at,
        cached: true,
      }, 200, allowed.headers);
    }

    const secret = Deno.env.get('REVENUECAT_SECRET_KEY');
    if (!secret) {
      return json({ error: 'Billing verification is not configured' }, 503, allowed.headers);
    }

    const subscriber = await getSubscriber(authData.user.id, secret);
    let state: EntitlementState;
    if (subscriber.status === 404) {
      state = { entitled: false, premium: false, expiresAt: null, willRenew: false, reason: 'no_subscriber' };
    } else if (subscriber.status === 200) {
      state = stateFromSubscriber(subscriber.subscriber);
    } else {
      return json({ error: 'Could not verify store entitlement' }, 502, allowed.headers);
    }

    const productId = productIdFromSubscriber(subscriber.subscriber);
    const applied = await admin.rpc('apply_entitlement_state', {
      p_event_id: `verify:${authData.user.id}:${Date.now()}`,
      p_event_type: 'VERIFY',
      p_user_id: authData.user.id,
      p_premium: state.premium,
      p_expires_at: state.expiresAt,
      p_will_renew: state.willRenew,
      p_source: 'revenuecat',
      p_environment: null,
      p_product_id: productId,
      p_event_timestamp_ms: Date.now(),
      p_payload: { source: 'verify-premium', reason: state.reason },
      p_outcome: 'verified',
    });
    if (applied.error) return json({ error: 'Could not update entitlement' }, 500, allowed.headers);

    log('entitlement_verified', { premium: state.premium, cached: false });
    return json({
      premium: state.premium,
      expiresAt: state.expiresAt,
      source: 'revenuecat',
      checkedAt: new Date().toISOString(),
      cached: false,
      entitlement: PRODUCT_ENTITLEMENT,
    }, 200, allowed.headers);
  } catch (error) {
    if (error instanceof HttpError) return errorResponse(error, allowed.headers);
    return errorResponse(error, allowed.headers);
  }
});
