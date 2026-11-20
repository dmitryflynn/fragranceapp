// Pure RevenueCat domain logic. Kept free of Deno globals so it can be unit
// tested with Vitest and reused by the webhook, verifier and reconciliation
// functions. The server remains the only writer of entitlements.

export const PRODUCT_ENTITLEMENT = 'collector_plus';

export type RevenueCatEvent = {
  id: string;
  type: string;
  app_user_id?: string | null;
  original_app_user_id?: string | null;
  aliases?: string[] | null;
  entitlement_ids?: string[] | null;
  entitlement_id?: string | null;
  expiration_at_ms?: number | null;
  grace_period_expiration_at_ms?: number | null;
  event_timestamp_ms?: number | null;
  environment?: string | null;
  product_id?: string | null;
  store?: string | null;
  cancel_reason?: string | null;
  period_type?: string | null;
  transferred_from?: string[] | null;
  transferred_to?: string[] | null;
  [key: string]: unknown;
};

export type EntitlementState = {
  entitled: boolean;
  premium: boolean;
  expiresAt: string | null;
  willRenew: boolean;
  reason: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

export function entitlementIds(event: RevenueCatEvent): string[] {
  if (Array.isArray(event.entitlement_ids)) {
    return event.entitlement_ids.filter((value): value is string => typeof value === 'string');
  }
  return typeof event.entitlement_id === 'string' ? [event.entitlement_id] : [];
}

export function isoOrNull(milliseconds: number | null | undefined): string | null {
  return typeof milliseconds === 'number' && Number.isFinite(milliseconds)
    ? new Date(milliseconds).toISOString()
    : null;
}

/**
 * Derive the entitlement from a webhook event. This is the fallback when the
 * subscriber API is unavailable; the webhook prefers canonical subscriber
 * state because RevenueCat explicitly recommends it for consistent shape.
 */
export function decideFromEvent(
  event: RevenueCatEvent,
  now = Date.now(),
): EntitlementState {
  const type = String(event.type ?? '').toUpperCase();
  const free = (reason: string): EntitlementState => ({
    entitled: false, premium: false, expiresAt: null, willRenew: false, reason,
  });

  if (type === 'TEST') return free('test_event');
  if (!entitlementIds(event).includes(PRODUCT_ENTITLEMENT)) {
    return free('entitlement_not_configured');
  }

  const expiry = type === 'BILLING_ISSUE'
    ? (event.grace_period_expiration_at_ms ?? event.expiration_at_ms ?? null)
    : (event.expiration_at_ms ?? null);
  const expiresAt = isoOrNull(expiry);
  const expired = expiry !== null && expiry <= now;
  const refund = type === 'CANCELLATION'
    && String(event.cancel_reason ?? '').toUpperCase() === 'REFUND';

  if (type === 'EXPIRATION') return free('expiration');

  if (type === 'CANCELLATION') {
    const premium = !refund && expiry !== null && !expired;
    return {
      entitled: premium,
      premium,
      expiresAt,
      willRenew: false,
      reason: refund ? 'refund' : 'cancellation',
    };
  }

  if (type === 'BILLING_ISSUE') {
    const premium = expiry !== null && !expired;
    return {
      entitled: premium,
      premium,
      expiresAt,
      willRenew: true,
      reason: 'billing_issue',
    };
  }

  if (type === 'SUBSCRIPTION_PAUSED') {
    const premium = expiry === null || !expired;
    return {
      entitled: premium,
      premium,
      expiresAt,
      willRenew: false,
      reason: 'subscription_paused',
    };
  }

  const premium = expiry === null || !expired;
  return {
    entitled: premium,
    premium,
    expiresAt,
    willRenew: true,
    reason: type.toLowerCase(),
  };
}

/**
 * Derive entitlement from GET /v1/subscribers/{id}. The expires_date may be
 * null for a lifetime product; an unsubscribe flag only affects renewal, not
 * access before expiry.
 */
export function stateFromSubscriber(subscriber: any, now = Date.now()): EntitlementState {
  const entitlement = subscriber?.entitlements?.[PRODUCT_ENTITLEMENT];
  if (!entitlement) {
    return { entitled: false, premium: false, expiresAt: null, willRenew: false, reason: 'no_entitlement' };
  }
  const expiresAt = typeof entitlement.expires_date === 'string' ? entitlement.expires_date : null;
  const expiresMs = expiresAt ? Date.parse(expiresAt) : null;
  const expired = expiresMs !== null && (!Number.isFinite(expiresMs) || expiresMs <= now);
  const productId = typeof entitlement.product_identifier === 'string'
    ? entitlement.product_identifier
    : null;
  const subscription = productId ? subscriber?.subscriptions?.[productId] : null;
  const willRenew = !expired && !subscription?.unsubscribe_detected_at && expiresAt !== null;
  return {
    entitled: !expired,
    premium: !expired,
    expiresAt,
    willRenew,
    reason: expired ? 'expired' : 'subscriber',
  };
}

export function productIdFromSubscriber(subscriber: any): string | null {
  const value = subscriber?.entitlements?.[PRODUCT_ENTITLEMENT]?.product_identifier;
  return typeof value === 'string' ? value : null;
}

export async function getSubscriber(
  userId: string,
  secret: string,
  fetcher: typeof fetch = fetch,
): Promise<{ status: number; subscriber: any | null }> {
  const response = await fetcher(
    `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`,
    { headers: { Authorization: `Bearer ${secret}` } },
  );
  if (response.status === 404) return { status: 404, subscriber: null };
  if (!response.ok) return { status: response.status, subscriber: null };
  return { status: 200, subscriber: await response.json() };
}

export async function deleteSubscriber(
  userId: string,
  secret: string,
  fetcher: typeof fetch = fetch,
): Promise<{ ok: boolean; status: number }> {
  const response = await fetcher(
    `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`,
    { method: 'DELETE', headers: { Authorization: `Bearer ${secret}` } },
  );
  return { ok: response.ok || response.status === 404, status: response.status };
}

/** Strip subscriber attributes and other customer content before persistence. */
export function safeEventPayload(event: RevenueCatEvent): Record<string, unknown> {
  const keys = [
    'id', 'type', 'app_user_id', 'original_app_user_id', 'aliases',
    'entitlement_ids', 'entitlement_id', 'expiration_at_ms',
    'grace_period_expiration_at_ms', 'event_timestamp_ms', 'environment',
    'product_id', 'store', 'cancel_reason', 'period_type', 'is_family_share',
    'transferred_from', 'transferred_to',
  ];
  const payload: Record<string, unknown> = {};
  for (const key of keys) {
    if (event[key] !== undefined) payload[key] = event[key];
  }
  return payload;
}

export function parseSignatureHeader(header: string | null): { timestamp: number; signature: string } | null {
  if (!header) return null;
  let timestamp: number | null = null;
  let signature: string | null = null;
  for (const part of header.split(',')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key === 't') timestamp = Number(value);
    if (key === 'v1') signature = value;
  }
  if (timestamp === null || !Number.isFinite(timestamp) || !signature) return null;
  return { timestamp, signature };
}

function hex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Verify X-RevenueCat-Webhook-Signature: t=<unix>,v1=<hmac-sha256-hex> over
 * "<t>.<raw body>". Raw bytes are required; re-serializing JSON changes them.
 */
export async function verifyWebhookSignature(
  rawBody: string,
  header: string | null,
  secret: string,
  now = Date.now(),
  toleranceSeconds = 300,
): Promise<boolean> {
  const parsed = parseSignatureHeader(header);
  if (!parsed) return false;
  if (Math.abs(now / 1000 - parsed.timestamp) > toleranceSeconds) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(`${parsed.timestamp}.${rawBody}`),
  );
  const expected = hex(signature);
  if (expected.length !== parsed.signature.length) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) {
    difference |= expected.charCodeAt(index) ^ parsed.signature.charCodeAt(index);
  }
  return difference === 0;
}

export function timingSafeEqual(left: string, right: string): boolean {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a[index] ^ b[index];
  return difference === 0;
}
