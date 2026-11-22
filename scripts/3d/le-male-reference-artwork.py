"""Conforming ink-only UV artwork from observed edges, with no photo shading.

The current front projection is supported by the selected official image.
The reverse wrap is an explicit reconstruction assumption until a matching
modern back reference is available. Source RGB is never projected as lighting.
"""
import json
from pathlib import Path

def prepare_artwork(root, out):
    import numpy as np
    from PIL import Image, ImageDraw
    out.mkdir(parents=True, exist_ok=True)
    evidence=json.loads((root/'RESEARCH/contour_research/printed_band_contours.json').read_text())
    W,H=1120,1400
    xs=np.arange(W)
    supersample=4
    mask=Image.new('L',(W*supersample,H*supersample),0);draw=ImageDraw.Draw(mask)
    fit=[]
    for k,band in enumerate(evidence['bands']):
        points=np.asarray(band['samples_px'],dtype=float)
        # Optical highlights corrupt the extreme cutout boundary; fit the
        # inspected interior, then continue the graphic around the outer edge.
        points=points[(points[:,0]>=380)&(points[:,0]<=750)]
        edges=[]
        for col in [1,2]:
            active=points.copy()
            for iteration in range(3):
                coefficients=np.polynomial.polynomial.polyfit((active[:,0]-565)/260,active[:,col],3)
                residual=np.abs(np.polynomial.polynomial.polyval((active[:,0]-565)/260,coefficients)-active[:,col])
                keep=residual<max(2.5,float(np.median(residual))*3)
                if keep.sum()<12:break
                active=active[keep]
            values=np.polynomial.polynomial.polyval((xs-565)/260,coefficients)
            if k==0 and col==1:values=np.clip(values,490,505)
            edges.append(values)
        top,bottom=edges
        polygon=[(int(x*supersample),float(y*supersample)) for x,y in zip(xs,top)]+[(int(x*supersample),float(y*supersample)) for x,y in zip(xs[::-1],bottom[::-1])]
        draw.polygon(polygon,fill=255)
        fit.append({'band':k+1,'method':'Cubic ink-boundary curve fitted to inspected source observations; extrapolated wrap is unverified'})
    mask=mask.resize((W*2,H*2),Image.Resampling.LANCZOS)
    mask_path=out/'LE_MALE_INK_MASK.png';mask.save(mask_path)
    amount=np.asarray(mask,dtype=float)/255
    def encode(linear):return np.where(linear<=.0031308,linear*12.92,1.055*linear**(1/2.4)-.055)
    blue=encode(np.array([.028,.17,.20]));pale=encode(np.array([.47,.67,.69]))
    rgb=np.clip((blue[None,None,:]*(1-amount[:,:,None])+pale[None,None,:]*amount[:,:,None])*255,0,255).astype('uint8')
    colour_path=out/'LE_MALE_FLAT_INK_COLOUR.png';Image.fromarray(rgb).save(colour_path)
    (out/'artwork-evidence.json').write_text(json.dumps({'source':evidence['source_page'],'source_hash':evidence['source_sha256'],'fit':fit,'camera_registration':'Uniform projected-height scale, no nonuniform image stretching','rear_wrap':'unverified inferred continuation','albedo':'Flat artist colours, no source photo illumination'},indent=2),encoding='utf-8')


def apply_reference_artwork(root, out, body, camera, product_id):
    import bpy
    from mathutils import Vector
    colour_path=out/'LE_MALE_FLAT_INK_COLOUR.png';mask_path=out/'LE_MALE_INK_MASK.png'

    # Register UVs in the actual source camera frame. Only binary ink/albedo
    # colours are used, never the product photograph's highlights or shadows.
    bpy.context.view_layer.update()
    inverse=camera.matrix_world.inverted();products=[o for o in bpy.context.scene.objects if o.type=='MESH' and o.get('product_id')==product_id]
    vs=[inverse@(o.matrix_world@vertex.co) for o in products for vertex in o.data.vertices]
    low,high=min(v.y for v in vs),max(v.y for v in vs)
    scale=1189/(high-low)
    fit=json.loads((Path(__file__).resolve().parents[2]/'docs/3d/jpg/le-male-projection-fit.json').read_text())
    head=bpy.data.objects['Actuator_PRESS'];head_projected=inverse@head.matrix_world.translation
    source_x_origin=fit['source_head_axis_px']-head_projected.x*scale
    uv=body.data.uv_layers.active or body.data.uv_layers.new(name='Observed ink contours')
    for loop in body.data.loops:
        if loop.vertex_index>=181*128:
            uv.data[loop.index].uv=(0,0)
            continue
        world=body.matrix_world@body.data.vertices[loop.vertex_index].co
        pos=inverse@world
        pixel_x=source_x_origin+pos.x*scale;pixel_y=1373-(pos.y-low)*scale
        uv.data[loop.index].uv=(pixel_x/1120,1-pixel_y/1400)

    material=body.data.materials[0];nodes=material.node_tree.nodes;links=material.node_tree.links;shader=nodes.get('Principled BSDF')
    colour=nodes.new('ShaderNodeTexImage');colour.name='Ink only albedo / no photographed lighting';colour.image=bpy.data.images.load(str(colour_path));colour.image.pack()
    matte=nodes.new('ShaderNodeTexImage');matte.name='Observed ink coverage';matte.image=bpy.data.images.load(str(mask_path));matte.image.colorspace_settings.name='Non-Color';matte.image.pack()
    links.new(colour.outputs['Color'],shader.inputs['Base Color'])
    inverse_mask=nodes.new('ShaderNodeMath');inverse_mask.operation='SUBTRACT';inverse_mask.inputs[0].default_value=1;links.new(matte.outputs['Color'],inverse_mask.inputs[1])
    transmission=nodes.new('ShaderNodeMath');transmission.operation='MULTIPLY';transmission.inputs[1].default_value=.65;links.new(inverse_mask.outputs[0],transmission.inputs[0]);links.new(transmission.outputs[0],shader.inputs['Transmission Weight'])
    roughness=nodes.new('ShaderNodeMapRange');roughness.inputs['From Min'].default_value=0;roughness.inputs['From Max'].default_value=1;roughness.inputs['To Min'].default_value=.60;roughness.inputs['To Max'].default_value=.52;links.new(matte.outputs['Color'],roughness.inputs['Value']);links.new(roughness.outputs[0],shader.inputs['Roughness'])
    shader.inputs['Coat Weight'].default_value=0
    for polygon in body.data.polygons:polygon.material_index=0
    body['artwork_evidence']='Curved ink-only coverage traced from selected current official front image. Rear wrap inferred. No photograph shading baked onto geometry.'


if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser();parser.add_argument('--root',type=Path,required=True);args=parser.parse_args()
    prepare_artwork(args.root,args.root/'REFINEMENT/LE_MALE_LIKENESS')
