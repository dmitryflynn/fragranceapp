import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve('dist');
const port=Number(process.env.PORT ?? 8087);
// Loopback by default. Set HOST=0.0.0.0 only to review the built app from another machine.
const host=process.env.HOST??'127.0.0.1';
const mime={'.js':'text/javascript','.html':'text/html','.png':'image/png','.json':'application/json','.ico':'image/x-icon','.css':'text/css','.glb':'model/gltf-binary','.ttf':'font/ttf','.woff':'font/woff','.woff2':'font/woff2'};
http.createServer(async(req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  let file=path.resolve(root,'.'+pathname);
  if(!file.startsWith(root+path.sep)&&file!==root){res.writeHead(403);res.end();return;}
  let body;
  try{body=await fs.readFile(file);}catch{
   if(path.extname(pathname)){res.writeHead(404);res.end('Not found');return;}
   file=path.join(root,'index.html');body=await fs.readFile(file);
  }
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]??'application/octet-stream','Cache-Control':'no-cache'});res.end(body);
 }catch{res.writeHead(500);res.end('Preview unavailable');}
}).listen(port,host,()=>console.log(`Scent Library preview: http://${host}:${port}`));
