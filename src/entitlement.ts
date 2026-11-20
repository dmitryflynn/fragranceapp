export type EntitlementSource = 'free' | 'account' | 'store' | 'mock';

export type Entitlement = {
  paid: boolean;
  source: EntitlementSource;
  checkedAt: string;
  plan?: string;
  expiresAt?: string;
  willRenew?: boolean;
};

export type Offer = {
  id: string;
  title: string;
  description: string;
  // The store supplies this string. A preview adapter uses an explicit
  // "no live price" label rather than inventing an amount.
  price: string;
  mock?: boolean;
};

export type EntitlementAdapter = {
  id: 'local-mock' | 'revenuecat';
  isMock: boolean;
  billingAvailable: boolean;
  load(): Promise<Entitlement | null>;
  getOffers(userId?: string): Promise<Offer[]>;
  purchase(userId: string | undefined, offerId: string): Promise<void>;
  restore(userId: string | undefined): Promise<void>;
};

export const freeEntitlement = (): Entitlement => ({
  paid: false,
  source: 'free',
  checkedAt: new Date().toISOString(),
});

// Account entitlement is the verified source. The local adapter can only add a
// paid state; it cannot revoke a paid account entitlement.
export function mergeEntitlement(account: Entitlement | null, local: Entitlement | null): Entitlement {
  if (account?.paid) return account;
  if (local?.paid) return local;
  return account ?? local ?? freeEntitlement();
}
