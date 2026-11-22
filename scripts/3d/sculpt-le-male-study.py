"""Single Le Male likeness correction, with independent front/back depth landmarks.

This is a review study, never propagated to the batch automatically. Modeling
depths are artist reconstruction; a clay view exposes the geometry for review.
"""
import argparse,bisect,json,math,sys
from pathlib import Path
import bpy
from mathutils import Vector
from math import pi,sin,cos,exp,sqrt

p=argparse.ArgumentParser();p.add_argument('--root',type=Path,required=True);a=p.parse_args(sys.argv[sys.argv.index('--')+1:]);root=a.root;out=root/'REFINEMENT/LE_MALE_LIKENESS';out.mkdir(parents=True,exist_ok=True)
r=next(x for x in json.loads((root/'RESEARCH/analyzed.json').read_text()) if x['id']=='le_male_eau_de_toilette');H=.15;BH=r['artist_settings']['body_height_m'];profile=r['profile']
bpy.ops.wm.open_mainfile(filepath=str(root/'MODELS'/r['id']/f"{r['id']}.blend"));scene=bpy.context.scene;scene.frame_set(1)

def interp(points,t):
    i=max(1,min(len(points)-1,bisect.bisect_left([x for x,y in points],t)));t0,y0=points[i-1];t1,y1=points[i];s=max(0,min(1,(t-t0)/(t1-t0)))
    if len(points)>50:return y0+(y1-y0)*s
    xprev,yprev=points[max(0,i-2)];xnext,ynext=points[min(len(points)-1,i+1)];m0=(y1-yprev)/(t1-xprev);m1=(ynext-y0)/(xnext-t0);dt=t1-t0
    return (2*s**3-3*s*s+1)*y0+(s**3-2*s*s+s)*dt*m0+(-2*s**3+3*s*s)*y1+(s**3-s*s)*dt*m1
def g(x,c,s):return exp(-((x-c)/s)**2)

# Depth no longer follows the width of the hourglass. The abdomen remains an
# anatomical front plane; the chest, lower back and pelvis have their own depth.
FRONT=[(0,.097),(.06,.103),(.18,.108),(.30,.110),(.42,.099),(.53,.111),(.68,.119),(.80,.120),(.88,.112),(.95,.074),(1,.048)]
BACK=[(0,.093),(.10,.106),(.22,.112),(.37,.096),(.50,.092),(.66,.108),(.82,.112),(.90,.095),(.97,.060),(1,.048)]

def sculpt_raw(z,theta,inset=0):
    u=z/BH;w=max(.002,interp(profile,z)-inset);power=2.85
    x=w*math.copysign(abs(sin(theta))**(2/power),sin(theta));xn=x/w
    front=max(0,cos(theta));rear=max(0,-cos(theta));ds=H*interp(FRONT if cos(theta)>=0 else BACK,u)-inset
    y=-math.copysign(ds*abs(cos(theta))**(2/power),cos(theta))
    if front:
        # Broad, flattened pectoral lobes with a low curved lower border, not two
        # spherical beads. Chest landmarks are substantially higher than v1.
        pc=exp(-((abs(xn)-.44)/.34)**2-((u-.805)/.093)**2)
        under=g(u,.731+.022*(abs(xn)-.40)**2,.018)*(g(xn,.43,.28)+g(xn,-.43,.28))
        sternum=g(xn,0,.090)*g(u,.81,.105)
        clavicle=(g(xn,.33,.27)+g(xn,-.33,.27))*g(u,.912,.025)
        anatomy=.030*pc-.0038*under-.003*sternum
        for center,strength in [(.655,.005),(.561,.004),(.472,.002)]:anatomy+=strength*(g(xn,.20,.19)+g(xn,-.20,.19))*g(u,center,.050)
        anatomy-=.0035*g(xn,0,.075)*g(u,.56,.15)
        anatomy+=.007*(g(xn,.70,.19)+g(xn,-.70,.19))*g(u,.56,.19)
        # Long central pelvic teardrop and oblique grooves seen on the white
        # official torso, with a rounded lower termination above the heel.
        window=1/(1+exp(-100*(u-.030)))/(1+exp(-45*(.40-u)))
        anatomy+=.037*g(u,.175,.155)*g(xn,0,.20+.15*g(u,.12,.12))*window
        vline=.16+1.30*max(0,u-.12)
        anatomy-=.008*g(abs(xn),vline,.085)*g(u,.25,.13)
        anatomy+=.011*(g(xn,.52,.26)+g(xn,-.52,.26))*g(u,.13,.115)
        anatomy-=.003*g(u,.035,.022)*g(xn,0,.25)
        # Internal wall does not copy all exterior muscular bulges.
        anatomy=min(anatomy,0)+max(anatomy,0)*(.30 if inset else 1)
        y-=H*anatomy*front**2.2
    else:
        anatomy=.014*(g(xn,.47,.28)+g(xn,-.47,.28))*g(u,.80,.11)
        anatomy-=.010*g(xn,0,.13)*g(u,.67,.24)
        anatomy-=.008*g(xn,0,.45)*g(u,.43,.13)
        anatomy+=.026*(g(xn,.40,.34)+g(xn,-.40,.34))*g(u,.17,.13)
        anatomy-=.010*g(xn,0,.08)*g(u,.16,.12)
        y+=H*anatomy*rear**2.4
    heel=min(1,.90+.10*max(0,z)/.0015);return (x*heel,y*heel,z)

# Historical filed side photography provides an asymmetric depth envelope.
# Hand-traced from the saved Figure 3, not dimensions of the modern batch.
SIDE_PIXELS=[(348,582,443),(392,588,435),(425,598,423),(445,608,408),(460,620,401),(493,634,390),(540,648,389),(590,654,397),(640,648,408),(700,642,424),(760,635,439),(825,628,447),(875,624,449),(907,622,440),(934,626,422),(970,639,394),(1020,651,376),(1060,654,372),(1090,646,378),(1120,621,392),(1165,615,411),(1190,592,449)]
side_front=sorted([((1190-y)/842,(right-511)/842*BH) for y,right,left in SIDE_PIXELS]);side_back=sorted([((1190-y)/842,(511-left)/842*BH) for y,right,left in SIDE_PIXELS]);scales=[]
def side_envelope(points,u):
    if u<.15:
        anchor=interp(points,.15);slope=(interp(points,.151)-interp(points,.149))/.002;value=anchor+slope*(u-.15)
    else:value=interp(points,u)
    heel=max(0,min(1,u/.025));heel=heel*heel*(3-2*heel);return value*(.90+.10*heel)
for i in range(301):
    u=i/300;z=u*BH;points=[sculpt_raw(z,2*pi*j/128) for j in range(128)];tf=side_envelope(side_front,u);tb=side_envelope(side_back,u)
    blend=max(0,min(1,(u-.90)/.10));blend=blend*blend*(3-2*blend);neck=interp(profile,z)
    tf=tf*(1-blend)+neck*blend;tb=tb*(1-blend)+neck*blend
    scales.append((u,tf/max(.001,-min(v[1] for v in points)),tb/max(.001,max(v[1] for v in points))))

def sculpt(z,theta,inset=0):
    x,y,z=sculpt_raw(z,theta,inset);factor=interp([(u,f if y<0 else b) for u,f,b in scales],z/BH);return (x,y*factor,z)

body=bpy.data.objects['Bottle_Glass_Continuous_Wall_Heavy_Heel'];liquid=bpy.data.objects['Liquid_Meniscus_Headspace']
for obj in [body,liquid]:
    for i,v in enumerate(obj.data.vertices):
        inset=.0022 if obj==liquid else (.0018 if i>=181*128 else 0)
        v.co=sculpt(v.co.z,2*pi*(i%128)/128,inset)
    obj.data.update()
    obj['likeness_revision']='Single-torso anatomy correction; unapproved study'
scene['model_revision']='Likeness correction prototype — not batch accepted'
scene['side_profile_evidence']='Historical US D381577 Figure 3; current batch continuity not established. Front shape from current official selected SKU.'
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
surface=body.data.materials[0].node_tree.nodes.get('Principled BSDF');surface.inputs['Base Color'].default_value=(.015,.105,.125,1);surface.inputs['Transmission Weight'].default_value=.22;surface.inputs['Roughness'].default_value=.34;surface.inputs['Coat Weight'].default_value=.07;surface.inputs['Coat Roughness'].default_value=.28
body.data.materials[1].node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.42
prefs=bpy.context.preferences.addons['cycles'].preferences;prefs.compute_device_type='OPTIX';prefs.refresh_devices()
for device in prefs.devices:device.use=device.type=='OPTIX'
if any(d.type=='OPTIX' for d in prefs.devices):scene.cycles.device='GPU'
scene.cycles.samples=64;scene.render.resolution_x=850;scene.render.resolution_y=1100;scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=-.1
cam=scene.camera;cam.data.clip_start=.001;cam.data.ortho_scale=H*1.12;target=Vector((0,0,H*.48));cam.location=(0,-.5,target.z+.024);cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
for pose,frame in [('',1),('_clip_removed',55)]:
    scene.frame_set(frame);bpy.ops.object.select_all(action='DESELECT')
    for o in scene.objects:
        if o.type=='MESH' and o.get('product_id')==r['id']:o.select_set(True)
    bpy.ops.wm.obj_export(filepath=str(out/f'LE_MALE_TORSO_REWORK{pose}.obj'),export_selected_objects=True,export_materials=True,export_object_groups=False,path_mode='COPY',global_scale=100.0,forward_axis='NEGATIVE_Z',up_axis='Y')
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'LE_MALE_TORSO_REWORK.blend'))
scene.render.filepath=str(out/'01_material_front.png');bpy.ops.render.render(write_still=True)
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
