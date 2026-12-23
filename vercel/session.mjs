import {createHmac,scryptSync,timingSafeEqual,randomBytes} from 'node:crypto'
// KOLONE_ACCOUNTS holds name:hash pairs separated by commas. Codes are never stored.
const DAY=86400000,LIFE=400*DAY,RENEW=7*DAY,cookie='__Host-kolone'
const alphabet='0123456789ABCDEFGHJKMNPQRSTVWXYZ'
export const tidy=code=>String(code).toUpperCase().replace(/[^0-9A-Z]/g,'')
export const hashCode=(name,code)=>scryptSync(tidy(code),'kolone:'+name,32).toString('hex')
export const newCode=()=>Array.from(randomBytes(25),v=>alphabet[v%32]).join('').replace(/.{5}(?!$)/g,'$&-')
export function readAccounts(text=''){
 const out=new Map()
 for(const item of text.split(',').map(v=>v.trim()).filter(Boolean)){
  const [name,hash]=item.split(':')
  if(!/^[a-z0-9_-]{1,40}$/.test(name)||!/^[0-9a-f]{64}$/.test(hash||''))throw Error('KOLONE_ACCOUNTS is malformed')
  out.set(name,hash)
 }
 return out
}
const same=(a,b)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
export function match(accounts,code){
 let found=null
 for(const [name,hash] of accounts)if(same(hashCode(name,code),hash))found=name
 return found
}
// The code hash is part of the key, so changing a code ends that account's sessions.
const sign=(body,secret,hash)=>createHmac('sha256',secret+':'+hash).update(body).digest('base64url')
export function issue(name,{secret,accounts},now=Date.now()){
 const body=Buffer.from(JSON.stringify({u:name,i:now})).toString('base64url')
 return cookie+'='+body+'.'+sign(body,secret,accounts.get(name))+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+LIFE/1000
}
export const clear=cookie+'=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'
export function verify(header,{secret,accounts},now=Date.now()){
 const token=(header||'').split(/;\s*/).find(v=>v.startsWith(cookie+'='))?.slice(cookie.length+1)
 const [body,mac,extra]=(token||'').split('.')
 if(!body||!mac||extra!==undefined)return null
 try{
  const {u,i}=JSON.parse(Buffer.from(body,'base64url'))
  const hash=accounts.get(u)
  if(!hash||!same(mac,sign(body,secret,hash))||!Number.isFinite(i)||i>now+60000||now-i>LIFE)return null
  return {name:u,renew:now-i>RENEW}
 }catch{return null}
}
