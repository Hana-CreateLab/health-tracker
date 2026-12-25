const prefix='hibi-'+self.registration.scope+'-'
const cacheName=prefix+'38'
const files=['./','index.html','style.css','app.mjs','db.mjs','core.mjs','manifest.webmanifest','icon.png','small.png','touch.png']
self.oninstall=e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(files.map(f=>new Request(new URL(f,self.location.href),{cache:'reload'})))))
self.onactivate=e=>e.waitUntil((async()=>{
 for(let k of await caches.keys())if(k.startsWith(prefix)&&k!==cacheName)await caches.delete(k)
 await clients.claim()
})())
self.onfetch=e=>{
 if(e.request.method==='GET'&&files.some(f=>new URL(f,self.location.href).href===e.request.url))
 e.respondWith(caches.open(cacheName).then(async c=>await c.match(e.request)||fetch(e.request)))
}
