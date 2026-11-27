export type Format = 'bottle' | 'sample' | 'decant';
export type Fragrance = {
  id: string; name: string; brand: string; concentration: string; year?: number;
  summary: string; family: string; notes: string[]; noteStructure: 'key' | 'pyramid';
  pyramid?: { top: string[]; heart: string[]; base: string[] };
  sizes: number[]; perfumer?: string; color: string; source: string;
  sourceStatus: 'brand' | 'editorial' | 'private' | 'study'; model?: string; modelUrl?: string; modelRights?: string;
  packaging: string; seasons: string[]; occasions: string[];
};
// An item is one physical object: a bottle, a backup, a decant or a sample.
// batch, acquiredFrom and opened are optional so existing libraries stay valid.
export type Bottle = { fragranceId: string; format: Format; size: number; remaining: number; price?: number; currency: string; purchased?: string; shelfId?: string; finished: boolean; packaging: string; batch?: string; acquiredFrom?: string; opened?: string };
export type Wear = { fragranceId: string; date: string; rating: number; occasion: string; notes: string; longevity?: number; projection?: string; trail?: string };
export type ListEntry = { fragranceId: string; status: 'wishlist' | 'sampling' | 'tested'; notes?: string; decision?: 'undecided' | 'buy' | 'pass'; rating?: number };
export type Award = { title: string; path: 'collector' | 'explorer'; earned: string; lineupId: string; qualifyingIds: string[] };
export type Kind = 'bottle' | 'wear' | 'list' | 'shelf' | 'fragrance' | 'award' | 'preference';
export type RecordData = Bottle | Wear | ListEntry | Fragrance | Award | { name: string } | { theme: string; dislikedNotes: string[]; reducedMotion: boolean };
export type Item = { id: string; kind: Kind; data: RecordData; version: number; mutation: string; pending: boolean; deleted: boolean; updated: string };
export type CloudItem = { id: string; kind: Kind; data: RecordData; version: number; mutation: string; deleted: boolean; updated: string };
export type Conflict = { local: Item; remote: CloudItem };
export type Snapshot = { schema: 1; records: Record<string, Item>; conflicts: Record<string, Conflict>; owner?: string; resolvedHistory?: Conflict[] };
export const emptySnapshot = (): Snapshot => ({ schema: 1, records: {}, conflicts: {} });
export const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
export function isFragrance(value:unknown):value is Fragrance{
  if(!value||typeof value!=='object')return false;
  const f=value as Fragrance;
  return ['id','name','brand','concentration','summary','family','color','source','packaging'].every(k=>typeof (f as any)[k]==='string')
    &&[f.notes,f.seasons,f.occasions].every(a=>Array.isArray(a)&&a.every(n=>typeof n==='string'))
    &&Array.isArray(f.sizes)&&f.sizes.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>0)
    &&['key','pyramid'].includes(f.noteStructure)&&['brand','editorial','private','study'].includes(f.sourceStatus)
    &&(f.noteStructure!=='pyramid'||!!f.pyramid&&[f.pyramid.top,f.pyramid.heart,f.pyramid.base].every(a=>Array.isArray(a)&&a.every(n=>typeof n==='string')));
}
export function items<T extends RecordData>(s: Snapshot, kind: Kind): (T & { id: string })[] {
  return Object.values(s.records).filter(r => r.kind === kind && !r.deleted).map(r => ({ ...r.data as T, id: r.id }));
}
export function edit(s: Snapshot, kind: Kind, data: RecordData, id = uid(), deleted = false): Snapshot {
  const existing = s.records[id];
  return { ...s, records: { ...s.records, [id]: { id, kind, data, version: existing?.version ?? 0,
    mutation: uid(), pending: true, deleted, updated: new Date().toISOString() } } };
}
export function mergeRemote(s: Snapshot, rows: CloudItem[]): Snapshot {
  const next: Snapshot = { ...s, records: { ...s.records }, conflicts: { ...s.conflicts } };
  for (const remote of rows) {
    const local = next.records[remote.id];
    if (!local || !local.pending) {
      next.records[remote.id] = { ...remote, pending: false };
      delete next.conflicts[remote.id];
    } else if (local.mutation === remote.mutation) {
      next.records[remote.id] = { ...remote, pending: false };
      delete next.conflicts[remote.id];
    } else if (local.version !== remote.version) next.conflicts[remote.id] = { local, remote };
  }
  return next;
}
export function acceptWrite(s: Snapshot, sent: Item, remote: CloudItem): Snapshot {
  const current = s.records[sent.id];
  if (!current) return s;
  const changedWhileSending = current.mutation !== sent.mutation;
  return { ...s, records: { ...s.records, [sent.id]: changedWhileSending
    ? { ...current, version: remote.version }
    : { ...remote, pending: false } } };
}
export function resolve(s: Snapshot, id: string, choice: 'local' | 'remote'): Snapshot {
  const conflict = s.conflicts[id];
  if (!conflict) return s;
  const conflicts = { ...s.conflicts }; delete conflicts[id];
  const current = s.records[id] ?? conflict.local;
  return { ...s, conflicts, resolvedHistory:[...(s.resolvedHistory??[]),conflict], records: { ...s.records, [id]: choice === 'remote'
    ? { ...conflict.remote, pending: false }
    : { ...current, version: conflict.remote.version, mutation: uid(), pending: true } } };
}
export type Lineup = { id: string; brand: string; title: string; date: string; ids: string[] };
export function progress(s: Snapshot, lineup: Lineup) {
  const bottles = items<Bottle>(s, 'bottle');
  const wears = items<Wear>(s, 'wear');
  const lists = items<ListEntry>(s, 'list');
  const owned = new Set(bottles.filter(b => b.format === 'bottle' && !b.finished && b.remaining > 0).map(b => b.fragranceId));
  const explored = new Set([...bottles.map(b => b.fragranceId), ...wears.map(w => w.fragranceId), ...lists.filter(l => l.status === 'tested').map(l => l.fragranceId)]);
  return { owned: lineup.ids.filter(id => owned.has(id)).length, explored: lineup.ids.filter(id => explored.has(id)).length, total: lineup.ids.length };
}
export function earnedAwards(s: Snapshot, lineups: Lineup[]): Award[] {
  const awarded = new Set(items<Award>(s, 'award').map(a => a.lineupId + a.path));
  const result: Award[] = [];
  for (const lineup of lineups) {
    const p = progress(s, lineup);
    for (const path of ['collector', 'explorer'] as const) {
      if (p.total > 0 && (path === 'collector' ? p.owned : p.explored) === p.total && !awarded.has(lineup.id + path))
        result.push({ title: `${lineup.title} ${path === 'collector' ? 'collected' : 'explored'}`, path, earned: new Date().toISOString(), lineupId: lineup.id, qualifyingIds: [...lineup.ids] });
    }
  }
  const wears = items<Wear>(s, 'wear');
  if (wears.length >= 5 && !awarded.has('five-wearsexplorer')) result.push({ title: 'Five moments, recorded', path: 'explorer', earned: new Date().toISOString(), lineupId: 'five-wears', qualifyingIds: [...new Set(wears.map(w => w.fragranceId))] });
  return result;
}
export function recommendations(s: Snapshot, catalog: Fragrance[], disliked: string[] = []) {
  const wears = items<Wear>(s, 'wear').filter(w => w.rating >= 4);
  const tested = items<ListEntry>(s, 'list').filter(l => (l.rating ?? 0) >= 4);
  const liked = catalog.filter(f => wears.some(w => w.fragranceId === f.id) || tested.some(l => l.fragranceId === f.id));
  const notes = new Set(liked.flatMap(f => f.notes));
  const families = new Set(liked.map(f => f.family));
  const owned = new Set(items<Bottle>(s, 'bottle').filter(b => !b.finished).map(b => b.fragranceId));
  return catalog.filter(f => !owned.has(f.id) && !f.notes.some(n => disliked.includes(n))).map(f => {
    const overlap = f.notes.filter(n => notes.has(n));
    const score = overlap.length * 2 + (families.has(f.family) ? 1 : 0);
    return { fragrance: f, score, reason: overlap.length ? `Shares ${overlap.slice(0, 2).join(' and ').toLowerCase()} with scents you rated highly.` : families.has(f.family) ? `Explores the ${f.family.toLowerCase()} family you enjoy.` : 'A different scent family to consider sampling.' };
  }).sort((a, b) => b.score - a.score).slice(0, 4);
}
export function validateImport(raw: unknown): Snapshot {
  if (!raw || typeof raw !== 'object') throw new Error('Choose a Scent Library JSON backup.');
  const value = raw as Snapshot;
  if (value.schema !== 1 || !value.records || Array.isArray(value.records) || typeof value.records !== 'object') throw new Error('This backup version is not supported.');
  const kinds: Kind[] = ['bottle', 'wear', 'list', 'shelf', 'fragrance', 'award', 'preference'];
  for (const [id, r] of Object.entries(value.records)) {
    if (!r || r.id !== id || !kinds.includes(r.kind) || !r.data || typeof r.data !== 'object' || !Number.isInteger(r.version) || r.version < 0 || typeof r.mutation !== 'string' || typeof r.deleted !== 'boolean') throw new Error('The backup contains an invalid record.');
    const d = r.data as Record<string, unknown>;
    if (['bottle', 'wear', 'list'].includes(r.kind) && typeof d.fragranceId !== 'string') throw new Error('A fragrance reference is missing.');
    if (r.kind === 'bottle' && (!['bottle','sample','decant'].includes(d.format as string) || typeof d.size !== 'number' || d.size <= 0 || typeof d.remaining !== 'number' || d.remaining < 0 || d.remaining > 100)) throw new Error('A bottle has invalid measurements.');
    if (r.kind === 'bottle' && (d.batch !== undefined && (typeof d.batch !== 'string' || d.batch.length > 60)
      || d.acquiredFrom !== undefined && (typeof d.acquiredFrom !== 'string' || d.acquiredFrom.length > 60)
      || d.opened !== undefined && (typeof d.opened !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.opened) || Number.isNaN(Date.parse(d.opened))))) throw new Error('A bottle has an invalid batch, source or opening date.');
    if (r.kind === 'wear' && (typeof d.date !== 'string' || Number.isNaN(Date.parse(d.date)) || typeof d.rating !== 'number' || d.rating < 1 || d.rating > 5)) throw new Error('A diary entry is invalid.');
    if (r.kind === 'list' && !['wishlist','sampling','tested'].includes(d.status as string)) throw new Error('A list status is invalid.');
    if (r.kind === 'fragrance' && !isFragrance(r.data)) throw new Error('A custom fragrance is invalid.');
    if(r.kind==='shelf'&&typeof d.name!=='string')throw new Error('A shelf name is invalid.');
    if(r.kind==='award'&&(!Array.isArray(d.qualifyingIds)||!['collector','explorer'].includes(d.path as string)||typeof d.earned!=='string'||typeof d.title!=='string'))throw new Error('An achievement is invalid.');
    if(r.kind==='preference'&&(!Array.isArray(d.dislikedNotes)||typeof d.theme!=='string'||typeof d.reducedMotion!=='boolean'))throw new Error('Preferences are invalid.');
  }
  return { ...value, conflicts: value.conflicts ?? {} };
}
