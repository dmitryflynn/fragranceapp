"""Assemble an offline Blender scene library and a local preview catalog."""
import argparse,html,json,sys
from pathlib import Path
import bpy
from mathutils import Vector

p=argparse.ArgumentParser();p.add_argument('--root',type=Path,required=True);a=p.parse_args(sys.argv[sys.argv.index('--')+1:]);root=a.root;c=json.loads((root/'RESEARCH/analyzed.json').read_text())
if (root/'STATUS_NOT_APPROVED.txt').exists():raise RuntimeError('The user rejected the batch likeness. Resolve the visual failure before packaging this as a collection.')
bpy.ops.wm.read_factory_settings(use_empty=True);blank=bpy.context.scene;scenes=[]
for r in c:
    f=root/'MODELS'/r['id']/f"{r['id']}.blend"
    with bpy.data.libraries.load(str(f),link=False) as (src,dst):dst.scenes=src.scenes
    loaded=dst.scenes[0];loaded.name=r['title'];loaded.frame_set(1);scenes.append(loaded)
bpy.context.window.scene=scenes[0];bpy.data.scenes.remove(blank);target=Vector((0,0,.075))
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active;space.clip_start=.0001;space.clip_end=100;space.region_3d.view_distance=.33;space.region_3d.view_location=target;space.region_3d.view_rotation=scenes[0].camera.rotation_euler.to_quaternion();space.shading.type='MATERIAL'
bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(root/'START_HERE_JPG_COLLECTION.blend'))
cards=[]
for r in c:
    slug=r['id'];base='MODELS/'+slug+'/';cards.append(f'<article><a href="{base+slug}.blend"><img loading="lazy" src="{base}preview.png" alt="{html.escape(r["title"])} model preview"></a><h2>{html.escape(r["title"])}</h2><p>{r["nominal_volume_ml"]} mL reference · {html.escape(r["closure_kind"].replace("_"," "))}</p><nav><a href="{base+slug}.blend">Blender</a><a href="{base+slug}.obj">OBJ</a><a href="{base+slug}_closure_removed.obj">Closure removed OBJ</a><a href="{base}specification.json">Evidence/specs</a><a href="{html.escape(r["url"])}">Official reference</a></nav></article>')
page='''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>JPG Bottle Library</title><style>body{margin:0;background:#eeeae4;color:#242320;font:16px system-ui}header{padding:50px 5vw;max-width:1000px}h1{font:42px Georgia;margin:0 0 15px}header p{line-height:1.7;max-width:850px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:22px;padding:0 5vw 50px}article{background:#faf9f6;padding-bottom:24px}img{width:100%;aspect-ratio:4/5;object-fit:cover}h2,p,nav{margin:15px 20px}h2{font:22px Georgia}article p{font-size:12px;color:#68645c}nav{display:flex;flex-wrap:wrap;gap:12px}a{color:#242320;text-underline-offset:4px;font-size:13px}</style><header><h1>Jean Paul Gaultier · Bottle studies</h1><p>33 current full-size fragrance/concentration references across the agreed lines, researched against the official US and worldwide catalog on 21 November 2026. Open <a href="START_HERE_JPG_COLLECTION.blend">the Blender collection</a> and choose a fragrance from Blender’s scene selector.</p><p>These are reference-informed reconstructions, with inferred depth, decoration and hidden parts. Physical dimensions and spray behavior have not been calibrated. The native Blender scenes preserve glass, gold, animation and the labeled artistic spray preview. OBJ files use centimetres and contain static named parts; keep each OBJ beside its MTL and image files.</p></header><main class="grid">'''+''.join(cards)+'</main></html>'
(root/'BROWSE_MODELS.html').write_text(page,encoding='utf-8');print('JPG_LIBRARY_COMPLETE',len(scenes),flush=True)
