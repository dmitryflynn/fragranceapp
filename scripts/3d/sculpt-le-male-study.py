"""Single Le Male likeness correction, with independent front/back depth landmarks.

This is a review study, never propagated to the batch automatically. Modeling
depths are artist reconstruction; a clay view exposes the geometry for review.
"""
import argparse,json,math,sys
from pathlib import Path
import bpy
from mathutils import Quaternion,Vector
from math import pi

p=argparse.ArgumentParser();p.add_argument('--root',type=Path,required=True);p.add_argument('--skip-cycles-clay',action='store_true',help='Use the separate neutral inspection renderer instead');a=p.parse_args(sys.argv[sys.argv.index('--')+1:]);root=a.root;out=root/'REFINEMENT/LE_MALE_LIKENESS';out.mkdir(parents=True,exist_ok=True)
r=next(x for x in json.loads((root/'RESEARCH/analyzed.json').read_text()) if x['id']=='le_male_eau_de_toilette');H=.15;BH=r['artist_settings']['body_height_m'];profile=r['profile']
bpy.ops.wm.open_mainfile(filepath=str(root/'MODELS'/r['id']/f"{r['id']}.blend"));scene=bpy.context.scene;scene.frame_set(1)

def load_helper(filename, name):
    import importlib.util
    specification=importlib.util.spec_from_file_location(name,Path(__file__).with_name(filename))
    module=importlib.util.module_from_spec(specification);specification.loader.exec_module(module)
    return module

surface_module=load_helper('le-male-control-surface.py','le_male_control_surface')
fit_path=Path(__file__).resolve().parents[2]/'docs/3d/jpg/le-male-projection-fit.json'
fit=json.loads(fit_path.read_text());fitted=fit['best']
sculpt=surface_module.make_control_surface(profile,H,BH,fitted.get('body_width_factor',1))

body=bpy.data.objects['Bottle_Glass_Continuous_Wall_Heavy_Heel'];liquid=bpy.data.objects['Liquid_Meniscus_Headspace']
for obj in [body,liquid]:
    for i,v in enumerate(obj.data.vertices):
        inset=.0022 if obj==liquid else (.0018 if i>=181*128 else 0)
        v.co=sculpt(v.co.z,2*pi*(i%128)/128,inset)
    obj.data.update()
    for face in obj.data.polygons:
        if len(face.vertices)>4:face.use_smooth=False
    obj['likeness_revision']='Single-torso anatomy correction; unapproved study'
scene['model_revision']='Local sculptural control curves and observed ink contours; fidelity review pending'
scene['side_profile_evidence']='Historical and modern qualitative views; actual modern depth measurements unknown. Control coordinates are artist settings.'
# Correct the short neck hardware while preserving the cap/press trajectories.
def shift_animation_z(o,dz):
    if o.animation_data and o.animation_data.action:
        action=o.animation_data.action;curves=[]
        if hasattr(action,'fcurves'):curves=list(action.fcurves)
        else:
            for layer in action.layers:
                for strip in layer.strips:
                    bag=strip.channelbag(o.animation_data.action_slot)
                    if bag:curves.extend(bag.fcurves)
        for fc in curves:
            if fc.data_path=='location' and fc.array_index==2:
                for key in fc.keyframe_points:key.co.y+=dz;key.handle_left.y+=dz;key.handle_right.y+=dz
    o.location.z+=dz
exec(compile(Path(__file__).with_name('le-male-reference-hardware.py').read_text(),str(Path(__file__).with_name('le-male-reference-hardware.py')),'exec'),globals())
rebuild_reference_hardware(root,shift_animation_z,H)
scene.frame_set(1);bpy.context.view_layer.update()
# Artist-fitted frosted blue appearance. Use linear shader values rather than
# copying sRGB photo channel values into a physically linear input.
surface=body.data.materials[0].node_tree.nodes.get('Principled BSDF');surface.inputs['Base Color'].default_value=(.015,.105,.125,1);surface.inputs['Transmission Weight'].default_value=.10;surface.inputs['Roughness'].default_value=.46;surface.inputs['Coat Weight'].default_value=0
print_shader=body.data.materials[1].node_tree.nodes.get('Principled BSDF');print_shader.inputs['Base Color'].default_value=(.60,.76,.77,1);print_shader.inputs['Metallic'].default_value=0;print_shader.inputs['Roughness'].default_value=.42
# Fine frosted surface scattering is an appearance setting, not a measured
# glass finish. Keep it below the anatomical detail and out of the silhouette.
nodes=body.data.materials[0].node_tree.nodes;links=body.data.materials[0].node_tree.links
coord=nodes.new('ShaderNodeTexCoord');noise=nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=18000;noise.inputs['Detail'].default_value=2
bump=nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.10;bump.inputs['Distance'].default_value=.000004
links.new(coord.outputs['Object'],noise.inputs['Vector']);links.new(noise.outputs['Fac'],bump.inputs['Height']);links.new(bump.outputs['Normal'],surface.inputs['Normal'])
prefs=bpy.context.preferences.addons['cycles'].preferences;prefs.compute_device_type='OPTIX';prefs.refresh_devices()
for device in prefs.devices:device.use=device.type=='OPTIX'
if any(d.type=='OPTIX' for d in prefs.devices):scene.cycles.device='GPU'
scene.cycles.samples=64;scene.render.resolution_x=850;scene.render.resolution_y=1100;scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=-.70
for obj in scene.objects:
    if obj.type!='LIGHT':continue
    if obj.name=='STUDIO_Key':
        obj.location=(-.055,-.075,.25);obj.rotation_euler=(Vector((0,0,.075))-obj.location).to_track_quat('-Z','Y').to_euler();obj.data.energy=2;obj.data.size=.095;obj.data.size_y=.095
    elif obj.name=='STUDIO_Strip right':obj.data.energy=.10
    elif obj.name=='STUDIO_Back rim':obj.data.energy=.35
    elif obj.name=='STUDIO_Top':obj.data.energy=.20
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(1,1,1,1);scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.045
cam=scene.camera;cam.data.clip_start=.001;cam.data.ortho_scale=H*1.12;target=Vector((0,0,H*.48))
yaw=math.radians(fitted['yaw_deg']);pitch=math.radians(fitted['pitch_deg']);roll=math.radians(fitted.get('roll_deg',0))
cam.location=target+Vector((.5*math.sin(yaw),-.5*math.cos(yaw),.5*math.tan(pitch)));cam.rotation_euler=((target-cam.location).to_track_quat('-Z','Y')@Quaternion((0,0,1),roll)).to_euler()
scene['projection_fit_scope']='One uncalibrated front projection only; not full 3D fidelity or measured dimensions.'
load_helper('le-male-reference-artwork.py','le_male_reference_artwork').apply_reference_artwork(root,out,body,cam,r['id'])
for pose,frame in [('',1),('_clip_removed',55)]:
    scene.frame_set(frame);bpy.ops.object.select_all(action='DESELECT')
    for o in scene.objects:
        if o.type=='MESH' and o.get('product_id')==r['id']:o.select_set(True)
    bpy.ops.wm.obj_export(filepath=str(out/f'LE_MALE_TORSO_REWORK{pose}.obj'),export_selected_objects=True,export_materials=True,export_object_groups=False,path_mode='COPY',global_scale=100.0,forward_axis='NEGATIVE_Z',up_axis='Y')
scene.frame_set(1)
for material in body.data.materials:
    material.diffuse_color=material.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value
# Make the saved native file open on a comfortably framed product, even when
# Blender's installation defaults assume metre-sized furniture or scenes.
view_target=Vector((0,0,H*.49));view_rotation=(view_target-Vector((.25,-.42,.11))).to_track_quat('-Z','Y')
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active;space.clip_start=.0001;space.clip_end=10
            space.region_3d.view_location=view_target;space.region_3d.view_distance=.25;space.region_3d.view_rotation=view_rotation;space.region_3d.view_perspective='PERSP'
            space.shading.type='MATERIAL';space.overlay.show_floor=False;space.overlay.show_axis_x=False;space.overlay.show_axis_y=False
bpy.ops.wm.save_as_mainfile(filepath=str(out/'LE_MALE_TORSO_REWORK.blend'))
scene.render.filepath=str(out/'01_material_front.png');bpy.ops.render.render(write_still=True)
if a.skip_cycles_clay:
    print('LE_MALE_LIKENESS_STUDY_RENDERED',flush=True);sys.exit(0)
# Geometry inspection strips away glass, labels and metallic reflections.
original_materials=list(body.data.materials);clay=bpy.data.materials.new('Neutral clay geometry inspection');clay.diffuse_color=(.46,.48,.50,1);clay.use_nodes=True;shader=clay.node_tree.nodes.get('Principled BSDF');shader.inputs['Base Color'].default_value=(.46,.48,.50,1);shader.inputs['Roughness'].default_value=.60
body.data.materials.clear();body.data.materials.append(clay)
for f in body.data.polygons:f.material_index=0
for o in scene.objects:
    if o.type=='MESH' and o!=body and not o.name.startswith('STUDIO_'):o.hide_render=True
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.15
for o in scene.objects:
    if o.type=='LIGHT':o.data.energy*=.6
target=Vector((0,0,BH*.50));cam.data.ortho_scale=BH*1.12
for label,loc in [('front',(0,-.5,target.z)),('three_quarter',(.25,-.42,target.z+.018)),('side',(.5,0,target.z))]:
    cam.location=loc;cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();scene.render.filepath=str(out/f'02_clay_{label}.png');bpy.ops.render.render(write_still=True)
print('LE_MALE_LIKENESS_STUDY_RENDERED',flush=True)
