import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
const root=path.resolve('dist');
async function files(dir){let result=[];for(const entry of await fs.readdir(dir,{withFileTypes:true})){const p=path.join(dir,entry.name);if(entry.isDirectory())result.push(...await files(p));else if(entry.name!=='sw.js')result.push('/'+path.relative(root,p).replaceAll('\\','/'));}return result;}
const urls=(await files(root)).sort();
const digest=crypto.createHash('sha256');
for(const url of urls){digest.update(url);digest.update(await fs.readFile(path.join(root,url.slice(1))));}
const version=digest.digest('hex').slice(0,12);
const code=`const NAME='scent-shell-${version}';const FILES=${JSON.stringify(urls)};
self.addEventListener('install',e=>e.waitUntil(caches.open(NAME).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('scent-shell-')&&k!==NAME).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin)return;if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).catch(()=>caches.match('/index.html')));return;}if(FILES.includes(u.pathname))e.respondWith(caches.open(NAME).then(c=>c.match(u.pathname).then(hit=>hit||fetch(e.request))));});`;
await fs.writeFile(path.join(root,'sw.js'),code);
console.log(`Offline app shell: ${urls.length} static files. User and auth requests are never cached.`);
