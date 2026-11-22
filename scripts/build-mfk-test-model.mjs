#!/usr/bin/env node
// Build a brand-neutral square-bottle test GLB for local 3D integration.
//
// This fixture exists to exercise the app's local-model manifest, viewer
// controls and material preservation. It is NOT an MFK replica: it has no
// brand artwork, no measured dimensions and no claimed packaging accuracy.
// Replace its manifest entry with a real, rights-cleared GLB when available.
//
// Usage: node scripts/build-mfk-test-model.mjs

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'assets/models/mfk-test.glb');

// GLTFExporter uses FileReader for the binary GLB handoff. Node has Blob but
// not FileReader; this small adapter is enough because the fixture has no
// image textures and therefore never reaches the canvas path.
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      void blob.arrayBuffer().then((result) => {
        this.result = result;
        this.onloadend?.();
      });
    }
  };
}

const scene = new THREE.Scene();
scene.name = 'Illustrative square-bottle test scene';

const glass = new THREE.MeshPhysicalMaterial({
  name: 'Test bottle glass',
  color: 0xc8d4d8,
  metalness: 0,
  roughness: 0.08,
  transmission: 0.85,
  thickness: 0.008,
  ior: 1.48,
  transparent: true,
  opacity: 0.55,
});
const liquid = new THREE.MeshPhysicalMaterial({
  name: 'Test amber liquid',
  color: 0x8b4a22,
  metalness: 0,
  roughness: 0.2,
  transmission: 0.2,
  thickness: 0.02,
  transparent: true,
  opacity: 0.86,
});
const gold = new THREE.MeshStandardMaterial({
  name: 'Test brushed gold',
  color: 0xc7a15a,
  metalness: 1,
  roughness: 0.28,
});
const darkGold = new THREE.MeshStandardMaterial({
  name: 'Test recessed gold',
  color: 0x8a642e,
  metalness: 1,
  roughness: 0.34,
});
const paper = new THREE.MeshStandardMaterial({
  name: 'Test label paper',
  color: 0xf4efe2,
  metalness: 0,
  roughness: 0.9,
});
const polymer = new THREE.MeshStandardMaterial({
  name: 'Test actuator polymer',
  color: 0x111113,
  metalness: 0,
  roughness: 0.42,
});

const add = (parent, mesh) => {
  parent.add(mesh);
  return mesh;
};

// 58.00 x 58.08 mm footprint; 59 mm body; 94.55 mm closed height. These are
// the documented preview envelope values, not measured MFK dimensions.
const body = add(scene, new THREE.Mesh(new RoundedBoxGeometry(0.058, 0.059, 0.05808, 5, 0.004), glass));
body.name = 'Bottle body';
body.position.y = 0.0295;

const shoulder = add(scene, new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.029, 0.01857, 48, 1, false), glass));
shoulder.name = 'Bottle shoulder';
shoulder.position.y = 0.067285;

const perfume = add(scene, new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.034, 0.05, 3, 0.003), liquid));
perfume.name = 'Perfume liquid';
perfume.position.y = 0.019;

const label = add(scene, new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.022, 0.0005), paper));
label.name = 'Label paper';
label.position.set(0, 0.032, 0.02879);

const band = add(scene, new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.0015, 0.0005), gold));
band.name = 'Label band';
band.position.set(0, 0.0405, 0.02879);

const collar = add(scene, new THREE.Mesh(new THREE.CylinderGeometry(0.01425, 0.01425, 0.011, 48), gold));
collar.name = 'Fixed collar';
collar.position.y = 0.07107;

const cap = new THREE.Group();
cap.name = 'Cap removable';
cap.position.y = 0.07657;
scene.add(cap);
const capShell = add(cap, new THREE.Mesh(new RoundedBoxGeometry(0.0319, 0.01798, 0.0319, 4, 0.0015), gold));
capShell.name = 'Cap shell';
capShell.position.y = 0.00899;
const capInset = add(cap, new THREE.Mesh(new RoundedBoxGeometry(0.025, 0.0008, 0.025, 3, 0.0004), darkGold));
capInset.name = 'Cap inset';
capInset.position.y = 0.01758;

const actuator = new THREE.Group();
actuator.name = 'Actuator';
actuator.position.y = 0.0805;
scene.add(actuator);
const stem = add(actuator, new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.007, 24), polymer));
stem.name = 'Actuator stem';

const nozzle = new THREE.Group();
nozzle.name = 'Nozzle emitter outlet';
nozzle.position.set(0, 0.001, 0.006);
actuator.add(nozzle);
const tip = add(nozzle, new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.004, 16), polymer));
tip.name = 'Nozzle tip';
tip.rotation.x = Math.PI / 2;
tip.position.z = 0.002;

const exporter = new GLTFExporter();
const bytes = await new Promise((resolve, reject) => {
  exporter.parse(scene, resolve, reject, {
    binary: true,
    onlyVisible: true,
    trs: false,
    copyright: 'Original procedural test geometry. Not an MFK replica.',
  });
});
if (!(bytes instanceof ArrayBuffer)) throw new Error('Expected a binary GLB');
await fs.mkdir(path.dirname(output), { recursive: true });
await fs.writeFile(output, Buffer.from(bytes));
console.log(`Wrote ${path.relative(root, output)} (${(bytes.byteLength / 1024).toFixed(1)} KiB)`);
