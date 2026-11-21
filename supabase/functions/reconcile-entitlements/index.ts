// Scheduled billing reconciliation. Call from Supabase Cron or an external
// scheduler with x-cron-secret. It expires deterministic stale access, then
// re-reads a bounded number of RevenueCat subscribers and retries erasure jobs.
// deno-lint-ignore-file no-explicit-any
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.118.0';
import { cors, errorResponse, json, log, preflight, timingSafeEqual } from '../_shared/http.ts';
import {
  deleteSubscriber,
  getSubscriber,
  isUuid,
  productIdFromSubscriber,
  stateFromSubscriber,
} from '../_shared/revenuecat.ts';

function authorized(request: Request): boolean {
  const expected = Deno.env.get('CRON_SECRET');
  if (!expected) return false;
  const provided = request.headers.get('x-cron-secret')
    ?? (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  return timingSafeEqual(provided, expected);
}

Deno.serve(async (request: Request) => {
  const allowed = cors(request, Deno.env.get('ALLOWED_ORIGINS'));
  if (!allowed.ok) return new Response('Origin not allowed', { status: 403 });
  if (request.method === 'OPTIONS') return preflight(allowed.headers);
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, allowed.headers);
  if (!Deno.env.get('CRON_SECRET')) return json({ error: 'Reconciliation is not configured' }, 503, allowed.headers);
  if (!authorized(request)) return json({ error: 'Unauthorized' }, 401, allowed.headers);

  try {
    const url = Deno.env.get('SUPABASE_URL');
    const serviceRole = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const secret = Deno.env.get('REVENUECAT_SECRET_KEY');
    if (!url || !serviceRole) return json({ error: 'Reconciliation is not configured' }, 503, allowed.headers);
    if (!secret) return json({ error: 'RevenueCat is not configured' }, 503, allowed.headers);

    const admin = createClient(url, serviceRole, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const expired = await admin.rpc('expire_stale_entitlements');
    if (expired.error) return json({ error: 'Could not expire stale entitlements' }, 500, allowed.headers);

    const candidates = await admin.from('entitlements')
      .select('user_id,premium,expires_at,checked_at')
      .eq('source', 'revenuecat')
      .limit(100);
    if (candidates.error) return json({ error: 'Could not list entitlements' }, 500, allowed.headers);

    const now = Date.now();
    const due = (candidates.data ?? []).filter((row: any) => {
      const checked = row.checked_at ? Date.parse(row.checked_at) : 0;
      const expires = row.expires_at ? Date.parse(row.expires_at) : null;
      return row.premium
        || !checked
        || now - checked > 86_400_000
        || (expires !== null && expires < now + 3 * 86_400_000);
    }).slice(0, 50);

    const hour = new Date().toISOString().slice(0, 13);
    let updated = 0;
    let failures = 0;
    for (const row of due) {
      if (!isUuid(row.user_id)) continue;
      try {
        const subscriber = await getSubscriber(row.user_id, secret);
        if (subscriber.status !== 200 && subscriber.status !== 404) {
          failures += 1;
          continue;
        }
        const state = subscriber.status === 404
          ? { entitled: false, premium: false, expiresAt: null, willRenew: false, reason: 'no_subscriber' }
          : stateFromSubscriber(subscriber.subscriber);
        const applied = await admin.rpc('apply_entitlement_state', {
          p_event_id: `reconcile:${row.user_id}:${hour}`,
          p_event_type: 'RECONCILIATION',
          p_user_id: row.user_id,
          p_premium: state.premium,
          p_expires_at: state.expiresAt,
          p_will_renew: state.willRenew,
          p_source: 'revenuecat',
          p_environment: null,
          p_product_id: productIdFromSubscriber(subscriber.subscriber),
          p_event_timestamp_ms: Date.now(),
          p_payload: { source: 'reconcile-entitlements', reason: state.reason },
          p_outcome: 'reconciled',
        });
        if (applied.error) failures += 1;
        else updated += 1;
      } catch {
        failures += 1;
      }
    }

    const pending = await admin.from('billing_erasure_queue')
      .select('user_id,attempts')
      .is('completed_at', null)
      .limit(10);
    let erasures = 0;
    for (const row of pending.data ?? []) {
      if (!isUuid(row.user_id)) continue;
      const erased = await deleteSubscriber(row.user_id, secret);
      if (erased.ok) {
        await admin.from('billing_erasure_queue')
          .update({ completed_at: new Date().toISOString(), last_error: null })
          .eq('user_id', row.user_id);
        erasures += 1;
      } else {
        await admin.from('billing_erasure_queue')
          .update({
            attempts: Number(row.attempts ?? 0) + 1,
            last_attempt_at: new Date().toISOString(),
            last_error: `RevenueCat returned ${erased.status}`,
          })
          .eq('user_id', row.user_id);
      }
    }

    const summary = {
      expired: typeof expired.data === 'number' ? expired.data : 0,
      considered: due.length,
      updated,
      failures,
      erasures,
    };
    log('reconciliation_completed', summary);
    return json({ ok: failures === 0, ...summary }, 200, allowed.headers);
  } catch (error) {
    return errorResponse(error, allowed.headers);
  }
});
