"""Consistent neutral geometry views of the rejected baseline and one rework."""
import argparse,sys
from pathlib import Path
import bpy
from mathutils import Vector

p=argparse.ArgumentParser();p.add_argument('--root',type=Path,required=True);a=p.parse_args(sys.argv[sys.argv.index('--')+1:]);root=a.root;out=root/'REFINEMENT/LE_MALE_LIKENESS'
for version,path in [('old',root/'MODELS/le_male_eau_de_toilette/le_male_eau_de_toilette.blend'),('new',out/'LE_MALE_TORSO_REWORK.blend')]:
    bpy.ops.wm.open_mainfile(filepath=str(path));s=bpy.context.scene;s.frame_set(1);body=bpy.data.objects['Bottle_Glass_Continuous_Wall_Heavy_Heel']
    for o in s.objects:
        if o.type=='MESH' and o!=body:o.hide_render=True
    s.render.engine='BLENDER_WORKBENCH';q=s.display.shading;q.light='MATCAP';q.studio_light='clay_studio.exr';q.color_type='SINGLE';q.single_color=(.5,.5,.5);q.show_cavity=True;q.cavity_type='BOTH';q.curvature_ridge_factor=1.2;q.curvature_valley_factor=1.0;q.show_shadows=True;q.show_object_outline=False;q.background_type='WORLD';s.world.color=(.12,.12,.12)
    s.view_settings.view_transform='Standard';s.view_settings.look='None';s.view_settings.exposure=0;s.render.resolution_x=700;s.render.resolution_y=950
    camera=s.camera;target=Vector((0,0,.060));camera.data.ortho_scale=.135
    for name,location in [('front',(0,-.5,.060)),('three_quarter',(.25,-.42,.068)),('side',(.5,0,.060)),('rear',(0,.5,.060)),('top',(0,0,.56)),('bottom',(0,0,-.44))]:
        camera.location=location;camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler();s.render.filepath=str(out/f'{version}_clay_{name}.png');bpy.ops.render.render(write_still=True)
    print('LE_MALE_CLAY_REVIEW_RENDERED',version,flush=True)
