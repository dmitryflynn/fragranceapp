self.addEventListener("install",e=>e.waitUntil(self.skipWaiting()))
const version='kolone-__BUILD__'
const offlineName='kolone.catalog.v1',indexPath='/data/index.json'
const shell=['/app.js','/frequency.js','/model.js','/stock.js','/vault.js','/intelligence.js','/experience.js','/search.js','/dock.js','/gsap.min.js','/photos.js','/cutout.js','/identity.js','/note-images.js','/ingredients.js','/collector.js','/brand-marks.js','/marks.js','/studio.js','/rotation.js','/detail.js','/dm.woff2','/news.woff2','/mobile.css','/brand.css','/collector.css','/studio.css','/detail.css','/finish.css','/icon.svg','/icon.png','/app.webmanifest']
self.oninstall=e=>e.waitUntil(caches.open(version).then(c=>c.addAll(shell)))
self.onactivate=e=>e.waitUntil((async()=>{
 const offline=await caches.open(offlineName)
 for(const key of await caches.keys()){
  if(!key.startsWith('kolone-')||key===version)continue
  const old=await caches.open(key)
  const legacy=await old.match(indexPath)
  if(legacy&&!(await offline.match(indexPath)))await offline.put(indexPath,legacy)
  await caches.delete(key)
 }
 await self.clients.claim()
})())
self.onfetch=e=>{
 const url=new URL(e.request.url)
 if(url.origin!==location.origin||e.request.method!=='GET')return
 const path=url.pathname
 if(!shell.includes(path)&&!/^\/(data|marks|botanicals)\//.test(path))return
 e.respondWith((async()=>{
 const cache=await caches.open(path===indexPath?offlineName:version)
 const hit=await cache.match(path)
 // Revalidate scripts and styles together with the authenticated document.
 if(hit&&shell.includes(path)&&!/[.](js|css)$/.test(path))return hit
 if(path===indexPath&&e.request.cache==='reload')return fetch(e.request)
 try{
 const r=await fetch(e.request)
 if(r.status>=500&&hit)return hit
 if(r.ok&&!r.redirected&&!/no-store/.test(r.headers.get('cache-control')||'')){
 try{await cache.put(path,r.clone())}catch{}
 }
 return r
 }catch{return hit||Response.error()}
 })())
}
