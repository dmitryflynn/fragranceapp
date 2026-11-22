"""Cache official JPG references with identity, dimensions and hashes; never infer mm from mL."""
import argparse, concurrent.futures, hashlib, json, re, urllib.request
from pathlib import Path
from PIL import Image, ImageOps, ImageDraw

parser=argparse.ArgumentParser();parser.add_argument('--root',type=Path,default=Path.home()/'Downloads/JPG_Bottle_Models_2026-11-21');ROOT=parser.parse_args().root
REPO = Path(__file__).resolve().parents[2]
catalog = json.loads((REPO/'docs/3d/jpg/catalog-sources.json').read_text())

def fetch(item):
    item['id'] = re.sub(r'[^a-z0-9]+','_',re.sub(r'\s+[0-9.]+\s+oz$','',item['title']).lower()).strip('_')
    dest = ROOT/'RESEARCH'/'references'/item['id']; dest.mkdir(parents=True, exist_ok=True)
    for i, im in enumerate(item['images']):
        path = dest/f'{i+1:02d}_official.png'
        if not path.exists():
            req = urllib.request.Request(im['original_url'], headers={'User-Agent':'Mozilla/5.0'})
            raw = urllib.request.urlopen(req,timeout=60).read()
            from io import BytesIO
            source = Image.open(BytesIO(raw)); source.convert('RGBA').save(path)
        source = Image.open(path)
        im.update(local_path=str(path.relative_to(ROOT)),width=source.width,height=source.height,sha256=hashlib.sha256(path.read_bytes()).hexdigest())
    item['nominal_volume_ml'] = int(re.search(r'(\d+)\s?ML',item['images'][0]['alt'],re.I).group(1))
    item['retrieved_date'] = '2026-11-21'
    print(item['id'], [f"{x['width']}x{x['height']}" for x in item['images']],flush=True)
    return item

if __name__=='__main__':
    ROOT.mkdir(parents=True,exist_ok=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex: results=list(ex.map(fetch,catalog))
    (ROOT/'RESEARCH'/'catalog.json').write_text(json.dumps(results,indent=2),encoding='utf-8')
    for start in range(0,len(results),8):
        page=Image.new('RGB',(1600,1000),'#eeeae4'); draw=ImageDraw.Draw(page)
        for i,item in enumerate(results[start:start+8]):
            photo=Image.open(ROOT/item['images'][0]['local_path']).convert('RGBA')
            tile=Image.new('RGBA',photo.size,'white');tile.alpha_composite(photo);photo=tile.convert('RGB')
            thumb=ImageOps.contain(photo,(380,415))
            x=(i%4)*400;y=(i//4)*500;page.paste(thumb,(x+(400-thumb.width)//2,y))
            title=item['title']
            import textwrap
            draw.multiline_text((x+12,y+425),'\n'.join(textwrap.wrap(title,42)),fill='black',spacing=4)
            draw.text((x+12,y+477),item['id'][:45],fill='black')
        page.save(ROOT/'RESEARCH'/f'reference_sheet_{start//8+1}.jpg')
