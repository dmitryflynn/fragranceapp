# September 2026 supplement

Adapted from [Fragrantica Perfumes by ledecanteur](https://www.kaggle.com/datasets/ledecanteur/fragrantica-perfumes), September 20, 2026 snapshot. The derived supplemental rows, prominence data and note image index are shared under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The source describes Fragrantica data. Third-party photographs, brand marks and the original catalog require separate rights review. Keep this preview noncommercial.

The selector normalizes labels, rejects collisions with existing IDs and duplicate names within a house and year, ranks rated releases with tiered notes, then writes 18,000 additions as gzip JSON encoded in base64. The note index chooses the most frequent image reference per label. The prominence step extracts up to two highly ranked notes for eligible releases. These are estimates. Personal feedback takes precedence.

Run npm test to build the checked-in data and verify it. To regenerate from the same upstream ZIP, run these commands from the repository root.

    python3 catalog/select.py /path/to/archive.zip
    node scripts/build.mjs
    python3 catalog/prominence.py /path/to/archive.zip
    npm test

Retain previously issued IDs when upgrading snapshots. Before switching hosts, export the collection on the original host and verify a restore on the new one. Device storage is origin-specific. Photo uploads are separate from collection exports.

## Added by hand

`own.mjs` holds scents that neither source has, such as Hawthorne Work and Play. Add one there with its published notes, then run `npm test`.
