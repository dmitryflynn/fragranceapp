import {beforeAll, beforeEach, afterAll, describe, it, expect} from 'vitest';
import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs/promises';

let db: PGlite;
const a = '00000000-0000-0000-0000-000000000001';
const b = '00000000-0000-0000-0000-000000000002';
const c = '00000000-0000-0000-0000-000000000003';

async function login(id: string) {
  await db.exec(`
    reset role;
    select set_config('test.uid','${id}',false);
    select set_config('test.jwt','{}',false);
    set role authenticated;
  `);
}

async function anonymous() {
  await db.exec(`
    reset role;
    select set_config('test.uid','',false);
    select set_config('test.jwt','{}',false);
    set role anon;
  `);
}

async function service() {
  await db.exec('reset role; select set_config(\'test.uid\',\'\',false); select set_config(\'test.jwt\',\'{}\',false);');
}

function fragrance(id: string, name = 'Private Cedar') {
  return {
    id,
    name,
    brand: 'Private House',
    concentration: 'Eau de parfum',
    summary: 'A private reference.',
    family: 'Woody',
    notes: ['cedar', 'musk'],
    noteStructure: 'key',
    sizes: [50, 100],
    color: '#334455',
    source: 'https://example.com/private',
    sourceStatus: 'private',
    packaging: 'Box',
    seasons: ['fall'],
    occasions: ['evening'],
  };
}

function bottle(fragranceId: string, shelfId?: string, overrides: Record<string, unknown> = {}) {
  return {
    fragranceId,
    format: 'bottle',
    size: 100,
    remaining: 75,
    price: 120,
    currency: 'USD',
    purchased: '2025-01-01',
    ...(shelfId ? {shelfId} : {}),
    finished: false,
    packaging: 'Box',
    batch: 'SECRET-BATCH',
    acquiredFrom: 'Gift',
    opened: '2025-02-01',
    ...overrides,
  };
}

function catalogPayload() {
  return {
    id: 'catalog-x',
    name: 'Catalog Cedar',
    brand: 'Catalog House',
    concentration: 'Eau de parfum',
    summary: 'A published catalog entry.',
    family: 'Woody',
    notes: ['cedar'],
    noteStructure: 'key',
    sizes: [50],
    color: '#556677',
    source: 'https://example.com/catalog-x',
    sourceStatus: 'editorial',
    packaging: 'Box',
    seasons: ['fall'],
    occasions: ['evening'],
  };
}

async function write(id: string, kind: string, data: Record<string, unknown>, version = 0) {
  const result = await db.query<{result: any}>(
    'select public.write_library_record($1,$2,$3::jsonb,$4,$5,false) as result',
    [id, kind, JSON.stringify(data), version, `m-${id}-${version}`],
  );
  return result.rows[0].result;
}

async function insertCatalog() {
  await service();
  await db.query(
    'insert into public.catalog(id,payload,published) values($1,$2::jsonb,true)',
    ['catalog-x', JSON.stringify(catalogPayload())],
  );
}

async function seedOwner(prefix: string, owner: string) {
  await login(owner);
  await write(`${prefix}-fr`, 'fragrance', fragrance(`${prefix}-fr`, `${prefix} Cedar`));
  await write(`${prefix}-shelf`, 'shelf', {name: `${prefix} shelf`});
  await write(`${prefix}-bottle`, 'bottle', bottle(`${prefix}-fr`, `${prefix}-shelf`));
}

async function createShare(
  scope = 'collection',
  shelfId: string | null = null,
  title: string | null = null,
  days = 30,
) {
  const result = await db.query<{result: any}>(
    'select public.create_collection_share($1,$2,$3,$4) as result',
    [scope, shelfId, title, days],
  );
  return result.rows[0].result;
}

async function getShare(token: string) {
  const result = await db.query<{result: any}>(
    'select public.get_collection_share($1) as result',
    [token],
  );
  return result.rows[0].result;
}

async function listShares() {
  const result = await db.query<any>('select * from public.list_collection_shares()');
  return result.rows;
}

async function revokeShare(id: string) {
  const result = await db.query<{revoke_collection_share: boolean}>(
    'select public.revoke_collection_share($1) as revoke_collection_share',
    [id],
  );
  return result.rows[0].revoke_collection_share;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values('${a}'),('${b}'),('${c}');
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
    delete from public.catalog;
    delete from public.catalog_revisions;
  `);
});

afterAll(async () => await db.close());

describe('collection sharing', () => {
  it('creates a minimised snapshot that an anonymous visitor can redeem', async () => {
    await insertCatalog();
    await seedOwner('a', a);
    await login(a);
    await write('a-bottle-two', 'bottle', bottle('catalog-x'));

    const created = await createShare('collection', null, 'Evening rotation', 7);
    expect(created.token).toMatch(/^[0-9a-f]{64}$/);
    expect(created.scope).toBe('collection');
    expect(created.title).toBe('Evening rotation');
    expect(created.itemCount).toBe(2);

    await anonymous();
    const result = await getShare(created.token);
    expect(result.available).toBe(true);
    expect(result.share).toMatchObject({
      schema: 1,
      title: 'Evening rotation',
      scope: 'collection',
      itemCount: 2,
    });
    expect(result.share.items).toHaveLength(2);
    expect(result.share.ownerId).toBeUndefined();
    expect(result.share.userId).toBeUndefined();

    const serialized = JSON.stringify(result.share);
    expect(serialized).not.toContain('SECRET-BATCH');
    expect(serialized).not.toContain('2025-01-01');
    expect(serialized).not.toContain('"price"');
    expect(serialized).not.toContain('"shelfId"');
    expect(serialized).not.toContain(a);
    expect(serialized).not.toContain('@');

    const privateItem = result.share.items.find((item: any) => item.fragranceId === 'a-fr');
    expect(Object.keys(privateItem).sort()).toEqual([
      'brand', 'color', 'concentration', 'family', 'finished', 'format',
      'fragranceId', 'name', 'notes', 'packaging', 'remaining', 'size',
    ]);
    expect(privateItem).toMatchObject({
      name: 'a Cedar', brand: 'Private House', format: 'bottle', size: 100,
      remaining: 75, finished: false,
    });
    const catalogItem = result.share.items.find((item: any) => item.fragranceId === 'catalog-x');
    expect(catalogItem).toMatchObject({name: 'Catalog Cedar', brand: 'Catalog House'});

    await login(a);
    const shares = await listShares();
    expect(shares).toHaveLength(1);
    expect(shares[0].view_count).toBe(1);
    expect(shares[0].last_viewed_at).not.toBeNull();
    expect(shares[0].token).toBeUndefined();
    expect(shares[0].token_hash).toBeUndefined();
  });

  it('rejects anonymous owners and direct table access but allows public redemption', async () => {
    await anonymous();
    await expect(createShare()).rejects.toThrow(/permission denied/i);
    await expect(listShares()).rejects.toThrow(/permission denied/i);
    await expect(revokeShare('00000000-0000-0000-0000-000000000001')).rejects.toThrow(/permission denied/i);
    await expect(db.query('select * from public.collection_shares')).rejects.toThrow(/permission denied/i);

    expect((await getShare('')).available).toBe(false);
    expect((await getShare('not-a-token')).available).toBe(false);
    expect((await getShare('a'.repeat(63))).available).toBe(false);
    expect((await getShare('a'.repeat(64))).available).toBe(false);
  });

  it('validates scope, expiry, title, shelf ownership and empty collections', async () => {
    await login(c);
    await expect(createShare()).rejects.toThrow(/no bottles/i);

    await seedOwner('a', a);
    await login(a);
    await expect(createShare('profile')).rejects.toThrow(/scope/i);
    await expect(createShare('collection', null, null, 0)).rejects.toThrow(/expiry/i);
    await expect(createShare('collection', null, null, 366)).rejects.toThrow(/expiry/i);
    await expect(createShare('collection', null, 'x'.repeat(81))).rejects.toThrow(/title/i);
    await expect(createShare('collection', null, 'line\nbreak')).rejects.toThrow(/title/i);
    await expect(createShare('shelf', 'missing-shelf')).rejects.toThrow(/shelf/i);

    await write('empty-shelf', 'shelf', {name: 'Empty'});
    await expect(createShare('shelf', 'empty-shelf')).rejects.toThrow(/no bottles/i);

    await seedOwner('b', b);
    await login(a);
    await expect(createShare('shelf', 'b-shelf')).rejects.toThrow(/shelf/i);
  });

  it('defaults the title from the shelf and includes only bottles on that shelf', async () => {
    await seedOwner('a', a);
    await login(a);
    await write('a-bottle-loose', 'bottle', bottle('a-fr'));

    const created = await createShare('shelf', 'a-shelf');
    expect(created.title).toBe('a shelf');
    expect(created.scope).toBe('shelf');
    expect(created.itemCount).toBe(1);

    await anonymous();
    const result = await getShare(created.token);
    expect(result.share.items).toHaveLength(1);
    expect(result.share.items[0].fragranceId).toBe('a-fr');
  });

  it('isolates owners across creation, listing and revocation', async () => {
    await seedOwner('a', a);
    await login(a);
    const aShare = await createShare('collection', null, 'A only');

    await seedOwner('b', b);
    const bShares = await listShares();
    expect(bShares).toHaveLength(0);

    const revoked = await revokeShare(aShare.id);
    expect(revoked).toBe(false);

    await login(a);
    const aShares = await listShares();
    expect(aShares).toHaveLength(1);
    expect(aShares[0].revoked_at).toBeNull();

    await login(b);
    await expect(createShare('shelf', 'a-shelf')).rejects.toThrow(/shelf/i);
    await expect(db.query('select * from public.collection_shares')).rejects.toThrow(/permission denied/i);
  });

  it('revokes immediately, clears the snapshot and nulls the stored token hash', async () => {
    await seedOwner('a', a);
    await login(a);
    const created = await createShare();

    await anonymous();
    expect((await getShare(created.token)).available).toBe(true);

    await login(a);
    expect(await revokeShare(created.id)).toBe(true);
    expect(await revokeShare(created.id)).toBe(false);

    await anonymous();
    expect((await getShare(created.token)).available).toBe(false);

    await service();
    const row = await db.query<any>(
      'select token_hash,snapshot,revoked_at,view_count from public.collection_shares where id=$1',
      [created.id],
    );
    expect(row.rows[0].token_hash).toBeNull();
    expect(row.rows[0].snapshot).toEqual({});
    expect(row.rows[0].revoked_at).not.toBeNull();
    expect(row.rows[0].view_count).toBe(1);
  });

  it('treats expired links as unavailable without changing the stored snapshot', async () => {
    await seedOwner('a', a);
    await login(a);
    const created = await createShare();

    await service();
    const before = await db.query<any>(
      'select snapshot from public.collection_shares where id=$1',
      [created.id],
    );
    await db.query(
      `update public.collection_shares
       set created_at = now() - interval '2 days', expires_at = now() - interval '1 day'
       where id = $1`,
      [created.id],
    );

    await anonymous();
    expect((await getShare(created.token)).available).toBe(false);

    await login(a);
    const shares = await listShares();
    expect(shares[0].revoked_at).toBeNull();
    expect(shares[0].expires_at).not.toBeNull();

    await service();
    const after = await db.query<any>(
      'select snapshot from public.collection_shares where id=$1',
      [created.id],
    );
    expect(after.rows[0].snapshot).toEqual(before.rows[0].snapshot);
  });

  it('keeps the shared snapshot unchanged when the owner edits the bottle later', async () => {
    await seedOwner('a', a);
    await login(a);
    const created = await createShare();

    await write('a-bottle', 'bottle', bottle('a-fr', 'a-shelf', {
      remaining: 5,
      price: 999,
      batch: 'CHANGED',
    }), 1);

    await anonymous();
    const result = await getShare(created.token);
    expect(result.share.items[0].remaining).toBe(75);
    expect(JSON.stringify(result.share)).not.toContain('999');
    expect(JSON.stringify(result.share)).not.toContain('CHANGED');
  });

  it('caps daily creation at 50 even when no active link remains', async () => {
    await seedOwner('a', a);
    await service();
    await db.exec(`
      insert into public.collection_shares(owner_id, token_hash, scope, title, snapshot, item_count, expires_at, revoked_at)
      select '${a}', null, 'collection', 'Churn ' || g, '{}'::jsonb, 1,
        now() + interval '1 day', now()
      from generate_series(1, 50) g
    `);

    await login(a);
    await expect(createShare()).rejects.toThrow(/Daily share limit/i);
  });

  it('purges only links past the retention window', async () => {
    await seedOwner('a', a);
    await service();
    await db.exec(`
      insert into public.collection_shares(owner_id, token_hash, scope, title, snapshot, item_count, created_at, expires_at)
      values
        ('${a}', null, 'collection', 'Old', '{}'::jsonb, 1,
          now() - interval '60 days', now() - interval '59 days'),
        ('${a}', encode(sha256(convert_to('keep-token', 'UTF8')), 'hex'), 'collection', 'Keep', '{}'::jsonb, 1,
          now(), now() + interval '1 day')
    `);

    await db.exec('set role service_role;');
    const purged = await db.query<{purge_collection_shares: number}>(
      'select public.purge_collection_shares(30) as purge_collection_shares',
    );
    expect(purged.rows[0].purge_collection_shares).toBe(1);
    await expect(db.query('select public.purge_collection_shares(0)')).rejects.toThrow(/Retention/i);

    await service();
    const remaining = await db.query<{count: number}>(
      'select count(*)::int as count from public.collection_shares',
    );
    expect(remaining.rows[0].count).toBe(1);
  });

  it('caps active links at 25 while allowing a revoked slot to be reused', async () => {
    await seedOwner('a', a);
    await service();
    await db.exec(`
      insert into public.collection_shares(owner_id, token_hash, scope, title, snapshot, item_count, expires_at)
      select '${a}', encode(sha256(convert_to('seed-token-' || g, 'UTF8')), 'hex'),
        'collection', 'Seed ' || g, '{}'::jsonb, 1, now() + interval '1 day'
      from generate_series(1, 25) g
    `);

    await login(a);
    await expect(createShare()).rejects.toThrow(/limit/i);

    await service();
    await db.query(
      `update public.collection_shares
       set revoked_at = now(), token_hash = null, snapshot = '{}'::jsonb
       where id = (select id from public.collection_shares where owner_id=$1 limit 1)`,
      [a],
    );

    await login(a);
    const created = await createShare();
    expect(created.itemCount).toBe(1);
  });
});
