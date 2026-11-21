import {beforeAll, beforeEach, afterAll, describe, it, expect} from 'vitest';
import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs/promises';

let db: PGlite;
const a = '00000000-0000-0000-0000-000000000001';
const b = '00000000-0000-0000-0000-000000000002';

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
  await db.exec(`
    reset role;
    select set_config('test.uid','',false);
    select set_config('test.jwt','{}',false);
  `);
}

async function insertShare({
  token = null,
  created = null,
  expires = null,
  revoked = null,
}: {
  token?: string | null;
  created?: string | null;
  expires?: string | null;
  revoked?: string | null;
} = {}) {
  await service();
  const result = await db.query<{id: string}>(
    `insert into public.collection_shares(
       owner_id, token_hash, scope, title, snapshot, item_count, created_at, expires_at, revoked_at
     )
     values (
       $1,
       case when $2::text is null then null else encode(sha256(convert_to($2, 'UTF8')), 'hex') end,
       'collection', 'Ops', '{"schema":1}'::jsonb, 0,
       coalesce($3::timestamptz, now()),
       coalesce($4::timestamptz, now() + interval '1 day'),
       $5::timestamptz
     )
     returning id`,
    [a, token, created, expires, revoked],
  );
  return result.rows[0].id;
}

async function redeem(token: string) {
  const result = await db.query<{result: any}>(
    'select public.get_collection_share($1) as result',
    [token],
  );
  return result.rows[0].result;
}

async function runPurge(days = 30, by = 'test') {
  const result = await db.query<{result: any}>(
    'select public.run_collection_share_purge($1,$2) as result',
    [days, by],
  );
  return result.rows[0].result;
}

async function operations(hours = 24) {
  const result = await db.query<{result: any}>(
    'select public.collection_share_operations($1) as result',
    [hours],
  );
  return result.rows[0].result;
}

async function counts() {
  await service();
  const result = await db.query<{
    runs: number;
    redemptions: number;
    failed: number;
  }>(`
    select
      (select count(*)::int from public.collection_share_purge_runs) as runs,
      (select count(*)::int from public.collection_share_redemptions) as redemptions,
      (select count(*)::int from public.collection_share_purge_runs where status = 'failed') as failed
  `);
  return result.rows[0];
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
    'supabase/migrations/007_collection_sharing_operations.sql',
  ]) {
    await db.exec(await fs.readFile(file, 'utf8'));
  }
}, 30000);

beforeEach(async () => {
  await db.exec(`
    reset role;
    select set_config('test.uid','',false);
    select set_config('test.jwt','{}',false);
    delete from public.collection_share_redemptions;
    delete from public.collection_share_purge_runs;
    delete from public.collection_shares;
    delete from public.library_records;
  `);
});

afterAll(async () => await db.close());

describe('collection share operations', () => {
  it('records redemptions only when a snapshot is served', async () => {
    const activeId = await insertShare({token: 'a'.repeat(64)});
    await insertShare({
      token: 'b'.repeat(64),
      created: '2026-01-01T00:00:00Z',
      expires: '2026-01-02T00:00:00Z',
    });

    await anonymous();
    expect((await redeem('a'.repeat(64))).available).toBe(true);
    expect((await redeem('b'.repeat(64))).available).toBe(false);
    expect((await redeem('not-a-token')).available).toBe(false);
    expect((await redeem('c'.repeat(64))).available).toBe(false);

    await service();
    const events = await db.query<{share_id: string}>(
      'select share_id from public.collection_share_redemptions',
    );
    expect(events.rows).toHaveLength(1);
    expect(events.rows[0].share_id).toBe(activeId);

    const snapshot = await operations();
    expect(snapshot.redemptions).toMatchObject({
      window: 1,
      previousWindow: 0,
      dailyBaseline: 0,
      distinctShares: 1,
      spike: false,
    });
    expect(snapshot.alerts).not.toContain('redemption_spike');
  });

  it('records every purge attempt and prunes telemetry older than 90 days', async () => {
    const activeId = await insertShare({token: 'd'.repeat(64)});
    await insertShare({
      created: '2026-01-01T00:00:00Z',
      expires: '2026-01-02T00:00:00Z',
    });

    await service();
    await db.query(
      `insert into public.collection_share_redemptions(share_id, redeemed_at)
       values ($1, now() - interval '91 days')`,
      [activeId],
    );
    await db.query(
      `insert into public.collection_share_purge_runs(
         started_at, finished_at, status, retain_days, deleted_count, triggered_by
       ) values (now() - interval '91 days', now() - interval '91 days', 'succeeded', 30, 0, 'scheduler')`,
    );

    await service();
    const result = await runPurge(30, 'manual');
    expect(result).toMatchObject({
      status: 'succeeded',
      retainDays: 30,
      deleted: 1,
      prunedRedemptions: 1,
      prunedRuns: 1,
      error: null,
    });

    const after = await counts();
    expect(after).toEqual({runs: 1, redemptions: 0, failed: 0});

    const run = await db.query<any>(
      'select status, deleted_count, triggered_by, finished_at from public.collection_share_purge_runs',
    );
    expect(run.rows[0]).toMatchObject({
      status: 'succeeded',
      deleted_count: 1,
      triggered_by: 'manual',
    });
    expect(run.rows[0].finished_at).not.toBeNull();

    await expect(runPurge(0)).rejects.toThrow(/Retention/i);
    expect((await counts()).runs).toBe(1);
  });

  it('keeps a durable failed run and clears the alert after a successful retry', async () => {
    await insertShare({
      created: '2026-01-01T00:00:00Z',
      expires: '2026-01-02T00:00:00Z',
    });

    await service();
    await db.exec(`
      create function public.fail_share_delete() returns trigger
      language plpgsql as $$begin raise exception 'forced purge failure'; end$$;
      create trigger fail_share_delete before delete on public.collection_shares
        for each row execute function public.fail_share_delete();
    `);

    const failed = await runPurge(30, 'test');
    expect(failed.status).toBe('failed');
    expect(failed.error).toMatch(/forced purge failure/i);
    expect(failed.deleted).toBe(0);

    await service();
    const stored = await db.query<any>(
      `select status, deleted_count, error_message, finished_at
       from public.collection_share_purge_runs`,
    );
    expect(stored.rows).toHaveLength(1);
    expect(stored.rows[0].status).toBe('failed');
    expect(stored.rows[0].deleted_count).toBeNull();
    expect(stored.rows[0].error_message).toMatch(/forced purge failure/i);
    expect(stored.rows[0].finished_at).not.toBeNull();

    const unhealthy = await operations();
    expect(unhealthy.healthy).toBe(false);
    expect(unhealthy.alerts).toContain('purge_failed');
    expect(unhealthy.purge.failures7d).toBe(1);

    await service();
    await db.exec(`
      drop trigger fail_share_delete on public.collection_shares;
      drop function public.fail_share_delete();
    `);
    const retried = await runPurge(30, 'test');
    expect(retried.status).toBe('succeeded');
    expect(retried.deleted).toBe(1);

    const healthy = await operations();
    expect(healthy.alerts).toEqual([]);
    expect(healthy.healthy).toBe(true);
    expect(healthy.purge).toMatchObject({lastRunStatus: 'succeeded', failures7d: 1, stale: false});
  });

  it('reports window volume, prior window and the trailing daily baseline', async () => {
    const id = await insertShare({token: 'e'.repeat(64)});
    await service();
    await db.query(
      `insert into public.collection_share_redemptions(share_id, redeemed_at)
       values
         ($1, now() - interval '1 hour'),
         ($1, now() - interval '2 hours'),
         ($1, now() - interval '30 hours'),
         ($1, now() - interval '3 days'),
         ($1, now() - interval '4 days')`,
      [id],
    );
    await runPurge(30, 'test');

    const snapshot = await operations(24);
    expect(snapshot.windowHours).toBe(24);
    expect(snapshot.redemptions).toMatchObject({
      window: 2,
      previousWindow: 1,
      distinctShares: 1,
      spike: false,
    });
    // The trailing 7-day baseline includes the previous 24-hour window.
    expect(snapshot.redemptions.dailyBaseline).toBeCloseTo(0.43, 2);
    expect(snapshot.shares.active).toBe(1);
    expect(snapshot.alerts).toEqual([]);
  });

  it('raises stale-purge and redemption-spike alerts', async () => {
    const id = await insertShare({token: 'f'.repeat(64)});
    await service();
    await db.query(
      `insert into public.collection_share_purge_runs(
         started_at, finished_at, status, retain_days, deleted_count, triggered_by
       ) values (now() - interval '49 hours', now() - interval '48 hours', 'succeeded', 30, 0, 'scheduler')`,
    );
    await db.query(
      `insert into public.collection_share_redemptions(share_id, redeemed_at)
       select $1, now() - interval '1 minute' from generate_series(1, 51)`,
      [id],
    );

    const snapshot = await operations(24);
    expect(snapshot.purge).toMatchObject({stale: true, failures7d: 0});
    expect(snapshot.redemptions.window).toBe(51);
    expect(snapshot.redemptions.spike).toBe(true);
    expect(snapshot.alerts).toEqual(
      expect.arrayContaining(['purge_stale', 'redemption_spike']),
    );
    expect(snapshot.healthy).toBe(false);

    const invalid = db.query('select public.collection_share_operations(0)');
    await expect(invalid).rejects.toThrow(/Window/i);
  });

  it('is service-only and reports a missing scheduler without failing migration', async () => {
    await insertShare({token: 'g'.repeat(64)});
    await service();
    const schedule = await db.query<{result: any}>(
      'select public.collection_share_schedule_status() as result',
    );
    expect(schedule.rows[0].result).toMatchObject({
      installed: false,
      scheduled: false,
      jobId: null,
    });
    await expect(db.query('select public.schedule_collection_share_purge()')).rejects.toThrow(
      /pg_cron is not installed/i,
    );

    await login(a);
    await expect(operations()).rejects.toThrow(/permission denied/i);
    await expect(runPurge()).rejects.toThrow(/permission denied/i);
    await expect(db.query('select public.schedule_collection_share_purge()')).rejects.toThrow(
      /permission denied/i,
    );
    await expect(db.query('select * from public.collection_share_redemptions')).rejects.toThrow(
      /permission denied/i,
    );
    await expect(db.query('select * from public.collection_share_purge_runs')).rejects.toThrow(
      /permission denied/i,
    );

    await anonymous();
    await expect(operations()).rejects.toThrow(/permission denied/i);
    await expect(db.query('select * from public.collection_share_redemptions')).rejects.toThrow(
      /permission denied/i,
    );
  });
});
