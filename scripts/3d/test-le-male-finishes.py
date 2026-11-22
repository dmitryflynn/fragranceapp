"""Actual-render finish trials under one fixed lighting/camera setup.

Nothing is saved back to the native model. These are fitted appearance trials,
not laboratory measurements or evidence about proprietary glass chemistry.
"""
import argparse,hashlib,json,sys
from pathlib import Path
import bpy

p=argparse.ArgumentParser();p.add_argument('--root',type=Path,required=True);p.add_argument('--top-light',action='store_true');args=p.parse_args(sys.argv[sys.argv.index('--')+1:]);out=args.root/'REFINEMENT/LE_MALE_LIKENESS';tests=out/('FINISH_TOP_LIGHT' if args.top_light else 'FINISH_TRIALS');tests.mkdir(exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(out/'LE_MALE_TORSO_REWORK.blend'));s=bpy.context.scene;s.frame_set(1)
body=bpy.data.objects['Bottle_Glass_Continuous_Wall_Heavy_Heel'];liquid=bpy.data.objects['Liquid_Meniscus_Headspace'];m=body.data.materials[0];nodes=m.node_tree.nodes;links=m.node_tree.links;shader=nodes.get('Principled BSDF');mask=nodes['Observed ink coverage']
mix=nodes.new('ShaderNodeMixRGB');mix.blend_type='MIX';links.new(mask.outputs['Color'],mix.inputs[0]);mix.inputs[2].default_value=(.64,.78,.79,1);links.new(mix.outputs[0],shader.inputs['Base Color'])
transmission=shader.inputs['Transmission Weight'].links[0].from_node;roughness=shader.inputs['Roughness'].links[0].from_node
glass_volume=next(n for n in nodes if n.type=='VOLUME_ABSORPTION');juice_volume=next(n for n in liquid.data.materials[0].node_tree.nodes if n.type=='VOLUME_ABSORPTION')
s.world.node_tree.nodes['Background'].inputs['Color'].default_value=(1,1,1,1);s.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.35
bpy.data.objects['STUDIO_Back rim'].data.energy=2
from mathutils import Vector
key=bpy.data.objects['STUDIO_Key'];key.location=(-.11,-.15,.23);key.rotation_euler=(Vector((0,0,.08))-key.location).to_track_quat('-Z','Y').to_euler();key.data.energy=1.5;key.data.size=.14;key.data.size_y=.14
for obj in s.objects:
    if obj.type=='MESH' and obj.name.startswith('STUDIO_'):obj.visible_camera=False
s.render.film_transparent=True;s.render.image_settings.color_mode='RGBA';s.render.resolution_x=612;s.render.resolution_y=792;s.cycles.samples=40
prefs=bpy.context.preferences.addons['cycles'].preferences;prefs.compute_device_type='OPTIX';prefs.refresh_devices()
for d in prefs.devices:d.use=d.type=='OPTIX'
if any(d.type=='OPTIX' for d in prefs.devices):s.cycles.device='GPU'
cases=[
    {'name':'A_coated_baseline','base':[.028,.17,.20],'transmission':.65,'roughness':.38,'glass_density':12,'glass_tint':[.10,.54,.66],'liquid_density':160,'liquid_tint':[.10,.54,.66]},
    {'name':'B_frosted_bulk_glass','base':[.88,.95,.96],'transmission':1,'roughness':.48,'glass_density':250,'glass_tint':[.22,.68,.73],'liquid_density':10,'liquid_tint':[1,.96,.83]},
    {'name':'C_tinted_frosted_surface','base':[.24,.55,.60],'transmission':.85,'roughness':.50,'glass_density':80,'glass_tint':[.22,.68,.73],'liquid_density':15,'liquid_tint':[1,.96,.83]},
    {'name':'D_deeper_bulk_glass','base':[.88,.95,.96],'transmission':1,'roughness':.38,'glass_density':400,'glass_tint':[.22,.68,.73],'liquid_density':10,'liquid_tint':[1,.96,.83]},
]
if args.top_light:
    from mathutils import Vector
    key=bpy.data.objects['STUDIO_Key'];key.location=(-.055,-.075,.25);key.rotation_euler=(Vector((0,0,.075))-key.location).to_track_quat('-Z','Y').to_euler();key.data.size=.095;key.data.size_y=.095;key.data.energy=2
    s.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.045;bpy.data.objects['STUDIO_Back rim'].data.energy=.35
    mix.inputs[2].default_value=(.47,.67,.69,1)
    cases=[
        {'name':'E_matte_tinted_glass','base':[.028,.17,.20],'transmission':.65,'roughness':.60,'glass_density':12,'glass_tint':[.10,.54,.66],'liquid_density':160,'liquid_tint':[.10,.54,.66]},
        {'name':'F_lighter_matte_glass','base':[.045,.20,.24],'transmission':.85,'roughness':.58,'glass_density':80,'glass_tint':[.22,.68,.73],'liquid_density':80,'liquid_tint':[.10,.54,.66]},
    ]
for case in cases:
    mix.inputs[1].default_value=(*case['base'],1);transmission.inputs[1].default_value=case['transmission'];roughness.inputs['To Min'].default_value=case['roughness']
    glass_volume.inputs['Color'].default_value=(*case['glass_tint'],1);glass_volume.inputs['Density'].default_value=case['glass_density'];juice_volume.inputs['Color'].default_value=(*case['liquid_tint'],1);juice_volume.inputs['Density'].default_value=case['liquid_density']
    s.render.filepath=str(tests/(case['name']+'.png'));bpy.ops.render.render(write_still=True);print('FINISH_TRIAL',case['name'],flush=True)
(tests/'settings.json').write_text(json.dumps({'status':'Artist optical fitting trials, NOT measurements','input_native_sha256':hashlib.sha256((out/'LE_MALE_TORSO_REWORK.blend').read_bytes()).hexdigest(),'fixed_lighting':{'world_white_strength':s.world.node_tree.nodes['Background'].inputs['Strength'].default_value,'lights':{o.name:{'energy_w':o.data.energy,'position_m':list(o.location),'size_m':o.data.size,'size_y_m':o.data.size_y} for o in s.objects if o.type=='LIGHT'}},'paint_linear_rgb':list(mix.inputs[2].default_value)[:3],'cases':cases},indent=2))
