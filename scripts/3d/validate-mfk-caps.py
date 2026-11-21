"""Verify staged MFK cap assets and assemble their 36-scene native collection."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import sys

import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

parser = argparse.ArgumentParser()
parser.add_argument("--root", type=Path, required=True)
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
ROOT = args.root.resolve()
OUT = ROOT / "CAP_REFINED"
refs = json.loads((ROOT / "RESEARCH/analyzed.json").read_text())
build = json.loads((OUT / "cap-build.json").read_text())
assert len(refs) == len(build) == 36
assert {r["slug"] for r in refs} == {r["slug"] for r in build}
build = {r["slug"]: r for r in build}


def find(scene, prefix):
    return next(o for o in scene.objects
                if o.name.lower().replace("_", " ").startswith(prefix.lower()))


def bounds(obj):
    points = [obj.matrix_world @ Vector(v) for v in obj.bound_box]
    return [[min(p[i] for p in points) for i in range(3)],
            [max(p[i] for p in points) for i in range(3)]]


def mesh_hash(obj):
    digest = hashlib.sha256()
    for v in obj.data.vertices:
        digest.update(tuple(v.co).__repr__().encode())
    for face in obj.data.polygons:
        digest.update(tuple(face.vertices).__repr__().encode())
    return digest.hexdigest()


def world_bvh(obj, deps):
    evaluated = obj.evaluated_get(deps)
    mesh = evaluated.to_mesh()
    try:
        vertices = [evaluated.matrix_world @ vertex.co for vertex in mesh.vertices]
        faces = [tuple(face.vertices) for face in mesh.polygons]
        return BVHTree.FromPolygons(vertices, faces)
    finally:
        evaluated.to_mesh_clear()


records = []
for ref in refs:
    slug = ref["slug"]
    folder = OUT / slug
    for name in [slug + ".obj", slug + ".mtl", slug + ".blend", "label.png",
                 "cap_relief.png", "preview.png", "specification.json", "SPECIFICATION.md"]:
        assert (folder / name).is_file(), (slug, name)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.wm.obj_import(filepath=str(folder / (slug + ".obj")),
                          forward_axis="NEGATIVE_Y", up_axis="Z",
                          use_split_objects=True, use_split_groups=False)
    scene = bpy.context.scene
    meshes = [o for o in scene.objects if o.type == "MESH"]
    assert len(meshes) == 7, (slug, "Expected seven independent mesh objects")
    for prefix in ["Cap removable", "Actuator", "Nozzle emitter", "Fixed collar", "Front artwork"]:
        find(scene, prefix)
    assert all(len(o.data.vertices) and len(o.data.polygons) for o in meshes)
    assert all(math.isfinite(x) for o in meshes for v in o.data.vertices for x in v.co)
    assert not any("studio" in o.name.lower() for o in meshes)
    cap_import = find(scene, "Cap removable")
    assert len(cap_import.data.polygons) > 500, (slug, "Missing cap detail in OBJ")
    images = [im for im in bpy.data.images if im.source == "FILE"]
    assert images and all(Path(bpy.path.abspath(im.filepath)).is_file() for im in images)
    bb = [bounds(o) for o in meshes]
    envelope = [max(b[1][i] for b in bb) - min(b[0][i] for b in bb) for i in range(3)]
    assert 0.057 < envelope[0] < 0.060 and 0.057 < envelope[1] < 0.060
    assert 0.09 < envelope[2] < 0.14
    assert abs(min(b[0][2] for b in bb)) < 0.0001
    bpy.ops.wm.open_mainfile(filepath=str(folder / (slug + ".blend")))
    scene = bpy.context.scene
    scene.frame_set(1)
    assert len(bpy.data.scenes) == 1
    assert scene.camera.data.clip_start <= 0.0011
    cap = scene.objects["Cap removable"]
    act = scene.objects["Actuator"]
    nozzle = scene.objects["Nozzle emitter outlet"]
    assert cap.get("cap_refinement_version") == 2 and cap.get("monogram_geometry")
    assert nozzle.parent == act
    assert not scene.objects.get("Cap monogram follows cap"), "No floating top decal allowed"
    for name, digest in build[slug]["body_artwork_and_actuator_hashes_unchanged"].items():
        assert mesh_hash(scene.objects[name]) == digest, (slug, "Protected mesh changed", name)
    bm = bmesh.new()
    bm.from_mesh(cap.data)
    assert all(e.is_manifold for e in bm.edges), (slug, "Nonmanifold cap mesh")
    volume = bm.calc_volume(signed=True)
    assert volume > 0
    bm.free()
    images = [im for im in bpy.data.images if im.source == "FILE"]
    assert images and all(im.packed_file for im in images)
    for im in images:
        name = "cap_relief.png" if "cap_relief" in im.name else "label.png"
        assert hashlib.sha256(im.packed_file.data).hexdigest() == hashlib.sha256((folder / name).read_bytes()).hexdigest()
    cap_rest = cap.matrix_world.translation.z
    act_rest = act.matrix_world.translation.z
    outlet_rest = nozzle.matrix_world.translation.z
    for frame in [1, 10, 20, 40, 65, 72]:
        scene.frame_set(frame)
        deps = bpy.context.evaluated_depsgraph_get()
        cap_bvh = world_bvh(cap, deps)
        assert not cap_bvh.overlap(world_bvh(act, deps)), (slug, "Cap/button collision", frame)
        assert not cap_bvh.overlap(world_bvh(nozzle, deps)), (slug, "Cap/outlet collision", frame)
    scene.frame_set(40)
    assert abs(cap.matrix_world.translation.z - cap_rest - 0.06) < 1e-5
    scene.frame_set(65)
    assert abs(act.matrix_world.translation.z - act_rest + 0.0015) < 1e-5
    assert abs(nozzle.matrix_world.translation.z - outlet_rest + 0.0015) < 1e-5
    scene.frame_set(72)
    assert abs(act.matrix_world.translation.z - act_rest) < 1e-5
    scene.frame_set(1)
    deps = bpy.context.evaluated_depsgraph_get()
    assert not world_bvh(find(scene, "Bottle faceted"), deps).overlap(
        world_bvh(find(scene, "Perfume liquid"), deps))
    spec_path = folder / "specification.json"
    spec = json.loads(spec_path.read_text())
    assert all(d["value"] is None for d in spec["dimensions"].values())
    assert not any(spec["release_gates"].values())
    spec["appearance"]["cap_refinement"] = {
        "version": 2, "finish_family": build[slug]["finish_family"],
        "description": "Rounded shell, real recessed/raised traced monogram, refined collar profile; single cap object",
        "evidence": "Saved official exact-edition front/elevated images; appearance reconstruction",
        "mark_attachment_on_transparent_caps": "Inferred inner-roof decoration; cap-off reference unavailable",
        "mechanical_validation": "Virtual cap/button/outlet clearance only; actual retention unknown"}
    spec["appearance"]["cap_monogram"] = "Solid approximate trace of saved official cap image; integrated into removable cap mesh, not a detached bump plane"
    spec["preview_assumptions"]["cap_refinement"] = {
        "external_width_mm": 31.9, "base_height_mm": 17.98,
        "metal_edge_fillet_mm": 0.95, "clear_edge_fillet_mm": 0.65,
        "maximum_crown_parameter_mm": 0.12, "metal_panel_width_mm": 12.6,
        "panel_depth_below_nominal_top_mm": 0.24, "mark_extrusion_mm": 0.20,
        "clear_roof_mm": 3.0, "status": "artist-selected preview settings; unmeasured"}
    spec["assembly"]["cap"] = "One independent closed-mesh assembly including emblem and provisional interior sleeve/decoration; original cap animation preserved"
    spec["validation"]["cap_refinement"] = "Passed 7-part OBJ round trip, integrated relief, manifold cap, packed image hashes, protected meshes and virtual cap/button/outlet clearance at six frames"
    spec_path.write_text(json.dumps(spec, indent=2))
    records.append({"slug": slug, "status": "passed", "obj_meshes": 7,
                    "preview_envelope_m": envelope,
                    "monogram_integrated_into_cap": True, "cap_nonmanifold_edges": 0,
                    "virtual_cap_volume_m3": volume, "cap_actuator_nozzle_path_clear": True,
                    "protected_mesh_hashes_match": True, "textures_packed_and_resolved": True,
                    "cap_animation_and_actuator_parenting": True,
                    "near_clip_m": scene.camera.data.clip_start,
                    "physical_scale_verified": False, "actual_retention_verified": False})
    print("CAP VALIDATED", slug, flush=True)
(OUT / "cap-validation.json").write_text(json.dumps(records, indent=2))

bpy.ops.wm.read_factory_settings(use_empty=True)
initial = bpy.context.scene
loaded = []
for ref in refs:
    with bpy.data.libraries.load(str(OUT / ref["slug"] / (ref["slug"] + ".blend")), link=False) as (src, dst):
        dst.scenes = list(src.scenes)
    loaded.extend(dst.scenes)
target = next(s for s in loaded if s.name == "Baccarat Rouge 540 EDP")
bpy.context.window.scene = target
bpy.data.scenes.remove(initial)
assert len(bpy.data.scenes) == 36
for scene in loaded:
    scene.frame_set(1)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.shading.type = "MATERIAL"
            space.clip_start = 0.0001
            space.region_3d.view_location = (0, 0, 0.048)
            space.region_3d.view_distance = 0.24
            space.region_3d.view_rotation = target.camera.rotation_euler.to_quaternion()
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "MFK_Draft_Collection.blend"))
print("PASSED 36 refined cap models; saved 36-scene collection", flush=True)
