import http from 'node:http'
import fs from 'node:fs'
import {appPolicy,permissions,bodyHeaders} from '../vercel/policy.mjs'
import worker from '../dist/server/index.js'
import {memoryBucket} from './memory-bucket.mjs'
const env={BUCKET:memoryBucket(),ACCOUNT:'local-dev'}
const port=process.env.PORT||process.argv[process.argv.indexOf('--port')+1]||4173
http.createServer(async(req,res)=>{
 try{
 // Plain files on Vercel, so they are not in the worker.
 const file=req.url.match(/^\/body\/\d+[.\d]*\/([\w-]+\.(js|wasm|task|txt))$/)
 if(file&&fs.existsSync('.'+req.url)){
  res.writeHead(200,{...bodyHeaders,'Content-Type':{js:'application/javascript',wasm:'application/wasm',task:'application/octet-stream',txt:'text/plain'}[file[2]]})
  return fs.createReadStream('.'+req.url).pipe(res)
 }
 const input=new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,...req.method==='POST'?{body:req,duplex:'half'}:{}})
 const result=await worker.fetch(input,env,{waitUntil(){}})
 const page=(result.headers.get('content-type')||'').startsWith('text/html')
 res.writeHead(result.status,{...Object.fromEntries(result.headers),...page?{'Content-Security-Policy':appPolicy,'Permissions-Policy':permissions}:{}});res.end(Buffer.from(await result.arrayBuffer()))
 }catch{res.writeHead(500);res.end()}
}).listen(Number(port)||4173,'127.0.0.1')
