/**
 * Convert the MFK Blender OBJ exports into viewer-ready GLBs.
 *
 * Source: the "MFK_Bottle_Models_2026-11-20" Drive export. Each edition folder
 * holds <edition>.obj + <edition>.mtl in metres, Z-up, front -Y, base at z=0.
 *
 * This script:
 *   1. rotates vertices and normals to Y-up / front +Z (glTF convention);
 *   2. strips the reference-derived label artwork mesh and its texture, which is
 *      packaging artwork with uncleared commercial rights;
 *   3. converts OBJ+MTL to a binary GLB with obj2gltf;
 *   4. rewrites the material set so glass, liquid and metal read correctly
 *      (the MTL export loses Blender's transmission graphs).
 *
 * Usage: node scripts/import-mfk-models.mjs --source <dir> [--only <key>]
 * The source directory must contain <edition>/<edition>.obj for each edition.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import obj2gltf from 'obj2gltf';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'assets/models');

/** Catalog key -> Drive edition folder. */
const editions = [
  ['mfk-br540-edp', 'baccarat_rouge_540_edp'],
  ['mfk-br540-extrait', 'baccarat_rouge_540_extrait'],
  ['mfk-grand-soir', 'grand_soir_edp'],
  ['mfk-gentle-fluidity-silver', 'gentle_fluidity_silver_edp'],
  ['mfk-aqua-universalis-edt', 'aqua_universalis_edt'],
];

const ARTWORK_OBJECT = 'Front_artwork_reference_crop';
const ARTWORK_MATERIAL = 'Reference-derived_front_artwork';

const args = process.argv.slice(2);
const sourceIndex = args.indexOf('--source');
const onlyIndex = args.indexOf('--only');
const source = sourceIndex >= 0 ? path.resolve(args[sourceIndex + 1] ?? '') : null;
const only = onlyIndex >= 0 ? args[onlyIndex + 1] : null;
if (!source) {
  console.error('Usage: node scripts/import-mfk-models.mjs --source <dir> [--only <key>]');
  process.exit(1);
}

/** Rotate Z-up / -Y-front geometry into glTF's Y-up / +Z-front convention. */
function toYUp(text) {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const match = /^(vn?)\s+(-?[\d.eE+-]+)\s+(-?[\d.eE+-]+)\s+(-?[\d.eE+-]+)\s*$/.exec(line);
      if (!match) return line;
      const x = Number(match[2]);
      const y = Number(match[3]);
      const z = Number(match[4]);
      // (x, y, z) -> (x, z, -y): a -90 degree rotation about X.
      return `${match[1]} ${x.toPrecision(9)} ${z.toPrecision(9)} ${(-y).toPrecision(9)}`;
    })
    .join('\n');
}

/** Drop one OBJ object block, including its usemtl lines. */
function stripObject(text, objectName) {
  const lines = text.split(/\r?\n/);
  const kept = [];
  let skipping = false;
  let removed = 0;
  for (const line of lines) {
    if (/^o\s+/.test(line)) {
      skipping = line.trim() === `o ${objectName}`;
      if (skipping) {
        removed += 1;
        continue;
      }
    }
    if (skipping) {
      removed += 1;
      continue;
    }
    if (line.trim() === `usemtl ${ARTWORK_MATERIAL}`) continue;
    kept.push(line);
  }
  if (removed === 0) throw new Error(`Object ${objectName} not found in OBJ`);
  return kept.join('\n');
}

/** Drop one MTL material block so no label texture is embedded. */
function stripMaterial(text, materialName) {
  const lines = text.split(/\r?\n/);
  const kept = [];
  let skipping = false;
  for (const line of lines) {
    if (/^newmtl\s+/.test(line)) skipping = line.trim() === `newmtl ${materialName}`;
    if (!skipping) kept.push(line);
  }
  return kept.join('\n');
}

function readGlb(buffer) {
  if (buffer.readUInt32LE(0) !== 0x46546c67) throw new Error('Not a GLB file');
  const jsonLength = buffer.readUInt32LE(12);
  const jsonType = buffer.readUInt32LE(16);
  if (jsonType !== 0x4e4f534a) throw new Error('GLB JSON chunk missing');
  const json = JSON.parse(buffer.subarray(20, 20 + jsonLength).toString('utf8'));
  const binStart = 20 + jsonLength;
  let bin = null;
  if (binStart < buffer.length) {
    const binLength = buffer.readUInt32LE(binStart);
    const binType = buffer.readUInt32LE(binStart + 4);
    if (binType === 0x004e4942) bin = buffer.subarray(binStart + 8, binStart + 8 + binLength);
  }
  return { json, bin };
}

function writeGlb({ json, bin }) {
  const jsonBytes = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonPad = (4 - (jsonBytes.length % 4)) % 4;
  const jsonChunk = Buffer.concat([jsonBytes, Buffer.alloc(jsonPad, 0x20)]);
  const chunks = [];
  if (bin) {
    const binPad = (4 - (bin.length % 4)) % 4;
    const binChunk = Buffer.concat([bin, Buffer.alloc(binPad)]);
    const header = Buffer.alloc(8);
    header.writeUInt32LE(binChunk.length, 0);
    header.writeUInt32LE(0x004e4942, 4);
    chunks.push(header, binChunk);
  }
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonChunk.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);
  const body = Buffer.concat([jsonHeader, jsonChunk, ...chunks]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + body.length, 8);
  return Buffer.concat([header, body]);
}

/** Kd (diffuse colour) per material name from the exported MTL. */
function parseMtl(text) {
  const colours = new Map();
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    const name = /^newmtl\s+(.+)$/.exec(line);
    if (name) {
      current = name[1].trim();
      continue;
    }
    const kd = /^Kd\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*$/.exec(line);
    if (kd && current) colours.set(current, [Number(kd[1]), Number(kd[2]), Number(kd[3])]);
  }
  return colours;
}

const MATERIALS = [
  {
    // Alpha-blended glass rather than KHR_materials_transmission: the viewer
    // canvas is transparent over the app's card, so a transmission pass would
    // sample an empty buffer and read as flat white. Blending also avoids a
    // second full-scene render on mobile GPUs.
    match: /glass/i,
    value: { doubleSided: true, metallicFactor: 0, roughnessFactor: 0.06, alpha: 0.3 },
  },
  {
    match: /liquid/i,
    value: { metallicFactor: 0, roughnessFactor: 0.1, alpha: 0.9 },
  },
  {
    // Polished/satin silver and champagne-gold caps keep their own MTL colour.
    match: /cap_finish|gold|silver|zinc/i,
    value: { metallicFactor: 1, roughnessFactor: 0.28 },
    roughness: (name) => (/satin/i.test(name) ? 0.4 : 0.18),
  },
  {
    match: /liner|sleeve/i,
    value: { metallicFactor: 0, roughnessFactor: 0.6 },
  },
];

function applyMaterials(json, colours) {
  for (const material of json.materials ?? []) {
    const name = material.name ?? '';
    const rule = MATERIALS.find((entry) => entry.match.test(name));
    if (!rule) continue;
    const colour = colours.get(name) ?? colours.get(name.replace(/\.\d+$/, '')) ?? [0.8, 0.8, 0.8];
    const alpha = rule.value.alpha ?? 1;
    delete material.pbrMetallicRoughness;
    delete material.extensions;
    delete material.emissiveFactor;
    material.pbrMetallicRoughness = {
      baseColorFactor: [...colour, alpha],
      metallicFactor: rule.value.metallicFactor,
      roughnessFactor: rule.roughness ? rule.roughness(name) : rule.value.roughnessFactor,
    };
    material.alphaMode = alpha < 1 ? 'BLEND' : 'OPAQUE';
    if (rule.value.doubleSided) material.doubleSided = true;
  }
  // The MTL import may have declared extensions that no material uses now.
  const used = new Set();
  for (const material of json.materials ?? []) {
    for (const extension of Object.keys(material.extensions ?? {})) used.add(extension);
  }
  if (used.size > 0) json.extensionsUsed = [...used].sort();
  else delete json.extensionsUsed;
}

/** Overall bounds from accessor min/max, in millimetres (models are in metres). */
function measure(json) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const mesh of json.meshes ?? []) {
    for (const primitive of mesh.primitives) {
      const accessor = json.accessors?.[primitive.attributes.POSITION];
      if (!accessor?.min || !accessor?.max) continue;
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis], accessor.min[axis]);
        max[axis] = Math.max(max[axis], accessor.max[axis]);
      }
    }
  }
  const size = min.map((value, axis) => (max[axis] - value) * 1000);
  const round = (value) => Math.round(value * 100) / 100;
  return {
    heightMm: round(size[1]),
    widthMm: round(size[0]),
    depthMm: round(size[2]),
    baseMm: round(min[1] * 1000),
    triangles: (json.meshes ?? []).reduce(
      (total, mesh) =>
        total +
        mesh.primitives.reduce((sum, primitive) => {
          const accessor = json.accessors?.[primitive.indices];
          return sum + (accessor ? accessor.count / 3 : 0);
        }, 0),
      0,
    ),
    nodes: (json.nodes ?? []).map((node) => node.name).filter(Boolean),
  };
}

await fs.mkdir(outDir, { recursive: true });
const selected = only ? editions.filter(([key]) => key === only) : editions;
if (selected.length === 0) throw new Error(`Unknown edition key: ${only}`);

for (const [key, edition] of selected) {
  const folder = path.join(source, edition);
  const objPath = path.join(folder, `${edition}.obj`);
  const mtlPath = path.join(folder, `${edition}.mtl`);
  const objText = await fs.readFile(objPath, 'utf8');
  const mtlText = await fs.readFile(mtlPath, 'utf8');

  const scratch = path.join(source, '.build', edition);
  await fs.mkdir(scratch, { recursive: true });
  const cleanObj = path.join(scratch, `${edition}.obj`);
  await fs.writeFile(cleanObj, stripObject(toYUp(objText), ARTWORK_OBJECT), 'utf8');
  await fs.writeFile(path.join(scratch, `${edition}.mtl`), stripMaterial(mtlText, ARTWORK_MATERIAL), 'utf8');

  const glb = await obj2gltf(cleanObj, { binary: true });
  const parsed = readGlb(glb);
  applyMaterials(parsed.json, parseMtl(mtlText));
  const stats = measure(parsed.json);
  const bytes = writeGlb(parsed);
  const target = path.join(outDir, `${key}.glb`);
  await fs.writeFile(target, bytes);
  console.log(
    `${key}: ${stats.heightMm} mm H x ${stats.widthMm} W x ${stats.depthMm} D, base ${stats.baseMm} mm, ` +
      `${stats.triangles} tris, ${(bytes.length / 1024).toFixed(0)} KiB -> ${path.relative(root, target)}`,
  );
  console.log(`  nodes: ${stats.nodes.join(', ')}`);
}
