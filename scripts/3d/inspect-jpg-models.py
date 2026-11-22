"""Render alternate views without modifying the saved production studies."""
import argparse,json,sys
from pathlib import Path
import bpy
from mathutils import Vector

p=argparse.ArgumentParser();p.add_argument('--root',type=Path,required=True);p.add_argument('--only');a=p.parse_args(sys.argv[sys.argv.index('--')+1:]);root=a.root;out=root/'INSPECTION';out.mkdir(exist_ok=True)
c=json.loads((root/'RESEARCH/analyzed.json').read_text());samples=['le_beau_eau_de_toilette','scandal_eau_de_parfum','scandal_pour_homme_eau_de_toilette','gaultier_divine_eau_de_parfum','classique_eau_de_parfum']
for r in c:
    if r['id'] not in (a.only.split(',') if a.only else samples):continue
    slug=r['id'];H=r['artist_settings']['overall_height_m'];bpy.ops.wm.open_mainfile(filepath=str(root/'MODELS'/slug/f'{slug}.blend'));scene=bpy.context.scene
    prefs=bpy.context.preferences.addons['cycles'].preferences;prefs.compute_device_type='OPTIX';prefs.refresh_devices()
    for d in prefs.devices:d.use=d.type=='OPTIX'
    if any(d.type=='OPTIX' for d in prefs.devices):scene.cycles.device='GPU'
    scene.cycles.samples=40;scene.render.resolution_x=700;scene.render.resolution_y=800
    for label,frame,location,target,scale in [('rear',1,(H*.95,H*3.1,H),(0,0,H*.48),H*1.24),('uncapped',55,(H*1.3,-H*3.1,H*1.2),(H*.06,0,H*.62),H*1.65)]:
        scene.frame_set(frame);cam=scene.camera;cam.location=location;cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.ortho_scale=scale;scene.render.filepath=str(out/f'{slug}_{label}.png');bpy.ops.render.render(write_still=True)
    if slug=='le_beau_eau_de_toilette':
        scene.frame_set(104);cam=scene.camera;cam.location=(H*3,-H*2,H*1.2);target=Vector((0,-H*.25,H*.70));cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.ortho_scale=H*2.2
        for m in bpy.data.materials:
            if m.name.startswith('Warm white photography sweep'):m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.018,.021,.025,1)
        bpy.ops.object.light_add(type='AREA',location=(H*.3,-H*.55,H*1.5));o=bpy.context.object;o.data.energy=6;o.data.size=H*.60;o.rotation_euler=(target-o.location).to_track_quat('-Z','Y').to_euler()
        scene.render.filepath=str(out/f'{slug}_ARTISTIC_spray.png');bpy.ops.render.render(write_still=True)
    print('JPG_INSPECTION_COMPLETE',slug,flush=True)
