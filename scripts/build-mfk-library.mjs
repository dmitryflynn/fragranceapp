/**
 * Merge the 36 exported MFK edition GLBs into one shared-geometry GLB.
 *
 * The artist's set reuses a handful of meshes across editions: 36 editions x 7
 * parts add up to 287 mesh instances but only 14 distinct geometries and 15
 * distinct material sets. Bundling one GLB per edition therefore stored the same
 * vertices 30-36 times and pushed the inlined viewer from ~1 MB to ~17 MB.
 *
 * This builder writes a single glTF asset with:
 *   * one shared accessor/bufferView per distinct vertex block,
 *   * one mesh per distinct (geometry, material) pair,
 *   * one scene per edition, so the viewer picks `scenes[i]` and gets the exact
 *     node transforms and material assignments of that edition.
 *
 * glTF is allowed to reference one mesh from many scenes, and three.js caches
 * geometry by mesh index, so all 36 editions share the same GPU buffers.
 *
 * Usage:
 *   node scripts/build-mfk-library.mjs --source <dir of <slug>.glb> [--out assets/models/mfk-library.glb]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { MFK_EDITIONS, bySlug } from './mfk-editions.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;

export function parseGlb(buffer) {
  if (buffer.readUInt32LE(0) !== GLB_MAGIC) throw new Error('Not a GLB file');
  let offset = 12;
  let json = null;
  let bin = Buffer.alloc(0);
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32LE(offset);
    const type = buffer.readUInt32LE(offset + 4);
    const start = offset + 8;
    const chunk = buffer.subarray(start, start + length);
    if (type === CHUNK_JSON) json = JSON.parse(chunk.toString('utf8'));
    else if (type === CHUNK_BIN) bin = chunk;
    offset = start + length + ((4 - (length % 4)) % 4);
  }
  if (!json) throw new Error('GLB has no JSON chunk');
  return { json, bin };
}

const stable = (value) => {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stable(value[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
};

const digest = (buffer) => crypto.createHash('sha1').update(buffer).digest('hex');

/** Strip Blender's per-scene `.001` name suffix so shared parts collapse. */
const baseName = (name = '') => name.replace(/\.\d+$/, '');

export async function buildLibrary(sourceDir, outFile) {
  const materials = [];
  const materialIndex = new Map();
  const bufferViews = [];
  const bufferViewIndex = new Map();
  const accessors = [];
  const accessorIndex = new Map();
  const meshes = [];
  const meshIndex = new Map();
  const nodes = [];
  const scenes = [];
  const extensions = new Set();
  const chunks = [];
  const seenEditions = new Set();

  for (const edition of MFK_EDITIONS) {
    const file = path.join(sourceDir, `${edition.slug}.glb`);
    const { json, bin } = parseGlb(await fs.readFile(file));
    seenEditions.add(edition.slug);
    (json.extensionsUsed ?? []).forEach((name) => extensions.add(name));

    const translateAccessor = (index) => {
      const accessor = json.accessors[index];
      const view = json.bufferViews[accessor.bufferView];
      const start = view.byteOffset ?? 0;
      const bytes = bin.subarray(start, start + view.byteLength);
      const key = `${digest(bytes)}|${view.byteStride ?? 0}|${view.target ?? 0}`;
      let viewIndex = bufferViewIndex.get(key);
      if (viewIndex === undefined) {
        viewIndex = bufferViews.length;
        bufferViews.push({
          buffer: 0,
          byteLength: bytes.length,
          ...(view.byteStride ? { byteStride: view.byteStride } : {}),
          ...(view.target ? { target: view.target } : {}),
        });
        bufferViewIndex.set(key, viewIndex);
        chunks.push(bytes);
      }
      const accessorKey = `${viewIndex}|${accessor.byteOffset ?? 0}|${stable([
        accessor.componentType,
        accessor.count,
        accessor.type,
        accessor.normalized ?? false,
        accessor.min ?? null,
        accessor.max ?? null,
      ])}`;
      let newIndex = accessorIndex.get(accessorKey);
      if (newIndex === undefined) {
        newIndex = accessors.length;
        accessors.push({
          bufferView: viewIndex,
          ...(accessor.byteOffset ? { byteOffset: accessor.byteOffset } : {}),
          componentType: accessor.componentType,
          count: accessor.count,
          type: accessor.type,
          ...(accessor.normalized ? { normalized: true } : {}),
          ...(accessor.min ? { min: accessor.min } : {}),
          ...(accessor.max ? { max: accessor.max } : {}),
        });
        accessorIndex.set(accessorKey, newIndex);
      }
      return newIndex;
    };

    const translateMaterial = (index) => {
      if (index === undefined) return undefined;
      const source = json.materials[index];
      const canonical = { ...source, name: baseName(source.name) };
      const key = stable(canonical);
      let newIndex = materialIndex.get(key);
      if (newIndex === undefined) {
        newIndex = materials.length;
        materials.push({ ...canonical, name: `${canonical.name} #${newIndex}` });
        materialIndex.set(key, newIndex);
      }
      return newIndex;
    };

    const translateMesh = (index) => {
      const source = json.meshes[index];
      const primitives = source.primitives.map((primitive) => {
        const attributes = {};
        for (const [name, accessor] of Object.entries(primitive.attributes)) {
          // The library is texture-free by policy (the reference-derived label
          // artwork is not licensed), so UV sets are dead weight: on this set
          // they were ~60% of the buffer.
          if (name.startsWith('TEXCOORD')) continue;
          attributes[name] = translateAccessor(accessor);
        }
        return {
          attributes,
          ...(primitive.indices !== undefined ? { indices: translateAccessor(primitive.indices) } : {}),
          ...(primitive.material !== undefined ? { material: translateMaterial(primitive.material) } : {}),
          ...(primitive.mode !== undefined ? { mode: primitive.mode } : {}),
        };
      });
      const key = stable(primitives);
      let newIndex = meshIndex.get(key);
      if (newIndex === undefined) {
        newIndex = meshes.length;
        meshes.push({ name: `${baseName(source.name)} #${newIndex}`, primitives });
        meshIndex.set(key, newIndex);
      }
      return newIndex;
    };

    const nodeBase = nodes.length;
    for (const node of json.nodes ?? []) {
      nodes.push({
        ...node,
        name: baseName(node.name),
        ...(node.mesh !== undefined ? { mesh: translateMesh(node.mesh) } : {}),
        ...(node.children ? { children: node.children.map((child) => child + nodeBase) } : {}),
      });
    }
    const scene = json.scenes[json.scene ?? 0];
    scenes.push({
      name: edition.key,
      nodes: (scene.nodes ?? []).map((node) => node + nodeBase),
      extras: { edition: edition.slug, label: edition.name },
    });
  }

  const missing = MFK_EDITIONS.filter((edition) => !seenEditions.has(edition.slug));
  if (missing.length) throw new Error(`Missing exports: ${missing.map((edition) => edition.slug).join(', ')}`);

  // Pack unique buffer views into one BIN chunk, 4-byte aligned.
  const bin = [];
  let byteLength = 0;
  bufferViews.forEach((view, index) => {
    const bytes = chunks[index];
    const padding = (4 - (byteLength % 4)) % 4;
    if (padding) {
      bin.push(Buffer.alloc(padding));
      byteLength += padding;
    }
    view.byteOffset = byteLength;
    bin.push(bytes);
    byteLength += bytes.length;
  });
  const padding = (4 - (byteLength % 4)) % 4;
  if (padding) {
    bin.push(Buffer.alloc(padding));
    byteLength += padding;
  }
  const binBuffer = Buffer.concat(bin, byteLength);

  const gltf = {
    asset: {
      version: '2.0',
      generator: 'scent-library build-mfk-library.mjs',
      extras: {
        source: 'MFK_Bottle_Models_2026-11-20',
        note: 'Shared-geometry library: one scene per edition, geometry and materials deduplicated across all 36.',
      },
    },
    extensionsUsed: [...extensions].sort(),
    scene: 0,
    scenes,
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binBuffer.length }],
  };

  const jsonBuffer = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jsonPadding = (4 - (jsonBuffer.length % 4)) % 4;
  const jsonChunk = Buffer.concat([jsonBuffer, Buffer.alloc(jsonPadding, 0x20)]);
  const total = 12 + 8 + jsonChunk.length + 8 + binBuffer.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(GLB_MAGIC, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonChunk.length, 0);
  jsonHeader.writeUInt32LE(CHUNK_JSON, 4);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binBuffer.length, 0);
  binHeader.writeUInt32LE(CHUNK_BIN, 4);
  const glb = Buffer.concat([header, jsonHeader, jsonChunk, binHeader, binBuffer]);

  await fs.mkdir(path.dirname(outFile), { recursive: true });
  await fs.writeFile(outFile, glb);
  return {
    bytes: glb.length,
    scenes: scenes.length,
    meshes: meshes.length,
    materials: materials.length,
    accessors: accessors.length,
    bufferViews: bufferViews.length,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const flag = (name) => {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : null;
  };
  const source = flag('--source');
  if (!source) {
    console.error('Usage: node scripts/build-mfk-library.mjs --source <dir> [--out <file>]');
    process.exit(1);
  }
  const out = flag('--out') ?? path.join(root, 'assets/models/mfk-library.glb');
  const result = await buildLibrary(path.resolve(source), path.resolve(out));
  console.log(
    `mfk-library: ${(result.bytes / 1024).toFixed(0)} KiB for ${result.scenes} editions — ` +
      `${result.meshes} meshes, ${result.materials} materials, ${result.accessors} accessors`,
  );
  console.log(`  -> ${path.relative(root, path.resolve(out))}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  await main();
}
