#!/usr/bin/env node
// 1:1 bottle-model acceptance gate.
//
// "Size accurate" is a measurable property, so measure it: parse the GLB,
// compute the world-space bounding box in millimetres, and compare it with the
// measured packaging spec. Also verify the node contract the viewer depends on
// (Cap / Actuator / Nozzle emitter), that the base sits at the origin, and the
// triangle/byte budgets.
//
// This proves scale and rigging. It does not prove visual fidelity: a model can
// pass every check here and still not look like the real bottle. Photorealism
// comes from the capture/CAD source and is reviewed separately.
//
// Usage:
//   node scripts/model-check.mjs assets/fabulous.glb
//   node scripts/model-check.mjs assets/models/x.glb --spec assets/models/x.spec.json

import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;
const CONTROL_PREFIXES = ['cap', 'actuator', 'nozzle_emitter', 'nozzle emitter'];

export class ModelError extends Error {}

function parseGlb(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 20) throw new ModelError('File is too small to be a GLB');
  if (view.getUint32(0, true) !== GLB_MAGIC) throw new ModelError('Not a GLB file (bad magic)');
  const version = view.getUint32(4, true);
  if (version !== 2) throw new ModelError(`Unsupported GLB version ${version}`);
  const total = view.getUint32(8, true);
  if (total !== bytes.byteLength) throw new ModelError('GLB length header does not match the file');

  let offset = 12;
  let json = null;
  let bin = new Uint8Array(0);
  while (offset + 8 <= bytes.byteLength) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (start + length > bytes.byteLength) throw new ModelError('GLB chunk overruns the file');
    const chunk = bytes.subarray(start, start + length);
    if (type === CHUNK_JSON) json = JSON.parse(new TextDecoder().decode(chunk));
    else if (type === CHUNK_BIN) bin = chunk;
    offset = start + length + ((4 - (length % 4)) % 4);
  }
  if (!json) throw new ModelError('GLB has no JSON chunk');
  return { json, bin };
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) sum += a[k * 4 + row] * b[column * 4 + k];
      out[column * 4 + row] = sum;
    }
  }
  return out;
}

function localMatrix(node) {
  if (Array.isArray(node.matrix) && node.matrix.length === 16) return node.matrix.slice();
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  const rotation = [
    1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
    2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
    2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0,
    0, 0, 0, 1,
  ];
  const scale = [sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, 0, 0, 0, 1];
  const translation = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, tx, ty, tz, 1];
  return multiply(translation, multiply(rotation, scale));
}

function transformPoint(matrix, [x, y, z]) {
  return [
    matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
    matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
    matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14],
  ];
}

function accessorBounds(gltf, bin, accessorIndex) {
  const accessor = gltf.accessors?.[accessorIndex];
  if (!accessor) throw new ModelError(`Missing POSITION accessor ${accessorIndex}`);
  if (Array.isArray(accessor.min) && Array.isArray(accessor.max)) {
    return { min: accessor.min.slice(0, 3), max: accessor.max.slice(0, 3) };
  }
  const bufferView = gltf.bufferViews?.[accessor.bufferView];
  if (!bufferView) throw new ModelError('POSITION accessor has neither min/max nor a bufferView');
  if (accessor.componentType !== 5126) throw new ModelError('POSITION accessor must use float components');
  const view = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const stride = bufferView.byteStride ?? 12;
  const start = (bufferView.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let index = 0; index < accessor.count; index += 1) {
    for (let axis = 0; axis < 3; axis += 1) {
      const value = view.getFloat32(start + index * stride + axis * 4, true);
      if (value < min[axis]) min[axis] = value;
      if (value > max[axis]) max[axis] = value;
    }
  }
  return { min, max };
}

export function inspectGlb(bytes, options = {}) {
  const { json, bin } = parseGlb(bytes);
  const nodes = [];
  const bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  let triangles = 0;

  const include = (matrix, accessorIndex) => {
    const { min, max } = accessorBounds(json, bin, accessorIndex);
    for (const corner of [
      [min[0], min[1], min[2]], [max[0], min[1], min[2]], [min[0], max[1], min[2]], [max[0], max[1], min[2]],
      [min[0], min[1], max[2]], [max[0], min[1], max[2]], [min[0], max[1], max[2]], [max[0], max[1], max[2]],
    ]) {
      const point = transformPoint(matrix, corner);
      for (let axis = 0; axis < 3; axis += 1) {
        if (point[axis] < bounds.min[axis]) bounds.min[axis] = point[axis];
        if (point[axis] > bounds.max[axis]) bounds.max[axis] = point[axis];
      }
    }
  };

  const visit = (nodeIndex, parentMatrix) => {
    const node = json.nodes?.[nodeIndex];
    if (!node) return;
    const world = multiply(parentMatrix, localMatrix(node));
    nodes.push({ name: node.name ?? `node-${nodeIndex}`, hasMesh: node.mesh !== undefined });
    const mesh = node.mesh !== undefined ? json.meshes?.[node.mesh] : undefined;
    for (const primitive of mesh?.primitives ?? []) {
      const position = primitive.attributes?.POSITION;
      if (position !== undefined) include(world, position);
      if ((primitive.mode ?? 4) === 4) {
        if (primitive.indices !== undefined) {
          const indices = json.accessors?.[primitive.indices];
          triangles += Math.floor((indices?.count ?? 0) / 3);
        } else {
          const positions = json.accessors?.[position];
          triangles += Math.floor((positions?.count ?? 0) / 3);
        }
      }
    }
    for (const child of node.children ?? []) visit(child, world);
  };

  // A single GLB can hold many scenes (the MFK library keeps one per edition
  // so they can share geometry), so allow the caller to pick one by name.
  const scene =
    typeof options.scene === 'string'
      ? json.scenes?.find((entry) => entry.name === options.scene)
      : json.scenes?.[options.scene ?? json.scene ?? 0];
  if (options.scene !== undefined && !scene) throw new ModelError(`No scene named ${options.scene}`);
  for (const root of scene?.nodes ?? []) visit(root, IDENTITY);
  if (!Number.isFinite(bounds.min[0])) throw new ModelError('Model contains no renderable geometry');

  return {
    version: json.asset?.version ?? 'unknown',
    generator: json.asset?.generator ?? null,
    bounds,
    nodes,
    triangles,
    textures: json.images?.length ?? 0,
    materials: json.materials?.length ?? 0,
    animations: json.animations?.length ?? 0,
  };
}

export function measure(bytes, options = {}) {
  const info = inspectGlb(bytes, options);
  const size = (axis) => Number(((info.bounds.max[axis] - info.bounds.min[axis]) * 1000).toFixed(2));
  const units = largest(info.bounds);
  return {
    sizeMm: { width: size(0), height: size(1), depth: size(2) },
    baseOffsetMm: Number((info.bounds.min[1] * 1000).toFixed(2)),
    triangles: info.triangles,
    textures: info.textures,
    materials: info.materials,
    animations: info.animations,
    generator: info.generator,
    nodeNames: info.nodes.map((node) => node.name),
    likelyUnits: units,
    scene: options.scene ?? null,
  };
}

function largest(bounds) {
  const max = Math.max(bounds.max[0], bounds.max[1], bounds.max[2]);
  if (max > 1.5 && max < 500) return 'centimetres-or-millimetres';
  if (max > 0.02 && max <= 1.5) return 'metres';
  return 'ambiguous';
}

function controlNodes(nodeNames) {
  const lower = nodeNames.map((name) => name.toLowerCase());
  const found = {};
  for (const prefix of CONTROL_PREFIXES) {
    found[prefix] = lower.some((name) => name.startsWith(prefix));
  }
  return {
    cap: found.cap,
    actuator: found.actuator,
    nozzle: found.nozzle_emitter || found['nozzle emitter'],
  };
}

export function checkModel(bytes, spec) {
  if (!spec) throw new ModelError('A spec is required for acceptance checks');
  if (spec.units && spec.units !== 'm') throw new ModelError('Spec units must be "m" (GLB is metres)');
  const measured = measure(bytes);
  const tolerance = Number(spec.toleranceMm ?? 1);
  if (!Number.isFinite(tolerance) || tolerance <= 0) throw new ModelError('Spec toleranceMm must be a positive number');
  const checks = [];
  const record = (id, status, detail) => checks.push({ id, status, detail });

  const expected = spec.dimensionsMm ?? {};
  for (const axis of /** @type {const} */ (['height', 'width', 'depth'])) {
    const target = Number(expected[axis]);
    const actual = measured.sizeMm[axis];
    if (!Number.isFinite(target)) {
      record(`${axis}-dimension`, 'fail', 'Spec is missing this dimension');
      continue;
    }
    const delta = Number((actual - target).toFixed(2));
    record(
      `${axis}-dimension`,
      Math.abs(delta) <= tolerance ? 'pass' : 'fail',
      `${actual} mm vs spec ${target} mm (delta ${delta >= 0 ? '+' : ''}${delta} mm, tolerance ±${tolerance} mm)`,
    );
  }

  const baseTolerance = Number(spec.baseToleranceMm ?? tolerance);
  record(
    'base-at-origin',
    Math.abs(measured.baseOffsetMm) <= baseTolerance ? 'pass' : 'fail',
    `base at ${measured.baseOffsetMm} mm (tolerance ±${baseTolerance} mm)`,
  );

  const controls = controlNodes(measured.nodeNames);
  for (const [part, present] of Object.entries(controls)) {
    record(`node-${part}`, present ? 'pass' : 'fail', present ? `${part} node present` : `Missing ${part} node (Cap / Actuator / Nozzle emitter)`);
  }

  const budget = spec.budget ?? {};
  if (Number.isFinite(Number(budget.triangles))) {
    const limit = Number(budget.triangles);
    record('triangle-budget', measured.triangles <= limit ? 'pass' : 'fail', `${measured.triangles} triangles (limit ${limit})`);
  }
  if (Number.isFinite(Number(budget.bytes))) {
    const limit = Number(budget.bytes);
    record('byte-budget', bytes.byteLength <= limit ? 'pass' : 'fail', `${bytes.byteLength} bytes (limit ${limit})`);
  }

  if (spec.requireTextures === true) {
    record('textures', measured.textures > 0 ? 'pass' : 'fail', `${measured.textures} image(s)`);
  }
  if (spec.requireTextures === false && measured.textures > 0) {
    record('textures', 'pass', `${measured.textures} image(s), geometry-only asset was not required`);
  }

  return {
    ok: checks.every((check) => check.status === 'pass'),
    file: spec.file ?? null,
    specId: spec.id ?? null,
    measured,
    checks,
    limitation:
      'Scale, rigging and budget only. Photoreal fidelity and brand fidelity are a separate visual review; no check here proves the model looks like the real bottle.',
  };
}

function format(report) {
  const { sizeMm } = report.measured;
  return [
    `Model: ${report.file ?? '(unnamed)'}`,
    `Size:  H ${sizeMm.height} mm · W ${sizeMm.width} mm · D ${sizeMm.depth} mm`,
    `Base:  ${report.measured.baseOffsetMm} mm  ·  Triangles: ${report.measured.triangles}  ·  Textures: ${report.measured.textures}  ·  Units look like: ${report.measured.likelyUnits}`,
    `Nodes: ${report.measured.nodeNames.join(', ')}`,
    '',
    ...report.checks.map((check) => `${check.status === 'pass' ? 'PASS' : 'FAIL'}  ${check.id} — ${check.detail}`),
    '',
    report.checks.length === 0 ? 'Measurement only — no spec comparison was performed.' : report.ok ? 'Model passes the 1:1 acceptance gate.' : 'Model FAILS the 1:1 acceptance gate.',
  ].join('\n');
}

async function main(argv) {
  const args = argv.slice(2);
  const flags = { json: false, spec: null, report: null };
  const positional = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--json') flags.json = true;
    else if (arg === '--spec' || arg === '--report') {
      const value = args[index + 1];
      if (!value) {
        console.error(`${arg} needs a path`);
        process.exitCode = 2;
        return;
      }
      flags[arg.slice(2)] = value;
      index += 1;
    } else positional.push(arg);
  }
  const file = positional[0];
  if (!file) {
    console.error('Usage: node scripts/model-check.mjs <file.glb> [--spec <spec.json>] [--json] [--report <path>]');
    process.exitCode = 2;
    return;
  }

  let bytes;
  try {
    bytes = new Uint8Array(await fs.readFile(file));
  } catch (error) {
    console.error(`Could not read ${file}: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
    return;
  }

  try {
    if (!flags.spec) {
      const measured = measure(bytes);
      const report = { ok: true, file, specId: null, measured, checks: [], limitation: 'Measure mode only. Nothing was compared with a spec, so this is not an acceptance result.' };
      console.log(format({ ...report, checks: [] }));
      console.log('Measurement only: pass --spec to run the acceptance gate.');
      if (flags.json) console.log(JSON.stringify(report, null, 2));
      return;
    }
    const spec = JSON.parse(await fs.readFile(flags.spec, 'utf8'));
    const report = checkModel(bytes, { ...spec, file });
    console.log(format(report));
    if (flags.json) console.log(JSON.stringify(report, null, 2));
    if (flags.report) {
      const target = path.resolve(flags.report);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, `${JSON.stringify(report, null, 2)}\n`);
      console.log(`Report written to ${flags.report}`);
    }
    if (!report.ok) process.exitCode = 1;
  } catch (error) {
    console.error(`Model check failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  await main(process.argv);
}
