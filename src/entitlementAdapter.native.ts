import { billingAvailable, getOffers, purchase as purchaseStore, restore as restoreStore } from './billing';
import { cloud } from './cloud';
import { EntitlementAdapter } from './entitlement';

async function verifyPremium() {
  if (!cloud) throw new Error('Connect your cloud account to verify purchases.');
  const result = await cloud.functions.invoke('verify-premium', { body: { force: true } });
  if (result.error) throw result.error;
}

// Native store adapter. RevenueCat owns the store transaction; the Supabase
// edge function remains the server-side entitlement check. The UI reads only
// the provider's Entitlement, never this adapter's internals.
export const createEntitlementAdapter = (): EntitlementAdapter => ({
  id: 'revenuecat',
  isMock: false,
  billingAvailable,
  async load() {
    return null;
  },
  async getOffers(userId) {
    if (!billingAvailable || !userId) return [];
    return getOffers(userId);
  },
  async purchase(userId, offerId) {
    if (!userId) throw new Error('Sign in before purchasing.');
    await purchaseStore(userId, offerId);
    await verifyPremium();
  },
  async restore(userId) {
    if (!userId) throw new Error('Sign in before restoring purchases.');
    await restoreStore(userId);
    await verifyPremium();
  },
});
