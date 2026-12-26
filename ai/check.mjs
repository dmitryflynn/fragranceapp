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
// Straight and curly apostrophes are fine. The rest is not in KOLONE's voice.
const marks=/[;:!*_#`~<>{}\[\]|–—]|\p{Extended_Pictographic}/u
const clean=(s,most)=>typeof s==='string'&&s.trim().length>0&&words(s)<=most&&s.length<=most*12&&!marks.test(s)&&!claims.some(rx=>rx.test(plain(s)))
// In a conversation it may talk about staying power and cost in general, because people
// ask. Hours, prices and promises are still out.
const chatClaims=[claims[1],claims[2],/\b(pheromones?|seduc\w*|sexy|irresistible|turn (heads|them on))\b/,/[$€£¥]|\b(discount|on sale|dupes?|clones?)\b/,...claims.slice(5),/\b[bi]\d{1,2}\b/]
// A number in a reason has to come from the input.
const known=(s,input)=>{const given=JSON.stringify(input);return (s.match(/\d+/g)||[]).every(n=>new RegExp('(^|\\D)'+n+'(\\D|$)').test(given))}
// People and places from the calendar stay out of the reply. Everyday words are fine.
const everyday=new Set('dinner lunch breakfast brunch coffee drinks party wedding birthday work office meeting school class practice game concert show movie date trip flight appointment call with and the for at in on my our a an of to from evening morning night afternoon family friends team gym church ceremony reception rehearsal presentation'.split(' '))
const leaks=(s,input)=>{
 const said=new Set(plain(s).split(/[^\p{L}\d]+/u)),plan=new Set(plain(input.plan||'').split(/[^\p{L}\d]+/u)),names=new Set(plain((input.bottles||[]).map(b=>b.name+' '+b.brand+' '+(b.leans||[]).join(' ')+' '+(b.notes||[]).join(' ')).join(' ')+' '+JSON.stringify(input.now||{})).split(/[^\p{L}\d]+/u))
 return (input.events||[]).some(e=>(e.title.match(/\p{Lu}[\p{L}'’]+/gu)||[]).map(plain).some(w=>w.length>2&&!everyday.has(w)&&!plan.has(w)&&!names.has(w)&&said.has(w)))
}
// Medical, legal and other private events must never be named out loud.
const privateEvents=/\b(therap\w*|counsel\w*|doctor|dentist|hospital|clinic|surgery|scan|test results|court|lawyer|attorney|rehab|aa meeting|funeral|divorce|bank|interview|confession|parole|visa)\b/
const exposes=(s,input)=>{const hit=plain(s).match(privateEvents)?.[0];return !!hit&&!plain(input.plan||'').includes(hit)&&(input.events||[]).some(e=>plain(e.title).includes(hit))}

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
  if(a.status==='care')return {status:'care',say:'',picks:[]}
  if(!['answer','check'].includes(a.status)||typeof a.say!=='string'||!Array.isArray(a.picks))return null
  if(!a.say.trim()||words(a.say)>75||marks.test(a.say)||chatClaims.some(rx=>rx.test(plain(a.say)))||!known(a.say,input))return null
  const ids=new Set([...input.bottles,...(input.ideas||[])].map(b=>b.id))
  return {status:a.status,say:a.say.trim(),picks:a.status==='check'?[]:[...new Set(a.picks)].filter(id=>ids.has(id)).slice(0,2)}
 },
 buy:(a,input)=>clean(a.why,38)&&known(a.why,input)&&!/\b(stores?|shops?|deals?|links?)\b/.test(plain(a.why))?{why:a.why.trim()}:null,
 layer:(a,input)=>clean(a.why,36)&&known(a.why,input)?{why:a.why.trim()}:null,
 letter(a,input){
  if(!Array.isArray(a.lines)||a.lines.length<2||a.lines.length>5||!a.lines.every(l=>clean(l,70)&&known(l,input)))return null
  const n=words(a.lines.join(' '));return n>=50&&n<=175?{lines:a.lines.map(l=>l.trim())}:null
 },
 scan(a){
  if(!Array.isArray(a.found))return null
  const label=s=>typeof s==='string'&&s.length<=80&&!/[<>{}]|https?:/.test(s)
  return {found:a.found.filter(x=>x&&label(x.brand)&&label(x.name)&&(x.brand+x.name).trim()).slice(0,30).map(x=>({brand:x.brand.trim(),name:x.name.trim(),sure:x.sure===true}))}
 }
}
export function checkAnswer(job,answer,input){
 if(!Object.hasOwn(rules,job)||!answer||typeof answer!=='object')return null
 try{return rules[job](answer,input)}catch{return null}
}
