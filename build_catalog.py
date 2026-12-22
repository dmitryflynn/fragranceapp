"""Build the client index and stable detail shards from fra_cleaned.csv."""
import csv,json,sys,pathlib
out=pathlib.Path('public/data')
out.mkdir(exist_ok=True)
def write(k,v):
 (out/(k+'.json')).write_text(json.dumps(v,ensure_ascii=False,separators=(',',':')))
names={'472':'Silver Mountain Water','6458':'Bal d’Afrique','3865':'Philosykos','33519':'Baccarat Rouge 540'}
rows=list(csv.reader(open(sys.argv[1],encoding='cp1252',errors='replace'),delimiter=';'))[1:]
rows.sort(key=lambda x:-int(x[6] or 0))
shards=[{} for _ in range(128)]
index=[]; words={}
def code(v):return words.setdefault(v,len(words))
for x in rows:
 i=x[0].split('-')[-1].split('.')[0]
 assert i.isdigit()
 d=shards[int(i)%128]
 assert i not in d
 r=d[i]=[names.get(i,x[1].replace('-',' ').title()),x[2].replace('-',' ').title(),x[7],*x[8:11],', '.join(p.title() for p in x[11:13] if p and p!='unknown'),[v for v in x[13:] if v],i,x[4],x[5].replace(',','.'),x[6]]
 notes=list(dict.fromkeys(n.strip() for s in r[3:6] for n in s.split(',') if n.strip() and n.strip()!='unknown'))
 index.append([i,r[0],code(r[1]),r[2],r[9],[code(n) for n in r[7]],[code(n) for n in notes],code(r[6])])
for j,d in enumerate(shards):write(str(j),d)
write('featured',[shards[int(i)%128][i] for i in names])
write('index',[list(words),index])
print(len(index))
