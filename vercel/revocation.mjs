// Remembers sessions that were signed out. A short memory keeps storage reads
// low for files. Personal data always checks the stored list.
const FRESH=60000
export function revocations(bucket,life){
 const seen=new Map(),key=name=>'sessions/'+encodeURIComponent(name)
 async function load(name,fresh){
  const hit=seen.get(name)
  if(!fresh&&hit&&hit.until>Date.now())return hit
  const object=await bucket.get(key(name)),value=object?await object.json():{}
  const entry={etag:object?.etag,all:value.all||0,ended:value.ended||[],until:Date.now()+FRESH}
  seen.set(name,entry)
  return entry
 }
 return {
  async ended(session,fresh){
   const list=await load(session.name,fresh)
   return session.started<=list.all||list.ended.some(x=>x.id===session.id)
  },
  async end(session,everywhere){
   for(let attempt=0;attempt<5;attempt++){
    const {etag,all,ended}=await load(session.name,true),now=Date.now()
    const next=everywhere?{all:now,ended:[]}:{all,ended:[...ended.filter(x=>now-x.at<life&&x.id!==session.id),{id:session.id,at:now}]}
    const saved=await bucket.put(key(session.name),JSON.stringify(next),{onlyIf:etag?{etagMatches:etag}:{etagDoesNotMatch:'*'}})
    seen.delete(session.name)
    if(saved)return
   }
   throw Error('Could not record sign out')
  }
 }
}
