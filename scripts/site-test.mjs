// kolone.app opens the app on a phone and the page about it everywhere else. See SITE.md.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {memoryBucket} from './memory-bucket.mjs'
import worker,{internal} from '../dist/vercel/worker.mjs'
import {createApp} from '../vercel/app.mjs'
import {newCode,hashCode} from '../vercel/session.mjs'
const O='https://kolone.test',site=fs.readFileSync('site/index.html','utf8'),code=newCode()
const app=createApp({site,worker,internal,bucket:memoryBucket(),secret:'s'.repeat(40),accounts:'dima:'+hashCode('dima',code)})
const ua={iphone:'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1',android:'Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',mac:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',tablet:'Mozilla/5.0 (Linux; Android 16; SM-X910) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'}
const go=(who,path,o={})=>app(new Request(O+path,{...o,headers:{'user-agent':ua[who],...o.headers}}))
const sign=who=>go(who,'/login',{method:'POST',body:new URLSearchParams({code}),headers:{origin:O,'content-type':'application/x-www-form-urlencoded'}})
// Signed out.
for(const who of ['iphone','android']){const r=await go(who,'/');assert.equal(r.status,303);assert.equal(r.headers.get('location'),'/login')}
for(const who of ['mac','tablet']){
 const r=await go(who,'/');assert.equal(r.status,200);assert((await r.text()).includes('<title>KOLONE. '))
 assert(r.headers.get('vary').includes('User-Agent'),'a shared cache must not mix the two');assert(r.headers.get('content-security-policy').includes("default-src 'self'"))
}
assert.equal((await go('mac','/app')).headers.get('location'),'/login')
assert.equal((await go('mac','/api/vault')).status,401,'the page opens nothing else')
assert.equal((await go('mac','/data/index.json')).status,401)
// Signed in. A computer lands in the app, and can still see the page.
const phone=await sign('iphone'),mac=await sign('mac')
assert.equal(phone.headers.get('location'),'/');assert.equal(mac.headers.get('location'),'/app')
const fake=mac.headers.getSetCookie()[0].split('=')[0]+'='+Buffer.from(JSON.stringify({u:'dima',i:Date.now(),o:1,s:'x',p:'made up'})).toString('base64url')+'.zzzz'
const cookie=mac.headers.getSetCookie()[0].split(';')[0],inside={headers:{cookie}}
const isApp=async r=>{assert.equal(r.status,200);assert((await r.text()).includes('app.webmanifest'))}
await isApp(await go('mac','/app',inside));await isApp(await go('iphone','/',inside));await isApp(await go('iphone','/app',inside))
await isApp(await go('mac','/?wear=472',inside)) // A tapped reminder still opens the app.
assert((await(await go('mac','/',inside)).text()).includes('<html lang=en data-in>'))
assert(!(await(await go('mac','/',{headers:{cookie:fake}})).text()).includes('<html lang=en data-in>'),'a made up cookie changes nothing')
// Everything the page shows exists, and nothing comes from another company.
const files=new Set([...site.matchAll(/\/site\/media\/([\w.-]+)/g)].map(m=>m[1]).filter(f=>f.includes('.')))
// The page asks for its pictures by name while it runs, so they are listed here.
for(const n of ['sky-day','sky-rain','sky-dusk','phone-back','screen-shelf','screen-shelf-bar','screen-rain','screen-rain0','screen-rain-bar','screen-plum','screen-plum0','screen-plum-bar','card1','card2','card3'])files.add(n+'.webp')
// Every bottle's turn is 360 pictures in one stream. Its header says which picture each piece is and how long, and all of that has to add up.
const stage=['amber','rain','plum','moss','ember','rouge','solstice'],sizes=new Set()
for(const n of [...stage,'all','few'])for(const end of n==='few'?['']:['','-s']){
 const f=`turn-${n}${end}.bin`,b=fs.readFileSync('site/media/'+f),z=b.readUInt32LE(0),h=JSON.parse(b.subarray(4,4+z));files.add(f)
 assert.match(h.codec,/^avc1\.[0-9a-f]{6}$/);assert.equal(4+z+h.n.reduce((x,y)=>x+y),b.length);assert.equal(h.k.length,360);assert.equal(h.n.length,360);assert.equal(h.r.length,360);assert.equal(360%h.gop,0)
 assert.deepEqual([...h.k].sort((x,y)=>x-y),h.k.map((_,i)=>i),'every degree once')
 h.k.forEach((k,i)=>{if(k%h.gop===0)assert(h.k.slice(i).every(x=>x>=k),'a group starts fresh');if(k%h.gop%4===0)assert.equal(h.r[i],'1','every fourth picture stands without the ones between')})
 if(stage.includes(n))sizes.add(end+h.w+'x'+h.h)
}
assert.equal(sizes.size,2,'one unpacking chip does all seven, so they must be the same size')
for(const n of [...stage,'all'])files.add(`turn-${n}.webp`)
const pace=/const PACE=\[([\d,]+)\]/.exec(site)[1].split(',').map(Number);assert.equal(pace.length,57);assert.equal(pace[0],0);assert.equal(pace.at(-1),1000);assert(pace.every((x,i)=>!i||x>pace[i-1]))
for(const f of files)assert(fs.existsSync('site/media/'+f),'Missing '+f)
for(const f of fs.readdirSync('site/media'))assert(files.has(f)||f==='DM-LICENSE.txt','Unused '+f)
assert(!/fragrantica|fimgs|perfumenz/i.test(site))
console.log('Marketing page tests passed')
