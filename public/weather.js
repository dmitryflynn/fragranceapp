// Today's weather for What to Wear. Nobody sets it by hand: it is the real one or none.
//
// It is off until someone taps "Use my weather" on Home. The phone rounds the place to about
// 11 km first, and keeps it on this device only. It is not part of the collection, so it
// is never backed up. The server looks up one forecast a day and stores nothing.
const weatherKinds=['Warm','Cool','Rain']
const stored=key=>{try{return JSON.parse(local.get(key))||null}catch{return null}}
const zone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone
let weatherNow=stored('weather'),weatherTried=0,weatherComing=!!weatherNow
const canLocate=()=>!!globalThis.navigator?.geolocation
// A new time zone means someone traveled, so the old place no longer counts.
function weatherPlace(){
 const saved=stored('weatherPlace')
 return saved?.tz===zone()&&Array.isArray(saved.place)?saved.place:null
}
const rememberPlace=place=>local.put('weatherPlace',place?JSON.stringify({place,tz:zone()}):'')
const hoursOf=list=>Array.isArray(list)&&list.length>=23&&list.every(Number.isFinite)
// Each forecast brings tomorrow's with it, so the first opening of a day starts with the right
// weather, instead of changing the pick and the picture a moment later.
const autoWeather=()=>[weatherNow,weatherNow?.next].find(w=>w?.day===localDay())||null
// Rain that has passed for the day no longer counts, so the pick and the sky agree.
function dayKind(w,now=new Date()){
 if(w?.kind!=='Rain'||!w.sky)return w?.kind
 const last=w.sky.findLastIndex(isWet)
 return last<0||last>=now.getHours()?'Rain':w.high>=70?'Warm':w.high<=55?'Cool':'Any'
}
const isWet=code=>['rain','storm'].includes(skyOf(code))
// For the picture only: while today's forecast is on its way, yesterday's is a better guess
// than an empty sky.
const skyWeather=()=>autoWeather()||(weatherComing&&weatherPlace()?weatherNow:null)
// The day's high says little about dinner at 8 PM. With a time, in minutes, this is the warmest
// it gets in the two hours from then, and the kind of weather that makes it.
function weatherAt(at){
 const now=autoWeather(),kind=dayKind(now),hour=Math.floor(at/60),there=at!==null&&hour<24&&now?.temps?.slice(hour,hour+3)
 if(!there?.length)return {high:now?.high,kind}
 const high=Math.max(...there),wet=kind==='Rain'&&(!now.sky||now.sky.slice(hour,hour+3).some(isWet))
 return {high,kind:wet?'Rain':high>=70?'Warm':high<=55?'Cool':'Any'}
}
// What today is like: the real weather, and the next plan in their calendar.
function todayContext(plan=planAhead()){
 const {high,kind}=weatherAt(plan?.at??null)
 return {...(Number.isFinite(high)?{high}:{}),...(weatherKinds.includes(kind)?{weather:kind}:{}),...(plan?{occasion:plan.kind}:{})}
}
// The same for a plan they ask about. The temperature only holds while the weather is today's.
function dayWith(weather,occasion,at){
 const now=at===undefined?todayContext():todayContext({at,kind:''}),kind=weather||now.weather
 return {weather:kind,occasion,...(kind===now.weather&&now.high!==undefined?{high:now.high}:{})}
}
const degrees=high=>(defaultReminders().unit==='C'?Math.round((high-32)/1.8):Math.round(high))+'°'
const skyPaths={
 Warm:'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4',
 Cool:'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.6 4.6 12 7l2.4-2.4M9.6 19.4 12 17l2.4 2.4',
 Rain:'M7 14.5a4 4 0 0 1 .6-7.9 5 5 0 0 1 9.5 1.3 3.4 3.4 0 0 1-.4 6.6M9 17l-1 3M13 17l-1 3M17 17l-1 3',
 Any:'M7 18a4.2 4.2 0 0 1 .6-8.3 5.2 5.2 0 0 1 9.9 1.4A3.5 3.5 0 0 1 17 18Z',
 place:'M20 4 4 10.7l7 2.3 2.3 7Z',
 plan:'M5 5.5h14A1.5 1.5 0 0 1 20.5 7v12a1.5 1.5 0 0 1-1.500 1.500H5A1.5 1.5 0 0 1 3.500 19V7A1.5 1.5 0 0 1 5 5.500M3.500 10h17M8 3v3.500M16 3v3.500'
}
const skyIcon=(name,size=18)=>`<svg width=${size} height=${size} viewBox="0 0 24 24" fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round aria-hidden=true><path d="${skyPaths[name]}"/></svg>`
// One quiet line above a pick says what it was chosen for. There is nothing to set. Until the
// phone may tell KOLONE the weather, one button asks for it, then one for the calendar.
function dayLine(){
 const auto=autoWeather(),kind=dayKind(auto),plan=planAhead(),said=[]
 if(auto){
  // What is falling right now comes first, because the picture behind the bottle shows it too.
  const now=auto.sky&&{snow:'Snow',fog:'Fog',storm:'Storm',rain:'Rain'}[skyOf(auto.sky[new Date().getHours()])]
  const [look,words]=now?[now==='Snow'?'Cool':now==='Fog'?'Any':'Rain',now]:kind==='Rain'?['Rain',auto.sky?.some(isWet)?'Rain later':'Rain likely']:kind==='Any'?['Any','Mild']:[kind,kind]
  said.push(`<span class=dayFact>${skyIcon(look)}${degrees(auto.high)} ${words}</span>`)
 }else if(canLocate()&&!weatherPlace())said.push(`<button type=button class=chip onclick="startWeather(this)">${skyIcon('place')}Use my weather</button>`)
 // A plan says what it is, like "Dinner 7 PM". Tapping it shows the whole day.
 if(plan)said.push(`<button type=button class=dayFact onclick="openCalendar()">${skyIcon('plan')}${esc(planLabel(plan))}</button>`)
 else if(weatherPlace()&&calendarReady()&&!calendarOn())said.push(`<button type=button class=chip onclick="openCalendar()">${skyIcon('plan')}Use my calendar</button>`)
 return said.length?`<div class=dayLine>${said.join('')}</div>`:''
}
async function startWeather(button){
 button.disabled=true;button.lastChild.textContent='Finding your weather'
 const result=await useLocalWeather()
 if(result==='ok')return
 message(weatherTrouble[result])
 if(button.isConnected){button.disabled=false;button.lastChild.textContent='Use my weather'}
}
const weatherTrouble={place:'Location is off for KOLONE. Allow it in your phone settings.',offline:'Saved. The weather isn’t loading right now.'}
const planPicks=()=>{if(!detail&&page==='Home')planDaily().catch(()=>issue('Daily picks'))}
// Runs when the app opens or comes back. One good answer lasts the day.
async function loadWeather(now=false){
 try{return await askWeather(now)}finally{if(weatherComing){weatherComing=false;refreshSea()}}
}
async function askWeather(now){
 if(weatherNow?.day===localDay()||!now&&Date.now()-weatherTried<900000)return !!autoWeather()
 weatherTried=Date.now()
 // Only where the phone already said yes, so this can never bring up a question.
 if(!now&&stored('weatherPlace')){
  const allowed=await navigator.permissions?.query({name:'geolocation'}).then(p=>p.state==='granted').catch(()=>false)
  if(allowed)await roughPlace().then(rememberPlace).catch(()=>{})
 }
 const place=weatherPlace(),day=localDay()
 if(!place)return false
 try{
  const r=await fetch('/api/weather',{method:'POST',headers:apiHeaders,body:JSON.stringify({place}),signal:AbortSignal.timeout(8000)})
  if(!r.ok)throw Error()
  const d=await r.json()
  // Turned off while it was loading.
  if(!weatherPlace()||!Number.isFinite(d.high))return false
  const read=({kind,high,sky,wind,sun,temps},day)=>({day,kind,high,...(hoursOf(sky)?{sky}:{}),...(hoursOf(temps)?{temps}:{}),...(hoursOf(wind)?{wind}:{}),...(Array.isArray(sun)&&sun.length===2&&sun.every(Number.isFinite)?{sun}:{})})
  const {next}=d
  // Just after midnight the answer can still be yesterday's. Its tomorrow is today.
  weatherNow={...read(d,[d.date,next?.date].includes(day)?d.date:day),...(next?.date&&Number.isFinite(next.high)?{next:read(next,next.date)}:{})};local.put('weather',JSON.stringify(weatherNow))
 }catch{return false}
 // Leave the card alone if someone is already browsing other picks.
 if(!rotationIndex&&!document.querySelector('dialog[open]'))updateRotation()
 planPicks()
 return true
}
// Returns 'ok', 'place' when the phone says no, or 'offline'.
async function useLocalWeather(){
 if(!weatherPlace())try{rememberPlace(await roughPlace())}catch{return 'place'}
 rotationIndex=0
 const found=await loadWeather(true)
 updateRotation()
 return found?'ok':'offline'
}
async function toggleWeather(button){
 if(weatherPlace()){rememberPlace(null);weatherNow=null;local.put('weather','');message('Local weather is off');refreshSea()}
 else{
  button.disabled=true
  const result=await useLocalWeather()
  button.disabled=false
  message(weatherTrouble[result]||'Local weather is on')
 }
 button.setAttribute('aria-checked',String(!!weatherPlace()))
}
const weatherSwitch=()=>canLocate()?`<button type=button class=hapticRow role=switch aria-label="Local weather" aria-checked="${!!weatherPlace()}" onclick="toggleWeather(this)"><span>Local weather<small>From your general area, by Open‑Meteo</small></span><i aria-hidden=true></i></button>`:''
addEventListener('visibilitychange',()=>{if(!document.hidden)loadWeather()})
