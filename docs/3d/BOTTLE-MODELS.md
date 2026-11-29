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
- **Glass heel.** The thick base cuts a flat, dark band from the base bevel to
  ~20 mm with a crisp upper edge; without it the lower third read as flat cream
  and the flacon lost the weight of its glass. The juice shader now darkens that
  band — 17% on the clear flacons, 28% plus a fifth of the way to its own luma
  on the tinted ones, so Kurky's heel greys instead of over-saturating. Measured
  in the 200×60 px band just above the base: clear flacons 186/185/180 →
  186/184/176 (0/−1/−4), Kurky 198/147/126 → 208/151/111 (+10/+4/−15). Every
  shared region in the table below is unchanged.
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
  percent so the cap and the collar behind it match the reference's hue. The
  collar then carries its own copy of that studio with one warm filter over the
  single band it mirrors; the cap plate keeps the unfiltered map.
- **Shadow.** Two stacked floor objects, both driven by the footprint
  `dressBottle()` measures off the widest `Bottle_` mesh, plus a split chamfer
  on the lacquer.
  - *The pool* is a 104 mm plane with a white-alpha radial texture: a
    flat-topped core over the base and a short penumbra, tinted from the body
    the edition shows the camera — neutral for clear crystal (scale .70), the
    glass colour pulled a tenth of the way to white with a 1.25× red lift for
    the tinted family (.58), and near-black for the OUD lacquer (.62, shifted
    6 mm right of the footprint centre). The lacquer's cast was a scale too
    wide: at .70 it reached ten rows further toward the camera than the Cycles
    frame (row 773 read 27 against 51, 775 read 45 against 131), so the floor
    under the bevel went black before the reference's gradient started.
  - *The line* is a 75 mm plane carrying a 58 mm rounded-square stroke 3 mm
    wide with a 1.5 mm penumbra, scaled .94 so it never reaches the frame
    corner. It is masked darker toward the left/front because Cycles' key comes
    from the right: BR540's left band is 180 against its right band's 197, so
    the line is near-black under the lit-left edge and only a soft grey on the
    lit side. The clear family's ring is now off entirely: clear crystal passes
    the key, so its contact is a bright edge carried by the shell itself (the
    next bullet), and a floor stroke outside that edge could only smear rows
    768–776 back into shadow. The additive band tried over the glass base was
    reverted — at the strength the frame needs (0.34 linear) it saturated rows
    759–767 and pushed both bands +15; the clipped overlay below replaces it
    without adding light.
  - *The clear contact bevel* — the shell's bottom 6.5 mm — uses the same
    clipped, unlit overlay as the lacquer bevel, with a per-pixel ramp fitted
    to the clear reference. Transmission alone left the whole base one flat
    grey slab: it samples the shadowed floor through the glass and cannot carry
    the bright contact bevel Cycles has over the bottom millimetre, or the
    near-black base volume above it. The shell's rings at 0/4/8 mm make the
    bottom 6.5 mm a real facet, so the body's own quads are clipped to that
    band and re-wound outward. The material is unlit and untone-mapped, the
    ramp is stored in linear space, and its stops are the reference's sRGB
    levels: 215 at the floor, a 240 peak at 0.45 mm, 157 by 2 mm, 98 over
    4.4–5.5 mm, and 135 at the 6.5 mm cut. The dark upper stop is as much a
    band constraint as a look: it is what keeps the under-base box inside ±8
    while the contact rows gain their missing 50 levels. A `contactFacing` term
    grades the band to .84 on the left because the reference's key comes from
    the right, and `polygonOffset -2` keeps the coincident overlay in front of
    the transmissive body. The clear pool's opacity also drops from .55 to .36:
    with the line gone, the floor in front of the base was still 20–25 levels
    under Cycles, and the pool was the remaining occluder. Measured on BR540,
    rows 768–776 now read 225/218/210/203/199/199/200/203/207 against Cycles'
    228/222/213/204/197/198/203/210/216 — a mean delta of −4 where the flat
    base was −50.
  - *The lacquer's bevel* — the body's first 8.5 mm — is drawn as its own
    unlit mesh carrying a vertical ramp, near-black at the floor and the wall's
    tone at its 4.2 mm edge. Every lit material on that facet rendered pale:
    the bevel faces the lit studio floor, so it mirrors it at
    `environmentIntensity` 6, which is why the band read 126–135 while Cycles
    ramps 118 → 6 over the same 21 px. The ramp cannot live in vertex colours.
    The wall's quads run from the chamfer's 4.2 mm ring straight up to the
    shoulder, so the 4.2–8.5 mm part of the face has no vertices of its own and
    an index split cannot separate it — those triangles continue up the wall
    and stay in the lit body. The overlay is therefore the body's own triangles
    **clipped** to 0–8.5 mm, the same Sutherland–Hodgman pass the bounce uses,
    and the ramp is evaluated per pixel by a two-line shader injection:
    `t^2.9` from 0x03050a to 0x5a606a, because AgX compresses the top of that
    range, so a linear tone read flat at the wall and then plunged at the
    floor. Slicing the face into eleven horizontal strips carried the curve at
    first, but each strip is its own polygon and the hairline cracks between
    them read as horizontal banding across the bevel at full size in the live
    orbit viewer; the per-pixel ramp has no seams. Two details decide the
    result. The authored shell is double-sided and its 4.2–8.3 mm ring is wound
    inward, so every overlay triangle is re-wound against its own outward
    radius — without that the ring is culled and only the chamfer draws. And
    since the overlay is coincident with the body it carries
    `polygonOffset -2` so it sits in front instead of z-fighting. A small
    `bandFacing` term fades the band toward the sides (`z` from 0.84 to 1.0) so
    an unlit face does not read as one flat ribbon of tape around the bottle.
  - *The floor bounce* — an unlit additive band clipped to the 8.5–12 mm ring —
    puts back the lit floor the lacquer mirrors just above the bevel. The
    Cycles body is 121 at rows 700–745 where ours was 81; without this the
    bevel could only be darkened by breaking the under-base band, because the
    fixed 340–420 × 735–790 box is dominated by the bevel in our framing. The
    band is cut against both planes with a Sutherland–Hodgman pass rather than
    tinted by vertex height: the body's own triangles span the whole wall, and
    a height-keyed tint leaked 49 levels into the heel band. Its top edge is
    what keeps the heel band intact: at 14.8 mm the plume's tail reached rows
    685–700 and lifted that band +4/+5/+6, and because the mesh's only vertices
    are its clipped edges the fade is a straight line whatever curve is written
    — only a lower top helps. At 12 mm the heel band is bit-identical
    (73/95/119) and the wall between rows 700 and 730 still ramps 80 → 118.
  The pass that closed this was made in the live orbit viewer rather than the
  catalogue frame — the same HTML without `#catalogue`, 900×1100 at the default
  camera, plus a 3× crop of the base for the OUD and both clear flacons. That
  is what exposed the strip cracks: the orthographic frame's 21 px bevel hides
  them. At full size the OUD bevel is now one smooth band with a crisp top
  edge, no stair-stepping where the bounce ramp runs and no wobble along the
  contact line, and the clear flacons' contact edge is now a bright bevel over
  a dark base volume instead of a grey smear. The captures behind these
  measurements come from `artifacts/shoot-batch.mjs`: it waits on the viewer's
  completed-frame counter (`__bottle.paint()` renders synchronously) and keeps
  a frame only after two byte-identical screenshots, so the cold first frame
  can no longer be caught mid-compile.
  The shadow is a real scene object, so it is the one added term that does reach
  the no-card frame; it leaves every shared region mean unchanged and the
  backdrop at 241. The bevel is not a framing problem: measured on the frames
  themselves, the cap top, base line and body width agree to 1–4 px between
  Cycles and the app (OUD cap 110 vs 109, base 778 vs 782, width 475 vs 475),
  so the earlier "15 px lower" reading was the pale bevel's own shape, not a
  bottle or camera offset. Measured on the bands Cycles grounds (left of base
  260–340 px and under base 340–420 px, both 735–790 px): BR540/Absolue
  180/179/177 and 178/178/176 → **183/183/183** and **176/176/176**; Kurky
  190/159/136 and 192/161/139 → **187/158/138** and **185/153/131**; OUD
  115/122/130 and 105/112/122 → **115/119/123** and **109/113/119**. Every
  channel of every band is inside ±8 of Cycles, the far-side floor is 191
  against 197 on the clear flacons (was 205), and the heel band is untouched
  (clear 186/184/176, Kurky 208/151/111, OUD 73/95/119). On the OUD the
  under-base box is also tracked row by row, since an average can hide a wobble:
  rows 735–753 now run 118 → 82 against Cycles' 120 → 82, every row within ±5,
  where the previous build bulged +24 at row 740 and fell −33 at row 746.

Measured on shared regions at 700×850 (Cycles mean → app mean, signed delta).
Every region of every bottle is inside ±10 on every channel; the collar's
filtered studio copy closed the last residual, Kurky's neck, from +11 B to +7.
The OUD's right-hand lacquer facet — a flat panel reflecting a single map
direction — went from **147/148/150 (−23/−31/−40)** to **173/179/186 (+3/0/−4)**
and is bit-identical to `dfac678`, unchanged by the band correction. The BR540
body centre is identical to `dfac678` and its right wall is exactly ±2 of it
(211/209/206 against 211/211/208), which is also the only value that satisfies
the reference at the same time; the BR540 left wall is **+4/+5/+8** and Kurky's
body centre **−1/+9/+10**. The table is unchanged by the floor shadow: it is a
scene object rather than a card, so it is present in the no-card frame too and
moves the bands under and beside the base only, never these seven regions.

| region | BR540 | Kurky | OUD | Absolue |
| --- | --- | --- | --- | --- |
| backdrop top | 121→123 (+2) | 121→123 (+2) | 121→123 (+2) | 121→123 (+2) |
| backdrop bottom | 240→241 (+1) | 241→241 (0/+2/+3) | 238→241 (+3) | 240→241 (+1) |
| champagne/silver cap | 160/147/119→158/143/117 (−2/−4/−2) | same (−2/−4/−2) | same (−2/−4/−2) | 176/179/182→179/181/183 (+3/+2/+1) |
| neck | 175/160/126→178/162/130 (+3/+2/+4) | 176/157/123→178/162/130 (+2/+5/+7) | 172/157/125→178/162/130 (+6/+5/+5) | 170/172/174→180/180/176 (+10/+8/+2) |
| shoulder | 221/216/204→220/216/206 (−1/0/+2) | 238/168/135→229/174/145 (−9/+6/+10) | 114/131/149→114/130/150 (0/−1/+1) | 220/217/208→220/218/210 (0/+1/+2) |
| body left | 202/198/187→206/203/195 (+4/+5/+8) | 211/138/101→218/146/110 (+7/+8/+9) | 64/85/110→58/81/106 (−6/−4/−4) | 202/198/187→206/203/195 (+4/+5/+8) |
| body centre | 219/215/203→217/214/208 (−2/−1/+5) | 231/149/110→230/158/120 (−1/+9/+10) | 66/85/108→59/82/108 (−7/−3/0) | 219/215/203→217/214/208 (−2/−1/+5) |
| body right | 202/200/196→211/209/206 (+9/+9/+10) | 208/177/166→216/182/171 (+8/+5/+5) | 170/179/190→173/179/186 (+3/0/−4) | 202/200/196→211/209/206 (+9/+9/+10) |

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

The collar's remaining blue excess is a studio reflection, not albedo: blanking
a 7%×5% patch of the map at u .78, v .45 — the dim flag behind the camera —
moves the neck 16 levels and the cap plate 36 while every other region holds,
so both meshes mirror that one band and no albedo can separate them. The collar
therefore carries its own copy of the cap-finish studio at `envMapIntensity .9`
— identical to the base map in every other direction — with one warm filter over
that band: `filter [1,.96,.74]`, u .78, v .45, rx .24, ry .15. The neck goes
178/163/134 → 178/162/130 against 176/157/123 (+2/+5/+7), and the cap stays at
158/143/117.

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
bands land at BR540 220/216/206 (−1/0/+2) and Absolue 220/218/210 (0/+1/+2),
with the cap, neck, juice and backdrop unchanged. That map also carries a
second, cold card at the right wall's mirror (u .30, v .44, `filter [1,.95,.93]`):
the wall is the one region whose excess is the juice and not the glass, and this
trims one level of green and two of blue without touching the centre's mirror
(u .50, measured 217/214/208 both ways). Clear body right is +9/+9/+10, which
is both inside the reference tolerance and within ±2 of `dfac678`'s value.

Kurky's band is filtered transmission, not a white specular, so it needed the
other kind of card — and two contributions, because one could not do it. Adding
light there fails on its own: a +29 R card measured +13 G and +17 B, since AgX
desaturates bright red toward white, and stacked at one point every unit of R
cost about two of B (the band's blue floor at R 233 was B 152). The fix was to
stop paying in peak. The tinted map now carries a wide, cool card over the
band's whole mirror sweep (u .19, v .70, rx .45, ry .32) that removes the
neutral studio light desaturating that band — its own dominant channel
untouched, the others at .3/.15 — and then a broad spectral lobe (u .19, v .74,
rx .45, ry .30) that multiplies the glass's dominant channel by 2.4, the others
by .4/.1, and adds only 5 of that channel. Spreading the same radiance over
area instead of peak keeps AgX out of its knee: B per R fell from ~.87 to ~.4,
and the band reads **229/174/145** against 238/168/135. Both cards are derived
from the flacon's tint and cached per colour, because a hard-coded amber strip
paints a pink band on the blue and green editions; only the flacon mesh carries
them, since the molded glass caps are separate transmissive meshes and were
picking the strip up as a pink wash. The lobe is centred above the right wall's
mirror so the wall keeps its value (216/182/171, +8/+5/+5 against 208/177/166,
and within three levels of the value it held before this change).
The refraction stays `dfac678`'s 4.2 mm wall: the earlier `.020` path is gone,
so the tinted family's no-card frame is bit-identical again.

OUD needed the opposite treatment, and its own map. Painting the `Fixed_collar`
red changes the neck (178/163/134 → 207/112/93) and leaves the shoulder at
138/142/148, so the lacquer's restored indirect specular does **not** see local
geometry; the band is the lacquer mirroring the studio itself, and it is
over-lit rather than under-lit (`environmentIntensity` 6 lifts it 138 → 211
while Cycles is 114). Excluding the band was not an option, so the lacquer
carries a third copy of the studio with one card: a cool filter
(`filter [.15,.4,1]`, u .19, v .70, rx .04, ry .07) placed exactly where the
chamfer mirrors it, at `envMapIntensity .9`. That is a colour filter on the
studio, not a mask: the band reads 114/130/150 against 114/131/149, and the
guarded right facet — which mirrors u≈.30, v≈.44 — stays at 173/179/186, bit
for bit the `dfac678` value. The neck, juice and backdrop are unchanged.

Nothing is outside ±10 on any channel. The last residual was the `Fixed_collar`
neck (Kurky +11 B, +2 R, +6 G): those pixels are metal, so no card in a glass
environment reached them. The collar's own studio copy now puts every family
inside the tilde — Kurky +2/+5/+7, BR540 +3/+2/+4, OUD +6/+5/+5 — and the
Absolue's neck red sits at exactly +10, unchanged by the filter.

No-card parity was re-measured against `dfac678`'s own bundle, rendered at the
same size: with every per-material studio map removed, all four families
reproduce it exactly — BR540 201/199/196, 201/199/196, 138/142/148 with facet
173/179/186, Absolue 201/201/200, and Kurky 204/174/151 with body
218/146/109, 230/158/120, 215/181/171. The collar's copy is stripped with the
others, so its neck returns to the shared studio's 178/163/134 — the `dfac678`
value — which is why adding it cannot move the no-card frame. The floor shadow
takes the bands under and beside the base from 200/192/202 to 176/174/180 on the
clear flacons and from 169/152/185 to 112/107/124 on the OUD, and leaves every
table region and the 241 backdrop exactly where they were. The heel band is
not a card but a material term, so it does live in the no-card frame; it leaves
every shared region mean unchanged except Kurky's right-wall blue, which reads
170 against 171 — one level in one channel. The float-equirect normalisation and
the shared studio are untouched; the `.020` refraction that broke the tinted
family's base frame is gone, and the band is supplied by cards alone.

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
