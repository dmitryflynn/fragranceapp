# Configuration and trust boundaries

## Public bundle configuration
`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`: project endpoint and publishable/anon credentials only; RLS is the security boundary. Never place a service-role or secret key here.
`EXPO_PUBLIC_REVENUECAT_IOS_KEY`, `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`: public SDK keys only. Missing configuration disables cloud/billing; no fake entitlements.

## Server-only
Supabase function environment: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (platform-supplied), REVENUECAT_SECRET_KEY, REVENUECAT_WEBHOOK_AUTH, REVENUECAT_WEBHOOK_SIGNING_SECRET, ALLOWED_ORIGINS, CRON_SECRET, and optional ALLOW_SANDBOX/RELEASE_VERSION. Set them through the Supabase dashboard or function secret management, never in `.env` or a public Expo variable. Configure explicit production origins before deployment. Do not expose values in reports or logs. User functions verify the JWT with auth.getUser; machine functions verify a shared secret/HMAC. CORS alone is not authentication.

## Files and accounts
`.env.example` has empty values. All other `.env*`, signing keys/certificates, node_modules, caches, build outputs, logs and private baseline archives are ignored. This does not replace review before staging. No populated env file was imported from the previous workspace.

The user-specified GitHub repository is private. Product photography is no longer bundled: the icon set and the 3D model are generated in-repo, and bottle artwork is drawn by the app at runtime. Brand-name use and catalog text still need commercial review; a private code repository does not clear them. No backend credentials or production account were configured during M0.

## Authorization review
Library rows are account-scoped by RLS; client direct writes are revoked; RPC derives auth.uid, not user input. Entitlements are client-read-only. Catalog publishing checks server-controlled app_metadata, not user_metadata. Embedded viewer runs in a script-only sandbox; message handler checks frame identity. Its opaque origin explains use of `*` for outgoing frame messages; do not remove isolation simply to replace that target.

Apply migrations in filename order: 001, 002, then 003. 002 rejects NULL revision/deleted arguments. 003 adds incremental pull, record validation/quota, export, account-deletion receipts/erasure queue, billing ledger/history/state application, deterministic expiry, and catalog validation/audit. Account lifecycle, payload validation and the billing state machine are implemented locally; deployed auth/email, vendor sandbox, two-device and backup-restore QA remain release gates. Operational steps are in `docs/backend/RUNBOOK.md`.

## Secret scanning
`node scripts/m0-audit.mjs` scans source and available web/native outputs for specific high-signal credential formats, reporting paths/rules without matching values. It is not an exhaustive detector: arbitrary passwords, opaque secrets and binary encodings can be missed. Inspect configuration and generated outputs before any publication. Inventory reports contain package metadata, not environment values.
