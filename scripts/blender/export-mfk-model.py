"""Export one MFK edition from its native .blend to a viewer GLB.

Run by `npm run models:import` through Blender 5.2+:

    blender -b <edition>.blend --python scripts/blender/export-mfk-model.py -- <out.glb>

What it does:
  * removes the reference-derived label artwork and the studio floor, because
    the plaque crop is official packaging artwork with uncleared rights and the
    viewer builds its own sweep;
  * bakes Principled inputs driven by procedural nodes. glTF has no procedural
    textures, so an unlinked factor would silently fall back to 1.0 and render
    the metal cap matte (the .blend drives roughness through a noise/map-range
    pair);
  * exports metres / Y-up with KHR_materials_transmission, KHR_materials_ior and
    KHR_materials_anisotropy intact, which is what makes the glass read as glass.
"""
import bpy, json, re, sys

STUDIO_OBJECTS = {"studio floor", "studio backdrop", "white studio"}
ARTWORK = "artwork"


def is_studio_junk(name):
    # Blender appends `.001` per scene copy, so compare the base name.
    lower = re.sub(r"\.\d+$", "", name).lower()
    return ARTWORK in lower or lower in STUDIO_OBJECTS


args = sys.argv[sys.argv.index("--") + 1:]
out = args[0]

removed = []
for obj in list(bpy.data.objects):
    if is_studio_junk(obj.name):
        removed.append(obj.name)
        bpy.data.objects.remove(obj, do_unlink=True)

for material in list(bpy.data.materials):
    if ARTWORK in material.name.lower() or "Reference-derived" in material.name:
        bpy.data.materials.remove(material)

baked = {}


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


for material in bpy.data.materials:
    if not material.node_tree:
        continue
    for node in material.node_tree.nodes:
        if node.type != "BSDF_PRINCIPLED":
            continue
        for name in ("Roughness", "Metallic"):
            socket = node.inputs[name]
            mean = upstream_mean(socket)
            if mean is None:
                continue
            for link in list(socket.links):
                material.node_tree.links.remove(link)
            socket.default_value = mean
            baked[f"{material.name}.{name}"] = round(mean, 5)

for image in list(bpy.data.images):
    if image.users == 0:
        bpy.data.images.remove(image)

bpy.ops.export_scene.gltf(
    filepath=out,
    export_format="GLB",
    export_apply=True,
    export_animations=False,
    export_yup=True,
    export_cameras=False,
    export_lights=False,
    export_image_format="NONE",
)

print("EXPORT_JSON_BEGIN")
print(json.dumps({
    "out": out,
    "removed": removed,
    "baked": baked,
    "objects": [object.name for object in bpy.data.objects],
    "images": [image.name for image in bpy.data.images],
}, indent=1))
print("EXPORT_JSON_END")
