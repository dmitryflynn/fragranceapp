"""Fit one reference projection; never interpret this as full 3D fidelity."""
import argparse,json,math,sys
from pathlib import Path


def render(root,roll_pass=False,width_pass=False):
    import bpy
    from mathutils import Quaternion,Vector
    out=root/'RESEARCH/contour_research/camera_trials';out.mkdir(exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(root/'REFINEMENT/LE_MALE_LIKENESS/LE_MALE_TORSO_REWORK.blend'))
    scene=bpy.context.scene;scene.frame_set(1)
    for obj in scene.objects:
        if obj.type=='MESH':obj.hide_render=obj.get('product_id')!='le_male_eau_de_toilette'
    scene.render.engine='BLENDER_WORKBENCH';scene.display.shading.light='FLAT';scene.display.shading.color_type='SINGLE';scene.display.shading.single_color=(.3,.3,.3);scene.display.shading.show_shadows=False;scene.display.shading.show_cavity=False
    scene.render.film_transparent=True;scene.render.image_settings.color_mode='RGBA';scene.render.resolution_x=420;scene.render.resolution_y=560
    target=Vector((0,0,.072));camera=scene.camera;cases=[]
    if width_pass:
        for obj in [bpy.data.objects['Bottle_Glass_Continuous_Wall_Heavy_Heel'],bpy.data.objects['Liquid_Meniscus_Headspace']]:
            obj['fit_original_x']=[v.co.x for v in obj.data.vertices]
    for yaw in ([3] if width_pass else [-3,0,3] if roll_pass else [-6,-3,0,3,6]):
        for pitch in ([5.5] if roll_pass or width_pass else [4,5.5,7]):
            angle=math.radians(yaw);elevation=math.radians(pitch)
            camera.location=target+Vector((.5*math.sin(angle),-.5*math.cos(angle),.5*math.tan(elevation)))
            for roll in ([-.4] if width_pass else [-.8,-.4,0,.4,.8] if roll_pass else [0]):
                camera.rotation_euler=((target-camera.location).to_track_quat('-Z','Y')@Quaternion((0,0,1),math.radians(roll))).to_euler()
                for width in ([1,1.008,1.016,1.024] if width_pass else [1]):
                    if width_pass:
                        for obj in [bpy.data.objects['Bottle_Glass_Continuous_Wall_Heavy_Heel'],bpy.data.objects['Liquid_Meniscus_Headspace']]:
                            for v,original in zip(obj.data.vertices,obj['fit_original_x']):
                                t=max(0,min(1,(v.co.z/.12-.90)/.08));t=t*t*(3-2*t);v.co.x=original*(1+(width-1)*(1-t))
                            obj.data.update()
                    name=f'yaw_{yaw}_pitch_{pitch}_roll_{roll}_width_{width}.png';scene.render.filepath=str(out/name);bpy.ops.render.render(write_still=True)
                    cases.append({'yaw_deg':yaw,'pitch_deg':pitch,'roll_deg':roll,'body_width_factor':width,'image':name})
    (out/'trials.json').write_text(json.dumps(cases,indent=2))


def score(root):
    import numpy as np
    from PIL import Image
    directory=root/'RESEARCH/contour_research';out=directory/'camera_trials'
    ref=Image.open(root/'RESEARCH/references/le_male_eau_de_toilette/01_official.png').convert('RGBA');alpha=np.asarray(ref)[:,:,3];mask=alpha>180
    yy,xx=np.where(mask);top,bottom=int(yy.min()),int(yy.max())+1;height=bottom-top
    head_axis=float(np.median([np.where(mask[y])[0].mean() for y in range(top+15,top+80)]))
    results=[];canvases={}
    for case in json.loads((out/'trials.json').read_text()):
        im=Image.open(out/case['image']).convert('RGBA');box=im.getchannel('A').getbbox();crop=im.crop(box);factor=height/crop.height
        a=np.asarray(crop)[:,:,3]>180
        axis=float(np.median([np.flatnonzero(a[y]).mean() for y in range(max(1,int(a.shape[0]*.02)),int(a.shape[0]*.065)) if a[y].any()]))
        resized=crop.resize((round(crop.width*factor),height),Image.Resampling.LANCZOS)
        canvas=Image.new('RGBA',ref.size);canvas.alpha_composite(resized,(round(head_axis-axis*factor),top));candidate=np.asarray(canvas)[:,:,3]>180
        intersection=np.logical_and(mask,candidate).sum();union=np.logical_or(mask,candidate).sum()
        case['front_silhouette_iou']=float(intersection/union);case['different_mask_pixels']=int(np.logical_xor(mask,candidate).sum());results.append(case);canvases[case['image']]=candidate
    results.sort(key=lambda c:c['front_silhouette_iou'],reverse=True);best=results[0];candidate=canvases[best['image']]
    overlay=np.full((*mask.shape,3),255,dtype='uint8');overlay[mask&candidate]=[80,88,94];overlay[mask&~candidate]=[0,180,205];overlay[candidate&~mask]=[230,30,130]
    Image.fromarray(overlay).save(directory/'camera_silhouette_overlay.png')
    report={'status':'Front projection fit only, NOT a likeness score or dimension validation','alignment':'Uniform height scale and measured image sprayer axis; no anisotropic image stretching','source_head_axis_px':head_axis,'best':best,'trials':results,'limitations':['Orthographic camera assumption','Uncalibrated source','Hidden surfaces unconstrained','Ring/nozzle geometry can affect mask score']}
    (directory/'camera-fit.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
    print(json.dumps({'best_projection':best,'scope':report['status']}))


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--root',type=Path,required=True);parser.add_argument('--score',action='store_true');parser.add_argument('--roll-pass',action='store_true');parser.add_argument('--width-pass',action='store_true');args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:])
    score(args.root) if args.score else render(args.root,args.roll_pass,args.width_pass)
