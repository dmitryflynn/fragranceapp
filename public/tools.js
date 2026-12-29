// The tools behind Ask KOLONE. Each question is read first, then the right tool runs:
//
//  shelf    their own bottles, suited to the weather, the occasion and their ratings
//  find     the whole catalog, by scent, price, season or who it's for
//  similar  scents close to one they name
//  web      prices, new releases and anything else that changes (runs on the server)
//
// The reading is done by rules on this device, so it is quick and works without the AI.
// The AI writes the answer from what the tools found, and can ask for one more look.
// Prices are KOLONE's own rough level for a brand (see stock.js), never a store's.
const askAccords=new Set('citrus,warm spicy,woody,white floral,aromatic,fresh spicy,vanilla,powdery,floral,fruity,sweet,coconut,ozonic,iris,earthy,lactonic,animalic,musky,amber,rose,patchouli,almond,nutty,soft spicy,caramel,green,violet,fresh,tuberose,oud,leather,cacao,tropical,herbal,mossy,cinnamon,marine,honey,smoky,balsamic,aldehydic,salty,lavender,aquatic,tobacco,yellow floral,cherry,cannabis,rum,coffee,chocolate,savory,metallic,soapy,mineral,champagne,wine,whiskey'.split(','))
// How people say it, and what the catalog calls it.
const askAliases={spicy:'warm spicy',spice:'warm spicy',smokey:'smoky',smoke:'smoky',leathery:'leather',chocolatey:'chocolate',chocolaty:'chocolate',cocoa:'cacao',espresso:'coffee',cappuccino:'coffee',latte:'coffee',mocha:'coffee',boozy:'rum',bourbon:'whiskey',woodsy:'woody',wood:'woody',woods:'woody',powder:'powdery',flowery:'floral',flower:'floral',citrusy:'citrus',lemony:'lemon',ocean:'marine',oceanic:'marine',beachy:'marine',sea:'marine',gourmand:'sweet',sugary:'sweet',dessert:'sweet',creamy:'lactonic',milky:'lactonic',earth:'earthy',oudy:'oud',agarwood:'oud',musk:'musky',soap:'soapy',clean:'soapy',salt:'salty',nuts:'nutty',minty:'mint',weed:'cannabis',peachy:'peach',minerals:'mineral',vanillic:'vanilla',ambery:'amber',matcha:'tea',campfire:'smoky',bonfire:'smoky',fireplace:'smoky',laundry:'soapy',candy:'sweet',barbershop:'lavender',fruit:'fruity',herbs:'herbal',cinnamony:'cinnamon'}
// Real notes that are nearly always something else in a sentence.
const notNotes=new Set('date dates mate flowers fruits spices resins grains reed mace ink clay pebbles sand ice holly money fire fish skin snow concrete gold stone blood plastic fabric jeans corn copper silver mud dirt dust glass water fog light punch cream paper poison trees potato metal bread butter cheese meat cookie brick rubber lace marble silk velvet satin linen slate vine coal roots tar oat bran seed seeds cork flour egg pencil lipstick toast cake pizza burrito siren confetti gasoline tires sweat trees blush radish cola berries fur opium angelica may pansy privet malt costus prunella pine-apple siam petunia cereal cereals straw canvas nectar punch neem boba chalk ember pearls hops flax acorn ham aqual'.split(' '))
let scentWords
const knownScentWord=w=>{
 scentWords??=new Set([...askAccords,...Object.keys(typeof noteImages==='object'?noteImages:{}).filter(n=>!notNotes.has(n))])
 const one=askAliases[w]||w
 if(notNotes.has(w))return ''
 return scentWords.has(one)?one:w.endsWith('s')&&scentWords.has(w.slice(0,-1))&&!notNotes.has(w.slice(0,-1))?w.slice(0,-1):''
}
// Every scent word in a sentence, longest first, split into wanted and unwanted.
function readScents(text){
 const tokens=text.toLowerCase().replace(/[’']/g,'').replace(/[^\p{L}\d\s-]/gu,' ').split(/\s+/).filter(Boolean),want=[],avoid=[]
 let past=null // The last unwanted scent, so "without oud or vanilla" means both.
 for(let i=0;i<tokens.length;i++)for(let size=Math.min(3,tokens.length-i);size;size--){
  const word=knownScentWord(tokens.slice(i,i+size).join(' '))||(size===1&&tokens[i].includes('-')?knownScentWord(tokens[i].split('-')[0]):'')
  if(!word)continue
  // "no vanilla", "not too sweet", "without the oud", "less sweet"
  const before=tokens.slice(Math.max(0,i-6),i).join(' '),after=tokens.slice(i+size,i+size+4).join(' ')
  const no=/\b(no|not|neither|without|hates?|isnt|less|avoid|(dont|doesnt|do not|didnt) (like|want|love|need|feel like)|not feeling|nothing|cant stand|dislikes?|(sick|tired) of|not a fan of|anything but|no more|enough)( (to )?(wear|wearing|smell like|smelling like))?( (too|the|any|that|this|so|as|more|anything|something|a|all|much|with|smell|scent|of|my)){0,3}$/.exec(before),near=past&&tokens.slice(past.end,i).join(' ')
  const joined=past&&(/^n?or( (the|any|too))?$/.test(near)||near==='and'&&past.no!=='not'||near===''&&/^n?or\b/.test(after))
  const out=no||joined||/^(is |are |smells? )?(too much|gross|nasty|disgusting|awful|sucks?|gives me)\b/.test(after)
  ;(out?avoid:want).push(word)
  past=out?{end:i+size,no:no?no[1]:past?.no||''}:null
  i+=size-1;break
 }
 return {want:[...new Set(want)].filter(w=>!avoid.includes(w)).slice(0,4),avoid:[...new Set(avoid)].slice(0,4)}
}
// The level that keeps within what they said. Under $150 can't reach a $230 bottle.
const levelFor=n=>n<=70?1:n<180?2:n<300?3:4
// What one message asks for. Nothing here is a guess about the person, only their words.
function readMessage(text){
 const said=text.toLowerCase().replace(/[’']/g,''),{want,avoid}=readScents(text),plan=readPlan(text)
 const gift=/\b(gift|present|for (him|her|them)|for my (boyfriend|girlfriend|husband|wife|mom|mother|dad|father|brother|sister|friend|son|daughter|partner))\b/.test(said)
 // Clear shopping words always mean buying. Softer ones, like "recommend", mean buying
 // unless they're getting ready for something.
 const shops=/\b(buy|buying|purchase|spend|pick up|shopping|do i need|next (bottle|scent|fragrance|cologne|perfume)|wish ?list|new (cologne|perfume|fragrance|scent|bottle)|should i get|to get\b|i dont (own|have))\b/.test(said)||gift
 const soft=/\b(looking for|find me|recommend\w*|suggest\w*|smells? like|remind\w* me of|i (want|need) (a|an|something)|similar to|alternative|cheaper than|less expensive than)\b/.test(said)
 const wears=/\b(wear|wearing|put on|spray on|from my (shelf|collection|bottles)|i (own|have)|my (shelf|collection|bottles))\b/.test(said)&&!/\bi dont (own|have)\b/.test(said)
 const money=said.match(/\$\s?(\d{2,4})|\b(\d{2,4})\s?(dollars|bucks|usd)\b|\b(?:under|below|less than|max|up to|around|about|budget(?: is| of)?)\s+(\d{2,4})\b/),amount=money&&Number(money[1]||money[2]||money[4])
 const max=/\b(any price|no (limit|budget)|money is no|price doesnt)\b/.test(said)?0:amount?levelFor(amount):/\b(cheap|cheaper|inexpensive|budget)\b/.test(said)?1:/\b(affordable|less expensive|not too expensive)\b/.test(said)?2:null
 const gender=/\b(mens|men|guy|guys|boyfriend|husband|dad|father|brother|masculine|for him)\b/.test(said)?'men':/\b(womens|women|girl|girlfriend|wife|mom|mother|sister|feminine|for her)\b/.test(said)?'women':''
 const season=seasons.find(s=>said.includes(s.toLowerCase()))||''
 const also=[/\bsweeter\b/.test(said)&&'sweet',/\bdarker|deeper|richer\b/.test(said)&&'leather',/\bfresher|lighter|cleaner\b/.test(said)&&'citrus',/\bwarmer|cozier\b/.test(said)&&'amber',/\bsmokier\b/.test(said)&&'smoky'].filter(Boolean)
 const like=/\b(like|similar to|alternative|close to|smells? like|remind\w* me of|instead of|cheaper than|compared? to)\b/.test(said)
 // Things that change, which only the web can know.
 const web=/\b(how much (is|are|does|do|for)|price of|what does .* cost|costs?\b.*\bnow|new(est)? (release|launch|flanker)s?|just (came out|released|launched)|latest|trending|popular (right now|lately|these days)|most popular|best ?sell\w*|reviews?|people (say|think)|reformulat\w*|discontinued|in stock|where (can|do|should) i (buy|get|find)|tiktok|reddit|news)\b/.test(said)
 // Asking about one scent by name, even one the catalog doesn't have.
 const one=/\b(do i need|should i (buy|get)|worth (buying|getting))\s+(?!(a|an|another|any|some|something|new|if|next|for|to|more|in|when|that has)\b)\w/.test(said)&&!want.length&&!like
 return {one,kind:/\bwhat (should|do|can|could) i wear\b/.test(said)?'wear':shops?'buy':wears||soft&&plan.occasion&&!want.length&&!money?'wear':soft?'buy':'',want,avoid,also,max,gender,season,occasion:plan.occasion||'',weather:/\b(hot|warm|cold|cool|rain|snow)/.test(said)?plan.weather||'':'',like,web,gift,cologne:/\bcolognes?\b/.test(said)}
}
// The whole conversation as one request. A short follow-up like "under 100" or "sweeter"
// narrows the last question. A new question starts again.
function readAsk(texts){
 let ask=null
 for(const text of texts){
  const now=readMessage(text),fresh=now.kind&&(now.want.length||now.occasion||now.like)||now.kind&&ask&&now.kind!==ask.kind
  if(!ask||fresh||now.web){ask={...now,step:0};continue}
  ask={...ask,one:now.one,step:ask.step+1,web:false,gift:ask.gift||now.gift,cologne:ask.cologne||now.cologne,like:now.like||ask.like,want:now.want.length&&ask.want.length?[...new Set([...ask.want,...now.want])].slice(0,4):now.want.length?now.want:ask.want,avoid:[...new Set([...ask.avoid,...now.avoid])],also:now.also.length?now.also:ask.also,max:now.max??ask.max}
  for(const k of ['kind','gender','season','occasion','weather'])if(now[k])ask[k]=now[k]
  ask.want=ask.want.filter(w=>!ask.avoid.includes(w))
 }
 // "Something with coffee" with no verb is a wish for a new one, unless they said wear.
 if(ask&&!ask.kind&&(ask.want.length||ask.max)&&/\b(cologne|perfume|fragrance|scent|something|one)\b/i.test(texts.at(-1)))ask.kind='buy'
 return ask
}
// ---------- What they turned down, and what isn't about fragrance ----------
const unmarked=text=>text.toLowerCase().replace(/[’']/g,'')
const dislikes=/\b(hates?|hated|cant stand|dislike|(dont|do not|didnt) (like|want|love)|not feeling|(sick|tired|bored) of|anything but|no more|not wearing|wont wear)\b/
// "I hate that fragrance", "not that one", "something else". Weather and places don't count,
// so "I hate the cold" keeps the pick.
const turnsDown=/\b(hate|cant stand|dislike|(dont|do not|didnt) (like|want|love)|not feeling|(sick|tired|bored) of|not wearing|wont wear)( to)?( wear| wearing)?( (it|this|them|these|those|(that|this|the|your|either)( (one|fragrance|scent|cologne|perfume|bottle|pick|smell|suggestion))?))( (one|at all|anymore|again|today|tonight|either))?\s*([.!?,]|$|\b(and|but|so|its|it|give|pick|show)\b)|\bnot (that|this|it)( one| again)?\s*([.!?,]|$)|\bno more of (that|this|it)\b|\b(something|anything|someone) else\b|\b(another|different|other) (one|option|bottle|scent|fragrance|cologne|perfume|pick)\b|\bsomething different\b|\bwhat else\b|\b(yuck|ew+|gross|nasty|disgusting|terrible|awful|shut up|it sucks|that sucks|this sucks)\b/
const plainNo=/^\s*(no|nah|nope|no thanks|no thank you|hell no|next)\s*[.!]*\s*$/
// True when a message turns down what KOLONE last showed. A plain "no" may only be the
// answer to its question.
const refuses=(text,asked)=>{const said=unmarked(text);return turnsDown.test(said)&&!/\bif i (dont|do not)\b|\bwhat if\b/.test(said)||plainNo.test(said)&&!asked}
const fragranceTalk=/\b(smell\w*|scents?|fragrances?|colognes?|perfumes?|spray\w*|wear\w*|bottles?|shelf|collection|taste|notes?|accords?|layer\w*|sample\w*|oils?|edp|edt|parfum)\b/
const elsewhere=/((?<!dress )\bcod(e|ing)\b|\b(program|python|javascript|html|css|homework|essay|poem|joke|riddle|math|equation|algebra|translate|president|election|politics|bitcoin|crypto|stock market|recipe|video ?game|snake game|minecraft|fortnite|roblox|chatgpt|meaning of life)\b)/
const noise=/^\W*(po+p\w*|pee+|fart\w*|butt\w*|lo+l|lmao+|ha(ha)+|bruh|test(ing)?|asdf\w*|qwerty|blah( blah)*|idk|meh|whatever|f+u+c*k+( you| off)?|shit|damn|stupid|dumb|idiot|you suck|6 ?7|skibidi)\W*$/
const smallTalk=/^\W*(hi+|hey+|hello|yo|sup|whats up|good (morning|evening|afternoon|night)|thanks?|thank you|thx|ty|ok(ay)?|cool|nice|great)( kolone| so much)?\W*$/
// How the last message reads: 'off' has nothing to do with fragrance, 'small' is a hello or a
// thank you, 'unclear' has nothing the rules know, 'no' turns the last pick down.
function readTone(text,{refused=false,named=false}={}){
 const said=unmarked(text),m=readMessage(text)
 if(noise.test(said))return 'off'
 if(smallTalk.test(said))return 'small'
 const about=named||m.kind||m.want.length||m.avoid.length||m.occasion||m.gift||fragranceTalk.test(said)
 if(elsewhere.test(said)&&!about)return 'off'
 if(refused||m.avoid.length)return 'no'
 return about||m.also.length||m.max!==null||m.gender||m.season||m.weather||m.like||m.web||m.one||plainNo.test(said)||/\b(pick|choose|recommend|suggest|surprise|something|anything|lighter|softer|quieter|subtle|bolder|stronger|heavier|louder|warmer|yes|yeah|sure|why|which|that|it|one|forg[oe]t)\b/.test(said)?'':'unclear'
}
// Whether a scent has a note or a leading accord they said no to.
const hasScent=(r,word)=>r[7].slice(0,5).includes(word)||notesOf(r).some(n=>canonicalNote(n)===canonicalNote(word)||n===word||n.endsWith(' '+word))

// Scents they don't own, best first. `named` is a scent to stay close to.
async function findToBuy(ask,named=[],skip=[]){
 // A gift is judged by what they asked for, not by the giver's own taste.
 const mine=[...new Set([...state.Shelf,...state.Samples,...skip])],taste=ask.gift?{}:tasteProfile(),hidden=historyList('hiddenPicks'),fits=r=>!ask.max||(priceLevel(r)||9)<=ask.max
 // Most people mean men's or shared scents by "cologne", unless their own taste says
 // otherwise.
 const gender=ask.gender||(ask.cologne&&!(state.lean||[]).includes('women')?'men':'')
 let rows=[]
 if(ask.like&&named.length){
  const seed=await loadRow(named[0]),d=await requestCatalog({mode:'similar',seed:[seed],taste,hidden,exclude:[...mine,named[0]]})
  // The full record lists the notes, which decide what they turned down.
  rows=(await Promise.all((d.out||[]).map(x=>loadRow(x.r[8]).catch(()=>x.r)))).filter(r=>fits(r)&&!ask.avoid.some(w=>hasScent(r,w)))
 }
 if(rows.length<3){
  const d=await requestCatalog({mode:'find',want:ask.want,also:ask.also,avoid:ask.avoid,max:ask.max||0,gender,season:ask.season,taste,shelf:state.Shelf.slice(0,150),hidden,exclude:[...mine,...named],custom:[]})
  if(d.error&&!rows.length)throw Error('find')
  rows.push(...(d.out||[]).map(x=>x.r).filter(r=>!rows.some(o=>o[8]===r[8])))
 }
 rows=rows.slice(0,6)
 const full=await Promise.all(rows.map(r=>loadRow(r[8]).catch(()=>register(r)||r)))
 return full.map(r=>r[8])
}
// Why a found scent fits, from its listing alone.
function findReason(id,ask){
 const r=map[id],lead=ask.want.filter(w=>r[7].slice(0,2).includes(w)),has=ask.want.filter(w=>!lead.includes(w)&&(r[7].includes(w)||notesOf(r).some(n=>canonicalNote(n)===canonicalNote(w)||n.endsWith(' '+w))))
 const rest=r[7].filter(a=>!ask.want.includes(a)).slice(0,2),up=s=>s[0].toUpperCase()+s.slice(1)
 if(lead.length)return `${up(listed(lead))} ${lead.length>1?'lead':'leads'} it${rest.length?`, with ${listed(rest)} behind`:''}.`
 if(has.length)return `It has ${listed(has)}${rest.length?` in a mostly ${listed(rest)} scent`:''}.`
 return `It’s mostly ${listed(r[7].slice(0,3))}.`
}
const priceWords=['','under $60','$60 to $130','$130 to $230','over $230'],priceOf=id=>priceWords[priceLevel(map[id])]||''
const priceLine=id=>priceOf(id)&&'Usually '+priceOf(id)
// One question that would narrow it down, with a few answers to tap or ignore.
function nextQuestion(ask){
 if(!ask||ask.step>=3)return null
 if(ask.kind==='buy'){
  if(ask.max===null)return {say:'What do you want to spend?',options:['Under $60','Under $130','Any price']}
  if(!ask.also.length&&ask.step<2)return {say:'Do you want it sweeter, darker or fresher?',options:['Sweeter','Darker','Fresher']}
  return null
 }
 if(!ask.occasion)return {say:'Where are you headed?',options:['Work','A date','Seeing friends','Staying in']}
 if(ask.occasion==='Evening'&&!ask.step)return {say:'Is it a nice dinner, or something more relaxed?',options:['A nice dinner','Something relaxed','Something lighter']}
 return null
}
// What to type into a web search. Only the scent they named and what they want to know, or
// their question on its own. Nothing about them or their shelf is added.
function webWords(text,named){
 const about=/\b(price|cost|how much|\$)/i.test(text)?'price USA sephora nordstrom ulta':/review|think|say/i.test(text)?'review':/reformulat/i.test(text)?'reformulated':/discontinu/i.test(text)?'discontinued':/\bwhere\b|stock/i.test(text)?'where to buy':''
 return (named.length&&about?named.slice(0,2).map(id=>map[id][1]+' '+map[id][0]).join(' vs ')+' perfume '+about:text.replace(/\s+/g,' ').trim()+' fragrance').slice(0,120)
}
