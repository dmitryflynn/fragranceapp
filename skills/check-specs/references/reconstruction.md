# Evidence-led fragrance reconstruction

Read when creating a model or correcting likeness. Apply only the sections that affect the requested packaging; the guidance is not specific to a brand or bottle style.

## Research against visible features

Create a compact table: feature or surface, required view, source and exact variant, what is observable, current error, confidence and next search. Prioritize features that change the silhouette, moving assembly and close-up appearance. Distinguish absent evidence from evidence that was found but not inspected.

Search beyond a product packshot or a marketplace mesh: brand galleries and campaign details, packaging/glass/closure suppliers, design registrations and patents, industrial-design theses, museum object records, identifiable physical unboxings/turntables, atomizer demonstrations and macro disassembly. Search synonyms and source-language terms for the actual feature. A repeated front image across retailers is one reference, not independent multi-view support.

Packaging-award entries, project participants' public development credits and official product environmental/packaging sheets can reveal distinct glass, decoration, collar, pump and closure suppliers/materials. Verify their scope and source authority; a named project credit does not establish the exact installed pump model, dosage, current size/batch or spray distribution. Pages with zero-volume placeholders or generic component text need SKU corroboration before use.

Capture the page/author/date, local asset, original dimensions, hash, product/size/generation, camera/view, occlusions and supported features. For video retain the source, relevant timestamps, real playback speed, resolution, lens/scale limitations and frames used. Reject videos whose own author doubts the bottle identity as geometry ground truth. A reviewer's authenticity opinion is not proof. A discontinued edition or historical filing can suggest geometry but cannot silently establish the current mold.

Cross-check textual descriptions against the visible object. A prose stripe count may omit a broad shoulder band, and a PDF's filesystem year or metadata author may differ from its printed title page. Record the conflict and use the identified current reference for its own appearance; do not silently transfer an older description.

Look for official CAD or documented scans when available. Verify the exact SKU, measured scale, topology and source authority. Marketplace claims such as accurate, realistic or high-quality do not establish scan provenance, dimensions or unseen surfaces. Confirm permitted use before acquiring/reusing an asset; a license for rendered imagery may not cover distributing a mesh inside an app. Do not purchase, contact source holders or bypass access restrictions without the authorization those actions require.

Failure to find CAD does not end visible modeling work. After targeted searches, mark genuinely unavailable dimensions/mechanics unknown and explain their effect; continue features supported by photos. Stop repeating the same broad query or changing arbitrary parameters with no new evidence. Summarize the exhausted avenues and the specific next evidence needed.

## Prepare and register references

Inspect source transparency composited onto white and dark backgrounds. Hidden RGB outside alpha, shadows, packaging, accessories and reflection halos must not become the bottle silhouette. Preserve originals; derived crops/masks are separate, reproducible evidence.

Identify camera projection, elevation, azimuth, roll, focal length/distance where constrained, object rotation, lens distortion and perspective convergence. A slight rolled image can shift the sprayer axis relative to the heel without implying an off-centre bottle neck. A patent view titled side may be perspective photography. Do not trace it as a calibrated orthographic technical drawing automatically. Use shared points on rigid hardware, symmetry and ellipses to estimate camera parameters, recording ambiguity. Separate camera error from geometry error before sculpting.

Register the source and actual model render with the same projected height, axis and camera; do not nonuniformly stretch either image to create a match. Check silhouette overlays, landmark positions and contour profiles. Where quantitative comparisons are possible, report pixel/dimension errors, mask coverage, camera settings and reference uncertainty. A good front silhouette score says nothing about depth, hidden surfaces or total realism. Do not invent a universal percentage or mark exactness from one projection.

## Build the actual form

Choose representation for the form. Revolved profiles suit rotational necks/collars; dimensioned control cages suit planar/beveled bottles; sculpted or spline surfaces with local control suit torsos, flowers, crowns and other organic forms. A generic lathe, superellipse loft or Gaussian anatomy is useful as an initial blockout only when the actual form calls for it.

For sculptural packaging, record feature landmarks: shoulder/arm cuts, collarbones, sternum, pectoral or cup boundaries, waist inflection, abdomen/pelvis, front/back asymmetry, heel, seams and base. Resolve the front and back independently from the lateral silhouette. Do not scale every cross-section's depth from its width, or normalize an entire row to one anatomical peak: both can turn local bulges into horizontal bands or vase shapes. Keep a useful editable control surface rather than hiding the form under dense triangles.

Match the undecorated outer form first. Use side and three-quarter views to check depth and local planes; front silhouette alone cannot reveal them. Review neutral clay without print, glass or reflections covering errors. Maintain hollow glass/heel/neck where needed, a separate liquid volume and documented unobserved interiors. Do not double-bevel or taper a silhouette that already contains the manufactured heel. Inspect normals and cap/base shading when a smooth surface produces an artificial ridge.

Check surface continuity under moving reflection cards. Piecewise controls may have continuous positions/tangents yet discontinuous curvature, producing false horizontal or vertical bands in glossy surfaces. Use suitable spline continuity or a properly smoothed sculpt/control cage; inspect overshoot and silhouette changes instead of adding roughness or grain to hide those artifacts.

## Decoration and optics

Count and trace actual artwork: stripe edges, varying widths, curved paths, placement relative to landmarks, registration, end conditions, wraparound and rear/bottom markings. Do not automatically map horizontal stripes to constant world-Z cuts. Determine whether curvature comes from the camera, surface, actual graphic or some combination. Record unresolved alternatives. Use UV/mesh-conforming artwork with no baked photograph lighting; geometry must hold up when rotated. Missing typography or exact artwork remains a fidelity gap, not permission to substitute a generic font unnoticed.

Separate geometry/relief from optical appearance. Research whether a gold-looking area is metal, metallization, lacquer, foil, colored polymer or glass. Clear/frosted/coated glass must not be made opaque merely to hide bad internals or suppress difficult reflections. Keep glass, inner coating, liquid, print and metal finishes distinct where visible. Convert color spaces correctly and avoid treating a photographed highlight or shadow as albedo.

Fit materials under controlled lighting, then check a second setup or angle so one flattering render does not conceal wrong optics. Use small, documented parameter sweeps when uncertain; compare each real render to the same source. Surface grain, seams and microdefects should follow observed scale and condition, not generic dirt presets. An AI-generated product image is never reference evidence or a substitute for rendering the saved 3D model.

## Closures and motion

Keep the real closure separate, including sculptural caps, liners, locking clips or twist mechanisms. Reconstruct its visible exterior, seating and removal axis; label hidden engagement assumptions. Check hollow actuator undersides and cap/liner cavities so rigid parts do not occupy one another during movement. Plan withdrawal before lifting if an engaged clip requires it; a plausible exploded pose does not prove the intermediate path is possible.

Verify world-space clearance through removal, seating, full press and return, at sufficient intermediate poses for the part size and trajectory. Include collar, stem, actuator and bottle, not just a cap/button pair at endpoints. Differentiate intended contact, interpenetration and unmeasured retention. Couple nozzle motion and emission to the press; use the separate spray research procedure for observed behavior versus physical calibration.

## Iterate and deliver without masking failure

Each substantive revision should identify the reference feature being corrected, changed geometry/artwork/material/camera settings, before/after render and any regression. Preserve a previous checkpoint. If improvements stall, change the representation or acquire a more informative reference instead of repeatedly nudging the same generic shape.

For a collection, review each distinct mold/closure/ornament family before building its variants; do not turn one failed prototype into dozens of rejected exports. Recheck variant-specific artwork, finishes and hardware after supported geometry reuse. This does not add a mandatory user approval step.

Open the saved native scene in the actual Blender version; verify scale, origins, framing, clipping, packed textures and moving parts. Reimport each interchange export with documented axes/units in a fresh scene. If exporting non-metre coordinates for an importer, state the conversion explicitly; never pass those coordinates to an app as metres by accident. OBJ cannot carry full Blender glass shading, hierarchy, animation or a functional sprayer; provide a compatible native/glTF path when those are required.

Bind the specification, source set, model revision, renders and validation with filenames/hashes so a stale preview is not presented for a new mesh. Report separate outcomes for visual fidelity, measured dimensions, mechanics, spray behavior, export/runtime compatibility and rights. A technically valid file with visible errors fails visual review. Never call a reconstruction exact while known visible mismatches or unsupported precision remain.
