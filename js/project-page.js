import {connectFirebase,ref,get,onValue,set,push,runTransaction} from "./firebase.js";
const root=document.getElementById("project-content");
const id=new URLSearchParams(location.search).get("id");
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function renderBlock(b){
 const title=b.title?'<h2>'+esc(b.title)+'</h2>':"";
 if(b.type==="title")b={...b,type:"heading",title:b.value||b.title};
 if(b.type==="text"&&b.value&&!b.text)b={...b,text:b.value};
 if(b.type==="image"&&b.value&&!b.src)b={...b,src:"images/"+b.value};
 if(b.type==="icon")return '<article class="project-content-card"><span class="project-icon">'+esc(b.value||"✦")+'</span></article>';
 if(b.type==="heading")return '<article class="project-content-card project-heading-block">'+title+'<p>'+esc(b.text||"")+'</p></article>';
 if(b.type==="text")return '<article class="project-content-card project-text-block">'+esc(b.text||"").replace(/\n/g,"<br>")+'</article>';
 if(b.type==="divider")return '<hr class="project-divider">';
 if(b.type==="notice")return '<article class="project-content-card project-notice">'+title+'<p>'+esc(b.text||"")+'</p></article>';
 if(b.type==="image")return /^(https?:\/\/|images\/)[^\s]+$/i.test(b.src||"")?'<figure class="project-content-card"><img class="project-image" src="'+esc(b.src)+'" alt="'+esc(b.alt||"")+'"></figure>':"";
 if(b.type==="gallery")return '<article class="project-content-card"><div class="project-gallery">'+(b.images||[]).filter(src=>/^(https?:\/\/|images\/)[^\s]+$/i.test(src)).map(src=>'<img src="'+esc(src)+'" alt="">').join("")+'</div></article>';
 if(b.type==="button"||b.type==="buttonGroup"){
  const buttons=b.type==="button"?[{label:b.label||"En savoir plus",url:b.url}]:b.buttons||[];
  return '<article class="project-content-card project-button-group" style="text-align:'+esc(b.align||"center")+'">'+buttons.filter(x=>/^https?:\/\//i.test(x.url||"")).map(x=>'<a class="project-action" href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">'+esc(x.label||"En savoir plus")+' ↗</a>').join(" ")+"</article>";
 }
 if(b.type==="todo")return '<article class="project-content-card project-todo-card" data-todo-block="'+esc(b.id||"todo")+'">'+title+'<div class="project-todo" data-todo-list></div><div class="project-todo-progress"><span data-todo-progress-fill></span></div><small data-todo-progress-label>Chargement de la progression…</small></article>';
 if(b.type==="timeline")return '<article class="project-content-card">'+title+'<div class="project-timeline">'+(b.items||[]).map(x=>'<div class="project-timeline-item"><time>'+esc(x.date)+'</time><div><strong>'+esc(x.title)+'</strong><p>'+esc(x.text)+'</p></div></div>').join("")+'</div></article>';
 if(b.type==="counter"||b.type==="liveCounter"){
  const v=Math.max(0,Number(b.value)||0),target=Math.max(0,Number(b.target)||0),pct=target?Math.min(100,v/target*100):0;
  return '<article class="project-content-card project-counter" '+(b.type==="liveCounter"?'data-counter-block="'+esc(b.id||"counter")+'"':"")+'>'+title+'<strong '+(b.type==="liveCounter"?'data-counter-value':"")+'>'+v.toLocaleString("fr-FR")+'</strong><span> / '+target.toLocaleString("fr-FR")+'</span><p>'+esc(b.unit||"actions")+'</p><div class="project-counter-track"><span '+(b.type==="liveCounter"?'data-counter-fill':"")+' style="width:'+pct+'%"></span></div>'+(b.type==="liveCounter"?'<form class="project-counter-form" data-counter-form><label>Nouveau total<input type="number" min="0" step="1" required></label><label>Code de modification (3 chiffres)<input type="password" inputmode="numeric" pattern="[0-9]{3}" maxlength="3" required></label><button class="project-action" type="submit">Mettre à jour</button><small data-counter-status role="status"></small></form><div class="project-counter-history" data-counter-history></div>':"")+'</article>';
 }
 if(b.type==="customHtml"){
  const safe=String(b.html||"").replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,"").replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi,"").replace(/(href|src)\s*=\s*(['"])\s*javascript:[\s\S]*?\2/gi,"$1=$2#$2");
  const width=/^(\d{1,4}(px|%|vw))$/.test(String(b.width||"100%"))?b.width:"100%";
  const height=Math.max(80,Math.min(1200,Number(b.height)||240));
  return '<article class="project-content-card project-custom-html"><iframe title="Contenu HTML personnalisé" sandbox="" loading="lazy" style="width:'+esc(width)+';height:'+height+'px;border:0" srcdoc="'+esc(safe)+'"></iframe></article>';
 }
 if(b.type==="classTracker")return '<section class="project-live-section"><div class="page-heading"><p class="eyebrow">SUIVI DES INTERVENTIONS</p><h2>'+esc(b.title||"Suivi des interventions")+'</h2></div><div class="list-summary content-card"><div><span class="summary-label">Classes validées</span><strong id="summary-count">0 / 0</strong></div><div class="mini-progress"><div id="summary-fill"></div></div><span id="summary-percent" class="summary-percent">0 %</span></div><div class="toolbar"><div class="filters"><button class="filter-button selected" data-filter="all">Toutes</button><button class="filter-button" data-filter="todo">À faire</button><button class="filter-button" data-filter="done">Terminées</button></div><input class="search" id="class-search" type="search" placeholder="Rechercher une classe…"></div><div id="class-list" class="class-list">Chargement…</div><p id="sync-status" class="admin-status">Connexion à Firebase…</p></section>';
 if(b.type==="harvestCounter")return '<section class="content-card harvest-total-card project-live-section"><span class="summary-label">TOTAL DES BOÎTES RÉCOLTÉES</span><strong id="harvest-total" class="harvest-total">0</strong><span id="harvest-label" class="harvest-label">boîte récoltée</span><p id="harvest-updated" class="muted">Connexion au compteur…</p></section>';
 if(b.type==="harvestUpdate")return '<section class="content-card harvest-update-card project-live-section"><h2>'+esc(b.title||"Mettre à jour le compteur")+'</h2><p class="muted">Indique le nouveau total de boîtes récoltées.</p><form id="harvest-form" class="form-grid"><div class="field"><label for="new-total">Nouveau total de boîtes</label><input id="new-total" type="number" min="0" step="1" required></div><div class="field"><label for="harvest-code">Code de modification (3 chiffres)</label><input id="harvest-code" type="password" inputmode="numeric" pattern="[0-9]{3}" maxlength="3" required></div><div class="field wide"><button class="button" id="harvest-submit" type="submit">Enregistrer le nouveau total</button></div></form><p id="harvest-status" class="admin-status" role="status"></p></section>';
 if(b.type==="harvestHistory")return '<section class="content-card project-live-section"><div class="card-heading"><h2>'+esc(b.title||"Historique des mises à jour")+'</h2></div><div class="harvest-stats" hidden><section><strong id="today-added">0</strong></section><section><strong id="best-day">0</strong></section></div><div id="harvest-history"><p class="empty">Chargement de l’historique…</p></div></section>';
 return "";
}
async function initProjectInteractions(db,project,blocks){
 const base="siteContent/projectInteractions/"+project.id;
 for(const block of blocks){
  if(block.type==="todo"){
   const card=root.querySelector('[data-todo-block="'+CSS.escape(block.id||"todo")+'"]');if(!card)continue;
   const list=card.querySelector("[data-todo-list]"),fill=card.querySelector("[data-todo-progress-fill]"),label=card.querySelector("[data-todo-progress-label]");
   const path=ref(db,base+"/todos/"+(block.id||"todo"));
   onValue(path,snapshot=>{
    const state=snapshot.val()||{},items=block.items||[],done=items.filter((_,i)=>state[i]===true).length,pct=items.length?Math.round(done/items.length*100):0;
    list.replaceChildren();
    items.forEach((item,i)=>{
     const row=document.createElement("label");row.className="project-todo-row";
     const input=document.createElement("input");input.type="checkbox";input.checked=state[i]===true;
     input.addEventListener("change",async()=>{input.disabled=true;try{await set(ref(db,base+"/todos/"+(block.id||"todo")+"/"+i),input.checked)}catch(e){input.checked=!input.checked;label.textContent="Enregistrement impossible : "+e.message}finally{input.disabled=false}});
     const text=document.createElement("span");text.textContent=item;row.append(input,text);list.append(row);
    });
    fill.style.width=pct+"%";label.textContent=done+" / "+items.length+" tâches terminées · "+pct+" %";
   },error=>{label.textContent="Progression indisponible : "+error.message});
  }
  if(block.type==="liveCounter"){
   const card=root.querySelector('[data-counter-block="'+CSS.escape(block.id||"counter")+'"]');if(!card)continue;
   const counterPath=base+"/counters/"+(block.id||"counter"),path=ref(db,counterPath),value=card.querySelector("[data-counter-value]"),fill=card.querySelector("[data-counter-fill]"),form=card.querySelector("[data-counter-form]"),status=form?.querySelector("[data-counter-status]"),amount=form?.querySelector('input[type="number"]'),historyBox=card.querySelector("[data-counter-history]");
   let current=Number(block.value)||0;
   onValue(path,snap=>{const data=snap.val()||{};current=Number(data.value??block.value)||0;value.textContent=current.toLocaleString("fr-FR");fill.style.width=(Number(block.target)>0?Math.min(100,current/Number(block.target)*100):0)+"%";if(amount)amount.value=current;if(historyBox){historyBox.replaceChildren();Object.values(data.history||{}).sort((a,b)=>Number(b.updatedAt||0)-Number(a.updatedAt||0)).slice(0,20).forEach(entry=>{const row=document.createElement("p");row.textContent=(entry.updatedAt?new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium",timeStyle:"short"}).format(new Date(entry.updatedAt)):"Date inconnue")+" · "+Number(entry.total||0).toLocaleString("fr-FR")+" "+(block.unit||"")+" · +"+Number(entry.added||0);historyBox.append(row)})}});
   if(form)form.addEventListener("submit",async e=>{
    e.preventDefault();const inputs=form.querySelectorAll("input"),next=Number(inputs[0].value),code=inputs[1].value.trim();
    if(!Number.isSafeInteger(next)||next<current){status.textContent="Le total doit être un entier supérieur ou égal au total actuel.";return}
    if(!/^\d{3}$/.test(code)){status.textContent="Le code doit contenir exactement 3 chiffres.";return}
    const button=form.querySelector("button");button.disabled=true;status.textContent="Vérification du code…";
    try{
     if(block.editableUntil&&new Date().toISOString().slice(0,10)>block.editableUntil)throw Error("La date limite de modification est dépassée.");
     const pass=await get(ref(db,"motDePasse")),raw=pass.val(),saved=typeof raw==="string"?raw.trim():Number.isSafeInteger(raw)?String(raw):"";
     if(!/^\d{8}$/.test(saved)||code!==saved.slice(0,3))throw Error("Le code de modification est incorrect.");
     const historyKey=push(ref(db,counterPath+"/history")).key,timestamp=Date.now();const result=await runTransaction(path,data=>{const old=Number(data?.value??block.value??0);if(next<old)return;const history={...(data?.history||{})};history[historyKey]={previousTotal:old,total:next,added:next-old,updatedAt:timestamp};return {...(data||{}),value:next,updatedAt:timestamp,history}});
     if(!result.committed)throw Error("Le compteur a changé ou la valeur est invalide.");
     inputs[1].value="";status.textContent="Compteur mis à jour !";
    }catch(err){status.textContent=err.message}finally{button.disabled=false}
   });
  }
 }
}
async function load(){
 if(!id){root.innerHTML='<p class="empty">Aucun projet sélectionné.</p>';return}
 try{
  let config=null;
  try{const db=await connectFirebase(),snap=await get(ref(db,"siteContent/projects"));if(snap.exists())config=snap.val()}catch(e){console.warn("Catalogue Firebase indisponible",e)}
  if(!config){const response=await fetch("data/projects.json");if(!response.ok)throw Error("Catalogue introuvable");config=await response.json()}
  const list=Array.isArray(config)?config:(config.projects||[]),p=list.find(x=>x.id===id);
  if(!p)throw Error("Ce projet n'existe pas ou n'est pas encore publié.");
  document.title=p.title+" | Éco-délégués";
  const banner=p.banner||{},heading=p.title,subtitle=p.description||"";
  const blocks=Array.isArray(p.blocks)?p.blocks:[];
  blocks.forEach((b,i)=>{if(["todo","counter","liveCounter"].includes(b.type)&&!b.id)b.id=b.type+"-"+i});
  if(!blocks.length&&p.progressSource==="boitesNoel")blocks.push({type:"classTracker",title:"Suivi des interventions dans les classes"});
  if(!blocks.length&&p.progressSource==="boitesNoelEtape2")blocks.push({type:"harvestCounter"},{type:"harvestUpdate"},{type:"harvestHistory"});
  root.innerHTML='<header class="page-heading"><p class="eyebrow">'+esc(p.status||"PROJET ÉCO-DÉLÉGUÉS")+'</p><h1>'+esc(heading)+'</h1><p>'+esc(subtitle)+'</p></header>'+(p.shortDescription?'<article class="project-content-card"><p>'+esc(p.shortDescription)+'</p></article>':"")+blocks.map(renderBlock).join("");
  const harvestBlocks=blocks.some(b=>["harvestCounter","harvestUpdate","harvestHistory"].includes(b.type));
  if(harvestBlocks){
   const support=document.createElement("div");support.hidden=true;
   const ids=["harvest-total","harvest-label","harvest-updated","new-total","harvest-code","harvest-submit","harvest-status","today-added","best-day","harvest-history"];
   ids.forEach(key=>{if(document.getElementById(key))return;const el=document.createElement(key==="harvest-submit"?"button":key==="new-total"||key==="harvest-code"?"input":"div");el.id=key;if(key==="harvest-submit"){el.type="submit";el.textContent="Enregistrer"}if(key==="new-total")el.type="number";if(key==="harvest-code")el.type="password";support.append(el)});
   if(!document.getElementById("harvest-form")){const form=document.createElement("form");form.id="harvest-form";form.hidden=true;form.append(support);root.append(form)}else root.append(support);
  }
  if(blocks.some(b=>["todo","liveCounter"].includes(b.type))){
   try{const db=await connectFirebase();initProjectInteractions(db,p,blocks)}
   catch(e){root.insertAdjacentHTML("beforeend",'<p class="empty">Les éléments interactifs ne peuvent pas se connecter à Firebase pour le moment.</p>');console.error(e)}
  }
  if(blocks.some(b=>b.type==="classTracker"))import("./boites-noel.js");
  if(blocks.some(b=>["harvestCounter","harvestUpdate","harvestHistory"].includes(b.type)))import("./boites-noel-recolte.js");
 }catch(error){root.innerHTML='<p class="empty">'+esc(error.message)+'</p>'}
}
load();