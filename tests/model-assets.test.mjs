import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { measure } from '../scripts/model-check.mjs';
import { catalog } from '../src/catalog';

const root = process.cwd();
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'assets/models/manifest.json'), 'utf8'));

describe('local model manifest', () => {
  it('has unique keys, valid files and a bundled default', () => {
    expect(manifest.schema).toBe(1);
    expect(Array.isArray(manifest.models)).toBe(true);
    const keys = manifest.models.map((entry) => entry.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain(manifest.default);
    for (const entry of manifest.models) {
      expect(entry.key).toMatch(/^[a-z0-9][a-z0-9-]*$/);
      const file = path.resolve(root, entry.file);
      expect(path.relative(root, file).startsWith('..')).toBe(false);
      expect(fs.statSync(file).size).toBeGreaterThan(0);
    }
  });

  it('keeps the illustrative test fixture on contract', () => {
    const bytes = new Uint8Array(fs.readFileSync(path.join(root, 'assets/models/mfk-test.glb')));
    const measured = measure(bytes);
    expect(measured.sizeMm.height).toBeCloseTo(94.55, 2);
    expect(measured.sizeMm.width).toBeCloseTo(58, 2);
    expect(measured.sizeMm.depth).toBeCloseTo(58.08, 2);
    expect(measured.baseOffsetMm).toBeCloseTo(0, 2);
    expect(measured.likelyUnits).toBe('metres');
    expect(measured.nodeNames).toEqual(expect.arrayContaining(['Cap removable', 'Actuator', 'Nozzle emitter outlet']));
    expect(measured.triangles).toBeLessThan(20000);
  });

  it('bundles every manifest key into the generated viewer', () => {
    const generated = fs.readFileSync(path.join(root, 'src/generated/viewer.ts'), 'utf8');
    expect(generated).toContain('window.MODEL_BASE64_MAP=');
    expect(generated).toContain('window.MODEL_KEY=');
    expect(generated).toContain('window.MODEL_URL=');
    for (const entry of manifest.models) expect(generated).toContain(entry.key);
  });
});

describe('catalog model selection', () => {
  it('gives every MFK entry the test model and keeps other houses illustration-only', () => {
    const mfk = catalog.filter((fragrance) => fragrance.brand === 'Maison Francis Kurkdjian');
    expect(mfk).toHaveLength(5);
    expect(mfk.every((fragrance) => fragrance.model === 'mfk-test')).toBe(true);
    expect(catalog.find((fragrance) => fragrance.id === 'fabulous')?.model).toBe('fabulous');
    expect(catalog.filter((fragrance) => fragrance.brand !== 'Maison Francis Kurkdjian' && fragrance.id !== 'fabulous').every((fragrance) => !fragrance.model)).toBe(true);
  });

  it('only references model keys present in the manifest', () => {
    const keys = new Set(manifest.models.map((entry) => entry.key));
    for (const fragrance of catalog) {
      if (fragrance.model) expect(keys.has(fragrance.model)).toBe(true);
    }
  });

  it('labels the MFK preview as illustrative rather than a package replica', () => {
    for (const fragrance of catalog.filter((entry) => entry.model === 'mfk-test')) {
      expect(fragrance.packaging).toMatch(/illustrative 3d test model/i);
      expect(fragrance.packaging).toMatch(/not depicted/i);
    }
  });
});
