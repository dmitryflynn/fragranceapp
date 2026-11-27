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
- `assets/models/mfk-library.glb` holds all **36 MFK editions** exported from
  the supplied `MFK_Draft_Collection.blend` by `npm run models:import`, merged
  into one shared-geometry library: **36 scenes, 33 meshes, 26 materials,
  623 KiB**. Each scene keeps its own node, material and size but shares the
  deduplicated accessors, buffer views and meshes. 30 editions measure
  **94.62 mm H × 58 mm W × 58 mm D** at 15,596 triangles, the four Cologne
  forte 94.54 mm at 11,044 triangles and the two Colognes 132.32 mm at 15,588;
  every base is at the origin and **no textures** ship. Glass exports as
  `KHR_materials_transmission` with the source IOR of 1.46 and the liquid at
  1.36; the cap keeps its baked metal roughness, including the procedural value
  glTF would otherwise drop to a matte 1.0. The heights and the 58 mm width are
  the export's artist preview scale, not a measurement, and commercial rights
  are uncleared: these are reference-informed reconstructions, not verified
  replicas.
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
  "schema": 2,
  "default": "fabulous",
  "libraries": [
    { "file": "assets/models/mfk-library.glb", "note": "Shared geometry, one scene per edition." }
  ],
  "models": [
    { "key": "fabulous", "file": "assets/fabulous.glb", "label": "…" },
    { "key": "mfk-br540-edp", "scene": "mfk-br540-edp", "label": "…" }
  ]
}
```

`npm run viewer:build` validates the schema, keys, default, repository-relative
paths, the scene count and the size limits (4 MiB per library, 12 MiB per
standalone model), then embeds one library file plus the key → scene map in the
offline viewer. Catalog entries reference a `key` through `Fragrance.model`; all
36 MFK entries point at keys served from the shared library.

To rebuild the library, or add an edition:

1. Drop `MFK_Draft_Collection.blend` somewhere local and run
   `BLENDER_BIN=<blender 5.2+> npm run models:import -- --collection <file>`.
   The `.blend` is the source of truth; the sibling `.obj`/`.mtl` cannot carry
   transmission, IOR or procedural roughness. `--source <dir>` still works for
   a folder of per-edition `.blend` exports, and `--source <dir> --only <key>`
   rebuilds and verifies a single edition.
2. Blender `scripts/blender/export-mfk-collection.py` renders every scene once,
   drops the reference-derived label artwork and the studio props, bakes linked
   roughness and metallic values, converts Z-up to glTF Y-up and writes one GLB
   per scene. `scripts/build-mfk-library.mjs` then merges them into one scene
   per edition, deduplicating accessors, buffer views, materials and meshes and
   dropping `TEXCOORD_*` (the asset is texture-free, and the UVs were most of
   the bytes).
3. Add the edition to `scripts/mfk-editions.mjs` and its manifest entry, then
   point the affected `Fragrance.model` value at the new key.
4. Measure it with `npm run models:check -- <file>` and pair it with a measured
   spec only when the numbers are measured, not inferred.
5. Rebuild the viewer (`npm run viewer:build`) and re-run the app checks.

The import deliberately drops `Front_artwork_reference_crop` and `label.png`:
that artwork is derived from official product imagery and its commercial rights
are uncleared, so no brand artwork ships in the bundle. None of these files is
a 1:1 acceptance result.

## Editions without editorial data

Five editions have supplied notes and a family. The other 31 have no notes,
family, seasons, occasions or perfumer anywhere in this repository, so the app
presents them as **model studies**: the catalog row keeps the real name,
concentration and size, the family chip is omitted rather than guessed, and the
detail screen shows “Not recorded” with a one-line explanation. Do not fill
these fields from memory, marketing copy or another catalogue — that would turn
a model study into fabricated editorial data. `tests/model-assets.test.mjs`
asserts the 31 studies ship with empty notes, family, seasons and occasions.

## Matching the Cycles preview

The viewer can be compared with the source render directly. `viewer/main.ts`
switches to the `.blend`'s own orthographic camera when the URL hash is
`#catalogue` (700×850, ortho scale 0.127629 m, same position and direction).
The interactive camera instead frames each edition from its own bounds, so the
95 mm flacon and the 132 mm Cologne bottle both sit in frame with the same
relative margin.

The studio is rebuilt from the `.blend` values and then measured against four
Cycles frames at that framing:

- **Studio map.** A 1024×512 equirectangular canvas painted in code — dark room
  above, white floor below, a broad softbox in front of the flacon, a narrow
  dark card behind the camera, side and chamfer strips — converted with
  `PMREMGenerator.fromEquirectangular`. This is what gives the polished cap its
  white top and dark gold front; a featureless gradient left it flat beige.
- **Glass.** `MeshPhysicalMaterial` transmission 1, IOR 1.46, roughness 0,
  front faces only, 4.2 mm `thickness` (the mesh's real wall), a faint
  `attenuationColor` over a 12.5 mm attenuation distance, no dispersion. The
  thickness is a world-space refraction offset: 60 mm sampled the backdrop far
  from the juice and erased every internal edge. Tinted editions carry their
  authored glass colour in `attenuationColor`; three does not tint transmitted
  light with the material colour, so Kurky's amber otherwise washed out.
- **Juice.** three.js renders only opaque objects into the transmission buffer,
  so a transmissive liquid behind transmissive glass vanished and its own pass
  then painted a flat slab over the glass. The juice is now an opaque
  `MeshPhysicalMaterial` (its colour is the edition tint × the wall tint) whose
  shader adds the `.blend`'s vertical light profile — dark at the fill line,
  brightening to the lit heel, a 2 mm meniscus band, and the glass base's dark
  band below it. The exported liquid mesh also contains the headspace as solid
  geometry; above the 53.6 mm fill line those fragments are discarded, so the
  glass above the liquid is genuinely clear instead of an opaque white block.
- **OUD lacquer.** The near-opaque body is a blue dielectric, not a matte
  plastic. With the orthographic catalogue camera every flat side panel mirrors
  exactly one direction of the studio map: the right-hand face samples
  `u≈.30, v≈.44`, the floor just under the horizon. The map carries a cool
  bounce there, and the material's dielectric specular is tinted and lifted
  (`specularColor` .45/.65/1, intensity 3) with no white clearcoat, so the facet
  reads blue-grey instead of a neutral grey wall.
- **Cap and collar.** Polished champagne-gold and polished-silver finishes drop
  to roughness 0.055 so the softbox and the dark card produce the reference's
  white top plate and graded front; satin silver keeps its authored roughness
  and the actuator stays at its baked 0.21. The champagne tint is warmed a few
  percent so the cap and the collar behind it match the reference's hue.
- **Shadow.** A tighter soft contact shadow under the base; no baked drop
  shadow.

Measured on shared regions at 700×850 (Cycles mean → app mean, signed delta).
The OUD's right-hand lacquer facet — a flat panel reflecting a single map
direction — went from **147/148/150 (−23/−31/−40)** to **173/179/186
(+3/0/−4)** and stays inside 10. The BR540 left wall went from **+10/+13/+18**
to **+5/+6/+9**, and Kurky's body centre from **+20 G/+14 B** to **+9/+10**.

| region | BR540 | Kurky | OUD | Absolue |
| --- | --- | --- | --- | --- |
| backdrop top | 121→123 (+2) | 121→123 (+2) | 121→123 (+2) | 121→123 (+2) |
| backdrop bottom | 240→241 (+1) | 241→241 (0/+2/+3) | 238→241 (+3) | 240→241 (+1) |
| champagne/silver cap | 160/147/119→158/143/117 (−2/−4/−2) | same (−2/−4/−2) | same (−2/−4/−2) | 176/179/182→179/181/183 (+3/+2/+1) |
| neck | 175/160/126→178/163/134 (+3/+3/+8) | 176/157/123→178/163/134 (+2/+6/+11) | 172/157/125→178/163/134 (+6/+6/+9) | 170/172/174→180/181/181 (+10/+9/+7) |
| shoulder | 221/216/204→222/219/210 (+1/+3/+6) | 238/168/135→204/174/151 (−34/+6/+16) | 114/131/149→138/142/148 (+24/+11/−1) | 220/217/208→223/220/213 (+3/+3/+5) |
| body left | 202/198/187→207/203/195 (+5/+5/+8) | 211/138/101→218/146/109 (+7/+8/+8) | 64/85/110→58/81/106 (−6/−4/−4) | 202/198/187→207/203/195 (+5/+5/+8) |
| body centre | 219/215/203→217/214/208 (−2/−1/+5) | 231/149/110→230/158/120 (−1/+9/+10) | 66/85/108→59/82/108 (−7/−3/0) | 219/215/203→217/214/208 (−2/−1/+5) |
| body right | 202/200/196→213/212/210 (+11/+12/+14) | 208/177/166→215/181/171 (+7/+4/+5) | 170/179/190→173/179/186 (+3/0/−4) | 202/200/196→213/212/210 (+11/+12/+14) |

The shoulder geometry was rebuilt rather than faked. The flacon mesh carried a
straight 8-quad chamfer (rings at 59.6 mm / r 28 mm and 65.5 mm / r ≈ 9 mm, 16
spanning triangles) with correct exported normals; the defect was the missing
curvature, exactly as diagnosed. `roundShoulder()` in `viewer/main.ts` now finds
those two rings, drops the spanning triangles and re-emits each as six
subdivided strips on a quarter-round (`r(t)=rB+(rA−rB)·cos(πt/2)`, y linear),
with analytic per-vertex normals and interpolated UVs. The shoulder is a real
convex crystal surface now — 832 → 1,088 vertices — and the silhouette and
facet shading changed with it. It is applied to transmissive glass only, and to
a per-edition geometry clone: the OUD's opaque lacquer keeps the authored
chamfer, because rounding it caught a horizon highlight the reference does not
have (+24 R before, +29 R after).

The band was still flat after that, and the probes localised the cause in the
material, not the mesh. Rotating `scene.environment` through four quadrants
moved the shoulder by 0 levels, roughness 0 → .25 by 1, IOR 1.46 → 1.75 by 2,
yet a clearcoat (a dielectric layer added outside the transmission mix) moved
it 2–6. A control sphere built with the same glass material in the same scene
showed the same thing: no grazing-angle highlight at all. The reason is in
three's own `transmission_fragment`: `getIBLVolumeRefraction()` returns
`(1−F) · transmitted` and then

    totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );

With `transmission = 1` that discards the surface's entire specular lobe — the
environment reflection and the area lights' highlights — before it reaches the
frame. The missing energy is restored in `onBeforeCompile` by adding
`material.transmission * reflectedLight.indirectSpecular` back, so the
transmitted term keeps its (1−F) weight and the environment reflects off the
crystal through its own Fresnel. The control check after the fix: environment
rotation now moves the shoulder 5–6 levels, and the same sphere shows a rim.
The shoulder moved 196 → 201 and Kurky's right wall's blue excess collapsed
from −19 to +5. OUD's opaque lacquer is untouched (the shoulder fillet is
applied to transmissive glass only; rounding the lacquer measured +29 R).

Kurky's neck band was probed, not assumed: those pixels are the `Fixed_collar`
mesh, a separate metal object that shares the cap's material, and painting the
glass did not change them. The band is therefore metal, and it is moved by a
metal albedo choice — the collar gets its own cloned material tinted
(.96,.96,.93) because the .blend puts it in the cap's shadow while these area
lights cast none. The cap keeps its matched highlight (−2/−4/−2).

Per-vertex path lengths (ray-cast exit distances, 2–20 mm) were also measured
and used to drive three's *single* attenuation term
(`volumeAttenuation(length(transmissionRay), …)`), with the refraction offset
left at the true 4.2 mm wall. That experiment was reverted: with the added
specular in place it double-counted no longer, but it moved no region outside
noise, and the earlier variant that also drove the offset smeared the interior
into frosted glass. The juice stand-in's albedo was dropped from .76 to .70 to
keep the body walls in band once the glass regained its specular.

The shoulder was then closed through the map itself rather than reasoned about.
The studio is authored once on a canvas at the tones the rest of the rig is
matched to, then uploaded as linear half-float radiance: each texel is
converted with the sRGB curve the hardware applies to an sRGB texture, so with
no extra card the frame is the one the sRGB upload produced (full-frame diff
over 595,000 pixels: mean 0.002, maximum 1 level on 0.6% of pixels, every
measured region identical). The float format exists only to hold radiance above
1.0.

A probe rebuilt that map with one additive HDR card per position and read the
shoulder back. Cards are about 0.03 × 0.05 of the map:

| card | shoulder Δ (R/G/B) | body right | cap |
| --- | --- | --- | --- |
| u=.19 v=.62, radiance 8 | +2/+2/+2 | 0 | +4/+5/+6 |
| u=.19 v=.68, radiance 8 | +11/+12/+12 | 0 | 0 |
| u=.19 v=.70, radiance 16 | +15/+16/+16 | 0 | 0/+1/+1 |
| u=.19 v=.70, radiance 24 | +17/+18/+18 | 0 | 0/+1/+1 |
| u=.19 v=.70, radiance 40 | +20/+20/+20 | 0 | +1/+1/+1 |
| u=.25 v=.70, radiance 16 | 0 | 0 | 0 |

The fillet mirrors u≈.19, v≈.70 and its response saturates near +20 levels
however bright the card gets — AgX at ~200 — while the juice and both walls
stay put because the card subtends little of the hemisphere. The OUD's flat
chamfer mirrors the same direction and takes the card at its full dielectric
weight: +79 R at radiance 24, on top of a band that is already +24. The card
therefore cannot be scene-wide. It is carried by a second copy of the studio
assigned only to untinted crystal; the room, the juice, the metal and the
lacquer keep the base map. At radiance [40, 26, 3], u=.19, v=.70 the clear
bands land at BR540 222/219/210 (+1/+3/+6) and Absolue 223/220/213 (+3/+3/+5),
with the cap, neck, juice and backdrop unchanged.

Kurky keeps the base map because its band is not a white specular reflection.
Whitening the glass and re-reading the band gives 201/197/192 against
204/174/151, so about nine tenths of the band is transmitted light filtered by
the amber tint; the same card that fixes the clear flacons only whitens it
(measured 224/206/187, i.e. +38 G and +52 B). Deepening the attenuation does
not help either: 225/206/187 → 225/207/187 between attenuationColor
(1,.70,.42) and the current mix, because the wall's transmission exponent is
thickness/attenuationDistance = 0.34. The band's missing amber is the second
wall and headspace a screen-space pass does not traverse. Its shoulder stays at
−34/+6/+16.

OUD was probed the same way. Painting the `Fixed_collar` red changed the neck
(178/163/134 → 207/112/93) and left the shoulder at 138/142/148, so the
lacquer's restored indirect specular does **not** see local geometry — only a
reflection probe or SSR could put the collar there. Its shoulder is also
over-lit rather than under-lit: `environmentIntensity` 6 lifts it from 138 to
211 while Cycles is 114, so the +24 is our lacquer reflecting too much studio,
not too little, and the correction would have to move the matched right facet.
The crystal card leaves OUD alone by construction: the second map is carried
only by untinted transmissive glass.

What remains cannot be reproduced in a screen-space renderer:

- **Kurky shoulder −34 R.** Nine tenths of the band is transmission through an
  amber wall; an additive specular source has no colour of its own to add, and
  the wall's attenuation exponent (0.34) moves the band by one level. The
  reference band crossed the front wall, the headspace and the back wall.
- **Kurky body centre +9 G/+10 B.** The juice stand-in is opaque paint; the
  .blend's liquid passes light through the tinted body and back out, which a
  single opaque slab cannot do.
- **OUD shoulder +24 R.** Our lacquer mirrors too much studio in that band
  (envInt 6 lifts 138→211; Cycles 114). The collar is invisible to IBL
  reflections, and the correction would have to move the matched right facet.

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
`RectAreaLight`s plus a painted equirectangular environment map, the sweep is
drawn in-canvas so the transmission pass has something to refract, and glTF
transmission + IOR render the flacon with its real glass response. Tone mapping
is AgX at exposure 1.25, matching the source view transform.

What is deliberately different from Cycles, and cannot be closed in WebGL:

- **No caustics and no dispersion.** Light does not focus through the flacon onto
the floor, and the glass does not split colour.
- **The juice is an opaque stand-in, not an absorbing fluid.** three.js renders
  only opaque geometry into the transmission buffer. A transmissive liquid is
  excluded from the glass's refraction and then painted over it, so the juice
  is shaded to the `.blend`'s measured height profile instead of being a second
  transmissive surface. Its opacity is the price of a visible fill.
- **Screen-space transmission is one surface deep.** The hollow shell's inner
  walls are not refracted a second time, so the clear editions lack total-
  internal-reflection edge bands and the back-wall parallax a path tracer
  produces. The walls, edge strips and fill line are real geometry and shading,
  not baked highlights.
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
