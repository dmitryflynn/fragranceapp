self.addEventListener("install",e=>e.waitUntil(self.skipWaiting()))
const version='kolone-__BUILD__'
const shell=['/','/app.js','/model.js','/vault.js','/intelligence.js','/experience.js','/search.js','/dock.js','/gsap.min.js','/photos.js','/identity.js','/ingredients.js','/collector.js','/marks.js','/studio.js','/rotation.js','/detail.js','/dm.woff2','/news.woff2','/mobile.css','/brand.css','/collector.css','/studio.css','/detail.css','/finish.css','/icon.svg','/icon.png','/app.webmanifest']
self.oninstall=e=>e.waitUntil(caches.open(version).then(c=>c.addAll(shell)))
self.onactivate=e=>e.waitUntil((async()=>{
 for(let key of await caches.keys())if(key.startsWith('kolone-')&&key!==version)await caches.delete(key)
 await self.clients.claim()
})())
self.onfetch=e=>{
 const url=new URL(e.request.url)
 if(url.origin!==location.origin||e.request.method!=='GET')return
 const path=url.pathname
 if(!shell.includes(path)&&!/^\/(data|marks|botanicals)\//.test(path))return
 e.respondWith((async()=>{
 const cache=await caches.open(version)
 const hit=await cache.match(path)
 if(hit&&shell.includes(path))return hit
 try{
 const r=await fetch(e.request)
 if(r.ok&&!r.redirected&&!/no-store/.test(r.headers.get('cache-control')||'')){
 try{await cache.put(path,r.clone())}catch{}
 }
 return r
 }catch{return hit||Response.error()}
 })())
}
