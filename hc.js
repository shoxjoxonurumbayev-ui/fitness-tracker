/* ======================= SAMSUNG HEALTH (Galaxy Watch) ======================= */
const HC_APK="https://github.com/shoxjoxonurumbayev-ui/fitness-tracker/releases/download/apk/fitsync.apk";
const HC_INTENT="intent://sync#Intent;scheme=fitsync;package=com.jahon.fitsync;S.browser_fallback_url="+encodeURIComponent(HC_APK)+";end";
const isAndroid=/Android/i.test(navigator.userAgent);
function hcDur(ms){const m=Math.round(ms/60000);return m>=60?Math.floor(m/60)+" ч "+String(m%60).padStart(2,"0")+" мин":m+" мин";}
function hcDay(date){
  const L=((db.hc||{}).s||[]).filter(x=>x.d===date&&x.c!=="walk").sort((a,b)=>a.s-b.s);
  if(!L.length) return null;
  let dur=0,kcal=0,hrW=0,hrT=0,hx=0;
  L.forEach(x=>{const d=x.e-x.s;dur+=d;kcal+=x.k||0;if(x.hr){hrW+=x.hr*d;hrT+=d;}if(x.hx>hx)hx=x.hx;});
  return {L,dur,kcal,hr:hrT?Math.round(hrW/hrT):0,hx};
}
function hcLine(H){
  if(!H) return "";
  const parts=[`⏱ ${hcDur(H.dur)}`];
  if(H.kcal) parts.push(`🔥 ${H.kcal} ккал`);
  if(H.hr) parts.push(`❤️ ср. ${H.hr}${H.hx?" · макс "+H.hx:""}`);
  return `<div class="hcline">⌚ ${parts.join(" · ")}</div><div class="muted" style="font-size:12px">${H.L.map(x=>esc(x.n)+" "+hcDur(x.e-x.s)).join(" + ")}</div>`;
}
function hcHistory(hist){
  const dates=new Set(hist.map(x=>x.date));
  const extra=[...new Set(((db.hc||{}).s||[]).filter(x=>x.c==="str"||x.c==="cardio").map(x=>x.d))].filter(d=>!dates.has(d));
  const items=[...hist.map(x=>({date:x.date,x})),...extra.map(d=>({date:d,x:null}))].sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0);
  if(!items.length) return `<div class="muted">Пока пусто. Нажми «Завершить тренировку» после занятия.</div>`;
  return items.map(({date,x})=>{
    const H=hcDay(date);
    return x?`<div class="hist-item"><b>${esc(x.date)}</b> · Вариант ${esc(x.variant)} · ${esc(x.title)}<div class="muted">Выполнено ${esc(x.pct)}%</div>${hcLine(H)}</div>`
            :`<div class="hist-item"><b>${esc(date)}</b> · Тренировка с часов${hcLine(H)}</div>`;
  }).join("");
}
function hcImport(p){
  if(!p||!Array.isArray(p.s)) throw new Error("bad");
  const hc=db.hc||{s:[]},from=p.from||"0000";
  const keep=(hc.s||[]).filter(x=>x.d<from&&x.d>=todayStrMinus(365));
  hc.s=keep.concat(p.s.filter(x=>x&&x.d&&x.s&&x.e));
  hc.at=p.at||Date.now(); hc.n=p.s.length; hc.nw=(p.w||[]).length;
  db.hc=hc;
  db.body=db.body||[];
  (p.w||[]).forEach(w=>{
    if(!w||!w.d||!(w.kg>0)) return;
    const kg=(+w.kg).toFixed(1), ex=db.body.find(b=>b.date===w.d);
    if(ex){ if(ex.weight===undefined||ex.weight===""||ex.wsrc==="sh"){ex.weight=kg;ex.wsrc="sh";} }
    else db.body.push({date:w.d,weight:kg,wsrc:"sh"});
  });
  db.body.sort((a,b)=>a.date<b.date?-1:1);
  save();
}
function todayStrMinus(days){const d=new Date(Date.now()-days*864e5);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
function hcFromHash(){
  const m=location.hash.match(/[#&]hc=([A-Za-z0-9_-]+)/); if(!m) return;
  try{
    let b=m[1].replace(/-/g,"+").replace(/_/g,"/"); while(b.length%4) b+="=";
    const bin=atob(b),u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i);
    const p=JSON.parse(new TextDecoder().decode(u));
    hcImport(p);
    page="history"; renderAll();
    setTimeout(()=>alertBox(`⌚ С часов: тренировок ${p.s.length}, взвешиваний ${(p.w||[]).length}`),300);
  }catch(e){ alertBox("Не удалось прочитать данные с часов"); }
  try{ history.replaceState(null,"",location.pathname+location.search); }catch(e){}
}
window.renderHC=function(){
  const el=document.getElementById("hcCard"); if(!el) return;
  const hc=db.hc;
  let h=`<h2>⌚ Samsung Health · Galaxy Watch</h2>`;
  if(hc&&hc.at){
    const t=new Date(hc.at).toLocaleString("ru-RU",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
    h+=`<div style="margin:4px 0"><b style="color:var(--accent)">Синхронизировано</b> · ${t}</div><div class="muted">Тренировок с часов: ${hc.n||0} · взвешиваний: ${hc.nw||0} (за 30 дней)</div>`;
  }else h+=`<div class="muted">Пульс, калории и длительность с часов появятся в истории тренировок, а вес из Samsung Health — в графике «Ожидание и реальность».</div>`;
  h+=isAndroid?`<button class="btn main" id="hcSync" style="width:100%;margin-top:10px">⌚ Подтянуть с часов</button>`
              :`<div class="muted" style="margin-top:8px">Синхронизация работает на Android-телефоне.</div>`;
  h+=`<details style="margin-top:10px"${hc&&hc.at?"":" open"}><summary>Как настроить (один раз)</summary><ol class="rules" style="padding-left:18px;margin:8px 0 0">
    <li>Скачай и установи <a href="${HC_APK}">приложение «Фитнес · часы» (APK)</a>. Если телефон спросит — разреши установку из этого источника.</li>
    <li>Samsung Health → ⋮ → Настройки → <b>Health Connect</b> → разреши передачу тренировок, пульса, калорий и веса.</li>
    <li>В зале запускай на часах <b>«Силовая тренировка»</b> (и отдельно кардио, если хочешь), в конце — останови.</li>
    <li>После тренировки нажми «Подтянуть с часов». В первый раз разреши доступ — включи все пункты.</li></ol></details>`;
  el.innerHTML=h;
};
document.querySelector("main").addEventListener("click",e=>{
  if(e.target.id==="hcSync"){ location.href=HC_INTENT; }
});
(function(){const st=document.createElement("style");st.textContent=`.hcline{margin-top:6px;color:#7cc0ff;font-size:14px;font-weight:600}`;document.head.appendChild(st);})();

hcFromHash();
if(page==="history") renderHistory();
