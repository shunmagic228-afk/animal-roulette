const C='animal-roulette-v10';
const ASSETS=['./','index.html','style.css','app.js','animals.js','manifest.json','icon-180.png','icon-512.png',
 'images/rabbit.webp','images/giraffe.webp','images/bear-single.webp','images/bear-three.webp','images/koala.webp','images/elephant.webp','images/panda.webp','images/lion-family.webp','images/dog.webp','images/fox.webp','images/penguin.webp','images/cat.webp','images/sheep.webp'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
// キャッシュ優先（オフライン・高速）。裏で更新して次回起動時に反映
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(hit=>{
    const net=fetch(e.request).then(r=>{if(r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp))}return r}).catch(()=>hit);
    return hit||net;
  }));
});
