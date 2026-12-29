// The calendar, with a pretend Google and pretend calendar files. Run after the build.
import assert from 'node:assert/strict'
import worker,{internal} from '../dist/vercel/worker.mjs'
import {createApp} from '../vercel/app.mjs'
import {calendar,feedUrl,readFeed,readPlanName,toReal,planWord} from '../vercel/calendar.mjs'
import {hashCode,newCode} from '../vercel/session.mjs'
import {memoryBucket} from './memory-bucket.mjs'
const LA='America/Los_Angeles',now=Date.parse('2026-12-26T20:00:00Z') // Saturday noon in Los Angeles
const ev=(...l)=>'BEGIN:VEVENT\r\n'+l.join('\r\n')+'\r\nEND:VEVENT',cal=(...e)=>'BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'+e.join('\r\n')+'\r\nEND:VCALENDAR'
const la=(k,t)=>k+';TZID=America/Los_Angeles:'+t,read=(...e)=>readFeed(cal(...e),LA,now).events.map(p=>(p.what||p.kind)+' '+p.at)
let n=0;const at=(title,start,...more)=>ev('UID:u'+n++,la('DTSTART',start),'DURATION:PT1H','SUMMARY:'+title,...more)
// ---- Names become kinds, and private things disappear ----
{
 for(const [title,want] of [['Dinner with Mia at Canlis','Evening dinner'],['date night','Evening date'],['Date with Mia','Evening date'],['Team sync','Work meeting'],['AP Bio final exam','Work school'],['Lunch w/ Sam','Casual lunch'],['Jake’s wedding','Formal wedding'],['Winter Formal','Formal formal event'],['Shift 4-9','Work work'],['Soccer practice','Casual workout'],['Interview at Boeing','Formal '],['Grandpa’s funeral','Formal '],['Date @ Canlis','Evening date'],['Date 💙','Evening date'],['Recovery run','Casual workout'],['Squadron meeting','Work meeting'],['Baby shower','Casual time with friends']]){const p=readPlanName(title);assert.equal(p&&p.kind+' '+p.what,want,title);assert(!p.what||planWord.test(p.what),p.what)}
 for(const title of ['Therapy','Lab results','Physical','Chemo','Dr. Osei','Dentist','Court date','Divorce lawyer dinner','AA meeting','Blood test','Essay due date','Trash day','Release date','','Sat plans','Canceled: Dinner'])assert.equal(readPlanName(title),null,title)
 for(const title of ['Day off work','No school','Office closed','Grief group meeting','Mortgage meeting','Urologist meeting','Run errands'])assert.equal(readPlanName(title),null,title)
 for(const [title,want] of [['Quinceañera','Formal'],['New Year’s Eve','party'],['Dance practice','workout'],['Work anniversary','work'],['Prom dress shopping','time with friends']])assert.equal(readPlanName(title).what||readPlanName(title).kind,want,title)
 console.log('Calendar names, private events and plan words passed')
}
// ---- Files: repeats, moved and canceled events, clock changes, other zones ----
{
 assert.deepEqual(read(at('Dinner','20261226T190000'),at('Dinner','20261227T190000'),at('Dinner','20261225T190000')),['dinner 1140'])
 assert.deepEqual(read(ev('UID:z','DTSTART:20261227T030000Z','DTEND:20261227T050000Z','SUMMARY:Dinner\\, late')),['dinner 1140'],'UTC evening is still today')
 assert.deepEqual(read(ev('UID:n','DTSTART;TZID=America/New_York:20261226T200000','DTEND;TZID=America/New_York:20261226T210000','SUMMARY:Party')),['party 1020'])
 // Weekly since before a clock change stays at the same time on the wall.
 assert.deepEqual(read(at('Work','20260606T090000','RRULE:FREQ=WEEKLY;BYDAY=SA')),['work 540'])
 assert.deepEqual(read(at('Work','20261221T090000','RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR')),[],'not on a Saturday')
 assert.deepEqual(read(at('Work','20261219T090000','RRULE:FREQ=WEEKLY;COUNT=1')),[]);assert.deepEqual(read(at('Work','20260103T090000','RRULE:FREQ=WEEKLY;UNTIL=20261220T000000Z')),[])
 assert.deepEqual(read(at('Brunch','20260124T110000','RRULE:FREQ=MONTHLY;BYDAY=4SA')),['brunch 660']);assert.deepEqual(read(at('Work','20261219T090000','RRULE:FREQ=WEEKLY',la('EXDATE','20261226T090000'))),[])
 const weekly=ev('UID:w',la('DTSTART','20261219T090000'),'DURATION:PT1H','RRULE:FREQ=WEEKLY','SUMMARY:Work')
 assert.deepEqual(read(weekly,ev('UID:w',la('RECURRENCE-ID','20261226T090000'),la('DTSTART','20261226T140000'),'DURATION:PT1H','SUMMARY:Work')),['work 840'],'moved, not doubled')
 assert.deepEqual(read(weekly,ev('UID:w',la('RECURRENCE-ID','20261226T090000'),la('DTSTART','20261228T090000'),'DURATION:PT1H','SUMMARY:Work')),[],'moved to another day')
 assert.deepEqual(read(at('Dinner','20261226T190000','STATUS:CANCELLED')),[])
 // All day events only count when they're dressy. Long ones are never a plan.
 assert.deepEqual(read(ev('UID:a','DTSTART;VALUE=DATE:20261226','DTEND;VALUE=DATE:20261227','SUMMARY:Prom'),ev('UID:b','DTSTART;VALUE=DATE:20261226','SUMMARY:Mom birthday')),['prom null'])
 assert.deepEqual(read(ev('UID:l',la('DTSTART','20261226T080000'),la('DTEND','20261229T080000'),'SUMMARY:Trip')),[])
 // Outlook's own zone names are explained inside the file.
 const zone='BEGIN:VTIMEZONE\r\nTZID:Pacific Standard Time\r\nBEGIN:STANDARD\r\nDTSTART:16010101T020000\r\nTZOFFSETFROM:-0700\r\nTZOFFSETTO:-0800\r\nRRULE:FREQ=YEARLY;BYDAY=1SU;BYMONTH=11\r\nEND:STANDARD\r\nBEGIN:DAYLIGHT\r\nDTSTART:16010101T020000\r\nTZOFFSETFROM:-0800\r\nTZOFFSETTO:-0700\r\nRRULE:FREQ=YEARLY;BYDAY=2SU;BYMONTH=3\r\nEND:DAYLIGHT\r\nEND:VTIMEZONE'
 assert.deepEqual(read(zone,ev('UID:o','DTSTART;TZID=Pacific Standard Time:20261226T180000','DURATION:PT1H','SUMMARY:Dinner')),['dinner 1080'])
 // A long title is folded over two lines, and one broken event doesn't hide the rest.
 assert.deepEqual(read('BEGIN:VEVENT\r\nUID:f\r\nDTSTART:20261227T030000Z\r\nDURATION:PT1H\r\nSUMMARY:Din\r\n ner\r\nEND:VEVENT',ev('UID:x','DTSTART:20261226Tnonsense','SUMMARY:Party')),['dinner 1140'])
 // One line the reader can't take never hides the other events.
 for(const bad of [['RRULE:FREQ=NEVER'],['DESCRIPTION:one','two']])assert.deepEqual(read(at('Gym','20261226T070000',...bad),at('Dinner','20261226T190000')),['dinner 1140'],bad[0])
 // A wedding that started days ago and ends tomorrow is still on. A repeat moved to another day isn't.
 assert.deepEqual(read(ev('UID:m','DTSTART;VALUE=DATE:20261223','DTEND;VALUE=DATE:20261228','SUMMARY:Wedding')),['wedding null'])
 assert.deepEqual(read(ev('UID:y','DTSTART;VALUE=DATE:20251226','RRULE:FREQ=YEARLY','SUMMARY:Gala'),ev('UID:y','RECURRENCE-ID;VALUE=DATE:20261226','DTSTART;VALUE=DATE:20261228','SUMMARY:Gala')),[])
 for(const bad of ['','<html>','BEGIN:VEVENT'])assert.equal(readFeed(bad,LA,now),null)
 assert.equal(new Date(toReal(2026,3,8,12,0,LA)).toISOString(),'2026-03-08T19:00:00.000Z');assert.equal(new Date(toReal(2026,11,1,0,30,LA)).toISOString(),'2026-11-01T07:30:00.000Z')
 console.log('Calendar files, repeats, moved events and time zones passed')
}
// ---- Links: only calendar companies ----
const good='https://calendar.google.com/calendar/ical/me%40gmail.com/private-0123456789abcdef/basic.ics'
{
 assert.equal(feedUrl('webcal'+good.slice(5)+' ').url,good);assert(feedUrl('webcal://p52-caldav.icloud.com/published/2/abc').url)
 for(const bad of ['','hello','http://calendar.google.com/calendar/ical/a/private-1/basic.ics','https://calendar.google.com/calendar/u/0/r','https://evil.test/a.ics','https://calendar.google.com.evil.test/x','https://calendar.google.com@evil.test/x','https://169.254.169.254/latest','https://localhost/x','https://calendar.google.com:8443/calendar/ical/a/private-1/basic.ics','file:///etc/passwd'])assert(feedUrl(bad).error,bad)
}
// ---- The whole route ----
{
 const O='https://kolone.test',secret='s'.repeat(40),codes={ann:newCode(),bob:newCode()},accounts=Object.entries(codes).map(([n,c])=>n+':'+hashCode(n,c)).join(',')
 const calls=[];let mode='ok',scope='https://www.googleapis.com/auth/calendar.events.owned.readonly'
 const stamp=new Date(Date.now()+60000),iso=ms=>new Date(ms).toISOString()
 const get=async(url,o={})=>{
  calls.push({url:String(url),o});const u=String(url),form=o.body?Object.fromEntries(o.body):{}
  if(u.startsWith('https://calendar.google.com/'))return mode==='gone'?new Response('',{status:404}):mode==='html'?new Response('<html>'):new Response(cal(ev('UID:d','DTSTART:'+iso(stamp).replace(/[-:]|\.\d+/g,''),'DURATION:PT1H','SUMMARY:Dinner with Mia at Canlis')))
  if(u.endsWith('/token'))return form.grant_type==='authorization_code'?Response.json(form.code==='good'?{access_token:'at',refresh_token:'rt-secret',scope,expires_in:3600}:{error:'invalid_grant'},{status:form.code==='good'?200:400}):mode==='gone'?Response.json({error:'invalid_grant'},{status:400}):Response.json({access_token:'at2',expires_in:3600})
  if(u.endsWith('/revoke'))return Response.json({})
  if(u.includes('/calendars/primary/events'))return Response.json({items:[{summary:'Concert with Mia',status:'confirmed',start:{dateTime:iso(+stamp)},end:{dateTime:iso(+stamp+3600000)}},{summary:'Party',start:{dateTime:iso(+stamp)},end:{dateTime:iso(+stamp+3600000)},attendees:[{self:true,responseStatus:'declined'}]},{summary:'Therapy',start:{dateTime:iso(+stamp)},end:{dateTime:iso(+stamp+3600000)}}]})
  throw Error('unexpected '+u)
 }
 const make=google=>createApp({worker,internal,bucket:memoryBucket(),secret,accounts,plans:{get,...(google?{google:{id:'gid',secret:'gsecret'}}:{})}}),app=make(true),plainApp=make(false)
 const jar=who=>{const kept=new Map();const visit=async(path,o={},on=app)=>{const r=await on(new Request(O+path,{redirect:'manual',...o,headers:{origin:O,cookie:[...kept].map(([k,v])=>k+'='+v).join('; '),'x-real-ip':String(Math.random()),...o.headers}}));for(const c of r.headers.getSetCookie()){const [k,...v]=c.split(';')[0].split('=');/Max-Age=0/.test(c)?kept.delete(k):kept.set(k,v.join('='))}return r};return {kept,visit,ask:(body,on,headers)=>visit('/api/calendar',{method:'POST',body:JSON.stringify({tz:'UTC',...body}),headers},on),in:()=>visit('/login',{method:'POST',body:new URLSearchParams({code:codes[who]})})}}
 const log=console.log,lines=[];console.log=(...x)=>lines.push(x.join(' '))
 const ann=jar('ann'),bob=jar('bob'),out=jar('ann');await ann.in();await bob.in()
 assert.equal((await out.ask({do:'today'})).status,401);assert.equal((await bob.ask({do:'today'})).status,404,'owner only');for(const path of ['google','back?code=good&state=x']){assert.equal((await bob.visit('/api/calendar/'+path)).headers.get('location'),'/');assert.equal((await out.visit('/api/calendar/'+path)).headers.get('location'),'/login','an ended session never strands the app')}
 assert.equal((await ann.ask({do:'today'},app,{origin:'https://evil.test'})).status,403);assert.equal((await ann.visit('/api/calendar')).status,403)
 for(const bad of [{do:'x'},{do:'today',tz:'Nowhere/City'},{do:'link',url:'https://evil.test/a.ics'}])assert.equal((await ann.ask(bad)).status,400)
 assert.deepEqual(await (await ann.ask({do:'today'})).json(),{on:''});assert(!calls.length,'nothing is fetched for a bad link')
 // The link is kept locked, never sent back, and the name of the event stops at the server.
 const r=await ann.ask({do:'link',url:good}),raw=await r.text(),set=r.headers.getSetCookie()[0];assert(JSON.parse(raw).events.length===1&&/"what":"dinner"/.test(raw));assert(!/Mia|Canlis|private-/.test(raw+set));assert.match(set,/HttpOnly; Secure; SameSite=Strict/);assert.match(set,/Path=\/api\/calendar;/)
 assert.equal((await (await ann.ask({do:'today'})).json()).on,'link')
 // Someone else's cookie is useless, and so is one that was changed.
 const key='__Secure-kolone-cal',mine=ann.kept.get(key),desk=calendar({secret,get}),as=(who,value)=>desk.answer(who,new Request(O,{headers:{cookie:key+'='+value}}),'{"do":"today","tz":"UTC"}').then(x=>x.json())
 assert.equal((await as('ann',mine)).on,'link');assert.equal((await as('bob',mine)).on,'');assert.equal((await as('ann',mine.slice(0,-3)+'AAA')).on,'');assert.equal((await as('ann','x')).on,'')
 mode='gone';assert.equal((await (await ann.ask({do:'link',url:good.replace('0123','9999')})).json()).error,'gone');mode='html';assert.equal((await (await ann.ask({do:'link',url:good.replace('0123','8888')})).json()).error,'file');mode='ok'
 assert.equal((await (await ann.ask({do:'today'})).json()).on,'link','a bad new link keeps the old one')
 assert.equal((await (await ann.ask({do:'off'})).json()).on,'');assert(!ann.kept.has(key))
 // Google. Off without keys, and only the way back that started here is accepted.
 const session=async on=>JSON.parse((await (await ann.visit('/client-session.js',{},on)).text()).split('=').slice(1).join('=')).calendar
 assert.equal(await session(app),'google');assert.equal(await session(plainApp),'link');assert.equal((await ann.visit('/api/calendar/google',{},plainApp)).headers.get('location'),'/')
 const begin=await ann.visit('/api/calendar/google'),to=new URL(begin.headers.get('location')),state=to.searchParams.get('state')
 assert.equal(to.origin,'https://accounts.google.com');assert.equal(to.searchParams.get('redirect_uri'),O+'/api/calendar/back');assert(!to.href.includes('gsecret'))
 const stepCookies=new Map(ann.kept),back=q=>ann.visit('/api/calendar/back?'+new URLSearchParams(q)).then(x=>x.headers.get('location'))
 assert.equal(await back({code:'good',state:'forged'}),'/?calendar=again');assert.equal(await back({code:'good',state}),'/?calendar=again','a step works once');assert(!ann.kept.has(key))
 const step=async()=>new URL((await ann.visit('/api/calendar/google')).headers.get('location')).searchParams.get('state')
 assert.equal(await back({error:'access_denied',state:await step()}),'/?calendar=no');assert.equal(await back({code:'bad',state:await step()}),'/?calendar=again')
 scope='openid';assert.equal(await back({code:'good',state:await step()}),'/?calendar=no','the calendar box was unticked');assert(!ann.kept.has(key));scope='https://www.googleapis.com/auth/calendar.events.owned.readonly'
 assert.equal(await back({code:'good',state:await step()}),'/?calendar=on');assert(!ann.kept.get(key).includes('rt-secret'))
 const g=await (await ann.ask({do:'today'})).json();assert.equal(g.on,'google');assert.deepEqual(g.events.map(e=>e.what),['concert'],'declined and private events are left out')
 assert.equal((await ann.ask({do:'off'})).status,200);assert(calls.some(c=>c.url.endsWith('/revoke')&&Object.fromEntries(c.o.body).token==='rt-secret'))
 // Access taken away in Google's own settings turns it off here.
 await back({code:'good',state:await step()});mode='gone';const later=calendar({secret,get,google:{id:'gid',secret:'gsecret'}}),lost=await later.answer('ann',new Request(O,{headers:{cookie:key+'='+ann.kept.get(key)}}),'{"do":"today","tz":"UTC"}');assert.deepEqual(await lost.json(),{on:'',error:'gone'});assert.match(lost.headers.get('set-cookie'),/Max-Age=0/);mode='ok'
 // Signing out clears it, so a shared phone doesn't keep it.
 await ann.visit('/logout',{method:'POST',body:new URLSearchParams({})});assert(!ann.kept.has(key))
 // Opening the page looks again, but not over and over.
 {let t=0;const seen=calls.length,quick=calendar({secret,get,now:()=>Date.now()+t}),link=await quick.answer('ann',new Request(O),JSON.stringify({do:'link',tz:'UTC',url:good})),held={cookie:link.headers.get('set-cookie').split(';')[0]},look=fresh=>quick.answer('ann',new Request(O,{headers:held}),JSON.stringify({do:'today',tz:'UTC',fresh}));await look();await look(true);assert.equal(calls.length-seen,1);t=30000;await look();assert.equal(calls.length-seen,1);await look(true);assert.equal(calls.length-seen,2)}
 assert.equal(feedUrl(good.replace(/private-\w+/,'public')).error,'public')
 const few=calendar({secret,get,limit:2}),hit=()=>few.answer('ann',new Request(O),'{"do":"today","tz":"UTC"}');await hit();await hit();assert.equal((await hit()).status,429)
 console.log=log;assert(!lines.some(l=>/Mia|Canlis|Dinner|Concert|private-|secret/i.test(l)),'nothing private is logged');assert(calls.every(c=>c.o.redirect==='error'),'never follows a redirect')
 console.log('Calendar links, Google sign-in, locked cookies and sign out passed')
}
