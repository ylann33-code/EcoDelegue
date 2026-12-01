const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getDatabase } = require("firebase-admin/database");
const { getAuth } = require("firebase-admin/auth");
const crypto = require("node:crypto");

initializeApp({ databaseURL: "https://eco-delegue-default-rtdb.europe-west1.firebasedatabase.app" });
const db = getDatabase();

// La connexion admin est appelée avant toute authentification : la fonction doit
// être publiquement invocable, tandis que les opérations d’écriture restent
// protégées par le jeton administrateur et les contrôles requireAdmin().
const CALLABLE_OPTIONS = { region: "europe-west1", cors: ["https://ylann33-code.github.io"], invoker: "public" };

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}
function requireAdmin(request) {
  if (!request.auth || request.auth.token.admin !== true) {
    throw new HttpsError("permission-denied", "Connexion administrateur requise.");
  }
}
function cleanText(value, max, field) {
  if (typeof value !== "string" || value.length > max) {
    throw new HttpsError("invalid-argument", "Champ invalide : " + field);
  }
  return value.trim();
}
function validateDocs(docs) {
  if (!Array.isArray(docs) || docs.length > 200) throw new HttpsError("invalid-argument", "Catalogue de documents invalide.");
  return docs.map((doc, i) => {
    if (!doc || typeof doc !== "object") throw new HttpsError("invalid-argument", "Document invalide.");
    const file = cleanText(doc.file, 240, "file");
    if (!/^[a-zA-Z0-9_./-]+$/.test(file) || file.startsWith("/") || file.split("/").includes("..")) {
      throw new HttpsError("invalid-argument", "Chemin de document invalide.");
    }
    return {
      id: cleanText(String(doc.id || "document-" + i), 100, "id"),
      title: cleanText(doc.title, 140, "title"),
      date: cleanText(String(doc.date || ""), 30, "date"),
      file,
      description: cleanText(String(doc.description || ""), 500, "description")
    };
  });
}
function validateProjects(projects) {
  if (!Array.isArray(projects) || projects.length > 100) throw new HttpsError("invalid-argument", "Catalogue de projets invalide.");
  return projects.map((p, i) => {
    if (!p || typeof p !== "object") throw new HttpsError("invalid-argument", "Projet invalide.");
    const id = cleanText(p.id, 80, "id");
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new HttpsError("invalid-argument", "Identifiant de projet invalide.");
    return {
      ...p,
      id,
      title: cleanText(p.title, 120, "title"),
      description: cleanText(String(p.description || ""), 1000, "description"),
      shortDescription: cleanText(String(p.shortDescription || ""), 180, "shortDescription"),
      icon: cleanText(String(p.icon || "leaf"), 40, "icon"),
      visibleFrom: cleanText(String(p.visibleFrom || ""), 20, "visibleFrom"),
      page: cleanText(String(p.page || "projet.html"), 120, "page")
    };
  });
}

exports.verifyAdminPassword = onCall({ ...CALLABLE_OPTIONS, maxInstances: 3 }, async (request) => {
  const password = request.data && request.data.password;
  if (typeof password !== "string" || password.length < 1 || password.length > 128) {
    throw new HttpsError("invalid-argument", "Mot de passe invalide.");
  }
  const ip = String(request.rawRequest.ip || "unknown");
  const key = crypto.createHash("sha256").update(ip).digest("hex").slice(0, 32);
  const attemptRef = db.ref("_adminLoginAttempts/" + key);
  const now = Date.now();
  let locked = false;
  await attemptRef.transaction(current => {
    const state = current && typeof current === "object" ? current : { count: 0, until: 0 };
    if (Number(state.until) > now) { locked = true; return state; }
    if (Number(state.windowStart || 0) < now - 15 * 60 * 1000) return { count: 0, windowStart: now, until: 0 };
    return state;
  });
  if (locked) throw new HttpsError("resource-exhausted", "Trop de tentatives. Réessaie dans quelques minutes.");

  const stored = await db.ref("motDePasseAdmin").get();
  const expected = stored.exists() ? String(stored.val()) : "";
  if (!expected || !safeEqual(password, expected)) {
    await attemptRef.transaction(current => {
      const state = current && typeof current === "object" ? current : { count: 0, windowStart: now };
      const count = Number(state.count || 0) + 1;
      return { count, windowStart: Number(state.windowStart || now), until: count >= 5 ? now + 15 * 60 * 1000 : 0 };
    });
    throw new HttpsError("unauthenticated", "Mot de passe incorrect.");
  }
  await attemptRef.remove();
  const token = await getAuth().createCustomToken("eco-delegue-admin", { admin: true });
  return { token };
});

exports.initializeAdminCatalog = onCall(CALLABLE_OPTIONS, async (request) => {
  requireAdmin(request);
  const docsRef = db.ref("siteContent/documents");
  const projectsRef = db.ref("siteContent/projects");
  const [docsSnap, projectsSnap] = await Promise.all([docsRef.get(), projectsRef.get()]);
  if (!docsSnap.exists() && Array.isArray(request.data.documents)) {
    await docsRef.set(validateDocs(request.data.documents));
  }
  const projectPayload = request.data.projects;
  if (!projectsSnap.exists() && projectPayload && Array.isArray(projectPayload.projects)) {
    await projectsRef.set({
      featuredProjectId: cleanText(String(projectPayload.featuredProjectId || ""), 80, "featuredProjectId"),
      projects: validateProjects(projectPayload.projects)
    });
  }
  return {
    documentsInitialized: docsSnap.exists() || Array.isArray(request.data.documents),
    projectsInitialized: projectsSnap.exists() || !!(projectPayload && Array.isArray(projectPayload.projects))
  };
});

exports.saveAdminDocuments = onCall(CALLABLE_OPTIONS, async (request) => {
  requireAdmin(request);
  const documents = validateDocs(request.data.documents);
  await db.ref("siteContent/documents").set(documents);
  return { count: documents.length };
});

exports.saveAdminProjects = onCall(CALLABLE_OPTIONS, async (request) => {
  requireAdmin(request);
  const projects = validateProjects(request.data.projects);
  const featuredProjectId = cleanText(String(request.data.featuredProjectId || ""), 80, "featuredProjectId");
  await db.ref("siteContent/projects").set({ featuredProjectId, projects });
  return { count: projects.length };
});

exports.publishAdminAnnouncement = onCall(CALLABLE_OPTIONS, async (request) => {
  requireAdmin(request);
  const title = cleanText(request.data.title, 100, "title");
  const author = cleanText(request.data.author, 60, "author");
  const text = cleanText(request.data.text, 5000, "text");
  if (!title || !author || !text) throw new HttpsError("invalid-argument", "Tous les champs sont obligatoires.");
  const ref = db.ref("announcements").push();
  await ref.set({ title, author, text, createdAt: Date.now() });
  return { id: ref.key };
});