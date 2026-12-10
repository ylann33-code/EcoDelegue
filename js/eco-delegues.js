import { connectFirebase, ref, get } from "./firebase.js";
const root=document.getElementById("directory"),status=document.getElementById("directory-status");
const levels=[["Sixième","6e",["A","B","C","D","E","F"]],["Cinquième","5e",["A","B","C","D","E"]],["Quatrième","4e",["A","B","C","D","E"]],["Troisième","3e",["A","B","C","D"]]];
async function load(){
 try{
  const db=await connectFirebase(),snap=await get(ref(db,"siteContent/ecoDelegues"));
  const raw=snap.val(),entries=Array.isArray(raw)?raw:Object.values(raw||{});
  root.replaceChildren();let visible=0;
  for(const [levelName,prefix,letters] of levels){
   const levelEntries=entries.filter(e=>e&&typeof e.firstName==="string"&&typeof e.initials==="string"&&typeof e.className==="string"&&e.className.startsWith(prefix+" "));
   if(!levelEntries.length)continue;
   const section=document.createElement("section");section.className="level-section";
   const heading=document.createElement("div");heading.className="level-heading";
   const title=document.createElement("h2");title.textContent=levelName;
   const count=document.createElement("span");count.className="level-count";count.textContent=levelEntries.length+" éco-délégué"+(levelEntries.length>1?"s":"");
   heading.append(title,count);section.append(heading);
   const grid=document.createElement("div");grid.className="class-grid";
   for(const letter of letters){
    const className=prefix+" "+letter;
    const people=levelEntries.filter(e=>e.className===className).sort((a,b)=>a.firstName.localeCompare(b.firstName,"fr"));
    if(!people.length)continue;
    const card=document.createElement("article");card.className="class-card";
    const cardHead=document.createElement("div");cardHead.className="class-card-heading";
    const classTitle=document.createElement("h3");classTitle.textContent=className;
    const badge=document.createElement("span");badge.className="people-count";badge.textContent=String(people.length);
    cardHead.append(classTitle,badge);
    const list=document.createElement("ul");list.className="student-list";
    people.forEach(person=>{
     const li=document.createElement("li");li.className="student-item";
     const avatar=document.createElement("span");avatar.className="student-avatar";
     avatar.textContent=Array.from(person.firstName.trim())[0]?.toLocaleUpperCase("fr-FR")||"É";
     const details=document.createElement("span");details.className="student-details";
     const name=document.createElement("strong");name.textContent=person.firstName+" "+person.initials;
     details.append(name);
     if(person.note){const note=document.createElement("small");note.textContent=person.note;details.append(note)}
     li.append(avatar,details);list.append(li);
    });
    card.append(cardHead,list);grid.append(card);visible+=people.length;
   }
   section.append(grid);root.append(section);
  }
  if(!visible){const empty=document.createElement("div");empty.className="directory-empty";empty.innerHTML="<strong>Aucun éco-délégué n’est encore affiché.</strong><p>La liste sera disponible dès que les informations auront été ajoutées.</p>";root.append(empty)}
 }catch(error){console.error(error);root.innerHTML='<div class="directory-empty">Impossible de charger l’annuaire pour le moment.</div>';status.textContent="Vérifie la connexion au service."}
}
load();