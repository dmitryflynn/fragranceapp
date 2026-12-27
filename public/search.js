importScripts('frequency.js','model.js','stock.js')
const clean=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
let rows,ready
function entry(r,notes=notesOf(r),perfumer=r[6]){
 const name=clean(r[0]),title=name+clean(r[1])
 return {r,perfumer:perfumer||'',notes,name,title,key:title+clean(notes.join(' ')+perfumer+r[7].join(' '))}
}
async function init(){
 const res=await fetch('data/index.json')
 const [w,items]=await res.json(),word=i=>w[i]
 // Reuse dictionary strings and discard compact rows as they are expanded.
 for(let i=0;i<items.length;i++){
  const [id,name,b,y,g,a,n,p,h,mask]=items[i]
  items[i]=entry([name,w[b],y,'','','','',a.map(word),id,g,'','',h?.map(word)||[]],n.map(word),w[p])
  items[i].mask=mask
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
  if(x.r[7].length&&x.notes.length)for(const [key,v] of scentVector(x.r[7],x.notes)){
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
 const avoid=new Set([...(m.avoid||[]),...avoidedAccords(profile)].filter(w=>!want.includes(w))),avoidNotes=[...(m.avoid||[]),...avoidedNotes(profile)].filter(w=>!want.includes(w))
 const listsNote=(x,w)=>x.notes.some(n=>canonicalNote(n)===canonicalNote(w)||n.endsWith(' '+w))
 for(let i=0;i<rows.length;i++){
  const x=rows[i],r=x.r,id=r[8]
  if(skip.has(id)||hidden.has(id)||!r[7].length||!x.notes.length)continue
  if(m.gender&&r[9]!==m.gender&&r[9]!=='unisex')continue
  const level=priceLevel(r)
  if(m.max&&level>m.max)continue
  if(r[7].slice(0,3).some(a=>avoid.has(a))||avoidNotes.length&&hasNote(x.notes,avoidNotes))continue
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
 let latest=0
 for(const {r} of rows)latest=Math.max(latest,Number(r[2])||0)
 const fresh=new Map(),before=new Map();let freshTotal=0,beforeTotal=0
 for(const x of rows){
  const year=Number(x.r[2]),now=year>=latest-2
  if(!now&&(year<latest-14||year>latest-5||!year))continue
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
async function namesIn(m){
 if(nameTable?.rows!==rows)nameTable={rows,names:new Set(rows.map(x=>clean(x.r[0])))}
 const tokens=m.q.replace(/[^\p{L}\p{N}'’&. ]/gu,' ').split(/\s+/).map(w=>w.replace(/^[.'’]+|[.'’]+$/g,'')).filter(Boolean).slice(0,40),said=clean(m.q),out=[],used=new Set()
 for(let size=Math.min(6,tokens.length);size&&out.length<8;size--)for(let i=0;i+size<=tokens.length&&out.length<8;i++){
  const span=Array.from({length:size},(_,n)=>i+n),name=tokens.slice(i,i+size).join(' '),key=clean(name)
  if(key.length<(size>1?6:4)||span.some(n=>used.has(n))||!nameTable.names.has(key)||size===1&&m.known?.includes(name.toLowerCase()))continue
  const same=(await queryCatalog({mode:'search',q:name,start:0,custom:[]})).out.filter(r=>clean(r[0])===key)
  const r=same.find(r=>said.includes(clean(r[1])))||same[0]
  if(!r)continue
  if(size>1)span.forEach(n=>used.add(n))
  out.push({r,size,house:said.includes(clean(r[1]))})
 }
 return {seq:m.seq,out}
}
async function queryCatalog(m){
 try{
 await (ready??=init())
 let extra=m.custom.map(r=>entry(r)),out=[]
 if(['daily','drop','similar','taste'].includes(m.mode))return recommendations(m)
 if(m.mode==='find')return findScents(m)
 if(m.mode==='named')return namesIn(m)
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
 const terms=m.q.split(/\s+/).map(clean).filter(Boolean),key=clean(m.q)
 const buckets=[[],[],[],[]]
 let count=0
 for(let x of (extra.length?[...extra,...rows]:rows)){
 let r=x.r
 if(m.skip===r[8])continue
 if(m.exactNote&&!x.notes.some(n=>canonicalNote(n)===canonicalNote(m.exactNote)))continue
 if(m.gender&&r[9]!==m.gender||m.family&&!r[7].includes(m.family)||!m.exactNote&&!terms.every(t=>x.key.includes(t)))continue
 if(m.season&&!(x.seasons??=seasonOf([...r.slice(0,3),x.notes.join(', '),...r.slice(4)])).includes(m.season))continue
 let k=!key||x.name===key?0:x.name.startsWith(key)?1:terms.every(t=>x.title.includes(t))?2:3
 count++;if(buckets[k].length<m.start+30)buckets[k].push(r)
 }
 return ({seq:m.seq,count,out:buckets.flat().slice(m.start,m.start+30)})
 }
 return {seq:m.seq,error:true}
 }catch(e){ready=null;return ({seq:m.seq,error:true})}
}

onmessage=async({data})=>postMessage(await queryCatalog(data))
