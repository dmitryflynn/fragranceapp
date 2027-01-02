import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {memoryBucket} from './memory-bucket.mjs'
import sites from '../dist/server/index.js'
import worker,{internal} from '../dist/vercel/worker.mjs'
import {createApp} from '../vercel/app.mjs'
import {newCode,hashCode} from '../vercel/session.mjs'
const O='https://kolone.test',ctx={waitUntil(){}}
const realNow=Date.now
let shift=0
Date.now=()=>realNow()+shift
const minutes=n=>{shift+=n*60000}
const bucket=memoryBucket()
const as=(who,path,{method='GET',body,headers={}}={})=>worker.fetch(new Request(O+path,{method,body:body&&typeof body==='object'&&!(body instanceof Uint8Array)?JSON.stringify(body):body,headers:{origin:O,'x-kolone':'1',...headers}}),{BUCKET:bucket,ACCOUNT:who},ctx)
const blank={Shelf:[],Wishlist:[],Samples:[],custom:[],prefs:[],name:'',inventory:{},wears:[]}
const get=async(who,q='')=>(await as(who,'/api/vault'+q)).json()
const save=async(who,record)=>{
 const {revision}=await get(who),res=await as(who,'/api/vault',{method:'POST',body:{revision,record}})
 assert.equal(res.status,200);return (await res.json()).revision
}

// A forged gateway header means nothing outside the Sites build.
const forged={headers:{'oai-authenticated-user-id':'victim'}}
for(const path of ['/api/vault','/account'])assert.equal((await as(undefined,path,forged)).status,401)
assert.equal((await as(undefined,'/api/catalog',{method:'POST',body:{mode:'brands'},...forged})).status,401)
assert.equal((await sites.fetch(new Request(O+'/api/vault',forged),{BUCKET:memoryBucket()},ctx)).status,200)

// Recovery reaches past a bad save and the edits after it.
const good={...blank,Shelf:['472','6458'],rating472:5,name:'Good'}
await save('ann',good)
await save('ann',blank)
for(let i=0;i<8;i++)await save('ann',{...blank,name:'Edit '+i})
let {history}=await get('ann','?history')
const versions=await Promise.all(history.map(x=>get('ann','?version='+x.version)))
assert(versions.some(x=>x.record.name==='Good'&&x.record.Shelf.length===2))
assert(history.length<4,'quick edits must not flood history')
const writes=bucket.data.get('collections/ann/current').etag
await save('ann',{...blank,name:'Edit 7'})
assert.equal(bucket.data.get('collections/ann/current').etag,writes,'unchanged saves are free')
for(let i=0;i<60;i++){minutes(24*60);await save('ann',{...blank,name:'Day '+i})}
history=(await get('ann','?history')).history
assert(history.length<=30&&history.length>20)
assert.equal((await as('bob','/api/vault?version='+history[0].version)).status,404)
const {revision}=await get('ann')
const race=await Promise.all(['a','b'].map(name=>as('ann','/api/vault',{method:'POST',body:{revision,record:{...blank,name}}})))
assert.deepEqual(race.map(x=>x.status).sort(),[200,409])
// Never replace an unreadable collection with an empty device.
await bucket.put('collections/dan/current','{broken')
assert.equal((await as('dan','/api/vault')).status,500)
assert.equal((await as('dan','/api/vault',{method:'POST',body:{revision:'',record:good}})).status,500)
await bucket.put('collections/dan/current',JSON.stringify(good))

// Catalog input is checked and one bad query never drops the index.
minutes(2)
const ask=(body,who='ann')=>as(who,'/api/catalog',{method:'POST',body})
const rose={mode:'search',custom:[],q:'rose',start:0}
assert.equal((await ask(rose)).status,200)
for(const bad of ['nope',[],{mode:'x'},{mode:'similar'},{...rose,q:5},{...rose,start:-5},{...rose,start:1e9},{...rose,custom:[[1]]},{mode:'house'},{mode:'daily'},{mode:'similar',seed:[['x']]}])assert.equal((await ask(bad)).status,400,JSON.stringify(bad))
assert.equal((await ask({mode:'search',q:'rose'})).status,200)
assert.equal((await ask({mode:'taste',taste:{weights:[['nrose',null],[1,2]],examples:[[1,null]],pairs:'x',loves:[4,'nrose']},exclude:[1]})).status,200)
let refused
for(let i=0;i<200&&!refused;i++)refused=(await ask({mode:'nope'},'flood')).status===429
assert(refused)
assert.equal((await ask(rose)).status,200,'limits are per account')

// Photos: replace, limit, isolate, delete.
const image=n=>{const b=Buffer.alloc(64,n);b.set([255,216,255]);return b}
const pack=n=>Buffer.concat([0,1,2,3].flatMap(i=>{const l=Buffer.alloc(4);l.writeUInt32BE(64);return [l,image(n+i)]}))
const upload=(who,n,id='9828')=>as(who,'/bottle/'+id+'/1536',{method:'POST',body:new Uint8Array(pack(n)),headers:{'x-accord':'photo'}})
for(let i=0;i<10;i++)assert.equal((await upload('ann',i*4)).status,200)
const stored=who=>[...bucket.data.keys()].filter(k=>k.startsWith('accounts/'+who+'/photos/'))
assert.equal(stored('ann').length,4)
const own=await as('ann','/bottle/9828/128')
assert.deepEqual(Buffer.from(await own.arrayBuffer()),image(36))
assert.equal((await as('ann','/bottle/9828/128',{headers:{'if-none-match':own.headers.get('etag')}})).status,304)
minutes(2)
await Promise.all(['472','6458','3865'].map((id,i)=>upload('ann',i,id)))
assert.equal(stored('ann').length,16,'parallel uploads all land')
const realFetch=globalThis.fetch
let hits=0
try{
 globalThis.fetch=async()=>{hits++;return new Response(image(1),{headers:{'cache-control':'max-age=600'}})}
 assert.equal((await as('bob','/bottle/9828/128')).headers.get('x-photo-source'),'catalog')
 await as('bob','/bottle/9828/128')
 for(let i=0;i<3;i++)await as('bob','/ingredient/179')
 assert.equal(hits,2,'supplier images are cached')
 minutes(11);await as('bob','/ingredient/179');assert.equal(hits,3)
 // A scent only shops list shows the picture of its shop page. A dead page is skipped, and
 // so is a picture that isn't on the public web.
 const pages=JSON.parse(fs.readFileSync('.compiled/data/shop-pages.json')),entries=Object.entries(pages)
 const [twoId,[first,second]]=entries.find(([,p])=>p.length>1&&p.every(v=>/\/products\/[^/]+$/.test(v)))
 const asked=[]
 const shop=answers=>{globalThis.fetch=async url=>{asked.push(String(url));const a=answers[String(url)];return a||new Response(null,{status:404})}}
 const cdn='https://cdn.shopify.com/s/files/1/a.jpg?v=1',sized=cdn+'&width=600'
 shop({['https://'+second+'.js']:Response.json({featured_image:cdn.slice(6)}),[sized]:new Response(image(2),{headers:{'cache-control':'max-age=600'}})})
 const sold=await as('bob','/bottle/'+twoId+'/128')
 assert.equal(sold.headers.get('x-photo-source'),'shop')
 assert.deepEqual(Buffer.from(await sold.arrayBuffer()),image(2))
 await as('bob','/bottle/'+twoId+'/384')
 assert.deepEqual(asked,['https://'+first+'.js','https://'+second+'.js',sized],'looked up once, then cached')
 const [plainId,[plain]]=entries.find(([,p])=>p.length===1&&!p[0].includes('/products/'))
 shop({['https://'+plain]:new Response('<meta property="og:image" content="/b.jpg?a=1&amp;b=2">'),[new URL('/b.jpg?a=1&b=2','https://'+plain).href]:new Response(image(3))})
 assert.equal((await as('bob','/bottle/'+plainId+'/128')).status,200)
 const [oddId,[odd]]=entries.find(([id,p])=>id!==plainId&&p.length===1&&p[0].includes('/products/'))
 for(const bad of ['http://127.0.0.1/a.jpg','https://localhost/a.jpg','https://[::1]/a.jpg','https://x.internal/a.jpg','https://a.com:8080/a.jpg','file:///etc/passwd']){
  asked.length=0;minutes(11);shop({['https://'+odd+'.js']:Response.json({featured_image:bad})})
  assert.equal((await as('bob','/bottle/'+oddId+'/128')).status,404)
  assert.equal(asked.length,1,bad)
 }
 assert.equal((await as('ann','/bottle/472/128',{method:'DELETE',headers:{'x-accord':'photo'}})).status,200)
 assert.equal(stored('ann').length,12)
}finally{globalThis.fetch=realFetch}
const full=await bucket.get('accounts/ann/photos.json').then(x=>x.json())
for(let i=0;i<300;i++)full.photos[String(5000000+i)]={bytes:1,variants:{}}
await bucket.put('accounts/ann/photos.json',JSON.stringify(full))
assert.equal((await upload('ann',1,'33519')).status,413)
assert.equal(stored('ann').length,12,'refused uploads leave nothing behind')

// Account page and deletion.
const form=(who,data,origin=O)=>as(who,'/account',{method:'POST',body:new URLSearchParams(data).toString(),headers:{origin}})
const page=await (await as('ann','/account')).text()
assert.match(page,/download=current/)
const backup=await (await as('ann','/account?download=current')).json()
assert(backup.version===1&&backup.collection.Shelf)
assert.equal((await form('ann',{action:'delete',confirm:'DELETE'},'https://evil.test')).status,403)
assert.equal((await form('ann',{action:'delete',confirm:'no'})).status,400)
assert.equal((await form('ann',{action:'delete',confirm:'DELETE'})).status,303)
assert.deepEqual([...bucket.data.keys()].filter(k=>k.includes('/ann/')),['collections/ann/current'])
for(const opts of [{},{method:'POST',body:{revision:'',record:good}}])assert.equal((await as('ann','/api/vault',opts)).status,410)
assert.equal((await upload('ann',1)).status,410)
await form('ann',{action:'resume'})
await save('ann',good)
assert.equal((await get('dan')).record.name,'Good')

// Assets revalidate cheaply and unknown failures stay contained.
const js=await as('ann','/app.js')
assert.equal((await as('ann','/app.js',{headers:{'if-none-match':js.headers.get('etag')}})).status,304)
// The app is one script, its lists of pictures and one style sheet. Their names change with what is in them, so they
// are kept for good, and the offline copy holds the same ones.
{
 const home=await (await as('ann','/')).text(),sw=await (await as('ann','/sw.js')).text(),asked=[...home.matchAll(/<(?:script defer src|link rel=stylesheet href)=([^>]+)>/g)].map(m=>m[1])
 assert.deepEqual(asked.map(n=>n.replace(/-[0-9a-f]{16}\./,'.')).sort(),['/app.css','/app.js','/pictures.js','client-session.js'])
 const shell=JSON.parse(sw.match(/const shell=(\[.*\])/)[1]),packed=shell.filter(n=>/-[0-9a-f]{16}\./.test(n))
 assert.equal(packed.length,5);for(const n of asked.filter(n=>n[0]==='/'))assert(packed.includes(n))
 for(const n of shell){const r=await as('ann',n);assert.equal(r.status,200,n);assert.equal(/immutable/.test(r.headers.get('cache-control')),packed.includes(n),n);assert((await r.arrayBuffer()).byteLength>50,n)}
 const app=await (await as('ann',packed.find(n=>/app.*js$/.test(n)))).text()
 for(const n of packed.filter(n=>/search|cutout/.test(n)))assert(app.includes(n)&&!(await (await as('ann',n)).text()).includes('importScripts('))
}
assert.equal((await as('ann','/',{method:'POST',body:'x'})).status,405)
const quiet=console.error;console.error=()=>{}
assert.equal((await worker.fetch(new Request(O+'/api/vault'),{ACCOUNT:'x',BUCKET:{get(){throw Error('down')}}},ctx)).status,500)
console.log('History, identity, validation, limits, photos, deletion and caching passed')

// The Vercel front door.
const bobCode=newCode(),code=newCode(),secret='s'.repeat(40),accounts='ann:'+hashCode('ann',code)+',bob:'+hashCode('bob',bobCode)
const app=createApp({worker,bucket,secret,accounts})
const visit=(path,o={},target=app)=>target(new Request(O+path,{redirect:'manual',...o}))
assert.equal((await visit('/')).headers.get('location'),'/login')
for(const path of ['/app.js',(await (await as('ann','/')).text()).match(/src=(\/app-\w+\.js)/)[1],'/data/index.json','/data/0.json','/api/vault','/bottle/9828/128'])assert.equal((await visit(path,forged)).status,401)
assert.equal((await visit('/app.webmanifest')).status,200)
// What the sign-in page shows is open to anyone. It is our own render and a free font.
for(const path of ['/sea-day.webp','/sea-dusk.webp','/dm.woff2'])assert.equal((await visit(path)).status,200)
for(const path of ['/login','/signup']){
 // The sign-in pages carry the Home Screen steps, and their policy allows exactly that script.
 const r=await visit(path),html=await r.text(),policy=r.headers.get('content-security-policy'),script=html.match(/<script>([\s\S]*)<\/script>/)[1]
 assert(html.includes('id=install hidden')&&html.includes('rel=manifest'))
 assert(policy.includes("'sha256-"+createHash('sha256').update(script).digest('base64')+"'")&&policy.includes("manifest-src 'self'")&&!/script-src[^;]*unsafe-inline/.test(policy))
}
const login=(value,origin=O)=>visit('/login',{method:'POST',body:new URLSearchParams({code:value}),headers:{origin,'x-real-ip':'1.1.1.1'}})
assert.equal((await login(code,'https://evil.test')).status,403)
assert.equal((await login('WRONG')).status,401)
const entered=await login(code.toLowerCase().replaceAll('-',' '))
assert.equal(entered.status,303)
const line=entered.headers.get('set-cookie'),cookie=line.split(';')[0]
assert(/HttpOnly; Secure; SameSite=Lax/.test(line))
assert.equal((await (await visit('/api/vault',{headers:{cookie}})).json()).record.name,'Good')
assert.equal((await visit('/api/vault',{headers:{cookie:cookie.slice(0,-2)+'xx'}})).status,401)
const signup=await visit('/signup',{method:'POST',headers:{origin:O},body:new URLSearchParams({code:bobCode})})
assert.equal(signup.headers.get('location'),'/?join')
const bobCookie=signup.headers.get('set-cookie').split(';')[0]
const client=async cookie=>{
 const r=await visit('/client-session.js',{headers:{cookie}})
 assert.match(r.headers.get('cache-control'),/no-store/)
 return JSON.parse((await r.text()).split('=')[1]).id
}
const annId=await client(cookie),bobId=await client(bobCookie)
assert.notEqual(annId,bobId)
assert.match(await (await visit('/account',{headers:{cookie}})).text(),new RegExp('name=account value="'+annId+'"'))
const staleHeaders={cookie:bobCookie,origin:O,'x-kolone-account':annId,'x-kolone':'1'}
assert.equal((await visit('/api/vault',{headers:staleHeaders})).status,403)
assert.equal((await visit('/api/vault',{headers:staleHeaders,method:'POST',body:'{}'})).status,403)
assert.equal((await visit('/account',{headers:staleHeaders,method:'POST',body:'action=delete&confirm=DELETE&account='+annId})).status,403)
assert.equal((await visit('/api/vault',{headers:{...staleHeaders,'x-kolone-account':bobId}})).status,200)
// The owner invites people from the app. Nobody else can.
{
 const owner={cookie,origin:O},ask=(form,headers=owner)=>visit('/invites',{method:'POST',headers,body:new URLSearchParams(form)})
 assert.equal((await visit('/invites')).headers.get('location'),'/login')
 for(const o of [{headers:{cookie:bobCookie}},{method:'POST',headers:{cookie:bobCookie,origin:O},body:'action=add&label=x'}])assert.equal((await visit('/invites',o)).status,404)
 assert.equal((await ask({action:'add',label:'Eve'},{cookie,origin:'https://evil.test'})).status,403)
 assert.equal((await ask({action:'add',label:' '})).status,400)
 // no-referrer makes browsers send Origin: null, which would block every form.
 for(const path of ['/login','/signup','/invites'])assert.notEqual((await visit(path,{headers:{cookie}})).headers.get('referrer-policy'),'no-referrer')
 const codeIn=html=>html.match(/signup#([0-9A-Z-]{29})/)?.[1]
 const page=await (await ask({action:'add',label:'Sam <b>'})).text(),first=codeIn(page)
 assert(first&&!page.includes('<b>'))
 assert(!bucket.data.get('access/invites').raw.includes(first),'codes are never stored')
 assert(!codeIn(await (await visit('/invites',{headers:{cookie}})).text()),'a code is shown once')
 assert.equal((await ask({action:'add',label:'sam <B>'})).status,400,'names stay unique')
 const enterAs=async(value,target=app)=>{const r=await visit('/signup',{method:'POST',headers:{origin:O,'x-real-ip':'7.7.7.7'},body:new URLSearchParams({code:value})},target);return [r.status,r.headers.get('set-cookie')?.split(';')[0]]}
 const reachAs=async(c,path='/api/vault',target=app)=>(await visit(path,{headers:{cookie:c}},target)).status
 const [status,sam]=await enterAs(first);assert.equal(status,303)
 assert.equal(await reachAs(sam),200);assert.equal(await reachAs(sam,'/invites'),404)
 assert.equal((await (await visit('/api/vault',{headers:{cookie:sam}})).json()).record,null,'a guest starts empty')
 assert.match(await (await visit('/client-session.js',{headers:{cookie}})).text(),/"owner":true/)
 assert.match(await (await visit('/client-session.js',{headers:{cookie:sam}})).text(),/"owner":false/)
 // The AI runs on a testing service, so only the owner may reach it. The key never leaves.
 {
  let asked=0;const key='nvapi-test-only',smart=createApp({worker,bucket,secret,accounts,ai:{key,send:async()=>{asked++;return Response.json({choices:[{message:{content:'{"why":"It suits you."}'}}]})}}})
  const send=(headers,body=JSON.stringify({job:'layer',input:{first:{name:'A'},then:{name:'B'}}}),method='POST')=>visit('/api/ai',{method,headers,...(method==='POST'?{body}:{})},smart)
  for(const [headers,want] of [[{origin:O},401],[{cookie:sam,origin:O},404],[{cookie:bobCookie,origin:O},404],[{cookie,origin:'https://evil.test'},403],[{cookie},403]])assert.equal((await send(headers)).status,want)
  assert.equal((await send(owner,undefined,'GET')).status,403);assert.equal((await send(owner,'x'.repeat(1700000))).status,413);assert.equal((await send(owner,'nope')).status,400);assert.equal(asked,0)
  const r=await send(owner),text=await r.text();assert.equal(JSON.parse(text).answer.why,'It suits you.');assert(!text.includes(key)&&asked===1);assert.match(r.headers.get('cache-control'),/no-store/)
  const mine=await (await visit('/client-session.js',{headers:{cookie}},smart)).text(),hers=await (await visit('/client-session.js',{headers:{cookie:sam}},smart)).text()
  assert(mine.includes('"ai":true')&&hers.includes('"ai":false')&&!mine.includes(key));assert.match(await (await visit('/client-session.js',{headers:{cookie}})).text(),/"ai":false/)
 }
 // A fresh server instance knows guests too.
 assert.equal(await reachAs(sam,'/api/vault',createApp({worker,bucket,secret,accounts})),200)
 const id=JSON.parse(bucket.data.get('access/invites').raw).people[0].name,hash=JSON.parse(bucket.data.get('access/invites').raw).people[0].hash
 // Strangers must not be able to spend the storage allowance.
 {
  let reads=0
  const counted=createApp({worker,bucket:{...bucket,get:k=>{reads++;return bucket.get(k)}},secret,accounts}),fake=o=>'__Host-kolone='+Buffer.from(JSON.stringify(o)).toString('base64url')+'.x'
  const {createHmac}=await import('node:crypto'),parts=JSON.parse(Buffer.from(sam.split('=')[1].split('.')[0],'base64url'))
  for(let i=0;i<30;i++)for(const u of [{u:id,p:'x'},{u:'guest-0123456789abcdef',i:Date.now()},{...parts,u:'guest-0123456789abcdef'},{...parts,o:1}])for(const path of ['/api/vault','/','/client-session.js'])assert.notEqual(await reachAs(fake(u),path,counted),200)
  assert.equal(reads,1,'forged cookies share one read')
  for(let i=0;i<40;i++)await visit('/signup',{method:'POST',headers:{origin:O,'x-real-ip':'6.6.6.'+i},body:'code='+newCode()},counted)
  assert.equal(reads,13,'wrong codes stop costing reads')
  assert.equal((await enterAs(first,counted))[0],303,'people already invited still get in')
  // Guest cookies from before the proof work, and are replaced at once.
  const oldBody=Buffer.from(JSON.stringify({u:id,i:Date.now(),o:Date.now(),s:'older'})).toString('base64url'),old='__Host-kolone='+oldBody+'.'+createHmac('sha256',secret+':'+hash).update(oldBody).digest('base64url')
  const swap=await visit('/api/vault',{headers:{cookie:old}});assert.equal(swap.status,200)
  const fresh=swap.headers.get('set-cookie').split(';')[0];assert.equal(await reachAs(fresh),200)
  assert(!(await visit('/api/vault',{headers:{cookie:fresh}})).headers.get('set-cookie'),'replaced once')
 }
 const second=codeIn(await (await ask({action:'renew',name:id})).text())
 assert.equal(await reachAs(sam),401,'a new link ends old sessions')
 assert.equal((await enterAs(first))[0],401)
 const [,again]=await enterAs(second);assert.equal(await reachAs(again),200)
 // Removing someone asks first, then erases everything they saved and nobody else's.
 {
  const full=createApp({worker,internal,bucket,secret,accounts}),send=form=>visit('/invites',{method:'POST',headers:owner,body:new URLSearchParams(form)},full),theirs=()=>[...bucket.data.keys()].filter(k=>k.includes(id))
  await save(id,good);await save(id,blank)
  const shot=new Uint8Array(4*36);for(let i=0;i<4;i++){shot[i*36+3]=32;shot.set([255,216,255],i*36+4)}
  const tag=(await (await as(id,'/client-session.js')).text()).match(/"id":"(\w+)"/)[1]
  assert.equal((await as(id,'/bottle/472/128',{method:'POST',body:shot,headers:{'x-accord':'photo','x-kolone-account':tag}})).status,200)
  assert(theirs().some(k=>k.endsWith('/history'))&&theirs().filter(k=>k.includes('/photos/')).length===4)
  const kept=[...bucket.data.keys()].filter(k=>!k.includes(id)),before=theirs().length
  const sure=await (await send({action:'remove',name:id})).text()
  assert(sure.includes('Remove and erase')&&!sure.includes('<b>'));assert.equal(theirs().length,before,'nothing goes before the yes')
  assert.equal(await reachAs(again),200)
  for(const name of ['ann','guest-0123456789abcdef'])assert.equal((await send({action:'remove',confirm:'yes',name})).status,400)
  assert(bucket.data.has('collections/ann/current'))
  // Storage fails halfway: they stay on the list, so it can be tried again.
  const quiet=console.error;console.error=()=>{}
  const shaky=createApp({worker,internal,bucket:{...bucket,delete:()=>Promise.reject(Error('down'))},secret,accounts})
  assert.equal((await visit('/invites',{method:'POST',headers:owner,body:new URLSearchParams({action:'remove',confirm:'yes',name:id})},shaky)).status,500)
  console.error=quiet
  assert(bucket.data.get('access/invites').raw.includes(id))
  assert.equal((await send({action:'remove',confirm:'yes',name:id})).status,200)
  assert.deepEqual(theirs(),[],'nothing of theirs is left');assert(!bucket.data.get('access/invites').raw.includes(id))
  assert.deepEqual([...bucket.data.keys()].filter(k=>!k.includes(id)).sort(),kept.sort(),'nobody else is touched')
 }
 assert.equal(await reachAs(again),401);assert.equal((await enterAs(second))[0],401)
 // Storage trouble never locks out configured accounts or lets a guest in.
 const broken=createApp({worker,bucket:{...bucket,get:k=>k==='access/invites'?Promise.reject(Error('down')):bucket.get(k)},secret,accounts})
 assert.equal(await reachAs(cookie,'/api/vault',broken),200);assert.equal(await reachAs(again,'/api/vault',broken),500)
 console.log('Invites, new links, removal and owner checks passed')
}
const [body,mac]=cookie.split('=')[1].split('.')
const swapped=Buffer.from(Buffer.from(body,'base64url').toString().replace('ann','bob')).toString('base64url')
assert.equal((await visit('/api/vault',{headers:{cookie:'__Host-kolone='+swapped+'.'+mac}})).status,401)
const changed=createApp({worker,bucket,secret,accounts:'ann:'+hashCode('ann',newCode())})
assert.equal((await visit('/api/vault',{headers:{cookie}},changed)).status,401,'new code ends old sessions')
assert.match((await visit('/',{headers:{cookie}})).headers.get('content-security-policy'),/connect-src 'self'/)
assert.match((await visit('/',{headers:{cookie}})).headers.get('permissions-policy'),/camera=\(self\), microphone=\(\)/)
// Signing out ends the session itself, along with renewed copies of it.
const enter=async()=>(await login(code)).headers.get('set-cookie').split(';')[0]
const reach=async(c,path='/api/vault',target=app)=>(await visit(path,{headers:{cookie:c}},target)).status
const leave=(c,scope='',origin=O)=>visit('/logout',{method:'POST',headers:{cookie:c,origin},body:'scope='+scope})
const phone=await enter(),laptop=await enter()
minutes(8*24*60)
const renewedPhone=(await visit('/',{headers:{cookie:phone}})).headers.get('set-cookie').split(';')[0]
assert.notEqual(renewedPhone,phone)
assert.equal((await leave(phone,'','https://evil.test')).status,403)
assert.equal(await reach(phone),200)
assert.equal((await leave(phone)).status,303)
for(const c of [phone,renewedPhone])assert.equal(await reach(c),401)
assert.equal(await reach(laptop),200,'other devices stay signed in')
const elsewhere=createApp({worker,bucket,secret,accounts})
assert.equal(await reach(laptop,'/app.js',elsewhere),200)
await leave(laptop,'all')
for(const c of [cookie,laptop])assert.equal(await reach(c,'/api/vault',elsewhere),401)
minutes(2)
assert.equal(await reach(laptop,'/app.js',elsewhere),401)
minutes(1)
const back=await enter()
assert.equal(await reach(back),200,'signing in again works')
// Cookies from before this change still work, and can be ended.
const oldBody=Buffer.from(JSON.stringify({u:'ann',i:Date.now()})).toString('base64url')
const oldMac=(await import('node:crypto')).createHmac('sha256',secret+':'+hashCode('ann',code)).update(oldBody).digest('base64url')
const older='__Host-kolone='+oldBody+'.'+oldMac
assert.equal(await reach(older),200)
await leave(older)
assert.equal(await reach(older),401)
const down=createApp({worker,bucket:{get(){throw Error('down')}},secret,accounts})
assert.equal(await reach(back,'/api/vault',down),500,'unknown state is refused')
minutes(20)
let busy=0
for(let i=0;i<70;i++)busy+=(await visit('/login',{method:'POST',headers:{origin:O,'x-real-ip':'9.9.9.'+i},body:'code='+newCode()})).status===429
assert.equal(busy,58,'hashing and unknown codes are capped across visitors')
minutes(20)
let spread
for(let i=0;i<25;i++)spread=(await visit('/login',{method:'POST',headers:{origin:O,'x-real-ip':'2001:db8:1:2:'+i+'::1'},body:'code=x'})).status
assert.equal(spread,429)
minutes(91*24*60)
assert.equal((await visit('/api/vault',{headers:{cookie:back}})).status,401)
let stopped
for(let i=0;i<25;i++)stopped=(await login('WRONG')).status
assert.equal(stopped,429)
for(const broken of [{secret:'short',accounts},{secret,accounts:''},{secret,accounts:'bad'}])assert.equal((await visit('/',{},createApp({worker,bucket,...broken}))).status,503)
const missing=await visit('/nope',{headers:{accept:'text/html'}})
assert(missing.status===401&&/text\/plain/.test(missing.headers.get('content-type')),'errors must not download')
console.error=quiet
console.log('Sign-in, forged sessions, expiry, lockout and closed defaults passed')

// Correcting a supplemental scent survives the next build.
const dir=fs.mkdtempSync(join(os.tmpdir(),'kolone-patch-'))
try{
 for(const k of ['public','catalog','scripts','package.json'])fs.cpSync(k,join(dir,k),{recursive:true})
 const row=JSON.parse(fs.readFileSync('.compiled/data/'+105520%128+'.json'))['105520'].slice(0,12)
 row[0]='Corrected Name'
 fs.writeFileSync(join(dir,'patch.json'),JSON.stringify({source:'test',rightsReference:'test',records:[row]}))
 const run=(...args)=>execFileSync(process.execPath,args,{cwd:dir})
 run('scripts/catalog-update.mjs','patch.json','--apply');run('scripts/compile.mjs')
 const [,index]=JSON.parse(fs.readFileSync(join(dir,'.compiled/data/index.json')))
 assert.equal(index.length,JSON.parse(fs.readFileSync('.compiled/data/index.json'))[1].length)
 assert.equal(index.find(r=>r[0]==='105520')[1],'Corrected Name')
}finally{fs.rmSync(dir,{recursive:true})}
console.log('Supplemental catalog corrections passed')
