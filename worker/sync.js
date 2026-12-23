// Identity is provided by the private Sites gateway. Never accept an account ID in the body.
const account=req=>req.headers.get('oai-authenticated-user-id')
const reply=(value,status=200)=>Response.json(value,{status,headers:{'cache-control':'private, no-store'}})
async function vault(req,env){
 const who=account(req),bucket=env.BUCKET
 if(!who||!bucket)return fail(401)
 const key='collections/'+encodeURIComponent(who)+'/current'
 const old=await bucket.get(key)
 const revision=old?.etag||''
 const stored=old?await old.json():null
 const current=stored?.schema==='kolone-v2'?stored.current:stored
 const previous=stored?.schema==='kolone-v2'?stored.previous:null
 if(req.method==='GET'){
  const prior=new URL(req.url).searchParams.get('version')==='previous'
  return reply({revision,record:prior?previous:current,hasPrevious:!!previous})
 }
 if(req.method!=='POST'||!sameApp(req))return fail(403)
 const raw=await bounded(req.body,3500000)
 if(!raw)return fail(413)
 let body
 try{body=JSON.parse(new TextDecoder().decode(raw))}catch{return fail(400)}
 if(!validState(body?.record))return fail(400)
 if(body.revision!==revision)return fail(409)
 // Store both generations under the same conditional write. Failed requests
 // and racing devices cannot replace the recovery copy independently.
 const next={schema:'kolone-v2',current:body.record,previous:current}
 const result=await bucket.put(key,JSON.stringify(next),{onlyIf:old?{etagMatches:revision}:{etagDoesNotMatch:'*'}})
 if(!result)return fail(409)
 return reply({revision:result.etag})
}
function sameApp(req){return req.headers.get('origin')===new URL(req.url).origin&&req.headers.get('x-kolone')==='1'}
async function lookup(req){
 if(req.method!=='POST'||!sameApp(req))return fail(403)
 const bytes=await bounded(req.body,256000)
 if(!bytes)return fail(413)
 try{
 const m=JSON.parse(new TextDecoder().decode(bytes))
 if(!['search','house','brands','taste','similar','daily'].includes(m.mode))return fail(400)
 return reply(await queryCatalog(m))
 }catch{return fail(400)}
}
