import { describe, expect, it } from 'vitest';
import { ModelError, checkModel, inspectGlb, measure } from '../scripts/model-check.mjs';

function buildGlb({
  height = 0.12,
  width = 0.06,
  depth = 0.04,
  baseY = 0,
  names = ['Cap', 'Actuator', 'Nozzle emitter'],
  positions = 3,
} = {}) {
  const json = {
    asset: { version: '2.0', generator: 'model-check-test' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [
      { name: 'Bottle', translation: [0, baseY, 0], children: names.map((_, index) => index + 1), mesh: 0 },
      ...names.map((name) => ({ name })),
    ],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [
      { componentType: 5126, count: positions, type: 'VEC3', min: [0, 0, 0], max: [width, height, depth] },
    ],
    bufferViews: [{ buffer: 0, byteLength: positions * 12 }],
    buffers: [{ byteLength: positions * 12 }],
  };

  const encoded = new TextEncoder().encode(JSON.stringify(json));
  const jsonLength = encoded.length + ((4 - (encoded.length % 4)) % 4);
  const bin = new Uint8Array(positions * 12);
  const binLength = bin.length + ((4 - (bin.length % 4)) % 4);
  const total = 12 + 8 + jsonLength + 8 + binLength;
  const bytes = new Uint8Array(total);
  const view = new DataView(bytes.buffer);

  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, 0x4e4f534a, true);
  bytes.fill(0x20, 20, 20 + jsonLength);
  bytes.set(encoded, 20);
  const binHeader = 20 + jsonLength;
  view.setUint32(binHeader, binLength, true);
  view.setUint32(binHeader + 4, 0x004e4942, true);
  bytes.set(bin, binHeader + 8);
  return bytes;
}

const spec = {
  id: 'test-bottle-100ml',
  units: 'm',
  dimensionsMm: { height: 120, width: 60, depth: 40 },
  toleranceMm: 1,
  budget: { triangles: 10, bytes: 100000 },
};

describe('glb inspection', () => {
  it('measures the world bounding box in millimetres', () => {
    const measured = measure(buildGlb());
    expect(measured.sizeMm).toEqual({ width: 60, height: 120, depth: 40 });
    expect(measured.baseOffsetMm).toBe(0);
    expect(measured.likelyUnits).toBe('metres');
    expect(measured.nodeNames).toContain('Nozzle emitter');
  });

  it('applies node translation to the measured base', () => {
    const measured = measure(buildGlb({ baseY: 0.02 }));
    expect(measured.baseOffsetMm).toBe(20);
  });

  it('rejects a file that is not a GLB', () => {
    expect(() => inspectGlb(new Uint8Array(64))).toThrow(ModelError);
  });
});

describe('1:1 acceptance gate', () => {
  it('passes a model that matches the spec and the viewer contract', () => {
    const report = checkModel(buildGlb(), spec);
    expect(report.ok).toBe(true);
    expect(report.checks.every((check) => check.status === 'pass')).toBe(true);
    expect(report.checks.map((check) => check.id)).toContain('node-nozzle');
  });

  it('fails a model that is not the measured size', () => {
    const report = checkModel(buildGlb({ height: 0.1 }), spec);
    expect(report.ok).toBe(false);
    const height = report.checks.find((check) => check.id === 'height-dimension');
    expect(height.status).toBe('fail');
    expect(height.detail).toContain('100 mm vs spec 120 mm');
  });

  it('fails when a control node is missing', () => {
    const report = checkModel(buildGlb({ names: ['Cap', 'Actuator'] }), spec);
    expect(report.ok).toBe(false);
    expect(report.checks.find((check) => check.id === 'node-nozzle').status).toBe('fail');
  });

  it('fails when the base is not at the origin', () => {
    const report = checkModel(buildGlb({ baseY: 0.02 }), spec);
    expect(report.ok).toBe(false);
    expect(report.checks.find((check) => check.id === 'base-at-origin').status).toBe('fail');
  });

  it('enforces the triangle and byte budgets', () => {
    const report = checkModel(buildGlb(), { ...spec, budget: { triangles: 0, bytes: 100 } });
    expect(report.ok).toBe(false);
    expect(report.checks.find((check) => check.id === 'triangle-budget').status).toBe('fail');
    expect(report.checks.find((check) => check.id === 'byte-budget').status).toBe('fail');
  });

  it('rejects a spec that is not in metres', () => {
    expect(() => checkModel(buildGlb(), { ...spec, units: 'cm' })).toThrow(/metres/);
  });

  it('does not claim to prove photorealism', () => {
    expect(checkModel(buildGlb(), spec).limitation).toMatch(/photoreal/i);
  });
});
