import { connectFirebase, ref, get, set, push, runTransaction } from "../js/firebase.js";

const $ = id => document.getElementById(id);
let db = null, documents = [], projects = [], editingId = null, editingPage = null, featuredProjectId = "", blocks = [], otherInfoBlocks = [], selectedOtherInfo = -1, ecoDelegues = [], homeDisplayConfig = {}, latestAnnouncements = [];
const icons = ["gift","leaf","calendar","sprout","recycle","globe","water","sun","wind","tree","flower","bike","school","heart","hands","book","bottle","trash","food","community","seed"];
const legacyTemplates = [
 ["counter","Compteur et historique","Un compteur collectif avec total, ajouts et historique."],
 ["todo","Liste de tâches","Une liste de tâches avec cases à cocher et progression."],
 ["timeline","Frise chronologique","Des étapes datées pour suivre l’avancement."],
 ["gallery","Galerie de réalisations","Une présentation d’images hébergées dans le dossier images/."],
 ["challenge","Défi écologique","Un défi avec objectif, compteur et conseils."],
 ["event","Événement et calendrier","Les dates clés, le lieu et les informations pratiques."],
 ["campaign","Campagne de sensibilisation","Une campagne avec messages, actions et ressources."]
];
$("project-template").innerHTML = legacyTemplates.map(t=>`<option value="${t[0]}">${t[1]}</option>`).join("");
$("project-icon").innerHTML = icons.map(i=>`<option value="${i}">${i}</option>`).join("");
function status(id,message,error=false){const el=$(id);el.textContent=message;el.classList.toggle("error",error)}
function showWorkspace(){ $("login-card").hidden=true;$("workspace").hidden=false; }
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
async function loadData(){
 db = await connectFirebase();
 const [docSnap,projectSnap,otherInfoSnap,welcomeSnap,legacyWelcomeSnap,ecoSnap,homeDisplaySnap,announcementsSnap]=await Promise.all([get(ref(db,"siteContent/documents")),get(ref(db,"siteContent/projects")),get(ref(db,"siteContent/otherInfo")),get(ref(db,"siteContent/homeWelcome")),get(ref(db,"dashboard/content")),get(ref(db,"siteContent/ecoDelegues")),get(ref(db,"siteContent/homeDisplay")),get(ref(db,"announcements"))]);
 if(!docSnap.exists()){
   const fallback=await fetch("../documents/documents.json").then(r=>{if(!r.ok)throw new Error("Impossible de charger le catalogue de documents.");return r.json()});
   await set(ref(db,"siteContent/documents"),fallback);
 }
 if(!projectSnap.exists()){
   const fallback=await fetch("../data/projects.json").then(r=>{if(!r.ok)throw new Error("Impossible de charger le catalogue de projets.");return r.json()});
   await set(ref(db,"siteContent/projects"),fallback);
 }
 const [d,p]=await Promise.all([get(ref(db,"siteContent/documents")),get(ref(db,"siteContent/projects"))]);
 documents=d.val()||[];const projectData=p.val()||{};
 projects=Array.isArray(projectData)?projectData:(projectData.projects||[]);
 featuredProjectId=projectData.featuredProjectId||projects[0]?.id||"";
 const otherData=otherInfoSnap.val()||{};
 otherInfoBlocks=Array.isArray(otherData.blocks)?otherData.blocks:[];
 $("other-info-enabled").checked=otherData.enabled===true;
 const welcomeData=welcomeSnap.val()||{},legacyWelcome=legacyWelcomeSnap.val()||{};
 $("welcome-title-input").value=welcomeData.title||legacyWelcome.welcomeTitle||"Bienvenue sur l’espace des éco-délégués !";
 $("welcome-text-input").value=welcomeData.text||legacyWelcome.welcomeText||"Ici retrouvez les comptes rendus de réunions et infos pratiques telles que le calendrier...";
 $("welcome-icon").value=welcomeData.icon||"leaf";renderWelcomeIcon();
 homeDisplayConfig=homeDisplaySnap.val()||{};$("home-display-mode").value=homeDisplayConfig.mode||"banner";$("home-custom-title").value=homeDisplayConfig.customTitle||"";$("home-custom-text").value=homeDisplayConfig.customText||"";latestAnnouncements=Object.values(announcementsSnap.val()||{}).filter(x=>x&&typeof x==="object").sort((x,y)=>Number(y.createdAt||0)-Number(x.createdAt||0));renderHomeDisplayStatus();syncHomeDisplayFields();
 ecoDelegues=ecoSnap.exists()?(Array.isArray(ecoSnap.val())?ecoSnap.val():Object.values(ecoSnap.val()||{})):[];renderDocuments();renderProjects();renderOtherInfo();renderEcoDelegues();
}
$("login-form").addEventListener("submit",async e=>{
 e.preventDefault();const button=$("login-submit");button.disabled=true;status("login-status","Vérification du mot de passe…");
 try{
  db = await connectFirebase();
  const snap = await get(ref(db,"motDePasseAdmin"));
  const expected = snap.exists() ? String(snap.val()).trim() : "";
  const entered = $("admin-password").value.trim();
  if(!expected || entered !== expected) throw new Error("Mot de passe incorrect.");
  await loadData();showWorkspace();status("login-status","");
 }catch(err){console.error(err);status("login-status",err.message||"Connexion impossible.",true)}
 finally{button.disabled=false;$("admin-password").value=""}
});
$("logout").addEventListener("click",()=>{$("workspace").hidden=true;$("login-card").hidden=false;status("login-status","Session fermée.")});
document.querySelectorAll(".tab").forEach(button=>button.addEventListener("click",()=>{
 document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b===button));
 ["announcements","documents","projects","other-info","welcome","home-display","eco-delegues"].forEach(name=>$("panel-"+name).hidden=name!==button.dataset.tab);
}));
$("announcement-form").addEventListener("submit",async e=>{
 e.preventDefault();const button=e.submitter;button.disabled=true;status("announcement-status","Publication…");
 try{const announcement={title:$("announcement-title").value.trim(),author:$("announcement-author").value.trim(),text:$("announcement-text").value.trim(),createdAt:Date.now()};await push(ref(db,"announcements"),announcement);latestAnnouncements.unshift(announcement);latestAnnouncements.sort((x,y)=>Number(y.createdAt||0)-Number(x.createdAt||0));renderHomeDisplayStatus();e.target.reset();status("announcement-status","Annonce publiée avec succès.")}
 catch(err){status("announcement-status",err.message||"Publication impossible.",true)}finally{button.disabled=false}
});

function adminDateKey(date=new Date()){return [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-")}
function getAdminFeaturedBanner(){
 const today=adminDateKey(),visible=projects.filter(p=>!p.visibleFrom||p.visibleFrom<=today),hasBanner=p=>{const b=p.banner||{};return b.enabled===true||(b.enabled!==false&&p.progressSource==="boitesNoelEtape2")};
 const candidates=visible.map((project,index)=>({project,index})).filter(x=>hasBanner(x.project)).filter(x=>{const p=x.project,b=p.banner||{};if((p.lifecycleStatus||"inProgress")!=="completed")return true;if(b.hideMode==="nextProject"&&visible.some((other,i)=>i>x.index&&hasBanner(other)))return false;return true});
 let featured=candidates.sort((a,b)=>(b.project.visibleFrom||"").localeCompare(a.project.visibleFrom||"")||b.index-a.index)[0]?.project||null;
 if(featured&&(featured.lifecycleStatus||"inProgress")==="completed"&&featured.banner?.hideMode==="date"&&featured.banner?.hideDate&&today>=featured.banner.hideDate)featured=null;return featured;
}
function syncHomeDisplayFields(){
 const mode=$("home-display-mode").value,needsCustom=mode==="banner"&&!getAdminFeaturedBanner();$("home-custom-banner-fields").hidden=mode!=="banner";$("home-custom-title").required=needsCustom;$("home-custom-text").required=needsCustom;
 $("home-display-explanation").textContent=mode==="banner"?(needsCustom?"Aucun projet n’a actuellement de bannière active : renseigne obligatoirement un titre et un texte pour créer la bannière personnalisée.":"Une bannière de projet est active. Si elle disparaît, la dernière annonce prendra le relais ; s’il n’y en a aucune, les Infos importantes s’afficheront.") :mode==="messages"?"La dernière annonce publiée sera affichée. S’il n’y a aucune annonce, les Infos importantes prendront le relais.":"Les Infos importantes seront affichées en grand en haut du tableau de bord.";
}
function renderHomeDisplayStatus(){
 const box=$("home-display-status");if(!box)return;const featured=getAdminFeaturedBanner(),latest=latestAnnouncements[0]||null,mode=homeDisplayConfig.mode||"banner";
 let state="Aucune bannière de projet active.";
 if(featured){
  const b=featured.banner||{},s=featured.lifecycleStatus||"inProgress",label=s==="completed"?"Terminée":s==="notStarted"?"Pas commencée":"En cours";let end="Aucune disparition programmée.";
  if(s==="completed"&&b.hideMode==="nextProject")end="Elle disparaîtra lorsqu’un prochain projet avec bannière prendra le relais.";
  else if(s==="completed"&&b.hideMode==="date"&&b.hideDate){const target=new Date(b.hideDate+"T00:00:00"),now=new Date();now.setHours(0,0,0,0);const days=Math.max(0,Math.ceil((target-now)/86400000));end=days===0?"Disparition prévue aujourd’hui.":"Disparition prévue dans "+days+" jour"+(days>1?"s":"")+" (le "+target.toLocaleDateString("fr-FR")+")."}
  state="<strong>"+escapeHtml(featured.title)+"</strong> · "+label+"<br>"+end;
 }
 const current=mode==="important"?"Infos importantes":mode==="messages"?(latest?"Dernière annonce : "+escapeHtml(latest.title||"Sans titre"):"Aucune annonce : les Infos importantes seront affichées"):(featured?"Bannière du projet « "+escapeHtml(featured.title)+" »":homeDisplayConfig.customTitle&&homeDisplayConfig.customText?"Bannière personnalisée":latest?"La dernière annonce sera affichée":"Les Infos importantes seront affichées");
 box.innerHTML="<strong>État actuel de la bannière :</strong><br>"+state+"<hr><strong>Contenu qui sera affiché :</strong><br>"+current;
}
$("home-display-mode").addEventListener("change",syncHomeDisplayFields);
["home-custom-title","home-custom-text"].forEach(id=>$(id).addEventListener("input",()=>{homeDisplayConfig.customTitle=$(id).value;homeDisplayConfig.customText=$("home-custom-text").value;renderHomeDisplayStatus()}));
$("home-display-form").addEventListener("submit",async e=>{e.preventDefault();const button=e.submitter;button.disabled=true;status("home-display-save-status","Enregistrement…");const value={mode:$("home-display-mode").value,customTitle:$("home-custom-title").value.trim(),customText:$("home-custom-text").value.trim()};try{await set(ref(db,"siteContent/homeDisplay"),value);homeDisplayConfig=value;renderHomeDisplayStatus();status("home-display-save-status","Les réglages de la page d’accueil ont été enregistrés.")}catch(err){status("home-display-save-status",err.message||"Enregistrement impossible.",true)}finally{button.disabled=false}});
const infoBlockLabels={heading:"Titre",text:"Texte",notice:"Encadré",link:"Lien",button:"Bouton",image:"Image",divider:"Séparateur",customHtml:"Zone HTML"};
function newInfoBlock(type){return ({heading:{type,title:"Nouveau titre"},text:{type,text:"Écris ton texte ici…"},notice:{type,title:"Information",text:"Ajoute une information utile."},link:{type,title:"Lien utile",url:"https://"},button:{type,label:"En savoir plus",url:"https://"},image:{type,src:"",alt:""},divider:{type},customHtml:{type,width:"100%",height:220,html:"<div>Mon contenu personnalisé</div>"}})[type]}
function renderOtherInfo(){
 const list=$("other-info-block-list");if(!list)return;
 if(!otherInfoBlocks.length){list.innerHTML='<p class="empty">La section est vide. Ajoute un élément depuis la bibliothèque.</p>'}
 else list.innerHTML=otherInfoBlocks.map((b,i)=>'<button type="button" class="info-block-chip'+(i===selectedOtherInfo?' selected':'')+'" data-info-index="'+i+'" draggable="true"><span>⠿</span><strong>'+escapeHtml(infoBlockLabels[b.type]||"Élément")+'</strong><small>'+escapeHtml(b.title||b.text||b.label||b.url||"Bloc sans titre").slice(0,65)+'</small></button>').join("");
 list.querySelectorAll("[data-info-index]").forEach(el=>{
  el.addEventListener("click",()=>{selectedOtherInfo=Number(el.dataset.infoIndex);renderOtherInfo()});
  el.addEventListener("dragstart",e=>{e.dataTransfer.setData("text/info-index",el.dataset.infoIndex);e.dataTransfer.effectAllowed="move";el.classList.add("dragging")});
  el.addEventListener("dragend",()=>el.classList.remove("dragging"));
  el.addEventListener("dragover",e=>e.preventDefault());
  el.addEventListener("drop",e=>{e.preventDefault();const type=e.dataTransfer.getData("text/info-type");if(type){const to=Number(el.dataset.infoIndex);otherInfoBlocks.splice(to,0,newInfoBlock(type));selectedOtherInfo=to;renderOtherInfo();return}const from=Number(e.dataTransfer.getData("text/info-index")),to=Number(el.dataset.infoIndex);if(Number.isInteger(from)&&from!==to&&from>=0&&from<otherInfoBlocks.length){const [moved]=otherInfoBlocks.splice(from,1);otherInfoBlocks.splice(to,0,moved);selectedOtherInfo=to;renderOtherInfo()}});
 });
 renderOtherInfoInspector();renderOtherInfoPreview();
}
function renderOtherInfoInspector(){
 const box=$("other-info-inspector"),b=otherInfoBlocks[selectedOtherInfo];
 if(!b){box.innerHTML='<p class="empty">Sélectionne un élément à modifier.</p>';return}
 const input=(label,key,value)=>'<label>'+label+'<input data-info-prop="'+key+'" value="'+escapeHtml(value||"")+'"></label>';
 let html="";
 if(["heading","notice","link","image"].includes(b.type))html+=input("Titre","title",b.title);
 if(["heading","text","notice"].includes(b.type))html+='<label>Texte / description<textarea data-info-prop="text" rows="4">'+escapeHtml(b.text||"")+'</textarea></label>';
 if(["link","button"].includes(b.type))html+=input(b.type==="button"?"Texte du bouton":"Texte du lien",b.type==="button"?"label":"title",b.type==="button"?b.label:b.title)+input("Adresse (https://…)","url",b.url);
 if(b.type==="button")html+='<label class="check"><input type="checkbox" data-info-prop="openInNewTab" '+(b.openInNewTab!==false?"checked":"")+ '> Ouvrir le lien dans un nouvel onglet</label>';
 if(b.type==="image")html+=input("Adresse de l’image","src",b.src)+input("Texte alternatif","alt",b.alt);
 if(b.type==="divider")html='<p class="muted">Séparateur visuel entre deux informations.</p>';
 if(b.type==="customHtml")html+='<label>Code HTML<textarea data-info-prop="html" rows="9">'+escapeHtml(b.html||"")+'</textarea></label><label>Largeur<select data-info-prop="width"><option value="100%">100 %</option><option value="80%">80 %</option><option value="60%">60 %</option></select></label><label>Hauteur (pixels)<input type="number" min="80" max="900" data-info-prop="height" value="'+escapeHtml(b.height||220)+'"></label>';
 html+='<button type="button" class="danger" id="remove-info-block">Supprimer cet élément</button>';
 box.innerHTML=html;
 box.querySelectorAll("[data-info-prop]").forEach(el=>el.addEventListener("input",()=>{b[el.dataset.infoProp]=el.type==="checkbox"?el.checked:(el.dataset.infoProp==="height"?Number(el.value):el.value);renderOtherInfoPreview();const chip=$("other-info-block-list").querySelector('[data-info-index="'+selectedOtherInfo+'"] small');if(chip)chip.textContent=(b.title||b.text||b.label||b.url||"Bloc sans titre").slice(0,65)}));
 $("remove-info-block").addEventListener("click",()=>{otherInfoBlocks.splice(selectedOtherInfo,1);selectedOtherInfo=Math.min(selectedOtherInfo,otherInfoBlocks.length-1);renderOtherInfo()});
}
document.querySelectorAll("[data-info-tool]").forEach(btn=>{
 btn.addEventListener("click",()=>{otherInfoBlocks.push(newInfoBlock(btn.dataset.infoTool));selectedOtherInfo=otherInfoBlocks.length-1;renderOtherInfo()});
 btn.addEventListener("dragstart",e=>{e.dataTransfer.setData("text/info-type",btn.dataset.infoTool);e.dataTransfer.effectAllowed="copy"});
});
$("other-info-block-list").addEventListener("dragover",e=>e.preventDefault());
$("other-info-block-list").addEventListener("drop",e=>{const type=e.dataTransfer.getData("text/info-type");if(!type)return;e.preventDefault();otherInfoBlocks.push(newInfoBlock(type));selectedOtherInfo=otherInfoBlocks.length-1;renderOtherInfo()});
$("save-other-info").addEventListener("click",async()=>{const btn=$("save-other-info");btn.disabled=true;status("other-info-status","Enregistrement…");try{await set(ref(db,"siteContent/otherInfo"),{enabled:$("other-info-enabled").checked,blocks:otherInfoBlocks});status("other-info-status","Section « Autres infos » enregistrée.")}catch(e){status("other-info-status",e.message||"Enregistrement impossible.",true)}finally{btn.disabled=false}});
function renderOtherInfoPreview(){
 const root=$("other-info-preview");if(!root)return;root.replaceChildren();
 otherInfoBlocks.forEach(block=>{let node=null;
 if(block.type==="heading"){node=document.createElement("h3");node.textContent=block.title||"Titre"}
 else if(block.type==="text"){node=document.createElement("p");node.textContent=block.text||""}
 else if(block.type==="notice"){node=document.createElement("div");node.className="other-info-notice";const strong=document.createElement("strong"),p=document.createElement("p");strong.textContent=block.title||"Information";p.textContent=block.text||"";node.append(strong,p)}
 else if(block.type==="link"||block.type==="button"){node=document.createElement("a");node.href=String(block.url||"").startsWith("http")?block.url:"#";node.textContent=block.type==="button"?(block.label||"En savoir plus"):(block.title||"Lien");node.className=block.type==="button"?"soft-button full-button":"other-info-link";if(block.type==="button"&&block.openInNewTab!==false){node.target="_blank";node.rel="noopener noreferrer"}}
 else if(block.type==="image"){node=document.createElement("img");node.src=block.src||"";node.alt=block.alt||"";node.className="other-info-image"}
 else if(block.type==="divider"){node=document.createElement("hr")}
 else if(block.type==="customHtml"){node=document.createElement("iframe");node.title="Aperçu HTML";node.setAttribute("sandbox","");node.style.width=block.width||"100%";node.style.height=Math.max(80,Math.min(900,Number(block.height)||220))+"px";node.srcdoc="<!doctype html><html><meta charset=utf-8><style>body{font:14px Arial;margin:8px;color:#173b2c}img{max-width:100%}*{box-sizing:border-box}</style>"+(block.html||"")+"</html>"}
 if(node)root.append(node);
 });
 if(!otherInfoBlocks.length)root.innerHTML="<p class=empty>L’aperçu de la colonne Autres infos apparaîtra ici.</p>";
}
const welcomeIcons={leaf:"🌿",sprout:"🌱",recycle:"♻️",globe:"🌍",water:"💧",sun:"☀️",tree:"🌳",flower:"🌼",heart:"💚"};
function renderWelcomeIcon(){$("welcome-icon-preview").textContent=welcomeIcons[$("welcome-icon").value]||"🌿"}
$("welcome-icon").addEventListener("change",renderWelcomeIcon);
$("welcome-form").addEventListener("submit",async e=>{e.preventDefault();const btn=e.submitter;btn.disabled=true;status("welcome-status","Enregistrement…");try{await set(ref(db,"siteContent/homeWelcome"),{title:$("welcome-title-input").value.trim(),text:$("welcome-text-input").value.trim(),icon:$("welcome-icon").value});status("welcome-status","Encart « Infos importantes » enregistré.")}catch(err){status("welcome-status",err.message||"Enregistrement impossible.",true)}finally{btn.disabled=false}});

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
async function saveDocuments(){status("documents-status","Enregistrement dans Firebase…");try{await set(ref(db,"siteContent/documents"),documents);status("documents-status","Informations des documents enregistrées.")}catch(e){status("documents-status",e.message,true)}}

const templates=[
{id:"todo",name:"Liste de tâches",blocks:[{type:"heading",title:"Les actions à réaliser",text:"Organisons les étapes."},{type:"todo",id:"todo-main",title:"Nos actions",items:["Préparer le matériel","Informer les participants","Réaliser l’action","Faire le bilan"]}]},
{id:"counter",name:"Compteur et historique",blocks:[{type:"heading",title:"Notre progression",text:"Suivons les résultats."},{type:"counter",title:"Objectif collectif",value:0,target:100,unit:"actions réalisées"},{type:"notice",title:"Historique",text:"Raconte ici les étapes du projet."}]},
{id:"live-counter",name:"Compteur modifiable",blocks:[{type:"heading",title:"Notre compteur",text:"Le total peut être mis à jour depuis cette page."},{type:"liveCounter",id:"counter-main",title:"Compteur du projet",value:0,target:100,unit:"actions réalisées",editableUntil:""}]},
{id:"timeline",name:"Frise chronologique",blocks:[{type:"heading",title:"Les grandes étapes",text:"Le calendrier du projet."},{type:"timeline",items:[{date:"Étape 1",title:"Préparation",text:"Organiser le projet."},{date:"Étape 2",title:"Action",text:"Passer à l’action."},{date:"Étape 3",title:"Bilan",text:"Partager les résultats."}]}]},
{id:"gallery",name:"Galerie de réalisations",blocks:[{type:"heading",title:"Nos réalisations",text:"Quelques images du projet."},{type:"gallery",images:["images/realisation-1.jpg","images/realisation-2.jpg"]}]},
{id:"campaign",name:"Campagne écologique",blocks:[{type:"heading",title:"Agissons pour la planète !",text:"Une campagne pour faire évoluer les habitudes."},{type:"notice",title:"Le saviez-vous ?",text:"Ajoute un fait marquant."},{type:"todo",title:"Les gestes à adopter",items:["Éteindre les lumières","Trier les déchets","Économiser l’eau"]},{type:"button",label:"Découvrir les bons gestes",url:"https://www.ademe.fr/"}]},
{id:"event",name:"Événement et calendrier",blocks:[{type:"heading",title:"Rendez-vous à ne pas manquer",text:"Toutes les informations pratiques."},{type:"timeline",items:[{date:"À définir",title:"Préparation",text:"Organisation."},{date:"À définir",title:"Jour J",text:"Rendez-vous collectif."}]},{type:"notice",title:"Informations pratiques",text:"Lieu, horaires et matériel."}]},
{id:"free",name:"Page libre",blocks:[{type:"heading",title:"Bienvenue dans notre projet",text:"Présente ici ton idée."},{type:"text",text:"Clique sur les éléments pour modifier leur contenu."}]}
];
const labels={heading:"Titre",text:"Texte",divider:"Séparateur",notice:"Encadré info",image:"Image",gallery:"Galerie",button:"Bouton / lien",buttonGroup:"Groupe de boutons",todo:"Liste à cocher",timeline:"Frise chronologique",counter:"Compteur simple",liveCounter:"Compteur modifiable",customHtml:"Zone HTML",classTracker:"Suivi des classes",harvestCounter:"Compteur récolte",harvestUpdate:"Mise à jour récolte",harvestHistory:"Historique récolte"};
$("project-template").innerHTML=templates.map(t=>"<option value='"+t.id+"'>"+t.name+"</option>").join("");
$("project-icon").innerHTML=icons.map(i=>"<option value='"+i+"'>"+i+"</option>").join("");
let selected=-1,dragged=null;
function clone(x){return JSON.parse(JSON.stringify(x))}
function makeBlock(type){
 const examples={heading:{type,title:"Nouveau titre",text:"Une courte description"},text:{type,text:"Écris ton texte ici…"},divider:{type},notice:{type,title:"Information importante",text:"Écris une information utile."},image:{type,src:"",alt:""},gallery:{type,images:[""]},button:{type,label:"En savoir plus",url:"https://"},todo:{type,id:"todo-"+Date.now(),title:"Liste des actions",items:["Première tâche","Deuxième tâche"]},timeline:{type,items:[{date:"À définir",title:"Nouvelle étape",text:"Description."}]},counter:{type,id:"counter-"+Date.now(),title:"Notre objectif",value:0,target:100,unit:"actions"},liveCounter:{type:"liveCounter",id:"counter-"+Date.now(),title:"Compteur du projet",value:0,target:100,unit:"actions",editableUntil:""},classTracker:{type,title:"Suivi des interventions dans les classes"},harvestCounter:{type,title:"Total des boîtes récoltées"},harvestUpdate:{type,title:"Mettre à jour le compteur"},harvestHistory:{type,title:"Historique des mises à jour"},buttonGroup:{type,align:"center",buttons:[{label:"En savoir plus",url:"https://"}]},customHtml:{type,width:"100%",height:240,html:"<div>Bonjour !</div>"}};
 return clone(examples[type]||{type});
}
function legacyBlocks(p){
 if(Array.isArray(p.blocks)&&p.blocks.length)return clone(p.blocks).map((b,i)=>{if(["todo","counter","liveCounter"].includes(b.type)&&!b.id)b.id=b.type+"-"+i;if(b.type==="title")return {type:"heading",title:b.value||b.title||"Titre",text:b.text||""};if(b.type==="text")return {type:"text",text:b.value||b.text||""};if(b.type==="icon")return {type:"notice",title:b.value||"Icône",text:""};if(b.type==="image")return {type:"image",src:b.src||("images/"+(b.value||"")),alt:b.alt||""};return b});
 if(p.id==="boites-noel-etape-1"||p.progressSource==="boitesNoel")return [{type:"heading",title:"Suivi des interventions",text:"Retrouvez les passages prévus dans chaque classe."},makeBlock("classTracker")];
 if(p.id==="boites-noel-etape-2"||p.progressSource==="boitesNoelEtape2")return [makeBlock("heading"),makeBlock("harvestCounter"),makeBlock("harvestUpdate"),makeBlock("harvestHistory")];
 return [];
}
function renderProjects(){
 const list=$("projects-list");
 list.innerHTML=projects.length?projects.map(p=>"<article class='item-row'><div><strong>"+escapeHtml(p.title)+"</strong><small>"+escapeHtml(p.shortDescription||p.description||"")+" · "+escapeHtml(p.template||"Page personnalisée")+"</small></div><div class='item-actions'><button data-edit-project='"+escapeHtml(p.id)+"'>Ouvrir dans le constructeur</button></div></article>").join(""):'<p class="empty">Aucun projet.</p>';
 list.querySelectorAll("[data-edit-project]").forEach(b=>b.addEventListener("click",()=>openProject(b.dataset.editProject)));
 $("load-project-template").innerHTML='<option value="">Choisir un projet…</option>'+projects.map(p=>'<option value="'+escapeHtml(p.id)+'">'+escapeHtml(p.title)+'</option>').join("");
}
function syncLifecycleControls(){const completed=$("project-lifecycle-status").value==="completed";$("completed-banner-settings").hidden=!completed;$("banner-hide-date-wrap").hidden=$("banner-hide-mode").value!=="date"}
function openProject(id){
 editingId=id||null;const p=projects.find(x=>x.id===id)||{};editingPage="projet.html";
 $("project-title").value=p.title||"";$("project-short").value=p.shortDescription||"";$("project-description").value=p.description||"";$("project-icon").value=p.icon||"gift";$("project-visible").value=p.visibleFrom||"";$("project-status").value=p.status||"";$("project-lifecycle-status").value=p.lifecycleStatus||"inProgress";$("project-dates").value=p.dates||"";$("banner-hide-mode").value=p.banner?.hideMode||"date";$("banner-hide-date").value=p.banner?.hideDate||"";syncLifecycleControls();$("project-progress-source").value=p.progressSource||"";
 $("project-banner-enabled").checked=p.banner?.enabled===true||(p.banner?.enabled===undefined&&p.progressSource==="boitesNoelEtape2");$("banner-title").value=p.banner?.title||p.title||"";$("banner-subtitle").value=p.banner?.subtitle||p.description||"";$("banner-dates").value=p.banner?.dates||p.dates||"";$("banner-motion").checked=!!p.banner?.motion;$("banner-emojis").value=(p.banner?.emojis||["🎁","🎄","✨","⭐"]).join(" ");
 $("project-template").value=p.template||"free";$("banner-settings").hidden=!$("project-banner-enabled").checked;blocks=legacyBlocks(p);blocks.forEach((b,i)=>{if(["todo","counter","liveCounter"].includes(b.type)&&!b.id)b.id=b.type+"-"+i});$("badge-enabled").checked=!!p.badge?.enabled;$("badge-source").innerHTML=badgeOptions(p.badge?.sourceBlockId);selected=blocks.length?0:-1;
 $("project-editor").hidden=false;$("project-editor-title").textContent=id?"Modifier : "+(p.title||"Projet"):"Créer un projet";$("delete-project").hidden=!id;$("project-status-message").textContent="";$("builder-save-status").textContent="";renderBuilder();$("project-editor").scrollIntoView({behavior:"smooth",block:"start"});
}
$("add-project").addEventListener("click",()=>openProject(null));
$("close-project-editor").addEventListener("click",()=>$("project-editor").hidden=true);
function renderPreview(){
 const enabled=$("project-banner-enabled").checked;$("preview-banner").hidden=!enabled;
 const badgeBlock=blocks.find(b=>b.id===$("badge-source").value)||blocks.find(b=>["todo","counter","liveCounter"].includes(b.type));
 const badgePreview=badgeBlock?'<div class="preview-banner-progress"><strong>'+escapeHtml(badgeBlock.type==="todo"?"0 / "+(badgeBlock.items||[]).length+" tâches":(Number(badgeBlock.value)||0).toLocaleString("fr-FR")+" / "+(Number(badgeBlock.target)||0).toLocaleString("fr-FR")+" "+(badgeBlock.unit||""))+'</strong><div class="track"><span style="width:'+(badgeBlock.type==="todo"?0:(Number(badgeBlock.target)>0?Math.min(100,(Number(badgeBlock.value)||0)/Number(badgeBlock.target)*100):0))+'%"></span></div><small>'+escapeHtml(badgeBlock.type==="todo"?"Progression des tâches":"Progression de l’objectif")+'</small></div>':"";
 $("preview-banner").innerHTML=enabled?'<small class="preview-status preview-status--'+escapeHtml($("project-lifecycle-status").value)+'">'+escapeHtml($("project-status").value||"PROJET ÉCO-DÉLÉGUÉS")+'</small><h1>'+escapeHtml($("banner-title").value||$("project-title").value||"Titre du projet")+'</h1><p>'+escapeHtml($("banner-subtitle").value||$("project-description").value||"")+'</p><small>'+escapeHtml($("banner-dates").value||$("project-dates").value||"")+'</small>'+($("badge-enabled").checked?badgePreview:"")+($("banner-motion").checked?'<span class="preview-emojis">'+escapeHtml($("banner-emojis").value)+'</span>':""):"";
 $("preview-blocks").innerHTML=blocks.map((b,i)=>{
 const sel=i===selected?" selected":"",a='class="preview-block'+(b.type==="notice"?" notice-block":"")+sel+'" data-block-index="'+i+'" draggable="true"';
 if(b.type==="divider")return "<div "+a+"><hr></div>";
 if(b.type==="heading")return "<article "+a+"><h2>"+escapeHtml(b.title||"Titre de section")+"</h2><p>"+escapeHtml(b.text||"")+"</p></article>";
 if(b.type==="text")return "<article "+a+"><p>"+escapeHtml(b.text||"").replace(/\n/g,"<br>")+"</p></article>";
 if(b.type==="notice")return "<article "+a+"><strong>ⓘ "+escapeHtml(b.title||"Information")+"</strong><p>"+escapeHtml(b.text||"")+"</p></article>";
 if(b.type==="image")return "<article "+a+"><h3>"+escapeHtml(b.title||"")+"</h3><img class='preview-image' src='"+escapeHtml(b.src||"")+"' alt='"+escapeHtml(b.alt||"")+"' onerror='this.style.display=\"none\"'><small>"+escapeHtml(b.src||"Adresse de l’image à renseigner")+"</small></article>";
 if(b.type==="gallery")return "<article "+a+"><h3>"+escapeHtml(b.title||"Galerie")+"</h3>"+(b.images||[]).map(src=>"<p>▧ "+escapeHtml(src)+"</p>").join("")+"</article>";
 if(b.type==="button")return "<article "+a+" style='text-align:center'><span class='preview-button'>"+escapeHtml(b.label||"En savoir plus")+" ↗</span></article>";
 if(b.type==="todo")return "<article "+a+"><h3>"+escapeHtml(b.title||"Liste à cocher")+"</h3>"+(b.items||[]).map(x=>"<p>☐ "+escapeHtml(x)+"</p>").join("")+"<small>Cases interactives · progression enregistrée</small></article>";
 if(b.type==="customHtml"){const safe=String(b.html||"").replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,"").replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi,"");const height=Math.max(80,Math.min(800,Number(b.height)||240));return "<article "+a+"><iframe title='Aperçu HTML' sandbox='' style='width:"+escapeHtml(b.width||"100%")+";height:"+height+"px;border:0' srcdoc='"+escapeHtml(safe)+"'></iframe></article>";}
 if(b.type==="buttonGroup")return "<article "+a+" style='text-align:"+(b.align||"center")+"'>"+(b.buttons||[]).map(x=>"<span class='preview-button'>"+escapeHtml(x.label)+" ↗</span>").join(" ")+"</article>";
 if(b.type==="timeline")return "<article "+a+"><h3>Frise chronologique</h3>"+(b.items||[]).map(x=>"<p><b>"+escapeHtml(x.date)+"</b> · <strong>"+escapeHtml(x.title)+"</strong><br>"+escapeHtml(x.text)+"</p>").join("")+"</article>";
 if(b.type==="counter"||b.type==="liveCounter")return "<article "+a+"><h3>"+escapeHtml(b.title||"Compteur")+"</h3><strong class='preview-count'>"+escapeHtml(b.value||0)+" / "+escapeHtml(b.target||100)+"</strong><p>"+escapeHtml(b.unit||"actions")+"</p>"+(b.type==="liveCounter"?"<small>Modifiable depuis la page avec un code à 3 chiffres</small>":"")+"</article>";
 return "<article "+a+"><h3>"+escapeHtml(b.title||labels[b.type])+"</h3><p class='dynamic-placeholder'>↗ "+escapeHtml(labels[b.type])+" · données Firebase conservées</p></article>";
 }).join("");
 $("preview-blocks").querySelectorAll("[data-block-index]").forEach(el=>{
 el.addEventListener("click",()=>{selected=Number(el.dataset.blockIndex);renderBuilder()});
 el.addEventListener("dragstart",e=>{dragged=Number(el.dataset.blockIndex);e.dataTransfer.effectAllowed="move"});
 el.addEventListener("dragover",e=>e.preventDefault());
 el.addEventListener("drop",e=>{e.preventDefault();const to=Number(el.dataset.blockIndex);if(dragged===null||dragged===to)return;const m=blocks.splice(dragged,1)[0];blocks.splice(to,0,m);selected=to;dragged=null;renderBuilder()});
 });
}
function renderInspector(){
 const box=$("inspector-fields"),b=blocks[selected];$("delete-selected-block").disabled=!b;$("move-block-up").disabled=!b||selected<=0;$("move-block-down").disabled=!b||selected>=blocks.length-1;
 if(!b){box.innerHTML='<p class="inspector-empty">Sélectionne un bloc dans l’aperçu.</p>';return}
 let html="",field=(label,key,val)=>'<label>'+label+'<input data-prop="'+key+'" value="'+escapeHtml(val??"")+'"></label>';
 if(["heading","notice","counter","liveCounter","todo","timeline","classTracker","harvestCounter","harvestUpdate","harvestHistory","gallery","image","buttonGroup"].includes(b.type))html+=field("Titre","title",b.title||"");
 if(["heading","notice"].includes(b.type))html+='<label>Description / contenu<textarea data-prop="text" rows="4">'+escapeHtml(b.text||"")+'</textarea></label>';
 if(b.type==="text")html+='<label>Texte<textarea data-prop="text" rows="7">'+escapeHtml(b.text||"")+'</textarea></label>';
 if(b.type==="image")html+=field("Adresse de l’image","src",b.src||"")+field("Texte alternatif","alt",b.alt||"");
 if(b.type==="button")html+=field("Texte du bouton","label",b.label||"")+field("Adresse du lien","url",b.url||"https://");
 if(b.type==="buttonGroup")html+='<label>Alignement<select data-prop="align"><option value="center">Centré</option><option value="left">À gauche</option><option value="right">À droite</option></select></label><label>Boutons : un par ligne, format texte | URL<textarea data-buttons rows="6">'+escapeHtml((b.buttons||[]).map(x=>x.label+" | "+x.url).join("\n"))+'</textarea></label><button type="button" data-add-button>＋ Ajouter un bouton</button>';
 if(["counter","liveCounter"].includes(b.type))html+=field("Valeur initiale","value",b.value??0)+field("Objectif","target",b.target??100)+field("Unité","unit",b.unit||"actions")+(b.type==="liveCounter"?field("Date limite de modification","editableUntil",b.editableUntil||""):"");
 if(b.type==="todo")html+='<label>Une tâche par ligne<textarea data-list="items" rows="7">'+escapeHtml((b.items||[]).join("\n"))+'</textarea></label><p class="inspector-note">Les cases sont cochables sur la page du projet et la progression est sauvegardée.</p>';
 if(b.type==="timeline")html+='<label>Étapes : date | titre | description<textarea data-timeline rows="8">'+escapeHtml((b.items||[]).map(x=>[x.date,x.title,x.text].join(" | ")).join("\n"))+'</textarea></label>';
 if(b.type==="gallery")html+='<label>Images : une adresse par ligne<textarea data-list="images" rows="6">'+escapeHtml((b.images||[]).join("\n"))+'</textarea></label>';
 if(b.type==="customHtml")html+=field("Largeur (ex. 100%, 800px)","width",b.width||"100%")+field("Hauteur en pixels","height",b.height||240)+'<label>Code HTML<textarea data-prop="html" rows="12" spellcheck="false">'+escapeHtml(b.html||"")+'</textarea></label><p class="inspector-note">Les scripts et styles actifs sont neutralisés pour protéger le site.</p>';
 if(b.type==="liveCounter")html+='<p class="inspector-note">Compteur modifiable sur la page publique avec le code à trois chiffres lié au code de publication.</p>';
 if(b.type==="classTracker")html+='<p class="inspector-note">Le suivi des classes reste connecté à boitesNoel/status.</p>';
 if(["harvestCounter","harvestUpdate","harvestHistory"].includes(b.type))html+='<p class="inspector-note">Réutilise le compteur, le formulaire et l’historique Firebase existants. Aucune donnée n’est réinitialisée.</p>';
 if(b.type==="divider")html='<p class="inspector-note">Séparateur visuel entre deux sections.</p>';
 box.innerHTML=html||'<p class="inspector-note">Aucun réglage supplémentaire.</p>';
 box.querySelectorAll("[data-prop]").forEach(el=>{el.value=b[el.dataset.prop]??el.value;const update=()=>{b[el.dataset.prop]=el.value;renderPreview()};el.addEventListener("input",update);el.addEventListener("change",update)});
 const buttonLines=box.querySelector("[data-buttons]");if(buttonLines)buttonLines.addEventListener("input",()=>{b.buttons=buttonLines.value.split("\n").filter(Boolean).map(line=>{const x=line.split("|");return {label:(x[0]||"Bouton").trim(),url:(x.slice(1).join("|")||"https://").trim()}});renderPreview()});
 box.querySelector("[data-add-button]")?.addEventListener("click",()=>{b.buttons=b.buttons||[];b.buttons.push({label:"Nouveau bouton",url:"https://"});renderBuilder()});
 box.querySelectorAll("[data-list]").forEach(el=>el.addEventListener("input",()=>{b[el.dataset.list]=el.value.split("\n").map(x=>x.trim()).filter(Boolean);renderPreview()}));
 box.querySelectorAll("[data-timeline]").forEach(el=>el.addEventListener("input",()=>{b.items=el.value.split("\n").filter(Boolean).map(line=>{const p=line.split("|").map(x=>x.trim());return {date:p[0]||"",title:p[1]||"",text:p.slice(2).join(" | ")}});renderPreview()}));
}
function badgeOptions(selectedId){return '<option value="">Détection automatique</option>'+blocks.filter(b=>["todo","counter","liveCounter"].includes(b.type)).map((b,i)=>'<option value="'+escapeHtml(b.id||b.type+"-"+i)+'" '+((b.id||b.type+"-"+i)===selectedId?"selected":"")+'>'+escapeHtml(b.title||(b.type==="todo"?"Liste à cocher":"Compteur"))+'</option>').join("")}
function renderBuilder(){const previous=$("badge-source").value;renderPreview();renderInspector();$("badge-source").innerHTML=badgeOptions(previous);const candidates=blocks.filter(b=>["todo","counter","liveCounter"].includes(b.type));$("badge-help").textContent=candidates.length?"Progression détectée : "+candidates.length+" élément(s) interactif(s).":"Ajoute une liste à cocher ou un compteur pour activer cette option.";if(!candidates.length)$("badge-enabled").checked=false;renderPreview()}
document.querySelectorAll("[data-tool]").forEach(btn=>{
 btn.addEventListener("click",()=>{blocks.push(makeBlock(btn.dataset.tool));selected=blocks.length-1;renderBuilder()});
 btn.addEventListener("dragstart",e=>{e.dataTransfer.setData("text/plain",btn.dataset.tool);e.dataTransfer.effectAllowed="copy"});
});
$("builder-canvas").addEventListener("dragover",e=>e.preventDefault());
$("builder-canvas").addEventListener("drop",e=>{const type=e.dataTransfer.getData("text/plain");if(!type||!labels[type])return;e.preventDefault();const target=e.target.closest("[data-block-index]"),at=target?Number(target.dataset.blockIndex):blocks.length;blocks.splice(at,0,makeBlock(type));selected=at;renderBuilder()});
$("canvas-drop-end").addEventListener("click",()=>{blocks.push(makeBlock("text"));selected=blocks.length-1;renderBuilder()});
$("delete-selected-block").addEventListener("click",()=>{if(selected<0)return;blocks.splice(selected,1);selected=Math.min(selected,blocks.length-1);renderBuilder()});
$("move-block-up").addEventListener("click",()=>{if(selected<=0)return;[blocks[selected-1],blocks[selected]]=[blocks[selected],blocks[selected-1]];selected--;renderBuilder()});
$("move-block-down").addEventListener("click",()=>{if(selected<0||selected>=blocks.length-1)return;[blocks[selected+1],blocks[selected]]=[blocks[selected],blocks[selected+1]];selected++;renderBuilder()});
["project-title","project-description","project-status","project-dates","banner-title","banner-subtitle","banner-dates","banner-emojis","project-banner-enabled","banner-motion","badge-enabled"].forEach(id=>$(id).addEventListener("input",renderPreview));
$("project-lifecycle-status").addEventListener("change",()=>{syncLifecycleControls();renderPreview()});$("banner-hide-mode").addEventListener("change",syncLifecycleControls);
$("preview-width").addEventListener("change",()=>$("builder-canvas").classList.toggle("mobile-preview",$("preview-width").value==="mobile"));
$("badge-source").addEventListener("change",renderPreview);
$("project-banner-enabled").addEventListener("change",()=>{$("banner-settings").hidden=!$("project-banner-enabled").checked;renderPreview()});
$("apply-template").addEventListener("click",()=>{const t=templates.find(x=>x.id===$("project-template").value);if(!t)return;if(!confirm("Remplacer les blocs actuels par le modèle « "+t.name+" » ?"))return;blocks=clone(t.blocks);selected=0;renderBuilder()});
$("load-existing-project").addEventListener("click",()=>{const p=projects.find(x=>x.id===$("load-project-template").value);if(!p)return;if(!confirm("Charger le contenu de « "+p.title+" » ? Le projet source ne sera pas modifié."))return;blocks=legacyBlocks(p);$("project-template").value=p.template||"free";selected=blocks.length?0:-1;renderBuilder()});
function saveProject(){
 const title=$("project-title").value.trim();if(!title){status("project-status-message","Ajoute un titre au projet.",true);return}
 const id=editingId||title.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
 if(!editingId&&projects.some(x=>x.id===id)){status("project-status-message","Un projet utilise déjà cet identifiant.",true);return}
 const originalProject=projects.find(x=>x.id===id)||{};
 const p={...originalProject,id,title,shortDescription:$("project-short").value.trim(),description:$("project-description").value.trim(),icon:$("project-icon").value,visibleFrom:$("project-visible").value,status:$("project-status").value.trim(),lifecycleStatus:$("project-lifecycle-status").value,dates:$("project-dates").value.trim(),page:originalProject.page||"projet.html",template:$("project-template").value,progressSource:$("project-progress-source").value.trim(),badge:{enabled:$("badge-enabled").checked,sourceBlockId:$("badge-source").value||""},banner:{enabled:$("project-banner-enabled").checked,title:$("banner-title").value,subtitle:$("banner-subtitle").value,dates:$("banner-dates").value,motion:$("banner-motion").checked,emojis:$("banner-emojis").value.trim().split(/\s+/).filter(Boolean),hideMode:$("banner-hide-mode").value,hideDate:$("banner-hide-date").value},blocks:clone(blocks)};
 const i=projects.findIndex(x=>x.id===id);if(i>=0)projects[i]=p;else projects.push(p);
 $("save-project").disabled=$("save-project-bottom").disabled=true;status("builder-save-status","Enregistrement dans Firebase…");
 set(ref(db,"siteContent/projects"),{featuredProjectId,projects}).then(()=>{renderProjects();renderHomeDisplayStatus();status("builder-save-status","Projet enregistré.");status("project-status-message","Projet enregistré dans Firebase.");$("project-editor").hidden=true}).catch(err=>{status("builder-save-status",err.message,true);status("project-status-message",err.message,true)}).finally(()=>{$("save-project").disabled=$("save-project-bottom").disabled=false});
}
$("save-project").addEventListener("click",saveProject);$("save-project-bottom").addEventListener("click",saveProject);
$("delete-project").addEventListener("click",async()=>{if(!editingId||!confirm("Supprimer définitivement ce projet ?"))return;projects=projects.filter(p=>p.id!==editingId);if(featuredProjectId===editingId)featuredProjectId=projects[0]?.id||"";try{await set(ref(db,"siteContent/projects"),{featuredProjectId,projects});renderProjects();renderHomeDisplayStatus();$("project-editor").hidden=true;status("project-status-message","Projet supprimé.")}catch(e){status("project-status-message",e.message,true)}});

const ecoClasses=["6e A","6e B","6e C","6e D","6e E","6e F","5e A","5e B","5e C","5e D","5e E","4e A","4e B","4e C","4e D","4e E","3e A","3e B","3e C","3e D"];
$("eco-class").innerHTML='<option value="">Choisir une classe…</option>'+ecoClasses.map(c=>'<option value="'+c+'">'+c+'</option>').join("");
let editingEcoId=null;
function surnameInitials(v){return String(v||"").trim().replaceAll("-"," ").split(" ").filter(Boolean).map(x=>Array.from(x)[0].toLocaleUpperCase("fr-FR")+".").join(" ")}
function renderEcoDelegues(){const list=$("eco-delegues-list");if(!list)return;const order={"6e":1,"5e":2,"4e":3,"3e":4};ecoDelegues.sort((a,b)=>(order[a.className.slice(0,2)]||9)-(order[b.className.slice(0,2)]||9)||a.className.localeCompare(b.className,"fr")||a.firstName.localeCompare(b.firstName,"fr"));$("eco-count").textContent=ecoDelegues.length+" élève(s)";if(!ecoDelegues.length){list.innerHTML='<p class="empty">Aucun éco-délégué enregistré.</p>';return}list.innerHTML=ecoDelegues.map((e,i)=>'<article class="item-row"><div><strong>'+escapeHtml(e.firstName)+' '+escapeHtml(e.initials)+'</strong><small>'+escapeHtml(e.className)+(e.note?' · '+escapeHtml(e.note):'')+'</small></div><div class="item-actions"><button type="button" data-eco-edit="'+i+'">Modifier</button><button type="button" data-eco-delete="'+i+'">Supprimer</button></div></article>').join("");list.querySelectorAll("[data-eco-edit]").forEach(b=>b.addEventListener("click",()=>{const e=ecoDelegues[Number(b.dataset.ecoEdit)];editingEcoId=e.id;$("eco-first-name").value=e.firstName;$("eco-last-name").value="";$("eco-class").value=e.className;$("eco-note").value=e.note||"";$("eco-submit").textContent="Enregistrer";$("eco-cancel").hidden=false;status("eco-status","Ressaisis le nom complet pour modifier ses initiales.")}));list.querySelectorAll("[data-eco-delete]").forEach(b=>b.addEventListener("click",async()=>{const e=ecoDelegues[Number(b.dataset.ecoDelete)];if(!confirm("Supprimer cet éco-délégué ?"))return;ecoDelegues=ecoDelegues.filter(x=>x.id!==e.id);await saveEcoDelegues()}))}
async function saveEcoDelegues(){status("eco-status","Enregistrement…");try{await set(ref(db,"siteContent/ecoDelegues"),ecoDelegues);renderEcoDelegues();status("eco-status","Annuaire enregistré.")}catch(e){status("eco-status",e.message,true)}}
function resetEcoForm(){editingEcoId=null;$("eco-form").reset();$("eco-submit").textContent="＋ Ajouter l’éco-délégué";$("eco-cancel").hidden=true}
$("eco-form").addEventListener("submit",async e=>{e.preventDefault();const firstName=$("eco-first-name").value.trim(),lastName=$("eco-last-name").value.trim(),className=$("eco-class").value;if(!firstName||!lastName||!className)return;const id=editingEcoId||("eco-"+Date.now());const value={id,firstName,initials:surnameInitials(lastName),className,note:$("eco-note").value.trim()};if(editingEcoId)ecoDelegues=ecoDelegues.map(x=>x.id===editingEcoId?value:x);else ecoDelegues.push(value);await saveEcoDelegues();resetEcoForm()});
$("eco-cancel").addEventListener("click",resetEcoForm);