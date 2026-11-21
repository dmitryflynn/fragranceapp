import {describe, expect, it} from 'vitest';
import {
  configProblems,
  evaluateOperations,
  loadOpsConfig,
  runOperationsCheck,
} from '../scripts/sharing-ops.mjs';

const config = {
  url: 'https://ops.example.test',
  serviceKey: 'service-key',
  windowHours: 24,
  maxDailyRedemptions: 1000,
  maxPurgeAgeHours: 26,
};

const NOW = Date.parse('2026-11-21T12:00:00Z');

function snapshot(overrides = {}) {
  return {
    generatedAt: '2026-11-21T11:59:00Z',
    windowHours: 24,
    shares: {active: 2, expiredPendingPurge: 0, revokedPendingPurge: 0},
    redemptions: {
      window: 10,
      previousWindow: 8,
      dailyBaseline: 7.5,
      distinctShares: 2,
      spike: false,
    },
    purge: {
      lastRunAt: '2026-11-21T04:45:00Z',
      lastRunStatus: 'succeeded',
      lastRunDeleted: 0,
      lastSuccessAt: '2026-11-21T04:45:00Z',
      failures7d: 0,
      stale: false,
      schedulerInstalled: true,
      schedule: {installed: true, scheduled: true, active: true, schedule: '45 4 * * *'},
    },
    alerts: [],
    healthy: true,
    ...overrides,
  };
}

describe('sharing operations check', () => {
  it('passes a healthy snapshot', () => {
    const report = evaluateOperations(snapshot(), config, NOW);
    expect(report.ok).toBe(true);
    expect(report.alerts).toEqual([]);
    expect(report.redemptions.window).toBe(10);
    expect(report.purge.lastSuccessAt).toBe('2026-11-21T04:45:00Z');
  });

  it('fails on server alerts and a missing or inactive schedule', () => {
    const failed = evaluateOperations(
      snapshot({alerts: ['purge_failed']}),
      config,
      NOW,
    );
    expect(failed.ok).toBe(false);
    expect(failed.alerts).toEqual(['purge_failed']);

    const missing = evaluateOperations(
      snapshot({
        purge: {
          ...snapshot().purge,
          schedulerInstalled: false,
          schedule: {installed: false, scheduled: false},
        },
      }),
      config,
      NOW,
    );
    expect(missing.alerts).toContain('scheduler_not_installed');

    const unscheduled = evaluateOperations(
      snapshot({purge: {...snapshot().purge, schedule: {installed: true, scheduled: false}}}),
      config,
      NOW,
    );
    expect(unscheduled.alerts).toContain('purge_schedule_missing');

    const inactive = evaluateOperations(
      snapshot({purge: {...snapshot().purge, schedule: {installed: true, scheduled: true, active: false}}}),
      config,
      NOW,
    );
    expect(inactive.alerts).toContain('purge_job_inactive');
  });

  it('fails on stale or never-run purges', () => {
    const stale = evaluateOperations(
      snapshot({purge: {...snapshot().purge, lastSuccessAt: '2026-11-19T00:00:00Z'}}),
      config,
      NOW,
    );
    expect(stale.alerts).toContain('purge_stale');
    expect(stale.ok).toBe(false);

    const never = evaluateOperations(
      snapshot({purge: {...snapshot().purge, lastSuccessAt: null}}),
      config,
      NOW,
    );
    expect(never.alerts).toContain('purge_never_ran');
  });

  it('fails when redemption volume exceeds the configured ceiling', () => {
    const report = evaluateOperations(
      snapshot({redemptions: {...snapshot().redemptions, window: 1001}}),
      config,
      NOW,
    );
    expect(report.alerts).toContain('redemption_volume_high');
    expect(report.ok).toBe(false);
  });

  it('loads defaults and rejects incomplete configuration', () => {
    const defaults = loadOpsConfig({
      SUPABASE_URL: 'https://project.example.test/',
      SUPABASE_SERVICE_ROLE_KEY: 'secret',
    });
    expect(defaults.url).toBe('https://project.example.test');
    expect(defaults.windowHours).toBe(24);
    expect(defaults.maxDailyRedemptions).toBe(10000);
    expect(defaults.maxPurgeAgeHours).toBe(26);
    expect(configProblems(defaults)).toEqual([]);

    const problems = configProblems(loadOpsConfig({SHARE_OPS_WINDOW_HOURS: '999'}));
    expect(problems).toEqual(
      expect.arrayContaining([
        'SHARE_OPS_SUPABASE_URL or SUPABASE_URL is required',
        'SHARE_OPS_SERVICE_ROLE_KEY or SUPABASE_SERVICE_ROLE_KEY is required',
        'SHARE_OPS_WINDOW_HOURS must be between 1 and 168',
      ]),
    );
  });

  it('calls the service RPC, evaluates the snapshot and never echoes the key', async () => {
    const requests = [];
    const fetchImpl = async (url, init) => {
      requests.push({url, init});
      return new Response(JSON.stringify(snapshot()), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    };

    const report = await runOperationsCheck({config, fetchImpl, now: NOW});
    expect(report.ok).toBe(true);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe('https://ops.example.test/rest/v1/rpc/collection_share_operations');
    expect(requests[0].init.headers.apikey).toBe('service-key');
    expect(requests[0].init.headers.Authorization).toBe('Bearer service-key');
    expect(JSON.parse(requests[0].init.body)).toEqual({p_window_hours: 24});
    expect(JSON.stringify(report)).not.toContain('service-key');

    const failing = await runOperationsCheck({
      config,
      fetchImpl: async () => new Response('{}', {status: 401}),
      now: NOW,
    }).catch((error) => error);
    expect(failing).toBeInstanceOf(Error);
    expect(failing.message).toMatch(/HTTP 401/);
  });
});
