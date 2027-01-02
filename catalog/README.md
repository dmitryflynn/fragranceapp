# KOLONE's own list

`scents.tsv` holds the catalog, one scent per line: id, name, brand, year, audience, top, heart, base, perfumer, and how many shops we know sell it. `pages.tsv.gz` names the pages behind each line. `scripts/compile.mjs` turns both into what the app reads, and `accords.mjs` works out each scent's profile from its notes.

- Most notes are adapted from the open data of [riechtteuer.com](https://github.com/vincent-vonberg-cloud/riechtteuer-data), release of December 29, 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): names cleaned, notes put into our words. Commercial use is allowed with credit, which the app gives under Credits & sources. The rest are from brands' and shops' own pages.
- A note counts only when a page for that scent lists it, not a page for its men's, women's or stronger version, or for an imitation.
- Year and audience are blank unless the sources agree.
- A scent known from one shop only is rare: found in search, never offered as a pick.
- No notes, votes, ratings or pictures from Fragrantica are in here. Two traces remain: known scents keep the id they always had, so saved shelves keep working, and many names are spelled as before.
- Product photos need permission. Until a shop feed gives it, the app draws the bottle.

To correct a scent, change its line and run `npm test`. Never reuse an id.
