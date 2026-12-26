// Today's weather for a signed-in person's rough area. Nothing is stored or logged.
// The place comes in the body, not the address, so it never lands in request logs.
import {forecast} from './push.mjs'
const HOUR=3600000
export function weather({get,now=()=>Date.now(),limit=30}={}){
 const kept=new Map(),asked=new Map(),reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
 return async(who,text)=>{
  let place
  try{place=JSON.parse(text).place}catch{}
  // Numbers only, because these two values end up in the address we call.
  if(!Array.isArray(place)||place.length!==2||!place.every(Number.isFinite)||Math.abs(place[0])>90||Math.abs(place[1])>180)return reply({},400)
  place=place.map(v=>Math.round(v*10)/10)
  if(asked.size>5000)asked.clear()
  let slot=asked.get(who)
  if(!slot||slot.until<now())asked.set(who,slot={n:0,until:now()+HOUR})
  if(++slot.n>limit)return reply({},429)
  const key=place.join(),old=kept.get(key)
  if(old?.until>now())return reply(old.value)
  const value=await forecast(place,get)
  if(!value)return reply({},503)
  if(kept.size>500)kept.clear()
  kept.set(key,{value,until:now()+HOUR})
  return reply(value)
 }
}
