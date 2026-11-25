# 1:1 bottle models — feasibility, capture and acceptance

The product goal is a bottle you can inspect in the app that is size-accurate,
looks like the real object in your hand, and behaves like it (cap, actuator,
spray). This document separates what is achievable, what it costs, and what
"1:1" means as a testable property.

## Current state

- `assets/fabulous.glb` is generated in-repo. Measured by
  `npm run models:check` it is **144.42 mm H × 72.94 mm W × 38.22 mm D**,
  16,384 triangles, **no textures**, base 0.58 mm above the origin. The README
  already calls its dimensions approximations; that is now confirmed, not
  assumed.
- `assets/models/mfk-*.glb` are five MFK editions (Baccarat Rouge 540 EDP and
  Extrait, Grand Soir, Gentle Fluidity Silver, Aqua Universalis EDT) exported
  from each edition's native `.blend` by `npm run models:import`. Each measures
  **94.62 mm H × 58 mm W × 58 mm D**, base at the origin, 15,596 triangles and
  **no textures**. Glass exports as `KHR_materials_transmission` with the source
  IOR of 1.46 and the liquid at 1.36; the cap keeps its baked metal roughness,
  including the procedural value glTF would otherwise drop to a matte 1.0. The
  58 mm width is the export's artist preview scale, not a measurement, and
  commercial rights are uncleared: these are reference-informed
  reconstructions, not verified replicas.
- All bundled models are registered in `assets/models/manifest.json`. A
  catalog entry's `model` key selects one; an `https://` `modelUrl` overrides
  it. The viewer preserves GLTF materials for non-`fabulous` keys and keeps the
  legacy lacquer treatment only for the Tom Ford study model.
- Remote models can be attached per catalog entry through `modelUrl` +
  `modelRights`. The viewer requires a `Cap`, an `Actuator` and a
  `Nozzle emitter` node, metres, Y-up, base at the origin.
- Nothing in the repository proves a model's real-world size, and no capture or
  authoring pipeline is documented. This document and the checker close the
  verification gap; the assets themselves still have to be produced.

## Local model manifest

`assets/models/manifest.json` is the source of truth for bundled geometry:

```json
{
  "schema": 1,
  "default": "fabulous",
  "models": [
    { "key": "fabulous", "file": "assets/fabulous.glb", "label": "…" },
    { "key": "mfk-br540-edp", "file": "assets/models/mfk-br540-edp.glb", "label": "…" }
  ]
}
```

`npm run viewer:build` validates the schema, keys, default, repository-relative
paths and the 12 MiB per-model limit, then embeds every file in the offline
viewer. Catalog entries reference a `key` through `Fragrance.model`; the five
MFK entries point at their own key (`mfk-br540-edp` and so on).

To import a new edition, or replace one of the five:

1. Copy its `<edition>/<edition>.blend` into the export folder and add the
   key/edition pair to `scripts/import-mfk-models.mjs`. The `.blend` is the
   source of truth; the sibling `.obj`/`.mtl` cannot carry transmission, IOR or
   procedural roughness.
2. Run `BLENDER_BIN=<blender 5.2+> npm run models:import -- --source <export
   folder>`. Blender `scripts/blender/export-mfk-model.py` drops the
   reference-derived label artwork and the studio floor, bakes linked roughness
   and metallic values, converts Z-up to glTF Y-up and writes
   `assets/models/<key>.glb`. The script then verifies metres, base, control
   nodes, IOR, zero textures and the absence of artwork before reporting.
3. Add or update its manifest entry, then point the affected `Fragrance.model`
   values at the new key.
4. Measure it with `npm run models:check -- <file>` and pair it with a measured
   spec only when the numbers are measured, not inferred.
5. Rebuild the viewer and re-run the app checks.

The import deliberately drops `Front_artwork_reference_crop` and `label.png`:
that artwork is derived from official product imagery and its commercial rights
are uncleared, so no brand artwork ships in the bundle. None of these files is
a 1:1 acceptance result.

## Why generated 3D cannot meet this bar

A service search for "photoreal, dimension-accurate 1:1 replicas of branded
fragrance bottles with GLB export" returned no suitable API. Generative 3D
(text-to-3D or single-image-to-3D) has three disqualifying properties:

1. **No metric scale.** Output is normalized; nothing ties it to millimetres.
2. **Hallucinated geometry.** Bottle shoulders, cap seams, glass thickness and
   label placement are invented, so the result is a lookalike, not a replica.
3. **Rights.** A generated lookalike of a branded bottle is still trade-dress
   copying, and the output licence does not grant brand rights.

Generative models remain useful for stylized placeholder art, never for the
"holding the bottle" promise.

## The three legitimate sources (ranked)

| Rank | Source | Accuracy | Photorealism | Rights | Effort / cost |
|---|---|---|---|---|---|
| 1 | Brand-supplied CAD or press GLB | Exact | Excellent if materials included | Written permission required | Negotiation; may be free, may be licensed |
| 2 | Photogrammetry of a bottle you own | ±0.5–1 mm on outer dimensions with a scale reference | Very high for opaque parts; glass needs care | Your own photo rights; brand trade dress still needs legal review | Camera + turntable + free Meshroom or a paid app/scan service |
| 3 | Parametric CAD from caliper measurements | Exact outer dimensions, simplified shape | Stylized, not photoreal | Clean (your own model) | Modeller time per SKU |

Photogrammetry is the realistic path to "looks genuinely real" without a brand
deal. Glass is the hard part: clear glass confuses photogrammetry, so scan the
filled, labelled bottle with a matte anti-glare spray (temporary, removable) or
capture the glass shell separately and rebuild it with a transmissive material.
The cap, collar and label are usually scanned or modelled separately.

## Capture protocol (per SKU)

Measurements first, photos second. Use digital calipers and record in
millimetres:

| Measurement | Where |
|---|---|
| Overall height | base to top of cap |
| Body height | base to shoulder/neck junction |
| Width, depth | widest point of the body |
| Cap diameter, cap height | widest point, seated |
| Neck/collar diameter | below the cap |
| Label box | width × height and its offset from base/edges |
| Fill line | base to liquid level, for liquid rendering |
| Mass | empty and full, for a "real weight" cue |
| Glass tint | neutral/cool/warm, plus a reference photo |

Photo set:

1. Turntable, 36 positions at 10° (or 72 at 5° for the cap and label).
2. Three exposures per position (bracketed) to keep highlight detail.
3. Cross-polarized lighting for glass; a matte black backdrop; no coloured
   bounce. Include one shot with a ruler/ArUco marker in frame for scale.
4. Fixed lens, fixed distance, locked focus and white balance.
5. Optional: a second pass with the cap removed to capture the neck, actuator
   and nozzle.

Processing: align → dense mesh → retopology to 60k–120k triangles → UV unwrap →
4K PBR bake (base colour, roughness, normal; transmission/opacity for glass) →
export GLB in **metres, Y-up**, origin at the centre of the base → split nodes
into `Cap…`, `Actuator…`, `Nozzle emitter…` → run the acceptance gate.

## Spec file

Every model is paired with a spec next to it, e.g.
`assets/models/<fragrance>-<size>.spec.json`:

```json
{
  "id": "example-bottle-100ml",
  "fragranceId": "example",
  "sizeMl": 100,
  "units": "m",
  "dimensionsMm": { "height": 121.4, "width": 61.8, "depth": 39.2 },
  "toleranceMm": 1,
  "baseToleranceMm": 1,
  "budget": { "triangles": 120000, "bytes": 8000000 },
  "source": "photogrammetry",
  "measuredBy": "initials + date",
  "rights": "own capture of a purchased bottle"
}
```

The example file in the repository is illustrative; its numbers are not a real
bottle.

## Acceptance gate

```bash
npm run models:check -- assets/fabulous.glb                  # measure only
npm run models:check -- assets/models/x.glb \
  --spec assets/models/x.spec.json --report artifacts/x.json # acceptance
```

The gate fails, with the axis and both values, when:

- any outer dimension differs from the spec by more than `toleranceMm`;
- the base is not at the origin within `baseToleranceMm`;
- `Cap`, `Actuator` or `Nozzle emitter` is missing;
- the triangle or byte budget is exceeded;
- a required texture set is absent;
- the file is not a valid GLB v2, or the spec is not in metres.

Recommended tolerances: ±1.0 mm on overall height/width/depth, ±0.5 mm on cap
and collar diameters, ±2 mm on label placement. Tighter than that is not
meaningful for a hand-measured bottle and a consumer screen.

**What the gate does not prove:** photorealism, material correctness or brand
fidelity. Scale and rigging are objective; "looks real" needs a visual review
against reference photos at matched focal length, plus a check that the label
and glass read correctly under studio lighting.

## What the shipped viewer matches, and what it cannot

The viewer is a real-time rasteriser, not a path tracer. For the glass editions
it rebuilds the `.blend` studio: the three DISK area lights become
`RectAreaLight`s plus an environment map, the sweep is drawn in-canvas so the
transmission pass has something to refract, and glTF transmission + IOR render
the flacon with its real glass response. Tone mapping is Neutral rather than
AgX so mid-tone metal stays as saturated as the Cycles frame.

What is deliberately different from Cycles, and cannot be closed in WebGL:

- **No caustics and no dispersion.** Light does not focus through the flacon onto
the floor, and the glass does not split colour.
- **The juice is a thin transmissive volume, not an absorbing fluid.** three.js
  renders only opaque geometry into the transmission buffer, so a transmissive
  liquid behind transmissive glass would vanish entirely; the material is kept
  refractive with a short attenuation path instead of being drawn as opaque milk.
- **Area-light shadows are faked.** A soft radial contact shadow stands in for a
  ray-traced penumbra.
- **No label.** The plaque crop is official packaging artwork with uncleared
  rights, so both the GLB and the in-app render show bare glass where it sits.

The supplied `preview.png` in each edition folder is the comparison target.

## Rendering requirements for "as if I was holding it"

- Physical glass: `MeshPhysicalMaterial` with transmission ≈ 0.9–1.0,
  IOR 1.5, low roughness, thickness per wall estimate; render with an
  environment map (studio softboxes), not flat lights.
- Liquid: a separate mesh with absorption colour and a meniscus at the fill
  line; no fake caustic decals unless baked.
- Label: scanned at ≥ 600 dpi, colour-managed, placed as a texture; typography
  is packaging artwork and needs rights like any other brand asset.
- Cap and collar: metal/plastic roughness variation from the scan, not a single
  uniform value.
- Shadow: one soft contact shadow; no baked drop shadow into the asset.
- Budget: 60k–120k triangles, 4K textures, GLB under 8 MB so mobile loads stay
  reasonable.

## Interactivity contract

The viewer lifts the cap 27 mm and slides it 59 mm, moves the actuator 2.2 mm
and emits mist along +Z. These are the shipped controller's constants. A model
whose cap opens differently (flip-top, twist, splash) needs either a new
controller or acceptance that the animation is approximate. Split geometry into
the three control nodes; do not animate the whole bottle.

## Rights and legal

- `modelRights` is required before publication and is validated in the database.
- Photographs you take of a bottle you own give you copyright in the photos, not
  a licence to the brand's trade dress. Get counsel before publishing freely
  distributed replicas of branded packaging, and expect some brands to refuse.
- Never use scraped brand CAD, marketplace GLBs, or generated lookalikes without
  documented rights.

## Rollout

1. **P0 — three hero SKUs.** Measure and scan three owned bottles across two
   bottle shapes. Gate them, publish through `modelUrl`, review on a phone at
   matched focal length.
2. **P1 — per house.** Batch capture by shape family; reuse materials and label
   workflows.
3. **P2 — coverage fallback.** Parametric, size-accurate models for the rest,
   labelled as illustrative, so every entry has correct dimensions even before
   it has a photoreal scan.

## Open items

- No physical bottle, camera rig, turntable or scanning service is available in
  this repository's workspace; no capture has been performed.
- Public product listings rarely publish exact bottle dimensions and often quote
  shipping dimensions. Treat them as leads, not measurements.
- The existing `assets/fabulous.glb` has no textures and is oversized for a
  100 mL Private Blend bottle; do not present it as a replica.
