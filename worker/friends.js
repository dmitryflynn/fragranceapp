// Friends: a mutual list, and one small card each person chooses to share.
//
// friends/<account> = {id, card, list:[{who,id}], link:{hash,until}|null}
// friends/links/<hash of code> = {who,until}
//
// SECURITY rules this file relies on. See HABITS.md before changing them.
//  - There is no search and no directory. The only way in is a private link that
//    works once and expires after a week.
//  - Account names never leave the server. Friends know each other by random id.
//  - A card is shown only when both people list each other, checked on every read.
//    So removing someone on either side hides both, even if one write failed.
//  - Cards hold a name, today's scent and a taste summary. Never notes, prices,
//    location, photos or the rest of a collection.
const LINK_LIFE=7*DAYMS,MAX_FRIENDS=50
const friendKey=who=>'friends/people/'+encodeURIComponent(who)
const linkKey=hash=>'friends/links/'+hash
const randomHex=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>b.toString(16).padStart(2,'0')).join('')
const codeLetters='0123456789ABCDEFGHJKMNPQRSTVWXYZ'
// 80 random bits, in groups that are easy to read out.
const friendCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>codeLetters[b%32]).join('').replace(/.{4}(?!$)/g,'$&-')
async function codeHash(code){
 const tidy=String(code||'').toUpperCase().replace(/[^0-9A-Z]/g,'')
 if(!/^[0-9A-HJKMNP-TV-Z]{16}$/.test(tidy))return null
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('kolone-friend:'+tidy))
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}
function cleanCard(c){
 const name=label(c?.name,40)
 if(!name)throw new Refused(400)
 const w=c.wear
 return {name,wear:w&&isoDay(w.day)&&scentId(w.id)&&label(w.name)?{day:w.day,id:w.id,name:label(w.name),brand:label(w.brand)}:null,
  taste:(Array.isArray(c.taste)?c.taste:[]).filter(x=>Array.isArray(x)&&typeof x[0]==='string'&&/^[an]./.test(x[0])&&x[0].length<=60&&Number.isFinite(x[1])).slice(0,40).map(([k,v])=>[label(k,60),Math.round(Math.max(-1,Math.min(1,v))*100)/100])}
}
const newPerson=()=>({id:randomHex(8),card:null,list:[],link:null})
const person=async(bucket,who)=>parsed(await bucket.get(friendKey(who)))
// Find who made a link, and only while it is still valid.
async function linkOwner(bucket,code){
 const hash=await codeHash(code),link=hash&&await parsed(await bucket.get(linkKey(hash)))
 if(!link||link.until<Date.now())throw new Refused(404)
 const owner=await person(bucket,link.who)
 // The owner may have made a newer link or left since.
 if(owner?.link?.hash!==hash||!owner.card)throw new Refused(404)
 return {hash,who:link.who,owner}
}
async function friends(req,env){
 const who=account(req,env),bucket=env.BUCKET
 if(!who||!bucket)return fail(401)
 try{
  if(req.method==='GET'){
   if(limited('friends-read:'+who,30))return slowDown()
   const me=await person(bucket,who)
   if(!me)return reply({joined:false,friends:[]})
   const found=await Promise.all(me.list.map(async f=>{
    const them=await person(bucket,f.who).catch(()=>null)
    // Both sides must agree, every time.
    return them?.card&&them.list.some(x=>x.who===who)?{id:f.id,...them.card}:null
   }))
   return reply({joined:!!me.card,friends:found.filter(Boolean)})
  }
  const body=await appBody(req,who,'friends',12000)
  // Guessing codes is hopeless at 80 bits. This keeps it from costing anything.
  if(['peek','accept'].includes(body.action)&&limited('friend-code:'+who,20,900000))return slowDown()
  if(body.action==='share'){
   const card=cleanCard(body.card)
   await updateJson(bucket,friendKey(who),me=>{
    if(!me)return undefined // Sharing starts with a link or an accept, never by itself.
    if(JSON.stringify(me.card)===JSON.stringify(card))return undefined
    return {...me,card}
   })
   return reply({ok:true})
  }
  if(body.action==='link'){
   const card=cleanCard(body.card),code=friendCode(),hash=await codeHash(code),until=Date.now()+LINK_LIFE
   let old
   await updateJson(bucket,friendKey(who),me=>{old=me?.link;return {...(me||newPerson()),card,link:{hash,until}}})
   await bucket.put(linkKey(hash),JSON.stringify({who,until}),{onlyIf:{etagDoesNotMatch:'*'}})
   if(old)await bucket.delete([linkKey(old.hash)])
   return reply({code,until})
  }
  if(body.action==='peek'){
   // Lets the app ask "Add Sam?" before anything is shared.
   const {who:other,owner}=await linkOwner(bucket,body.code)
   return other===who?fail(409):reply({name:owner.card.name})
  }
  if(body.action==='accept'){
   const card=cleanCard(body.card),{hash,who:other,owner}=await linkOwner(bucket,body.code)
   if(other===who)return fail(409)
   const full=me=>!!me&&me.list.filter(x=>x.who!==other).length>=MAX_FRIENDS
   // Someone with a full list can't use the link, so it stays good for later.
   if(full(await person(bucket,who)))return fail(409)
   // Claim the link first, so two people racing cannot both use it.
   await updateJson(bucket,friendKey(other),them=>{
    if(them?.link?.hash!==hash)throw new Refused(404)
    if(them.list.length>=MAX_FRIENDS)throw new Refused(409)
    return {...them,link:null}
   })
   await bucket.delete([linkKey(hash)])
   let mine
   await updateJson(bucket,friendKey(who),me=>{
    me||=newPerson()
    if(full(me))throw new Refused(409)
    mine=me.id
    return {...me,card,list:[{who:other,id:owner.id},...me.list.filter(x=>x.who!==other)]}
   })
   await updateJson(bucket,friendKey(other),them=>them?{...them,list:[{who,id:mine},...them.list.filter(x=>x.who!==who)]}:undefined)
   return reply({name:owner.card.name})
  }
  if(body.action==='remove'){
   let other
   await updateJson(bucket,friendKey(who),me=>{
    other=me?.list.find(x=>x.id===body.id)?.who
    return other?{...me,list:me.list.filter(x=>x.who!==other)}:undefined
   })
   if(other)await updateJson(bucket,friendKey(other),them=>them?.list.some(x=>x.who===who)?{...them,list:them.list.filter(x=>x.who!==who)}:undefined)
   return reply({ok:true})
  }
  if(body.action==='leave'){await leaveFriends(bucket,who);return reply({ok:true})}
  return fail(400)
 }catch(e){return refusal(e)}
}
// Delete this person's record first. Friends stop seeing them at once, and the
// leftover entries on their side point at nothing.
async function leaveFriends(bucket,who){
 const me=await person(bucket,who)
 if(!me)return
 await bucket.delete([friendKey(who),...me.link?[linkKey(me.link.hash)]:[]])
 for(const f of me.list)await updateJson(bucket,friendKey(f.who),them=>them?.list.some(x=>x.who===who)?{...them,list:them.list.filter(x=>x.who!==who)}:undefined).catch(()=>{})
}
// Everything in this file and habits.js that belongs to one account.
async function forgetPerson(bucket,who){
 await dropSubscriptions(bucket,name=>name===who)
 await leaveFriends(bucket,who)
}
