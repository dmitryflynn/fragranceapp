import { cloud } from './cloud';
import { Entitlement } from './entitlement';

// Server/account side of the entitlement boundary. Kept separate from the pure
// contract so adapters and tests do not load the native Supabase client.
export async function readAccountEntitlement(userId: string): Promise<Entitlement | null> {
  if (!cloud) return null;
  const result = await cloud.from('entitlements')
    .select('premium,expires_at,revoked_at,source,will_renew,updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (result.error) throw result.error;
  const data = result.data;
  if (!data) return null;
  const active = !!data.premium
    && !data.revoked_at
    && (!data.expires_at || Date.parse(data.expires_at) > Date.now());
  return {
    paid: active,
    source: active ? 'account' : 'free',
    plan: active ? 'Plus' : undefined,
    checkedAt: data.updated_at ?? new Date().toISOString(),
    expiresAt: data.expires_at ?? undefined,
    willRenew: data.will_renew ?? undefined,
  };
}
