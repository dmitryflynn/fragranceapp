import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { measure } from '../scripts/model-check.mjs';
import { catalog } from '../src/catalog';

const root = process.cwd();
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'assets/models/manifest.json'), 'utf8'));

/** Catalog id -> bundled model key, one GLB per MFK edition. */
const MFK_MODELS = {
  'br540-edp': 'mfk-br540-edp',
  'br540-extrait': 'mfk-br540-extrait',
  'grand-soir': 'mfk-grand-soir',
  'gentle-fluidity': 'mfk-gentle-fluidity-silver',
  'aqua-universalis': 'mfk-aqua-universalis-edt',
};

function glbJson(bytes) {
  const view = Buffer.from(bytes);
  const length = view.readUInt32LE(12);
  return JSON.parse(view.subarray(20, 20 + length).toString('utf8'));
}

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

  it('bundles every manifest key into the generated viewer', () => {
    const generated = fs.readFileSync(path.join(root, 'src/generated/viewer.ts'), 'utf8');
    expect(generated).toContain('window.MODEL_BASE64_MAP=');
    expect(generated).toContain('window.MODEL_KEY=');
    expect(generated).toContain('window.MODEL_URL=');
    for (const entry of manifest.models) expect(generated).toContain(entry.key);
  });
});

describe('MFK reconstruction assets', () => {
  it('keeps every edition on the viewer control contract', () => {
    for (const [id, key] of Object.entries(MFK_MODELS)) {
      const entry = manifest.models.find((model) => model.key === key);
      expect(entry, `${id} has no manifest entry`).toBeDefined();
      const bytes = new Uint8Array(fs.readFileSync(path.join(root, entry.file)));
      const measured = measure(bytes);
      expect(measured.likelyUnits).toBe('metres');
      expect(measured.baseOffsetMm).toBeCloseTo(0, 1);
      expect(measured.sizeMm.height).toBeCloseTo(94.62, 1);
      expect(measured.sizeMm.width).toBeCloseTo(58, 1);
      expect(measured.sizeMm.depth).toBeCloseTo(58, 1);
      // Blender keeps its spaced object names in the GLB; the viewer matches
      // prefixes case-insensitively, so assert on the normalized form.
      const normalized = measured.nodeNames.map((name) => name.toLowerCase().replace(/\s+/g, '_'));
      expect(normalized).toEqual(
        expect.arrayContaining(['cap_removable', 'actuator', 'nozzle_emitter_outlet']),
      );
      expect(measured.triangles).toBeLessThan(20000);
      // The label is reference-derived packaging artwork with uncleared rights,
      // so the import must not embed it or any texture.
      expect(measured.textures).toBe(0);
    }
  });

  it('keeps the .blend glass physically transmissive instead of alpha-blended plastic', () => {
    for (const key of Object.values(MFK_MODELS)) {
      const entry = manifest.models.find((model) => model.key === key);
      const json = glbJson(fs.readFileSync(path.join(root, entry.file)));
      expect(json.extensionsUsed, key).toEqual(
        expect.arrayContaining(['KHR_materials_transmission', 'KHR_materials_ior']),
      );
      const glass = json.materials.find((material) => material.extensions?.KHR_materials_transmission);
      expect(glass, `${key} has no transmissive glass`).toBeDefined();
      expect(glass.extensions.KHR_materials_ior.ior).toBeCloseTo(1.46, 2);
      expect(glass.pbrMetallicRoughness.roughnessFactor).toBeLessThan(0.1);
      const liquid = json.materials.find((material) => /liquid/i.test(material.name ?? ''));
      expect(liquid?.extensions?.KHR_materials_ior?.ior, `${key} liquid IOR`).toBeCloseTo(1.36, 2);
    }
  });

  it('ships the cap relief and metal finish but never the label artwork', () => {
    for (const key of Object.values(MFK_MODELS)) {
      const entry = manifest.models.find((model) => model.key === key);
      const json = glbJson(fs.readFileSync(path.join(root, entry.file)));
      const names = (json.nodes ?? []).map((node) => node.name ?? '');
      expect(names.some((name) => /artwork/i.test(name)), key).toBe(false);
      expect((json.images ?? []).length, key).toBe(0);
      // The procedural roughness in the .blend must be baked, otherwise glTF
      // falls back to 1.0 and the cap renders matte.
      const cap = json.materials.find((material) => /cap finish/i.test(material.name ?? ''));
      expect(cap, key).toBeDefined();
      expect(cap.pbrMetallicRoughness.roughnessFactor).toBeLessThan(0.3);
      expect(cap.pbrMetallicRoughness.metallicFactor ?? 1).toBeGreaterThan(0.5);
    }
  });

  it('gives every MFK entry its own edition and keeps other houses illustration-only', () => {
    for (const [id, key] of Object.entries(MFK_MODELS)) {
      expect(catalog.find((fragrance) => fragrance.id === id)?.model, id).toBe(key);
    }
    expect(catalog.find((fragrance) => fragrance.id === 'fabulous')?.model).toBe('fabulous');
    expect(
      catalog
        .filter((fragrance) => fragrance.brand !== 'Maison Francis Kurkdjian' && fragrance.id !== 'fabulous')
        .every((fragrance) => !fragrance.model),
    ).toBe(true);
  });

  it('labels the reconstructions as preview scale rather than measured replicas', () => {
    for (const fragrance of catalog.filter((entry) => MFK_MODELS[entry.id])) {
      expect(fragrance.packaging).toMatch(/reference-informed/i);
      expect(fragrance.packaging).toMatch(/preview scale/i);
      expect(fragrance.packaging).toMatch(/unmeasured/i);
    }
  });

  it('only references model keys present in the manifest', () => {
    const keys = new Set(manifest.models.map((entry) => entry.key));
    for (const fragrance of catalog) {
      if (fragrance.model) expect(keys.has(fragrance.model)).toBe(true);
    }
  });
});
