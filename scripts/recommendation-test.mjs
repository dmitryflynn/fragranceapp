import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const source=['frequency','model','stock','search'].map(k=>fs.readFileSync('public/'+k+'.js','utf8')).join('\n')
const index=fs.readFileSync('.compiled/data/index.json','utf8')
const start=text=>{const c=vm.createContext({console,importScripts(){},postMessage(){},fetch:async()=>({json:async()=>JSON.parse(text)})});vm.runInContext(source,c);return c}
const c=start(index)
const ask=async(m,ctx=c)=>{const r=await ctx.queryCatalog({custom:[],exclude:[],...m});assert(!r.error);return r.out}
await ask({mode:'taste',taste:{loves:['nrose']}})
c.probe=null
const taste={support:9,loves:['nvanilla'],avoids:['noud','apowdery'],
 weights:[['asweet',.6],['ncinnamon',.5],['acitrus',-.4],['nvetiver',-.5],['nrose',.2]],counts:[['asweet',3],['nvetiver',2]],
 pairs:[['ncinnamon','nvanilla',.7],['nlavender','nvetiver',-.6]],
 examples:[[1,['vanilla','sweet','amber'],['vanilla','tonka bean','cinnamon'],[]],[-1,['citrus','woody'],['vetiver','bergamot'],[]]]}

// The fast path must agree with the explained score for the whole catalog.
c.taste=taste
const drift=vm.runInContext(`(()=>{const p=makeProfile(taste),fast=fastFit(p);let worst=0,n=0
 rows.forEach((x,i)=>{if(x.rare||!x.r[7].length||!x.notes.length)return
  const full=evaluateFit(scentVector(x.r[7],x.notes),p),quick=fast(i);n++
  if(!full||full.blocked){if(quick!==0)worst=99}else worst=Math.max(worst,Math.abs(full.value-quick))})
 return {worst,n}})()`,c)
assert(drift.n>40000&&drift.worst<.001,JSON.stringify(drift))

// People leave out the house, and write numbers and joined letters their own way.
{
 const first=async q=>{const [r]=await ask({mode:'search',q,start:0});return r&&r[1]+' '+r[0]}
 for(const [q,want] of [['bloom','Gucci Gucci Bloom'],['No 5','Chanel Chanel No 5 Eau De Parfum'],['n° 5','Chanel Chanel No 5 Eau De Parfum'],['nº5','Chanel Chanel No 5 Eau De Parfum'],['coeur fou','Givenchy Cœur Fou'],['no 17 taurus','Scent of Stars Nº 17 Taurus Gold'],['212','Carolina Herrera 212'],['sauvage','Dior Sauvage']])assert.equal(await first(q),want)
 // "No citrus" holds further down the list too.
 for(const want of [[],['woody']])for(const x of await ask({mode:'find',want,also:[],avoid:['citrus'],taste:{}}))assert(!x.r[7].slice(0,5).includes('citrus'),x.r[0])
 // Two spellings of one note are one note, so avoiding it works on both.
 assert(vm.runInContext("hasNote(['oak moss'],['oakmoss'])&&hasNote(['black currant'],['blackcurrant'])&&hasNote(['ylang ylang'],['ylang-ylang'])",c))
}
// Printed labels find their bottle, however the photo was read. [brand, name, bottle]
{
 const labels=[['CREED','AVENTUS EAU DE PARFUM','Aventus'],['Creed','Aventus Cologne','Aventus Cologne'],['Christian Dior','Sauvage Eau de Parfum','Sauvage Eau De Parfum'],['DIOR','SAUVAGE EDT','Sauvage'],['Dior','Sauvage Elixir','Sauvage Elixir'],['YSL','Y Eau de Parfum','Y Eau De Parfum'],['MFK','Baccarat Rouge 540','Baccarat Rouge 540'],['Maison Margiela Paris','Replica Jazz Club','Jazz Club'],['Hugo Boss','Bottled','Boss Bottled'],['Dolce & Gabbana','K','K By Dolce & Gabbana'],['Rabanne','One Million','1 Million'],['Paco Rabanne','1 Million Parfum','1 Million Parfum'],['Viktor & Rolf','Spicebomb Extreme','Spicebomb Extreme'],['TOM FORD','Oud Wood','Oud Wood'],['Givenchy','L’Interdit','L’Interdit Eau De Parfum'],['Sauvage','Dior','Sauvage'],['','Creed Aventus','Aventus'],['Nautica','Voyage 100 ml 3.4 fl oz','Nautica Voyage'],['Lancôme','La Vie Est Belle','La Vie Est Belle']]
 const out=await ask({mode:'labels',labels:labels.map(([brand,name])=>({brand,name}))})
 labels.forEach(([brand,name,want],i)=>{assert.equal(out[i].rows[0]?.[0],want,brand+' '+name);assert(out[i].same,name+' is clear')})
 // These have more than one answer, or none. They are offered, never assumed.
 const unsure=[['Armani','Acqua di Gio','Acqua Di Gio'],['Dior','Sauvagc','Sauvage'],['Viktor & Rolf','Spicebomb Nocturne','Spicebomb'],['Sol de Janeiro','Cheirosa 62','Cheirosa 67'],['Paco Rabanne','1 Million Nocturne','1 Million'],['Kirkland','Laundry Soap'],['Creed','Zzyzx Moon'],['','Perfume'],['','']]
 const asked=await ask({mode:'labels',labels:unsure.map(([brand,name])=>({brand,name}))})
 unsure.forEach(([,name,want],i)=>{assert(!asked[i].same,name);assert.equal(asked[i].rows[0]?.[0],want,name)})
 // Samples and testers print more than the name, and none of it may hide the scent.
 const vials=[['Bond No. 9 New York','NOMAD Not for resale','Nomad'],['Bond No 9','Greenwich Village sample','Greenwich Village'],['Dior','Sauvage Tester','Sauvage'],['Creed','AVENTUS NOT TO BE SOLD','Aventus'],['MFK','Baccarat Rouge 540 perfume sample 2 ml','Baccarat Rouge 540']]
 const read=await ask({mode:'labels',labels:vials.map(([brand,name])=>({brand,name}))})
 vials.forEach(([,name,want],i)=>{assert(read[i].same,name);assert.equal(read[i].rows[0][0],want)})
 // Only the house could be read. Its scents are offered, and none is claimed.
 const [back,twice,lost]=await ask({mode:'labels',labels:[{brand:'Bond No. 9',name:''},{brand:'Creed',name:'CREED'},{brand:'Xyzzyx',name:'Baccarat Rouge 540'}]})
 for(const [r,house] of [[back,'Bond No 9'],[twice,'Creed']])assert(r.house&&!r.same&&r.rows.length===9&&r.rows.every(x=>x[1]===house),house)
 assert(!lost.same&&lost.rows[0][0]==='Baccarat Rouge 540','a misread house still offers the scent')
 assert.equal((await ask({mode:'labels',labels:[]})).length,0)
 // What else is on a bottle: a short house name, the line, the perfumer, a size next to a number, a nickname on a decant.
 const printed=[['CK','one','CK One'],['Viktor&Rolf','FLOWERBOMB','Flowerbomb'],['Casamorati','Lira','Lira'],['DKNY','Be Delicious','DKNY Be Delicious'],['Frédéric Malle','Carnal Flower Dominique Ropion','Carnal Flower'],['TOM FORD','Private Blend Tuscan Leather','Tuscan Leather'],['Bond No.9 New York','SCENT OF PEACE','The Scent Of Peace'],['Moschino','Toy 2 100 ml','Toy 2'],['MFK','BR540','Baccarat Rouge 540'],['Nishane','Ani Extrait de Parfum','Ani'],['Dior Sauvage','Eau de Toilette','Sauvage'],['Creed Aventus','','Aventus'],['Chloé','Eau de Parfum','Chloe Eau De Parfum'],['Elie Saab','Le Parfum','Le Parfum']]
 const shown=await ask({mode:'labels',labels:printed.map(([brand,name])=>({brand,name}))})
 printed.forEach(([brand,name,want],i)=>{assert.equal(shown[i].rows[0]?.[0],want,brand+' '+name);assert(shown[i].same,brand+' '+name+' is clear')})
 // Who it's for decides between two with one name, and is never ignored.
 const [men,brit,armaf,hawas]=await ask({mode:'labels',labels:[{brand:'Clinique',name:'Happy for men'},{brand:'Burberry',name:'Brit for him'},{brand:'Armaf',name:'Club de Nuit Intense'},{brand:'Rasasi',name:'Hawas'}]})
 assert(men.same&&men.rows[0][9]==='men');assert(!brit.same&&brit.rows[0][9]==='men');assert(!armaf.same);assert.equal(hawas.rows[0][0],'Hawas For Him')
 // A house and a strength, with no name, is only a house.
 for(const r of await ask({mode:'labels',labels:[{brand:'Gucci',name:'Eau de Parfum'},{brand:'Dior',name:''},{brand:'',name:'Dior'},{brand:'Bond No 9',name:'Eau de Parfum'}]}))assert(r.house&&!r.same&&r.rows.length>5)
}

// Exclusions follow note families. Accords count by how much they lead.
const picks=await ask({mode:'taste',taste})
assert.equal(picks.length,6)
const has=(x,rx)=>c.notesOf(x.r).some(n=>rx.test(n))||x.r[3]&&rx.test(x.r[3])
vm.runInContext('byId=new Map(rows.map(x=>[x.r[8],x]))',c)
for(const x of picks){
 const full=c.byId.get(x.r[8])
 assert(!full.notes.some(n=>/\boud\b/.test(n)))
 assert(!x.r[7].slice(0,2).includes('powdery'))
 assert(Number.isFinite(x.score)&&x.score>=50&&x.shared.length)
}
assert(vm.runInContext("hasNote(['agarwood (oud)'],['oud'])&&hasNote(['bulgarian rose'],['rose'])&&!hasNote(['rose'],['bulgarian rose'])&&!hasNote(['rosemary','rosewood'],['rose'])",c))
const low=vm.runInContext("(a=>evaluateFit(scentVector(a,['rose','musk']),makeProfile({avoids:['apowdery'],loves:['nrose']})))",c)
assert(low(['powdery','floral','woody']).blocked)
const trailing=low(['floral','woody','powdery'])
assert(!trailing.blocked&&trailing.value<low(['floral','woody','green']).value)

// Reissues are hidden. Different scents from the same line are not.
const same=(a,b,house='H')=>{c.a=[a,house];c.b=[b,'H'];return vm.runInContext('sameLine(lineOf(a),lineOf(b))',c)}
for(const [a,b] of [['Vetiver','Vetiver Vintage Edition'],['1 Million X Pac Man Collector Edition','1 Million'],['Sauvage Eau de Parfum','Sauvage'],['Cologne 2013','Cologne 2022']])assert(same(a,b),a)
for(const [a,b] of [['Sauvage Elixir','Sauvage'],['Dior Homme Cologne','Dior Homme'],['1881','1883'],['Eros Flame','Eros']])assert(!same(a,b),a)
assert(!same('Vetiver','Vetiver','Other'))
const lines=picks.map(x=>vm.runInContext('lineOf',c)(x.r))
assert(lines.every((a,i)=>lines.every((b,j)=>i===j||!vm.runInContext('sameLine',c)(a,b))))
const like=await ask({mode:'similar',seed:[JSON.parse(fs.readFileSync('.compiled/data/'+9828%128+'.json'))['9828']],exclude:['9828']})
assert(like.length===6&&like.every(x=>x.shared.length>=2))

// Daily picks move around without dropping in quality or breaking exclusions.
const days=[];for(let day=0;day<30;day++)days.push(await ask({mode:'daily',day:20800+day,taste}))
assert(new Set(days.flat()).size>=20)
assert.deepEqual([...await ask({mode:'daily',day:20800,taste})],[...days[0]])
assert(days.flat().every(id=>!c.byId.get(id).notes.some(n=>/\boud\b/.test(n))))

// Crowd data cannot influence ranking. It only decides which scents are too rare to offer.
const [words,items]=JSON.parse(index)
const stripped=start(JSON.stringify([words,items.map(r=>r[10]?[...r.slice(0,8),null,null,1]:r.slice(0,8))]))
for(const m of [{mode:'taste',taste},{mode:'daily',day:20801,taste}])assert.equal(JSON.stringify((await ask(m,stripped)).map(x=>x.r?.[8]??x)),JSON.stringify((await ask(m)).map(x=>x.r?.[8]??x)))
console.log('Fast score parity, note families, accord weighting, reissues, daily variety and vote independence passed')

// A stage-aware query must produce the same fit as the detailed evaluator.
const staged={...taste,stages:[['0:bergamot',.6],['1:rose',-.5],['2:musk',.75]]}
c.staged=staged
const stageDrift=vm.runInContext(`(()=>{
 const profile=makeProfile(staged),fast=fastFit(profile)
 let drift=0
 for(const [i,x] of rows.entries()){
  if(x.rare)continue
  const full=evaluateFit(scentVector(x.r[7],x.notes),profile,false,catalogStages(x))
  drift=Math.max(drift,Math.abs((full&&!full.blocked?full.value:0)-fast(i)))
 }
 return drift
})()`,c)
assert(stageDrift<.001)
console.log('Stage-aware score parity passed')
{
 // The catalog is worked through as numbers. Every scent must get the season and the vector the
 // readable version in model.js gives it, and come out as it is in the catalog file.
 const [words,items]=JSON.parse(index),wrong=vm.runInContext(`(()=>{
  const t=vectors(),names=[...t.keys.keys()],bad=[]
  rows.forEach((x,i)=>{
   if(seasonsOf(x).join()!==seasonOf([...x.r.slice(0,3),x.notes.join(', '),...x.r.slice(4)]).join())bad.push(x.id+' season')
   const has=!x.rare&&x.r[7].length&&x.notes.length?[...scentVector(x.r[7],x.notes)]:[],from=t.starts[i]
   if(t.starts[i+1]-from!==has.length||has.some(([k,v],j)=>names[t.ids[from+j]]!==k||t.values[from+j]!==Math.fround(v)))bad.push(x.id+' vector')
  })
  return bad
 })()`,c)
 assert.deepEqual([...wrong],[])
 const read=vm.runInContext('rows.map(x=>JSON.stringify([x.id,x.r[0],x.r[1],x.r[2],x.gender,x.r[7],x.notes,x.perfumer,x.r[12],x.mask,x.rare]))',c)
 items.forEach(([id,name,b,y,g,a,n,p,h,mask,rare],i)=>assert.equal(read[i],JSON.stringify([id,name,words[b],y,g,a.map(k=>words[k]),n.map(k=>words[k]),words[p],(h||[]).map(k=>words[k]),mask||'',rare||0])))
 console.log('Catalog read as numbers matches',items.length,'scents')
}

{
 // Free-plan promises: a week between repeats, a findable mix, fair scores.
 const ease=id=>vm.runInContext(`shopEase(rows.find(x=>x.r[8]==='${id}').r)`,c)
 // Newcomers see scents they can find: all four with no answers, three after a few.
 for(const [taste,expected] of [[{},4],[{loves:['acitrus'],support:1},3],[{loves:['nvanilla'],avoids:['noud'],support:8},2]]){
  const leads=[]
  for(let day=20810;day<20840;day++){
   const out=await ask({mode:'daily',day,taste,recent:leads.slice(-7),seen:leads})
   assert(!leads.slice(-7).includes(out[0]),'A top pick repeated within a week')
   const easy=out.filter(id=>ease(id)>0).length
   assert(easy===expected,'Expected '+expected+' easy to find, got '+easy)
   leads.push(out[0])
  }
 }
 // An impossible filter still returns a repeat instead of an empty page.
 const only=await ask({mode:'daily',day:20810,taste:{}})
 assert(only.length===4)
 // Leaning toward an audience fills the page with it. No answer leaves things as they were.
 const audience=id=>vm.runInContext(`rows.find(x=>x.r[8]==='${id}').r[9]`,c)
 for(const lean of ['men','women','unisex']){
  const got=[];for(let day=20800;day<20810;day++)got.push(...await ask({mode:'daily',day,taste:{loves:['awoody','avanilla'],support:2,lean:[lean]},exclude:[]}))
  assert(got.length===40&&got.filter(id=>audience(id)===lean).length>=30,lean+' '+got.filter(id=>audience(id)===lean).length)
 }
 // Someone who rated the popular scents and avoids a lot still gets a full page.
 assert.equal((await ask({mode:'daily',day:20800,taste:{loves:['awoody'],avoids:['noud','nrose','nvanilla','nmusk','npatchouli'],support:6},exclude:['472','6458','3865','33519']})).length,4)
 assert((await ask({mode:'search',q:'hawthorne work',start:0})).length===5)
 // Rising notes are real notes, few and distinct, without the spelling differences between sources.
 const trends=await ask({mode:'trends'})
 assert(trends.length>=6&&trends.length<=12&&new Set(trends).size===trends.length)
 assert(!trends.some(n=>['oud','cedarwood','mandarin','ylang ylang','frankincense'].includes(n)),trends.join())
 // Known comparisons lead Similar in both directions.
 const row=id=>vm.runInContext(`rows.find(x=>x.r[8]==='${id}').r`,c)
 assert((await ask({mode:'similar',seed:[row('9828')],exclude:['9828']})).some(x=>x.r[8]==='34696'))
 assert((await ask({mode:'similar',seed:[row('50384')],exclude:['50384']})).some(x=>x.r[8]==='33519'))
 // Every id on our list exists and is spelled the way the catalog spells it.
 const wrong=vm.runInContext(`(()=>{const m=new Map(rows.map(x=>[x.r[8],x.r]));return [...familiarScents,...stapleScents].filter(([id,name,house])=>m.get(id)?.[0]!==name||m.get(id)?.[1]!==house).length+comparedGroups.flat().filter(id=>!m.has(id)).length})()`,c)
 assert.equal(wrong,0)
 // Fifty is average: about half of well-known scents land on each side.
 const share=vm.runInContext(`(()=>{const p=makeProfile({loves:['acitrus','nbergamot'],support:2});const s=stapleScents.map(([id])=>evaluateFit(scentVector(...[7].map(i=>rows.find(x=>x.r[8]===id).r[i]),rows.find(x=>x.r[8]===id).notes),p)?.value??50);return s.filter(v=>v>50).length/s.length})()`,c)
 assert(share>.3&&share<.65,'Scores lean one way: '+share)
}
// One material under two names or a wrong spelling is still one note, and a part of a plant isn't its fruit.
{
 const has=(notes,list)=>vm.runInContext('hasNote('+JSON.stringify(notes)+','+JSON.stringify(list)+')',c)
 for(const [note,word] of [['vanille','vanilla'],['green apple','apple'],['cassis','black currant'],['cedarwood','cedar'],['agarwood','agarwood (oud)'],['black tea','tea'],['green mandarin','mandarin'],['frankincense','olibanum'],['tunisian orange blossom','orange blossom']])assert(has([note],[word]),note+' is '+word)
 for(const [note,word] of [['apple blossom','apple'],['tea rose','tea'],['ginger lily','ginger'],['prickly pear','pear'],['pink pepper','pepper'],['orange blossom','orange'],['lily-of-the-valley','lily'],['mandarin orange','orange']])assert(!has([note],[word]),note+" isn't "+word)
 assert(vm.runInContext("listsWord(['white musk'],'musk')&&listsWord(['cherry blossom'],'blossom')&&!listsWord(['baie rose'],'rose')",c))
 // Nothing in the catalog is misspelled any more, and no corrected name needs correcting again.
 assert.equal(vm.runInContext('rows.filter(x=>x.notes.some(n=>Object.hasOwn(misspelledNotes,n))).length',c),0)
 assert(vm.runInContext('Object.values(noteSpellings).every(n=>canonicalNote(n)===n)',c))
 // Scents nearly everyone wears in the heat or in the cold.
 const first=id=>vm.runInContext(`(()=>{const x=rows.find(x=>x.r[8]==='${id}');return seasonOf([...x.r.slice(0,3),x.notes.join(', '),...x.r.slice(4)])[0]})()`,c)
 const warm=['410','485','507','276','899','12192','15261','720','721','153','1068','5585','10314','3865','74041','53947','55785'].filter(id=>!/Spring|Summer/.test(first(id)))
 const cold=['1825','704','25324','3747','13857','33519','39314','75805','62615','53','40816','18021','15294','57384','31623','1018','219','30499','2762','430','61856'].filter(id=>!/Fall|Winter/.test(first(id)))
 assert(warm.length+cold.length<=1,'Seasons read wrong: '+[...warm,...cold])
 for(const [q,id] of [['santal 33','12201'],['oud wood','1826'],['ombre nomade','49755'],['spicebomb extreme','30499'],['hermes h24','65147'],['dolce gabbana the one','698']])assert((await ask({mode:'search',q,start:0})).slice(0,3).some(r=>r[8]===id),q)
}
{
 // Something to buy adds to the shelf. It is never a copy of a bottle on it, or its soap or mist.
 const row=id=>vm.runInContext(`(()=>{const x=rows.find(x=>x.id==='${id}');return [...x.r.slice(0,3),x.notes.join(', '),'','','',x.r[7],x.id,x.gender]})()`,c)
 const person=(rated,extra={})=>{
  c.person={rated,rows:Object.fromEntries(Object.keys(rated).map(id=>[id,row(id)])),extra}
  return JSON.parse(vm.runInContext(`(()=>{const box=person;globalThis.state={Shelf:Object.keys(box.rated),Samples:[],Wishlist:[],prefs:[],wears:[],fitSeason:'Winter',...box.extra};for(const [id,n] of Object.entries(box.rated))state['rating'+id]=n
   globalThis.map=box.rows;globalThis.localDay=()=>'2026-12-31';globalThis.ratedIds=()=>Object.keys(box.rated);return JSON.stringify(tasteProfile())})()`,c))
 }
 for(const f of ['rotation','intelligence'])vm.runInContext(fs.readFileSync('public/'+f+'.js','utf8'),c)
 const buy=async(mode,rated,extra)=>{const taste=person(rated,extra),shelf=Object.keys(rated),out=await ask({mode,taste,shelf,exclude:shelf,day:20818,want:['woody']});return out.map(x=>typeof x==='string'?{r:row(x)}:x)}
 const most=(r,ids)=>{c.pair=[r[8],ids];return vm.runInContext(`(()=>{const v=id=>{const x=rows.find(x=>x.id===id);return scentVector(x.r[7],x.notes)};return Math.max(...pair[1].map(id=>scentSimilarity(v(pair[0]),v(id))))})()`,c)}
 const shelves=[{12201:5,1826:5,17:4},{33519:5,43871:5,1825:4},{75805:5,65414:5,975:4,50384:4}]
 for(const rated of shelves)for(const mode of ['taste','daily','drop','find'])for(const {r} of await buy(mode,rated)){
  assert(most(r,Object.keys(rated))<=.75,mode+' copies the shelf: '+r[0])
  assert(!/hair mist|deodorant|shower gel/i.test(r[0]),r[0])
 }
 // Owning Delina means its well-known double is not news either.
 assert(!(await buy('taste',shelves[1])).some(x=>x.r[8]==='90273'))
 // The lead can be found in a shop, and says which favorite it is like.
 const lead=(await buy('taste',shelves[0]))[0];c.lead=lead.r
 assert(vm.runInContext('shopEase(lead)',c)>0&&shelves[0][lead.like]>=4,JSON.stringify(lead))
 // Someone who buys cheaper bottles is not sent to the dearest ones. One splurge changes nothing.
 const dear=async rated=>{let n=0;for(const mode of ['taste','drop'])for(const {r} of await buy(mode,rated)){c.r=r;if(vm.runInContext('priceLevel(r)',c)>2)n++};return n}
 assert.equal(await dear(shelves[2]),0)
 const level=ids=>{c.ids=ids;return vm.runInContext('usualPrice(ids.map(id=>rows.find(x=>x.id===id).r))',c)}
 assert.equal(level(['75805','65414','50384','33519']),2);assert.equal(level(['33519','1825']),0)
 // A brand they follow counts a little, and so does each rating of it, for or against.
 person({33519:1,12201:5},{houses:['Dior']});{const h=new Map([...vm.runInContext('houseOpinions()',c)].map(x=>[...x]));assert(h.get('Dior')===3&&h.get('Le Labo')>0&&h.get('Maison Francis Kurkdjian')<0)}
 person({1825:1,1826:2});assert(vm.runInContext("new Map(houseOpinions()).get('Tom Ford')<0",c))
 // Without an answer about it, favorites say whether someone mostly buys men's or women's scents.
 {
  const taste=person({430:5,410:5,507:4,9099:4});assert(taste.audience[0]>.9&&taste.audience[1]===4)
  c.taste=taste;const around=JSON.parse(vm.runInContext("JSON.stringify(['men','unisex','women'].map(g=>surroundings({taste},{own:[]})({house:'Nobody',gender:g,r:['x','Nobody']})))",c))
  assert(around[0]>around[1]&&around[1]>around[2],around.join())
  c.taste={...taste,lean:['women']};assert(vm.runInContext("(f=>f({house:'N',gender:'women',r:['x','N']})>f({house:'N',gender:'men',r:['x','N']}))(surroundings({taste},{own:[]}))",c),'their own answer wins')
 }
 // Being told what is too low to matter changes how long scoring takes, never a score that matters.
 c.taste=person({12201:5,1826:5,17:4,50384:1});assert.equal(vm.runInContext('(()=>{const f=fastFit(makeProfile(taste));let bad=0;for(let i=0;i<rows.length;i+=3){const v=f(i);for(const least of [50,70]){const q=f(i,least);if(q===-1?v>=least:q!==v)bad++}}return bad})()',c),0)
 console.log('Purchase picks add to the shelf, fit the budget and can be found')
}
console.log('Weekly rest, findable mix, known comparisons and centered scores passed')
