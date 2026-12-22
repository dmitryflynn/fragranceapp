import fs from 'node:fs'
import {gzipSync} from 'node:zlib'
let files={}
for(let key of fs.readdirSync('public',{recursive:true})){
 let path='public/'+key
 if(!fs.statSync(path).isFile())continue
 let type={html:'text/html; charset=utf-8',css:'text/css',js:'application/javascript',json:'application/json',webmanifest:'application/manifest+json',svg:'image/svg+xml',webp:'image/webp',png:'image/png',woff2:'font/woff2',txt:'text/plain'}[key.split('.').pop()]
 if(!type)throw Error(key)
 files['/'+key]=[type,gzipSync(fs.readFileSync(path),{level:9}).toString('base64')]
}
let ids=JSON.parse(fs.readFileSync('public/data/index.json'))[1].map(x=>x[0])
fs.mkdirSync('dist/server',{recursive:true})
fs.mkdirSync('dist/.openai',{recursive:true})
fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json')
fs.writeFileSync('dist/server/index.js','const files='+JSON.stringify(files)+';const valid=new Set('+JSON.stringify(ids)+');\n'+fs.readFileSync('worker/index.js','utf8'))
