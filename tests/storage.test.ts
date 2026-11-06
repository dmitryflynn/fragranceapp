import {describe,it,expect,vi,beforeEach} from 'vitest';
const storage=vi.hoisted(()=>({getItem:vi.fn(),setItem:vi.fn(),data:new Map<string,string>()}));
vi.mock('@react-native-async-storage/async-storage',()=>({default:storage}));
import {store} from '../src/store';
import {Bottle,items} from '../src/domain';
const bottle:Bottle={fragranceId:'fabulous',format:'bottle',size:100,remaining:100,currency:'USD',finished:false,packaging:'test'};
beforeEach(async()=>{storage.getItem.mockImplementation(async(k:string)=>storage.data.get(k)??null);storage.setItem.mockImplementation(async(k:string,v:string)=>{storage.data.set(k,v);});await store.reset();});
describe('durable local store',()=>{
 it('serializes rapid writes so two bottle additions both survive hydration',async()=>{await Promise.all([store.mutate('bottle',bottle,'one'),store.mutate('bottle',bottle,'two')]);await store.hydrate();expect(items(store.get(),'bottle')).toHaveLength(2);expect(store.get().records.one.pending).toBe(true);});
 it('does not acknowledge a write when disk persistence fails',async()=>{const before=store.get();storage.setItem.mockRejectedValueOnce(new Error('Storage full'));await expect(store.mutate('bottle',bottle,'failed')).rejects.toThrow('Storage full');expect(store.get()).toBe(before);});
 it('preserves the stored bytes when hydration detects a corrupt backup',async()=>{storage.data.set('scent-library.v1','not JSON');await store.hydrate();expect(store.status().error).toContain('not been overwritten');expect(storage.data.get('scent-library.v1')).toBe('not JSON');});
 it('merges imports without silently overwriting an existing bottle',async()=>{await store.mutate('bottle',bottle,'one');const backup=JSON.parse(await store.export());await store.mutate('bottle',{...bottle,remaining:50},'one');await store.import(JSON.stringify(backup));expect((store.get().records.one.data as Bottle).remaining).toBe(50);expect(store.get().conflicts.one).toBeDefined();await store.resolve('one','remote');expect((store.get().records.one.data as Bottle).remaining).toBe(100);expect(store.get().resolvedHistory).toHaveLength(1);});
 it('refuses to sync one account’s library to a different account',async()=>{await store.update(s=>({...s,owner:'account-a'}));const client={from:vi.fn(),rpc:vi.fn()};await expect(store.sync(client,'account-b')).rejects.toThrow('another account');expect(client.from).not.toHaveBeenCalled();});
});
