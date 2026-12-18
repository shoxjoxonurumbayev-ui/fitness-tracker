const CACHE = "fitness-v8";
const FILES = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== "fit-state").map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match("./index.html"))));
});
const sleep = ms => new Promise(r => setTimeout(r, ms));
let schedId = 0;
async function post(msg){ const cl = await self.clients.matchAll({type:"window",includeUncontrolled:true}); cl.forEach(c => c.postMessage(msg)); return cl; }
async function savePending(d){ try{ const c = await caches.open("fit-state"); const r = await c.match("/pending-done"); const L = r ? await r.json() : [];
  L.push({id:d.id,i:d.i,day:d.day,variant:d.variant}); await c.put("/pending-done", new Response(JSON.stringify(L))); }catch(e){} }
async function chain(d){
  const q = d.q || [], my = ++schedId, rest = d.rest || 90;
  if (!q.length){ const f = d.fin || {title:"🎉 Силовая закончена!",opt:{tag:"rest"}}; await self.registration.showNotification(f.title, f.opt); return; }
  await self.registration.showNotification("⏱ Отдых " + rest + " сек", {body:"Дальше: " + q[0].title.replace("⏱ Отдых окончен · ",""), tag:"rest", silent:true, icon:"icon-192.png"});
  await sleep(rest * 1000);
  if (my !== schedId) return;
  const n = q[0], data = Object.assign({}, n.opt.data, {q:q.slice(1), fin:d.fin}), opt = Object.assign({}, n.opt, {data});
  try{ if (n.anim){ const r = await (await caches.open("fit-state")).match("/frame/" + n.anim);
    if (r){ const u = new Uint8Array(await r.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); opt.image = "data:image/png;base64," + btoa(s); } } }catch(e){}
  await self.registration.showNotification(n.title, opt);
}
self.addEventListener("notificationclick", e => {
  const act = e.action || "open", data = e.notification.data || null;
  e.notification.close();
  if (act === "done" && data){
    e.waitUntil((async () => { await savePending(data); await post({act:"done2", data}); await chain(data); })());
    return;
  }
  e.waitUntil((async () => { const cl = await post({act, data}); if (cl[0] && cl[0].focus) return cl[0].focus(); return self.clients.openWindow("./"); })());
});
self.addEventListener("message", e => {
  const m = e.data || {};
  if (m.act === "schedule" && m.n){
    const my = ++schedId;
    e.waitUntil((async () => { await sleep(m.sec * 1000); if (my !== schedId) return; await self.registration.showNotification(m.n.title, m.n.opt); })());
  }
  if (m.act === "cancel") schedId++;
});
