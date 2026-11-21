"""Blender 5.2 cap appearance pass. All dimensions/shader settings are artistic.

Run: blender --background --python refine-mfk-caps.py -- --root PATH [--families]
Inputs: REBUILT/<slug>/<slug>.blend and RESEARCH/analyzed.json under PATH.
Outputs: CAP_REFINED; no active model is overwritten by this script.

The top mark is an approximate polygon trace of the saved official elevated
reference, not a supplier vector or a measured casting. No retention claim.
"""

import argparse
import hashlib
import json
import math
from pathlib import Path
import shutil
import sys

import bpy
import bmesh
from mathutils import Vector
from mathutils.geometry import tessellate_polygon


parser = argparse.ArgumentParser()
parser.add_argument("--root", type=Path, required=True)
parser.add_argument("--families", action="store_true")
parser.add_argument("--only")
parser.add_argument("--resume", action="store_true")
parser.add_argument("--inspection-gpu", action="store_true")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
ROOT = args.root.resolve()
OUT = ROOT / "CAP_REFINED"
OUT.mkdir(exist_ok=True)
refs = json.loads((ROOT / "RESEARCH/analyzed.json").read_text())
inspection_gpu = False
if args.inspection_gpu:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.refresh_devices()
    inspection_gpu = any(d.type == 'OPTIX' for d in prefs.devices)
    for device in prefs.devices:
        device.use = device.type == 'OPTIX'
    print('INSPECTION GPU AVAILABLE', inspection_gpu, flush=True)

# Approximate traced silhouettes in the 512px rectified official cap image.
MARK = [
    [(177, 187), (198, 187), (234, 230), (234, 187), (248, 187),
     (248, 327), (234, 327), (234, 269), (200, 327), (177, 327), (220, 248)],
    [(260, 187), (274, 187), (274, 229), (311, 187), (334, 187),
     (291, 243), (335, 327), (312, 327), (274, 270), (274, 327), (260, 327)],
    [(210, 187), (233, 187), (233, 202), (222, 202), (222, 229), (211, 218)],
    [(274, 187), (296, 187), (296, 202), (283, 202), (283, 220), (274, 230)],
]


def select_only(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def bevel(obj, radius, segments=6):
    select_only(obj)
    mod = obj.modifiers.new("Controlled highlight fillet", "BEVEL")
    mod.width = radius
    mod.segments = segments
    mod.limit_method = "ANGLE"
    bpy.ops.object.modifier_apply(modifier=mod.name)


def normals(obj):
    select_only(obj)
    for face in obj.data.polygons:
        face.use_smooth = True
    mod = obj.modifiers.new("Manufactured surface normals", "WEIGHTED_NORMAL")
    mod.keep_sharp = True
    mod.weight = 30
    bpy.ops.object.modifier_apply(modifier=mod.name)


def cube(name, dimensions, location, radius, subdivide=False):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if subdivide:
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.subdivide(number_cuts=7)
        bpy.ops.object.mode_set(mode="OBJECT")
    bevel(obj, radius, 8)
    return obj


def boolean(obj, tool, operation):
    select_only(obj)
    mod = obj.modifiers.new("Physical cap detail", "BOOLEAN")
    mod.operation = operation
    mod.solver = "EXACT"
    mod.object = tool
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(tool, do_unlink=True)


def cylinder(name, radius, depth, z):
    bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=radius,
                                      depth=depth, location=(0, 0, z))
    obj = bpy.context.object
    obj.name = name
    bevel(obj, 0.00012, 4)
    return obj


def simple_material(name, color, metal=0, roughness=0.2):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = (*color, 1)
    p = mat.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = roughness
    return mat


def family(slug):
    if "cologne_forte" in slug:
        return "transparent"
    if slug == "masculin_pluriel_edt":
        return "dark_metal"
    if slug == "gentle_fluidity_silver_edp":
        return "polished_silver"
    if any(t in slug for t in ["amyris_homme", "petit_matin", "absolue_pour_le_matin",
                               "cologne_pour_le_matin", "aqua_universalis_edt", "l_homme"]):
        return "satin_silver"
    return "champagne_gold"


def cap_material(style, slug):
    if style == "transparent":
        tint = (1, 1, 1)
        if "media" in slug:
            tint = (0.82, 1, 0.92)
        elif "celestia" in slug:
            tint = (0.85, 0.93, 1)
        elif "vitae" in slug:
            tint = (1, 0.94, 0.70)
        mat = simple_material("Clear molded cap / reference tint", tint, 0, 0.035)
        p = mat.node_tree.nodes.get("Principled BSDF")
        p.inputs["Transmission Weight"].default_value = 1
        p.inputs["IOR"].default_value = 1.49
        return mat
    color, lo, hi = {
        "champagne_gold": ((0.83, 0.67, 0.35), 0.12, 0.165),
        "polished_silver": ((0.76, 0.79, 0.82), 0.115, 0.17),
        "satin_silver": ((0.61, 0.65, 0.70), 0.205, 0.275),
        "dark_metal": ((0.12, 0.135, 0.15), 0.15, 0.205),
    }[style]
    mat = simple_material("Cap finish / " + style, color, 1, (lo + hi) / 2)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    p = nodes.get("Principled BSDF")
    p.inputs["Anisotropic"].default_value = 0.16
    coord = nodes.new("ShaderNodeTexCoord")
    grain = nodes.new("ShaderNodeTexNoise")
    grain.inputs["Scale"].default_value = 42000
    grain.inputs["Detail"].default_value = 2
    links.new(coord.outputs["Object"], grain.inputs["Vector"])
    remap = nodes.new("ShaderNodeMapRange")
    remap.inputs["To Min"].default_value = lo
    remap.inputs["To Max"].default_value = hi
    links.new(grain.outputs["Fac"], remap.inputs["Value"])
    links.new(remap.outputs["Result"], p.inputs["Roughness"])
    micro = nodes.new("ShaderNodeBump")
    micro.inputs["Distance"].default_value = 0.00000025
    micro.inputs["Strength"].default_value = 0.12
    links.new(grain.outputs["Fac"], micro.inputs["Height"])
    links.new(micro.outputs["Normal"], p.inputs["Normal"])
    return mat


def glyph(poly, extent, z, height, mat):
    # Image Y is inverted to preserve the reference mark's orientation in UV space.
    points = [((x - 256) * extent / 200, (256 - y) * extent / 200) for x, y in poly]
    signed_area = sum(points[i][0] * points[(i + 1) % len(points)][1]
                      - points[(i + 1) % len(points)][0] * points[i][1]
                      for i in range(len(points)))
    if signed_area < 0:
        points.reverse()
    count = len(points)
    verts = [(x, y, z) for x, y in points] + [(x, y, z + height) for x, y in points]
    top = [Vector(v) for v in verts[count:]]
    index = {tuple(v): i + count for i, v in enumerate(top)}
    tris = [[v + count if isinstance(v, int) else index[tuple(v)] for v in tri]
            for tri in tessellate_polygon([top])]
    faces = [tuple(reversed([v - count for v in tri])) for tri in tris] + tris
    faces += [(i, (i + 1) % count, (i + 1) % count + count, i + count)
              for i in range(count)]
    mesh = bpy.data.meshes.new("Traced cap emblem solid")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new("MFK traced relief", mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    bevel(obj, min(height / 5, 0.000025), 3)
    return obj


def mesh_hash(obj):
    digest = hashlib.sha256()
    for v in obj.data.vertices:
        digest.update(tuple(v.co).__repr__().encode())
    for f in obj.data.polygons:
        digest.update(tuple(f.vertices).__repr__().encode())
    return digest.hexdigest()


def join_into(target, parts):
    select_only(target)
    for part in parts:
        part.select_set(True)
    bpy.ops.object.join()


def refine_cap(scene, slug):
    cap = next(o for o in scene.objects if o.name == "Cap removable")
    base = cap.matrix_world.translation.z
    width, height = 0.0319, 0.01798
    top = base + height
    style = family(slug)
    mat = cap_material(style, slug)
    old_top = scene.objects.get("Cap monogram follows cap")
    if old_top:
        bpy.data.objects.remove(old_top, do_unlink=True)
    blank = cube("Refined cap shell", (width, width, height),
                 (0, 0, base + height / 2),
                 0.00065 if style == "transparent" else 0.00095,
                 subdivide=style != "transparent")
    blank.data.materials.append(mat)
    if style != "transparent":
        # Very shallow crown, not a domed redesign. Artistic 0.12mm preview.
        for v in blank.data.vertices:
            if v.co.z > height / 2 - 0.00002:
                v.co.z += 0.00012 * max(0, 1 - (2 * v.co.x / width) ** 2) ** 2 \
                    * max(0, 1 - (2 * v.co.y / width) ** 2) ** 2
        blank.data.update()
        cavity = cube("Provisional cap cavity", (0.0286, 0.0286, height - 0.0004),
                      (0, 0, base + (height - 0.0014) / 2 - 0.0005), 0.0005)
        boolean(blank, cavity, "DIFFERENCE")
        floor_z = top - 0.00024
        pocket = cube("Recessed monogram pocket", (0.0126, 0.0126, 0.002),
                      (0, 0, floor_z + 0.001), 0.00024)
        boolean(blank, pocket, "DIFFERENCE")
        for poly in MARK:
            boolean(blank, glyph(poly, 0.0120, floor_z - 0.00002, 0.00020, mat), "UNION")
    else:
        cavity = cylinder("Circular optical-cap bore", 0.0105, height,
                          base + height / 2 - 0.0030)
        boolean(blank, cavity, "DIFFERENCE")
    normals(blank)
    # Preserve the original animated object, origin and animation data.
    mesh = blank.data.copy()
    mesh.transform(cap.matrix_world.inverted() @ blank.matrix_world)
    cap.data = mesh
    bpy.data.objects.remove(blank, do_unlink=True)
    cap["cap_refinement_version"] = 2
    cap["finish_family"] = style
    cap["monogram_geometry"] = True
    cap["retention_validated"] = False
    parts = []
    if style == "transparent":
        # Observed central white mark; exact attachment is unverified by cap-off capture.
        ink = simple_material("Clear cap internal white monogram / provisional attachment",
                              (0.85, 0.87, 0.85), 0, 0.27)
        for poly in MARK:
            parts.append(glyph(poly, 0.008, top - 0.00302, 0.000035, ink))
        for extra in parts[1:]:
            boolean(parts[0], extra, "UNION")
        parts = parts[:1]
    else:
        liner_mat = simple_material("Provisional cap interior sleeve", (0.018, 0.019, 0.02), 0, 0.38)
        liner = cylinder("Cap interior sleeve", 0.0135, 0.012, base + 0.008)
        liner.data.materials.append(liner_mat)
        bore = cylinder("Sleeve bore", 0.010, 0.015, base + 0.007)
        boolean(liner, bore, "DIFFERENCE")
        normals(liner)
        parts.append(liner)
    join_into(cap, parts)
    # Collar end seam/lip is visible in the official front images. Same envelope.
    collar = next(o for o in scene.objects if o.name == "Fixed collar")
    cbase = base - 0.01102
    profiles = [(0.01403, cbase), (0.01421, cbase + 0.00014),
                (0.01421, cbase + 0.00044), (0.01404, cbase + 0.00058),
                (0.01404, base - 0.00045), (0.01420, base - 0.00029),
                (0.01420, base)]
    verts = [(r * math.cos(j * 2 * math.pi / 128), r * math.sin(j * 2 * math.pi / 128), z)
             for r, z in profiles for j in range(128)]
    faces = [tuple(reversed(range(128)))]
    for level in range(len(profiles) - 1):
        for j in range(128):
            a = level * 128 + j
            b = level * 128 + (j + 1) % 128
            faces.append((a, b, b + 128, a + 128))
    faces.append(tuple(range((len(profiles) - 1) * 128, len(profiles) * 128)))
    me = bpy.data.meshes.new("Collar seam profile")
    me.from_pydata(verts, [], faces)
    me.transform(collar.matrix_world.inverted())
    collar.data = me
    collar_mat = cap_material("polished_silver" if style in ["transparent", "satin_silver", "polished_silver", "dark_metal"]
                              and "aqua_vitae" not in slug else "champagne_gold", slug)
    collar.data.materials.append(collar_mat)
    normals(collar)
    return cap, style


def validate_cap(cap):
    bm = bmesh.new()
    bm.from_mesh(cap.data)
    bad = sum(not e.is_manifold for e in bm.edges)
    bm.free()
    assert bad == 0, (cap.name, "nonmanifold cap edges", bad)
    assert all(math.isfinite(x) for v in cap.data.vertices for x in v.co)
    return len(cap.data.vertices), len(cap.data.polygons)


report_path = OUT / ("family-build.json" if args.families else "cap-build.json")
results = json.loads(report_path.read_text()) if args.resume and report_path.exists() else []
completed = {row["slug"] for row in results}
examples = {"baccarat_rouge_540_edp", "gentle_fluidity_silver_edp", "absolue_pour_le_matin_edp",
            "masculin_pluriel_edt", "aqua_media_cologne_forte_edp"}
for ref in refs:
    slug = ref["slug"]
    if args.only and slug != args.only:
        continue
    if args.families and slug not in examples:
        continue
    if slug in completed:
        continue
    source = ROOT / "REBUILT" / slug
    dest = OUT / slug
    dest.mkdir(exist_ok=True)
    for name in ["label.png", "cap_relief.png", "specification.json", "SPECIFICATION.md"]:
        shutil.copyfile(source / name, dest / name)
    bpy.ops.wm.open_mainfile(filepath=str(source / (slug + ".blend")))
    scene = bpy.context.scene
    scene.frame_set(1)
    scene.camera.data.clip_start = 0.001
    scene.camera.data.clip_end = 10
    protected = {o.name: mesh_hash(o) for o in scene.objects if o.type == "MESH"
                 and o.name not in ["Cap removable", "Cap monogram follows cap", "Fixed collar"]}
    cap, style = refine_cap(scene, slug)
    vertices, faces = validate_cap(cap)
    assert all(mesh_hash(scene.objects[name]) == fingerprint for name, fingerprint in protected.items()), slug
    bpy.ops.object.select_all(action="DESELECT")
    meshes = [o for o in scene.objects if o.type == "MESH" and o.name != "Studio floor"]
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = cap
    bpy.ops.wm.obj_export(filepath=str(dest / (slug + ".obj")), export_selected_objects=True,
                          export_materials=True, export_object_groups=False,
                          path_mode="COPY", forward_axis="NEGATIVE_Y", up_axis="Z")
    select_only(cap)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(dest / (slug + ".blend")))
    # Standard bottle view under the original lighting, for a fair visual comparison.
    scene.render.resolution_percentage = 75
    scene.cycles.samples = 24  # Inspection PNG only; saved native scene retains 48.
    if inspection_gpu:
        scene.cycles.device = 'GPU'
    scene.render.filepath = str(dest / "preview.png")
    bpy.ops.render.render(write_still=True)
    if slug in examples:
        # A separate cap study; native files and full-bottle previews retain all geometry.
        for obj in scene.objects:
            if obj.type == "MESH" and obj.name.startswith(("Bottle ", "Perfume liquid", "Front artwork")):
                obj.hide_render = True
        center = Vector((0, 0, cap.matrix_world.translation.z + 0.009))
        camera = scene.camera
        camera.location = center + Vector((0.055, -0.085, 0.065))
        camera.rotation_euler = (center - camera.location).to_track_quat("-Z", "Y").to_euler()
        camera.data.ortho_scale = 0.055
        scene.render.resolution_x = 800
        scene.render.resolution_y = 800
        scene.render.resolution_percentage = 100
        scene.cycles.samples = 64
        scene.render.filepath = str(dest / "cap-closeup.png")
        bpy.ops.render.render(write_still=True)
    record = {"slug": slug, "finish_family": style, "cap_vertices": vertices,
              "cap_faces": faces, "cap_nonmanifold_edges": 0,
              "inspection_samples": 24,
              "inspection_device": "OPTIX GPU" if inspection_gpu else "CPU",
              "body_artwork_and_actuator_hashes_unchanged": protected,
              "monogram": "solid traced relief integrated in cap mesh",
              "physical_dimensions_measured": False,
              "internal_retention_validated": False}
    results.append(record)
    report_path.write_text(json.dumps(results, indent=2))
    print("CAP REFINED", slug, style, vertices, "vertices", flush=True)
print("CAP PASS COMPLETE", len(results), flush=True)
