# Scent Library

An Expo / React Native app for iOS, Android and web. The working starter includes a private offline library, 16 editorial fragrance editions across four houses, and one interactive Tom Ford bottle. It is not a comprehensive licensed fragrance database or an app-store release.

## Open it

Requirements: Node 24 LTS and npm. From this directory:

```powershell
npm ci
npm run web
```

For the prebuilt web preview:

```powershell
npm run preview
```

Open http://127.0.0.1:8087. If `dist` is absent, run `npm run build` first. Browser offline access becomes available after the first complete online load; only public application assets are cached. Your library uses local device storage independently of the asset cache. Clearing browser/app data removes local data, so export or enable cloud backup.

### Browser tests

```powershell
npm run build
npx playwright install chromium
npm run test:e2e
```

The suite starts its own server on port 8091 and drives the built app in Playwright's bundled Chromium, so a system Chrome install is not required. On a minimal Linux image, install Chromium's shared libraries (`npx playwright install-deps chromium`, which needs root) and at least one font family; a machine with no fontconfig configuration crashes the headless renderer before any test runs.

For native development:

```powershell
npx expo start
```

Use an SDK 58-compatible client. Native purchases require a custom development build; do not use an Expo Go purchase simulation as proof of real billing. The included EAS development profile uses the installed `expo-dev-client`:

```powershell
npx expo install expo-dev-client
npx eas-cli@latest build --profile development --platform android
npx eas-cli@latest build --profile development --platform ios
```

You supply your Expo/EAS account, signing credentials and store accounts. No external deployment, account creation, charge or app-store submission was performed. Replace the example application identifiers before publishing. `npm run build:mobile` validates JavaScript/Hermes exports; it does not create signed APK/IPA files or establish on-device performance.

## Working flows

- Discover: search names, houses, concentrations and notes; filter scent families.
- Detail: key notes and note explanations, evidence-labeled performance, available sizes, collection/wishlist/sampling actions, journal entries and comparisons.
- 3D: choose **Explore in 3D**, rotate, pinch/scroll, remove the cap, spray, and replace the cap. Spray never writes collection/diary records or estimates consumption. Reduced motion removes mist and makes cap transitions instant.
- Collection: track multiple bottles, samples and decants separately; edit size, currency, purchase date/price, batch or lot code, opening date, acquisition source, packaging, remaining estimate and shelf; mark an item empty with 0% remaining; remove individual items with confirmation.
- Missing fragrances: private custom entries participate in the catalog, inventory, diary and backup.
- Sampling: plan a sample, record an impression and rating, then choose try again / consider a bottle / not for me. Tests are distinct from purchases.
- Houses: filter All / Owned / Sampled / Wishlist / Not tried. A house discovery edit is explicitly not its entire current or historical catalog.
- Journal: record and delete private wears, with optional personal longevity, projection and trail observations. **Wear today** on Discover starts an entry from what you already own, and the journal picker searches rather than listing the whole catalog.
- Achievements: dated collector and explorer paths; full bottles only count for current ownership. Duplicate sizes do not inflate completion. Samples and decants count toward exploration. Earned snapshots survive later removals and lineup changes.
- Profile: reduce motion, export/merge JSON backups or export a CSV spreadsheet of items, wears and lists, review conflicts, sign in/sync when configured, and reset this device after explicit confirmation.
- Insights: free counts and most-worn; premium adds note overlap, a 30-day recap, neglected fragrances, exclusion controls, purchase-cost-per-recorded-wear estimates and shelf backdrop preferences. Unknown prices are never inferred, currencies remain separate, and estimates are not resale valuations.

## Cloud accounts and synchronization

1. Create a Supabase project and apply `supabase/migrations/001_library.sql`, `002_reject_null_revision.sql`, then `003_backend_hardening.sql` in order.
2. Copy `.env.example` to `.env`. Set the public project URL and publishable/anon key. **Never put a service-role key in a public Expo environment variable.** Server secrets belong in Supabase function secrets; see [docs/backend/RUNBOOK.md](docs/backend/RUNBOOK.md).
3. Deploy the edge functions (`verify-premium`, `export-account`, `delete-account`, `revenuecat-webhook`, `reconcile-entitlements`, `health`) and configure a RevenueCat webhook plus a daily scheduler as described in the runbook.
4. Configure Supabase email confirmation/delivery and your redirect URLs. Restart Expo after changing environment variables.
5. Sign in from the app. Guest data is retained and claimed by the account at first sync.

All library tables use account isolation. Writes go through an RPC that validates the record shape, checks the expected server revision and mutation ID, and caps active records per account. Records persist locally before the UI acknowledges saving. Pending mutations and tombstones survive restarts. Sync runs after edits and on foreground/reconnect, with a manual **Sync now** action. Later syncs pull only changes through an `(updated, id)` cursor; the client falls back to a full paginated pull if the migration is not deployed. Interrupted uploads retry idempotently; concurrent edits keep both versions for explicit review. Resolved versions remain in exported history. Imports merge and surface collisions instead of replacing the device library.

Signing out retains local data. Sync refuses to upload an account-owned local library into another account; export and explicitly reset the device library before switching accounts. Core browsing is available without login.

**Account lifecycle.** Profile can export a complete server-generated account document and permanently delete the cloud account. Deletion requires typed confirmation, warns that an active App Store/Play Store subscription is not canceled, attempts RevenueCat erasure, and returns a receipt with no email or user id. The stable web resource `/delete-account` opens the authenticated flow for Google Play's deletion URL. Device data is kept until the user resets it. See [docs/backend/API.md](docs/backend/API.md).

**Billing.** RevenueCat webhooks are authenticated (shared header and optional HMAC), idempotent by event id, and prefer canonical subscriber state. Cancellation, refund, expiration, billing-issue grace, transfers and duplicate/out-of-order delivery have explicit behavior. A scheduled reconciliation expires past-due access, re-reads bounded subscribers and retries queued billing erasure. Entitlements remain client-read-only.

**Catalog.** Published catalog writes are validated in the database (HTTPS source, required editorial fields, note structure, positive sizes, model URL plus rights record) and every insert/update/delete is recorded in an admin-only revision history. Publishing sets the timestamp and actor.

The schema and functions were exercised in isolated PostgreSQL tests with simulated JWT claims, and the browser suite covers local behavior. Live auth/email, two physical devices, deployed RLS, RevenueCat sandbox purchases/refunds, webhook delivery, backup restore and the deployed Supabase project still need integration QA with your configuration. Published privacy/support pages and store listings remain owner/legal deliverables before app-store release.

## Catalog and assets

The seed is original editorial starter content. It intentionally omits unverified release years, perfumers, community scores and note pyramids. Suggested occasions/seasons and size availability need editorial review. Brand links are research pointers, not a license to copy brand photography or a claim of commercial affiliation. No external review dataset has been imported.

The Tom Ford GLB is locally generated geometry only and carries no textures. Its interactive view renders a satin bottle with a blank ivory label plate; the modelled brand lettering is hidden and nothing is projected onto the glass. The detail screen distinguishes the **Bottle** illustration from the separate **360°** model. All 36 MFK editions use the reference-informed reconstructions supplied for this review through `assets/models/manifest.json`. They are exported from the supplied `MFK_Draft_Collection.blend` with Blender 5.2 so transmission, IOR and baked metal roughness survive instead of being guessed from an MTL, then merged into one shared-geometry library (`assets/models/mfk-library.glb`: 623 KiB, 36 scenes over 33 meshes and 26 materials). A scene keeps its own node, material and size but shares the deduplicated buffers, so 36 editions cost one file rather than 36. Five of them carry editorial notes and a family; the other 31 have no notes, family, seasons, occasions or perfumer in this repository, so they are presented as **model studies** — name, concentration, size and model only, with the detail screen saying the editorial fields are not recorded. Every entry is labelled **reference-informed model · preview scale**: the 94.62 mm height and 58 mm width are the export's artist preview scale, real bottle dimensions are unmeasured, and the reference-derived label artwork is deliberately not bundled. Replace the manifest entries and catalog `model` keys with rights-cleared, measured GLBs when available. Every bottle image in lists, cards, comparisons and detail is a vector illustration drawn at runtime by `src/components/BottleArt.tsx` from the fragrance's own colour and house monogram. No brand product photography, packaging artwork or third-party image URL ships in this repository or in the web build; brand names appear as plain text to identify editions. Clear catalog text and brand-name use with counsel before launch. The 100 mL model's hidden dimensions and spray remain approximations.

The **Catalog workspace** validates/exports drafts. Publishing requires a signed-in user whose server-controlled `app_metadata.catalog_admin` is true. Ordinary users cannot grant themselves that role or publish through direct API calls. Published metadata is read remotely and cached for offline use, without app releases. Entries may attach an HTTPS `modelUrl` + `modelRights` for interactive geometry; asset hosts must allow CORS. Product photography is intentionally not supported.

Remote interactive models use GLB, meters and Y-up. Their node names must begin with **Cap**, **Actuator**, and **Nozzle emitter** (spaces or underscores supported). Actuator children must include the nozzle. Cap origin is its opening; the common controller lifts it 27 mm then moves it 59 mm sideways. Actuator movement is 2.2 mm along local Y and mist initially follows global +Z. These are **the included bottle's controls**, not universal physics. New packaging must be authored to this contract or supplied with a dedicated controller before publication. The current editor does not automatically derive arbitrary mechanical assemblies.

Every production or replica model must pass the 1:1 acceptance gate, `npm run models:check -- <file.glb> --spec <spec.json>`. It measures the real-world bounding box in millimetres, checks it against a measured spec within tolerance, verifies the Cap/Actuator/Nozzle-emitter contract, and enforces triangle and byte budgets. The 36 unmeasured MFK reconstructions are checked scene by scene for their integration contract only (94.62 mm × 58 mm × 58 mm for 30 editions, 94.54 mm for the four Cologne forte, 132.32 mm for the two Colognes; base at the origin, Cap/Actuator/Nozzle nodes, no textures); they are not a 1:1 result. Measured today, `assets/fabulous.glb` is 144.42 × 72.94 × 38.22 mm with no textures, so it is a study, not a verified replica. The capture protocol, the three legitimate model sources and the limits of generated 3D are documented in [docs/3d/BOTTLE-MODELS.md](docs/3d/BOTTLE-MODELS.md).

`assets/fabulous.glb` is about 560 KiB and the whole 36-edition MFK library is 623 KiB. The self-contained Three.js viewer bundles all 37 models in about 3.2 MiB and loads only on request; the shared library replaced five separate 361 KiB GLBs (4.8 MiB viewer) and adds 31 editions for less than one of them. The merge drops `TEXCOORD_*` because the assets are texture-free by policy — the UVs were about 60% of the buffer (125 meshes / 2,066 KiB → 33 meshes / 623 KiB). It renders on interaction, uses a reusable fine-scattering/soft-packet mist with 2,800 fine samples and 140 soft packets, limits device pixel ratio and avoids network/CDN dependencies. WebGL failure retains the bottle illustration and collection tools. The glass editions render in an in-canvas studio: the `.blend`'s three disk area lights recreated as rect lights plus a painted equirectangular studio map, transmissive glass at the source IOR, an opaque juice volume with the source's fill line and vertical light profile, polished champagne/silver cap finishes and a tighter contact shadow. The orbit camera fits each edition's own bounds (95–132 mm), so the tall Cologne bottles are not cropped. The renderer is tuned against Cycles frames of the same scenes: a screen-space backdrop matches the studio sweep, AgX at exposure 1.25 matches the tones, and the sealed OUD lacquer bodies hide the fill and carry a tinted, sharp dielectric specular so their flat facets mirror the studio floor like the render. `viewer/main.ts` accepts a `#catalogue` hash that swaps its orbit camera for the `.blend`'s orthographic camera (700×850, ortho scale 0.127629 m), so an app screenshot can be laid beside a Cycles frame at matched framing. It is still a real-time approximation: screen-space transmission cannot reproduce the path tracer's total-internal-reflection edges, caustics or internal parallax, the app renders no label artwork, and facet highlights differ where the real light rig differs. Those comparisons and their residuals are reported in the PR for this change. To rebuild after changing viewer code/model:

```powershell
npm run viewer:build
```

## Optional premium billing

The app includes RevenueCat offer loading, store purchase and restore adapters for native builds. With no keys, it explicitly shows that purchasing is unavailable. It never invents a price or enables premium after a fake purchase.

1. Create real iOS/Android store products and a RevenueCat offering granting the entitlement `collector_plus`.
2. Set the two platform public SDK keys from `.env.example`.
3. Deploy `supabase/functions/verify-premium` with JWT verification enabled. Configure `REVENUECAT_SECRET_KEY` only as a server secret; Supabase supplies its own server environment keys.
4. Purchase/restore sends the signed-in Supabase user ID to RevenueCat, then calls the server verification function. Only server-verified entitlement data is stored in `entitlements`; client writes are prohibited. Sandbox-test purchases, restores, expirations, refunds and account changes before release.

The included verifier checks current RevenueCat entitlement state. A production webhook/scheduled reconciliation service is still needed to propagate refund/revocation changes promptly to all devices; configure cancellation/renewal disclosures and store policies before enabling products. The web preview intentionally has no checkout.

## Sampling retailer links

A fragrance page can link to sampling retailers for that fragrance. With no configuration these are plain searches and earn nothing. Set `EXPO_PUBLIC_AFFILIATE_QUERY` (for example `sca_ref=12345`) to append your own tracking query; the disclosure line changes only when a query is configured. The app never presents a retailer link as a recommendation, a price guarantee or a partnership, and no retailer supplies catalog data or ratings.

## Validation

```powershell
npm run check          # TypeScript, lint, Vitest domain/storage/PostgreSQL tests
npm run build          # Production web export and offline asset cache
npm run preview        # Local SPA server on 8087
npm run test:e2e       # Chrome phone-sized and desktop flows
npm run build:mobile   # iOS and Android JavaScript/Hermes exports
npm run backend:check  # RLS, function JWT policy, secret boundaries
```

Playwright uses installed Chrome. Tests cover multiple formats/reload/offline navigation, private custom fragrances, sample decisions, diary persistence, and cap/spray data isolation. PostgreSQL tests cover per-account reads, revision conflicts, idempotency, blocked direct record writes, entitlement protection, incremental sync cursors, record validation/quotas, billing idempotency/ordering/transfers/expiry, export scoping, and catalog validation/audit. RevenueCat unit tests cover the event matrix, subscriber state, HMAC verification and payload minimization. CI runs the same checks plus the production web export and browser flows.

Signed native builds, physical iPhone/Android GPU responsiveness, thermal/battery behavior, accessibility services, email delivery and real purchase sandboxes are not established by these tests. Current npm advisories include moderate upstream Expo build-tool `glob`/`minimatch` dependencies; no high or critical production advisory was reported in the audit run. Do not use an automatic forced downgrade of the SDK to silence those advisories.

## Code map

- `src/app`: Expo Router screens.
- `src/domain.ts`, `src/store.ts`: identities, durable records, revisions, merge/conflict rules and achievements.
- `src/provider.tsx`: session, cloud synchronization, remote catalog and entitlement state.
- `src/components`: mobile/web adapters, image fallback and bottle viewer.
- `viewer` and `scripts/build-viewer.mjs`: offline Three.js renderer generation.
- `supabase`: migrations for RLS/RPC/sync/billing/catalog, edge functions and their shared logic. Operational and contract details are in [docs/backend](docs/backend/).

Public social feeds, messaging, trading, resale valuations and authenticity verification are deliberately excluded.
