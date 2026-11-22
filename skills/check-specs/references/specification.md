# Fragrance modeling specification

Treat every checklist item as a field to investigate, mark not applicable, or mark unknown. Exhaustive coverage does not mean every value is publicly obtainable.

## Geometry and assembly

- Identity: exact SKU/GTIN if available, concentration, size, market, generation, batch, reference provenance.
- Envelope: cap-on/cap-off total height, width, depth, weight empty/full when useful, fill volume versus actual internal capacity; measurement tolerances.
- Bottle: orthographic front/side/top/bottom silhouettes, wall/base thickness, corner radii, shoulder transitions, symmetry, neck position and bore, heel, punt, seams, mold marks, embossing, underside codes, glass distortion and manufacturing variation.
- Cap: external profile and dimensions, bevels/radii, wall thickness, inner cavity/liner, ribs, magnet or friction/snap/thread engagement, material layers, logo, seated height, insertion depth, fit clearance, removal direction and travel, angular alignment and plausible contact surfaces. Do not fuse cap to bottle or actuator.
- Other closure, when present instead of a cap: locking-clip opening, engagement depth, ring/tab articulation, twist-lock stops or stopper seating; actual withdrawal direction before any review/exploded lift. Mark cap-only fields not applicable. Include actuator underside clearance and the fixed parts it passes over during a press.
- Neck/collar: visible and hidden extent, crimp or screw interface, ferrule, gasket, stem, joint seams, clearances and refill mechanism if relevant. Identify actual neck finish only when supported.
- Actuator: separate button dimensions/profile, stroke, outlet position/orientation, orifice and insert geometry, recessed features, rest/pressed heights, spring return, anti-rotation behavior and cap clearance.
- Internal assembly: dip-tube bore/outer diameter, length, curvature and cutoff, pump body, chamber, piston, valves, spring and seals where evidence or requested cutaways justify them. Mark opaque hidden details as provisional rather than reverse-engineered fact.
- Liquid: level/headspace for fill state, meniscus, color, optical properties and glass contact. Do not derive liquid height from nominal volume without cavity geometry.
- Assembly table: object name, parent, local origin, transform, dimensions, material, fixed/moving role, allowed motion, contact/clearance, evidence status.

## Appearance

- Separate glass, coating/lacquer, liquid, metal plating, plastics, elastomers, label stock, adhesive, foil, ink and surface treatments.
- Record measured versus artist-selected base color, transmission, IOR, roughness, metalness, absorption thickness/distance, coating, anisotropy, normal/displacement scale and defect density. Name the shader model/version and texture color spaces; do not present render settings as laboratory material constants.
- Artwork: exact wording/case, line breaks, typeface or closest substitute, kerning, alignment, physical label dimensions/placement, margins, print relief, emboss/deboss depth, foil direction, rear/bottom markings and curvature. Record unavailable sides and font substitutions. Distinguish label from carton graphics.
- Capture macro details at the intended viewing distance: edge wear, micro-scratches, fingerprints, dust and orange peel only to the extent supported by the requested condition. Avoid uniformly adding damage to a pristine product.

## Handoff format

Provide a readable report plus JSON if consumed by a modeling script. Recommended root keys: identity, coordinate_system, dimensions, components, assembly, materials, artwork, actuation, spray, references, unknowns, validation. Use millimeters for geometry and declare conversions (Blender meters = mm / 1000); use SI units for physics. Set a consistent front direction, up axis, origin and nozzle local axis.

Represent consequential numeric fields as records, for example:

```json
{"value": null, "unit": "mm", "status": "unknown", "uncertainty": null, "method": null, "source_ids": [], "notes": "Needs cap-off side measurement"}
```

Keep chosen fallback preview settings in a separate assumptions block. Every reference needs an identifier, URL/asset, relevant variant, and what it supports. Deliver a missing-measurement list ordered by impact on visible geometry, cap mechanics and spray realism.

## Validation

Compare front, side, rear, top and cap-off renders against matching references, with the camera/lens aligned. Check silhouette, key dimensions, label position, glass thickness/refraction and material response under controlled lighting. Check cap clearance through its entire path, actuator collision/limits, seated alignment, nozzle visibility, emitter orientation and scale. Review animation at rest, press onset, peak emission, release and residual plume. Report unsupported views and unperformed tests. A plausible render alone does not validate mechanical internals or real spray physics.
