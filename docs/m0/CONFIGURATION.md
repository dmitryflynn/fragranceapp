# Configuration and trust boundaries

## Public bundle configuration
`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`: project endpoint and publishable/anon credentials only; RLS is the security boundary. Never place a service-role or secret key here.
`EXPO_PUBLIC_REVENUECAT_IOS_KEY`, `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`: public SDK keys only. Missing configuration disables cloud/billing; no fake entitlements.

## Server-only
Supabase function: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, REVENUECAT_SECRET_KEY, ALLOWED_ORIGINS. Set via provider secret management. Configure real origins before deployment. Do not expose values in reports or logs. JWT verification and auth.getUser are required; CORS alone is not authentication.

## Files and accounts
`.env.example` has empty values. All other `.env*`, signing keys/certificates, node_modules, caches, build outputs, logs and private baseline archives are ignored. This does not replace review before staging. No populated env file was imported from the previous workspace.

The user-specified GitHub repository is private. Original photographs, derivatives and Blender references have unresolved commercial rights; a private code repository does not clear those rights. No backend credentials or production account were configured during M0.

## Authorization review
Library rows are account-scoped by RLS; client direct writes are revoked; RPC derives auth.uid, not user input. Entitlements are client-read-only. Catalog publishing checks server-controlled app_metadata, not user_metadata. Embedded viewer runs in a script-only sandbox; message handler checks frame identity. Its opaque origin explains use of `*` for outgoing frame messages; do not remove isolation simply to replace that target.

Apply migrations in filename order: 001 then 002. 002 rejects NULL revision/deleted arguments. Deployed data recovery, account deletion, payload validation and billing lifecycle verification remain release gates.

## Secret scanning
`node scripts/m0-audit.mjs` scans source and available web/native outputs for specific high-signal credential formats, reporting paths/rules without matching values. It is not an exhaustive detector: arbitrary passwords, opaque secrets and binary encodings can be missed. Inspect configuration and generated outputs before any publication. Inventory reports contain package metadata, not environment values.
