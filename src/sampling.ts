// Affiliate revenue without a store cut: a collector decides what to sample, then
// buys a decant. Links stay plain searches unless a tracking query is configured.
// EXPO_PUBLIC_AFFILIATE_QUERY is appended verbatim (for example "sca_ref=123").
// Never claim a partnership, price or availability — the retailer owns those.
const affiliateQuery = (process.env.EXPO_PUBLIC_AFFILIATE_QUERY ?? '').replace(/^[?&]+/, '');

const tracked = (url: string) => affiliateQuery ? `${url}${url.includes('?') ? '&' : '?'}${affiliateQuery}` : url;

export type SampleRetailer = { id: string; label: string; note: string; search: (query: string) => string };

export const sampleRetailers: SampleRetailer[] = [
  { id: 'scentsplit', label: 'Scent Split', note: 'Decants in 1–9 mL', search: q => tracked(`https://www.scentsplit.com/search?q=${encodeURIComponent(q)}`) },
  { id: 'microperfumes', label: 'MicroPerfumes', note: 'Vials and travel sprays', search: q => tracked(`https://microperfumes.com/search?q=${encodeURIComponent(q)}`) },
];

export const sampleAffiliateConfigured = affiliateQuery.length > 0;
export const sampleQuery = (name: string, brand: string) => `${name} ${brand}`;
