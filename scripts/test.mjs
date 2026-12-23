import fs from 'node:fs'
import assert from 'node:assert/strict'
let worker=(await import('data:text/javascript;base64,'+fs.readFileSync('dist/server/index.js').toString('base64'))).default
import {memoryBucket} from './memory-bucket.mjs'
let env={BUCKET:memoryBucket()},db=env.BUCKET.data
let url='https://accord.test',call=(path,opts)=>worker.fetch(new Request(url+path,opts),env,{waitUntil(){}})
for(let path of ['/','/data/index.json','/icon.svg','/photos.js','/cutout.js','/dock.js']){
 let res=await call(path)
 assert.deepEqual(Buffer.from(await res.arrayBuffer()),fs.readFileSync((path.startsWith('/data/')?'.compiled':'public')+(path==='/'?'/index.html':path)))
}
const jpg=Buffer.concat([Buffer.from([255,216,255]),Buffer.alloc(48)])
const len=Buffer.alloc(4);len.writeUInt32BE(jpg.length)
const body=Buffer.concat(Array(4).fill([len,jpg]).flat())
const route='/bottle/9828/1536',headers={'oai-authenticated-user-id':'collector',origin:url,'x-accord':'photo'},opts={method:'POST',headers,body}
assert.equal((await call(route,{...opts,headers:{}})).status,403)
assert.equal((await call(route,{...opts,body:body.slice(3)})).status,415)
assert.equal((await call(route,opts)).status,200)
assert.equal(db.size,5)
for(let size of [128,384,768,1536])assert.deepEqual(Buffer.from(await (await call('/bottle/9828/'+size,{headers})).arrayBuffer()),jpg)
console.log('Asset integrity, upload, read and validation passed with test storage')

const vm=await import('node:vm')
const html=fs.readFileSync('public/index.html','utf8')
const scripts=[...html.matchAll(/<script[^>]* src=([^ >]+)/g)].filter(m=>m[1]!=='client-session.js').map(m=>fs.readFileSync('public/'+m[1],'utf8'))
new vm.Script(scripts.join('\n;\n'))
assert(scripts.at(-1).includes(fs.readFileSync('.compiled/data/featured.json','utf8').trim()))
assert(!html.includes('Loading the fragrance library'))
console.log('Browser script compatibility and embedded Home records passed')
const originalFetch=globalThis.fetch
try{
 // An approved photo is used first, and a borrowed one only if it fails.
 const text=fs.readFileSync('dist/server/index.js','utf8'),slot='const approvedPhotos=new Map('
 const from=text.indexOf(slot),to=text.indexOf(')\n',from),asked=[]
 assert(from>0&&to>from)
 const patched=(await import('data:text/javascript;base64,'+Buffer.from(text.slice(0,from)+slot+'[["9828","https://store.test/a.jpg"],["472","https://store.test/gone.jpg"]]'+text.slice(to)).toString('base64'))).default
 globalThis.fetch=async url=>{asked.push(String(url));return String(url).includes('gone')?new Response('',{status:404}):new Response(jpg,{headers:{'Cache-Control':'no-store'}})}
 const ask=id=>patched.fetch(new Request(url+'/bottle/'+id+'/384'),{BUCKET:memoryBucket()},{waitUntil(){}})
 assert.equal((await ask('9828')).status,200)
 assert.equal((await ask('472')).status,200)
 assert.deepEqual(asked,['https://store.test/a.jpg','https://store.test/gone.jpg','https://fimgs.net/mdimg/perfume-thumbs/375x500.472.jpg'])
 globalThis.fetch=async url=>{
  assert.equal(String(url),'https://fimgs.net/mdimg/sastojci/t.179.jpg')
  return new Response(jpg,{headers:{'Cache-Control':'no-store'}})
 }
 const mango=await call('/ingredient/179')
 assert.equal(mango.headers.get('Cache-Control'),'no-store')
 assert.deepEqual(Buffer.from(await mango.arrayBuffer()),jpg)
 assert.equal((await call('/ingredient/99999999')).status,404)
 globalThis.fetch=async()=>new Response('<html>Error</html>')
 assert.equal((await call('/ingredient/179')).status,404)
 let calls=0
 globalThis.fetch=async url=>{
  calls++
  assert.equal(String(url),'https://fimgs.net/mdimg/dizajneri/m.2190.jpg')
  return new Response(jpg,{headers:{'Cache-Control':'public, max-age=3600'}})
 }
 assert.equal((await call('/brand-art/99999999')).status,404)
 for(let i=0;i<2;i++)assert.deepEqual(Buffer.from(await (await call('/brand-art/2190')).arrayBuffer()),jpg)
 assert.equal(calls,1)
 globalThis.fetch=async url=>{
  assert.match(url,/^https:\/\/www\.perfumenz\.co\.nz\/cdn\/shop\/files\/Sean_John/)
  return new Response(fs.readFileSync('public/icon.png'),{headers:{'Cache-Control':'no-store'}})
 }
 const logo=await call('/brand-art/store/Sean%20John')
 assert.equal(logo.headers.get('content-type'),'image/png')
 assert.equal(logo.headers.get('cache-control'),'no-store')
}finally{globalThis.fetch=originalFetch}
