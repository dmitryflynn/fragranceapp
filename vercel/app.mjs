import {createHash} from 'node:crypto'
import {readAccounts,match,plausible,issue,verify,claimed,clear,LIFE} from './session.mjs'
import {revocations} from './revocation.mjs'
import {invites,guest} from './invites.mjs'
import {appPolicy,permissions} from './policy.mjs'
import {wordmark,installHead,installStyle,installBody,installScript} from './install.mjs'
import {pushKeys,allowedTick,sendDue} from './push.mjs'
import {advisor,bodyLimit} from './ai.mjs'
import {weather} from './weather.mjs'
import {calendar,forgetCalendar} from './calendar.mjs'
// Phones open the app. Anything bigger opens the page about it, which lives in site/.
// A phone asking for its desktop version counts as bigger, and so does an iPad, because
// both say they are a Mac. The page has a way in, so nobody is ever stuck. See SITE.md.
const onPhone=req=>req.headers.get('sec-ch-ua-mobile')==='?1'||/iPhone|iPod|Windows Phone|IEMobile|BlackBerry|Opera Mini|Android(?=.*Mobile)/i.test(req.headers.get('user-agent')||'')
const open=new Set(['/app.webmanifest','/icon.png','/icon.svg','/sea-day.webp','/sea-dusk.webp','/dm.woff2'])
const security={'X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'strict-origin-when-cross-origin','Cross-Origin-Opener-Policy':'same-origin','Permissions-Policy':permissions}
const plain=(status,extra={})=>new Response(null,{status,headers:{'Cache-Control':'no-store',...extra}})
const text=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const style=`:root{color-scheme:light dark}body{font:16px/1.5 -apple-system,system-ui,sans-serif;max-width:380px;margin:18vh auto 0;padding:0 20px}h1{letter-spacing:.12em;font-size:26px}input,button{font:inherit;width:100%;box-sizing:border-box;padding:14px;margin:8px 0}button{cursor:pointer;background:#11181f;color:#fff;font-weight:650;border:0;border-radius:40px}input{border-radius:16px;border:1px solid #899aaa;background:transparent;color:inherit}a{color:inherit}h1{margin-bottom:40px}@media(prefers-color-scheme:dark){button{background:#f1f2f3;color:#10161c}}
.person{border-top:1px solid #899aaa55;padding:14px 0}.person strong{display:block}.person form{display:inline-block;width:auto;margin-right:8px}.person button{width:auto;padding:9px 16px;margin:8px 0 0;background:transparent;color:inherit;border:1px solid #899aaa}.new{border:1px solid #6598bd;border-radius:20px;padding:16px 18px;margin:18px 0}.new p{margin:0 0 6px}.wide{margin:max(7vh,calc(env(safe-area-inset-top) + 16px)) auto 40px}`
// These pages run one short script each. Its hash is the only script allowed.
const page=(title,body,{status=200,script='',wide=false,install=false}={})=>new Response('<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><title>'+title+' · KOLONE</title>'+(install?installHead:'')+'<style>'+style+(install?installStyle:'')+'</style><body'+(wide?' class=wide':'')+'><h1'+(install?' aria-label=KOLONE>'+wordmark:'>KOLONE')+'</h1>'+(install?installBody:'')+body+(script?'<script>'+script+'</script>':'')+'</html>',{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; "+(install?"manifest-src 'self'; img-src 'self'; font-src 'self'; ":'')+(script?"script-src 'sha256-"+createHash('sha256').update(script).digest('base64')+"'; ":'')+"form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}})
// An invite link keeps its code after the #, which browsers never send to a server.
const fillCode="const c=location.hash.slice(1);if(c){document.querySelector('input').value=c;history.replaceState(null,'',location.pathname)}"
const loginPage=(note='',status=200,join=false)=>page(join?'Join':'Sign in','<h2>'+(join?'Create your profile':'Welcome back')+'</h2><p>'+(join?'Use your personal invitation to set up your shelf. Keep the link or code for future sign-ins.':'This is a private preview.')+'</p>'+(note?'<p role=alert>'+note+'</p>':'')+'<form method=post action=/'+(join?'signup':'login')+'><label>Access code<input name=code type=password autocomplete=current-password autocapitalize=characters required autofocus></label><button>'+(join?'Continue':'Sign in')+'</button></form><p>'+(join?'<a href=/login>Already joined? Sign in</a>':'<a href=/signup>New here? Sign up with an invitation</a>')+'</p>',{status,script:(join?fillCode+';':'')+installScript,install:true})
const shareLink="const i=document.querySelector('#link'),b=document.querySelector('#share');if(b)b.onclick=async()=>{const url=i.value;try{if(navigator.share)await navigator.share({title:'KOLONE',text:'Your KOLONE invite',url});else{await navigator.clipboard.writeText(url);b.textContent='Copied'}}catch(e){if(e.name!=='AbortError'){i.select();b.textContent='Copy the selected link'}}}"
function invitePage(origin,people,{error,code,label}={}){
 const act=(p,action,words)=>'<form method=post action=/invites><input type=hidden name=action value='+action+'><input type=hidden name=name value="'+text(p.name)+'"><button>'+words+'</button></form>'
 return page('Invite friends','<h2>Invite friends</h2>'+(error?'<p role=alert>'+text(error)+'</p>':'')+
  (code?'<div class=new><p><strong>Link for '+text(label)+'</strong></p><p>Shown once. Only send it to '+text(label)+'.</p><input id=link readonly aria-label="Invite link" value="'+text(origin+'/signup#'+code)+'"><button id=share>Share link</button><p>Or type this code: '+code+'</p></div>':'')+
  '<form method=post action=/invites><input type=hidden name=action value=add><label>Name<input name=label maxlength=40 required autocomplete=off placeholder="Your friend’s name"></label><button>Create invite</button></form>'+
  (people.length?'<h2>Invited</h2>'+people.map(p=>'<div class=person><strong>'+text(p.label)+'</strong>'+act(p,'renew','New link')+act(p,'remove','Remove')+'</div>').join('')+'<p>New link keeps their collection and signs out their old devices. Remove ends their access and erases what they saved.</p>':'')+
  '<p><a href=/app>Back to KOLONE</a></p>',{status:error?400:200,script:code?shareLink:'',wide:true})
}

// Erasing can't be undone, so Remove asks once more.
const removePage=person=>page('Remove','<h2>Remove '+text(person.label)+'?</h2><p>This ends their access and erases their online shelf, backups and photos. It can’t be undone. Copies on their own devices stay.</p><form method=post action=/invites><input type=hidden name=action value=remove><input type=hidden name=confirm value=yes><input type=hidden name=name value="'+text(person.name)+'"><button>Remove and erase</button></form><p><a href=/invites>Cancel</a></p>',{wide:true})

async function small(req,most=2000){
 let text=''
 const decoder=new TextDecoder()
 for await(const part of req.body||[]){
  text+=decoder.decode(part,{stream:true})
  if(text.length>most)return null
 }
 return text
}
// `internal` is the worker's own storage helpers. Without it reminders stay off.
export function createApp({worker,internal,bucket,secret,accounts,push={},ai={},plans={},site=''}){
 let auth=null
 try{
  const list=readAccounts(accounts)
  // The first configured account owns the app and can invite people.
  if(secret?.length>=32&&list.size)auth={secret,accounts:list,owner:list.keys().next().value}
 }catch(e){console.error(e.message)}
 const guests=bucket&&invites(bucket)
 const pushKey=auth&&bucket&&internal?pushKeys(secret).publicKey:''
 const ends=bucket&&revocations(bucket,LIFE)
 const advice=advisor(ai)
 const sky=weather({get:push.get})
 const planner=auth&&calendar({secret,...plans})
 const tries=new Map()
 // One IPv6 customer usually holds a whole /64, so count that as one visitor.
 const visitor=ip=>ip.includes(':')?ip.split('::')[0].split(':').slice(0,4).join(':'):ip
 // Hashing is slow on purpose. Cap it per instance so a flood stays cheap.
 let hashes=0,windowEnds=0
 const overloaded=()=>{
  const now=Date.now()
  if(now>windowEnds){hashes=0;windowEnds=now+60000}
  return ++hashes>60
 }
 const blocked=address=>{
  const now=Date.now(),ip=visitor(address)
  if(tries.size>5000)tries.clear()
  let slot=tries.get(ip)
  if(!slot||slot.until<now)tries.set(ip,slot={count:0,until:now+900000})
  return ++slot.count>20
 }
 async function respond(req){
  const url=new URL(req.url),same=req.headers.get('origin')===url.origin
  let path=url.pathname
  if(path==='/api/health')return Response.json({signIn:!!auth,storage:!!bucket},{status:auth&&bucket?200:503,headers:{'Cache-Control':'no-store'}})
  // Without sign-in settings nothing is served.
  if(!auth)return new Response('KOLONE is locked until sign-in is set up.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}})
  // The hourly reminder job. Its address holds a secret token, so this is the one
  // route that works without a session. It returns counts, never people.
  if(path==='/api/tick'){
   const at=req.method==='GET'&&pushKey&&allowedTick(url,secret,Date.now())
   if(!at)return plain(404)
   const invited=new Set((await guests.people()).map(p=>p.name))
   const done=await sendDue({at,secret,store:internal.reminderStore(bucket),isAccount:who=>auth.accounts.has(who)||invited.has(who),...push})
   // Counts only. This line is how to tell the schedule is running.
   console.log('Reminder job ran',url.searchParams.get('h')+':00 UTC',JSON.stringify(done))
   return Response.json(done,{headers:{'Cache-Control':'no-store'}})
  }
  // The page about KOLONE. Links with something after the ? are for the app itself, such
  // as a reminder that was tapped. The cookie only decides what the button says. It is not
  // checked against storage here, and /app checks it properly.
  if(site&&path==='/'&&!url.search&&['GET','HEAD'].includes(req.method)&&!onPhone(req)){
   const known=verify(req.headers.get('cookie'),auth)||claimed(req.headers.get('cookie'),auth.secret)?.made
   return new Response(known?site.replace('<html lang=en>','<html lang=en data-in>'):site,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-cache',Vary:'User-Agent, Cookie'}})
  }
  // The app on a bigger screen. It is the same app as /, under a name the page can link to.
  if(path==='/app'){path=url.pathname='/';req=new Request(url,req)}
  if(path==='/login'||path==='/signup'){
   const join=path==='/signup'
   if(req.method==='GET')return loginPage('',200,join)
   if(req.method!=='POST'||!same)return plain(403)
   if(blocked(req.headers.get('x-real-ip')||'unknown'))return loginPage('Too many attempts. Wait 15 minutes.',429)
   const text=await small(req)
   if(text===null)return plain(413)
   const code=new URLSearchParams(text).get('code')||'',shaped=plausible(code)
   if(shaped&&overloaded())return loginPage('Sign in is busy. Try again in a minute.',429)
   let name=shaped?await match(auth.accounts,code):null,keys=auth
   if(shaped&&!name&&guests){
    name=await guests.match(code)
    if(name===undefined)return loginPage('Sign in is busy. Try again in an hour.',429,join)
    if(name)keys={secret:auth.secret,accounts:await guests.accounts()}
   }
   return name?plain(303,{Location:(site&&!onPhone(req)?'/app':'/')+(join?'?join':''),'Set-Cookie':issue(name,keys)}):loginPage('That code did not work.',401,join)
  }
  // Files may use the short memory. Anything personal may not.
  const direct=path==='/account'||path==='/invites'||path==='/client-session.js'||['/api/vault','/api/reminders','/api/friends','/api/ai'].includes(path)||path.startsWith('/api/calendar')||path.startsWith('/bottle/')&&req.method!=='GET'
  let keys=auth,session=verify(req.headers.get('cookie'),auth)
  // Only a guest cookie that this server made is worth a storage read, or anyone
  // could spend the storage allowance without an account. Older cookies carry no
  // proof. Those check a list up to ten minutes old first, then get a new cookie.
  const claim=!session&&guests?claimed(req.headers.get('cookie'),auth.secret):null
  if(guest(claim?.name)){
   const check=async(...how)=>{keys={secret:auth.secret,accounts:await guests.accounts(...how)};return verify(req.headers.get('cookie'),keys)}
   const strict=direct||path==='/logout'
   session=claim.made?await check(strict):await check(false,600000)
   if(session&&!claim.made&&strict)session=await check(true)
  }
  if(path==='/logout'){
   if(req.method!=='POST'||!same)return plain(403)
   if(session){
    const text=await small(req)
    if(text===null)return plain(413)
    if(!ends)return plain(503)
    const everywhere=new URLSearchParams(text).get('scope')==='all'
    if(!await ends.ended(session,true))await ends.end(session,everywhere)
    // Best effort. A storage hiccup here must not stop someone from signing out.
    if(internal)await internal.signedOut(bucket,session.name,everywhere?'':session.id).catch(e=>console.error('Reminder cleanup failed',e?.name))
   }
   const left=plain(303,{Location:'/login','Set-Cookie':clear})
   // A shared phone shouldn't keep the last person's calendar.
   left.headers.append('Set-Cookie',forgetCalendar)
   return left
  }
  const personal=session&&(session.renew||direct)
  if(session&&ends&&await ends.ended(session,personal))session=null
  // The trip to Google and back are page visits, so an ended session goes to sign in
  // instead of an error page the app has no way out of.
  const trip=req.method==='GET'&&['/api/calendar/google','/api/calendar/back'].includes(path)
  if(!session&&!open.has(path))return req.method==='GET'&&(trip||['/','/account','/invites'].includes(path))?plain(303,{Location:'/login'}):plain(401)
  const owner=session?.name===auth.owner
  if(path==='/invites'){
   if(!owner)return plain(404)
   if(!guests)return plain(503)
   if(req.method==='GET')return invitePage(url.origin,await guests.people())
   if(req.method!=='POST'||!same)return plain(403)
   const body=await small(req)
   if(body===null)return plain(413)
   const form=new URLSearchParams(body),action=form.get('action')
   if(!['add','renew','remove'].includes(action))return plain(400)
   if(action==='remove'){
    const person=(await guests.people()).find(p=>p.name===form.get('name'))
    if(!person||!guest(person.name))return invitePage(url.origin,await guests.people(),{error:'That person is no longer on the list.'})
    if(!internal)return plain(503)
    if(form.get('confirm')!=='yes')return removePage(person)
    // Erase while they are still listed. If storage fails halfway, Remove can be tried again.
    await internal.erase(bucket,person.name)
    await guests.remove(person.name)
    // Once more, for anything their phone was still sending.
    await internal.erase(bucket,person.name)
    await internal.dropMark(bucket,person.name)
    return invitePage(url.origin,await guests.people())
   }
   const result=await guests[action](form.get(action==='add'?'label':'name'))
   return invitePage(url.origin,await guests.people(),result)
  }
  // The AI is only for the owner while it runs on a free testing service.
  if(path==='/api/ai'){
   if(!owner)return plain(404)
   if(req.method!=='POST'||!same)return plain(403)
   const body=await small(req,bodyLimit)
   return body===null?plain(413):advice.answer(body)
  }
  // Calendars are part of Premium, which only the owner has for now.
  if(path==='/api/calendar'||path.startsWith('/api/calendar/')){
   if(!owner)return trip?plain(303,{Location:'/'}):plain(404)
   if(req.method==='GET'&&path==='/api/calendar/google')return planner.start(session.name,url.origin)||plain(303,{Location:'/'})
   if(req.method==='GET'&&path==='/api/calendar/back')return planner.back(session.name,req,url)
   if(path!=='/api/calendar'||req.method!=='POST'||!same)return plain(403)
   const body=await small(req)
   return body===null?plain(413):planner.answer(session.name,req,body)
  }
  if(path==='/api/weather'){
   if(req.method!=='POST'||!same)return plain(403)
   const body=await small(req,200)
   return body===null?plain(413):sky(session.name,body)
  }
  const result=await worker.fetch(req,{BUCKET:bucket,REQUIRE_SCOPE:true,ACCOUNT:session?.name,OWNER:owner,AI:owner&&advice.on,CALENDAR:owner?planner.canGoogle?'google':'link':'',SESSION:session?.id,PUSH_KEY:pushKey,PRECOMPRESSED:true},{waitUntil(){}})
  if(!session?.renew)return result
  const renewed=new Response(result.body,result)
  renewed.headers.append('Set-Cookie',issue(session.name,keys,session))
  return renewed
 }
 return async req=>{
  let result
  try{result=await respond(req)}catch(e){console.error('Unhandled',e?.name,e?.message);result=plain(500)}
  // Browsers can download a bodyless error, so page visits get readable text.
  if(result.status>=400&&!result.headers.has('content-type')&&(req.headers.get('accept')||'').includes('text/html'))result=new Response('This page is unavailable. Error '+result.status+'.',{status:result.status,headers:{...Object.fromEntries(result.headers),'Content-Type':'text/plain; charset=utf-8'}})
  const out=new Response(result.body,result)
  if((out.headers.get('content-type')||'').startsWith('text/html')&&!out.headers.has('content-security-policy'))out.headers.set('Content-Security-Policy',appPolicy)
  for(const [k,v] of Object.entries(security))if(!out.headers.has(k))out.headers.set(k,v)
  return out
 }
}
