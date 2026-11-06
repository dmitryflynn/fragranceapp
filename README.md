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
- Collection: track multiple bottles, samples and decants separately; edit size, currency, purchase date/price, packaging, remaining estimate and shelf; mark an item empty with 0% remaining; remove individual items with confirmation.
- Missing fragrances: private custom entries participate in the catalog, inventory, diary and backup.
- Sampling: plan a sample, record an impression and rating, then choose try again / consider a bottle / not for me. Tests are distinct from purchases.
- Houses: filter All / Owned / Sampled / Wishlist / Not tried. A house discovery edit is explicitly not its entire current or historical catalog.
- Journal: record and delete private wears, with optional personal longevity, projection and trail observations.
- Achievements: dated collector and explorer paths; full bottles only count for current ownership. Duplicate sizes do not inflate completion. Samples and decants count toward exploration. Earned snapshots survive later removals and lineup changes.
- Profile: reduce motion, export/merge JSON backups, review conflicts, sign in/sync when configured, and reset this device after explicit confirmation.
- Insights: free counts and most-worn; premium adds note overlap, a 30-day recap, neglected fragrances, exclusion controls, purchase-cost-per-recorded-wear estimates and shelf backdrop preferences. Unknown prices are never inferred, currencies remain separate, and estimates are not resale valuations.

## Cloud accounts and synchronization

1. Create a Supabase project and run `supabase/migrations/001_library.sql`.
2. Copy `.env.example` to `.env`. Set the public project URL and publishable/anon key. **Never put a service-role key in a public Expo environment variable.**
3. Configure Supabase email confirmation/delivery and your redirect URLs. Restart Expo after changing environment variables.
4. Sign in from the app. Guest data is retained and claimed by the account at first sync.

All library tables use account isolation. The atomic RPC checks the expected server revision and mutation ID. Records persist locally before the UI acknowledges saving. Pending mutations and tombstones survive restarts. Sync runs after edits and on foreground/reconnect, with a manual **Sync now** action. Interrupted uploads retry idempotently; concurrent edits keep both versions for explicit review. Resolved versions remain in exported history. Imports merge and surface collisions instead of replacing the device library. Sync pulls paginated rows rather than stopping at the server's default row limit.

Signing out retains local data. Sync refuses to upload an account-owned local library into another account; export and explicitly reset the device library before switching accounts. Core browsing is available without login.

This migration was exercised in isolated PostgreSQL tests, but live auth/email, two physical devices, offline-to-online network transitions and the deployed Supabase project still need integration QA with your configuration. Account deletion and published privacy/support pages must be added before app-store release.

## Catalog and assets

The seed is original editorial starter content. It intentionally omits unverified release years, perfumers, community scores and note pyramids. Suggested occasions/seasons and size availability need editorial review. Brand links are research pointers, not a license to copy brand photography or a claim of commercial affiliation. No external review dataset has been imported.

The Tom Ford GLB was generated locally from the earlier reconstruction; its front material and label now reference the supplied photograph. Photo and 360° views are explicitly distinguished. The catalog now references 12 actual brand product photographs in addition to the supplied Tom Ford photograph. Source URLs and rights status are recorded in src/productPhotos.ts. These public image references are not a claim of commercial permission; clear rights before a public launch. Entries without accessible photography show an explicit missing-photo placeholder, never invented bottle packaging. Clear original/licensed product imagery and catalog content for commercial use before launch. The 100 mL model's hidden dimensions and spray remain approximations.

The **Catalog workspace** validates/exports drafts. Publishing requires a signed-in user whose server-controlled `app_metadata.catalog_admin` is true. Ordinary users cannot grant themselves that role or publish through direct API calls. Published metadata is read remotely and cached for offline use, without app releases. Entries support HTTPS `photo` + `photoRights`, and `modelUrl` + `modelRights`; asset hosts must allow CORS.

Remote interactive models use GLB, meters and Y-up. Their node names must begin with **Cap**, **Actuator**, and **Nozzle emitter** (spaces or underscores supported). Actuator children must include the nozzle. Cap origin is its opening; the common controller lifts it 27 mm then moves it 59 mm sideways. Actuator movement is 2.2 mm along local Y and mist initially follows global +Z. These are **the included bottle's controls**, not universal physics. New packaging must be authored to this contract or supplied with a dedicated controller before publication. The current editor does not automatically derive arbitrary mechanical assemblies.

`assets/fabulous.glb` is about 560 KiB. The self-contained Three.js viewer is about 1.62 MiB and loads only on request. It renders on interaction, uses a reusable fine-scattering/soft-packet mist with 2,800 fine samples and 140 soft packets, limits device pixel ratio and avoids network/CDN dependencies. WebGL failure retains the image and collection tools. To rebuild after changing viewer code/model:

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

## Validation

```powershell
npm run check          # TypeScript, lint, Vitest domain/storage/PostgreSQL tests
npm run build          # Production web export and offline asset cache
npm run preview        # Local SPA server on 8087
npm run test:e2e       # Chrome phone-sized and desktop flows
npm run build:mobile   # iOS and Android JavaScript/Hermes exports
```

Playwright uses installed Chrome. Tests cover multiple formats/reload/offline navigation, private custom fragrances, sample decisions, diary persistence, and cap/spray data isolation. PostgreSQL tests cover per-account reads, revision conflicts, idempotency, blocked direct record writes, entitlement protection and catalog administration.

Signed native builds, physical iPhone/Android GPU responsiveness, thermal/battery behavior, accessibility services, email delivery and real purchase sandboxes are not established by these tests. Current npm advisories include moderate upstream Expo build-tool `glob`/`minimatch` dependencies; no high or critical production advisory was reported in the audit run. Do not use an automatic forced downgrade of the SDK to silence those advisories.

## Code map

- `src/app`: Expo Router screens.
- `src/domain.ts`, `src/store.ts`: identities, durable records, revisions, merge/conflict rules and achievements.
- `src/provider.tsx`: session, cloud synchronization, remote catalog and entitlement state.
- `src/components`: mobile/web adapters, image fallback and bottle viewer.
- `viewer` and `scripts/build-viewer.mjs`: offline Three.js renderer generation.
- `supabase`: database policies/RPC and server-side purchase verification.

Public social feeds, messaging, trading, resale valuations and authenticity verification are deliberately excluded.
