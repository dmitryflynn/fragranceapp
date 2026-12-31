// Writes Vercel Build Output. The app goes through one function, so no catalog file is
// reachable without signing in. Only the pictures and film for the public page, in
// site/media, and the open source camera tracker, in body, are plain files that anyone can
// open. The tracker is 25 MB, far too much to carry inside the function.
import './build.mjs'
import fs from 'node:fs'
import {build} from 'esbuild'
import {bodyHeaders} from '../vercel/policy.mjs'
import {jobs} from '../vercel/push.mjs'
import {blobBucket,checkBucket} from '../vercel/storage.mjs'
const out='.vercel/output',fn=out+'/functions/index.func'
fs.rmSync(out,{recursive:true,force:true})
fs.mkdirSync(fn,{recursive:true})
fs.mkdirSync(out+'/static',{recursive:true})
await build({entryPoints:['vercel/index.mjs'],outfile:fn+'/index.mjs',bundle:true,platform:'node',format:'esm',target:'node24',external:['./worker.mjs'],loader:{'.html':'text'},banner:{js:"import {createRequire} from 'node:module';const require=createRequire(import.meta.url);"}})
for(const name of ['worker.mjs','files.bin'])fs.copyFileSync('dist/vercel/'+name,fn+'/'+name)
fs.writeFileSync(fn+'/package.json','{"type":"module"}')
fs.writeFileSync(fn+'/.vc-config.json',JSON.stringify({runtime:'nodejs24.x',handler:'index.mjs',launcherType:'Nodejs',shouldAddHelpers:false,supportsResponseStreaming:true,maxDuration:60}))
fs.cpSync('site/media',out+'/static/site/media',{recursive:true})
fs.cpSync('body',out+'/static/body',{recursive:true})
fs.writeFileSync(out+'/config.json',JSON.stringify({version:3,routes:[
 {src:'^/site/media/[\\w.-]+$',headers:{'Cache-Control':'public, max-age=86400, stale-while-revalidate=604800','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'},continue:true},
 {src:'^/body/[\\w./-]+$',headers:bodyHeaders,continue:true},
 {src:'^/body/[\\w./-]+\\.task$',headers:{'Content-Type':'application/octet-stream'},continue:true},
 {handle:'filesystem'},{src:'/.*',dest:'/index'}],
 // One reminder job per hour of the day. Previews never run them. Without the secret
 // there is no safe address to call, so none are registered.
 crons:process.env.KOLONE_SECRET?.length>=32?jobs(process.env.KOLONE_SECRET):[]}))
if(process.env.VERCEL&&(process.env.BLOB_READ_WRITE_TOKEN||process.env.BLOB_STORE_ID)){
 await checkBucket(blobBucket())
 console.log('Live storage check passed')
}else console.log('Live storage check skipped, no store is connected')
