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

## Something to buy

Picks for you, daily picks, the Friday drop and Ask KOLONE's search all judge a scent as a purchase (`recommendations` and `findScents` in `public/search.js`):

- `shelfOverlap` compares each candidate with every bottle on the shelf. Two different famous scents are almost never more than .45 alike (99th percentile of `familiarScents`), so points come off from there. Past .75, or when `comparedGroups` names it as a double of something owned, it is left out. Similar fragrances still shows doubles, because that is what it is for.
- `usualPrice` reads the usual spend from the shelf: the second dearest brand level, once three are known. Each level above it costs 6 points. A price someone asks for wins. Levels are our own estimates.
- `houseOpinions` adds up to 6 points for a brand they follow or rate well, and takes up to 6 off for bad ratings. `surroundings` also moves picks toward the price level of their favorites, and toward men's or women's scents when their favorites are mostly one and they gave no answer themselves.
- Hair mists, soaps, solids and the like are never offered (`sideProduct`).
- The first of Picks for you can be found in a shop when one fits within 8 points of the best. It names the favorite it is like.

None of this changes a Scent Fit score. Gifts ignore the giver's shelf.

## What to wear

`rotationOptions` in `public/rotation.js` adds up the day (`dayFit`), ratings, nightly answers, time since the last wear and recent leads.

- `dayWeather` uses the real high. 62° is the middle, 82° is fully warm, 42° fully cool. Rain counts for 30% on top of the temperature. Without a temperature, the word alone counts.
- An answer in the same weather counts 1.6 times, in the opposite weather half, and for the same kind of plan 1.4 times.
- `sameAgain` takes points off a bottle close to one worn in the last three days.
- `likelyStars` guesses up to one star either way for a bottle without a rating, once three opinions exist.

## Checked against real opinions

On January 2, 2027 the rules were compared with what people on a large fragrance site say, for about 20,000 scents. That data is not in this repository or the app, and no votes were copied into the rules: they stay general statements such as "leather suits winter".

| Question | Before | After |
|---|---|---|
| Does a scent's winter share follow the season people vote for? (rank correlation) | .60 | .71 |
| Spring, summer, fall | .49, .63, .44 | .59, .71, .61 |
| Evening rule against night votes | .63 | .67 |
| From one favorite and three it goes with, are its other companions ranked above equally known scents? (.5 is chance) | .85 | .92 |
| The same with three separate tastes, and with six | .73, .70 | .76, .73 |

Companions say what people who like one scent also like, which is close to satisfaction but not the same.

## Evaluation

- `node scripts/discovery-bench.mjs` runs 30 deterministic days for four synthetic profiles. It checks variety, cold-start concentration and the average score difference against the same engine with no presentation history. It assumes the user views the lead only. These checks measure behavior, not satisfaction.
- `node scripts/evaluate-ratings.mjs --demo` checks the local held-out evaluation tool. For an authorized local export use `node scripts/evaluate-ratings.mjs < /path/to/export.json`. Keep exports outside this repository. The script uses only ratings on known catalog IDs, holds out 20% (at least five), and reports aggregate coverage, precision at five, negative rate at five and NDCG at ten. It excludes shelf, journal and trial signals to avoid leaking test outcomes. Unscored test items receive a neutral 50. A random split of already rated items is subject to selection bias and cannot measure unseen discovery quality.
- For a release decision, compare the same splits across versions on consenting collector data. Review first-week and mature profiles separately. Review false positives and explicit exclusions before adjusting weights.

## Similar fragrances, search and the bottle scan

- **Similar**: notes and accords decide. The same audience adds 8 points and the opposite one takes 8 off, a shared perfumer adds 10 and the same house 4. Out of six similar scents, people agree on .77 instead of .62, and for 55% of scents on at least one instead of 46% (197 scents, checked against the same site).
- **Closest you own** and "Should I buy it" use the same likeness instead of counting shared notes, so a rare note says more than bergamot. Skip starts at .65, and sample first at .5.
- **Search** tries the words as typed. If no scent really has them, it tries other readings (`readings`: YSL, JPG, br540, edp, "number 5") and then the nearest spelling (`mend`), and the app says which words it used.
- **Labels**: when a label isn't clear, it is read again without the city or a line like "for him".
- **Evening plans** use the temperature at the hour of the plan, not the day's high.
