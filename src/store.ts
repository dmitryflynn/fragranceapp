import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { Snapshot, emptySnapshot, edit, Kind, RecordData, mergeRemote, resolve, acceptWrite, validateImport, earnedAwards, Item, uid,CloudItem } from './domain';
import { lineups } from './catalog';

const KEY = 'scent-library.v1';
let snapshot = emptySnapshot();
let ready = false;
let error = '';
const listeners = new Set<() => void>();
let queue: Promise<unknown> = Promise.resolve();
const emit = () => listeners.forEach(fn => fn());
function serialize<T>(action: () => Promise<T>): Promise<T> {
  const result = queue.then(action); queue = result.catch(() => {}); return result;
}
async function persist(next: Snapshot) {
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
  snapshot = next; error = ''; emit();
}
export const store = {
  get: () => snapshot,
  hydrate() { return serialize(async()=>{
    try { const raw = await AsyncStorage.getItem(KEY); if (raw) snapshot = validateImport(JSON.parse(raw)); }
    catch { error = 'Your saved library could not be read. Export the stored data before resetting; it has not been overwritten.'; }
    snapshot={...snapshot}; ready = true; emit();
  });},
  status: () => ({ ready, error }),
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  mutate(kind: Kind, data: RecordData, id?: string, deleted = false) {
    return serialize(async () => {
      if (error) throw new Error(error);
      let next = edit(snapshot, kind, data, id, deleted);
      for (const award of earnedAwards(next, lineups)) next = edit(next, 'award', award);
      await persist(next);
    });
  },
  update(action: (s: Snapshot) => Snapshot) { return serialize(() => {if(error)throw new Error(error);return persist(action(snapshot));}); },
  resolve(id: string, choice: 'local' | 'remote') { return store.update(s => resolve(s, id, choice)); },
  async export() { await queue; return JSON.stringify(snapshot, null, 2); },
  async rawExport() { return await AsyncStorage.getItem(KEY) ?? JSON.stringify(snapshot); },
  import(raw: string) {
    const incoming = validateImport(JSON.parse(raw));
    return serialize(async () => {
      // Merge imports as new local changes, retaining existing records and tombstones.
      let next = snapshot;
      for (const r of Object.values(incoming.records)) {
        const existing = next.records[r.id];
        if (existing && existing.mutation !== r.mutation) {
          // Both versions survive as a conflict; no silent overwrite.
          next = { ...next, conflicts: { ...next.conflicts, [r.id]: { local: existing, remote: { ...r, version: existing.version } } } };
        } else if (!existing) next = edit(next, r.kind, r.data, r.id, r.deleted);
      }
      await persist(next);
    });
  },
  reset() { return serialize(() => persist(emptySnapshot())); },
  async sync(client: any, userId: string) {
    await queue;
    if (snapshot.owner && snapshot.owner !== userId) throw new Error('This device library belongs to another account. Export it and reset this device library before syncing a different account.');
    await store.update(s => ({ ...s, owner: userId }));
    const rows:CloudItem[]=[];
    for(let page=0;;page++){
      const response = await client.from('library_records').select('id,kind,data,version,mutation,deleted,updated').order('id').range(page*500,page*500+499);
      if (response.error) throw response.error;
      rows.push(...(response.data??[]));
      if((response.data??[]).length<500)break;
    }
    await store.update(s => mergeRemote(s, rows));
    const pending = Object.values(store.get().records).filter(r => r.pending && !store.get().conflicts[r.id]);
    for (const sent of pending) {
      const result = await client.rpc('write_library_record', { p_id: sent.id, p_kind: sent.kind, p_data: sent.data,
        p_expected_version: sent.version, p_mutation: sent.mutation, p_deleted: sent.deleted });
      if (result.error) throw result.error;
      if (result.data.status === 'conflict') {
        await store.update(s => ({ ...s, conflicts: { ...s.conflicts, [sent.id]: { local: s.records[sent.id], remote: result.data.record } } }));
      } else await store.update(s => acceptWrite(s, sent, result.data.record));
    }
  },
};
export function useLibrary() {
  const state = useSyncExternalStore(store.subscribe, store.get, store.get);
  return { state, ...store.status() };
}
export function tombstone(record: Item) { return store.mutate(record.kind, record.data, record.id, true); }
export function restoreCopy(record: Item) { return store.mutate(record.kind, record.data, uid(), false); }
