// Reads today's plans, so What to Wear and Ask KOLONE know where someone is headed.
//
// There are two ways in. A private calendar link that they paste, or signing in with
// Google. Either one is locked with this server's key and kept in a cookie on their own
// phone. The page can't read it, the database never holds it, and it only opens for the
// account that made it.
//
// Event names never leave this file. Each one becomes a kind of plan, a word from a fixed
// list like "dinner", and a time. Private things like a doctor or a court date are
// dropped. Nothing is logged except how it went.
//
// Google is off until GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are in Vercel. Both ways
// are free. See CALENDAR.md for the setup.
import {createCipheriv,createDecipheriv,createHash,createHmac,randomBytes} from 'node:crypto'
import ICAL from 'ical.js'

// ---------- Words into plans ----------
const secretPlans=/\b(therap\w*|counsel\w*|psych\w*|doctor|dr\.?|dentist|orthodont\w*|hospital|clinic|surgery|scan|mri|blood|(test|lab) results|check ?-?up|physical|appointment|chemo\w*|oncolog\w*|dermatolog\w*|ultrasound|vaccin\w*|support group|hearing|obgyn|prenatal|court|lawyer|attorney|legal|rehab|recovery(?! (run|day|ride))|aa(?! flight)|na|al-?anon|divorce|custody|bank|loan|tax(es)?|parole|probation|visa|immigration|confession|vet|meds?|medication|pharmacy|std|sti|pediatric\w*|biopsy|colonoscopy|\w+ologist|ivf|fertility|abortion|planned parenthood|hiv|gyno?|dialysis|physio\w*|cancer|hospice|grief|suicide|mental health|mortgage|bankrupt\w*)\b/i
// Named only to say it isn't happening.
const dayOff=/\b(no|off) (school|work|class(es)?|practice|meetings?)\b|\b(school|office|work)('s)? (is )?(off|closed)\b|\b(days?|time|week) off\b|\bout of (the )?office\b/i
// First match wins, so the dressier reading comes first. A blank word means KOLONE dresses
// for it without saying what it is.
const planKinds=[
 ['Formal','',/\b(funeral|memorial service|interview|church|mass|worship|mosque|temple|synagogue|bar mitzvah|bat mitzvah|baptism|quinceanera)\b/i],
 ['Formal','wedding',/\bwedding\b(?! (plan|dress|registry|invit|shop))/i],['Formal','prom',/\b(prom|homecoming)\b(?! (dress|suit|shop))/i],['Formal','graduation',/\b(graduation|commencement)\b/i],
 ['Formal','formal event',/\b(formal|gala|black tie|banquet|ceremony|award\w*|recital|opera|ballet|symphony)\b(?! (class|practice|lesson|rehearsal))/i],
 ['Casual','brunch',/\bbrunch\b/i],['Casual','lunch',/\blunch\b/i],
 ['Evening','date',/\b(date night|(first|second|third|dinner) date|date (with|w|at)|(?<!work )anniversary)\b|^\W*date\W*$|\bdate @/i],
 ['Evening','dinner',/\b(dinner|supper|thanksgiving|reservation)\b/i],['Evening','concert',/\b(concert|gig|live music)\b/i],
 ['Evening','party',/\b(party|birthday|bday|dance(?! (class|practice|lesson|rehearsal))|kickback|celebration|christmas eve|new year'?s eve|nye)\b/i],['Evening','show',/\b(theat(er|re)|musical|comedy show|show|play at)\b/i],
 ['Casual','workout',/\b(gym|work ?out|lift(ing)?|run(?! errands)|(dance|ballet) (class|lessons?|rehearsal)|yoga|pilates|swim\w*|practice|training|tryouts?|hike|climbing)\b/i],['Casual','game',/\b(game|match|tournament)\b/i],
 ['Casual','coffee',/\bcoffee\b/i],['Casual','movie',/\b(movies?|cinema)\b/i],
 ['Work','school',/\b(school|class|lecture|exam|midterm|finals|quiz|sat (prep|exam|test)|study|lab|seminar|tutoring|orientation)\b/i],
 ['Work','meeting',/\b(meeting|mtg|squadron|sync|stand ?up|1:1|one on one|presentation|conference|workshop|zoom|demo)\b/i],['Work','work',/\b(work|shift|office|internship|on ?site)\b/i],
 ['Casual','trip',/\b(flight|trip|travel|road ?trip|airport|beach|park|zoo|museum|vacation)\b/i],['Casual','time with friends',/\b(hang ?out|friends|picnic|bbq|barbecue|bowling|shopping|(baby|bridal) shower)\b/i]
]
export const planWord=/^(wedding|prom|graduation|formal event|date|dinner|concert|party|show|workout|game|brunch|lunch|coffee|movie|school|meeting|work|trip|time with friends)$/
export function readPlanName(title){
 // Phones type curly apostrophes, and accents are optional.
 const s=String(title||'').slice(0,200).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/’/g,"'")
 if(!s.trim()||secretPlans.test(s)||dayOff.test(s)||/\b(cancell?ed|due|deadline|reminder)\b/i.test(s))return null
 const hit=planKinds.find(([,,rx])=>rx.test(s))
 return hit?{kind:hit[0],what:hit[1]}:null
}
// Only these are worth dressing for when they have no start time. An all day birthday is
// usually somebody else's.
const allDayPlans=new Set(['wedding','prom','graduation','formal event'])

// ---------- Time zones ----------
const zones=new Map()
const clockFor=tz=>{
 if(!zones.has(tz)){if(zones.size>200)zones.clear();zones.set(tz,new Intl.DateTimeFormat('en-US',{timeZone:tz,hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',second:'numeric'}))}
 return zones.get(tz)
}
export const realZone=tz=>{try{return typeof tz==='string'&&tz.length<60&&!!clockFor(tz)}catch{return false}}
const wall=(ms,tz)=>{const p=Object.fromEntries(clockFor(tz).formatToParts(ms).map(x=>[x.type,Number(x.value)]));return Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second)}
// A wall clock time in a zone, as real time. Checked twice, because clocks can change
// between the first guess and the answer.
export function toReal(y,m,d,h,min,tz){
 const want=Date.UTC(y,m-1,d,h,min);let ms=want
 for(let i=0;i<2;i++)ms+=want-wall(ms,tz)
 return ms
}
function today(tz,now){
 const at=new Date(wall(now,tz)),y=at.getUTCFullYear(),m=at.getUTCMonth()+1,d=at.getUTCDate(),next=new Date(Date.UTC(y,m-1,d+1))
 return {day:at.toISOString().slice(0,10),from:toReal(y,m,d,0,0,tz),to:toReal(next.getUTCFullYear(),next.getUTCMonth()+1,next.getUTCDate(),0,0,tz)}
}
// What the phone gets. The title stops here.
function plansFrom(events,{day,from,to},tz){
 const out=[]
 for(const e of events){
  const plan=readPlanName(e.title)
  if(!plan)continue
  if(e.allDay){if(allDayPlans.has(plan.what))out.push({...plan,at:null,end:1440});continue}
  // Anything this long is a trip or a semester, not a plan for today.
  if(e.start<from||e.start>=to||e.end-e.start>16*3600000)continue
  const at=Math.round((wall(e.start,tz)-Date.parse(day))/60000)
  out.push({...plan,at,end:at+Math.max(30,Math.round((e.end-e.start)/60000))})
 }
 const seen=new Set()
 return out.sort((a,b)=>(a.at??0)-(b.at??0)).filter(p=>{const k=p.kind+p.what+p.at;return !seen.has(k)&&seen.add(k)}).slice(0,12)
}

// ---------- A calendar file ----------
// Files can hold years of events, so anything that can't touch today is dropped as text
// before the real reader sees it.
export function readFeed(text,tz,now=Date.now()){
 const span=today(tz,now),flat=text.replace(/\r?\n[ \t]/g,''),near=new Set([-1,0,1].map(n=>new Date(Date.parse(span.day)+n*86400000).toISOString().slice(0,10).replaceAll('-','')))
 if(!/^\s*BEGIN:VCALENDAR/i.test(flat))return null
 const zonesText=(flat.match(/BEGIN:VTIMEZONE[\s\S]*?END:VTIMEZONE/g)||[]).join('\r\n'),kept=[],moved=new Map()
 for(const block of flat.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g)||[]){
  const start=/^DTSTART[^:\r\n]*:(\d{8})/m.exec(block)?.[1],was=/^RECURRENCE-ID[^:\r\n]*:(\d{8})/m.exec(block)?.[1],repeats=/^R(RULE|DATE)/m.test(block)
  // A wedding can take a whole weekend. Those say when they end.
  const days=/^DTSTART[^:\r\n]*:\d{8}\s*$/m.test(block)&&/^DTEND[^:\r\n]*:(\d{8})\s*$/m.exec(block)?.[1]
  if(!start||!(near.has(start)||near.has(was)||repeats&&start<=[...near].at(-1)||days&&start<[...near][0]&&days>[...near][0]))continue
  const until=/^RRULE.*UNTIL=(\d{8})/m.exec(block)?.[1]
  if(until&&until<[...near][0])continue
  kept.push(block)
 }
 const parse=blocks=>{try{return new ICAL.Component(ICAL.parse('BEGIN:VCALENDAR\r\n'+zonesText+'\r\n'+blocks.join('\r\n')+'\r\nEND:VCALENDAR'))}catch{return null}}
 // The reader gives up on the whole file at one bad line, so then only good events are kept.
 const found=kept.slice(0,3000),root=parse(found)||parse(found.filter(block=>parse([block])))
 if(!root)return null
 // A calendar's own zone names are used where the phone knows them. Outlook makes up its
 // own, and then the file explains them.
 const real=(t,prop)=>{
  const zone=prop?.getParameter('tzid')
  if(t.zone?.tzid==='UTC')return t.toUnixTime()*1000
  if(zone&&!realZone(zone)&&t.zone?.tzid!=='floating')return t.toUnixTime()*1000
  return toReal(t.year,t.month,t.day,t.hour,t.minute,zone&&realZone(zone)?zone:tz)
 }
 const all=root.getAllSubcomponents('vevent')
 // An event that was moved or renamed replaces the one it came from.
 for(const v of all){const p=v.getFirstProperty('recurrence-id');if(p)moved.set(v.getFirstPropertyValue('uid')+real(p.getFirstValue(),p),true)}
 const events=[];let steps=60000
 for(const v of all){
  try{
   if(String(v.getFirstPropertyValue('status')).toUpperCase()==='CANCELLED')continue
   const e=new ICAL.Event(v),prop=v.getFirstProperty('dtstart'),title=e.summary||'',length=e.duration.toSeconds()*1000,again=!v.hasProperty('recurrence-id')&&e.isRecurring()
   const add=t=>{
    if(again&&moved.has(e.uid+real(t,prop)))return
    if(t.isDate){if(t.toString()<=span.day&&Date.parse(t.toString())+length>Date.parse(span.day))events.push({title,allDay:true});return}
    const start=real(t,prop);events.push({title,start,end:start+length})
   }
   if(!again){add(e.startDate);continue}
   if(!readPlanName(title))continue
   const each=e.iterator(),last=[...near].at(-1),first=[...near][0]
   for(let t;steps-->0&&(t=each.next());){const d=t.toString().slice(0,10).replaceAll('-','');if(d>last)break;if(d>=first)add(t)}
  }catch{} // One broken event never hides the rest.
 }
 return {day:span.day,events:plansFrom(events,span,tz)}
}
// Only calendar companies, so nobody can use this server to reach somewhere else.
const feedHosts=/^(calendar\.google\.com|p\d{1,3}-(caldav|calendars)\.icloud\.com|outlook\.(live|office365|office)\.com)$/
export function feedUrl(text){
 let url
 try{url=new URL(String(text||'').trim().replace(/^webcals?:/i,'https:'))}catch{return {error:'link'}}
 if(url.protocol!=='https:'||url.port||url.username||url.password||url.href.length>700||!feedHosts.test(url.hostname))return {error:'link'}
 if(url.hostname==='calendar.google.com'&&!/^\/calendar\/ical\/[^/]+\/(private-[0-9a-f]+|public)\/(basic|full)\.ics$/.test(url.pathname))return {error:'link'}
 // The public address only opens if the whole calendar is public, so point to the other one.
 if(/\/public\//.test(url.pathname)&&url.hostname==='calendar.google.com')return {error:'public'}
 url.hash=''
 return {url:url.href}
}
const feedLimit=12e6
async function download(url,get){
 const r=await get(url,{redirect:'error',signal:AbortSignal.timeout(12000),headers:{Accept:'text/calendar'}})
 if(!r.ok)throw Error(r.status===404||r.status===403||r.status===401?'gone':'down')
 let text='',size=0;const decoder=new TextDecoder()
 for await(const part of r.body||[]){size+=part.length;if(size>feedLimit)throw Error('big');text+=decoder.decode(part,{stream:true})}
 return text
}

// ---------- The locked cookie ----------
const place='/api/calendar',keepName='__Secure-kolone-cal',stepName='__Secure-kolone-cal-step'
const cookie=(name,value,seconds,site)=>`${name}=${value}; Path=${place}; HttpOnly; Secure; SameSite=${site}; Max-Age=${seconds}`
const pick=(header,name)=>(header||'').split(/;\s*/).find(v=>v.startsWith(name+'='))?.slice(name.length+1)||''
export const forgetCalendar=cookie(keepName,'',0,'Strict')

export function calendar({secret,google={},get=fetch,now=()=>Date.now(),limit=60}={}){
 const key=createHmac('sha256',secret).update('kolone-calendar').digest(),canGoogle=!!(google.id&&google.secret)
 // The account name is part of the lock, so one person's cookie is useless to another.
 const lock=(who,use,data)=>{const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);c.setAAD(Buffer.from(use+':'+who));const box=Buffer.concat([c.update(JSON.stringify(data)),c.final()]);return Buffer.concat([iv,c.getAuthTag(),box]).toString('base64url')}
 const unlock=(who,use,text)=>{try{const b=Buffer.from(text,'base64url'),d=createDecipheriv('aes-256-gcm',key,b.subarray(0,12),{authTagLength:16});d.setAAD(Buffer.from(use+':'+who));d.setAuthTag(b.subarray(12,28));return JSON.parse(Buffer.concat([d.update(b.subarray(28)),d.final()]))}catch{return null}}
 const remember=(who,source)=>cookie(keepName,lock(who,'keep',source),180*86400,'Strict')
 const reply=(body,{status=200,cookies=[]}={})=>{const r=Response.json(body,{status,headers:{'Cache-Control':'no-store'}});for(const c of cookies)r.headers.append('Set-Cookie',c);return r}
 const go=(to,...cookies)=>{const r=new Response(null,{status:303,headers:{Location:to,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});for(const c of cookies)r.headers.append('Set-Cookie',c);return r}
 const asked=new Map(),recent=new Map(),tokens=new Map()
 const busy=who=>{let s=asked.get(who);if(!s||s.until<now())asked.set(who,s={n:0,until:now()+3600000});return ++s.n>limit}
 const post=async(url,form)=>{const r=await get(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(9000),body:new URLSearchParams(form)});return {ok:r.ok,status:r.status,body:await r.json().catch(()=>({}))}}
 async function plans(source,tz){
  if(source.kind==='link'){const found=readFeed(await download(source.url,get),tz,now());if(!found)throw Error('file');return found}
  const id=createHash('sha256').update(source.token).digest('hex');let held=tokens.get(id)
  if(!held||held.until<now()){
   const r=await post('https://oauth2.googleapis.com/token',{client_id:google.id,client_secret:google.secret,grant_type:'refresh_token',refresh_token:source.token})
   if(!r.ok||!r.body.access_token)throw Error(r.body.error==='invalid_grant'?'gone':'down')
   if(tokens.size>500)tokens.clear()
   tokens.set(id,held={token:r.body.access_token,until:now()+Math.max(60,(r.body.expires_in||3600)-120)*1000})
  }
  const span=today(tz,now()),q=new URLSearchParams({timeMin:new Date(span.from).toISOString(),timeMax:new Date(span.to).toISOString(),singleEvents:'true',orderBy:'startTime',maxResults:'50',fields:'items(summary,status,start,end,attendees(self,responseStatus))'})
  const r=await get('https://www.googleapis.com/calendar/v3/calendars/primary/events?'+q,{redirect:'error',signal:AbortSignal.timeout(9000),headers:{Authorization:'Bearer '+held.token}})
  if(!r.ok){tokens.delete(id);throw Error(r.status===401||r.status===403?'gone':'down')}
  const items=((await r.json()).items||[]).filter(e=>e.status!=='cancelled'&&!e.attendees?.some(a=>a.self&&a.responseStatus==='declined'))
  return {day:span.day,events:plansFrom(items.map(e=>({title:e.summary,allDay:!e.start?.dateTime,start:Date.parse(e.start?.dateTime),end:Date.parse(e.end?.dateTime)})),span,tz)}
 }
 const reasons=new Set(['gone','big','file'])
 return {
  canGoogle,
  async answer(who,req,text){
   let ask
   try{ask=JSON.parse(text)}catch{}
   if(!ask||!['today','link','off'].includes(ask.do))return reply({},{status:400})
   const held=unlock(who,'keep',pick(req.headers.get('cookie'),keepName))
   if(ask.do==='off'){
    // Google is told too, so access really ends. A hiccup there doesn't stop it here.
    if(held?.kind==='google')await post('https://oauth2.googleapis.com/revoke',{token:held.token}).catch(()=>{})
    return reply({on:''},{cookies:[forgetCalendar]})
   }
   if(!realZone(ask.tz))return reply({},{status:400})
   if(busy(who))return reply({error:'busy'},{status:429})
   let source=held
   if(ask.do==='link'){
    const {url,error}=feedUrl(ask.url)
    if(error)return reply({error},{status:400})
    source={kind:'link',url}
   }
   if(!source)return reply({on:''})
   if(source.kind==='google'&&!canGoogle)return reply({on:''})
   const id=createHash('sha256').update(who+JSON.stringify(source)+ask.tz).digest('hex'),old=recent.get(id)
   try{
    // Opening the page asks for a fresh look, at most every twenty seconds.
    const keep=old&&now()-old.at<(ask.fresh===true?20000:600000)&&old.value.day===today(ask.tz,now()).day,found=keep?old.value:await plans(source,ask.tz)
    if(recent.size>300)recent.clear()
    if(found!==old?.value)recent.set(id,{value:found,at:now()})
    // Only the day's kinds of plans are counted, never what they were.
    console.log('Calendar',source.kind,'ok')
    return reply({on:source.kind,...found},{cookies:[remember(who,source)]})
   }catch(e){
    const error=reasons.has(e?.message)?e.message:'down'
    console.log('Calendar',source.kind,error)
    // Access that was taken away won't come back by itself, so ask them to connect again.
    return ask.do==='link'?reply({error},{status:400}):error==='gone'?reply({on:'',error},{cookies:[forgetCalendar]}):reply({on:source.kind,error},{status:503})
   }
  },
  // Off to Google. The step cookie ties the way back to this browser and this account, so
  // nobody can be tricked into adding their calendar to someone else's shelf.
  start(who,origin){
   if(!canGoogle)return null
   const state=randomBytes(24).toString('base64url'),verifier=randomBytes(32).toString('base64url')
   const q=new URLSearchParams({client_id:google.id,redirect_uri:origin+place+'/back',response_type:'code',scope:'https://www.googleapis.com/auth/calendar.events.owned.readonly',access_type:'offline',prompt:'consent',state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'})
   return go('https://accounts.google.com/o/oauth2/v2/auth?'+q,cookie(stepName,lock(who,'step',{state,verifier,until:now()+600000}),600,'Lax'))
  },
  async back(who,req,url){
   const step=unlock(who,'step',pick(req.headers.get('cookie'),stepName)),done=cookie(stepName,'',0,'Lax'),end=how=>{console.log('Calendar google',how);return go('/?calendar='+how,done)}
   if(!canGoogle||!step||step.until<now()||step.state!==url.searchParams.get('state'))return end('again')
   const code=url.searchParams.get('code')
   if(!code)return end('no')
   const r=await post('https://oauth2.googleapis.com/token',{client_id:google.id,client_secret:google.secret,grant_type:'authorization_code',code,code_verifier:step.verifier,redirect_uri:url.origin+place+'/back'}).catch(()=>null)
   // People can untick the calendar box on Google's page and still press Continue.
   if(!r?.ok||!r.body.refresh_token)return end('again')
   if(!String(r.body.scope).includes('calendar.events'))return end('no')
   const out=end('on');out.headers.append('Set-Cookie',remember(who,{kind:'google',token:r.body.refresh_token}))
   return out
  }
 }
}
