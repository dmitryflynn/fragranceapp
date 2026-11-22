# Jean Paul Gaultier bottle reconstruction — issue #34

**Current status: visual likeness rejected by the user.** The 33-bottle batch
is an unsuccessful draft, even where technical checks pass. Do not publish or
integrate it. Work has moved to a single Le Male clay-geometry study in
`REFINEMENT/LE_MALE_LIKENESS`; it is not accepted or propagated to other editions.
The remaining catalog scope is preserved, but the requested quality has not been
achieved. Packaging/delivery scripts below describe tooling, not completed delivery.

The [2026-11-22 research/remodel revision](research-remodel-2026-11-22.md)
adds an industrial-design thesis, inspected physical-video references, curved
ink-boundary observations, independent local surface controls and six optical
trials. It replaces the earlier whole-row depth normalization and constant-height
stripe assignment. The source-specific limits remain explicit; the exact-replica
requirement has not been relaxed or declared achieved. The installed skill is
updated and its source is versioned at `skills/check-specs`.

The v1 failure was substantive: all horizontal depth profiles followed front
width, producing vase-like torsos; muscle landmarks were shallow/misplaced, and
source-specific ornamentation was overgeneralized. Reflections obscured these
defects. A new review sequence checks neutral geometry from front, side and rear
before materials, interactions or batch generation. Le Male, Le Beau and the
female torsos require distinct sculptural bodies.

The generator now refuses to regenerate a marked-rejected batch unless explicitly
run as a `--baseline-experiment` for comparison. Packaging also refuses that
status. The single study is built with `sculpt-le-male-study.py -- --root PATH`
through Blender and checked with `validate-jpg-models.py -- --root PATH --study`.
Its visible Le Male ferrule/head/clip proportions are separately reconstructed
from the exact official macro, not inherited from a generic narrow cylinder.
`le-male-reference-hardware.py` preserves the actuator/outlet and clip animation
while replacing those visible parts. The study is still unapproved; it is not
a completed fix for the other bottle families.

`inspect-le-male-clay.py` renders the failed baseline and single-body study under
the same neutral front/side/three-quarter inspection conditions. Do not compare
unmatched lighting and call a shader change a geometric improvement. The study
has a separate `--study` technical report; that report is not visual acceptance.

The current Le Male checkpoint corrects the observed eight pale bands, including
the broad shoulder band. An intermediate seven-band reading omitted that top
band; it was caught by compositing the original transparent PNG onto white and
comparing the complete decoration. Hidden RGB outside the PNG alpha is not
bottle geometry or printing. The native study also has a frosted-surface shader,
flatter pectoral planes, a long central pelvic contour and truncated arm faces.
These remain artist reconstructions, not measured current-production CAD.

The study's actuator now has a closed, hollow-bottom shell rather than a solid
cylinder penetrating the support sleeve on a press. The inferred U clip opens
toward the back and withdraws forward before the exploded-view lift. Wall/roof
thickness, clip engagement/depth and withdrawal distance are provisional fitting
choices. The current study check covers all 55 removal frames against the bottle,
collar, stem and button, plus all 38 press/return frames against fixed hardware.
The saved 2026-11-22 research revision passes with no detected surface intersections;
the hollow button, glass and liquid have closed positive-volume topology. This
does not validate real retention forces, pump internals or spray physics.

For review, run `render-le-male-cutout.py`, `inspect-le-male-clay.py`, then
`make-le-male-review.py`, passing the same output `--root`. The first two run via
Blender; the last uses ordinary Python/Pillow. The board compares the alpha-cut
official photograph and actual model render at the same displayed height on
white, followed by neutral front/three-quarter/side/rear/top/bottom geometry views. Lighting
remains different and is not presented as calibrated photometry. Its manifest
records source/native/render hashes and explicitly leaves visual acceptance
false. Generation refuses stale renders or a validation report for a different
native file. No AI-generated product photograph is used.

The source root's `MODELS` directory is still the rejected baseline. Open the
isolated `REFINEMENT/LE_MALE_LIKENESS/LE_MALE_TORSO_REWORK.blend` for the new study.
It opens with a framed material-preview viewport; its paired OBJ files have the
locking clip assembled or removed. No other family has inherited this body.

Additional geometry evidence: [US D381577, original design filing](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/D381577)
contains front, rear, side, top and bottom views of the historical Le Male design.
An earlier checkpoint imposed a depth envelope from its side photograph and
normalized every cross-section to that envelope. The 2026-11-22 revision removes
that normalization because it distorted local anatomy and produced false bands.
The historical views now inform qualitative landmark hypotheses only. Independent
front/back control curves supply the current depth; they remain artist choices
until matching modern views or measurements constrain them. No historical-to-modern
CAD or exact-dimension claim follows from these references.
The source PDF and rendered sheets are saved locally. Free artist-made Sketchfab
candidates were inspected but not imported: their preview quality was inadequate,
and the authorized download endpoints require authentication. No third-party mesh
has been downloaded, copied or passed off as work created here.

This is an offline asset study, outside the app runtime. The scripts produce 33
reference-informed desktop Blender scenes, paired assembled/closure-removed
OBJ exports, rendered previews, a local gallery and a scene library. The original
MFK assets and the user's app checkout are untouched. Review and refinement,
physical calibration, image permissions and mobile optimization remain separate
gates. This package is not a supplier CAD reconstruction or a release asset.

## Catalog boundary

Research date: **2026-11-21**. Use the union of the official US and worldwide
catalogs in the six agreed lines, including the Scandal pour Homme branch. One
selected full-size SKU per fragrance/concentration; no size sweep, gift sets,
refills, body products, decorative collectors or historical editions. Flower
Edition and Le Male in Blue are included as currently listed scent flankers;
their limited-edition status does not make them a decorative collector bottle.

| Line | Included editions | Count |
|---|---|---:|
| Le Male | EDT, Ultra Male EDT Intense, Le Parfum EDP Intense, Elixir Parfum, Elixir Absolu Parfum Intense, in Blue EDP, current Fleur du Male EDT re-release | 7 |
| Le Beau | EDT, Le Parfum EDP Intense, Paradise Garden EDP, Flower Edition EDP, Narcisse EDP | 5 |
| La Belle | EDP, Le Parfum EDP Intense, Paradise Garden EDP, Flower Edition EDP, Rosea EDP | 5 |
| Classique | EDT and EDP | 2 |
| Scandal | EDP, Le Parfum EDP Intense, Absolu Parfum Concentré, Intense EDP Intense, Elixir Parfum | 5 |
| Scandal pour Homme | EDT, Le Parfum EDP Intense, Absolu Parfum Concentré, Intense EDP Intense, Elixir Parfum | 5 |
| Gaultier Divine | EDP, Le Parfum EDP Intense, Elixir Parfum, Couture EDP | 4 |

Classique EDP is listed in the worldwide catalog despite its absence from the US
category. So Scandal's current worldwide category link resolves to a **15 mL
travel spray**; that format is excluded. Full-size stock on a retailer alone is
not treated as proof of current official full-size listing. The old Scandal à
Paris, Le Beau Male and Classique Essence variants were not included. La Favorite,
Ma Dame, Gaultier² and Les Ateliers are outside the agreed six lines.

Official category sources:

- [Les Males US](https://www.jeanpaulgaultier.com/us/en_US/c/le-male--le-male)
- [Le Beau worldwide](https://www.jeanpaulgaultier.com/ww/en/c/le-beau--le-beau)
- [La Belle worldwide](https://www.jeanpaulgaultier.com/ww/en/c/la-belle--la-belle)
- [Classique worldwide](https://www.jeanpaulgaultier.com/ww/en/c/classique--classique)
- [Scandal worldwide](https://www.jeanpaulgaultier.com/ww/en/c/scandal--scandal)
- [Scandal pour Homme worldwide](https://www.jeanpaulgaultier.com/ww/en/c/scandal-pour-homme)
- [Divine worldwide](https://www.jeanpaulgaultier.com/ww/en/c/gaultier-divine--gaultier-divine)

`catalog-sources.json` records each exact product URL and the two official CDN
images retrieved. The local package's `RESEARCH/catalog.json` adds downloaded
pixel dimensions and SHA-256 hashes. Primary images match the selected SKU's
nominal fill volume; a secondary campaign image is supporting appearance evidence,
not a calibrated drawing. Scandal pour Homme reference sizes vary between 100 and
150 mL to match the actual selected official product image. Other men use 125 mL,
Scandal women 80 mL, and the female torsos 100 mL.

## Evidence and known limits

The front alpha silhouette is sampled and smoothed, then rebuilt as a continuous
sculptural surface with independent depth, front/back anatomy, an inner wall,
heavy heel, contained liquid, headspace and provisional dip tube. No full-bottle
photo is used as a front billboard. Scandal's small front plaque artwork is
cropped from its exact official packshot; Classique EDP's corset coverage is
isolated as a mask. Other ornamental details are procedural approximations,
including the leaf veins, rose petals, scarf folds, crown seal lettering, rear
decoration and conical corset details. They are not exact manufacturer artwork.

Where a raised flower, scarf or rose garland occludes the upper glass outline,
the same-family undecorated upper silhouette is substituted under the separate
ornament. That inference and source are recorded per edition. It prevents a flower
petal from becoming a spurious glass bulge. The inner cavity uses reduced outward
relief to represent variable wall thickness beneath the sculpture, rather than a
perfectly parallel thin shell; this is an artistic construction, not measured glass.

There are no calibrated physical dimensions. Millilitres describe the fill, not
the external size. Artist-selected scale, wall/base thickness and depth ratios
are explicitly separated from null measurement fields. Current production batch,
hidden retention, exact thread/clip geometry, tolerances, seal stack and nozzle
internals remain unverified. No authenticity or manufacturing claim is implied.

Useful manufacturer evidence:

- [Pochet's Le Male Elixir production account](https://www.groupe-pochet.fr/realisations/une-fragrance-aux-reflets-transparents-ambres/)
  describes striated glass, copper-colored varnish, gold metallization and laser
  removal registered to the relief, exposing amber transparency. The rejected
  baseline's dark opaque stripe material is an inadequate approximation of this
  layered construction. A future Elixir pass must address that separately from
  the EDT's frosted surface; the revised EDT finish must not be copied across it.

- [Verescence's perfume creations](https://verescence.com/en/creations/perfume/)
  identifies Divine's shaped glass and stencil-applied gold finish in refillable
  50/100 mL formats. The modeled gold surfaces approximate that appearance; they
  must not be described as proof of a separately cast metal corset.
- [Aptar's 2023 Divine announcement](https://aptar.com/en-us/news-events/aptar-beauty-pumps-and-sampling-for-jean-paul-gaultier)
  identifies VP4 SNI15 for the launch range, with screw-neck 50/100 mL formats.
  This is historical product-to-pump evidence, not confirmation of every later
  Divine flanker or current batch.
- [Aptar's VP4 page](https://www.aptar.com/en-us/products/vp4-high-performing-fragrance-pump/)
  lists 70/100/140 µL family dosage options and NS30°/NS60° inserts. The installed
  dosage and insert were not established. These option names are not a measured
  full cone angle for this bottle.
- [TNT's exhibitor product description](https://www.parispackagingweek.com/en/products/jean-paul-gaultiers-new-masculine-perfume-136892/)
  links the original Scandal for Him cap to a hollow zamak crown, red liner and
  debossed sun plate. Current flanker-specific tooling and internal dimensions
  remain unverified.
- [Tesem's Scandal account](https://www.webpackaging.com/en/portals/tesem/assets/12607779/latest-developments-from-tesem-scandal-by-jean-paul-gaultier/)
  describes size-dependent original cap/collar construction. The 2017 description
  must not be transferred wholesale to the current pictured repack.

## Interactions and spray

Torso scenes use independent locking-clip controls rather than fictitious cube
caps. Classique's large front pull ring is omitted because it is not present in
the primary image; its provisional small locking hardware is an unresolved
appearance/mechanism detail. Scandal scenes have removable crown/leg assemblies,
open socket approximations and a separate fixed collar, actuator and outlet.

The timeline runs at 60 fps:

- Frame 1: assembled. Frames 20–55: remove closure into an exploded position.
- Frame 85: press starts; 95: full artistic 1.4 mm stroke.
- Frames 95–108: representative mist emission; 110: release; 122: actuator returned.
- Frame 148 onward: spray hidden. Spraying is not possible in the seated demo state.

The outlet follows the actuator. The artistic mist is one animated mesh with
1,500 representative scattering proxies, not thousands of independent scene
objects. Its preset spread, speeds, drag, gravity reduction, lifetime and render
sizes describe appearance only. They are **not measured dose, pressure, velocity,
particle count or Dv statistics**. The same documented press event defines
actuation and emission. No claim of exact product-specific spray behavior is made.
OBJ excludes the mist and cannot contain animation. No app collection, wear log
or depletion estimate is touched.

Physical spray calibration would require an identified actual batch and pump,
multiple weighed full strokes, supported liquid density if converting mass to
volume, measured actuator displacement/timing, and scaled side/front/backlit
footage at a known frame rate and shutter speed. Record priming, repeat count,
fill, temperature and airflow. Droplet distributions require suitable independent
measurement; ordinary product video is insufficient. Keep fitted observations
separate from a subsequent validation capture.

## Rebuild and verification

Requires Blender 5.2 (executed with 5.2.3 LTS), Python 3.13, Pillow and NumPy.
No app dependency or Expo/React Native API is changed. The first two scripts cache
only official reference images and prepare the source-derived profiles/masks.

```powershell
python scripts/3d/fetch-jpg-references.py
python scripts/3d/analyze-jpg-references.py
& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' --background --python-exit-code 1 --python scripts/3d/build-jpg-models.py -- --root 'C:\Users\dmitr\Downloads\JPG_Bottle_Models_2026-11-21' --render --samples 48
& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' --background --python-exit-code 1 --python scripts/3d/validate-jpg-models.py -- --root 'C:\Users\dmitr\Downloads\JPG_Bottle_Models_2026-11-21'
& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' --background --python-exit-code 1 --python scripts/3d/package-jpg-library.py -- --root 'C:\Users\dmitr\Downloads\JPG_Bottle_Models_2026-11-21'
```

Use `--only comma,separated,ids` for targeted iterations, `--prototypes` for the
representative families, and `--resume` only for a genuinely unchanged interrupted
batch. A saved `.blend` does not prove a render completed; verify expected preview
files, completion markers and the validation report. Do not resume across builder
changes without rebuilding affected scenes. Blender deprecation notices about
nodes are not failures in 5.2; never ignore an exception or failed exit code.

Validation opens every saved scene, checks finite coordinates, closed positive
glass/liquid volumes, world-space glass/liquid and closure/actuator surface
intersections, packed file images, close camera clipping, removal/press/outlet
motion and spray start/stop. It then reimports both OBJ states into clean scenes
with default Blender axes and verifies named-component count and bounds after the
documented 100× unit conversion. It also verifies source hashes and texture files.
These are technical checks; they do not certify exact likeness or unseen geometry.

## Delivery and remaining gates

The output root is `Downloads/JPG_Bottle_Models_2026-11-21`. Prefer the packed
native scenes for materials. OBJ coordinates are **centimetres**, with Y up and
−Z forward, matching Blender's default OBJ import axis settings; imported objects
are therefore comfortably visible in an untouched scene. Native scenes use
metres with metric display. Correct absolute scale only after measuring a bottle.
Keep each OBJ with its MTL and copied images. Use the closure-removed OBJ when an
importer has no animation support.

The gallery is a static local HTML file with no scripts or tracking. The Blender
library uses scene selection to keep 33 bottles from overlapping at the origin.
Scenes are saved with a useful viewport scale and camera. No startup Python,
network handler or auto-executing driver is embedded.

Before app integration: obtain catalog/image permissions; secure real samples
or an approved 3D reference; review every side and decoration; calibrate size,
closure and spray; retopologize/bake to mobile budgets; preserve named controls;
export/test glTF materials and reduced motion on representative iOS/Android
hardware. Desktop OBJ/native success is not mobile renderer acceptance.

Cash requirement: $0 in this task. Rollback: keep these generated assets separate
and revert only the task's source/docs commit. Do not replace app assets, MFK files
or unrelated Blender scenes. Full reference images and generated binaries stay in
the local delivery folder; the repository records reproducible source and evidence
links without redistributing those reference images as app assets.
