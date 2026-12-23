# KOLONE library

The one place fragrance facts live. The build reads this folder and nothing else.

- `fragrances/*.jsonl` holds one fragrance per line, filed by the first letter of the house.
- `order.json` is the browse and search order. It still follows popularity in the borrowed data. Replace it with KOLONE's own usage when there is enough.
- `sources.json` says where records came from and whether they may be used in a paid product.
- `photos.json` holds photos we have permission to use. They are shown before borrowed ones.
- `settings.mjs` turns every borrowed image off in one step.

## A record

    {"id":"10000000","name":"…","house":"…","year":2026,"for":"unisex","top":["lemon"],"heart":["…"],"base":["…"],"accords":["citrus","woody"],"by":["…"],"from":"kolone","proof":["https://…"]}

`accords` run strongest first. `for` is men, women or unisex. Leave out what is unknown. Crowd ratings and vote counts are not accepted. `checked` lists public-domain Wikidata items that agree on name, house and year.

Ids never change, because saved shelves point at them. Ids below 10,000,000 arrived with the borrowed records.

## Making it ours

    npm run library -- report
    npm run library -- add new.json
    npm run library -- launch

`add` takes a list of records without `id` or `from`. Each needs `proof`, a link to the house or a retailer where the facts were checked. Other fragrance databases are refused as proof. Adding a fragrance that is already here replaces the whole borrowed record and keeps its id. Write accords from the notes and your own judgement, not by copying another site.

`launch` fails while any record or image is borrowed. Reformatting borrowed data does not make it ours. A record is only KOLONE's once someone has checked the facts independently.

## Photos

Stores give approved affiliate partners a product feed with a studio photo of each bottle. Read the terms first: they decide whether photos may be shown, cached and used beside a paid plan.

    npm run photos -- feed.csv store-name https://link-to-the-terms
    npm run photos -- feed.csv store-name https://link-to-the-terms --apply

The first command only reports matches. Sets, testers and body products are skipped, and so are names shared by several releases. Keep the feed file itself out of this public repository. Photos you or collectors take can be added in the app.

## Credit and license

Records marked `snapshot` come from [Martin Carossino's cleaned Fragrantica snapshot](https://github.com/MartinCarossino/analisis-perfumes-fragrantica), which states no license.

Records marked `supplement`, and the ingredient numbers in `public/note-images.js`, are adapted from [Fragrantica Perfumes by ledecanteur](https://www.kaggle.com/datasets/ledecanteur/fragrantica-perfumes), September 20, 2026, and shared under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Labels were normalized, duplicates removed, and ratings and vote counts dropped. Noncommercial use only.

Bottle photos and brand marks belong to their owners.
