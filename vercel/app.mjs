import {readAccounts,match,plausible,issue,verify,clear,LIFE} from './session.mjs'
import {revocations} from './revocation.mjs'
import {appPolicy} from './policy.mjs'
const open=new Set(['/app.webmanifest','/icon.png','/icon.svg'])
const security={'X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'}
const plain=(status,extra={})=>new Response(null,{status,headers:{'Cache-Control':'no-store',...extra}})
const loginPage=(note='',status=200,join=false)=>new Response('<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>'+(join?'Join':'Sign in')+' · KOLONE</title><style>:root{color-scheme:light dark}body{font:16px/1.5 -apple-system,system-ui,sans-serif;max-width:380px;margin:18vh auto 0;padding:0 20px}h1{letter-spacing:.12em;font-size:26px}input,button{font:inherit;width:100%;box-sizing:border-box;padding:14px;margin:8px 0}button{cursor:pointer;background:#cbe9ff;color:#102432;font-weight:650;border:0;border-radius:40px}input{border-radius:16px;border:1px solid #899aaa;background:transparent;color:inherit}a{color:inherit}h1{margin-bottom:40px}</style><h1>KOLONE</h1><h2>'+(join?'Create your profile':'Welcome back')+'</h2><p>'+(join?'Use your personal invitation to set up your shelf. Keep the code for future sign-ins.':'This is a private preview.')+'</p>'+(note?'<p role=alert>'+note+'</p>':'')+'<form method=post action=/'+(join?'signup':'login')+'><label>Access code<input name=code type=password autocomplete=current-password autocapitalize=characters required autofocus></label><button>'+(join?'Continue':'Sign in')+'</button></form><p>'+(join?'<a href=/login>Already joined? Sign in</a>':'<a href=/signup>New here? Sign up with an invitation</a>')+'</p></html>',{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}})

async function small(req){
 let text=''
 const decoder=new TextDecoder()
 for await(const part of req.body||[]){
  text+=decoder.decode(part,{stream:true})
  if(text.length>2000)return null
 }
 return text
}
export function createApp({worker,bucket,secret,accounts}){
 let auth=null
 try{
  const list=readAccounts(accounts)
  if(secret?.length>=32&&list.size)auth={secret,accounts:list}
 }catch(e){console.error(e.message)}
 const ends=bucket&&revocations(bucket,LIFE)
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
  const url=new URL(req.url),path=url.pathname,same=req.headers.get('origin')===url.origin
  if(path==='/api/health')return Response.json({signIn:!!auth,storage:!!bucket},{status:auth&&bucket?200:503,headers:{'Cache-Control':'no-store'}})
  // Without sign-in settings nothing is served.
  if(!auth)return new Response('KOLONE is locked until sign-in is set up.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}})
  if(path==='/login'||path==='/signup'){
   const join=path==='/signup'
   if(req.method==='GET')return loginPage('',200,join)
   if(req.method!=='POST'||!same)return plain(403)
   if(blocked(req.headers.get('x-real-ip')||'unknown'))return loginPage('Too many attempts. Wait 15 minutes.',429)
   const text=await small(req)
   if(text===null)return plain(413)
   const code=new URLSearchParams(text).get('code')||'',shaped=plausible(code)
   if(shaped&&overloaded())return loginPage('Sign in is busy. Try again in a minute.',429)
   const name=shaped?await match(auth.accounts,code):null
   return name?plain(303,{Location:join?'/?join':'/','Set-Cookie':issue(name,auth)}):loginPage('That code did not work.',401,join)
  }
  let session=verify(req.headers.get('cookie'),auth)
  if(path==='/logout'){
   if(req.method!=='POST'||!same)return plain(403)
   if(session){
    const text=await small(req)
    if(text===null)return plain(413)
    if(!ends)return plain(503)
    if(!await ends.ended(session,true))await ends.end(session,new URLSearchParams(text).get('scope')==='all')
   }
   return plain(303,{Location:'/login','Set-Cookie':clear})
  }
  // Files may use the short memory. Anything personal or renewing may not.
  const personal=session&&(session.renew||path==='/account'||path==='/client-session.js'||path==='/api/vault'||path.startsWith('/bottle/')&&req.method!=='GET')
  if(session&&ends&&await ends.ended(session,personal))session=null
  if(!session&&!open.has(path))return req.method==='GET'&&(path==='/'||path==='/account')?plain(303,{Location:'/login'}):plain(401)
  const result=await worker.fetch(req,{BUCKET:bucket,REQUIRE_SCOPE:true,ACCOUNT:session?.name,PRECOMPRESSED:true},{waitUntil(){}})
  if(!session?.renew)return result
  const renewed=new Response(result.body,result)
  renewed.headers.append('Set-Cookie',issue(session.name,auth,session))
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
