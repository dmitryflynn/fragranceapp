import fs from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const findings = [];
const checks = [];

function fail(rule, detail) {
  findings.push({ rule, detail });
}

// --- Migrations -----------------------------------------------------------
const migrationDir = path.join(root, 'supabase', 'migrations');
const migrations = (await fs.readdir(migrationDir)).filter((file) => file.endsWith('.sql')).sort();
if (!migrations.length) fail('migrations-missing', 'No SQL migrations found.');
const migrationNumbers = migrations.map((file) => {
  const match = /^(\d{3})_/.exec(file);
  if (!match) fail('migration-name', file);
  return Number(match?.[1] ?? NaN);
});
for (let index = 1; index < migrationNumbers.length; index += 1) {
  if (!(migrationNumbers[index] > migrationNumbers[index - 1])) {
    fail('migrations-order', `${migrations[index - 1]} -> ${migrations[index]}`);
  }
}
checks.push(`migrations:${migrations.length}`);

const sql = (await Promise.all(
  migrations.map((file) => fs.readFile(path.join(migrationDir, file), 'utf8')),
)).join('\n');

const tables = [...new Set(
  [...sql.matchAll(/create table (?:if not exists )?public\.([a-z_]+)/gi)].map((match) => match[1]),
)];
for (const table of tables) {
  const rls = new RegExp(`alter table public\\.${table}\\s+enable row level security`, 'i');
  if (!rls.test(sql)) fail('rls-missing', `public.${table}`);
}
checks.push(`tables:${tables.length}`);

let definerCount = 0;
for (const chunk of sql.split(/create or replace function /i).slice(1)) {
  const name = chunk.match(/^public\.([a-z_]+)/)?.[1] ?? 'unknown';
  const header = chunk.slice(0, chunk.indexOf('$$') < 0 ? chunk.length : chunk.indexOf('$$'));
  if (!/security definer/i.test(header)) continue;
  definerCount += 1;
  if (!/set search_path\s*=\s*''/i.test(header)) {
    fail('definer-search-path', name);
  }
}
checks.push(`security-definer:${definerCount}`);

for (const required of ['apply_entitlement_state', 'expire_stale_entitlements', 'revoke_transferred_entitlement']) {
  const pattern = new RegExp(
    `revoke all on function public\\.${required}\\([^)]*\\) from public, anon, authenticated`,
    'i',
  );
  if (!pattern.test(sql)) fail('service-role-function-exposed', required);
}
checks.push('service-role-functions:3');

// --- Sharing operations ---------------------------------------------------
const operationsMigration = '007_collection_sharing_operations.sql';
if (!migrations.includes(operationsMigration)) {
  fail('sharing-operations-migration', operationsMigration);
} else {
  const operationsSql = await fs.readFile(path.join(migrationDir, operationsMigration), 'utf8');
  const required = [
    ['sharing-purge-schedule', /cron\.schedule\(\s*'scent-purge-collection-shares'/],
    ['sharing-purge-run-wrapper', /create or replace function public\.run_collection_share_purge/],
    ['sharing-operations-snapshot', /create or replace function public\.collection_share_operations/],
    ['sharing-schedule-status', /create or replace function public\.collection_share_schedule_status/],
    ['sharing-redemption-events', /create table public\.collection_share_redemptions/],
    ['sharing-purge-runs', /create table public\.collection_share_purge_runs/],
    ['sharing-operations-service-only', /revoke all on function public\.collection_share_operations\(integer\) from public, anon, authenticated/],
    ['sharing-operations-grant', /grant execute on function public\.collection_share_operations\(integer\) to service_role/],
    ['sharing-telemetry-retention', /delete from public\.collection_share_redemptions/],
  ];
  for (const [rule, pattern] of required) {
    if (!pattern.test(operationsSql)) fail(rule, operationsMigration);
  }
}
checks.push('sharing-operations:ok');

// --- Edge functions -------------------------------------------------------
const functionDir = path.join(root, 'supabase', 'functions');
const directories = (await fs.readdir(functionDir, { withFileTypes: true }))
  .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_'))
  .map((entry) => entry.name)
  .sort();
const config = await fs.readFile(path.join(root, 'supabase', 'config.toml'), 'utf8');
for (const name of directories) {
  const entry = new RegExp(`\\[functions\\.${name}\\]\\s*\\nverify_jwt\\s*=\\s*(true|false)`, 'i').exec(config);
  if (!entry) fail('function-config-missing', name);
  try {
    await fs.access(path.join(functionDir, name, 'index.ts'));
  } catch {
    fail('function-entry-missing', name);
  }
}
checks.push(`functions:${directories.length}`);

for (const name of ['verify-premium', 'export-account', 'delete-account']) {
  const entry = new RegExp(`\\[functions\\.${name}\\]\\s*\\nverify_jwt\\s*=\\s*true`, 'i');
  if (!entry.test(config)) fail('user-function-jwt', name);
}
for (const name of ['revenuecat-webhook', 'reconcile-entitlements', 'health']) {
  const entry = new RegExp(`\\[functions\\.${name}\\]\\s*\\nverify_jwt\\s*=\\s*false`, 'i');
  if (!entry.test(config)) fail('machine-function-jwt', name);
}
checks.push('jwt-policy:6');

// --- Client/server boundary ----------------------------------------------
const sourceFiles = [];
async function walk(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(file);
    else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) sourceFiles.push(file);
  }
}
await walk(path.join(root, 'src'));
for (const file of sourceFiles) {
  const text = await fs.readFile(file, 'utf8');
  if (/SUPABASE_SERVICE_ROLE_KEY|service_role/i.test(text)) {
    fail('service-role-in-client', path.relative(root, file));
  }
  if (/REVENUECAT_SECRET_KEY|REVENUECAT_WEBHOOK_AUTH|CRON_SECRET/.test(text)) {
    fail('server-secret-in-client', path.relative(root, file));
  }
}
checks.push(`client-files:${sourceFiles.length}`);

const envExample = await fs.readFile(path.join(root, '.env.example'), 'utf8');
if (/SERVICE_ROLE|REVENUECAT_SECRET|CRON_SECRET|WEBHOOK_AUTH/i.test(envExample)) {
  fail('server-secret-in-env-example', '.env.example');
}
checks.push('env-example:client-only');

const packageJson = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8'));
if (!packageJson.scripts?.['backend:check']) fail('script-missing', 'backend:check');
if (!packageJson.scripts?.['sharing:ops']) fail('script-missing', 'sharing:ops');
if (!packageJson.scripts?.check?.includes('backend:check')) fail('check-integration', 'npm run check');

// --- Secret patterns in server code --------------------------------------
const secretPatterns = [
  ['private-key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['github-token', /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/],
  ['stripe-secret', /\bsk_live_[A-Za-z0-9]{16,}\b/],
  ['supabase-secret', /\bsb_secret_[A-Za-z0-9_-]{16,}\b/],
];
async function scanServer(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) await scanServer(file);
    else if (/\.(ts|sql|toml)$/.test(entry.name)) {
      const text = await fs.readFile(file, 'utf8');
      for (const [rule, pattern] of secretPatterns) {
        if (pattern.test(text)) fail(rule, path.relative(root, file));
      }
    }
  }
}
await scanServer(path.join(root, 'supabase'));
checks.push('server-secret-scan:ok');

const report = {
  checks,
  findings,
  limitations: 'Static inventory and policy checks only. They do not prove deployed RLS, live webhook delivery, vendor configuration or production access control.',
};
console.log(JSON.stringify(report, null, 2));
if (findings.length) process.exitCode = 1;
