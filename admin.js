/* =========================================================
   LGMA — Panel admin (Firebase Auth + Firestore)
   ========================================================= */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const euro = (n) => (Math.round(n * 100) / 100).toLocaleString("fr-FR");

const STATUSES = [
  { id: "nouvelle", label: "Nouvelle", short: "Nouvelle", c: "#c6ff3d", icon: "✦" },
  { id: "contacte", label: "Contacté", short: "Contacté", c: "#22d3ee", icon: "☎" },
  { id: "en_cours", label: "En cours", short: "En cours", c: "#a78bfa", icon: "⚙" },
  { id: "terminee", label: "Terminée", short: "Terminée", c: "#34d399", icon: "✓" },
  { id: "annulee", label: "Annulée", short: "Annulée", c: "#f87171", icon: "✕" },
];
const ST = Object.fromEntries(STATUSES.map((s) => [s.id, s]));
const catLabel = (cat) => (typeof CATEGORIES !== "undefined" && CATEGORIES[cat] ? CATEGORIES[cat].label : "Autre");

const ui = { view: "overview", tab: "all", q: "", sector: "", sort: "recent", unseen: false, openId: null };
let orders = [];
let api = null;            // couche de données (Firebase ou démo)
let firstLoad = true;
let knownIds = new Set();

/* ---------- Utilitaires ---------- */
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2600);
}
function hue(str) { let h = 0; for (const ch of String(str)) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; }
function initials(name) { return String(name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?"; }
function avatar(o) { return `<span class="cav" style="--h:${hue(o.client.nom)}">${esc(initials(o.client.nom))}</span>`; }
function ago(d) {
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  if (s < 86400 * 7) return `il y a ${Math.floor(s / 86400)} j`;
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}
const fmtDate = (d) => d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
const fmtFull = (d) => d.toLocaleString("fr-FR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
function ageBadge(o) {
  const h = (Date.now() - o.createdAt.getTime()) / 3600000;
  const cls = h > 48 ? "late" : h > 24 ? "warn" : "";
  return `<span class="age ${cls}">${h > 24 ? "⏱ " : ""}${ago(o.createdAt)}</span>`;
}
function normalize(id, d) {
  const ts = d.createdAt;
  const createdAt = ts?.toDate ? ts.toDate() : ts instanceof Date ? ts : new Date(ts || Date.now());
  return {
    id, createdAt,
    statut: ST[d.statut] ? d.statut : "nouvelle",
    vu: !!d.vu,
    business: d.business || { name: "—", cat: "autre", icon: "✨" },
    options: Array.isArray(d.options) ? d.options : [],
    base: d.base ?? 50, total: d.total ?? 0,
    client: { nom: "", entreprise: "", email: "", tel: "", ville: "", siteActuel: "", delai: "", ...(d.client || {}) },
    message: d.message || "", notes: d.notes || "",
    historique: Array.isArray(d.historique) ? d.historique : [],
    etapes: d.etapes && typeof d.etapes === "object" ? d.etapes : {},
    action: d.action || "", actionDate: d.actionDate || "",
    remise: +d.remise || 0, manuel: !!d.manuel, source: d.source || "",
  };
}

/* =========================================================
   COUCHE DE DONNÉES
   ========================================================= */
async function firebaseApi() {
  const SDK = window.FIREBASE_SDK;
  const [{ initializeApp }, auth, fs] = await Promise.all([
    import(SDK + "firebase-app.js"), import(SDK + "firebase-auth.js"), import(SDK + "firebase-firestore.js"),
  ]);
  const app = initializeApp(window.FIREBASE_CONFIG);
  const a = auth.getAuth(app);
  const db = fs.getFirestore(app);
  let unsub = null;
  return {
    demo: false,
    onUser: (cb) => auth.onAuthStateChanged(a, cb),
    login: (email, pass) => auth.signInWithEmailAndPassword(a, email, pass),
    logout: () => { unsub?.(); return auth.signOut(a); },
    listen(onData, onError) {
      const q = fs.query(fs.collection(db, "commandes"), fs.orderBy("createdAt", "desc"));
      unsub = fs.onSnapshot(q, (snap) => onData(snap.docs.map((d) => normalize(d.id, d.data()))), onError);
    },
    update: (id, data) => fs.updateDoc(fs.doc(db, "commandes", id), data),
    remove: (id) => fs.deleteDoc(fs.doc(db, "commandes", id)),
    create: async (data) => (await fs.addDoc(fs.collection(db, "commandes"), { ...data, createdAt: fs.serverTimestamp() })).id,
  };
}

function demoApi() {
  const pick = (arr, i) => arr[i % arr.length];
  const names = ["Sarah Benali", "Lucas Martin", "Inès Moreau", "Karim Haddad", "Julie Petit", "Mehdi Rahmani", "Chloé Bernard", "Thomas Roux", "Yasmine Diallo", "Hugo Lefèvre", "Léa Fontaine", "Nabil Cherif", "Emma Garnier", "Rayan Ziani"];
  const bizIdx = [0, 13, 2, 16, 72, 1, 85, 64, 12, 93, 19, 28, 40, 3];
  const statuts = ["nouvelle", "nouvelle", "nouvelle", "contacte", "en_cours", "terminee", "terminee", "contacte", "en_cours", "terminee", "annulee", "nouvelle", "terminee", "en_cours"];
  const hoursAgo = [0.3, 5, 30, 52, 70, 120, 190, 26, 96, 260, 140, 60, 300, 12];
  const msgs = ["Je voudrais un site moderne en noir et or, avec mes horaires et mes tarifs. J'ai déjà un logo.", "Besoin de la commande par QR code pour 12 tables. Couleurs rouge et blanc.", "", "On veut quelque chose de simple mais pro, avec nos réalisations en photo.", "Lien Instagram : @exemple — j'aimerais un site comme celui de mon concurrent mais en mieux 😄"];
  const list = names.map((nom, i) => {
    const b = BUSINESSES[bizIdx[i] % BUSINESSES.length];
    const cat = CATEGORIES[b.cat];
    const opts = [COMMON_OPTIONS[0], COMMON_OPTIONS[1], ...cat.options.slice(0, (i % 3) + 1), ...(i % 2 ? [COMMON_OPTIONS[4]] : [])];
    const total = 50 + opts.reduce((s, o) => s + o.price, 0);
    const createdAt = new Date(Date.now() - hoursAgo[i] * 3600000);
    const st = statuts[i];
    const hist = [{ statut: "nouvelle", at: createdAt.getTime() }];
    if (st !== "nouvelle") hist.push({ statut: st, at: createdAt.getTime() + 3600000 * 5 });
    return normalize("demo" + i, {
      statut: st, vu: st !== "nouvelle" || i === 2, createdAt,
      business: { name: b.name, cat: b.cat, icon: b.icon },
      options: opts.map((o) => ({ id: o.id, name: o.name, price: o.price })), base: 50, total,
      client: { nom, entreprise: i % 3 === 0 ? `${b.name} ${nom.split(" ")[1]}` : "", email: norm(nom).replace(/\s+/g, ".") + "@exemple.fr", tel: "06 " + String(12345678 + i * 1111).replace(/(\d{2})(?=\d)/g, "$1 "), ville: pick(["Lyon", "Paris", "Marseille", "Lille", "Bordeaux", "Toulouse"], i), siteActuel: i % 4 === 0 ? "@" + norm(nom.split(" ")[0]) + "_officiel" : "", delai: pick(["Dès que possible", "Dans le mois", "Dans 1 à 3 mois"], i) },
      message: pick(msgs, i), notes: i === 3 ? "Couleurs : noir et or." : "", historique: hist,
      etapes: st === "terminee" ? { appel: +createdAt, contenus: +createdAt, maquette: +createdAt, validee: +createdAt, enligne: +createdAt } : st === "en_cours" ? (i % 2 ? { appel: +createdAt, contenus: +createdAt, maquette: +createdAt } : { appel: +createdAt, contenus: +createdAt }) : st === "contacte" ? { appel: +createdAt } : {},
      action: [3, 4, 7, 8, 13].includes(i) ? pick(["Rappeler pour valider les couleurs", "Relancer pour les photos", "Envoyer la maquette", "Rappeler pour le devis"], i) : "",
      actionDate: ({ 3: -20, 4: 2, 7: 26, 8: 70, 13: -2 })[i] !== undefined ? new Date(Date.now() + ({ 3: -20, 4: 2, 7: 26, 8: 70, 13: -2 })[i] * 3600000).toISOString() : "",
    });
  });
  let cb = null;
  const emit = () => cb && cb(list.map((o) => ({ ...o })).sort((a, b) => b.createdAt - a.createdAt));
  return {
    demo: true,
    onUser: (f) => f(null),
    login: async () => { throw { code: "demo" }; },
    logout: async () => location.reload(),
    listen(onData) { cb = onData; emit(); },
    async update(id, data) { const o = list.find((x) => x.id === id); Object.assign(o, data); if (data.historique) o.historique = data.historique; emit(); },
    async remove(id) { list.splice(list.findIndex((x) => x.id === id), 1); emit(); },
    async create(data) { const id = "demo" + Date.now(); list.push(normalize(id, { ...data, createdAt: new Date() })); setTimeout(emit, 150); return id; },
  };
}

/* =========================================================
   DÉMARRAGE & CONNEXION
   ========================================================= */
async function boot() {
  if (window.FIREBASE_READY) {
    try { api = await firebaseApi(); }
    catch (e) { console.error(e); showLogin("Impossible de charger Firebase. Vérifie ta connexion et firebase-config.js."); return; }
    api.onUser((user) => (user ? startApp(user) : showLogin()));
  } else {
    showLogin();
    $("#demoBox").hidden = false;
    $("#loginBtn").disabled = true;
  }
}

function showLogin(err = "") {
  $("#appView").hidden = true;
  $("#loginView").hidden = false;
  $("#loginError").textContent = err;
}

$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("#loginBtn");
  btn.disabled = true; btn.textContent = "Connexion…";
  $("#loginError").textContent = "";
  try {
    await api.login($("#loginEmail").value.trim(), $("#loginPass").value);
  } catch (err) {
    const map = {
      "auth/invalid-credential": "E-mail ou mot de passe incorrect.",
      "auth/wrong-password": "Mot de passe incorrect.",
      "auth/user-not-found": "Aucun compte avec cet e-mail.",
      "auth/too-many-requests": "Trop d'essais. Réessaie dans quelques minutes.",
      "auth/invalid-email": "E-mail invalide.",
      "auth/network-request-failed": "Pas de connexion internet.",
      "auth/unauthorized-domain": "Domaine non autorisé : ajoute ton site dans Firebase → Authentication → Paramètres → Domaines autorisés.",
    };
    $("#loginError").textContent = map[err.code] || "Connexion impossible.";
  }
  btn.disabled = false; btn.textContent = "Se connecter";
});
$("#demoBtn").addEventListener("click", () => { api = demoApi(); startApp({ email: "demo@lgma.fr", uid: "demo" }); });
$("#logoutBtn").addEventListener("click", () => api.logout());

function startApp(user) {
  $("#loginView").hidden = true;
  $("#appView").hidden = false;
  $("#demoBanner").hidden = !api.demo;
  $("#meMail").textContent = user.email || "";
  $("#meName").textContent = api.demo ? "Démo" : "Admin";
  $("#meAvatar").textContent = (user.email || "A")[0].toUpperCase();
  fillSectorFilter();
  renderLegend();
  api.listen(
    (list) => {
      if (!firstLoad) {
        const fresh = list.filter((o) => !knownIds.has(o.id));
        if (fresh.length) { toast(`🔔 Nouvelle commande : ${fresh[0].client.nom} (${fresh[0].business.name})`); ding(); }
      }
      firstLoad = false;
      knownIds = new Set(list.map((o) => o.id));
      orders = list;
      $("#livePill").classList.remove("off");
      renderAll();
    },
    (err) => {
      console.error(err);
      $("#livePill").classList.add("off");
      if (err.code === "permission-denied") {
        $("#view-overview").innerHTML = `<div class="panel empty-state"><b>🔒</b>Ce compte n'a pas accès aux commandes.<br/>Ajoute cet UID dans les règles Firestore (<code>firestore.rules</code>) :<br/><br/><code style="font-size:14px;user-select:all">${esc(user.uid)}</code></div>`;
      } else toast("Erreur de connexion à la base : " + (err.code || err.message));
    }
  );
}

function ding() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.12);
      g.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + i * 0.12 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.12 + 0.3);
      o.start(ctx.currentTime + i * 0.12); o.stop(ctx.currentTime + i * 0.12 + 0.32);
    });
  } catch {}
}

/* =========================================================
   NAVIGATION
   ========================================================= */
const TITLES = {
  overview: ["Vue d'ensemble", "Ce qu'il faut savoir en un coup d'œil"],
  list: ["Commandes", "Toutes les demandes reçues depuis le site"],
  kanban: ["Suivi des commandes", "De la demande au site livré"],
};
function setView(v) {
  ui.view = v;
  $$("#sideNav button").forEach((b) => b.classList.toggle("on", b.dataset.view === v));
  ["overview", "list", "kanban"].forEach((k) => ($(`#view-${k}`).hidden = k !== v));
  $("#viewTitle").textContent = TITLES[v][0];
  $("#viewSub").textContent = TITLES[v][1];
  renderAll();
  scrollTo({ top: 0 });
}
$("#sideNav").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setView(b.dataset.view); });
document.addEventListener("click", (e) => {
  const g = e.target.closest("[data-goto]");
  if (!g) return;
  if (g.dataset.tab) ui.tab = g.dataset.tab;
  setView(g.dataset.goto);
});
$("#search").addEventListener("input", (e) => {
  ui.q = e.target.value;
  if (ui.view === "overview" && ui.q) setView("list"); else renderAll();
});
$("#fSector").addEventListener("change", (e) => { ui.sector = e.target.value; renderAll(); });
$("#fSort").addEventListener("change", (e) => { ui.sort = e.target.value; renderAll(); });
$("#fUnseen").addEventListener("change", (e) => { ui.unseen = e.target.checked; renderAll(); });
$("#exportBtn").addEventListener("click", exportCSV);
$("#newBtn").addEventListener("click", openNewOrder);
addEventListener("keydown", (e) => {
  if (e.key === "/" && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); $("#search").focus(); }
  if (e.key === "Escape") closeDrawer();
});

function fillSectorFilter() {
  if (typeof CATEGORIES === "undefined") return;
  $("#fSector").innerHTML = `<option value="">Tous les secteurs</option>` +
    Object.entries(CATEGORIES).map(([k, c]) => `<option value="${k}">${c.icon} ${esc(c.label)}</option>`).join("");
}
function renderLegend() {
  $("#legend").innerHTML = STATUSES.map((s) => `<li data-goto="list" data-tab="${s.id}" style="--c:${s.c}"><span class="dot"></span>${s.label}<b data-count="${s.id}">0</b></li>`).join("");
}

/* =========================================================
   FILTRES
   ========================================================= */
function filtered({ ignoreTab = false } = {}) {
  const words = norm(ui.q).split(/\s+/).filter(Boolean);
  let list = orders.filter((o) => {
    if (!ignoreTab && ui.tab !== "all" && o.statut !== ui.tab) return false;
    if (ui.sector && o.business.cat !== ui.sector) return false;
    if (ui.unseen && o.vu) return false;
    if (!words.length) return true;
    const hay = norm([o.client.nom, o.client.entreprise, o.client.email, o.client.tel, o.client.ville, o.business.name, catLabel(o.business.cat), o.message, o.notes, o.action, o.source, ...o.options.map((x) => x.name)].join(" "));
    const digits = hay.replace(/\s/g, "");
    return words.every((w) => hay.includes(w) || digits.includes(w));
  });
  const sorters = {
    recent: (a, b) => b.createdAt - a.createdAt, old: (a, b) => a.createdAt - b.createdAt,
    totalDesc: (a, b) => b.total - a.total, totalAsc: (a, b) => a.total - b.total,
  };
  return list.sort(sorters[ui.sort]);
}

/* =========================================================
   RENDU
   ========================================================= */
function renderAll() {
  const counts = Object.fromEntries(STATUSES.map((s) => [s.id, orders.filter((o) => o.statut === s.id).length]));
  $$("[data-count]").forEach((el) => (el.textContent = counts[el.dataset.count]));
  const unseen = orders.filter((o) => !o.vu).length;
  $("#badgeNew").textContent = unseen || "";
  const urgent = orders.filter((o) => { const a = actionInfo(o); return a && (a.state === "late" || a.state === "today"); }).length;
  $("#badgeTodo").textContent = urgent || "";
  document.title = (unseen ? `(${unseen}) ` : "") + "Admin · LGMA";
  if (ui.view === "overview") renderOverview(counts);
  if (ui.view === "list") renderList(counts);
  if (ui.view === "kanban") renderKanban();
  if (ui.openId) renderDrawer();
}

function renderOverview(counts) {
  if (!$("#kpis")) return;
  const active = orders.filter((o) => o.statut === "terminee");
  const pipeline = orders.filter((o) => ["nouvelle", "contacte", "en_cours"].includes(o.statut));
  const valid = orders.filter((o) => o.statut !== "annulee");
  const mrr = active.reduce((s, o) => s + o.total, 0);
  const pot = pipeline.reduce((s, o) => s + o.total, 0);
  const avg = valid.length ? valid.reduce((s, o) => s + o.total, 0) / valid.length : 0;
  const late = orders.filter((o) => o.statut === "nouvelle" && Date.now() - o.createdAt > 86400000).length;
  const k = [
    { c: ST.nouvelle.c, l: "À traiter", v: counts.nouvelle, p: late ? `⚠️ ${late} en attente depuis +24 h` : "Nouvelles demandes", goto: "nouvelle" },
    { c: ST.en_cours.c, l: "En cours", v: counts.contacte + counts.en_cours, p: `${counts.contacte} contacté · ${counts.en_cours} en création`, goto: "en_cours" },
    { c: ST.terminee.c, l: "Clients livrés", v: counts.terminee, p: "Sites terminés", goto: "terminee" },
    { c: "#22d3ee", l: "Revenu mensuel", v: `${euro(mrr)}<span>€/mois</span>`, p: "Clients livrés (abonnements)" },
    { c: "#f472b6", l: "Potentiel en attente", v: `${euro(pot)}<span>€/mois</span>`, p: `Panier moyen : ${euro(avg)} €/mois` },
  ];
  $("#kpis").innerHTML = k.map((x) => `<div class="kpi" style="--c:${x.c}" ${x.goto ? `data-goto="list" data-tab="${x.goto}"` : ""}><small>${x.l}</small><strong>${x.v}</strong><p>${x.p}</p></div>`).join("");

  const prio = orders.filter((o) => o.statut === "nouvelle").sort((a, b) => a.createdAt - b.createdAt).slice(0, 6);
  $("#priorityList").innerHTML = prio.length ? prio.map((o) => `
    <div class="prio" data-open="${o.id}">
      <span class="bicon">${esc(o.business.icon)}</span>
      <div class="prio-main"><b>${!o.vu ? '<span class="new-dot" style="display:inline-block;margin-right:6px"></span>' : ""}${esc(o.client.nom)}</b><small>${esc(o.business.name)} · ${euro(o.total)} €/mois</small></div>
      ${ageBadge(o)}
    </div>`).join("") : `<div class="empty-state"><b>🎉</b>Rien en attente, tout est traité !</div>`;

  // À faire : relances & actions prévues
  const todos = orders.map((o) => ({ o, a: actionInfo(o) })).filter((x) => x.a)
    .sort((x, y) => (x.a.d ? x.a.d.getTime() : Infinity) - (y.a.d ? y.a.d.getTime() : Infinity));
  const nLate = todos.filter((x) => x.a.state === "late").length, nToday = todos.filter((x) => x.a.state === "today").length;
  $("#todoCount").textContent = todos.length ? `${nLate ? `${nLate} en retard · ` : ""}${nToday} aujourd'hui` : "";
  $("#todoList").innerHTML = todos.length ? todos.slice(0, 7).map(({ o, a }) => `
    <div class="todo ${a.state}" data-open="${o.id}">
      <span class="todo-ic">${a.state === "late" ? "⏰" : a.state === "today" ? "📅" : "🗓️"}</span>
      <div class="prio-main"><b>${esc(a.label)}</b><small>${esc(o.client.nom)} · ${esc(o.business.name)}</small></div>
      <span class="when ${a.state}">${a.state === "late" ? "En retard · " : ""}${fmtWhen(a.d)}</span>
      <button class="icon-btn done-btn" data-done="${o.id}" title="C'est fait">✓</button>
    </div>`).join("") : `<div class="empty-state"><b>☕</b>Aucune relance prévue.<br/><span class="small">Ajoute une « prochaine action » dans la fiche d'un client.</span></div>`;

  // Projets en cours : avancement
  const projects = orders.filter((o) => ["contacte", "en_cours"].includes(o.statut)).sort((a, b) => progress(b).pct - progress(a).pct);
  $("#projects").innerHTML = projects.length ? projects.slice(0, 7).map((o) => {
    const p = progress(o); const nextStep = STEPS.find((s) => !o.etapes[s.id]);
    return `<div class="proj" data-open="${o.id}">
      <span class="bicon">${esc(o.business.icon)}</span>
      <div class="prio-main"><b>${esc(o.client.nom)}</b><small>${nextStep ? `Prochaine étape : ${esc(nextStep.label)}` : "Toutes les étapes sont faites 🎉"}</small>${progHTML(o)}</div>
    </div>`;
  }).join("") : `<div class="empty-state"><b>🛠️</b>Aucun projet en cours pour le moment.</div>`;

  // Graphique 14 jours
  const days = [...Array(14)].map((_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (13 - i)); return d; });
  const perDay = days.map((d) => orders.filter((o) => o.createdAt >= d && o.createdAt < new Date(d.getTime() + 86400000)).length);
  const max = Math.max(1, ...perDay);
  $("#chart").innerHTML = perDay.map((n, i) => `<div class="bar"><i class="${i === 13 ? "today" : ""}" data-n="${n} commande${n > 1 ? "s" : ""}" style="height:${(n / max) * 100}%"></i><span>${days[i].getDate()}</span></div>`).join("");
  $("#chartTotal").textContent = `${perDay.reduce((a, b) => a + b, 0)} sur la période`;
  const tot = orders.length || 1;
  $("#pipe").outerHTML = `<div class="pipe" id="pipe">${STATUSES.map((s) => `<i style="--c:${s.c};width:${(counts[s.id] / tot) * 100}%" title="${s.label} : ${counts[s.id]}"></i>`).join("")}</div>`;
  $(".pipe-legend")?.remove();
  $("#pipe").insertAdjacentHTML("afterend", `<div class="pipe-legend">${STATUSES.map((s) => `<span><i class="dot" style="--c:${s.c}"></i>${s.label} ${counts[s.id]}</span>`).join("")}</div>`);

  // Top secteurs / options
  const bars = (entries) => {
    const m = Math.max(1, ...entries.map((e) => e[2]));
    return entries.length ? entries.map(([icon, label, n]) => `<div class="hbar"><span>${icon}</span><div class="lbl"><div>${esc(label)}</div><div class="track"><i style="width:${(n / m) * 100}%"></i></div></div><b>${n}</b></div>`).join("") : `<div class="empty-state">Pas encore de données.</div>`;
  };
  const sec = {};
  orders.forEach((o) => { const k = o.business.cat; sec[k] = (sec[k] || 0) + 1; });
  $("#topSectors").innerHTML = bars(Object.entries(sec).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => [CATEGORIES[k]?.icon || "✨", catLabel(k), n]));
  const opt = {};
  orders.forEach((o) => o.options.forEach((x) => { opt[x.name] = (opt[x.name] || 0) + 1; }));
  $("#topOptions").innerHTML = bars(Object.entries(opt).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => ["🧩", k, n]));
}

function statusSelect(o) {
  return `<select class="status-select" data-status="${o.id}" style="--c:${ST[o.statut].c}" aria-label="Statut">
    ${STATUSES.map((s) => `<option value="${s.id}" ${s.id === o.statut ? "selected" : ""}>${s.icon}  ${s.label}</option>`).join("")}
  </select>`;
}
function optionChips(o, max = 2) {
  const extra = o.options.filter((x) => !["hebergement", "domaine"].includes(x.id));
  const shown = (extra.length ? extra : o.options).slice(0, max);
  const rest = o.options.length - shown.length;
  return `<div class="chips">${shown.map((x) => `<span class="chip" title="${esc(x.name)}">${esc(x.name)}</span>`).join("")}${rest > 0 ? `<span class="chip more">+${rest}</span>` : ""}${!o.options.length ? '<span class="chip more">Base seule</span>' : ""}</div>`;
}

function renderList(counts) {
  const all = orders.length;
  $("#tabs").innerHTML = [{ id: "all", label: "Toutes", c: "#fff" }, ...STATUSES].map((s) =>
    `<button class="tab ${ui.tab === s.id ? "on" : ""}" data-tab-btn="${s.id}">${s.id !== "all" ? `<span class="dot" style="--c:${s.c}"></span>` : ""}${s.label}<em>${s.id === "all" ? all : counts[s.id]}</em></button>`).join("");
  const list = filtered();
  $("#listCount").textContent = `${list.length} commande${list.length > 1 ? "s" : ""}`;
  $("#rows").innerHTML = list.length ? list.map((o) => `
    <div class="tr row ${o.vu ? "" : "unseen"}" data-open="${o.id}">
      <div class="cell-client">${avatar(o)}<div style="min-width:0"><span class="cname">${o.manuel ? '<span class="manual-tag" title="Ajoutée à la main">✍️</span>' : ""}${esc(o.client.nom)}</span><span class="csub">${esc(o.client.entreprise || o.client.ville || o.client.email || o.client.tel)}</span>${actionChip(o)}</div></div>
      <div class="cell-biz-wrap"><div class="cell-biz"><span>${esc(o.business.icon)}</span><span>${esc(o.business.name)}</span></div>${showProgress(o) ? progHTML(o, "sm") : ""}</div>
      <div>${optionChips(o)}</div>
      <div class="total">${euro(o.total)}€<small>/mois</small></div>
      <div class="date"><b>${ago(o.createdAt)}</b>${fmtDate(o.createdAt)}</div>
      <div>${statusSelect(o)}</div>
    </div>`).join("") : `<div class="empty-state"><b>🔍</b>Aucune commande ne correspond.</div>`;
}
$("#tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab-btn]"); if (b) { ui.tab = b.dataset.tabBtn; renderAll(); } });

function renderKanban() {
  const list = filtered({ ignoreTab: true });
  $("#board").innerHTML = STATUSES.map((s) => {
    const items = list.filter((o) => o.statut === s.id);
    const sum = items.reduce((a, o) => a + o.total, 0);
    return `<div class="col" data-col="${s.id}" style="--c:${s.c}">
      <div class="col-head"><span class="dot"></span>${s.label}<em>${items.length}</em></div>
      <div class="col-sum">${euro(sum)} €/mois</div>
      <div class="col-body">${items.map((o) => `
        <div class="card ${o.vu ? "" : "unseen"}" draggable="true" data-card="${o.id}" data-open="${o.id}">
          <div class="card-top">${avatar(o)}<b>${esc(o.client.nom)}</b>${o.vu ? "" : '<span class="new-dot"></span>'}</div>
          <div class="card-biz"><span>${esc(o.business.icon)}</span>${esc(o.business.name)}</div>
          ${showProgress(o) ? progHTML(o, "sm") : ""}${actionChip(o)}
          <div class="card-foot"><span class="total">${euro(o.total)}€<small>/mois</small></span><span>${ago(o.createdAt)}</span></div>
        </div>`).join("") || `<div class="col-empty">Glisse une carte ici</div>`}
      </div></div>`;
  }).join("");
}
// Glisser-déposer
let dragId = null;
$("#board").addEventListener("dragstart", (e) => { const c = e.target.closest("[data-card]"); if (!c) return; dragId = c.dataset.card; c.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; });
$("#board").addEventListener("dragend", (e) => { e.target.closest?.("[data-card]")?.classList.remove("dragging"); $$(".col.over").forEach((c) => c.classList.remove("over")); });
$("#board").addEventListener("dragover", (e) => { const col = e.target.closest("[data-col]"); if (!col) return; e.preventDefault(); $$(".col.over").forEach((c) => c !== col && c.classList.remove("over")); col.classList.add("over"); });
$("#board").addEventListener("drop", (e) => {
  const col = e.target.closest("[data-col]"); if (!col || !dragId) return;
  e.preventDefault(); col.classList.remove("over");
  setStatus(dragId, col.dataset.col); dragId = null;
});

/* ---------- Actions ---------- */
document.addEventListener("change", (e) => {
  const s = e.target.closest("[data-status]");
  if (s) setStatus(s.dataset.status, s.value);
});
document.addEventListener("click", async (e) => {
  const done = e.target.closest("[data-done]");
  if (done) {
    const o = orders.find((x) => x.id === done.dataset.done);
    if (o) { try { await api.update(o.id, { action: "", actionDate: "", historique: addHist(o, `✓ Fait : ${o.action || "action"}`) }); toast("✓ Action terminée"); } catch { toast("Impossible de mettre à jour"); } }
    return;
  }
  if (e.target.closest("select, a, button:not([data-open])")) return;
  const o = e.target.closest("[data-open]");
  if (o) openDrawer(o.dataset.open);
});

async function setStatus(id, statut) {
  const o = orders.find((x) => x.id === id);
  if (!o || o.statut === statut) return;
  const historique = [...o.historique, { statut, at: Date.now() }];
  try {
    await api.update(id, { statut, historique, vu: true });
    toast(`${ST[statut].icon} ${o.client.nom} → ${ST[statut].label}`);
  } catch (err) { console.error(err); toast("Impossible de changer le statut"); }
}

/* =========================================================
   FICHE COMMANDE
   ========================================================= */
function openDrawer(id) {
  ui.openId = id;
  ui.editing = null;
  $("#drawer").classList.add("open");
  $("#drawer").setAttribute("aria-hidden", "false");
  document.body.classList.add("lock");
  renderDrawer(true);
  const o = orders.find((x) => x.id === id);
  if (o && !o.vu) api.update(id, { vu: true }).catch(() => {});
}
function closeDrawer() {
  if (!ui.openId) return;
  ui.openId = null;
  ui.editing = null;
  $("#drawer").classList.remove("open");
  $("#drawer").setAttribute("aria-hidden", "true");
  document.body.classList.remove("lock");
}
$("#drawer").addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeDrawer(); });

/* =========================================================
   OUTILS : étapes du projet, prochaine action, options
   ========================================================= */
const STEPS = [
  { id: "appel", label: "Premier appel fait" },
  { id: "contenus", label: "Contenus reçus (logo, textes, photos)" },
  { id: "maquette", label: "Maquette envoyée au client" },
  { id: "validee", label: "Maquette validée par le client" },
  { id: "enligne", label: "Site mis en ligne" },
];
// Changement de statut automatique quand on coche une étape
const STEP_AUTO = { appel: ["nouvelle", "contacte"], contenus: ["nouvelle,contacte", "en_cours"], maquette: ["nouvelle,contacte", "en_cours"], validee: ["nouvelle,contacte", "en_cours"] };
const SOURCES = ["Téléphone", "Bouche-à-oreille", "En boutique / en personne", "Réseaux sociaux", "Salon / événement", "Autre"];

function progress(o) {
  const n = STEPS.filter((s) => o.etapes[s.id]).length;
  return { n, total: STEPS.length, pct: Math.round((n / STEPS.length) * 100) };
}
function progHTML(o, cls = "") {
  const p = progress(o);
  return `<div class="prog-wrap ${cls}" title="Avancement : ${p.n}/${p.total} étapes"><div class="prog"><i style="width:${p.pct}%"></i></div><span>${p.n}/${p.total}</span></div>`;
}
function showProgress(o) { return ["contacte", "en_cours", "terminee"].includes(o.statut) || progress(o).n > 0; }

const pad = (n) => String(n).padStart(2, "0");
const toInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
function actionInfo(o) {
  if (!o.action && !o.actionDate) return null;
  const d = o.actionDate ? new Date(o.actionDate) : null;
  let state = "later";
  if (d && !isNaN(d)) {
    const t0 = new Date(); t0.setHours(0, 0, 0, 0);
    const t1 = new Date(t0.getTime() + 86400000);
    if (d < new Date()) state = "late"; else if (d < t1) state = "today";
  }
  return { d: d && !isNaN(d) ? d : null, state, label: o.action || "Action prévue" };
}
function fmtWhen(d) {
  if (!d) return "sans date";
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  const day = new Date(d); day.setHours(0, 0, 0, 0);
  const diff = Math.round((day - t0) / 86400000);
  const h = `${pad(d.getHours())}h${d.getMinutes() ? pad(d.getMinutes()) : ""}`;
  if (diff === 0) return `aujourd'hui ${h}`;
  if (diff === 1) return `demain ${h}`;
  if (diff === -1) return `hier ${h}`;
  return `${d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })} ${h}`;
}
function actionChip(o) {
  const a = actionInfo(o);
  if (!a) return "";
  const icon = a.state === "late" ? "⏰" : "📅";
  return `<span class="act ${a.state}" title="${esc(a.label)}">${icon} ${esc(a.label)} · ${fmtWhen(a.d)}</span>`;
}
function availableFor(o) {
  const b = typeof BUSINESSES !== "undefined" ? BUSINESSES.find((x) => x.name === o.business.name) : null;
  const list = [...((b && SPECIFIC[b.spec]) || []), ...((CATEGORIES[o.business.cat] || CATEGORIES.autre).options), ...COMMON_OPTIONS];
  o.options.forEach((x) => list.push(x)); // garder les options déjà présentes
  const seen = new Set();
  return list.filter((x) => (seen.has(x.id) ? false : seen.add(x.id)));
}
const calcTotal = (base, opts, remise) => Math.max(0, base + opts.reduce((s, x) => s + (+x.price || 0), 0) - (+remise || 0));
const addHist = (o, note, statut = o.statut) => [...o.historique, { statut, at: Date.now(), note }];

/* =========================================================
   FICHE COMMANDE
   ========================================================= */
function renderDrawer(force = false) {
  const panel = $("#drawerPanel");
  if (ui.openId === "__new") { if (force) renderNewForm(); return; }
  const o = orders.find((x) => x.id === ui.openId);
  if (!o) {
    if (ui.pendingId && ui.openId === ui.pendingId) { panel.innerHTML = `<div class="empty-state" style="margin-top:40vh">Création de la commande…</div>`; return; }
    closeDrawer(); return;
  }
  if (ui.pendingId === o.id) { ui.pendingId = null; force = true; }
  const keepScroll = force ? 0 : ($(".d-body", panel)?.scrollTop || 0);
  // ne pas écraser ce qui est en cours de saisie
  const typing = panel.contains(document.activeElement) && /input|textarea|select/i.test(document.activeElement.tagName);
  if (!force && (typing || ui.editing === o.id)) { const sg = $(".seg", panel); if (sg) sg.outerHTML = segHTML(o); return; }

  const c = o.client;
  const telRaw = c.tel.replace(/[^\d+]/g, "");
  const waNum = telRaw.replace(/^0/, "33").replace(/^\+/, "");
  const list = filtered();
  const idx = list.findIndex((x) => x.id === o.id);
  const prev = list[idx - 1], next = list[idx + 1];
  const site = c.siteActuel ? (/^https?:\/\//.test(c.siteActuel) ? `<a href="${esc(c.siteActuel)}" target="_blank" rel="noopener">${esc(c.siteActuel)}</a>` : esc(c.siteActuel)) : "—";
  const a = actionInfo(o);
  const p = progress(o);
  const stateLabel = { late: "En retard", today: "Aujourd'hui", later: "Prévue" };

  panel.innerHTML = `
    <div class="d-head">
      <div class="d-top">
        ${avatar(o)}
        <div class="d-title">
          <h2>${esc(c.nom)}</h2>
          <p>${esc(o.business.icon)} ${esc(o.business.name)}${c.entreprise ? ` · ${esc(c.entreprise)}` : ""}</p>
        </div>
        <div class="d-nav">
          <button class="icon-btn" data-nav="${prev?.id || ""}" ${prev ? "" : "disabled style='opacity:.3'"} title="Précédente">↑</button>
          <button class="icon-btn" data-nav="${next?.id || ""}" ${next ? "" : "disabled style='opacity:.3'"} title="Suivante">↓</button>
          <button class="icon-btn" data-close title="Fermer (Échap)">✕</button>
        </div>
      </div>
      ${segHTML(o)}
      <div class="quick">
        <a href="${telRaw ? `tel:${esc(telRaw)}` : "#"}" class="${telRaw ? "" : "off"}"><span>📞</span>Appeler</a>
        <a href="${c.email ? `mailto:${esc(c.email)}?subject=${encodeURIComponent("Votre site avec LGMA")}` : "#"}" class="${c.email ? "" : "off"}"><span>✉️</span>E-mail</a>
        <a href="${telRaw ? `https://wa.me/${esc(waNum)}` : "#"}" target="_blank" rel="noopener" class="${telRaw ? "" : "off"}"><span>💬</span>WhatsApp</a>
        <button data-copy><span>📋</span>Copier</button>
      </div>
    </div>
    <div class="d-body">

      <div class="box action-box ${a ? a.state : "none"}">
        <h4>📅 Prochaine action ${a ? `<span class="act-state ${a.state}">${stateLabel[a.state]}</span>` : `<span class="act-state none">Rien de prévu</span>`}</h4>
        <input class="inp" id="actText" maxlength="140" placeholder="Ex : Rappeler pour valider les couleurs" value="${esc(o.action)}" />
        <div class="act-row">
          <input class="inp" type="datetime-local" id="actDate" value="${a && a.d ? toInput(a.d) : ""}" />
          <button class="btn btn-primary btn-sm" data-act-save>Enregistrer</button>
        </div>
        <div class="presets">
          <button data-preset="tonight">Ce soir 18h</button>
          <button data-preset="tomorrow">Demain 10h</button>
          <button data-preset="3days">Dans 3 jours</button>
          <button data-preset="week">Dans 1 semaine</button>
        </div>
        ${a ? `<button class="btn btn-ghost btn-sm btn-block act-done" data-act-done>✓ C'est fait</button>` : ""}
      </div>

      <div class="box">
        <h4>✅ Avancement du projet <span class="steps-count">${p.n}/${p.total}</span></h4>
        <div class="prog big"><i style="width:${p.pct}%"></i></div>
        <ul class="steps-list">
          ${STEPS.map((s) => {
            const at = o.etapes[s.id];
            return `<li><label class="step-item ${at ? "done" : ""}"><input type="checkbox" data-step="${s.id}" ${at ? "checked" : ""} /><span class="sbox"></span><span class="stxt">${s.label}</span>${at ? `<small>${new Date(at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</small>` : ""}</label></li>`;
          }).join("")}
        </ul>
        ${p.n === p.total && o.statut !== "terminee" ? `<button class="btn btn-primary btn-sm btn-block" data-seg="terminee" style="margin-top:12px">🎉 Projet terminé : passer en « Terminée »</button>` : ""}
      </div>

      <div class="box" id="formulaBox">${ui.editing === o.id ? editFormulaHTML(o) : formulaHTML(o)}</div>

      <div class="box">
        <h4>Client</h4>
        <dl class="kv">
          <dt>Nom</dt><dd>${esc(c.nom)}</dd>
          ${c.entreprise ? `<dt>Entreprise</dt><dd>${esc(c.entreprise)}</dd>` : ""}
          <dt>Téléphone</dt><dd>${c.tel ? `<a href="tel:${esc(telRaw)}">${esc(c.tel)}</a>` : "—"}</dd>
          <dt>E-mail</dt><dd>${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : "—"}</dd>
          ${c.ville ? `<dt>Ville</dt><dd>${esc(c.ville)}</dd>` : ""}
          <dt>Site / réseaux</dt><dd>${site}</dd>
          <dt>Délai souhaité</dt><dd>${esc(c.delai || "—")}</dd>
          <dt>Provenance</dt><dd>${o.manuel ? `✍️ Ajoutée à la main · ${esc(o.source || "—")}` : "🌐 Site internet"}</dd>
          <dt>Reçue le</dt><dd>${fmtFull(o.createdAt)}</dd>
        </dl>
      </div>
      <div class="box">
        <h4>${o.manuel ? "Infos / message" : "Message du client"}</h4>
        <div class="msg">${o.message ? esc(o.message) : '<span class="muted">Aucun détail supplémentaire.</span>'}</div>
      </div>
      <div class="box">
        <h4>Notes internes <span class="saved" id="savedFlag">✓ Enregistré</span></h4>
        <textarea class="notes" id="notes" placeholder="Visible seulement par toi : couleurs validées, acompte reçu…">${esc(o.notes)}</textarea>
      </div>
      <div class="box">
        <h4>Historique</h4>
        <ul class="timeline">
          ${[...o.historique].reverse().map((h) => `<li style="--c:${ST[h.statut]?.c || "#999"}"><span class="dot"></span><div><b>${h.note ? esc(h.note) : ST[h.statut]?.label || esc(h.statut)}</b><small>${fmtFull(new Date(h.at))}</small></div></li>`).join("") || `<li style="--c:${ST.nouvelle.c}"><span class="dot"></span><div><b>Commande reçue</b><small>${fmtFull(o.createdAt)}</small></div></li>`}
        </ul>
      </div>
      <div class="box d-danger">
        <span class="muted small">Supprimer définitivement cette commande</span>
        <button class="btn btn-danger btn-sm" data-delete>🗑 Supprimer</button>
      </div>
    </div>`;

  $(".d-body", panel).scrollTop = keepScroll;
  let t;
  $("#notes").addEventListener("input", (e) => {
    clearTimeout(t);
    const val = e.target.value;
    t = setTimeout(async () => {
      try { await api.update(o.id, { notes: val }); const f = $("#savedFlag"); f?.classList.add("show"); setTimeout(() => f?.classList.remove("show"), 1500); }
      catch { toast("Note non enregistrée"); }
    }, 600);
  });
}

function formulaHTML(o) {
  return `<h4>Formule · ${esc(catLabel(o.business.cat))} <button class="link" data-edit>✏️ Modifier</button></h4>
    <div class="line"><span>Site professionnel (base)</span><b>${euro(o.base)} €</b></div>
    ${o.options.map((x) => `<div class="line"><span>${esc(x.name)}</span><b>+${euro(x.price)} €</b></div>`).join("") || `<div class="line"><span class="muted">Aucune option</span><b></b></div>`}
    ${o.remise ? `<div class="line remise"><span>Remise</span><b>−${euro(o.remise)} €</b></div>` : ""}
    <div class="line tot"><span>Total mensuel</span><b>${euro(o.total)} €/mois</b></div>`;
}
function editFormulaHTML(o) {
  const sel = new Set(o.options.map((x) => x.id));
  return `<h4>Modifier la formule <span class="muted small" style="text-transform:none;letter-spacing:0">Coche / décoche les options</span></h4>
    <div class="edit-list" id="editList">
      ${availableFor(o).map((x) => `<label class="edit-opt ${sel.has(x.id) ? "on" : ""}"><input type="checkbox" value="${esc(x.id)}" data-price="${x.price}" data-name="${esc(x.name)}" ${sel.has(x.id) ? "checked" : ""}/><span class="sbox"></span><span class="eo-name">${esc(x.name)}</span><b>+${euro(x.price)} €</b></label>`).join("")}
    </div>
    <div class="edit-foot">
      <label class="remise-field">Remise <input class="inp" type="number" min="0" step="1" id="editRemise" value="${o.remise || 0}" /> €/mois</label>
      <div class="edit-total">Nouveau total : <b id="editTotal">${euro(o.total)} €/mois</b></div>
    </div>
    <div class="edit-actions">
      <button class="btn btn-ghost btn-sm" data-edit-cancel>Annuler</button>
      <button class="btn btn-primary btn-sm" data-edit-save>Enregistrer la formule</button>
    </div>`;
}
function readEdit(o) {
  const opts = $$("#editList input:checked").map((i) => ({ id: i.value, name: i.dataset.name, price: +i.dataset.price }));
  const remise = Math.max(0, +($("#editRemise")?.value || 0));
  return { opts, remise, total: calcTotal(o.base, opts, remise) };
}

function segHTML(o) {
  return `<div class="seg">${STATUSES.map((s) => `<button style="--c:${s.c}" class="${s.id === o.statut ? "on" : ""}" data-seg="${s.id}"><span>${s.icon}</span>${s.short}</button>`).join("")}</div>`;
}

// Saisie dans la fiche (aperçu du total pendant la modification)
$("#drawerPanel").addEventListener("input", (e) => {
  if (e.target.closest("#editList") || e.target.id === "editRemise") {
    const o = orders.find((x) => x.id === ui.openId); if (!o) return;
    e.target.closest(".edit-opt")?.classList.toggle("on", e.target.checked);
    $("#editTotal").textContent = `${euro(readEdit(o).total)} €/mois`;
  }
});
// Cocher une étape du projet
$("#drawerPanel").addEventListener("change", async (e) => {
  const cb = e.target.closest("[data-step]");
  if (!cb) return;
  const o = orders.find((x) => x.id === ui.openId); if (!o) return;
  const step = STEPS.find((s) => s.id === cb.dataset.step);
  const etapes = { ...o.etapes, [step.id]: cb.checked ? Date.now() : null };
  const data = { etapes, historique: addHist(o, `${cb.checked ? "✓" : "↺"} ${step.label}`) };
  const auto = STEP_AUTO[step.id];
  if (cb.checked && auto && auto[0].split(",").includes(o.statut)) {
    data.statut = auto[1];
    data.historique.push({ statut: auto[1], at: Date.now() });
  }
  try {
    cb.blur();
    await api.update(o.id, data);
    toast(data.statut ? `${step.label} · statut → ${ST[data.statut].label}` : cb.checked ? `✓ ${step.label}` : "Étape décochée");
  } catch { toast("Impossible d'enregistrer l'étape"); }
});

$("#drawerPanel").addEventListener("click", async (e) => {
  if (ui.openId === "__new") return handleNewClick(e);
  const o = orders.find((x) => x.id === ui.openId);
  if (!o) return;
  const seg = e.target.closest("[data-seg]");
  if (seg) return setStatus(o.id, seg.dataset.seg);
  const nav = e.target.closest("[data-nav]");
  if (nav && nav.dataset.nav) { ui.editing = null; ui.openId = nav.dataset.nav; renderDrawer(true); const n = orders.find((x) => x.id === ui.openId); if (n && !n.vu) api.update(n.id, { vu: true }).catch(() => {}); return; }

  // Prochaine action
  const preset = e.target.closest("[data-preset]");
  if (preset) {
    const d = new Date();
    if (preset.dataset.preset === "tonight") d.setHours(18, 0, 0, 0);
    if (preset.dataset.preset === "tomorrow") { d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); }
    if (preset.dataset.preset === "3days") { d.setDate(d.getDate() + 3); d.setHours(10, 0, 0, 0); }
    if (preset.dataset.preset === "week") { d.setDate(d.getDate() + 7); d.setHours(10, 0, 0, 0); }
    $("#actDate").value = toInput(d);
    if (!$("#actText").value.trim()) $("#actText").focus();
    return;
  }
  if (e.target.closest("[data-act-save]")) {
    const action = $("#actText").value.trim();
    const actionDate = $("#actDate").value;
    if (!action && !actionDate) { toast("Écris une action ou choisis une date"); return; }
    try {
      await api.update(o.id, { action: action || "Rappeler le client", actionDate, historique: addHist(o, `📅 Action prévue : ${action || "Rappeler le client"}${actionDate ? " · " + fmtWhen(new Date(actionDate)) : ""}`) });
      document.activeElement?.blur(); renderDrawer(true); toast("📅 Action enregistrée");
    } catch { toast("Impossible d'enregistrer l'action"); }
    return;
  }
  if (e.target.closest("[data-act-done]")) {
    try {
      await api.update(o.id, { action: "", actionDate: "", historique: addHist(o, `✓ Fait : ${o.action || "action"}`) });
      document.activeElement?.blur(); renderDrawer(true); toast("✓ Action terminée");
    } catch { toast("Impossible de mettre à jour"); }
    return;
  }

  // Modifier la formule
  if (e.target.closest("[data-edit]")) { ui.editing = o.id; $("#formulaBox").innerHTML = editFormulaHTML(o); return; }
  if (e.target.closest("[data-edit-cancel]")) { ui.editing = null; renderDrawer(true); return; }
  if (e.target.closest("[data-edit-save]")) {
    const { opts, remise, total } = readEdit(o);
    try {
      await api.update(o.id, { options: opts, remise, total, historique: addHist(o, `✏️ Formule modifiée : ${euro(o.total)} → ${euro(total)} €/mois`) });
      ui.editing = null; renderDrawer(true); toast(`Formule mise à jour : ${euro(total)} €/mois`);
    } catch { toast("Impossible d'enregistrer la formule"); }
    return;
  }

  if (e.target.closest("[data-copy]")) {
    const c = o.client;
    const txt = [`${c.nom}${c.entreprise ? " — " + c.entreprise : ""}`, `${o.business.name}`, c.tel && `Tél : ${c.tel}`, c.email && `E-mail : ${c.email}`, c.ville && `Ville : ${c.ville}`, `Formule : ${euro(o.total)} €/mois`, ...o.options.map((x) => `- ${x.name} (+${euro(x.price)} €)`), o.remise && `Remise : -${euro(o.remise)} €`, o.message && `\nMessage :\n${o.message}`].filter(Boolean).join("\n");
    navigator.clipboard?.writeText(txt).then(() => toast("Fiche copiée !"));
    return;
  }
  if (e.target.closest("[data-delete]")) {
    const btn = e.target.closest("[data-delete]");
    if (!btn.dataset.confirm) { btn.dataset.confirm = "1"; btn.textContent = "Confirmer la suppression ?"; setTimeout(() => { if (btn.isConnected) { delete btn.dataset.confirm; btn.textContent = "🗑 Supprimer"; } }, 3500); return; }
    try { await api.remove(o.id); closeDrawer(); toast("Commande supprimée"); } catch { toast("Suppression impossible"); }
  }
});

/* =========================================================
   AJOUTER UNE COMMANDE À LA MAIN
   ========================================================= */
function openNewOrder() {
  ui.openId = "__new"; ui.editing = null;
  $("#drawer").classList.add("open");
  $("#drawer").setAttribute("aria-hidden", "false");
  document.body.classList.add("lock");
  renderNewForm();
  setTimeout(() => $("#nNom")?.focus(), 350);
}
function renderNewForm() {
  $("#drawerPanel").innerHTML = `
    <div class="d-head">
      <div class="d-top">
        <span class="cav" style="--h:85">+</span>
        <div class="d-title"><h2>Nouvelle commande</h2><p>Pour un client trouvé par téléphone, en personne, sur les réseaux…</p></div>
        <div class="d-nav"><button class="icon-btn" data-close title="Fermer (Échap)">✕</button></div>
      </div>
    </div>
    <form class="d-body new-form" id="newForm" autocomplete="off">
      <div class="box">
        <h4>Client</h4>
        <div class="nf-grid">
          <label class="nf full"><span>Nom du client <em>*</em></span><input class="inp" id="nNom" required maxlength="120" placeholder="Prénom Nom" /></label>
          <label class="nf"><span>Téléphone</span><input class="inp" id="nTel" type="tel" maxlength="40" placeholder="06 12 34 56 78" /></label>
          <label class="nf"><span>E-mail</span><input class="inp" id="nEmail" type="email" maxlength="200" placeholder="client@exemple.fr" /></label>
          <label class="nf"><span>Entreprise</span><input class="inp" id="nEnt" maxlength="120" placeholder="Nom de l'entreprise" /></label>
          <label class="nf"><span>Ville</span><input class="inp" id="nVille" maxlength="80" placeholder="Ville" /></label>
        </div>
      </div>
      <div class="box">
        <h4>Projet</h4>
        <div class="nf-grid">
          <label class="nf full"><span>Type d'entreprise <em>*</em></span><input class="inp" id="nBiz" list="bizList" required maxlength="120" placeholder="Tape pour chercher : coiffeur, pizzeria…" /></label>
          <datalist id="bizList">${BUSINESSES.map((b) => `<option value="${esc(b.name)}">`).join("")}</datalist>
          <label class="nf"><span>Provenance</span><select class="inp" id="nSource">${SOURCES.map((s) => `<option>${esc(s)}</option>`).join("")}</select></label>
          <label class="nf"><span>Statut de départ</span><select class="inp" id="nStatut">${["nouvelle", "contacte", "en_cours"].map((s) => `<option value="${s}" ${s === "contacte" ? "selected" : ""}>${ST[s].label}</option>`).join("")}</select></label>
          <label class="nf full"><span>Infos / besoins du client</span><textarea class="inp" id="nMsg" rows="4" maxlength="6000" placeholder="Ce que le client veut, couleurs, délais…"></textarea></label>
        </div>
      </div>
      <p class="muted small">Après la création, la fiche s'ouvre pour que tu choisisses les options de sa formule.</p>
      <div class="edit-actions">
        <button type="button" class="btn btn-ghost" data-close>Annuler</button>
        <button type="submit" class="btn btn-primary" id="nSubmit">Créer la commande →</button>
      </div>
    </form>`;
  $("#newForm").addEventListener("submit", createManual);
}
function handleNewClick() {}
async function createManual(e) {
  e.preventDefault();
  const v = (id) => $(id).value.trim();
  if (!v("#nNom") || !v("#nBiz")) { toast("Il faut au moins le nom et le type d'entreprise"); return; }
  const found = BUSINESSES.find((b) => norm(b.name) === norm(v("#nBiz")));
  const business = found ? { name: found.name, cat: found.cat, icon: found.icon, custom: false } : { name: v("#nBiz"), cat: "autre", icon: "✨", custom: true };
  const statut = $("#nStatut").value;
  const source = $("#nSource").value;
  const now = Date.now();
  const histo = [{ statut, at: now, note: `✍️ Ajoutée à la main (${source})` }];
  const data = {
    statut, vu: true, manuel: true, source,
    business, options: [], base: typeof BASE_PRICE !== "undefined" ? BASE_PRICE : 50, total: typeof BASE_PRICE !== "undefined" ? BASE_PRICE : 50, remise: 0,
    client: { nom: v("#nNom"), entreprise: v("#nEnt"), email: v("#nEmail"), tel: v("#nTel"), ville: v("#nVille"), siteActuel: "", delai: "" },
    message: v("#nMsg"), notes: "", etapes: statut !== "nouvelle" ? { appel: now } : {}, action: "", actionDate: "", historique: histo,
  };
  const btn = $("#nSubmit"); btn.disabled = true; btn.textContent = "Création…";
  try {
    const id = await api.create(data);
    ui.pendingId = id; ui.openId = id; ui.editing = id;
    toast("✓ Commande créée : choisis maintenant les options");
    renderDrawer(true);
  } catch (err) {
    console.error(err);
    toast(err.code === "permission-denied" ? "Refusé : mets à jour les règles Firestore (voir firestore.rules)" : "Création impossible");
    btn.disabled = false; btn.textContent = "Créer la commande →";
  }
}

/* ---------- Export CSV (ouvrable dans Excel) ---------- */
function exportCSV() {
  const list = ui.view === "list" ? filtered() : orders;
  const head = ["Date", "Statut", "Nom", "Entreprise", "Téléphone", "E-mail", "Ville", "Activité", "Secteur", "Options", "Total €/mois", "Délai", "Avancement", "Prochaine action", "Provenance", "Message", "Notes"];
  const rows = list.map((o) => [fmtFull(o.createdAt), ST[o.statut].label, o.client.nom, o.client.entreprise, o.client.tel, o.client.email, o.client.ville, o.business.name, catLabel(o.business.cat), o.options.map((x) => x.name).join(" | "), String(o.total).replace(".", ","), o.client.delai, `${progress(o).n}/${STEPS.length}`, o.action ? `${o.action}${o.actionDate ? " (" + fmtFull(new Date(o.actionDate)) + ")" : ""}` : "", o.manuel ? `Manuelle - ${o.source}` : "Site internet", o.message, o.notes]);
  const csv = "﻿" + [head, ...rows].map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = `commandes-lgma-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  toast(`${list.length} commande(s) exportée(s)`);
}

/* ---------- Rafraîchir les "il y a…" chaque minute ---------- */
setInterval(() => { if (orders.length && !$("#appView").hidden && document.activeElement?.id !== "notes") renderAll(); }, 60000);

boot();
setView("overview");
