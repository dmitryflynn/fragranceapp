"""Visible Le Male hardware fitted to the selected official front photograph.

All millimetre-sized values below are image-scale artist settings, not a supplier
drawing or mechanical measurement. The fixed ferrule is traced as a lathe.
"""
import math,json
import bpy,bmesh
from mathutils import Vector,Matrix

def rebuild_reference_hardware(root,shift_z,H=.15):
    scene=bpy.context.scene;slug='le_male_eau_de_toilette';rig=bpy.data.objects['BOTTLE_ASSEMBLY_MOVE_THIS'];act=bpy.data.objects['Actuator_PRESS'];emitter=bpy.data.objects['SPRAY_ORIGIN_LOCAL_MINUS_Y'];closure=next(o for o in scene.objects if o.name.startswith('CLOSURE_REMOVE_'));oldorigin=emitter.matrix_world.translation.copy()
    source=json.loads((root/'RESEARCH/le_male_hardware_front_trace.json').read_text());scale=H/source['full_height_px'];bottom=source['bottom_px'];worldz=lambda y:(bottom-y)*scale
    silver=act.data.materials[0];dark=bpy.data.objects['Nozzle_Orifice'].data.materials[0]
    def attach(o,p):
        bpy.context.view_layer.update();o.parent=p;o.matrix_parent_inverse=p.matrix_world.inverted();o['product_id']=slug;return o
    def finish(o,material):
        if material:o.data.materials.append(material)
        for f in o.data.polygons:f.use_smooth=True
        return o
    def cylinder(name,r,h,loc,material,rotation=(0,0,0)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=128,radius=r,depth=h,location=loc,rotation=rotation);o=bpy.context.object;o.name=name;finish(o,material)
        bevel=o.modifiers.new('Soft machined rim','BEVEL');bevel.width=min(.00020,h*.12);bevel.segments=4;bpy.ops.object.modifier_apply(modifier=bevel.name);return o
    def torus(name,loc,r,t,material,rotation=(0,0,0)):
        bpy.ops.mesh.primitive_torus_add(major_segments=128,minor_segments=16,major_radius=r,minor_radius=t,location=loc,rotation=rotation);o=bpy.context.object;o.name=name;return finish(o,material)
    def replace_cylinder(o,r,h,z):
        tmp=cylinder('Temporary traced part',r,h,(0,0,0),None);o.data=tmp.data.copy();bpy.data.objects.remove(tmp,do_unlink=True);o.data.materials.append(silver)
        if o.animation_data:shift_z(o,z-o.location.z)
        else:o.location=(0,0,z)
    # The photo gives the visible outer ferrule contour. Its bore is provisional.
    collar=bpy.data.objects['Fixed_Crimp_Collar'];profile=[(row[1]*scale,worldz(row[0])) for row in source['ferrule_radius_px']]
    base=profile[0][1];top=profile[-1][1];profile.extend([(.0082,top),(.0082,base+.002),(.0095,base)])
    N=128;verts=[(r*math.cos(2*math.pi*j/N),r*math.sin(2*math.pi*j/N),z) for r,z in profile for j in range(N)];faces=[]
    for k in range(len(profile)):
        for j in range(N):faces.append((k*N+j,k*N+(j+1)%N,((k+1)%len(profile))*N+(j+1)%N,((k+1)%len(profile))*N+j))
    me=bpy.data.meshes.new('Selected_reference_ferrule_profile');me.from_pydata(verts,[],faces);me.update();bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free();collar.data=me;collar.matrix_world=Matrix.Identity(4);finish(collar,silver)
    for o in list(scene.objects):
        if o.name.startswith('Collar_Machined_Bead'):bpy.data.objects.remove(o,do_unlink=True)
    head_top=H;head_bottom=worldz(285);stem_bottom=worldz(329)
    replace_cylinder(act,62.5*scale,head_top-head_bottom,(head_top+head_bottom)/2)
    replace_cylinder(bpy.data.objects['Pump_Stem_Provisional'],58.5*scale,head_bottom-stem_bottom,(head_bottom+stem_bottom)/2)
    for name in ['Nozzle_Insert','Nozzle_Orifice']:
        bpy.data.objects.remove(bpy.data.objects[name],do_unlink=True)
    bpy.context.view_layer.update();outlet_z=worldz(208);outlet_y=-62.5*scale-.00012
    insert=cylinder('Nozzle_Insert',17*scale,.00020,(0,outlet_y,outlet_z),silver,(math.pi/2,0,0));attach(insert,act)
    rim=torus('Nozzle_Insert_Recess_Rim',(0,outlet_y-.00012,outlet_z),17*scale,.00009,dark,(math.pi/2,0,0));attach(rim,act)
    hole=cylinder('Nozzle_Orifice',.00012,.00022,(0,outlet_y-.00014,outlet_z),dark,(math.pi/2,0,0));attach(hole,act)
    emitter.matrix_parent_inverse=act.matrix_world.inverted();emitter.location=(0,outlet_y-.00030,outlet_z)
    # Replace the small locking assembly, retaining its existing removal control.
    def under(o,p):
        while o.parent:
            if o.parent==p:return True
            o=o.parent
        return False
    for o in list(scene.objects):
        if o.type=='MESH' and under(o,closure):bpy.data.objects.remove(o,do_unlink=True)
    shift_z(closure,worldz(296)-closure.location.z);scene.frame_set(1);bpy.context.view_layer.update()
    ring=torus('Removable_Pull_Ring',(0,-.0111,worldz(347)),52.5*scale,.00052,silver,(math.pi/2,0,0));attach(ring,closure)
    # Slim open locking horseshoe around the broad support sleeve.
    cu=bpy.data.curves.new('Reference clip horseshoe','CURVE');cu.dimensions='3D';cu.bevel_depth=.00035;cu.bevel_resolution=4;sp=cu.splines.new('POLY');sp.points.add(96)
    for i,point in enumerate(sp.points):
        t=(-.30+1.60*i/96)*math.pi;point.co=(.00775*math.cos(t),.00775*math.sin(t),worldz(296),1)
    obj=bpy.data.objects.new('Locking_Clip_Horseshoe',cu);scene.collection.objects.link(obj);cu.materials.append(silver);obj['product_id']=slug;attach(obj,closure)
    bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj;bpy.ops.object.convert(target='MESH')
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,-.0095,worldz(296)));tab=bpy.context.object;tab.name='Clip_Pull_Tab';tab.dimensions=(.0025,.0032,.00070);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);finish(tab,silver);attach(tab,closure)
    # Root parent and translate the representative mist to the revised outlet.
    for o in list(scene.objects):
        if o.get('product_id')==slug and o.parent is None and o!=rig:attach(o,rig)
    bpy.context.view_layer.update();delta=emitter.matrix_world.translation-oldorigin
    spray=bpy.data.objects['SPRAY_PREVIEW_ARTISTIC_NOT_MEASURED']
    for key in spray.data.shape_keys.key_blocks:
        for v in key.data:v.co+=delta
    scene['hardware_evidence']='Outer projection from exact official selected packshot; hidden bore and locking engagement are artist assumptions.'
