# Visual revision

Scent Library is set like a perfumer's working index rather than a health dashboard. Warm bone paper (`#efe7db`) is the canvas; cards are warmer off-white sheets (`#fbf7f0`) defined by a hairline (`#d8cab6`). Ink (`#211b18`) carries text, one brass tone (`#835c2f`) marks ratings, wishlist state and achievements, and a muted moss (`#4e5d3d`) carries ownership and progress. Titles and the wordmark use the platform serif (Georgia on web/iOS, `serif` on Android); dense data and controls stay in the system sans, so the app keeps an editorial voice without losing native familiarity. Eyebrows are tracked small labels and radii stay at 8 px or below.

Layout uses compact, data-based summary rows, grouped cards, bottom sheets, a floating navigation capsule and direct collection actions. Counts come from actual local records; no made-up performance statistics were added.

The discovery screen is a collection/discovery interface rather than a marketing hero. Every bottle is a generated vector illustration drawn from the fragrance's own colour and house monogram, so no product photography or packaging artwork is bundled. The detail screen distinguishes the **Bottle** illustration from the separate, explicit **360°** model, which the cap control also opens.

The interactive model adds small manufactured edge radii, a blank ivory label plate, softbox image-based lighting, microtexture, a soft contact shadow and eased cap movement. It carries no textures and no projected photograph; the modelled brand lettering is hidden. The MFK glass editions switch the same surface into a studio mode: an in-canvas sweep, the source `.blend`'s three disk area lights recreated as rect lights plus an environment map, physically transmissive glass at the source IOR and a soft contact shadow, so the flacon reads like its Cycles preview while remaining a real-time approximation. Spray uses a short actuator-coupled pulse, drag, coherent expansion, small unresolved scattering samples and translucent soft packets. It does not use glowing blue beads or update real wear/consumption records.

Side/back geometry and the actual atomizer are approximated from a single front reference and remain unmeasured. This is a visual spray approximation, not proof of a physically exact capture. Film the actual bottle's spray with scale and timing before claiming an exact replica.

Use npm run viewer:build after renderer edits; npm run build updates the local preview. scripts/capture-design.mjs captures the actual WebGL view and a timed spray frame.
