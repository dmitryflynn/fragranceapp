import {Readable} from 'node:stream'
import {pipeline} from 'node:stream/promises'
import {createApp} from './app.mjs'
import {blobBucket} from './storage.mjs'
import worker,{internal} from './worker.mjs'
import site from '../site/index.html'
const stored=process.env.BLOB_READ_WRITE_TOKEN||process.env.BLOB_STORE_ID
const app=createApp({site,worker,internal,bucket:stored?blobBucket():null,secret:process.env.KOLONE_SECRET,accounts:process.env.KOLONE_ACCOUNTS,ai:{key:process.env.NVIDIA_API_KEY?.trim(),env:process.env},plans:{google:{id:process.env.GOOGLE_CLIENT_ID?.trim(),secret:process.env.GOOGLE_CLIENT_SECRET?.trim()}}})
export default async function handler(req,res){
 const headers=new Headers()
 for(const [k,v] of Object.entries(req.headers))if(!k.startsWith(':'))headers.set(k,Array.isArray(v)?v.join(', '):v)
 const body=['GET','HEAD'].includes(req.method)?undefined:Readable.toWeb(req)
 const result=await app(new Request('https://'+req.headers.host+req.url,{method:req.method,headers,body,duplex:'half'}))
 const cookies=result.headers.getSetCookie()
 res.statusCode=result.status
 for(const [k,v] of result.headers)if(k!=='set-cookie')res.setHeader(k,v)
 if(cookies.length)res.setHeader('Set-Cookie',cookies)
 if(!result.body||req.method==='HEAD')return res.end()
 try{await pipeline(Readable.fromWeb(result.body),res)}catch{res.destroy()}
}
