// Identity comes from the host, never from the request body. The Sites build
// trusts its private gateway header. Every other build must pass env.ACCOUNT
// after verifying a session, so a forged header is ignored there.
const account=(req,env)=>env.ACCOUNT||(trustGateway?req.headers.get('oai-authenticated-user-id'):null)
const reply=(value,status=200)=>Response.json(value,{status,headers:{'cache-control':'private, no-store'}})
const ARCHIVE_GAP=600000,HISTORY_BYTES=12000000
const vaultKeys=who=>{const base='collections/'+encodeURIComponent(who);return {current:base+'/current',history:base+'/history'}}
async function parsed(object){
 if(!object)return null
 try{return await object.json()}catch{throw Error('Unreadable stored object')}
}
// Best effort per running instance. It slows abuse, it is not a global quota.
const buckets=new Map()
function limited(key,max,span=60000){
 const now=Date.now()
 if(buckets.size>5000)for(const [k,v] of buckets)if(v.until<now)buckets.delete(k)
 let slot=buckets.get(key)
 if(!slot||slot.until<now)buckets.set(key,slot={count:0,until:now+span})
 return ++slot.count>max
}
const slowDown=()=>new Response(null,{status:429,headers:{'Retry-After':'30','Cache-Control':'no-store'}})
function collectionSize(s){
 return ['Shelf','Wishlist','Samples','custom','wears','prefs','lovedNotes','avoidedNotes','houses','avoid'].reduce((n,k)=>n+(s[k]?.length||0),0)+
  ['inventory','trials','feedback','saved'].reduce((n,k)=>n+Object.keys(s[k]||{}).length,0)+
  Object.keys(s).filter(k=>/^(rating|note)\d+$/.test(k)&&s[k]).length
}
// Keep the ten newest snapshots, then the earliest from each older day.
function pruneHistory(entries){
 const seen=new Set(),days=new Set(),kept=[]
 const sorted=[...entries].sort((a,b)=>b.saved-a.saved).filter(x=>!seen.has(x.saved)&&seen.add(x.saved))
 const recent=sorted.slice(0,10)
 for(const x of sorted.slice(10).reverse()){
  const day=new Date(x.saved).toISOString().slice(0,10)
  if(!days.has(day)){days.add(day);kept.unshift(x)}
 }
 const out=[...recent,...kept.slice(0,20)]
 let total=0
 return out.filter((x,i)=>(total+=JSON.stringify(x).length)<=HISTORY_BYTES||!i)
}
async function readHistory(bucket,who){
 const object=await bucket.get(vaultKeys(who).history),value=await parsed(object)
 return {object,entries:Array.isArray(value?.entries)?value.entries:[]}
}
async function archive(bucket,who,snapshot){
 for(let attempt=0;attempt<4;attempt++){
  const {object,entries}=await readHistory(bucket,who)
  const next={schema:'kolone-history-v1',entries:pruneHistory([...entries,snapshot])}
  if(await bucket.put(vaultKeys(who).history,JSON.stringify(next),{onlyIf:object?{etagMatches:object.etag}:{etagDoesNotMatch:'*'}}))return true
 }
 return false
}
function removedEntries(old,next){
 for(const key of ['Shelf','Samples','Wishlist','lovedNotes','avoidedNotes','prefs','avoid','houses']){
  const remaining=new Set(next[key])
  if(old[key]?.some(id=>!remaining.has(id)))return true
 }
 return false
}
async function vault(req,env){
 const who=account(req,env),bucket=env.BUCKET
 if(!who||!bucket)return fail(401)
 const key=vaultKeys(who).current
 const old=await bucket.get(key)
 const revision=old?.etag||''
 const stored=await parsed(old)
 // A deleted account stays deleted until its owner turns backup on again.
 // Without this, a phone with sync enabled would upload everything again.
 if(stored?.schema==='kolone-deleted')return fail(410)
 const wrapped=stored?.schema==='kolone-v2'
 const current=wrapped?stored.current:stored
 const previous=wrapped?stored.previous:null
 if(old&&!validState(current))throw Error('Invalid stored collection')
 if(req.method==='GET'){
  const query=new URL(req.url).searchParams,version=query.get('version')
  if(query.has('history')){
   const {entries}=await readHistory(bucket,who)
   return reply({history:entries.map(x=>({version:String(x.saved),items:collectionSize(x.record)}))})
  }
  if(/^\d{1,16}$/.test(version||'')){
   const match=(await readHistory(bucket,who)).entries.find(x=>String(x.saved)===version)
   return match?reply({revision,record:match.record}):fail()
  }
  return reply({revision,record:version==='previous'?previous:current,hasPrevious:!!previous})
 }
 if(req.method!=='POST'||!sameApp(req))return fail(403)
 if(limited('vault:'+who,60))return slowDown()
 const raw=await bounded(req.body,3500000)
 if(!raw)return fail(413)
 let body
 try{body=JSON.parse(new TextDecoder().decode(raw))}catch{return fail(400)}
 if(!validState(body?.record))return fail(400)
 if(body.revision!==revision)return fail(409)
 if(current&&JSON.stringify(current)===JSON.stringify(body.record))return reply({revision})
 const now=Date.now()
 let archived=wrapped&&stored.archived||0
 // Snapshot the outgoing copy before each burst of edits, and always before
 // a save that removes something. If that fails, refuse the save.
 if(current&&(now-archived>ARCHIVE_GAP||collectionSize(body.record)<collectionSize(current)||removedEntries(current,body.record))){
  if(!await archive(bucket,who,{saved:wrapped&&stored.saved||now-1,record:current}))return fail(503)
  archived=now
 }
 // Store both generations under the same conditional write. Failed requests
 // and racing devices cannot replace the recovery copy independently.
 const next={schema:'kolone-v2',current:body.record,previous:current,saved:now,archived}
 const result=await bucket.put(key,JSON.stringify(next),{onlyIf:old?{etagMatches:revision}:{etagDoesNotMatch:'*'}})
 if(!result)return fail(409)
 return reply({revision:result.etag})
}
function sameApp(req){return sameOrigin(req)&&req.headers.get('x-kolone')==='1'}
function sameOrigin(req){return req.headers.get('origin')===new URL(req.url).origin}

// Check catalog queries before they reach the shared index.
const texts=(x,max=200)=>Array.isArray(x)?x.filter(v=>typeof v==='string'&&v.length<=200).slice(0,max):[]
const pairsOf=(x,max)=>Array.isArray(x)?x.filter(v=>Array.isArray(v)&&typeof v[0]==='string'&&Number.isFinite(v[1])).slice(0,max):[]
const catalogRow=r=>Array.isArray(r)&&r.length>=10&&r.length<=20&&r.slice(0,7).every(v=>typeof v==='string'&&v.length<=4000)&&Array.isArray(r[7])&&r[7].every(v=>typeof v==='string')&&typeof r[8]==='string'&&(r[12]==null||Array.isArray(r[12])&&r[12].every(v=>typeof v==='string'))
// An average and how many scents it comes from.
const tally=(x,most)=>Array.isArray(x)&&Number.isFinite(x[0])&&Number.isFinite(x[1])&&Math.abs(x[0])<=most?[x[0],Math.max(0,x[1])]:[0,0]
function cleanTaste(t){
 return {
  stages:pairsOf(t.stages,500).filter(([k,v])=>k.length<=205&&Math.abs(v)<=1),direct:Number.isInteger(t.direct)?t.direct:0,
  weights:pairsOf(t.weights,5000),counts:pairsOf(t.counts,5000),loves:texts(t.loves,500),avoids:texts(t.avoids,500),
  examples:Array.isArray(t.examples)?t.examples.filter(x=>Array.isArray(x)&&Number.isFinite(x[0])&&Array.isArray(x[1])&&Array.isArray(x[2])).slice(0,16).map(x=>[x[0],texts(x[1],60),texts(x[2],120),texts(x[3],120),typeof x[4]==='string'?x[4].slice(0,14):'']):[],
  pairs:Array.isArray(t.pairs)?t.pairs.filter(x=>Array.isArray(x)&&typeof x[0]==='string'&&typeof x[1]==='string'&&Number.isFinite(x[2])).slice(0,180):[],
  support:Number.isFinite(t.support)?t.support:0,season:typeof t.season==='string'?t.season:undefined,lean:texts(t.lean,3),
  spend:tally(t.spend,4),audience:tally(t.audience,1),
  houses:pairsOf(t.houses,200).filter(([k,v])=>k.length<=200&&Math.abs(v)<=6).map(x=>x.slice(0,2))
 }
}
function catalogQuery(m){
 const obj=x=>x&&typeof x==='object'&&!Array.isArray(x)
 const optional=v=>v==null||typeof v==='string'&&v.length<=200
 if(!obj(m)||!['search','house','brands','taste','similar','daily','drop','trends','find','named','labels'].includes(m.mode))return null
 if(m.custom!=null&&!(Array.isArray(m.custom)&&m.custom.length<=2000&&m.custom.every(catalogRow)))return null
 const out={mode:m.mode,seq:Number.isFinite(m.seq)?m.seq:undefined,custom:m.custom||[]}
 if(m.mode==='search'){
  if(!['q','exactNote','gender','family','season','skip'].every(k=>optional(m[k])))return null
  const start=Number(m.start??0)
  if(!Number.isInteger(start)||start<0||start>100000)return null
  return {...out,q:m.q||'',exactNote:m.exactNote,gender:m.gender,family:m.family,season:m.season,skip:m.skip,start}
 }
 if(m.mode==='named')return typeof m.q==='string'&&m.q.length<=300?{...out,q:m.q,known:texts(m.known,300)}:null
 if(m.mode==='labels'){
  const label=v=>typeof v==='string'?v.slice(0,80):''
  return Array.isArray(m.labels)&&m.labels.length<=30&&m.labels.every(obj)?{...out,labels:m.labels.map(l=>({brand:label(l.brand),name:label(l.name)}))}:null
 }
 if(m.mode==='house')return typeof m.house==='string'&&m.house?{...out,house:m.house}:null
 if(m.mode==='brands'||m.mode==='trends')return out
 if(m.exclude!=null&&!Array.isArray(m.exclude))return null
 out.hidden=texts(m.hidden,300)
 out.exclude=(m.exclude||[]).filter(v=>typeof v==='string')
 if(m.mode==='similar')return Array.isArray(m.seed)&&catalogRow(m.seed[0])?{...out,seed:[m.seed[0]],taste:cleanTaste(m.taste||{})}:null
 if(m.taste!=null&&!obj(m.taste))return null
 out.taste=cleanTaste(m.taste||m)
 out.shelf=texts(m.shelf,150)
 if(m.mode==='find'){
  if(!optional(m.gender)||!optional(m.season))return null
  return {...out,want:texts(m.want,4),also:texts(m.also,4),avoid:texts(m.avoid,8),gender:m.gender||'',season:m.season||'',max:[1,2,3,4].includes(m.max)?m.max:0}
 }
 if(m.mode==='daily'||m.mode==='drop'){
  if(!Number.isFinite(m.day)||!optional(m.season))return null
  out.season=m.season||undefined
  out.day=m.day
  out.recent=texts(m.recent,28)
  out.seen=texts(m.seen,120)
  out.context=texts(m.context,12)
 }
 return out
}
async function lookup(req,env){
 const who=account(req,env)
 if(!who)return fail(401)
 if(req.method!=='POST'||!sameApp(req))return fail(403)
 if(limited('catalog:'+who,180))return slowDown()
 const bytes=await bounded(req.body,256000)
 if(!bytes)return fail(413)
 let query
 try{query=catalogQuery(JSON.parse(new TextDecoder().decode(bytes)))}catch{}
 if(!query)return fail(400)
 const result=await queryCatalog(query)
 // The app falls back to its offline index only when the status is a failure.
 return result.error?fail(500):reply(result)
}
