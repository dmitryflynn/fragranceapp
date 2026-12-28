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
// The scroll shot is one stream. Its header says how long each picture is, and that has to add up. Every eighth picture is there on its own too.
const shots=Number(/COUNT=(\d+)/.exec(site)[1]);for(let k=0;k<shots;k+=8)files.add('s'+String(k).padStart(3,'0')+'.webp')
for(const f of ['shot.bin','shot-small.bin','shot-tall.bin']){
 const b=fs.readFileSync('site/media/'+f),n=b.readUInt32LE(0),h=JSON.parse(b.subarray(4,4+n));files.add(f)
 assert.equal(h.n.length,shots);assert.equal(4+n+h.n.reduce((x,y)=>x+y),b.length);assert.match(h.codec,/^avc1\.6400(28|20)$/)
 // The strip for upright phones also says where in the full picture each one was cut.
 if(f==='shot-tall.bin'){assert.equal(h.x.length,shots);assert(h.x.every(x=>x>=0&&x+h.w<=h.full))}else assert.equal(h.x,undefined)
}
for(const k of /REST=\[([\d,]+)\]/.exec(site)[1].split(',')){assert(k%2===0&&k<shots);files.add('h'+k.padStart(3,'0')+'.webp')}
for(const f of files)assert(fs.existsSync('site/media/'+f),'Missing '+f)
for(const f of fs.readdirSync('site/media'))assert(files.has(f)||f==='DM-LICENSE.txt','Unused '+f)
assert(!/fragrantica|fimgs|perfumenz/i.test(site))
console.log('Marketing page tests passed')
