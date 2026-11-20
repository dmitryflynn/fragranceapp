import {describe,it,expect,vi,beforeEach} from 'vitest';
const storage=vi.hoisted(()=>({getItem:vi.fn(),setItem:vi.fn(),removeItem:vi.fn(),data:new Map<string,string>()}));
vi.mock('@react-native-async-storage/async-storage',()=>({default:storage}));
import {store} from '../src/store';
import {Bottle,items} from '../src/domain';
const bottle:Bottle={fragranceId:'fabulous',format:'bottle',size:100,remaining:100,currency:'USD',finished:false,packaging:'test'};
beforeEach(async()=>{storage.data.clear();storage.getItem.mockImplementation(async(k:string)=>storage.data.get(k)??null);storage.setItem.mockImplementation(async(k:string,v:string)=>{storage.data.set(k,v);});storage.removeItem.mockImplementation(async(k:string)=>{storage.data.delete(k);});await store.reset();});
describe('durable local store',()=>{
 it('serializes rapid writes so two bottle additions both survive hydration',async()=>{await Promise.all([store.mutate('bottle',bottle,'one'),store.mutate('bottle',bottle,'two')]);await store.hydrate();expect(items(store.get(),'bottle')).toHaveLength(2);expect(store.get().records.one.pending).toBe(true);});
 it('does not acknowledge a write when disk persistence fails',async()=>{const before=store.get();storage.setItem.mockRejectedValueOnce(new Error('Storage full'));await expect(store.mutate('bottle',bottle,'failed')).rejects.toThrow('Storage full');expect(store.get()).toBe(before);});
 it('preserves the stored bytes when hydration detects a corrupt backup',async()=>{storage.data.set('scent-library.v1','not JSON');await store.hydrate();expect(store.status().error).toContain('not been overwritten');expect(storage.data.get('scent-library.v1')).toBe('not JSON');});
 it('merges imports without silently overwriting an existing bottle',async()=>{await store.mutate('bottle',bottle,'one');const backup=JSON.parse(await store.export());await store.mutate('bottle',{...bottle,remaining:50},'one');await store.import(JSON.stringify(backup));expect((store.get().records.one.data as Bottle).remaining).toBe(50);expect(store.get().conflicts.one).toBeDefined();await store.resolve('one','remote');expect((store.get().records.one.data as Bottle).remaining).toBe(100);expect(store.get().resolvedHistory).toHaveLength(1);});
 it('refuses to sync one account’s library to a different account',async()=>{await store.update(s=>({...s,owner:'account-a'}));const client={from:vi.fn(),rpc:vi.fn()};await expect(store.sync(client,'account-b')).rejects.toThrow('another account');expect(client.from).not.toHaveBeenCalled();});
 it('pulls only changes on later syncs and falls back to a full pull for an older schema',async()=>{
  const row={id:'remote-1',kind:'shelf',data:{name:'Remote'},version:1,mutation:'m1',deleted:false,updated:'2026-01-01T00:00:00+00:00'};
  const from=vi.fn(()=>({select:()=>({order:()=>({range:vi.fn(async()=>({data:[row],error:null}))})})}));
  const rpc=vi.fn(async()=>({data:[],error:null}));
  await store.sync({from,rpc},'account-delta');
  expect(from).toHaveBeenCalledTimes(1);
  expect(storage.data.get('scent.sync.cursor.v1.account-delta')).toContain(row.updated);

  const secondRpc=vi.fn(async()=>({data:[],error:null}));
  await store.sync({from:vi.fn(),rpc:secondRpc},'account-delta');
  expect(secondRpc).toHaveBeenCalledWith('pull_library_records',{p_after_updated:row.updated,p_after_id:row.id,p_limit:500});

  const fallbackRpc=vi.fn(async()=>({data:null,error:{code:'PGRST202',message:'Could not find the function'}}));
  const fallbackFrom=vi.fn(()=>({select:()=>({order:()=>({range:vi.fn(async()=>({data:[row],error:null}))})})}));
  await store.sync({from:fallbackFrom,rpc:fallbackRpc},'account-delta');
  expect(fallbackFrom).toHaveBeenCalledTimes(1);
 });
 it('starts a first pull from the server snapshot and sends it as the next cursor',async()=>{
  const row={id:'snapshot-row',kind:'shelf',data:{name:'Snapshot'},version:1,mutation:'m-snapshot',deleted:false,updated:'2026-01-02T00:00:00+00:00'};
  const snapshot='2026-01-03T00:00:00+00:00';
  const rpc=vi.fn(async(name:string)=>{
   if(name==='library_snapshot_at')return {data:snapshot,error:null};
   if(name==='pull_library_records')return {data:[row],error:null};
   return {data:[],error:null};
  });
  const from=vi.fn();
  await store.sync({from,rpc},'account-snapshot');
  expect(from).not.toHaveBeenCalled();
  expect(rpc).toHaveBeenCalledWith('pull_library_records',expect.objectContaining({p_as_of:snapshot}));
  expect(storage.data.get('scent.sync.cursor.v1.account-snapshot')).toContain(snapshot);
 });
 it('clears the incremental cursor when the device library is reset',async()=>{
  const row={id:'remote-2',kind:'shelf',data:{name:'Remote'},version:1,mutation:'m2',deleted:false,updated:'2026-01-01T00:00:00+00:00'};
  await store.sync({from:()=>({select:()=>({order:()=>({range:async()=>({data:[row],error:null})})})}),rpc:async()=>({data:[],error:null})},'account-reset');
  expect(storage.data.has('scent.sync.cursor.v1.account-reset')).toBe(true);
  await store.reset();
  expect(storage.data.has('scent.sync.cursor.v1.account-reset')).toBe(false);
 });
});
