"""JPG reference-informed sculptural bottle study for Blender 5.2.

Source image ratios guide the front silhouette; absolute dimensions, hidden
parts and back surfaces remain artistic reconstructions. No exact spray claim.
Run with Blender --background --python-exit-code 1 --python THIS -- --root PATH.
"""
import argparse, bisect, hashlib, json, math, random, sys
from pathlib import Path
import bpy, bmesh
from mathutils import Vector
from math import sin,cos,pi,exp,sqrt

P=argparse.ArgumentParser();P.add_argument('--root',type=Path,required=True);P.add_argument('--only');P.add_argument('--prototypes',action='store_true');P.add_argument('--resume',action='store_true');P.add_argument('--render',action='store_true');P.add_argument('--samples',type=int,default=48);P.add_argument('--baseline-experiment',action='store_true',help='Explicitly regenerate the visually rejected baseline for comparison only')
A=P.parse_args(sys.argv[sys.argv.index('--')+1:]);ROOT=A.root;OUT=ROOT/'MODELS';OUT.mkdir(exist_ok=True)
if (ROOT/'STATUS_NOT_APPROVED.txt').exists() and not A.baseline_experiment:raise RuntimeError('The batch generator failed likeness review. Work on a single sculptural study; --baseline-experiment is only for reproducing the rejected baseline.')
CAT=json.loads((ROOT/'RESEARCH/analyzed.json').read_text());R=None;H=0;BH=0;COL=None
EVENT={'press_start':85,'full_stroke':95,'release':110,'returned':122,'emission_end':108}

def activate(o):
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o

def finish(o,mat,bevel=0,smooth=True):
    if mat:o.data.materials.append(mat)
    if bevel:
        activate(o);m=o.modifiers.new('Small manufactured edge radii','BEVEL');m.width=bevel;m.segments=3
        bpy.ops.object.modifier_apply(modifier=m.name)
    if smooth:
        for f in o.data.polygons:f.use_smooth=True
    return o

def mesh(name,v,f,mat,smooth=True):
    m=bpy.data.meshes.new(name);m.from_pydata(v,[],f);m.update();o=bpy.data.objects.new(name,m);COL.objects.link(o)
    bm=bmesh.new();bm.from_mesh(m);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(m);bm.free()
    return finish(o,mat,smooth=smooth)

def mat(name,color,metal=0,rough=.18,trans=0,ior=1.5):
    m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF')
    for key,val in [('Base Color',(*color,1)),('Metallic',metal),('Roughness',rough),('Transmission Weight',trans),('IOR',ior)]:p.inputs[key].default_value=val
    p.inputs['Coat Weight'].default_value=.16 if metal else .03;p.inputs['Coat Roughness'].default_value=.12
    return m

def glass(name,tint=(1,1,1),rough=.035,density=0):
    m=mat(name,(1,1,1),0,rough,1,1.50 if 'glass' in name.lower() else 1.36)
    if density:
        n=m.node_tree.nodes.new('ShaderNodeVolumeAbsorption');n.inputs['Color'].default_value=(*tint,1);n.inputs['Density'].default_value=density
        m.node_tree.links.new(n.outputs[0],m.node_tree.nodes.get('Material Output').inputs['Volume'])
    return m

def box(name,loc,dims,material,bevel=.00025):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.dimensions=dims;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(o,material,bevel)

def cyl(name,r,depth,loc,material,rotation=(0,0,0),vertices=96):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=r,depth=depth,location=loc,rotation=rotation);o=bpy.context.object;o.name=name
    return finish(o,material,min(.00015,depth*.12))

def sphere(name,loc,scale,material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=20,radius=1,location=loc);o=bpy.context.object;o.name=name;o.scale=scale;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);return finish(o,material)

def torus(name,loc,major,minor,material,rotation=(0,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_segments=96,minor_segments=12,location=loc,major_radius=major,minor_radius=minor,rotation=rotation);o=bpy.context.object;o.name=name;return finish(o,material)

def curve(name,pts,radius,material,cyclic=False):
    cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.resolution_u=12;cu.bevel_depth=radius;cu.bevel_resolution=3
    sp=cu.splines.new('POLY');sp.points.add(len(pts)-1)
    for q,p in zip(sp.points,pts):q.co=(*p,1)
    sp.use_cyclic_u=cyclic;o=bpy.data.objects.new(name,cu);COL.objects.link(o);cu.materials.append(material)
    activate(o);bpy.ops.object.convert(target='MESH');return bpy.context.object

def parent(o,p):
    bpy.context.view_layer.update();o.parent=p;o.matrix_parent_inverse=p.matrix_world.inverted();return o

def empty(name,loc):
    o=bpy.data.objects.new(name,None);COL.objects.link(o);o.location=loc;o.empty_display_size=.006;return o

def sample_width(z):
    profile=R['profile'];zs=[p[0] for p in profile];i=max(1,min(len(zs)-1,bisect.bisect_left(zs,z)));t=(z-zs[i-1])/(zs[i]-zs[i-1]);return profile[i-1][1]*(1-t)+profile[i][1]*t

def gauss(x,c,s):return exp(-((x-c)/s)**2)

def body_point(z,theta,inset=0):
    w=max(.002,sample_width(z)-inset);family=R['family'];u=z/BH
    exponent=3.1 if family in ('male','beau') else 2.35
    if family=='scandal_homme':exponent=7.0
    if family=='scandal':exponent=2.75
    x=w*math.copysign(abs(sin(theta))**(2/exponent),sin(theta));depth=w*R['artist_settings']['depth_to_width_ratio']
    y=-depth*math.copysign(abs(cos(theta))**(2/exponent),cos(theta));xn=x/w;front=max(0,cos(theta))**5;back=max(0,-cos(theta))**5
    if family in ('male','beau'):
        amp=H*(.026 if family=='beau' else .013)
        sculpt=(gauss(xn,.43,.29)+gauss(xn,-.43,.29))*gauss(u,.72,.095)
        sculpt-=.52*gauss(xn,0,.09)*gauss(u,.66,.23)
        for height,weight in [(.57,.50),(.49,.40),(.41,.29)]:sculpt+=weight*(gauss(xn,.23,.18)+gauss(xn,-.23,.18))*gauss(u,height,.043)
        sculpt+=.35*gauss(xn,0,.3)*gauss(u,.13,.12)
        sculpt-=.42*gauss(abs(xn),.20+1.25*u,.07)*gauss(u,.16,.14)
        sculpt=min(sculpt,0)+max(sculpt,0)*(.25 if inset else 1)
        y-=amp*sculpt*front
        y+=H*.009*(gauss(xn,.50,.26)+gauss(xn,-.50,.26))*gauss(u,.72,.14)*back
        y-=H*.003*gauss(xn,0,.12)*gauss(u,.50,.30)*back
        y+=H*.009*(gauss(xn,.4,.32)+gauss(xn,-.4,.32))*gauss(u,.18,.12)*back
    elif family in ('belle','classique','divine'):
        # Continuous chest, waist, stomach and back; silhouette remains the traced source.
        amp=H*(.028 if family!='divine' else .016)
        y-=amp*(.25 if inset else 1)*(gauss(xn,.43,.28)+gauss(xn,-.43,.28))*gauss(u,.755,.085)*front
        y+=H*.004*gauss(xn,0,.12)*gauss(u,.81,.07)*front
        y-=H*.008*gauss(xn,0,.55)*gauss(u,.35,.16)*front
        y+=H*.012*(gauss(xn,.4,.32)+gauss(xn,-.4,.32))*gauss(u,.19,.15)*back
        y-=H*.004*gauss(xn,0,.12)*gauss(u,.5,.35)*back
    if 'intense' in R['id'] and family.startswith('scandal'):
        y*=1+.012*cos(theta*(120 if family=='scandal' else 140))
        x*=1+.010*cos(theta*(120 if family=='scandal' else 140))
    elif family=='scandal':
        # Broad rounded longitudinal fluting observed on the current repack.
        y*=1+.012*cos(theta*16);x*=1+.012*cos(theta*16)
    # A small flat heel fillet, rather than an infinitely sharp bottom.
    edge=min(1,max(.88,z/.0012*.12+.88));return (x*edge,y*edge,z)

def loft_surface(name,zs,inset,material,close=True,reverse=False):
    N=128;v=[body_point(z,j*2*pi/N,inset) for z in zs for j in range(N)];f=[]
    for i in range(len(zs)-1):
        for j in range(N):f.append((i*N+j,i*N+(j+1)%N,(i+1)*N+(j+1)%N,(i+1)*N+j))
    if close:f+=[tuple(reversed(range(N))),tuple(range((len(zs)-1)*N,len(zs)*N))]
    return mesh(name,v,f,material)

def bottle_shell(material):
    base=R['artist_settings']['heavy_base_m']
    N=128;L=181;zs=[BH*i/(L-1) for i in range(L)];innerzs=[base+(BH-base)*i/(L-1) for i in range(L)]
    v=[body_point(z,j*2*pi/N,0) for z in zs for j in range(N)]
    v+=[body_point(z,j*2*pi/N,.0018) for z in innerzs for j in range(N)];f=[]
    for side in range(2):
        base=side*N*L
        for i in range(L-1):
            for j in range(N):
                q=(base+i*N+j,base+i*N+(j+1)%N,base+(i+1)*N+(j+1)%N,base+(i+1)*N+j);f.append(tuple(reversed(q)) if side else q)
    f.append(tuple(reversed(range(N))));f.append(tuple(range(L*N,L*N+N)))
    for j in range(N):f.append(((L-1)*N+j,(L-1)*N+(j+1)%N,(2*L-1)*N+(j+1)%N,(2*L-1)*N+j))
    return mesh('Bottle_Glass_Continuous_Wall_Heavy_Heel',v,f,material)

def hollow_lathe(name,profile,material,segments=128):
    # Closed radial cross-section can describe an open-bottom cap wall without booleans.
    v=[(r*cos(2*pi*j/segments),r*sin(2*pi*j/segments),z) for r,z in profile for j in range(segments)];f=[]
    for k in range(len(profile)):
        for j in range(segments):f.append((k*segments+j,k*segments+(j+1)%segments,((k+1)%len(profile))*segments+(j+1)%segments,((k+1)%len(profile))*segments+j))
    return mesh(name,v,f,material)

def hardware(gold,dark,closure_z=None):
    family=R['family'];scandal=family.startswith('scandal');neck=BH
    r=H*(.035 if scandal else .041);collar_h=H*(.024 if scandal else .057);z=neck
    cyl('Fixed_Crimp_Collar',r,collar_h,(0,0,z+collar_h/2),gold)
    for offset in (.15,.50,.82):torus('Collar_Machined_Bead',(0,0,z+collar_h*offset),r,.00023,gold)
    stemz=z+collar_h;cyl('Pump_Stem_Provisional',r*.43,.003,(0,0,stemz+.001),dark)
    ah=H*(.045 if scandal else .072);az=stemz+.0016;act=cyl('Actuator_PRESS',r*.84,ah,(0,0,az+ah/2),gold)
    o=cyl('Nozzle_Insert',(r*.15),.00024,(0,-r*.85,az+ah*.79),mat('Nozzle polymer',(.55,.52,.42),0,.26),(pi/2,0,0),48);parent(o,act)
    outlet=cyl('Nozzle_Orifice',H*.00125,.00025,(0,-r*.86-.00008,az+ah*.79),dark,(pi/2,0,0),32);parent(outlet,act)
    emitter=empty('SPRAY_ORIGIN_LOCAL_MINUS_Y',(0,-r*.86-.00025,az+ah*.79));parent(emitter,act);emitter.rotation_euler=(pi/2,0,0)
    emitter['evidence']='Nozzle position reconstructed from appearance; flow and orifice dimensions unmeasured.'
    if not scandal:
        closure=empty('CLOSURE_REMOVE_LOCKING_CLIP',(0,0,stemz))
        ringz=stemz-.0015;ringr=r*(1.30 if family=='divine' else 1.0)
        if family!='classique':
            o=torus('Removable_Pull_Ring',(0,-r*1.03,ringz),ringr,.00055 if family=='divine' else .00040,gold,(pi/2,0,0));parent(o,closure)
        # Open horseshoe engagement around the stem, not a fictitious solid cap.
        pts=[(r*.72*cos(t),r*.72*sin(t),stemz+.0004) for t in [(-.25+1.5*i/64)*pi for i in range(65)]]
        parent(curve('Locking_Clip_Horseshoe',pts,.00044,gold),closure)
        parent(box('Clip_Pull_Tab',(0,-r*.85,stemz+.0005),(.0018,.0022,.0008),gold,.00015),closure)
        if family=='male' and 'elixir' in R['id']:
            for k in range(12):
                angle=2*pi*k/12;parent(torus('Fine_Clip_Link',(r*cos(angle),r*sin(angle),stemz-.002),.0005,.00015,gold,(pi/2,0,angle)),closure)
    else:closure=empty('CLOSURE_REMOVE_CAP',(0,0,BH))
    return act,emitter,closure

def catmull(points,steps=12):
    res=[]
    for i in range(len(points)-1):
        p0=Vector(points[max(0,i-1)]);p1=Vector(points[i]);p2=Vector(points[i+1]);p3=Vector(points[min(len(points)-1,i+2)])
        for j in range(steps):
            t=j/steps;res.append(tuple(.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t*t*t)))
    res.append(tuple(points[-1]));return res

def tapered_path(name,pts,radii,material,flatten=1,segments=20):
    pos=catmull(pts,10);rs=[]
    for i in range(len(pts)-1):
        for j in range(10):rs.append(radii[i]*(1-j/10)+radii[i+1]*(j/10))
    rs.append(radii[-1]);v=[];f=[]
    for i,p in enumerate(pos):
        tangent=(Vector(pos[min(i+1,len(pos)-1)])-Vector(pos[max(0,i-1)])).normalized();b=Vector((0,1,0));n=tangent.cross(b).normalized()
        for j in range(segments):v.append(tuple(Vector(p)+rs[i]*(cos(2*pi*j/segments)*n+sin(2*pi*j/segments)*flatten*b)))
    for i in range(len(pos)-1):
        for j in range(segments):f.append((i*segments+j,i*segments+(j+1)%segments,(i+1)*segments+(j+1)%segments,(i+1)*segments+j))
    f.extend([tuple(reversed(range(segments))),tuple(range((len(pos)-1)*segments,len(pos)*segments))]);return mesh(name,v,f,material)

def crown(closure,gold,dark):
    z=BH+.003;radius=H*.142
    profile=[(radius*.96,z),(radius,z+.001),(radius,z+H*.064),(radius*.92,z+H*.073),(radius*.82,z+H*.073),(radius*.82,z+.0015),(radius*.62,z+.0015),(radius*.62,z)]
    parent(hollow_lathe('Crown_Open_Base_And_Seat',profile,gold),closure)
    for dz,rr in [(0,radius),(H*.012,radius),(H*.067,radius*.98)]:parent(torus('Crown_Base_Bead',(0,0,z+dz),rr,.00048,gold),closure)
    # A recessed protective liner follows the cap; actuator stays on the bottle.
    parent(hollow_lathe('Cap_Internal_Socket_Provisional',[(radius*.64,z+.001),(radius*.64,z+H*.10),(0.001,z+H*.12),(.001,z+H*.125),(radius*.72,z+H*.105),(radius*.72,z+.001)],dark),closure)
    red=mat('Crown burgundy interior',(.18,.004,.012),.08,.25)
    parent(hollow_lathe('Crown_Hollow_Protective_Liner',[(radius*.72,z+H*.05),(radius*.72,z+H*.16),(radius*.48,z+H*.23),(.001,z+H*.26),(.001,z+H*.25),(radius*.44,z+H*.218),(radius*.64,z+H*.15),(radius*.64,z+H*.05)],red if 'eau_de_toilette' in R['id'] else dark),closure)
    # Eight open crown ribs, bent outward then returning inwards to the upper rim.
    for k in range(8):
        a=2*pi*k/8
        sections=[(radius*.91,z+H*.060),(radius*.96,z+H*.13),(radius*1.37,z+H*.265),(radius*1.24,z+H*.29),(radius*.66,z+H*.31)]
        v=[];f=[];width=H*.035;thick=.0010
        for rr,zz in sections:
            center=Vector((rr*sin(a),rr*cos(a),zz));t=Vector((cos(a),-sin(a),0));normal=Vector((sin(a),cos(a),0))
            for u,dep in [(-1,-1),(1,-1),(1,1),(-1,1)]:v.append(tuple(center+t*(u*width/2)+normal*(dep*thick/2)))
        for j in range(len(sections)-1):
            for q in range(4):f.append((4*j+q,4*j+(q+1)%4,4*(j+1)+(q+1)%4,4*(j+1)+q))
        f+=[(3,2,1,0),tuple(range(len(v)-4,len(v)))];o=mesh('Crown_Arched_Open_Rib',v,f,gold,smooth=False);finish(o,None,.00035);parent(o,closure)
        # Four-sided pyramid stud, rather than a flat painted square.
        c=Vector((radius*1.005*sin(a),radius*1.005*cos(a),z+H*.040));t=Vector((cos(a),-sin(a),0));n=Vector((sin(a),cos(a),0));sz=H*.020
        vv=[tuple(c+t*x*sz+Vector((0,0,y*sz))) for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]]+[tuple(c+n*.0014)]
        parent(mesh('Crown_Pyramid_Stud',vv,[(0,1,4),(1,2,4),(2,3,4),(3,0,4),(3,2,1,0)],gold,False),closure)
    parent(torus('Crown_Upper_Joining_Circlet',(0,0,z+H*.31),radius*.66,.00065,gold),closure)
    # The front sunburst seal is a separate relief casting on the cap.
    cz=z+H*.33;sy=-radius*.88;sr=H*.058
    parent(cyl('Crown_Sunburst_Seal',sr,.0013,(0,sy,cz),gold,(pi/2,0,0)),closure)
    for k in range(30):
        a=2*pi*k/30;pts=[(sr*.92*sin(a),sy,cz+sr*.92*cos(a)),(sr*(1.23 if k%2 else 1.35)*sin(a),sy,cz+sr*(1.23 if k%2 else 1.35)*cos(a))]
        parent(curve('Seal_Embossed_Ray',pts,.00038,gold),closure)
    # Mark uses neutral text as a clearly documented approximation, never claimed supplier artwork.
    for txt,dz,size in [('Jean Paul',.0017,.0022),('GAULTIER',-.0005,.0021)]:
        bpy.ops.object.text_add(location=(0,sy-.0008,cz+dz),rotation=(pi/2,0,0));o=bpy.context.object;o.name='Seal_Lettering_Approximation';o.data.body=txt;o.data.align_x='CENTER';o.data.size=size;o.data.extrude=.00003;o.data.materials.append(gold);activate(o);bpy.ops.object.convert(target='MESH');parent(bpy.context.object,closure)

def legs(closure,gold,dark):
    z=BH;rr=H*.089
    profile=[(rr*.95,z),(rr,z+.001),(rr*.87,z+H*.025),(rr*.77,z+H*.035),(rr*.77,z+H*.079),(rr*1.10,z+H*.100),(rr*1.12,z+H*.113),(rr*.98,z+H*.121),(rr*.65,z+H*.121),(rr*.65,z+.002),(rr*.43,z+.002),(rr*.43,z)]
    parent(hollow_lathe('Legs_Cap_Open_Polished_Pedestal',profile,gold),closure)
    parent(hollow_lathe('Legs_Cap_Snap_Liner_Provisional',[(rr*.51,z+.001),(rr*.51,z+H*.077),(.001,z+H*.085),(.001,z+H*.092),(rr*.60,z+H*.077),(rr*.60,z+.001)],dark),closure)
    for dz,rad in [(.003,rr*.97),(H*.035,rr*.80),(H*.109,rr*1.07)]:parent(torus('Legs_Pedestal_Turned_Bead',(0,0,z+dz),rad,.00045,gold),closure)
    # Two independent sculpted legs, smoothly tapered thighs, knees, calves and ankles.
    paths=[[(H*.030,-.002,z+H*.119),(-H*.060,-.002,H*.751),(H*.010,-.002,H*.853),(H*.075,-.002,H*.934)],[(H*.002,.002,z+H*.118),(-H*.030,.002,H*.755),(H*.105,.002,H*.821),(H*.160,.002,H*.865)]]
    for i,points in enumerate(paths):
        points=[tuple(p) for p in points];o=tapered_path(f'Cap_Leg_{i+1}_Sculpted',points,[H*.028,H*.020,H*.020,H*.008],gold,.70,28);parent(o,closure)
        ax,ay,az=points[-1]
        # Distinct pointed shoe, hollow arch silhouette and projecting heel.
        # A swept round tube alone reads as an antler instead of a foot.
        outline=[(-.0015,-.0008),(-.002,.0008),(-.0002,.0035),(.0018,.0065),(.0035,.0100),(.004,.0095),(.0045,.0070),(.004,.0045),(.0032,.0038),(.0025,.0033),(.002,.0013),(.0045,-.0004),(.0055,.0005),(.006,.0003),(.0058,-.0017),(.0045,-.0028),(.0025,-.0023),(.0008,-.0014)]
        vv=[(ax+x,ay+side*.0012,az+zz) for side in [-1,1] for x,zz in outline];N=len(outline);ff=[tuple(reversed(range(N))),tuple(range(N,2*N))]
        for j in range(N):ff.append((j,(j+1)%N,(j+1)%N+N,j+N))
        shoe=mesh('Cap_Pointed_High_Heel_Shoe',vv,ff,gold);finish(shoe,None,.00030);parent(shoe,closure)
        parent(torus('Cap_Shoe_Ankle_Strap',(ax,ay,az),.00135,.00024,gold,(0,pi/2-.30,0)),closure)

def leaf_gold(gold,embroidered=False):
    # Five-lobed vine leaf with deeply cut margins, convex relief and radiating veins.
    cx=0;cz=BH*.16;ww=H*.085;hh=H*.10;y=body_point(cz,0)[1]-.0007
    material=mat('Paradise leaf emerald thread',(.025,.22,.13),.35,.38) if embroidered else gold
    v=[(cx,y-.0028,cz)];edges=[];N=140
    for j in range(N):
        t=2*pi*j/N;r=.69+.23*cos(5*(t-pi/2))+.05*cos(15*t)
        edges.append((cx+ww*r*cos(t),y-.0001,cz+hh*r*sin(t)))
    v+=edges;v+=[(x,y+.0007,z) for x,_,z in edges];v.append((cx,y+.0008,cz));f=[]
    for j in range(N):f.extend([(0,1+j,1+(j+1)%N),(1+j,N+1+j,N+1+(j+1)%N,1+(j+1)%N),(2*N+1,N+1+(j+1)%N,N+1+j)])
    mesh('Raised_Vine_Leaf_Ornament',v,f,material)
    vein=gold if not embroidered else mat('Leaf golden thread',(.78,.55,.07),.65,.32)
    for j in range(5):
        a=pi/2+2*pi*j/5;pts=[(ww*.79*t*cos(a),y-.0028*(1-t)-.0003,cz+hh*.86*t*sin(a)) for t in [k/18 for k in range(19)]]
        curve('Leaf_Central_Vein',pts,.00022,vein)
        for q in range(3):
            t=.32+q*.17;p=Vector(pts[int(t*18)])
            for side in [-1,1]:curve('Leaf_Branch_Vein',[tuple(p),tuple(p+Vector((ww*.18*cos(a+side*.8),.0002,hh*.18*sin(a+side*.8))))],.00011,vein)
    if embroidered:
        blue=mat('Embroidered sapphire thread',(.015,.27,.47),.20,.39);cream=mat('Embroidered pale thread',(.73,.79,.51),.10,.42)
        for j in range(N):
            x,_,z=edges[j];curve('Leaf_Embroidered_Edge',[(x,y-.0003,z),(x*.92,y-.00065,cz+(z-cz)*.92)],.00016,cream)
        for j in range(55):
            t=2*pi*j/55;r=.64+.20*cos(5*(t-pi/2));curve('Leaf_Embroidered_Satin',[(ww*r*cos(t),y-.0012,cz+hh*r*sin(t)),(ww*r*.72*cos(t),y-.0016,cz+hh*r*.72*sin(t))],.00019,blue)

def petal(name,center,angle,length,width,material,cup=.002):
    center=Vector(center);v=[];f=[];NU=12;NV=10
    for i in range(NU+1):
        t=i/NU;wd=width*(sin(pi*t)**.70)
        for j in range(NV+1):
            s=(j/NV*2-1);x=wd*s;z=length*t
            # Front-facing curled petal, with a raised midrib and thin rolled edge.
            y=-cup*sin(pi*t)*(1-.60*s*s)+cup*.65*t*t+cup*.12*cos(5*pi*s)*t
            v.append(tuple(center+Vector((cos(angle)*x+sin(angle)*z,y,-sin(angle)*x+cos(angle)*z))))
    for i in range(NU):
        for j in range(NV):a=i*(NV+1)+j;f.append((a,a+1,a+NV+2,a+NV+1))
    o=mesh(name,v,f,material);m=o.modifiers.new('Petal thin casting','SOLIDIFY');m.thickness=.00015;activate(o);bpy.ops.object.modifier_apply(modifier=m.name);return o

def rose(center,size,gold,colors=None):
    materials=colors or [gold];rng=random.Random(21)
    for layer,count in [(0,9),(1,7),(2,5),(3,4)]:
        length=size*(1-layer*.19)
        for j in range(count):
            angle=2*pi*j/count+layer*.49;offset=Vector((sin(angle)*size*.08,-layer*.0006,cos(angle)*size*.08));petal('Rose_Layered_Curled_Petal',Vector(center)+offset,angle,length,size*.40*(1-layer*.15),materials[(j+layer)%len(materials)],size*.25)
    sphere('Rose_Central_Bud',Vector(center)+Vector((0,-.002,0)),(size*.15,size*.15,size*.20),materials[0])

def flowers(gold):
    family=R['family'];slug=R['id'];z=BH*.94;y=body_point(z,0)[1]-.001
    if family=='beau' and 'narcisse' in slug:
        # Broad scarf folds cross the upper chest; continuous volumetric ribbons.
        for j in range(7):
            pts=[(-H*.20,body_point(BH*.92,0)[1]-.001+j*.00012,BH*.94),(-H*.10,y-.005-j*.0004,BH*.83),(H*.04,y-.004-j*.0002,BH*.77),(H*.21,y+.0005,BH*.73)]
            pts=[(x,yj+(j-3)*.0006,zj+(j-3)*.0007) for x,yj,zj in pts];curve('Narcisse_Scarf_Raised_Fold',catmull(pts),.0009,gold)
        stone=mat('Narcisse blue cabochon',(.002,.06,.35),.12,.055,.42,1.69)
        sphere('Narcisse_Blue_Stone',(-H*.13,y-.007,BH*.86),(H*.051,.003,H*.061),stone)
        torus('Narcisse_Stone_Bezel',(-H*.13,y-.0072,BH*.86),H*.059,.0007,gold,(pi/2,0,0))
    elif 'flower' in slug:
        if family=='beau':colors=[mat('Blue petal',(.006,.12,.30),.38,.15,.15),mat('Cyan petal',(.04,.42,.50),.40,.15,.15)]
        else:colors=[mat('Cream petal',(.9,.72,.43),.12,.27),mat('Ivory petal',(.98,.88,.67),.08,.25)]
        center=(-H*.12,y-.003,BH*.83) if family=='beau' else (H*.085,y-.003,BH*.85)
        for j in range(7):petal('Flower_Edition_Large_Curled_Petal',center,2*pi*j/7,H*.115,H*.052,colors[j%2],H*.025)
        heart=mat('Flower fuchsia heart',(.60,.002,.12),.10,.22) if family=='belle' else colors[0]
        rose(Vector(center)+Vector((0,-.004,0)),H*.045,heart)
        for j in range(20):
            t=2*pi*j/20;curve('Flower_Fine_Stamen',[(center[0],center[1]-.003,center[2]),(center[0]+.004*cos(t),center[1]-.008,center[2]+.004*sin(t))],.00012,heart)
    elif family=='belle':
        if 'rosea' in slug:
            for j,x in enumerate([-.13,0,.13]):
                zz=BH*(.78 if j==1 else .80);yy=body_point(zz,0)[1]-.001;rose((x*H,yy,zz),H*.057,gold)
            pts=[body_point(BH*.79,t) for t in [(-1.1+2.2*k/50) for k in range(51)]];curve('Rosea_Bust_Floral_Garland',[(x,y-.001,z) for x,y,z in pts],.00075,gold)
        elif 'paradise' in slug:
            red=mat('Paradise embroidered coral',(.68,.008,.035),.04,.5);pink=mat('Paradise embroidered pink',(.99,.18,.24),.05,.5);blue=mat('Paradise embroidered blue',(.006,.13,.40),.08,.4)
            for j,x in enumerate([-.11,-.01,.08]):rose((x*H,y-.002,z-.004-(j%2)*.004),H*.045,gold,[red,pink])
            for j in range(5):petal('Paradise_Necklace_Embroidered_Bloom',(H*.13,y,z-.001),j*.5,H*.086,H*.029,blue,.001)
        else:
            for j,x in enumerate([-.105,-.02,.07,.14]):
                zz=BH*(.93 if j%2 else .96);yy=body_point(zz,0)[1]-.001;rose((x*H,yy,zz),H*.042,gold)
            for j in range(10):
                t=2*pi*j/10;pts=[(H*.059*cos(t+s*.18),H*.038*sin(t+s*.18),BH*.96) for s in range(4)];curve('Golden_Rose_Necklace_Link',pts,.0005,gold)

def divine_corset(gold):
    y=body_point(BH*.80,0)[1]-.0006;cupz=BH*.83;cupx=H*.080;radius=H*.074;tipz=BH*.24
    # Pleated triangular couture front, tapering to the characteristic long point.
    v=[];f=[];N=44;L=28
    for i in range(L+1):
        t=i/L;zz=tipz+(cupz-tipz)*t;ww=(H*.17)*(t**.94);yy=(1-t)*(body_point(tipz,0)[1]-.002)+t*y
        for j in range(N+1):
            s=2*j/N-1;xx=ww*s;pleat=.00034*cos(j*pi);v.append((xx,yy-.0010*(1-s*s)+pleat,zz))
    for i in range(L):
        for j in range(N):a=i*(N+1)+j;f.append((a,a+1,a+N+2,a+N+1))
    o=mesh('Divine_Conical_Corset_Pleated_Bodice',v,f,gold);activate(o);m=o.modifiers.new('Corset metal thickness','SOLIDIFY');m.thickness=.0005;bpy.ops.object.modifier_apply(modifier=m.name)
    for j in range(23):
        s=2*j/22-1;pts=[]
        for i in range(30):
                t=.02+.98*i/29;zz=tipz+(cupz-tipz)*t;ww=H*.17*t**.94;yy=(1-t)*(body_point(tipz,0)[1]-.002)+t*y-.0009;pts.append((s*ww,yy-.0009*(1-s*s),zz))
        curve('Divine_Corset_Radiating_Bone',pts,.00030,gold)
    for side in [-1,1]:
        cx=side*cupx
        # Continuous conical cup casting with concentric raised circular ribs.
        vv=[];ff=[];NR=32;NS=96
        for i in range(NR+1):
            r=radius*i/NR;depth=H*.032*(1-i/NR)
            for j in range(NS):a=2*pi*j/NS;vv.append((cx+r*cos(a),y-depth,cupz+r*sin(a)))
        for i in range(NR):
            for j in range(NS):ff.append((i*NS+j,i*NS+(j+1)%NS,(i+1)*NS+(j+1)%NS,(i+1)*NS+j))
        mesh('Divine_Couture_Conical_Cup',vv,ff,gold)
        if 'couture' in R['id']:
            for direction in [-1,1]:
                for k in range(30):
                    pts=[]
                    for j in range(81):
                        t=.07+.93*j/80;rr=radius*t;angle=2*pi*(k/30+direction*.95*t);pts.append((cx+rr*cos(angle),y-H*.032*(1-t)-.0003,cupz+rr*sin(angle)))
                    curve('Couture_Cup_Diagonal_Woven_Braid',pts,.00018,gold)
        else:
            for k in range(1,12):
                rr=radius*k/12;yy=y-H*.032*(1-k/12)-.00015;torus('Divine_Concentric_Cup_Rib',(cx,yy,cupz),rr,.00028,gold,(pi/2,0,0))
        # Lacing and lateral ribs wrap around the body; the rear remains provisional.
        for k in range(18):
            zz=tipz+(cupz-tipz)*(.15+.85*k/17);t=(zz-tipz)/(cupz-tipz);xx=side*H*.17*t;yy=(1-t)*(body_point(tipz,0)[1]-.002)+t*y-.0002
            curve('Divine_Corset_Side_Ladder',[(xx,yy,zz),(xx+side*.0018,yy+.0009,zz+.0007)],.00030,gold)
    if 'couture' in R['id']:
        # Dense woven couture surface, unlike the smooth ribbed classic corset.
        for k in range(70):
            zz=tipz+(cupz-tipz)*(.04+.96*k/69);t=(zz-tipz)/(cupz-tipz);ww=H*.17*t
            yy=(1-t)*(body_point(tipz,0)[1]-.002)+t*y-.001
            pts=[(s*ww,yy-.0004*sin(j*pi/2),zz+.00025*cos(j*pi/2)) for j,s in enumerate([-1+2*i/36 for i in range(37)])]
            curve('Couture_Woven_Cross_Thread',pts,.00017,gold)

def plaque(folder,gold):
    region=R['plaque_region'];x0,y0,x1,y1=R['reference_bbox_px'];ph=(region[3]-region[1])*H;pw=(region[2]-region[0])*(x1-x0)/(y1-y0)*H
    z=(1-(region[1]+region[3])/2)*H;y=body_point(z,0)[1]-.00035
    box('SCANDAL_Raised_Plaque',(0,y,z),(pw,.00075,ph),gold,.00035)
    # Only the physical front plaque artwork, never the full bottle photograph.
    m=mat('Official reference plaque artwork',(1,1,1),.45,.22);n=m.node_tree.nodes.new('ShaderNodeTexImage');n.image=bpy.data.images.load(str(ROOT/R['plaque_crop']));m.node_tree.links.new(n.outputs['Color'],m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
    v=[(-pw/2,y-.00043,z-ph/2),(pw/2,y-.00043,z-ph/2),(pw/2,y-.00043,z+ph/2),(-pw/2,y-.00043,z+ph/2)];o=mesh('Exact_Reference_Front_Plaque_Print',v,[(0,1,2,3)],m,False);uv=o.data.uv_layers.new()
    for loop in o.data.loops:uv.data[loop.index].uv=[(0,0),(1,0),(1,1),(0,1)][loop.vertex_index]

def setup_materials():
    family=R['family'];slug=R['id'];tint=(.58,.85,.93);frost=.035
    if family=='male':
        tint=(.10,.54,.66)
        if 'ultra' in slug:tint=(.015,.06,.38)
        if 'in_blue' in slug:tint=(.005,.18,.55)
        if slug.startswith('le_male_eau'):frost=.19
    if family=='beau':
        tint=(.12,.68,.76)
        if 'paradise' in slug:tint=(.49,.69,.20)
        if 'narcisse' in slug:tint=(.18,.50,.84)
    if family in ('belle','classique'):tint=(.92,.09,.25) if family=='belle' else (1,.58,.27)
    if 'paradise' in slug and family=='belle':tint=(.01,.62,.65)
    if 'flower' in slug and family=='belle':tint=(1,.27,.035)
    if family=='divine':
        tint=(1,.95,.63)
        if 'le_parfum' in slug:tint=(1,.87,.35)
        if 'elixir' in slug:tint=(.72,.51,.25)
        if 'couture' in slug:tint=(1,.47,.40)
    if family.startswith('scandal'):
        tint=(.45,.46,.55) if family=='scandal_homme' else (.98,.69,.75)
        if 'le_parfum' in slug:tint=(.008,.008,.015) if family=='scandal_homme' else (.78,.015,.02)
        if 'absolu' in slug:tint=(1,.89,.50)
        if 'intense' in slug and 'le_parfum' not in slug:tint=(.01,.022,.065) if family=='scandal_homme' else (.19,.002,.04)
        if 'elixir' in slug:tint=(1,.64,.26)
    gold=mat('Polished warm gold plating',(.73,.49,.16),.97,.12)
    if family=='classique' or (family=='male' and not any(x in slug for x in ['elixir','le_parfum'])):gold=mat('Polished silver hardware',(.62,.66,.70),.97,.17)
    dark=mat('Black inner polymer',(.008,.009,.011),0,.33)
    body=glass('Bottle optical glass',tint,frost,12 if family=='male' else 0)
    if family=='divine':
        p=body.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(.99,.87,.51,1)
        if 'le_parfum' in slug:p.inputs['Base Color'].default_value=(.94,.59,.18,1)
        if 'elixir' in slug:p.inputs['Base Color'].default_value=(.34,.14,.045,1)
        if 'couture' in slug:p.inputs['Base Color'].default_value=(.97,.42,.45,1)
    if family=='male' and slug.startswith('le_male_eau'):
        p=body.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(.10,.43,.48,1);p.inputs['Transmission Weight'].default_value=.80
    if family=='male' and ('le_parfum' in slug or 'fleur' in slug):body=mat('Matte opaque bottle lacquer',(.008,.009,.010) if 'le_parfum' in slug else (.86,.88,.89),.04,.28)
    if family=='male' and 'elixir' in slug:body=mat('Elixir copper gold bottle',(.73,.40,.10),.94,.19)
    if family=='male' and 'ultra' in slug:body=mat('Ultra Male midnight satin blue',(.004,.016,.075),.05,.27)
    if family=='male' and 'in_blue' in slug:
        p=body.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(.08,.24,.48,1);p.inputs['Metallic'].default_value=.12;p.inputs['Transmission Weight'].default_value=.86
    if family=='beau':
        color=(.10,.50,.54)
        if 'paradise' in slug:color=(.49,.66,.19)
        if 'narcisse' in slug:color=(.22,.46,.68)
        if 'flower' in slug:color=(.08,.48,.50)
        p=body.node_tree.nodes.get('Principled BSDF');n=body.node_tree.nodes;link=body.node_tree.links;coord=n.new('ShaderNodeTexCoord');sep=n.new('ShaderNodeSeparateXYZ');ramp=n.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].position=.035;ramp.color_ramp.elements[0].color=(1,1,1,1);ramp.color_ramp.elements[1].position=.16;ramp.color_ramp.elements[1].color=(*color,1)
        link.new(coord.outputs['Generated'],sep.inputs[0]);link.new(sep.outputs['Z'],ramp.inputs[0]);link.new(ramp.outputs[0],p.inputs['Base Color'])
    if family=='belle':
        p=body.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(.86,.18,.34,1)
        if 'paradise' in slug:p.inputs['Base Color'].default_value=(.06,.57,.59,1)
        if 'flower' in slug:p.inputs['Base Color'].default_value=(.98,.38,.10,1)
        # Keep the heavy transparent heel below the colored appearance region.
        n=body.node_tree.nodes;link=body.node_tree.links;coord=n.new('ShaderNodeTexCoord');sep=n.new('ShaderNodeSeparateXYZ');ramp=n.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].position=.04;ramp.color_ramp.elements[0].color=(1,1,1,1);ramp.color_ramp.elements[1].position=.16;ramp.color_ramp.elements[1].color=p.inputs['Base Color'].default_value
        link.new(coord.outputs['Generated'],sep.inputs[0]);link.new(sep.outputs['Z'],ramp.inputs[0]);link.new(ramp.outputs[0],p.inputs['Base Color'])
    if family=='classique':
        body=glass('Classique satin peach glass',tint,.19,5);p=body.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(.91,.65,.52,1);p.inputs['Transmission Weight'].default_value=.76
        if R.get('garment_mask'):
            n=body.node_tree.nodes;link=body.node_tree.links;base=n.get('Principled BSDF');out=n.get('Material Output');tex=n.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(ROOT/R['garment_mask']));tex.image.colorspace_settings.name='Non-Color'
            coords=n.new('ShaderNodeTexCoord');sep=n.new('ShaderNodeSeparateXYZ');combine=n.new('ShaderNodeCombineXYZ');link.new(coords.outputs['Generated'],sep.inputs[0]);link.new(sep.outputs['X'],combine.inputs['X']);link.new(sep.outputs['Z'],combine.inputs['Y']);link.new(combine.outputs[0],tex.inputs['Vector'])
            paint=n.new('ShaderNodeBsdfPrincipled');paint.inputs['Base Color'].default_value=(.27,.001,.027,1);paint.inputs['Roughness'].default_value=.19;paint.inputs['Coat Weight'].default_value=.35;mix=n.new('ShaderNodeMixShader');link.new(tex.outputs['Color'],mix.inputs[0]);link.new(base.outputs[0],mix.inputs[1]);link.new(paint.outputs[0],mix.inputs[2]);link.new(mix.outputs[0],out.inputs['Surface'])
    density={'male':160,'belle':90,'divine':90,'classique':60,'scandal':65,'scandal_homme':65,'beau':180}[family]
    liquid=glass('Perfume liquid / artistic color',tint,.012,density)
    liquid.node_tree.nodes.get('Principled BSDF').inputs['IOR'].default_value=1.36
    gradient=None
    if family=='beau' and 'le_parfum' in slug:gradient=(False,(.002,.007,.010),.40,.84)
    if family=='belle' and 'le_parfum' in slug:gradient=(True,(.003,.006,.004),.12,.58)
    if family=='scandal_homme' and 'le_parfum' in slug:gradient=(False,(.004,.004,.006),.13,.26)
    if family.startswith('scandal') and 'intense' in slug and 'le_parfum' not in slug:gradient=(False,(.003,.008,.020) if family=='scandal_homme' else (.045,.001,.013),.05,.22)
    if gradient:
        invert,color,start,end=gradient;n=body.node_tree.nodes;link=body.node_tree.links;out=n.get('Material Output');base=n.get('Principled BSDF')
        coord=n.new('ShaderNodeTexCoord');sep=n.new('ShaderNodeSeparateXYZ');ramp=n.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].position=start;ramp.color_ramp.elements[1].position=end
        if invert:ramp.color_ramp.elements[0].color=(1,1,1,1);ramp.color_ramp.elements[1].color=(0,0,0,1)
        coat=n.new('ShaderNodeBsdfPrincipled');coat.inputs['Base Color'].default_value=(*color,1);coat.inputs['Roughness'].default_value=.15;coat.inputs['Metallic'].default_value=.15;mix=n.new('ShaderNodeMixShader')
        link.new(coord.outputs['Generated'],sep.inputs[0]);link.new(sep.outputs['Z'],ramp.inputs[0]);link.new(ramp.outputs[0],mix.inputs[0]);link.new(base.outputs[0],mix.inputs[1]);link.new(coat.outputs[0],mix.inputs[2]);link.new(mix.outputs[0],out.inputs['Surface'])
    return body,liquid,gold,dark

def stripes(body,gold):
    slug=R['id'];family=R['family'];N=128;L=181
    if family!='male' or 'fleur' in slug:return
    if 'elixir' in slug:
        stripe=mat('Elixir dark amber sailor stripe',(.012,.005,.002),.08,.18)
        if 'absolu' in slug:stripe=mat('Absolu tonal polished gold stripe',(.51,.27,.06),.96,.13)
    elif 'le_parfum' in slug:stripe=mat('Gloss black sailor stripe',(.017,.018,.021),.20,.10)
    elif 'ultra' in slug or 'in_blue' in slug:stripe=mat('Black sailor stripe',(.008,.009,.015),.05,.18)
    else:stripe=mat('Pale blue sailor shirt print',(.17,.41,.43),.02,.28)
    body.data.materials.append(stripe)
    for face in body.data.polygons[:(L-1)*N]:
        zz=sum(body.data.vertices[i].co.z for i in face.vertices)/len(face.vertices);u=zz/BH
        if .385<u<.855 and ((u-.385)/.061)%1<.48:face.material_index=1
    if 'elixir' in slug:
        n=body.data.materials[0].node_tree.nodes;links=body.data.materials[0].node_tree.links;wave=n.new('ShaderNodeTexWave');wave.bands_direction='Z';wave.inputs['Scale'].default_value=45
        bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.25;bump.inputs['Distance'].default_value=.000025;links.new(wave.outputs['Color'],bump.inputs['Height']);links.new(bump.outputs['Normal'],n.get('Principled BSDF').inputs['Normal'])

def preview_rig():
    scene=bpy.context.scene;target=Vector((0,0,H*.48));floor=mat('Warm white photography sweep',(.77,.75,.71),0,.5)
    o=box('STUDIO_FLOOR',(0,0,-.003),(8,8,.005),floor,0);o.hide_set(True)
    bpy.ops.object.camera_add(location=(H*.95,-H*3.1,H*1.0));cam=bpy.context.object;cam.name='CAMERA_HERO';cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=H*1.24;cam.data.clip_start=.001;cam.data.clip_end=10;scene.camera=cam;cam.hide_set(True)
    # Long rectangular cards define glass walls and curved gold highlights.
    for name,loc,power,size,size_y in [('Key',(-H*.9,-H*1.2,H*1.4),2,H*.28,H*2.0),('Strip right',(H*.9,-H*.4,H),1.6,H*.12,H*1.8),('Back rim',(H*.3,H*.8,H*1.3),3,H*.6,H*1.7),('Top',(-H*.1,0,H*1.9),1,H*.5,H*.5)]:
        bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object;o.name='STUDIO_'+name;o.data.energy=power;o.data.shape='RECTANGLE';o.data.size=size;o.data.size_y=size_y;o.rotation_euler=(target-o.location).to_track_quat('-Z','Y').to_euler();o.hide_set(True)
    black=mat('Studio black reflection flags',(.002,.002,.002),0,.7)
    for side in [-1,1]:
        o=box('STUDIO_BLACK_FLAG',(side*H*.85,H*.18,H*.70),(H*.26,.002,H*1.4),black,0);o.hide_set(True)
    scene.world=bpy.data.worlds.new('Neutral studio environment');scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.65,.68,.73,1);scene.world.node_tree.nodes['Background'].inputs[1].default_value=.09
    scene.render.engine='CYCLES';scene.cycles.samples=A.samples;scene.cycles.use_denoising=True;scene.cycles.max_bounces=16;scene.cycles.transmission_bounces=12
    scene.render.resolution_x=720;scene.render.resolution_y=900;scene.render.resolution_percentage=100;scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=-.25
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                area.spaces.active.clip_start=.0001;area.spaces.active.clip_end=100;area.spaces.active.region_3d.view_location=target;area.spaces.active.region_3d.view_distance=H*2.2;area.spaces.active.region_3d.view_rotation=cam.rotation_euler.to_quaternion();area.spaces.active.shading.type='MATERIAL'

def animate(act,closure):
    scene=bpy.context.scene;scene.render.fps=60;scene.frame_start=1;scene.frame_end=180
    scene.timeline_markers.new('ASSEMBLED',frame=1);scene.timeline_markers.new('CLOSURE REMOVED',frame=55);scene.timeline_markers.new('PRESS DEMO - NO CALIBRATED MIST',frame=95)
    base=closure.location.copy()
    for frame,delta in [(1,Vector((0,0,0))),(20,Vector((0,0,0))),(55,Vector((.05,0,.06))),(180,Vector((.05,0,.06)))]:closure.location=base+delta;closure.keyframe_insert(data_path='location',frame=frame)
    base=act.location.copy()
    for frame,d in [(1,0),(EVENT['press_start'],0),(EVENT['full_stroke'],-.0014),(EVENT['release'],-.0014),(EVENT['returned'],0),(180,0)]:act.location=base+Vector((0,0,d));act.keyframe_insert(data_path='location',frame=frame)
    closure['removal_mechanism']='Artist provisional clearance, not verified engineering';act['preview_stroke_m']=.0014;act['measured_stroke_m']='UNKNOWN'
    scene['spray_status']='Artistic spray preview, NOT calibrated to the product. Actual dose, cone, droplet distribution and velocity remain unknown.'
    scene.frame_set(1)

def spray_demo(emitter):
    """One mesh, representative scattering particles. Deliberately not a physical solver.

    Artist settings describe screen appearance, not installed pump measurements.
    No depletion or real-world wear event is implied. Excluded from static OBJ.
    """
    rng=random.Random(int(hashlib.sha256(R['id'].encode()).hexdigest()[:8],16));count=1500
    family=R['family'];half_angle={'male':.20,'beau':.23,'belle':.26,'divine':.25,'classique':.25,'scandal':.23,'scandal_homme':.24}[family]
    bpy.context.view_layer.update();origin=emitter.matrix_world.translation.copy()-Vector((0,0,.0014));particles=[]
    for _ in range(count):
        birth=rng.uniform(EVENT['full_stroke'],EVENT['emission_end']);angle=rng.random()*2*pi;spread=half_angle*sqrt(rng.random());speed=rng.uniform(1.3,2.8)
        velocity=Vector((sin(spread)*cos(angle)*speed,-cos(spread)*speed,sin(spread)*sin(angle)*speed));radius=rng.uniform(.000055,.00013)
        particles.append((birth,velocity,radius,rng.uniform(7,11),rng.uniform(.24,.40)))
    offsets=[Vector((1,1,1)),Vector((-1,-1,1)),Vector((-1,1,-1)),Vector((1,-1,-1))];v=[tuple(origin) for _ in range(count*4)];f=[]
    for i in range(count):a=i*4;f.extend([(a,a+2,a+1),(a,a+1,a+3),(a,a+3,a+2),(a+1,a+2,a+3)])
    droplet=mat('Representative optical spray scattering',(.76,.84,.88),0,.15,.72,1.33)
    o=mesh('SPRAY_PREVIEW_ARTISTIC_NOT_MEASURED',v,f,droplet);o.shape_key_add(name='Idle')
    for frame in range(95,147,3):
        key=o.shape_key_add(name=f'Plume_{frame}');key.value=0
        for i,(birth,velocity,radius,drag,lifetime) in enumerate(particles):
            age=(frame-birth)/60;active=0<age<lifetime;fade=max(0,1-age/lifetime) if active else 0
            distance=(1-exp(-drag*max(age,0)))/drag;pos=origin+velocity*distance+Vector((.002*sin(i*.7+age*12)*max(age,0),0,-.5*9.81*max(age,0)**2*.14))
            if not active:pos=origin
            for k,off in enumerate(offsets):key.data[i*4+k].co=pos+off*radius*fade
        key.keyframe_insert(data_path='value',frame=frame-3);key.value=1;key.keyframe_insert(data_path='value',frame=frame);key.value=0;key.keyframe_insert(data_path='value',frame=frame+3)
    for frame,hidden in [(1,True),(94,True),(95,False),(146,False),(148,True),(180,True)]:
        o.hide_render=hidden;o.hide_viewport=hidden;o.keyframe_insert(data_path='hide_render',frame=frame);o.keyframe_insert(data_path='hide_viewport',frame=frame)
    o['status']='ARTISTIC PREVIEW ONLY. Representative mesh sizes are not measured droplet diameters.';o['preview_particle_count']=count;o['preview_half_angle_radians']=half_angle;o['physical_dose_ml']='UNKNOWN';o['physical_droplet_distribution']='UNKNOWN'
    bpy.context.scene.frame_set(1)
    return o

def export_obj(path,objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        if o.type=='MESH':o.select_set(True)
    bpy.ops.wm.obj_export(filepath=str(path),export_selected_objects=True,export_materials=True,export_object_groups=False,path_mode='COPY',global_scale=100.0,forward_axis='NEGATIVE_Z',up_axis='Y')

def build(item):
    global R,H,BH,COL
    R=item;H=R['artist_settings']['overall_height_m'];BH=R['artist_settings']['body_height_m'];slug=R['id'];folder=OUT/slug;folder.mkdir(exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True);scene=bpy.context.scene;scene.name=R['title'];scene.unit_settings.system='METRIC';scene.unit_settings.scale_length=1;scene.unit_settings.length_unit='CENTIMETERS'
    COL=bpy.data.collections.new('PRODUCT - '+slug);scene.collection.children.link(COL)
    bodymat,fluidmat,gold,dark=setup_materials();body=bottle_shell(bodymat);stripes(body,gold)
    fill=BH*(.84 if R['family'] not in ('scandal','scandal_homme') else .91)
    bottom=R['artist_settings']['heavy_base_m']+.0004
    fluid=loft_surface('Liquid_Meniscus_Headspace', [bottom+(fill-bottom)*i/130 for i in range(131)],.0022,fluidmat)
    # An honest hidden dip tube preview; exact pump internals are unavailable.
    tube=glass('Dip tube translucent polymer',(.9,.9,.9),.14,0);curve('Dip_Tube_Provisional',catmull([(.002,0,R['artist_settings']['heavy_base_m']+.002),(.001,0,BH*.35),(0,0,BH*.72),(0,0,BH+.002)]),.00032,tube)
    act,emitter,closure=hardware(gold,dark)
    family=R['family']
    if family=='scandal_homme':crown(closure,gold,dark)
    elif family=='scandal':legs(closure,gold,dark)
    elif family=='beau':
        if 'narcisse' in slug or 'flower' in slug:flowers(gold)
        else:leaf_gold(gold,'paradise' in slug)
    elif family=='belle':flowers(gold)
    elif family=='divine':divine_corset(gold)
    if family.startswith('scandal'):plaque(folder,gold)
    if slug.startswith('fleur'):
        cz=H*.655;yy=body_point(cz,0)[1]-.0012;size=.0058
        cyl('Fleur_Chest_Medallion',size,.0006,(0,yy,cz),mat('Fleur white medallion',(.82,.82,.80),.05,.35),(pi/2,0,0))
        ink=mat('Fleur original medallion ink',(.008,.008,.008),0,.4);tex=ink.node_tree.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(ROOT/R['medallion_ink']));ink.node_tree.links.new(tex.outputs['Alpha'],ink.node_tree.nodes.get('Principled BSDF').inputs['Alpha'])
        o=mesh('Fleur_Reference_Medallion_Lettering',[(-size,yy-.00032,cz-size),(size,yy-.00032,cz-size),(size,yy-.00032,cz+size),(-size,yy-.00032,cz+size)],[(0,1,2,3)],ink,False);uv=o.data.uv_layers.new()
        for loop in o.data.loops:uv.data[loop.index].uv=[(0,0),(1,0),(1,1),(0,1)][loop.vertex_index]
        cord=mat('Fleur woven white cord',(.69,.70,.68),0,.42)
        for side in [-1,1]:
            for strand in range(3):
                pts=[]
                for j in range(361):
                    t=j/360;zz=cz-.020+(BH-cz+.020)*t;angle=2*pi*(24*t+strand/3);x=side*.00064+.00030*cos(angle);y=body_point(zz,0)[1]-.00075+.00030*sin(angle);pts.append((x,y,zz))
                curve('Fleur_Braided_Neck_Cord',pts,.00018,cord)
    animate(act,closure)
    # Operators create in the scene's current collection; move every product part into PRODUCT.
    products=[o for o in scene.objects]
    for o in products:
        if o.name not in COL.objects:
            for old in list(o.users_collection):old.objects.unlink(o)
            COL.objects.link(o)
        o['product_id']=slug
    export_obj(folder/f'{slug}.obj',products)
    scene.frame_set(55);export_obj(folder/f'{slug}_closure_removed.obj',products);scene.frame_set(1)
    spray=spray_demo(emitter)
    assembly=empty('BOTTLE_ASSEMBLY_MOVE_THIS',(0,0,0))
    for o in products+[spray]:
        if o.parent is None:parent(o,assembly)
    preview_rig();activate(body);scene['source_product_page']=R['url'];scene['scale_status']=R['artist_settings']['scale_status'];scene['model_revision']='JPG reference study v1'
    bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(folder/f'{slug}.blend'))
    spec={k:v for k,v in R.items() if k not in ('profile',)};spec['outputs']={'blend':f'{slug}.blend','obj_assembled':f'{slug}.obj','obj_closure_removed':f'{slug}_closure_removed.obj','obj_units':'centimetres; Y up, -Z forward, Blender default OBJ import orientation','blend_units':'metres, metric display','spray_preview':'1500 representative tetrahedral scattering proxies; shape-key animation; artistic, not physical calibration'};spec['known_appearance_limits']=['Front profile traced; sculptural depth and back are inferred.','Gold and glass shader values are artist selected.','Flowers, leaf veins, scarf folds, cup details and crown seal are approximate reconstructions.','OBJ cannot preserve Blender transmission/absorption nodes, hierarchy, animation or spray.','Actuation preview and emitter are not an exact product-specific plume.']
    (folder/'specification.json').write_text(json.dumps(spec,indent=2),encoding='utf-8')
    if A.render:
        prefs=bpy.context.preferences.addons['cycles'].preferences;prefs.compute_device_type='OPTIX';prefs.refresh_devices()
        for d in prefs.devices:d.use=d.type=='OPTIX'
        if any(d.type=='OPTIX' for d in prefs.devices):scene.cycles.device='GPU'
        scene.render.filepath=str(folder/'preview.png');bpy.ops.render.render(write_still=True)
    print('JPG_BUILD_COMPLETE',slug,len(products),flush=True)

prototypes=['le_male_eau_de_toilette','le_male_elixir_parfum','le_beau_eau_de_toilette','la_belle_eau_de_parfum','scandal_pour_homme_eau_de_toilette','scandal_eau_de_parfum','gaultier_divine_eau_de_parfum']
for item in CAT:
    if A.only and item['id'] not in A.only.split(','):continue
    if A.prototypes and item['id'] not in prototypes:continue
    if A.resume and (OUT/item['id']/f"{item['id']}.blend").exists():continue
    build(item)
print('JPG_BATCH_COMPLETE',flush=True)
