import AsyncStorage from '@react-native-async-storage/async-storage';
import { Entitlement, EntitlementAdapter, Offer } from './entitlement';

export const LOCAL_MOCK_ENTITLEMENT_KEY = 'scent.entitlement.mock.v1';

const previewOffer: Offer = {
  id: 'preview-plus',
  title: 'Scent Library Plus',
  description: 'Unlocks the paid surfaces in this web build. No payment is collected.',
  price: 'No live price configured',
  mock: true,
};

// Deliberately named: this adapter is the dev/test stand-in for a store. It
// writes through the same persistence layer as the app and never pretends to
// be a purchase. Native builds use entitlementAdapter.native.ts instead.
export const localMockEntitlementAdapter: EntitlementAdapter = {
  id: 'local-mock',
  isMock: true,
  billingAvailable: true,
  async load() {
    const raw = await AsyncStorage.getItem(LOCAL_MOCK_ENTITLEMENT_KEY);
    if (!raw) return null;
    try {
      const value = JSON.parse(raw) as Entitlement;
      if (value && value.paid === true) return { ...value, source: 'mock' };
    } catch {
      // A corrupt preview flag is treated as free; the library is untouched.
    }
    return null;
  },
  async getOffers() {
    return [previewOffer];
  },
  async purchase(_userId, offerId) {
    if (offerId !== previewOffer.id) throw new Error('This preview offer is no longer available.');
    const next: Entitlement = { paid: true, source: 'mock', plan: 'Plus preview', checkedAt: new Date().toISOString() };
    await AsyncStorage.setItem(LOCAL_MOCK_ENTITLEMENT_KEY, JSON.stringify(next));
  },
  async restore() {
    // load() is the restore path for a local adapter; there is nothing to
    // contact and no purchase to replay.
  },
};

export const createEntitlementAdapter = () => localMockEntitlementAdapter;
