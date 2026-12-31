importScripts('frequency.js','model.js','stock.js')
// Letters that no accent can be taken off, and the many ways to write "No 5".
const plainLetters={'œ':'oe','æ':'ae','ø':'o','ß':'ss','ł':'l','đ':'d','ı':'i'}
// Most names are plain letters, and those skip the slow part. It runs 190,000 times when the
// catalog opens.
const clean=s=>/^[\x00-\x7f]*$/.test(s)?s.toLowerCase().replace(/[^a-z0-9]+/g,''):s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[œæøßłđı]/g,c=>plainLetters[c]).replace(/\bn[°º]/g,'no').replace(/[^\p{L}\p{N}]/gu,'')
let rows,ready
function entry(r,notes=notesOf(r),perfumer=r[6],plain=clean){
 const name=clean(r[0]),house=plain(r[1]),title=name+house
 // "Bloom" is what people call Gucci Bloom, so the house in front doesn't count.
 const short=house&&name.length>house.length&&name.startsWith(house)?name.slice(house.length):name
 // The spaces keep "lilac, reed" from reading as Creed.
 return {r,perfumer:perfumer||'',notes,name,short,title,key:[title,...notes.map(plain),plain(perfumer||''),...r[7].map(plain)].join(' ')}
}
async function init(){
 const res=await fetch('data/index.json')
 const [w,items]=await res.json(),word=i=>w[i]
 // The same notes, houses and accords come back in thousands of scents, so each is cleaned once.
 const seen=new Map(),plain=s=>{let c=seen.get(s);if(c===undefined)seen.set(s,c=clean(s));return c}
 // Reuse dictionary strings and discard compact rows as they are expanded.
 for(let i=0;i<items.length;i++){
  const [id,name,b,y,g,a,n,p,h,mask,rare]=items[i]
  items[i]=entry([name,w[b],y,'','','','',a.map(word),id,g,'','',h?.map(word)||[]],n.map(word),w[p],plain)
  items[i].mask=mask;items[i].rare=rare
 }
 rows=items
}
// Every scent vector in flat arrays, built on the first recommendation. About
// 6 MB, against well over 60 MB for the same vectors as Maps.
let table
function vectors(){
 if(table?.rows===rows)return table
 const keys=new Map(),starts=new Uint32Array(rows.length+1)
 let ids=new Uint16Array(1<<20),values=new Float32Array(1<<20),n=0
 for(let i=0;i<rows.length;i++){
  const x=rows[i]
  // Rare scents can be looked up but are never offered, so they need no vector.
  if(!x.rare&&x.r[7].length&&x.notes.length)for(const [key,v] of scentVector(x.r[7],x.notes)){
   if(!keys.has(key))keys.set(key,keys.size)
   if(n===ids.length){
    const a=new Uint16Array(n*2),b=new Float32Array(n*2)
    a.set(ids);b.set(values);ids=a;values=b
   }
   ids[n]=keys.get(key);values[n++]=v
  }
  starts[i+1]=n
 }
 const accords=new Uint8Array(keys.size)
 for(const [key,k] of keys)if(key[0]==='a')accords[k]=1
 return table={rows,keys,starts,ids:ids.slice(0,n),values:values.slice(0,n),accords}
}
// The same arithmetic as evaluateFit, over the flat table. Tests hold the two together.
function catalogStages(x){
 if(!x.mask)return
 if(!x.tiers)x.tiers=[1,2,4].map(bit=>[...new Set(x.notes.filter((n,j)=>Number(x.mask[j])&bit).map(canonicalNote))])
 return x.tiers
}
function fastFit(profile){
 const {keys,starts,ids,values,accords}=vectors(),size=keys.size
 const opinion=new Float64Array(size),flags=new Uint8Array(size),links=new Array(size),here=new Float64Array(size)
 const put=(key,f)=>{const k=keys.get(key);if(k!==undefined)f(k)}
 for(const [key,v] of profile.evidence)put(key,k=>opinion[k]=v)
 for(const [key,v] of profile.counts)if(v>=2)put(key,k=>flags[k]|=4)
 for(const key of profile.loves)put(key,k=>{opinion[k]=1;flags[k]|=5})
 for(const key of profile.avoids)put(key,k=>{opinion[k]=-1;flags[k]=flags[k]&4|6})
 for(const [a,list] of profile.pairs)put(a,k=>links[k]=list.filter(([b])=>keys.has(b)).map(([b,w])=>[keys.get(b),w]))
 const neighbors=profile.neighbors.map(([weight,vector])=>{
  const dense=new Float64Array(size)
  for(const [key,v] of vector)put(key,k=>dense[k]=v)
  return [weight>0,Math.min(1,Math.abs(weight)),dense]
 })
 return i=>{
  const from=starts[i],to=starts[i+1]
  let mass=0,positive=0,negative=0,hits=0,liked=0,blocked=0,less=0,rank=0,reliable=0,high=0,low=0,best=0,worst=0
  for(let j=from;j<to;j++){
   const k=ids[j],v=values[j],o=opinion[k],place=accords[k]?rank++:0
   mass+=v;here[k]=v
   if(!o)continue
   hits++
   const f=flags[k]
   if(f&4||f&3)reliable++
   if(o>0)positive+=v*o
   else negative-=v*o
   if(f&2)accords[k]&&place>=LEADING?less+=v:blocked+=v
   else if(f&1)liked+=v
  }
  if(profile.pairs.size)for(let j=from;j<to;j++){
   const list=links[ids[j]]
   if(list)for(const [b,w] of list)if(here[b]){
    const signal=w*Math.min(1,2.8*Math.sqrt(values[j]*here[b]))
    if(signal>high)high=signal
    if(signal<low)low=signal
   }
  }
  for(let j=from;j<to;j++)here[ids[j]]=0
  // Avoided notes always lose, so skip the costlier comparisons.
  if(!mass||blocked)return 0
  for(const [good,weight,dense] of neighbors){
   let dot=0
   for(let j=from;j<to;j++)dot+=values[j]*dense[ids[j]]
   dot=Math.min(1,dot)*weight
   if(good){if(dot>best)best=dot}else if(dot>worst)worst=dot
  }
  const stage=profile.stages.size?stageEffect(catalogStages(rows[i]),profile):0
  if(!stage&&!hits&&!high&&!low&&!best&&!worst)return 0
  const gain=32*positive/mass+24*Math.max(0,best-worst)+18*high+21*Math.min(1,liked)
  const loss=38*negative/mass+27*Math.max(0,worst-best)-18*low+60*less
  const support=evidenceScale(hits,liked,negative,best,worst,high,low)*Math.min(1,.42+.14*Math.log1p(Math.min(profile.support,hits+1))+.07*Math.min(reliable,4)+(liked||less?.22:0))
  return Math.max(2,Math.min(98,50+curve(((gain-loss)*support+stage-profile.shift)*profile.scale)))
 }
}
// Picks come from two shortlists. `shops` holds scents people can realistically
// find (see stock.js) and `finds` holds everything else. Slots alternate between
// them, so a page always mixes something to go and smell with something new.
const shortlist=100
// An easy-to-find scent must stay this close to the best alternative.
const mixMargin=10,similarMargin=25
function offer(list,candidate){
 list.push(candidate)
 list.sort((a,b)=>b.quality-a.quality)
 if(list.length>shortlist)list.pop()
}
function recommendations(m){
 // The Friday drop ranks like a daily page, with one more slot and its own seed.
 const drop=m.mode==='drop',daily=drop||m.mode==='daily',similar=m.mode==='similar'
 const source=similar?m.seed[0]:null
 const profile=makeProfile(m.taste||m)
 const skip=new Set(m.exclude),shops=[],finds=[],owned=new Map()
 const recent=new Set(m.recent),seen=new Set(m.seen),shelf=new Set(m.shelf),collection=[]
 const context=m.context||[]
 const ownHouses=new Set(rows.filter(x=>shelf.has(x.r[8])).map(x=>x.r[1]))
 const hidden=new Set(m.hidden),lean=(m.taste||m).lean
 const stageReady=profile.stages.size>0
 const own=(r,notes)=>{const line=lineOf(r,notes);owned.has(line.house)?owned.get(line.house).push(line):owned.set(line.house,[line])}
 for(const x of rows){
  // A top pick rests for a week, along with its reissues.
  if(skip.has(x.r[8])||daily&&recent.has(x.r[8]))own(x.r,x.notes)
  if(shelf.has(x.r[8]))collection.push(scentVector(x.r[7],x.notes))
 }
 if(source)own(source)
 const enough=stageReady||profile.pairs.size||profile.neighbors.length||profile.loves.size||profile.evidence.size||profile.avoids.size
 const {starts,ids,values,keys}=vectors(),fit=!similar&&enough?fastFit(profile):null
 let target,dense
 const compared=new Set(similar?comparedWith(source[8]):[])
 if(similar){
  target=scentVector(source[7],notesOf(source));dense=new Float64Array(keys.size)
  for(const [key,v] of target)if(keys.has(key))dense[keys.get(key)]=v
 }
 for(let i=0;i<rows.length;i++){
  const x=rows[i],id=x.r[8],ease=x.ease??=shopEase(x.r)
  if(starts[i]===starts[i+1]||skip.has(id)||hidden.has(id))continue
  // Filling a gap needs scents made for that season first, not just passable in it.
  if(m.season&&(x.seasons??=seasonOf([...x.r.slice(0,3),x.notes.join(', '),...x.r.slice(4)]))[0]!==m.season)continue
  let quality,base=50
  if(similar){
   quality=0
   for(let j=starts[i];j<starts[i+1];j++)quality+=values[j]*dense[ids[j]]
   if(!quality&&!compared.has(id)||profile.avoids.size&&(hasNote(x.notes,avoidedNotes(profile))||leadsWith(x.r[7],avoidedAccords(profile))))continue
   quality=100*Math.min(1,quality)
   // Known comparisons lead. A shared audience breaks near ties.
   if(compared.has(id))quality+=200
   else if(x.r[9]===source[9])quality+=5
  }else{
   const value=fit?fit(i):0
   // Zero means nothing in common, or an avoided note. Only daily discovery may explore the first.
   if(value&&value<50||!value&&(!daily||hasNote(x.notes,avoidedNotes(profile))||leadsWith(x.r[7],avoidedAccords(profile))))continue
   // Daily variation is bounded, so a weak candidate cannot eclipse a strong fit.
   let noise=(Number(id)^m.day)>>>0
   noise=Math.imul(noise^(noise>>>16),0x45d9f3b)
   noise=Math.imul(noise^(noise>>>16),0x45d9f3b)>>>0
   quality=(value||50)+(daily?noise/4294967296*(value?Math.max(4,8-profile.support):5):0)
   base=value||50
   // Reward informative listings on a cold start, never their order in the index.
   if(!value)quality+=Math.min(1,x.notes.length/5)*.6+Math.min(1,x.r[7].length/3)*.4
   // Lean toward well-known scents. Undated records and short runs are hard to try.
   if(ease===2)quality+=4
   else if(!ease&&(!Number(x.r[2])||shortRun.test(x.r[0])))quality-=4
  }
  if(!similar)quality-=leanPenalty(lean,x.r[9])+(everydayHouses.has(x.r[1])&&!ownHouses.has(x.r[1])?14:0)
  const list=ease?shops:finds
  if(list.length===shortlist&&quality<=list[shortlist-1].quality)continue
  const line=lineOf(x.r,x.notes)
  if(owned.get(line.house)?.some(o=>sameLine(o,line)))continue
  let shared
  if(similar){
   const v=scentVector(x.r[7],x.notes)
   shared=[...new Set([...x.r[7].map(a=>'a'+a),...x.notes.map(n=>'n'+canonicalNote(n))].filter(k=>target.has(k)).sort((a,b)=>target.get(b)*v.get(b)-target.get(a)*v.get(a)).map(k=>k.slice(1)))]
   if(shared.length<2&&!compared.has(id))continue
  }
  offer(list,{x,quality,base,shared,line,penalty:0})
 }
 const all=()=>[...shops,...finds]
 for(const c of all())c.v=scentVector(c.x.r[7],c.x.notes)
 if(daily){
  for(const c of all()){
   const r=c.x.r,id=r[8]
   c.context=Math.min(2,context.filter(k=>r[7].some(a=>a.includes(k))).length)
   c.overlap=0
   for(const v of collection)c.overlap=Math.max(c.overlap,scentSimilarity(c.v,v))
   c.repeat=seen.has(id)?3:0
  }
 }
 const out=[]
 while(shops.length+finds.length&&out.length<(drop?5:daily?4:6)){
  const slot=out.length
  const rank=c=>{
   if(!daily)return c.quality-c.penalty
   const adjusted=c.quality-c.penalty-c.repeat
   if(!slot)return adjusted+c.context*.75
   if(slot===1)return adjusted+.6*(c.base-c.quality)
   if(slot===2)return adjusted+1.5*c.context-10*c.overlap
   return adjusted-6*c.overlap-c.penalty*.5
  }
  const top=list=>{
   let best=0
   for(let i=1;i<list.length;i++)if(rank(list[i])>rank(list[best]))best=i
   return best
  }
  const shop=top(shops),find=top(finds)
  const shopRank=shops.length?rank(shops[shop]):-Infinity,findRank=finds.length?rank(finds[find]):-Infinity
  // Similar shows the closest match on even slots and a findable one on odd slots.
  // Daily and taste picks alternate, findable first.
  let list
  if(similar)list=shopRank>=findRank||slot%2&&shopRank>=findRank-similarMargin?shops:finds
  // With nothing to go on yet, unknown names help nobody. Stay with findable scents,
  // and leave one discovery for someone who has only started.
  else if(shops.length&&(!enough||profile.support<6&&slot!==3))list=shops
  else list=slot%2?(findRank>=shopRank-mixMargin?finds:shops):(shopRank>=findRank-mixMargin?shops:finds)
  let best=list===shops?shop:find
  if(daily&&slot===3){
   const pool=list.filter(c=>rank(c)>=rank(list[best])-7).sort((a,b)=>rank(b)-rank(a)).slice(0,32)
   best=list.indexOf(pool[Math.abs(Math.trunc(m.day||0))%pool.length])
  }
  const chosen=list.splice(best,1)[0],r=chosen.x.r
  if(daily)out.push(r[8])
  else{
   const match=similar?null:evaluateFit(chosen.v,profile,true,stageReady?catalogStages(chosen.x):undefined)
   out.push({r,score:match?.score,shared:chosen.shared||(match.positive.length?match.positive:match.parts.development.notes)})
  }
  for(const pool of [shops,finds])for(let i=pool.length-1;i>=0;i--){
   const candidate=pool[i]
   if(sameLine(chosen.line,candidate.line)){pool.splice(i,1);continue}
   const sameHouse=r[1]===candidate.x.r[1]
   const likeness=scentSimilarity(chosen.v,candidate.v)
   const penalty=similar?(sameHouse?3:0):(sameHouse?9:0)+Math.max(0,likeness-.38)*24
   candidate.penalty=Math.max(candidate.penalty,penalty)
  }
 }
 // With very strict filters a repeat still beats an empty page.
 if(daily&&!out.length&&recent.size)return recommendations({...m,recent:[]})
 // Slots decide what is included. People read the list best match first.
 if(m.mode==='taste')out.sort((a,b)=>b.score-a.score)
 return {seq:m.seq,out}
}
// Scents that match what someone asked for in words, like coffee under a price. Leading
// with the scent counts far more than listing it, and scents people can find come first.
function findScents(m){
 const profile=makeProfile(m.taste||{}),known=profile.stages.size||profile.pairs.size||profile.neighbors.length||profile.loves.size||profile.evidence.size,fit=known?fastFit(profile):null
 const want=m.want||[],also=m.also||[],skip=new Set(m.exclude),hidden=new Set(m.hidden),owned=[],list=[]
 for(const x of rows)if(skip.has(x.r[8]))owned.push(lineOf(x.r,x.notes))
 // What they turned down in words counts further down the list, as in hasScent.
 const refused=(m.avoid||[]).filter(w=>!want.includes(w)),avoid=new Set([...refused,...avoidedAccords(profile)].filter(w=>!want.includes(w))),avoidNotes=[...(m.avoid||[]),...avoidedNotes(profile)].filter(w=>!want.includes(w))
 const listsNote=(x,w)=>listsWord(x.notes,w)
 for(let i=0;i<rows.length;i++){
  const x=rows[i],r=x.r,id=r[8]
  if(x.rare||skip.has(id)||hidden.has(id)||!r[7].length||!x.notes.length)continue
  if(m.gender&&r[9]!==m.gender&&r[9]!=='unisex')continue
  const level=priceLevel(r)
  if(m.max&&level>m.max)continue
  if(r[7].slice(0,3).some(a=>avoid.has(a))||refused.length&&r[7].slice(0,5).some(a=>refused.includes(a))||avoidNotes.length&&hasNote(x.notes,avoidNotes))continue
  let quality=0,missing=0
  for(const w of want){
   const place=r[7].indexOf(w),listed=listsNote(x,w)
   if(place<0&&!listed){missing++;continue}
   quality+=(place<0?0:56-14*place)+(listed?16:0)+(new RegExp('\\b'+w+'\\b','i').test(r[0])?8:0)
  }
  if(want.length&&missing===want.length)continue
  if(want.length)quality=quality/want.length-missing*22
  if(m.season&&!(x.seasons??=seasonOf([...r.slice(0,3),x.notes.join(', '),...r.slice(4)])).includes(m.season))continue
  for(const w of also)if(r[7].slice(0,4).includes(w)||listsNote(x,w))quality+=12
  const value=fit?fit(i):0
  if(!want.length&&fit&&value<50)continue
  quality+=value?(value-50)*(want.length?.25:1):0
  const ease=x.ease??=shopEase(r)
  quality+=ease===2?18:ease?10:!Number(r[2])||shortRun.test(r[0])?-26:level?0:-16
  quality-=(everydayHouses.has(r[1])?14:0)+(m.max&&!level?14:0)+leanPenalty(m.gender?[]:(m.taste||{}).lean,r[9])
  if(list.length<120||quality>list[list.length-1].quality){list.push({x,quality,level});list.sort((a,b)=>b.quality-a.quality);if(list.length>120)list.pop()}
 }
 const out=[],lines=[...owned],houses=new Map()
 while(list.length&&out.length<6){
  let best=0;const rank=c=>c.quality-12*(houses.get(c.x.r[1])||0)
  for(let i=1;i<list.length;i++)if(rank(list[i])>rank(list[best]))best=i
  const {x}=list.splice(best,1)[0],line=lineOf(x.r,x.notes)
  if(lines.some(o=>o.house===line.house&&sameLine(o,line)))continue
  lines.push(line);houses.set(x.r[1],(houses.get(x.r[1])||0)+1);out.push({r:x.r})
 }
 return {seq:m.seq,out}
}
const avoidedNotes=p=>p.avoidedNotes??=[...p.avoids].filter(k=>k[0]==='n').map(k=>k.slice(1))
const avoidedAccords=p=>p.avoidedAccords??=[...p.avoids].filter(k=>k[0]==='a').map(k=>k.slice(1))

// Notes that show up far more often in new releases than they used to. This counts
// our own catalog only. It uses no votes or popularity. Our two sources spell some
// notes differently, which looks like a huge jump, so extreme rises are left out.
let rising
function risingNotes(){
 if(rising?.rows===rows)return rising.out
 // Brands announce next year's scents early, and a handful would shift every window by a year.
 const thisYear=new Date().getFullYear();let latest=0
 for(const {r,rare} of rows)if(!rare&&Number(r[2])<=thisYear)latest=Math.max(latest,Number(r[2]))
 const fresh=new Map(),before=new Map();let freshTotal=0,beforeTotal=0
 for(const x of rows){
  const year=Number(x.r[2]),now=year>=latest-2
  if(x.rare||!now&&(year<latest-14||year>latest-5||!year))continue
  now?freshTotal++:beforeTotal++
  const counts=now?fresh:before
  for(const n of new Set(x.notes.map(canonicalNote)))counts.set(n,(counts.get(n)||0)+1)
 }
 const list=[...fresh].map(([n,k])=>[n,k/freshTotal,(before.get(n)||0)/(beforeTotal||1)])
  .filter(([n,now,then])=>now>=.012&&then>=.002&&now/then>=1.6&&now/then<=8&&!/\babsolute\b|\baccord\b|\bnotes?$/.test(n))
  .sort((a,b)=>b[1]/b[2]-a[1]/a[2]).map(x=>x[0])
 const out=[]
 // "Coconut milk" says nothing new once milk is on the list.
 for(const n of list)if(!out.some(o=>(' '+n+' ').includes(' '+o+' ')||(' '+o+' ').includes(' '+n+' ')))out.push(n)
 rising={rows,out:out.slice(0,12)}
 return rising.out
}

// Fragrance names inside a sentence, longest first, found in one pass. If they said the
// house too, that one wins. `known` skips words that are also ordinary English.
let nameTable
// A rare scent's name counts only when the house is there too, because so many of them are
// ordinary words, like "Date Night" or "Why Not".
async function namesIn(m){
 if(nameTable?.rows!==rows)nameTable={rows,names:new Set(rows.map(x=>x.name)),common:new Set(rows.filter(x=>!x.rare).map(x=>x.r[8]))}
 const tokens=m.q.replace(/[^\p{L}\p{N}'’&. ]/gu,' ').split(/\s+/).map(w=>w.replace(/^[.'’]+|[.'’]+$/g,'')).filter(Boolean).slice(0,40),said=clean(m.q),out=[],used=new Set()
 for(let size=Math.min(6,tokens.length);size&&out.length<8;size--)for(let i=0;i+size<=tokens.length&&out.length<8;i++){
  const span=Array.from({length:size},(_,n)=>i+n),name=tokens.slice(i,i+size).join(' '),key=clean(name)
  if(key.length<(size>1?6:4)||span.some(n=>used.has(n))||!nameTable.names.has(key)||size===1&&m.known?.includes(name.toLowerCase()))continue
  const same=(await queryCatalog({mode:'search',q:name,start:0,custom:[]})).out.filter(r=>clean(r[0])===key)
  const r=same.find(r=>said.includes(clean(r[1])))||same.find(r=>nameTable.common.has(r[8]))
  if(!r)continue
  if(size>1)span.forEach(n=>used.add(n))
  out.push({r,size,house:said.includes(clean(r[1]))})
 }
 return {seq:m.seq,out}
}
// ---------- Printed labels ----------
// Finds the bottle a label belongs to, for the bottle scan. Labels are read by a machine
// from a photo, so brands are shortened (YSL), letters are wrong (Sauvagc) and words like
// "natural spray" are mixed in. Each label gets its closest bottles, best first, and
// `same` is true only when the name and the house both agree and nothing else fits as well.
const houseNames={ysl:'yvessaintlaurent',saintlaurent:'yvessaintlaurent',mfk:'maisonfranciskurkdjian',franciskurkdjian:'maisonfranciskurkdjian',jpg:'jeanpaulgaultier',gaultier:'jeanpaulgaultier',dg:'dolcegabbana',dolceandgabbana:'dolcegabbana',ck:'calvinklein',pdm:'parfumsdemarly',marly:'parfumsdemarly',margiela:'maisonmartinmargiela',maisonmargiela:'maisonmartinmargiela',replica:'maisonmartinmargiela',maisonmargielareplica:'maisonmartinmargiela',christiandior:'dior',rabanne:'pacorabanne',armani:'giorgioarmani',emporioarmani:'giorgioarmani',kilian:'bykilian',kilianparis:'bykilian',boss:'hugoboss',hugo:'hugoboss',jomalone:'jomalonelondon',lv:'louisvuitton',adp:'acquadiparma',thierrymugler:'mugler',ch:'carolinaherrera',viktorandrolf:'viktorrolf',vr:'viktorrolf',cdg:'commedesgarcons',tf:'tomford',narciso:'narcisorodriguez',ferragamo:'salvatoreferragamo',lauder:'esteelauder'}
const strengths=[['edp',/\b(l )?eau de parfum\b|\bedp\b/g],['edt',/\b(l )?eau de toilette\b|\bedt\b/g],['edc',/\beau de cologne\b|\bedc\b/g],['extrait',/\bextrait( de parfum)?\b/g],['parfum',/\b(le )?parfum\b/g]]
const labelNoise=/\b(natural spray|vaporisateur( natural spray)?|spray|atomi[sz]eur|new york|made in \w+|\d+([ .]\d+)? ?(ml|fl ?oz|oz|floz)|e? ?\d+([ .]\d+)? fl oz)\b/g
const simple=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\bn[°º]\s*/g,'no ').replace(/[‘’'`´]/g,' ').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\bone\b/g,'1')
const pressed=s=>s.replaceAll(' ','')
// How alike two words are, from 0 to 1, by the letters that would have to change.
// One row of the table is kept and written over, as this runs for every name in the catalog.
let edits=new Uint16Array(128)
function alike(a,b){
 if(a===b)return 1
 const n=a.length,m=b.length,most=Math.max(n,m)
 if(!n||!m||Math.abs(n-m)>most*.4)return 0
 if(m>=edits.length)edits=new Uint16Array(m+64)
 const row=edits
 for(let j=0;j<=m;j++)row[j]=j
 for(let i=1;i<=n;i++){
  const letter=a.charCodeAt(i-1);let corner=row[0],left=row[0]=i
  for(let j=1;j<=m;j++){
   const above=row[j];let cost=corner+(letter===b.charCodeAt(j-1)?0:1)
   if(above+1<cost)cost=above+1
   if(left+1<cost)cost=left+1
   corner=above;row[j]=left=cost
  }
 }
 return 1-row[m]/most
}
// "Sauvage Eau de Parfum" becomes its name and its strength, because the strength decides
// between two real bottles and says nothing about the name.
function labelParts(text,house=''){
 let s=' '+simple(text).replace(labelNoise,' ').replace(/\s+/g,' ')+' ',strength=''
 for(const [kind,rx] of strengths){const cut=s.replace(rx,' ');if(cut!==s){strength||=kind;if(cut.trim())s=cut}}
 s=s.replace(/\s+/g,' ').trim()
 // The house inside the name, like "Creed Aventus" or "Boss Bottled", counts for neither.
 // So do a line's name and the year of a reissue, which bottles rarely print.
 let year=/ (19|20)\d\d$/.exec(s)?.[0]||'',bare=year?s.slice(0,-5):s
 const drop=rx=>{const cut=bare.replace(rx,' ').replace(/\s+/g,' ').trim();if(cut)bare=cut}
 if(house){
  drop(new RegExp('\\b'+house+'\\b','g'))
  const own=house.split(' ').filter(w=>w.length>3&&!/^(maison|parfums?|acqua|perfumes|jean|paul)$/.test(w));if(own.length)drop(new RegExp('\\b('+own.join('|')+')\\b','g'))
  drop(/\b(emporio|xj 1861|blue? mediterraneo)\b/g);drop(/ (by|de|d)$/)
  if(/margiela/.test(house))drop(/\breplica\b/)
  if(/jo malone/.test(house))drop(/ cologne( intense)?$/)
 }
 return {core:pressed(bare),words:bare.split(' '),strength,year}
}
let labelTable
function labelRows(){
 if(labelTable?.rows===rows)return labelTable
 const houses=new Map()
 for(const x of rows){
  const key=pressed(simple(x.r[1]));if(!key)continue
  if(!houses.has(key))houses.set(key,{key,plain:simple(x.r[1]),list:[]})
  houses.get(key).list.push(x)
 }
 return labelTable={rows,houses:[...houses.values()]}
}
const partsOf=(x,house)=>x.label??=labelParts(x.r[0],house)
const houseKey=text=>{const k=pressed(simple(text).replace(/\b(parfums?|paris|london|new york|fragrances?|perfumes?|beauty|milano|and)\b/g,' '))||pressed(simple(text));return houseNames[k]||houseNames[pressed(simple(text))]||k}
function houseFit(key,house){
 if(!key)return 0
 if(key===house.key)return 1
 const own=house.short??=houseKey(house.plain)
 if(key===own)return 1
 if(Math.min(key.length,own.length)>=4&&(key.includes(own)||own.includes(key)))return .94
 const near=alike(key,own);return near>=.74?near:0
}
function nameFit(a,b){
 if(a.core===b.core)return 1
 const whole=alike(a.core,b.core)
 // Words can be missing or in another order. The word that carries the name has to be there,
 // so Spicebomb Extreme is closer to Spicebomb than to Flowerbomb Extreme. A word only one side has counts against it.
 // The same words come back in thousands of names, so each pair is compared once per label.
 const near=a.near??=new Map(),like=(w,v)=>{const k=w+' '+v;let n=near.get(k);if(n===undefined)near.set(k,n=alike(w,v));return n}
 const best=(w,list)=>Math.max(...list.map(v=>{const n=like(w,v);return n>=.7?n:0})),weight=w=>Math.max(1,Math.min(w.length,7))
 let hit=0,all=0
 for(const [x,y] of [[a,b],[b,a]])for(const w of x.words){const n=best(w,y.words),k=weight(w)*(x===b&&!n?1.5:1);hit+=k*n;all+=k}
 const main=w=>w.length>2&&!/^(extreme|intense|intensely|elixir|absolu|absolute|night|homme|pour|femme|men|women|man|woman|for|her|him|the|noir|black|sport|eau|cologne|le|la|de|du)$/.test(w)
 const shared=a.words.some(w=>main(w)&&b.words.some(v=>w[0]===v[0]&&like(w,v)>=.7))
 return Math.min(shared||whole>=.85?.97:.6,Math.max(whole>=.8?whole:whole*.85,hit/all*.96))
}
function matchLabel({brand='',name=''},extra){
 const {houses}=labelRows(),pools=[...houses]
 for(const x of extra)pools.push({key:pressed(simple(x.r[1])),plain:simple(x.r[1]),list:[x]})
 const said=simple(brand+' '+name),key=houseKey(brand),swapped=houseKey(name),inside=' '+said+' '
 const found=[]
 for(const house of pools){
  // The house may be printed in the name, or the two may have been read the wrong way round.
  let fit=Math.max(houseFit(key,house),name&&brand?houseFit(swapped,house)*.98:0)
  if(!fit&&house.plain.length>3&&inside.includes(' '+house.plain+' '))fit=.96
  if(!fit&&key.length>3)continue
  const texts=[name,...(houseFit(swapped,house)>houseFit(key,house)?[brand]:[]),...(fit&&!name?[brand]:[])].filter(Boolean)
  for(const text of texts){
   const label=labelParts(text,house.plain)
   if(!label.core||!fit&&(label.core.length<4||/^(perfume|parfum|cologne|eau|fragrance|intense|homme|femme|pourhomme|pourfemme|men|women)$/.test(label.core)))continue
   for(const x of house.list){
    const parts=partsOf(x,house.plain),n=nameFit(label,parts)
    if(n<(fit?.5:.9))continue
    // The strength read off the bottle picks between siblings. One that isn't printed in
    // the catalog's name is not a mistake, as most names leave it out.
    const strength=label.strength===parts.strength?0:!label.strength?-.03:!parts.strength?-.02:-.09
    const reissue=parts.year&&parts.year!==label.year?-.034:0
    const quirk=/\b(limited|edition|collector|flacon|summer|mist|oil|deodorant|gel|lotion)\b/.test(simple(x.r[0]))&&n<1?-.03:0
    found.push({x,n,fit,strength:label.strength,core:label.core,score:n*.8+(fit||.55)*.2+strength+reissue+quirk+(x.ease??=shopEase(x.r))*.004})
   }
  }
 }
 found.sort((a,b)=>b.score-a.score||a.x.name.length-b.x.name.length||Number(b.x.r[2])-Number(a.x.r[2]))
 const seen=new Set(),out=found.filter(f=>f.score>=.56&&!seen.has(f.x.r[8])&&seen.add(f.x.r[8])).slice(0,6),[top,next]=out
 // A twin has the same name, like the women's and men's bottle. Only they can say which.
 const twin=top&&out.some(f=>f!==top&&f.x.name===top.x.name&&f.x.r[9]!==top.x.r[9])
 // One says parfum and the other doesn't, so it may be a version the catalog lacks. The same
 // goes for a number that differs, like Cheirosa 62 and 67.
 const strong=s=>/^(parfum|extrait)$/.test(s),digits=s=>s.replace(/\D/g,''),part=top&&partsOf(top.x)
 const stronger=top&&(strong(top.strength)!==strong(part.strength)||digits(top.core)!==digits(part.core))
 const same=!!top&&top.n>=.9&&top.fit>=.74&&!twin&&!stronger&&(top.n===1||!next||next.x.name===top.x.name||top.score-next.score>.04)
 return {same,rows:out.map(f=>f.x.r)}
}
// Every note any scent lists, so a search can tell at once whether its words are one.
let noteTable
function noteNames(){
 if(noteTable?.rows!==rows){const all=new Set();for(const x of rows)for(const n of x.notes)all.add(n);noteTable={rows,names:new Set([...all].map(canonicalNote))}}
 return noteTable.names
}
async function queryCatalog(m){
 try{
 await (ready??=init())
 let extra=m.custom.map(r=>entry(r)),out=[]
 if(['daily','drop','similar','taste'].includes(m.mode))return recommendations(m)
 if(m.mode==='find')return findScents(m)
 if(m.mode==='named')return namesIn(m)
 if(m.mode==='labels')return {seq:m.seq,out:m.labels.map(l=>matchLabel(l,extra))}
 if(m.mode==='trends')return {seq:m.seq,out:risingNotes()}
 if(m.mode==='brands'){
 const counts=new Map()
 for(const {r} of (extra.length?[...extra,...rows]:rows))if(r[1])counts.set(r[1],(counts.get(r[1])||0)+1)
 return ({seq:m.seq,out:[...counts]})
 }
 if(m.mode==='house'){
 const matches=(extra.length?[...extra,...rows]:rows).filter(x=>x.r[1]===m.house)
 const rank=a=>{
 const scores=new Map()
 for(const v of a)if(v&&v!=='unknown')scores.set(v,(scores.get(v)||0)+1)
 return [...scores].sort((a,b)=>b[1]-a[1]).slice(0,4).map(pair=>pair[0])
 }
 const scents=matches.map(x=>[...x.r.slice(0,3),x.notes.join(", "),"","",x.perfumer,...x.r.slice(7)])
 return ({seq:m.seq,out:scents,notes:rank(matches.flatMap(x=>x.notes)),accords:rank(scents.flatMap(r=>r[7])),noses:rank(matches.flatMap(x=>x.perfumer.split(',').map(v=>v.trim())))})
 }
 if(m.mode==='search'){
 // A note is a filter of its own, so the words only narrow what has it. Older copies of the app still send the note as the words too.
 if(m.exactNote&&m.q===m.exactNote)m={...m,q:''}
 const typed=canonicalNote(m.q.trim().toLowerCase()),note=!m.exactNote&&(noteNames().has(typed)||extra.some(x=>x.notes.some(n=>canonicalNote(n)===typed)))?typed:''
 const exact=m.exactNote&&canonicalNote(m.exactNote)
 const terms=m.q.split(/\s+/).map(clean).filter(Boolean),key=clean(m.q)
 const buckets=Array.from({length:7},()=>[])
 let count=0
 for(let x of (extra.length?[...extra,...rows]:rows)){
 let r=x.r
 if(m.skip===r[8])continue
 if(exact&&!x.notes.some(n=>canonicalNote(n)===exact))continue
 if(m.gender&&r[9]!==m.gender||m.family&&!r[7].includes(m.family)||!terms.every(t=>x.key.includes(t)))continue
 if(m.season&&!(x.seasons??=seasonOf([...r.slice(0,3),x.notes.join(', '),...r.slice(4)])).includes(m.season))continue
 let k=!key||x.name===key||x.short===key?0:x.name.startsWith(key)||x.short.startsWith(key)?1:terms.every(t=>x.title.includes(t))?2:3
 // "No 5" means Chanel's, though others use the name too. So a famous scent that starts with
 // the words comes before an unknown one that is called just that, and rare ones come later.
 if(k<2)k=x.rare?3:(x.ease??=shopEase(r))===2?k:wideHouses.has(r[1])?k*2:key&&!k?2:3
 else k=k===3?6:x.rare?5:4
 count++;if(buckets[k].length<m.start+30)buckets[k].push(r)
 }
 return ({seq:m.seq,count,note,out:buckets.flat().slice(m.start,m.start+30)})
 }
 return {seq:m.seq,error:true}
 }catch(e){ready=null;return ({seq:m.seq,error:true})}
}

onmessage=async({data})=>postMessage(await queryCatalog(data))
