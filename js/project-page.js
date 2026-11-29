import {connectFirebase,ref,get} from "./firebase.js";
const root=document.getElementById("project-content");
const params=new URLSearchParams(location.search);
const id=params.get("id");
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function load(){
 if(!id){root.innerHTML='<p class="empty">Aucun projet sélectionné.</p>';return}
 try{
  let config=null;
  try{const db=await connectFirebase();const snap=await get(ref(db,"siteContent/projects"));if(snap.exists())config=snap.val()}catch(e){console.warn("Catalogue Firebase indisponible",e)}
  if(!config){const response=await fetch("data/projects.json");if(!response.ok)throw Error("Catalogue introuvable");config=await response.json()}
  const projects=Array.isArray(config)?config:(config.projects||[]);
  const project=projects.find(item=>item.id===id);
  if(!project)throw Error("Ce projet n'existe pas ou n'est pas encore publié.");
  document.title=project.title+" | Éco-délégués";
  const banner=project.banner||{};
  const showBanner=banner.enabled!==false;
  const heading=showBanner?(banner.title||project.title):project.title;
  const subtitle=showBanner?(banner.subtitle||project.description||""):(project.description||"");
  const emojis=banner.motion?(banner.emojis||[]).join(" "):"";
  const blocks=(project.blocks||[]).map(block=>{
   if(block.type==="title")return '<article class="project-content-card"><h2>'+esc(block.value)+'</h2></article>';
   if(block.type==="text")return '<article class="project-content-card">'+esc(block.value).replace(/\n/g,"<br>")+'</article>';
   if(block.type==="icon")return '<article class="project-content-card"><span class="project-icon" aria-hidden="true">✦</span> '+esc(block.value)+'</article>';
   if(block.type==="image"&&/^[a-zA-Z0-9_.-]+$/.test(block.value||""))return '<article class="project-content-card"><img class="project-image" src="images/'+encodeURIComponent(block.value)+'" alt=""></article>';
   return "";
  }).join("");
  const descriptions={
   counter:"Modèle compteur et historique : les données de suivi en direct doivent être raccordées à une source Firebase dédiée.",
   todo:"Modèle liste de tâches : les tâches et validations de classes nécessitent une configuration de suivi dédiée.",
   timeline:"Modèle frise chronologique : présente les étapes et les dates du projet.",
   gallery:"Modèle galerie : ajoute des blocs image et dépose les fichiers dans images/.",
   challenge:"Modèle défi écologique : présente l’objectif, les étapes et les conseils du défi.",
   event:"Modèle événement : rassemble les dates et les informations pratiques.",
   campaign:"Modèle campagne : rassemble les messages de sensibilisation et les actions proposées."
  };
  root.innerHTML='<section class="project-hero">'+(emojis?'<div class="project-emoji" aria-hidden="true">'+esc(emojis)+'</div>':'')+'<p class="eyebrow">'+esc(project.status||"PROJET ÉCO-DÉLÉGUÉS")+'</p><h1>'+esc(heading)+'</h1><p>'+esc(subtitle)+'</p><div class="project-date">'+esc(banner.dates||project.dates||"")+'</div></section>'+
   (project.shortDescription?'<article class="project-content-card"><h2>'+esc(project.shortDescription)+'</h2><p>'+esc(project.description||"")+'</p></article>':'')+
   blocks+'<article class="project-content-card"><h2>À propos de ce modèle</h2><p>'+esc(descriptions[project.template]||"Page de projet.")+'</p><p class="project-template-note">Cette page présente les contenus configurés dans l’administration. Les interactions de suivi (compteur, validation, historique) doivent être configurées pour le modèle choisi.</p></article>';
 }catch(error){root.innerHTML='<p class="empty">'+esc(error.message)+'</p>'}
}
load();