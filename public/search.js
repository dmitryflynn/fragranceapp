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
onmessage=async({data:m})=>{
 try{
 await (ready??=init())
 let extra=m.custom.map(entry),out=[]
 if(m.mode==='brands'){
 const counts=new Map()
 for(const {r} of [...extra,...rows])if(r[1])counts.set(r[1],(counts.get(r[1])||0)+1)
 postMessage({seq:m.seq,out:[...counts]});return
 }
 if(m.mode==='house'){
 const matches=[...extra,...rows].filter(x=>x.r[1]===m.house)
 const rank=a=>{
 const scores=new Map()
 for(const v of a)if(v&&v!=='unknown')scores.set(v,(scores.get(v)||0)+1)
 return [...scores].sort((a,b)=>b[1]-a[1]).slice(0,4).map(pair=>pair[0])
 }
 const scents=matches.map(x=>[...x.r.slice(0,3),x.notes.join(", "),"","",x.perfumer,...x.r.slice(7)])
 postMessage({seq:m.seq,out:scents,notes:rank(matches.flatMap(x=>x.notes)),accords:rank(scents.flatMap(r=>r[7])),noses:rank(matches.flatMap(x=>x.perfumer.split(',').map(v=>v.trim())))})
 return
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
 postMessage({seq:m.seq,count,out:buckets.flat().slice(m.start,m.start+30)});return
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
 postMessage({seq:m.seq,out})
 }catch(e){ready=null;postMessage({seq:m.seq,error:true})}
}
