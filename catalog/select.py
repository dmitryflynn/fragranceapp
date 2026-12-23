"""Select an additive private preview from the September 2026 ledecanteur archive."""
import json,zipfile,csv,io,collections,sys,unicodedata,re,gzip,base64,pathlib
out=pathlib.Path(__file__).parent
src=zipfile.ZipFile(sys.argv[1])
w,old=json.load(open('public/data/index.json'))
known={r[0]:w[r[2]] for r in old}
def norm(s):
 return ''.join(c for c in unicodedata.normalize('NFKD',s.lower()) if c.isalnum())
def rows():
 return csv.DictReader(io.TextIOWrapper(src.open('perfumes.csv'),encoding='utf8'))
brands=collections.defaultdict(collections.Counter)
for r in rows():
 if r['id'] in known:brands[r['brand']][known[r['id']]]+=1
names={k:v.most_common()[0][0] for k,v in brands.items()}
used={(norm(w[r[2]]),norm(r[1]),r[3]) for r in old}
def tags(r,k):
 return list(dict.fromkeys(x.rsplit(':',1)[0].strip().lower() for x in r[k].split('|') if x))
candidates=[]
for x in rows():
 i=x['id']
 if i in known:continue
 b=names.get(x['brand'],x['brand']).strip()
 n=x['name'].strip()
 a=tags(x,'accords')[:5]
 tiers=[', '.join(tags(x,'notes_'+key)) for key in ['top','middle','base']]
 if not all((i,b,n,a,any(tiers))) or any(c in b+n for c in '<>'):continue
 year=x['year']
 votes=int(x['vote_count'] or 0)
 if not votes:continue
 r=[n,b,year,*tiers,x['perfumers'].replace('|',', '),a,i,{'male':'men','female':'women','unisex':'unisex'}.get(x['gender'],''),str(round(float(x['rating_avg']),2)) if x['rating_avg'] else '',str(votes)]
 candidates.append((votes+int(x['recent_magnitude'] or 0)*.3,r))
records=[]
for _,r in sorted(candidates,reverse=True):
 k=norm(r[1]),norm(r[0]),r[2]
 if k in used:continue
 used.add(k);records.append(r)
 if len(records)==18000:break
def dump(d):return json.dumps(d,ensure_ascii=False,separators=(',',':'))
for i in range(0,len(records),1500):
 blob=gzip.compress(dump(records[i:i+1500]).encode(),mtime=0)
 (out/('extra-%02d.b64'%(i//1500))).write_text(base64.b64encode(blob).decode()+'\n')
images=collections.defaultdict(collections.Counter)
for line in src.open('perfumes.jsonl'):
 notes=json.loads(line)['notes']
 for v in [*notes['flat'],*[x for arr in notes['tiered'].values() for x in arr]]:
  if v.get('image_id'):images[v['name'].lower()][v['image_id']]+=1
pathlib.Path('public/note-images.js').write_text('const noteImages='+dump({k:v.most_common()[0][0] for k,v in images.items()})+'\n')
print(len(candidates),len(records),len(images),[r[0] for r in records[:12]])
