import http from 'node:http'
import worker from '../dist/server/index.js'
const storage=new Map(),env={BUCKET:{async get(k){return storage.get(k)},async put(k,v,opt){storage.set(k,{body:v,json:async()=>JSON.parse(v),...opt})},async head(k){return storage.has(k)}}}
const port=process.env.PORT||process.argv[process.argv.indexOf('--port')+1]||4173
http.createServer(async(req,res)=>{
 try{
 const input=new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,...req.method==='POST'?{body:req,duplex:'half'}:{}})
 const result=await worker.fetch(input,env,{waitUntil(){}})
 res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()))
 }catch{res.writeHead(500);res.end()}
}).listen(Number(port)||4173,'0.0.0.0')
