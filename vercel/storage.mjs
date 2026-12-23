import * as sdk from '@vercel/blob'
// The part of the R2 interface that the worker uses, backed by a private Vercel Blob store.
export function blobBucket(blob=sdk){
 const strong=etag=>etag?.replace(/^W\//,'')
 // Photo files never change once written. Everything else must be read from the origin.
 const fixed=key=>/\/photos\//.test(key)
 return {
  async get(key){
   const found=await blob.get(key,{access:'private',useCache:fixed(key)})
   if(!found||found.statusCode!==200)return null
   return {etag:strong(found.blob.etag),body:found.stream,httpMetadata:{contentType:found.blob.contentType},json:()=>new Response(found.stream).json()}
  },
  async put(key,value,{onlyIf,httpMetadata}={}){
   const body=typeof value==='string'?value:Buffer.from(value.buffer,value.byteOffset,value.byteLength)
   try{
    const saved=await blob.put(key,body,{access:'private',addRandomSuffix:false,allowOverwrite:!onlyIf?.etagDoesNotMatch,
     contentType:httpMetadata?.contentType||'application/json',cacheControlMaxAge:fixed(key)?2592000:60,...onlyIf?.etagMatches?{ifMatch:onlyIf.etagMatches}:{}})
    return {etag:strong(saved.etag)}
   }catch(e){
    if(e instanceof sdk.BlobPreconditionFailedError||onlyIf?.etagDoesNotMatch&&/already exists/i.test(e?.message))return null
    throw e
   }
  },
  async delete(keys){await blob.del([].concat(keys))}
 }
}
// Prove the live store behaves as the sync code assumes. Runs during each Vercel build.
export async function checkBucket(bucket){
 const key='selftest/'+crypto.randomUUID(),expect=(ok,what)=>{if(!ok)throw Error('Storage check failed: '+what)}
 try{
  expect(await bucket.get(key)===null,'missing key')
  const first=await bucket.put(key,'{"n":1}',{onlyIf:{etagDoesNotMatch:'*'}})
  expect(first?.etag,'create')
  expect(await bucket.put(key,'{"n":9}',{onlyIf:{etagDoesNotMatch:'*'}})===null,'create must not overwrite')
  const read=await bucket.get(key)
  expect(read.etag===first.etag&&(await read.json()).n===1,'read after create')
  const second=await bucket.put(key,'{"n":2}',{onlyIf:{etagMatches:first.etag}})
  expect(second?.etag&&second.etag!==first.etag,'matching update')
  expect(await bucket.put(key,'{"n":3}',{onlyIf:{etagMatches:first.etag}})===null,'stale update must fail')
  const last=await bucket.get(key)
  expect(last.etag===second.etag&&(await last.json()).n===2,'read after update')
 }finally{await bucket.delete([key])}
}
