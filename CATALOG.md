# KOLONE catalog

Fragrance facts live in [library/](library/README.md). The build compiles that folder into `.compiled/data`, an index with a shared dictionary and 128 detail files split by id. Rows run name, house, year, top, heart, base, perfumer, accords, id, audience. Run npm test to rebuild and validate.

The browser worker handles search and recommendation messages. Results are paginated, but the worker still loads the complete compact index and scans it for text search. Measure memory and search latency on target phones as the catalog grows. For larger catalogs move query processing behind a paginated search API retaining the worker response shape. The private prototype stores the shelf, wishlist, custom entries and notes in browser storage. Cross-device synchronization requires a separate authenticated persistence layer.

Season labels are inferred by weighting accord cues above note cues. Similarity uses inverse frequency of shared accords and notes normalized by candidate tag count. It requires two shared tags. User tastes are seeded from saved records and explicit preferences. No community wear statistics are implied.

## Private image service

Run node scripts/build.mjs after source changes. Run node scripts/test.mjs and node test-catalog.cjs. The development server keeps uploads in memory. The hosted Worker uses BUCKET. Keep access owner-only. Write access relies on the private site gate and same-origin checks.

The private catalog resolves Fragrantica thumbnail URLs on demand using numeric source IDs. External images are best effort. R2 preview entries are reused within upstream cache limits, capped at one day. Expired entries are overwritten on next successful fill. The browser may retry the source directly if the Worker cannot serve an image. Before commercial distribution, replace these external lookups with a licensed feed and clear temporary cache entries.

Owner images are listed in a per-account index and stored as immutable files. Older uploads on Sites use a pointer under refs/. The phone resizes and re-encodes images before sending, with no original retained. Do not open uploads to other users without individual access control, server-side decoding and moderation. Set retention rules for unused objects before scaling.

## Releases

Add or replace records with `npm run library -- add new.json`. If one of the four Home records changes, copy `.compiled/data/featured.json` into the `rows` line of `public/app.js`. The tests fail until they match.

The server now answers paginated queries and uses an in-memory index per warm worker. The browser worker is the fallback for offline or failed requests. Profile can save the index for offline search. Locally saved shelf rows remain available even if a detail shard cannot load. The offline cache does not contain cloud records or private uploads. New releases replace the app cache and preserve the downloaded index separately. Refresh the offline catalog in Profile to update it.

The signed-in user ID supplied by the private hosting gateway scopes online snapshots and new photo references. Mount this worker only behind a gateway that strips visitor-supplied identity headers. The original unscoped photo references are retained separately. Only migrate those after verifying account ownership. Browser state is local to the browser profile and is intended for a single collector. Sync is opt-in. Changing an existing online revision requires an exact match. A conflict requires selecting the local or remote copy, with export available before selection.

## Ingredient photography

These Wikimedia Commons files carried CC0 declarations on the source pages. They were resized and encoded as WebP. Other ingredient photos load from the catalog image service with a direct image retry. Verify rights for wider distribution. The original display names and source links follow.

- [coffee.webp](https://commons.wikimedia.org/wiki/File:Coffee_-_Massachusetts.jpg)
- [grapefruit.webp](https://commons.wikimedia.org/wiki/File:Grapefruit_free.jpg)
- [jasmine.webp](https://commons.wikimedia.org/wiki/File:Common_jasmine.jpg)
- [lavender.webp](https://commons.wikimedia.org/wiki/File:Lavender_Flower_Closeup.jpg)
- [lemon.webp](https://commons.wikimedia.org/wiki/File:Lemon_with_white_background.jpg)

## Scent fit and discovery

The build computes catalog frequencies with scripts/frequency.mjs. The client and catalog worker share the model in public/model.js. The score is an affinity index from 0 to 100. Its weights are heuristics and have not been calibrated against held-out user ratings. Keep the score separate from the daily ordering, which also promotes variety across brands and scent profiles. Run npm test to check contrasting feedback, exclusion, and ranking behavior.

### Learning from impressions

A low rating opens optional feedback. Other ratings expose the same panel under My impressions. Specific feedback limits what transfers to other scents. Intensity needs observed projection. For a blend, two or more prominent notes narrow the combination. Seasons default to Northern Hemisphere meteorological seasons and can be set manually in Profile. A seasonal vote replaces the general rating for that season. The bottle’s own rating is excluded from its fit.

The profile compares opposite ratings against up to 32 examples per side and reduces conflicting evidence. Pair effects use up to ten notes per example and require repeat evidence or a blend selection. The catalog receives up to 180 pair terms and 16 reference vectors. Only the strongest pair in each direction contributes. A matching ranked accord and user observations can increase a note’s weight. These are proxies for perception, not measured concentrations.

## Recommendations

Ranking uses notes, accords and the collector's own ratings, shelf, wears and feedback. It does not read crowd ratings, vote counts or community standouts, so a replacement catalog needs only names, houses, notes and ordered accords. Related notes share a family in `public/model.js`. An avoided note removes a scent. An avoided accord removes it only when it is one of the first two, and otherwise counts against it. Reissues are hidden when normalized names match within a house and at least 35% of the smaller note list overlaps. Missing note lists fall back to names. Daily picks use bounded variation, with the fourth slot rotating among alternatives within ten adjusted points. These are ranking heuristics, not validated probabilities.

Hosted and offline search score from flat arrays in `public/search.js`. That arithmetic must match `evaluateFit`, and `scripts/recommendation-test.mjs` checks both.

## Backend operations

The build writes two workers from the same source. `dist/server` runs on Sites and trusts the gateway identity header. `dist/vercel` ignores that header and accepts only a session that `vercel/session.mjs` has verified. Run `npm run build:vercel` for Vercel. There, one function serves every file, so the catalog is not public.

Vercel needs `KOLONE_SECRET`, at least 32 random characters, `KOLONE_ACCOUNTS`, and a connected private Blob store. Create a code with `npm run access-code -- name` and add the printed entry to `KOLONE_ACCOUNTS`, separated by commas. Replacing an entry signs that person out everywhere. Changing the secret signs everyone out. Redeploy after either change. If settings are missing the site returns 503. Check `/api/health`.

Online backups keep the copy from before each burst of edits and before any save that removes entries. The ten newest snapshots are kept, then one per older day, up to 30 and 12 MB. Collectors download backups, remove photos and delete online data at `/account`. After deletion, sync stays off until it is turned on again there.

Photos are listed in one index per account, limited to 300 photos and 200 MB. Replacing or removing a photo deletes its old files. On Sites, files under `objects/` from before this change can be shared between accounts and are not deleted automatically. Sessions last 90 days after the last visit. Signing out ends that session on the server, and `/account` can end every session. A copied cookie may still load app files for up to a minute on another instance, but not collections. Add any new outside image host to `vercel/policy.mjs`.

Rate limits are counted per running instance, so they slow abuse and are not a strict quota.

## Invitation signup and device storage

On Vercel, give each collector a unique configured access code. Both /signup and /login authenticate a preassigned identity. Do not share one invitation between collectors. Sites uses the hosting gateway identity. The onboarding draft is saved locally only after confirmation. Automatic backup is opt-in. Returning collectors can restore a cloud copy before creating a profile.

A fresh server identity is required to open the app. The saved search index can still be used if connectivity drops during a session. Browser storage is namespaced per account and is not encrypted. Sign-out ends the server session but leaves local data on the device. Unassigned legacy saves never sync automatically. The owner-private Sites preview offers explicit device recovery. A multi-account Vercel deployment requires a prior export for legacy local-only data, or restoration from the account backup.
