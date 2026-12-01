import {connectFirebase,ref,get} from "./firebase.js";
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
 if(b.type==="button")return /^https?:\/\//i.test(b.url||"")?'<article class="project-content-card"><a class="project-action" href="'+esc(b.url)+'" target="_blank" rel="noopener noreferrer">'+esc(b.label||"En savoir plus")+' ↗</a></article>':"";
 if(b.type==="todo")return '<article class="project-content-card">'+title+'<ul class="project-todo">'+(b.items||[]).map(x=>'<li>'+esc(x)+'</li>').join("")+'</ul></article>';
 if(b.type==="timeline")return '<article class="project-content-card">'+title+'<div class="project-timeline">'+(b.items||[]).map(x=>'<div class="project-timeline-item"><time>'+esc(x.date)+'</time><div><strong>'+esc(x.title)+'</strong><p>'+esc(x.text)+'</p></div></div>').join("")+'</div></article>';
 if(b.type==="counter"){const v=Math.max(0,Number(b.value)||0),target=Math.max(0,Number(b.target)||0),pct=target?Math.min(100,v/target*100):0;return '<article class="project-content-card project-counter">'+title+'<strong>'+v.toLocaleString("fr-FR")+' / '+target.toLocaleString("fr-FR")+'</strong><p>'+esc(b.unit||"actions")+'</p><div class="project-counter-track"><span style="width:'+pct+'%"></span></div></article>'}
 if(b.type==="classTracker")return '<section class="project-live-section"><div class="page-heading"><p class="eyebrow">SUIVI DES INTERVENTIONS</p><h2>'+esc(b.title||"Suivi des interventions")+'</h2></div><div class="list-summary content-card"><div><span class="summary-label">Classes validées</span><strong id="summary-count">0 / 0</strong></div><div class="mini-progress"><div id="summary-fill"></div></div><span id="summary-percent" class="summary-percent">0 %</span></div><div class="toolbar"><div class="filters"><button class="filter-button selected" data-filter="all">Toutes</button><button class="filter-button" data-filter="todo">À faire</button><button class="filter-button" data-filter="done">Terminées</button></div><input class="search" id="class-search" type="search" placeholder="Rechercher une classe…"></div><div id="class-list" class="class-list">Chargement…</div><p id="sync-status" class="admin-status">Connexion à Firebase…</p></section>';
 if(b.type==="harvestCounter")return '<section class="content-card harvest-total-card project-live-section"><span class="summary-label">TOTAL DES BOÎTES RÉCOLTÉES</span><strong id="harvest-total" class="harvest-total">0</strong><span id="harvest-label" class="harvest-label">boîte récoltée</span><p id="harvest-updated" class="muted">Connexion au compteur…</p></section>';
 if(b.type==="harvestUpdate")return '<section class="content-card harvest-update-card project-live-section"><h2>'+esc(b.title||"Mettre à jour le compteur")+'</h2><p class="muted">Indique le nouveau total de boîtes récoltées.</p><form id="harvest-form" class="form-grid"><div class="field"><label for="new-total">Nouveau total de boîtes</label><input id="new-total" type="number" min="0" step="1" required></div><div class="field"><label for="harvest-code">Code de modification (3 chiffres)</label><input id="harvest-code" type="password" inputmode="numeric" pattern="[0-9]{3}" maxlength="3" required></div><div class="field wide"><button class="button" id="harvest-submit" type="submit">Enregistrer le nouveau total</button></div></form><p id="harvest-status" class="admin-status" role="status"></p></section>';
 if(b.type==="harvestHistory")return '<section class="content-card project-live-section"><div class="card-heading"><h2>'+esc(b.title||"Historique des mises à jour")+'</h2></div><div class="harvest-stats" hidden><section><strong id="today-added">0</strong></section><section><strong id="best-day">0</strong></section></div><div id="harvest-history"><p class="empty">Chargement de l’historique…</p></div></section>';
 return "";
}
async function load(){
 if(!id){root.innerHTML='<p class="empty">Aucun projet sélectionné.</p>';return}
 try{
  let config=null;
  try{const db=await connectFirebase(),snap=await get(ref(db,"siteContent/projects"));if(snap.exists())config=snap.val()}catch(e){console.warn("Catalogue Firebase indisponible",e)}
  if(!config){const response=await fetch("data/projects.json");if(!response.ok)throw Error("Catalogue introuvable");config=await response.json()}
  const list=Array.isArray(config)?config:(config.projects||[]);
  const p=list.find(x=>x.id===id);if(!p)throw Error("Ce projet n'existe pas ou n'est pas encore publié.");
  document.title=p.title+" | Éco-délégués";
  const banner=p.banner||{},enabled=banner.enabled!==false;
  const heading=enabled?(banner.title||p.title):p.title,subtitle=enabled?(banner.subtitle||p.description||""):(p.description||"");
  const emojis=banner.motion?(banner.emojis||["🎁","🎄","✨"]).join(" "):"";
  const bannerHtml=enabled?'<section class="project-hero">'+(emojis?'<div class="project-emoji">'+esc(emojis)+'</div>':"")+'<p class="eyebrow">'+esc(p.status||"PROJET ÉCO-DÉLÉGUÉS")+'</p><h1>'+esc(heading)+'</h1><p>'+esc(subtitle)+'</p><div class="project-date">'+esc(banner.dates||p.dates||"")+'</div></section>':'<header class="page-heading"><p class="eyebrow">'+esc(p.status||"PROJET ÉCO-DÉLÉGUÉS")+'</p><h1>'+esc(p.title)+'</h1><p>'+esc(p.description||"")+'</p></header>';
  const blocks=Array.isArray(p.blocks)?p.blocks:[];
  if(!blocks.length&&p.progressSource==="boitesNoel")blocks.push({type:"classTracker",title:"Suivi des interventions dans les classes"});
  if(!blocks.length&&p.progressSource==="boitesNoelEtape2")blocks.push({type:"harvestCounter"},{type:"harvestUpdate"},{type:"harvestHistory"});
  root.innerHTML=bannerHtml+(p.shortDescription?'<article class="project-content-card"><h2>'+esc(p.shortDescription)+'</h2><p>'+esc(p.description||"")+'</p></article>':"")+blocks.map(renderBlock).join("");
  if(blocks.some(b=>["harvestCounter","harvestUpdate","harvestHistory"].includes(b.type))){
   const support=document.createElement("div");support.hidden=true;
   const ids=["harvest-total","harvest-label","harvest-updated","new-total","harvest-code","harvest-submit","harvest-status","today-added","best-day","harvest-history"];
   ids.forEach(key=>{if(document.getElementById(key))return;const el=document.createElement(key==="harvest-submit"?"button":key==="new-total"||key==="harvest-code"?"input":"div");el.id=key;if(key==="harvest-submit"){el.type="submit";el.textContent="Enregistrer"}if(key==="new-total")el.type="number";if(key==="harvest-code")el.type="password";support.append(el)});
   if(!document.getElementById("harvest-form")){const form=document.createElement("form");form.id="harvest-form";form.hidden=true;form.append(support);root.append(form)}else root.append(support);
  }
  if(blocks.some(b=>b.type==="classTracker"))import("./boites-noel.js");
  if(blocks.some(b=>["harvestCounter","harvestUpdate","harvestHistory"].includes(b.type)))import("./boites-noel-recolte.js");
 }catch(error){root.innerHTML='<p class="empty">'+esc(error.message)+'</p>'}
}
load();