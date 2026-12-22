function notesOf(r){return [...new Set(r.slice(3,6).flatMap(v=>v.toLowerCase().split(',').map(n=>n.trim())).filter(n=>n&&n!=='unknown'))]}
const seasons=['Spring','Summer','Fall','Winter']
function seasonOf(r){
 const profile=[...r[7],...notesOf(r)]
 const cues=[/floral|rose|jasmine|green|violet|\btea\b|iris|peony|lily|lavender/,/citrus|bergamot|orange|lemon|aquatic|marine|fresh$|mint|grapefruit|lime/,/woody|wood|patchouli|spicy|vetiver|cedar|leather|\bfig\b|earthy|tobacco/,/amber|vanilla|\boud\b|sweet|cinnamon|tonka|resin|incense|balsamic|caramel|cacao/]
 const scores=cues.map((rx,i)=>[seasons[i],profile.reduce((s,v,j)=>s+(rx.test(v)?(j<r[7].length?3:1):0),0)])
 return scores.sort((a,b)=>b[1]-a[1]).filter(x=>x[1]>0&&x[1]>=scores[0][1]*.55).slice(0,2).map(x=>x[0])
}

// Shared by details, the hosted catalog and the offline worker.
// Give each channel its own length budget so long pyramids cannot win by size.
function scentVector(accords,notes){
 const vector=new Map()
 const mix=accords.length&&notes.length
 for(const [prefix,items,budget] of [['a',accords,mix?.46:1],['n',notes,mix?.54:1]]){
  let norm=0
  const parts=[]
  for(const [i,label] of [...new Set(items)].entries()){
   const key=prefix+label
   const common=scentCounts.common[key]||0
   const rarity=Math.min(1.65,.68+.175*Math.log((scentCounts.size+1)/(common+1)))
   const value=rarity*(prefix==='a'?1/Math.sqrt(1+.48*i):1)
   norm+=value*value
   parts.push([key,value])
  }
  for(const [key,v] of parts)vector.set(key,v*Math.sqrt(budget/norm))
 }
 return vector
}
function scentSimilarity(a,b){
 let dot=0
 for(const [k,v] of a)dot+=v*(b.get(k)||0)
 return Math.min(1,dot)
}
function makeProfile(data){
 const evidence=new Map(data.weights||[])
 const loves=new Set(data.loves||[]),avoids=new Set(data.avoids||[])
 const neighbors=(data.examples||[]).map(([weight,accords,notes])=>[weight,scentVector(accords,notes)])
 return {evidence,loves,avoids,neighbors,support:data.support||0}
}
function evaluateFit(vector,profile,explain=false){
 let mass=0,positive=0,negative=0,best=0,worst=0,hitCount=0,liked=0,blocked=0
 const why=explain?[]:null
 for(const [key,importance] of vector){
  mass+=importance
  const avoid=profile.avoids.has(key),love=profile.loves.has(key)
  const opinion=avoid?-1:love?1:profile.evidence.get(key)||0
  if(!opinion)continue
  hitCount++
  if(opinion>0)positive+=importance*opinion
  else negative-=importance*opinion
  if(love)liked+=importance
  if(avoid)blocked+=importance
  if(explain)why.push([key,opinion*importance,avoid||love])
 }
 if(!mass||!hitCount)return null
 for(const [weight,reference] of profile.neighbors){
  const proximity=scentSimilarity(reference,vector)*Math.min(1,Math.abs(weight))
  if(weight>0)best=Math.max(best,proximity)
  else worst=Math.max(worst,proximity)
 }
 // Blend overlap with favorite examples and collective evidence. Do not let
 // repeated wears or a long list of weak signals swamp explicit dislikes.
 const gain=32*positive/mass+24*best+21*Math.min(1,liked)
 const loss=38*negative/mass+30*worst+(blocked?20+24*Math.min(1,blocked):0)
 const support=Math.min(1,.50+.19*Math.log1p(profile.support)+.06*Math.min(hitCount,4))
 const raw=50+(gain-loss)*support
 const value=Math.max(2,Math.min(blocked?39:98,raw))
 const result={value,score:Math.round(value),blocked:blocked>0}
 if(explain){
  const names=sign=>[...new Set(why.filter(x=>x[1]*sign>0).sort((a,b)=>Number(b[2])-Number(a[2])||Math.abs(b[1])-Math.abs(a[1])).map(x=>x[0].slice(1)))].slice(0,3)
  result.positive=names(1);result.negative=names(-1)
  result.confidence=profile.support<2||hitCount<2?'Early estimate':profile.support>=6&&hitCount>=4?'Strong evidence':'Some evidence'
 }
 return result
}
