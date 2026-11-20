# Historical baseline validation (M0)

> Historical record: this is the November 5, 2026 M0 baseline. The current
> repository state is validated in [VALIDATION.md](../../VALIDATION.md) and the
> backend contract is in [docs/backend](../backend/).

Verified November 5, 2026 in the relocated Windows workspace.

- Locked install: passed (Node 24.18.0, npm 11.16.0); workspace-local cache. Restricted-shell cache access initially failed; installation succeeded with approved execution access.
- TypeScript and lint: passed.
- Domain/storage/PostgreSQL/cache tests: 25 passed across four files. Includes NULL revision rejection and anonymous access checks.
- Web production export and embedded viewer build: passed.
- Android and iOS JS/Hermes exports: passed. These are not signed binaries or physical-device tests.
- Browser execution: all 12 cases logged success on isolated port 8091 (phone-sized Chrome and desktop). Final runner summary was interrupted; individual results are preserved.
- Pattern scan: no detected credential patterns; 930 lockfile package records, zero missing license labels. Metadata does not establish license compliance or exhaustive secret detection.
- npm audit: 15 moderate, zero high/critical. Expo/tooling glob/minimatch chain; suggested major downgrades not applied. Raw report retained.

Evidence logs are local ignored files under docs/m0/evidence; machine-readable manifests and audit metadata are versionable. Original source archive and private references are under ignored .baseline. The source archive hash is versionable.

No live Supabase auth/email, deployed database, real billing, native signing, iPhone or Android runtime validation was performed. Visual baselines copied from the original workspace are historical; they are not new independent visual approval. M3/M6 visual acceptance remains open.
