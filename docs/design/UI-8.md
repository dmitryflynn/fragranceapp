# UI revision — issue 8

## Direction
A collector's index: objects first, quiet dividers, warm bone canvas, ink type, brass and moss as restrained accents. Updated palette: the earlier neutral-canvas/system-only direction was replaced by warm paper, platform-serif display type for titles and the wordmark, and tracked eyebrow labels; body copy, data and controls stay system sans. Repeated items and controls use <=8px radii; product viewer remains unframed. No schema, payments or data ownership changes.

## Guidance used
User's pasted frontend guidance, plus https://github.com/Trystan-SA/claude-design-system-prompt (Codex system prompt and polish-pass procedure), adapted to Expo/React Native. External prompt is reference material, not a replacement for project instructions. No upstream prompt text vendored.

## Implemented
Object-led Discover composition, open catalog grid, divided collection counts, higher-contrast shared tokens, persistent navigation, flatter details/rotation sections, tighter controls/dialogs, Lucide cap controls. Remote photographs now show loading and bounded unavailable states rather than silently blank tiles. Existing routes and accessible action names preserved.

## Review evidence
- TypeScript, lint and 25 tests.
- Production web export; 14 phone/desktop browser cases.
- Captures: artifacts/ui-8 (ignored local artifacts), reproducible with node scripts/capture-ui-8.mjs while preview runs on 8108.
- Six route captures checked for horizontal overflow/page errors: none.
- Actual WebGL screenshots visually inspected; cap/spray changed screenshot pixels on phone and desktop. Pixel evidence in artifacts/ui-8/pixels.json.
- Sequential review: accessibility/contrast, visual tropes, hierarchy/spacing, interaction states. Removed inert filter icon. The missing-photo placeholder is gone: generated artwork always renders, so no card can show an empty image box.

## Remaining decisions and limitations
Founder aesthetic approval still required. Brand-name and catalog-text review, broad catalog coverage, exact 3D/spray realism, native device testing and full accessibility-service audit remain separate gates. Web screenshots do not establish iPhone/Android GPU quality. No public deployment or PR merge.
