"""Blender round-trip, glass topology, packaging hierarchy and animation checks.

These checks do not certify a model's resemblance or proprietary dimensions.
"""
import argparse, hashlib, json, math, sys
from pathlib import Path
import bpy,bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

p=argparse.ArgumentParser();p.add_argument('--root',type=Path,required=True);p.add_argument('--only');p.add_argument('--study',action='store_true');a=p.parse_args(sys.argv[sys.argv.index('--')+1:]);root=a.root
catalog=json.loads((root/'RESEARCH/analyzed.json').read_text());results=[]

def bounds(objects):
    pts=[o.matrix_world@Vector(v) for o in objects if o.type=='MESH' for v in o.bound_box]
    return [[min(p[k] for p in pts) for k in range(3)],[max(p[k] for p in pts) for k in range(3)]]

def topology(o):
    bm=bmesh.new();bm.from_mesh(o.data);bad=sum(not e.is_manifold for e in bm.edges);vol=bm.calc_volume(signed=True);bm.free();return {'nonmanifold_edges':bad,'signed_volume_m3':vol}

def tree(o):
    evaluated=o.evaluated_get(bpy.context.evaluated_depsgraph_get());me=evaluated.to_mesh();v=[evaluated.matrix_world@p.co for p in me.vertices];polys=[list(p.vertices) for p in me.polygons];bvh=BVHTree.FromPolygons(v,polys,all_triangles=False,epsilon=0);evaluated.to_mesh_clear();return bvh

def child_of(o,target):
    while o.parent:
        if o.parent==target:return True
        o=o.parent
    return False

for r in catalog:
    slug=r['id']
    if a.study and slug!='le_male_eau_de_toilette':continue
    if a.only and slug not in a.only.split(','):continue
    folder=root/'REFINEMENT/LE_MALE_LIKENESS' if a.study else root/'MODELS'/slug;prefix='LE_MALE_TORSO_REWORK' if a.study else slug;errors=[];report={'id':slug};f=folder/f'{prefix}.blend'
    try:
        bpy.ops.wm.open_mainfile(filepath=str(f));scene=bpy.context.scene;scene.frame_set(1);bpy.context.view_layer.update()
        body=bpy.data.objects['Bottle_Glass_Continuous_Wall_Heavy_Heel'];liquid=bpy.data.objects['Liquid_Meniscus_Headspace'];act=bpy.data.objects['Actuator_PRESS'];emitter=bpy.data.objects['SPRAY_ORIGIN_LOCAL_MINUS_Y'];closure=next(o for o in scene.objects if o.name.startswith('CLOSURE_REMOVE_'));spray=bpy.data.objects['SPRAY_PREVIEW_ARTISTIC_NOT_MEASURED']
        products=[o for o in scene.objects if o.get('product_id')==slug and o.type=='MESH'];native=bounds(products);report['native_bounds_m']=native;report['product_meshes']=len(products);report['product_faces']=sum(len(o.data.polygons) for o in products)
        if a.study:
            report['components']=[{'name':o.name,'parent':o.parent.name if o.parent else None,'world_bounds_m':bounds([o]),'local_origin_m':list(o.location),'materials':[m.name for m in o.data.materials if m]} for o in products]
            report['timeline_fps']=scene.render.fps/scene.render.fps_base
        for o in products:
            if not all(math.isfinite(t) for v in o.data.vertices for t in v.co):errors.append('nonfinite geometry '+o.name)
        for o in [body,liquid]:
            t=topology(o);report[o.name+'_topology']=t
            if t['nonmanifold_edges'] or t['signed_volume_m3']<=0:errors.append('invalid closed volume '+o.name)
        intersections=len(tree(body).overlap(tree(liquid)));report['glass_liquid_surface_intersections']=intersections
        if intersections:errors.append('liquid crosses glass')
        caps=[o for o in products if child_of(o,closure)];atree=tree(act);hits=[]
        for o in caps:
            if atree.overlap(tree(o)):hits.append(o.name)
        report['closure_actuator_intersections']=hits
        if hits:errors.append('closure intersects actuator')
        if a.study:
            # New reconstruction must clear the entire removal path, including
            # the fixed ferrule/stem, rather than only its first/last poses.
            obstacles=[body,act,bpy.data.objects['Fixed_Crimp_Collar'],bpy.data.objects['Pump_Stem_Provisional']]
            fixed_trees={o.name:tree(o) for o in obstacles};path_hits=[]
            for frame in range(1,56):
                scene.frame_set(frame);bpy.context.view_layer.update()
                for cap in caps:
                    cap_tree=tree(cap)
                    for name,obstacle in fixed_trees.items():
                        if cap_tree.overlap(obstacle):path_hits.append({'frame':frame,'part':cap.name,'obstacle':name})
            report['closure_removal_path_intersections']=path_hits
            report['closure_removal_frames_checked']=55
            if path_hits:errors.append('closure removal path collides with packaging')
            press_hits=[];fixed=[bpy.data.objects['Fixed_Crimp_Collar'],bpy.data.objects['Pump_Stem_Provisional']]
            fixed_trees={o.name:tree(o) for o in fixed}
            for frame in range(85,123):
                scene.frame_set(frame);bpy.context.view_layer.update();button_tree=tree(act)
                for name,obstacle in fixed_trees.items():
                    if button_tree.overlap(obstacle):press_hits.append({'frame':frame,'obstacle':name})
            report['actuator_press_path_intersections']=press_hits;report['actuator_press_frames_checked']=38
            report['actuator_topology']=topology(act)
            if press_hits:errors.append('button intersects fixed packaging during press')
            if report['actuator_topology']['nonmanifold_edges'] or report['actuator_topology']['signed_volume_m3']<=0:errors.append('invalid hollow actuator volume')
            scene.frame_set(1);bpy.context.view_layer.update()
        report['packed_images']=[im.name for im in bpy.data.images if im.source=='FILE' and im.packed_file]
        if any(im.source=='FILE' and not im.packed_file for im in bpy.data.images):errors.append('unpacked file image')
        if scene.camera.data.clip_start>.002:errors.append('close camera clipping')
        if not .08<native[1][2]-native[0][2]<.25:errors.append('unexpected native scale')
        c1=closure.matrix_world.translation.copy();a1=act.matrix_world.translation.copy();n1=emitter.matrix_world.translation.copy()
        if not spray.hide_render:errors.append('mist visible at idle')
        scene.frame_set(55);bpy.context.view_layer.update();offnative=bounds(products);report['closure_removed_bounds_m']=offnative
        if (closure.matrix_world.translation-c1-Vector((.05,0,.06))).length>1e-6:errors.append('closure motion mismatch')
        if (act.matrix_world.translation-a1).length>1e-6:errors.append('removal moved actuator')
        scene.frame_set(95);bpy.context.view_layer.update()
        if abs((act.matrix_world.translation-a1).z+.0014)>1e-6:errors.append('actuator press mismatch')
        if (emitter.matrix_world.translation-n1-Vector((0,0,-.0014))).length>1e-6:errors.append('nozzle detached during press')
        scene.frame_set(104);bpy.context.view_layer.update()
        if spray.hide_render or max(k.value for k in spray.data.shape_keys.key_blocks[1:])<.1:errors.append('mist absent during press')
        scene.frame_set(180);bpy.context.view_layer.update()
        if not spray.hide_render or (act.matrix_world.translation-a1).length>1e-6:errors.append('spray does not stop or actuator does not return')
        for suffix,expected in [('',native),('_closure_removed',offnative)]:
            export_suffix='_clip_removed' if a.study and suffix else suffix
            path=folder/f'{prefix}{export_suffix}.obj';bpy.ops.wm.read_factory_settings(use_empty=True)
            bpy.ops.wm.obj_import(filepath=str(path),use_split_objects=True,use_split_groups=False,forward_axis='NEGATIVE_Z',up_axis='Y')
            meshes=[o for o in bpy.context.scene.objects if o.type=='MESH'];bpy.context.view_layer.update();bb=bounds(meshes)
            if len(meshes)!=len(products):errors.append('OBJ component count mismatch '+suffix)
            err=max(abs(bb[i][j]/100-expected[i][j]) for i in range(2) for j in range(3))
            report['obj'+suffix+'_bounds_error_m']=err
            if err>1e-5:errors.append('OBJ scale/orientation mismatch '+suffix)
            mtl=folder/f'{prefix}{export_suffix}.mtl'
            for line in mtl.read_text().splitlines():
                if line.startswith('map_'):
                    texture=folder/line.split(maxsplit=1)[1].strip()
                    if not texture.exists():errors.append('missing OBJ texture '+str(texture))
        report['blend_sha256']=hashlib.sha256(f.read_bytes()).hexdigest()
        for im in r['images']:
            if hashlib.sha256((root/im['local_path']).read_bytes()).hexdigest()!=im['sha256']:errors.append('reference hash mismatch')
    except Exception as e:
        import traceback;traceback.print_exc();errors.append(repr(e))
    report['errors']=errors;report['technical_pass']=not errors;report['exact_dimensions_validated']=False;report['physical_spray_validated']=False
    results.append(report);print('JPG_VALIDATED',slug,'PASS' if not errors else errors,flush=True)
    (root/('study-validation.json' if a.study else 'technical-validation.json')).write_text(json.dumps(results,indent=2),encoding='utf-8')
if not results:raise RuntimeError('No catalog entries matched this validation request')
if any(not r['technical_pass'] for r in results):raise RuntimeError('See study-validation.json' if a.study else 'See technical-validation.json')
print('JPG_VALIDATION_COMPLETE',len(results),flush=True)
