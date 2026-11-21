import {beforeAll,beforeEach,afterAll,describe,it,expect} from 'vitest';
import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs/promises';

let db: PGlite;
const a = '00000000-0000-0000-0000-000000000001';
const b = '00000000-0000-0000-0000-000000000002';

async function login(id: string, admin = false) {
  await db.exec(`reset role; select set_config('test.uid','${id}',false); select set_config('test.jwt','{"app_metadata":{"catalog_admin":${admin}}}',false); set role authenticated;`);
}
async function service() {
  await db.exec('reset role; set role service_role;');
}
async function write(
  id: string,
  version: number,
  mutation: string,
  data: Record<string, unknown> = {name: 'a'},
  kind = 'shelf',
) {
  return (await db.query<{result: any}>(
    `select public.write_library_record($1,$2,$3::jsonb,$4,$5,false) as result`,
    [id, kind, JSON.stringify(data), version, mutation],
  )).rows[0].result;
}
function catalogPayload(id: string) {
  return {
    id, name: 'Test Edition', brand: 'Test House', concentration: 'Eau de parfum',
    summary: 'An editorial test record.', family: 'Woody', notes: ['cedar'],
    noteStructure: 'key', sizes: [50, 100], color: '#334455',
    source: 'https://example.com/editorial/test', sourceStatus: 'editorial',
    packaging: 'Box', seasons: ['fall'], occasions: ['evening'],
  };
}
async function apply(state: {
  eventId: string; type?: string; userId: string | null; premium: boolean;
  expiresAt?: string | null; willRenew?: boolean; eventTimestamp?: number;
  environment?: string; productId?: string; outcome?: string;
}) {
  return (await db.query<{result: any}>(
    `select public.apply_entitlement_state(
      $1::text,$2::text,$3::uuid,$4::boolean,$5::timestamptz,$6::boolean,
      'revenuecat','PRODUCTION',$7::text,$8::bigint,$9::jsonb,$10::text
    ) as result`,
    [
      state.eventId, state.type ?? 'INITIAL_PURCHASE', state.userId, state.premium,
      state.expiresAt ?? null, state.willRenew ?? true, state.productId ?? 'plus.monthly',
      state.eventTimestamp ?? 1000, JSON.stringify({source: 'test'}), state.outcome ?? 'applied',
    ],
  )).rows[0].result;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values('${a}'),('${b}');
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
    create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('test.jwt',true),''),'{}')::jsonb$$;
    grant usage on schema auth,public to anon,authenticated,service_role;
    grant execute on function auth.uid(),auth.jwt() to anon,authenticated,service_role;
  `);
  for (const file of [
    'supabase/migrations/001_library.sql',
    'supabase/migrations/002_reject_null_revision.sql',
    'supabase/migrations/003_backend_hardening.sql',
    'supabase/migrations/004_catalog_discovery_and_submissions.sql',
    'supabase/migrations/005_collection_sharing.sql',
    'supabase/migrations/006_bottle_date_validation.sql',
  ]) {
    await db.exec(await fs.readFile(file, 'utf8'));
  }
}, 30000);

beforeEach(async () => {
  await db.exec(`
    reset role;
    select set_config('test.uid','',false);
    select set_config('test.jwt','{}',false);
    delete from public.collection_shares;
    delete from public.library_records;
    delete from public.entitlements;
    delete from public.billing_events;
    delete from public.entitlement_history;
    delete from public.account_deletion_receipts;
    delete from public.billing_erasure_queue;
    delete from public.catalog_submission_events;
    delete from public.catalog_submissions;
    delete from public.catalog;
    delete from public.catalog_revisions;
  `);
});

afterAll(async () => await db.close());

describe('incremental sync cursor', () => {
  it('pages by (updated, id) without duplicates and clamps the page size', async () => {
    await login(a);
    await write('page-a', 0, 'm-a', {name: 'A'});
    await write('page-b', 0, 'm-b', {name: 'B'});
    await write('page-c', 0, 'm-c', {name: 'C'});

    const first = await db.query<{id: string; updated: string}>(`select * from public.pull_library_records(null,null,2)`);
    expect(first.rows).toHaveLength(2);
    const firstIds = new Set(first.rows.map((row) => row.id));
    expect(firstIds.size).toBe(2);

    const last = first.rows[first.rows.length - 1];
    const second = await db.query<{id: string}>(
      `select * from public.pull_library_records($1,$2,2)`,
      [last.updated, last.id],
    );
    expect(second.rows).toHaveLength(1);
    expect(firstIds.has(second.rows[0].id)).toBe(false);

    const clamped = await db.query(`select * from public.pull_library_records(null,null,0)`);
    expect(clamped.rows).toHaveLength(1);
  });

  it('bounds a first pull with a server snapshot and leaves later edits for the delta', async () => {
    await login(a);
    await write('snap-a', 0, 'm-a', {name: 'A'});
    await write('snap-b', 0, 'm-b', {name: 'B'});
    const snapshot = await db.query<{at: string | Date}>(`select public.library_snapshot_at() as at`);
    const at = snapshot.rows[0].at;

    await db.exec('reset role;');
    await db.query(
      `update public.library_records set updated = $1::timestamptz + interval '1 minute' where id = $2`,
      [at, 'snap-b'],
    );
    await login(a);

    const bounded = await db.query<{id: string}>(`select * from public.pull_library_records(null,null,10,$1)`,[at]);
    expect(bounded.rows.map((row) => row.id)).toEqual(['snap-a']);
    const delta = await db.query<{id: string}>(`select * from public.pull_library_records($1,'',10)`,[at]);
    expect(delta.rows.map((row) => row.id)).toEqual(['snap-b']);
  });

  it('never returns another account through the cursor function', async () => {
    await login(a);
    await write('only-a', 0, 'm-a', {name: 'A'});
    await login(b);
    await write('only-b', 0, 'm-b', {name: 'B'});
    const rows = await db.query<{id: string}>(`select * from public.pull_library_records(null,null,50)`);
    expect(rows.rows.map((row) => row.id)).toEqual(['only-b']);
  });

  it('denies the cursor and export functions to anonymous callers', async () => {
    await db.exec(`reset role; select set_config('test.uid','',false); select set_config('test.jwt','{}',false); set role anon;`);
    await expect(db.query(`select * from public.pull_library_records(null,null,10)`)).rejects.toThrow();
    await expect(db.query(`select public.export_library()`)).rejects.toThrow();
  });
});

describe('portable export', () => {
  it('exports only the caller records and strips account ownership', async () => {
    await login(a);
    await write('export-a', 0, 'm-a', {name: 'A'});
    await login(b);
    await write('export-b', 0, 'm-b', {name: 'B'});

    await login(a);
    const result = await db.query<{result: any}>(`select public.export_library() as result`);
    const document = result.rows[0].result;
    expect(document.schema).toBe(1);
    expect(document.records).toHaveLength(1);
    expect(document.records[0].id).toBe('export-a');
    expect(document.records[0].user_id).toBeUndefined();
    expect(document.entitlement).toBeNull();
  });
});

describe('record integrity', () => {
  it('rejects impossible measurements and unknown formats', async () => {
    await login(a);
    const bottle = {fragranceId: 'fabulous', format: 'bottle', size: 100, remaining: 150, currency: 'USD', finished: false, packaging: 'Box'};
    await expect(write('bad-bottle', 0, 'm', bottle, 'bottle')).rejects.toThrow('remaining');
    await expect(write('bad-format', 0, 'm', {...bottle, remaining: 50, format: 'barrel'}, 'bottle')).rejects.toThrow('format');
  });

  it('accepts ISO purchase and opening dates and rejects malformed ones', async () => {
    await login(a);
    const bottle = {fragranceId: 'fabulous', format: 'bottle', size: 100, remaining: 50, currency: 'USD', finished: false, packaging: 'Box', purchased: '2025-03-03', opened: '2025-04-04'};
    const result = await write('dated-bottle', 0, 'm-date', bottle, 'bottle');
    expect(result.status).toBe('ok');
    await expect(write('bad-purchased', 0, 'm-bad-date', {...bottle, purchased: '2025-3-03'}, 'bottle')).rejects.toThrow('purchase date');
    await expect(write('bad-opened', 0, 'm-bad-date', {...bottle, opened: '04/04/2025'}, 'bottle')).rejects.toThrow('opening date');
  });

  it('accepts ISO wear dates and rejects malformed ones', async () => {
    await login(a);
    const wear = {fragranceId: 'fabulous', date: '2026-05-01', rating: 4, occasion: 'day', notes: 'test'};
    expect((await write('dated-wear', 0, 'm-wear', wear, 'wear')).status).toBe('ok');
    await expect(write('bad-wear', 0, 'm-wear-bad', {...wear, date: '2026-5-01'}, 'wear')).rejects.toThrow('date');
  });

  it('accepts a valid record and preserves the revision protocol', async () => {
    await login(a);
    const bottle = {fragranceId: 'fabulous', format: 'bottle', size: 100, remaining: 50, currency: 'USD', finished: false, packaging: 'Box'};
    const first = await write('good-bottle', 0, 'm-1', bottle, 'bottle');
    expect(first.status).toBe('ok');
    expect(first.record.version).toBe(1);
    expect((await write('good-bottle', 0, 'm-1', bottle, 'bottle')).record.version).toBe(1);
    const conflict = await write('good-bottle', 0, 'm-2', {...bottle, remaining: 40}, 'bottle');
    expect(conflict.status).toBe('conflict');
  });

  it('stops an account at the per-user ceiling without blocking tombstones', async () => {
    await db.exec(`
      insert into public.library_records(user_id,id,kind,data,mutation)
      select '${a}','bulk-'||g,'shelf','{"name":"bulk"}'::jsonb,'bulk-'||g
      from generate_series(1,10000) g
    `);
    await login(a);
    await expect(write('one-more', 0, 'm-new', {name: 'one more'})).rejects.toThrow('limit');
    const tombstone = await write('bulk-1', 1, 'm-delete', {name: 'bulk'});
    expect(tombstone.status).toBe('ok');
  });
});

describe('billing ledger and entitlement state', () => {
  it('is idempotent for retried webhook ids', async () => {
    await service();
    const first = await apply({eventId: 'evt-1', userId: a, premium: true, expiresAt: '2099-01-01T00:00:00Z'});
    expect(first.applied).toBe(true);
    const retry = await apply({eventId: 'evt-1', userId: a, premium: true, expiresAt: '2099-01-01T00:00:00Z'});
    expect(retry).toEqual({applied: false, reason: 'duplicate'});

    await login(a);
    const entitlement = await db.query<{premium: boolean; source: string; will_renew: boolean}>(
      'select premium,source,will_renew from public.entitlements where user_id=$1', [a],
    );
    expect(entitlement.rows[0]).toMatchObject({premium: true, source: 'revenuecat', will_renew: true});
    const history = await db.query(`select * from public.entitlement_history where user_id=$1`, [a]);
    expect(history.rows).toHaveLength(1);
  });

  it('ignores an out-of-order event instead of revoking newer access', async () => {
    await service();
    await apply({eventId: 'evt-new', userId: a, premium: true, expiresAt: '2099-01-01T00:00:00Z', eventTimestamp: 2000});
    const stale = await apply({eventId: 'evt-old', userId: a, premium: false, eventTimestamp: 1000});
    expect(stale.stale).toBe(true);

    await login(a);
    const entitlement = await db.query<{premium: boolean}>(`select premium from public.entitlements where user_id=$1`, [a]);
    expect(entitlement.rows[0].premium).toBe(true);
  });

  it('expires stale access deterministically and keeps an audit row', async () => {
    await service();
    await apply({eventId: 'evt-expired', userId: a, premium: true, expiresAt: '2020-01-01T00:00:00Z', eventTimestamp: 3000});
    const expired = await db.query<{expire_stale_entitlements: number}>(`select public.expire_stale_entitlements()`);
    expect(expired.rows[0].expire_stale_entitlements).toBe(1);

    await login(a);
    const entitlement = await db.query<{premium: boolean; revoked_at: string | null}>(`select premium,revoked_at from public.entitlements where user_id=$1`, [a]);
    expect(entitlement.rows[0].premium).toBe(false);
    expect(entitlement.rows[0].revoked_at).not.toBeNull();
    const history = await db.query(`select * from public.entitlement_history where user_id=$1`, [a]);
    expect(history.rows).toHaveLength(2);
  });

  it('revokes the source account on a transfer', async () => {
    await service();
    await apply({eventId: 'evt-grant-b', userId: b, premium: true, expiresAt: '2099-01-01T00:00:00Z'});
    const revoked = await db.query<{revoke_transferred_entitlement: boolean}>(
      `select public.revoke_transferred_entitlement($1,'evt-transfer')`, [b],
    );
    expect(revoked.rows[0].revoke_transferred_entitlement).toBe(true);
    await login(b);
    const entitlement = await db.query<{premium: boolean}>(`select premium from public.entitlements where user_id=$1`, [b]);
    expect(entitlement.rows[0].premium).toBe(false);
  });

  it('keeps the billing ledger server-only and entitlement history account-scoped', async () => {
    await service();
    await apply({eventId: 'evt-a', userId: a, premium: true});
    await apply({eventId: 'evt-b', userId: b, premium: true});

    await login(a);
    await expect(db.query(`select * from public.billing_events`)).rejects.toThrow();
    await expect(db.query(`select * from public.account_deletion_receipts`)).rejects.toThrow();
    const history = await db.query<{user_id: string}>(
      `select user_id from public.entitlement_history`,
    );
    expect(history.rows).toHaveLength(1);
    expect(history.rows[0].user_id).toBe(a);
  });
});

describe('catalog governance', () => {
  it('validates provenance and records an immutable revision on publish', async () => {
    await login(a, true);
    const payload = catalogPayload('governed');
    await db.query(`insert into public.catalog(id,payload,published) values($1,$2::jsonb,true)`, ['governed', JSON.stringify(payload)]);

    const row = await db.query<{published_at: string | null; published_by: string | null}>(
      `select published_at,published_by from public.catalog where id=$1`, ['governed'],
    );
    expect(row.rows[0].published_at).not.toBeNull();
    expect(row.rows[0].published_by).toBe(a);

    const revisions = await db.query<{action: string; actor: string}>(
      `select action,actor from public.catalog_revisions where catalog_id=$1 order by id`, ['governed'],
    );
    expect(revisions.rows).toHaveLength(1);
    expect(revisions.rows[0]).toMatchObject({action: 'insert', actor: a});

    await db.query(`update public.catalog set published=false where id=$1`, ['governed']);
    const updated = await db.query(`select * from public.catalog_revisions where catalog_id=$1`, ['governed']);
    expect(updated.rows).toHaveLength(2);
  });

  it('rejects an HTTP source, a model without rights, and malformed notes', async () => {
    await login(a, true);
    const payload = catalogPayload('invalid');
    await expect(db.query(
      `insert into public.catalog(id,payload,published) values($1,$2::jsonb,false)`,
      ['invalid', JSON.stringify({...payload, source: 'http://example.com'})],
    )).rejects.toThrow('HTTPS');
    await expect(db.query(
      `insert into public.catalog(id,payload,published) values($1,$2::jsonb,false)`,
      ['invalid', JSON.stringify({...payload, modelUrl: 'https://example.com/model.glb'})],
    )).rejects.toThrow('rights');
    await expect(db.query(
      `insert into public.catalog(id,payload,published) values($1,$2::jsonb,false)`,
      ['invalid', JSON.stringify({...payload, notes: [42]})],
    )).rejects.toThrow('notes');
  });

  it('shows catalog history only to catalog administrators', async () => {
    await login(a, true);
    await db.query(
      `insert into public.catalog(id,payload,published) values($1,$2::jsonb,true)`,
      ['history', JSON.stringify(catalogPayload('history'))],
    );
    const adminRows = await db.query(`select * from public.catalog_revisions`);
    expect(adminRows.rows).toHaveLength(1);

    await login(a, false);
    const ordinaryRows = await db.query(`select * from public.catalog_revisions`);
    expect(ordinaryRows.rows).toHaveLength(0);
  });
});
