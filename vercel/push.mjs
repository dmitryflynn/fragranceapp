import {createECDH,createHmac,hkdfSync,timingSafeEqual} from 'node:crypto'
import {sendNotification} from 'web-push'
// Sends the reminders. Vercel's free plan runs a job once a day at most, so the
// build registers 24 daily jobs, one per UTC hour. Each asks "whose local time is
// it now?". Nothing is written per send: a repeat run replaces the same
// notification through its tag, so running twice is harmless.
const LIFE=90*86400000,TEMPERATE={hot:70,cold:55}
// Push keys come from KOLONE_SECRET, so there is nothing extra to set up or leak.
// Changing the secret changes them, and people turn reminders on again.
export function pushKeys(secret){
 const ecdh=createECDH('prime256v1')
 ecdh.setPrivateKey(Buffer.from(hkdfSync('sha256',secret,'','kolone-web-push-v1',32)))
 return {publicKey:ecdh.getPublicKey('base64url','uncompressed'),privateKey:ecdh.getPrivateKey().toString('base64url').padStart(43,'A')}
}
// The job address carries this token. Only the build and the server can make it.
export const tickToken=secret=>createHmac('sha256',secret).update('kolone-tick-v1').digest('base64url')
export const jobs=secret=>Array.from({length:24},(_,h)=>({path:'/api/tick?h='+h+'&k='+tickToken(secret),schedule:'0 '+h+' * * *'}))
export function allowedTick(url,secret,now=Date.now()){
 const given=Buffer.from(url.searchParams.get('k')||''),wanted=Buffer.from(tickToken(secret)),h=url.searchParams.get('h')
 if(given.length!==wanted.length||!timingSafeEqual(given,wanted)||!/^(1?\d|2[0-3])$/.test(h||''))return null
 // Jobs run some time within their hour. An older address replayed later does nothing.
 const start=new Date(now);start.setUTCMinutes(0,0,0)
 const late=(start.getUTCHours()-Number(h)+24)%24
 return late<=1?start.getTime()-late*3600000:null
}
// Local hour, date and weekday at the start of the job's hour, so half-hour time
// zones match exactly one job a day however late the job runs.
export function localTime(at,tz){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:tz,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',weekday:'short'}).formatToParts(at).map(x=>[x.type,x.value]))
 return {hour:Number(p.hour),day:p.year+'-'+p.month+'-'+p.day,weekday:p.weekday}
}
// Today's high, chance of rain and hourly sky for a rounded place. Any trouble means no weather.
// Tomorrow comes along as `next`, so the first opening of a day already knows its weather.
export async function forecast([lat,lon],get=fetch){
 try{
  const r=await get('https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+'&daily=temperature_2m_max,precipitation_probability_max,sunrise,sunset&hourly=weather_code,wind_speed_10m,temperature_2m&wind_speed_unit=mph&temperature_unit=fahrenheit&timezone=auto&forecast_days=2',{redirect:'error',signal:AbortSignal.timeout(5000)})
  if(!r.ok)return null
  const {daily,hourly}=await r.json(),today=dayOf(daily,hourly,0),next=dayOf(daily,hourly,1)
  return today&&{...today,...(next?.date?{next}:{})}
 }catch{return null}
}
function dayOf(daily,hourly,i){
 const high=daily?.temperature_2m_max?.[i],rain=daily?.precipitation_probability_max?.[i],date=/^\d{4}-\d\d-\d\d$/.test(daily?.time?.[i])?daily.time[i]:''
 if(!Number.isFinite(high))return null
 const kind=rain>=60?'Rain':high>=TEMPERATE.hot?'Warm':high<=TEMPERATE.cold?'Cool':'Any'
 // Hour by hour, for the sky behind the bottle. The day still has a kind without it.
 const from=date&&Array.isArray(hourly?.time)?hourly.time.findIndex(t=>String(t).startsWith(date)):i*24
 const day=list=>Array.isArray(list)&&from>=0&&list.length-from>=23?list.slice(from,from+24).map(n=>Number.isFinite(n)?Math.round(n):-1):null
 const minute=s=>{const m=/T(\d\d):(\d\d)/.exec(s||'');return m?m[1]*60+Number(m[2]):null}
 const sky=day(hourly?.weather_code),wind=day(hourly?.wind_speed_10m),temps=Array.isArray(hourly?.temperature_2m)&&hourly.temperature_2m.every(Number.isFinite)?day(hourly.temperature_2m):null,sun=[minute(daily.sunrise?.[i]),minute(daily.sunset?.[i])]
 return {...(date?{date}:{}),high,kind,...(sky?{sky}:{}),...(wind?{wind}:{}),...(temps?{temps}:{}),...(sun.every(m=>m!==null)&&sun[0]<sun[1]?{sun}:{})}
}
// Which notification, if any, this person gets at this hour.
export function messageFor(p,local,weather){
 const friday=p.drop&&local.weekday==='Fri'
 if(p.morning===local.hour||p.morning===null&&friday&&local.hour===9){
  const turn=Math.floor(Date.parse(local.day)/86400000),list=p.picks[weather?.kind]?.length?p.picks[weather.kind]:p.picks.Any
  const high=weather&&(p.unit==='C'?Math.round((weather.high-32)/1.8):Math.round(weather.high))+'°'
  const sky=weather?(weather.kind==='Rain'?'Rain likely, high of '+high+'.':'High of '+high+' today.'):''
  if(p.morning!==null&&list?.length){
   // The phone ranks this list. Rotate it, in case the app stays closed for days.
   const [id,name]=list[turn%Math.min(3,list.length)]
   return {title:'Wear '+name+' today?',body:[sky,friday?'Your five Friday picks are here too.':'Tap to log it.'].filter(Boolean).join(' '),url:'/?wear='+id,tag:'morning-'+local.day}
  }
  if(friday)return {title:'Your Friday drop is here',body:'Five new picks, chosen for your taste.',url:'/?drop=1',tag:'morning-'+local.day}
  return {title:'Good morning',body:[sky,'See today’s pick.'].filter(Boolean).join(' '),url:'/',tag:'morning-'+local.day}
 }
 // Only ask about something they really wore today.
 if(p.evening===local.hour&&p.worn?.day===local.day)return {title:'How was '+p.worn.name+'?',body:'One tap makes your next picks better.',url:'/?checkin=1',tag:'evening-'+local.day}
 return null
}
// `store` is the worker's own reminder storage, so validation lives in one place.
export async function sendDue({at,store,secret,isAccount,send=sendNotification,get=fetch,now=Date.now()}){
 const keys=pushKeys(secret),people=await store.people(),skies=new Map(),queue=[],gone=new Set()
 for(const [who,p] of Object.entries(people)){
  // One broken record must not stop everyone else's reminders.
  try{
   if(!isAccount(who))continue
   const local=localTime(at,p.tz)
   if(!messageFor(p,local,null))continue
   const place=p.place&&p.morning===local.hour?p.place:null,spot=String(place)
   if(place&&!skies.has(spot))skies.set(spot,forecast(place,get))
   queue.push({p,local,sky:place?skies.get(spot):null})
  }catch(e){console.error('Reminder skipped',e?.name)}
 }
 let sent=0,failed=0
 const deliver=async({p,local,sky})=>{
  const payload=JSON.stringify(messageFor(p,local,await sky))
  for(const s of p.subs){
   if(now-s.at>LIFE||!store.allowed(s.endpoint)){gone.add(s.endpoint);continue}
   try{
    await send({endpoint:s.endpoint,keys:{p256dh:s.p256dh,auth:s.auth}},payload,{vapidDetails:{subject:'https://www.kolone.app',...keys},TTL:14400,urgency:'normal',timeout:8000})
    sent++
   }catch(e){
    // 404 and 410 mean the person turned it off in their phone's settings.
    if([404,410].includes(e?.statusCode))gone.add(s.endpoint)
    else{failed++;console.error('Push failed',e?.statusCode||e?.name)} // Never log endpoints. They act like keys.
   }
  }
 }
 // Twenty at a time keeps a busy hour inside the function's time limit.
 await Promise.all(Array.from({length:20},async()=>{while(queue.length)await deliver(queue.shift())}))
 if(gone.size)await store.drop(gone)
 return {sent,failed,removed:gone.size}
}
