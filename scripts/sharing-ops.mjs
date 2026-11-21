#!/usr/bin/env node
// Sharing operations check.
//
// Calls the service-only `collection_share_operations` RPC and fails when the
// retention purge is missing, stale or failing, or when redemption volume is
// above the configured ceiling. The service key is read from the environment
// and never printed or written to the report.
//
// Usage: see docs/backend/RUNBOOK.md section 6.

import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEFAULTS = {
  windowHours: 24,
  maxDailyRedemptions: 10000,
  maxPurgeAgeHours: 26,
};

function positiveInteger(value, fallback) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadOpsConfig(env = process.env) {
  return {
    url: (env.SHARE_OPS_SUPABASE_URL ?? env.SUPABASE_URL ?? '').trim().replace(/\/+$/, ''),
    serviceKey: (env.SHARE_OPS_SERVICE_ROLE_KEY ?? env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim(),
    windowHours: positiveInteger(env.SHARE_OPS_WINDOW_HOURS, DEFAULTS.windowHours),
    maxDailyRedemptions: positiveInteger(
      env.SHARE_OPS_MAX_DAILY_REDEMPTIONS,
      DEFAULTS.maxDailyRedemptions,
    ),
    maxPurgeAgeHours: positiveInteger(env.SHARE_OPS_MAX_PURGE_AGE_HOURS, DEFAULTS.maxPurgeAgeHours),
  };
}

export function configProblems(config) {
  const problems = [];
  if (!config.url) problems.push('SHARE_OPS_SUPABASE_URL or SUPABASE_URL is required');
  else if (!/^https?:\/\//i.test(config.url)) problems.push('The Supabase URL must be http(s)');
  if (!config.serviceKey) {
    problems.push('SHARE_OPS_SERVICE_ROLE_KEY or SUPABASE_SERVICE_ROLE_KEY is required');
  }
  if (config.windowHours < 1 || config.windowHours > 168) {
    problems.push('SHARE_OPS_WINDOW_HOURS must be between 1 and 168');
  }
  return problems;
}

export function evaluateOperations(snapshot, config, now = Date.now()) {
  const alerts = new Set(Array.isArray(snapshot?.alerts) ? snapshot.alerts : []);
  const schedule = snapshot?.purge?.schedule ?? {};

  if (!schedule.installed) alerts.add('scheduler_not_installed');
  else if (!schedule.scheduled) alerts.add('purge_schedule_missing');
  else if (schedule.active === false) alerts.add('purge_job_inactive');

  const windowVolume = Number(snapshot?.redemptions?.window ?? 0);
  if (windowVolume > config.maxDailyRedemptions) alerts.add('redemption_volume_high');

  const lastSuccess = snapshot?.purge?.lastSuccessAt
    ? Date.parse(snapshot.purge.lastSuccessAt)
    : Number.NaN;
  if (!Number.isFinite(lastSuccess)) {
    alerts.add('purge_never_ran');
  } else if (now - lastSuccess > config.maxPurgeAgeHours * 3_600_000) {
    alerts.add('purge_stale');
  }

  const ordered = [...alerts].sort();
  return {
    ok: ordered.length === 0,
    alerts: ordered,
    checkedAt: new Date(now).toISOString(),
    shares: snapshot?.shares ?? {},
    redemptions: {...(snapshot?.redemptions ?? {}), window: windowVolume},
    purge: snapshot?.purge ?? {},
  };
}

export async function runOperationsCheck({ config, fetchImpl = fetch, now = Date.now() } = {}) {
  const response = await fetchImpl(`${config.url}/rest/v1/rpc/collection_share_operations`, {
    method: 'POST',
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({p_window_hours: config.windowHours}),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Operations RPC returned HTTP ${response.status}`);
  }
  let snapshot;
  try {
    snapshot = text ? JSON.parse(text) : null;
  } catch {
    throw new Error('Operations RPC returned invalid JSON');
  }
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    throw new Error('Operations RPC returned no snapshot');
  }

  return {
    target: config.url,
    thresholds: {
      windowHours: config.windowHours,
      maxDailyRedemptions: config.maxDailyRedemptions,
      maxPurgeAgeHours: config.maxPurgeAgeHours,
    },
    ...evaluateOperations(snapshot, config, now),
    snapshot,
  };
}

async function main(argv) {
  const args = argv.slice(2);
  const config = loadOpsConfig();
  const problems = configProblems(config);
  if (problems.length) {
    console.error(JSON.stringify({
      error: 'Sharing operations check is not configured',
      problems,
      hint: 'See docs/backend/RUNBOOK.md section 6.',
    }, null, 2));
    process.exitCode = 2;
    return;
  }

  let report;
  try {
    report = await runOperationsCheck({ config });
  } catch (error) {
    console.error(`FAIL  ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
    return;
  }

  const purge = report.purge ?? {};
  const redemptions = report.redemptions ?? {};
  const shares = report.shares ?? {};
  console.log(`Sharing operations — ${report.target}`);
  console.log(
    `purge: ${purge.lastRunStatus ?? 'never run'}, last success ${purge.lastSuccessAt ?? 'never'}, `
    + `${purge.failures7d ?? 0} failure(s)/7d, schedule ${purge.schedule?.schedule ?? 'missing'}`,
  );
  console.log(
    `redemptions: ${redemptions.window ?? 0} in ${report.thresholds.windowHours}h, `
    + `${redemptions.previousWindow ?? 0} previous, baseline ${redemptions.dailyBaseline ?? 0}/day, `
    + `${redemptions.distinctShares ?? 0} distinct link(s)`,
  );
  console.log(
    `shares: ${shares.active ?? 0} active, ${shares.expiredPendingPurge ?? 0} expired and `
    + `${shares.revokedPendingPurge ?? 0} revoked past retention`,
  );

  if (report.alerts.length) {
    for (const alert of report.alerts) console.log(`ALERT  ${alert}`);
    console.log(`FAIL  ${report.alerts.length} alert(s)`);
  } else {
    console.log('PASS  purge and redemption volume are healthy');
  }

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
