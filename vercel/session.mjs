import {createHmac,scrypt,scryptSync,timingSafeEqual,randomBytes} from 'node:crypto'
import {promisify} from 'node:util'
// KOLONE_ACCOUNTS holds name:hash pairs separated by commas. Codes are never stored.
export const LIFE=90*86400000
const DAY=86400000,RENEW=7*DAY,cookie='__Host-kolone'
const alphabet='0123456789ABCDEFGHJKMNPQRSTVWXYZ'
export const tidy=code=>String(code).toUpperCase().replace(/[^0-9A-Z]/g,'')
export const hashCode=(name,code)=>scryptSync(tidy(code),'kolone:'+name,32).toString('hex')
export const newCode=()=>Array.from(randomBytes(25),v=>alphabet[v%32]).join('').replace(/.{5}(?!$)/g,'$&-')
export function readAccounts(text=''){
 const out=new Map()
 for(const item of text.split(',').map(v=>v.trim()).filter(Boolean)){
  const [name,hash]=item.split(':')
  if(!/^[a-z0-9_-]{1,40}$/.test(name)||!/^[0-9a-f]{64}$/.test(hash||''))throw Error('KOLONE_ACCOUNTS is malformed')
  if(name.startsWith('guest-'))throw Error('Names starting with guest- are reserved for invites')
  out.set(name,hash)
 }
 return out
}
const same=(a,b)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
// Real codes always have this shape, so anything else is refused without hashing.
export const plausible=code=>/^[0-9A-HJKMNP-TV-Z]{25}$/.test(tidy(code))
const slowHash=promisify(scrypt)
export async function match(accounts,code){
 let found=null
 for(const [name,hash] of accounts)if(same((await slowHash(tidy(code),'kolone:'+name,32)).toString('hex'),hash))found=name
 return found
}
// The code hash is part of the key, so changing a code ends that account's sessions.
const sign=(body,secret,hash)=>createHmac('sha256',secret+':'+hash).update(body).digest('base64url')
// Shows that this server made a cookie, using the secret alone. Guest codes live in
// storage, so without this a made-up cookie would cost a storage read to refuse.
const proof=(u,o,s,secret)=>createHmac('sha256',secret).update('kolone-made-here:'+JSON.stringify([u,o,s])).digest('base64url').slice(0,22)
// A renewed cookie keeps its id and start time, so signing out ends every copy.
export function issue(name,{secret,accounts},session,now=Date.now()){
 const o=session?.started??now,s=session?.id??randomBytes(12).toString('base64url')
 const body=Buffer.from(JSON.stringify({u:name,i:now,o,s,p:proof(name,o,s,secret)})).toString('base64url')
 return cookie+'='+body+'.'+sign(body,secret,accounts.get(name))+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+LIFE/1000
}
export const clear=cookie+'=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'
// Who a cookie says it is, before the full check. Only use it to decide where to look.
// `made` is false for a forgery, and for cookies from before the proof existed.
export function claimed(header,secret){
 try{
  const {u,o,s,p}=JSON.parse(Buffer.from((header||'').split(/;\s*/).find(v=>v.startsWith(cookie+'=')).slice(cookie.length+1).split('.')[0],'base64url'))
  return {name:String(u),made:typeof p==='string'&&same(p,proof(u,o,s,secret))}
 }catch{return null}
}
export function verify(header,{secret,accounts},now=Date.now()){
 const token=(header||'').split(/;\s*/).find(v=>v.startsWith(cookie+'='))?.slice(cookie.length+1)
 const [body,mac,extra]=(token||'').split('.')
 if(!body||!mac||extra!==undefined)return null
 try{
  const {u,i,o=i,s=mac,p}=JSON.parse(Buffer.from(body,'base64url'))
  const hash=accounts.get(u)
  if(!hash||!same(mac,sign(body,secret,hash))||!Number.isFinite(i)||i>now+60000||now-i>LIFE)return null
  return {name:u,id:s,started:o,renew:now-i>RENEW||!p}
 }catch{return null}
}
