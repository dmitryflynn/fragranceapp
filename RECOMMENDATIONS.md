# Free recommendations v2

Run `npm ci`, then `npm test` to compile the catalog and verify the server, browser and offline scoring paths. `npm run build:vercel` builds the authenticated app. No model account, subscription, location permission or external inference service is involved.

## Matching

- `public/model.js` and the optimized `public/search.js` share the scent vector, stage contribution and single-signal adjustment. Scent Fit measures compatibility on a 2–98 scale. It has no probability interpretation.
- A lone explicit positive signal is bounded when there are no supporting comparisons. An avoided note or leading avoided accord excludes the candidate. Later avoided accords receive a penalty. Exact ingredient searches remain available.
- A stage observation votes only for the listed ingredients in that stage. Opposing votes cancel and a small prior shrinks sparse evidence. Explicit stage feedback replaces broad inference from an overall rating unless there is additional targeted feedback or a seasonal vote. The opening, heart and drydown receive 25%, 35% and 40% of a bounded 20-point adjustment. This is a hypothesis to evaluate. A missing stage contributes zero.
- Index field 9 is a string of bit masks parallel to the note IDs. Bits 1, 2 and 4 denote top, heart and base. The build derives them from the same shards as the detail page. Older offline indexes omit this feature until refreshed.
- Strong evidence requires at least six directly evaluated scents and four reliable matching signals, with a downgrade for opposing near matches.

## Daily discovery

Home reranks two shortlists of 100 candidates, one of scents that are easy to find and one of everything else, and alternates between them. It uses time, season, weather, occasion, recent appearances and the first 150 shelf IDs. Catalog position is excluded. Leads viewed within seven days are left out unless nothing else fits. See FREE_PLAN.md. The remaining positions favor familiarity, shelf variety and exploration. These policies never change the displayed Scent Fit.

Views stay scoped to the current account on this device. Only featured cards count. The engine uses at most 120 entries from the last 30 days and ignores today's views during reranking. Hide suppresses up to 300 IDs on this device. Settings restores hidden picks without changing ratings. Only IDs needed for filtering and presentation are sent alongside the normal catalog request. No impression timestamps or review text go to the ranking service.

## Evaluation

- `node scripts/discovery-bench.mjs` runs 30 deterministic days for four synthetic profiles. It checks variety, cold-start concentration and the average score difference against the same engine with no presentation history. It assumes the user views the lead only. These checks measure behavior, not satisfaction.
- `node scripts/evaluate-ratings.mjs --demo` checks the local held-out evaluation tool. For an authorized local export use `node scripts/evaluate-ratings.mjs < /path/to/export.json`. Keep exports outside this repository. The script uses only ratings on known catalog IDs, holds out 20% (at least five), and reports aggregate coverage, precision at five, negative rate at five and NDCG at ten. It excludes shelf, journal and trial signals to avoid leaking test outcomes. Unscored test items receive a neutral 50. A random split of already rated items is subject to selection bias and cannot measure unseen discovery quality.
- For a release decision, compare the same splits across versions on consenting collector data. Review first-week and mature profiles separately. Review false positives and explicit exclusions before adjusting weights.
