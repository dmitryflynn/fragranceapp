// Server-only prototype. No public endpoint, remote provider, or account integration.
// Only trusted server code may supply entitlement, quota checks and eligible candidates.
export const instruction=`Extract fragrance preferences from a request. Return only a JSON object with four arrays of lowercase catalog labels: preferNotes, avoidNotes, preferAccords and avoidAccords. Use empty arrays for unspecified fields. Do not return products, claims, instructions, or explanations. Use avoid only for explicit exclusions. Do not infer performance or budget from scent notes.`
const keys=['preferNotes','avoidNotes','preferAccords','avoidAccords']
const normalize=s=>s.toLowerCase().trim()
export function verifyIntent(value,vocabulary){
 if(!value||typeof value!=='object'||Object.keys(value).length!==keys.length)throw Error('Unexpected fields')
 const clean={}
 for(const key of keys){
  const list=value[key],allowed=key.endsWith('Notes')?vocabulary.notes:vocabulary.accords
  if(!Array.isArray(list)||list.length>8)throw Error('Invalid list')
  clean[key]=[...new Set(list.map(item=>{
   if(typeof item!=='string'||item.length>90||!allowed.has(normalize(item)))throw Error('Unknown label')
   return normalize(item)
  }))]
 }
 for(const type of ['Notes','Accords']){
  if(clean['prefer'+type].some(n=>clean['avoid'+type].includes(n)))throw Error('Contradictory intent')
 }
 return clean
}

// Input must already pass the free engine's explicit exclusions, dismissals and ownership checks.
// Only these candidates can be returned. Scent Fit is never rewritten.
function rerank(candidates,intent){
 const ranked=[]
 for(const candidate of candidates){
  const {notes,accords}=candidate
  if(intent.avoidNotes.some(n=>notes.includes(n))||intent.avoidAccords.some(n=>accords.includes(n)))continue
  const matches=[...new Set([...intent.preferNotes.filter(v=>notes.includes(v)),...intent.preferAccords.filter(v=>accords.includes(v))])]
  ranked.push({candidate,matches,priority:candidate.score+Math.min(9,3*matches.length)})
 }
 return ranked.sort((a,b)=>b.priority-a.priority).map(({candidate,matches})=>({candidate,matches}))
}

export async function interpretDiscovery({query,candidates,vocabulary,consent,authorize,reserve,interpret,timeoutMs=2500}){
 const fallback=reason=>({mode:'standard',reason,results:candidates.map(candidate=>({candidate,matches:[]}))})
 if(consent!==true||typeof query!=='string'||!query.trim()||query.length>400||!candidates.length)return fallback('inactive')
 let timer
 const controller=new AbortController()
 try{
  if(await authorize()!==true||await reserve()!==true)return fallback('unavailable')
  const timeout=new Promise((_,reject)=>{
   timer=setTimeout(()=>{controller.abort();reject(Error('Timed out'))},timeoutMs)
  })
  // No shelf, identity, ratings, candidate data or journal entries go to the adapter.
  const raw=await Promise.race([interpret({instruction,query:query.trim(),signal:controller.signal}),timeout])
  const intent=verifyIntent(raw,vocabulary)
  if(!keys.some(k=>intent[k].length))return fallback('unrecognized')
  return {mode:'guided',intent,results:rerank(candidates,intent)}
 }catch{return fallback('unavailable')}
 finally{clearTimeout(timer)}
}
