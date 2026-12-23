import {readAccounts,match,issue,verify,clear} from './session.mjs'
const open=new Set(['/app.webmanifest','/icon.png','/icon.svg'])
const security={'X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'}
const plain=(status,extra={})=>new Response(null,{status,headers:{'Cache-Control':'no-store',...extra}})
const loginPage=(note='',status=200)=>new Response('<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Sign in · KOLONE</title><style>:root{color-scheme:light dark}body{font:16px/1.5 -apple-system,system-ui,sans-serif;max-width:380px;margin:18vh auto 0;padding:0 20px}h1{letter-spacing:.12em;font-size:26px}input,button{font:inherit;width:100%;box-sizing:border-box;padding:14px;margin:8px 0}button{cursor:pointer}</style><h1>KOLONE</h1><p>This is a private preview.</p>'+(note?'<p role=alert>'+note+'</p>':'')+'<form method=post action=/login><label>Access code<input name=code type=password autocomplete=current-password autocapitalize=characters required autofocus></label><button>Sign in</button></form></html>',{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}})

export function createApp({worker,bucket,secret,accounts}){
 let auth=null
 try{
  const list=readAccounts(accounts)
  if(secret?.length>=32&&list.size)auth={secret,accounts:list}
 }catch(e){console.error(e.message)}
 const tries=new Map()
 const blocked=ip=>{
  const now=Date.now()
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
  if(path==='/login'){
   if(req.method==='GET')return loginPage()
   if(req.method!=='POST'||!same)return plain(403)
   if(Number(req.headers.get('content-length')||0)>2000)return plain(413)
   if(blocked(req.headers.get('x-real-ip')||'unknown'))return loginPage('Too many attempts. Wait 15 minutes.',429)
   const code=new URLSearchParams(await req.text()).get('code')||''
   const name=code.length<=200?match(auth.accounts,code):null
   return name?plain(303,{Location:'/','Set-Cookie':issue(name,auth)}):loginPage('That code did not work.',401)
  }
  if(path==='/logout')return req.method==='POST'&&same?plain(303,{Location:'/login','Set-Cookie':clear}):plain(403)
  const session=verify(req.headers.get('cookie'),auth)
  if(!session&&!open.has(path))return req.method==='GET'&&(path==='/'||path==='/account')?plain(303,{Location:'/login'}):plain(401)
  const result=await worker.fetch(req,{BUCKET:bucket,ACCOUNT:session?.name,PRECOMPRESSED:true},{waitUntil(){}})
  if(!session?.renew)return result
  const renewed=new Response(result.body,result)
  renewed.headers.append('Set-Cookie',issue(session.name,auth))
  return renewed
 }
 return async req=>{
  let result
  try{result=await respond(req)}catch(e){console.error('Unhandled',e?.name,e?.message);result=plain(500)}
  // Browsers can download a bodyless error, so page visits get readable text.
  if(result.status>=400&&!result.headers.has('content-type')&&(req.headers.get('accept')||'').includes('text/html'))result=new Response('This page is unavailable. Error '+result.status+'.',{status:result.status,headers:{...Object.fromEntries(result.headers),'Content-Type':'text/plain; charset=utf-8'}})
  const out=new Response(result.body,result)
  for(const [k,v] of Object.entries(security))if(!out.headers.has(k))out.headers.set(k,v)
  return out
 }
}
