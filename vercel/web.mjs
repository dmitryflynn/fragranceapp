// Looks something up on the web for Ask KOLONE, using Tavily.
//
// It works without a key at a low limit, which is enough for one owner to test with. Put a
// free key in Vercel as TAVILY_API_KEY for more. Only a few search words are ever sent.
// What comes back was written by strangers, so it is cut short, kept as plain text and
// treated as information. If anything goes wrong it returns null and the answer says so.
const endpoint='https://api.tavily.com/search'
// Posts are too easy to fake, and Fragrantica's pages are theirs.
const skipped=/(^|\.)(fragrantica\.[a-z.]+|instagram\.com|facebook\.com|tiktok\.com|pinterest\.[a-z.]+)$/
const tidy=(v,most)=>typeof v==='string'?v.replace(/https?:\S+/g,' ').replace(/[<>{}`*_#|[\]\\]/g,' ').replace(/\s+/g,' ').trim().slice(0,most):''
export async function searchWeb(query,{key='',send=fetch,wait=4500}={}){
 try{
  const r=await send(endpoint,{method:'POST',signal:AbortSignal.timeout(wait),headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{'X-Tavily-Access-Mode':'keyless'})},body:JSON.stringify({query,max_results:8,search_depth:'basic',topic:'general',country:'united states',exclude_domains:['fragrantica.com','instagram.com','facebook.com','tiktok.com','pinterest.com']})})
  if(!r.ok)return null
  // Past the free limit it answers with a paragraph for a person instead of results.
  const found=[]
  for(const x of (await r.json()).results||[]){
   let url
   try{url=new URL(x.url)}catch{continue}
   const title=tidy(x.title,120),text=tidy(x.content,420)
   if(url.protocol==='https:'&&title&&text&&!skipped.test(url.hostname))found.push({site:url.hostname.replace(/^www\./,''),url:url.href.slice(0,500),title,text})
  }
  return found.length?found.slice(0,4):null
 }catch{return null}
}
