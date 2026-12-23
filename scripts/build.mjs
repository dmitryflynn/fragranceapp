import './compile.mjs'
import './frequency.mjs'
import {createHash} from "node:crypto"
import fs from 'node:fs'
import {gzipSync} from 'node:zlib'
let files={}
for(let key of fs.readdirSync('public',{recursive:true})){
 let path=(key.startsWith('data/')?'.compiled/':'public/')+key
 if(!fs.statSync(path).isFile())continue
 let type={html:'text/html; charset=utf-8',css:'text/css',js:'application/javascript',json:'application/json',webmanifest:'application/manifest+json',svg:'image/svg+xml',webp:'image/webp',png:'image/png',woff2:'font/woff2',txt:'text/plain'}[key.split('.').pop()]
 if(!type)throw Error(key)
 files['/'+key]=[type,gzipSync(fs.readFileSync(path),{level:9}).toString('base64')]
}
const version=createHash("sha256").update(JSON.stringify(files)).digest("hex").slice(0,16)
files["/sw.js"][1]=gzipSync(fs.readFileSync("public/sw.js","utf8").replace("__BUILD__",version)).toString("base64")
let ids=JSON.parse(fs.readFileSync('.compiled/data/index.json'))[1].map(x=>x[0])
fs.mkdirSync('dist/server',{recursive:true})
fs.mkdirSync('dist/.openai',{recursive:true})
fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json')
const search=fs.readFileSync('public/search.js','utf8').split('\nonmessage=')[0].replace("importScripts('frequency.js','model.js')",()=>fs.readFileSync('public/frequency.js','utf8')+'\n'+fs.readFileSync('public/model.js','utf8')).replace("fetch('data/index.json')","asset('/data/index.json')")
const vaultSource=fs.readFileSync('public/vault.js','utf8')
const validation=vaultSource.slice(vaultSource.indexOf('function validState('),vaultSource.indexOf('let lastLocal'))
const ingredientIds=Object.values(JSON.parse(fs.readFileSync('public/note-images.js','utf8').split('noteImages=')[1]))
const backend=['const ingredients=new Set('+JSON.stringify([...new Set(ingredientIds)])+')',search,validation,fs.readFileSync('worker/sync.js','utf8'),fs.readFileSync('worker/index.js','utf8')].join('\n')
fs.writeFileSync('dist/server/index.js','const files='+JSON.stringify(files)+';const valid=new Set('+JSON.stringify(ids)+');\n'+backend)
