import fs from 'node:fs'
import assert from 'node:assert/strict'
let worker=(await import('data:text/javascript;base64,'+fs.readFileSync('dist/server/index.js').toString('base64'))).default
import {memoryBucket} from './memory-bucket.mjs'
let env={BUCKET:memoryBucket()},db=env.BUCKET.data
let url='https://accord.test',call=(path,opts)=>worker.fetch(new Request(url+path,opts),env,{waitUntil(){}})
for(let path of ['/data/index.json','/icon.svg','/photos.js','/cutout.js','/dock.js']){
 let res=await call(path)
 assert.deepEqual(Buffer.from(await res.arrayBuffer()),fs.readFileSync((path.startsWith('/data/')?'.compiled':'public')+path))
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
 // No picture route leads to Fragrantica any more, and no file of the app names its servers.
 globalThis.fetch=async url=>{throw Error('Asked for '+url)}
 for(const path of ['/ingredient/179','/brand-art/2190','/bottle/472/384'])assert.equal((await call(path,{headers})).status,404,path)
 for(const file of ['public','worker','vercel','scripts/build.mjs'].flatMap(p=>fs.statSync(p).isFile()?[p]:fs.readdirSync(p,{recursive:true}).map(f=>p+'/'+f)).filter(f=>/\.(m?js|html|css|json)$/.test(f)))assert(!/fimgs\.net/.test(fs.readFileSync(file,'utf8')),file)
 globalThis.fetch=async url=>{
  assert.match(url,/^https:\/\/www\.perfumenz\.co\.nz\/cdn\/shop\/files\/Sean_John/)
  return new Response(fs.readFileSync('public/icon.png'),{headers:{'Cache-Control':'no-store'}})
 }
 const logo=await call('/brand-art/store/Sean%20John')
 assert.equal(logo.headers.get('content-type'),'image/png')
 assert.equal(logo.headers.get('cache-control'),'no-store')
}finally{globalThis.fetch=originalFetch}
