import {describe,it,expect,beforeEach,vi} from 'vitest';
const storage=vi.hoisted(()=>({getItem:vi.fn(),setItem:vi.fn(),data:new Map<string,string>()}));
vi.mock('@react-native-async-storage/async-storage',()=>({default:storage}));
import {localMockEntitlementAdapter,LOCAL_MOCK_ENTITLEMENT_KEY} from '../src/entitlementAdapter';
import {mergeEntitlement} from '../src/entitlement';

beforeEach(()=>{
 storage.data.clear();
 storage.getItem.mockImplementation(async(k:string)=>storage.data.get(k)??null);
 storage.setItem.mockImplementation(async(k:string,v:string)=>{storage.data.set(k,v);});
});

describe('entitlement boundary',()=>{
 it('persists a mock purchase and exposes no invented live price',async()=>{
  expect(await localMockEntitlementAdapter.load()).toBeNull();
  const offers=await localMockEntitlementAdapter.getOffers();
  expect(offers).toHaveLength(1);
  expect(offers[0].price).toBe('No live price configured');
  expect(offers[0].price).not.toMatch(/\$\d/);
  expect(offers[0].mock).toBe(true);
  await localMockEntitlementAdapter.purchase(undefined,offers[0].id);
  const restored=await localMockEntitlementAdapter.load();
  expect(restored).toMatchObject({paid:true,source:'mock',plan:'Plus preview'});
  expect(JSON.parse(storage.data.get(LOCAL_MOCK_ENTITLEMENT_KEY)!).paid).toBe(true);
 });

 it('rejects an unknown preview offer without writing paid state',async()=>{
  await expect(localMockEntitlementAdapter.purchase(undefined,'unknown')).rejects.toThrow('no longer available');
  expect(await localMockEntitlementAdapter.load()).toBeNull();
 });

 it('lets a verified account entitlement win over the local adapter',()=>{
  const account={paid:true,source:'account' as const,plan:'Plus',checkedAt:'2026-11-17T00:00:00.000Z'};
  const local={paid:true,source:'mock' as const,plan:'Plus preview',checkedAt:'2026-11-17T00:00:00.000Z'};
  expect(mergeEntitlement(account,local)).toMatchObject({paid:true,source:'account'});
  expect(mergeEntitlement({...account,paid:false,source:'free',plan:undefined},local)).toMatchObject({paid:true,source:'mock'});
  expect(mergeEntitlement({...account,paid:false,source:'free',plan:undefined},null)).toMatchObject({paid:false,source:'free'});
 });
});
