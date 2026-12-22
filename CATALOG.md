# KOLONE catalog

Source snapshot from https://github.com/MartinCarossino/analisis-perfumes-fragrantica/blob/main/fra_cleaned.csv. Verify data and image licensing before broader distribution. Ratings and counts are historical.

Rebuild with Python 3 using `python build_catalog.py path/to/fra_cleaned.csv` from the project root. Run `node test-catalog.cjs` before publishing the generated dist directory together. Preserve existing numeric Fragrantica IDs and retain retired IDs so saved bottles continue to resolve.

The index encodes repeated strings as dictionary references. Detail records are partitioned by ID modulo 128. Fields in order are name, brand, year, top, heart, base, perfumer, accords, ID, audience, rating and rating count. Custom entries can omit trailing fields.

The browser worker handles search and recommendation messages. Results are paginated, but the worker still loads the complete compact index and scans it for text search. Measure memory and search latency on target phones as the catalog grows. For larger catalogs move query processing behind a paginated search API retaining the worker response shape. The private prototype stores the shelf, wishlist, custom entries and notes in browser storage. Cross-device synchronization requires a separate authenticated persistence layer.

Season labels are inferred by weighting accord cues above note cues. Similarity uses inverse frequency of shared accords and notes normalized by candidate tag count. It requires two shared tags. User tastes are seeded from saved records and explicit preferences. No community wear statistics are implied.

## Private image service

Run node scripts/build.mjs after source changes. Run node scripts/test.mjs and node test-catalog.cjs. The development server keeps uploads in memory. The hosted Worker uses BUCKET. Keep access owner-only. Write access relies on the private site gate and same-origin checks.

The private catalog resolves Fragrantica thumbnail URLs on demand using numeric source IDs. External images are best effort. R2 preview entries are reused within upstream cache limits, capped at one day. Expired entries are overwritten on next successful fill. The browser may retry the source directly if the Worker cannot serve an image. Before commercial distribution, replace these external lookups with a licensed feed and clear temporary cache entries.

Owner images use a per-fragrance pointer under refs/ and immutable content-addressed objects. The phone resizes and re-encodes images before sending, with no original retained. Changing a pointer does not delete past objects. Do not open uploads to other users without individual access control, server-side decoding and moderation. Set retention rules for unused objects before scaling.
