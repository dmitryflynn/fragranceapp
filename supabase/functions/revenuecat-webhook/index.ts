// RevenueCat webhook receiver. Register the HTTPS function URL in the
// RevenueCat dashboard, configure an authorization header and (recommended)
// HMAC signing. Return 200 for handled/ignored events so RevenueCat does not
// retry; return 401/500 for authentication or transient processing failures.
// deno-lint-ignore-file no-explicit-any
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.118.0';
import { json, log, timingSafeEqual } from '../_shared/http.ts';
import {
  decideFromEvent,
  getSubscriber,
  isUuid,
  productIdFromSubscriber,
  safeEventPayload,
  stateFromSubscriber,
  verifyWebhookSignature,
  type EntitlementState,
  type RevenueCatEvent,
} from '../_shared/revenuecat.ts';

const MAX_BODY = 262_144;

function freeState(reason: string): EntitlementState {
  return { entitled: false, premium: false, expiresAt: null, willRenew: false, reason };
}

Deno.serve(async (request: Request) => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const expectedAuth = Deno.env.get('REVENUECAT_WEBHOOK_AUTH');
  if (!expectedAuth) return json({ error: 'Webhook is not configured' }, 503);
  const provided = request.headers.get('Authorization') ?? '';
  if (!timingSafeEqual(provided, expectedAuth) && !timingSafeEqual(provided, `Bearer ${expectedAuth}`)) {
    return json({ error: 'Unauthorized' }, 401);
  }

  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY) {
    return json({ error: 'Payload too large' }, 413);
  }

  const signingSecret = Deno.env.get('REVENUECAT_WEBHOOK_SIGNING_SECRET');
  if (signingSecret) {
    const valid = await verifyWebhookSignature(
      raw,
      request.headers.get('X-RevenueCat-Webhook-Signature'),
      signingSecret,
    );
    if (!valid) return json({ error: 'Invalid webhook signature' }, 401);
  }

  let body: any;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'Body must be JSON' }, 400);
  }
  const event = body?.event as RevenueCatEvent | undefined;
  if (!event || typeof event.id !== 'string' || typeof event.type !== 'string') {
    return json({ error: 'Malformed webhook event' }, 400);
  }

  const url = Deno.env.get('SUPABASE_URL');
  const serviceRole = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceRole) return json({ error: 'Webhook is not configured' }, 503);
  const admin = createClient(url, serviceRole, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const appUserId = typeof event.app_user_id === 'string' ? event.app_user_id : null;
  const userId = isUuid(appUserId) ? appUserId : null;

  async function recordOnly(outcome: string) {
    const { error } = await admin.from('billing_events').insert({
      id: event!.id,
      type: event!.type,
      app_user_id: appUserId,
      event_timestamp_ms: event!.event_timestamp_ms ?? null,
      environment: event!.environment ?? null,
      product_id: event!.product_id ?? null,
      payload: safeEventPayload(event!),
      processed_at: new Date().toISOString(),
      outcome,
    });
    if (error && (error as any).code !== '23505') throw new Error(error.message);
  }

  try {
    if (event.type === 'TEST') {
      await recordOnly('test_event');
      return json({ ok: true, outcome: 'test_event' });
    }
    if (event.environment === 'SANDBOX' && Deno.env.get('ALLOW_SANDBOX') !== 'true') {
      await recordOnly('sandbox_ignored');
      return json({ ok: true, outcome: 'sandbox_ignored' });
    }
    if (!userId) {
      await recordOnly('non_uuid_user');
      return json({ ok: true, outcome: 'non_uuid_user' });
    }

    // The destination receives the TRANSFER event. Revoke each source before
    // recording the destination state so a retry cannot leave two active copies.
    if (event.type === 'TRANSFER') {
      for (const source of event.transferred_from ?? []) {
        if (!isUuid(source) || source === userId) continue;
        const revoked = await admin.rpc('revoke_transferred_entitlement', {
          p_user_id: source,
          p_event_id: event.id,
          p_reason: 'transfer',
        });
        if (revoked.error) return json({ error: 'Could not revoke transferred access' }, 500);
      }
    }

    let state: EntitlementState;
    let canonical = false;
    let canonicalProductId: string | null = null;
    const secret = Deno.env.get('REVENUECAT_SECRET_KEY');
    if (secret) {
      const subscriber = await getSubscriber(userId, secret);
      if (subscriber.status === 200) {
        state = stateFromSubscriber(subscriber.subscriber);
        canonical = true;
        canonicalProductId = productIdFromSubscriber(subscriber.subscriber);
      } else if (subscriber.status === 404) {
        state = freeState('no_subscriber');
        canonical = true;
      } else {
        state = decideFromEvent(event);
      }
    } else {
      state = decideFromEvent(event);
    }

    const applied = await admin.rpc('apply_entitlement_state', {
      p_event_id: event.id,
      p_event_type: event.type,
      p_user_id: userId,
      p_premium: state.premium,
      p_expires_at: state.expiresAt,
      p_will_renew: state.willRenew,
      p_source: 'revenuecat',
      p_environment: event.environment ?? null,
      p_product_id: event.product_id ?? canonicalProductId,
      p_event_timestamp_ms: canonical ? Date.now() : (event.event_timestamp_ms ?? Date.now()),
      p_payload: safeEventPayload(event),
      p_outcome: canonical ? 'canonical' : 'event_fallback',
    });
    if (applied.error) return json({ error: 'Could not apply entitlement state' }, 500);

    log('webhook_processed', {
      eventId: event.id,
      type: event.type,
      outcome: canonical ? 'canonical' : 'event_fallback',
      premium: state.premium,
    });
    return json({ ok: true, outcome: canonical ? 'canonical' : 'event_fallback' });
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      event: 'webhook_failed',
      type: event.type,
      message: error instanceof Error ? error.message : String(error),
    }));
    return json({ error: 'Could not process the webhook' }, 500);
  }
});
