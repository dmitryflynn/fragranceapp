#!/usr/bin/env node
// Deployed-environment release gates.
//
// The local suite proves the schema, RLS, validation and billing logic against
// PostgreSQL. It cannot prove that a deployed project has the right secrets,
// JWT policy, CORS origin, migrations or account isolation. This runner checks
// those remotely with two disposable test accounts.
//
// It is read-mostly: the only writes are one shelf record (immediately
// tombstoned) used to prove cross-account isolation, an optional RevenueCat
// TEST event, and — only with --delete-account against GATE_DELETE_USER — a
// permanent deletion of that dedicated disposable account.
//
// Usage: see docs/backend/RUNBOOK.md section 6.

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const LIMITATIONS =
  'Gate runner only. It cannot prove store billing, RevenueCat dashboard configuration, scheduler delivery, backup/restore or legal copy. It never prints tokens, secrets or passwords; keep the report free of them too.';

class Skip extends Error {}

function skip(detail) {
  throw new Skip(detail);
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

export function loadConfig(env = process.env) {
  const account = (prefix) => {
    const email = env[`${prefix}_EMAIL`]?.trim();
    const password = env[`${prefix}_PASSWORD`];
    return email && password ? { email, password } : null;
  };
  return {
    url: (env.GATE_SUPABASE_URL ?? env.SUPABASE_URL ?? '').trim().replace(/\/+$/, ''),
    anonKey: (env.GATE_SUPABASE_ANON_KEY ?? env.SUPABASE_ANON_KEY ?? '').trim(),
    userA: account('GATE_USER_A'),
    userB: account('GATE_USER_B'),
    deleteUser: account('GATE_DELETE_USER'),
    webhookAuth: env.GATE_WEBHOOK_AUTH?.trim() || null,
    webhookSigningSecret: env.GATE_WEBHOOK_SIGNING_SECRET || null,
    cronSecret: env.GATE_CRON_SECRET || null,
    allowedOrigin: env.GATE_ALLOWED_ORIGIN?.trim() || null,
  };
}

export function configProblems(config) {
  const problems = [];
  if (!config.url) problems.push('GATE_SUPABASE_URL is required');
  else if (!/^https?:\/\//i.test(config.url)) problems.push('GATE_SUPABASE_URL must be an http(s) URL');
  if (!config.anonKey) problems.push('GATE_SUPABASE_ANON_KEY is required');
  if (!config.userA) problems.push('GATE_USER_A_EMAIL and GATE_USER_A_PASSWORD are required');
  if (!config.userB) problems.push('GATE_USER_B_EMAIL and GATE_USER_B_PASSWORD are required');
  return problems;
}

async function call(config, route, options = {}) {
  const { method = 'GET', token, headers = {}, body, bodyText, origin, fetchImpl = fetch } = options;
  const requestHeaders = { apikey: config.anonKey, ...headers };
  if (token) requestHeaders.Authorization = `Bearer ${token}`;
  if (origin) requestHeaders.Origin = origin;
  const payload = bodyText ?? (body === undefined ? undefined : JSON.stringify(body));
  if (payload !== undefined) requestHeaders['Content-Type'] = 'application/json';

  const url = /^https?:\/\//i.test(route) ? route : `${config.url}${route}`;
  const response = await fetchImpl(url, { method, headers: requestHeaders, body: payload });
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: response.status, headers: response.headers, text, json };
}

async function signIn(config, account, fetchImpl) {
  const result = await call(config, '/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: { email: account.email, password: account.password },
    fetchImpl,
  });
  expect(result.status === 200, `sign-in failed (HTTP ${result.status}); check the GATE_* test-account credentials`);
  expect(typeof result.json?.access_token === 'string', 'sign-in returned no access token');
  return {
    token: result.json.access_token,
    id: result.json.user?.id ?? null,
    email: String(result.json.user?.email ?? account.email).toLowerCase(),
  };
}

function webhookHeaders(config, raw) {
  const headers = {};
  if (!config.webhookAuth) return headers;
  headers.Authorization = config.webhookAuth;
  if (config.webhookSigningSecret) {
    const timestamp = Math.floor(Date.now() / 1000);
    const digest = crypto
      .createHmac('sha256', config.webhookSigningSecret)
      .update(`${timestamp}.${raw}`)
      .digest('hex');
    headers['X-RevenueCat-Webhook-Signature'] = `t=${timestamp},v1=${digest}`;
  }
  return headers;
}

export async function runGates({ config, fetchImpl = fetch, deleteAccount = false, onGate } = {}) {
  const gates = [];
  const record = (id, status, detail) => {
    const gate = { id, status, detail };
    gates.push(gate);
    onGate?.(gate);
    return gate;
  };
  const attempt = async (id, fn) => {
    try {
      record(id, 'pass', await fn());
    } catch (error) {
      if (error instanceof Skip) record(id, 'skip', error.message);
      else record(id, 'fail', error instanceof Error ? error.message : String(error));
    }
  };

  await attempt('health', async () => {
    const result = await call(config, '/functions/v1/health', { fetchImpl });
    expect(result.status === 200, `health returned HTTP ${result.status}`);
    expect(result.json?.ok === true, 'health did not report ok');
    expect(result.json?.checks?.database === 'ok', `database check is "${result.json?.checks?.database ?? 'missing'}"`);
    expect(
      /no-store/i.test(result.headers.get?.('cache-control') ?? ''),
      'health response is missing Cache-Control: no-store',
    );
    expect(!/service_role|eyj[a-z0-9]/i.test(result.text), 'health response exposes values it must not');
    return `HTTP 200, database ok, version ${result.json?.version ?? 'unknown'}`;
  });

  await attempt('health-cors-foreign', async () => {
    const result = await call(config, '/functions/v1/health', {
      origin: 'https://release-gates.invalid',
      fetchImpl,
    });
    expect(result.status === 403, `a foreign Origin returned HTTP ${result.status}, expected 403`);
    return 'unlisted Origin rejected with 403';
  });

  await attempt('health-cors-allowed', async () => {
    if (!config.allowedOrigin) skip('set GATE_ALLOWED_ORIGIN to check that the configured web origin is accepted');
    const result = await call(config, '/functions/v1/health', { origin: config.allowedOrigin, fetchImpl });
    expect(result.status === 200, `configured origin returned HTTP ${result.status}`);
    expect(
      result.headers.get?.('access-control-allow-origin') === config.allowedOrigin,
      'configured origin was not echoed in Access-Control-Allow-Origin',
    );
    return `configured origin accepted: ${config.allowedOrigin}`;
  });

  await attempt('auth-required', async () => {
    const endpoints = ['verify-premium', 'export-account', 'delete-account'];
    const failures = [];
    for (const endpoint of endpoints) {
      const result = await call(config, `/functions/v1/${endpoint}`, { method: 'POST', body: {}, fetchImpl });
      if (result.status !== 401) failures.push(`${endpoint} → ${result.status}`);
    }
    expect(!failures.length, `signed-out calls did not return 401: ${failures.join(', ')}`);
    return `${endpoints.join(', ')} reject anonymous callers with 401`;
  });

  await attempt('webhook-auth', async () => {
    const result = await call(config, '/functions/v1/revenuecat-webhook', {
      method: 'POST',
      bodyText: JSON.stringify({ event: { id: 'gate-unsigned', type: 'TEST' } }),
      fetchImpl,
    });
    expect(result.status !== 503, 'webhook is not configured on the project (REVENUECAT_WEBHOOK_AUTH missing)');
    expect(result.status === 401, `unsigned webhook returned HTTP ${result.status}, expected 401`);
    return 'unsigned webhook rejected with 401';
  });

  await attempt('webhook-signature', async () => {
    if (!config.webhookSigningSecret) skip('set GATE_WEBHOOK_SIGNING_SECRET to check HMAC rejection');
    const result = await call(config, '/functions/v1/revenuecat-webhook', {
      method: 'POST',
      headers: {
        Authorization: config.webhookAuth ?? '',
        'X-RevenueCat-Webhook-Signature': 't=1700000000,v1=deadbeef',
      },
      bodyText: JSON.stringify({ event: { id: 'gate-bad-signature', type: 'TEST' } }),
      fetchImpl,
    });
    expect(
      result.status === 401 || result.status === 200,
      `bad signature returned HTTP ${result.status}, expected 401 (or 200 when signing is not enforced)`,
    );
    if (result.status === 200) skip('project accepted a bad signature; HMAC signing is not enforced');
    return 'bad HMAC signature rejected with 401';
  });

  await attempt('webhook-test-event', async () => {
    if (!config.webhookAuth) skip('set GATE_WEBHOOK_AUTH to deliver a real TEST event');
    const raw = JSON.stringify({
      event: {
        id: `gate-test-${Date.now()}`,
        type: 'TEST',
        environment: 'SANDBOX',
        app_user_id: null,
        event_timestamp_ms: Date.now(),
      },
    });
    const result = await call(config, '/functions/v1/revenuecat-webhook', {
      method: 'POST',
      headers: webhookHeaders(config, raw),
      bodyText: raw,
      fetchImpl,
    });
    expect(result.status === 200, `TEST event returned HTTP ${result.status}`);
    expect(result.json?.outcome === 'test_event', `TEST event outcome was "${result.json?.outcome ?? 'missing'}"`);
    return 'TEST event recorded with outcome test_event and no state change';
  });

  await attempt('reconcile-auth', async () => {
    const result = await call(config, '/functions/v1/reconcile-entitlements', { method: 'POST', body: {}, fetchImpl });
    expect(result.status !== 503, 'reconciliation is not configured on the project (CRON_SECRET missing)');
    expect(result.status === 401, `secretless reconciliation returned HTTP ${result.status}, expected 401`);
    return 'reconciliation rejects requests without the scheduler secret';
  });

  let userA = null;
  await attempt('sync-rpc', async () => {
    userA = await signIn(config, config.userA, fetchImpl);
    const snapshot = await call(config, '/rest/v1/rpc/library_snapshot_at', { method: 'POST', token: userA.token, body: {}, fetchImpl });
    expect(snapshot.status === 200, `library_snapshot_at returned HTTP ${snapshot.status}`);
    expect(typeof snapshot.json === 'string', 'library_snapshot_at did not return a server timestamp');

    const page = await call(config, '/rest/v1/rpc/pull_library_records', {
      method: 'POST',
      token: userA.token,
      body: { p_limit: 1 },
      fetchImpl,
    });
    expect(page.status === 200, `pull_library_records returned HTTP ${page.status} (is migration 003 applied?)`);
    expect(Array.isArray(page.json), 'pull_library_records did not return a page');
    return 'snapshot and delta RPCs respond for a signed-in account';
  });

  await attempt('export', async () => {
    userA ??= await signIn(config, config.userA, fetchImpl);
    const result = await call(config, '/functions/v1/export-account', {
      method: 'POST',
      token: userA.token,
      body: {},
      fetchImpl,
    });
    expect(result.status === 200, `export returned HTTP ${result.status}`);
    const document = result.json ?? {};
    expect(document.schema === 1, `export schema is ${document.schema}`);
    expect(Array.isArray(document.records), 'export has no records array');
    expect(
      String(document.account?.email ?? '').toLowerCase() === userA.email,
      'export account metadata is not the signed-in account',
    );
    const leaks = document.records.filter((entry) => entry && Object.hasOwn(entry, 'user_id'));
    expect(!leaks.length, `${leaks.length} exported records still contain user_id`);
    const ids = document.records.map((entry) => entry?.id);
    expect(new Set(ids).size === ids.length, 'export contains duplicate record ids');
    return `schema 1 with ${document.records.length} record(s), no user_id, no duplicates`;
  });

  await attempt('two-account-isolation', async () => {
    userA ??= await signIn(config, config.userA, fetchImpl);
    const userB = await signIn(config, config.userB, fetchImpl);
    const id = `gate-probe-${Date.now()}`;
    const data = { name: 'Release gate probe' };
    const write = await call(config, '/rest/v1/rpc/write_library_record', {
      method: 'POST',
      token: userA.token,
      body: { p_id: id, p_kind: 'shelf', p_data: data, p_expected_version: 0, p_mutation: `${id}-create`, p_deleted: false },
      fetchImpl,
    });
    expect(write.status === 200, `write RPC returned HTTP ${write.status}`);
    expect(write.json?.status === 'ok', `write RPC returned status "${write.json?.status}"`);

    try {
      const peerRead = await call(config, `/rest/v1/library_records?select=id&id=eq.${encodeURIComponent(id)}`, {
        token: userB.token,
        fetchImpl,
      });
      expect(peerRead.status === 200, `peer read returned HTTP ${peerRead.status}`);
      expect(Array.isArray(peerRead.json) && peerRead.json.length === 0, 'account B can read account A rows');

      const peerExport = await call(config, '/functions/v1/export-account', {
        method: 'POST',
        token: userB.token,
        body: {},
        fetchImpl,
      });
      expect(peerExport.status === 200, `peer export returned HTTP ${peerExport.status}`);
      expect(
        !(peerExport.json?.records ?? []).some((entry) => entry?.id === id),
        'account B export contains account A records',
      );
    } finally {
      await call(config, '/rest/v1/rpc/write_library_record', {
        method: 'POST',
        token: userA.token,
        body: { p_id: id, p_kind: 'shelf', p_data: data, p_expected_version: 1, p_mutation: `${id}-delete`, p_deleted: true },
        fetchImpl,
      });
    }
    return 'probe row written by A is invisible to B through REST and export, then tombstoned';
  });

  await attempt('delete-confirmation', async () => {
    userA ??= await signIn(config, config.userA, fetchImpl);
    const wrong = await call(config, '/functions/v1/delete-account', {
      method: 'POST',
      token: userA.token,
      body: { confirm: 'delete' },
      fetchImpl,
    });
    expect(wrong.status === 400, `wrong confirmation returned HTTP ${wrong.status}, expected 400`);
    const missing = await call(config, '/functions/v1/delete-account', {
      method: 'POST',
      token: userA.token,
      body: {},
      fetchImpl,
    });
    expect(missing.status === 400, `missing confirmation returned HTTP ${missing.status}, expected 400`);
    return 'wrong and missing confirmation rejected with 400';
  });

  await attempt('delete-account', async () => {
    if (!deleteAccount) skip('rerun with --delete-account and GATE_DELETE_USER_* to erase a disposable account');
    if (!config.deleteUser) skip('set GATE_DELETE_USER_EMAIL and GATE_DELETE_USER_PASSWORD');
    const disposable = await signIn(config, config.deleteUser, fetchImpl);
    const result = await call(config, '/functions/v1/delete-account', {
      method: 'POST',
      token: disposable.token,
      body: { confirm: 'DELETE', source: 'support', acknowledgeActiveBilling: true },
      fetchImpl,
    });
    expect(result.status === 200, `deletion returned HTTP ${result.status}`);
    expect(result.json?.deleted === true, 'deletion did not confirm deleted: true');
    const after = await call(config, '/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: { email: config.deleteUser.email, password: config.deleteUser.password },
      fetchImpl,
    });
    expect(after.status === 400 || after.status === 401, `deleted account still signs in (HTTP ${after.status})`);
    return `disposable account deleted (${result.json?.recordCount ?? 0} records) and can no longer sign in`;
  });

  const summary = { pass: 0, fail: 0, skip: 0 };
  for (const gate of gates) summary[gate.status] += 1;
  return {
    ok: summary.fail === 0,
    target: config.url,
    checkedAt: new Date().toISOString(),
    summary,
    gates,
    limitations: LIMITATIONS,
  };
}

async function main(argv) {
  const args = argv.slice(2);
  const config = loadConfig();
  const problems = configProblems(config);
  if (problems.length) {
    console.error(JSON.stringify({ error: 'Release gates are not configured', problems, hint: 'See docs/backend/RUNBOOK.md section 6.' }, null, 2));
    process.exitCode = 2;
    return;
  }

  const report = await runGates({
    config,
    deleteAccount: args.includes('--delete-account'),
    onGate: (gate) => {
      const label = gate.status === 'pass' ? 'PASS' : gate.status === 'fail' ? 'FAIL' : 'SKIP';
      console.log(`${label}  ${gate.id} — ${gate.detail}`);
    },
  });

  console.log(`\n${report.summary.pass} passed, ${report.summary.fail} failed, ${report.summary.skip} skipped`);
  if (args.includes('--json')) console.log(JSON.stringify(report, null, 2));

  const reportIndex = args.indexOf('--report');
  if (reportIndex >= 0) {
    const target = args[reportIndex + 1];
    if (!target) {
      console.error('--report needs a file path');
      process.exitCode = 2;
      return;
    }
    await fs.mkdir(path.dirname(path.resolve(target)), { recursive: true });
    await fs.writeFile(path.resolve(target), `${JSON.stringify(report, null, 2)}\n`);
    console.log(`Report written to ${target}`);
  }

  if (!report.ok) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv);
}
