import http from 'node:http'
import worker from '../dist/server/index.js'
import {memoryBucket} from './memory-bucket.mjs'
const env={BUCKET:memoryBucket(),ACCOUNT:'local-dev'}
const port=process.env.PORT||process.argv[process.argv.indexOf('--port')+1]||4173
http.createServer(async(req,res)=>{
 try{
 const input=new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,...req.method==='POST'?{body:req,duplex:'half'}:{}})
 const result=await worker.fetch(input,env,{waitUntil(){}})
 res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()))
 }catch{res.writeHead(500);res.end()}
}).listen(Number(port)||4173,'127.0.0.1')
