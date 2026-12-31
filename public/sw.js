self.addEventListener("install",e=>e.waitUntil(self.skipWaiting()))
const version='kolone-__BUILD__'
const offlineName='kolone.catalog.v1',indexPath='/data/index.json'
const shell=['/app.js','/frequency.js','/model.js','/stock.js','/vault.js','/intelligence.js','/experience.js','/search.js','/houses.js','/dock.js','/photos.js','/cutout.js','/identity.js','/note-images.js','/ingredients.js','/collector.js','/brand-marks.js','/marks.js','/studio.js','/rotation.js','/surface.js','/sea.js','/sea-scenes.js','/sea-day.webp','/sea-rain.webp','/sea-dusk.webp','/tools.js','/habits.js','/weather.js','/calendar.js','/gaps.js','/recap.js','/friends.js','/discover.js','/moment.js','/log.js','/scentmap.js','/premium.js','/advisor.js','/memories.js','/install.js','/detail.js','/dm.woff2','/news.woff2','/mobile.css','/brand.css','/collector.css','/studio.css','/detail.css','/finish.css','/premium.css','/calm.css','/icon.svg','/icon.png','/app.webmanifest']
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
// A reminder from our server. The text comes from the encrypted message, and the
// address is limited to this site, so a bad message cannot open anything else.
self.addEventListener('push',e=>{
 let m={}
 try{m=e.data.json()}catch{}
 e.waitUntil(self.registration.showNotification(String(m.title||'KOLONE').slice(0,120),{body:String(m.body||'').slice(0,240),tag:String(m.tag||'kolone'),icon:'/icon.png',badge:'/icon.png',data:{url:m.url}}))
})
self.addEventListener('notificationclick',e=>{
 e.notification.close()
 let url=new URL('/',location.origin)
 try{const to=new URL(e.notification.data?.url||'/',location.origin);if(to.origin===location.origin)url=to}catch{}
 e.waitUntil((async()=>{
  // Reuse an open window. Two would fight over the same saved collection.
  const [open]=await self.clients.matchAll({type:'window',includeUncontrolled:true})
  if(!open)return self.clients.openWindow(url.href)
  await open.focus()
  open.postMessage({kolone:'open',url:url.href})
 })())
})
// The camera tracker is big and its address holds its version. It is kept once it has been
// used, through every release, until a newer version replaces it.
async function tracker(request,path){
 const cache=await caches.open('body-tracker'),hit=await cache.match(path)
 if(hit)return hit
 const r=await fetch(request)
 if(r.status===200){
  const folder=path.slice(0,path.lastIndexOf('/')+1)
  try{
   for(const old of await cache.keys())if(!new URL(old.url).pathname.startsWith(folder))await cache.delete(old)
   cache.put(path,r.clone()).catch(()=>{})
  }catch{}
 }
 return r
}
self.onfetch=e=>{
 const url=new URL(e.request.url)
 if(url.origin!==location.origin||e.request.method!=='GET')return
 const path=url.pathname
 if(path.startsWith('/body/'))return e.respondWith(tracker(e.request,path))
 if(!shell.includes(path)&&!/^\/((data|marks|botanicals)\/|sea-|body(-worker)?\.js$)/.test(path))return
 e.respondWith((async()=>{
 const cache=await caches.open(path===indexPath?offlineName:version)
 const hit=await cache.match(path)
 // These are named after what is in them, so a saved one is always right.
 if(hit&&/-[0-9a-f]{16}\.(js|css)$/.test(path))return hit
 // Revalidate scripts and styles together with the authenticated document.
 if(hit&&(shell.includes(path)||path.startsWith('/sea-'))&&!/[.](js|css)$/.test(path))return hit
 // Each release has its own cache, named after everything in it, so a saved catalog page can't
 // be out of date. Opening a scent then doesn't wait for the network.
 if(hit&&path!==indexPath&&path.startsWith('/data/'))return hit
 if(path===indexPath&&e.request.cache==='reload')return fetch(e.request)
 try{
 // The browser may hold a data file from the last release for an hour. Check, or this
 // release would keep the old one for good.
 const r=await (path.startsWith('/data/')?fetch(e.request,{cache:'no-cache'}):fetch(e.request))
 if(r.status>=500&&hit)return hit
 if(r.ok&&!r.redirected&&!/no-store/.test(r.headers.get('cache-control')||'')){
 try{await cache.put(path,r.clone())}catch{}
 }
 return r
 }catch{return hit||Response.error()}
 })())
}
