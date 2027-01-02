// Reminders, friends and the hourly job, including the ways someone might abuse
// them. Run after the build. Uses in-memory storage and a fake push service.
import assert from 'node:assert/strict'
import {createECDH,createDecipheriv,createHmac,hkdfSync,randomBytes} from 'node:crypto'
import {generateRequestDetails} from 'web-push'
import worker,{internal} from '../dist/vercel/worker.mjs'
import {createApp} from '../vercel/app.mjs'
import {hashCode,newCode} from '../vercel/session.mjs'
import {pushKeys,jobs,tickToken,allowedTick,localTime,messageFor,forecast} from '../vercel/push.mjs'
import {weather} from '../vercel/weather.mjs'
import {memoryBucket} from './memory-bucket.mjs'
const O='https://kolone.test',secret='s'.repeat(40),bucket=memoryBucket(),pushed=[]
let answer=()=>({}),clock=null
// The clock never runs backwards here, or a sign out would look like the future.
const systemNow=Date.now,realNow=()=>systemNow()+30*86400000;Date.now=()=>clock??realNow()
const codes={ann:newCode(),bob:newCode(),cat:newCode()}
const accounts=Object.entries(codes).map(([n,c])=>n+':'+hashCode(n,c)).join(',')
const push={send:async(sub,payload)=>{answer(sub);pushed.push({to:sub.endpoint,...JSON.parse(payload)})},get:async()=>Response.json({daily:{temperature_2m_max:[48],precipitation_probability_max:[10]}})}
const app=createApp({worker,internal,bucket,secret,accounts,push})
const visit=(path,o={})=>app(new Request(O+path,{redirect:'manual',...o}))
const signIn=async code=>(await visit('/login',{method:'POST',headers:{origin:O,'x-real-ip':String(Math.random())},body:new URLSearchParams({code})})).headers.get('set-cookie').split(';')[0]
const user=async code=>{
 const cookie=await signIn(code),session=JSON.parse((await (await visit('/client-session.js',{headers:{cookie}})).text()).split('=').slice(1).join('='))
 const call=(path,body,extra={})=>visit(path,{method:body?'POST':'GET',headers:{cookie,origin:O,'x-kolone':'1','x-kolone-account':session.id,...extra},body:body&&JSON.stringify(body)})
 return {cookie,session,call,json:async(path,body)=>{const r=await call(path,body);assert.equal(r.status,200,path+' '+r.status);return r.json()}}
}
const ann=await user(codes.ann),bob=await user(codes.bob),cat=await user(codes.cat)
const device=(n,host='fcm.googleapis.com')=>{const e=createECDH('prime256v1');e.generateKeys();return {e,sub:{endpoint:'https://'+host+'/send/'+n,keys:{p256dh:e.getPublicKey('base64url'),auth:randomBytes(16).toString('base64url')}}}}
const plan={picks:{Any:[['472','Silver Mountain Water']],Warm:[['430','Le Male']],Cool:[['75805','Khamrah']],Rain:[]},worn:{day:'2026-12-25',id:'430',name:'Le Male'}}
const settings={tz:'America/Los_Angeles',unit:'F',morning:8,evening:20,drop:true,place:[47.67891,-122.21234]}
const phone=device('ann-phone'),save=(s=phone.sub,x={})=>({action:'save',settings:{...settings,...x},plan,subscription:s})

// ---- Push keys and message encryption ----
{
 const keys=pushKeys(secret);assert.deepEqual(keys,pushKeys(secret));assert.notEqual(keys.publicKey,pushKeys('t'.repeat(40)).publicKey)
 assert.equal(ann.session.pushKey,keys.publicKey);assert.equal(Buffer.from(keys.publicKey,'base64url').length,65)
 // Encrypt with the real library, then decrypt the way a phone does (RFC 8291).
 const {body,headers,endpoint}=await generateRequestDetails(phone.sub,'{"title":"Hi"}',{vapidDetails:{subject:'https://www.kolone.app',...keys},TTL:60})
 assert.equal(endpoint,phone.sub.endpoint);assert.match(headers.Authorization,/^vapid t=/)
 const data=Buffer.from(body),salt=data.subarray(0,16),from=data.subarray(21,21+data[20]),box=data.subarray(21+data[20])
 const mac=(key,...parts)=>{const h=createHmac('sha256',key);parts.forEach(p=>h.update(p));return h.digest()}
 const ikm=mac(mac(Buffer.from(phone.sub.keys.auth,'base64url'),phone.e.computeSecret(from)),'WebPush: info\0',phone.e.getPublicKey(),from,Buffer.from([1]))
 const part=(info,n)=>Buffer.from(hkdfSync('sha256',ikm,salt,info,n)),open=createDecipheriv('aes-128-gcm',part('Content-Encoding: aes128gcm\0',16),part('Content-Encoding: nonce\0',12))
 open.setAuthTag(box.subarray(-16));assert.match(Buffer.concat([open.update(box.subarray(0,-16)),open.final()]).toString(),/^\{"title":"Hi"\}/)
 console.log('Push keys, signing and encryption passed')
}
// ---- Reminder settings ----
{
 assert.deepEqual(await ann.json('/api/reminders'),{on:false})
 assert.equal((await visit('/api/reminders')).status,401)
 assert.equal((await ann.call('/api/reminders',save(),{origin:'https://evil.test'})).status,403)
 assert.equal((await ann.call('/api/reminders',save(),{'x-kolone-account':bob.session.id})).status,403,'a stale tab cannot write to another account')
 // The server must never post to an address of someone's choosing.
 for(const endpoint of ['http://fcm.googleapis.com/x','https://localhost/x','https://169.254.169.254/latest','https://evil.test/x','https://fcm.googleapis.com.evil.test/x','https://fcm.googleapis.com@evil.test/x','https://u:p@fcm.googleapis.com/x','https://fcm.googleapis.com:8443/x','file:///etc/passwd','nonsense'])
  assert.equal((await ann.call('/api/reminders',save({...phone.sub,endpoint}))).status,400,endpoint)
 for(const keys of [{},{p256dh:'x',auth:'y'},{...phone.sub.keys,auth:'<script>aaaaaaaaaaaaaa'}])assert.equal((await ann.call('/api/reminders',save({...phone.sub,keys}))).status,400)
 for(const tz of ['Nowhere/City','',null])assert.equal((await ann.call('/api/reminders',save(phone.sub,{tz}))).status,400)
 const on=await ann.json('/api/reminders',save());assert.deepEqual(on.settings.place,[47.7,-122.2],'only a rough area is kept')
 const raw=bucket.data.get('habits/reminders').raw;assert(!raw.includes('47.678')&&raw.includes('Khamrah'))
 const seen=await ann.json('/api/reminders');assert(seen.on&&seen.devices===1&&!JSON.stringify(seen).includes('fcm.'),'subscriptions are never sent back')
 // An unchanged plan costs no write.
 const etag=bucket.data.get('habits/reminders').etag
 assert.deepEqual(await ann.json('/api/reminders',{action:'refresh',endpoint:phone.sub.endpoint,plan}),{on:true})
 assert.equal(bucket.data.get('habits/reminders').etag,etag)
 assert.deepEqual(await bob.json('/api/reminders',{action:'refresh',endpoint:phone.sub.endpoint,plan}),{on:false},'one account cannot touch another device')
 for(let i=0;i<7;i++)await ann.json('/api/reminders',save(device('extra'+i).sub))
 assert.equal((await ann.json('/api/reminders')).devices,5);await ann.json('/api/reminders',save())
 // The same phone moving to another account leaves the first one.
 await bob.json('/api/reminders',save())
 assert(!JSON.stringify((await internal.reminderStore(bucket).people()).ann).includes('ann-phone'))
 await bob.json('/api/reminders',{action:'off',endpoint:phone.sub.endpoint});assert.deepEqual(await bob.json('/api/reminders'),{on:false})
 console.log('Reminder settings, address checks and account separation passed')
}
// ---- Time and wording ----
{
 for(const tz of ['America/Los_Angeles','Asia/Kolkata','Australia/Eucla','Pacific/Kiritimati','America/St_Johns','Europe/London'])for(const start of ['2026-03-07','2026-12-23']){
  const hours=Array.from({length:24},(_,h)=>localTime(Date.parse(start+'T00:00:00Z')+h*3600000,tz).hour)
  assert.equal(new Set(hours).size,24,tz+' gets each hour once')
 }
 const p={...settings,...plan,subs:[]},at=(day,hour,weekday='Wed')=>({day,hour,weekday}),cool={kind:'Cool',high:48}
 assert.match(messageFor(p,at('2026-12-23',8),cool).title,/Khamrah/);assert.match(messageFor(p,at('2026-12-23',8),cool).body,/48°/)
 assert.match(messageFor({...p,unit:'C'},at('2026-12-23',8),cool).body,/9°/);assert.match(messageFor(p,at('2026-12-23',8),null).title,/Silver Mountain/)
 assert.match(messageFor(p,at('2026-12-25',8,'Fri'),cool).body,/Friday picks/);assert.equal(messageFor(p,at('2026-12-23',9),cool),null)
 assert.match(messageFor(p,at('2026-12-25',20,'Fri'),null).title,/How was Le Male/);assert.equal(messageFor(p,at('2026-12-26',20,'Sat'),null),null,'no question without a wear')
 assert.equal(messageFor({...p,morning:null},at('2026-12-25',9,'Fri'),null).url,'/?drop=1')
 assert.equal(messageFor({...p,morning:null,evening:null,drop:false},at('2026-12-25',9,'Fri'),null),null)
 assert.equal(await forecast([1,2],async()=>{throw Error('down')}),null)
 console.log('Time zones, clock changes and reminder wording passed')
}
// ---- Weather for What to Wear ----
{
 const ask=(place,extra)=>ann.call('/api/weather',{place},extra)
 assert.deepEqual(await (await ask([47.67891,-122.21234])).json(),{high:48,kind:'Cool'})
 assert.equal((await visit('/api/weather',{method:'POST',body:'{}'})).status,401)
 assert.equal((await ask([47,-122],{origin:'https://evil.test'})).status,403);assert.equal((await ann.call('/api/weather')).status,403)
 for(const bad of [null,[],['47&x=1',2],[91,0],[0,181],[1,2,3],[null,1]])assert.equal((await ask(bad)).status,400,JSON.stringify(bad))
 let calls=[],clock=0
 const sky=weather({limit:4,now:()=>clock,get:async u=>{calls.push(u);return Response.json({daily:{temperature_2m_max:[90],precipitation_probability_max:[80]}})}}),go=place=>sky('ann',JSON.stringify({place}))
 assert.deepEqual(await (await go([47.6789,-122.2123])).json(),{high:90,kind:'Rain'});await go([47.71,-122.19])
 assert.equal(calls.length,1,'one rough area, one lookup');assert.match(calls[0],/latitude=47.7&longitude=-122.2&/)
 assert.match(calls[0],/hourly=weather_code,wind_speed_10m,temperature_2m/)
 // The sky hour by hour, and when the sun is up. Anything odd is left out, never guessed.
 const hours=Array.from({length:24},(_,h)=>h),full=daily=>async()=>Response.json({daily:{temperature_2m_max:[50],precipitation_probability_max:[10],...daily},hourly:{weather_code:hours,wind_speed_10m:hours.map(h=>h+.4)}})
 assert.deepEqual(await forecast([1,2],full({sunrise:['2026-12-28T07:55'],sunset:['2026-12-28T16:24']})),{high:50,kind:'Cool',sky:hours,wind:hours,sun:[475,984]})
 assert.equal((await forecast([1,2],full({sunrise:[null],sunset:[null]}))).sun,undefined)
 assert.deepEqual((await forecast([1,2],async()=>Response.json({daily:{temperature_2m_max:[50],precipitation_probability_max:[10]},hourly:{temperature_2m:hours.map(h=>h+.2)}}))).temps,hours)
 // Tomorrow comes too, cut out by its date, so the first opening of a day needs no wait.
 const two=await forecast([1,2],async()=>Response.json({daily:{time:['2026-12-28','2026-12-29'],temperature_2m_max:[50,75],precipitation_probability_max:[10,90],sunrise:['2026-12-28T07:55','2026-12-29T07:55'],sunset:['2026-12-28T16:24','2026-12-29T16:25']},hourly:{time:[...hours.map(h=>'2026-12-28T'+h),...hours.map(h=>'2026-12-29T'+h)],weather_code:[...hours,...hours.map(()=>61)],wind_speed_10m:[...hours,...hours]}}))
 assert.deepEqual(two,{date:'2026-12-28',high:50,kind:'Cool',sky:hours,wind:hours,sun:[475,984],next:{date:'2026-12-29',high:75,kind:'Rain',sky:hours.map(()=>61),wind:hours,sun:[475,985]}})
 clock=3700000;await go([47.7,-122.2]);assert.equal(calls.length,2)
 for(let i=0;i<3;i++)await go([1,2]);assert.equal((await go([1,2])).status,429)
 assert.equal((await weather({get:async()=>{throw Error()}})('x','{"place":[1,2]}')).status,503)
 console.log('Weather lookups, rounding and limits passed')
}
// ---- The hourly job ----
{
 assert.equal(jobs(secret).length,24);assert(jobs(secret).every((j,h)=>j.schedule==='0 '+h+' * * *'))
 clock=Date.parse('2027-02-05T16:41:00Z') // 8:41 AM Friday in Seattle
 const tick=(h=16,k=tickToken(secret),o={})=>visit('/api/tick?h='+h+'&k='+k,o)
 for(const [h,k,o] of [[16,'wrong'],[16,''],[3],[99],['16x'],[16,tickToken(secret),{method:'POST'}]])assert.equal((await tick(h,k,o)).status,404)
 assert.equal(allowedTick(new URL(O+'/api/tick?h=23&k='+tickToken(secret)),secret,Date.parse('2026-12-26T00:03:00Z')),Date.parse('2026-12-25T23:00:00Z'),'a job that slips past midnight keeps its hour')
 const r=await (await tick()).json();assert.deepEqual(r,{sent:4,failed:0,removed:0});assert(pushed.every(x=>/Khamrah/.test(x.title)&&x.url==='/?wear=75805'))
 // A dead phone is removed. A busy push service is not.
 pushed.length=0;let n=0;answer=()=>{n++;if(n===1)throw Object.assign(Error(),{statusCode:410});if(n===2)throw Object.assign(Error(),{statusCode:503})}
 assert.deepEqual(await (await tick()).json(),{sent:2,failed:1,removed:1});answer=()=>({})
 assert.equal((await ann.json('/api/reminders')).devices,3)
 // One unreadable record does not stop the rest.
 const all=JSON.parse(bucket.data.get('habits/reminders').raw);all.people.bob={tz:'Broken/Zone',subs:[]};all.people.stranger={...all.people.ann};await bucket.put('habits/reminders',JSON.stringify(all))
 assert.equal((await (await tick()).json()).sent,3,'unknown accounts get nothing')
 // Signing out stops reminders on that phone.
 await visit('/logout',{method:'POST',headers:{cookie:ann.cookie,origin:O},body:'scope=all'})
 assert(!(await internal.reminderStore(bucket).people()).ann)
 console.log('Hourly job, its token, cleanup and sign out passed')
}
// ---- Friends ----
{
 const base=clock+3600000;clock=base
 const a=await user(codes.ann),card=(name,extra={})=>({name,wear:{day:'2026-12-23',id:'430',name:'Le Male',brand:'JPG'},taste:[['nvanilla',.8],['noud',-.5]],...extra})
 assert.deepEqual(await a.json('/api/friends'),{joined:false,friends:[]})
 assert.equal((await a.call('/api/friends',{action:'link',card:card(' ')})).status,400)
 const {code}=await a.json('/api/friends',{action:'link',card:card('Ann <img>',{secret:'x',note1:'private',wear:{day:'bad'}})})
 assert(!JSON.stringify([...bucket.data]).includes(code),'codes are never stored')
 assert(!/private|secret/.test(bucket.data.get('friends/people/ann').raw),'unknown fields are dropped')
 assert.equal((await a.call('/api/friends',{action:'accept',code,card:card('Ann')})).status,409,'no adding yourself')
 assert.equal((await bob.call('/api/friends',{action:'peek',code:'AAAA-AAAA-AAAA-AAAA'})).status,404)
 assert.deepEqual(await bob.json('/api/friends',{action:'peek',code:code.toLowerCase()}),{name:'Ann <img>'})
 assert.equal((await a.json('/api/friends')).friends.length,0,'looking at a link shares nothing')
 // Two people race for one link. Exactly one gets it.
 const race=await Promise.all([bob,cat].map(u=>u.call('/api/friends',{action:'accept',code,card:card('B')})))
 assert.deepEqual(race.map(r=>r.status).sort(),[200,404])
 const winner=race[0].status===200?bob:cat,loser=winner===bob?cat:bob
 const seen=await a.json('/api/friends');assert.equal(seen.friends.length,1);assert.equal(seen.friends[0].wear.name,'Le Male')
 assert(!/"(who|ann|bob|cat)"/.test(JSON.stringify([seen,await winner.json('/api/friends')])),'account names stay on the server')
 assert.equal((await loser.json('/api/friends')).friends.length,0)
 assert.equal((await loser.call('/api/friends',{action:'accept',code,card:card('L')})).status,404,'a link works once')
 // Being on one list is not enough to see a card.
 const mine=JSON.parse(bucket.data.get('friends/people/ann').raw);await bucket.put('friends/people/ann',JSON.stringify({...mine,list:[]}))
 assert.equal((await winner.json('/api/friends')).friends.length,0);await bucket.put('friends/people/ann',JSON.stringify(mine))
 await winner.json('/api/friends',{action:'share',card:card('New name')});assert.equal((await a.json('/api/friends')).friends[0].name,'New name')
 await a.json('/api/friends',{action:'remove',id:'0000'});assert.equal((await a.json('/api/friends')).friends.length,1)
 await a.json('/api/friends',{action:'remove',id:seen.friends[0].id});for(const u of [a,winner])assert.equal((await u.json('/api/friends')).friends.length,0)
 // Links expire, a newer link replaces the old one, and leaving cancels both.
 const old=(await a.json('/api/friends',{action:'link',card:card('Ann')})).code,next=(await a.json('/api/friends',{action:'link',card:card('Ann')})).code
 assert.equal((await loser.call('/api/friends',{action:'peek',code:old})).status,404)
 clock=base+8*86400000;const later=await user(loser===bob?codes.bob:codes.cat);assert.equal((await later.call('/api/friends',{action:'peek',code:next})).status,404)
 const last=(await a.json('/api/friends',{action:'link',card:card('Ann')})).code;await loser.json('/api/friends',{action:'accept',code:last,card:card('L')})
 // Someone whose own list is full can't take a link, and it still works afterwards.
 const spare=(await a.json('/api/friends',{action:'link',card:card('Ann')})).code,third=await user(winner===bob?codes.bob:codes.cat),name=winner===bob?'bob':'cat'
 const record=JSON.parse(bucket.data.get('friends/people/'+name)?.raw||'null')||{id:'x',card:card('W'),list:[],link:null};await bucket.put('friends/people/'+name,JSON.stringify({...record,list:Array.from({length:50},(_,i)=>({who:'p'+i,id:'i'+i}))}))
 assert.equal((await third.call('/api/friends',{action:'accept',code:spare,card:card('W')})).status,409)
 await bucket.put('friends/people/'+name,JSON.stringify(record));assert.equal((await third.call('/api/friends',{action:'accept',code:spare,card:card('W')})).status,200,'the link was not used up')
 await third.json('/api/friends',{action:'leave'})
 // Deleting an account's data leaves nothing for friends to see.
 await visit('/account',{method:'POST',headers:{cookie:a.cookie,origin:O},body:'action=delete&confirm=DELETE&account='+a.session.id})
 assert(!bucket.data.has('friends/people/ann'));assert.equal((await loser.json('/api/friends')).friends.length,0)
 // An open browser tab on another site can do nothing.
 assert.equal((await loser.call('/api/friends',{action:'leave'},{origin:'https://evil.test'})).status,403)
 let slow=0;for(let i=0;i<30;i++)slow+=(await loser.call('/api/friends',{action:'peek',code:newCode().slice(0,19)})).status===429
 assert(slow>5,'guessing is slowed');console.log('Friend links, sharing, removal and guessing limits passed')
}
