// In-memory stand-in with the same conditional write rules as R2.
export function memoryBucket(){
 const data=new Map()
 let version=0
 return {data,
  async get(key){
   const x=data.get(key)
   return x?{...x,body:new Response(x.raw).body,json:()=>new Response(x.raw).json()}:null
  },
  async put(key,raw,{onlyIf,...meta}={}){
   const now=data.get(key)
   if(onlyIf?.etagDoesNotMatch==='*'&&now||onlyIf?.etagMatches&&now?.etag!==onlyIf.etagMatches)return null
   const entry={...meta,raw,etag:String(++version)}
   data.set(key,entry);return entry
  },
  async delete(keys){for(const k of [].concat(keys))data.delete(k)},
  async list({prefix}){return {objects:[...data.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key})),truncated:false}}
 }
}
