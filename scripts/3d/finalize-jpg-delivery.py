"""Package validated local artifacts. Does not publish catalog imagery or assets."""
import argparse,hashlib,html,json,shutil,textwrap,zipfile
from pathlib import Path
from PIL import Image,ImageOps,ImageDraw

p=argparse.ArgumentParser();p.add_argument('--root',type=Path,default=Path.home()/'Downloads/JPG_Bottle_Models_2026-11-21');p.add_argument('--zip',action='store_true');a=p.parse_args();root=a.root.resolve();repo=Path(__file__).resolve().parents[2]
catalog=json.loads((root/'RESEARCH/analyzed.json').read_text());v=json.loads((root/'technical-validation.json').read_text())
if len(v)!=len(catalog) or not all(r['technical_pass'] for r in v):raise RuntimeError('Full final technical validation is required')
if (root/'STATUS_NOT_APPROVED.txt').exists():raise RuntimeError('The rejected batch must not be packaged as a completed deliverable')
assert (root/'START_HERE_JPG_COLLECTION.blend').exists(),'Build the scene library first'
for r in catalog:
    folder=root/'MODELS'/r['id'];specpath=folder/'specification.json';spec=json.loads(specpath.read_text());spec['group']=r['family'];specpath.write_text(json.dumps(spec,indent=2),encoding='utf-8')
    assert (folder/'preview.png').exists()
for old in list((root/'MODELS').glob('*/*.blend1'))+[root/'START_HERE_JPG_COLLECTION.blend1',root/'RESEARCH/prototype_sheet.jpg']:
    if old.exists():
        assert old.resolve().is_relative_to(root);old.unlink()
for start in range(0,len(catalog),8):
    page=Image.new('RGB',(1600,1040),'#eeeae4');draw=ImageDraw.Draw(page)
    for j,r in enumerate(catalog[start:start+8]):
        im=ImageOps.contain(Image.open(root/'MODELS'/r['id']/'preview.png').convert('RGB'),(400,465));x=j%4*400;y=j//4*520;page.paste(im,(x+(400-im.width)//2,y));draw.multiline_text((x+15,y+470),'\n'.join(textwrap.wrap(r['title'],42)),fill='#242320',spacing=4)
    page.save(root/f'PREVIEW_{start//8+1:02d}.jpg',quality=93)
quick='''JEAN PAUL GAULTIER — 33 BOTTLE STUDIES

1. OPEN START_HERE_JPG_COLLECTION.blend directly in Blender 5.2 or newer.
   Choose a fragrance using the scene selector in Blender's top bar.
   For a lighter file, open the individual .blend under MODELS instead.
2. Orbit with the middle mouse button; scroll to zoom. Native scenes are framed
   close to the bottle. If needed, select the bottle and use View > Frame Selected.
3. To move the entire bottle, select BOTTLE_ASSEMBLY_MOVE_THIS in the Outliner.
   CLOSURE_REMOVE_CAP or CLOSURE_REMOVE_LOCKING_CLIP controls the removable part.
   The actuator is a separate object. JPG torso closures are generally clips,
   rather than full covers over the sprayer. Classique locking parts are provisional.
4. Timeline: 1 assembled, 55 closure removed, 95 full press, 104 artistic mist,
   122 released, 148 mist stopped. Space plays the demonstration.
5. Use Material Preview for fast orbiting; F12 renders the supplied studio view.
   The native .blend preserves the glass/absorption, gold, packed artwork and motion.

OBJ IMPORT
Use File > Import > Wavefront OBJ and choose ONE bottle's assembled .obj.
Use the default Blender OBJ axis settings (-Z forward, Y up). The OBJ numbers
are centimetres, deliberately large enough to see in a default scene.
The native .blend is in metres. For a metre-based pipeline, scale the imported
OBJ by 0.01. Actual physical bottle size still needs calibration.
Keep OBJ, MTL and copied PNGs together. Objects import separately by name.
The _closure_removed OBJ is an alternate static pose. Do not import both poses
on top of each other. Different bottles also share the origin: import one at a
time or move each complete assembly aside.

OBJ DOES NOT CONTAIN BLENDER GLASS NODES, ANIMATION OR A WORKING SPRAY SYSTEM.
Use the .blend to see the intended materials and demonstration. An OBJ importer
may display transparent parts differently. This is a format limitation.

BROWSE_MODELS.html is the local preview gallery. PREVIEW_01 through PREVIEW_05
show every model. RESEARCH contains 66 official source photos, URLs, hashes,
pixel profiles and explicit unknown measurements. INSPECTION contains alternate
views. SOURCE contains the reproducible workflow.

STATUS
Reference-informed reconstructions, not supplier CAD, verified exact replicas,
or mobile-ready assets. Front shapes use official photos; depth, rear sculpting,
ornaments, shaders, retention and internals include artist assumptions. Reference
height is a modeling scale parameter; actual generated bounds are recorded in
technical-validation.json. Exact bottle dimensions and spray measurements are
not available. The visible mist is an artistic preview, not a measured plume.
Research images are not commercially licensed just because they were retrieved.
Read RESEARCH_AND_WORKFLOW.md for evidence, limits and next calibration steps.
The app and all previous MFK files remain unchanged.
'''
(root/'START_HERE.txt').write_text(quick,encoding='utf-8');shutil.copy2(repo/'docs/3d/jpg/README.md',root/'RESEARCH_AND_WORKFLOW.md')
for path in [*list((repo/'scripts/3d').glob('*jpg*.py')),repo/'docs/3d/jpg/README.md',repo/'docs/3d/jpg/catalog-sources.json']:
    dest=root/'SOURCE'/path.relative_to(repo);dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(path,dest)
skill=Path.home()/'.codex/skills/check-specs'
for name in ['SKILL.md','references/specification.md','references/spray.md']:
    path=skill/name
    if path.exists():
        dest=root/'SOURCE/skills/check-specs'/name;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(path,dest)
manifest={'schema':1,'research_date':'2026-11-21','scope':'current agreed JPG lines, official US/worldwide union','model_count':len(catalog),'reference_image_count':sum(len(r['images']) for r in catalog),'native_units':'metres; artist reference scale, not physically calibrated','obj_units':'centimetres, Y up, -Z forward','technical_validation':'technical-validation.json','exact_dimensions_validated':False,'physical_spray_validated':False,'commercial_reference_rights_granted':False,'files':[]}
for path in sorted(root.rglob('*')):
    if path.is_file() and path.name!='MANIFEST.json':manifest['files'].append({'path':str(path.relative_to(root)).replace('\\','/'),'bytes':path.stat().st_size,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()})
(root/'MANIFEST.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')
if a.zip:
    archive=root.with_suffix('.zip')
    with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for path in sorted(root.rglob('*')):
            if path.is_file():z.write(path,root.name+'/'+str(path.relative_to(root)))
    print('ARCHIVE',archive,archive.stat().st_size,flush=True)
print('JPG_DELIVERY_COMPLETE',len(catalog),len(manifest['files']),flush=True)
