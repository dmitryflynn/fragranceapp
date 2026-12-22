function notesOf(r){return [...new Set(r.slice(3,6).flatMap(v=>v.toLowerCase().split(',').map(n=>n.trim())).filter(n=>n&&n!=='unknown'))]}
const seasons=['Spring','Summer','Fall','Winter']
function seasonOf(r){
 const profile=[...r[7],...notesOf(r)]
 const cues=[/floral|rose|jasmine|green|violet|\btea\b|iris|peony|lily|lavender/,/citrus|bergamot|orange|lemon|aquatic|marine|fresh$|mint|grapefruit|lime/,/woody|wood|patchouli|spicy|vetiver|cedar|leather|\bfig\b|earthy|tobacco/,/amber|vanilla|\boud\b|sweet|cinnamon|tonka|resin|incense|balsamic|caramel|cacao/]
 const scores=cues.map((rx,i)=>[seasons[i],profile.reduce((s,v,j)=>s+(rx.test(v)?(j<r[7].length?3:1):0),0)])
 return scores.sort((a,b)=>b[1]-a[1]).filter(x=>x[1]>0&&x[1]>=scores[0][1]*.55).slice(0,2).map(x=>x[0])
}
