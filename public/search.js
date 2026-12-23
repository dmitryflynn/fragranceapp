importScripts('frequency.js','model.js')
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
  const [id,name,b,y,g,a,n,p,h]=items[i]
  items[i]=entry([name,w[b],y,'','','','',a.map(word),id,g,'','',h?.map(word)||[]],n.map(word),w[p])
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
  if(!hits&&!high&&!low&&!best&&!worst)return 0
  const gain=32*positive/mass+24*Math.max(0,best-worst)+18*high+21*Math.min(1,liked)
  const loss=38*negative/mass+27*Math.max(0,worst-best)-18*low+60*less
  const support=Math.min(1,.42+.14*Math.log1p(Math.min(profile.support,hits+1))+.07*Math.min(reliable,4)+(liked||less?.22:0))
  return Math.max(2,Math.min(98,50+(gain-loss)*support))
 }
}
// Reissues and collector editions of one scent share a line.
const special=/\b(collectors?|limited|edition|anniversary)\b/
function lineOf(r){
 const name=r[0].normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
 const stem=name.replace(/\b(eau de (parfum|toilette)|ed[pt]|collectors?|limited|edition|anniversary|vintage|refillable)\b/g,' ').replace(/ (19|20)\d\d\b/g,' ').replace(/\s+/g,' ').trim()||name
 return {house:r[1],stem,special:special.test(name)}
}
const sameLine=(a,b)=>a.house===b.house&&(a.stem===b.stem||a.special&&a.stem.startsWith(b.stem+' ')||b.special&&b.stem.startsWith(a.stem+' '))
function recommendations(m){
 const daily=m.mode==='daily',similar=m.mode==='similar'
 const source=similar?m.seed[0]:null
 const profile=makeProfile(m.taste||m)
 const skip=new Set(m.exclude),leaders=[],owned=new Map()
 const own=r=>{const line=lineOf(r);owned.has(line.house)?owned.get(line.house).push(line):owned.set(line.house,[line])}
 for(const x of rows)if(skip.has(x.r[8]))own(x.r)
 if(source)own(source)
 const enough=profile.pairs.size||profile.neighbors.length||profile.loves.size||profile.evidence.size||profile.avoids.size
 const {starts,ids,values,keys}=vectors(),fit=!similar&&enough?fastFit(profile):null
 let target,dense
 if(similar){
  target=scentVector(source[7],notesOf(source));dense=new Float64Array(keys.size)
  for(const [key,v] of target)if(keys.has(key))dense[keys.get(key)]=v
 }
 for(let i=0;i<rows.length;i++){
  const x=rows[i],id=x.r[8]
  if(starts[i]===starts[i+1]||skip.has(id))continue
  let quality
  if(similar){
   quality=0
   for(let j=starts[i];j<starts[i+1];j++)quality+=values[j]*dense[ids[j]]
   if(!quality)continue
   quality=100*Math.min(1,quality)
  }else{
   const value=fit?fit(i):0
   // Zero means nothing in common, or an avoided note. Only daily discovery may explore the first.
   if(value&&value<50||!value&&(!daily||hasNote(x.notes,avoidedNotes(profile))||leadsWith(x.r[7],avoidedAccords(profile))))continue
   // Daily variation is bounded, so a weak candidate cannot eclipse a strong fit.
   let noise=(Number(id)^m.day)>>>0
   noise=Math.imul(noise^(noise>>>16),0x45d9f3b)
   noise=Math.imul(noise^(noise>>>16),0x45d9f3b)>>>0
   quality=(value||50)+(daily?noise/4294967296*(value?16:5):0)
   if(!value)quality+=2/(1+i/1200)
  }
  if(leaders.length===100&&quality<=leaders[99].quality)continue
  const line=lineOf(x.r)
  if(owned.get(line.house)?.some(o=>sameLine(o,line)))continue
  let shared
  if(similar){
   const v=scentVector(x.r[7],x.notes)
   shared=[...new Set([...x.r[7].map(a=>'a'+a),...x.notes.map(n=>'n'+n)].filter(k=>target.has(k)).sort((a,b)=>target.get(b)*v.get(b)-target.get(a)*v.get(a)).map(k=>k.slice(1)))]
   if(shared.length<2)continue
  }
  leaders.push({x,quality,shared,line,penalty:0})
  leaders.sort((a,b)=>b.quality-a.quality)
  if(leaders.length>100)leaders.pop()
 }
 for(const c of leaders)c.v=scentVector(c.x.r[7],c.x.notes)
 const out=[]
 while(leaders.length&&out.length<(daily?4:6)){
  let best=0
  for(let i=1;i<leaders.length;i++)if(leaders[i].quality-leaders[i].penalty>leaders[best].quality-leaders[best].penalty)best=i
  const chosen=leaders.splice(best,1)[0],r=chosen.x.r
  if(daily)out.push(r[8])
  else{
   const match=similar?null:evaluateFit(chosen.v,profile,true)
   out.push({r,score:match?.score,shared:chosen.shared||match.positive})
  }
  for(let i=leaders.length-1;i>=0;i--){
   const candidate=leaders[i]
   if(sameLine(chosen.line,candidate.line)){leaders.splice(i,1);continue}
   const sameHouse=r[1]===candidate.x.r[1]
   const likeness=scentSimilarity(chosen.v,candidate.v)
   const penalty=similar?(sameHouse?3:0):(sameHouse?9:0)+Math.max(0,likeness-.38)*24
   candidate.penalty=Math.max(candidate.penalty,penalty)
  }
 }
 return {seq:m.seq,out}
}
const avoidedNotes=p=>p.avoidedNotes??=[...p.avoids].filter(k=>k[0]==='n').map(k=>k.slice(1))
const avoidedAccords=p=>p.avoidedAccords??=[...p.avoids].filter(k=>k[0]==='a').map(k=>k.slice(1))

async function queryCatalog(m){
 try{
 await (ready??=init())
 let extra=m.custom.map(r=>entry(r)),out=[]
 if(['daily','similar','taste'].includes(m.mode))return recommendations(m)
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
 if(m.exactNote&&!x.notes.includes(m.exactNote))continue
 if(m.gender&&r[9]!==m.gender||m.family&&!r[7].includes(m.family)||!terms.every(t=>x.key.includes(t)))continue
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
