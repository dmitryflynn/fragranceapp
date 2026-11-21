import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { Snapshot, emptySnapshot, edit, Kind, RecordData, mergeRemote, resolve, acceptWrite, validateImport, earnedAwards, Item,CloudItem } from './domain';
import { lineups } from './catalog';

const KEY = 'scent-library.v1';
let snapshot = emptySnapshot();
let ready = false;
let error = '';
const listeners = new Set<() => void>();
let queue: Promise<unknown> = Promise.resolve();
const emit = () => listeners.forEach(fn => fn());
type SyncCursor = { updated: string; id: string };
const cursorKey = (userId: string) => `scent.sync.cursor.v1.${userId}`;

function isNewer(row: CloudItem, cursor: SyncCursor): boolean {
  const rowTime = Date.parse(row.updated);
  const cursorTime = Date.parse(cursor.updated);
  if (Number.isFinite(rowTime) && Number.isFinite(cursorTime)) {
    return rowTime > cursorTime || (rowTime === cursorTime && row.id > cursor.id);
  }
  return row.updated > cursor.updated || (row.updated === cursor.updated && row.id > cursor.id);
}

function pickCursor(rows: CloudItem[], current: SyncCursor | null): SyncCursor | null {
  let cursor = current;
  for (const row of rows) {
    if (!cursor || isNewer(row, cursor)) cursor = { updated: row.updated, id: row.id };
  }
  return cursor;
}

async function readCursor(userId: string): Promise<SyncCursor | null> {
  try {
    const raw = await AsyncStorage.getItem(cursorKey(userId));
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (value && typeof value.updated === 'string' && typeof value.id === 'string') return value;
  } catch {
    // A corrupt cursor is equivalent to a first sync; a full pull is safe.
  }
  return null;
}

function missingPullFunction(error: unknown): boolean {
  const value = error as { code?: string; message?: string } | null;
  return value?.code === 'PGRST202' || /could not find the function|schema cache/i.test(value?.message ?? '');
}

async function pullChanges(client: any, userId: string): Promise<{ rows: CloudItem[]; cursor: SyncCursor | null }> {
  const existing = await readCursor(userId);
  const rows: CloudItem[] = [];
  if (existing) {
    let after = existing;
    for (let page = 0; page < 2000; page += 1) {
      const response = await client.rpc('pull_library_records', {
        p_after_updated: after.updated, p_after_id: after.id, p_limit: 500,
      });
      if (response.error) {
        if (!missingPullFunction(response.error)) throw response.error;
        rows.length = 0;
        break;
      }
      const data = (response.data ?? []) as CloudItem[];
      rows.push(...data);
      if (data.length < 500) return { rows, cursor: data.length ? { updated: data[data.length - 1].updated, id: data[data.length - 1].id } : existing };
      after = { updated: data[data.length - 1].updated, id: data[data.length - 1].id };
      if (page === 1999) return { rows, cursor: after };
    }
  }

  // First sync: prefer a server snapshot so an edit between pages cannot be
  // missed. If the snapshot RPC is absent, fall back to the older full pull.
  rows.length = 0;
  let snapshot: string | null = null;
  try {
    const response = await client.rpc('library_snapshot_at');
    if (response && !response.error && typeof response.data === 'string') snapshot = response.data;
  } catch {
    // Older schema; the PostgREST fallback below remains valid.
  }
  if (snapshot) {
    let after: SyncCursor | null = null;
    for (let page = 0; page < 2000; page += 1) {
      const response = await client.rpc('pull_library_records', {
        p_after_updated: after?.updated ?? null,
        p_after_id: after?.id ?? null,
        p_limit: 500,
        p_as_of: snapshot,
      });
      if (response.error) throw response.error;
      const data = (response.data ?? []) as CloudItem[];
      rows.push(...data);
      if (data.length < 500) return { rows, cursor: { updated: snapshot, id: '' } };
      after = { updated: data[data.length - 1].updated, id: data[data.length - 1].id };
      if (page === 1999) return { rows, cursor: { updated: snapshot, id: '' } };
    }
  }

  // Older server that has not received migration 003 yet.
  rows.length = 0;
  for (let page = 0; ; page += 1) {
    const response = await client.from('library_records')
      .select('id,kind,data,version,mutation,deleted,updated')
      .order('id')
      .range(page * 500, page * 500 + 499);
    if (response.error) throw response.error;
    const data = (response.data ?? []) as CloudItem[];
    rows.push(...data);
    if (data.length < 500) break;
  }
  return { rows, cursor: pickCursor(rows, null) };
}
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
  reset() {
    return serialize(async () => {
      const owner = snapshot.owner;
      if (owner) await AsyncStorage.removeItem(cursorKey(owner));
      await persist(emptySnapshot());
    });
  },
  async sync(client: any, userId: string) {
    await queue;
    if (snapshot.owner && snapshot.owner !== userId) throw new Error('This device library belongs to another account. Export it and reset this device library before syncing a different account.');
    await store.update(s => ({ ...s, owner: userId }));
    const pulled = await pullChanges(client, userId);
    await store.update(s => mergeRemote(s, pulled.rows));
    if (pulled.cursor) await AsyncStorage.setItem(cursorKey(userId), JSON.stringify(pulled.cursor));
    else await AsyncStorage.removeItem(cursorKey(userId));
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
