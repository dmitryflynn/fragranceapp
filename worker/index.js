const fail=(status=404)=>new Response(null,{status,headers:{'Cache-Control':'no-store'}})
const photo=(data,type,origin,age=3600)=>new Response(data,{headers:{'Content-Type':type,'Cache-Control':'private, max-age='+age,'X-Content-Type-Options':'nosniff','X-Photo-Source':origin}})
const imageType=b=>b[0]===255&&b[1]===216&&b[2]===255?'image/jpeg':String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP'?'image/webp':null
const PHOTO_LIMIT=300,PHOTO_BYTES=200000000
async function bounded(body,max){
 if(!body)return null
 let reader=body.getReader(),parts=[],total=0
 while(true){
 const {done,value}=await reader.read()
 if(done)break
 total+=value.length
 if(total>max){await reader.cancel();return null}
 parts.push(value)
 }
 return new Uint8Array(await new Blob(parts).arrayBuffer())
}

// One index per account lists its photos. It is the source for reads, limits and deletion.
const photoIndexes=new Map()
const photoIndexKey=who=>'accounts/'+encodeURIComponent(who)+'/photos.json'
async function photoIndex(env,who,fresh=false){
 const hit=photoIndexes.get(who)
 if(!fresh&&hit&&hit.until>Date.now())return hit
 const object=await env.BUCKET.get(photoIndexKey(who))
 // A damaged index must stop writes, or the next save would drop every photo.
 const value=object?await object.json():{photos:{}}
 const entry={etag:object?.etag,photos:value.photos||{},until:Date.now()+30000}
 if(photoIndexes.size>500)photoIndexes.clear()
 photoIndexes.set(who,entry)
 return entry
}
async function changePhotos(env,who,edit){
 for(let attempt=0;attempt<5;attempt++){
  const {etag,photos}=await photoIndex(env,who,true)
  const next={...photos}
  if(edit(next)===false)return false
  const saved=await env.BUCKET.put(photoIndexKey(who),JSON.stringify({photos:next}),{onlyIf:etag?{etagMatches:etag}:{etagDoesNotMatch:'*'}})
  photoIndexes.delete(who)
  if(saved)return photos
 }
 return null
}
const photoKeys=p=>p?Object.values(p.variants).map(v=>v.key):[]
async function discard(env,keys){
 if(keys.length)try{await env.BUCKET.delete(keys)}catch{console.error('Unused photo cleanup failed')}
}
async function removePhoto(env,who,id){
 const before=await changePhotos(env,who,photos=>photos[id]?void delete photos[id]:false)
 if(before)await discard(env,photoKeys(before[id]))
 if(trustGateway)await discard(env,['accounts/'+encodeURIComponent(who)+'/refs/'+id+'.json'])
}
async function removeAllPhotos(env,who){
 const {photos}=await photoIndex(env,who,true)
 const keys=Object.values(photos).flatMap(photoKeys)
 for(let i=0;i<keys.length;i+=500)await env.BUCKET.delete(keys.slice(i,i+500))
 await env.BUCKET.delete([photoIndexKey(who)])
 photoIndexes.delete(who)
 // References written before the index existed.
 if(trustGateway&&env.BUCKET.list){
  let page
  do{
   page=await env.BUCKET.list({prefix:'accounts/'+encodeURIComponent(who)+'/refs/',cursor:page?.cursor})
   if(page.objects.length)await env.BUCKET.delete(page.objects.map(x=>x.key))
  }while(page.truncated)
 }
}
async function savePhoto(req,env,id){
 const who=account(req,env),bucket=env.BUCKET
 if(!sameOrigin(req)||req.headers.get('x-accord')!=='photo')return fail(403)
 if(!who)return fail(401)
 if(!bucket)return fail(503)
 if((await parsed(await bucket.get(vaultKeys(who).current)))?.schema==='kolone-deleted')return fail(410)
 if(limited('photo:'+who,20))return slowDown()
 if(req.method==='DELETE'){await removePhoto(env,who,id);return reply({removed:true})}
 const data=await bounded(req.body,4200000)
 if(!data)return fail(413)
 let offset=0
 const parts=[]
 for(const w of ['128','384','768','1536']){
 if(offset+4>data.length)return fail(400)
 const len=new DataView(data.buffer).getUint32(offset);offset+=4
 const bytes=data.subarray(offset,offset+len);offset+=len
 const type=imageType(bytes)
 if(!type||len<32||len!==bytes.length)return fail(415)
 parts.push({w,bytes,type})
 }
 if(offset!==data.length)return fail(400)
 const fits=photos=>{
  const others=Object.entries(photos).filter(([k])=>k!==id)
  return others.length<PHOTO_LIMIT&&others.reduce((n,[,p])=>n+p.bytes,data.length)<=PHOTO_BYTES
 }
 if(!fits((await photoIndex(env,who,true)).photos))return fail(413)
 // A new folder per upload, so readers never see a half replaced set.
 const folder='accounts/'+encodeURIComponent(who)+'/photos/'+id+'/'+crypto.randomUUID()+'/'
 const record={bytes:data.length,date:Date.now(),variants:Object.fromEntries(parts.map(({w,type})=>[w,{key:folder+w,type}]))}
 let before=null
 try{
  await Promise.all(parts.map(({w,bytes,type})=>bucket.put(folder+w,bytes,{httpMetadata:{contentType:type}})))
  before=await changePhotos(env,who,photos=>fits(photos)?void(photos[id]=record):false)
 }finally{
  if(!before)await discard(env,photoKeys(record))
 }
 if(!before)return fail(before===false?413:503)
 await discard(env,photoKeys(before[id]))
 return reply({saved:true})
}
async function ownerPhoto(req,env,id,size){
 const who=account(req,env)
 if(!who||!env.BUCKET)return null
 const fresh=Number(new URL(req.url).searchParams.get('v'))>0
 const found=(await photoIndex(env,who,fresh)).photos[id]?.variants[size]
 if(found){
  const etag='"'+found.key.split('/').slice(-2).join('-')+'"',headers={ETag:etag,'Cache-Control':'private, no-cache','X-Content-Type-Options':'nosniff','X-Photo-Source':'owner'}
  if(req.headers.get('if-none-match')===etag)return new Response(null,{status:304,headers})
  const object=await env.BUCKET.get(found.key)
  if(object)return new Response(object.body,{headers:{...headers,'Content-Type':found.type}})
 }
 if(!trustGateway)return null
 const pointer=await env.BUCKET.get('accounts/'+encodeURIComponent(who)+'/refs/'+id+'.json')
 if(!pointer)return null
 const object=await env.BUCKET.get((await pointer.json()).variants[size])
 return object?photo(object.body,object.httpMetadata.contentType,'owner',0):null
}

// Supplier images stay in memory, and in R2 on Sites, for as long as the supplier allows.
const previews=new Map()
let previewBytes=0
function remember(key,value){
 forget(key)
 previews.set(key,value);previewBytes+=value.bytes?.length||0
 for(const old of previews.keys()){
  if(previewBytes<=32000000&&previews.size<=2000)break
  forget(old)
 }
}
function forget(key){
 const old=previews.get(key)
 if(old){previewBytes-=old.bytes?.length||0;previews.delete(key)}
}
async function supplier(req,env,ctx,key,url,max,origin){
 const left=until=>Math.max(0,Math.floor((until-Date.now())/1000))
 const hit=previews.get(key)
 if(hit&&hit.until>Date.now())return hit.bytes?photo(hit.bytes,hit.type,origin,left(hit.until)):fail()
 const store=trustGateway?env.BUCKET:null
 try{
  const cached=await store?.get(key),until=Number(cached?.customMetadata?.until)
  if(until>Date.now())return photo(cached.body,cached.httpMetadata?.contentType||'image/jpeg',origin,left(until))
 }catch{}
 if(limited('supplier:'+(account(req,env)||'site'),3000))return slowDown()
 try{
  if(typeof url==='function')url=await url()
  if(!url){remember(key,{until:Date.now()+600000});return fail()}
  const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(6500)})
  if(!r.ok){
   if(r.status===404)remember(key,{until:Date.now()+600000})
   return fail()
  }
  const bytes=await bounded(r.body,max),type=bytes&&(imageType(bytes)||((origin==='brand'||origin==='shop')&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)?'image/png':null))
  if(!type)return fail()
  const policy=r.headers.get('cache-control')||''
  const ttl=Math.min(86400,Number(policy.match(/max-age=(\d+)/i)?.[1]||0))
  const response=photo(bytes,type,origin,ttl)
  if(/private|no-store|no-cache/i.test(policy))response.headers.set('Cache-Control','no-store')
  else if(ttl){
   const until=Date.now()+ttl*1000
   remember(key,{bytes,type,until})
   if(store)ctx.waitUntil(store.put(key,bytes,{httpMetadata:{contentType:type},customMetadata:{source:url,until:String(until)}}).catch(()=>{}))
  }
  return response
 }catch{return fail(502)}
}
// Scents that only shops list have no photo on Fragrantica. Theirs is the main picture of a
// shop page that catalog/shop-pages.txt names. Only those pages are ever asked.
let shopPages
function pictureAddress(found,page){
 if(typeof found!=='string'||!found)return null
 try{
  const url=new URL(found.replaceAll('&amp;','&'),page)
  // Shops copy pictures from all over. Anything that isn't a plain public web address is skipped.
  if(url.protocol==='http:')url.protocol='https:'
  if(url.protocol!=='https:'||url.port||url.username||!/^([a-z\d-]+\.)+[a-z]{2,}$/.test(url.hostname)||/\.(local|internal|localhost)$/.test(url.hostname))return null
  if(url.hostname==='cdn.shopify.com'||url.pathname.startsWith('/cdn/shop/'))url.searchParams.set('width','600')
  return url.href
 }catch{return null}
}
async function shopPicture(id){
 shopPages??=asset(null,null,'/data/shop-pages.json').json().catch(e=>{shopPages=null;throw e})
 for(const place of (await shopPages)[id]||[])try{
  const page='https://'+place,product=/\/products\/[^/]+$/.test(place)
  const r=await fetch(product?page+'.js':page,{signal:AbortSignal.timeout(4000)})
  if(!r.ok){await r.body?.cancel();continue}
  const bytes=await bounded(r.body,3000000),text=bytes?new TextDecoder().decode(bytes):''
  let found
  if(product){const item=JSON.parse(text);found=item.featured_image||item.images?.[0]}
  else{
   const tag=text.match(/<meta[^>]*\b(?:property|name)=["']og:image(?::secure_url)?["'][^>]*>/i)?.[0]
   found=tag?.match(/\bcontent=["']([^"']+)/i)?.[1]
  }
  const address=pictureAddress(found,page)
  if(address)return address
 }catch{}
 return null
}
async function bottle(req,env,ctx,id,size){
 if(req.method==='POST'||req.method==='DELETE')return savePhoto(req,env,id)
 if(req.method!=='GET')return fail(405)
 try{
  const own=!new URL(req.url).searchParams.has('catalog')&&await ownerPhoto(req,env,id,size)
  if(own)return own
 }catch{console.error('Owner photo read failed')}
 if(!valid.has(id))return fail()
 if(id.length===12)return supplier(req,env,ctx,'shop/'+id+'.jpg',()=>shopPicture(id),2000000,'shop')
 return supplier(req,env,ctx,'preview/'+id+'.jpg','https://fimgs.net/mdimg/perfume-thumbs/375x500.'+photoOf(id)+'.jpg',600000,'catalog')
}
async function scopeFor(req,env){
 const who=account(req,env)
 if(!who)return ''
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode((trustGateway?'sites:':'web:')+who))
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}
async function route(req,env,ctx){
 let path=new URL(req.url).pathname
 if(path==='/client-session.js'){
  const id=await scopeFor(req,env)
  if(!id)return fail(401)
  return new Response('globalThis.koloneSession='+JSON.stringify({id,gateway:trustGateway,owner:!!env.OWNER,ai:!!env.AI,calendar:env.CALENDAR||'',pushKey:env.PUSH_KEY||''}),{headers:{'Content-Type':'application/javascript','Cache-Control':'private, no-store','Cross-Origin-Resource-Policy':'same-origin'}})
 }
 if(['/api/vault','/api/reminders','/api/friends'].includes(path)||path.startsWith('/bottle/')){
  const tag=req.headers.get('X-Kolone-Account')
  if((tag||env.REQUIRE_SCOPE&&req.method!=='GET')&&(!tag||tag!==await scopeFor(req,env)))return fail(403)
 }
 if(req.method==='GET'&&storeArt.has(path))return supplier(req,env,ctx,'store/'+encodeURIComponent(storeArt.get(path)),storeArt.get(path),600000,'brand')
 const mark=path.match(/^\/brand-art\/([1-9]\d{0,7})$/)
 if(mark&&req.method==='GET'&&brandArt.has(Number(mark[1])))return supplier(req,env,ctx,'brand-art/'+mark[1]+'.jpg','https://fimgs.net/mdimg/dizajneri/m.'+mark[1]+'.jpg',350000,'brand')
 const ingredient=path.match(/^\/ingredient\/([1-9]\d{0,7})$/)
 if(ingredient&&req.method==='GET'&&ingredients.has(Number(ingredient[1])))return supplier(req,env,ctx,'ingredient/'+ingredient[1]+'.jpg','https://fimgs.net/mdimg/sastojci/t.'+ingredient[1]+'.jpg',350000,'ingredient')
 if(path==='/api/vault')return vault(req,env)
 if(path==='/api/catalog')return lookup(req,env)
 if(path==='/api/reminders')return reminders(req,env)
 if(path==='/api/friends')return friends(req,env)
 if(path==='/account')return accountPage(req,env)
 let m=path.match(/^\/bottle\/(\d{1,14})\/(128|384|768|1536)$/)
 if(m&&(valid.has(m[1])||m[1].length===13))return bottle(req,env,ctx,m[1],m[2])
 if(path==='/')path='/index.html'
 if(!Object.hasOwn(files,path))return fail()
 if(!['GET','HEAD'].includes(req.method))return fail(405)
 return asset(req,env,path)
}
// For the server around this worker only. None of these are reachable by request.
export const internal={
 // What the hourly job may read and change.
 reminderStore:bucket=>({
  people:async()=>(await parsed(await bucket.get(REMINDERS)))?.people||{},
  allowed:pushHost,
  drop:endpoints=>dropSubscriptions(bucket,(name,x)=>endpoints.has(x.endpoint))
 }),
 // Signing out stops reminders on that device, or on all of them.
 signedOut:(bucket,who,session)=>dropSubscriptions(bucket,(name,x)=>name===who&&(!session||x.session===session)),
 erase:(bucket,who)=>eraseOnline({BUCKET:bucket},who),
 // Once someone can't sign in any more, the mark that stopped their devices can go too.
 dropMark:(bucket,who)=>bucket.delete([vaultKeys(who).current,'sessions/'+encodeURIComponent(who)])
}
export default {async fetch(req,env,ctx){
 try{return await route(req,env,ctx)}
 catch(e){
  // Log the kind and place only. Never log collections or account names.
  console.error('Request failed',new URL(req.url).pathname.split('/')[1],e?.name,e?.message)
  return fail(500)
 }
}}
function decodeBytes(encoded){
 const raw=atob(encoded),bytes=new Uint8Array(raw.length)
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
 return bytes
}
// Named after what is in it (scripts/pack.mjs), so it never changes.
const packedName=/^\/(app|pictures|search|cutout)-[0-9a-f]{16}\.(js|css)$/
function asset(req,env,path){
 const [type,encoded,etag]=files[path]
 const headers={'Content-Type':type,'Cache-Control':path.startsWith('/data/')?'private,max-age=3600':packedName.test(path)?'private, max-age=31536000, immutable':'no-cache',ETag:etag,'X-Content-Type-Options':'nosniff'}
 if((req?.headers.get('if-none-match')||'').replace(/^W\//,'')===etag)return new Response(null,{status:304,headers})
 const compressed=typeof encoded!=='string'?fileBytes(encoded):typeof Uint8Array.fromBase64==='function'?Uint8Array.fromBase64(encoded):decodeBytes(encoded)
 if(env?.PRECOMPRESSED&&/\bgzip\b/.test(req.headers.get('accept-encoding')||''))return new Response(compressed,{headers:{...headers,'Content-Encoding':'gzip',Vary:'Accept-Encoding'}})
 const body=new Response(compressed).body.pipeThrough(new DecompressionStream('gzip'))
 return new Response(body,{headers})
}
