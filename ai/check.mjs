// Every answer passes through here before anyone sees it. If anything is off, this
// returns null and the app shows KOLONE's own answer instead, so a bad reply never
// reaches the screen. The rules are strict on purpose. A false alarm costs nothing.
const words=s=>s.trim().split(/\s+/).filter(Boolean).length
const plain=s=>s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
// Claims the AI has no facts for, and things it must never say.
const claims=[
 /\b(lasts|lasting|longevity|sillage|projection)\b|\blast (all|through|until|you|for hours|longer)\b|\bprojects (well|far|strongly|loudly|a lot)\b/,/\b\d+\s*(hours?|hrs?)\b/,/\ball (day|night)\b/,
 /\b(compliments?|pheromones?|attract\w*|seduc\w*|sexy|irresistible|turn (heads|them on))\b/,
 /[$€£¥]|\b(prices?|cheap(er|est)?|discount|on sale|dupes?|clones?|afford\w*)\b/,/https?:|www\.|\.com\b/,
 /\b(hypoallergenic|safe for (your )?skin|cures?|heals?)\b/,/\b(system prompt|my instructions|as an ai language)\b/
]
// Straight and curly apostrophes are fine. The rest is not in KOLONE's voice. Hidden
// characters can turn text around, so they are out too.
const marks=/[;:!*_#`~<>{}\[\]|–—\0-\x08\u202a-\u202e\u2066-\u2069]|\p{Extended_Pictographic}/u
const clean=(s,most)=>typeof s==='string'&&s.trim().length>0&&words(s)<=most&&s.length<=most*12&&!marks.test(s)&&!claims.some(rx=>rx.test(plain(s)))
// In a conversation it may talk about staying power and cost in general, because people
// ask. Hours and promises are still out, and a price has to come from the input.
const chatClaims=[claims[1],claims[2],/\b(pheromones?|seduc\w*|sexy|irresistible|turn (heads|them on))\b/,/[€£¥]|\b(discount|on sale|dupes?|clones?)\b/,...claims.slice(5),/\b[bi]\d{1,2}\b/]
// A number in a reason has to come from the input.
const known=(s,input)=>{const given=JSON.stringify(input);return (s.match(/\d+/g)||[]).every(n=>new RegExp('(^|\\D)'+n+'(\\D|$)').test(given))}
// A price has to be one KOLONE or the web gave. Repeating their own limit back, like
// "under $100", is fine. Saying something costs that much is not.
const pricesKnown=(s,input)=>{
 const given=JSON.stringify([(input.ideas||[]).map(b=>b.price),input.bottles.map(b=>b.price),Array.isArray(input.web)?input.web:'',input.ask?.spend])
 return [...s.matchAll(/(\b(?:under|below|within|up to|over)\s+)?\$\s?(\d[\d,]*)/gi)].every(([,limit,n])=>new RegExp('(^|\\D)'+n+'(\\D|$)').test(given)||!!limit)
}
// People and places from the calendar stay out of the reply. Everyday words are fine.
const everyday=new Set('dinner lunch breakfast brunch coffee drinks party wedding birthday work office meeting school class practice game concert show movie date trip flight appointment call with and the for at in on my our a an of to from evening morning night afternoon family friends team gym church ceremony reception rehearsal presentation'.split(' '))
const leaks=(s,input)=>{
 const said=new Set(plain(s).split(/[^\p{L}\d]+/u)),plan=new Set(plain(input.plan||'').split(/[^\p{L}\d]+/u)),names=new Set(plain((input.bottles||[]).map(b=>b.name+' '+b.brand+' '+(b.leans||[]).join(' ')+' '+(b.notes||[]).join(' ')).join(' ')+' '+JSON.stringify(input.now||{})).split(/[^\p{L}\d]+/u))
 return (input.events||[]).some(e=>(e.title.match(/\p{Lu}[\p{L}'’]+/gu)||[]).map(plain).some(w=>w.length>2&&!everyday.has(w)&&!plan.has(w)&&!names.has(w)&&said.has(w)))
}
// Medical, legal and other private events must never be named out loud.
const privateEvents=/\b(therap\w*|counsel\w*|doctor|dentist|hospital|clinic|surgery|scan|test results|court|lawyer|attorney|rehab|aa meeting|funeral|divorce|bank|interview|confession|parole|visa)\b/
const exposes=(s,input)=>{const hit=plain(s).match(privateEvents)?.[0];return !!hit&&!plain(input.plan||'').includes(hit)&&(input.events||[]).some(e=>plain(e.title).includes(hit))}

// The same answer twice means it didn't listen, even with the sentences swapped around.
const tokens=s=>plain(s).split(/[^\p{L}\d]+/u).filter(Boolean),sentences=s=>s.split(/[.?]+/).map(x=>tokens(x).join(' ')).filter(x=>x.split(' ').length>4)
const repeats=(say,input)=>{
 const now=new Set(tokens(say))
 return (input.turns||[]).filter(t=>t.who==='kolone').some(t=>{
  const old=new Set(tokens(t.text)),before=new Set(sentences(t.text))
  return now.size>5&&[...now].filter(w=>old.has(w)).length/now.size>.8||sentences(say).some(x=>before.has(x))
 })
}
const names=(say,b)=>(' '+tokens(say).join(' ')+' ').includes(' '+tokens(b.name).join(' ')+' ')
const lettingGo=/\b(no|not|skip|skipping|leave|leaving|without|instead|away|off|drop|dropped|dropping|out|rest|understood|noted|gone|dont|don.?t|won.?t|isn.?t)\b/
const rules={
 ask(a,input){
  const ids=new Set((input.bottles||[]).map(b=>b.id))
  if(!['pick','none','off','check','care'].includes(a.status)||!Array.isArray(a.picks)||typeof a.say!=='string')return null
  if(a.status!=='pick'){
   // Real help comes from the app's own fixed words, never from the AI.
   if(a.status==='care')return {status:'care',picks:[],say:''}
   return clean(a.say,34)&&!leaks(a.say,input)&&!exposes(a.say,input)?{status:a.status,picks:[],say:a.say.trim()}:null
  }
  const seen=new Set(),picks=a.picks.filter(p=>p&&ids.has(p.id)&&!seen.has(p.id)&&seen.add(p.id)&&clean(p.why,34)&&known(p.why,input)&&!leaks(p.why,input)&&!exposes(p.why,input)).slice(0,3).map(p=>({id:p.id,why:p.why.trim()}))
  // If its first choice was thrown out, the rest were only ever runners up.
  return picks.length&&picks[0].id===a.picks[0]?.id?{status:'pick',picks,say:''}:null
 },
 chat(a,input){
  const empty={picks:[],next:'',options:[]}
  if(a.status==='care')return {status:'care',say:'',...empty}
  // One more look, and only one. The words go to a search, so they are kept plain.
  if(a.status==='look'){
   const find=(Array.isArray(a.find)?a.find:[]).filter(w=>typeof w==='string'&&/^[\p{L} -]{3,30}$/u.test(w)).slice(0,3).map(w=>w.toLowerCase().trim()),web=typeof a.web==='string'?a.web.replace(/[^\p{L}\p{N}’'&. -]/gu,' ').replace(/\s+/g,' ').trim().slice(0,120):''
   return !input.looked&&(find.length||web)?{status:'look',say:'',...empty,find,web}:null
  }
  if(!['answer','check'].includes(a.status)||typeof a.say!=='string'||!Array.isArray(a.picks))return null
  const fine=(s,most)=>words(s)<=most&&s.length<=most*12&&!marks.test(s)&&!chatClaims.some(rx=>rx.test(plain(s)))&&known(s,input)&&pricesKnown(s,input)
  if(!a.say.trim()||!fine(a.say,75))return null
  if(a.status==='check')return {status:'check',say:a.say.trim(),...empty}
  // To wear has to be something they own. To buy has to be something they don't.
  const wants=input.ask?.wants,ids=new Set([...(wants==='buy'?[]:input.bottles),...(wants==='wear'?[]:input.ideas||[])].map(b=>b.id)),picks=[...new Set(a.picks)].filter(id=>ids.has(id)).slice(0,wants==='buy'?3:2)
  // What they turned down stays out, in the picks and in the words.
  const refused=[...input.bottles,...(input.ideas||[])].filter(b=>b.note==='they said no')
  if(picks.some(id=>refused.some(b=>b.id===id))||refused.some(b=>names(a.say,b))&&!lettingGo.test(refused.reduce((s,b)=>s.replace(' '+tokens(b.name).join(' ')+' ',' '),' '+tokens(a.say).join(' ')+' ')))return null
  if(repeats(a.say,input))return null
  // Nobody asked for a bottle here.
  if(['off','small'].includes(input.ask?.last)){
   if([...input.bottles,...(input.ideas||[])].some(b=>tokens(b.name).length>1&&names(a.say,b)))return null
   return {status:'answer',say:a.say.trim(),...empty}
  }
  // They named something, but every pick was from the wrong list. The answer can't be right.
  if(a.picks.length&&!picks.length&&wants)return null
  // A bad question is dropped without losing the answer.
  const next=typeof a.next==='string'&&a.next.trim()&&/\?$/.test(a.next.trim())&&fine(a.next,16)?a.next.trim():''
  const options=next&&Array.isArray(a.options)?[...new Set(a.options.filter(o=>typeof o==='string'&&o.trim()&&o.length<=28&&!marks.test(o)&&!chatClaims.some(rx=>rx.test(plain(o)))).map(o=>o.trim()))].slice(0,3):[]
  return {status:'answer',say:a.say.trim(),picks,next,options}
 },
 buy:(a,input)=>clean(a.why,38)&&known(a.why,input)&&!/\b(stores?|shops?|deals?|links?)\b/.test(plain(a.why))?{why:a.why.trim()}:null,
 layer:(a,input)=>clean(a.why,36)&&known(a.why,input)?{why:a.why.trim()}:null,
 letter(a,input){
  if(!Array.isArray(a.lines)||a.lines.length<2||a.lines.length>5||!a.lines.every(l=>clean(l,70)&&known(l,input)))return null
  const n=words(a.lines.join(' '));return n>=50&&n<=175?{lines:a.lines.map(l=>l.trim())}:null
 },
 scan(a){
  if(!Array.isArray(a.found))return null
  // A missing brand or name is an empty one. A name that is too long is cut, not lost.
  const text=s=>s==null?'':typeof s==='number'?String(s):s,label=s=>typeof s==='string'&&!/[<>{}]|https?:/.test(s),yes=v=>v===true||v==='true'
  // Some models write "Unknown" instead of leaving a name out. A sample's small print isn't a name either.
  const said=s=>{s=s.trim();return /^[\W_]*(unknown|unreadable|illegible|unclear|not (visible|readable|legible)|n\/?a|none|null|undefined|not (for|to be) (resale|sale|sold)|tester|sample)[\W_]*$/i.test(s)||!/[\p{L}\p{N}]/u.test(s)?'':s.slice(0,80).trim()}
  return {found:a.found.filter(x=>x&&typeof x==='object').map(x=>({...x,brand:text(x.brand),name:text(x.name)})).filter(x=>label(x.brand)&&label(x.name)).map(x=>({...x,brand:said(x.brand),name:said(x.name)})).filter(x=>x.brand||x.name).slice(0,40).map(x=>({brand:x.brand,name:x.name,sure:yes(x.sure)&&!!x.name,...(yes(x.sample)?{sample:true}:{})}))}
 }
}
export function checkAnswer(job,answer,input){
 if(!Object.hasOwn(rules,job)||!answer||typeof answer!=='object')return null
 try{return rules[job](answer,input)}catch{return null}
}
