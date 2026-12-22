importScripts('frequency.js','model.js')
const clean=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
let rows,ready
function entry(r){
 const notes=notesOf(r),name=clean(r[0]),title=name+clean(r[1])
 return {r,perfumer:r[6]||"",notes,name,title,key:title+clean(notes.join('')+r[6])+clean(r[7].join('')),tags:[...r[7].map(v=>'a'+v),...notes.map(v=>'n'+v)]}
}
async function init(){
 let res=await fetch('data/index.json')
 const [w,items]=await res.json(),word=i=>w[i]
 rows=items.map(([id,name,b,y,g,a,n,p])=>{
 const x=entry([name,w[b],y,n.map(word).join(', '),'','',w[p],a.map(word),id,g])
 x.r[3]='';x.r[6]=''
 return x
 })
}
function recommendations(m){
 const daily=m.mode==='daily',similar=m.mode==='similar'
 const source=similar?m.seed[0]:null
 const target=source?scentVector(source[7],notesOf(source)):null
 const profile=makeProfile(m.taste||m)
 const skip=new Set(m.exclude),leaders=[]
 const enough=profile.pairs.size||profile.neighbors.length||profile.loves.size||profile.evidence.size||profile.avoids.size
 for(let i=0;i<rows.length;i++){
  const x=rows[i],id=x.r[8]
  if(skip.has(id)||!x.r[7].length||!x.notes.length)continue
  if(similar&&!x.tags.some(key=>target.has(key)))continue
  const v=scentVector(x.r[7],x.notes)
  let quality,score,shared
  if(similar){
   const common=x.tags.filter(k=>target.has(k))
   if(common.length<2)continue
   quality=100*scentSimilarity(v,target)
   shared=[...new Set(common.sort((a,b)=>target.get(b)*v.get(b)-target.get(a)*v.get(a)).map(k=>k.slice(1)))]
   if(shared.length<2)continue
  }else{
   const match=enough?evaluateFit(v,profile):null
   if(match?.blocked||match?.value<50)continue
   if(!daily&&!match)continue
   score=match?.score
   // Daily variation is bounded, so a weak candidate cannot eclipse a strong fit.
   let noise=(Number(id)^m.day)>>>0
   noise=Math.imul(noise^(noise>>>16),0x45d9f3b)
   noise=Math.imul(noise^(noise>>>16),0x45d9f3b)>>>0
   quality=(match?.value||50)+(daily?noise/4294967296*(match?2.2:5):0)
   if(!match)quality+=2/(1+i/1200)
  }
  if(leaders.length===100&&quality<=leaders[99].quality)continue
  leaders.push({x,quality,score,shared,v,penalty:0})
  leaders.sort((a,b)=>b.quality-a.quality)
  if(leaders.length>100)leaders.pop()
 }
 const out=[]
 while(leaders.length&&out.length<(daily?4:6)){
  let best=0
  for(let i=1;i<leaders.length;i++)if(leaders[i].quality-leaders[i].penalty>leaders[best].quality-leaders[best].penalty)best=i
  const chosen=leaders.splice(best,1)[0],r=chosen.x.r
  if(daily)out.push(r[8])
  else out.push({r,score:chosen.score,shared:chosen.shared||evaluateFit(chosen.v,profile,true).positive})
  for(const candidate of leaders){
   const sameHouse=r[1]===candidate.x.r[1]
   const likeness=scentSimilarity(chosen.v,candidate.v)
   const penalty=similar?(sameHouse?3:0):(sameHouse?9:0)+Math.max(0,likeness-.38)*24
   candidate.penalty=Math.max(candidate.penalty,penalty)
  }
 }
 return {seq:m.seq,out}
}

async function queryCatalog(m){
 try{
 await (ready??=init())
 let extra=m.custom.map(entry),out=[]
 if(['daily','similar','taste'].includes(m.mode))return recommendations(m)
 if(m.mode==='brands'){
 const counts=new Map()
 for(const {r} of [...extra,...rows])if(r[1])counts.set(r[1],(counts.get(r[1])||0)+1)
 return ({seq:m.seq,out:[...counts]})
 }
 if(m.mode==='house'){
 const matches=[...extra,...rows].filter(x=>x.r[1]===m.house)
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
 for(let x of [...extra,...rows]){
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
