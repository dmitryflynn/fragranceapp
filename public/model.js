// The source catalog lost its apostrophes, so "J’adore" arrived as "J Adore". These
// rules only touch patterns that are safe in every name we have. Search ignores
// punctuation, so nothing becomes harder to find. Running it twice changes nothing.
const elided='(?=[AEIOUHY\u00c0-\u00d6\u00d9-\u00dc][a-z\u00df-\u00ff])'
const nameRules=[
 [/^H M\b/,'H&M'],
 [new RegExp('(^|\\s)L '+elided,'g'),'$1L’'],
 [new RegExp('^D '+elided),'D’'],
 // Von D is a surname, not a short "de".
 [new RegExp('(?<!Von)(\\s)D '+elided,'g'),'$1d’'],
 [/(^|\s)J (Adore|Aime|Ai|Ose|Arrive|Adoube)\b/g,'$1J’$2'],
 [/(^|\s)(C|N|S|Qu) (Est|Aimez|Il|Elle)\b/g,'$1$2’$3'],
 [/\b(Je) T Aime\b/g,'$1 T’Aime'],
 [/\b(Aujourd|Jusqu) (Hui|A|Au)\b/g,'$1’$2'],
 // A lone S after a word is a possessive, unless initials follow, as in S T Dupont.
 [/(?<!\bTre|\bVal)([a-z]) S(?=\s|$)(?! [B-Z](\s|$))/g,'$1’s'],
 [/\b(Don|Can|Won|Isn|Doesn|Didn|Ain) T\b/g,'$1’t'],
 [/\bI M\b/g,'I’m'],[/\b(You|We|They) Re\b/g,'$1’re'],[/\b(I|You|We|They) Ll\b/g,'$1’ll'],[/\b(I|You|We|They) Ve\b/g,'$1’ve'],
 // It lost the "and" sign and accents in brands too, and lowercased short names.
 [/\b(Dolce) (Gabbana)\b|\b(Viktor) (Rolf)\b|\b(Bath) (Body Works)\b|\b(Abercrombie) (Fitch)\b|\b(Van Cleef) (Arpels)\b|\b(Marks) (Spencer)\b|\b(Crabtree) (Evelyn)\b|\b(Roger) (Gallet)\b|\b(Zadig) (Voltaire)\b|\b(Pull) (Bear)\b|\b(Goldfield) (Banks)\b/g,(...m)=>m.slice(1,-2).filter(Boolean).join(' & ')],
 [/\bHermes\b/g,'Hermès'],[/\bLancome\b/g,'Lancôme'],[/\bEstee Lauder\b/g,'Estée Lauder'],[/^Chloe$/,'Chloé'],[/\bComme Des Garcons\b/g,'Comme Des Garçons'],[/^Frederic Malle$/,'Frédéric Malle'],[/^Matiere Premiere$/,'Matière Première'],
 [/\bAngels Share\b/g,'Angels’ Share'],
 [/\b(Ck|Dkny|Vip|Nyc|Usa|Xj|Edp|Edt|Dna|Ii|Iii|Vii|Viii)\b/g,t=>t.toUpperCase()],
 [/\b(\d+)(Th|St|Nd|Rd)\b/g,(t,n,end)=>n+end.toLowerCase()],[/\b(\d+)(Am|Pm)\b/g,(t,n,end)=>n+end.toUpperCase()]
]
const tidied=new Map()
function tidyName(name){
 name=String(name??'')
 let out=tidied.get(name)
 if(out===undefined){
  out=nameRules.reduce((text,[rx,to])=>text.replace(rx,to),name)
  if(tidied.size>5000)tidied.clear()
  tidied.set(name,out)
 }
 return out
}
// It also lost some accents in perfumers' names. Only names we are sure of are here.
const lostAccents=[['Aure?Lien Guichard','Aurélien Guichard'],['Myle?Ne Alran','Mylène Alran'],['Ste?Phanie De Bruijn','Stéphanie de Bruijn'],['Gökhan ?Im?Ek','Gökhan Şimşek'],['Hüseyin Erdo?Mu?','Hüseyin Erdoğmuş'],['Liesma Oše (Pr?Se)','Liesma Oše']]
const tidyNose=nose=>nose.includes('?')?lostAccents.reduce((text,[from,to])=>text.replace(from,to),nose):nose
function notesOf(r){return [...new Set(r.slice(3,6).flatMap(v=>v.toLowerCase().split(',').map(n=>n.trim())).filter(n=>n&&n!=='unknown'))]}
const seasons=['Spring','Summer','Fall','Winter']
const seasonCues=[/floral|^(aromatic|fruity|fresh|musky|powdery|aldehydic|tuberose)$|\brose\b|jasmine|green|violet|\btea\b|\biris\b|peony|\blily\b|lily-of-the-valley|lavender|hyacinth|lilac|freesia/,/citrus|^fruity$|^floral$|bergamot|\b(?<!sweet )orange\b|lemon|mandarin|yuzu|aquatic|marine|ozonic|salty|sea |fresh$|\bmint\b|grapefruit|\blime\b|coconut|tropical|neroli|\bfig\b|cucumber|melon/,/\bwoody\b|wood\b|patchouli|(?<!fresh )\bspicy\b|vetiver|\bcedar\b|leather|earthy|tobacco|\bmoss|\bsmoky\b|coffee|whiskey|^amber$|^powdery$|\boud\b|balsamic|cinnamon/,/\bamber\b|vanilla|\boud\b|cinnamon|leather|animalic|patchouli|\balmond\b|tonka|resin|incense|balsamic|caramel|cacao|chocolate|coffee|\brum\b|honey|smoky|tobacco|warm spicy|benzoin|cognac/]
// The accords count more than single notes, and the first ones most. Nearly every scent
// is a little woody, so that alone says less about when to wear it. Musk, powder and fruit
// lean one way, but only a little.
const accordWeight=[5,4,3,2,2]
const cueWeight=v=>/^(woody( notes)?|musky|powdery|fruity|aromatic|floral)$/.test(v)?.5:1
function seasonScores(r){
 const profile=[...r[7],...distinctNotes(r)]
 return seasonCues.map((rx,i)=>[seasons[i],profile.reduce((s,v,j)=>s+(rx.test(v)?(j<r[7].length?accordWeight[j]??1:1)*cueWeight(v):0),0)]).sort((a,b)=>b[1]-a[1])
}
function seasonOf(r){
 const scores=seasonScores(r)
 return scores.filter(x=>x[1]>0&&x[1]>=scores[0][1]*.4).slice(0,2).map(x=>x[0])
}
// Accords come first, then notes that don't just repeat one.
function seasonReasons(r,name){
 const rx=seasonCues[seasons.indexOf(name)],out=[]
 for(const v of [...r[7],...distinctNotes(r)])if(rx.test(v)&&!out.some(o=>v.includes(o)||o.includes(v)))out.push(v)
 return out.slice(0,3)
}

// The catalog spells some notes wrong or in another language. compile.mjs corrects them,
// and saved scents and saved taste are corrected here as they are read.
const misspelledNotes={cupuassu:'cupuacu',copoasu:'cupuacu',"st john's wort":"st. john's wort",'olibanum (frankincense)':'olibanum',mahoganywood:'mahogany',vanille:'vanilla',vanila:'vanilla',myrhh:'myrrh',hiacynth:'hyacinth',sandalowood:'sandalwood',sandal:'sandalwood',vetyver:'vetiver',rhuburb:'rhubarb',cinammon:'cinnamon',cardamon:'cardamom',graperfuit:'grapefruit',marshamallow:'marshmallow',camelia:'camellia','white camelia':'white camellia','tyger lily':'tiger lily','coton candy':'cotton candy','gaiac wood':'guaiac wood',gaiac:'guaiac wood','kashmir wood':'cashmere wood','cashmir wood':'cashmere wood',cashmirwood:'cashmere wood','white tabacco':'white tobacco',civetta:'civet',massioa:'massoia',liatrix:'liatris','karo-korund':'karo karounde','copahu balm':'copaiba balm','hazel bloosom':'hazel blossom','corall orchid':'coral orchid','rumenian tagetes':'romanian tagetes',anemona:'anemone','columbian coffee':'colombian coffee','mirabella plum':'mirabelle plum','gurjun balsam':'gurjan balsam','canada balsam':'canadian balsam','acácia':'acacia','apple licor':'apple liqueur','lime (linden blossom)':'lime (linden) blossom'}
// Two names for one material. The catalog's own word stays on the page, and matching treats them as one.
const noteSpellings={...misspelledNotes,agarwood:'oud','agarwood (oud)':'oud',tonka:'tonka bean','lily of the valley':'lily-of-the-valley',orris:'iris','orris root':'iris','oak moss':'oakmoss',blackcurrant:'black currant',cassis:'black currant','ylang ylang':'ylang-ylang','passion fruit':'passionfruit',clove:'cloves',cedarwood:'cedar','virginian cedar':'virginia cedar',mandarin:'mandarin orange',litchi:'lychee',cocoa:'cacao',frankincense:'olibanum',juniper:'juniper berries','juniper berry':'juniper berries',ambrette:'ambrette (musk mallow)','musk mallow':'ambrette (musk mallow)',cypriol:'cypriol oil or nagarmotha','cypriol oil':'cypriol oil or nagarmotha',nagarmotha:'cypriol oil or nagarmotha',hinoki:'hinoki wood','violet leaves':'violet leaf',resin:'resins','woodsy notes':'woody notes','watery notes':'water notes','white wood':'white woods',storax:'styrax','rose de mai':'may rose','elemi resin':'elemi','tropical fruit':'tropical fruits'}
const canonicalNote=n=>Object.hasOwn(noteSpellings,n)?noteSpellings[n]:n
// Bulgarian rose is still rose. Each variant also counts toward its plain note.
const kinFamilies=['rose','vetiver','patchouli','musk','jasmine','lavender','cedar','sandalwood','vanilla','amber','oud','bergamot','iris','leather','violet','tobacco','cardamom','lemon','grapefruit','coffee','incense'].map(n=>[n,new RegExp('\\b'+n+'\\b')])
// These lend their name to things that are nothing like them, so apple blossom isn't
// apple, a prickly pear isn't a pear and ginger lily isn't ginger.
const otherPart=/\b(blossom|flower|flowers|petals|leaf|leaves|tree|wood|root|lily|mint|skin|rose)\b|^(prickly pear|rose apple|star apple|custard apple|lily-of-the-valley|iris butter)$/
const plainFamilies=[...['apple','pear','peach','plum','cherry','raspberry','strawberry','blackberry','pineapple','mango','melon','lime','coconut','almond','hazelnut','pistachio','honey','caramel','chocolate','cinnamon','ginger','nutmeg','saffron','tea','rum','whiskey','basil','myrrh','benzoin','labdanum','tuberose','gardenia','magnolia','peony','freesia','osmanthus','neroli','geranium','carnation','ylang-ylang'].map(n=>[n,new RegExp('\\b'+n+'\\b')]),
 ['cloves',/\bcloves?\b/],['mandarin orange',/\bmandarin\b/],['orange',/^(?!mandarin|mock).*\borange\b/],['pepper',/^(black|white|madagascar|bourbon|indian|peruvian) pepper$/]]
function distinctNotes(r){return [...new Set(notesOf(r).map(canonicalNote))]}
function excludedByTaste(r,user){
 return leadsWith(r[7],user.avoid)||hasNote(notesOf(r),user.avoidedNotes)
}
const featureKey=k=>k.startsWith('n')?'n'+canonicalNote(k.slice(1)):k
const unrelatedRose=/^(baie rose|rock rose|rose geranium|rose hip|rose hips|rose pepper|rose wood|rose leaf|rose apple|rose mallow)$/
const kinCache=new Map()
function noteKin(label){
 let kin=kinCache.get(label)
 if(kin===undefined){
  const family=([n,rx])=>n!==label&&rx.test(label)
  kin=unrelatedRose.test(label)?null:(/\borange (blossom|flower)\b/.test(label)&&label!=='orange blossom'?'orange blossom':kinFamilies.find(family)?.[0]||!otherPart.test(label)&&plainFamilies.find(family)?.[0])||null
  if(kinCache.size>20000)kinCache.clear()
  kinCache.set(label,kin)
 }
 return kin
}
const hasNote=(notes,list)=>!!list?.length&&notes.some(n=>list.some(v=>canonicalNote(v)===canonicalNote(n)||canonicalNote(v)===noteKin(n)))
// Someone's own word for a scent, as in Ask KOLONE. "Musk" finds white musk and "blossom" finds any blossom.
const listsWord=(notes,word)=>hasNote(notes,[word])||notes.some(n=>n.endsWith(' '+word)&&!unrelatedRose.test(n))
// An avoided accord rules a scent out only when it leads the blend.
const LEADING=2
const leadsWith=(accords,list)=>!!list?.length&&accords.slice(0,LEADING).some(a=>list.includes(a))

// Shared by details, the hosted catalog and the offline worker.
// Uses the scent's own notes and accords plus the collector's feedback. Crowd
// votes and ratings stay out, so any catalog can replace this one.
// Give each channel its own length budget so long pyramids cannot win by size.
function scentVector(accords,notes,prominent=[]){
 notes=notes.map(canonicalNote)
 prominent=prominent.map(canonicalNote)
 const vector=new Map()
 const mix=accords.length&&notes.length
 for(const [prefix,items,budget] of [['a',accords,mix?.46:1],['n',notes,mix?.54:1]]){
  let norm=0
  const parts=[],labels=[...new Set(items)],own=labels.length
  if(prefix==='n')for(let i=0;i<own;i++){const kin=noteKin(labels[i]);if(kin&&!labels.includes(kin))labels.push(kin)}
  for(const [i,label] of labels.entries()){
   const key=prefix+label
   const common=scentCounts.common[key]||0
   const rarity=Math.min(1.65,.68+.175*Math.log((scentCounts.size+1)/(common+1)))
   // A matching ranked accord is a clue, not a measured concentration.
   const rank=prefix==='n'?accords.indexOf(label):-1
   const emphasis=prominent.includes(label)?1.9:rank<0?1:1+.36/(1+rank)
   const value=rarity*(prefix==='a'?1/Math.sqrt(1+.48*i):i<own?emphasis:.8)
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
const discoveryVersion=5
const wearStages=['Opening','Heart','Drydown']
function stageNotes(r){
 return r.slice(3,6).map(v=>[...new Set(v.toLowerCase().split(',').map(n=>canonicalNote(n.trim())).filter(n=>n&&n!=='unknown'))])
}
// Learn only from explicit observations. Missing stages contribute nothing.
function stageEffect(tiers,profile,why){
 if(!profile.stages?.size||!tiers)return 0
 let sum=0
 tiers.forEach((notes,i)=>{
  let effect=0
  for(const note of notes){
   const weight=profile.stages.get(i+':'+note)
   if(!weight)continue
   effect+=weight
   if(why)why.push((weight>0?'Liked ':'Disliked ')+note+' in the '+wearStages[i].toLowerCase())
  }
  sum+=[.25,.35,.40][i]*Math.tanh(effect/Math.sqrt(notes.length||1))
 })
 return 20*sum
}
// Common notes such as bergamot and musk used to lift nearly every scent above
// 50. The build ships about 60 well-known scents as a yardstick, and each person's
// scores are measured against what those would earn.
//  shift: what the middle scent earns. Taken off, so 50 means average for you.
//  scale: stretches narrow results so a clear favorite reads as one. Capped, so
//         thin evidence cannot look like certainty.
const maxGain=48
// Eases off toward either end, so 95 and up stays rare.
const curve=x=>maxGain*Math.tanh(x/maxGain)
let panelVectors
function yardstick(profile){
 panelVectors??=(scentCounts.panel||[]).map(([accords,notes])=>scentVector(accords,notes))
 if(!panelVectors.length)return {shift:0,scale:1}
 // Scents with nothing in common earn no points, and still count as average.
 const points=panelVectors.map(v=>evaluateFit(v,profile)?.points||0),middle=list=>list.sort((a,b)=>a-b)[list.length>>1]
 const shift=middle(points),spread=middle(points.map(x=>Math.abs(x-shift)))
 return {shift,scale:spread?Math.max(1,Math.min(2.2,10/spread)):1}
}
// Below this many ratings the app says "Still learning" instead of a number.
const steadyRatings=5
// Versions of one scent can share a bottle photo. See catalog/own.mjs.
const photoOf=id=>/^9000(\d{5})\d\d$/.exec(id)?.[1]||id
// How far a scent is from what someone asked for: men's, women's or unisex. This
// only orders suggestions. It never changes a score and never hides anything.
const audiences=['men','women','unisex']
const sideOf={men:1,women:-1,unisex:0}
function leanPenalty(lean,audience){
 if(!lean?.length||lean.includes(audience))return 0
 // Unisex and unlabelled scents sit in between.
 return audience==='men'||audience==='women'?14:4
}
function makeProfile(data){
 const evidence=new Map((data.weights||[]).map(([k,v])=>[featureKey(k),v]))
 const loves=new Set((data.loves||[]).map(featureKey)),avoids=new Set((data.avoids||[]).map(featureKey))
 const neighbors=(data.examples||[]).slice(0,nearMost*2).map(([weight,accords,notes,loud,id])=>[weight,scentVector(accords,notes,loud),id])
 const pairs=new Map()
 for(const [left,right,w] of (data.pairs||[]).slice(0,180)){
  const a=featureKey(left),b=featureKey(right)
  if(a===b)continue
  if(!pairs.has(a))pairs.set(a,[])
  pairs.get(a).push([b,w])
 }
 const profile={shift:0,scale:1,evidence,loves,avoids,neighbors,pairs,stages:new Map(data.stages||[]),direct:data.direct||0,counts:new Map((data.counts||[]).map(([k,v])=>[featureKey(k),v])),support:data.support||0,season:data.season}
 Object.assign(profile,yardstick(profile))
 return profile
}
// How many favorites, and how many dislikes, a scent is compared with.
const nearMost=8
// Points for the company a scent keeps. The closest favorite counts, and so does being a
// little like several: `agree` adds up every likeness squared, so many faint ones stay small.
const closePoints=(best,worst,agree)=>best>worst?16*(best-worst)+14*Math.max(0,Math.min(2,agree)):-27*(worst-best)+14*Math.min(0,Math.max(-2,agree))
// A single listed note can consume the entire note budget. Limit its leverage
// when no other evidence supports it, without weakening hard exclusions.
function evidenceScale(hits,liked,negative,best,worst,high,low){
 if(hits!==1||high||low)return 1
 if(liked&&!negative&&!best&&!worst)return Math.min(1,.41/liked)
 return 1
}
function evaluateFit(vector,profile,explain=false,tiers){
 const stageWhy=explain?[]:null,stage=stageEffect(tiers,profile,stageWhy)
 let mass=0,positive=0,negative=0,best=0,worst=0,agree=0,hitCount=0,liked=0,blocked=0,less=0,rank=0
 let explicit=0,bestId,worstId
 const why=explain?[]:null
 let high=0,low=0,up='',down='',reliable=0
 // Use the strongest pair in each direction, not every possible pair in a long pyramid.
 for(const [a,v] of vector){
  const links=profile.pairs.get(a)
  if(!links)continue
  for(const [b,w] of links){
   if(!vector.has(b))continue
   const signal=w*Math.min(1,2.8*Math.sqrt(v*vector.get(b)))
   if(signal>high){high=signal;if(explain)up=a.slice(1)+' + '+b.slice(1)}
   if(signal<low){low=signal;if(explain)down=a.slice(1)+' + '+b.slice(1)}
  }
 }
 for(const [key,importance] of vector){
  mass+=importance
  const accord=key[0]==='a',place=accord?rank++:0
  const avoid=profile.avoids.has(key),love=profile.loves.has(key)
  const opinion=avoid?-1:love?1:profile.evidence.get(key)||0
  if(!opinion)continue
  hitCount++
  if(love||avoid||(profile.counts.get(key)||0)>=2)reliable++
  if(opinion>0)positive+=importance*opinion
  else negative-=importance*opinion
  if(explain&&(love||avoid))explicit+=(avoid?-38:32)*importance
  if(love)liked+=importance
  if(avoid)accord&&place>=LEADING?less+=importance:blocked+=importance
  if(explain&&(Math.abs(opinion)>=.1||love||avoid))why.push([key,opinion*importance,avoid||love])
 }
 if(!mass||(!stage&&!hitCount&&!high&&!low&&!profile.neighbors.length))return null
 for(const [weight,reference,id] of profile.neighbors){
  const proximity=scentSimilarity(reference,vector)*Math.min(1,Math.abs(weight))
  agree+=weight>0?proximity*proximity:-.6*proximity*proximity
  if(weight>0&&proximity>best){best=proximity;bestId=id}
  if(weight<0&&proximity>worst){worst=proximity;worstId=id}
 }
 // Blend overlap with favorite examples and collective evidence. Do not let
 // repeated wears or a long list of weak signals swamp explicit dislikes.
 if(!stage&&!hitCount&&!high&&!low&&!best&&!worst)return null
 const gain=32*positive/mass+18*high+21*Math.min(1,liked)
 const loss=38*negative/mass-18*low+(blocked?20+24*Math.min(1,blocked):0)+60*less
 const support=evidenceScale(hitCount,liked,negative,best,worst,high,low)*Math.min(1,.42+.14*Math.log1p(Math.min(profile.support,hitCount+1))+.07*Math.min(reliable,4)+((liked||blocked||less) ? .22 : 0))
 const close=closePoints(best,worst,agree),points=(gain-loss+close)*support+stage,wide=(points-profile.shift)*profile.scale,raw=50+curve(wide)
 const value=Math.max(2,Math.min(blocked?39:98,raw))
 const result={value,raw,points,score:Math.round(value),blocked:blocked>0}
 if(explain){
  const names=sign=>[...new Set(why.filter(x=>x[1]*sign>0).sort((a,b)=>Number(b[2])-Number(a[2])||Math.abs(b[1])-Math.abs(a[1])).map(x=>x[0].slice(1)))].filter((n,i,all)=>!all.some(o=>noteKin(o)===n)).slice(0,3)
  result.positive=names(1);result.negative=names(-1)
  if(up&&high>.08)result.positive.unshift(up)
  if(down&&low<-.08)result.negative.unshift(down)
  // The parts add up to value-50, before the limits at either end.
  const chosen=sign=>[...new Set(why.filter(x=>x[2]&&x[1]*sign>0).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).map(x=>x[0].slice(1)))].slice(0,4)
  const learned=sign=>[...new Set(why.filter(x=>!x[2]&&x[1]*sign>0).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).map(x=>x[0].slice(1)))].filter((n,i,all)=>!all.some(o=>noteKin(o)===n)).slice(0,4)
  result.parts={
   average:{points:-profile.shift},
   development:{points:stage,notes:stageWhy},
   learned:{points:support*(32*positive-38*negative-explicit)/mass,plus:learned(1),minus:learned(-1)},
   similar:{bestId,worstId,near:best,points:support*close},
   blends:{points:support*18*(high+low),plus:high>.08?[up]:[],minus:low<-.08?[down]:[]},
   chosen:{points:support*(explicit/mass+21*Math.min(1,liked)-(blocked?20+24*Math.min(1,blocked):0)-60*less),plus:chosen(1),minus:chosen(-1)}
  }
  // Shrink every part alike, so they still add up to the score people see.
  const share=wide?(raw-50)/wide*profile.scale:1
  for(const part of Object.values(result.parts))part.points*=share
  result.confidence=profile.support<2||!reliable?'Early estimate':profile.direct>=6&&reliable>=4&&Math.min(best,worst)<.45?'Strong evidence':'Some evidence'
 }
 return result
}

// Reissues, collector editions and body products of one scent share a line.
const special=/\b(collectors?|limited|edition|anniversary)\b/
function lineOf(r,notes=notesOf(r)){
 const name=r[0].normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
 const stem=name.replace(/\b(eau de (parfum|toilette)|ed[pt]|collectors?|limited|edition|anniversary|vintage|refillable|airlines|(perfume |body )?oil|flacon( h)?|travel (size|spray)|(all over|body) spray|(body|hair) mist|deodorant( (stick|spray))?|after ?shave( (balm|lotion))?|shower gel|body lotion)\b/g,' ').replace(/ (19|20)\d\d\b/g,' ').replace(/\s+/g,' ').trim()||name
 return {house:r[1],notes,stem,special:special.test(name)}
}
const relatedNames=(a,b)=>a.house===b.house&&(a.stem===b.stem||a.special&&a.stem.startsWith(b.stem+' ')||b.special&&b.stem.startsWith(a.stem+' '))

function sameLine(a,b){
 if(!relatedNames(a,b))return false
 const shorter=Math.min(a.notes.length,b.notes.length)
 if(!shorter)return true
 const right=new Set(b.notes.map(canonicalNote))
 return new Set(a.notes.map(canonicalNote).filter(n=>right.has(n))).size>=Math.ceil(.35*shorter)
}
