"""Add every scent and brand the catalog still lacks, from the full September 2026 release.

select.py took 18,000 scents and skipped every one whose notes are published as a flat list.
This takes the rest, of every brand. It reads the compact copy
of the same ledecanteur release in https://github.com/davidbeck45/almanac (CC BY-NC-SA 4.0).

    git clone --depth 1 https://github.com/davidbeck45/almanac /path/to/almanac
    node scripts/build.mjs
    python3 catalog/complete.py /path/to/almanac

Run it again after a rebuild and it finds only what is still missing. It then adds files, and
never rewrites the ones that are there.
"""
import base64,collections,gzip,json,pathlib,sys,unicodedata
out=pathlib.Path(__file__).parent
data=pathlib.Path(sys.argv[1])/'data/fragrantica'
words,index=json.load(open('.compiled/data/index.json'))
# A scent we only know by name, from newest.txt, still needs its accords.
known={r[0]:words[r[2]] for r in index if r[5]}
def norm(s):
 return ''.join(c for c in unicodedata.normalize('NFKD',s.lower()) if c.isalnum())
def load(folder):
 rows={}
 for f in sorted((data/folder).glob('*.json')):rows.update(json.loads(f.read_text()))
 return rows
source,about=load('r'),load('x')
# Our spelling of a brand is the one most of its scents already have.
brands=collections.defaultdict(collections.Counter)
for i,r in source.items():
 if i in known:brands[r['b']][known[i]]+=1
names={k:v.most_common()[0][0] for k,v in brands.items()}
# These share a scent or a few with another house in the older data, but are not that house.
for b in ['CFFC Fragrances','By Candy','I Matti']:names.pop(b,None)
# A brand we lack keeps the source's spelling, or ours if only accents and capitals differ.
spelled={norm(b):b for b in set(known.values())}
for b,_ in collections.Counter(r['b'] for r in source.values()).most_common():
 if b not in names:names[b]=spelled.setdefault(norm(b),' '.join(b.split()))
used={(norm(words[r[2]]),norm(r[1]),r[3]) for r in index if r[5]}
def votes(r):return r.get('r',[0,0])[1]
def tier(r,k):return ', '.join(dict.fromkeys(n.strip().lower() for n in r['no'].get(k,{})))
records,hints,skipped=[],{},collections.Counter()
for i,r in sorted(source.items(),key=lambda x:(-votes(x[1]),int(x[0]))):
 if i in known:continue
 name,brand,year=' '.join(r['n'].split()),names[r['b']],str(r.get('y') or '')
 # A flat list goes in the heart slot, as in own.mjs.
 tiers=[tier(r,'t'),tier(r,'m') or tier(r,'f'),tier(r,'b')] if r.get('no') else []
 if not any(tiers):skipped['no notes']+=1;continue
 if not name or any(c in name+brand for c in '<>'):skipped['name']+=1;continue
 key=norm(brand),norm(name),year
 if key in used:skipped['same name, brand and year']+=1;continue
 used.add(key)
 rating,count=r.get('r',[0,0])
 records.append([name,brand,year,*tiers,', '.join(about.get(i,{}).get('pf',[])),[a.lower() for a in r['a']][:5],i,{'m':'men','f':'women','u':'unisex'}.get(r.get('g'),''),str(round(rating,2)) if count else '',str(count)])
 # The one or two notes people notice most, by the same rule as prominence.py.
 if count>=30:
  weights={n.lower():v for part in r['no'].values() for n,v in part.items()}
  strong=[n for n in weights if weights[n]>=80]
  if strong and len(strong)<len(weights):hints[i]=sorted(strong,key=weights.get,reverse=True)[:2]
def dump(d):return json.dumps(d,ensure_ascii=False,separators=(',',':'))
def pack(d):return base64.b64encode(gzip.compress(dump(d).encode(),9,mtime=0)).decode()+'\n'
start=len(list(out.glob('more-*.b64')))
for n,at in enumerate(range(0,len(records),4000)):
 (out/('more-%02d.b64'%(start+n))).write_text(pack(records[at:at+4000]))
path=out/'prominence.b64'
path.write_text(pack({**json.loads(gzip.decompress(base64.b64decode(path.read_text()))),**hints}))
print(len(records),'added,',len(hints),'hints, skipped',dict(skipped))
