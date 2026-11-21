import {beforeAll, beforeEach, afterAll, describe, it, expect} from 'vitest';
import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs/promises';

let db: PGlite;
const a = '00000000-0000-0000-0000-000000000001';
const b = '00000000-0000-0000-0000-000000000002';

async function login(id: string, admin = false) {
  await db.exec(`
    reset role;
    select set_config('test.uid','${id}',false);
    select set_config('test.jwt','{"app_metadata":{"catalog_admin":${admin}}}',false);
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

function entry(overrides: Record<string, unknown> = {}) {
  return {
    id: 'amber-nuit',
    name: 'Amber Nuit',
    brand: 'Test House',
    concentration: 'Eau de parfum',
    summary: 'A warm resinous amber.',
    family: 'Amber',
    notes: ['amber', 'vanilla'],
    noteStructure: 'key',
    sizes: [50, 100],
    color: '#7a4b2a',
    source: 'https://example.com/amber-nuit',
    sourceStatus: 'editorial',
    packaging: 'Box',
    seasons: ['winter'],
    occasions: ['evening'],
    ...overrides,
  };
}

async function insertCatalog(payload: Record<string, unknown>, published = true) {
  await db.query('insert into public.catalog(id,payload,published) values ($1,$2::jsonb,$3)', [
    payload.id,
    JSON.stringify(payload),
    published,
  ]);
}

async function search(term: string | null, family: string | null = null, limit = 24, offset = 0) {
  const result = await db.query<any>('select * from public.search_catalog($1,$2,$3,$4)', [
    term,
    family,
    limit,
    offset,
  ]);
  return result.rows;
}

async function submit(payload: Record<string, unknown>, message: string | null = null) {
  const result = await db.query<{result: any}>(
    'select public.submit_catalog_entry($1::jsonb,$2) as result',
    [JSON.stringify(payload), message],
  );
  return result.rows[0].result;
}

async function review(
  id: string,
  decision: string,
  note: string | null = null,
  payload: Record<string, unknown> | null = null,
) {
  const result = await db.query<{result: any}>(
    'select public.review_catalog_submission($1,$2,$3,$4::jsonb) as result',
    [id, decision, note, payload ? JSON.stringify(payload) : null],
  );
  return result.rows[0].result;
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
    delete from public.catalog_submission_events;
    delete from public.catalog_submissions;
    delete from public.catalog;
    delete from public.catalog_revisions;
  `);
});

afterAll(async () => await db.close());

describe('catalog search', () => {
  it('ranks a name match above a summary-only match and hides drafts', async () => {
    await insertCatalog(entry());
    await insertCatalog(entry({
      id: 'daylight', name: 'Daylight', brand: 'Other House', family: 'Citrus',
      summary: 'An amber chypre for daylight.', notes: ['bergamot'],
    }));
    await insertCatalog(entry({id: 'hidden-amber', name: 'Hidden Amber'}), false);

    await anonymous();
    const rows = await search('amber');
    const ids = rows.map((row) => row.id);

    expect(ids).toContain('amber-nuit');
    expect(ids).toContain('daylight');
    expect(ids).not.toContain('hidden-amber');
    expect(Number(rows[0].rank)).toBeGreaterThan(Number(rows[1].rank));
    expect(rows[0].id).toBe('amber-nuit');
    await db.exec('reset role');
  });

  it('filters by family and clamps pagination', async () => {
    await insertCatalog(entry({id: 'one', name: 'One', brand: 'A House'}));
    await insertCatalog(entry({id: 'two', name: 'Two', brand: 'B House'}));
    await insertCatalog(entry({id: 'three', name: 'Three', brand: 'C House', family: 'Citrus'}));

    await anonymous();
    const citrus = await search(null, 'citrus');
    expect(citrus.map((row) => row.id)).toEqual(['three']);

    const page = await search(null, null, 1, 1);
    expect(page).toHaveLength(1);

    const clampedLow = await search(null, null, 0);
    expect(clampedLow).toHaveLength(1);

    const clampedHigh = await search(null, null, 500);
    expect(clampedHigh).toHaveLength(3);
    await db.exec('reset role');
  });
});

describe('catalog submissions', () => {
  it('rejects anonymous callers and invalid payloads', async () => {
    await anonymous();
    await expect(submit(entry())).rejects.toThrow(/permission denied|Sign in/i);

    await login(a);
    await expect(submit(entry({source: 'http://example.com/x'}))).rejects.toThrow(/HTTPS/);
    await expect(submit(entry({notes: []}))).rejects.toThrow(/notes/i);
    await expect(submit(entry({notes: Array.from({length: 31}, (_, i) => `note-${i}`)})))
      .rejects.toThrow(/notes/i);
    await expect(submit(entry({name: ''}))).rejects.toThrow(/name/i);
  });

  it('returns the published catalog id for a duplicate and writes no row', async () => {
    await insertCatalog(entry());
    await login(a);

    const result = await submit(entry({notes: ['different notes']}));
    expect(result.status).toBe('duplicate');
    expect(result.catalogId).toBe('amber-nuit');

    const count = await db.query<{count: number}>(
      'select count(*)::int as count from public.catalog_submissions',
    );
    expect(count.rows[0].count).toBe(0);
  });

  it('coalesces an identical pending submission instead of duplicating it', async () => {
    await login(a);
    const first = await submit(entry());
    const second = await submit(entry());

    expect(first.status).toBe('pending');
    expect(second.status).toBe('pending');
    expect(second.existing).toBe(true);
    expect(second.submissionId).toBe(first.submissionId);
  });

  it('enforces the pending and daily submission limits', async () => {
    await login(a);
    for (let i = 1; i <= 5; i += 1) {
      const result = await submit(entry({name: `Limit ${i}`}));
      expect(result.status).toBe('pending');
    }
    await expect(submit(entry({name: 'Limit 6'}))).rejects.toThrow(/5 submissions/);
  });

  it('scopes submissions to the author and exposes them to catalog admins', async () => {
    await login(a);
    const submitted = await submit(entry());

    await login(b);
    const peer = await db.query<{count: number}>(
      'select count(*)::int as count from public.catalog_submissions',
    );
    expect(peer.rows[0].count).toBe(0);

    await login(a);
    const own = await db.query<{count: number}>(
      'select count(*)::int as count from public.catalog_submissions',
    );
    expect(own.rows[0].count).toBe(1);
    const events = await db.query<{count: number}>(
      'select count(*)::int as count from public.catalog_submission_events',
    );
    expect(events.rows[0].count).toBe(0);

    await login(b, true);
    const admin = await db.query<{count: number}>(
      'select count(*)::int as count from public.catalog_submissions',
    );
    expect(admin.rows[0].count).toBe(1);
    const adminEvents = await db.query<{action: string}[]>(
      'select action from public.catalog_submission_events where submission_id=$1',
      [submitted.submissionId],
    ) as any;
    expect(adminEvents.rows[0].action).toBe('submitted');
  });
});

describe('catalog moderation', () => {
  it('rejects non-admins and requires a note for rejection', async () => {
    await login(a);
    const submitted = await submit(entry());

    await expect(review(submitted.submissionId, 'reject', 'no')).rejects.toThrow(/administrator/);

    await login(b, true);
    await expect(review(submitted.submissionId, 'reject', '')).rejects.toThrow(/note/);
    const rejected = await review(submitted.submissionId, 'reject', 'Duplicate brand record');
    expect(rejected.status).toBe('rejected');

    const row = await db.query<any>(
      'select status,reviewed_by,review_note from public.catalog_submissions where id=$1',
      [submitted.submissionId],
    );
    expect(row.rows[0].status).toBe('rejected');
    expect(row.rows[0].reviewed_by).toBe(b);
    expect(row.rows[0].review_note).toBe('Duplicate brand record');
  });

  it('approves into a draft catalog row and never publishes it', async () => {
    await login(a);
    const submitted = await submit(entry({name: 'Approved Amber'}));

    await login(b, true);
    const approved = await review(
      submitted.submissionId,
      'approve',
      'Verified against the brand page',
      entry({id: 'approved-amber', name: 'Approved Amber'}),
    );
    expect(approved.status).toBe('approved');
    expect(approved.catalogId).toBe('approved-amber');

    const catalog = await db.query<any>(
      'select published,payload->>\'name\' as name from public.catalog where id=$1',
      ['approved-amber'],
    );
    expect(catalog.rows[0].published).toBe(false);
    expect(catalog.rows[0].name).toBe('Approved Amber');

    const row = await db.query<any>(
      'select status,catalog_id from public.catalog_submissions where id=$1',
      [submitted.submissionId],
    );
    expect(row.rows[0].status).toBe('approved');
    expect(row.rows[0].catalog_id).toBe('approved-amber');

    const events = await db.query<any>(
      'select action from public.catalog_submission_events where submission_id=$1 order by id',
      [submitted.submissionId],
    );
    expect(events.rows.map((event: any) => event.action)).toEqual(['submitted', 'approved']);

    const again = await review(submitted.submissionId, 'approve', null, entry({id: 'other'}));
    expect(again.status).toBe('not_pending');
  });

  it('refuses an approval whose catalog payload fails validation', async () => {
    await login(a);
    const submitted = await submit(entry({name: 'Broken Approval'}));

    await login(b, true);
    await expect(review(
      submitted.submissionId,
      'approve',
      null,
      {id: 'broken', name: 'Broken'},
    )).rejects.toThrow(/required|concentration|summary/i);
  });
});
