"""Export every edition scene of MFK_Draft_Collection.blend to one GLB each.

The collection file is the same artist-authored set as the per-edition .blend
files, one scene per edition with its own camera, light rig and materials, so
the whole 36-edition library can be rebuilt from one source file.

Run through `npm run models:import`:

    blender -b MFK_Draft_Collection.blend --python scripts/blender/export-mfk-collection.py -- <outdir>

It applies the same cleanup as export-mfk-model.py: reference-derived label
artwork and studio props are removed, linked Roughness/Metallic inputs are baked
to constants, and textures are dropped.
"""
import bpy, json, os, re, sys

args = sys.argv[sys.argv.index("--") + 1:]
outdir = args[0]
os.makedirs(outdir, exist_ok=True)

STUDIO_OBJECTS = {"studio floor", "studio backdrop", "white studio"}
ARTWORK = "artwork"


def base_name(name):
    return re.sub(r"\.\d+$", "", name)


def is_studio_junk(name):
    lower = base_name(name).lower()
    return ARTWORK in lower or lower in STUDIO_OBJECTS


def upstream_mean(socket):
    """Mean of a Map Range feeding this socket, the usual procedural roughness."""
    if not socket.is_linked:
        return None
    node = socket.links[0].from_node
    if node.type == "MAP_RANGE":
        return (float(node.inputs["To Min"].default_value) + float(node.inputs["To Max"].default_value)) / 2
    if node.type == "VALUE":
        return float(node.outputs[0].default_value)
    return None


def slug(name):
    return re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")


report = []
for scene in list(bpy.data.scenes):
    bpy.context.window.scene = scene
    removed = []
    for obj in list(scene.objects):
        if is_studio_junk(obj.name):
            removed.append(obj.name)
            bpy.data.objects.remove(obj, do_unlink=True)

    baked = {}
    for material in bpy.data.materials:
        if not material.node_tree:
            continue
        for node in material.node_tree.nodes:
            if node.type != "BSDF_PRINCIPLED":
                continue
            for socket_name in ("Roughness", "Metallic"):
                socket = node.inputs[socket_name]
                mean = upstream_mean(socket)
                if mean is None:
                    continue
                for link in list(socket.links):
                    material.node_tree.links.remove(link)
                socket.default_value = mean
                baked[f"{material.name}.{socket_name}"] = round(mean, 5)

    camera = scene.camera
    cam = None
    if camera:
        cam = {
            "type": camera.data.type,
            "ortho_scale": round(camera.data.ortho_scale, 8) if camera.data.type == "ORTHO" else None,
            "lens": round(camera.data.lens, 5),
            "location": [round(v, 6) for v in camera.location],
            "rotation": [round(v, 6) for v in camera.rotation_euler],
        }
    lights = []
    for obj in scene.objects:
        if obj.type == "LIGHT":
            data = obj.data
            lights.append({
                "name": base_name(obj.name),
                "type": data.type,
                "shape": getattr(data, "shape", None),
                "size": round(getattr(data, "size", 0), 5),
                "energy": round(data.energy, 5),
                "location": [round(v, 6) for v in obj.location],
                "rotation": [round(v, 6) for v in obj.rotation_euler],
                "color": [round(v, 5) for v in data.color],
            })

    world_strength = None
    if scene.world and scene.world.node_tree:
        for node in scene.world.node_tree.nodes:
            if node.type == "BACKGROUND":
                world_strength = round(float(node.inputs["Strength"].default_value), 5)

    out = os.path.join(outdir, f"{slug(scene.name)}.glb")
    bpy.ops.export_scene.gltf(
        filepath=out,
        export_format="GLB",
        export_apply=True,
        export_animations=False,
        export_yup=True,
        export_cameras=False,
        export_lights=False,
        export_image_format="NONE",
        use_active_scene=True,
    )
    report.append({
        "scene": scene.name,
        "slug": slug(scene.name),
        "camera": cam,
        "lights": lights,
        "world_strength": world_strength,
        "baked": baked,
        "removed": removed,
        "bytes": os.path.getsize(out),
    })

print("COLLECTION_EXPORT_BEGIN")
print(json.dumps(report, indent=1))
print("COLLECTION_EXPORT_END")
