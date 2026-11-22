# Le Male research and reconstruction revision — 2026-11-22

Refs #34. The user's requirement is an accurate replica. The earlier batch and
single study failed that requirement. This revision changes the reconstruction
method and records its actual evidence; it does not certify exactness.

## Source and feature coverage

| Source | Supports | Limits and use |
|---|---|---|
| [Selected official Le Male EDT 125 mL SKU](https://www.jeanpaulgaultier.com/us/en_US/p/range-le-male/le-male-eau-de-toilette-000000000065120122) and original 1120×1400 transparent packshot | Current selected front silhouette, eight visible pale bands including broad shoulder band, visible silver actuator/ferrule/clip proportions | No calibrated depth, bore, dimensions or pump data. Front source remains the identity/artwork target. |
| [Isabelli Luisa Carvalho Vertuan, UTFPR thesis, 2013](https://repositorio.utfpr.edu.br/jspui/bitstream/1/7750/2/CT_CODES_2012_2_13.pdf), printed pp.65–67 | Historical three-quarter bottle image; frosted transparent turquoise glass and matte print description; rear GAULTIER mark and actual clip/atomizer close-ups | Printed title page is 2013 despite the URL's 2012 identifier. PDF metadata's author field names a different person and is not the thesis author. Text describes seven stripes, which is not applied to the current eight-band image. No usable physical measurements found on these packaging pages; current mold continuity is unproven. |
| [US D381577 historical design filing](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/D381577) | Historical front, back, lateral, upper and lower views, useful for shape hypotheses and anatomical landmarks | Perspective photographs of a historical design are not current orthographic CAD. The rejected row-normalized historical-depth field is removed. |
| [Mykah Fragrance, physical EDT unboxing, 2024-01-10](https://www.youtube.com/watch?v=q-yNp1-ESXE) | Actual bottle handling and manual spray demonstration; cached 1080p video and sampled timeline | Bottle is distant in most frames. Reference size/generation is not established from inspected frames. Does not calibrate depth, stroke, dose, cone angle or particle sizes. |
| [Johnny Q ASMR, physical unboxing, 2026-01-31](https://www.youtube.com/watch?v=GCeLd-uZHCk), inspected around 170s, 435s, 450s and 730s | Close views identify **Le Parfum**, its black body, grey/frosted bands, gold hardware, rear marking, front pectoral form and locking ring | Generic video title initially looked relevant to EDT, but the visible tin identifies another concentration. Kept as a reference for that scoped edition; not used to assert EDT dimensions or identical mold. Selected 1080p/60fps excerpts are cached locally. Size is not established by the inspected label frame. |

The videos and images stay in local research. Only their sources and the new
reconstruction code are versioned. Marketplace replicas and another bottle's
volume are not used as calibrated geometry. No asset was bought and no source
holder was contacted.

Additional Elixir evidence is kept separate from EDT: the
[PCD 2024 product entry submitted by Puig France](https://www.parispackagingweek.com/fr/awards/pcd-laureats-2024/)
describes a new, entirely striated bottle aligned in 3D to the earlier sailor
pattern. A [public development-participant credit](https://fr.linkedin.com/posts/thibault-vandercruyssen_ppw24-pcdawards-activity-7154066135208906756-mSve)
names Silgan Dispensing for the pump, Kondai International for the large-ring
safety clip, Thomas Cosmetica for the anodised collar, and Groupe Pochet/Bormioli
Luigi for the glass. That is a named project attribution, not identification of a
specific installed pump model, dose, insert, current batch or every bottle size.
Those unknowns remain null. These fields are recorded only for Elixir in the
analyzer; they are not transferred to EDT or other flankers.

An [official Puig environmental page](https://fragrance-packaging.puig.com/fr/65218512/fiches-produit-relatives-aux-qualites-et-caracteristiques-environnementales/)
has a zero-volume title placeholder and packaging-level recycled-content text.
It supplies neither CAD dimensions nor pump data and is excluded as evidence for
the selected size or individual glass/material properties.

## Findings that change the build

1. The old whole-row normalization suppressed local chest/pelvic changes and
   could introduce bands across unrelated parts of a torso. The new surface has
   independently editable front and back cross-sectional control curves. Their
   coordinates are artist reconstruction settings, not measured millimetres.
2. The selected image's paint contours are not reproduced by straight constant-Z
   material cuts in the previous camera. Their actual image boundaries are now
   sampled from colour-ratio changes, inspected, fitted and mapped as ink-only
   UV artwork. The photograph's illumination/reflections are not baked onto the
   mesh. Reverse wrap is explicitly inferred; modern rear artwork remains a gap.
3. A broad upper band must be counted from the selected image, not overwritten
   by an older textual seven-stripe description.
4. Opaque-looking shader shortcuts and unrecorded lighting changes prevented a
   useful optical comparison. Six actual-render trials compare glass/print
   roughness, transmission and absorption, first under fixed neutral lighting,
   then a documented upper key. Pale bulk-glass trials failed the source colour
   match. The selected darker matte/translucent fit remains an appearance fit,
   not a measurement of glass chemistry or liquid absorption.
5. A locally split pelvic highlight exposed an erroneous paired-peak shape.
   The new lower control curves have one central crest instead of two lobes.
6. C2 control-curve interpolation replaces tangent-only interpolation after
   reflection checks revealed false curvature bands. A limited camera search
   fits elevation, azimuth and roll separately from a 1.016 body-width correction;
   the correction fades before the round neck. The numerical trial report is
   `le-male-projection-fit.json`. Its front-mask overlap only compares one
   uncalibrated orthographic projection, not 3D likeness or physical dimensions.

## Reproduction

Prepare the observed edges and antialiased ink assets with ordinary Python:

```powershell
python scripts/3d/research-le-male-contours.py --root OUTPUT_ROOT
python scripts/3d/le-male-reference-artwork.py --root OUTPUT_ROOT
```

Then execute `sculpt-le-male-study.py` through Blender 5.2, followed by the
existing `--study` validation, neutral inspection and saved-model cutout scripts.
`test-le-male-finishes.py` generates read-only appearance trials; `--top-light`
selects the upper-key comparison. The review/specification generator binds the
current native file and real renders to the validation report by hash. A prior
native/export/render checkpoint is preserved locally before this reconstruction.

The selected camera report was fitted to the earlier, uncorrected control surface.
The build applies its width factor once. Rerunning the width sweep on an already
corrected file would apply a second adjustment; do not use it as a blind rebuild
step. Ink UV placement uses the evaluated camera and actual vertex projection
bounds, with uniform source-height scaling and the observed sprayer axis.

`research-le-male-video.py` samples the cached first video with an explicitly
provided ffmpeg executable. Its timestamps are approximate sampling positions,
not calibrated camera timing. yt-dlp and imageio-ffmpeg were installed into an
isolated local research-tool directory; app dependencies were not changed.

## Skill correction

The installed `check-specs` skill now includes a reconstruction reference covering
feature/view-led research, source identity and camera registration, sculptural
surface controls, artwork contour checks, optical trials, full motion clearance,
actual closure types and separate fidelity/technical outcomes. Its invocation
prompt also asks for the real closure instead of assuming every fragrance has a
conventional cap. A copy under `skills/check-specs` versions the installed skill;
there is no app runtime dependency on it. Existing implicit invocation is retained.

The skill's absence of a specific procedure did not excuse ignoring its existing
evidence rules. Visible errors must be corrected against available references;
unavailable hidden data is recorded separately and does not end supported work.

## Remaining evidence and acceptance

Modern side/rear/top/bottom views of the selected exact generation, measured
external/cavity dimensions, current rear embossing/artwork, hidden retention and
installed-pump data remain unresolved. The mist remains an artistic proxy, not
product-specific physical calibration. Real spray matching still requires an
identified unit and properly scaled/timed observations; neither video supplies
those measurements. The current reference/model renders must be judged on their
visible differences independently of file tests. No visual pass, exactness claim,
33-bottle completion or app-ready asset acceptance follows from this revision.

## Executed verification

Blender 5.2.3 reopened the final saved model. The study validator passes closed,
positive-volume glass, liquid and hollow actuator; no tested surface crossings
through 55 clip-removal and 38 press/return frames; outlet/actuator and preview
spray timing; packed textures; and both assembled/clip-removed OBJ states imported
into clean scenes with the documented centimetre conversion. The report binds
the native file by SHA-256. Fresh real renders include material comparison and
neutral front, three-quarter, side, rear, top and bottom inspections. The review
generator rejects a stale render or mismatched validation hash.

Python compilation, both installed/versioned skill validations, Expo lint and
TypeScript checks pass. No app runtime code or dependency changed. Visible
differences remain in pectoral definition, optical response and hardware finish;
the current file is a research rework, not an accepted exact replica.
