import './compile.mjs'
import './frequency.mjs'
import {createHash} from "node:crypto"
import fs from 'node:fs'
import {gzipSync} from 'node:zlib'
import {appPolicy} from '../vercel/policy.mjs'
let files={}
function packed(type,bytes){return [type,gzipSync(bytes,{level:9}).toString('base64'),'"'+createHash('sha256').update(bytes).digest('hex').slice(0,20)+'"']}
// Fail the build if the shared source moved, instead of shipping a broken backend.
function swap(text,from,to){
 if(text.split(from).length!==2)throw Error('Expected once in shared source: '+from)
 return text.replace(from,()=>to)
}
for(let key of [...fs.readdirSync('public',{recursive:true}),...fs.readdirSync('.compiled/data').map(f=>'data/'+f)]){
 let path=(key.startsWith('data/')?'.compiled/':'public/')+key
 if(!fs.statSync(path).isFile())continue
 let type={html:'text/html; charset=utf-8',css:'text/css',js:'application/javascript',json:'application/json',webmanifest:'application/manifest+json',svg:'image/svg+xml',webp:'image/webp',png:'image/png',woff2:'font/woff2',txt:'text/plain'}[key.split('.').pop()]
 if(!type)throw Error(key)
 files['/'+key]=packed(type,fs.readFileSync(path))
}
const version=createHash("sha256").update(JSON.stringify(files)+appPolicy).digest("hex").slice(0,16)
files["/sw.js"]=packed(files["/sw.js"][0],Buffer.from(swap(fs.readFileSync("public/sw.js","utf8"),"__BUILD__",version)))
let ids=JSON.parse(fs.readFileSync('.compiled/data/index.json'))[1].map(x=>x[0])
fs.mkdirSync('dist/server',{recursive:true})
fs.mkdirSync('dist/.openai',{recursive:true})
fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json')
const read=name=>fs.readFileSync(name,'utf8')
let search=swap(read('public/search.js'),'\nonmessage=async({data})=>postMessage(await queryCatalog(data))','')
search=swap(search,"importScripts('frequency.js','model.js')",read('public/frequency.js')+'\n'+read('public/model.js'))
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
const known=new Set(ids),approved=JSON.parse(read('library/photos.json'))
for(const [id,[from,url]] of Object.entries(approved.photos))if(!known.has(id)||!approved.sources[from]?.terms||!url.startsWith('https://')||/fimgs|fragrantica/i.test(url))throw Error('Bad approved photo for '+id)
const backend=['const approvedPhotos=new Map('+JSON.stringify(Object.entries(approved.photos).map(([id,[,url]])=>[id,url]))+')','const storeArt=new Map('+JSON.stringify(storePaths)+')','const brandArt=new Set('+JSON.stringify([...new Set(brandIds)])+')','const ingredients=new Set('+JSON.stringify([...new Set(ingredientIds)])+')',search,validation,read('worker/sync.js'),read('worker/account.js'),read('worker/index.js')].join('\n')
const bundle=gateway=>'const trustGateway='+gateway+',files='+JSON.stringify(files)+';const valid=new Set('+JSON.stringify(ids)+');\n'+backend
// Only the Sites build runs behind a gateway that sets the identity header.
fs.writeFileSync('dist/server/index.js',bundle(true))
fs.mkdirSync('dist/vercel',{recursive:true})
fs.writeFileSync('dist/vercel/worker.mjs',bundle(false))
