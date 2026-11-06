# Contributing and change control

One substantial task in progress at a time. Link each change to a milestone/task. Keep source and lockfile together. Use Node from .nvmrc and `npm ci`; never reuse an old workspace server for validation.

Ready: defined outcome, dependencies, owner, acceptance tests, assets/permissions, and approved cash requirement.
Done: relevant checks pass; visible behavior reviewed; migration/rollback documented; risks and validation evidence updated; no untracked P0/P1. A PR merge is not proof of external integration or commercial clearance.

Commands:
```
npm ci --cache .npm-cache
npm run check
npm run viewer:build
npm run build
npm run test:e2e
npm run build:mobile
node scripts/m0-audit.mjs
```

Chrome must be installed for the browser suite. Test server binds 127.0.0.1:8091 and refuses to reuse a process. Ordinary preview remains port 8087. The native export check builds JS/Hermes only. A restricted Windows shell may need additional execution access for esbuild/Hermes; record environment failures separately from application failures.

Before committing: inspect staged diff, exclude personal records/secrets and private reference backups, run secret-pattern scan. Record exact failed checks too. No `npm audit fix --force`, schema reset, force push, public visibility change or paid deployment as a routine fix.

Rollback code into a fresh checkout. Database migrations require a backup and explicit forward/backward compatibility review; never erase a user's records to restore a UI version. Keep future build/CI changes dependency-pinned and permissions minimal.
