import { app, ref, get } from "../js/firebase.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-database.js";
import { getAuth, signInWithCustomToken, signOut } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-functions.js";

const $ = id => document.getElementById(id);
const auth = getAuth(app);
const database = getDatabase(app);
const functions = getFunctions(app, "europe-west1");
const call = name => httpsCallable(functions, name);
let db = null, documents = [], projects = [], editingId = null, editingPage = null, featuredProjectId = "", blocks = [];
const icons = ["gift","leaf","calendar","sprout","recycle","globe","water","sun","wind","tree","flower","bike","school","heart","hands","book","bottle","trash","food","community","seed"];
const templates = [
 ["counter","Compteur et historique","Un compteur collectif avec total, ajouts et historique."],
 ["todo","Liste de tâches","Une liste de tâches avec cases à cocher et progression."],
 ["timeline","Frise chronologique","Des étapes datées pour suivre l’avancement."],
 ["gallery","Galerie de réalisations","Une présentation d’images hébergées dans le dossier images/."],
 ["challenge","Défi écologique","Un défi avec objectif, compteur et conseils."],
 ["event","Événement et calendrier","Les dates clés, le lieu et les informations pratiques."],
 ["campaign","Campagne de sensibilisation","Une campagne avec messages, actions et ressources."]
];
const templateSelect = $("project-template");
templateSelect.innerHTML = templates.map(t=>`<option value="${t[0]}">${t[1]}</option>`).join("");
$("project-icon").innerHTML = icons.map(i=>`<option value="${i}">${i}</option>`).join("");
function status(id,message,error=false){const el=$(id);el.textContent=message;el.classList.toggle("error",error)}
function showWorkspace(){ $("login-card").hidden=true;$("workspace").hidden=false; }
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
async function loadData(){
 db=database;
 const [docSnap,projectSnap]=await Promise.all([get(ref(db,"siteContent/documents")),get(ref(db,"siteContent/projects"))]);
 if(!docSnap.exists()||!projectSnap.exists()){
   const [docFallback,projectFallback]=await Promise.all([fetch("../documents/documents.json").then(r=>r.json()),fetch("../data/projects.json").then(r=>r.json())]);
   await call("initializeAdminCatalog")({documents:docFallback,projects:projectFallback});
 }
 const [d,p]=await Promise.all([get(ref(db,"siteContent/documents")),get(ref(db,"siteContent/projects"))]);
 documents=d.val()||[];const projectData=p.val()||{};
 projects=Array.isArray(projectData)?projectData:(projectData.projects||[]);
 featuredProjectId=projectData.featuredProjectId||projects[0]?.id||"";
 renderDocuments();renderProjects();
}
$("login-form").addEventListener("submit",async e=>{
 e.preventDefault();const button=$("login-submit");button.disabled=true;status("login-status","Vérification sécurisée…");
 try{
  const result=await call("verifyAdminPassword")({password:$("admin-password").value});
  await signInWithCustomToken(auth,result.data.token);
  await loadData();showWorkspace();status("login-status","");
 }catch(err){console.error(err);status("login-status",err.code==="functions/unauthenticated"?"Mot de passe incorrect.":err.message||"Connexion impossible.",true)}
 finally{button.disabled=false;$("admin-password").value=""}
});
$("logout").addEventListener("click",async()=>{await signOut(auth);$("workspace").hidden=true;$("login-card").hidden=false;status("login-status","Session fermée.")});
document.querySelectorAll(".tab").forEach(button=>button.addEventListener("click",()=>{
 document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b===button));
 ["announcements","documents","projects"].forEach(name=>$("panel-"+name).hidden=name!==button.dataset.tab);
}));
$("announcement-form").addEventListener("submit",async e=>{
 e.preventDefault();const button=e.submitter;button.disabled=true;status("announcement-status","Publication…");
 try{await call("publishAdminAnnouncement")({title:$("announcement-title").value.trim(),author:$("announcement-author").value.trim(),text:$("announcement-text").value.trim()});e.target.reset();status("announcement-status","Annonce publiée avec succès.")}
 catch(err){status("announcement-status",err.message||"Publication impossible.",true)}finally{button.disabled=false}
});
function renderDocuments(){
 const list=$("documents-list");if(!documents.length){list.innerHTML='<p class="empty">Aucun document.</p>';return}
 list.innerHTML=documents.map((d,i)=>`<article class="item-row"><div><strong>${escapeHtml(d.title)}</strong><small>${escapeHtml(d.date)} · ${escapeHtml(d.file)}</small></div><div class="item-actions"><button data-edit-doc="${i}">Modifier les données</button><button data-delete-doc="${i}" aria-label="Supprimer">Supprimer</button></div></article>`).join("");
 list.querySelectorAll("[data-edit-doc]").forEach(b=>b.addEventListener("click",()=>editDocument(Number(b.dataset.editDoc))));
 list.querySelectorAll("[data-delete-doc]").forEach(b=>b.addEventListener("click",()=>{const i=Number(b.dataset.deleteDoc);if(confirm("Supprimer les informations de ce document du catalogue ?")){documents.splice(i,1);renderDocuments();saveDocuments()}}));
}
function editDocument(i){
 const d=documents[i]||{title:"",date:"",file:"",description:""};
 const title=prompt("Titre du document :",d.title);if(title===null)return;
 const date=prompt("Date (AAAA-MM-JJ) :",d.date||"");if(date===null)return;
 const file=prompt("Nom/chemin du fichier dans documents/ :",d.file||"");if(file===null)return;
 const description=prompt("Description :",d.description||"");if(description===null)return;
 const value={id:d.id||"doc-"+Date.now(),title,date,file,description};
 if(i<documents.length)documents[i]=value;else documents.push(value);renderDocuments();saveDocuments();
}
$("add-document").addEventListener("click",()=>editDocument(documents.length));
async function saveDocuments(){status("documents-status","Enregistrement dans Firebase…");try{await call("saveAdminDocuments")({documents});status("documents-status","Informations des documents enregistrées.")}catch(e){status("documents-status",e.message,true)}}
function renderProjects(){
 const list=$("projects-list");if(!projects.length){list.innerHTML='<p class="empty">Aucun projet.</p>';return}
 list.innerHTML=projects.map(p=>`<article class="item-row"><div><strong>${escapeHtml(p.title)}</strong><small>${escapeHtml(p.shortDescription||p.description||"")} · ${escapeHtml(p.template||"Modèle non précisé")}</small></div><div class="item-actions"><button data-edit-project="${escapeHtml(p.id)}">Modifier</button></div></article>`).join("");
 list.querySelectorAll("[data-edit-project]").forEach(b=>b.addEventListener("click",()=>openProject(b.dataset.editProject)));
}
function setProjectForm(p={}){
 $("project-title").value=p.title||"";$("project-short").value=p.shortDescription||"";$("project-description").value=p.description||"";$("project-icon").value=p.icon||"gift";$("project-visible").value=p.visibleFrom||"";$("project-status").value=p.status||"";$("project-dates").value=p.dates||"";
 $("project-banner-enabled").checked=p.banner?.enabled!==false;$("banner-title").value=p.banner?.title||p.title||"";$("banner-subtitle").value=p.banner?.subtitle||p.description||"";$("banner-dates").value=p.banner?.dates||p.dates||"";$("banner-motion").checked=!!p.banner?.motion;$("banner-emojis").value=(p.banner?.emojis||["🎁","🎄","✨","⭐"]).join(" ");
 $("project-template").value=p.template||"todo";$("project-progress-source").value=p.progressSource||"";blocks=Array.isArray(p.blocks)?p.blocks:[];renderBlocks();updateTemplateHelp();
}
function openProject(id=null){
 editingId=id;const p=projects.find(x=>x.id===id)||{};editingPage=p.page||null;setProjectForm(p);$("project-editor").hidden=false;$("project-editor-title").textContent=id?"Modifier le projet":"Créer un projet";$("delete-project").hidden=!id;$("project-status-message").textContent="";$("project-editor").scrollIntoView({behavior:"smooth",block:"start"});
}
$("add-project").addEventListener("click",()=>openProject());$("close-project-editor").addEventListener("click",()=>$("project-editor").hidden=true);
$("project-template").addEventListener("change",updateTemplateHelp);
function updateTemplateHelp(){const t=templates.find(x=>x[0]===$("project-template").value);$("template-help").textContent=t?t[2]:"";}
const blockTypes=[["title","Titre"],["text","Texte"],["icon","Icône"],["image","Image"]];
$("block-tools").innerHTML=blockTypes.map(([k,label])=>`<button type="button" data-add-block="${k}">＋ ${label}</button>`).join("");
$("block-tools").querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>{blocks.push({type:b.dataset.addBlock,value:""});renderBlocks()}));
function renderBlocks(){
 const box=$("content-blocks");box.innerHTML=blocks.map((b,i)=>`<div class="content-block" draggable="true" data-index="${i}"><strong>☰ ${escapeHtml(b.type)}</strong><label>Contenu ${b.type==="image"?"(nom du fichier dans images/)":""}<input data-block-value="${i}" value="${escapeHtml(b.value||"")}" placeholder="${b.type==="image"?"exemple.jpg":b.type==="icon"?"leaf":"Texte…"}">${b.type==="image"?'<small>Images à déposer dans le dossier GitHub images/.</small>':""}</label><button class="remove" type="button" data-remove-block="${i}">Retirer</button></div>`).join("");
 box.querySelectorAll("[data-block-value]").forEach(input=>input.addEventListener("input",()=>blocks[Number(input.dataset.blockValue)].value=input.value));
 box.querySelectorAll("[data-remove-block]").forEach(b=>b.addEventListener("click",()=>{blocks.splice(Number(b.dataset.removeBlock),1);renderBlocks()}));
 let drag=null;box.querySelectorAll(".content-block").forEach(el=>{
  el.addEventListener("dragstart",()=>{drag=Number(el.dataset.index);el.classList.add("dragging")});
  el.addEventListener("dragend",()=>el.classList.remove("dragging"));
  el.addEventListener("dragover",e=>e.preventDefault());
  el.addEventListener("drop",e=>{e.preventDefault();const to=Number(el.dataset.index);if(drag===null||drag===to)return;const [moved]=blocks.splice(drag,1);blocks.splice(to,0,moved);drag=null;renderBlocks()});
 });
}
$("project-form").addEventListener("submit",async e=>{
 e.preventDefault();const title=$("project-title").value.trim();const id=editingId||title.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
 const p={id,title,shortDescription:$("project-short").value.trim(),description:$("project-description").value.trim(),icon:$("project-icon").value,visibleFrom:$("project-visible").value,status:$("project-status").value.trim(),dates:$("project-dates").value.trim(),page:editingPage||"projet.html",template:$("project-template").value,progressSource:$("project-progress-source").value.trim(),banner:{enabled:$("project-banner-enabled").checked,title:$("banner-title").value,subtitle:$("banner-subtitle").value,dates:$("banner-dates").value,motion:$("banner-motion").checked,emojis:$("banner-emojis").value.trim().split(/\s+/).filter(Boolean)},blocks};
 if(!editingId&&projects.some(x=>x.id===id)){status("project-status-message","Un projet utilise déjà cet identifiant.",true);return}
 const index=projects.findIndex(x=>x.id===id);if(index>=0)projects[index]=p;else projects.push(p);
 try{await call("saveAdminProjects")({projects,featuredProjectId});renderProjects();$("project-editor").hidden=true;status("project-status-message","Projet enregistré dans Firebase.")}catch(err){status("project-status-message",err.message,true)}
});
$("delete-project").addEventListener("click",async()=>{if(!editingId||!confirm("Supprimer définitivement ce projet ?"))return;projects=projects.filter(p=>p.id!==editingId);if(featuredProjectId===editingId)featuredProjectId=projects[0]?.id||"";try{await call("saveAdminProjects")({projects,featuredProjectId});renderProjects();$("project-editor").hidden=true}catch(e){status("project-status-message",e.message,true)}});
