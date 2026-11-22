"""Render the saved study with transparent camera background for fair comparison.

Reflection cards, materials and lighting remain unchanged. This is an actual
Blender render, not projected product photography or a generated replacement.
"""
import argparse
import sys
from pathlib import Path

import bpy

parser = argparse.ArgumentParser()
parser.add_argument('--root', type=Path, required=True)
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
out = args.root / 'REFINEMENT/LE_MALE_LIKENESS'
bpy.ops.wm.open_mainfile(filepath=str(out / 'LE_MALE_TORSO_REWORK.blend'))
scene = bpy.context.scene
scene.frame_set(1)
for obj in scene.objects:
    if obj.type == 'MESH' and obj.name.startswith('STUDIO_'):
        obj.visible_camera = False
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.filepath = str(out / '03_material_reference_cutout.png')
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'OPTIX'
prefs.refresh_devices()
for device in prefs.devices:
    device.use = device.type == 'OPTIX'
if any(d.type == 'OPTIX' for d in prefs.devices):
    scene.cycles.device = 'GPU'
bpy.ops.render.render(write_still=True)
print('LE_MALE_REFERENCE_CUTOUT_RENDERED', flush=True)
