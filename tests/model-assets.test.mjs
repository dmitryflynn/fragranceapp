import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { measure } from '../scripts/model-check.mjs';
import { parseGlb } from '../scripts/build-mfk-library.mjs';
import { MFK_EDITIONS } from '../scripts/mfk-editions.mjs';
import { catalog } from '../src/catalog';

const root = process.cwd();
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'assets/models/manifest.json'), 'utf8'));
const libraryFile = path.join(root, manifest.libraries[0].file);
const libraryBytes = new Uint8Array(fs.readFileSync(libraryFile));
const { json: library } = parseGlb(Buffer.from(libraryBytes));
const sceneNames = new Set(library.scenes.map((scene) => scene.name));

/** Catalog id -> bundled model key, one shared library scene per edition. */
const EDITION_KEY = new Map(MFK_EDITIONS.map((edition) => [edition.id, edition.key]));

function sceneMaterials(sceneName) {
  const scene = library.scenes.find((entry) => entry.name === sceneName);
  const names = new Set();
  const walk = (index) => {
    const node = library.nodes[index];
    for (const primitive of library.meshes[node.mesh]?.primitives ?? []) {
      const name = library.materials[primitive.material]?.name;
      if (name) names.add(name);
    }
    for (const child of node.children ?? []) walk(child);
  };
  for (const index of scene.nodes) walk(index);
  return [...names];
}

describe('local model manifest', () => {
  it('has unique keys, a bundled default and a scene-backed library', () => {
    expect(manifest.schema).toBe(2);
    expect(Array.isArray(manifest.models)).toBe(true);
    const keys = manifest.models.map((entry) => entry.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain(manifest.default);
    expect(manifest.libraries).toHaveLength(1);
    expect(fs.statSync(libraryFile).size).toBeGreaterThan(0);
    for (const entry of manifest.models) {
      expect(entry.key).toMatch(/^[a-z0-9][a-z0-9-]*$/);
      if (entry.scene) {
        expect(sceneNames.has(entry.scene), `${entry.key} scene`).toBe(true);
      } else {
        const file = path.resolve(root, entry.file);
        expect(path.relative(root, file).startsWith('..')).toBe(false);
        expect(fs.statSync(file).size).toBeGreaterThan(0);
      }
    }
  });

  it('bundles every manifest key into the generated viewer', () => {
    const generated = fs.readFileSync(path.join(root, 'src/generated/viewer.ts'), 'utf8');
    expect(generated).toContain('window.MODEL_BASE64_MAP=');
    expect(generated).toContain('window.MODEL_LIBRARY=');
    expect(generated).toContain('window.MODEL_SCENE_MAP=');
    // BottleViewer replaces this marker at runtime to select an edition, so the
    // two assignments have to stay adjacent and unparameterised in the bundle.
    expect(generated).toContain('window.MODEL_KEY=\\"\\";window.MODEL_URL=\\"\\";');
    for (const entry of manifest.models) expect(generated).toContain(entry.key);
  });
});

describe('MFK shared model library', () => {
  it('ships one scene per edition without duplicating geometry', () => {
    expect(library.scenes).toHaveLength(36);
    // 36 editions x 6 parts would be 216 mesh nodes. Deduplication has to keep
    // the stored geometry far below that, or the viewer bundle balloons.
    const meshNodes = library.nodes.filter((node) => node.mesh !== undefined).length;
    expect(meshNodes).toBe(216);
    expect(library.meshes.length).toBeLessThan(60);
    expect(library.accessors.length).toBeLessThan(60);
    expect(libraryBytes.length).toBeLessThan(1024 * 1024);
    expect(library.images ?? []).toHaveLength(0);
  });

  it('keeps every edition on the viewer control contract', () => {
    for (const edition of MFK_EDITIONS) {
      const measured = measure(libraryBytes, { scene: edition.key });
      expect(measured.likelyUnits, edition.key).toBe('metres');
      expect(measured.baseOffsetMm, edition.key).toBeCloseTo(0, 1);
      expect(measured.sizeMm.width, edition.key).toBeCloseTo(58, 1);
      expect(measured.sizeMm.depth, edition.key).toBeCloseTo(58, 1);
      expect(measured.sizeMm.height, edition.key).toBeGreaterThan(90);
      const normalized = measured.nodeNames.map((name) => name.toLowerCase().replace(/\s+/g, '_'));
      expect(normalized, edition.key).toEqual(
        expect.arrayContaining(['cap_removable', 'actuator', 'nozzle_emitter_outlet']),
      );
      expect(measured.triangles, edition.key).toBeLessThan(20000);
      expect(measured.textures, edition.key).toBe(0);
    }
  });

  it('keeps the .blend glass physically transmissive instead of alpha-blended plastic', () => {
    expect(library.extensionsUsed).toEqual(
      expect.arrayContaining(['KHR_materials_transmission', 'KHR_materials_ior']),
    );
    const glass = library.materials.filter((material) => material.extensions?.KHR_materials_transmission);
    expect(glass.length).toBeGreaterThan(0);
    for (const material of glass) {
      expect(material.extensions.KHR_materials_ior.ior).toBeGreaterThan(1.3);
      expect(material.pbrMetallicRoughness.roughnessFactor).toBeLessThan(0.1);
    }
    const liquid = library.materials.filter((material) => /liquid/i.test(material.name ?? ''));
    expect(liquid.length).toBeGreaterThan(0);
    for (const material of liquid) expect(material.extensions.KHR_materials_ior.ior).toBeCloseTo(1.36, 2);
  });

  it('ships the cap relief and metal finish but never the label artwork', () => {
    expect(library.nodes.some((node) => /artwork/i.test(node.name ?? ''))).toBe(false);
    expect(library.nodes.some((node) => /studio/i.test(node.name ?? ''))).toBe(false);
    const caps = library.materials.filter((material) => /cap finish/i.test(material.name ?? ''));
    expect(caps.length).toBeGreaterThan(0);
    for (const cap of caps) {
      expect(cap.pbrMetallicRoughness.roughnessFactor).toBeLessThan(0.3);
      expect(cap.pbrMetallicRoughness.metallicFactor ?? 1).toBeGreaterThan(0.5);
    }
    // Every edition must resolve to cap + actuator + nozzle geometry, not an
    // empty scene that silently inherited another edition's materials.
    for (const edition of MFK_EDITIONS) {
      const materials = sceneMaterials(edition.key);
      expect(materials.some((name) => /cap finish/i.test(name)), edition.key).toBe(true);
      expect(materials.some((name) => /liquid/i.test(name)), edition.key).toBe(true);
    }
  });
});

describe('MFK catalog entries', () => {
  it('gives every edition in the library a catalog entry with its model', () => {
    for (const edition of MFK_EDITIONS) {
      const fragrance = catalog.find((entry) => entry.id === edition.id);
      expect(fragrance, edition.id).toBeDefined();
      expect(fragrance.model, edition.id).toBe(EDITION_KEY.get(edition.id));
    }
    expect(catalog.find((entry) => entry.id === 'fabulous')?.model).toBe('fabulous');
    expect(
      catalog
        .filter((fragrance) => fragrance.brand !== 'Maison Francis Kurkdjian' && fragrance.id !== 'fabulous')
        .every((fragrance) => !fragrance.model),
    ).toBe(true);
  });

  it('presents editions without notes as model studies instead of inventing catalog data', () => {
    const studies = catalog.filter((entry) => entry.sourceStatus === 'study');
    expect(studies).toHaveLength(31);
    for (const study of studies) {
      expect(study.notes, study.id).toEqual([]);
      expect(study.family, study.id).toBe('');
      expect(study.seasons, study.id).toEqual([]);
      expect(study.occasions, study.id).toEqual([]);
      expect(study.perfumer, study.id).toBeUndefined();
      expect(study.pyramid, study.id).toBeUndefined();
      expect(study.summary).toMatch(/model study/i);
      expect(study.model?.startsWith('mfk-')).toBe(true);
      expect(study.sizes.length).toBeGreaterThan(0);
    }
    expect(catalog.filter((entry) => entry.sourceStatus !== 'study' && entry.notes.length === 0)).toEqual([]);
  });

  it('labels the reconstructions as preview scale rather than measured replicas', () => {
    for (const fragrance of catalog.filter((entry) => EDITION_KEY.has(entry.id))) {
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
