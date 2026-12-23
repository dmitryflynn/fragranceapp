const fail=(status=404)=>new Response(null,{status,headers:{'Cache-Control':'no-store'}})
const remote=id=>'https://fimgs.net/mdimg/perfume-thumbs/375x500.'+id+'.jpg'
const photo=(data,type,origin,age=3600)=>new Response(data,{headers:{'Content-Type':type,'Cache-Control':'private, max-age='+age,'X-Content-Type-Options':'nosniff','X-Photo-Source':origin}})
const imageType=b=>b[0]===255&&b[1]===216&&b[2]===255?'image/jpeg':String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP'?'image/webp':null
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
async function bottle(req,env,ctx,id,size){
 const bucket=env.BUCKET,ref=account(req)?'accounts/'+encodeURIComponent(account(req))+'/refs/'+id+'.json':null
 if(req.method==='POST'){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('x-accord')!=='photo')return fail(403)
 if(!ref)return fail(401)
 if(!bucket)return fail(503)
 const data=await bounded(req.body,4200000)
 if(!data)return fail(413)
 let offset=0,keys={}
 for(const w of ['128','384','768','1536']){
 if(offset+4>data.length)return fail(400)
 const len=new DataView(data.buffer).getUint32(offset);offset+=4
 const bytes=data.subarray(offset,offset+len);offset+=len
 let type=imageType(bytes)
 if(!type||len<32||len!==bytes.length)return fail(415)
 keys[w]={bytes,type}
 }
 if(offset!==data.length)return fail(400)
 const variants={}
 for(const [w,{bytes,type}] of Object.entries(keys)){
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
 const key='objects/'+hash
 if(!await bucket.head(key))await bucket.put(key,bytes,{httpMetadata:{contentType:type}})
 variants[w]=key
 }
 await bucket.put(ref,JSON.stringify({id,source:'owner',date:Date.now(),variants}))
 return Response.json({saved:true})
 }
 if(req.method!=='GET')return fail(405)
 try{
 const pointer=ref&&await bucket?.get(ref)
 if(pointer){
 const meta=await pointer.json(),obj=await bucket.get(meta.variants[size])
 if(obj)return photo(obj.body,obj.httpMetadata.contentType,'owner',0)
 }
 }catch{}
 if(!valid.has(id))return fail()
 const cacheKey='preview/'+id+'.jpg'
 try{
 let cached=await bucket?.get(cacheKey)
 if(cached&&Date.now()<Number(cached.customMetadata.until))return photo(cached.body,'image/jpeg','catalog')
 let r=await fetch(remote(id),{redirect:'error',signal:AbortSignal.timeout(6500)})
 if(!r.ok)return fail()
 let bytes=await bounded(r.body,600000)
 if(!bytes||imageType(bytes)!=='image/jpeg')return fail()
 const policy=r.headers.get('cache-control')||''
 const ttl=Math.min(86400,Number(policy.match(/max-age=(\d+)/i)?.[1]||0))
 if(bucket&&ttl&&!/private|no-store|no-cache/i.test(policy))ctx.waitUntil(bucket.put(cacheKey,bytes,{customMetadata:{source:remote(id),until:String(Date.now()+ttl*1000)}}).catch(()=>{}))
 return photo(bytes,'image/jpeg','catalog',ttl)
 }catch{return fail(502)}
}
export default {async fetch(req,env,ctx){
 let path=new URL(req.url).pathname
 const ingredient=path.match(/^\/ingredient\/([1-9]\d{0,7})$/)
 if(ingredient&&req.method==='GET'&&ingredients.has(Number(ingredient[1]))){
  try{
   const upstream=await fetch('https://fimgs.net/mdimg/sastojci/t.'+ingredient[1]+'.jpg',{redirect:'error',signal:AbortSignal.timeout(10000)})
   if(!upstream.ok)return fail()
   const bytes=await bounded(upstream.body,350000),type=bytes&&imageType(bytes)
   if(!type)return fail()
   const policy=upstream.headers.get('cache-control')||''
   const response=photo(bytes,type,'ingredient',Math.min(86400,Number(policy.match(/max-age=(\d+)/i)?.[1]||0)))
   if(/no-store|private|no-cache/i.test(policy))response.headers.set('Cache-Control','no-store')
   return response
  }catch{return fail(502)}
 }
 if(path==='/api/vault')return vault(req,env)
 if(path==='/api/catalog')return lookup(req)
 let m=path.match(/^\/bottle\/(\d{1,14})\/(128|384|768|1536)$/)
 if(m&&(valid.has(m[1])||m[1].length===13))return bottle(req,env,ctx,m[1],m[2])
 if(path==='/')path='/index.html'
 if(!Object.hasOwn(files,path))return fail()
 return asset(path)
}}
function decodeBytes(encoded){
 const raw=atob(encoded),bytes=new Uint8Array(raw.length)
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
 return bytes
}
function asset(path){
 const [type,encoded]=files[path]
 const compressed=typeof Uint8Array.fromBase64==='function'?Uint8Array.fromBase64(encoded):decodeBytes(encoded)
 const body=new Response(compressed).body.pipeThrough(new DecompressionStream('gzip'))
 return new Response(body,{headers:{'Content-Type':type,'Cache-Control':path.startsWith('/data/')?'private,max-age=3600':'no-cache'}})
}