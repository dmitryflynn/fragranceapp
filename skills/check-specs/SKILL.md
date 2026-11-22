---
name: check-specs
description: Research fragrance packaging and produce evidence-backed 3D reconstruction specifications, with exact-variant references, visual geometry checks, removable real-world closure, independent atomizer and product-specific spray evidence. Use for fragrance bottle reconstruction and fidelity review.
---

# Check Specs

Produce a complete modeling handoff for the exact fragrance packaging variant requested. Aim for extremely realistic geometry, materials, cap removal, and working spray animation. A photo or brand name alone cannot establish exact hidden geometry or spray physics. Never describe estimates as measured, invent proprietary dimensions, or promise an exact replica without supporting evidence.

## Identify and research

Identify brand, fragrance, concentration, nominal volume, refillable/travel/tester status, market, packaging generation, and production/batch identifiers when available. Do not mix dimensions or pumps from different sizes, generations, or flankers. Use supplied photos to propose identification; label uncertain matches. Continue independent research while asking only for missing information that changes the model.

Research the internet for each requested product; use available research tools and relevant research skills. Prioritize official brand product pages, packaging technical drawings, identifiable pump/cap supplier documentation, patents tied to the actual assembly, calibrated physical measurements, and high-resolution multi-angle photos/video of the exact variant. Use secondary listings for corroboration. Check whether dimensions describe the retail carton or bottle and whether height includes the cap. Supplier family specifications and patents are candidates until the actual product-to-component relationship is established.

Read [references/specification.md](references/specification.md) for the full checklist and output contract. Read [references/spray.md](references/spray.md) whenever evaluating sprayers or planning a spray effect. Search to resolve meaningful gaps; do not stop after a single front image or generic atomizer description. Stop when remaining gaps need physical access, undisclosed supplier data, or evidence unavailable after targeted searches, and list those gaps explicitly.

When building or correcting a model, also read [references/reconstruction.md](references/reconstruction.md). Use a feature/view coverage table to direct research, then verify geometry against matching cameras and visible landmarks. Missing hidden measurements do not excuse mismatches already visible in available photographs. Continue supported reconstruction work while investigating unresolved evidence; do not replace the requested work with repeated statements that CAD or scans would help.

## Evidence discipline

For every consequential dimension or behavior, retain value/range, unit, component, variant, source link or supplied asset location, source date when relevant, method, uncertainty, and status: verified, measured, inferred, assumed, conflicting, or unknown. A source's claim is not automatically a verified measurement. Separate observed appearance from hidden mechanical inference. Cite sources next to claims in the human-readable handoff.

Only scale photographs from a trustworthy dimension in the same plane; account for perspective, lens distortion, and occlusion. Milliliters specify fill volume, not external dimensions. Report image-derived ranges rather than excessive decimals. Keep conflicting measurements visible and explain which is used. Do not substitute aerosol-can behavior for a manually pumped fragrance atomizer or infer a pump supplier from appearance alone.

## Assembly and realism requirements

Identify the real closure first: removable cap, locking clip, stopper, twist lock or another mechanism. Model that independent part with its own origin, interior or engagement surfaces, clearance and removal path. Do not invent a conventional cap on an exposed sprayer protected by a clip. Keep the actuator independent from the fixed collar and bottle. Describe the exposed nozzle and concealed assembly, not just the closed silhouette. Distinguish press travel from closure-removal travel. Unknown retention or internals must be marked provisional.

For Blender implementation, provide named objects, separate material assignments, closure-removed and assembled states, actuator press/release, and a spray emitter aligned to the nozzle outlet. Declare the working units and use measured physical scale when supported; if scale is unmeasured, label it provisional instead of claiming actual-size geometry. Spray must be triggered by pump actuation and stop consistently; a stationary decorative mist is insufficient. Drive actuator motion and emission from one documented control or event, with independently tunable timing. Preserve the exact variant's observed behavior and confidence limits.

Building a scene or script is required only when requested; otherwise return the complete specification and implementation plan. When building, validate in the available Blender version and state any execution or render checks that could not be performed. Do not silently overwrite unrelated scene content.

For sculptural bodies, establish the actual cross-sections and anatomical/ornamental landmarks before decoration. A width-derived loft or Gaussian torso is a blockout, not a substitute for observed sculptural surfaces. Do not propagate a rejected representative mesh across a collection. Model families with distinct molds separately; reuse geometry only where the evidence supports it. This is an internal quality check, not an additional user-permission requirement.

Judge visual fidelity separately from import/topology/motion checks. Render the real saved model in neutral clay and with materials; compare at matched display scale and camera. Trace artwork contours rather than assuming all stripes or labels lie on constant-height planes. Preserve references as evidence; do not alter them or use synthetic product images as ground truth. Report visible remaining errors, not just successful file validation. An exact-replica request must not be silently downgraded to recognizable or similar.

## Return

Return the product identity, dimensions and evidence ledger, component/assembly specification, material and artwork specification, spray evidence and calibrated parameter set, implementation controls, validation plan/results, and unresolved measurements. Include a machine-readable specification when the result will feed code; use explicit null values for unknown numbers rather than fabricated defaults. Distinguish measured target values from chosen preview settings. State whether the result is appearance-matched, mechanically supported, or physically spray-validated; these are separate claims.
