const CACHE = "fitness-v10";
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
const st = () => caches.open("fit-state");
async function getJ(k){ try{ const r = await (await st()).match(k); return r ? await r.json() : null; }catch(e){ return null; } }
async function putJ(k, v){ try{ await (await st()).put(k, new Response(JSON.stringify(v))); }catch(e){} }
async function post(msg){ const cl = await self.clients.matchAll({type:"window",includeUncontrolled:true}); cl.forEach(c => c.postMessage(msg)); return cl; }
const today = () => { const t = new Date(); return t.getFullYear() + "-" + (t.getMonth() + 1) + "-" + t.getDate(); };
const key = d => today() + "|" + d.variant + "|" + d.day + "|" + d.id + "|" + d.i;
async function savePending(d){ const L = (await getJ("/pending-done")) || []; L.push({id:d.id,i:d.i,day:d.day,variant:d.variant}); await putJ("/pending-done", L);
  const D = (await getJ("/done-log")) || []; D.push(key(d)); await putJ("/done-log", D.filter(k => k.startsWith(today() + "|")).slice(-200)); }
async function withImage(n){
  const opt = Object.assign({}, n.opt);
  try{ if (n.anim){ const r = await (await st()).match("/frame/" + n.anim);
    if (r){ const u = new Uint8Array(await r.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); opt.image = "data:image/png;base64," + btoa(s); } } }catch(e){}
  return opt;
}
// следующий подход: по самой свежей очереди со страницы, без уже сделанных
async function nextItem(fallbackQ, fallbackFin){
  const Q = await getJ("/queue"), done = new Set((await getJ("/done-log")) || []);
  let items = Q && Q.items ? Q.items : (fallbackQ || []);
  items = items.filter(n => !(n.opt && n.opt.data && done.has(key(n.opt.data))));
  return {n: items[0] || null, fin: (Q && Q.fin) || fallbackFin};
}
async function showNext(fallbackQ, fallbackFin){
  const {n, fin} = await nextItem(fallbackQ, fallbackFin);
  if (!n){ const f = fin || {title:"🎉 Силовая закончена!",opt:{tag:"rest"}}; await self.registration.showNotification(f.title, f.opt); return; }
  await self.registration.showNotification(n.title, await withImage(n));
}
async function chain(d){
  const my = ++schedId, rest = d.rest || 90;
  const {n} = await nextItem(d.q, d.fin);
  if (!n){ await showNext(d.q, d.fin); return; }
  const ro = {body:"Дальше: " + n.title.replace("⏱ Отдых окончен · ",""), tag:"rest", silent:true, icon:"icon-192.png"};
  if (n.opt && n.opt.data && n.opt.data.i === 0){ const wi = await withImage(n); if (wi.image) ro.image = wi.image; ro.body = "Готовься: " + n.title.replace("⏱ Отдых окончен · ","") + (n.opt.body ? "\n" + n.opt.body : ""); }
  await self.registration.showNotification("⏱ Отдых " + rest + " сек", ro);
  await sleep(rest * 1000);
  if (my !== schedId) return;
  await showNext(d.q, d.fin);
}
self.addEventListener("notificationclick", e => {
  const act = e.action || "open", data = e.notification.data || null;
  if (act === "done" && data){
    e.notification.close();
    e.waitUntil((async () => { await savePending(data); await post({act:"done2", data}); await chain(data); })());
    return;
  }
  // «Открыть» или нажатие на карточку: карточка остаётся, просто открываем трекер
  e.waitUntil((async () => { const cl = await post({act, data}); if (cl[0] && cl[0].focus) return cl[0].focus(); return self.clients.openWindow("./"); })());
});
self.addEventListener("message", e => {
  const m = e.data || {};
  if (m.act === "sync" && m.items){
    e.waitUntil(putJ("/queue", {items:m.items, fin:m.fin, day:m.day, variant:m.variant}));
  }
  if (m.act === "schedule" && m.n){
    const my = ++schedId;
    e.waitUntil((async () => { await sleep(m.sec * 1000); if (my !== schedId) return; await showNext(m.n.opt && m.n.opt.data ? [m.n].concat(m.n.opt.data.q || []) : [m.n], m.n.opt && m.n.opt.data && m.n.opt.data.fin); })());
  }
  if (m.act === "cancel") schedId++;
});
