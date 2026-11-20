import {describe,it,expect} from 'vitest';
import {createHmac} from 'node:crypto';
import {
  decideFromEvent,
  deleteSubscriber,
  entitlementIds,
  getSubscriber,
  isUuid,
  parseSignatureHeader,
  safeEventPayload,
  stateFromSubscriber,
  verifyWebhookSignature,
} from '../supabase/functions/_shared/revenuecat';

const now = Date.parse('2026-11-20T00:00:00Z');
const future = now + 30 * 86_400_000;
const past = now - 86_400_000;
const event = (overrides: Record<string, unknown> = {}) => ({
  id: 'evt-1',
  type: 'INITIAL_PURCHASE',
  app_user_id: '00000000-0000-4000-8000-000000000001',
  entitlement_ids: ['collector_plus'],
  expiration_at_ms: future,
  event_timestamp_ms: now,
  environment: 'PRODUCTION',
  ...overrides,
});

describe('RevenueCat event decisions', () => {
  it('grants a purchase with a future expiry and recognizes the entitlement', () => {
    expect(decideFromEvent(event(), now)).toMatchObject({
      entitled: true, premium: true, willRenew: true, reason: 'initial_purchase',
    });
    expect(entitlementIds({id: 'x', type: 'INITIAL_PURCHASE', entitlement_id: 'collector_plus'})).toEqual(['collector_plus']);
  });

  it('revokes on expiration and on a refunded cancellation', () => {
    expect(decideFromEvent(event({type: 'EXPIRATION'}), now)).toMatchObject({premium: false, reason: 'expiration'});
    expect(decideFromEvent(event({type: 'CANCELLATION', cancel_reason: 'REFUND'}), now)).toMatchObject({
      premium: false, willRenew: false, reason: 'refund',
    });
  });

  it('keeps access until expiry after an ordinary cancellation', () => {
    expect(decideFromEvent(event({type: 'CANCELLATION'}), now)).toMatchObject({
      premium: true, willRenew: false, reason: 'cancellation',
    });
    expect(decideFromEvent(event({type: 'CANCELLATION', expiry: undefined, expiration_at_ms: null}), now)).toMatchObject({premium: false});
  });

  it('honors a billing grace period', () => {
    expect(decideFromEvent(event({type: 'BILLING_ISSUE', grace_period_expiration_at_ms: future}), now)).toMatchObject({
      premium: true, willRenew: true, reason: 'billing_issue',
    });
    expect(decideFromEvent(event({type: 'BILLING_ISSUE', grace_period_expiration_at_ms: past}), now)).toMatchObject({premium: false});
  });

  it('ignores test events and events that do not include the paid entitlement', () => {
    expect(decideFromEvent(event({type: 'TEST'}), now).reason).toBe('test_event');
    expect(decideFromEvent(event({entitlement_ids: ['other']}), now).reason).toBe('entitlement_not_configured');
  });

  it('treats a transfer as a grant and paused access as valid until expiry', () => {
    expect(decideFromEvent(event({type: 'TRANSFER'}), now)).toMatchObject({premium: true, willRenew: true});
    expect(decideFromEvent(event({type: 'SUBSCRIPTION_PAUSED'}), now)).toMatchObject({premium: true, willRenew: false});
    expect(decideFromEvent(event({type: 'SUBSCRIPTION_PAUSED', expiration_at_ms: past}), now).premium).toBe(false);
  });
});

describe('RevenueCat subscriber state', () => {
  const subscriber = {
    entitlements: {collector_plus: {expires_date: '2026-12-20T00:00:00Z', product_identifier: 'plus.monthly'}},
    subscriptions: {'plus.monthly': {expires_date: '2026-12-20T00:00:00Z'}},
  };

  it('reads active, expired and lifetime access from canonical subscriber state', () => {
    expect(stateFromSubscriber(subscriber, now)).toMatchObject({premium: true, willRenew: true});
    expect(stateFromSubscriber({
      ...subscriber,
      entitlements: {collector_plus: {expires_date: '2020-01-01T00:00:00Z', product_identifier: 'plus.monthly'}},
    }, now)).toMatchObject({premium: false, reason: 'expired'});
    expect(stateFromSubscriber({
      entitlements: {collector_plus: {expires_date: null}},
    }, now)).toMatchObject({premium: true, willRenew: false});
    expect(stateFromSubscriber({}, now)).toMatchObject({premium: false, reason: 'no_entitlement'});
  });

  it('stops renewal after an unsubscribe without cutting off paid time', () => {
    expect(stateFromSubscriber({
      ...subscriber,
      subscriptions: {'plus.monthly': {unsubscribe_detected_at: '2026-11-19T00:00:00Z'}},
    }, now)).toMatchObject({premium: true, willRenew: false});
  });
});

describe('webhook security and privacy', () => {
  it('parses and verifies the documented HMAC signature over raw bytes', async () => {
    const raw = JSON.stringify({api_version: '1.0', event: event()});
    const timestamp = Math.floor(now / 1000);
    const signature = createHmac('sha256', 'webhook-secret').update(`${timestamp}.${raw}`).digest('hex');
    const header = `t=${timestamp},v1=${signature}`;
    expect(parseSignatureHeader(header)).toEqual({timestamp, signature});
    await expect(verifyWebhookSignature(raw, header, 'webhook-secret', now)).resolves.toBe(true);
    await expect(verifyWebhookSignature(raw, header, 'wrong', now)).resolves.toBe(false);
    await expect(verifyWebhookSignature(raw, `t=${timestamp},v1=${signature}`, 'webhook-secret', now + 3_600_000)).resolves.toBe(false);
  });

  it('strips subscriber attributes before an event is persisted', () => {
    const payload = safeEventPayload({
      ...event(),
      subscriber_attributes: {$email: {value: 'private@example.com'}},
    } as any);
    expect(payload.subscriber_attributes).toBeUndefined();
    expect(payload.id).toBe('evt-1');
  });

  it('validates user ids and handles missing subscribers', async () => {
    expect(isUuid('00000000-0000-4000-8000-000000000001')).toBe(true);
    expect(isUuid('$RCAnonymousID:abc')).toBe(false);
    const missing = (async () => new Response(null, {status: 404})) as unknown as typeof fetch;
    await expect(getSubscriber('00000000-0000-4000-8000-000000000001', 'secret', missing)).resolves.toEqual({status: 404, subscriber: null});
    const deleted = (async () => new Response(null, {status: 404})) as unknown as typeof fetch;
    await expect(deleteSubscriber('00000000-0000-4000-8000-000000000001', 'secret', deleted)).resolves.toEqual({ok: true, status: 404});
  });
});
