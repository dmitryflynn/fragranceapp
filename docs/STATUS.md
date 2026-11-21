# Current plan position

M0: engineering baseline established; founder-only security/recovery, legal eligibility and independent backup confirmations remain open.
M1: started; Washington sources and asset register prepared. Registration, final name, rights clearance and commercial authorization incomplete.
M2: next parallel work is participant recruitment and problem interviews. No research participants or demand evidence yet.
M3–M12: not complete; existing prototype features do not satisfy their production gates automatically.

Verified baseline: 70 automated tests, 20 browser flows on phone/desktop, production web export and the backend policy guard. Native JS/Hermes exports and Expo Doctor were not rerun after the backend increment; the previous revision passed. See VALIDATION.md, docs/m0 and docs/backend for detailed limits and outstanding risks. No production release or payment enabled.

## Updated owner gates
Kirkland/King County confirmed. Agreement eligibility is blocked until the founder's stated March 1 date (assumed 2027, verify). A Windows passkey exists, but independent account recovery is unverified. WD Passport backup is proposed, not executed or proven encrypted. These confirmations narrow the outstanding tasks without completing them. No drive has been formatted, encrypted or modified.

## Prototype increment
Added real-history rotation card, sample queue and wishlist deep navigation. No demo activity is injected into personal collections. M1 deliverable/blocked-task matrix is in docs/m1/COMPLETION.md; M1 is not closed while legal authority, identity and asset permissions remain unresolved.

Prototype validation: typecheck/lint, 70 tests, the backend policy guard, production web export and 20 browser flows passed. Browser suite supports E2E_PORT for isolated runs. Physical device and independent visual approval remain pending.

## Backend v1.1 increment
Added account export/deletion and a stable web deletion resource; authenticated RevenueCat webhook, canonical entitlement state, transfer/refund/expiry handling, entitlement history, deterministic expiry and scheduled reconciliation; incremental sync cursor with full-pull fallback, server payload validation and a per-account quota; catalog validation, publication metadata and admin-only revision audit; health endpoint, CI and an operator runbook. No live Supabase/RevenueCat deployment, scheduler run or backup restore has been executed. Issue/PR creation is prepared in `docs/backend/GITHUB-RELEASE-PLAN.md`; this workspace has no GitHub API credentials.
