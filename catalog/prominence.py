"""Create compact note prominence lookup from the same ledecanteur release."""
import json,csv,io,zipfile,sys,base64,gzip
words,items=json.load(open('.compiled/data/index.json'))
notes={r[0]:[words[i] for i in r[6]] for r in items}
with zipfile.ZipFile(sys.argv[1]) as z:
 featured={}
 for r in csv.DictReader(io.TextIOWrapper(z.open('perfumes.csv'),encoding='utf8')):
  i=r['id']
  if i not in notes or int(r['vote_count'] or 0)<30:continue
  raw='|'.join(r[k] for k in ['notes_top','notes_middle','notes_base'])
  weights={k.lower():int(w) for v in raw.split('|') if ':' in v for k,w in [v.rsplit(':',1)]}
  matches=[n for n in notes[i] if weights.get(n,0)>=80]
  if matches and len(matches)<len(notes[i]):featured[i]=sorted(matches,key=weights.get,reverse=True)[:2]
print(len(featured))
with open('catalog/prominence.b64','w') as out:
 print(base64.b64encode(gzip.compress(json.dumps(featured,ensure_ascii=False,separators=(',',':')).encode(),mtime=0)).decode(),file=out)
