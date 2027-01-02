# September 2026 supplement

Adapted from [Fragrantica Perfumes by ledecanteur](https://www.kaggle.com/datasets/ledecanteur/fragrantica-perfumes), September 20, 2026 snapshot. The derived supplemental rows, prominence data and note image index are shared under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The source describes Fragrantica data. Third-party photographs, brand marks and the original catalog require separate rights review. Keep this preview noncommercial.

The selector normalizes labels, rejects collisions with existing IDs and duplicate names within a house and year, ranks rated releases with tiered notes, then writes 18,000 additions as gzip JSON encoded in base64. The note index chooses the most frequent image reference per label. The prominence step extracts up to two highly ranked notes for eligible releases. These are estimates. Personal feedback takes precedence.

Run npm test to build the checked-in data and verify it. To regenerate from the same upstream ZIP, run these commands from the repository root.

    python3 catalog/select.py /path/to/archive.zip
    node scripts/build.mjs
    python3 catalog/prominence.py /path/to/archive.zip
    npm test

Retain previously issued IDs when upgrading snapshots. Before switching hosts, export the collection on the original host and verify a restore on the new one. Device storage is origin-specific. Photo uploads are separate from collection exports.

## The rest of every brand

`select.py` stopped at 18,000 scents and skipped every one whose notes are published as one flat list. On December 31, 2026 `complete.py` compared our catalog with the full release and added everything it still lacked, in `more-*.b64`: first the rest of the 3,224 brands we had, then the brands we did not carry at all. It reads the compact copy of the same release in [almanac](https://github.com/davidbeck45/almanac), under the same CC BY-NC-SA 4.0 license.

To redo it for a newer release, delete `more-*.b64`, run `node scripts/build.mjs`, `python3 catalog/complete.py /path/to/almanac`, and build again.

Those with fewer than 20 votes in the source are marked as rare in `scripts/compile.mjs`. Search, brand pages and the bottle scan find them. Daily picks, similar scents and Ask KOLONE never offer them, and they stay out of the counts behind fit scores.

## Newer than the source data

`newest.txt` lists scents that appeared on Fragrantica between September 2026 and January 2, 2027, after the release was gathered, and 292 older and newer ones from the pages of 80 brands the release lacks. All have an id, name and brand. Some also have a year, audience or notes. None have accords, so they are rare too and never offered as picks. A row stops counting once `more-*.b64` or `own.mjs` has the scent.

- Ids, names and brands come from the history of two public feeds of new Fragrantica pages, [fragrantica-rss](https://github.com/mrs-baotus/fragrantica-rss) and [fragrantica-monitor](https://github.com/xiaomingzzmiu-sys/fragrantica-monitor), and from about 30 brand pages read on December 31, 2026, which also gave years and audiences. About 2,100 of the ids given out in that time are still unknown.
- Notes for 1,153 of them, found without paying for data. 70 came on January 2, 2027, mostly from brands' own shops. The first 1,083:
  - 461 from [riechtteuer.com](https://github.com/vincent-vonberg-cloud/riechtteuer-data), release of December 29, 2026, CC BY 4.0. It reads them from shop and maker pages. 431 have the same brand and exactly the same name. 30 differ only in spelling and were matched by eye.
  - 444 from the shops of the brands themselves, or a shop that sells them, read on December 31, 2026.
  - 149 from single Fragrantica pages, for better-known brands, and from one shop page.
  - 13 from a public [list of Muscent products](https://github.com/elifkaramehmeto/perfumatch), translated from Turkish. It names main notes only, so they sit in the heart.
  - 16 are copies: a hair mist, body spray, solid or oil, or a festive edition, of a scent the catalog already has notes for. Extraits and reformulations are not copied.
- Notes were put into the words the catalog already uses, so "Calabrian bergamot peel" is bergamot. Words with no match, such as waffle cone, were left out. A list with no top, heart and base goes in the heart.
- 5,954 still have no notes. Most are from small brands without a readable shop. Reading them one Fragrantica page at a time works, but the reader limits how many.

## Notes and a photo, or not shown

Since January 2, 2027 a scent is in search, brand pages and the bottle scan only once it has notes and somewhere to get a photo. `scripts/compile.mjs` leaves the rest, 6,180 then, out of the index. Their rows stay here and their records stay in the build, so one already on a shelf keeps working. Add its notes and it appears with the next build.

## Only in shops

`shops.txt` holds 4,598 scents that Fragrantica does not list, or lists under a name we could not match, gathered on January 2, 2027. 916 of them are from 69 brands we did not carry, and the rest from 442 brands we did. 4,376 have notes.

- 4,517 are from the open data of [riechtteuer.com](https://github.com/vincent-vonberg-cloud/riechtteuer-data), release of December 29, 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), adapted: names cleaned, notes put into our words. Unlike the main source, that license allows commercial use with credit.
- 81 are from brands' own shop pages.
- For a brand we had, a scent is in only if it has notes, and two shops or the brand's own shop sell it. A new brand is in only if at least three of its scents, and a quarter of them, have notes. Shops' own copies, sets, and names close to one we had were left out.
- The ids are ours: an 8 and eleven more digits. Fragrantica has no photo of these. `shop-pages.txt` names up to three shop pages for each, from the same two sources, and the server shows the main picture of the first page that has one. The pictures belong to the shops and brands. Five scents have no page yet. Keep an id when its scent is later found elsewhere, since people may have it on their shelf.
- They are rare too: found in search, never offered as picks.

## Added by hand

`own.mjs` holds scents that neither source has, such as Hawthorne Work and Play. Add one there with its published notes, then run `npm test`.
