importScripts('model.js')
const clean=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
let rows,postings,ready
function entry(r){
 const notes=notesOf(r),name=clean(r[0]),title=name+clean(r[1])
 return {r,perfumer:r[6]||"",notes,name,title,key:title+clean(notes.join('')+r[6])+clean(r[7].join('')),tags:[...r[7].map(v=>'a'+v),...notes.map(v=>'n'+v)]}
}
async function init(){
 let res=await fetch('data/index.json')
 const [w,items]=await res.json(),word=i=>w[i]
 postings=new Map()
 rows=items.map(([id,name,b,y,g,a,n,p])=>{
 const x=entry([name,w[b],y,n.map(word).join(', '),'','',w[p],a.map(word),id,g])
 x.r[3]='';x.r[6]=''
 for(const t of x.tags){if(!postings.has(t))postings.set(t,[]);postings.get(t).push(x)}
 return x
 })
}
async function queryCatalog(m){
 try{
 await (ready??=init())
 let extra=m.custom.map(entry),out=[]
 if(m.mode==='daily'){
  const weights=new Map(m.weights),skip=new Set(m.exclude),leaders=[]
  for(const x of rows){
   if(skip.has(x.r[8])||!x.r[7].length||!x.notes.length)continue
   let score=0,hits=0
   for(const t of x.tags){const v=weights.get(t)||0;score+=v;if(v>0)hits++}
   if(score<0)continue
   let rand=(Number(x.r[8])^m.day)>>>0
   rand=Math.imul(rand^(rand>>>16),0x45d9f3b)
   rand=Math.imul(rand^(rand>>>16),0x45d9f3b)>>>0
   score=score/Math.sqrt(x.tags.length)+Math.min(hits,4)+rand/4294967296*4
   if(leaders.length===40&&leaders[39].score>=score)continue
   leaders.push({score,x});leaders.sort((a,b)=>b.score-a.score);leaders.length=Math.min(40,leaders.length)
  }
  const houses=new Set(),selected=[]
  for(const {x} of leaders){
   if(houses.has(x.r[1]))continue
   if(selected.some(tags=>x.tags.filter(t=>tags.has(t)).length/Math.min(tags.size,x.tags.length)>.68))continue
   selected.push(new Set(x.tags))
   houses.add(x.r[1]);out.push(x.r[8]);if(out.length===4)break
  }
  for(const {x} of leaders){
   if(out.length>=4)break
   if(!out.includes(x.r[8]))out.push(x.r[8])
  }
  return {seq:m.seq,out}
 }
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
 let scores=new Map(),weights=new Map(),exclude=new Set(m.exclude)
 for(let r of m.seed)for(let t of entry(r).tags)weights.set(t,(weights.get(t)||0)+1)
 for(let f of m.prefs)weights.set('a'+f,5)
 for(let [t,v] of weights){
 let hits=postings.get(t)||[],weight=v*Math.log(1+rows.length/(hits.length+1))*(t[0]==='n'?1.35:1)
 for(let x of hits){
 if(exclude.has(x.r[8]))continue
 let item=scores.get(x)||{r:x.r,score:0,shared:[]}
 item.score+=weight/Math.sqrt(4+x.tags.length)
 item.shared.push([t.slice(1),weight*(t[0]==='n'?2:1)]);scores.set(x,item)
 }}
 for(let item of scores.values()){
 if(m.mode==='similar'&&item.shared.length<2)continue
 let at=out.findIndex(o=>o.score<item.score)
 if(at<0)at=out.length
 if(at<6){item.shared=item.shared.sort((a,b)=>b[1]-a[1]).map(v=>v[0]);out.splice(at,0,item);out.length=Math.min(out.length,6)}
 }
 return ({seq:m.seq,out})
 }catch(e){ready=null;return ({seq:m.seq,error:true})}
}

onmessage=async({data})=>postMessage(await queryCatalog(data))
