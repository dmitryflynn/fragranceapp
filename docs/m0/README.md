# M0 — Controlled baseline

Date: November 5, 2026 (America/Los_Angeles).

## Scope and status
M0 establishes a recoverable source baseline, reproducible checks, inventories, decisions and change controls. It does not certify the app for production or complete M1–M12. This source is a private prototype; do not interpret browser tests as physical-device, deployed-auth or payment evidence.

| Task | Status | Evidence / remaining action |
|---|---|---|
| M0-01 Preserve application | Complete locally | Original source SHA-256 manifest; private baseline archive; reference hashes and original Blender/spec files in `.baseline/reference`. |
| M0-02 Repository ownership | Partially complete | Founder selected `dmitryflynn/fragranceapp`; authenticated CLI confirmed private/empty. Remote configured. Recovery email, MFA and access policy require founder verification. No change to repository visibility. |
| M0-03 Reproducible baseline | See validation report | Lockfile installation, typecheck/lint/tests, web and native exports, isolated browser suite. |
| M0-04 Feature audit | Complete | FEATURE-INVENTORY.md distinguishes implementation from integration verification. |
| M0-05 Dependency inventory | Complete, risk recorded | Machine-readable dependency/license inventory and current npm advisory report. Advisory remediation is not falsely marked complete. |
| M0-06 Configuration boundaries | Complete for baseline | CONFIGURATION.md, ignore rules, source/artifact pattern scan, authorization review. Live credential/settings audit remains unavailable. |
| M0-07 Decision register | Complete | DECISIONS.md records confirmed choices, defaults and open decisions. |
| M0-08 Founder constraints | Partially complete | Washington; 10 hands-on hours/week; iPhone 14, Watch; listed bottles. Legal contracting eligibility, backup storage and account recovery confirmation pending. |
| M0-09 Severity | Complete | SECURITY.md and risk register. |
| M0-10 Change review | Complete locally | Issue form, PR template, CONTRIBUTING.md and reproducible validation workflow. Remote enforcement depends on repository setup/plan. |

## Read first
- VALIDATION.md: exact checks, limitations, evidence locations.
- FEATURE-INVENTORY.md: what exists and what remains.
- DECISIONS.md: owner choices and unresolved facts.
- CONFIGURATION.md: public/server boundaries and safe setup.
- RISKS.md: findings, mitigations and future gates.
- CONTRIBUTING.md at repository root: definition of ready/done.

## Baseline recovery
The previous workspace remains untouched. `.baseline/original-source.zip` is a local copy of pre-M0 source; its hash is in evidence. Reference materials remain private because rights are not cleared. To recover, extract into a NEW directory, compare hashes, install from its lockfile and rerun checks. Never overwrite a working user library to roll back code. Source archival is not a backup of customer data.

## External completion checklist (owner)
- Confirm GitHub recovery email, MFA and intended collaborators (default owner-only).
- Confirm ability to enter vendor/store agreements; do not send IDs or birth dates in issues.
- Select encrypted backup location outside the working directory; OneDrive synchronization alone is not a tested independent backup.
- Specify exact bottle editions, sizes, packaging generations and access permission before M6.
- Recruit Android device access before claiming Android readiness.

No external backend, store submission, charge or public deployment is part of M0.
