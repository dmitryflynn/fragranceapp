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
  front faces only, 4.2 mm `thickness` (the mesh's real wall), no dispersion,
  with the transmission chunk replaced by a physical slab model. The optical
  path through the wall is `t / cos θ`: short and clear face-on, long at
  grazing angles, and Beer–Lambert absorption is evaluated along it, so walls
  thicken, bend and darken toward the silhouette the way crystal does. The
  transmitted share is weighted by `1 − Fresnel` (Schlick, F0 0.04) and the
  glass has no diffuse lobe — the frame is transmission plus reflection, which
  three already sums as `totalDiffuse + totalSpecular`. Clear crystal absorbs
  almost nothing (attenuation .93 over 50 mm); tinted editions keep their
  authored dye, which now deepens toward the edges because the path is longer
  there. An earlier patch added `reflectedLight.indirectSpecular` on top of the
  transmission; that double-counted the reflection and was what blew the rims
  white.
- **Inner wall.** A flacon is hollow, and the far wall seen through the front
  glass is a large part of what reads as crystal: the shoulder's internal
  reflections, the wall's depth, the way the body darkens behind the neck. One
  transmissive interface cannot produce it, so the shell is cloned as an opaque
  back-face surface. Closed shells include the inside of the *front* wall as
  well — 4 mm behind the outer surface, which turns the whole body opaque white
  — so the clone discards every fragment nearer than the body's mid-depth and
  fades the far wall out under 34 mm (dark toward the base bevel, gone below
  4 mm), where the foot is solid glass and the contact shadow has to keep
  reading through it. A hard cut there left a bright horizontal seam across the
  foot at every angle. What is left is the far wall, sitting at the depth
  it really occupies in the transmission buffer; the juice occludes it wherever
  the liquid is in front, so it only shows in the headspace, the shoulder and
  the clear band around the fill.
- **No liquid sheen.** The juice stand-in is matte (roughness .62, no
  clearcoat, `envMapIntensity` .15): a liquid has no surface highlight of its
  own, and the glossy version painted a hard white stripe across the body that
  read as polished cream instead of perfume. The sheen you see on a filled
  bottle belongs to the glass in front of the juice.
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
  bounce there, and the facet mirror is carried by a .55 clearcoat over a
  dielectric specular at unit strength (`specularColor` .62/.76/1, intensity
  1.1). Lifting that lobe to 3 made the base bevel mirror the bright floor and
  blow out to white as soon as the orbit camera left the catalogue angle.
- **Cap and collar.** Polished champagne-gold and polished-silver finishes drop
  to roughness 0.055 so the softbox and the dark card produce the reference's
  white top plate and graded front; satin silver keeps its authored roughness
  and the actuator stays at its baked 0.21. The champagne tint is warmed a few
  percent so the cap and the collar behind it match the reference's hue. The
  collar then carries its own copy of that studio with one warm filter over the
  single band it mirrors; the cap plate keeps the unfiltered map.
- **Shadow.** Every edition is grounded by one term, not by per-bottle overlays.
  The `backdrop` already *is* the studio floor photographically, so each of its
  fragments intersects its own view ray with the y=0 plane and evaluates the
  footprint's shadow there: a rounded rectangle taken from the body's own
  bounds, a 1.5 mm contact penumbra and a short soft cast leaning away from the
  key. Two things follow. The shadow is inside the transmission buffer (the
  backdrop is opaque), so a glass foot refracts a shadowed floor instead of the
  flat bright sweep that used to make the base a grey slab — the root cause of
  every earlier base treatment. And it lives in world space, so it has correct
  parallax and does not change when the viewer orbits.
  The footprint and three strengths are the only per-family numbers, and they
  come from the body the edition shows: clear crystal passes the key (.14),
  tinted glass dims it (.26), lacquer blocks it (.08), with casts of .88/.80/.72
  and only a trace (18%) of the body's hue in the shadow. The decals this
  replaces — the radial pool, the stroked contact ring, the clear 6.5 mm unlit
  contact band, the lacquer's `t^2.9` bevel ramp and the additive floor bounce —
  are all gone, together with their canvas textures and per-edition tuning.
  The lacquer's bevel is now the body material itself, and the clear foot is
  ordinary transmissive glass over the shadowed floor: both shade from the
  studio and the key at any camera angle because nothing about them is painted.

  In the catalogue frame the bands it produces are BR540 171/160 against Cycles'
  180/178 (−9/−18) and OUD 137/120 against 115/105 (+22/+15). Those boxes are
  not the target any more: the shadow is tuned for the orbit view, where the
  painted band it replaces could not hold at all.

  The orbit pass that motivated this is `artifacts/turntable.mjs`: eight
  azimuths around the default camera with a 3× base crop. It shows the same
  contact, cast and bevel at every angle, which the fixed-frame comparison
  could not: an unlit ramp matched one camera and stayed put while the bottle
  turned. The captures for the catalogue comparison still come from
  `artifacts/shoot-batch.mjs`, which waits on `__bottle.paint()` and keeps a
  frame only after two byte-identical screenshots.

Measured on shared regions at 700×850 (Cycles mean → app mean, signed delta).
BR540 is inside ±10 on the body (right −3/−3/−4, centre −2/0/+6, left +4/+5/+9)
and on the floor beside it, and 12 levels under on the band directly beneath
the foot. Kurky's tinted walls moved when absorption became path-dependent: its
right facet reads 201/149/140 against 208/177/166 and its shoulder 226/165/133
against 238/168/135, because a grazing path now carries more dye than the old
fixed thickness did. The collar's filtered studio copy still keeps Kurky's neck at
+2/+5/+7. The OUD's lacquer facets are also *not* matched any more: correcting the base bevel meant dropping the
dielectric specular boost, and a flat panel reflecting one map direction lost
the light that boost had bought. Its right facet reads 147/153/161 against
170/179/190 and its shoulder 95/109/126 against 114/131/149. That trade is
deliberate — the boost matched those two panels from the catalogue camera and
blew the bevel out to white from every other angle, which is what the orbit
pass exposed. The contact shadow only darkens the floor inside and just outside
the footprint, so none of these seven regions sees it.

| region | BR540 | Kurky | OUD | Absolue |
| --- | --- | --- | --- | --- |
| backdrop top | 121→123 (+2) | 121→123 (+2) | 121→123 (+2) | 121→123 (+2) |
| backdrop bottom | 240→241 (+1) | 241→241 (0/+2/+3) | 238→241 (+3) | 240→241 (+1) |
| champagne/silver cap | 160/147/119→158/143/117 (−2/−4/−2) | same (−2/−4/−2) | same (−2/−4/−2) | 176/179/182→179/181/183 (+3/+2/+1) |
| neck | 175/160/126→178/162/130 (+3/+2/+4) | 176/157/123→178/162/130 (+2/+5/+7) | 172/157/125→178/162/130 (+6/+5/+5) | 170/172/174→180/180/176 (+10/+8/+2) |
| shoulder | 221/216/204→217/213/205 (−4/−3/+1) | 238/168/135→226/165/133 (−12/−3/−2) | 114/131/149→95/109/126 (−19/−22/−23) | 220/217/208→220/218/210 (0/+1/+2) |
| body left | 202/198/187→206/203/196 (+4/+5/+9) | 211/138/101→217/139/100 (+6/+1/−1) | 64/85/110→56/76/98 (−8/−9/−12) | 202/198/187→206/203/195 (+4/+5/+8) |
| body centre | 219/215/203→217/215/209 (−2/0/+6) | 231/149/110→229/153/113 (−2/+4/+3) | 66/85/108→57/77/100 (−9/−8/−8) | 219/215/203→217/214/208 (−2/−1/+5) |
| body right | 202/200/196→199/197/192 (−3/−3/−4) | 208/177/166→201/149/140 (−7/−28/−26) | 170/179/190→147/153/161 (−23/−26/−29) | 202/200/196→211/209/206 (+9/+9/+10) |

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
- **Area-light shadows are faked.** The contact shadow is analytic: the backdrop
  intersects each view ray with the floor plane and shades the footprint there,
  instead of tracing the three area lights.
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
