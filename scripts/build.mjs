import './compile.mjs'
import './frequency.mjs'
import {createHash} from "node:crypto"
import fs from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import vm from 'node:vm'
import {appPolicy} from '../vercel/policy.mjs'
import {pack} from './pack.mjs'
import {packGroup,openGroup} from './tables.mjs'
let files={}
function packed(type,bytes){return [type,gzipSync(bytes,{level:9}).toString('base64'),'"'+createHash('sha256').update(bytes).digest('hex').slice(0,20)+'"']}
// Fail the build if the shared source moved, instead of shipping a broken backend.
function swap(text,from,to){
 if(text.split(from).length!==2)throw Error('Expected once in shared source: '+from)
 return text.replace(from,()=>to)
}
const made=fs.readdirSync('.compiled/data',{recursive:true}).filter(f=>/^(brand(s|-\d+)|shop-pages|scents.\d+)\.json$/.test(f)).map(f=>'data/'+f)
if(made.length!==129+1024+1)throw Error('Brand or scent files are missing')
for(let key of [...fs.readdirSync('public',{recursive:true}),...made]){
 let path=(key.startsWith('data/')?'.compiled/':'public/')+key
 if(!fs.statSync(path).isFile())continue
 let type={html:'text/html; charset=utf-8',css:'text/css',js:'application/javascript',json:'application/json',webmanifest:'application/manifest+json',svg:'image/svg+xml',webp:'image/webp',png:'image/png',woff2:'font/woff2',txt:'text/plain'}[key.split('.').pop()]
 if(!type)throw Error(key)
 files['/'+key]=packed(type,fs.readFileSync(path))
}
// Phones get the app as one script and one style sheet. See scripts/pack.mjs.
const app=pack(name=>fs.readFileSync('public/'+name,'utf8'))
for(const [name,text] of Object.entries(app.files))files['/'+name]=packed(name.endsWith('.css')?'text/css':'application/javascript',Buffer.from(text))
files['/index.html']=packed(files['/index.html'][0],Buffer.from(app.html))
const version=createHash("sha256").update(JSON.stringify(files)+appPolicy).digest("hex").slice(0,16)
files["/sw.js"]=packed(files["/sw.js"][0],Buffer.from(swap(app.sw,"__BUILD__",version)))
const index=JSON.parse(fs.readFileSync('.compiled/data/index.json')),ids=fs.readdirSync('.compiled/data/scents').flatMap(f=>Object.keys(JSON.parse(fs.readFileSync('.compiled/data/scents/'+f))))
fs.mkdirSync('dist/server',{recursive:true})
fs.mkdirSync('dist/.openai',{recursive:true})
fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json')
const read=name=>fs.readFileSync(name,'utf8')
let search=swap(read('public/search.js'),'\nonmessage=async({data})=>postMessage(await queryCatalog(data))','')
search=swap(search,"importScripts('frequency.js','model.js','stock.js')",['frequency.js','model.js','stock.js'].map(name=>read('public/'+name)).join('\n'))
search=swap(search,"fetch('data/index.json')","asset(null,null,'/data/index.json')")
// One bad query must not throw away an index that already loaded.
search=swap(search,'catch(e){ready=null;','catch(e){console.error("Catalog query failed",e?.message);if(!rows)ready=null;')
const vaultSource=fs.readFileSync('public/vault.js','utf8')
if(vaultSource.indexOf('function validState(')<0||vaultSource.indexOf('let lastLocal')<0)throw Error('Collection validation not found')
const validation=vaultSource.slice(vaultSource.indexOf('function validState('),vaultSource.indexOf('let lastLocal'))
const ingredientIds=Object.values(JSON.parse(fs.readFileSync('public/note-images.js','utf8').split('noteImages=')[1]))
const brandIds=Object.values(JSON.parse(read('public/brand-marks.js').split('const catalogMarks=')[1])).map(([id])=>id)
const storeMarks=JSON.parse(read('public/marks.js').split('const externalMarks=')[1].split('\n')[0])
const storePaths=Object.entries(storeMarks).map(([name,url])=>{
 if(!url.startsWith('https://www.perfumenz.co.nz/cdn/shop/'))throw Error('Unexpected artwork host')
 return ['/brand-art/store/'+encodeURIComponent(name),url]
})
const shared=['const storeArt=new Map('+JSON.stringify(storePaths)+')','const brandArt=new Set('+JSON.stringify([...new Set(brandIds)])+')','const ingredients=new Set('+JSON.stringify([...new Set(ingredientIds)])+')',search,validation,read('worker/sync.js'),read('worker/account.js'),read('worker/habits.js'),read('worker/friends.js'),read('worker/index.js')].join('\n')
// Ids are one text until a bottle photo asks, because a list this long slows every start.
const bundle=(gateway,files,before='',backend=shared)=>before+'const trustGateway='+gateway+',files='+JSON.stringify(files)+';\nlet validIds;const valid={has:id=>(validIds??=new Set('+JSON.stringify(ids.join())+'.split(","))).has(id)}\n'+backend
// Only the Sites build runs behind a gateway that sets the identity header.
fs.writeFileSync('dist/server/index.js',bundle(true,files))
fs.mkdirSync('dist/vercel',{recursive:true})
// Vercel starts this server again whenever nobody has used it for a while. With 15 MB of
// files inside its code that start was slow, so there they sit beside it and are read one at
// a time.
let at=0
const beside=[],places={}
for(const [path,[type,encoded,etag]] of Object.entries(files)){
 const bytes=Buffer.from(encoded,'base64')
 beside.push(bytes);places[path]=[type,[at,bytes.length],etag];at+=bytes.length
}
// It also gets the catalog in the shape search.js works with, and the tables search.js makes
// from it. See tables.mjs. Phones keep index.json, because a copy they saved long ago has to
// go on working.
const maker=vm.createContext({});vm.runInContext(search,maker)
const columns=vm.runInContext('toColumns',maker)(index);vm.runInContext('openColumns',maker)(columns)
const groups={columns,...vm.runInContext('serverTables()',maker)},groupsAt={}
for(const [name,group] of Object.entries(groups)){
 const {bytes,fields}=packGroup(group),again=openGroup(gunzipSync(bytes),fields)
 const same=(a,b)=>ArrayBuffer.isView(a)?a.length===b.length&&a.every((v,i)=>v===b[i]):typeof a==='string'?a===b:JSON.stringify(a)===JSON.stringify(b)
 for(const key in group)if(!same(group[key],again[key]))throw Error('The server would read another '+name+'.'+key)
 beside.push(bytes);groupsAt[name]=[[at,bytes.length],fields];at+=bytes.length
}
fs.writeFileSync('dist/vercel/files.bin',Buffer.concat(beside))
fs.writeFileSync('dist/vercel/worker.mjs',bundle(false,places,`import {openSync,readSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
const beside=openSync(new URL('./files.bin',import.meta.url))
const fileBytes=([start,length])=>{
 const bytes=new Uint8Array(length)
 for(let done=0;done<length;){const n=readSync(beside,bytes,done,length-done,start+done);if(!n)throw Error('File cut short');done+=n}
 return bytes
}
const tables=${JSON.stringify(groupsAt)}
${openGroup}
const tableGroup=name=>openGroup(gunzipSync(fileBytes(tables[name][0])),tables[name][1])
`,swap(swap(shared," const res=await asset(null,null,'/data/index.json')\n openColumns(toColumns(await res.json()))"," openColumns(tableGroup('columns'))"),'const readyMade={}',`const readyMade={
 titles:()=>tableGroup('titles'),
 seasons:()=>tableGroup('seasons').codes,
 vectors:()=>{const {names,...rest}=tableGroup('vectors');return {keys:new Map(names.map((name,i)=>[name,i])),...rest}},
 labels:()=>tableGroup('labels').lines.split('\\n')
}`)))
