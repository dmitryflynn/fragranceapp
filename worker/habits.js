// Reminder settings and push subscriptions.
//
// One private object holds everyone's reminders, because the hourly job must read
// them all and storage reads are metered. Shape: {people:{<account>:{
//   tz, unit, morning, evening, drop,   settings (hours are local, null means off)
//   place:[lat,lon]|null,               rounded to about 11 km, only if they opt in
//   picks:{Any,Warm,Cool,Rain},         lists of [id,name] the phone ranked itself
//   worn:{day,id,name}|null,            the latest wear, for the evening question
//   subs:[{endpoint,p256dh,auth,session,at}] }}}
//
// SECURITY: a subscription endpoint is a URL chosen by the client that our server
// later posts to. pushHost() is what stops that from reaching anything but the
// four real push services. Keep it strict. See HABITS.md.
const REMINDERS='habits/reminders',MAX_DEVICES=5,DAYMS=86400000
const pushHosts=/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/
function pushHost(endpoint){
 try{
  const url=new URL(endpoint)
  return url.protocol==='https:'&&!url.port&&!url.username&&!url.password&&pushHosts.test(url.hostname)
 }catch{return false}
}
// A refusal with a status, so an edit can stop halfway through and say why.
class Refused extends Error{constructor(status){super('Refused');this.status=status}}
// Read, edit and write back only if nobody else wrote in between. `edit` returns
// the next value, null to delete the object, or undefined to leave it alone.
async function updateJson(bucket,key,edit){
 for(let attempt=0;attempt<6;attempt++){
  const object=await bucket.get(key),next=await edit(await parsed(object))
  if(next===undefined)return
  if(next===null){if(object)await bucket.delete([key]);return}
  if(await bucket.put(key,JSON.stringify(next),{onlyIf:object?{etagMatches:object.etag}:{etagDoesNotMatch:'*'}}))return next
 }
 throw new Refused(409)
}
// Read a small JSON body from our own app, or throw the right refusal.
async function appBody(req,who,name,max){
 if(req.method!=='POST'||!sameApp(req))throw new Refused(403)
 if(limited(name+':'+who,30))throw new Refused(429)
 const raw=await bounded(req.body,max)
 if(!raw)throw new Refused(413)
 let body
 try{body=JSON.parse(new TextDecoder().decode(raw))}catch{}
 if(!body||typeof body!=='object'||Array.isArray(body))throw new Refused(400)
 return body
}
const refusal=e=>{if(!(e instanceof Refused))throw e;return e.status===429?slowDown():fail(e.status)}

// Validation builds new objects from known fields, so nothing unexpected is stored.
const scentId=v=>typeof v==='string'&&/^\d{1,14}$/.test(v)
const label=(v,max=120)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,max):''
const isoDay=v=>typeof v==='string'&&/^20\d\d-\d\d-\d\d$/.test(v)&&!Number.isNaN(Date.parse(v))
const hourOr=(v,from,to)=>Number.isInteger(v)&&v>=from&&v<=to?v:null
function cleanSettings(s){
 if(!s||typeof s!=='object')throw new Refused(400)
 let tz
 try{tz=new Intl.DateTimeFormat('en',{timeZone:String(s.tz).slice(0,60)}).resolvedOptions().timeZone}catch{throw new Refused(400)}
 const near=Array.isArray(s.place)&&s.place.length===2&&s.place.every(Number.isFinite)&&Math.abs(s.place[0])<=90&&Math.abs(s.place[1])<=180
 return {tz,unit:s.unit==='C'?'C':'F',morning:hourOr(s.morning,4,12),evening:hourOr(s.evening,17,23),drop:s.drop===true,
  // Rounded here too, so an exact location can never be stored.
  place:near?s.place.map(v=>Math.round(v*10)/10):null}
}
function cleanPlan(p){
 const picks={}
 for(const k of ['Any','Warm','Cool','Rain'])picks[k]=(Array.isArray(p?.picks?.[k])?p.picks[k]:[]).filter(x=>Array.isArray(x)&&scentId(x[0])&&label(x[1])).slice(0,4).map(x=>[x[0],label(x[1])])
 const w=p?.worn
 return {picks,worn:w&&isoDay(w.day)&&scentId(w.id)&&label(w.name)?{day:w.day,id:w.id,name:label(w.name)}:null}
}
function cleanSubscription(s,session){
 const key=/^[A-Za-z0-9_-]+$/
 if(!s||typeof s.endpoint!=='string'||s.endpoint.length>1000||!pushHost(s.endpoint))throw new Refused(400)
 const {p256dh,auth}=s.keys||{}
 if(typeof p256dh!=='string'||p256dh.length!==87||!key.test(p256dh)||typeof auth!=='string'||auth.length!==22||!key.test(auth))throw new Refused(400)
 return {endpoint:s.endpoint,p256dh,auth,session:session||'',at:Date.now()}
}

// GET returns this person's settings. POST actions:
//  save     settings, plan and this device's subscription
//  refresh  a new plan only, ignored unless reminders are already on
//  off      forget this device, and everything once no device is left
async function reminders(req,env){
 const who=account(req,env),bucket=env.BUCKET
 if(!who||!bucket)return fail(401)
 if(!env.PUSH_KEY)return fail(503)
 try{
  if(req.method==='GET'){
   const mine=(await parsed(await bucket.get(REMINDERS)))?.people?.[who]
   if(!mine)return reply({on:false})
   const {tz,unit,morning,evening,drop,place}=mine
   return reply({on:true,settings:{tz,unit,morning,evening,drop,place},devices:mine.subs.length})
  }
  const body=await appBody(req,who,'habits',20000)
  if(body.action==='save'){
   const settings=cleanSettings(body.settings),plan=cleanPlan(body.plan),sub=cleanSubscription(body.subscription,env.SESSION)
   await updateJson(bucket,REMINDERS,all=>{
    const people=all?.people||{}
    // A phone that changed accounts must stop getting the previous person's reminders.
    for(const [name,p] of Object.entries(people)){
     p.subs=p.subs.filter(x=>x.endpoint!==sub.endpoint)
     if(!p.subs.length&&name!==who)delete people[name]
    }
    people[who]={...settings,...plan,subs:[sub,...(people[who]?.subs||[])].slice(0,MAX_DEVICES)}
    return {people}
   })
   return reply({on:true,settings})
  }
  if(body.action==='refresh'){
   const plan=cleanPlan(body.plan)
   let on=false
   await updateJson(bucket,REMINDERS,all=>{
    const mine=all?.people?.[who]
    const sub=mine?.subs.find(x=>x.endpoint===body.endpoint)
    on=!!sub
    if(!sub)return undefined
    // Seen devices stay alive. Writes are metered, so note it monthly.
    const stale=Date.now()-sub.at>30*DAYMS
    if(!stale&&JSON.stringify([mine.picks,mine.worn])===JSON.stringify([plan.picks,plan.worn]))return undefined
    if(stale){sub.at=Date.now();sub.session=env.SESSION||''}
    Object.assign(mine,plan)
    return all
   })
   return reply({on})
  }
  if(body.action==='off'){
   await dropSubscriptions(bucket,(name,x)=>name===who&&x.endpoint===body.endpoint)
   return reply({on:false})
  }
  return fail(400)
 }catch(e){return refusal(e)}
}
// Remove matching subscriptions. People with no device left are removed entirely.
async function dropSubscriptions(bucket,matches){
 await updateJson(bucket,REMINDERS,all=>{
  if(!all)return undefined
  let changed=false
  for(const [name,p] of Object.entries(all.people)){
   const kept=p.subs.filter(x=>!matches(name,x))
   if(kept.length===p.subs.length)continue
   changed=true
   if(kept.length)p.subs=kept
   else delete all.people[name]
  }
  return changed?all:undefined
 })
}
