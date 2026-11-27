/**
 * Rebuild the bundled MFK model library from the supplied .blend set.
 *
 * Source: the "MFK_Bottle_Models_2026-11-20" export. Either the collection file
 * (one scene per edition, recommended — it is 36 scenes in one 6.8 MB file) or a
 * directory of per-edition folders that each hold <edition>.blend.
 *
 * The .blend is the authoritative source, not the OBJ export: OBJ + MTL cannot
 * carry transmission, IOR or procedural roughness, and exporting from Blender
 * keeps the glass physically transmissive instead of a guessed alpha blend.
 *
 * The Blender side (scripts/blender/) removes the reference-derived label
 * artwork and the studio props, and bakes linked scalars. This script drives
 * Blender, then merges the 36 editions into ONE shared-geometry GLB
 * (scripts/build-mfk-library.mjs) and verifies every edition's scene.
 *
 * Requirements: Blender 5.2 or newer, because the library was authored in
 * Blender 5.2 and newer files are not readable by older releases.
 *
 * Usage:
 *   BLENDER_BIN=/path/to/blender npm run models:import -- --collection <MFK_Draft_Collection.blend>
 *   BLENDER_BIN=/path/to/blender npm run models:import -- --source <dir of edition folders>
 *   BLENDER_BIN=/path/to/blender npm run models:import -- --source <dir> --only mfk-grand-soir
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { measure } from './model-check.mjs';
import { buildLibrary, parseGlb } from './build-mfk-library.mjs';
import { MFK_EDITIONS } from './mfk-editions.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const libraryPath = path.join(root, 'assets/models/mfk-library.glb');
const collectionHelper = path.join(root, 'scripts/blender/export-mfk-collection.py');
const editionHelper = path.join(root, 'scripts/blender/export-mfk-model.py');

const args = process.argv.slice(2);
const flag = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : null;
};
const collection = flag('--collection') ? path.resolve(flag('--collection')) : null;
const source = flag('--source') ? path.resolve(flag('--source')) : null;
const only = flag('--only');
const blender = process.env.BLENDER_BIN ?? flag('--blender');

if (!collection && !source) {
  console.error('Usage: BLENDER_BIN=<blender> node scripts/import-mfk-models.mjs --collection <file.blend> | --source <dir> [--only <key>]');
  process.exit(1);
}
if (!blender) {
  console.error('Set BLENDER_BIN to a Blender 5.2+ executable. The .blend library cannot be opened by older releases.');
  process.exit(1);
}

const selected = only ? MFK_EDITIONS.filter((edition) => edition.key === only || edition.slug === only) : MFK_EDITIONS;
if (selected.length === 0) throw new Error(`Unknown edition key: ${only}`);

const exportDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mfk-export-'));

function runBlender(blend, helper, out) {
  const run = spawnSync(blender, ['-b', blend, '--python', helper, '--', out], { encoding: 'utf8' });
  if (run.status !== 0) {
    throw new Error(`${path.basename(blend)}: Blender exited with ${run.status}\n${run.stderr?.slice(-1200) ?? ''}`);
  }
  return run.stdout;
}

if (collection) {
  if (only) throw new Error('--only needs --source; the collection always exports all scenes');
  console.log(`Exporting 36 scenes from ${path.relative(root, collection)}`);
  runBlender(collection, collectionHelper, exportDir);
} else {
  for (const edition of selected) {
    const blend = path.join(source, edition.slug, `${edition.slug}.blend`);
    await fs.access(blend);
    runBlender(blend, editionHelper, path.join(exportDir, `${edition.slug}.glb`));
  }
}

if (!only) {
  const result = await buildLibrary(exportDir, libraryPath);
  console.log(
    `mfk-library: ${(result.bytes / 1024).toFixed(0)} KiB for ${result.scenes} editions — ` +
      `${result.meshes} meshes, ${result.materials} materials`,
  );
}

const verificationPath = only ? path.join(exportDir, `${selected[0].slug}.glb`) : libraryPath;
const bytes = new Uint8Array(await fs.readFile(verificationPath));
const { json } = parseGlb(Buffer.from(bytes));
const extensions = new Set(json.extensionsUsed ?? []);
for (const required of ['KHR_materials_transmission', 'KHR_materials_ior']) {
  if (!extensions.has(required)) throw new Error(`${required} missing from the library, glass would render as plastic`);
}
const liquid = (json.materials ?? []).filter((material) => /liquid/i.test(material.name ?? ''));
if (!liquid.length) throw new Error('No liquid material in the library');
for (const material of liquid) {
  const ior = material.extensions?.KHR_materials_ior?.ior;
  if (!(ior > 1.3 && ior < 1.45)) throw new Error(`Liquid IOR ${ior} is implausible`);
}
if ((json.images ?? []).length > 0) throw new Error('Textures are packed but the library must stay texture-free');

const rows = [];
for (const edition of selected) {
  const measured = measure(bytes, only ? {} : { scene: edition.key });
  const normalized = measured.nodeNames.map((name) => name.toLowerCase().replace(/\s+/g, '_'));
  for (const node of ['cap_removable', 'actuator', 'nozzle_emitter_outlet']) {
    if (!normalized.includes(node)) throw new Error(`${edition.key}: control node ${node} missing`);
  }
  if (measured.likelyUnits !== 'metres') throw new Error(`${edition.key}: geometry is not in metres`);
  if (Math.abs(measured.baseOffsetMm) > 0.5) throw new Error(`${edition.key}: base is ${measured.baseOffsetMm} mm off the origin`);
  if (measured.triangles > 20000) throw new Error(`${edition.key}: ${measured.triangles} triangles exceeds the budget`);
  rows.push(
    `${edition.key}: ${measured.sizeMm.height} mm H x ${measured.sizeMm.width} W x ${measured.sizeMm.depth} D, ` +
      `base ${measured.baseOffsetMm} mm, ${measured.triangles} tris`,
  );
}
for (const row of rows.slice(0, 6)) console.log(`  ${row}`);
if (rows.length > 6) console.log(`  … ${rows.length - 6} more editions, all on the viewer control contract`);
console.log(`Verified ${rows.length} edition(s) in ${path.relative(root, verificationPath)}`);
