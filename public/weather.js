// Today's weather for What to Wear, so nobody has to pick it by hand.
//
// It is off until someone taps "Use my location". The phone rounds the place to about
// 11 km first, and keeps it on this device only. It is not part of the collection, so it
// is never backed up. The server looks up one forecast a day and stores nothing.
// A choice made by hand always wins for that day.
const weatherKinds=['Warm','Cool','Rain']
const stored=key=>{try{return JSON.parse(local.get(key))||null}catch{return null}}
const zone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone
let weatherNow=stored('weather'),weatherTried=0
const canLocate=()=>!!globalThis.navigator?.geolocation
// A new time zone means someone traveled, so the old place no longer counts.
function weatherPlace(){
 const saved=stored('weatherPlace')
 return saved?.tz===zone()&&Array.isArray(saved.place)?saved.place:null
}
const rememberPlace=place=>local.put('weatherPlace',place?JSON.stringify({place,tz:zone()}):'')
const autoWeather=()=>weatherNow?.day===localDay()?weatherNow:null
// What today is like. Picking the blank "Weather" option by hand also counts as a choice.
function todayContext(){
 const chosen=state.context?.date===localDay()?state.context:{},auto=autoWeather()
 return !('weather' in chosen)&&weatherKinds.includes(auto?.kind)?{...chosen,weather:auto.kind}:chosen
}
const degrees=high=>(defaultReminders().unit==='C'?Math.round((high-32)/1.8):Math.round(high))+'°'
function weatherOptions(){
 const chosen=todayContext().weather,auto=autoWeather(),byHand=state.context?.date===localDay()&&'weather' in state.context
 const label=k=>!byHand&&auto?.kind===k?k+' · '+degrees(auto.high):k
 const blank=!byHand&&auto?.kind==='Any'?'Mild · '+degrees(auto.high):'Weather'
 return `<option value=Weather>${blank}</option>${weatherKinds.map(k=>`<option value=${k} ${chosen===k?'selected':''}>${label(k)}</option>`).join('')}${canLocate()&&!weatherPlace()?'<option value=locate>Use my location</option>':''}`
}
// Runs when the app opens or comes back. One good answer lasts the day.
async function loadWeather(now=false){
 if(autoWeather()||!now&&Date.now()-weatherTried<900000)return !!autoWeather()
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
  const {kind,high}=await r.json()
  // Turned off while it was loading.
  if(!weatherPlace()||!Number.isFinite(high))return false
  weatherNow={day,kind,high};local.put('weather',JSON.stringify(weatherNow))
 }catch{return false}
 // Leave the card alone if someone is already browsing other picks.
 if(!rotationIndex&&!document.querySelector('dialog[open]'))updateRotation()
 return true
}
async function askWeather(){
 let place
 try{place=await roughPlace()}catch{updateRotation();return message('Could not get your location. You can still pick the weather.')}
 rememberPlace(place)
 // Asking for it replaces whatever was picked by hand earlier today.
 if(state.context&&'weather' in state.context){const {weather,...rest}=state.context;state.context=rest;save('')}
 weatherNow=null;rotationIndex=0
 const found=await loadWeather(true)
 $('#weatherPrompt')?.remove();updateRotation()
 message(found?'Weather fills in by itself now':'Saved. The weather isn’t loading right now.')
}
async function toggleWeather(button){
 if(!weatherPlace()){button.disabled=true;await askWeather();button.disabled=false}
 else{rememberPlace(null);weatherNow=null;local.put('weather','');message('Local weather is off')}
 button.setAttribute('aria-checked',String(!!weatherPlace()))
}
const weatherSwitch=()=>canLocate()?`<button type=button class=hapticRow role=switch aria-label="Local weather" aria-checked="${!!weatherPlace()}" onclick="toggleWeather(this)"><span>Local weather<small>From your general area, by Open‑Meteo</small></span><i aria-hidden=true></i></button>`:''
// Offered once, after someone has worn something and has bottles to choose between.
function weatherPrompt(){
 if(!canLocate()||weatherPlace()||local.get('weatherLater')||state.Shelf.length<3||!state.wears.length)return ''
 return `<div class="signal invitation" id=weatherPrompt><button onclick="askWeather()"><strong>Match my weather</strong><br>Uses your general area ${icon('right',15)}</button><button class=circle aria-label=Dismiss onclick="restPrompt(this,'weatherLater')">${icon('close',18)}</button></div>`
}
addEventListener('visibilitychange',()=>{if(!document.hidden)loadWeather()})
