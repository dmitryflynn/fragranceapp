import {createHash,randomBytes} from 'node:crypto'
import {newCode,tidy} from './session.mjs'
// People the owner invites from the app. They live in private storage, so adding
// someone needs no Vercel settings and no redeploy. Accounts in KOLONE_ACCOUNTS
// keep working and never depend on this file.
const KEY='access/invites',FRESH=60000,LIMIT=100
// Guest account names carry a prefix that KOLONE_ACCOUNTS names are not given, so
// an invite can never take over a configured account or its collection.
export const guest=name=>/^guest-[0-9a-f]{16}$/.test(name||'')
// Codes are 125 random bits, so one fast hash is enough. The code is never stored.
const digest=code=>createHash('sha256').update('kolone-invite:'+tidy(code)).digest('hex')
export function invites(bucket){
 let memory
 // Files may use a list up to a minute old. Sign-in and personal data may not.
 async function load(fresh){
  if(!fresh&&memory&&memory.until>Date.now())return memory
  const object=await bucket.get(KEY),people=object?(await object.json()).people:[]
  if(!Array.isArray(people))throw Error('Invite list is unreadable')
  return memory={etag:object?.etag,people,until:Date.now()+FRESH}
 }
 // Conditional writes, so two edits at once cannot drop each other.
 async function change(edit){
  for(let attempt=0;attempt<5;attempt++){
   const {etag,people}=await load(true),next=edit(people.map(p=>({...p})))
   if(!Array.isArray(next))return next
   const saved=await bucket.put(KEY,JSON.stringify({people:next}),{onlyIf:etag?{etagMatches:etag}:{etagDoesNotMatch:'*'}})
   memory=null
   if(saved)return null
  }
  throw Error('Could not save the invite list')
 }
 return {
  async people(){return (await load(true)).people},
  // name -> hash, the same shape as configured accounts.
  async accounts(fresh){return new Map((await load(fresh)).people.map(p=>[p.name,p.hash]))},
  async match(code){
   const hash=digest(code)
   return (await load(true)).people.find(p=>p.hash===hash)?.name||null
  },
  // Each change returns {error} or, when there is a new code, {code,label}.
  async add(label){
   const clean=String(label||'').replace(/\s+/g,' ').trim().slice(0,40),code=newCode()
   if(!clean)return {error:'Enter a name first.'}
   const error=await change(people=>
    people.some(p=>p.label.toLowerCase()===clean.toLowerCase())?clean+' is already invited. Use New link below.':
    people.length>=LIMIT?'You have reached '+LIMIT+' invites. Remove someone first.':
    [...people,{name:'guest-'+randomBytes(8).toString('hex'),label:clean,hash:digest(code),at:Date.now()}])
   return error?{error}:{code,label:clean}
  },
  // Same account and collection, new code. The old link and its sessions stop working.
  async renew(name){
   const code=newCode()
   let label
   const error=await change(people=>{
    const person=people.find(p=>p.name===name)
    if(!person)return 'That person is no longer on the list.'
    label=person.label;person.hash=digest(code);return people
   })
   return error?{error}:{code,label}
  },
  async remove(name){await change(people=>people.filter(p=>p.name!==name));return {}}
 }
}
