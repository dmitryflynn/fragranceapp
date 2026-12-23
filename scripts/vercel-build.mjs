// Writes Vercel Build Output. Everything goes through one function, so no
// catalog file is reachable without signing in.
import './build.mjs'
import fs from 'node:fs'
import {build} from 'esbuild'
import {blobBucket,checkBucket} from '../vercel/storage.mjs'
const out='.vercel/output',fn=out+'/functions/index.func'
fs.rmSync(out,{recursive:true,force:true})
fs.mkdirSync(fn,{recursive:true})
fs.mkdirSync(out+'/static',{recursive:true})
await build({entryPoints:['vercel/index.mjs'],outfile:fn+'/index.mjs',bundle:true,platform:'node',format:'esm',target:'node24',external:['./worker.mjs'],banner:{js:"import {createRequire} from 'node:module';const require=createRequire(import.meta.url);"}})
fs.copyFileSync('dist/vercel/worker.mjs',fn+'/worker.mjs')
fs.writeFileSync(fn+'/package.json','{"type":"module"}')
fs.writeFileSync(fn+'/.vc-config.json',JSON.stringify({runtime:'nodejs24.x',handler:'index.mjs',launcherType:'Nodejs',shouldAddHelpers:false,supportsResponseStreaming:true,maxDuration:30}))
fs.writeFileSync(out+'/config.json',JSON.stringify({version:3,routes:[{src:'/.*',dest:'/index'}]}))
if(process.env.VERCEL&&(process.env.BLOB_READ_WRITE_TOKEN||process.env.BLOB_STORE_ID)){
 await checkBucket(blobBucket())
 console.log('Live storage check passed')
}else console.log('Live storage check skipped, no store is connected')
