import { describe, expect, it } from 'vitest';
import { configProblems, loadConfig, runGates } from '../scripts/release-gates.mjs';

const config = {
  url: 'https://gate.example.test',
  anonKey: 'anon-key',
  userA: { email: 'a@example.test', password: 'a-pass' },
  userB: { email: 'b@example.test', password: 'b-pass' },
  deleteUser: null,
  webhookAuth: 'gate-webhook-auth',
  webhookSigningSecret: null,
  cronSecret: 'gate-cron-secret',
  allowedOrigin: 'https://app.example.test',
};

const TOKENS = { 'a@example.test': 'token-a', 'b@example.test': 'token-b' };
const OWNERS = { 'token-a': 'a', 'token-b': 'b' };

function backend({ healthStatus = 200, leak = false } = {}) {
  const records = new Map();
  return async function fetchImpl(url, init = {}) {
    const { pathname, searchParams } = new URL(url);
    const headers = new Headers(init.headers);
    const token = (headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const body = init.body ? JSON.parse(init.body) : undefined;
    const jsonResponse = (status, value, extra = {}) =>
      new Response(JSON.stringify(value), {
        status,
        headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra },
      });

    if (pathname === '/auth/v1/token') {
      if (body?.email === 'deleted@example.test') return jsonResponse(400, { error: 'invalid_grant' });
      const owner = TOKENS[body?.email];
      if (!owner) return jsonResponse(400, { error: 'invalid_grant' });
      return jsonResponse(200, { access_token: owner, user: { id: `user-${owner}`, email: body.email } });
    }

    if (pathname === '/functions/v1/health') {
      const origin = headers.get('origin');
      if (origin && origin !== config.allowedOrigin) return new Response('Origin not allowed', { status: 403 });
      if (healthStatus !== 200) return jsonResponse(503, { ok: false, checks: { database: 'unavailable' } });
      return jsonResponse(200, { ok: true, version: 'release', checks: { database: 'ok' } }, {
        'access-control-allow-origin': origin ?? '',
      });
    }

    if (pathname === '/functions/v1/verify-premium' || pathname === '/functions/v1/export-account' || pathname === '/functions/v1/delete-account') {
      if (!token) return jsonResponse(401, { error: 'Unauthorized' });
      if (pathname.endsWith('export-account')) {
        const owner = OWNERS[token];
        const owned = [...records.values()].filter((row) => leak || row.owner === owner);
        return jsonResponse(200, {
          schema: 1,
          account: { id: `user-${owner}`, email: `${owner}@example.test` },
          records: owned.map((row) => ({ id: row.id, kind: row.kind, data: row.data })),
          entitlement: null,
        });
      }
      if (pathname.endsWith('delete-account')) {
        if (body?.confirm !== 'DELETE') return jsonResponse(400, { error: 'Confirmation required' });
        return jsonResponse(200, { deleted: true, recordCount: 0 });
      }
      return jsonResponse(200, { premium: false });
    }

    if (pathname === '/functions/v1/revenuecat-webhook') {
      if (headers.get('authorization') !== config.webhookAuth) return jsonResponse(401, { error: 'Unauthorized' });
      return jsonResponse(200, { ok: true, outcome: 'test_event' });
    }

    if (pathname === '/functions/v1/reconcile-entitlements') {
      return jsonResponse(headers.get('x-cron-secret') ? 200 : 401, { ok: true });
    }

    if (pathname === '/rest/v1/rpc/library_snapshot_at') return jsonResponse(200, '2026-01-01T00:00:00+00:00');

    if (pathname === '/rest/v1/rpc/pull_library_records') {
      const owner = OWNERS[token];
      const owned = [...records.values()].filter((row) => leak || row.owner === owner);
      return jsonResponse(200, owned.slice(0, body?.p_limit ?? 500));
    }

    if (pathname === '/rest/v1/rpc/write_library_record') {
      const owner = OWNERS[token];
      const key = body.p_id;
      const created = { owner, id: key, kind: body.p_kind, data: body.p_data, deleted: body.p_deleted };
      records.set(key, created);
      return jsonResponse(200, { status: 'ok', record: created });
    }

    if (pathname === '/rest/v1/library_records') {
      const owner = OWNERS[token];
      const id = searchParams.get('id')?.replace(/^eq\./, '');
      const rows = [...records.values()].filter((row) => row.id === id && (leak || row.owner === owner));
      return jsonResponse(200, rows.map((row) => ({ id: row.id })));
    }

    return jsonResponse(404, { error: `unexpected route ${pathname}` });
  };
}

describe('release gate configuration', () => {
  it('reads gate settings and reports what is missing', () => {
    const loaded = loadConfig({
      GATE_SUPABASE_URL: 'https://project.supabase.co/',
      GATE_SUPABASE_ANON_KEY: 'anon',
      GATE_USER_A_EMAIL: 'a@example.test',
      GATE_USER_A_PASSWORD: 'a-pass',
      GATE_USER_B_EMAIL: 'b@example.test',
      GATE_USER_B_PASSWORD: 'b-pass',
    });
    expect(loaded.url).toBe('https://project.supabase.co');
    expect(configProblems(loaded)).toEqual([]);

    const missing = loadConfig({});
    expect(configProblems(missing)).toHaveLength(4);
  });
});

describe('release gates against a deployed project', () => {
  it('passes every configured gate without a destructive deletion', async () => {
    const report = await runGates({ config, fetchImpl: backend() });
    expect(report.ok).toBe(true);
    expect(report.summary.fail).toBe(0);
    const ids = report.gates.map((gate) => gate.id);
    expect(ids).toContain('health');
    expect(ids).toContain('two-account-isolation');
    expect(ids).toContain('reconcile-auth');
    expect(report.gates.find((gate) => gate.id === 'sync-rpc').status).toBe('pass');
    expect(report.gates.find((gate) => gate.id === 'delete-confirmation').status).toBe('pass');
    expect(report.gates.find((gate) => gate.id === 'delete-account').status).toBe('skip');
    expect(report.gates.find((gate) => gate.id === 'webhook-signature').status).toBe('skip');
  });

  it('fails when the database is unreachable', async () => {
    const report = await runGates({ config, fetchImpl: backend({ healthStatus: 503 }) });
    expect(report.ok).toBe(false);
    const health = report.gates.find((gate) => gate.id === 'health');
    expect(health.status).toBe('fail');
    expect(health.detail).toContain('503');
  });

  it('fails when another account can read the probe row', async () => {
    const report = await runGates({ config, fetchImpl: backend({ leak: true }) });
    expect(report.ok).toBe(false);
    const isolation = report.gates.find((gate) => gate.id === 'two-account-isolation');
    expect(isolation.status).toBe('fail');
    expect(isolation.detail).toMatch(/account B can read account A rows|export contains account A records/);
  });

  it('never reports a value that could be a secret', async () => {
    const report = await runGates({ config, fetchImpl: backend() });
    const serialized = JSON.stringify(report);
    for (const secret of ['anon-key', 'a-pass', 'b-pass', 'token-a', 'gate-webhook-auth']) {
      expect(serialized).not.toContain(secret);
    }
  });
});
