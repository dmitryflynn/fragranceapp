import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
const root=path.resolve('dist');
const shellStyle='<meta name="theme-color" content="#e9f0f7"/><style data-scent-shell>html,body,#root{background-color:#e9f0f7;color-scheme:light}#scent-boot{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:#e9f0f7}#root:not(:empty)+#scent-boot{display:none}#scent-boot .ring{width:20px;height:20px;border-radius:50%;border:2px solid rgba(79,124,247,.22);border-top-color:#4f7cf7;animation:scent-spin .8s linear infinite}@keyframes scent-spin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){#scent-boot .ring{animation-duration:2s}}:where(a,button,[role="button"],[role="link"],[role="switch"],summary):focus-visible{outline:2px solid #1f5bc4!important;outline-offset:3px}</style>';
const indexPath=path.join(root,'index.html');
const index=await fs.readFile(indexPath,'utf8');
const viewportPattern=/<meta name="viewport" content="([^"]+)"\s*\/>/;
const viewportMatch=index.match(viewportPattern);
if(!viewportMatch)throw new Error('Could not find the web viewport meta tag.');
if(!viewportMatch[1].includes('viewport-fit=cover'))await fs.writeFile(indexPath,index.replace(viewportPattern,`<meta name="viewport" content="${viewportMatch[1]}, viewport-fit=cover" />`));
const withViewport=await fs.readFile(indexPath,'utf8');
if(!withViewport.includes('data-scent-shell'))await fs.writeFile(indexPath,withViewport.replace('<head>',`<head>${shellStyle}`));
const shell=await fs.readFile(indexPath,'utf8');
if(!shell.includes('id="scent-boot"'))await fs.writeFile(indexPath,shell.replace('<div id="root"></div>','<div id="root"></div><div id="scent-boot" role="status" aria-label="Loading Scent Library"><span class="ring"></span></div>'));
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
