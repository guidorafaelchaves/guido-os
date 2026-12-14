const PREFIX='piuta-rpg-v';
const CACHE=PREFIX+'3';
const SCOPE=new URL(self.registration.scope);
const CORE=['./','./index.html','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png',...Array.from({length:11},(_,i)=>'./app.'+i+'.txt')];
const CORE_URLS=new Set(CORE.map(path=>new URL(path,SCOPE).href));
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>/^piuta-rpg-v\d+$/.test(key)&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  if(event.request.mode==='navigate'&&url.origin===SCOPE.origin&&(url.pathname===SCOPE.pathname||url.pathname===new URL('index.html',SCOPE).pathname)){
    event.respondWith(fetch(event.request).catch(async()=>{const cache=await caches.open(CACHE);return (await cache.match(SCOPE.href))||Response.error();}));
    return;
  }
  if(!CORE_URLS.has(url.href))return;
  event.respondWith(caches.open(CACHE).then(async cache=>(await cache.match(event.request))||fetch(event.request)));
});
