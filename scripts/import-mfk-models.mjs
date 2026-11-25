/**
 * Rebuild the bundled MFK GLBs from the supplied .blend library.
 *
 * Source: the "MFK_Bottle_Models_2026-11-20" export. Each edition folder holds
 * <edition>.blend in metres, Z-up, front -Y, base at z=0, with the studio rig and
 * the Principled materials that produced the review renders.
 *
 * The .blend is the authoritative source, not the OBJ export: OBJ + MTL cannot
 * carry transmission, IOR or procedural roughness, and exporting from Blender
 * keeps the glass physically transmissive instead of a guessed alpha blend.
 *
 * The Blender side (scripts/blender/export-mfk-model.py) removes the
 * reference-derived label artwork, drops the studio floor and bakes linked
 * scalars. This script drives Blender and then verifies the result.
 *
 * Requirements: Blender 5.2 or newer, because the library was authored in
 * Blender 5.2 and newer files are not readable by older releases.
 *
 * Usage:
 *   BLENDER_BIN=/path/to/blender npm run models:import -- --source <dir>
 *   BLENDER_BIN=/path/to/blender npm run models:import -- --source <dir> --only mfk-grand-soir
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { measure } from './model-check.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'assets/models');
const helper = path.join(root, 'scripts/blender/export-mfk-model.py');

/** Catalog key -> Drive edition folder. */
const editions = [
  ['mfk-br540-edp', 'baccarat_rouge_540_edp'],
  ['mfk-br540-extrait', 'baccarat_rouge_540_extrait'],
  ['mfk-grand-soir', 'grand_soir_edp'],
  ['mfk-gentle-fluidity-silver', 'gentle_fluidity_silver_edp'],
  ['mfk-aqua-universalis-edt', 'aqua_universalis_edt'],
];

const args = process.argv.slice(2);
const flag = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : null;
};
const source = flag('--source') ? path.resolve(flag('--source')) : null;
const only = flag('--only');
const blender = process.env.BLENDER_BIN ?? flag('--blender');

if (!source) {
  console.error('Usage: BLENDER_BIN=<blender> node scripts/import-mfk-models.mjs --source <dir> [--only <key>]');
  process.exit(1);
}
if (!blender) {
  console.error('Set BLENDER_BIN to a Blender 5.2+ executable. The .blend library cannot be opened by older releases.');
  process.exit(1);
}

function readGlb(buffer) {
  if (buffer.readUInt32LE(0) !== 0x46546c67) throw new Error('Not a GLB file');
  const jsonLength = buffer.readUInt32LE(12);
  if (buffer.readUInt32LE(16) !== 0x4e4f534a) throw new Error('GLB JSON chunk missing');
  return JSON.parse(buffer.subarray(20, 20 + jsonLength).toString('utf8'));
}

/** Material and hygiene assertions for a converted edition. */
function verify(key, bytes) {
  const buffer = Buffer.from(bytes);
  const json = readGlb(buffer);
  const nodes = (json.nodes ?? []).map((node) => node.name ?? '');
  if (nodes.some((name) => /artwork/i.test(name))) throw new Error(`${key}: label artwork geometry survived the export`);
  if ((json.images ?? []).length > 0) throw new Error(`${key}: textures are packed but the bundle must stay texture-free`);

  const extensions = json.extensionsUsed ?? [];
  for (const required of ['KHR_materials_transmission', 'KHR_materials_ior']) {
    if (!extensions.includes(required)) throw new Error(`${key}: ${required} missing, glass would render as plastic`);
  }
  const glass = (json.materials ?? []).find((material) => material.extensions?.KHR_materials_transmission);
  const ior = glass?.extensions?.KHR_materials_ior?.ior;
  if (!glass || !(ior > 1.3 && ior < 1.6)) throw new Error(`${key}: no transmissive glass material with a plausible IOR`);

  const measured = measure(new Uint8Array(buffer));
  if (measured.likelyUnits !== 'metres') throw new Error(`${key}: geometry is not in metres`);
  if (Math.abs(measured.baseOffsetMm) > 0.5) throw new Error(`${key}: base is ${measured.baseOffsetMm} mm off the origin`);
  const normalized = measured.nodeNames.map((name) => name.toLowerCase().replace(/\s+/g, '_'));
  for (const node of ['cap_removable', 'actuator', 'nozzle_emitter_outlet']) {
    if (!normalized.includes(node)) throw new Error(`${key}: control node ${node} missing`);
  }
  return measured;
}

await fs.mkdir(outDir, { recursive: true });
const selected = only ? editions.filter(([key]) => key === only) : editions;
if (selected.length === 0) throw new Error(`Unknown edition key: ${only}`);

for (const [key, edition] of selected) {
  const blend = path.join(source, edition, `${edition}.blend`);
  await fs.access(blend);
  const target = path.join(outDir, `${key}.glb`);
  const run = spawnSync(blender, ['-b', blend, '--python', helper, '--', target], { encoding: 'utf8' });
  if (run.status !== 0) {
    throw new Error(`${key}: Blender exited with ${run.status}\n${run.stderr?.slice(-800) ?? ''}`);
  }
  const bytes = await fs.readFile(target);
  const measured = verify(key, bytes);
  console.log(
    `${key}: ${measured.sizeMm.height} mm H x ${measured.sizeMm.width} W x ${measured.sizeMm.depth} D, ` +
      `base ${measured.baseOffsetMm} mm, ${measured.triangles} tris, ${(bytes.length / 1024).toFixed(0)} KiB -> ${path.relative(root, target)}`,
  );
}
