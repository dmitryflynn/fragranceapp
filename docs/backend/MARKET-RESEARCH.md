# Backend market research and product implications

Research date: November 20, 2026. This is qualitative evidence from public
reviews, forums, competitor pages and platform policy, not a statistically
representative survey. It is used to choose backend priorities, not to claim
market validation or willingness to pay.

## What collectors say they need

| Evidence | Finding | Backend implication |
|---|---|---|
| [Parfumo App Store reviews](https://apps.apple.com/us/app/parfumo/id1220565521) include “I wish I could download my inventory into a working document” and repeated complaints that fragrances are missing from the database. | Ownership and portability matter, and no catalog is complete. | Provide a complete account export, preserve private custom entries in sync, and make catalog provenance/validation explicit. A submission workflow is the next catalog-growth increment. |
| A [Fragrantica Club thread](https://www.fragrantica.com/board/viewtopic.php?id=353948) complains that “I Had” and “For Test” are counted in wardrobe totals, making a collection look larger than it is. | Collectors care about accurate ownership semantics, not just item counts. | Keep bottles, samples, decants, wishlist and tested states as separate record kinds; never derive a misleading “collection size” from all records. |
| [Dram's 2026 comparison](https://www.gotdram.com/best-perfume-collection-apps) highlights a private wardrobe with “no account, no ads, no subscription” and offline use as a differentiator, alongside one-time pricing and local SwiftData. | Privacy, offline access and not being forced into an account are purchase criteria. | Keep local-first operation and optional sync. The backend must never become a gate on the user's own records. |
| [Reddit r/Perfumes](https://www.reddit.com/r/Perfumes/comments/1kvj00g/do_you_have_an_app_recommendation_to_catalog_your/) and [r/fragrance](https://www.reddit.com/r/fragrance/comments/1u9cfmp/fragrance_apps_to_track_your_favorites/) recommendations repeatedly favor Parfumo for collection tracking, wear logs and custom categories. | The baseline expectation is collection + wear tracking + custom organization, not social feeds. | Invest in sync correctness, export and catalog governance before adding community features. |
| Parfumo reviews report broken detail loading and ScentShelf reviews report incorrect notes assigned by AI. | Reliability and data accuracy are trust issues; feature breadth does not compensate for them. | Use optimistic concurrency, idempotent writes, immutable sync cursors, server-side payload validation, and no automated note inference. |
| Fragrantica's numbered “Submit the Missing Fragrance” threads (part 57 active in September 2026) collect hundreds of replies; users report requests that were never entered and wrong notes/images after entry, and a moderator confirms forum requests are handled only when time allows: [thread](https://www.fragrantica.com/board/viewtopic.php?id=352499), [submissions](https://www.fragrantica.com/board/viewtopic.php?id=353297). | Demand for contribution exceeds the editorial team's capacity, and a public thread is a poor queue. | Provide a structured, authenticated submission queue with evidence URL, duplicate detection, rate limits and an admin review/audit path instead of an open form. |
| A Parfumo App Store review (September 2025) says half the reviewer's collection is missing and asks to add private perfumes because waiting for the database is impractical: [App Store](https://apps.apple.com/us/app/parfumo/id1220565521). | Missing entries directly break collection and wear tracking. | Keep private custom entries in sync (already supported) and shorten the path from “missing” to a reviewed catalog draft. |

## Competitive frame

| Product | Strength shown publicly | Gap Scent Library can own |
|---|---|---|
| Fragrantica | Large fragrance database and community; wardrobe shelves. | Dated interaction complaints and category-count confusion; no strong portable personal archive story. |
| Parfumo | Large database (its Play listing cites 231,000+ fragrances), collection tracking, wear log, custom categories; free with ads/IAP. | Users still cannot always add missing fragrances or export a working document. |
| FlaconKeep | Private local wardrobe, no account, no ads, offline, one-time Pro. | Limited cross-device backup and no server-side account lifecycle. |
| Dram / Kaori / ScentShelf | Identification, insights, recommendations and polished collection UX. | AI/data-accuracy skepticism; users still want their own records to remain exportable and private. |
| Scent Library (this app) | Editorial 16-edition seed, private custom entries, local-first library, optional sync, explicit evidence labels, no brand photography. | Not a complete market database. The defensible backend is a trustworthy, portable, private record with auditable catalog publishing. |

## Platform requirements that are not optional

- [Apple App Store Review Guideline 5.1.1(v)](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion) requires apps that support account creation to let people initiate deletion in the app. Deactivation is not sufficient, and any web completion link must go directly to the deletion page.
- [Google Play's account deletion requirement](https://support.google.com/googleplay/android-developer/answer/10144311) requires an in-app path **and** a web resource where deletion can be requested, with that URL entered in Play Console.
- [RevenueCat's webhook guidance](https://www.revenuecat.com/docs/integrations/webhooks) recommends an authorization header, optional HMAC signing, idempotency by event id, and re-reading `GET /v1/subscribers` after a webhook so entitlement state has one canonical shape.
- [Supabase's `deleteUser`](https://supabase.com/docs/reference/javascript/auth-admin-deleteuser) requires the service-role key and runs only on a server. The client must never receive that key.

## Decisions adopted

1. **Account export and deletion are backend features, not settings-page copy.** The export is generated from RLS-scoped rows; deletion runs server-side, erases RevenueCat data where configured, and returns a non-identifying receipt.
2. **Billing is an append-only, idempotent state machine.** Webhook events are recorded by provider event id, canonical subscriber state is preferred, stale events cannot overwrite newer state, and a scheduled reconciliation catches missed deliveries.
3. **Sync moves from full snapshots to keyset deltas.** A `(updated, id)` cursor keeps transfers bounded; the client falls back to the full pull against an older schema. Server-side payload validation and a per-account ceiling prevent malformed or abusive data.
4. **Catalog publishing is auditable.** Validation, publication metadata and immutable revisions make the editorial catalog defensible when a source or rights record is challenged.
5. **No social feed, marketplace, authenticity guarantee or AI note inference.** These are intentionally excluded product decisions; adding them would create moderation, liability and accuracy obligations that the evidence does not justify.
6. **Catalog growth is a moderated queue, not an open wiki.** Contributors submit a validated, evidence-linked candidate; duplicates are detected against published entries and pending proposals; an admin approves into a draft and publishes separately. This keeps the catalog auditable while removing the forum-thread bottleneck that collectors complain about.

## Limitations

- The sample is small and self-selected; review pages and forums over-represent vocal users.
- Competitor feature claims come from their marketing pages and store listings, not hands-on testing.
- Prices, free tiers and feature sets change; they are not commitments.
- No interviews, willingness-to-pay study or retention data were collected for this pass.
- Store policy pages were read on the research date; re-check them before submission.
