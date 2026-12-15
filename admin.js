/* =========================================================
   LGMA — Panel admin (Firebase Auth + Firestore)
   ========================================================= */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const euro = (n) => (Math.round((+n || 0) * 100) / 100).toLocaleString("fr-FR");
// Paiement annuel : -15 % (même valeur que sur le site, dans script.js)
const ANNUAL_DISCOUNT = 0.15;
const r2 = (n) => Math.round(n * 100) / 100;
const isAnnual = (o) => o.facturation === "annuel";
const prixAnnuel = (o) => r2(o.total * 12 * (1 - ANNUAL_DISCOUNT));
const mensuelEff = (o) => (isAnnual(o) ? r2(o.total * (1 - ANNUAL_DISCOUNT)) : o.total);
const payAmount = (o) => (isAnnual(o) ? prixAnnuel(o) : o.total);
const priceHTML = (o) => (isAnnual(o) ? `${euro(prixAnnuel(o))}€<small>/an</small>` : `${euro(o.total)}€<small>/mois</small>`);
const factBadge = (o) => `<span class="fact-badge ${isAnnual(o) ? "an" : "mo"}" title="${isAnnual(o) ? `Paiement annuel −15 % : ${euro(prixAnnuel(o))} € par an` : `Paiement mensuel : ${euro(o.total)} € par mois`}">${isAnnual(o) ? "Annuel" : "Mensuel"}</span>`;
const priceTxt = (o) => (isAnnual(o) ? `${euro(prixAnnuel(o))} €/an` : `${euro(o.total)} €/mois`);
const I = (name, cls) => (typeof ico === "function" ? ico(name, cls) : "");
const BI = (b, cls) => (typeof bizIco === "function" ? bizIco(b, cls) : esc(b?.icon || ""));
const CI = (cat, cls) => (typeof catIco === "function" ? catIco(cat, cls) : "");
const COMPANY = Object.assign({ nom: "LGMA", activite: "Création de sites internet", email: "", site: "", telephone: "", adresse: "", siret: "", mentionTVA: "", validiteDevisJours: 30 }, window.COMPANY_INFO || {});

const STATUSES = [
  { id: "nouvelle", label: "Nouvelle", short: "Nouvelle", c: "#c6ff3d", icon: "sparkle" },
  { id: "contacte", label: "Contacté", short: "Contacté", c: "#22d3ee", icon: "phone" },
  { id: "en_cours", label: "En cours", short: "En cours", c: "#a78bfa", icon: "hammer" },
  { id: "terminee", label: "Terminée", short: "Terminée", c: "#34d399", icon: "circle-check" },
  { id: "annulee", label: "Annulée", short: "Annulée", c: "#f87171", icon: "circle-x" },
];
const ST = Object.fromEntries(STATUSES.map((s) => [s.id, s]));
const catLabel = (cat) => (typeof CATEGORIES !== "undefined" && CATEGORIES[cat] ? CATEGORIES[cat].label : "Autre");

const ui = { view: "overview", tab: "all", q: "", sector: "", sort: "recent", unseen: false, openId: null, editing: null, pendingId: null, statsPeriod: "365", clientsFilter: "actifs" };
let allOrders = [];   // tout (y compris corbeille)
let orders = [];      // commandes actives (hors corbeille)
let trash = [];       // corbeille
let api = null;
let firstLoad = true;
let knownIds = new Set();
const TRASH_DAYS = 30;

// iPhone / Android en mode appli (écran d'accueil) : marge pour l'heure et la batterie
if (window.navigator.standalone === true || matchMedia("(display-mode: standalone)").matches) document.documentElement.classList.add("is-app");

/* ---------- Utilitaires ---------- */
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2600);
}
function hue(str) { let h = 0; for (const ch of String(str)) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; }
function initials(name) { return String(name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?"; }
function avatar(o) { return `<span class="cav" style="--h:${hue(o.client.nom)}">${esc(initials(o.client.nom))}</span>`; }
function bizTile(o) { return `<span class="bicon">${BI(o.business)}</span>`; }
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
const fmtDay = (d) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const pad = (n) => String(n).padStart(2, "0");
const toInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const toDateInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const monthLabel = (key, long = false) => { const [y, m] = key.split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString("fr-FR", long ? { month: "long", year: "numeric" } : { month: "short" }).replace(".", ""); };
function addMonths(key, n) { const [y, m] = key.split("-").map(Number); return monthKey(new Date(y, m - 1 + n, 1)); }
function lastMonths(n) { const cur = monthKey(new Date()); return [...Array(n)].map((_, i) => addMonths(cur, i - (n - 1))); }
function fmtDuration(ms) {
  if (ms == null || isNaN(ms)) return "—";
  const h = ms / 3600000;
  if (h < 1) return `${Math.max(1, Math.round(ms / 60000))} min`;
  if (h < 48) return `${Math.round(h)} h`;
  return `${Math.round(h / 24)} j`;
}
function ageBadge(o) {
  const h = (Date.now() - o.createdAt.getTime()) / 3600000;
  const cls = h > 48 ? "late" : h > 24 ? "warn" : "";
  return `<span class="age ${cls}">${h > 24 ? I("clock") + " " : ""}${ago(o.createdAt)}</span>`;
}
function empty(icon, text, sub = "") { return `<div class="empty-state"><span class="es-ic">${I(icon)}</span>${text}${sub ? `<br/><span class="small">${sub}</span>` : ""}</div>`; }

function normalize(id, d) {
  const ts = d.createdAt;
  const createdAt = ts?.toDate ? ts.toDate() : ts instanceof Date ? ts : new Date(ts || Date.now());
  return {
    id, createdAt,
    statut: ST[d.statut] ? d.statut : "nouvelle",
    vu: !!d.vu,
    business: d.business || { name: "—", cat: "autre", icon: "✨" },
    options: Array.isArray(d.options) ? d.options : [],
    promo: d.promo && d.promo.code ? { code: String(d.promo.code), pct: +d.promo.pct || 0 } : null,
    base: d.base ?? 50, total: d.total ?? 0, facturation: d.facturation === "annuel" ? "annuel" : "mensuel",
    client: { nom: "", entreprise: "", email: "", tel: "", ville: "", siteActuel: "", delai: "", adresse: "", ...(d.client || {}) },
    message: d.message || "", notes: d.notes || "",
    historique: Array.isArray(d.historique) ? d.historique : [],
    etapes: d.etapes && typeof d.etapes === "object" ? d.etapes : {},
    action: d.action || "", actionDate: d.actionDate || "",
    remise: +d.remise || 0, manuel: !!d.manuel, source: d.source || "",
    abo: d.abo && typeof d.abo === "object" ? d.abo : null,
    supprime: !!d.supprime, supprimeLe: d.supprimeLe || 0,
    devisNum: d.devisNum || "",
    tags: Array.isArray(d.tags) ? d.tags : [],
    factures: Array.isArray(d.factures) ? d.factures : [],
    suivi: d.suivi && typeof d.suivi === "object" ? { updates: [], maquetteUrl: "", siteUrl: "", ...d.suivi } : null,
    retoursClient: Array.isArray(d.retoursClient) ? d.retoursClient : [],
    tickets: Array.isArray(d.tickets) ? d.tickets : [],
    contenus: d.contenus && typeof d.contenus === "object" ? d.contenus : null,
    avis: d.avis && typeof d.avis === "object" ? d.avis : null,
    validation: d.validation && typeof d.validation === "object" ? d.validation : null,
    relances: Array.isArray(d.relances) ? d.relances : [],
    livraison: typeof d.livraison === "string" ? d.livraison : "",
    livraisonVisible: d.livraisonVisible !== false,
    messages: Array.isArray(d.messages) ? d.messages : [],
    paiement: d.paiement && typeof d.paiement === "object" ? d.paiement : null,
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
  let unsub = null, unsubR = null, unsubC = null;
  const ms = (t) => (t?.toMillis ? t.toMillis() : typeof t === "number" ? t : Date.now());
  return {
    demo: false,
    onUser: (cb) => auth.onAuthStateChanged(a, cb),
    // Connexion : renvoie { mfa: true, verify(code) } si un code est demandé
    async login(email, pass) {
      try { await auth.signInWithEmailAndPassword(a, email, pass); return { mfa: false }; }
      catch (err) {
        if (err.code !== "auth/multi-factor-auth-required") throw err;
        const resolver = auth.getMultiFactorResolver(a, err);
        const hint = resolver.hints.find((h) => h.factorId === auth.TotpMultiFactorGenerator.FACTOR_ID) || resolver.hints[0];
        return { mfa: true, verify: (code) => resolver.resolveSignIn(auth.TotpMultiFactorGenerator.assertionForSignIn(hint.uid, code)) };
      }
    },
    // Double authentification
    mfa: {
      factors: () => (a.currentUser ? auth.multiFactor(a.currentUser).enrolledFactors : []),
      // Revalider le mot de passe (+ code si déjà activée) avant une action sensible
      async reauth(pass, code) {
        const u = a.currentUser;
        try { await auth.reauthenticateWithCredential(u, auth.EmailAuthProvider.credential(u.email, pass)); }
        catch (err) {
          if (err.code !== "auth/multi-factor-auth-required") throw err;
          if (!code) throw { code: "need-code" };
          const resolver = auth.getMultiFactorResolver(a, err);
          const hint = resolver.hints.find((h) => h.factorId === auth.TotpMultiFactorGenerator.FACTOR_ID) || resolver.hints[0];
          await resolver.resolveSignIn(auth.TotpMultiFactorGenerator.assertionForSignIn(hint.uid, code));
        }
      },
      async start() {
        const session = await auth.multiFactor(a.currentUser).getSession();
        const secret = await auth.TotpMultiFactorGenerator.generateSecret(session);
        return { secret, key: secret.secretKey, url: secret.generateQrCodeUrl(a.currentUser.email, "LGMA Admin") };
      },
      finish: (secret, code) => auth.multiFactor(a.currentUser).enroll(auth.TotpMultiFactorGenerator.assertionForEnrollment(secret, code), "Téléphone"),
      remove: (f) => auth.multiFactor(a.currentUser).unenroll(f),
      sendVerify: () => auth.sendEmailVerification(a.currentUser),
      reload: () => a.currentUser.reload(),
      changePassword: (np) => auth.updatePassword(a.currentUser, np),
    },
    async logout() {
      stopPresence();
      try { await fs.setDoc(fs.doc(db, "presence", "admin"), { enLigne: false, vu: fs.serverTimestamp() }); } catch {}
      unsub?.(); unsubR?.(); unsubC?.(); return auth.signOut(a);
    },
    setPresence: (on) => fs.setDoc(fs.doc(db, "presence", "admin"), { enLigne: on, vu: fs.serverTimestamp() }),
    // Journal des connexions (admin) et tentatives refusées (écrites avant la connexion)
    logConnexion: (d) => fs.addDoc(fs.collection(db, "connexions"), { ...d, at: fs.serverTimestamp() }),
    // Déconnexion à distance : chaque session est repérée par l'heure de sa connexion (auth_time, en secondes)
    async sessionId(force) { const r = await a.currentUser?.getIdTokenResult(!!force); return r ? +r.claims.auth_time || 0 : 0; },
    listenSessions: (cb, onErr) => fs.onSnapshot(fs.doc(db, "securite", "sessions"), (d) => { const x = d.exists() ? d.data() : {}; cb({ revoques: x.revoques || [], avant: x.avant?.toMillis ? x.avant.toMillis() : 0, garde: x.garde || 0 }); }, onErr),
    revokeSessions: (ids) => fs.setDoc(fs.doc(db, "securite", "sessions"), { revoques: fs.arrayUnion(...ids), majLe: fs.serverTimestamp() }, { merge: true }),
    revokeAllBut: (garde) => fs.setDoc(fs.doc(db, "securite", "sessions"), { avant: fs.serverTimestamp(), garde, majLe: fs.serverTimestamp() }, { merge: true }),
    logTentative: (d) => fs.addDoc(fs.collection(db, "tentatives"), { ...d, at: fs.serverTimestamp() }),
    listenJournal(cb) {
      const map = (snap, kind) => snap.docs.map((d) => { const x = d.data({ serverTimestamps: "estimate" }); return { ...x, id: d.id, kind, at: ms(x.at) }; });
      let C = [], T = [];
      fs.onSnapshot(fs.query(fs.collection(db, "connexions"), fs.orderBy("at", "desc"), fs.limit(60)), (s) => { C = map(s, "connexion"); cb(C, T); }, (e) => console.warn("journal :", e.code));
      fs.onSnapshot(fs.query(fs.collection(db, "tentatives"), fs.orderBy("at", "desc"), fs.limit(40)), (s) => { T = map(s, "tentative"); cb(C, T); }, (e) => console.warn("tentatives :", e.code));
    },
    clearJournal: async () => {
      for (const col of ["connexions", "tentatives"]) {
        const snap = await fs.getDocs(fs.query(fs.collection(db, col), fs.limit(400)));
        await Promise.all(snap.docs.map((d) => fs.deleteDoc(d.ref)));
      }
    },
    listen(onData, onError) {
      const q = fs.query(fs.collection(db, "commandes"), fs.orderBy("createdAt", "desc"));
      unsub = fs.onSnapshot(q, (snap) => onData(snap.docs.map((d) => normalize(d.id, d.data()))), onError);
    },
    update: (id, data) => fs.updateDoc(fs.doc(db, "commandes", id), data),
    remove: (id) => fs.deleteDoc(fs.doc(db, "commandes", id)),
    create: async (data) => (await fs.addDoc(fs.collection(db, "commandes"), { ...data, createdAt: fs.serverTimestamp() })).id,
    setSuivi: (token, data) => fs.setDoc(fs.doc(db, "suivi", token), data),
    delSuivi: (token) => fs.deleteDoc(fs.doc(db, "suivi", token)),
    // Retours envoyés par les clients depuis leur page de suivi
    listenRetours(cb) {
      unsubR = fs.onSnapshot(fs.collection(db, "retours"), (snap) => cb(snap.docs.map((d) => { const x = d.data(); return { ...x, id: d.id, createdAt: x.createdAt?.toMillis ? x.createdAt.toMillis() : Date.now() }; })), (err) => console.warn("retours :", err.code));
    },
    delRetour: (id) => fs.deleteDoc(fs.doc(db, "retours", id)),
    async listFichiers(token) {
      const snap = await fs.getDocs(fs.query(fs.collection(db, "fichiers"), fs.where("token", "==", token)));
      return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.role === "logo" ? -1 : 0) - (b.role === "logo" ? -1 : 0));
    },
    async delFichiers(token) {
      const snap = await fs.getDocs(fs.query(fs.collection(db, "fichiers"), fs.where("token", "==", token)));
      await Promise.allSettled(snap.docs.map((d) => fs.deleteDoc(d.ref)));
    },
    // Chat du site
    listenChats(cb) {
      unsubC = fs.onSnapshot(fs.query(fs.collection(db, "chats"), fs.orderBy("majLe", "desc"), fs.limit(300)),
        (snap) => cb(snap.docs.map((d) => { const x = d.data({ serverTimestamps: "estimate" }); return { ...x, id: d.id, majLe: ms(x.majLe), createdAt: ms(x.createdAt) }; })),
        (err) => console.warn("chats :", err.code));
    },
    listenChatMsgs(id, cb) {
      return fs.onSnapshot(fs.query(fs.collection(db, "chats", id, "messages"), fs.orderBy("at")),
        (snap) => cb(snap.docs.map((d) => { const x = d.data({ serverTimestamps: "estimate" }); return { id: d.id, from: x.from, texte: x.texte, at: ms(x.at) }; })),
        (err) => console.warn("chat :", err.code));
    },
    async sendChat(id, texte) {
      await fs.addDoc(fs.collection(db, "chats", id, "messages"), { from: "lgma", texte, at: fs.serverTimestamp() });
      await fs.updateDoc(fs.doc(db, "chats", id), { preview: texte.slice(0, 180), majLe: fs.serverTimestamp(), lastFrom: "lgma", nonLuAdmin: false });
    },
    markChatRead: (id) => fs.updateDoc(fs.doc(db, "chats", id), { nonLuAdmin: false }),
    setChat: (id, data) => fs.updateDoc(fs.doc(db, "chats", id), data),
    async delChat(id) {
      const snap = await fs.getDocs(fs.collection(db, "chats", id, "messages"));
      await Promise.allSettled(snap.docs.map((d) => fs.deleteDoc(d.ref)));
      await fs.deleteDoc(fs.doc(db, "chats", id));
    },
    // Cartes NFC
    listenCartes(cb) {
      fs.onSnapshot(fs.collection(db, "cartes"), (snap) => cb(snap.docs.map((d) => { const x = d.data({ serverTimestamps: "estimate" }); return { ...x, id: d.id, dernierScan: x.dernierScan?.toMillis ? x.dernierScan.toMillis() : x.dernierScan || 0 }; })), (err) => console.warn("cartes :", err.code));
    },
    setCarte: (id, data, create) => (create ? fs.setDoc(fs.doc(db, "cartes", id), data) : fs.updateDoc(fs.doc(db, "cartes", id), data)),
    delCarte: (id) => fs.deleteDoc(fs.doc(db, "cartes", id)),
    setNfcSuivi: (t, data) => fs.setDoc(fs.doc(db, "nfcsuivi", t), data),
    mergeNfcSuivi: (t, data) => fs.setDoc(fs.doc(db, "nfcsuivi", t), data, { merge: true }),
    // Support NFC
    listenNfcChats(cb) {
      fs.onSnapshot(fs.query(fs.collection(db, "chatsnfc"), fs.orderBy("majLe", "desc"), fs.limit(300)),
        (snap) => cb(snap.docs.map((d) => { const x = d.data({ serverTimestamps: "estimate" }); return { ...x, id: d.id, majLe: ms(x.majLe), createdAt: ms(x.createdAt) }; })), (err) => console.warn("support NFC :", err.code));
    },
    listenNfcChatMsgs(id, cb) {
      return fs.onSnapshot(fs.query(fs.collection(db, "chatsnfc", id, "messages"), fs.orderBy("at")),
        (snap) => cb(snap.docs.map((d) => { const x = d.data({ serverTimestamps: "estimate" }); return { id: d.id, from: x.from, texte: x.texte, at: ms(x.at), ...(x.vocal ? { vocal: x.vocal, duree: x.duree || 0 } : {}), ...(x.photo ? { photo: x.photo } : {}) }; })), (err) => console.warn("support NFC :", err.code));
    },
    async sendNfcChat(id, texte, voc) {
      await fs.addDoc(fs.collection(db, "chatsnfc", id, "messages"), { from: "lgma", texte, at: fs.serverTimestamp(), ...(voc || {}) });
      await fs.updateDoc(fs.doc(db, "chatsnfc", id), { preview: texte.slice(0, 180), majLe: fs.serverTimestamp(), lastFrom: "lgma", nonLuAdmin: false });
    },
    // Messages vocaux
    addVocal: (id, d) => fs.setDoc(fs.doc(db, "vocaux", id), { ...d, at: fs.serverTimestamp() }),
    async getVocal(id) { const x = await fs.getDoc(fs.doc(db, "vocaux", id)); return x.exists() ? x.data() : null; },
    addPhoto: (id, d) => fs.setDoc(fs.doc(db, "photoschat", id), { ...d, at: fs.serverTimestamp() }),
    async getPhoto(id) { const x = await fs.getDoc(fs.doc(db, "photoschat", id)); return x.exists() ? x.data() : null; },
    // « Vu » / « en train d'écrire »
    listenEtat: (k, cb) => fs.onSnapshot(fs.doc(db, "chatetat", k), (x) => cb(x.exists() ? x.data() : null), () => {}),
    setEtat: (k, field) => fs.setDoc(fs.doc(db, "chatetat", k), { [field]: fs.serverTimestamp() }, { merge: true }),
    markNfcChatRead: (id) => fs.updateDoc(fs.doc(db, "chatsnfc", id), { nonLuAdmin: false }),
    setNfcChat: (id, data) => fs.updateDoc(fs.doc(db, "chatsnfc", id), data),
    async delNfcChat(id) {
      const snap = await fs.getDocs(fs.collection(db, "chatsnfc", id, "messages"));
      await Promise.allSettled(snap.docs.map((d) => fs.deleteDoc(d.ref)));
      await fs.deleteDoc(fs.doc(db, "chatsnfc", id));
    },
    delNfcSuivi: (t) => fs.deleteDoc(fs.doc(db, "nfcsuivi", t)),
    // Ventes de cartes NFC (boutique cartes-nfc.html)
    listenVentes(cb) {
      fs.onSnapshot(fs.query(fs.collection(db, "ventesnfc"), fs.orderBy("createdAt", "desc"), fs.limit(300)),
        (snap) => cb(snap.docs.map((d) => { const x = d.data({ serverTimestamps: "estimate" }); return { ...x, id: d.id, createdAt: ms(x.createdAt), retourLe: x.retourLe ? ms(x.retourLe) : 0 }; })), (err) => console.warn("ventes NFC :", err.code));
    },
    setVente: (id, data) => fs.updateDoc(fs.doc(db, "ventesnfc", id), data),
    // Stock de cartes NFC (boutique/stock)
    listenStock(cb) { fs.onSnapshot(fs.doc(db, "boutique", "stock"), (d) => cb(d.exists() ? { cartes: d.data().cartes ?? 0, majLe: ms(d.data().majLe) } : null), (err) => console.warn("stock :", err.code)); },
    setStock: (n) => fs.setDoc(fs.doc(db, "boutique", "stock"), { cartes: n, majLe: fs.serverTimestamp() }, { merge: true }),
    addStock: (d) => fs.updateDoc(fs.doc(db, "boutique", "stock"), { cartes: fs.increment(d), majLe: fs.serverTimestamp() }),
    delVente: (id) => fs.deleteDoc(fs.doc(db, "ventesnfc", id)),
    // Codes promo
    listenPromos(cb) { fs.onSnapshot(fs.collection(db, "promos"), (snap) => cb(snap.docs.map((d) => ({ ...d.data(), code: d.id }))), (err) => console.warn("promos :", err.code)); },
    setPromo: (code, data, create) => (create ? fs.setDoc(fs.doc(db, "promos", code), data) : fs.updateDoc(fs.doc(db, "promos", code), data)),
    delPromo: (code) => fs.deleteDoc(fs.doc(db, "promos", code)),
    setAvis: (id, data) => fs.setDoc(fs.doc(db, "avis", id), data),
    delAvis: (id) => fs.deleteDoc(fs.doc(db, "avis", id)),
    // Avis laissés à LGMA depuis la page de suivi d'une carte NFC
    listenAvisNfc(cb) {
      fs.onSnapshot(fs.collection(db, "avisnfc"), (snap) => cb(snap.docs.map((d) => { const x = d.data({ serverTimestamps: "estimate" }); return { ...x, id: d.id, createdAt: ms(x.createdAt) }; })), (err) => console.warn("avis NFC :", err.code));
    },
    setAvisNfc: (id, data) => fs.updateDoc(fs.doc(db, "avisnfc", id), data),
    delAvisNfc: (id) => fs.deleteDoc(fs.doc(db, "avisnfc", id)),
    pubAvisNfc: (id, data) => fs.setDoc(fs.doc(db, "avisnfcpub", id), data),
    unpubAvisNfc: (id) => fs.deleteDoc(fs.doc(db, "avisnfcpub", id)),
  };
}

function demoApi() {
  const pick = (arr, i) => arr[i % arr.length];
  const D = 86400000;
  const names = ["Sarah Benali", "Lucas Martin", "Inès Moreau", "Karim Haddad", "Julie Petit", "Mehdi Rahmani", "Chloé Bernard", "Thomas Roux", "Yasmine Diallo", "Hugo Lefèvre", "Léa Fontaine", "Nabil Cherif", "Emma Garnier", "Rayan Ziani", "Paul Durand", "Sofia Lopez", "Adam Benoit", "Camille Roy"];
  const bizIdx = [0, 13, 2, 16, 72, 1, 85, 64, 12, 93, 19, 28, 40, 3, 16, 0, 78, 112];
  const statuts = ["nouvelle", "nouvelle", "nouvelle", "contacte", "en_cours", "terminee", "terminee", "contacte", "en_cours", "terminee", "annulee", "nouvelle", "terminee", "en_cours", "terminee", "terminee", "annulee", "contacte"];
  const daysAgo = [0.01, 0.2, 1.2, 2.2, 3, 95, 160, 1.1, 4, 62, 6, 2.5, 34, 0.5, 210, 125, 40, 9];
  const manual = { 14: "Bouche-à-oreille", 15: "Téléphone", 17: "Réseaux sociaux" };
  const msgs = ["Je voudrais un site moderne en noir et or, avec mes horaires et mes tarifs. J'ai déjà un logo.", "Besoin de la commande par QR code pour 12 tables. Couleurs rouge et blanc.", "", "On veut quelque chose de simple mais pro, avec nos réalisations en photo.", "Lien Instagram : @exemple — j'aimerais un site comme celui de mon concurrent mais en mieux."];
  const list = names.map((nom, i) => {
    const b = BUSINESSES[bizIdx[i] % BUSINESSES.length];
    const cat = CATEGORIES[b.cat];
    const opts = [COMMON_OPTIONS[0], COMMON_OPTIONS[1], ...cat.options.slice(0, (i % 3) + 1), ...(i % 2 ? [COMMON_OPTIONS[4]] : [])];
    const total = 50 + opts.reduce((s, o) => s + o.price, 0);
    const created = Date.now() - daysAgo[i] * D;
    const createdAt = new Date(created);
    const st = statuts[i];
    const hist = [{ statut: "nouvelle", at: created }];
    const resp = created + (3 + (i % 5) * 6) * 3600000;
    if (st !== "nouvelle") hist.push({ statut: st === "annulee" ? "annulee" : "contacte", at: resp });
    if (st === "en_cours" || st === "terminee") hist.push({ statut: "en_cours", at: resp + 2 * D });
    const deliv = created + (8 + (i % 4) * 3) * D;
    if (st === "terminee") hist.push({ statut: "terminee", at: deliv });
    let abo = null;
    if (st === "terminee") {
      const debut = new Date(deliv);
      const paiements = {};
      let k = monthKey(debut);
      const cur = monthKey(new Date());
      while (k < cur) { paiements[k] = Date.now(); k = addMonths(k, 1); }
      if (i % 3 === 0) paiements[cur] = Date.now();
      if (i === 12) { delete paiements[addMonths(cur, -1)]; delete paiements[cur]; }
      abo = { debut: toDateInput(debut), fin: "", paiements };
    }
    return normalize("demo" + i, {
      statut: st, vu: st !== "nouvelle" || i === 2, createdAt,
      business: { name: b.name, cat: b.cat, icon: b.icon },
      options: opts.map((o) => ({ id: o.id, name: o.name, price: o.price })), base: 50, total,
      client: { nom, entreprise: i % 3 === 0 ? `${b.name} ${nom.split(" ")[1]}` : "", email: norm(nom).replace(/\s+/g, ".") + "@exemple.fr", tel: "06 " + String(12345678 + i * 1111).replace(/(\d{2})(?=\d)/g, "$1 "), ville: pick(["Lyon", "Paris", "Marseille", "Lille", "Bordeaux", "Toulouse"], i), siteActuel: i % 4 === 0 ? "@" + norm(nom.split(" ")[0]) + "_officiel" : "", delai: pick(["Dès que possible", "Dans le mois", "Dans 1 à 3 mois"], i) },
      message: pick(msgs, i), notes: i === 3 ? "Couleurs : noir et or." : "", historique: hist,
      etapes: st === "terminee" ? { appel: resp, contenus: resp + D, maquette: resp + 3 * D, validee: resp + 5 * D, enligne: deliv } : st === "en_cours" ? (i % 2 ? { appel: resp, contenus: resp, maquette: resp } : { appel: resp, contenus: resp }) : st === "contacte" ? { appel: resp } : {},
      action: [3, 4, 7, 8, 13].includes(i) ? pick(["Rappeler pour valider les couleurs", "Relancer pour les photos", "Envoyer la maquette", "Rappeler pour le devis"], i) : "",
      actionDate: ({ 3: -20, 4: 2, 7: 26, 8: 70, 13: -2 })[i] !== undefined ? new Date(Date.now() + ({ 3: -20, 4: 2, 7: 26, 8: 70, 13: -2 })[i] * 3600000).toISOString() : "",
      manuel: !!manual[i], source: manual[i] || "", abo,
      supprime: i === 16, supprimeLe: i === 16 ? Date.now() - 3 * D : 0,
      tags: [["VIP"], [], ["Urgent"], ["À relancer"], ["Recommandé"], ["VIP", "Partenaire"], [], ["Prospect chaud"]][i % 8],
      factures: abo ? Object.keys(abo.paiements).sort().map((k, j) => ({ num: `FAC-${k.slice(0, 4)}-${String(i * 10 + j + 1).padStart(3, "0")}`, mois: k, montant: total, base: 50, options: opts.map((o) => ({ name: o.name, price: o.price })), remise: 0, emiseLe: abo.paiements[k], payeeLe: abo.paiements[k], client: { nom, entreprise: "", adresse: "", ville: "Lyon", email: "" } })) : [],
      facturation: [2, 5].includes(i) ? "annuel" : "mensuel",
      promo: [0, 7].includes(i) ? { code: "BIENVENUE20", pct: 20 } : null,
      paiement: i === 13 ? { lien: "https://buy.stripe.com/test_exemple", statut: "attente" } : i === 9 ? { lien: "", statut: "attente", choix: "surplace", choixMoyen: "especes", choixAt: Date.now() - 3 * 3600e3 } : null,
      livraison: ({ 2: 12, 4: 2, 6: 21, 9: -1, 13: 6 })[i] !== undefined ? toDateInput(new Date(Date.now() + ({ 2: 12, 4: 2, 6: 21, 9: -1, 13: 6 })[i] * D)) : "",
      messages: i === 13 ? [
        { id: "m1", from: "lgma", texte: "Bonjour Rayan ! La première version de la maquette est en ligne, dites-moi ce que vous en pensez 🙂", at: Date.now() - 2 * D, lu: true },
        { id: "m2", from: "client", texte: "Super, j'adore le style ! Par contre est-ce qu'on peut mettre le logo un peu plus grand ?", at: Date.now() - 40 * 60000, lu: false },
      ] : [],
      suivi: i === 13 ? { token: "demo-suivi-rayan", maquetteUrl: "https://exemple.fr/maquette-v2", maquettes: [{ v: 1, url: "https://exemple.fr/maquette-v1", note: "", at: Date.now() - 4 * D }, { v: 2, url: "https://exemple.fr/maquette-v2", note: "Logo agrandi, photos du salon ajoutées", at: Date.now() - D }], siteUrl: "", updates: [
        { id: "u1", type: "design", titre: "Maquette d'accueil terminée", texte: "On a finalisé la page d'accueil avec vos couleurs. Vous recevrez le lien de la maquette cette semaine.", at: Date.now() - 2 * D },
        { id: "u2", type: "action", titre: "On a besoin de vos photos", texte: "Pouvez-vous nous envoyer 5 à 10 photos de votre salon ?", at: Date.now() - 5 * 3600000 },
      ] } : i === 5 ? { token: "demo-suivi-mehdi", maquetteUrl: "", siteUrl: "https://exemple.fr", updates: [{ id: "u1", type: "launch", titre: "Votre site est en ligne 🎉", texte: "Merci pour votre confiance !", at: Date.now() - 60 * D }] } : null,
      ...(i === 5 ? {
        tickets: [
          { id: "tk1", titre: "Changer les horaires du samedi", texte: "Le samedi on ouvre maintenant de 9h à 13h.", urgence: "normal", statut: "en_cours", at: Date.now() - 2 * D, majLe: Date.now() - D, reponse: "C'est noté, on le fait aujourd'hui !" },
          { id: "tk2", titre: "Ajouter la nouvelle carte", texte: "Je vous ai envoyé le PDF par mail.", urgence: "normal", statut: "fait", at: Date.now() - 20 * D, majLe: Date.now() - 18 * D, reponse: "" },
        ],
        avis: { note: 5, texte: "Super travail, très réactifs et le site est magnifique. Je recommande !", nom: "Mehdi R.", publier: true, at: Date.now() - 50 * D, statut: "attente" },
        retoursClient: [
          { id: "r1", type: "avis", at: Date.now() - 50 * D, lu: true, note: 5, texte: "Super travail, très réactifs et le site est magnifique. Je recommande !", nom: "Mehdi R.", publier: true },
          { id: "r2", type: "ticket", at: Date.now() - 2 * D, lu: true, titre: "Changer les horaires du samedi", texte: "Le samedi on ouvre maintenant de 9h à 13h.", urgence: "normal" },
        ],
        relances: [],
      } : i === 13 ? { retoursClient: [{ id: "rv1", type: "validation", version: 1, decision: "modifs", texte: "Le logo est trop petit et j'aimerais plus de rose.", at: Date.now() - 3 * D, lu: true }, { id: "rv2", type: "validation", version: 2, decision: "ok", texte: "Parfait !", at: Date.now() - 5 * 3600e3, lu: true }] } : i === 9 ? { validation: { decision: "ok", texte: "", at: Date.now() - D } } : {}),
      ...(i === 12 ? { relances: [{ at: Date.now() - 8 * D, niveau: 1, canal: "mail" }] } : {}),
    });
  });
  let cb = null;
  const emit = () => cb && cb(list.map((o) => ({ ...o })).sort((a, b) => b.createdAt - a.createdAt));
  return {
    demo: true,
    onUser: (f) => f(null),
    login: async () => { throw { code: "demo" }; },
    mfa: null,
    logout: async () => location.reload(),
    listen(onData) { cb = onData; emit(); },
    async update(id, data) { const o = list.find((x) => x.id === id); Object.assign(o, data); emit(); },
    async remove(id) { list.splice(list.findIndex((x) => x.id === id), 1); emit(); },
    async create(data) { const id = "demo" + Date.now(); list.push(normalize(id, { ...data, createdAt: new Date() })); setTimeout(emit, 150); return id; },
    async setSuivi(token, data) { (window.__suivi ||= {})[token] = data; },
    async delSuivi(token) { delete (window.__suivi || {})[token]; },
    listenRetours(f) {
      // Simulation : deux retours clients arrivent quelques secondes après l'ouverture
      setTimeout(() => f([
        { id: "demoR1", token: "demo-suivi-rayan", type: "contenus", createdAt: Date.now() - 60000, nbFichiers: 3, champs: { horaires: "Mar–Sam : 10h–19h\nDimanche & lundi : fermé", prestations: "Piercing oreille : 25 €\nPiercing nez : 30 €\nBijou titane : dès 15 €", couleurs: "Noir, blanc et une touche de rose", reseaux: "Instagram : @rayan.piercing" } },
        { id: "demoR2", token: "demo-suivi-mehdi", type: "ticket", createdAt: Date.now() - 30000, titre: "Mettre une promo de Noël", texte: "-20 % sur tous les menus du 15 au 31 décembre, avec une bannière en haut du site.", urgence: "urgent" },
      ]), 2500);
    },
    async delRetour() {},
    async listFichiers() {
      const mk = (txt, c1, c2) => { const cv = document.createElement("canvas"); cv.width = 320; cv.height = 240; const x = cv.getContext("2d"); const g = x.createLinearGradient(0, 0, 320, 240); g.addColorStop(0, c1); g.addColorStop(1, c2); x.fillStyle = g; x.fillRect(0, 0, 320, 240); x.fillStyle = "#fff"; x.font = "bold 28px sans-serif"; x.textAlign = "center"; x.fillText(txt, 160, 130); return cv.toDataURL("image/jpeg", .8); };
      return [{ id: "f1", nom: "logo.png", role: "logo", data: mk("LOGO", "#111", "#e11d48") }, { id: "f2", nom: "salon-1.jpg", role: "photo", data: mk("Photo 1", "#7c3aed", "#22d3ee") }, { id: "f3", nom: "salon-2.jpg", role: "photo", data: mk("Photo 2", "#f59e0b", "#ef4444") }];
    },
    async delFichiers() {},
    async setAvis(id, data) { (window.__avis ||= {})[id] = data; },
    listenPromos(cb) {
      const st = (window.__promos = { list: [{ code: "BIENVENUE20", pct: 20, actif: true, expire: "", max: 0, note: "Lancement du site", createdAt: Date.now() - 9 * 864e5 }, { code: "NOEL15", pct: 15, actif: true, expire: toDateInput(new Date(Date.now() + 20 * 864e5)), max: 10, note: "", createdAt: Date.now() - 3 * 864e5 }, { code: "ETE10", pct: 10, actif: false, expire: "", max: 0, note: "", createdAt: Date.now() - 90 * 864e5 }], cb });
      setTimeout(() => cb(st.list.slice()), 100);
    },
    listenCartes(cb) {
      const fakeDays = (avg, n = 400) => { const o = {}; for (let i = 0; i < n; i++) { const k = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10); const v = Math.max(0, Math.round(avg * (0.4 + Math.random() * 1.2) * (1 - i / (n * 1.6)))); if (v) o[k] = v; } return o; };
      const st = (window.__cartes = { list: [
        { id: "K7P4QXM2", nom: "Comptoir · Salon Studio Léa", url: "https://g.page/r/CbX-exemple/review", actif: true, scans: 47, dernierScan: Date.now() - 2 * 3600e3, orderId: "", createdAt: Date.now() - 20 * 864e5, jours: fakeDays(3), suiviToken: "demoStatsToken01" },
        { id: "H9WX2B7C", nom: "Table 4 · Pizzeria Haddad", url: "https://g.page/r/CaZ-exemple/review", actif: true, scans: 12, dernierScan: Date.now() - 864e5, orderId: "", createdAt: Date.now() - 6 * 864e5, jours: fakeDays(1, 40) },
        { id: "M3TR8ZQA", nom: "Carte de test", url: "https://g.page/r/test/review", actif: false, scans: 0, orderId: "", createdAt: Date.now() - 864e5 },
      ], cb });
      const extra = [["Accueil · Garage Durand", 2], ["Caisse · Boulangerie Le Fournil", 5], ["Table 1 · Bistrot du Port", 1], ["Table 2 · Bistrot du Port", 1], ["Comptoir · Fleuriste Rose & Co", 0.6], ["Entrée · Salle de sport FitZone", 4], ["Réception · Hôtel Les Pins", 2], ["Caisse · Barbier Mehdi", 3], ["Vitrine · Opticien Vision+", 0]];
      extra.forEach(([nom, avg], i) => st.list.push({ id: "DEMO" + String(i).padStart(4, "0"), nom, url: "https://g.page/r/demo" + i + "/review", actif: i !== 8, orderId: allOrders[i % allOrders.length]?.id || "", createdAt: Date.now() - (30 - i) * 864e5, jours: avg ? fakeDays(avg, 60) : {}, dernierScan: avg ? Date.now() - i * 3600e3 : 0, ...(i % 3 === 0 ? { suiviToken: "demoTok" + i + "xxxxxxx" } : {}) }));
      st.list.forEach((c) => { if (c.jours) c.scans = Object.values(c.jours).reduce((x, y) => x + y, 0); });
      setTimeout(() => cb(st.list.slice()), 100);
    },
    async setCarte(id, data) { const st = window.__cartes; const c = st.list.find((x) => x.id === id); if (c) Object.assign(c, data); else st.list.push({ id, ...data }); st.cb(st.list.map((x) => ({ ...x }))); },
    async setNfcSuivi() {}, async delNfcSuivi() {}, async mergeNfcSuivi() {},
    listenNfcChats(f) {
      const N = Date.now(), M = 60000;
      const chats = [
        { id: "demoStatsToken01", carteId: "K7P4QXM2", nom: "Comptoir · Salon Studio Léa", createdAt: N - 30 * M, majLe: N - 8 * M, lastFrom: "client", nonLuAdmin: true, preview: "Est-ce qu'on peut la faire pointer vers notre Instagram pendant les fêtes ?" },
        { id: "demoTok3xxxxxxx", carteId: "DEMO0003", nom: "Table 2 · Bistrot du Port", createdAt: N - 3 * 1440 * M, majLe: N - 2 * 1440 * M, lastFrom: "lgma", nonLuAdmin: false, preview: "C'est fait, la carte est réactivée 👍" },
      ];
      const msgs = {
        demoStatsToken01: [{ id: "1", from: "client", texte: "Bonjour ! Est-ce qu'on peut la faire pointer vers notre Instagram pendant les fêtes ?", at: N - 8 * M }],
        demoTok3xxxxxxx: [{ id: "1", from: "client", texte: "La carte de la table 2 ne marche plus", at: N - 3 * 1440 * M }, { id: "2", from: "lgma", texte: "C'est fait, la carte est réactivée 👍", at: N - 2 * 1440 * M }],
      };
      const subs = {};
      const emitC = () => f(chats.map((c) => ({ ...c })).sort((a, b) => b.majLe - a.majLe));
      const emitM = (id) => (subs[id] || []).forEach((cb) => cb((msgs[id] || []).slice()));
      window.__demoNfcChat = { chats, msgs, subs, emitC, emitM };
      setTimeout(emitC, 120);
    },
    listenNfcChatMsgs(id, cb) { const d = window.__demoNfcChat; (d.subs[id] ||= []).push(cb); setTimeout(() => cb((d.msgs[id] || []).slice()), 120); return () => { d.subs[id] = d.subs[id].filter((x) => x !== cb); }; },
    async addVocal(id, d) { (window.__voc ||= {})[id] = d; },
    async getVocal(id) { return (window.__voc || {})[id] || null; },
    async addPhoto(id, d) { (window.__pho ||= {})[id] = d; },
    async getPhoto(id) { return (window.__pho || {})[id] || null; },
    listenEtat(k, cb) { const t = setTimeout(() => cb({ clientVu: Date.now() - 60000, clientTape: 0 }), 200); const t2 = setTimeout(() => cb({ clientVu: Date.now(), clientTape: Date.now() }), 2500); return () => { clearTimeout(t); clearTimeout(t2); }; },
    async setEtat() {},
    async sendNfcChat(id, texte, voc) { const d = window.__demoNfcChat; (d.msgs[id] ||= []).push({ id: "x" + Date.now(), from: "lgma", texte, at: Date.now(), ...(voc || {}) }); Object.assign(d.chats.find((c) => c.id === id), { majLe: Date.now(), preview: texte, lastFrom: "lgma", nonLuAdmin: false }); d.emitC(); d.emitM(id); },
    async markNfcChatRead(id) { const d = window.__demoNfcChat; const c = d.chats.find((x) => x.id === id); if (c && c.nonLuAdmin) { c.nonLuAdmin = false; d.emitC(); } },
    async setNfcChat(id, data) { const d = window.__demoNfcChat; Object.assign(d.chats.find((c) => c.id === id), data); d.emitC(); },
    async delNfcChat(id) { const d = window.__demoNfcChat; d.chats.splice(d.chats.findIndex((c) => c.id === id), 1); d.emitC(); },
    async delCarte(id) { const st = window.__cartes; st.list = st.list.filter((x) => x.id !== id); st.cb(st.list.slice()); },
    async setPromo(code, data, create) { const st = window.__promos; const p = st.list.find((x) => x.code === code); if (p) Object.assign(p, data); else st.list.push({ code, ...data }); st.cb(st.list.slice()); },
    async logConnexion() {}, async logTentative() {},
    async sessionId() { return 1765700000; },
    listenSessions(cb) { const st = (window.__sess = { cb, v: { revoques: [], avant: 0, garde: 0 } }); setTimeout(() => cb({ ...st.v }), 100); },
    async revokeSessions(ids) { const st = window.__sess; st.v.revoques = [...new Set([...st.v.revoques, ...ids])]; st.cb({ ...st.v }); },
    async revokeAllBut(garde) { const st = window.__sess; st.v = { ...st.v, avant: Date.now(), garde }; st.cb({ ...st.v }); },
    listenJournal(cb) {
      const N = Date.now(), H = 3600e3, me = deviceInfo();
      const C = [
        { id: "c1", kind: "connexion", type: "connexion", at: N - .2 * H, ...me, session: 1765700000 },
        { id: "c2", kind: "connexion", type: "ouverture", at: N - 26 * H, session: 1765500000, deviceId: "demoPhone0001", appareil: "Safari · iPhone", navigateur: "Safari", os: "iPhone", mobile: true, ecran: "390×844", fuseau: "Europe/Paris", langue: "fr-FR" },
        { id: "c3", kind: "connexion", type: "connexion", at: N - 3 * 24 * H, session: 1765500000, deviceId: "demoPhone0001", appareil: "Safari · iPhone", navigateur: "Safari", os: "iPhone", mobile: true, ecran: "390×844", fuseau: "Europe/Paris", langue: "fr-FR" },
        { id: "c4", kind: "connexion", type: "connexion", at: N - 9 * 24 * H, ...me },
      ];
      const T = [{ id: "t1", kind: "tentative", motif: "mdp", email: "admin@exemple.fr", at: N - 2 * 24 * H, deviceId: "inconnu00001", appareil: "Chrome · Android" }];
      setTimeout(() => cb(C, T), 150);
    },
    async clearJournal() {},
    listenVentes(cb) {
      const N = Date.now(), H = 3600e3;
      const st = (window.__ventes = { cb, list: [
        { id: "aB3kP9xQ2mW7rT5yZ8cD", pack: "2", prix: 35, commerce: "Boulangerie Le Fournil", adresse: "14 rue Jeanne d'Arc", cp: "76000", ville: "Rouen", lienGoogle: "https://g.page/r/fournil-exemple/review", nom: "Marc Dubois", email: "marc.dubois@exemple.fr", tel: "06 45 78 12 90", livMeme: true, livAdresse: "14 rue Jeanne d'Arc", livCP: "76000", livVille: "Rouen", livComplement: "", statut: "attente", createdAt: N - 0.6 * H, retourLe: N - 0.5 * H, sessionId: "cs_test_a1B2c3D4", suiviToken: "DemoSuiviFournil000000x1" },
        { id: "Hq7Lm2Np4Rs6Tv8Wx0Yz", pack: "1", prix: 20, commerce: "Barbier Mehdi", adresse: "3 place du Marché", cp: "76100", ville: "Rouen", lienGoogle: "", nom: "Mehdi Benali", email: "mehdi.b@exemple.fr", tel: "07 12 34 56 78", livMeme: false, livAdresse: "22 avenue de Caen", livCP: "76100", livVille: "Rouen", livComplement: "Bât. C, 3e étage", statut: "payee", createdAt: N - 26 * H, retourLe: N - 26 * H, payeeLe: N - 20 * H, suiviToken: "DemoSuiviBarbier00000x2" },
        { id: "Zx9Cv8Bn7Mm6Ll5Kk4Jj", pack: "1", prix: 20, commerce: "Fleuriste Rose & Co", adresse: "8 rue du Gros-Horloge", cp: "76000", ville: "Rouen", lienGoogle: "https://g.page/r/rose-exemple/review", nom: "Claire Petit", email: "claire@exemple.fr", tel: "06 98 76 54 32", livMeme: true, livAdresse: "8 rue du Gros-Horloge", livCP: "76000", livVille: "Rouen", livComplement: "", statut: "expediee", createdAt: N - 6 * 24 * H, retourLe: N - 6 * 24 * H, payeeLe: N - 6 * 24 * H, expedieeLe: N - 4 * 24 * H, numSuivi: "6A12345678901", cartesCreees: 1, carteIds: ["K7P4QXM2"], suiviToken: "DemoSuiviRose0000000x3", colisLivre: true, livreLe: N - 2 * 24 * H },
        { id: "Qw1Er2Ty3Ui4Op5As6Df", pack: "2", prix: 35, commerce: "Garage Durand", adresse: "45 route de Paris", cp: "76240", ville: "Bonsecours", lienGoogle: "", nom: "Paul Durand", email: "p.durand@exemple.fr", tel: "06 11 22 33 44", livMeme: true, livAdresse: "45 route de Paris", livCP: "76240", livVille: "Bonsecours", livComplement: "", statut: "attente", createdAt: N - 30 * H, retourLe: 0 },
      ] });
      setTimeout(() => cb(st.list.map((x) => ({ ...x }))), 120);
    },
    listenStock(cb) { const st = (window.__stock = { cb, v: { cartes: 16, majLe: Date.now() - 2 * 864e5 } }); setTimeout(() => cb({ ...st.v }), 100); },
    async setStock(n) { const st = window.__stock; st.v = { cartes: n, majLe: Date.now() }; st.cb({ ...st.v }); },
    async addStock(d) { const st = window.__stock; st.v = { cartes: (st.v?.cartes || 0) + d, majLe: Date.now() }; st.cb({ ...st.v }); },
    async setVente(id, data) { const st = window.__ventes; Object.assign(st.list.find((x) => x.id === id), data); st.cb(st.list.map((x) => ({ ...x }))); },
    async delVente(id) { const st = window.__ventes; st.list = st.list.filter((x) => x.id !== id); st.cb(st.list.map((x) => ({ ...x }))); },
    async delPromo(code) { const st = window.__promos; st.list = st.list.filter((x) => x.code !== code); st.cb(st.list.slice()); },
    // Chat du site (démo)
    listenChats(f) {
      const N = Date.now(), M = 60000;
      const chats = [
        { id: "K7P4QXM2", nom: "Sophie", email: "sophie.b@exemple.fr", tel: "06 12 34 56 78", createdAt: N - 50 * M, majLe: N - 12 * M, lastFrom: "visiteur", nonLuAdmin: true, preview: "Et est-ce que je peux modifier mes horaires moi-même ?" },
        { id: "M3TR8ZQA", nom: "Karim", email: "karim.foodtruck@exemple.fr", tel: "", createdAt: N - 26 * 60 * M, majLe: N - 20 * 60 * M, lastFrom: "lgma", nonLuAdmin: false, preview: "Avec plaisir ! Je vous envoie un devis ce soir 🙂" },
        { id: "H9WX2B7C", nom: "Léa", email: "lea.p@exemple.fr", tel: "", createdAt: N - 5 * 1440 * M, majLe: N - 5 * 1440 * M, lastFrom: "visiteur", nonLuAdmin: false, preview: "Merci pour les infos !", archive: true },
      ];
      const msgs = {
        K7P4QXM2: [{ id: "1", from: "visiteur", texte: "Bonjour ! Je suis fleuriste, est-ce que la boutique en ligne est possible ?", at: N - 50 * M }, { id: "2", from: "lgma", texte: "Bonjour Sophie ! Oui bien sûr, avec l'option boutique vous pouvez vendre vos bouquets en ligne 💐", at: N - 40 * M }, { id: "3", from: "visiteur", texte: "Et est-ce que je peux modifier mes horaires moi-même ?", at: N - 12 * M }],
        M3TR8ZQA: [{ id: "1", from: "visiteur", texte: "Salut, combien pour un site food truck avec le menu et mes emplacements de la semaine ?", at: N - 26 * 60 * M }, { id: "2", from: "lgma", texte: "Avec plaisir ! Je vous envoie un devis ce soir 🙂", at: N - 20 * 60 * M }],
        H9WX2B7C: [{ id: "1", from: "visiteur", texte: "Merci pour les infos !", at: N - 5 * 1440 * M }],
      };
      const subs = {};
      const emitC = () => f(chats.map((c) => ({ ...c })).sort((a, b) => b.majLe - a.majLe));
      const emitM = (id) => (subs[id] || []).forEach((cb) => cb((msgs[id] || []).slice()));
      window.__demoChat = { chats, msgs, subs, emitC, emitM };
      emitC();
      setTimeout(() => { const t = "Super, et le nom de domaine est inclus dans le prix ?"; msgs.K7P4QXM2.push({ id: "4", from: "visiteur", texte: t, at: Date.now() }); Object.assign(chats[0], { majLe: Date.now(), preview: t, nonLuAdmin: true, lastFrom: "visiteur" }); emitC(); emitM("K7P4QXM2"); }, 7000);
    },
    listenChatMsgs(id, cb) { const d = window.__demoChat; (d.subs[id] ||= []).push(cb); setTimeout(() => cb((d.msgs[id] || []).slice()), 150); return () => { d.subs[id] = d.subs[id].filter((x) => x !== cb); }; },
    async sendChat(id, texte) { const d = window.__demoChat; (d.msgs[id] ||= []).push({ id: "x" + Date.now(), from: "lgma", texte, at: Date.now() }); Object.assign(d.chats.find((c) => c.id === id), { majLe: Date.now(), preview: texte, lastFrom: "lgma", nonLuAdmin: false }); d.emitC(); d.emitM(id); },
    async markChatRead(id) { const d = window.__demoChat; const c = d.chats.find((x) => x.id === id); if (c && c.nonLuAdmin) { c.nonLuAdmin = false; d.emitC(); } },
    async setChat(id, data) { const d = window.__demoChat; Object.assign(d.chats.find((c) => c.id === id), data); d.emitC(); },
    async delChat(id) { const d = window.__demoChat; d.chats.splice(d.chats.findIndex((c) => c.id === id), 1); d.emitC(); },
    async delAvis(id) { delete (window.__avis || {})[id]; },
    listenAvisNfc(cb) {
      const N = Date.now(), D = 864e5;
      const st = (window.__avisNfc = { cb, list: [
        { id: "DemoSuiviRose0000000x3", titre: "Super pratique, on a plein de nouveaux avis !", texte: "Carte reçue rapidement et déjà configurée. Nos clients la scannent à la caisse, on est passés de 12 à 40 avis en un mois.", nom: "Claire · Fleuriste Rose & Co", commerce: "Fleuriste Rose & Co", note: 5, publier: true, statut: "attente", createdAt: N - 3 * 3600e3 },
        { id: "DemoSuiviPizza000000x9", titre: "Installation rapide", texte: "Ils sont venus la poser eux-mêmes, en 5 minutes c'était réglé.", nom: "Pizzeria Da Marco", commerce: "Pizzeria Da Marco", note: 5, publier: true, statut: "publie", createdAt: N - 12 * D },
        { id: "DemoSuiviTabac000000x8", titre: "Bien mais", texte: "Ça marche, mais certains vieux téléphones ne la lisent pas.", nom: "Tabac du Centre", commerce: "Tabac du Centre", note: 4, publier: false, statut: "attente", createdAt: N - 20 * D },
      ] });
      setTimeout(() => cb(st.list.map((x) => ({ ...x }))), 130);
    },
    async setAvisNfc(id, data) { const st = window.__avisNfc; Object.assign(st.list.find((x) => x.id === id), data); st.cb(st.list.map((x) => ({ ...x }))); },
    async delAvisNfc(id) { const st = window.__avisNfc; st.list = st.list.filter((x) => x.id !== id); st.cb(st.list.map((x) => ({ ...x }))); },
    async pubAvisNfc() {},
    async unpubAvisNfc() {},
  };
}

/* =========================================================
   DÉMARRAGE & CONNEXION
   ========================================================= */
async function boot() {
  $$("[data-ico]").forEach((el) => (el.innerHTML = I(el.dataset.ico)));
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
  showCodeStep(false);
  $("#appView").hidden = true;
  $("#loginView").hidden = false;
  $("#loginError").textContent = err;
}

const LOGIN_ERRORS = {
  "auth/invalid-credential": "E-mail ou mot de passe incorrect.",
  "auth/wrong-password": "Mot de passe incorrect.",
  "auth/user-not-found": "Aucun compte avec cet e-mail.",
  "auth/too-many-requests": "Trop d'essais. Réessaie dans quelques minutes.",
  "auth/invalid-email": "E-mail invalide.",
  "auth/network-request-failed": "Pas de connexion internet.",
  "auth/unauthorized-domain": "Domaine non autorisé : ajoute ton site dans Firebase → Authentication → Paramètres → Domaines autorisés.",
  "auth/invalid-verification-code": "Code incorrect. Vérifie l'appli et réessaie.",
  "auth/totp-challenge-timeout": "Le délai est dépassé. Reconnecte-toi.",
  "auth/requires-recent-login": "Par sécurité, reconnecte-toi puis recommence.",
  "need-code": "Entre aussi le code de ton appli d'authentification.",
  "auth/weak-password": "Nouveau mot de passe trop faible : 8 caractères minimum, avec des lettres et des chiffres.",
  "auth/password-does-not-meet-requirements": "Le nouveau mot de passe ne respecte pas les règles de sécurité de ton compte (longueur, majuscule, chiffre…).",
  "auth/unverified-email": "Ton adresse e-mail doit d'abord être vérifiée. Clique sur « Envoyer l'e-mail de vérification », ouvre le lien reçu, puis reviens ici.",
};
let pendingMfa = null;
function showCodeStep(show) {
  $("#loginForm").hidden = show;
  $("#codeForm").hidden = !show;
  $("#loginError").textContent = "";
  $("#codeError").textContent = "";
  if (show) setTimeout(() => $("#loginCode").focus(), 50);
}
$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("#loginBtn");
  btn.disabled = true; btn.textContent = "Connexion…";
  $("#loginError").textContent = "";
  try {
    justLoggedIn = true;
    const r = await api.login($("#loginEmail").value.trim(), $("#loginPass").value);
    if (r && r.mfa) { pendingMfa = r; showCodeStep(true); }
  } catch (err) {
    $("#loginError").textContent = LOGIN_ERRORS[err.code] || "Connexion impossible.";
    if (/password|credential|user-not-found|too-many/.test(err.code || "")) logTentative("mdp", $("#loginEmail").value.trim());
  }
  btn.disabled = false; btn.textContent = "Se connecter";
});
$("#codeForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = $("#loginCode").value.replace(/\D/g, "");
  if (code.length !== 6) { $("#codeError").textContent = "Le code fait 6 chiffres."; return; }
  const btn = $("#codeBtn");
  btn.disabled = true; btn.textContent = "Vérification…";
  try { justLoggedIn = true; await pendingMfa.verify(code); pendingMfa = null; $("#loginCode").value = ""; }
  catch (err) { justLoggedIn = false; if (/verification-code|invalid/.test(err.code || "")) logTentative("code", $("#loginEmail").value.trim()); $("#codeError").textContent = LOGIN_ERRORS[err.code] || "Code refusé. Réessaie."; $("#loginCode").select(); if (err.code === "auth/totp-challenge-timeout") { showCodeStep(false); $("#loginError").textContent = LOGIN_ERRORS[err.code]; } }
  btn.disabled = false; btn.textContent = "Vérifier";
});
$("#loginCode").addEventListener("input", (e) => {
  e.target.value = e.target.value.replace(/\D/g, "").slice(0, 6);
  if (e.target.value.length === 6) $("#codeForm").requestSubmit();
});
$("#codeBack").addEventListener("click", () => { pendingMfa = null; showCodeStep(false); });
$("#demoBtn").addEventListener("click", () => { api = demoApi(); startApp({ email: "demo@lgma-services.com", uid: "demo" }); });
$$(".js-logout").forEach((b) => b.addEventListener("click", () => api.logout()));
try { if (sessionStorage.getItem("lgma_kicked")) { sessionStorage.removeItem("lgma_kicked"); $("#loginKicked").hidden = false; } } catch {}

/* ---------- Statut « en ligne » affiché sur le site ---------- */
let presTimer = null;
function beat() { if (api?.setPresence && document.visibilityState === "visible") api.setPresence(true).catch(() => {}); }
function startPresence() {
  if (!api?.setPresence || presTimer) return;
  beat();
  presTimer = setInterval(beat, 60000);
}
function stopPresence() { clearInterval(presTimer); presTimer = null; }
document.addEventListener("visibilitychange", () => { if (presTimer && document.visibilityState === "visible") beat(); });

function startApp(user) {
  showCodeStep(false);
  startPresence();
  (api.sessionId ? api.sessionId().catch(() => 0) : Promise.resolve(0)).then((sid) => {
    mySession = sid || 0;
    if (!api.demo) logConnexion(user);
    api.listenSessions?.(onSessions, onSessionsErr);
  });
  api.listenJournal?.(onJournal);
  $("#loginView").hidden = true;
  updateSecurityBadge();
  $("#appView").hidden = false;
  $("#demoBanner").hidden = !api.demo;
  $("#meMail").textContent = user.email || "";
  $("#meName").textContent = api.demo ? "Démo" : "Admin";
  $("#meAvatar").textContent = (user.email || "A")[0].toUpperCase();
  fillSectorFilter();
  renderLegend();
  ui.loading = true;
  renderAll();
  api.listen(
    (list) => {
      if (!firstLoad) {
        const fresh = list.filter((o) => !knownIds.has(o.id) && !o.manuel);
        if (fresh.length) { toast(`Nouvelle commande : ${fresh[0].client.nom} (${fresh[0].business.name})`); ding(); }
      }
      if (firstLoad && !api.demo) purgeTrash(list);
      firstLoad = false;
      knownIds = new Set(list.map((o) => o.id));
      $("#accessBox").hidden = true;
      ui.loading = false;
      allOrders = list;
      orders = list.filter((o) => !o.supprime);
      trash = list.filter((o) => o.supprime).sort((a, b) => b.supprimeLe - a.supprimeLe);
      $("#livePill").classList.remove("off");
      renderAll();
      processRetours();
      autoSyncSuivis();
    },
    (err) => {
      console.error(err);
      $("#livePill").classList.add("off");
      ui.loading = false;
      if (err.code === "permission-denied" && sessOk && !api.demo) return kickMe(); // session révoquée à distance
      if (err.code === "permission-denied") {
        // On vide les anciennes données et on explique quoi faire, sans casser l'accueil
        allOrders = []; orders = []; trash = [];
        const mfaAccount = api.mfa && api.mfa.factors().length;
        $("#accessBox").hidden = false;
        $("#accessBox").innerHTML = mfaAccount
          ? `<span class="es-ic">${I("lock")}</span><div><b>Reconnecte-toi avec ton code</b><p>Ta session actuelle a été ouverte sans le code de ton appli d'authentification : par sécurité, la base de données la refuse.</p><button class="btn btn-primary btn-sm js-relogin">${I("log-out")} Se reconnecter</button></div>`
          : `<span class="es-ic">${I("lock")}</span><div><b>Accès refusé par la base de données</b><p>Soit ce compte n'est pas dans les règles Firestore (UID : <code style="user-select:all">${esc(user.uid)}</code>), soit les règles exigent la double authentification : active-la avec le cadenas, puis reconnecte-toi.</p><button class="btn btn-primary btn-sm js-relogin">${I("log-out")} Se reconnecter</button></div>`;
        $$("#accessBox .js-relogin").forEach((b) => b.addEventListener("click", () => api.logout()));
        renderAll();
      } else toast("Erreur de connexion à la base : " + (err.code || err.message));
    }
  );
  api.listenRetours?.(onRetours);
  api.listenChats?.(onChats);
  api.listenPromos?.(onPromos);
  api.listenCartes?.(onCartes);
  api.listenNfcChats?.(onNfcChats);
  api.listenVentes?.(onVentes);
  api.listenStock?.(onStock);
  api.listenAvisNfc?.(onAvisNfc);
}
// Corbeille : suppression définitive après 30 jours
function purgeTrash(list) {
  const limit = Date.now() - TRASH_DAYS * 86400000;
  list.filter((o) => o.supprime && o.supprimeLe && o.supprimeLe < limit).forEach((o) => { cleanupOrder(o); api.remove(o.id).catch(() => {}); });
}

// Efface tout ce qui est lié à une commande supprimée définitivement
function cleanupOrder(o) {
  if (o.suivi?.token) { api.delSuivi(o.suivi.token).catch(() => {}); api.delFichiers?.(o.suivi.token).catch(() => {}); }
  if (o.avis?.statut === "publie") api.delAvis?.(o.id).catch(() => {});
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
const VIEWS = ["overview", "list", "kanban", "agenda", "clients", "requests", "chat", "nfcchat", "ventes", "promos", "nfc", "stats", "trash", "settings", "journal"];
const TITLES = {
  overview: ["Vue d'ensemble", "Ce qu'il faut savoir en un coup d'œil"],
  list: ["Commandes", "Toutes les demandes reçues"],
  kanban: ["Suivi des commandes", "De la demande au site livré"],
  clients: ["Clients actifs", "Abonnements et paiements mensuels"],
  nfcchat: ["Support NFC", "Les demandes de tes clients à propos de leurs cartes NFC"],
  journal: ["Journal des connexions", "Qui s'est connecté au panel, depuis quel appareil, et les tentatives refusées"],
  ventes: ["Ventes NFC", "Les cartes achetées sur la boutique : paiement, configuration et envoi"],
  nfc: ["Cartes NFC", "Un scan = le client arrive directement sur la page d'avis Google"],
  promos: ["Codes promo", "Une réduction sur le 1er mois, pour les clients au paiement mensuel"],
  chat: ["Chat du site", "Les questions des visiteurs de ton site, en direct"],
  agenda: ["Agenda", "Actions, mises en ligne et paiements au même endroit"],
  requests: ["Demandes clients", "Retours, modifications et avis envoyés depuis l'espace client"],
  stats: ["Statistiques", "Comment tourne ton activité"],
  trash: ["Corbeille", `Les commandes supprimées sont effacées définitivement après ${TRASH_DAYS} jours`],
  settings: ["Réglages", "Ton compte, la sécurité et l'appli"],
};
function setView(v) {
  ui.view = v;
  document.body.dataset.view = v;
  $$("#sideNav button").forEach((b) => b.classList.toggle("on", b.dataset.view === v));
  VIEWS.forEach((k) => ($(`#view-${k}`).hidden = k !== v));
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
  if (["overview", "stats", "trash"].includes(ui.view) && ui.q) setView("list"); else renderAll();
});
$("#fSector").addEventListener("change", (e) => { ui.sector = e.target.value; renderAll(); });
$("#fSort").addEventListener("change", (e) => { ui.sort = e.target.value; renderAll(); });
$("#fUnseen").addEventListener("change", (e) => { ui.unseen = e.target.checked; renderAll(); });
$("#fTag").addEventListener("change", (e) => { ui.tag = e.target.value; renderAll(); });
$("#fFact").addEventListener("change", (e) => { ui.fact = e.target.value; renderAll(); });
$("#exportBtn").addEventListener("click", exportCSV);
$("#newBtn").addEventListener("click", openNewOrder);
addEventListener("keydown", (e) => {
  if (e.key === "/" && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); $("#search").focus(); }
  if (e.key === "Escape") closeDrawer();
});

function fillSectorFilter() {
  if (typeof CATEGORIES === "undefined") return;
  $("#fSector").innerHTML = `<option value="">Tous les secteurs</option>` +
    Object.entries(CATEGORIES).map(([k, c]) => `<option value="${k}">${esc(c.label)}</option>`).join("");
}
function renderLegend() {
  $("#legend").innerHTML = STATUSES.map((s) => `<li data-goto="list" data-tab="${s.id}" style="--c:${s.c}"><span class="dot"></span>${s.label}<b data-count="${s.id}">0</b></li>`).join("");
}

/* =========================================================
   FILTRES
   ========================================================= */
function matchQuery(o) {
  const words = norm(ui.q).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = norm([o.client.nom, o.client.entreprise, o.client.email, o.client.tel, o.client.ville, o.business.name, catLabel(o.business.cat), o.message, o.notes, o.action, o.source, ...o.tags, ...o.options.map((x) => x.name)].join(" "));
  const digits = hay.replace(/\s/g, "");
  return words.every((w) => hay.includes(w) || digits.includes(w));
}
function filtered({ ignoreTab = false } = {}) {
  const list = orders.filter((o) => {
    if (!ignoreTab && ui.tab !== "all" && o.statut !== ui.tab) return false;
    if (ui.sector && o.business.cat !== ui.sector) return false;
    if (ui.unseen && o.vu) return false;
    if (ui.tag && !o.tags.includes(ui.tag)) return false;
    if (ui.fact && o.facturation !== ui.fact) return false;
    return matchQuery(o);
  });
  const sorters = {
    recent: (a, b) => b.createdAt - a.createdAt, old: (a, b) => a.createdAt - b.createdAt,
    totalDesc: (a, b) => b.total - a.total, totalAsc: (a, b) => a.total - b.total,
  };
  return list.sort(sorters[ui.sort]);
}

/* =========================================================
   RENDU GÉNÉRAL
   ========================================================= */
function renderSkeleton() {
  const sk = (n, cls = "") => [...Array(n)].map(() => `<div class="sk ${cls}"></div>`).join("");
  const rowSk = (n) => [...Array(n)].map(() => `<div class="sk-row"><div class="sk sk-ic"></div><div class="sk-lines"><div class="sk sk-l1"></div><div class="sk sk-l2"></div></div></div>`).join("");
  if ($("#kpis")) $("#kpis").innerHTML = sk(4, "sk-kpi");
  if ($("#todayHero")) $("#todayHero").innerHTML = `<div class="sk" style="height:84px;flex:1"></div>`;
  ["#dayList", "#projects"].forEach((id) => $(id) && ($(id).innerHTML = rowSk(4)));
  if ($("#weekStrip")) $("#weekStrip").innerHTML = sk(7, "sk-card");
  if ($("#rows")) $("#rows").innerHTML = rowSk(6);
  if ($("#board")) $("#board").innerHTML = STATUSES.map(() => `<div class="col"><div class="col-body">${sk(3, "sk-card")}</div></div>`).join("");
  if ($("#clientKpis")) $("#clientKpis").innerHTML = sk(4, "sk-kpi");
  if ($("#clientRows")) $("#clientRows").innerHTML = rowSk(4);
  if ($("#statsKpis")) $("#statsKpis").innerHTML = sk(5, "sk-kpi");
  if ($("#reqKpis")) $("#reqKpis").innerHTML = sk(4, "sk-kpi");
  ["#feedList", "#avisList", "#ticketList"].forEach((id) => $(id) && ($(id).innerHTML = rowSk(3)));
}
function renderAll() {
  if (ui.loading) { renderSkeleton(); return; }
  const counts = Object.fromEntries(STATUSES.map((s) => [s.id, orders.filter((o) => o.statut === s.id).length]));
  $$("[data-count]").forEach((el) => (el.textContent = counts[el.dataset.count]));
  const unseen = orders.filter((o) => !o.vu).length;
  $("#badgeNew").textContent = unseen || "";
  const urgent = orders.filter((o) => { const a = actionInfo(o); return a && (a.state === "late" || a.state === "today"); }).length;
  $("#badgeTodo").textContent = urgent || "";
  const lateClients = clientRows().filter((r) => r.state === "retard").length;
  $("#badgeClients").textContent = lateClients || "";
  $("#badgeTrash").textContent = trash.length || "";
  const unread = unreadCount();
  $("#badgeReq").textContent = unread || "";
  document.title = (unseen ? `(${unseen}) ` : "") + "Admin · LGMA";
  renderInbox();
  promos.filter((p) => p.actif && promoFull(p) && !ui["pf" + p.code]).forEach((p) => { ui["pf" + p.code] = 1; api.setPromo(p.code, { actif: false }).catch(() => {}); });
  if (ui.view === "overview") renderOverview(counts);
  if (ui.view === "list") renderList(counts);
  if (ui.view === "kanban") renderKanban();
  if (ui.view === "agenda") renderAgenda();
  if (ui.view === "chat") renderSiteChat();
  if (ui.view === "promos") renderPromos();
  if (ui.view === "nfcchat") renderNfcChat();
  if (ui.view === "ventes") renderVentes();
  if (ui.view === "journal") renderJournal();
  if (ui.view === "nfc" && !(document.activeElement && document.activeElement.closest?.("#view-nfc") && document.activeElement.id !== "nfcSearch")) renderNfc();
  if (ui.view === "clients") renderClients();
  if (ui.view === "requests" && !(document.activeElement?.id || "").startsWith("rep-")) renderRequests();
  if (ui.view === "stats") renderStats();
  if (ui.view === "trash") renderTrash();
  if (ui.view === "settings") renderSettings();
  if (ui.openId) renderDrawer();
}

/* ---------- Vue d'ensemble ---------- */
function renderOverview(counts) {
  if (!$("#kpis")) return;
  const rows = clientRows().filter((r) => r.active);
  const mrr = rows.reduce((s, r) => s + mensuelEff(r.o), 0);
  const pipeline = orders.filter((o) => ["nouvelle", "contacte", "en_cours"].includes(o.statut));
  const pot = pipeline.reduce((s, o) => s + mensuelEff(o), 0);
  const late = orders.filter((o) => o.statut === "nouvelle" && Date.now() - o.createdAt > 86400000).length;
  const k = [
    { c: ST.nouvelle.c, ic: "inbox", l: "À traiter", v: counts.nouvelle, p: late ? `${late} en attente +24 h` : "Nouvelles demandes", warn: !!late, goto: "list", tab: "nouvelle" },
    { c: ST.en_cours.c, ic: "hammer", l: "En cours", v: counts.contacte + counts.en_cours, p: `${counts.en_cours} en création`, goto: "kanban" },
    { c: "#22d3ee", ic: "wallet", l: "Revenu mensuel", v: `${euro(mrr)}<span>€</span>`, p: `${rows.length} client${rows.length > 1 ? "s" : ""} actif${rows.length > 1 ? "s" : ""}`, goto: "clients" },
    { c: "#f472b6", ic: "hourglass", l: "Potentiel", v: `${euro(pot)}<span>€</span>`, p: "si tout est signé", goto: "kanban" },
  ];
  $("#kpis").innerHTML = k.map((x) => `<div class="kpi" style="--c:${x.c}" ${x.goto ? `data-goto="${x.goto}" ${x.tab ? `data-tab="${x.tab}"` : ""}` : ""}><small><span>${x.l}</span><i class="kpi-ic">${I(x.ic)}</i></small><strong>${x.v}</strong><p class="${x.warn ? "warn" : ""}">${x.p}</p></div>`).join("");

  renderToday();

  const projects = orders.filter((o) => ["contacte", "en_cours"].includes(o.statut))
    .sort((a, b) => (livInfo(a)?.days ?? 999) - (livInfo(b)?.days ?? 999) || progress(b).pct - progress(a).pct);
  $("#projects").innerHTML = projects.length ? projects.slice(0, 7).map((o) => {
    const nextStep = STEPS.find((s) => !o.etapes[s.id]);
    return `<div class="proj" data-open="${o.id}">
      ${bizTile(o)}
      <div class="prio-main"><b>${esc(o.client.nom)} ${livChip(o)}</b><small>${nextStep ? `Prochaine étape : ${esc(nextStep.label)}` : "Toutes les étapes sont faites"}</small>${progHTML(o)}</div>
    </div>`;
  }).join("") : empty("hammer", "Aucun projet en cours pour le moment.");
  renderLatePanel();
}
function hbars(entries, fmt = (n) => n) {
  const m = Math.max(1, ...entries.map((e) => e[2]));
  return entries.length ? entries.map(([icon, label, n, sub]) => `<div class="hbar"><span class="hb-ic">${icon}</span><div class="lbl"><div>${esc(label)}${sub ? ` <small class="muted">${esc(sub)}</small>` : ""}</div><div class="track"><i style="width:${(n / m) * 100}%"></i></div></div><b>${fmt(n)}</b></div>`).join("") : empty("chart-column", "Pas encore de données.");
}

/* ---------- Liste ---------- */
function statusSelect(o) {
  return `<select class="status-select" data-status="${o.id}" style="--c:${ST[o.statut].c}" aria-label="Statut">
    ${STATUSES.map((s) => `<option value="${s.id}" ${s.id === o.statut ? "selected" : ""}>${s.label}</option>`).join("")}
  </select>`;
}
function optionChips(o, max = 2) {
  const extra = o.options.filter((x) => !["hebergement", "domaine"].includes(x.id));
  const shown = (extra.length ? extra : o.options).slice(0, max);
  const rest = o.options.length - shown.length;
  return `<div class="chips">${shown.map((x) => `<span class="chip" title="${esc(x.name)}">${esc(x.name)}</span>`).join("")}${rest > 0 ? `<span class="chip more">+${rest}</span>` : ""}${!o.options.length ? '<span class="chip more">Base seule</span>' : ""}</div>`;
}
function refreshTagFilter() {
  const sel = $("#fTag"); if (!sel) return;
  const all = [...new Set([...TAG_PRESETS, ...orders.flatMap((o) => o.tags)])].filter((t) => orders.some((o) => o.tags.includes(t)));
  const cur = ui.tag || "";
  sel.innerHTML = `<option value="">Toutes les étiquettes</option>` + all.map((t) => `<option value="${esc(t)}" ${t === cur ? "selected" : ""}>${esc(t)} (${orders.filter((o) => o.tags.includes(t)).length})</option>`).join("");
}
function renderList(counts) {
  refreshTagFilter();
  const all = orders.length;
  $("#tabs").innerHTML = [{ id: "all", label: "Toutes", c: "#fff" }, ...STATUSES].map((s) =>
    `<button class="tab ${ui.tab === s.id ? "on" : ""}" data-tab-btn="${s.id}">${s.id !== "all" ? `<span class="dot" style="--c:${s.c}"></span>` : ""}${s.label}<em>${s.id === "all" ? all : counts[s.id]}</em></button>`).join("");
  const list = filtered();
  $("#listCount").textContent = `${list.length} commande${list.length > 1 ? "s" : ""}`;
  $("#rows").innerHTML = list.length ? list.map((o) => `
    <div class="tr row ${o.vu ? "" : "unseen"}" data-open="${o.id}">
      <div class="cell-client">${avatar(o)}<div style="min-width:0"><span class="cname">${o.manuel ? `<span class="manual-tag" title="Ajoutée à la main">${I("pen-line")}</span>` : ""}${esc(o.client.nom)}</span><span class="csub">${esc(o.client.entreprise || o.client.ville || o.client.email || o.client.tel)}</span>${tagsInline(o)}${actionChip(o)}${livChip(o)}</div></div>
      <div class="cell-biz-wrap"><div class="cell-biz"><span class="biz-ic">${BI(o.business)}</span><span>${esc(o.business.name)}</span></div>${showProgress(o) ? progHTML(o, "sm") : ""}</div>
      <div>${optionChips(o)}</div>
      <div class="total">${priceHTML(o)}${factBadge(o)}${promoBadge(o)}${payChip(o)}</div>
      <div class="date"><b>${ago(o.createdAt)}</b>${fmtDate(o.createdAt)}</div>
      <div>${statusSelect(o)}</div>
    </div>`).join("") : empty("search", "Aucune commande ne correspond.");
}
$("#tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab-btn]"); if (b) { ui.tab = b.dataset.tabBtn; renderAll(); } });

/* ---------- Tableau (kanban) ---------- */
function renderKanban() {
  const list = filtered({ ignoreTab: true });
  $("#board").innerHTML = STATUSES.map((s) => {
    const items = list.filter((o) => o.statut === s.id);
    const sum = items.reduce((a, o) => a + o.total, 0);
    return `<div class="col" data-col="${s.id}" style="--c:${s.c}">
      <div class="col-head"><span class="col-ic">${I(s.icon)}</span>${s.label}<em>${items.length}</em></div>
      <div class="col-sum">${euro(sum)} €/mois</div>
      <div class="col-body">${items.map((o) => `
        <div class="card ${o.vu ? "" : "unseen"}" draggable="true" data-card="${o.id}" data-open="${o.id}">
          <div class="card-top">${avatar(o)}<b>${esc(o.client.nom)}</b>${o.vu ? "" : '<span class="new-dot"></span>'}</div>
          <div class="card-biz"><span class="biz-ic">${BI(o.business)}</span>${esc(o.business.name)}</div>
          ${tagsInline(o)}${showProgress(o) ? progHTML(o, "sm") : ""}${actionChip(o)}${livChip(o)}
          <div class="card-foot"><span class="total">${priceHTML(o)} ${factBadge(o)}</span><span>${ago(o.createdAt)}</span></div>
        </div>`).join("") || `<div class="col-empty">Glisse une carte ici</div>`}
      </div></div>`;
  }).join("");
}
let dragId = null;
$("#board").addEventListener("dragstart", (e) => { const c = e.target.closest("[data-card]"); if (!c) return; dragId = c.dataset.card; c.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; });
$("#board").addEventListener("dragend", (e) => { e.target.closest?.("[data-card]")?.classList.remove("dragging"); $$(".col.over").forEach((c) => c.classList.remove("over")); });
$("#board").addEventListener("dragover", (e) => { const col = e.target.closest("[data-col]"); if (!col) return; e.preventDefault(); $$(".col.over").forEach((c) => c !== col && c.classList.remove("over")); col.classList.add("over"); });
$("#board").addEventListener("drop", (e) => {
  const col = e.target.closest("[data-col]"); if (!col || !dragId) return;
  e.preventDefault(); col.classList.remove("over");
  setStatus(dragId, col.dataset.col); dragId = null;
});

/* =========================================================
   CLIENTS ACTIFS (abonnements & paiements)
   ========================================================= */
function aboOf(o) {
  const a = o.abo || {};
  let debut = a.debut;
  if (!debut) {
    const h = [...o.historique].reverse().find((x) => x.statut === "terminee" && !x.note);
    debut = toDateInput(h ? new Date(h.at) : o.etapes.enligne ? new Date(o.etapes.enligne) : o.createdAt);
  }
  return { debut, fin: a.fin || "", paiements: a.paiements || {}, annuel: isAnnual(o) };
}
// Abonnement annuel : un seul paiement par an, le « mois anniversaire »
function annivKey(abo, key) {
  const sm = +abo.debut.slice(5, 7); const [y, m] = key.split("-").map(Number);
  return `${m >= sm ? y : y - 1}-${String(sm).padStart(2, "0")}`;
}
const isDueMonth = (abo, k) => !abo.annuel || annivKey(abo, k) === k;
function dueDate(abo, key) {
  const [y, m] = key.split("-").map(Number);
  const day = +abo.debut.slice(8, 10) || 1;
  const last = new Date(y, m, 0).getDate();
  return new Date(y, m - 1, Math.min(day, last), 23, 59);
}
function monthState(abo, key) {
  const startKey = abo.debut.slice(0, 7);
  if (key < startKey) return "na";
  if (abo.fin && key > abo.fin.slice(0, 7)) return "na";
  if (abo.annuel && !isDueMonth(abo, key)) { const a = annivKey(abo, key); return a >= startKey && abo.paiements[a] ? "paye" : "inclus"; }
  if (abo.paiements[key]) return "paye";
  return new Date() > dueDate(abo, key) ? "retard" : "avenir";
}
function clientRows() {
  const today = toDateInput(new Date());
  const cur = monthKey(new Date());
  return orders.filter((o) => o.statut === "terminee").map((o) => {
    const abo = aboOf(o);
    const active = !abo.fin || abo.fin >= today;
    const state = active ? monthState(abo, cur) : "stop";
    // mois en retard (non payés et échus)
    let lateMonths = 0;
    if (active) { let k = abo.debut.slice(0, 7); while (k <= cur) { if (monthState(abo, k) === "retard") lateMonths++; k = addMonths(k, 1); } }
    let next = null;
    if (active) { let k = cur; for (let i = 0; i < 24; i++) { const s = monthState(abo, k); if (s === "avenir" || s === "retard") { next = dueDate(abo, k); break; } k = addMonths(k, 1); } }
    return { o, abo, active, state: lateMonths ? "retard" : state, lateMonths, next };
  });
}
function payPill(state, lateMonths = 0) {
  const map = { inclus: ["Annuel", "calendar-days"], paye: ["Payé", "circle-check"], avenir: ["À venir", "clock"], retard: [lateMonths > 1 ? `${lateMonths} mois en retard` : "En retard", "circle-alert"], stop: ["Arrêté", "ban"], na: ["—", "clock"] };
  const [label, icon] = map[state] || map.na;
  return `<span class="pay ${state}">${I(icon)} ${label}</span>`;
}
function renderClients() {
  const rows = clientRows();
  const actives = rows.filter((r) => r.active);
  const cur = monthKey(new Date());
  const mrr = actives.reduce((s, r) => s + mensuelEff(r.o), 0);
  const encaisse = actives.filter((r) => r.abo.paiements[cur]).reduce((s, r) => s + payAmount(r.o), 0);
  const enRetard = actives.filter((r) => r.state === "retard");
  const aVenir = actives.filter((r) => monthState(r.abo, cur) === "avenir").reduce((s, r) => s + payAmount(r.o), 0);
  $("#clientKpis").innerHTML = [
    { c: "#34d399", ic: "users", l: "Clients actifs", v: actives.length, p: `${rows.length - actives.length} abonnement(s) arrêté(s)` },
    { c: "#22d3ee", ic: "wallet", l: "Revenu mensuel", v: `${euro(mrr)}<span>€/mois</span>`, p: `≈ ${euro(mrr * 12)} € par an` },
    { c: "#c6ff3d", ic: "hand-coins", l: `Encaissé en ${monthLabel(cur, true)}`, v: `${euro(encaisse)}<span>€</span>`, p: `${euro(aVenir)} € encore à venir ce mois` },
    { c: "#f87171", ic: "circle-alert", l: "En retard", v: enRetard.length, p: enRetard.length ? `${euro(enRetard.reduce((s, r) => s + payAmount(r.o) * r.lateMonths, 0))} € à récupérer` : "Aucun retard", warn: enRetard.length > 0 },
  ].map((x) => `<div class="kpi" style="--c:${x.c}"><small><span>${x.l}</span><i class="kpi-ic">${I(x.ic)}</i></small><strong>${x.v}</strong><p class="${x.warn ? "warn" : ""}">${x.p}</p></div>`).join("");

  // Graphique 12 mois : attendu vs encaissé
  const months = lastMonths(12);
  const data = months.map((k) => {
    let due = 0, paid = 0;
    rows.forEach((r) => { const s = monthState(r.abo, k); if (s !== "na" && s !== "inclus" && isDueMonth(r.abo, k)) { due += payAmount(r.o); if (s === "paye") paid += payAmount(r.o); } });
    return { k, due, paid };
  });
  const max = Math.max(1, ...data.map((d) => d.due));
  $("#mrrChart").innerHTML = data.map((d) => `<div class="bar2" title="${monthLabel(d.k, true)} : ${euro(d.paid)} € encaissés sur ${euro(d.due)} €">
      <div class="b2"><i class="due" style="height:${(d.due / max) * 100}%"></i><i class="paid" style="height:${(d.paid / max) * 100}%"></i></div>
      <span>${monthLabel(d.k)}</span></div>`).join("");
  $("#mrrLegend").innerHTML = `<span><i class="sw due"></i>Attendu</span><span><i class="sw paid"></i>Encaissé</span>`;

  // Liste
  const f = ui.clientsFilter;
  const list = rows.filter((r) => matchQuery(r.o) && (f === "tous" || (f === "actifs" && r.active) || (f === "retard" && r.state === "retard") || (f === "stop" && !r.active)))
    .sort((a, b) => (a.state === "retard" ? -1 : 0) - (b.state === "retard" ? -1 : 0) || (a.next ? a.next : Infinity) - (b.next ? b.next : Infinity));
  $("#clientTabs").innerHTML = [["actifs", "Actifs", actives.length], ["retard", "En retard", enRetard.length], ["stop", "Arrêtés", rows.length - actives.length], ["tous", "Tous", rows.length]]
    .map(([id, l, n]) => `<button class="tab ${f === id ? "on" : ""}" data-cfilter="${id}">${l}<em>${n}</em></button>`).join("");
  $("#clientRows").innerHTML = list.length ? list.map((r) => `
    <div class="tr crow row" data-open="${r.o.id}">
      <div class="cell-client">${avatar(r.o)}<div style="min-width:0"><span class="cname">${esc(r.o.client.nom)}</span><span class="csub">${esc(r.o.client.entreprise || r.o.client.tel || r.o.client.email)}</span></div></div>
      <div class="cell-biz"><span class="biz-ic">${BI(r.o.business)}</span><span>${esc(r.o.business.name)}</span></div>
      <div class="total">${priceHTML(r.o)}${factBadge(r.o)}</div>
      <div class="date"><b>${fmtDay(new Date(r.abo.debut))}</b>${r.abo.fin ? `Arrêté le ${fmtDay(new Date(r.abo.fin))}` : "Client depuis"}</div>
      <div class="date">${r.next ? `<b>${r.next.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}</b>Prochain paiement` : "—"}</div>
      <div class="pay-cell">${payPill(r.state, r.lateMonths)}${r.active && !r.abo.paiements[cur] && monthState(r.abo, cur) !== "na" ? `<button class="btn btn-ghost btn-sm" data-paynow="${r.o.id}" title="Marquer le mois en cours comme payé">${I("check")} Payé</button>` : ""}</div>
    </div>`).join("") : empty("users", f === "retard" ? "Aucun client en retard." : "Aucun client ici pour l'instant.", "Un client apparaît ici quand sa commande passe en « Terminée ».");
  renderInvoicesPanel();
}
$("#clientTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-cfilter]"); if (b) { ui.clientsFilter = b.dataset.cfilter; renderAll(); } });

async function togglePayment(o, key, force) {
  const abo = aboOf(o);
  if (abo.annuel && !isDueMonth(abo, key)) key = annivKey(abo, key);
  const paiements = { ...abo.paiements };
  const paid = force !== undefined ? force : !paiements[key];
  paiements[key] = paid ? Date.now() : null;
  const data = { abo: { debut: abo.debut, fin: abo.fin, paiements } };
  let fac = null;
  if (paid && !o.factures.some((f) => f.mois === key)) {
    fac = makeInvoice(o, key);
    data.factures = [...o.factures, fac];
  }
  data.historique = addHist(o, `${paid ? "€ Paiement reçu" : "↺ Paiement annulé"} : ${monthLabel(key, true)}${abo.annuel ? " (paiement annuel)" : ""} (${euro(payAmount(o))} €)${fac ? ` · facture ${fac.num}` : ""}`);
  try {
    await api.update(o.id, data);
    if (paid) toast(fac ? `Paiement enregistré · facture ${fac.num} créée` : `Paiement de ${monthLabel(key, true)} enregistré`);
    else toast(o.factures.some((f) => f.mois === key) ? `Paiement retiré (la facture déjà émise reste dans l'historique)` : `Paiement de ${monthLabel(key, true)} retiré`);
  } catch { toast("Impossible d'enregistrer le paiement"); }
}

/* =========================================================
   STATISTIQUES
   ========================================================= */
function reached(o, stage) {
  const order = ["nouvelle", "contacte", "en_cours", "terminee"];
  const idx = order.indexOf(stage);
  if (order.indexOf(o.statut) >= idx) return true;
  if (stage === "contacte" && o.etapes.appel) return true;
  return o.historique.some((h) => !h.note && order.indexOf(h.statut) >= idx);
}
function firstResponseMs(o) {
  const ts = [o.etapes.appel, ...o.historique.filter((h) => !h.note && h.statut !== "nouvelle").map((h) => h.at)].filter(Boolean);
  return ts.length ? Math.min(...ts) - o.createdAt : null;
}
function deliveryMs(o) {
  if (o.statut !== "terminee") return null;
  const h = o.historique.find((x) => x.statut === "terminee" && !x.note);
  const t = o.etapes.enligne || h?.at;
  return t ? t - o.createdAt : null;
}
const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
/* =========================================================
   CHIFFRE D'AFFAIRES : sites (factures payées) + cartes NFC (ventes payées), 12 derniers mois
   ========================================================= */
const kEur = (n) => (n >= 10000 ? `${(n / 1000).toFixed(0)}k` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(".", ",")}k` : `${Math.round(n)}`);
function revenueByMonth() {
  const m = {};
  const add = (k, src, v) => { (m[k] ||= { sites: 0, nfc: 0, nSites: 0, nNfc: 0 }); m[k][src] += +v || 0; m[k][src === "sites" ? "nSites" : "nNfc"]++; };
  allInvoices().forEach((f) => add(monthKey(new Date(f.payeeLe || f.emiseLe)), "sites", f.montant));
  (typeof ventes !== "undefined" ? ventes : []).filter((v) => ["payee", "expediee"].includes(v.statut)).forEach((v) => add(monthKey(new Date(v.payeeLe || v.retourLe || v.createdAt)), "nfc", v.prix));
  return m;
}
function renderRevenue() {
  if (!$("#caChart")) return;
  const m = revenueByMonth(), months = lastMonths(12), cur = monthKey(new Date()), prev = addMonths(cur, -1);
  const get = (k) => m[k] || { sites: 0, nfc: 0, nSites: 0, nNfc: 0 };
  const tot = (k) => get(k).sites + get(k).nfc;
  const c = get(cur), tCur = tot(cur), tPrev = tot(prev);
  const evo = tPrev ? Math.round(((tCur - tPrev) / tPrev) * 100) : null;
  const rows = clientRows().filter((r) => r.active);
  const mrr = r2(rows.reduce((s, r) => s + mensuelEff(r.o), 0));
  const y12 = months.reduce((s, k) => s + tot(k), 0), s12 = months.reduce((s, k) => s + get(k).sites, 0), n12 = months.reduce((s, k) => s + get(k).nfc, 0);
  $("#caKpis").innerHTML = [
    { c: "#c6ff3d", ic: "wallet", l: "Encaissé ce mois-ci", v: `${euro(tCur)}<span>€</span>`, p: evo == null ? `${monthLabel(cur, true)}` : `<b class="${evo >= 0 ? "up" : "down"}">${evo >= 0 ? "▲ +" : "▼ "}${evo} %</b> vs ${monthLabel(prev, true)} (${euro(tPrev)} €)` },
    { c: "#a78bfa", ic: "globe", l: "Sites ce mois-ci", v: `${euro(c.sites)}<span>€</span>`, p: `${c.nSites} paiement${c.nSites > 1 ? "s" : ""} d'abonnement` },
    { c: "#22d3ee", ic: "nfc", l: "Cartes NFC ce mois-ci", v: `${euro(c.nfc)}<span>€</span>`, p: `${c.nNfc} commande${c.nNfc > 1 ? "s" : ""} payée${c.nNfc > 1 ? "s" : ""}` },
    { c: "#34d399", ic: "repeat", l: "Revenu récurrent / mois", v: `${euro(mrr)}<span>€</span>`, p: `${rows.length} abonnement${rows.length > 1 ? "s" : ""} actif${rows.length > 1 ? "s" : ""} · ≈ ${euro(Math.round(mrr * 12))} € / an` },
  ].map((x) => `<div class="kpi" style="--c:${x.c}"><small><span>${x.l}</span><i class="kpi-ic">${I(x.ic)}</i></small><strong>${x.v}</strong><p>${x.p}</p></div>`).join("");
  $("#caTotal").innerHTML = `12 derniers mois : <b>${euro(y12)} €</b>`;
  const mx = Math.max(1, ...months.map(tot));
  $("#caChart").innerHTML = months.map((k) => {
    const g = get(k), t = g.sites + g.nfc;
    return `<div class="ca-col ${k === cur ? "cur" : ""}" title="${monthLabel(k, true)} : ${euro(t)} € (sites ${euro(g.sites)} € · NFC ${euro(g.nfc)} €)">
      <em>${t ? kEur(t) : ""}</em>
      <div class="ca-bar"><div class="ca-stack" style="height:${(t / mx) * 100}%">${g.nfc ? `<i class="nfc" style="flex:${g.nfc}"></i>` : ""}${g.sites ? `<i class="sites" style="flex:${g.sites}"></i>` : ""}</div></div>
      <span>${monthLabel(k)}</span></div>`;
  }).join("");
  $("#caLegend").innerHTML = `<span><i class="sw ca-s"></i>Sites · ${euro(s12)} €</span><span><i class="sw ca-n"></i>Cartes NFC · ${euro(n12)} €</span>`;
}
function renderStats() {
  renderRevenue();
  const days = ui.statsPeriod === "all" ? Infinity : +ui.statsPeriod;
  const from = Date.now() - days * 86400000;
  const list = orders.filter((o) => o.createdAt.getTime() >= from);
  $$("#statsPeriod button").forEach((b) => b.classList.toggle("on", b.dataset.period === ui.statsPeriod));
  const n = list.length;
  const done = list.filter((o) => o.statut === "terminee");
  const cancelled = list.filter((o) => o.statut === "annulee");
  const resp = avg(list.map(firstResponseMs).filter((x) => x != null && x >= 0));
  const deliv = avg(list.map(deliveryMs).filter((x) => x != null && x >= 0));
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  $("#statsKpis").innerHTML = [
    { c: "#c6ff3d", ic: "inbox", l: "Demandes reçues", v: n, p: `${list.filter((o) => !o.manuel).length} via le site · ${list.filter((o) => o.manuel).length} ajoutées à la main` },
    { c: "#34d399", ic: "target", l: "Taux de conversion", v: `${pct(done.length, n)}<span>%</span>`, p: `${done.length} devenue(s) client(s)` },
    { c: "#22d3ee", ic: "clock", l: "Temps de 1re réponse", v: fmtDuration(resp), p: "Entre la demande et le 1er contact" },
    { c: "#a78bfa", ic: "timer", l: "Délai de livraison", v: fmtDuration(deliv), p: "Entre la demande et le site en ligne" },
    { c: "#f87171", ic: "circle-x", l: "Taux d'annulation", v: `${pct(cancelled.length, n)}<span>%</span>`, p: `${cancelled.length} annulée(s)` },
  ].map((x) => `<div class="kpi" style="--c:${x.c}"><small><span>${x.l}</span><i class="kpi-ic">${I(x.ic)}</i></small><strong>${x.v}</strong><p>${x.p}</p></div>`).join("");

  // Entonnoir
  const steps = [["Demandes reçues", n, "#c6ff3d"], ["Contactées", list.filter((o) => reached(o, "contacte")).length, "#22d3ee"], ["En création", list.filter((o) => reached(o, "en_cours")).length, "#a78bfa"], ["Sites livrés", done.length, "#34d399"]];
  $("#funnel").innerHTML = steps.map(([l, v, c], i) => `<div class="fun-row" style="--c:${c}">
      <div class="fun-l"><b>${l}</b><small>${i ? `${pct(v, steps[i - 1][1])} % de l'étape précédente` : "100 %"}</small></div>
      <div class="fun-bar"><i style="width:${n ? Math.max(4, (v / n) * 100) : 0}%"><span>${v}</span></i></div>
    </div>`).join("");

  // Commandes par mois (12 mois)
  const months = lastMonths(12);
  const per = months.map((k) => { const l = orders.filter((o) => monthKey(o.createdAt) === k); return { k, n: l.length, w: l.filter((o) => o.statut === "terminee").length }; });
  const mx = Math.max(1, ...per.map((p) => p.n));
  $("#monthChart").innerHTML = per.map((p) => `<div class="bar2" title="${monthLabel(p.k, true)} : ${p.n} demande(s), ${p.w} livrée(s)"><div class="b2"><i class="due" style="height:${(p.n / mx) * 100}%"></i><i class="paid" style="height:${(p.w / mx) * 100}%"></i></div><span>${monthLabel(p.k)}</span></div>`).join("");

  // Provenance
  const src = {};
  list.forEach((o) => { const k = o.manuel ? o.source || "Autre" : "Site internet"; (src[k] ||= { n: 0, w: 0 }); src[k].n++; if (o.statut === "terminee") src[k].w++; });
  $("#statsSources").innerHTML = hbars(Object.entries(src).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => [I(k === "Site internet" ? "globe" : k === "Téléphone" ? "phone" : k === "Réseaux sociaux" ? "share" : "user-plus"), k, v.n, `${pct(v.w, v.n)} % convertis`]));

  // Secteurs
  const sec = {};
  list.forEach((o) => { const k = o.business.cat; (sec[k] ||= { n: 0, w: 0, rev: 0 }); sec[k].n++; if (o.statut === "terminee") { sec[k].w++; sec[k].rev += mensuelEff(o); } });
  const secRows = Object.entries(sec).sort((a, b) => b[1].rev - a[1].rev || b[1].n - a[1].n);
  $("#statsSectors").innerHTML = secRows.length ? `<div class="mini-table">
      <div class="mt-row mt-head"><span>Secteur</span><span>Demandes</span><span>Clients</span><span>Conversion</span><span>Revenu</span></div>
      ${secRows.map(([k, v]) => `<div class="mt-row"><span class="mt-name"><i class="hb-ic">${CI(k)}</i>${esc(catLabel(k))}</span><span>${v.n}</span><span>${v.w}</span><span>${pct(v.w, v.n)} %</span><span><b>${euro(v.rev)} €</b>/mois</span></div>`).join("")}
    </div>` : empty("chart-column", "Pas encore de données.");

  // Options : popularité et revenu
  const opt = {};
  list.forEach((o) => o.options.forEach((x) => { (opt[x.name] ||= { n: 0, rev: 0 }); opt[x.name].n++; if (o.statut === "terminee") opt[x.name].rev += +x.price || 0; }));
  $("#statsOptions").innerHTML = hbars(Object.entries(opt).sort((a, b) => b[1].n - a[1].n).slice(0, 8).map(([k, v]) => [I("puzzle"), k, v.n, v.rev ? `${euro(v.rev)} €/mois rapportés` : ""]));
}
$("#statsPeriod").addEventListener("click", (e) => { const b = e.target.closest("[data-period]"); if (b) { ui.statsPeriod = b.dataset.period; renderAll(); } });

/* =========================================================
   RÉGLAGES (mobile)
   ========================================================= */
function renderSettings() {
  $("#setName").textContent = $("#meName").textContent;
  $("#setMail").textContent = $("#meMail").textContent;
  $("#setAvatar").textContent = $("#meAvatar").textContent;
  const on = mfaOn();
  const row = $("#setSec");
  row.classList.toggle("on", on);
  $("#setSecState").textContent = !api || api.demo || !api.mfa ? "Indisponible en mode démo" : on ? "Activée : ton panel est protégé" : "Désactivée : touche pour l'activer";
  $("#setTrashState").textContent = trash.length ? `${trash.length} commande${trash.length > 1 ? "s" : ""}` : "Vide";
}
$("#setExport").addEventListener("click", () => { const v = ui.view; ui.view = "list"; exportCSV(); ui.view = v; });

/* =========================================================
   CORBEILLE
   ========================================================= */
function renderTrash() {
  $("#emptyTrashBtn").disabled = !trash.length;
  $("#trashRows").innerHTML = trash.length ? trash.map((o) => {
    const left = Math.max(0, TRASH_DAYS - Math.floor((Date.now() - o.supprimeLe) / 86400000));
    return `<div class="trash-row">
      ${avatar(o)}
      <div class="prio-main"><b>${esc(o.client.nom)}</b><small>${esc(o.business.name)} · ${priceTxt(o)} · ${ST[o.statut].label}</small></div>
      <span class="age ${left <= 5 ? "late" : ""}">Supprimée ${ago(new Date(o.supprimeLe))} · ${left} j restants</span>
      <button class="btn btn-ghost btn-sm" data-restore="${o.id}">${I("rotate-ccw")} Restaurer</button>
      <button class="btn btn-danger btn-sm" data-purge="${o.id}">${I("trash-2")} Supprimer</button>
    </div>`;
  }).join("") : empty("trash-2", "La corbeille est vide.");
}
async function moveToTrash(o) {
  try {
    await api.update(o.id, { supprime: true, supprimeLe: Date.now(), historique: addHist(o, "Mise à la corbeille") });
    closeDrawer();
    toast("Commande mise à la corbeille (restaurable 30 jours)");
  } catch { toast("Impossible de supprimer"); }
}

/* ---------- Actions globales ---------- */
document.addEventListener("change", (e) => {
  const s = e.target.closest("[data-status]");
  if (s) setStatus(s.dataset.status, s.value);
});
document.addEventListener("click", async (e) => {
  const done = e.target.closest("[data-done]");
  if (done) {
    const o = orders.find((x) => x.id === done.dataset.done);
    if (o) { try { await api.update(o.id, { action: "", actionDate: "", historique: addHist(o, `✓ Fait : ${o.action || "action"}`) }); toast("Action terminée"); } catch { toast("Impossible de mettre à jour"); } }
    return;
  }
  const inv = e.target.closest("[data-invoice]");
  if (inv) { const f = allInvoices().find((x) => x.num === inv.dataset.invoice); if (f) printInvoice(f); return; }
  const pay = e.target.closest("[data-paynow]");
  if (pay) { const o = orders.find((x) => x.id === pay.dataset.paynow); if (o) togglePayment(o, monthKey(new Date()), true); return; }
  const rest = e.target.closest("[data-restore]");
  if (rest) {
    const o = trash.find((x) => x.id === rest.dataset.restore);
    if (o) { try { await api.update(o.id, { supprime: false, supprimeLe: 0, historique: addHist(o, "Restaurée depuis la corbeille") }); toast(`${o.client.nom} restauré(e)`); } catch { toast("Restauration impossible"); } }
    return;
  }
  const purge = e.target.closest("[data-purge]");
  if (purge) {
    if (!purge.dataset.confirm) { purge.dataset.confirm = "1"; purge.textContent = "Confirmer ?"; setTimeout(() => { if (purge.isConnected) { delete purge.dataset.confirm; purge.innerHTML = `${I("trash-2")} Supprimer`; } }, 3500); return; }
    const po = trash.find((x) => x.id === purge.dataset.purge);
    if (po) cleanupOrder(po);
    try { await api.remove(purge.dataset.purge); toast("Supprimée définitivement"); } catch { toast("Suppression impossible"); }
    return;
  }
  if (e.target.closest("#emptyTrashBtn")) {
    const b = $("#emptyTrashBtn");
    if (!b.dataset.confirm) { b.dataset.confirm = "1"; b.textContent = `Confirmer : supprimer ${trash.length} commande(s) ?`; setTimeout(() => { if (b.isConnected) { delete b.dataset.confirm; b.innerHTML = `${I("trash-2")} Vider la corbeille`; } }, 4000); return; }
    delete b.dataset.confirm; b.innerHTML = `${I("trash-2")} Vider la corbeille`;
    const n = trash.length;
    trash.forEach(cleanupOrder);
    await Promise.allSettled(trash.map((o) => api.remove(o.id)));
    toast(`${n} commande(s) supprimée(s) définitivement`);
    return;
  }
  if (e.target.closest("select, a, button:not([data-open]), input, label")) return;
  const o = e.target.closest("[data-open]");
  if (o) openDrawer(o.dataset.open, o.dataset.dtab);
});

async function setStatus(id, statut) {
  const o = orders.find((x) => x.id === id);
  if (!o || o.statut === statut) return;
  if (statut === "terminee" && !payGuard(o)) { renderAll(); return; }
  const historique = [...o.historique, { statut, at: Date.now() }];
  const data = { statut, historique, vu: true };
  if (statut === "terminee" && !o.abo) data.abo = { debut: toDateInput(new Date()), fin: "", paiements: {} };
  try {
    await api.update(id, data);
    syncSuivi(o, data);
    if (statut === "terminee") { confetti(); setTimeout(() => firstPeriodPaid(id), 900); }
    toast(`${o.client.nom} → ${ST[statut].label}${statut === "terminee" ? " · ajouté(e) aux clients actifs" : ""}`);
  } catch (err) { console.error(err); toast("Impossible de changer le statut"); }
}

/* =========================================================
   OUTILS : étapes, prochaine action, options
   ========================================================= */
const STEPS = [
  { id: "appel", label: "Premier appel fait" },
  { id: "contenus", label: "Contenus reçus (logo, textes, photos)" },
  { id: "maquette", label: "Maquette envoyée au client" },
  { id: "validee", label: "Maquette validée par le client" },
  { id: "enligne", label: "Site mis en ligne" },
];
const STEP_AUTO = { appel: ["nouvelle", "contacte"], contenus: ["nouvelle,contacte", "en_cours"], maquette: ["nouvelle,contacte", "en_cours"], validee: ["nouvelle,contacte", "en_cours"] };
const SOURCES = ["Chat du site", "Téléphone", "Bouche-à-oreille", "En boutique / en personne", "Réseaux sociaux", "Salon / événement", "Autre"];

function progress(o) {
  const n = STEPS.filter((s) => o.etapes[s.id]).length;
  return { n, total: STEPS.length, pct: Math.round((n / STEPS.length) * 100) };
}
function progHTML(o, cls = "") {
  const p = progress(o);
  return `<div class="prog-wrap ${cls}" title="Avancement : ${p.n}/${p.total} étapes"><div class="prog"><i style="width:${p.pct}%"></i></div><span>${p.n}/${p.total}</span></div>`;
}
function showProgress(o) { return ["contacte", "en_cours", "terminee"].includes(o.statut) || progress(o).n > 0; }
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
  return `<span class="act ${a.state}" title="${esc(a.label)}">${I(a.state === "late" ? "alarm-clock" : "calendar")} ${esc(a.label)} · ${fmtWhen(a.d)}</span>`;
}
function availableFor(o) {
  const b = typeof BUSINESSES !== "undefined" ? BUSINESSES.find((x) => x.name === o.business.name) : null;
  const list = [...((b && SPECIFIC[b.spec]) || []), ...((CATEGORIES[o.business.cat] || CATEGORIES.autre).options), ...COMMON_OPTIONS];
  o.options.forEach((x) => list.push(x));
  const seen = new Set();
  return list.filter((x) => (seen.has(x.id) ? false : seen.add(x.id)));
}
const calcTotal = (base, opts, remise) => Math.max(0, base + opts.reduce((s, x) => s + (+x.price || 0), 0) - (+remise || 0));
const addHist = (o, note, statut = o.statut) => [...o.historique, { statut, at: Date.now(), note }];

/* =========================================================
   MESSAGES TOUT PRÊTS
   👉 Tu peux modifier ces textes. Variables disponibles :
   {prenom} {nom} {entreprise} {activite} {total} {signature}
   ========================================================= */
const TEMPLATES = [
  { id: "contact", label: "Premier contact", icon: "phone", subject: "Votre site internet avec LGMA",
    body: "Bonjour {prenom},\n\nMerci pour votre demande de site internet pour {activite} !\n\nJ'aimerais vous appeler quelques minutes pour parler de votre projet : vos couleurs, vos contenus et les fonctionnalités dont vous avez besoin. Quand êtes-vous disponible cette semaine ?\n\nÀ très vite,\n{signature}" },
  { id: "relance", label: "Relance", icon: "refresh-cw", subject: "Votre projet de site internet",
    body: "Bonjour {prenom},\n\nJe me permets de revenir vers vous au sujet de votre site internet pour {activite}. Avez-vous eu le temps d'y réfléchir ?\n\nJe reste disponible pour en parler quand vous voulez, par téléphone ou par message.\n\nBonne journée,\n{signature}" },
  { id: "contenus", label: "Demande de contenus", icon: "inbox", subject: "Les éléments pour créer votre site",
    body: "Bonjour {prenom},\n\nPour commencer la création de votre site, pourriez-vous m'envoyer :\n\n• votre logo (si vous en avez un)\n• quelques photos de votre activité\n• vos horaires d'ouverture\n• la liste de vos services et tarifs\n• les liens de vos réseaux sociaux\n\nPas besoin que ce soit parfait, on s'occupe de la mise en forme !\n\nMerci,\n{signature}" },
  { id: "maquette", label: "Maquette prête", icon: "eye", subject: "La maquette de votre site est prête",
    body: "Bonjour {prenom},\n\nBonne nouvelle : la maquette de votre site est prête !\n\nVoici le lien pour la découvrir : [LIEN DE LA MAQUETTE]\n\nDites-moi ce que vous en pensez et ce que vous aimeriez modifier, on ajuste ensemble avant la mise en ligne.\n\nÀ bientôt,\n{signature}" },
  { id: "enligne", label: "Site en ligne", icon: "party-popper", subject: "Votre site est en ligne !",
    body: "Bonjour {prenom},\n\nVotre site est officiellement en ligne :\n[ADRESSE DU SITE]\n\nN'hésitez pas à le partager sur vos réseaux et avec vos clients. Pour toute modification (horaires, tarifs, photos…), il suffit de nous écrire.\n\nMerci pour votre confiance,\n{signature}" },
  { id: "paiement", label: "Rappel de paiement", icon: "wallet", subject: "Votre abonnement LGMA",
    body: "Bonjour {prenom},\n\nPetit rappel : le paiement de votre abonnement mensuel ({mois_retard}) n'a pas encore été reçu. Montant : {montant_du} €.\n\nPourriez-vous vérifier de votre côté ? Si c'est déjà fait, merci d'ignorer ce message.\n\nBonne journée,\n{signature}" },
  { id: "paiement2", label: "2e relance paiement", icon: "wallet", subject: "Relance : votre abonnement LGMA",
    body: "Bonjour {prenom},\n\nSauf erreur de notre part, nous n'avons toujours pas reçu le paiement de votre abonnement ({mois_retard}), soit {montant_du} €.\n\nMerci de procéder au règlement dès que possible. Si vous rencontrez une difficulté, n'hésitez pas à nous en parler, on trouvera une solution ensemble.\n\nCordialement,\n{signature}" },
  { id: "paiement3", label: "Dernière relance", icon: "circle-alert", subject: "Dernière relance avant suspension de votre site",
    body: "Bonjour {prenom},\n\nMalgré nos précédents messages, le paiement de votre abonnement ({mois_retard}) reste impayé : {montant_du} €.\n\nSans règlement sous 7 jours, nous serons malheureusement obligés de suspendre votre site et son hébergement.\n\nNous préférerions évidemment l'éviter : contactez-nous si besoin pour trouver un arrangement.\n\nCordialement,\n{signature}" },
  { id: "suivi", label: "Lien de suivi", icon: "eye", subject: "Suivez la création de votre site en direct",
    body: "Bonjour {prenom},\n\nBonne nouvelle : vous pouvez maintenant suivre l'avancement de votre site en temps réel sur cette page :\n{lien_suivi}\n\nOn y publie chaque étape et chaque nouveauté. Gardez ce lien précieusement, il est personnel.\n\nÀ très vite,\n{signature}" },
  { id: "avis", label: "Demande d'avis", icon: "star", subject: "Votre avis compte pour nous",
    body: "Bonjour {prenom},\n\nJ'espère que votre nouveau site vous plaît !\n\nSi vous êtes satisfait de notre travail, un petit avis Google nous aiderait énormément : [LIEN VERS VOTRE FICHE GOOGLE]\n\nMerci beaucoup,\n{signature}" },
];
function fillTemplate(t, o) {
  const vars = {
    prenom: o.client.nom.split(/\s+/)[0] || "", nom: o.client.nom, entreprise: o.client.entreprise || o.client.nom,
    activite: o.client.entreprise || o.business.name.toLowerCase(), total: euro(mensuelEff(o)),
    mois_retard: (() => { const l = o.statut === "terminee" ? lateMonthsOf(o) : []; return l.length ? l.map((k) => monthLabel(k, true)).join(", ") : monthLabel(monthKey(new Date()), true); })(),
    montant_du: euro(o.statut === "terminee" ? Math.max(1, lateMonthsOf(o).length) * payAmount(o) : payAmount(o)), lien_suivi: o.suivi?.token ? suiviUrl(o.suivi.token) : "[crée d'abord la page de suivi dans la fiche]", signature: "L'équipe LGMA" + (COMPANY.site ? `\n${COMPANY.site}` : ""),
  };
  const r = (s) => s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  return { subject: r(t.subject), body: r(t.body) };
}
function messagesHTML(o) {
  const sel = ui.msgTpl && ui.msgFor === o.id ? TEMPLATES.find((t) => t.id === ui.msgTpl) : null;
  const filled = sel ? fillTemplate(sel, o) : null;
  return `<h4>${I("message-square-text")} Messages tout prêts</h4>
    <div class="tpl-chips">${TEMPLATES.map((t) => `<button class="tpl ${sel?.id === t.id ? "on" : ""}" data-tpl="${t.id}">${I(t.icon)} ${t.label}</button>`).join("")}</div>
    ${sel ? `<div class="tpl-editor">
      <input class="inp" id="tplSubject" value="${esc(filled.subject)}" />
      <textarea class="inp" id="tplBody" rows="9">${esc(filled.body)}</textarea>
      <div class="tpl-actions">
        <button class="btn btn-primary btn-sm" data-send="mail" ${o.client.email ? "" : "disabled title='Pas d’e-mail pour ce client'"}>${I("mail")} E-mail</button>
        <button class="btn btn-ghost btn-sm" data-send="wa" ${o.client.tel ? "" : "disabled title='Pas de téléphone pour ce client'"}>${I("message-circle")} WhatsApp</button>
        <button class="btn btn-ghost btn-sm" data-send="copy">${I("clipboard")} Copier</button>
      </div>
      <p class="muted small">Tu peux modifier le texte avant de l'envoyer. Les passages entre [crochets] sont à compléter.</p>
    </div>` : `<p class="muted small">Choisis un modèle : le prénom, l'activité et le montant sont remplis automatiquement.</p>`}`;
}

/* =========================================================
   DEVIS PDF
   ========================================================= */
const DOC_CSS = `<style>
  @page { size: A4; margin: 16mm 15mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: "Helvetica Neue", Arial, sans-serif; color: #1d1b2e; font-size: 12.5px; line-height: 1.5; background: #f1f0f7; }
  .page { max-width: 800px; margin: 24px auto; background: #fff; padding: 44px 46px; border-radius: 10px; box-shadow: 0 10px 40px rgba(40,30,90,.12); }
  .top { display: flex; justify-content: space-between; align-items: flex-start; gap: 30px; }
  .logo { width: 150px; margin: -12px 0 0 -10px; filter: saturate(1.1) brightness(.85); }
  .logo-txt { font-size: 30px; font-weight: 900; }
  .me { font-size: 11.5px; color: #555270; margin-top: 6px; }
  .q-title { text-align: right; }
  .q-title h1 { font-size: 30px; letter-spacing: -.5px; color: #4c1d95; }
  .q-title p { color: #555270; font-size: 12px; }
  .q-title b { color: #1d1b2e; }
  .boxes { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin: 30px 0 26px; }
  .box { border: 1px solid #e4e1f2; border-radius: 10px; padding: 14px 16px; }
  .box h3 { font-size: 10px; letter-spacing: 1.4px; text-transform: uppercase; color: #8a86a8; margin-bottom: 6px; }
  .box p { font-size: 12.5px; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 10px; letter-spacing: 1.2px; text-transform: uppercase; color: #8a86a8; padding: 10px 12px; background: #f6f5fc; border-bottom: 1px solid #e4e1f2; }
  th:last-child, td:last-child { text-align: right; white-space: nowrap; }
  td { padding: 11px 12px; border-bottom: 1px solid #efedf7; vertical-align: top; }
  td small { display: block; color: #7a7696; font-size: 11px; margin-top: 2px; }
  .totals { margin-left: auto; width: 300px; margin-top: 14px; }
  .totals div { display: flex; justify-content: space-between; padding: 6px 12px; }
  .totals .grand { margin-top: 6px; padding: 12px; border-radius: 10px; background: #4c1d95; color: #fff; font-size: 15px; font-weight: 700; }
  .remise { color: #b91c1c; }
  .cond { margin-top: 26px; font-size: 11.5px; color: #4a4760; }
  .cond h3 { font-size: 10px; letter-spacing: 1.4px; text-transform: uppercase; color: #8a86a8; margin-bottom: 6px; }
  .cond li { margin-left: 16px; margin-bottom: 3px; }
  .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 28px; }
  .sign .box { height: 110px; }
  .foot { margin-top: 30px; padding-top: 12px; border-top: 1px solid #e4e1f2; font-size: 10.5px; color: #8a86a8; text-align: center; }
  .bar { position: sticky; top: 0; background: #1d1b2e; padding: 12px; text-align: center; z-index: 2; }
  .bar button { font: inherit; font-weight: 700; font-size: 14px; padding: 10px 20px; border-radius: 10px; border: 0; background: #c6ff3d; color: #111; cursor: pointer; margin: 0 4px; }
  .bar button.sec { background: #fff; }
  .bar span { color: #c9c6e0; font-size: 12.5px; display: block; margin-top: 6px; }
  @media print { body { background: #fff; } .page { margin: 0; padding: 0; box-shadow: none; border-radius: 0; max-width: none; } .bar { display: none; } }
</style>`;
function openDoc(html) {
  const w = window.open("", "_blank");
  if (!w) { toast("Autorise les pop-ups pour ouvrir le document"); return false; }
  w.document.open(); w.document.write(html); w.document.close();
  return true;
}
function quoteNumber(o) { return o.devisNum || `DEV-${o.createdAt.getFullYear()}${pad(o.createdAt.getMonth() + 1)}-${o.id.slice(-4).toUpperCase()}`; }
function printQuote(o) {
  const num = quoteNumber(o);
  const today = new Date();
  const until = new Date(today.getTime() + (COMPANY.validiteDevisJours || 30) * 86400000);
  const c = o.client;
  const logo = typeof LGMA_LOGO !== "undefined" ? `<img src="${LGMA_LOGO}" alt="LGMA" class="logo">` : `<div class="logo-txt">LGMA</div>`;
  const lines = [{ name: "Site internet professionnel", desc: "Design sur mesure, adapté mobile, jusqu'à 5 pages, formulaire de contact, carte & horaires, liens réseaux sociaux", price: o.base }]
    .concat(o.options.map((x) => ({ name: x.name, desc: (availableFor(o).find((a) => a.id === x.id) || {}).desc || "", price: +x.price || 0 })));
  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Devis ${num} — ${esc(c.nom)}</title>
${DOC_CSS}</head><body>
<div class="bar"><button onclick="print()">Enregistrer en PDF / Imprimer</button><button class="sec" onclick="close()">Fermer</button><span>Dans la fenêtre d'impression, choisis « Enregistrer au format PDF ».</span></div>
<div class="page">
  <div class="top">
    <div>${logo}<div class="me"><b>${esc(COMPANY.nom)}</b> — ${esc(COMPANY.activite)}<br>${[COMPANY.adresse, COMPANY.telephone, COMPANY.email, COMPANY.site].filter(Boolean).map(esc).join("<br>")}${COMPANY.siret ? `<br>SIRET : ${esc(COMPANY.siret)}` : ""}</div></div>
    <div class="q-title"><h1>DEVIS</h1><p>N° <b>${num}</b></p><p>Date : <b>${fmtDay(today)}</b></p><p>Valable jusqu'au : <b>${fmtDay(until)}</b></p></div>
  </div>
  <div class="boxes">
    <div class="box"><h3>Client</h3><p><b>${esc(c.nom)}</b>${c.entreprise ? `<br>${esc(c.entreprise)}` : ""}${c.ville ? `<br>${esc(c.ville)}` : ""}${c.tel ? `<br>${esc(c.tel)}` : ""}${c.email ? `<br>${esc(c.email)}` : ""}</p></div>
    <div class="box"><h3>Projet</h3><p><b>Site internet — ${esc(o.business.name)}</b><br>Formule mensuelle tout compris : création, mise en ligne et suivi du site.</p></div>
  </div>
  <table>
    <thead><tr><th>Désignation</th><th>Prix mensuel</th></tr></thead>
    <tbody>${lines.map((l) => `<tr><td><b>${esc(l.name)}</b>${l.desc ? `<small>${esc(l.desc)}</small>` : ""}</td><td>${euro(l.price)} €</td></tr>`).join("")}</tbody>
  </table>
  <div class="totals">
    <div><span>Sous-total</span><span>${euro(o.base + o.options.reduce((s, x) => s + (+x.price || 0), 0))} €</span></div>
    ${o.remise ? `<div class="remise"><span>Remise</span><span>− ${euro(o.remise)} €</span></div>` : ""}
    ${isAnnual(o) ? `<div><span>Total par mois</span><span>${euro(o.total)} €</span></div>
    <div class="remise"><span>Paiement annuel (−15 %)</span><span>− ${euro(r2(o.total * 12 * ANNUAL_DISCOUNT))} € / an</span></div>
    <div class="grand"><span>Total par an</span><span>${euro(prixAnnuel(o))} €</span></div>` : `<div class="grand"><span>Total par mois</span><span>${euro(o.total)} €</span></div>`}
    ${COMPANY.mentionTVA ? `<div style="font-size:10.5px;color:#7a7696;justify-content:flex-end">${esc(COMPANY.mentionTVA)}</div>` : ""}
  </div>
  <div class="cond"><h3>Conditions</h3><ul>
    <li>${isAnnual(o) ? `Abonnement annuel de <b>${euro(prixAnnuel(o))} €</b> (soit ${euro(mensuelEff(o))} €/mois, −15 %), payable une fois par an.` : `Abonnement mensuel de <b>${euro(o.total)} €</b>, payable chaque mois.`}</li>
    <li>Devis valable ${COMPANY.validiteDevisJours || 30} jours à compter de sa date d'émission.</li>
    <li>Les contenus (textes, photos, logo) sont fournis par le client ou réalisés ensemble.</li>
  </ul></div>
  <div class="sign">
    <div class="box"><h3>${esc(COMPANY.nom)}</h3></div>
    <div class="box"><h3>Bon pour accord — date et signature du client</h3></div>
  </div>
  <div class="foot">${esc(COMPANY.nom)} · ${esc(COMPANY.activite)}${COMPANY.siret ? ` · SIRET ${esc(COMPANY.siret)}` : ""}${COMPANY.mentionTVA ? ` · ${esc(COMPANY.mentionTVA)}` : ""}</div>
</div></body></html>`;
  const w = window.open("", "_blank");
  if (!w) { toast("Autorise les pop-ups pour ouvrir le devis"); return; }
  w.document.open(); w.document.write(html); w.document.close();
  if (!o.devisNum) api.update(o.id, { devisNum: num, historique: addHist(o, `Devis généré (${num})`) }).catch(() => {});
}

/* =========================================================
   ÉTIQUETTES
   ========================================================= */
const TAG_PRESETS = ["VIP", "Urgent", "À relancer", "Prospect chaud", "Recommandé", "Partenaire"];
const tagColor = (t) => ({ "VIP": 45, "Urgent": 0, "À relancer": 25, "Prospect chaud": 330, "Recommandé": 150, "Partenaire": 200 }[t] ?? hue(t));
const tagChip = (t, extra = "") => `<span class="tag-chip" style="--th:${tagColor(t)}">${esc(t)}${extra}</span>`;
function tagsInline(o) { return o.tags.length ? `<div class="tag-line">${o.tags.slice(0, 3).map((t) => tagChip(t)).join("")}${o.tags.length > 3 ? `<span class="tag-chip more">+${o.tags.length - 3}</span>` : ""}</div>` : ""; }
function tagsHTML(o) {
  const others = [...new Set([...TAG_PRESETS, ...orders.flatMap((x) => x.tags)])].filter((t) => !o.tags.includes(t));
  return `<h4>${I("tag")} Étiquettes</h4>
    <div class="tag-edit">${o.tags.length ? o.tags.map((t) => tagChip(t, `<button class="tag-x" data-tag-del="${esc(t)}" title="Retirer">×</button>`)).join("") : `<span class="muted small">Aucune étiquette</span>`}</div>
    <div class="tag-add">${others.map((t) => `<button class="tag-sug" data-tag-add="${esc(t)}" style="--th:${tagColor(t)}">+ ${esc(t)}</button>`).join("")}</div>
    <div class="tag-new"><input class="inp" id="tagNew" maxlength="24" placeholder="Nouvelle étiquette…" /><button class="btn btn-ghost btn-sm" data-tag-create>${I("plus")} Ajouter</button></div>`;
}

/* =========================================================
   FACTURES (créées automatiquement quand un mois est payé)
   ========================================================= */
function allInvoices() { return allOrders.flatMap((o) => o.factures.map((f) => ({ ...f, o }))).sort((a, b) => b.emiseLe - a.emiseLe); }
function nextInvoiceNum() {
  const y = new Date().getFullYear();
  const prefix = `FAC-${y}-`;
  const max = Math.max(0, ...allOrders.flatMap((o) => o.factures).filter((f) => f.num?.startsWith(prefix)).map((f) => parseInt(f.num.slice(prefix.length), 10) || 0));
  return prefix + String(max + 1).padStart(3, "0");
}
function makeInvoice(o, key) {
  const an = isAnnual(o), q = an ? 12 : 1;
  // Code promo : appliqué une seule fois, sur la 1re facture d'un client au mensuel
  const promo = !an && o.promo?.pct && !o.factures.length ? o.promo : null;
  const promoAmt = promo ? r2(o.total * promo.pct / 100) : 0;
  return {
    promo: promo ? { code: promo.code, pct: promo.pct, montant: promoAmt } : null,
    num: nextInvoiceNum(), mois: key, montant: r2(payAmount(o) - promoAmt), base: o.base * q, annuel: an,
    periode: an ? `${monthLabel(key, true)} → ${monthLabel(addMonths(key, 11), true)}` : "",
    options: o.options.map((x) => ({ name: x.name, price: (+x.price || 0) * q })),
    remise: an ? r2((o.remise || 0) * 12 + o.total * 12 * ANNUAL_DISCOUNT) : o.remise || 0,
    emiseLe: Date.now(), payeeLe: Date.now(),
    client: { nom: o.client.nom, entreprise: o.client.entreprise, adresse: o.client.adresse || "", ville: o.client.ville, email: o.client.email },
    activite: o.business.name,
  };
}
function printInvoice(f) {
  const c = f.client || {};
  const logo = typeof LGMA_LOGO !== "undefined" ? `<img src="${LGMA_LOGO}" alt="LGMA" class="logo">` : `<div class="logo-txt">LGMA</div>`;
  const lines = [{ name: "Site internet professionnel", price: f.base }, ...(f.options || [])];
  const sub = lines.reduce((s, l) => s + (+l.price || 0), 0);
  const missing = !COMPANY.siret || !COMPANY.adresse;
  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Facture ${esc(f.num)} — ${esc(c.nom)}</title>${DOC_CSS}
<style>.paid-stamp{display:inline-block;margin-top:10px;padding:6px 14px;border:2px solid #15803d;color:#15803d;border-radius:8px;font-weight:800;letter-spacing:1px;transform:rotate(-3deg)}.warn{background:#fef3c7;color:#92400e;padding:10px 14px;border-radius:8px;margin-bottom:14px;font-size:12.5px}@media print{.warn{display:none}}</style></head><body>
<div class="bar"><button onclick="print()">Enregistrer en PDF / Imprimer</button><button class="sec" onclick="close()">Fermer</button><span>Dans la fenêtre d'impression, choisis « Enregistrer au format PDF ».</span></div>
<div class="page">
  ${missing ? `<div class="warn">⚠️ Ton SIRET et/ou ton adresse ne sont pas renseignés : ils sont obligatoires sur une facture. Ajoute-les dans firebase-config.js (bloc COMPANY_INFO).</div>` : ""}
  <div class="top">
    <div>${logo}<div class="me"><b>${esc(COMPANY.nom)}</b> — ${esc(COMPANY.activite)}<br>${[COMPANY.adresse, COMPANY.telephone, COMPANY.email, COMPANY.site].filter(Boolean).map(esc).join("<br>")}${COMPANY.siret ? `<br>SIRET : ${esc(COMPANY.siret)}` : ""}</div></div>
    <div class="q-title"><h1>FACTURE</h1><p>N° <b>${esc(f.num)}</b></p><p>Date d'émission : <b>${fmtDay(new Date(f.emiseLe))}</b></p><p>Période : <b>${f.periode ? esc(f.periode) : monthLabel(f.mois, true)}</b></p><div class="paid-stamp">PAYÉE LE ${fmtDay(new Date(f.payeeLe)).toUpperCase()}</div></div>
  </div>
  <div class="boxes">
    <div class="box"><h3>Facturé à</h3><p><b>${esc(c.nom)}</b>${c.entreprise ? `<br>${esc(c.entreprise)}` : ""}${c.adresse ? `<br>${esc(c.adresse)}` : ""}${c.ville ? `<br>${esc(c.ville)}` : ""}${c.email ? `<br>${esc(c.email)}` : ""}</p></div>
    <div class="box"><h3>Objet</h3><p><b>Abonnement site internet${f.activite ? ` — ${esc(f.activite)}` : ""}</b><br>Création, hébergement et suivi du site · ${f.periode ? `abonnement annuel, ${esc(f.periode)}` : monthLabel(f.mois, true)}</p></div>
  </div>
  <table><thead><tr><th>Désignation</th><th>Quantité</th><th>Montant</th></tr></thead>
    <tbody>${lines.map((l) => `<tr><td><b>${esc(l.name)}</b><small>${f.periode ? esc(f.periode) : monthLabel(f.mois, true)}</small></td><td>${f.annuel ? "12 mois" : "1 mois"}</td><td>${euro(l.price)} €</td></tr>`).join("")}</tbody></table>
  <div class="totals">
    <div><span>Sous-total</span><span>${euro(sub)} €</span></div>
    ${f.remise ? `<div class="remise"><span>${f.annuel ? "Remise (paiement annuel −15 %)" : "Remise"}</span><span>− ${euro(f.remise)} €</span></div>` : ""}
    ${f.promo ? `<div class="remise"><span>Code promo ${esc(f.promo.code)} (−${f.promo.pct} %, 1er mois)</span><span>− ${euro(f.promo.montant)} €</span></div>` : ""}
    <div class="grand"><span>Total payé</span><span>${euro(f.montant)} €</span></div>
    ${COMPANY.mentionTVA ? `<div style="font-size:10.5px;color:#7a7696;justify-content:flex-end">${esc(COMPANY.mentionTVA)}</div>` : ""}
  </div>
  <div class="cond"><h3>Informations</h3><ul>
    <li>Facture acquittée : paiement reçu le ${fmtDay(new Date(f.payeeLe))}.</li>
    <li>En cas de retard de paiement : pénalités au taux de 3 fois le taux d'intérêt légal et indemnité forfaitaire pour frais de recouvrement de 40 € (clients professionnels).</li>
    <li>Pas d'escompte pour paiement anticipé.</li>
  </ul></div>
  <div class="foot">${esc(COMPANY.nom)} · ${esc(COMPANY.activite)}${COMPANY.siret ? ` · SIRET ${esc(COMPANY.siret)}` : ""}${COMPANY.mentionTVA ? ` · ${esc(COMPANY.mentionTVA)}` : ""}</div>
</div></body></html>`;
  openDoc(html);
}
function invoicesListHTML(list, withClient = true) {
  return list.length ? `<div class="inv-list">${list.map((f) => `<div class="inv-row">
      <span class="inv-ic">${I("receipt")}</span>
      <div class="inv-main"><b>${esc(f.num)}</b><small>${withClient ? `${esc(f.client?.nom || "")} · ` : ""}${monthLabel(f.mois, true)} · payée le ${new Date(f.payeeLe).toLocaleDateString("fr-FR")}</small></div>
      <b class="inv-amt">${euro(f.montant)} €</b>
      <button class="icon-btn" data-invoice="${esc(f.num)}" title="Ouvrir la facture">${I("printer")}</button>
    </div>`).join("")}</div>` : empty("receipt", "Aucune facture pour l'instant.", "Une facture est créée automatiquement quand tu marques un mois comme payé.");
}
function renderInvoicesPanel() {
  const box = $("#invoicesPanel"); if (!box) return;
  const y = String(new Date().getFullYear());
  const list = allInvoices();
  const yearTotal = list.filter((f) => f.mois.startsWith(y) || new Date(f.payeeLe).getFullYear() === +y).reduce((s, f) => s + (+f.montant || 0), 0);
  const curM = monthKey(new Date());
  const monthTotal = list.filter((f) => monthKey(new Date(f.payeeLe)) === curM).reduce((s, f) => s + (+f.montant || 0), 0);
  box.innerHTML = `<div class="panel-head"><h3><span>${I("receipt")}</span> Factures & livre des recettes</h3><button class="btn btn-ghost btn-sm" id="exportRecettes">${I("download")} Livre des recettes</button></div>
    <div class="inv-stats"><div><small>Encaissé en ${monthLabel(curM, true)}</small><b>${euro(monthTotal)} €</b></div><div><small>Encaissé en ${y}</small><b>${euro(yearTotal)} €</b></div><div><small>Factures émises</small><b>${list.length}</b></div></div>
    ${invoicesListHTML(list.slice(0, 12))}
    ${list.length > 12 ? `<p class="muted small" style="margin-top:10px">… et ${list.length - 12} autres : télécharge le livre des recettes pour tout voir.</p>` : ""}`;
  $("#exportRecettes").addEventListener("click", () => {
    downloadCSV("livre-des-recettes-lgma", ["Date d'encaissement", "N° facture", "Client", "Entreprise", "Nature", "Période", "Montant (€)", "Mode de règlement"],
      [...list].reverse().map((f) => [new Date(f.payeeLe).toLocaleDateString("fr-FR"), f.num, f.client?.nom, f.client?.entreprise, `Abonnement site internet${f.activite ? " — " + f.activite : ""}`, monthLabel(f.mois, true), String(f.montant).replace(".", ","), ""]));
    toast("Livre des recettes exporté");
  });
}

/* =========================================================
   PAGE DE SUIVI CLIENT
   ========================================================= */
const CLIENT_STEPS = { appel: "Premier échange", contenus: "Réception de vos contenus", maquette: "Création de la maquette", validee: "Validation de la maquette", enligne: "Mise en ligne de votre site" };
const UPDATE_TYPES = [
  { id: "progress", label: "Avancement", icon: "hammer", c: "#a78bfa" },
  { id: "design", label: "Design", icon: "palette", c: "#f472b6" },
  { id: "info", label: "Information", icon: "message-circle", c: "#22d3ee" },
  { id: "action", label: "Action requise", icon: "circle-alert", c: "#fbbf24" },
  { id: "launch", label: "Mise en ligne", icon: "globe", c: "#34d399" },
];
function newToken() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const a = new Uint8Array(22); crypto.getRandomValues(a);
  return [...a].map((n) => chars[n % chars.length]).join("");
}
function suiviUrl(token) { return new URL(`suivi.html?c=${token}`, location.href).href; }
function buildSuivi(o) {
  const sv = o.suivi || {};
  return {
    prenom: (o.client.nom || "").split(/\s+/)[0] || "",
    entreprise: o.client.entreprise || "",
    metier: o.business.name || "",
    icone: (typeof BIZ_ICON !== "undefined" && BIZ_ICON[o.business.name]) || (typeof CAT_ICON !== "undefined" && CAT_ICON[o.business.cat]) || "sparkles",
    statut: o.statut,
    etapes: STEPS.map((s) => ({ id: s.id, label: CLIENT_STEPS[s.id] || s.label, at: o.etapes[s.id] || null })),
    updates: [...(sv.updates || [])].sort((a, b) => b.at - a.at).slice(0, 50),
    maquetteUrl: sv.maquetteUrl || "", siteUrl: sv.siteUrl || "",
    maquettes: maqVersions(o),
    paiement: o.statut === "annulee" ? null : (() => { const p = payOf(o), f = firstPayment(o); return { valide: maqValidee(o), statut: p.statut, moyen: p.moyen, at: p.at || 0, montant: f.montant, quoi: f.quoi, ensuite: f.ensuite, annuel: isAnnual(o), promo: f.promo ? { code: f.promo.code, pct: f.promo.pct } : null, lien: stripeUrl(o), choix: p.choix, choixMoyen: p.choixMoyen, declareAt: p.declareAt || 0 }; })(),
    livraison: o.livraison && o.livraisonVisible !== false && !["terminee", "annulee"].includes(o.statut) ? o.livraison : "",
    messages: o.messages.slice(-150).map((m) => ({ id: m.id, from: m.from, texte: m.texte, at: m.at, ...(m.vocal ? { vocal: m.vocal, duree: m.duree || 0 } : {}), ...(m.photo ? { photo: m.photo } : {}) })),
    formule: { lignes: [{ name: "Site internet professionnel", price: o.base }, ...o.options.map((x) => ({ name: x.name, price: +x.price || 0 }))], remise: o.remise || 0, total: o.total, annuel: isAnnual(o), prixAnnuel: prixAnnuel(o), mensuelEff: mensuelEff(o) },
    debut: o.createdAt.getTime(), majLe: Date.now(),
    contact: { email: COMPANY.email || "", site: COMPANY.site || "" },
    validation: o.validation || null,
    contenus: o.contenus ? { at: o.contenus.at, envois: o.contenus.envois || 1 } : null,
    avisDonne: !!o.avis,
    tickets: [...o.tickets].sort((a, b) => b.at - a.at).slice(0, 30).map((t) => ({ id: t.id, titre: t.titre, texte: t.texte || "", urgence: t.urgence || "normal", statut: t.statut, at: t.at, majLe: t.majLe || t.at, reponse: t.reponse || "" })),
    espace: o.statut === "terminee" ? (() => {
      const r = clientRows().find((x) => x.o.id === o.id);
      const late = lateMonthsOf(o);
      return { formule: [{ name: "Site internet professionnel", price: o.base }, ...o.options.map((x) => ({ name: x.name, price: +x.price || 0 }))], remise: o.remise || 0, total: o.total, annuel: isAnnual(o), prixAnnuel: prixAnnuel(o), mensuelEff: mensuelEff(o),
        debut: r?.abo.debut || "", fin: r?.abo.fin || "", actif: !!r?.active, prochain: r?.next ? r.next.getTime() : null, retard: late.map((k) => monthLabel(k, true)) };
    })() : null,
    factures: [...o.factures].sort((a, b) => b.emiseLe - a.emiseLe).slice(0, 36),
  };
}
function syncSuivi(o, patch = {}) {
  const merged = { ...o, ...patch, suivi: patch.suivi !== undefined ? patch.suivi : o.suivi };
  if (!merged.suivi?.token || !api.setSuivi) return;
  api.setSuivi(merged.suivi.token, buildSuivi(merged)).catch((e) => { console.error(e); toast("Page de suivi non mise à jour (vérifie les règles Firestore)"); });
}
function suiviHTML(o) {
  const sv = o.suivi;
  if (!sv?.token) return `<h4>${I("eye")} Page de suivi client</h4>
    <p class="muted small" style="margin-bottom:12px">Crée une page privée où ton client suit l'avancement de son site en direct : étapes, nouvelles, lien de la maquette… Tu publies les mises à jour d'ici.</p>
    <button class="btn btn-primary btn-sm btn-block" data-suivi="create">${I("plus")} Créer la page de suivi</button>`;
  const url = suiviUrl(sv.token);
  const t = ui.updType || "progress";
  return `<h4>${I("eye")} Page de suivi client <span class="act-state paid">En ligne</span></h4>
    <div class="sv-link"><input class="inp" readonly value="${esc(url)}" /><button class="icon-btn" data-suivi="copy" title="Copier le lien">${I("clipboard")}</button><a class="icon-btn" href="${esc(url)}" target="_blank" rel="noopener" title="Ouvrir">${I("share")}</a></div>
    <button class="link sv-send" data-tpl="suivi">${I("send")} Envoyer le lien au client (e-mail / WhatsApp)</button>
    <label class="check-inline sv-mail"><input type="checkbox" id="svMail" ${mailOn() ? "checked" : ""} /> Prévenir le client par e-mail quand je publie une maquette ou la mise en ligne${o.client.email ? "" : ` <em class="warn-txt">(pas d'e-mail pour ce client)</em>`}</label>

    <div class="sv-sub">Publier une mise à jour</div>
    <div class="sv-types">${UPDATE_TYPES.map((u) => `<button class="sv-type ${u.id === t ? "on" : ""}" data-updtype="${u.id}" style="--c:${u.c}">${I(u.icon)} ${u.label}</button>`).join("")}</div>
    <input class="inp" id="updTitre" maxlength="90" placeholder="Titre, ex : Frontend terminé ✅" />
    <textarea class="inp" id="updTexte" rows="3" maxlength="1500" placeholder="Détails pour ton client (facultatif)"></textarea>
    <button class="btn btn-primary btn-sm btn-block" data-suivi="post">${I("send")} Publier sur la page du client</button>

    ${maqHTML(o)}

    <div class="sv-sub">Site en ligne</div>
    <label class="sv-field"><span>Adresse du site (quand il est en ligne)</span><input class="inp" id="svSite" placeholder="https://…" value="${esc(sv.siteUrl || "")}" /></label>
    <button class="btn btn-ghost btn-sm" data-suivi="links">${I("check")} Enregistrer l'adresse</button>

    <div class="sv-sub">Mises à jour publiées (${sv.updates.length})</div>
    ${sv.updates.length ? `<ul class="sv-list">${[...sv.updates].sort((a, b) => b.at - a.at).map((u) => { const ty = UPDATE_TYPES.find((x) => x.id === u.type) || UPDATE_TYPES[0]; return `<li style="--c:${ty.c}"><span class="sv-dot">${I(ty.icon)}</span><div><b>${esc(u.titre)}</b>${u.texte ? `<p>${esc(u.texte)}</p>` : ""}<small>${fmtFull(new Date(u.at))}</small></div><button class="icon-btn" data-upd-del="${esc(u.id)}" title="Supprimer">${I("trash-2")}</button></li>`; }).join("")}</ul>` : `<p class="muted small">Rien de publié pour l'instant. Les étapes cochées dans « Avancement du projet » s'affichent automatiquement.</p>`}
    <div class="sv-danger"><button class="link danger" data-suivi="off">${I("ban")} Désactiver la page de suivi</button></div>`;
}

/* =========================================================
   CÉLÉBRATION 🎉
   ========================================================= */
function confetti() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cv = document.createElement("canvas");
  cv.className = "confetti"; document.body.appendChild(cv);
  const ctx = cv.getContext("2d"); const dpr = devicePixelRatio || 1;
  const W = (cv.width = innerWidth * dpr), H = (cv.height = innerHeight * dpr);
  const colors = ["#c6ff3d", "#a78bfa", "#22d3ee", "#f472b6", "#34d399", "#fde68a"];
  const parts = [...Array(160)].map(() => ({ x: W / 2 + (Math.random() - .5) * W * .3, y: H * .45, vx: (Math.random() - .5) * 26 * dpr, vy: (-Math.random() * 22 - 8) * dpr, s: (5 + Math.random() * 7) * dpr, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: colors[(Math.random() * colors.length) | 0], life: 0 }));
  let t0 = performance.now();
  (function frame(t) {
    const dt = Math.min(2, (t - t0) / 16); t0 = t;
    ctx.clearRect(0, 0, W, H);
    let alive = 0;
    parts.forEach((p) => { p.vy += .55 * dpr * dt; p.vx *= .985; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.life += dt; if (p.y < H + 40) alive++;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.globalAlpha = Math.max(0, 1 - p.life / 160); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); });
    if (alive && parts[0].life < 170) requestAnimationFrame(frame); else cv.remove();
  })(t0);
}

/* =========================================================
   ESPACE CLIENT : retours envoyés depuis la page de suivi
   (validation de maquette, contenus, avis, demandes de modif)
   ========================================================= */
let rawRetours = [];
const retoursEnCours = new Set();
const RETOUR_LABEL = { validation: "Maquette", contenus: "Contenus", avis: "Avis", ticket: "Demande de modif", message: "Message", paiement: "Paiement" };
const RETOUR_ICON = { validation: "palette", contenus: "inbox", avis: "star", ticket: "wrench", message: "message-circle", paiement: "wallet" };
const TICKET_ST = { recu: { label: "Reçue", c: "#c6ff3d", icon: "inbox" }, en_cours: { label: "En cours", c: "#a78bfa", icon: "hammer" }, fait: { label: "Faite", c: "#34d399", icon: "circle-check" } };
const firstName = (o) => (o.client.nom || "").split(/\s+/)[0] || o.client.nom || "Le client";

function onRetours(list) { rawRetours = list; processRetours(); }
async function processRetours() {
  if (firstLoad || !api || !rawRetours.length) return;
  for (const r of [...rawRetours].sort((a, b) => a.createdAt - b.createdAt)) {
    if (retoursEnCours.has(r.id)) continue;
    retoursEnCours.add(r.id);
    const o = allOrders.find((x) => x.suivi?.token === r.token);
    try {
      if (o && !o.retoursClient.some((x) => x.id === r.id)) await applyRetour(o, r);
      await api.delRetour(r.id);
    } catch (e) { console.error(e); retoursEnCours.delete(r.id); }
  }
}

async function applyRetour(o, r) {
  const at = r.createdAt || Date.now();
  const p = firstName(o);
  const item = { id: r.id, type: r.type, at, lu: false };
  const data = {};
  let upd = null, msg = "", hist = "";
  if (r.type === "validation") {
    const ok = r.decision === "ok";
    Object.assign(item, { decision: ok ? "ok" : "modifs", texte: r.texte || "", version: r.version || null });
    data.validation = { decision: item.decision, texte: item.texte, at };
    if (ok) {
      data.etapes = { ...o.etapes, maquette: o.etapes.maquette || at, validee: at };
      if (["nouvelle", "contacte"].includes(o.statut)) { data.statut = "en_cours"; }
      upd = { type: "design", titre: "Maquette validée ✅", texte: "Merci pour votre validation ! On finalise maintenant votre site avant sa mise en ligne." };
      msg = `🎉 ${p} a validé la maquette !`; hist = "Le client a validé la maquette";
    } else {
      if (!o.action) { const d = new Date(Date.now() + 86400000); d.setHours(10, 0, 0, 0); data.action = "Faire les modifs de maquette demandées"; data.actionDate = toInput(d); }
      upd = { type: "info", titre: "Vos retours sur la maquette sont bien reçus", texte: "Merci ! On applique vos modifications et on vous prévient dès que la nouvelle version est prête." };
      msg = `${p} demande des modifs sur la maquette`; hist = "Le client demande des modifications sur la maquette";
    }
  } else if (r.type === "contenus") {
    const champs = Object.fromEntries(Object.entries(r.champs || {}).filter(([, v]) => String(v || "").trim()));
    Object.assign(item, { champs, nbFichiers: r.nbFichiers || 0 });
    const prev = o.contenus || {};
    data.contenus = { champs: { ...(prev.champs || {}), ...champs }, nbFichiers: (prev.nbFichiers || 0) + (r.nbFichiers || 0), envois: (prev.envois || 0) + 1, at };
    if (!o.etapes.contenus) {
      data.etapes = { ...o.etapes, contenus: at };
      if (["nouvelle", "contacte"].includes(o.statut)) data.statut = "en_cours";
    }
    upd = { type: "info", titre: "Contenus bien reçus 📥", texte: `Merci ! On a bien reçu vos éléments${r.nbFichiers ? ` (${r.nbFichiers} fichier${r.nbFichiers > 1 ? "s" : ""})` : ""}. On s'en sert pour créer votre site.` };
    msg = `📥 ${p} a envoyé ses contenus`; hist = `Le client a envoyé ses contenus${r.nbFichiers ? ` (${r.nbFichiers} fichier(s))` : ""}`;
  } else if (r.type === "avis") {
    Object.assign(item, { note: r.note, texte: r.texte || "", nom: r.nom || "", publier: !!r.publier });
    data.avis = { note: r.note, texte: r.texte || "", nom: r.nom || p, publier: !!r.publier, at, statut: "attente" };
    upd = { type: "info", titre: "Merci pour votre avis 💚", texte: "Votre retour compte énormément pour nous." };
    msg = `⭐ ${p} a laissé un avis ${r.note}/5`; hist = `Avis client : ${r.note}/5`;
  } else if (r.type === "ticket") {
    Object.assign(item, { titre: r.titre || "Demande", texte: r.texte || "", urgence: r.urgence === "urgent" ? "urgent" : "normal" });
    data.tickets = [...o.tickets, { id: r.id, titre: item.titre, texte: item.texte, urgence: item.urgence, statut: "recu", at, majLe: at, reponse: "" }];
    msg = `${item.urgence === "urgent" ? "🚨 Demande urgente" : "🔧 Nouvelle demande"} de ${p} : ${item.titre}`; hist = `Demande de modification : ${item.titre}`;
  } else if (r.type === "paiement") {
    const pay = payOf(o);
    if (r.choix === "surplace") {
      Object.assign(item, { choix: "surplace", moyen: r.moyen || "" });
      data.paiement = { ...pay, choix: "surplace", choixMoyen: r.moyen || "", choixAt: at };
      msg = `🤝 ${p} paiera sur place${r.moyen ? ` (${PAY_MOYENS[r.moyen] || r.moyen})` : ""}`; hist = `Le client choisit de payer sur place${r.moyen ? ` (${PAY_MOYENS[r.moyen] || r.moyen})` : ""}`;
    } else if (r.choix === "retour") {
      Object.assign(item, { choix: "retour" });
      data.paiement = { ...pay, choix: "enligne", declareAt: at };
      msg = `💳 ${p} a payé en ligne : vérifie dans Stripe`; hist = "Le client indique avoir payé en ligne (à vérifier dans Stripe)";
    } else {
      // Clic sur « Payer en ligne » : on le note sans déranger
      await api.update(o.id, { paiement: { ...pay, choix: "enligne", choixAt: at } }); return;
    }
  } else if (r.type === "message") {
    const texte = String(r.texte || "").trim(); if (!texte) return;
    const voc = /^[A-Za-z0-9]{20}$/.test(r.vocal || "") ? { vocal: r.vocal, duree: +r.duree || 0 } : /^[A-Za-z0-9]{20}$/.test(r.photo || "") ? { photo: r.photo } : {};
    const d2 = { messages: [...o.messages, { id: r.id, from: "client", texte, at, lu: false, ...voc }].slice(-300) };
    await api.update(o.id, d2); syncSuivi(o, d2);
    toast(`💬 ${p} : ${texte.slice(0, 60)}${texte.length > 60 ? "…" : ""}`); ding();
    return;
  } else return;
  data.retoursClient = [...o.retoursClient, item].slice(-120);
  if (upd && o.suivi) data.suivi = { ...o.suivi, updates: [...o.suivi.updates, { id: "a" + r.id, ...upd, at: Date.now() }] };
  data.historique = addHist(o, hist, data.statut || o.statut);
  if (data.statut) data.historique.push({ statut: data.statut, at: Date.now() });
  await api.update(o.id, data);
  syncSuivi(o, data);
  toast(msg); ding();
  if (r.type === "validation" && r.decision === "ok") confetti();
}

/* ---------- Synchronisation automatique de la page de suivi ---------- */
let svCache = {};
try { svCache = JSON.parse(localStorage.getItem("lgma_sv_cache") || "{}"); } catch {}
function svHash(o) {
  const { majLe, ...rest } = buildSuivi(o);
  const s = JSON.stringify(rest); let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h + ":" + s.length;
}
function autoSyncSuivis() {
  if (!api || !api.setSuivi) return;
  let changed = false;
  orders.forEach((o) => {
    if (!o.suivi?.token) return;
    const h = svHash(o);
    if (svCache[o.suivi.token] === h) return;
    svCache[o.suivi.token] = h; changed = true;
    api.setSuivi(o.suivi.token, buildSuivi(o)).catch((e) => console.error(e));
  });
  if (changed) try { localStorage.setItem("lgma_sv_cache", JSON.stringify(svCache)); } catch {}
}

/* ---------- Relances de paiement ---------- */
function lateMonthsOf(o) {
  const abo = aboOf(o); const cur = monthKey(new Date()); const out = [];
  let k = abo.debut.slice(0, 7);
  while (k <= cur) { if (monthState(abo, k) === "retard") out.push(k); k = addMonths(k, 1); }
  return out;
}
function relanceInfo(o) {
  const late = lateMonthsOf(o);
  if (!late.length) return null;
  const since = dueDate(aboOf(o), late[0]).getTime();
  const rel = o.relances.filter((r) => r.at >= since).sort((a, b) => a.at - b.at);
  const last = rel[rel.length - 1] || null;
  const niveau = Math.min(3, rel.length + 1);
  const due = !last || Date.now() - last.at > 5 * 86400000;
  return { late, montant: late.length * payAmount(o), last, niveau, due, count: rel.length };
}
const RELANCE_TPL = { 1: "paiement", 2: "paiement2", 3: "paiement3" };
const RELANCE_LABEL = { 1: "1re relance (douce)", 2: "2e relance", 3: "Dernière relance" };
async function sendRelance(o, canal) {
  const info = relanceInfo(o); if (!info) return;
  const t = TEMPLATES.find((x) => x.id === RELANCE_TPL[info.niveau]);
  const { subject, body } = fillTemplate(t, o);
  if (canal === "mail") { if (!o.client.email) { toast("Pas d'e-mail pour ce client"); return; } location.href = `mailto:${o.client.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`; }
  else { if (!o.client.tel) { toast("Pas de téléphone pour ce client"); return; } window.open(`https://wa.me/${o.client.tel.replace(/[^\d+]/g, "").replace(/^0/, "33").replace(/^\+/, "")}?text=${encodeURIComponent(body)}`, "_blank"); }
  try {
    await api.update(o.id, { relances: [...o.relances, { at: Date.now(), niveau: info.niveau, canal }].slice(-40), historique: addHist(o, `Relance de paiement n°${info.niveau} envoyée (${canal === "mail" ? "e-mail" : "WhatsApp"})`) });
    toast(`${RELANCE_LABEL[info.niveau]} préparée pour ${firstName(o)}`);
  } catch { toast("Relance non enregistrée"); }
}
function relanceRowHTML(o, info, compact = false) {
  return `<div class="late-row ${info.due ? "due" : ""}" ${compact ? "" : `data-open="${o.id}"`}>
    ${compact ? "" : avatar(o)}
    <div class="prio-main"><b>${compact ? `${info.late.length} mois impayé${info.late.length > 1 ? "s" : ""} · ${euro(info.montant)} €` : esc(o.client.nom)}</b>
      <small>${compact ? info.late.map((k) => monthLabel(k, true)).join(", ") : `${info.late.length} mois en retard · ${euro(info.montant)} € dus`} · ${info.last ? `relancé ${ago(new Date(info.last.at))} (${info.count}×)` : "jamais relancé"}</small></div>
    <span class="lvl lvl${info.niveau}">${RELANCE_LABEL[info.niveau]}</span>
    <div class="late-btns">
      <button class="btn btn-${info.due ? "primary" : "ghost"} btn-sm" data-relance="${o.id}|mail" ${o.client.email ? "" : "disabled"}>${I("mail")} E-mail</button>
      <button class="btn btn-ghost btn-sm" data-relance="${o.id}|wa" ${o.client.tel ? "" : "disabled"}>${I("message-circle")}<span class="hide-sm"> WhatsApp</span></button>
      ${compact ? "" : `<button class="icon-btn" data-paynow="${o.id}" title="Marquer le mois en cours comme payé">${I("check")}</button>`}
    </div>
  </div>`;
}
function renderLatePanel() {
  const box = $("#latePanel"); if (!box) return;
  const list = clientRows().filter((r) => r.active).map((r) => ({ o: r.o, info: relanceInfo(r.o) })).filter((x) => x.info)
    .sort((a, b) => b.info.due - a.info.due || b.info.montant - a.info.montant);
  box.hidden = !list.length;
  if (!list.length) return;
  const total = list.reduce((s, x) => s + x.info.montant, 0), nDue = list.filter((x) => x.info.due).length;
  box.innerHTML = `<div class="panel-head"><h3><span>${I("wallet")}</span> Paiements en retard</h3><span class="muted small">${euro(total)} € à récupérer${nDue ? ` · <b class="warn-txt">${nDue} à relancer</b>` : ""}</span></div>
    ${list.map((x) => relanceRowHTML(x.o, x.info)).join("")}
    <p class="muted small" style="margin-top:10px">Le message s'adapte tout seul : 1re relance douce, puis plus ferme. On te propose de relancer au bout de 5 jours sans paiement.</p>`;
}

/* ---------- Vue « Demandes » ---------- */
function allFeed() { return orders.flatMap((o) => [...o.retoursClient.map((r) => ({ ...r, o })), ...o.messages.filter((m) => m.from === "client").map((m) => ({ id: m.id, type: "message", texte: m.texte, at: m.at, lu: m.lu, o }))]).sort((a, b) => b.at - a.at); }
function allTickets() { return orders.flatMap((o) => o.tickets.map((t) => ({ ...t, o }))); }
function unreadCount() { return orders.reduce((s, o) => s + o.retoursClient.filter((r) => !r.lu).length + o.messages.filter((m) => m.from === "client" && !m.lu).length, 0); }
function feedText(r) {
  if (r.type === "validation") return r.decision === "ok" ? `A validé la maquette${r.version ? ` V${r.version}` : ""} ✅` : `Demande des modifs sur la maquette${r.texte ? ` : « ${r.texte} »` : ""}`;
  if (r.type === "contenus") return `A envoyé ses contenus${r.nbFichiers ? ` + ${r.nbFichiers} fichier(s)` : ""}${Object.keys(r.champs || {}).length ? ` (${Object.keys(r.champs).length} rubrique(s))` : ""}`;
  if (r.type === "avis") return `A laissé un avis ${"★".repeat(r.note || 0)}${r.texte ? ` : « ${r.texte} »` : ""}`;
  if (r.type === "message") return `« ${r.texte} »`;
  if (r.type === "paiement") return r.choix === "surplace" ? `Paiera sur place${r.moyen ? ` (${PAY_MOYENS[r.moyen] || r.moyen})` : ""}` : "Indique avoir payé en ligne (à vérifier dans Stripe)";
  if (r.type === "ticket") return `${r.urgence === "urgent" ? "🚨 " : ""}${r.titre}${r.texte ? ` : ${r.texte}` : ""}`;
  return "";
}
function stars(n) { return `<span class="stars">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= n ? "on" : ""}">★</i>`).join("")}</span>`; }
function ticketHTML(t, o, withClient = true) {
  const st = TICKET_ST[t.statut] || TICKET_ST.recu;
  return `<div class="tk ${t.statut} ${t.urgence === "urgent" && t.statut !== "fait" ? "urgent" : ""}">
    <div class="tk-top">
      ${withClient ? `<button class="tk-client" data-open="${o.id}">${avatar(o)}<span><b>${esc(o.client.nom)}</b><small>${esc(o.business.name)}</small></span></button>` : ""}
      <span class="tk-when">${t.urgence === "urgent" ? `<span class="urg">${I("zap")} Urgent</span>` : ""}${ago(new Date(t.at))}</span>
    </div>
    <b class="tk-title">${esc(t.titre)}</b>
    ${t.texte ? `<p class="tk-txt">${esc(t.texte)}</p>` : ""}
    <div class="tk-seg">${Object.entries(TICKET_ST).map(([k, s]) => `<button class="${t.statut === k ? "on" : ""}" style="--c:${s.c}" data-tk="${o.id}|${t.id}|${k}">${I(s.icon)} ${s.label}</button>`).join("")}</div>
    <div class="tk-reply"><input class="inp" id="rep-${esc(t.id)}" maxlength="600" placeholder="Réponse visible par le client (facultatif)" value="${esc(t.reponse || "")}" /><button class="btn btn-ghost btn-sm" data-tk-reply="${o.id}|${t.id}">${I("send")}</button></div>
  </div>`;
}
function avisHTML(o) {
  const a = o.avis; if (!a) return "";
  const stLab = { attente: ["À valider", "warn"], publie: ["Publié sur le site", "ok"], masque: ["Non publié", "none"] }[a.statut] || ["À valider", "warn"];
  return `<div class="av">
    <div class="av-top">${stars(a.note)}<span class="av-st ${stLab[1]}">${stLab[0]}</span></div>
    ${a.texte ? `<p class="av-txt">« ${esc(a.texte)} »</p>` : `<p class="muted small">Pas de commentaire, juste une note.</p>`}
    <small class="muted">${esc(a.nom || firstName(o))} · ${esc(o.business.name)} · ${new Date(a.at).toLocaleDateString("fr-FR")}${a.publier ? "" : " · ⚠️ le client n'a pas accepté la publication"}</small>
    <div class="av-btns">
      ${a.statut !== "publie" ? `<button class="btn btn-primary btn-sm" data-avis="${o.id}|publie" ${a.publier ? "" : "disabled title='Le client n’a pas donné son accord'"}>${I("globe")} Publier sur le site</button>` : `<button class="btn btn-ghost btn-sm" data-avis="${o.id}|masque">${I("eye")} Retirer du site</button>`}
      ${a.statut === "attente" ? `<button class="btn btn-ghost btn-sm" data-avis="${o.id}|masque">Ne pas publier</button>` : ""}
    </div>
  </div>`;
}
function renderRequests() {
  if (!$("#reqKpis")) return;
  const tk = allTickets();
  const open = tk.filter((t) => t.statut !== "fait");
  const avisAtt = orders.filter((o) => o.avis?.statut === "attente");
  const notes = orders.filter((o) => o.avis).map((o) => o.avis.note);
  const moy = notes.length ? (notes.reduce((a, b) => a + b, 0) / notes.length).toFixed(1).replace(".", ",") : "—";
  const urg = open.filter((t) => t.urgence === "urgent").length;
  $("#reqKpis").innerHTML = [
    { c: "#c6ff3d", ic: "bell-ring", l: "Non lus", v: unreadCount(), p: "Retours envoyés par tes clients" },
    { c: "#a78bfa", ic: "wrench", l: "Modifs à faire", v: open.length, p: urg ? `dont ${urg} urgente(s)` : "Demandes en attente ou en cours", warn: urg > 0 },
    { c: "#fbbf24", ic: "star", l: "Note moyenne", v: `${moy}<span>/5</span>`, p: `${notes.length} avis reçu(s)` },
    { c: "#22d3ee", ic: "globe", l: "Avis à valider", v: avisAtt.length, p: "À publier sur ton site" },
  ].map((x) => `<div class="kpi" style="--c:${x.c}"><small><span>${x.l}</span><i class="kpi-ic">${I(x.ic)}</i></small><strong>${x.v}</strong><p class="${x.warn ? "warn" : ""}">${x.p}</p></div>`).join("");

  const feed = allFeed().slice(0, 30);
  $("#markAllRead").hidden = !unreadCount();
  $("#feedList").innerHTML = feed.length ? feed.map((r) => `<div class="feed-row ${r.lu ? "" : "unread"}" data-open="${r.o.id}" data-dtab="client">
      <span class="feed-ic t-${r.type}">${I(RETOUR_ICON[r.type] || "inbox")}</span>
      <div class="prio-main"><b>${!r.lu ? '<span class="new-dot" style="display:inline-block;margin-right:6px"></span>' : ""}${esc(r.o.client.nom)} <em class="feed-type">${RETOUR_LABEL[r.type] || ""}</em></b><small>${esc(feedText(r))}</small></div>
      <span class="age">${ago(new Date(r.at))}</span>
    </div>`).join("") : empty("bell-ring", "Aucun retour pour l'instant.", "Quand un client valide sa maquette, envoie ses contenus, laisse un avis ou demande une modification, ça arrive ici.");

  const f = ui.tkFilter || "ouvertes";
  const tkList = tk.filter((t) => (f === "ouvertes" ? t.statut !== "fait" : f === "faites" ? t.statut === "fait" : true))
    .sort((a, b) => (a.statut === "fait") - (b.statut === "fait") || (b.urgence === "urgent") - (a.urgence === "urgent") || b.at - a.at);
  $("#ticketTabs").innerHTML = [["ouvertes", "À faire", open.length], ["faites", "Faites", tk.length - open.length], ["toutes", "Toutes", tk.length]]
    .map(([id, l, n]) => `<button class="tab ${f === id ? "on" : ""}" data-tkfilter="${id}">${l}<em>${n}</em></button>`).join("");
  $("#ticketList").innerHTML = tkList.length ? `<div class="tk-grid">${tkList.map((t) => ticketHTML(t, t.o)).join("")}</div>` : empty("circle-check", f === "ouvertes" ? "Aucune modification en attente 👌" : "Rien ici.", "Tes clients peuvent demander une modification depuis leur espace (page de suivi).");

  const avisList = orders.filter((o) => o.avis).sort((a, b) => (a.avis.statut !== "attente") - (b.avis.statut !== "attente") || b.avis.at - a.avis.at);
  $("#avisCount").textContent = avisList.length ? `${avisList.filter((o) => o.avis.statut === "publie").length} publié(s) sur le site` : "";
  $("#avisList").innerHTML = avisList.length ? avisList.map((o) => avisHTML(o)).join("") : empty("star", "Aucun avis pour l'instant.", "Dès qu'un site est en ligne, le client peut laisser un avis depuis son espace.");
  renderAvisNfc();
}

/* ---------- Bloc « Espace client » dans la fiche ---------- */
const CHAMP_LABELS = { horaires: "Horaires", prestations: "Prestations & tarifs", presentation: "Présentation", couleurs: "Couleurs / style", reseaux: "Réseaux sociaux", lien: "Lien vers d'autres fichiers", autre: "Autres infos" };
function espaceBoxHTML(o) {
  const has = o.retoursClient.length || o.contenus || o.tickets.length || o.avis || o.validation;
  if (!has) return "";
  const v = o.validation, c = o.contenus;
  const files = ui.files && ui.files.token === o.suivi?.token ? ui.files.list : null;
  return `<div class="box espace-box" id="espaceBox">
    <h4>${I("messages-square")} Envoyé par le client ${o.retoursClient.some((r) => !r.lu) ? `<span class="act-state today">Nouveau</span>` : ""}</h4>
    ${v ? `<div class="es-line ${v.decision}"><span class="es-ic">${I(v.decision === "ok" ? "thumbs-up" : "pen-line")}</span><div><b>${v.decision === "ok" ? "Maquette validée" : "Modifs demandées sur la maquette"}</b><small>${fmtFull(new Date(v.at))}</small>${v.texte ? `<p>${esc(v.texte)}</p>` : ""}</div></div>` : ""}
    ${c ? `<div class="sv-sub">Contenus reçus${c.envois > 1 ? ` (${c.envois} envois)` : ""}</div>
      <dl class="kv kv-wide">${Object.entries(c.champs || {}).map(([k, val]) => `<dt>${CHAMP_LABELS[k] || esc(k)}</dt><dd class="pre">${k === "lien" && /^https?:\/\//.test(val) ? `<a href="${esc(val)}" target="_blank" rel="noopener">${esc(val)}</a>` : esc(val)}</dd>`).join("") || `<dt>—</dt><dd>Seulement des fichiers.</dd>`}</dl>
      ${c.nbFichiers ? (files ? (files.length ? `<div class="gal">${files.map((f) => `<a class="gal-it" href="${esc(f.data)}" download="${esc(f.nom || "image")}" title="Télécharger ${esc(f.nom || "")}"><img src="${esc(f.data)}" alt="" loading="lazy"/><span>${f.role === "logo" ? "Logo" : esc((f.nom || "").slice(0, 18))}</span></a>`).join("")}</div><p class="muted small">Clique sur une image pour la télécharger.</p>` : `<p class="muted small">Aucun fichier trouvé.</p>`) : `<button class="btn btn-ghost btn-sm" data-files>${I("image")} Voir les ${c.nbFichiers} fichier(s) envoyés</button>`) : ""}` : ""}
    ${o.tickets.length ? `<div class="sv-sub">Demandes de modification (${o.tickets.filter((t) => t.statut !== "fait").length} à faire)</div>${[...o.tickets].sort((a, b) => (a.statut === "fait") - (b.statut === "fait") || b.at - a.at).map((t) => ticketHTML(t, o, false)).join("")}` : ""}
    ${o.avis ? `<div class="sv-sub">Avis du client</div>${avisHTML(o)}` : ""}
  </div>`;
}

/* ---------- Actions ---------- */
async function setTicket(oid, tid, patch, msg) {
  const o = orders.find((x) => x.id === oid); if (!o) return;
  const tickets = o.tickets.map((t) => (t.id === tid ? { ...t, ...patch, majLe: Date.now() } : t));
  const t = tickets.find((x) => x.id === tid);
  const data = { tickets };
  if (patch.statut && o.suivi) {
    const lab = { en_cours: "On s'occupe de votre demande 🔧", fait: "Votre modification est faite ✅" }[patch.statut];
    if (lab) data.suivi = { ...o.suivi, updates: [...o.suivi.updates.filter((u) => u.id !== "t" + tid + patch.statut), { id: "t" + tid + patch.statut, type: patch.statut === "fait" ? "launch" : "progress", titre: lab, texte: t.titre, at: Date.now() }] };
  }
  if (patch.statut) data.historique = addHist(o, `Demande « ${t.titre} » → ${TICKET_ST[patch.statut].label}`);
  try { await api.update(oid, data); syncSuivi(o, data); toast(msg); } catch { toast("Impossible de mettre à jour la demande"); }
}
// ---------- Avis cartes NFC (laissés depuis la page de suivi de la carte) ----------
let avisNfc = [];
function onAvisNfc(list) {
  avisNfc = list.sort((a, b) => (a.statut !== "attente") - (b.statut !== "attente") || (b.createdAt || 0) - (a.createdAt || 0));
  if (ui.view === "requests") renderAvisNfc();
  renderInbox();
}
function renderAvisNfc() {
  if (!$("#avisNfcList")) return;
  const pub = avisNfc.filter((a) => a.statut === "publie").length;
  const notes = avisNfc.map((a) => a.note || 0);
  const moy = notes.length ? (notes.reduce((a, b) => a + b, 0) / notes.length).toFixed(1).replace(".", ",") : "";
  $("#avisNfcCount").textContent = avisNfc.length ? `${moy}/5 · ${pub} affiché(s) sur la page cartes NFC` : "";
  const lab = { attente: ["À valider", "warn"], publie: ["Affiché sur la page cartes NFC", "ok"], masque: ["Non affiché", "none"] };
  $("#avisNfcList").innerHTML = avisNfc.length ? `<div class="avn-grid">${avisNfc.map((a) => { const st = lab[a.statut] || lab.attente; return `<div class="av">
    <div class="av-top">${stars(a.note)}<span class="av-st ${st[1]}">${st[0]}</span></div>
    <b class="avn-t">${esc(a.titre || "")}</b>
    ${a.texte ? `<p class="av-txt">« ${esc(a.texte)} »</p>` : ""}
    <small class="muted">${esc(a.nom || "")}${a.commerce && a.commerce !== a.nom ? ` · ${esc(a.commerce)}` : ""} · ${a.createdAt ? new Date(a.createdAt).toLocaleDateString("fr-FR") : ""}${a.publier ? "" : " · ⚠️ le client n'a pas accepté la publication"}</small>
    <div class="av-btns">
      ${a.statut !== "publie" ? `<button class="btn btn-primary btn-sm" data-avn="${esc(a.id)}|publie" ${a.publier ? "" : "disabled title='Le client n’a pas donné son accord'"}>${I("globe")} Afficher sur la page cartes NFC</button>` : `<button class="btn btn-ghost btn-sm" data-avn="${esc(a.id)}|masque">${I("eye")} Retirer de la page</button>`}
      ${a.statut === "attente" ? `<button class="btn btn-ghost btn-sm" data-avn="${esc(a.id)}|masque">Ne pas afficher</button>` : ""}
      <button class="btn btn-ghost btn-sm" data-avn-del="${esc(a.id)}" title="Double-clic pour supprimer">${I("trash-2")} Supprimer</button>
    </div>
  </div>`; }).join("")}</div>` : empty("star", "Aucun avis NFC pour l'instant.", "Le commerçant peut laisser un avis depuis sa page de suivi, une fois sa carte reçue (ou installée par toi).");
}
async function setAvisNfcStatut(id, statut) {
  const a = avisNfc.find((x) => x.id === id); if (!a) return;
  try {
    if (statut === "publie") await api.pubAvisNfc(id, { titre: a.titre || "", texte: a.texte || "", nom: a.nom || a.commerce || "", commerce: a.commerce || "", note: a.note || 5, at: a.createdAt || Date.now() });
    else await api.unpubAvisNfc(id).catch(() => {});
    await api.setAvisNfc(id, { statut });
    toast(statut === "publie" ? "Avis affiché sur la page cartes NFC ⭐" : "Avis retiré de la page cartes NFC");
  } catch (e) { console.error(e); toast("Erreur : vérifie que les nouvelles règles Firestore sont publiées"); }
}
async function setAvisStatut(oid, statut) {
  const o = orders.find((x) => x.id === oid); if (!o?.avis) return;
  try {
    if (statut === "publie") await api.setAvis(o.id, { nom: o.avis.nom || firstName(o), metier: o.business.name, ville: o.client.ville || "", note: o.avis.note, texte: o.avis.texte || "", at: o.avis.at });
    else await api.delAvis(o.id).catch(() => {});
    await api.update(oid, { avis: { ...o.avis, statut } });
    toast(statut === "publie" ? "Avis publié sur ton site ⭐" : "Avis retiré du site");
  } catch (e) { console.error(e); toast("Erreur : vérifie que les nouvelles règles Firestore sont publiées"); }
}
async function markRead(o) {
  const r1 = o.retoursClient.some((r) => !r.lu), m1 = o.messages.some((m) => !m.lu);
  if (!r1 && !m1) return;
  const data = {};
  if (r1) data.retoursClient = o.retoursClient.map((r) => ({ ...r, lu: true }));
  if (m1) data.messages = o.messages.map((m) => ({ ...m, lu: true }));
  try { await api.update(o.id, data); } catch {}
}
document.addEventListener("click", async (e) => {
  const rl = e.target.closest("[data-relance]");
  if (rl) { const [id, canal] = rl.dataset.relance.split("|"); const o = orders.find((x) => x.id === id); if (o) sendRelance(o, canal); return; }
  const tkb = e.target.closest("[data-tk]");
  if (tkb) { const [oid, tid, st] = tkb.dataset.tk.split("|"); setTicket(oid, tid, { statut: st }, `Demande → ${TICKET_ST[st].label}`); if (st === "fait") confetti(); return; }
  const rep = e.target.closest("[data-tk-reply]");
  if (rep) { const [oid, tid] = rep.dataset.tkReply.split("|"); const val = document.getElementById("rep-" + tid)?.value.trim() || ""; setTicket(oid, tid, { reponse: val }, val ? "Réponse envoyée sur la page du client" : "Réponse effacée"); return; }
  const avn = e.target.closest("[data-avn]");
  if (avn) { const [id, st] = avn.dataset.avn.split("|"); setAvisNfcStatut(id, st); return; }
  const avd = e.target.closest("[data-avn-del]");
  if (avd) {
    if (avd.dataset.armed !== "1") { avd.dataset.armed = "1"; avd.innerHTML = `${I("trash-2")} Confirmer ?`; setTimeout(() => { if (avd.isConnected) { avd.dataset.armed = ""; avd.innerHTML = `${I("trash-2")} Supprimer`; } }, 3000); return; }
    const id = avd.dataset.avnDel;
    try { await api.unpubAvisNfc(id).catch(() => {}); await api.delAvisNfc(id); toast("Avis supprimé"); } catch { toast("Impossible de supprimer l'avis"); }
    return;
  }
  const av = e.target.closest("[data-avis]");
  if (av) { const [oid, st] = av.dataset.avis.split("|"); setAvisStatut(oid, st); return; }
  const tf = e.target.closest("[data-tkfilter]");
  if (tf) { ui.tkFilter = tf.dataset.tkfilter; renderRequests(); return; }
  if (e.target.closest("#markAllRead")) { orders.filter((o) => o.retoursClient.some((r) => !r.lu)).forEach(markRead); toast("Tout est marqué comme lu"); return; }
  if (e.target.closest("[data-files]")) {
    const o = orders.find((x) => x.id === ui.openId); if (!o?.suivi?.token) return;
    const b = e.target.closest("[data-files]"); b.disabled = true; b.innerHTML = `${I("loader-circle", "ico spin")} Chargement…`;
    try { const list = await api.listFichiers(o.suivi.token); ui.files = { token: o.suivi.token, list: list.filter((f) => /^data:image\//.test(f.data || "")) }; renderDrawer(); }
    catch (err) { console.error(err); toast("Impossible de charger les fichiers (règles Firestore ?)"); b.disabled = false; }
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.id?.startsWith("rep-")) { e.preventDefault(); e.target.parentElement.querySelector("[data-tk-reply]")?.click(); }
});

/* =========================================================
   V7 — Livraison, fiche en onglets, boîte de réception,
   agenda, versions de maquette, messagerie
   ========================================================= */

/* ---------- Date de livraison ---------- */
function livInfo(o) {
  if (!o.livraison || ["terminee", "annulee"].includes(o.statut)) return null;
  const d = new Date(o.livraison + "T12:00");
  if (isNaN(d)) return null;
  const t0 = new Date(); t0.setHours(12, 0, 0, 0);
  const days = Math.round((d - t0) / 86400000);
  const state = days < 0 ? "late" : days <= 3 ? "soon" : "ok";
  const label = days < 0 ? `${-days} j de retard` : days === 0 ? "Livraison aujourd'hui" : `J-${days}`;
  return { d, days, state, label };
}
function livChip(o) {
  const l = livInfo(o);
  return l ? `<span class="liv-chip ${l.state}" title="Mise en ligne prévue le ${fmtDay(l.d)}">${I("rocket")} ${l.label}</span>` : "";
}
function livBoxHTML(o) {
  if (["terminee", "annulee"].includes(o.statut)) return "";
  const l = livInfo(o);
  return `<div class="box liv-box ${l ? l.state : "none"}">
    <h4>${I("rocket")} Mise en ligne prévue ${l ? `<span class="act-state ${l.state === "late" ? "late" : l.state === "soon" ? "today" : "later"}">${l.label}</span>` : `<span class="act-state none">Pas de date</span>`}</h4>
    ${l ? `<p class="liv-date">${fmtDay(l.d).replace(/^./, (c) => c.toUpperCase())}</p>` : `<p class="muted small" style="margin-bottom:10px">Fixe une date estimée : tu verras le compte à rebours partout, et ton client la verra sur sa page de suivi.</p>`}
    <div class="act-row"><input class="inp" type="date" id="livDate" value="${esc(o.livraison || "")}" /><button class="btn btn-primary btn-sm" data-liv-save>Enregistrer</button></div>
    <div class="presets"><button data-livp="7">Dans 1 semaine</button><button data-livp="14">2 semaines</button><button data-livp="21">3 semaines</button><button data-livp="30">1 mois</button></div>
    <label class="check-inline"><input type="checkbox" id="livShow" ${o.livraisonVisible !== false ? "checked" : ""} /> Afficher cette date au client sur sa page de suivi</label>
    ${o.livraison ? `<button class="link" data-liv-clear style="margin-top:8px">Retirer la date</button>` : ""}
  </div>`;
}
async function setLivraison(o, date, visible = o.livraisonVisible !== false) {
  const data = { livraison: date || "", livraisonVisible: visible };
  const changed = (o.livraison || "") !== (date || "");
  if (changed) data.historique = addHist(o, date ? `Mise en ligne prévue le ${fmtDay(new Date(date + "T12:00"))}` : "Date de mise en ligne retirée");
  if (changed && date && visible && o.suivi) {
    const d = new Date(date + "T12:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    data.suivi = { ...o.suivi, updates: [...o.suivi.updates.filter((u) => u.id !== "liv"), { id: "liv", type: "info", titre: o.livraison ? `Nouvelle date de mise en ligne : ${d} 📅` : `Mise en ligne prévue le ${d} 📅`, texte: "C'est une date estimée : on vous tient au courant ici si quelque chose change.", at: Date.now() }] };
  }
  await api.update(o.id, data);
  syncSuivi(o, data);
}

/* ---------- Versions de maquette ---------- */
function maqVersions(o) {
  const sv = o.suivi || {};
  const list = Array.isArray(sv.maquettes) && sv.maquettes.length ? sv.maquettes : sv.maquetteUrl ? [{ v: 1, url: sv.maquetteUrl, note: "", at: o.etapes.maquette || o.createdAt.getTime() }] : [];
  const vals = o.retoursClient.filter((r) => r.type === "validation");
  return [...list].sort((a, b) => a.v - b.v).map((m, i, arr) => {
    const nextAt = arr[i + 1]?.at || Infinity;
    const r = [...vals].reverse().find((x) => (x.version ? x.version === m.v : x.at >= m.at && x.at < nextAt));
    return { ...m, retour: r ? { decision: r.decision, texte: r.texte || "", at: r.at } : null };
  }).reverse();
}
function maqHTML(o) {
  const list = maqVersions(o);
  const n = list.length ? list[0].v : 0;
  return `<div class="sv-sub">Maquette${n ? ` · ${n} version${n > 1 ? "s" : ""}` : ""}</div>
    ${list.length ? `<div class="maq-list">${list.map((m, i) => `<div class="maq-row ${i === 0 ? "cur" : ""}">
      <span class="maq-v">V${m.v}</span>
      <div class="maq-main"><a href="${esc(m.url)}" target="_blank" rel="noopener">${esc(m.url.replace(/^https?:\/\//, "").slice(0, 46))}</a>
        <small>${new Date(m.at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}${m.note ? ` · ${esc(m.note)}` : ""}</small>
        ${m.retour ? `<span class="maq-ret ${m.retour.decision}">${m.retour.decision === "ok" ? `${I("thumbs-up")} Validée` : `${I("pen-line")} Modifs demandées`}</span>${m.retour.texte ? `<p class="maq-txt">« ${esc(m.retour.texte)} »</p>` : ""}` : i === 0 ? `<span class="maq-ret wait">${I("clock")} En attente de l'avis du client</span>` : ""}
      </div>
    </div>`).join("")}</div>` : ""}
    <input class="inp" id="maqUrl" placeholder="${n ? `Lien de la version ${n + 1}` : "Lien de la maquette"} (https://…)" />
    <input class="inp" id="maqNote" maxlength="200" placeholder="${n ? "Ce qui a changé, ex : logo agrandi, nouvelle photo" : "Petit mot pour le client (facultatif)"}" />
    <button class="btn btn-primary btn-sm btn-block" data-maq-add>${I("upload")} ${n ? `Publier la version ${n + 1}` : "Publier la maquette"}</button>`;
}
async function addMaquette(o) {
  const url = $("#maqUrl").value.trim(), note = $("#maqNote").value.trim();
  if (!/^https?:\/\/\S+\.\S+/.test(url)) { toast("Colle un lien complet (https://…)"); $("#maqUrl").focus(); return; }
  const prev = maqVersions(o).reverse().map(({ retour, ...m }) => m);
  const v = (prev.length ? prev[prev.length - 1].v : 0) + 1;
  const maquettes = [...prev, { v, url, note, at: Date.now() }];
  const suivi = { ...o.suivi, maquettes, maquetteUrl: url, updates: [...o.suivi.updates, { id: "mq" + v, type: "design", titre: v === 1 ? "Votre maquette est prête 🎨" : `Nouvelle version de la maquette (V${v}) 🎨`, texte: note || "Découvrez-la et dites-nous ce que vous en pensez depuis votre page.", at: Date.now() }] };
  const data = { suivi, historique: addHist(o, `Maquette V${v} publiée`) };
  if (!o.etapes.maquette) data.etapes = { ...o.etapes, maquette: Date.now() };
  try { await api.update(o.id, data); syncSuivi(o, data); toast(`Maquette V${v} publiée sur la page du client`); sendClientMail(o, "maquette", { v, note }); }
  catch { toast("Impossible de publier la maquette"); }
}

/* ---------- Messagerie ---------- */
function chatBubbles(o) {
  if (!o.messages.length) return `<div class="chat-empty">${I("messages-square")}<span>Aucun message pour l'instant.${o.suivi?.token ? " Ton client peut t'écrire depuis sa page de suivi." : ""}</span></div>`;
  let lastDay = "";
  return o.messages.map((m) => {
    const d = new Date(m.at), dayK = toDateInput(d);
    const sep = dayK !== lastDay ? `<div class="chat-day">${d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}</div>` : "";
    lastDay = dayK;
    return `${sep}<div class="bubble ${m.from === "client" ? "b-them" : "b-me"}" data-at="${+m.at || 0}">${m.photo && window.LGMAPhoto ? LGMAPhoto.html(m.photo) : m.vocal && window.LGMAVocal ? LGMAVocal.html(m.vocal, m.duree) : `<p>${esc(m.texte)}</p>`}<small>${pad(d.getHours())}:${pad(d.getMinutes())}${m.from === "client" ? ` · ${esc(firstName(o))}` : ""}</small></div>`;
  }).join("");
}
function chatHTML(o) {
  const unread = o.messages.some((m) => m.from === "client" && !m.lu);
  return `<div class="box chat-box" id="chatBox">
    <h4>${I("messages-square")} Conversation ${unread ? `<span class="act-state today">Nouveau</span>` : ""}</h4>
    <div class="chat" id="chatList">${chatBubbles(o)}</div>
    ${o.suivi?.token ? `<div class="chat-in"><textarea class="inp" id="chatInput" rows="1" maxlength="2000" placeholder="Écris à ${esc(firstName(o))}… (Entrée pour envoyer)"></textarea><button class="btn btn-primary btn-sm" data-chat-send title="Envoyer">${I("send")}</button></div>
      <p class="muted small" style="margin-top:6px">Ton message s'affiche en direct sur sa page de suivi (onglet Messages).</p>` : `<p class="muted small" style="margin-top:10px">Crée la page de suivi (onglet <b>Suivi</b>) pour que ton client puisse t'écrire ici.</p>`}
  </div>`;
}
async function sendChat(o) {
  const inp = $("#chatInput"); const texte = inp.value.trim();
  if (!texte) return;
  inp.value = ""; inp.blur();
  const messages = [...o.messages, { id: "m" + Date.now(), from: "lgma", texte, at: Date.now(), lu: true }].slice(-300);
  try { await api.update(o.id, { messages }); syncSuivi(o, { messages }); }
  catch { inp.value = texte; toast("Message non envoyé"); }
}

/* ---------- Fiche en onglets ---------- */
const DTABS = [["projet", "Projet", "hammer"], ["client", "Client", "user-round"], ["suivi", "Suivi", "eye"], ["argent", "Argent", "wallet"]];
function dtabDots(o) {
  const a = actionInfo(o), l = livInfo(o);
  return {
    projet: (a && a.state !== "later") || (l && l.state === "late"),
    client: o.retoursClient.some((r) => !r.lu) || o.messages.some((m) => m.from === "client" && !m.lu) || o.tickets.some((t) => t.statut === "recu"),
    suivi: false,
    argent: (o.statut === "terminee" && !!relanceInfo(o)) || (!isPaid(o) && o.statut !== "annulee" && maqValidee(o) && (!!payOf(o).declareAt || payOf(o).choix === "surplace" || !payOf(o).lien)),
  };
}
function dtabsHTML(o) {
  const dots = dtabDots(o);
  return `<div class="dtabs">${DTABS.map(([id, l, ic]) => `<button class="${(ui.dtab || "projet") === id ? "on" : ""}" data-dtab="${id}">${I(ic)}<span>${l}</span>${dots[id] ? `<i class="dt-dot"></i>` : ""}</button>`).join("")}</div>`;
}
function switchDtab(tab) {
  ui.dtab = tab;
  $$("#drawerPanel .dtabs button").forEach((b) => b.classList.toggle("on", b.dataset.dtab === tab));
  $$("#drawerPanel .dpane").forEach((p) => (p.hidden = p.dataset.pane !== tab));
  const body = $("#drawerPanel .d-body"); if (body) body.scrollTop = 0;
  if (tab === "client") {
    const o = orders.find((x) => x.id === ui.openId);
    if (o) setTimeout(() => markRead(orders.find((x) => x.id === o.id) || o), 1200);
    const cl = $("#chatList"); if (cl) cl.scrollTop = cl.scrollHeight;
  }
}

$("#drawerPanel").addEventListener("click", (e) => {
  const o = orders.find((x) => x.id === ui.openId);
  const tb = e.target.closest("[data-dtab]");
  if (tb && e.currentTarget.contains(tb) && tb.closest(".dtabs")) { switchDtab(tb.dataset.dtab); return; }
  if (!o) return;
  if (e.target.closest("[data-chat-send]")) { sendChat(o); return; }
  if (e.target.closest("[data-maq-add]")) { addMaquette(o); return; }
  const lp = e.target.closest("[data-livp]");
  if (lp) { const d = new Date(); d.setDate(d.getDate() + +lp.dataset.livp); $("#livDate").value = toDateInput(d); return; }
  if (e.target.closest("[data-liv-save]")) {
    const v = $("#livDate").value;
    if (!v) { toast("Choisis une date"); return; }
    setLivraison(o, v, $("#livShow").checked).then(() => toast("Date de mise en ligne enregistrée")).catch(() => toast("Impossible d'enregistrer la date"));
    return;
  }
  if (e.target.closest("[data-liv-clear]")) { setLivraison(o, "", $("#livShow").checked).then(() => toast("Date retirée")).catch(() => {}); return; }
});
$("#drawerPanel").addEventListener("click", async (e) => {
  const f = e.target.closest("[data-fact]"); if (!f) return;
  const o = orders.find((x) => x.id === ui.openId); if (!o || o.facturation === f.dataset.fact) return;
  const an = f.dataset.fact === "annuel";
  try {
    await api.update(o.id, { facturation: f.dataset.fact, historique: addHist(o, an ? `Passage au paiement annuel (−15 %) : ${euro(prixAnnuel(o))} €/an` : `Passage au paiement mensuel : ${euro(o.total)} €/mois`) });
    toast(an ? `Paiement annuel : ${euro(prixAnnuel(o))} € par an` : `Paiement mensuel : ${euro(o.total)} € par mois`);
  } catch { toast("Impossible de changer le mode de paiement"); }
});
$("#drawerPanel").addEventListener("change", (e) => {
  if (e.target.id !== "livShow") return;
  const o = orders.find((x) => x.id === ui.openId);
  if (o && o.livraison) api.update(o.id, { livraisonVisible: e.target.checked }).then(() => toast(e.target.checked ? "Date visible par le client" : "Date cachée au client")).catch(() => {});
});
$("#drawerPanel").addEventListener("keydown", (e) => {
  if (e.target.id === "chatInput" && e.key === "Enter" && !e.shiftKey) { e.preventDefault(); const o = orders.find((x) => x.id === ui.openId); if (o) sendChat(o); }
});
$("#drawerPanel").addEventListener("input", (e) => {
  if (e.target.id === "chatInput") { e.target.style.height = "auto"; e.target.style.height = Math.min(140, e.target.scrollHeight) + "px"; }
});

/* ---------- Boîte de réception ---------- */
let inboxDis = {};
try { inboxDis = JSON.parse(localStorage.getItem("lgma_inbox_dis") || "{}"); } catch {}
function saveDis() {
  const lim = Date.now() - 60 * 86400000;
  Object.keys(inboxDis).forEach((k) => inboxDis[k] < lim && delete inboxDis[k]);
  try { localStorage.setItem("lgma_inbox_dis", JSON.stringify(inboxDis)); } catch {}
}
const RET_COLOR = { validation: "#f472b6", contenus: "#22d3ee", avis: "#fbbf24", ticket: "#a78bfa" };
function inboxItems(all = false) {
  const out = [];
  orders.forEach((o) => {
    const name = o.client.nom;
    const a = actionInfo(o);
    if (a && a.state === "late") out.push({ key: `act:${o.id}:${o.actionDate}`, p: 0, ic: "alarm-clock", c: "#f87171", t: `En retard : ${a.label}`, s: `${name} · ${fmtWhen(a.d)}`, o, tab: "projet", done: true });
    else if (a && a.state === "today") out.push({ key: `act:${o.id}:${o.actionDate}`, p: 1, ic: "calendar-check", c: "#c6ff3d", t: a.label, s: `${name} · ${fmtWhen(a.d)}`, o, tab: "projet", done: true });
    if (o.statut === "nouvelle" && !o.vu) out.push({ key: `new:${o.id}`, p: 1, ic: "inbox", c: "#c6ff3d", t: `Nouvelle commande : ${name}`, s: `${o.business.name} · ${priceTxt(o)}${isAnnual(o) ? " (annuel)" : ""} · ${ago(o.createdAt)}`, o, tab: "client" });
    else if (o.statut === "nouvelle" && !a && Date.now() - o.createdAt > 86400000) out.push({ key: `call:${o.id}`, p: 2, ic: "phone", c: "#fbbf24", t: `À contacter : ${name}`, s: `Commande reçue ${ago(o.createdAt)}, personne ne l'a encore appelé`, o, tab: "client" });
    const um = o.messages.filter((m) => m.from === "client" && !m.lu);
    if (um.length) out.push({ key: `msg:${um[um.length - 1].id}`, p: 1, ic: "message-circle", c: "#22d3ee", t: `${firstName(o)} t'a écrit${um.length > 1 ? ` (${um.length} messages)` : ""}`, s: `« ${um[um.length - 1].texte.slice(0, 100)} »`, o, tab: "client" });
    o.retoursClient.filter((r) => !r.lu).forEach((r) => out.push({ key: `ret:${r.id}`, p: r.type === "ticket" && r.urgence === "urgent" ? 0 : 1, ic: RETOUR_ICON[r.type] || "inbox", c: RET_COLOR[r.type] || "#a78bfa", t: `${name} · ${RETOUR_LABEL[r.type] || "Retour"}`, s: feedText(r), o, tab: "client" }));
    const l = livInfo(o);
    if (l && l.state === "late") out.push({ key: `liv:${o.id}:${o.livraison}`, p: 0, ic: "rocket", c: "#f87171", t: `Livraison en retard : ${name}`, s: `Prévue le ${fmtDay(l.d)} · ${l.label}`, o, tab: "projet" });
    else if (l && l.days <= 3) out.push({ key: `liv:${o.id}:${o.livraison}`, p: 2, ic: "rocket", c: "#fbbf24", t: `${l.days === 0 ? "Mise en ligne aujourd'hui" : `Mise en ligne dans ${l.days} j`} : ${name}`, s: `Prévue le ${fmtDay(l.d)}`, o, tab: "projet" });
    if (o.statut === "terminee") { const ri = relanceInfo(o); if (ri && ri.due) out.push({ key: `pay:${o.id}:${ri.count}:${ri.late.length}`, p: 1, ic: "wallet", c: "#f87171", t: `Paiement en retard : ${name}`, s: `${euro(ri.montant)} € dus · ${RELANCE_LABEL[ri.niveau]} à envoyer`, o, tab: "argent", relance: true }); }
  });
  if (typeof chatInboxItems === "function") out.push(...chatInboxItems());
  if (typeof nfcChatInboxItems === "function") out.push(...nfcChatInboxItems());
  if (typeof venteInboxItems === "function") out.push(...venteInboxItems());
  avisNfc.filter((a) => a.statut === "attente").forEach((a) => out.push({ key: `avisnfc:${a.id}`, p: 2, ic: "star", c: "#fbbf24", t: `Avis carte NFC ${a.note}/5 : ${a.commerce || a.nom}`, s: `« ${a.titre} »`, goto: "requests" }));
  if (typeof journalInboxItems === "function") out.push(...journalInboxItems());
  out.push(...payInboxItems());
  return out.filter((x) => all || !inboxDis[x.key]).sort((a, b) => a.p - b.p);
}
function inboxRowHTML(x) {
  return `<div class="ibx ${x.p === 0 ? "urgent" : ""}" ${x.journal ? `data-goto="journal"` : x.goto ? `data-goto="${x.goto}"` : x.vente ? `data-vente-go="${x.vente}"` : x.nchat ? `data-nchat="${x.nchat}"` : x.chat ? `data-chat="${x.chat}"` : `data-open="${x.o.id}" data-dtab="${x.tab}"`}>
    <span class="ibx-ic" style="--c:${x.c}">${I(x.ic)}</span>
    <div class="prio-main"><b>${esc(x.t)}</b><small>${esc(x.s)}</small></div>
    <div class="ibx-btns">
      ${x.done && x.o ? `<button class="icon-btn" data-done="${x.o.id}" title="C'est fait">${I("check")}</button>` : ""}
      ${x.relance && x.o && x.o.client.email ? `<button class="icon-btn" data-relance="${x.o.id}|mail" title="Relancer par e-mail">${I("mail")}</button>` : ""}
      <button class="icon-btn ibx-x" data-dismiss="${esc(x.key)}" title="Masquer">${I("x")}</button>
    </div>
  </div>`;
}
function renderInbox() {
  const items = inboxItems();
  const b = $("#bellBadge"); if (b) { b.textContent = items.length > 9 ? "9+" : items.length || ""; b.classList.toggle("hot", items.some((x) => x.p === 0)); }
  const pop = $("#inboxPop");
  if (pop && !pop.hidden) {
    $("#inboxList").innerHTML = items.length ? items.map(inboxRowHTML).join("") : `<div class="ibx-empty">${I("party-popper")}<b>Tout est à jour !</b><span>Rien ne demande ton attention pour l'instant.</span></div>`;
    $("#inboxClear").hidden = !items.length;
  }
}
function toggleInbox(force) {
  const pop = $("#inboxPop");
  pop.hidden = force != null ? !force : !pop.hidden;
  $("#bellBtn").classList.toggle("on", !pop.hidden);
  if (!pop.hidden) renderInbox();
}

/* ---------- Accueil : ta journée ---------- */
function renderToday() {
  if (!$("#todayHero")) return;
  const items = inboxItems();
  const h = new Date().getHours();
  const hello = h < 5 ? "Bonne nuit" : h < 12 ? "Bonjour" : h < 18 ? "Bon après-midi" : "Bonsoir";
  const nUrg = items.filter((x) => x.p === 0).length;
  const nNew = orders.filter((o) => o.statut === "nouvelle" && !o.vu).length;
  const wk = new Date(); wk.setDate(wk.getDate() + 7);
  const nLiv = orders.filter((o) => { const l = livInfo(o); return l && l.d <= wk; }).length;
  const date = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  $("#todayHero").innerHTML = `<div>
      <small class="th-date">${date.replace(/^./, (c) => c.toUpperCase())}</small>
      <h2>${hello} 👋</h2>
      <p>${items.length ? `Tu as <b>${items.length} chose${items.length > 1 ? "s" : ""}</b> à regarder aujourd'hui.` : "Tout est à jour, profite 😎"}</p>
    </div>
    <div class="th-chips">
      ${nUrg ? `<span class="th-chip red">${I("alarm-clock")} ${nUrg} urgent${nUrg > 1 ? "s" : ""}</span>` : ""}
      ${nNew ? `<span class="th-chip lime" data-goto="list" data-tab="nouvelle">${I("inbox")} ${nNew} nouvelle${nNew > 1 ? "s" : ""} commande${nNew > 1 ? "s" : ""}</span>` : ""}
      ${nLiv ? `<span class="th-chip amber" data-goto="agenda">${I("rocket")} ${nLiv} livraison${nLiv > 1 ? "s" : ""} cette semaine</span>` : ""}
    </div>`;
  $("#dayCount").textContent = items.length ? `${items.length} élément${items.length > 1 ? "s" : ""}` : "";
  $("#dayList").innerHTML = items.length ? items.slice(0, 8).map(inboxRowHTML).join("") + (items.length > 8 ? `<button class="link" data-inbox-open style="margin-top:10px">Voir les ${items.length - 8} autres →</button>` : "")
    : empty("party-popper", "Rien à faire pour l'instant !", "Les actions du jour, nouvelles commandes, messages clients et retards apparaîtront ici.");

  // Cette semaine
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  const t7 = new Date(t0.getTime() + 7 * 86400000);
  const ev = agendaEvents(t0, t7);
  $("#weekStrip").innerHTML = [...Array(7)].map((_, i) => {
    const d = new Date(t0.getTime() + i * 86400000);
    const list = ev.filter((x) => toDateInput(x.d) === toDateInput(d));
    return `<div class="wk-day ${i === 0 ? "today" : ""}" data-goto="agenda">
      <div class="wk-h"><span>${d.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "")}</span><b>${d.getDate()}</b></div>
      ${list.slice(0, 3).map((x) => `<div class="ag-ev t-${x.type} ${x.state || ""}"><i></i><span>${esc(firstName(x.o))}</span></div>`).join("")}
      ${list.length > 3 ? `<small class="wk-more">+${list.length - 3}</small>` : !list.length ? `<small class="wk-none">—</small>` : ""}
    </div>`;
  }).join("");
}

/* ---------- Agenda ---------- */
function agendaEvents(from, to) {
  const ev = [];
  orders.forEach((o) => {
    const a = actionInfo(o);
    if (a?.d && a.d >= from && a.d < to) ev.push({ d: a.d, type: "action", t: a.label, o, drag: true, state: a.state, time: `${pad(a.d.getHours())}h${a.d.getMinutes() ? pad(a.d.getMinutes()) : ""}`, tab: "projet" });
    if (o.livraison && !["terminee", "annulee"].includes(o.statut)) {
      const d = new Date(o.livraison + "T09:00");
      if (d >= from && d < to) ev.push({ d, type: "livraison", t: "Mise en ligne prévue", o, drag: true, state: livInfo(o)?.state, tab: "projet" });
    }
    if (o.etapes.enligne) { const d = new Date(o.etapes.enligne); if (d >= from && d < to) ev.push({ d, type: "enligne", t: "Site mis en ligne 🎉", o, tab: "projet" }); }
    if (o.statut === "terminee") {
      const abo = aboOf(o);
      let k = monthKey(from); const end = monthKey(new Date(to.getTime() - 1));
      while (k <= end) {
        const st = monthState(abo, k);
        if (st !== "na" && st !== "inclus" && isDueMonth(abo, k)) { const d = dueDate(abo, k); if (d >= from && d < to) ev.push({ d, type: "paiement", t: `Paiement ${euro(payAmount(o))} €${abo.annuel ? " (annuel)" : ""} · ${st === "paye" ? "payé" : st === "retard" ? "en retard" : "à venir"}`, o, state: st, tab: "argent" }); }
        k = addMonths(k, 1);
      }
    }
  });
  return ev.sort((a, b) => a.d - b.d);
}
const AG_TYPES = { action: "Actions", livraison: "Mises en ligne prévues", paiement: "Paiements", enligne: "Sites mis en ligne" };
function agEvHTML(x, full = false) {
  return `<div class="ag-ev t-${x.type} ${x.state || ""}" ${x.drag ? `draggable="true" data-drag="${x.type}|${x.o.id}"` : ""} data-open="${x.o.id}" data-dtab="${x.tab}" title="${esc(`${x.o.client.nom} · ${x.t}`)}">
    <i></i><span>${x.time ? `<em>${x.time}</em> ` : ""}${full ? `<b>${esc(x.o.client.nom)}</b> · ${esc(x.t)}` : esc(firstName(x.o))}</span>
  </div>`;
}
function renderAgenda() {
  if (!$("#agBody")) return;
  if (!ui.agMonth) { const d = new Date(); ui.agMonth = new Date(d.getFullYear(), d.getMonth(), 1); }
  if (!ui.agMode) ui.agMode = innerWidth < 760 ? "liste" : "mois";
  const m0 = ui.agMonth, m1 = new Date(m0.getFullYear(), m0.getMonth() + 1, 1);
  $("#agTitle").textContent = m0.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }).replace(/^./, (c) => c.toUpperCase());
  $("#agModes").innerHTML = [["mois", "Mois"], ["liste", "Liste"]].map(([id, l]) => `<button class="tab ${ui.agMode === id ? "on" : ""}" data-agmode="${id}">${l}</button>`).join("");
  const todayK = toDateInput(new Date());
  if (ui.agMode === "mois") {
    const start = new Date(m0); start.setDate(1 - ((m0.getDay() + 6) % 7));
    const weeks = Math.ceil((((m0.getDay() + 6) % 7) + new Date(m0.getFullYear(), m0.getMonth() + 1, 0).getDate()) / 7);
    const end = new Date(start.getTime()); end.setDate(start.getDate() + weeks * 7);
    const ev = agendaEvents(start, end);
    const byDay = {}; ev.forEach((x) => (byDay[toDateInput(x.d)] ||= []).push(x));
    $("#agBody").innerHTML = `<div class="ag-grid">
      ${["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((d) => `<div class="ag-dow">${d}</div>`).join("")}
      ${[...Array(weeks * 7)].map((_, i) => {
        const d = new Date(start); d.setDate(start.getDate() + i);
        const k = toDateInput(d), list = byDay[k] || [];
        return `<div class="ag-cell ${d.getMonth() !== m0.getMonth() ? "out" : ""} ${k === todayK ? "today" : ""} ${ui.agDay === k ? "sel" : ""}" data-day="${k}">
          <span class="ag-n">${d.getDate()}</span>
          ${list.slice(0, 3).map((x) => agEvHTML(x)).join("")}
          ${list.length > 3 ? `<button class="ag-more" data-agday="${k}">+${list.length - 3} autre${list.length > 4 ? "s" : ""}</button>` : ""}
        </div>`;
      }).join("")}
    </div>
    <p class="muted small" style="margin-top:10px">${I("grip-vertical")} Glisse une action ou une date de mise en ligne sur un autre jour pour la déplacer. Clique sur un jour pour voir le détail.</p>`;
    const dayPanel = $("#agDay");
    if (ui.agDay) {
      const list = byDay[ui.agDay] || agendaEvents(new Date(ui.agDay + "T00:00"), new Date(new Date(ui.agDay + "T00:00").getTime() + 86400000));
      dayPanel.hidden = false;
      dayPanel.innerHTML = `<div class="panel-head"><h3><span>${I("calendar-days")}</span> ${new Date(ui.agDay + "T12:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase())}</h3><button class="icon-btn" data-agday-close>${I("x")}</button></div>
        ${list.length ? `<div class="ag-list">${list.map((x) => agEvHTML(x, true)).join("")}</div>` : `<p class="muted small">Rien de prévu ce jour-là.</p>`}`;
    } else dayPanel.hidden = true;
  } else {
    $("#agDay").hidden = true;
    const ev = agendaEvents(m0, m1);
    const byDay = {}; ev.forEach((x) => (byDay[toDateInput(x.d)] ||= []).push(x));
    const days = Object.keys(byDay).sort();
    $("#agBody").innerHTML = days.length ? days.map((k) => {
      const d = new Date(k + "T12:00");
      return `<div class="ag-lday ${k === todayK ? "today" : ""} ${k < todayK ? "past" : ""}">
        <div class="ag-lh"><b>${d.getDate()}</b><span>${d.toLocaleDateString("fr-FR", { weekday: "long" })}${k === todayK ? " · aujourd'hui" : ""}</span></div>
        <div class="ag-list">${byDay[k].map((x) => agEvHTML(x, true)).join("")}</div>
      </div>`;
    }).join("") : empty("calendar-days", "Rien de prévu ce mois-ci.", "Ajoute une prochaine action ou une date de mise en ligne dans la fiche d'une commande.");
    const t = $("#agBody .ag-lday.today") || $("#agBody .ag-lday:not(.past)");
    if (t && ui.agScroll !== monthKey(m0)) { ui.agScroll = monthKey(m0); setTimeout(() => t.scrollIntoView({ block: "center" }), 50); }
  }
}
document.addEventListener("click", (e) => {
  const nav = e.target.closest("[data-agnav]");
  if (nav) { const n = +nav.dataset.agnav; const d = ui.agMonth || new Date(); ui.agMonth = n === 0 ? new Date(new Date().getFullYear(), new Date().getMonth(), 1) : new Date(d.getFullYear(), d.getMonth() + n, 1); ui.agDay = null; renderAgenda(); return; }
  const md = e.target.closest("[data-agmode]");
  if (md) { ui.agMode = md.dataset.agmode; renderAgenda(); return; }
  if (e.target.closest("[data-agday-close]")) { ui.agDay = null; renderAgenda(); return; }
  const more = e.target.closest("[data-agday]");
  if (more) { ui.agDay = more.dataset.agday; renderAgenda(); $("#agDay").scrollIntoView({ behavior: "smooth", block: "nearest" }); return; }
  const cell = e.target.closest(".ag-cell");
  if (cell && !e.target.closest(".ag-ev")) { ui.agDay = ui.agDay === cell.dataset.day ? null : cell.dataset.day; renderAgenda(); return; }
  if (e.target.closest("#bellBtn")) { toggleInbox(); return; }
  if (e.target.closest("[data-inbox-open]")) { toggleInbox(true); return; }
  const dis = e.target.closest("[data-dismiss]");
  if (dis) { inboxDis[dis.dataset.dismiss] = Date.now(); saveDis(); renderInbox(); renderToday(); return; }
  if (e.target.closest("#inboxClear")) { inboxItems().forEach((x) => (inboxDis[x.key] = Date.now())); saveDis(); renderInbox(); renderToday(); toast("Boîte de réception vidée"); return; }
  const pop = $("#inboxPop");
  if (pop && !pop.hidden && !e.target.closest("#inboxPop")) toggleInbox(false);
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#inboxPop") && !$("#inboxPop").hidden) toggleInbox(false); });
// Glisser-déposer dans l'agenda
document.addEventListener("dragstart", (e) => {
  const ev = e.target.closest?.("[data-drag]"); if (!ev) return;
  e.dataTransfer.setData("text/plain", ev.dataset.drag); e.dataTransfer.effectAllowed = "move";
  ev.classList.add("dragging");
});
document.addEventListener("dragend", (e) => { e.target.closest?.("[data-drag]")?.classList.remove("dragging"); $$(".ag-cell.over").forEach((c) => c.classList.remove("over")); });
document.addEventListener("dragover", (e) => { const c = e.target.closest?.(".ag-cell"); if (!c) return; e.preventDefault(); $$(".ag-cell.over").forEach((x) => x !== c && x.classList.remove("over")); c.classList.add("over"); });
document.addEventListener("drop", async (e) => {
  const c = e.target.closest?.(".ag-cell"); if (!c) return;
  e.preventDefault(); c.classList.remove("over");
  const [type, id] = (e.dataTransfer.getData("text/plain") || "").split("|");
  const o = orders.find((x) => x.id === id); if (!o) return;
  const day = c.dataset.day;
  try {
    if (type === "action") {
      const old = actionInfo(o)?.d || new Date(); const nd = new Date(day + "T00:00"); nd.setHours(old.getHours(), old.getMinutes());
      await api.update(o.id, { actionDate: toInput(nd) });
      toast(`Action déplacée au ${nd.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}`);
    } else if (type === "livraison") {
      await setLivraison(o, day);
      toast(`Mise en ligne déplacée au ${new Date(day + "T12:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`);
    }
  } catch { toast("Impossible de déplacer"); }
});

/* =========================================================
   CHAT DU SITE — conversations des visiteurs (remplace Crisp)
   ========================================================= */
let siteChats = [], chatsLoaded = false, chatMsgs = [];
const chatSeenMaj = {};
const fmtChatCode = (c) => (c ? `${c.slice(0, 4)}-${c.slice(4)}` : "");
function onChats(list) {
  if (chatsLoaded) {
    list.forEach((c) => {
      const before = chatSeenMaj[c.id];
      if (c.lastFrom === "visiteur" && c.nonLuAdmin && (!before || c.majLe > before) && ui.chatId !== c.id) { toast(`💬 Chat site · ${c.nom} : ${(c.preview || "").slice(0, 60)}`); ding(); }
    });
  }
  list.forEach((c) => (chatSeenMaj[c.id] = c.majLe));
  siteChats = list; chatsLoaded = true;
  const unread = list.filter((c) => c.nonLuAdmin && !c.archive).length;
  const bdg = $("#badgeChat"); if (bdg) bdg.textContent = unread || "";
  renderInbox();
  if (ui.view === "overview") renderToday();
  if (ui.view === "chat") renderSiteChat();
}
function chatInboxItems() {
  return siteChats.filter((c) => c.nonLuAdmin && !c.archive).map((c) => ({ key: `chat:${c.id}:${c.majLe}`, p: 1, ic: "messages-square", c: "#22d3ee", t: `Chat du site : ${c.nom}`, s: `« ${(c.preview || "").slice(0, 100)} »`, chat: c.id }));
}
function selectChat(id) {
  if (ui.chatUnsub) { ui.chatUnsub(); ui.chatUnsub = null; }
  ui.chatId = id; chatMsgs = []; ui.cvRendered = null;
  if (id) {
    ui.chatUnsub = api.listenChatMsgs(id, (msgs) => { chatMsgs = msgs; if (ui.view === "chat" && ui.chatId === id) { renderChatMsgs(); markChatRead(id); } });
    markChatRead(id);
  }
  renderSiteChat();
}
function markChatRead(id) {
  const c = siteChats.find((x) => x.id === id);
  if (c && c.nonLuAdmin) api.markChatRead(id).catch(() => {});
}
function chatRowHTML(c) {
  const ini = (c.nom || "?").trim()[0]?.toUpperCase() || "?";
  return `<button class="cv-row ${ui.chatId === c.id ? "on" : ""} ${c.nonLuAdmin ? "unread" : ""}" data-chatsel="${c.id}">
    <span class="cv-av">${esc(ini)}</span>
    <span class="cv-main"><b>${esc(c.nom)}${c.commande ? ` <em class="cv-tag">Commande</em>` : ""}</b><small>${c.lastFrom === "lgma" ? "Vous : " : ""}${esc(c.preview || "")}</small></span>
    <span class="cv-side"><small>${c.majLe ? ago(new Date(c.majLe)) : ""}</small>${c.nonLuAdmin ? `<i class="cv-dot"></i>` : ""}</span>
  </button>`;
}
function renderSiteChat() {
  if (!$("#cvList")) return;
  const f = ui.cvFilter || "actives";
  const list = siteChats.filter((c) => (f === "archives" ? c.archive : !c.archive));
  const nAct = siteChats.filter((c) => !c.archive).length, nArc = siteChats.length - nAct;
  $("#cvTabs").innerHTML = [["actives", "Conversations", nAct], ["archives", "Archivées", nArc]].map(([id, l, n]) => `<button class="tab ${f === id ? "on" : ""}" data-cvfilter="${id}">${l}<em>${n}</em></button>`).join("");
  $("#cvList").innerHTML = !chatsLoaded ? `<div class="sk-row"><div class="sk sk-ic"></div><div class="sk-lines"><div class="sk sk-l1"></div><div class="sk sk-l2"></div></div></div>`.repeat(4)
    : list.length ? list.map(chatRowHTML).join("") : empty("messages-square", f === "archives" ? "Aucune conversation archivée." : "Aucune conversation pour l'instant.", "Quand un visiteur clique sur « Support » sur ton site et t'écrit, sa conversation arrive ici.");
  $("#chatWrap").classList.toggle("has-sel", !!ui.chatId);
  const c = siteChats.find((x) => x.id === ui.chatId);
  const th = $("#cvThread");
  if (!c) { th.innerHTML = `<div class="cv-empty">${I("messages-square")}<b>Choisis une conversation</b><span>Les visiteurs de ton site t'écrivent depuis le bouton « Support ».</span></div>`; ui.cvRendered = null; return; }
  if (ui.cvRendered !== c.id) {
    th.innerHTML = `<div class="cv-head" id="cvHead"></div><div class="cv-msgs" id="cvMsgs"></div>
      <div class="cv-in"><textarea class="inp" id="cvInput" rows="1" maxlength="1900" placeholder="Répondre à ${esc(c.nom)}… (Entrée pour envoyer)"></textarea><button class="btn btn-primary btn-sm" data-cvsend title="Envoyer">${I("send")}</button></div>
      <p class="muted small cv-hint">${I("info")} Ta réponse s'affiche en direct dans le chat du visiteur. S'il a quitté le site, utilise « Répondre par e-mail ».</p>`;
    ui.cvRendered = c.id;
    renderChatMsgs();
  }
  const lastQ = [...chatMsgs].reverse().find((m) => m.from === "visiteur");
  const mail = `mailto:${encodeURIComponent(c.email || "")}?subject=${encodeURIComponent("Votre question à LGMA")}&body=${encodeURIComponent(`Bonjour ${c.nom},\n\n\n\n${lastQ ? `Votre message :\n« ${lastQ.texte} »\n\n` : ""}Vous pouvez aussi reprendre notre conversation sur ${COMPANY.site || "notre site"} (bouton Support) avec votre code : ${fmtChatCode(c.id)}\n\n${COMPANY.nom || "LGMA"}`)}`;
  $("#cvHead").innerHTML = `
    <button class="icon-btn cv-back" data-cvback title="Retour">${I("chevron-left")}</button>
    <span class="cv-av big">${esc((c.nom || "?").trim()[0]?.toUpperCase() || "?")}</span>
    <div class="cv-who"><b>${esc(c.nom)}</b>
      <small>${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ""}${c.tel ? ` · <a href="tel:${esc(c.tel.replace(/[^\d+]/g, ""))}">${esc(c.tel)}</a>` : ""}</small>
      <small class="muted">Code ${fmtChatCode(c.id)} · depuis ${c.createdAt ? fmtDay(new Date(c.createdAt)) : "—"}</small></div>
    <div class="cv-acts">
      ${c.email ? `<a class="btn btn-ghost btn-sm" href="${esc(mail)}">${I("mail")}<span class="hide-sm"> Répondre par e-mail</span></a>` : ""}
      <button class="btn btn-ghost btn-sm" data-cvorder title="Créer une commande pour ce visiteur">${I("plus")}<span class="hide-sm"> Commande</span></button>
      <button class="icon-btn" data-cvarchive title="${c.archive ? "Désarchiver" : "Archiver"}">${I(c.archive ? "inbox" : "archive")}</button>
      <button class="icon-btn" data-cvdel title="Supprimer">${I("trash-2")}</button>
    </div>`;
}
function renderChatMsgs() {
  const box = $("#cvMsgs"); if (!box) return;
  const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  let lastDay = "";
  const firstIdx = chatMsgs.findIndex((m) => m.from === "visiteur");
  box.innerHTML = chatMsgs.length ? chatMsgs.map((m, i) => {
    const d = new Date(m.at), k = toDateInput(d);
    const sep = k !== lastDay ? `<div class="chat-day">${d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}</div>` : "";
    lastDay = k;
    return `${sep}<div class="bubble ${m.from === "visiteur" ? "b-them" : "b-me"}"><p>${esc(m.texte)}</p><small>${pad(d.getHours())}:${pad(d.getMinutes())}</small></div>${i === firstIdx ? `<div class="bubble b-me b-auto"><p>Merci d'avoir contacté l'assistance LGMA 👋 Votre message est bien reçu, on vous répond très rapidement ici.</p><small>${pad(d.getHours())}:${pad(d.getMinutes())} · Message automatique</small></div>` : ""}`;
  }).join("") : `<div class="chat-empty">${I("loader-circle", "ico spin")}<span>Chargement…</span></div>`;
  if (atEnd || !box.dataset.init) { box.scrollTop = box.scrollHeight; box.dataset.init = "1"; }
}
async function sendSiteChat() {
  const inp = $("#cvInput"); const texte = inp.value.trim(); const id = ui.chatId;
  if (!texte || !id) return;
  inp.value = ""; inp.style.height = "";
  try { await api.sendChat(id, texte); } catch (e) { console.error(e); inp.value = texte; toast("Message non envoyé (règles Firestore ?)"); }
}
document.addEventListener("click", async (e) => {
  const sel = e.target.closest("[data-chatsel]");
  if (sel) { selectChat(sel.dataset.chatsel); return; }
  const go = e.target.closest("[data-chat]");
  if (go && !e.target.closest("button:not([data-chat])")) { if ($("#inboxPop") && !$("#inboxPop").hidden) toggleInbox(false); setView("chat"); selectChat(go.dataset.chat); return; }
  const fl = e.target.closest("[data-cvfilter]");
  if (fl) { ui.cvFilter = fl.dataset.cvfilter; renderSiteChat(); return; }
  if (e.target.closest("[data-cvback]")) { selectChat(null); return; }
  if (e.target.closest("[data-cvsend]")) { sendSiteChat(); return; }
  const c = siteChats.find((x) => x.id === ui.chatId);
  if (!c) return;
  if (e.target.closest("[data-cvarchive]")) {
    try { await api.setChat(c.id, { archive: !c.archive }); toast(c.archive ? "Conversation désarchivée" : "Conversation archivée"); if (!c.archive) selectChat(null); } catch { toast("Action impossible"); }
    return;
  }
  const del = e.target.closest("[data-cvdel]");
  if (del) {
    if (!del.dataset.sure) { del.dataset.sure = "1"; del.classList.add("danger-on"); del.title = "Cliquer encore pour supprimer définitivement"; toast("Clique encore sur la corbeille pour supprimer définitivement"); setTimeout(() => { delete del.dataset.sure; del.classList.remove("danger-on"); }, 4000); return; }
    const id = c.id; selectChat(null);
    try { await api.delChat(id); toast("Conversation supprimée"); } catch { toast("Suppression impossible"); }
    return;
  }
  if (e.target.closest("[data-cvorder]")) {
    const transcript = chatMsgs.filter((m) => m.from === "visiteur").map((m) => `• ${m.texte}`).join("\n");
    openNewOrder();
    setTimeout(() => {
      const set = (id, v) => { const el = $(id); if (el && v) el.value = v; };
      set("#nNom", c.nom); set("#nEmail", c.email); set("#nTel", c.tel);
      set("#nMsg", `Venu par le chat du site (code ${fmtChatCode(c.id)}).\n${transcript}`);
      const src = $("#nSource"); if (src) src.value = "Chat du site";
    }, 60);
    api.setChat(c.id, { commande: true }).catch(() => {});
  }
});
document.addEventListener("keydown", (e) => {
  if (e.target.id === "cvInput" && e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendSiteChat(); }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "cvInput") { e.target.style.height = "auto"; e.target.style.height = Math.min(140, e.target.scrollHeight) + "px"; }
});

/* =========================================================
   PAIEMENT AVANT MISE EN LIGNE (lien Stripe ou sur place)
   Le client voit le paiement seulement après avoir validé la maquette.
   ========================================================= */
const PAY_MOYENS = { stripe: "En ligne (Stripe)", especes: "Espèces", virement: "Virement", tpe: "Carte bancaire (TPE)" };
const PAY_ICONS = { stripe: "credit-card", especes: "banknote", virement: "landmark", tpe: "credit-card" };
const payOf = (o) => ({ lien: "", statut: "attente", moyen: "", at: 0, choix: "", choixMoyen: "", choixAt: 0, declareAt: 0, ...(o.paiement || {}) });
const isPaid = (o) => payOf(o).statut === "paye";
// La maquette (dernière version) est-elle validée ?
function maqValidee(o) {
  if (o.etapes.validee) return true;
  const last = maqVersions(o)[0];
  return last ? last.retour?.decision === "ok" : o.validation?.decision === "ok";
}
// Montant à encaisser avant la mise en ligne : 1er mois (avec code promo éventuel) ou 1re année
function firstPayment(o) {
  if (isAnnual(o)) return { montant: prixAnnuel(o), quoi: "1re année", ensuite: `puis ${euro(prixAnnuel(o))} €/an`, recurrent: `${euro(prixAnnuel(o))} € / an` };
  const promo = o.promo?.pct ? r2(o.total * o.promo.pct / 100) : 0;
  return { montant: r2(o.total - promo), quoi: "1er mois", ensuite: `puis ${euro(o.total)} €/mois`, recurrent: `${euro(o.total)} € / mois`, promo: promo ? o.promo : null };
}
// Lien Stripe complet : e-mail pré-rempli, référence client, français, code promo
function stripeUrl(o) {
  const p = payOf(o); if (!/^https:\/\//.test(p.lien)) return "";
  try {
    const u = new URL(p.lien);
    if (o.suivi?.token) u.searchParams.set("client_reference_id", o.suivi.token);
    if (o.client.email) u.searchParams.set("prefilled_email", o.client.email);
    u.searchParams.set("locale", "fr");
    if (!isAnnual(o) && o.promo?.code) u.searchParams.set("prefilled_promo_code", o.promo.code);
    return u.href;
  } catch { return ""; }
}
const stripeReturnUrl = (o) => (o.suivi?.token ? suiviUrl(o.suivi.token) + "&paye=1&session_id={CHECKOUT_SESSION_ID}" : "");
function payChip(o) {
  if (["annulee"].includes(o.statut)) return "";
  if (isPaid(o)) return o.statut === "terminee" ? "" : `<span class="pay-chip ok">${I("circle-check")} Payé</span>`;
  if (!maqValidee(o)) return "";
  const p = payOf(o);
  return `<span class="pay-chip wait">${I("wallet")} ${p.declareAt ? "Payé en ligne ? à vérifier" : p.choix === "surplace" ? `Paiera sur place` : "À payer"}</span>`;
}
function payBoxHTML(o) {
  if (o.statut === "annulee") return "";
  const p = payOf(o), f = firstPayment(o), val = maqValidee(o), paid = isPaid(o);
  if (paid && o.statut === "terminee") {
    return `<div class="box pay-box ok"><h4>${I("circle-check")} Paiement de démarrage <span class="act-state paid">Reçu</span></h4>
      <p class="muted small">${euro(p.montant || f.montant)} € reçus le ${fmtDay(new Date(p.at))} · ${PAY_MOYENS[p.moyen] || ""}. Les paiements suivants se gèrent dans l'abonnement ci-dessous.</p></div>`;
  }
  const ret = stripeReturnUrl(o);
  return `<div class="box pay-box ${paid ? "ok" : val ? "hot" : ""}" id="payBox">
    <h4>${I("wallet")} Paiement avant mise en ligne ${paid ? `<span class="act-state paid">Payé</span>` : val ? `<span class="act-state today">À encaisser</span>` : `<span class="act-state none">Après validation</span>`}</h4>
    <div class="pay-amount"><b>${euro(f.montant)} €</b><span>${f.quoi}${f.promo ? ` (code ${esc(f.promo.code)} −${f.promo.pct} %)` : ""} · ${f.ensuite}</span></div>
    ${paid ? `<div class="pay-done">${I("circle-check")} <span><b>Payé le ${fmtDay(new Date(p.at))}</b> · ${PAY_MOYENS[p.moyen] || ""} · tu peux mettre le site en ligne 🚀</span></div>
      <button class="link" data-pay-undo>Annuler (marquer comme non payé)</button>` : `
    <p class="pay-vis">${val ? `${I("eye")} <b>Maquette validée :</b> le client voit le paiement sur sa page.` : `${I("lock")} Le client verra le paiement <b>quand il validera la maquette</b>. Tu peux préparer le lien dès maintenant.`}</p>
    ${p.declareAt ? `<div class="pay-alert">${I("bell-ring")} <span><b>Le client a payé en ligne</b> le ${fmtFull(new Date(p.declareAt))} (il voit « Paiement accepté »). Vérifie dans ton tableau de bord Stripe, puis clique sur « En ligne (Stripe) » ci-dessous.</span></div>` : ""}
    ${p.choix === "surplace" ? `<div class="pay-alert soft">${I("wallet")} <span><b>Le client a choisi de payer sur place</b>${p.choixMoyen ? ` (${PAY_MOYENS[p.choixMoyen] || p.choixMoyen})` : ""} le ${fmtDay(new Date(p.choixAt))}. Contacte-le pour convenir du paiement.</span></div>` : ""}
    <div class="sv-sub">Lien de paiement Stripe</div>
    ${o.suivi?.token ? `<div class="act-row"><input class="inp" id="payLink" placeholder="https://buy.stripe.com/…" value="${esc(p.lien)}" /><button class="btn btn-primary btn-sm" data-pay-link>Enregistrer</button></div>
      ${p.lien ? `<p class="muted small" style="margin-top:6px">${I("check")} Lien enregistré. ${val ? "Le client a le bouton « Payer en ligne »." : "Le bouton apparaîtra chez le client à la validation."}</p>` : ""}
      <details class="pay-help"><summary>${I("info")} Comment créer le lien dans Stripe (2 min)</summary><ol>
        <li>Dans Stripe : <b>Liens de paiement</b> → <b>+ Nouveau</b>.</li>
        <li>Produit : « Site internet LGMA – ${esc(o.client.nom)} », prix <b>${f.recurrent}</b>, en <b>récurrent ${isAnnual(o) ? "annuel" : "mensuel"}</b>.</li>
        ${f.promo ? `<li>Code promo : dans Stripe, crée un coupon <b>−${f.promo.pct} %</b> d'une durée <b>« une fois »</b>, avec le code promotionnel <b>${esc(f.promo.code)}</b>, puis active <b>« Autoriser les codes promotionnels »</b> sur le lien. Le code sera déjà rempli pour le client.</li>` : ""}
        <li>Onglet <b>Après le paiement</b> → « Ne pas afficher de page de confirmation » → rediriger vers (copie-la telle quelle, avec <code>{CHECKOUT_SESSION_ID}</code>) :<div class="nfc-prog"><input class="inp" readonly value="${esc(ret)}" /><button class="icon-btn" data-pay-copyret title="Copier">${I("clipboard")}</button></div></li>
        <li><b>Créer le lien</b>, copie-le et colle-le ci-dessus. L'e-mail du client et sa référence sont ajoutés automatiquement.</li>
      </ol></details>`
      : `<p class="muted small">${I("info")} Crée d'abord la <b>page de suivi</b> (onglet Suivi) : c'est là que le client paiera.</p>`}
    <div class="sv-sub">Paiement reçu ?</div>
    <div class="pay-btns">${Object.entries(PAY_MOYENS).map(([k, l]) => `<button class="btn btn-ghost btn-sm" data-pay-ok="${k}">${I(PAY_ICONS[k])} ${l}</button>`).join("")}</div>`}
  </div>`;
}
async function markPaid(o, moyen) {
  const f = firstPayment(o);
  const paiement = { ...payOf(o), statut: "paye", moyen, at: Date.now(), montant: f.montant };
  const data = { paiement, historique: addHist(o, `Paiement de démarrage reçu : ${euro(f.montant)} € (${PAY_MOYENS[moyen]})`) };
  if (o.suivi) data.suivi = { ...o.suivi, updates: [...o.suivi.updates.filter((u) => u.id !== "pay"), { id: "pay", type: "info", titre: "Paiement bien reçu, merci ! ✅", texte: "On s'occupe maintenant de la mise en ligne de votre site.", at: Date.now() }] };
  try {
    await api.update(o.id, data); syncSuivi(o, data); toast(`💰 Paiement de ${euro(f.montant)} € enregistré`); confetti();
    if (o.statut === "terminee") setTimeout(() => firstPeriodPaid(o.id), 600);
  } catch { toast("Impossible d'enregistrer le paiement"); }
}
// Quand le site passe « Terminé » : le paiement de démarrage compte comme 1er mois / 1re année de l'abonnement
function firstPeriodPaid(id) {
  const o = orders.find((x) => x.id === id);
  if (!o || !isPaid(o) || o.statut !== "terminee") return;
  const abo = aboOf(o), k = abo.debut.slice(0, 7);
  if (!abo.paiements[k]) togglePayment(o, k, true);
}
// Garde-fou : prévenir avant de mettre en ligne un site non payé
function payGuard(o) {
  if (isPaid(o) || o.statut === "annulee") return true;
  if (ui.payForce === o.id) { ui.payForce = null; return true; }
  ui.payForce = o.id; setTimeout(() => { if (ui.payForce === o.id) ui.payForce = null; }, 6000);
  toast(`⚠️ ${firstName(o)} n'a pas encore payé. Refais la même action dans les 6 s pour mettre en ligne quand même.`);
  return false;
}
function payInboxItems() {
  const out = [];
  orders.forEach((o) => {
    if (isPaid(o) || o.statut === "annulee" || !maqValidee(o)) return;
    const p = payOf(o), name = o.client.nom;
    if (p.declareAt) out.push({ key: `payd:${o.id}:${p.declareAt}`, p: 0, ic: "credit-card", c: "#34d399", t: `${name} a payé en ligne : à vérifier`, s: `Vérifie dans Stripe puis clique sur « Paiement reçu »`, o, tab: "argent" });
    else if (p.choix === "surplace") out.push({ key: `pays:${o.id}:${p.choixAt}`, p: 1, ic: "wallet", c: "#fbbf24", t: `${name} paiera sur place`, s: `${PAY_MOYENS[p.choixMoyen] || "Moyen à convenir"} · ${euro(firstPayment(o).montant)} € à encaisser`, o, tab: "argent" });
    else if (!p.lien && o.suivi?.token) out.push({ key: `payl:${o.id}`, p: 1, ic: "credit-card", c: "#a78bfa", t: `Ajoute le lien de paiement de ${name}`, s: `Maquette validée : il attend de pouvoir payer ${euro(firstPayment(o).montant)} €`, o, tab: "argent" });
  });
  return out;
}
$("#drawerPanel").addEventListener("click", async (e) => {
  const o = orders.find((x) => x.id === ui.openId); if (!o) return;
  if (e.target.closest("[data-pay-link]")) {
    const v = $("#payLink").value.trim();
    if (v && !/^https:\/\/\S+\.\S+/.test(v)) { toast("Colle le lien complet donné par Stripe (https://…)"); return; }
    const data = { paiement: { ...payOf(o), lien: v } };
    try { await api.update(o.id, data); syncSuivi(o, data); toast(v ? "Lien de paiement enregistré" : "Lien retiré"); } catch { toast("Impossible d'enregistrer le lien"); }
    return;
  }
  if (e.target.closest("[data-pay-copyret]")) { navigator.clipboard?.writeText(stripeReturnUrl(o)).then(() => toast("Adresse de retour copiée")); return; }
  const ok = e.target.closest("[data-pay-ok]");
  if (ok) { markPaid(o, ok.dataset.payOk); return; }
  const un = e.target.closest("[data-pay-undo]");
  if (un) {
    if (!un.dataset.sure) { un.dataset.sure = "1"; un.textContent = "Confirmer : marquer comme non payé"; return; }
    const data = { paiement: { ...payOf(o), statut: "attente", moyen: "", at: 0 }, historique: addHist(o, "Paiement de démarrage annulé") };
    try { await api.update(o.id, data); syncSuivi(o, data); toast("Paiement annulé"); } catch { toast("Action impossible"); }
  }
});

/* =========================================================
   E-MAILS AU CLIENT (modèle EmailJS « universel »)
   ========================================================= */
let ejsPromise = null;
function loadEmailJS() {
  if (window.emailjs) return Promise.resolve(window.emailjs);
  return (ejsPromise ||= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/@emailjs/browser@4/dist/email.min.js";
    s.onload = () => (window.emailjs ? resolve(window.emailjs) : reject(new Error("EmailJS absent")));
    s.onerror = () => { ejsPromise = null; reject(new Error("EmailJS injoignable")); };
    document.head.appendChild(s);
  }));
}
const mailOn = () => { try { return localStorage.getItem("lgma_mail_client") !== "0"; } catch { return true; } };
function mailBtn(url, label, color = "#7c3aed") {
  return `<a href="${esc(url)}" target="_blank" style="display:inline-block;background:${color};color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:14px 26px;border-radius:12px;">${esc(label)}</a>`;
}
async function sendClientMail(o, kind, extra = {}) {
  if (!mailOn()) return;
  if (!o.client.email) { toast("Pas d'e-mail pour ce client : aucun e-mail envoyé"); return; }
  if (api.demo) { toast("📧 (démo) Le client aurait reçu un e-mail"); return; }
  if (typeof EMAILJS_READY === "undefined" || !EMAILJS_READY || !EMAILJS_CONFIG.templateClient) { toast("EmailJS n'est pas configuré : e-mail non envoyé"); return; }
  const prenom = firstName(o);
  const suivi = o.suivi?.token ? suiviUrl(o.suivi.token) : "";
  const nom = o.client.entreprise || o.business.name;
  let p;
  if (kind === "maquette") {
    const v = extra.v || 1;
    p = {
      sujet: v > 1 ? `🎨 La version ${v} de votre maquette est prête` : "🎨 Votre maquette est prête !",
      badge: v > 1 ? `🎨 Maquette · version ${v}` : "🎨 Maquette prête",
      titre: v > 1 ? `${prenom}, la nouvelle version est prête !` : `${prenom}, votre maquette est prête !`,
      intro_html: `On a terminé ${v > 1 ? `la <b>version ${v}</b> de la maquette` : "la <b>maquette</b>"} de votre site pour <b>${esc(nom)}</b>.${extra.note ? `<br><br><b>Ce qui a changé :</b> ${esc(extra.note)}` : ""}<br><br>Découvrez-la depuis votre page de suivi, puis dites-nous en un clic si elle vous plaît ou ce que vous aimeriez changer.`,
      bouton_html: suivi ? mailBtn(suivi + "#afaire", "Voir ma maquette") : "",
    };
  } else if (kind === "enligne") {
    const site = extra.site || "";
    p = {
      sujet: "🚀 Votre site est en ligne !",
      badge: "🚀 Site en ligne",
      titre: extra.titre || `${prenom}, votre site est en ligne !`,
      intro_html: `${extra.texte ? esc(extra.texte).replace(/\n/g, "<br>") : `Ça y est : le site de <b>${esc(nom)}</b> est en ligne et visible par tous vos clients. Merci pour votre confiance !`}${site ? `<br><br>Votre adresse : <a href="${esc(site)}" style="color:#5b21b6;font-weight:bold;">${esc(site.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</a>` : ""}`,
      bouton_html: site ? mailBtn(site, "Voir mon site", "#16a34a") + (suivi ? `<div style="margin-top:14px;"><a href="${esc(suivi)}" style="color:#5b21b6;font-size:14px;font-weight:bold;">Accéder à mon espace client →</a></div>` : "") : suivi ? mailBtn(suivi, "Voir mon espace client") : "",
    };
  } else return;
  const params = {
    ...p,
    contenu_html: "",
    pied: `Vous recevez cet e-mail car ${COMPANY.nom || "LGMA"} crée votre site internet. Une question ? Répondez simplement à cet e-mail.`,
    client_email: o.client.email, client_first: prenom, client_name: o.client.nom, business: nom,
    contact_email: COMPANY.email || "", order_date: new Date().toLocaleDateString("fr-FR", { dateStyle: "full" }),
  };
  try {
    const ejs = await loadEmailJS();
    await ejs.send(EMAILJS_CONFIG.serviceId, EMAILJS_CONFIG.templateClient, params, { publicKey: EMAILJS_CONFIG.publicKey });
    toast(`📧 E-mail envoyé à ${prenom}`);
    const cur = orders.find((x) => x.id === o.id) || o;
    api.update(o.id, { historique: addHist(cur, `E-mail envoyé au client : ${p.sujet}`) }).catch(() => {});
  } catch (e) {
    console.error(e);
    toast("L'e-mail au client n'est pas parti (limite EmailJS atteinte ?)");
  }
}
document.addEventListener("change", (e) => {
  if (e.target.id !== "svMail") return;
  try { localStorage.setItem("lgma_mail_client", e.target.checked ? "1" : "0"); } catch {}
  toast(e.target.checked ? "Le client sera prévenu par e-mail" : "Plus d'e-mail automatique au client");
});

/* =========================================================
   SUPPORT NFC — conversations avec les commerçants (séparé du chat du site)
   ========================================================= */
let nfcChats = [], nfcChatsLoaded = false, nfcMsgs = [];
const nfcChatSeen = {};
function onNfcChats(list) {
  if (nfcChatsLoaded) list.forEach((c) => { const b = nfcChatSeen[c.id]; if (c.lastFrom === "client" && c.nonLuAdmin && (!b || c.majLe > b) && ui.ncId !== c.id) { toast(`📲 Support NFC · ${c.nom} : ${(c.preview || "").slice(0, 60)}`); ding(); } });
  list.forEach((c) => (nfcChatSeen[c.id] = c.majLe));
  nfcChats = list; nfcChatsLoaded = true;
  const n = list.filter((c) => c.nonLuAdmin && !c.archive).length;
  if ($("#badgeNfcChat")) $("#badgeNfcChat").textContent = n || "";
  if ($("#setNfcChatState")) $("#setNfcChatState").textContent = n ? `${n} demande${n > 1 ? "s" : ""} non lue${n > 1 ? "s" : ""}` : "Demandes de tes clients NFC";
  renderInbox();
  if (ui.view === "overview") renderToday();
  if (ui.view === "nfcchat") renderNfcChat();
}
function nfcChatInboxItems() {
  return nfcChats.filter((c) => c.nonLuAdmin && !c.archive).map((c) => ({ key: `nchat:${c.id}:${c.majLe}`, p: 1, ic: "nfc", c: "#c6ff3d", t: `Support NFC : ${c.nom}`, s: `« ${(c.preview || "").slice(0, 100)} »`, nchat: c.id }));
}
function selectNfcChat(id) {
  ui.ncUnsub?.(); ui.ncUnsub = null;
  ui.ncId = id; nfcMsgs = []; ui.ncRendered = null;
  if (id) {
    ui.ncUnsub = api.listenNfcChatMsgs(id, (m) => { nfcMsgs = m; if (ui.view === "nfcchat" && ui.ncId === id) { renderNfcChatMsgs(); markNfcRead(id); } });
    markNfcRead(id);
  }
  renderNfcChat();
}
function markNfcRead(id) { const c = nfcChats.find((x) => x.id === id); if (c && c.nonLuAdmin) api.markNfcChatRead(id).catch(() => {}); }
function renderNfcChat() {
  if (!$("#ncvList")) return;
  const f = ui.ncFilter || "actives";
  const list = nfcChats.filter((c) => (f === "archives" ? c.archive : !c.archive));
  const nAct = nfcChats.filter((c) => !c.archive).length;
  $("#ncvTabs").innerHTML = [["actives", "Conversations", nAct], ["archives", "Archivées", nfcChats.length - nAct]].map(([id, l, n]) => `<button class="tab ${f === id ? "on" : ""}" data-ncfilter="${id}">${l}<em>${n}</em></button>`).join("");
  $("#ncvList").innerHTML = !nfcChatsLoaded ? rowSk(3) : list.length ? list.map((c) => {
    const carte = cartes.find((x) => x.id === c.carteId);
    const o = carte?.orderId ? allOrders.find((x) => x.id === carte.orderId) : null;
    return `<button class="cv-row ${ui.ncId === c.id ? "on" : ""} ${c.nonLuAdmin ? "unread" : ""}" data-ncsel="${c.id}">
      <span class="cv-av nfc-av">${I("nfc")}</span>
      <span class="cv-main"><b>${esc(c.nom)}</b><small>${o ? `${esc(o.client.nom)} · ` : ""}${c.lastFrom === "lgma" ? "Vous : " : ""}${esc(c.preview || "")}</small></span>
      <span class="cv-side"><small>${c.majLe ? ago(new Date(c.majLe)) : ""}</small>${c.nonLuAdmin ? `<i class="cv-dot"></i>` : ""}</span>
    </button>`;
  }).join("") : empty("nfc", f === "archives" ? "Aucune conversation archivée." : "Aucune demande pour l'instant.", "Tes clients NFC t'écrivent depuis leur page de statistiques (bouton « Support NFC »).");
  $("#nfcChatWrap").classList.toggle("has-sel", !!ui.ncId);
  const c = nfcChats.find((x) => x.id === ui.ncId);
  const th = $("#ncvThread");
  if (!c) { th.innerHTML = `<div class="cv-empty">${I("nfc")}<b>Choisis une conversation</b><span>Ici, uniquement les demandes liées aux cartes NFC.</span></div>`; ui.ncRendered = null; return; }
  if (ui.ncRendered !== c.id) {
    th.innerHTML = `<div class="cv-head" id="ncvHead"></div><div class="cv-msgs" id="ncvMsgs"></div>
      <div class="cv-in"><textarea class="inp" id="ncvInput" rows="1" maxlength="1900" placeholder="Répondre… (Entrée pour envoyer)"></textarea><button class="btn btn-primary btn-sm" data-ncsend title="Envoyer">${I("send")}</button></div>
      <p class="muted small cv-hint">${I("info")} Ta réponse s'affiche en direct sur la page de statistiques de sa carte.</p>`;
    ui.ncRendered = c.id; renderNfcChatMsgs();
  }
  const carte = cartes.find((x) => x.id === c.carteId);
  const o = carte?.orderId ? allOrders.find((x) => x.id === carte.orderId) : null;
  $("#ncvHead").innerHTML = `
    <button class="icon-btn cv-back" data-ncback title="Retour">${I("chevron-left")}</button>
    <span class="cv-av big nfc-av">${I("nfc")}</span>
    <div class="cv-who"><b>${esc(c.nom)}</b>
      <small>${o ? `${esc(o.client.nom)}${o.client.tel ? ` · <a href="tel:${esc(o.client.tel.replace(/[^\d+]/g, ""))}">${esc(o.client.tel)}</a>` : ""}${o.client.email ? ` · <a href="mailto:${esc(o.client.email)}">${esc(o.client.email)}</a>` : ""}` : "Aucun client lié à cette carte"}</small>
      <small class="muted">${carte ? `Carte ${esc(carte.id)} · ${carte.actif === false ? "désactivée" : "active"} · ${carte.scans || 0} scans` : "Carte supprimée"}</small></div>
    <div class="cv-acts">
      ${carte ? `<button class="btn btn-ghost btn-sm" data-ncgo="${carte.id}">${I("nfc")}<span class="hide-sm"> Voir la carte</span></button>` : ""}
      <button class="icon-btn" data-ncarchive title="${c.archive ? "Désarchiver" : "Archiver"}">${I(c.archive ? "inbox" : "archive")}</button>
      <button class="icon-btn" data-ncdel title="Supprimer">${I("trash-2")}</button>
    </div>`;
}
function renderNfcChatMsgs() {
  const box = $("#ncvMsgs"); if (!box) return;
  const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  const firstIdx = nfcMsgs.findIndex((m) => m.from === "client");
  let lastDay = "";
  box.innerHTML = nfcMsgs.length ? nfcMsgs.map((m, i) => {
    const d = new Date(m.at), k = toDateInput(d);
    const sep = k !== lastDay ? `<div class="chat-day">${d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}</div>` : "";
    lastDay = k;
    return `${sep}<div class="bubble ${m.from === "client" ? "b-them" : "b-me"}" data-at="${+m.at || 0}">${m.photo && window.LGMAPhoto ? LGMAPhoto.html(m.photo) : m.vocal && window.LGMAVocal ? LGMAVocal.html(m.vocal, m.duree) : `<p>${esc(m.texte)}</p>`}<small>${pad(d.getHours())}:${pad(d.getMinutes())}</small></div>${i === firstIdx ? `<div class="bubble b-me b-auto"><p>Merci d'avoir contacté le support NFC LGMA 👋 Votre message est bien reçu, on vous répond très rapidement ici, sur cette page.</p><small>${pad(d.getHours())}:${pad(d.getMinutes())} · Message automatique</small></div>` : ""}`;
  }).join("") : `<div class="chat-empty">${I("loader-circle", "ico spin")}<span>Chargement…</span></div>`;
  if (atEnd || !box.dataset.init) { box.scrollTop = box.scrollHeight; box.dataset.init = "1"; }
}
// ---------- Messages vocaux (chat de suivi des clients site + support NFC) ----------
if (window.LGMAVocal) {
  LGMAVocal.setLoader((id) => api.getVocal(id));
  const mountAll = () => {
    const site = document.querySelector("#chatBox .chat-in");
    if (site && !site.querySelector(".lv-mic")) LGMAVocal.mount(site, {
      before: site.querySelector("[data-chat-send]"), onError: (m) => toast(m),
      onSend: async (v) => {
        const o = orders.find((x) => x.id === ui.openId); if (!o?.suivi?.token) throw new Error("pas de suivi");
        await api.addVocal(v.id, { k: "site", t: o.suivi.token, from: "lgma", mime: v.mime, data: v.data, duree: v.duree });
        const cur = orders.find((x) => x.id === o.id) || o;
        const messages = [...cur.messages, { id: "m" + Date.now(), from: "lgma", texte: LGMAVocal.label(v.duree), vocal: v.id, duree: v.duree, at: Date.now(), lu: true }].slice(-300);
        await api.update(o.id, { messages }); syncSuivi(cur, { messages }); toast("Vocal envoyé 🎤");
      },
    });
    const nfc = document.querySelector("#ncvThread .cv-in");
    if (nfc && !nfc.querySelector(".lv-mic")) LGMAVocal.mount(nfc, {
      before: nfc.querySelector("[data-ncsend]"), onError: (m) => toast(m),
      onSend: async (v) => {
        const id = ui.ncId; if (!id) throw new Error("pas de conversation");
        await api.addVocal(v.id, { k: "nfc", t: id, from: "lgma", mime: v.mime, data: v.data, duree: v.duree });
        await api.sendNfcChat(id, LGMAVocal.label(v.duree), { vocal: v.id, duree: v.duree }); toast("Vocal envoyé 🎤");
      },
    });
  };
  // Photos
  if (window.LGMAPhoto) LGMAPhoto.setLoader((id) => api.getPhoto(id));
  const mountPhotos = () => {
    if (!window.LGMAPhoto) return;
    const site = document.querySelector("#chatBox .chat-in");
    if (site && !site.querySelector(".lp-btn")) LGMAPhoto.mount(site, {
      before: site.querySelector(".lv-mic") || site.querySelector("[data-chat-send]"), onError: (m) => toast(m),
      onSend: async (v) => {
        const o = orders.find((x) => x.id === ui.openId); if (!o?.suivi?.token) throw new Error("pas de suivi");
        await api.addPhoto(v.id, { k: "site", t: o.suivi.token, from: "lgma", mime: v.mime, data: v.data });
        const cur = orders.find((x) => x.id === o.id) || o;
        const messages = [...cur.messages, { id: "m" + Date.now(), from: "lgma", texte: LGMAPhoto.label, photo: v.id, at: Date.now(), lu: true }].slice(-300);
        await api.update(o.id, { messages }); syncSuivi(cur, { messages }); toast("Photo envoyée 📷");
      },
    });
    const nfc = document.querySelector("#ncvThread .cv-in");
    if (nfc && !nfc.querySelector(".lp-btn")) LGMAPhoto.mount(nfc, {
      before: nfc.querySelector(".lv-mic") || nfc.querySelector("[data-ncsend]"), onError: (m) => toast(m),
      onSend: async (v) => {
        const id = ui.ncId; if (!id) throw new Error("pas de conversation");
        await api.addPhoto(v.id, { k: "nfc", t: id, from: "lgma", mime: v.mime, data: v.data });
        await api.sendNfcChat(id, LGMAPhoto.label, { photo: v.id }); toast("Photo envoyée 📷");
      },
    });
  };
  // « Vu » et « le client écrit… » pour la conversation ouverte
  let etatK = null, etatUnsub = null, etatLastVu = 0;
  const etatTr = window.LGMAChat ? LGMAChat.tracker("clientVu", "clientTape", () => paintEtat()) : null;
  function activeChat() {
    if (document.querySelector("#chatBox #chatList")) { const o = orders.find((x) => x.id === ui.openId); return o?.suivi?.token ? { k: "s-" + o.suivi.token, list: $("#chatList"), msgs: o.messages } : null; }
    if (document.querySelector("#ncvThread #ncvMsgs") && ui.ncId) return { k: "n-" + ui.ncId, list: $("#ncvMsgs"), msgs: nfcMsgs };
    return null;
  }
  function paintEtat() {
    const a = activeChat(); if (!a || !etatTr || a.k !== etatK) return;
    const e = etatTr.get();
    LGMAChat.paint(a.list, { mine: ".bubble.b-me:not(.b-auto)", vu: e.vu, typing: e.typing ? "Le client est en train d'écrire…" : "" });
  }
  function syncEtat() {
    const a = activeChat(), k = a ? a.k : null;
    if (k !== etatK) {
      if (etatUnsub) { try { etatUnsub(); } catch (e) {} etatUnsub = null; }
      etatK = k; etatLastVu = 0;
      if (k && api.listenEtat && etatTr) { etatTr.reset(); etatUnsub = api.listenEtat(k, (d) => etatTr.update(d)); }
    }
    if (!a) return;
    if (window.LGMAPhoto) LGMAPhoto.hydrate(a.list);
    paintEtat();
    // Tu as la conversation sous les yeux → « Vu » pour le client
    const lastClient = Math.max(0, ...(a.msgs || []).filter((m) => m.from === "client").map((m) => +m.at || 0));
    if (document.visibilityState === "visible" && lastClient && lastClient > etatLastVu - 1) { etatLastVu = Date.now(); api.setEtat?.(k, "lgmaVu").catch?.(() => {}); }
  }
  const tape = window.LGMAChat ? LGMAChat.throttle(() => { if (etatK) api.setEtat?.(etatK, "lgmaTape").catch?.(() => {}); }, 3000) : () => {};
  document.addEventListener("input", (e) => { if (e.target.id === "chatInput" || e.target.id === "ncvInput") tape(); });
  document.addEventListener("visibilitychange", () => { etatLastVu = 0; syncEtat(); });
  let moPending = false;
  new MutationObserver(() => { mountAll(); mountPhotos(); if (!moPending) { moPending = true; requestAnimationFrame(() => { moPending = false; syncEtat(); }); } }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("lgma-vocal-fin", () => setTimeout(() => { try { renderDrawer(); } catch (e) {} }, 50));
}
async function sendNfcChat() {
  const inp = $("#ncvInput"); const texte = inp.value.trim(); const id = ui.ncId;
  if (!texte || !id) return;
  inp.value = ""; inp.style.height = "";
  try { await api.sendNfcChat(id, texte); } catch (e) { console.error(e); inp.value = texte; toast("Message non envoyé (règles Firestore ?)"); }
}
document.addEventListener("click", async (e) => {
  const sel = e.target.closest("[data-ncsel]"); if (sel) { selectNfcChat(sel.dataset.ncsel); return; }
  const go = e.target.closest("[data-nchat]");
  if (go && !e.target.closest("button:not([data-nchat])")) { if ($("#inboxPop") && !$("#inboxPop").hidden) toggleInbox(false); setView("nfcchat"); selectNfcChat(go.dataset.nchat); return; }
  const fl = e.target.closest("[data-ncfilter]"); if (fl) { ui.ncFilter = fl.dataset.ncfilter; renderNfcChat(); return; }
  if (e.target.closest("[data-ncback]")) { selectNfcChat(null); return; }
  if (e.target.closest("[data-ncsend]")) { sendNfcChat(); return; }
  const gc = e.target.closest("[data-ncgo]"); if (gc) { ui.nfcOpen = gc.dataset.ncgo; ui.nfcQ = ""; setView("nfc"); setTimeout(() => document.querySelector(".nfc-row.open")?.scrollIntoView({ block: "start", behavior: "smooth" }), 80); return; }
  const c = nfcChats.find((x) => x.id === ui.ncId); if (!c) return;
  if (e.target.closest("[data-ncarchive]")) { try { await api.setNfcChat(c.id, { archive: !c.archive }); toast(c.archive ? "Conversation désarchivée" : "Conversation archivée"); if (!c.archive) selectNfcChat(null); } catch { toast("Action impossible"); } return; }
  const del = e.target.closest("[data-ncdel]");
  if (del) {
    if (!del.dataset.sure) { del.dataset.sure = "1"; del.classList.add("danger-on"); toast("Clique encore sur la corbeille pour supprimer définitivement"); setTimeout(() => { delete del.dataset.sure; del.classList.remove("danger-on"); }, 4000); return; }
    const id = c.id; selectNfcChat(null);
    try { await api.delNfcChat(id); toast("Conversation supprimée"); } catch { toast("Suppression impossible"); }
  }
});
document.addEventListener("keydown", (e) => { if (e.target.id === "ncvInput" && e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendNfcChat(); } });
document.addEventListener("input", (e) => { if (e.target.id === "ncvInput") { e.target.style.height = "auto"; e.target.style.height = Math.min(140, e.target.scrollHeight) + "px"; } });

/* =========================================================
   CARTES NFC — avis Google
   ========================================================= */
let cartes = [], cartesLoaded = false;
const NFC_ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const nfcId = () => { const a = new Uint32Array(8); crypto.getRandomValues(a); return [...a].map((n) => NFC_ALPHA[n % NFC_ALPHA.length]).join(""); };
const nfcStatsUrl = (t) => new URL(`stats-nfc.html?t=${t}`, typeof ADMIN_URL !== "undefined" && /^https:/.test(ADMIN_URL) ? ADMIN_URL : location.href).href;
const nfcToken = () => { const a = new Uint32Array(18); crypto.getRandomValues(a); return [...a].map((n) => "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n % 56]).join(""); };
function nfcDetailHTML(c) {
  const t = c.suiviToken;
  return `<div class="nfc-detail">
    ${typeof NfcStats !== "undefined" ? NfcStats.block(c, ui.nfcPeriod || "jour", { h: 200 }) : ""}
    ${typeof NfcStats !== "undefined" && NfcStats.history ? NfcStats.history(c) : ""}
    <div class="nfc-suivi">
      <div class="nfc-suivi-t">${I("eye")} <b>Adresse de suivi pour ton client</b> <span class="muted small">Il voit ces mêmes statistiques (jour, semaine, mois), en direct.</span></div>
      ${t ? `<div class="nfc-prog"><input class="inp" readonly value="${esc(nfcStatsUrl(t))}" /><button class="icon-btn" data-nfc-scopy="${esc(t)}" title="Copier">${I("clipboard")}</button><a class="icon-btn" href="${esc(nfcStatsUrl(t))}" target="_blank" rel="noopener" title="Ouvrir">${I("external-link")}</a></div>
        <button class="link danger" data-nfc-sdel="${c.id}" style="margin-top:8px">${I("trash-2")} Supprimer l'adresse de suivi</button>`
      : `<button class="btn btn-primary btn-sm" data-nfc-sgen="${c.id}">${I("plus")} Générer l'adresse de suivi</button>`}
    </div>
  </div>`;
}
const nfcUrl = (id) => new URL(`nfc.html?c=${id}`, typeof ADMIN_URL !== "undefined" && /^https:/.test(ADMIN_URL) ? ADMIN_URL : location.href).href;
function onCartes(list) { cartes = list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)); cartesLoaded = true; if (ui.view === "nfc") renderNfc(); }
function nfcClientOptions(sel) {
  const list = allOrders.filter((o) => !o.supprime).sort((a, b) => a.client.nom.localeCompare(b.client.nom));
  return `<option value="">— Aucun client lié —</option>` + list.map((o) => `<option value="${o.id}" ${sel === o.id ? "selected" : ""}>${esc(o.client.nom)}${o.client.entreprise ? " · " + esc(o.client.entreprise) : ""}</option>`).join("");
}
function renderNfc() {
  if (!$("#nfcList")) return;
  renderStock();
  const act = cartes.filter((c) => c.actif !== false).length;
  const scans = cartes.reduce((s, c) => s + (c.scans || 0), 0);
  const top = [...cartes].sort((a, b) => (b.scans || 0) - (a.scans || 0))[0];
  $("#nfcKpis").innerHTML = [
    { c: "#c6ff3d", ic: "nfc", l: "Cartes actives", v: act, p: `${cartes.length} carte${cartes.length > 1 ? "s" : ""} au total` },
    { c: "#fbbf24", ic: "star", l: "Scans au total", v: scans, p: "Clients envoyés vers les avis" },
    { c: "#22d3ee", ic: "trophy", l: "Carte la plus scannée", v: top && top.scans ? `${top.scans}` : "—", p: top && top.scans ? esc(top.nom) : "Pas encore de scan" },
  ].map((x) => `<div class="kpi" style="--c:${x.c}"><small><span>${x.l}</span><i class="kpi-ic">${I(x.ic)}</i></small><strong>${x.v}</strong><p>${x.p}</p></div>`).join("");
  if (!$("#nfcClient").dataset.filled || $("#nfcClient").options.length !== allOrders.filter((o) => !o.supprime).length + 1) { const v = $("#nfcClient").value; $("#nfcClient").innerHTML = nfcClientOptions(v); $("#nfcClient").dataset.filled = "1"; }
  if (cartesLoaded && !cartes.length && !ui.nfcCreateAuto) { ui.nfcCreateAuto = 1; $("#nfcCreate").open = true; }
  const list = nfcFiltered();
  $("#nfcCount").textContent = cartesLoaded && cartes.length ? (list.length === cartes.length ? `${cartes.length} carte${cartes.length > 1 ? "s" : ""}` : `${list.length} sur ${cartes.length}`) : "";
  $("#nfcList").innerHTML = !cartesLoaded ? rowSk(3) : !cartes.length ? empty("nfc", "Aucune carte NFC pour l'instant.", "Crée ta première carte ci-dessus, puis écris son lien sur une carte NFC avec l'appli gratuite NFC Tools.")
    : !list.length ? `<div class="nfc-none">${I("search")} Aucune carte ne correspond${ui.nfcQ ? ` à « ${esc(ui.nfcQ)} »` : ""}. <button class="link" data-nfc-reset>Tout afficher</button></div>`
    : list.map((c) => {
    const o = c.orderId ? allOrders.find((x) => x.id === c.orderId) : null;
    const on = c.actif !== false;
    const editing = ui.nfcEdit === c.id;
    const open = ui.nfcOpen === c.id;
    return `<div class="nfc-row ${on ? "" : "off"} ${open ? "open" : ""}" data-nfc-open="${c.id}">
      <div class="nfc-card-ic">${I("nfc")}</div>
      <div class="nfc-main">
        <div class="nfc-title"><b>${hl(c.nom)}</b><span class="promo-st ${on ? "on" : "off"}">${on ? "Active" : "Désactivée"}</span>${(() => { const b = typeof NfcStats !== "undefined" ? NfcStats.compare(NfcStats.buckets(c.jours, "jour"), "jour") : null; return b ? `<span class="nfc-today">${b.cur} aujourd'hui <em class="ns-trend ${b.trend}">${b.badge}</em></span>` : ""; })()}${c.suiviToken ? `<span class="nfc-has-suivi" title="Adresse de suivi client active">${I("eye")} Suivi client</span>` : ""}<button class="nfc-more" data-nfc-open="${c.id}">${open ? "Masquer les stats" : "Voir les stats"} ${I(open ? "chevron-up" : "chevron-down")}</button></div>
        <small>${o ? `<b class="nfc-client">${I("user-round")} ${hl(o.client.nom + (o.client.entreprise ? " · " + o.client.entreprise : ""))}</b> · ` : ""}Carte <code>${hl(c.id)}</code> · ${c.scans || 0} scan${(c.scans || 0) > 1 ? "s" : ""}${c.dernierScan ? ` · dernier ${ago(new Date(c.dernierScan))}` : ""}</small>
        ${editing ? `<div class="nfc-edit"><label class="nfc-ef"><span>Nom de la carte</span><input class="inp" id="nfcEditNom" maxlength="80" value="${esc(c.nom || "")}" placeholder="Ex. : Comptoir · Boulangerie Le Fournil" /></label><label class="nfc-ef"><span>Lien d'avis Google</span><input class="inp" id="nfcEditUrl" value="${esc(c.url || "")}" placeholder="https://g.page/r/…/review" /></label><div class="pe-wrap">${peHTML("edit", c)}</div><div class="nfc-ebtn"><button class="btn btn-primary btn-sm" data-nfc-save="${c.id}">Enregistrer</button><button class="btn btn-ghost btn-sm" data-nfc-cancel>Annuler</button></div></div>`
          : c.mode === "page" ? `<a class="nfc-dest nfc-dest-page" href="${esc(nfcUrl(c.id))}?test=1" target="_blank" rel="noopener">${I("list")} Page LGMA · ${(c.page?.liens || []).length} bouton${(c.page?.liens || []).length > 1 ? "s" : ""}${(() => { const k = Object.values(c.clics || {}).reduce((a, b) => a + (+b || 0), 0); return k ? ` · ${k} clic${k > 1 ? "s" : ""}` : ""; })()}</a>`
          : `<a class="nfc-dest" href="${esc(c.url || "#")}" target="_blank" rel="noopener">${I("star")} ${esc((c.url || "Aucune destination").replace(/^https?:\/\//, "").slice(0, 60))}</a>`}
        <div class="nfc-prog" ${open ? "" : "hidden"}><span>Lien à écrire sur la carte :</span><input class="inp" readonly value="${esc(nfcUrl(c.id))}" /><button class="icon-btn" data-nfc-copy="${c.id}" title="Copier">${I("clipboard")}</button><a class="icon-btn" href="${esc(nfcUrl(c.id))}" target="_blank" rel="noopener" title="Tester la carte">${I("external-link")}</a></div>
      </div>
      <div class="promo-acts nfc-acts">
        <button class="btn btn-ghost btn-sm" data-nfc-edit="${c.id}">${I("pencil")}<span class="hide-sm"> Modifier</span></button>
        <button class="btn btn-ghost btn-sm" data-nfc-toggle="${c.id}">${on ? "Désactiver" : "Activer"}</button>
        <button class="icon-btn" data-nfc-del="${c.id}" title="Supprimer">${I("trash-2")}</button>
      </div>
      ${open ? nfcDetailHTML(c) : ""}
    </div>`;
  }).join("");
}
// Recherche, filtre et tri des cartes
const nfcNorm = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function hl(txt) {
  const t = String(txt || ""), q = (ui.nfcQ || "").trim();
  if (!q) return esc(t);
  const i = nfcNorm(t).indexOf(nfcNorm(q));
  return i < 0 ? esc(t) : esc(t.slice(0, i)) + `<mark>${esc(t.slice(i, i + q.length))}</mark>` + esc(t.slice(i + q.length));
}
function nfcFiltered() {
  const q = nfcNorm((ui.nfcQ || "").trim()), f = ui.nfcF || "toutes", so = ui.nfcS || "recentes";
  const month = Date.now() - 30 * 864e5;
  const today = typeof NfcStats !== "undefined" ? NfcStats.keyOf(new Date()) : "";
  let list = cartes.filter((c) => {
    if (f === "actives" && c.actif === false) return false;
    if (f === "off" && c.actif !== false) return false;
    if (f === "suivi" && !c.suiviToken) return false;
    if (f === "dormantes" && (c.actif === false || (c.dernierScan && c.dernierScan > month))) return false;
    if (!q) return true;
    const o = c.orderId ? allOrders.find((x) => x.id === c.orderId) : null;
    return nfcNorm([c.nom, c.id, c.url, o?.client.nom, o?.client.entreprise, o?.client.ville, o?.business.name].join(" ")).includes(q);
  });
  const by = {
    recentes: (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
    scans: (a, b) => (b.scans || 0) - (a.scans || 0),
    aujourdhui: (a, b) => ((b.jours || {})[today] || 0) - ((a.jours || {})[today] || 0) || (b.dernierScan || 0) - (a.dernierScan || 0),
    dernier: (a, b) => (b.dernierScan || 0) - (a.dernierScan || 0),
    nom: (a, b) => nfcNorm(a.nom).localeCompare(nfcNorm(b.nom)),
  }[so];
  return list.sort(by);
}
document.addEventListener("input", (e) => {
  if (e.target.id !== "nfcSearch") return;
  ui.nfcQ = e.target.value; $("#nfcSearchX").hidden = !ui.nfcQ;
  const l = nfcFiltered(); if (l.length === 1) ui.nfcOpen = l[0].id; // une seule carte trouvée : on l'ouvre
  renderNfc();
});
document.addEventListener("change", (e) => {
  if (e.target.id === "nfcFilter") { ui.nfcF = e.target.value; renderNfc(); }
  if (e.target.id === "nfcSort") { ui.nfcS = e.target.value; renderNfc(); }
});
document.addEventListener("click", (e) => {
  if (e.target.closest("#nfcSearchX") || e.target.closest("[data-nfc-reset]")) {
    ui.nfcQ = ""; ui.nfcF = "toutes"; $("#nfcSearch").value = ""; $("#nfcFilter").value = "toutes"; $("#nfcSearchX").hidden = true; renderNfc(); $("#nfcSearch").focus();
  }
});
const okUrl = (u) => /^https:\/\/\S+\.\S+/i.test(u);
// ---------- Page LGMA (linktree) : ce que la carte ouvre ----------
// mode "avis" = redirection directe vers la page d'avis Google ; mode "page" = page LGMA avec plusieurs boutons
const PE_TYPES = [
  { t: "instagram", l: "Instagram", ph: "@moncommerce ou lien" },
  { t: "tiktok", l: "TikTok", ph: "@moncommerce ou lien" },
  { t: "snapchat", l: "Snapchat", ph: "pseudo ou lien" },
  { t: "facebook", l: "Facebook", ph: "nom de la page ou lien" },
  { t: "whatsapp", l: "WhatsApp", ph: "06 12 34 56 78" },
  { t: "tel", l: "Appeler", ph: "06 12 34 56 78" },
  { t: "site", l: "Site web", ph: "https://…" },
  { t: "maps", l: "Itinéraire", ph: "lien Google Maps" },
  { t: "menu", l: "Menu / carte", ph: "https://… (PDF ou page)" },
  { t: "resa", l: "Réserver", ph: "https://…" },
  { t: "autre", l: "Autre lien", ph: "https://…" },
];
function peNorm(t, v) {
  v = String(v || "").trim(); if (!v) return "";
  const handle = (x) => x.replace(/^@/, "").replace(/\s+/g, "");
  const digits = (x) => { let d = x.replace(/[^\d+]/g, ""); if (d.startsWith("+")) d = d.slice(1); else if (d.startsWith("00")) d = d.slice(2); else if (d.startsWith("0")) d = "33" + d.slice(1); return d; };
  if (t === "tel") { const d = digits(v); return d.length >= 8 ? "tel:+" + d : null; }
  if (t === "whatsapp") { if (/^https:\/\//i.test(v)) return v; const d = digits(v); return d.length >= 8 ? "https://wa.me/" + d : null; }
  if (/^https?:\/\//i.test(v)) return okUrl(v.replace(/^http:/i, "https:")) ? v.replace(/^http:/i, "https:") : null;
  if (t === "instagram") return "https://www.instagram.com/" + handle(v);
  if (t === "tiktok") return "https://www.tiktok.com/@" + handle(v);
  if (t === "snapchat") return "https://www.snapchat.com/add/" + handle(v);
  if (t === "facebook") return "https://www.facebook.com/" + handle(v);
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(v)) return "https://" + v;
  return null;
}
function peHTML(key, c) {
  const pg = (c && c.page) || {}, mode = (c && c.mode) || "avis", byT = {};
  (pg.liens || []).forEach((x) => { if (!byT[x.t]) byT[x.t] = x; });
  const avisOn = !c || !c.page || (pg.liens || []).some((x) => x.t === "avis");
  return `<div class="pe" data-pe="${key}">
    <div class="pe-mode" role="radiogroup" aria-label="Ce que la carte ouvre">
      <label class="pe-opt"><input type="radio" name="pe-${key}" value="avis" ${mode !== "page" ? "checked" : ""} /><span><b>${I("star")} Avis Google direct</b><small>La carte ouvre directement la page d'avis</small></span></label>
      <label class="pe-opt"><input type="radio" name="pe-${key}" value="page" ${mode === "page" ? "checked" : ""} /><span><b>${I("list")} Page LGMA</b><small>Avis Google + Insta, TikTok, Snap…</small></span></label>
    </div>
    <div class="pe-body" ${mode === "page" ? "" : "hidden"}>
      <div class="pe-top">
        <label class="pe-f"><span>Titre de la page</span><input class="inp" data-pe-titre maxlength="60" value="${esc(pg.titre || "")}" placeholder="Nom du commerce" /></label>
        <label class="pe-f"><span>Petit texte <i>(facultatif)</i></span><input class="inp" data-pe-texte maxlength="120" value="${esc(pg.texte || "")}" placeholder="Merci de votre visite ! Un avis nous aide beaucoup 🙏" /></label>
        <label class="pe-f pe-col"><span>Couleur</span><input type="color" data-pe-couleur value="${esc(/^#[0-9a-f]{6}$/i.test(pg.couleur || "") ? pg.couleur : "#c6ff3d")}" /></label>
      </div>
      <div class="pe-logo">
        <span class="pe-lp" data-pe-prev>${okLogo(pg.logo) ? `<img src="${esc(pg.logo)}" alt="" />` : I("image")}</span>
        <div><b>Logo du commerce</b><small>Facultatif. Sinon, la page affiche la 1re lettre du nom.</small>
          <span class="pe-lb"><label class="btn btn-ghost btn-sm">${I("upload")} Choisir une image<input type="file" accept="image/*" data-pe-file hidden /></label>${okLogo(pg.logo) ? `<button type="button" class="btn btn-ghost btn-sm" data-pe-rm>Retirer</button>` : ""}</span></div>
        <input type="hidden" data-pe-logo value="${okLogo(pg.logo) ? esc(pg.logo) : ""}" />
      </div>
      <label class="pe-avis"><input type="checkbox" data-pe-avis ${avisOn ? "checked" : ""} /> ${I("star")} Bouton « Laisser un avis Google » en premier <i>(utilise le lien d'avis ci-dessus)</i></label>
      <div class="pe-links">${PE_TYPES.map((x) => `<label class="pe-l"><span>${x.l}</span>${x.t === "autre" ? `<input class="inp pe-lab" data-pe-lab maxlength="30" value="${esc(byT.autre?.l || "")}" placeholder="Texte du bouton" />` : ""}<input class="inp" data-pe-v="${x.t}" value="${esc(byT[x.t]?.src || byT[x.t]?.v || "")}" placeholder="${x.ph}" /></label>`).join("")}</div>
      <small class="muted">Remplis seulement les liens à afficher. Les boutons apparaissent dans cet ordre.</small>
    </div>
  </div>`;
}
// Logo : réduit dans le navigateur (256 px max) et enregistré avec la carte (pas besoin de stockage de fichiers)
const okLogo = (v) => typeof v === "string" && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < 200000;
function logoReduce(file) {
  return new Promise((res, rej) => {
    if (!file || !/^image\//.test(file.type)) return rej(new Error("type"));
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(u);
      const m = 256, k = Math.min(1, m / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
      const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
      cv.getContext("2d").drawImage(img, 0, 0, w, h);
      let out = cv.toDataURL("image/webp", 0.85);
      if (!/^data:image\/webp/.test(out) || out.length > 150000) out = cv.toDataURL("image/png");
      if (out.length > 150000) { const c2 = cv.getContext("2d"); c2.globalCompositeOperation = "destination-over"; c2.fillStyle = "#fff"; c2.fillRect(0, 0, w, h); out = cv.toDataURL("image/jpeg", 0.85); }
      okLogo(out) ? res(out) : rej(new Error("taille"));
    };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error("lecture")); };
    img.src = u;
  });
}
document.addEventListener("change", async (e) => {
  const inp = e.target.closest("[data-pe-file]"); if (!inp) return;
  const pe = inp.closest(".pe");
  try {
    const d = await logoReduce(inp.files[0]);
    pe.querySelector("[data-pe-logo]").value = d;
    pe.querySelector("[data-pe-prev]").innerHTML = `<img src="${d}" alt="" />`;
    if (!pe.querySelector("[data-pe-rm]")) inp.closest(".pe-lb").insertAdjacentHTML("beforeend", `<button type="button" class="btn btn-ghost btn-sm" data-pe-rm>Retirer</button>`);
    toast("Logo ajouté : enregistre la carte pour l'appliquer");
  } catch { toast("Image impossible à utiliser : essaie un PNG ou un JPG"); }
  inp.value = "";
});
document.addEventListener("click", (e) => {
  const rm = e.target.closest("[data-pe-rm]"); if (!rm) return;
  const pe = rm.closest(".pe");
  pe.querySelector("[data-pe-logo]").value = ""; pe.querySelector("[data-pe-prev]").innerHTML = I("image"); rm.remove();
});
// lit l'éditeur → { mode, page } ou { err }
function peRead(root, nomDefaut, url) {
  const mode = root.querySelector(`input[name="pe-${root.dataset.pe}"]:checked`)?.value || "avis";
  if (mode !== "page") return { mode: "avis", page: null };
  const liens = [];
  if (root.querySelector("[data-pe-avis]").checked) { if (!okUrl(url)) return { err: "Ajoute le lien d'avis Google (ou décoche le bouton Avis Google)" }; liens.push({ t: "avis", v: url }); }
  for (const x of PE_TYPES) {
    const inp = root.querySelector(`[data-pe-v="${x.t}"]`), raw = inp.value.trim(); if (!raw) continue;
    const v = peNorm(x.t, raw);
    if (!v) { inp.focus(); return { err: `Lien ${x.l} pas valide : vérifie-le` }; }
    const o = { t: x.t, v: v.slice(0, 600), src: raw.slice(0, 200) };
    if (x.t === "autre") o.l = (root.querySelector("[data-pe-lab]").value.trim() || "Voir le lien").slice(0, 30);
    liens.push(o);
  }
  if (!liens.length) return { err: "Ajoute au moins un lien sur la page LGMA" };
  return { mode: "page", page: { titre: (root.querySelector("[data-pe-titre]").value.trim() || nomDefaut || "").slice(0, 60), texte: root.querySelector("[data-pe-texte]").value.trim().slice(0, 120), couleur: root.querySelector("[data-pe-couleur]").value, ...(okLogo(root.querySelector("[data-pe-logo]").value) ? { logo: root.querySelector("[data-pe-logo]").value } : {}), liens } };
}
document.addEventListener("change", (e) => {
  const r = e.target.closest(".pe-mode input"); if (!r) return;
  const pe = r.closest(".pe"); pe.querySelector(".pe-body").hidden = r.value !== "page";
  const t = pe.querySelector("[data-pe-titre]");
  if (r.value === "page" && t && !t.value) t.value = (pe.dataset.pe === "new" ? $("#nfcForm").nom.value : $("#nfcEditNom")?.value || "").replace(/^(Comptoir|Carte \d+)\s*·\s*/, "");
});
function peReset() { const w = $("#peNew"); if (w) w.innerHTML = peHTML("new", null); }
// ---------- Recherche de commerces Google pour configurer une carte ----------
const GP = window.GOOGLE_PLACES || {};
const REVIEW_URL = (pid) => "https://search.google.com/local/writereview?placeid=" + encodeURIComponent(pid);
const isPlaceId = (v) => /^[A-Za-z0-9_-]{20,}$/.test(v) && !/^https?:/i.test(v);
const gs = { res: [], pick: -1, busy: false };
const gsKey = () => "lgma_gs_" + new Date().toLocaleDateString("fr-CA");
const gsCount = () => { try { return +localStorage.getItem(gsKey()) || 0; } catch { return 0; } };
const gsInc = () => { try { localStorage.setItem(gsKey(), gsCount() + 1); } catch {} };
const gsMax = () => +GP.parJour || 120;
let gsLib = null;
function loadPlaces() {
  if (gsLib) return gsLib;
  gsLib = new Promise((res, rej) => {
    window.__gsReady = () => google.maps.importLibrary("places").then(res, rej);
    window.gm_authFailure = () => { gsLib = null; gsMsg("err", "Google refuse la clé : vérifie dans Google Cloud qu'elle autorise bien lgma-services.com et « Places API (New) »."); };
    const sc = document.createElement("script");
    sc.src = "https://maps.googleapis.com/maps/api/js?key=" + encodeURIComponent(GP.key) + "&v=weekly&language=fr&region=FR&loading=async&callback=__gsReady";
    sc.async = true;
    sc.onerror = () => { gsLib = null; rej(new Error("chargement")); };
    document.head.appendChild(sc);
  });
  return gsLib;
}
function gsMsg(kind, txt) { const el = $("#gsInfo"); if (el) el.innerHTML = txt ? `<span class="gs-${kind}">${esc(txt)}</span>` : `${gsCount()}/${gsMax()} recherches aujourd'hui`; }
function gsRender() {
  $("#gsRes").innerHTML = gs.res.length ? `<div class="gs-list">${gs.res.map((p, i) => `<button type="button" class="gs-item ${i === gs.pick ? "on" : ""}" data-gs="${i}">${I(i === gs.pick ? "check" : "store")}<span><b>${esc(p.nom)}</b><small>${esc(p.adresse)}</small></span></button>`).join("")}</div>` : "";
}
function setReviewUrl(url) {
  const inp = $("#nfcUrlNew"); if (!inp) return;
  inp.value = url; updateTest();
}
function updateTest() {
  const inp = $("#nfcUrlNew"), t = $("#nfcTest"); if (!inp || !t) return;
  let v = inp.value.trim();
  if (isPlaceId(v)) { v = REVIEW_URL(v); inp.value = v; }
  t.hidden = !okUrl(v); t.href = okUrl(v) ? v : "#";
}
async function gsSearch() {
  const q = $("#gsQ").value.trim().replace(/\s+/g, " ");
  if (q.length < 3) { gsMsg("err", "Tape au moins le nom du commerce et la ville."); $("#gsQ").focus(); return; }
  if (gs.busy) return;
  if (!api.demo && !GP.key) { gsMsg("err", "Pas de clé Google dans firebase-config.js."); return; }
  if (gsCount() >= gsMax()) { gsMsg("err", `Limite de ${gsMax()} recherches atteinte pour aujourd'hui. Colle le lien à la main, ou réessaie demain.`); return; }
  gs.busy = true; $("#gsBtn").disabled = true; gsMsg("ok", "Recherche…");
  try {
    let list;
    if (api.demo) {
      await new Promise((r) => setTimeout(r, 400));
      list = [{ id: "ChIJDemoKebabLaSeine0001", nom: "Kebab La Seine", adresse: "12 Quai de Paris, 76000 Rouen, France" }, { id: "ChIJDemoKebabLaSeine0002", nom: "La Seine Kebab & Tacos", adresse: "45 Rue Jeanne d'Arc, 76000 Rouen, France" }];
    } else {
      const { Place } = await loadPlaces();
      gsInc();
      const { places } = await Place.searchByText({ textQuery: q, fields: ["id", "displayName", "formattedAddress"], language: "fr", region: "fr", maxResultCount: 8 });
      list = (places || []).map((p) => ({ id: p.id, nom: p.displayName || "", adresse: p.formattedAddress || "" }));
    }
    gs.res = list; gs.pick = -1; gsRender();
    if (!list.length) gsMsg("err", "Aucun commerce trouvé. Essaie avec le nom exact et la ville, ou colle le lien à la main.");
    else gsMsg("", "");
  } catch (err) {
    console.warn("Recherche Google :", err);
    const m = String(err && (err.message || err.code) || err);
    if (/RESOURCE_EXHAUSTED|quota|429/i.test(m)) gsMsg("err", "Limite de recherches Google atteinte pour aujourd'hui. Colle le lien à la main, ou réessaie demain.");
    else if (/PERMISSION_DENIED|REQUEST_DENIED|Referer|API key|403|not authorized|billing/i.test(m)) gsMsg("err", "Google refuse la recherche : vérifie la clé (sites autorisés, Places API (New) activée, facturation associée).");
    else gsMsg("err", "La recherche n'a pas marché. Vérifie ta connexion et réessaie.");
  } finally { gs.busy = false; $("#gsBtn").disabled = false; }
}
document.addEventListener("click", (e) => {
  if (e.target.closest("#gsBtn")) { gsSearch(); return; }
  const it = e.target.closest("[data-gs]"); if (!it) return;
  const p = gs.res[+it.dataset.gs]; if (!p) return;
  gs.pick = +it.dataset.gs; gsRender();
  setReviewUrl(REVIEW_URL(p.id));
  const f = $("#nfcForm"); if (f && !f.nom.value.trim()) f.nom.value = p.nom.slice(0, 80);
  gsMsg("ok", "✓ Lien d'avis rempli. Clique sur « Tester » pour vérifier, puis crée la carte.");
});
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "gsQ") { e.preventDefault(); gsSearch(); } });
document.addEventListener("input", (e) => { if (e.target.id === "nfcUrlNew") updateTest(); });
document.addEventListener("toggle", (e) => {
  if (e.target.id !== "nfcCreate") return;
  if (e.target.open) gsMsg("", "");
  else if (ui.nfcFromVente) { ui.nfcFromVente = ""; } // formulaire fermé sans créer : on oublie la vente
}, true);
document.addEventListener("submit", async (e) => {
  if (e.target.id !== "nfcForm") return;
  e.preventDefault();
  const f = e.target;
  if (isPlaceId(f.url.value.trim())) f.url.value = REVIEW_URL(f.url.value.trim());
  const nom = f.nom.value.trim(), url = f.url.value.trim();
  if (!nom) { toast("Donne un nom à la carte"); f.nom.focus(); return; }
  const pe = peRead($("#peNew .pe"), nom, url);
  if (pe.err) { toast(pe.err); return; }
  if (pe.mode === "avis" && !okUrl(url)) { toast("Colle le lien complet de la page d'avis (https://…)"); f.url.focus(); return; }
  let id = nfcId(); while (cartes.some((c) => c.id === id)) id = nfcId();
  try {
    await api.setCarte(id, { nom: nom.slice(0, 80), url: url.slice(0, 600), mode: pe.mode, ...(pe.page ? { page: pe.page } : {}), actif: true, scans: 0, orderId: f.client.value || "", createdAt: Date.now() }, true);
    f.reset(); peReset(); gs.res = []; gs.pick = -1; gsRender(); $("#gsQ").value = ""; updateTest(); $("#nfcCreate").open = false; ui.nfcOpen = id; ui.nfcQ = ""; if ($("#nfcSearch")) $("#nfcSearch").value = "";
    if (ui.nfcFromVente) {
      const v = ventes.find((x) => x.id === ui.nfcFromVente);
      if (v) {
        const ids = [...(v.carteIds || []), id];
        api.setVente(v.id, { cartesCreees: (v.cartesCreees || 0) + 1, carteIds: ids }).catch(() => {});
        if (v.suiviToken) { api.setCarte(id, { suiviToken: v.suiviToken }).catch(() => {}); syncNfcSuivi(v, { carteIds: ids, carteId: ids[0] }); }
      }
      ui.nfcFromVente = "";
    }
    toast("Carte créée et son lien copié ! Écris-le sur la carte NFC");
    setTimeout(() => navigator.clipboard?.writeText(nfcUrl(id)).catch(() => {}), 50);
  } catch (err) { console.error(err); toast("Impossible de créer la carte (règles Firestore ?)"); }
});
document.addEventListener("click", async (e) => {
  const cp = e.target.closest("[data-nfc-copy]");
  if (cp) { navigator.clipboard?.writeText(nfcUrl(cp.dataset.nfcCopy)).then(() => toast("Lien de la carte copié")); return; }
  const ed = e.target.closest("[data-nfc-edit]");
  if (ed) { ui.nfcEdit = ed.dataset.nfcEdit; renderNfc(); setTimeout(() => $("#nfcEditNom")?.focus(), 30); return; }
  if (e.target.closest("[data-nfc-cancel]")) { ui.nfcEdit = null; renderNfc(); return; }
  const sv = e.target.closest("[data-nfc-save]");
  if (sv) {
    const url = $("#nfcEditUrl").value.trim(), nom = $("#nfcEditNom").value.trim().replace(/\s+/g, " ").slice(0, 80);
    if (!nom) { toast("Donne un nom à la carte"); $("#nfcEditNom").focus(); return; }
    const c = cartes.find((x) => x.id === sv.dataset.nfcSave); if (!c) return;
    const pe = peRead($('.pe[data-pe="edit"]'), nom, url);
    if (pe.err) { toast(pe.err); return; }
    if (pe.mode === "avis" && !okUrl(url)) { toast("Colle un lien complet (https://…)"); $("#nfcEditUrl").focus(); return; }
    const renomme = nom !== (c.nom || ""), dest = url !== (c.url || "") || pe.mode !== (c.mode || "avis") || JSON.stringify(pe.page || null) !== JSON.stringify(c.page || null);
    if (!renomme && !dest) { ui.nfcEdit = null; renderNfc(); return; }
    try {
      await api.setCarte(c.id, { nom, url, mode: pe.mode, page: pe.page || null });
      if (renomme) await renameNfcSuivi(c, nom);
      ui.nfcEdit = null;
      toast(renomme && dest ? "Nom et destination mis à jour, aussi sur la page du client" : renomme ? (c.suiviToken ? "Carte renommée, aussi sur la page de suivi du client" : "Carte renommée") : "Destination mise à jour : pas besoin de reprogrammer la carte");
    } catch (err) { console.error(err); toast("Impossible d'enregistrer"); }
    return;
  }
  const tg = e.target.closest("[data-nfc-toggle]");
  if (tg) { const c = cartes.find((x) => x.id === tg.dataset.nfcToggle); if (c) api.setCarte(c.id, { actif: c.actif === false }).then(() => toast(c.actif === false ? "Carte activée" : "Carte désactivée")).catch(() => toast("Action impossible")); return; }
  const del = e.target.closest("[data-nfc-del]");
  if (del) {
    if (!del.dataset.sure) { del.dataset.sure = "1"; del.classList.add("danger-on"); toast("Clique encore pour supprimer : la carte ne fonctionnera plus"); setTimeout(() => { delete del.dataset.sure; del.classList.remove("danger-on"); }, 4000); return; }
    const dc = cartes.find((x) => x.id === del.dataset.nfcDel);
    const dv = venteByToken(dc?.suiviToken);
    if (dv) { const ids = (dv.carteIds || []).filter((x) => x !== dc.id); api.setVente(dv.id, { carteIds: ids, cartesCreees: Math.max(0, (dv.cartesCreees || 1) - 1) }).catch(() => {}); syncNfcSuivi(dv, { carteIds: ids, carteId: ids[0] || "" }); }
    else if (dc?.suiviToken) { api.delNfcSuivi(dc.suiviToken).catch(() => {}); }
    api.delCarte(del.dataset.nfcDel).then(() => toast("Carte supprimée")).catch(() => toast("Suppression impossible"));
  }
});
document.addEventListener("click", async (e) => {
  if (!e.target.closest("#nfcList")) return;
  const p = e.target.closest("[data-nsp]");
  if (p) { ui.nfcPeriod = p.dataset.nsp; renderNfc(); return; }
  const g = e.target.closest("[data-nfc-sgen]");
  if (g) {
    const t = nfcToken();
    try { await api.setNfcSuivi(t, { carteId: g.dataset.nfcSgen, createdAt: Date.now() }); await api.setCarte(g.dataset.nfcSgen, { suiviToken: t }); navigator.clipboard?.writeText(nfcStatsUrl(t)).catch(() => {}); toast("Adresse de suivi créée et copiée : envoie-la à ton client"); }
    catch (err) { console.error(err); toast("Impossible de créer l'adresse (règles Firestore ?)"); }
    return;
  }
  const sc = e.target.closest("[data-nfc-scopy]");
  if (sc) { navigator.clipboard?.writeText(nfcStatsUrl(sc.dataset.nfcScopy)).then(() => toast("Adresse de suivi copiée")); return; }
  const sd = e.target.closest("[data-nfc-sdel]");
  if (sd) {
    if (!sd.dataset.sure) { sd.dataset.sure = "1"; sd.innerHTML = `${I("trash-2")} Confirmer : le client ne pourra plus voir ses stats`; return; }
    const c = cartes.find((x) => x.id === sd.dataset.nfcSdel);
    const dv = venteByToken(c?.suiviToken);
    try {
      if (dv) { const ids = (dv.carteIds || []).filter((x) => x !== c.id); await syncNfcSuivi(dv, { carteIds: ids, carteId: ids[0] || "" }); await api.setVente(dv.id, { carteIds: ids }); }
      else if (c?.suiviToken) await api.delNfcSuivi(c.suiviToken);
      await api.setCarte(sd.dataset.nfcSdel, { suiviToken: "" }); toast(dv ? "Carte retirée de la page de suivi de la commande" : "Adresse de suivi supprimée");
    } catch { toast("Suppression impossible"); }
    return;
  }
  // Clic sur la carte (hors boutons et champs) = ouvrir / fermer les stats
  if (e.target.closest("button:not([data-nfc-open]), a, input, select, label, textarea, .pe, .nfc-edit, .nfc-detail")) return;
  const row = e.target.closest("[data-nfc-open]");
  if (row) { ui.nfcOpen = ui.nfcOpen === row.dataset.nfcOpen ? null : row.dataset.nfcOpen; renderNfc(); }
});
document.addEventListener("keydown", (e) => { if ((e.target.id === "nfcEditUrl" || e.target.id === "nfcEditNom") && e.key === "Enter") { e.preventDefault(); $("[data-nfc-save]")?.click(); } });

/* =========================================================
   CODES PROMO (réduction sur le 1er mois, paiement mensuel)
   ========================================================= */
let promos = [], promosLoaded = false;
const promoUses = (code) => allOrders.filter((o) => o.promo?.code === code && !o.supprime).length;
const promoExpired = (p) => p.expire && p.expire < toDateInput(new Date());
const promoFull = (p) => p.max && promoUses(p.code) >= p.max;
const promoLive = (p) => p.actif && !promoExpired(p) && !promoFull(p);
const promoBadge = (o) => (o.promo?.code ? `<span class="promo-badge" title="Code promo ${esc(o.promo.code)} : −${o.promo.pct} % sur le 1er mois">${I("ticket-percent")} ${esc(o.promo.code)} −${o.promo.pct}%</span>` : "");
function onPromos(list) {
  promos = list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)); promosLoaded = true;
  // Désactive automatiquement un code arrivé à son nombre max d'utilisations
  promos.filter((p) => p.actif && promoFull(p)).forEach((p) => api.setPromo(p.code, { actif: false }).catch(() => {}));
  if (ui.view === "promos") renderPromos();
}
function renderPromos() {
  if (!$("#promoList")) return;
  const live = promos.filter(promoLive).length;
  const used = allOrders.filter((o) => o.promo?.code && !o.supprime);
  const saved = used.reduce((s, o) => s + r2(o.total * o.promo.pct / 100), 0);
  $("#promoKpis").innerHTML = [
    { c: "#c6ff3d", ic: "ticket-percent", l: "Codes actifs", v: live, p: `${promos.length} code${promos.length > 1 ? "s" : ""} au total` },
    { c: "#a78bfa", ic: "inbox", l: "Commandes avec code", v: used.length, p: "Toutes périodes" },
    { c: "#f472b6", ic: "wallet", l: "Réductions accordées", v: `${euro(saved)}<span>€</span>`, p: "Sur les 1ers mois" },
  ].map((x) => `<div class="kpi" style="--c:${x.c}"><small><span>${x.l}</span><i class="kpi-ic">${I(x.ic)}</i></small><strong>${x.v}</strong><p>${x.p}</p></div>`).join("");
  $("#promoList").innerHTML = !promosLoaded ? rowSk(3) : promos.length ? promos.map((p) => {
    const n = promoUses(p.code);
    const st = !p.actif ? ["Désactivé", "off"] : promoExpired(p) ? ["Expiré", "off"] : promoFull(p) ? ["Épuisé", "off"] : ["Actif", "on"];
    return `<div class="promo-row ${st[1]}">
      <span class="promo-code">${esc(p.code)}</span>
      <span class="promo-pct">−${p.pct} %</span>
      <div class="prio-main"><b>${n} utilisation${n > 1 ? "s" : ""}${p.max ? ` / ${p.max}` : ""}</b><small>${p.expire ? `Valable jusqu'au ${fmtDay(new Date(p.expire + "T12:00"))}` : "Sans date de fin"}${p.note ? ` · ${esc(p.note)}` : ""}</small></div>
      <span class="promo-st ${st[1]}">${st[0]}</span>
      <div class="promo-acts">
        <button class="icon-btn" data-promo-copy="${esc(p.code)}" title="Copier le code">${I("clipboard")}</button>
        <button class="btn btn-ghost btn-sm" data-promo-toggle="${esc(p.code)}">${p.actif ? "Désactiver" : "Activer"}</button>
        <button class="icon-btn" data-promo-del="${esc(p.code)}" title="Supprimer">${I("trash-2")}</button>
      </div>
    </div>`;
  }).join("") : empty("ticket-percent", "Aucun code promo pour l'instant.", "Crée ton premier code ci-dessus : tes clients pourront le saisir au moment de commander.");
}
document.addEventListener("submit", async (e) => {
  if (e.target.id !== "promoForm") return;
  e.preventDefault();
  const f = e.target;
  const code = f.code.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  const pct = Math.round(+f.pct.value);
  if (code.length < 3 || code.length > 20) { toast("Le code doit faire entre 3 et 20 lettres ou chiffres"); f.code.focus(); return; }
  if (!(pct >= 1 && pct <= 90)) { toast("La réduction doit être entre 1 et 90 %"); f.pct.focus(); return; }
  if (promos.some((p) => p.code === code)) { toast(`Le code ${code} existe déjà`); return; }
  const data = { pct, actif: true, expire: f.expire.value || "", max: f.max.value ? Math.max(1, Math.round(+f.max.value)) : 0, note: f.note.value.trim().slice(0, 80), createdAt: Date.now() };
  try { await api.setPromo(code, data, true); f.reset(); toast(`Code ${code} créé : −${pct} % sur le 1er mois`); confetti(); }
  catch (err) { console.error(err); toast("Impossible de créer le code (règles Firestore ?)"); }
});
document.addEventListener("input", (e) => { if (e.target.id === "promoCodeIn") { const p = e.target.selectionStart; e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); try { e.target.setSelectionRange(p, p); } catch {} } });
document.addEventListener("click", async (e) => {
  const cp = e.target.closest("[data-promo-copy]");
  if (cp) { navigator.clipboard?.writeText(cp.dataset.promoCopy).then(() => toast("Code copié")); return; }
  const tg = e.target.closest("[data-promo-toggle]");
  if (tg) { const p = promos.find((x) => x.code === tg.dataset.promoToggle); if (p) api.setPromo(p.code, { actif: !p.actif }).then(() => toast(p.actif ? `Code ${p.code} désactivé` : `Code ${p.code} activé`)).catch(() => toast("Action impossible")); return; }
  const del = e.target.closest("[data-promo-del]");
  if (del) {
    if (!del.dataset.sure) { del.dataset.sure = "1"; del.classList.add("danger-on"); toast("Clique encore sur la corbeille pour supprimer le code"); setTimeout(() => { delete del.dataset.sure; del.classList.remove("danger-on"); }, 4000); return; }
    api.delPromo(del.dataset.promoDel).then(() => toast("Code supprimé")).catch(() => toast("Suppression impossible"));
  }
});

/* =========================================================
   JOURNAL DES CONNEXIONS
   Chaque connexion (mot de passe + code) et chaque réouverture du panel est notée avec l'appareil.
   Les tentatives refusées (mauvais mot de passe ou mauvais code) aussi.
   ========================================================= */
let justLoggedIn = false;
// ---------- Déconnexion d'un appareil à distance ----------
// Les règles Firestore refusent toute donnée à une session révoquée : l'appareil perd l'accès tout de suite,
// et s'il a le panel ouvert, il est déconnecté. Pour revenir, il faudra le mot de passe ET le code A2F.
let mySession = 0, sessDoc = { revoques: [], avant: 0, garde: 0 }, sessOk = false, kicked = false;
const sessionRevoked = (sid) => !!sid && ((sessDoc.revoques || []).includes(sid) || (!!sessDoc.avant && sid * 1000 <= sessDoc.avant && sid !== sessDoc.garde));
function onSessions(d) {
  sessDoc = d; sessOk = true;
  if (sessionRevoked(mySession)) return kickMe();
  if (journalLoaded) onJournal(journalC, journalT);
}
function onSessionsErr(err) { if (err?.code === "permission-denied" && sessOk) kickMe(); }
function kickMe() {
  if (kicked || api.demo) return; kicked = true;
  try { sessionStorage.setItem("lgma_kicked", "1"); } catch {}
  api.logout().finally(() => location.reload());
}
// sessions vues pour un appareil (la plus récente d'abord)
const deviceSessions = (did) => [...new Set(journalC.filter((c) => c.deviceId === did && c.session).sort((a, b) => b.at - a.at).map((c) => c.session))];
// un appareil est « déconnecté » si sa dernière session est révoquée
// (ou, pour une connexion d'avant la mise à jour, s'il ne s'est pas reconnecté depuis « Déconnecter tous les autres »)
function deviceKicked(did) {
  if (did === deviceId()) return false;
  const s = deviceSessions(did);
  if (s.length) return sessionRevoked(s[0]);
  const last = Math.max(0, ...journalC.filter((c) => c.deviceId === did).map((c) => c.at));
  return !!sessDoc.avant && last > 0 && last <= sessDoc.avant;
}
let journalC = [], journalT = [], journalLoaded = false;
function deviceId() {
  try { let id = localStorage.getItem("lgma_device_id"); if (!id) { id = Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join(""); localStorage.setItem("lgma_device_id", id); } return id; }
  catch { return "inconnu"; }
}
function deviceInfo() {
  const ua = navigator.userAgent || "";
  const nav = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox\/|FxiOS/.test(ua) ? "Firefox" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Navigateur";
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X|Macintosh/.test(ua) ? "Mac" : /CrOS/.test(ua) ? "Chromebook" : /Linux/.test(ua) ? "Linux" : "Autre";
  const mobile = /iPhone|Android.*Mobile|Mobile/.test(ua) && os !== "iPad";
  let fuseau = ""; try { fuseau = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch {}
  return { deviceId: deviceId(), appareil: `${nav} · ${os}`, navigateur: nav, os, mobile, ecran: `${screen.width}×${screen.height}`, langue: (navigator.language || "").slice(0, 12), fuseau: fuseau.slice(0, 40) };
}
function logConnexion(user) {
  // une vraie connexion (mot de passe + code) est toujours notée ; une réouverture du panel, au plus une fois toutes les 6 h par appareil
  const type = justLoggedIn ? "connexion" : "ouverture";
  justLoggedIn = false;
  if (type === "ouverture") {
    try { const last = +localStorage.getItem("lgma_last_open") || 0; if (Date.now() - last < 6 * 3600e3) return; } catch {}
  }
  try { localStorage.setItem("lgma_last_open", String(Date.now())); } catch {}
  api.logConnexion?.({ type, email: String(user.email || "").slice(0, 120), ...deviceInfo(), ...(mySession ? { session: mySession } : {}) }).catch((e) => console.warn("journal :", e.code || e));
}
function logTentative(motif, email) {
  const d = deviceInfo();
  api?.logTentative?.({ motif, email: String(email || "").slice(0, 120), deviceId: d.deviceId, appareil: d.appareil }).catch(() => {});
}
function onJournal(C, T) {
  journalC = C; journalT = T; journalLoaded = true;
  const nv = journalNewDevices();
  if ($("#setJournalState")) $("#setJournalState").textContent = nv.length ? `${nv.length} nouvel appareil à vérifier` : journalT.filter((t) => Date.now() - t.at < 864e5).length ? "Tentatives refusées aujourd'hui" : (C[0] ? `Dernière connexion ${ago(new Date(C[0].at))}` : "Aucune connexion notée");
  if ($("#badgeJournal")) $("#badgeJournal").textContent = journalInboxItems().filter((x) => !inboxDis[x.key]).length || "";
  if (ui.view === "journal") renderJournal();
  renderInbox();
}
// appareils vus pour la première fois ces 7 derniers jours, autres que celui-ci
function journalNewDevices() {
  const first = {};
  [...journalC].sort((a, b) => a.at - b.at).forEach((c) => { if (!(c.deviceId in first)) first[c.deviceId] = c; });
  let okList = []; try { okList = JSON.parse(localStorage.getItem("lgma_devices_ok") || "[]"); } catch {}
  return Object.values(first).filter((c) => c.deviceId !== deviceId() && Date.now() - c.at < 7 * 864e5 && !okList.includes(c.deviceId) && !deviceKicked(c.deviceId));
}
function journalInboxItems() {
  const out = journalNewDevices().map((c) => ({ key: `jnew:${c.deviceId}`, p: 0, ic: "shield-alert", c: "#f87171", t: `Connexion depuis un nouvel appareil`, s: `${c.appareil} · ${fmtFull(new Date(c.at))}. Si ce n'est pas toi, change ton mot de passe.`, journal: 1 }));
  const recent = journalT.filter((t) => Date.now() - t.at < 864e5);
  if (recent.length >= 3) out.push({ key: `jtent:${recent[0].id}`, p: 1, ic: "lock", c: "#fbbf24", t: `${recent.length} tentatives de connexion refusées`, s: `Ces dernières 24 h · dernière ${ago(new Date(recent[0].at))}`, journal: 1 });
  return out;
}
function renderJournal() {
  if (!$("#journalList")) return;
  if (!journalLoaded) { $("#journalList").innerHTML = `<div class="empty-state">Chargement…</div>`; return; }
  const me = deviceId(), nv = new Set(journalNewDevices().map((c) => c.deviceId));
  const devices = {}; journalC.forEach((c) => { (devices[c.deviceId] ||= { ...c, n: 0, last: 0, first: Infinity }); const d = devices[c.deviceId]; d.n++; d.last = Math.max(d.last, c.at); d.first = Math.min(d.first, c.at); });
  const all = Object.values(devices).sort((a, b) => b.last - a.last);
  const dl = all.filter((d) => !deviceKicked(d.deviceId)), nOff = all.length - dl.length;
  const t24 = journalT.filter((t) => Date.now() - t.at < 864e5).length;
  $("#journalKpis").innerHTML = [
    { c: "#34d399", ic: "log-in", l: "Dernière connexion", v: journalC[0] ? ago(new Date(journalC[0].at)) : "—", p: journalC[0] ? esc(journalC[0].appareil) : "" },
    { c: "#a78bfa", ic: "smartphone", l: "Appareils connectés", v: dl.length, p: nv.size ? `<b style="color:#fca5a5">${nv.size} nouveau${nv.size > 1 ? "x" : ""} à vérifier</b>` : "Aucun appareil inconnu" },
    { c: t24 ? "#fbbf24" : "#22d3ee", ic: "lock", l: "Refusées (24 h)", v: t24, p: `${journalT.length} au total` },
  ].map((x) => `<div class="kpi" style="--c:${x.c}"><small><span>${x.l}</span><i class="kpi-ic">${I(x.ic)}</i></small><strong style="font-size:${String(x.v).length > 6 ? "22px" : ""}">${x.v}</strong><p>${x.p}</p></div>`).join("");
  $("#journalDevices").innerHTML = dl.length ? dl.map((d) => `<div class="jdev ${d.deviceId === me ? "me" : ""} ${nv.has(d.deviceId) ? "new" : ""}">
      <span class="jdev-ic">${I(d.mobile ? "smartphone" : "monitor")}</span>
      <div class="prio-main"><b>${esc(d.appareil)} ${d.deviceId === me ? `<em class="jtag ok">Cet appareil</em>` : ""}${nv.has(d.deviceId) ? `<em class="jtag bad">Nouveau</em>` : ""}</b><small>${d.n} connexion${d.n > 1 ? "s" : ""} · dernière ${ago(new Date(d.last))} · écran ${esc(d.ecran || "?")}${d.fuseau ? ` · ${esc(d.fuseau)}` : ""}</small></div>
      <div class="jdev-btns">
      ${nv.has(d.deviceId) && !deviceKicked(d.deviceId) ? `<button class="btn btn-ghost btn-sm" data-jok="${esc(d.deviceId)}">${I("check")} C'est moi</button>` : ""}
      ${d.deviceId === me ? "" : deviceKicked(d.deviceId) ? `<em class="jtag off">${I("log-out")} Déconnecté</em>` : `<button class="btn btn-ghost btn-sm jkick" data-jkick="${esc(d.deviceId)}">${I("log-out")} Déconnecter</button>`}
      </div>
    </div>`).join("") + (nOff ? `<p class="muted small jdev-off">${I("log-out")} ${nOff} appareil${nOff > 1 ? "s" : ""} déconnecté${nOff > 1 ? "s" : ""} masqué${nOff > 1 ? "s" : ""}. S'il se reconnecte (mot de passe + code), il réapparaîtra ici.</p>` : "")
    : empty("monitor", "Aucune connexion notée pour l'instant.");
  const rows = [...journalC.map((c) => ({ ...c })), ...journalT.map((t) => ({ ...t }))].sort((a, b) => b.at - a.at).slice(0, 60);
  $("#journalList").innerHTML = rows.length ? rows.map((r) => {
    const tent = r.kind === "tentative";
    const label = tent ? (r.motif === "code" ? "Code A2F refusé" : "Mot de passe refusé") : r.type === "ouverture" ? "Panel rouvert (déjà connecté)" : "Connexion (mot de passe + code)";
    return `<div class="jrow ${tent ? "bad" : ""}">
      <span class="jrow-ic">${I(tent ? "shield-x" : r.type === "ouverture" ? "rotate-ccw" : "log-in")}</span>
      <div class="prio-main"><b>${label}</b><small>${esc(r.appareil || "Appareil inconnu")}${r.deviceId === me ? " · cet appareil" : ""}${tent && r.email ? ` · ${esc(r.email)}` : ""}</small></div>
      <span class="jrow-at">${fmtFull(new Date(r.at))}</span>
    </div>`;
  }).join("") : empty("shield-check", "Rien à signaler.");
}
document.addEventListener("click", (e) => {
  const ok = e.target.closest("[data-jok]");
  if (ok) { try { const l = JSON.parse(localStorage.getItem("lgma_devices_ok") || "[]"); l.push(ok.dataset.jok); localStorage.setItem("lgma_devices_ok", JSON.stringify(l)); } catch {} toast("Appareil marqué comme le tien"); renderJournal(); renderInbox(); onJournal(journalC, journalT); return; }
  const kb = e.target.closest("[data-jkick]");
  if (kb) {
    const ids = deviceSessions(kb.dataset.jkick).filter((x) => x !== mySession);
    if (!ids.length) { toast("Cet appareil s'est connecté avant la mise à jour : utilise « Déconnecter tous les autres appareils »"); return; }
    if (!sureClick(kb, "Clique encore pour déconnecter cet appareil")) return;
    api.revokeSessions?.(ids).then(() => toast("Appareil déconnecté à distance 🔒")).catch(() => toast("Impossible : vérifie que les nouvelles règles Firestore sont publiées"));
    return;
  }
  const ka = e.target.closest("#jKickAll");
  if (ka) {
    if (!mySession && !api.demo) { toast("Recharge la page puis réessaie"); return; }
    if (!sureClick(ka, "Clique encore : tous les autres appareils seront déconnectés")) return;
    api.revokeAllBut?.(mySession).then(() => toast("Tous les autres appareils sont déconnectés 🔒")).catch(() => toast("Impossible : vérifie que les nouvelles règles Firestore sont publiées"));
    return;
  }
  const cl = e.target.closest("#journalClear");
  if (cl) { if (!sureClick(cl, "Clique encore pour effacer tout l'historique")) return; api.clearJournal?.().then(() => toast("Historique effacé")).catch(() => toast("Effacement impossible")); }
});

/* =========================================================
   STOCK DE CARTES NFC (affiché sur la boutique)
   1 carte = 1 du stock · pack de 2 = 2 du stock · retiré automatiquement au retour de Stripe
   ========================================================= */
let stock = null, stockLoaded = false;
function onStock(v) {
  stock = v; stockLoaded = true;
  if (ui.view === "nfc") renderStock();
  if (ui.view === "ventes") renderVentes();
}
function renderStock() {
  const box = $("#stockBox"); if (!box) return;
  if (!stockLoaded) { box.innerHTML = `<div class="sk" style="height:90px"></div>`; return; }
  const n = stock ? Math.max(0, stock.cartes) : null;
  const st = n == null ? ["Pas réglé", "off"] : n === 0 ? ["Rupture", "out"] : n <= 4 ? ["Stock bas", "low"] : ["En stock", "on"];
  if (document.activeElement?.id === "stockIn") return;
  box.innerHTML = `
    <div class="stock-main">
      <div class="stock-num ${st[1]}"><b>${n == null ? "—" : n}</b><span>carte${n === 1 ? "" : "s"} en stock</span><em>${st[0]}</em></div>
      <div class="stock-site">
        <small>Affiché sur la boutique</small>
        ${n == null ? `<p>Règle ton stock pour l'afficher sur le site. Tant qu'il n'est pas réglé, les ventes restent ouvertes sans limite.</p>` : `
        <div><span>1 carte NFC</span><b>${n === 0 ? "Rupture" : `${n} en stock`}</b></div>
        <div><span>Pack 2 cartes</span><b>${Math.floor(n / 2) === 0 ? "Rupture" : `${Math.floor(n / 2)} pack${Math.floor(n / 2) > 1 ? "s" : ""} en stock`}</b></div>`}
      </div>
    </div>
    <form class="stock-form" id="stockForm" autocomplete="off">
      <button type="button" class="icon-btn" data-stock-add="-1" title="Retirer 1">−</button>
      <input class="inp" id="stockIn" type="number" min="0" max="9999" step="1" value="${n ?? ""}" placeholder="Ex : 16" />
      <button type="button" class="icon-btn" data-stock-add="1" title="Ajouter 1">+</button>
      <button class="btn btn-primary btn-sm" type="submit">${I("check")} Enregistrer</button>
      <button type="button" class="btn btn-ghost btn-sm" data-stock-add="10">+10 reçues</button>
    </form>
    <p class="muted small" style="margin-top:10px">Le stock baisse tout seul quand un client paie sur la boutique (−1 pour une carte, −2 pour un pack). Si tu annules une commande, les cartes sont remises en stock.${stock?.majLe ? ` Dernière mise à jour : ${ago(new Date(stock.majLe))}.` : ""}</p>`;
}
document.addEventListener("submit", (e) => {
  if (e.target.id !== "stockForm") return;
  e.preventDefault();
  const v = Math.round(+$("#stockIn").value);
  if (!($("#stockIn").value !== "" && v >= 0 && v <= 9999)) { toast("Entre un nombre de cartes (0 ou plus)"); return; }
  $("#stockIn").blur();
  api.setStock(v).then(() => toast(`Stock mis à jour : ${v} carte${v > 1 ? "s" : ""}`)).catch(() => toast("Impossible d'enregistrer le stock (règles Firestore ?)"));
});
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-stock-add]"); if (!b) return;
  const d = +b.dataset.stockAdd;
  const cur = stock ? stock.cartes : 0;
  if (cur + d < 0) { toast("Le stock est déjà à 0"); return; }
  (stock ? api.addStock(d) : api.setStock(Math.max(0, d))).then(() => toast(d > 0 ? `+${d} au stock` : `${d} au stock`)).catch(() => toast("Action impossible"));
});

/* =========================================================
   VENTES DE CARTES NFC (boutique cartes-nfc.html + Stripe)
   attente (pas encore payé) → retour de Stripe = « à vérifier » → payee → expediee
   ========================================================= */
let ventes = [], ventesLoaded = false;
const V_TAB = [["traiter", "À traiter"], ["expediees", "Expédiées"], ["nonfin", "Non finalisées"], ["toutes", "Toutes"]];
const vQte = (v) => (v.pack === "2" ? 2 : 1);
function vState(v) {
  if (v.statut === "expediee" && v.colisLivre) return { k: "livree", l: "Livrée", c: "#34d399", ic: "circle-check" };
  if (v.statut === "expediee") return { k: "expediee", l: "Expédiée · en route", c: "#22d3ee", ic: "truck" };
  if (v.statut === "annulee") return { k: "annulee", l: "Annulée", c: "#9a9ab0", ic: "ban" };
  if (v.statut === "payee") return { k: "payee", l: "Payée · à envoyer", c: "#c6ff3d", ic: "package" };
  if (v.retourLe) return { k: "verif", l: "Payée en ligne · à vérifier", c: "#fbbf24", ic: "credit-card" };
  if (Date.now() - v.createdAt < 2 * 3600e3) return { k: "encours", l: "Paiement en cours", c: "#a78bfa", ic: "hourglass" };
  return { k: "nonfin", l: "Paiement non finalisé", c: "#f87171", ic: "circle-x" };
}
const vInTab = (v, t) => { const k = vState(v).k; return t === "toutes" || (t === "traiter" ? ["verif", "payee"].includes(k) : t === "expediees" ? ["expediee", "livree"].includes(k) : ["nonfin", "encours", "annulee"].includes(k)); };
const venteByToken = (t) => (t ? ventes.find((v) => v.suiviToken === t) : null);
// Met à jour la page de suivi du client (stats-nfc.html?t=…) quand la commande avance
// Renommer une carte : le titre de la page de suivi du client suit (si c'est sa seule carte)
async function renameNfcSuivi(c, nom) {
  const t = c.suiviToken; if (!t) return;
  const v = venteByToken(t);
  const seule = !v || (v.carteIds || []).filter(Boolean).length <= 1;
  if (seule) await api.mergeNfcSuivi(t, { titre: nom }).catch((e) => console.warn("suivi :", e));
  if (nfcChats.some((x) => x.id === t)) api.setNfcChat(t, { nom }).catch(() => {});
}
function syncNfcSuivi(v, patch) {
  if (!v?.suiviToken) return Promise.resolve();
  return api.mergeNfcSuivi(v.suiviToken, { venteId: v.id, commerce: v.commerce, qte: vQte(v), ...patch }).catch((e) => console.warn("suivi :", e));
}
const vAdresse = (v) => [v.nom, v.commerce, v.livAdresse, v.livComplement, `${v.livCP} ${v.livVille}`].filter(Boolean).join("\n");
function onVentes(list) {
  ventes = list; ventesLoaded = true;
  const n = ventes.filter((v) => ["verif", "payee"].includes(vState(v).k)).length;
  if ($("#badgeVentes")) $("#badgeVentes").textContent = n || "";
  if ($("#setVentesState")) $("#setVentesState").textContent = n ? `${n} commande${n > 1 ? "s" : ""} à traiter` : "Cartes achetées sur la boutique";
  if (ui.view === "ventes") renderVentes();
  if (ui.view === "stats") renderRevenue();
  renderInbox();
}
function venteInboxItems() {
  return ventes.flatMap((v) => {
    const st = vState(v);
    if (st.k === "verif") return [{ key: `vente:${v.id}:verif`, p: 1, ic: "credit-card", c: "#fbbf24", t: `Carte NFC payée : ${v.commerce}`, s: `${v.prix} € · à vérifier dans Stripe, puis à envoyer`, vente: v.id }];
    if (st.k === "payee") return [{ key: `vente:${v.id}:payee`, p: Date.now() - (v.payeeLe || v.createdAt) > 3 * 864e5 ? 0 : 2, ic: "package", c: "#c6ff3d", t: `Carte NFC à envoyer : ${v.commerce}`, s: `${vQte(v)} carte${vQte(v) > 1 ? "s" : ""} · ${v.livCP} ${v.livVille}`, vente: v.id }];
    return [];
  });
}
function renderVentes() {
  if (!$("#venteList")) return;
  const t = ui.vTab || "traiter";
  const paid = ventes.filter((v) => ["payee", "expediee"].includes(v.statut));
  const mois = new Date(); mois.setDate(1); mois.setHours(0, 0, 0, 0);
  const caMois = paid.filter((v) => (v.payeeLe || v.createdAt) >= +mois).reduce((s, v) => s + (+v.prix || 0), 0);
  const nVerif = ventes.filter((v) => vState(v).k === "verif").length, nEnv = ventes.filter((v) => v.statut === "payee").length;
  $("#venteKpis").innerHTML = [
    { c: "#fbbf24", ic: "credit-card", l: "À vérifier", v: nVerif, p: "Paiements à confirmer dans Stripe" },
    { c: "#c6ff3d", ic: "package", l: "À envoyer", v: nEnv, p: "Payées, à configurer et expédier" },
    { c: "#a78bfa", ic: "nfc", l: "Cartes vendues", v: paid.reduce((s, v) => s + vQte(v), 0), p: stock ? `Stock restant : ${Math.max(0, stock.cartes)} carte${stock.cartes > 1 ? "s" : ""}` : `${paid.length} commande${paid.length > 1 ? "s" : ""} payée${paid.length > 1 ? "s" : ""}` },
    { c: "#f472b6", ic: "wallet", l: "Ventes du mois", v: `${euro(caMois)}<span>€</span>`, p: `${euro(paid.reduce((s, v) => s + (+v.prix || 0), 0))} € au total` },
  ].map((x) => `<div class="kpi" style="--c:${x.c}"><small><span>${x.l}</span><i class="kpi-ic">${I(x.ic)}</i></small><strong>${x.v}</strong><p>${x.p}</p></div>`).join("");
  $("#venteTabs").innerHTML = V_TAB.map(([id, l]) => `<button class="tab ${t === id ? "on" : ""}" data-vtab="${id}">${l}<em>${ventes.filter((v) => vInTab(v, id)).length}</em></button>`).join("");
  const list = ventes.filter((v) => vInTab(v, t));
  if (!ventesLoaded) { $("#venteList").innerHTML = `<div class="empty-state">Chargement…</div>`; return; }
  if (!list.length) { $("#venteList").innerHTML = t === "traiter" ? empty("party-popper", "Rien à traiter, tout est envoyé !", "Les nouvelles commandes de la boutique apparaîtront ici.") : empty("shopping-bag", "Aucune commande ici."); return; }
  $("#venteList").innerHTML = list.map((v) => {
    const st = vState(v), open = ui.vOpen === v.id, q = vQte(v);
    const tel = (v.tel || "").replace(/[^\d+]/g, "");
    return `<div class="vente ${open ? "open" : ""} st-${st.k}" style="--c:${st.c}">
      <div class="vente-head" data-vente="${v.id}">
        <span class="vente-ic">${I(st.ic)}</span>
        <div class="prio-main"><b>${esc(v.commerce)}</b><small>${q} carte${q > 1 ? "s" : ""} · ${esc(v.nom)} · ${ago(new Date(v.createdAt))}</small></div>
        <span class="vente-prix">${v.prix} €</span>
        <span class="vente-st">${st.l}</span>
        <span class="vente-chev">${I(open ? "chevron-up" : "chevron-down")}</span>
      </div>
      ${open ? `<div class="vente-body">
        ${st.k === "verif" ? `<div class="vente-alert warn">${I("shield-check")}<div><b>Le client est revenu de Stripe après le paiement.</b> Vérifie dans Stripe (Paiements) que les ${v.prix} € sont bien arrivés, puis confirme. Réf. à chercher : <code>${esc(v.id)}</code></div></div>` : ""}
        ${st.k === "nonfin" ? `<div class="vente-alert bad">${I("circle-alert")}<div><b>Le client a rempli le formulaire mais n'est pas revenu du paiement.</b> Il a peut-être abandonné ou eu un refus de carte. Vérifie quand même dans Stripe avec la réf. <code>${esc(v.id)}</code> : s'il a payé, clique « Paiement vérifié ».</div></div>` : ""}
        <div class="vente-grid">
          <div class="vente-box"><h4>${I("store")} Commerce</h4><p><b>${esc(v.commerce)}</b><br>${esc(v.adresse)}<br>${esc(v.cp)} ${esc(v.ville)}</p>
            ${v.lienGoogle ? `<a class="link" href="${esc(v.lienGoogle)}" target="_blank" rel="noopener">${I("external-link")} Fiche Google</a>` : `<span class="muted small">Pas de lien Google : à trouver</span>`}</div>
          <div class="vente-box"><h4>${I("user-round")} Contact</h4><p><b>${esc(v.nom)}</b><br><a href="mailto:${esc(v.email)}">${esc(v.email)}</a><br><a href="tel:${esc(tel)}">${esc(v.tel)}</a></p></div>
          <div class="vente-box"><h4>${I("truck")} Livraison ${v.livMeme ? `<em class="muted small">(adresse du commerce)</em>` : ""}</h4>
            <p class="vente-adr">${esc(vAdresse(v)).replace(/\n/g, "<br>")}</p>
            <button class="btn btn-ghost btn-sm" data-vente-copy="${v.id}">${I("clipboard")} Copier l'adresse</button></div>
        </div>
        ${v.suiviToken ? `<div class="vente-link"><span>${I("eye")} Lien de suivi du client</span><input class="inp" readonly value="${esc(nfcStatsUrl(v.suiviToken))}" /><button class="icon-btn" data-vente-lcopy="${esc(v.suiviToken)}" title="Copier">${I("clipboard")}</button><a class="icon-btn" href="${esc(nfcStatsUrl(v.suiviToken))}" target="_blank" rel="noopener" title="Ouvrir">${I("external-link")}</a></div>` : ""}
        <div class="vente-steps">
          <span class="${["payee", "expediee"].includes(v.statut) ? "ok" : ""}">${I("credit-card")} ${["payee", "expediee"].includes(v.statut) ? `Paiement vérifié${v.payeeLe ? ` · ${new Date(v.payeeLe).toLocaleDateString("fr-FR")}` : ""}` : "Paiement à vérifier"}</span>
          <span class="${(v.cartesCreees || 0) >= q ? "ok" : ""}">${I("nfc")} Carte${q > 1 ? "s" : ""} créée${q > 1 ? "s" : ""} ${v.cartesCreees || 0}/${q}</span>
          <span class="${v.statut === "expediee" ? "ok" : ""}">${I("truck")} Expédiée${v.expedieeLe ? ` · ${new Date(v.expedieeLe).toLocaleDateString("fr-FR")}` : ""}${v.numSuivi ? ` · n° ${esc(v.numSuivi)}` : ""}</span>
          <span class="${v.colisLivre ? "ok" : ""}">${I("circle-check")} ${v.colisLivre ? `Reçue par le client${v.livreLe ? ` · ${new Date(v.livreLe).toLocaleDateString("fr-FR")}` : ""}` : "Réception à confirmer par le client"}</span>
        </div>
        <div class="vente-acts">
          ${["verif", "nonfin", "encours"].includes(st.k) ? `<button class="btn btn-primary btn-sm" data-vente-paid="${v.id}">${I("check")} Paiement vérifié</button>` : ""}
          ${["payee", "expediee"].includes(v.statut) && (v.cartesCreees || 0) < q ? `<button class="btn btn-primary btn-sm" data-vente-carte="${v.id}">${I("nfc")} Créer la carte${q > 1 ? ` (${(v.cartesCreees || 0) + 1}/${q})` : ""}</button>` : ""}
          ${v.statut === "payee" ? `<input class="inp vente-suivi" id="vs-${v.id}" placeholder="N° de suivi La Poste (facultatif)" maxlength="40" /><button class="btn btn-primary btn-sm" data-vente-ship="${v.id}">${I("truck")} Marquer expédiée</button>` : ""}
          ${v.statut === "expediee" ? `<button class="btn btn-ghost btn-sm" data-vente-unship="${v.id}">${I("rotate-ccw")} Pas encore expédiée</button>` : ""}
          <span style="flex:1"></span>
          ${v.statut !== "annulee" && v.statut !== "expediee" ? `<button class="btn btn-ghost btn-sm" data-vente-cancel="${v.id}">${I("ban")} Annuler</button>` : ""}
          <button class="icon-btn" data-vente-del="${v.id}" title="Supprimer définitivement">${I("trash-2")}</button>
        </div>
        <p class="muted small" style="margin-top:8px">Réf. commande (visible dans Stripe) : <code style="user-select:all">${esc(v.id)}</code></p>
      </div>` : ""}
    </div>`;
  }).join("");
}
function sureClick(btn, msg) {
  if (btn.dataset.sure) return true;
  btn.dataset.sure = "1"; btn.classList.add("danger-on"); toast(msg);
  setTimeout(() => { delete btn.dataset.sure; btn.classList.remove("danger-on"); }, 4000);
  return false;
}
document.addEventListener("click", async (e) => {
  const go = e.target.closest("[data-vente-go]");
  if (go && !e.target.closest(".ibx-btns")) { if ($("#inboxPop") && !$("#inboxPop").hidden) toggleInbox(false); ui.vOpen = go.dataset.venteGo; const v = ventes.find((x) => x.id === ui.vOpen); ui.vTab = v && vInTab(v, "traiter") ? "traiter" : "toutes"; setView("ventes"); return; }
  const lc = e.target.closest("[data-vente-lcopy]"); if (lc) { navigator.clipboard?.writeText(nfcStatsUrl(lc.dataset.venteLcopy)).then(() => toast("Lien de suivi copié : tu peux l'envoyer au client")); return; }
  const tb = e.target.closest("[data-vtab]"); if (tb) { ui.vTab = tb.dataset.vtab; renderVentes(); return; }
  const hd = e.target.closest("[data-vente]"); if (hd) { ui.vOpen = ui.vOpen === hd.dataset.vente ? "" : hd.dataset.vente; renderVentes(); return; }
  const cp = e.target.closest("[data-vente-copy]");
  if (cp) { const v = ventes.find((x) => x.id === cp.dataset.venteCopy); if (v) navigator.clipboard?.writeText(vAdresse(v)).then(() => toast("Adresse copiée, colle-la sur l'étiquette")); return; }
  const pd = e.target.closest("[data-vente-paid]");
  if (pd) {
    if (!sureClick(pd, "Tu as bien vu le paiement dans Stripe ? Clique encore pour confirmer")) return;
    const v = ventes.find((x) => x.id === pd.dataset.ventePaid); if (!v) return;
    const deduire = stock && !v.stockDeduit;
    const tok = v.suiviToken || nfcToken();
    api.setVente(v.id, { statut: "payee", payeeLe: Date.now(), suiviToken: tok, ...(deduire ? { stockDeduit: true } : {}) })
      .then(() => (deduire ? api.addStock(-vQte(v)) : null))
      .then(() => syncNfcSuivi({ ...v, suiviToken: tok }, { statut: "payee", carteIds: v.carteIds || [], carteId: (v.carteIds || [])[0] || "", ...(v.suiviToken ? {} : { createdAt: Date.now() }) }))
      .then(() => { toast(`Paiement confirmé ✅${deduire ? ` · ${vQte(v)} carte${vQte(v) > 1 ? "s" : ""} retirée${vQte(v) > 1 ? "s" : ""} du stock` : ""}`); confetti(); })
      .catch(() => toast("Action impossible (règles Firestore ?)")); return;
  }
  const cc = e.target.closest("[data-vente-carte]");
  if (cc) {
    const v = ventes.find((x) => x.id === cc.dataset.venteCarte); if (!v) return;
    ui.nfcFromVente = v.id; setView("nfc");
    const f = $("#nfcForm"); $("#nfcCreate").open = true;
    const n = (v.cartesCreees || 0) + 1;
    f.nom.value = `${vQte(v) > 1 ? (n === 1 ? "Comptoir" : "Carte " + n) : "Comptoir"} · ${v.commerce}`.slice(0, 80);
    f.url.value = v.lienGoogle || ""; updateTest();
    $("#gsQ").value = [v.commerce, v.ville].filter(Boolean).join(" ");
    (v.lienGoogle ? f.nom : f.url).focus();
    toast(v.lienGoogle ? "Formulaire prérempli : vérifie et crée la carte" : "Trouve le lien d'avis Google du commerce et colle-le");
    return;
  }
  const sh = e.target.closest("[data-vente-ship]");
  if (sh) {
    const id = sh.dataset.venteShip, num = ($(`#vs-${id}`)?.value || "").trim().slice(0, 40);
    const v = ventes.find((x) => x.id === id), at = Date.now();
    api.setVente(id, { statut: "expediee", expedieeLe: at, numSuivi: num }).then(() => syncNfcSuivi(v, { statut: "expediee", expedieeLe: at, numSuivi: num }))
      .then(() => { toast(num ? "Expédiée 🚚 Le n° de suivi est visible sur la page du client" : "Commande marquée expédiée 🚚"); confetti(); }).catch(() => toast("Action impossible")); return;
  }
  const us = e.target.closest("[data-vente-unship]");
  if (us) { const v = ventes.find((x) => x.id === us.dataset.venteUnship); api.setVente(v.id, { statut: "payee", expedieeLe: 0, colisLivre: false }).then(() => syncNfcSuivi(v, { statut: "payee", expedieeLe: 0, numSuivi: "", colisLivre: false })).then(() => toast("Remise dans « À envoyer »")).catch(() => toast("Action impossible")); return; }
  const cn = e.target.closest("[data-vente-cancel]");
  if (cn) { if (!sureClick(cn, "Clique encore pour annuler cette commande (pense à rembourser dans Stripe si elle était payée)")) return; const v = ventes.find((x) => x.id === cn.dataset.venteCancel); if (!v) return;
    const remettre = stock && v.stockDeduit;
    api.setVente(v.id, { statut: "annulee", ...(remettre ? { stockDeduit: false } : {}) })
      .then(() => (remettre ? api.addStock(vQte(v)) : null))
      .then(() => syncNfcSuivi(v, { statut: "annulee" }))
      .then(() => toast(`Commande annulée${remettre ? ` · ${vQte(v)} carte${vQte(v) > 1 ? "s" : ""} remise${vQte(v) > 1 ? "s" : ""} en stock` : ""}`)).catch(() => toast("Action impossible")); return; }
  const dl = e.target.closest("[data-vente-del]");
  if (dl) { if (!sureClick(dl, "Clique encore sur la corbeille pour supprimer définitivement")) return; api.delVente(dl.dataset.venteDel).then(() => { toast("Commande supprimée"); ui.vOpen = ""; }).catch(() => toast("Suppression impossible")); }
});

/* =========================================================
   FICHE COMMANDE
   ========================================================= */
function openDrawer(id, tab) {
  ui.openId = id;
  ui.dtab = tab || "projet";
  if ($("#inboxPop") && !$("#inboxPop").hidden) toggleInbox(false);
  ui.editing = null;
  ui.msgTpl = null;
  ui.files = null;
  $("#drawer").classList.add("open");
  $("#drawer").setAttribute("aria-hidden", "false");
  document.body.classList.add("lock");
  renderDrawer(true);
  const o = orders.find((x) => x.id === id);
  if (o && !o.vu) api.update(id, { vu: true }).catch(() => {});
  if (o && ui.dtab === "client") setTimeout(() => markRead(orders.find((x) => x.id === id) || o), 1500);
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

function segHTML(o) {
  return `<div class="seg">${STATUSES.map((s) => `<button style="--c:${s.c}" class="${s.id === o.statut ? "on" : ""}" data-seg="${s.id}"><span>${I(s.icon)}</span>${s.short}</button>`).join("")}</div>`;
}
function aboHTML(o) {
  const abo = aboOf(o);
  const cur = monthKey(new Date());
  const startKey = abo.debut.slice(0, 7);
  const first = [startKey, addMonths(cur, -11)].sort()[1];
  const months = []; let k = first; while (k <= addMonths(cur, 1)) { months.push(k); k = addMonths(k, 1); }
  const today = toDateInput(new Date());
  const stopped = abo.fin && abo.fin < today;
  const rel = !stopped ? relanceInfo(o) : null;
  return `<h4>${I("wallet")} Abonnement ${stopped ? `<span class="act-state none">Arrêté</span>` : `<span class="act-state paid">${priceTxt(o)}</span>`}</h4>
    <div class="abo-row">
      <label class="abo-field"><span>Client depuis le</span><input class="inp" type="date" id="aboDebut" value="${abo.debut}" /></label>
      <div class="abo-next">${(() => { const r = clientRows().find((x) => x.o.id === o.id); return r && r.next ? `<span>Prochain paiement</span><b>${r.next.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}</b>` : `<span>Prochain paiement</span><b>—</b>`; })()}</div>
    </div>
    ${rel ? `<div class="late-box"><div class="late-box-t">${I("circle-alert")} Paiement en retard</div>${relanceRowHTML(o, rel, true)}</div>` : ""}
    <p class="muted small" style="margin:10px 0 8px">${abo.annuel ? `<b>Paiement annuel</b> (${euro(prixAnnuel(o))} € par an) : clique sur le mois <b>${monthLabel(abo.debut.slice(0, 7))}</b> de chaque année pour le marquer payé. Les autres mois sont inclus.` : "Clique sur un mois pour le marquer payé ou non payé :"}</p>
    <div class="months">${months.map((m) => { const s = monthState(abo, m); return `<button class="mchip ${s} ${abo.annuel && !isDueMonth(abo, m) ? "covered" : ""}" data-month="${m}" ${s === "na" || (abo.annuel && !isDueMonth(abo, m)) ? "disabled" : ""} title="${monthLabel(m, true)}${abo.annuel && !isDueMonth(abo, m) ? " · inclus dans le paiement annuel" : ""}">${I(s === "paye" ? "check" : s === "retard" ? "circle-alert" : "clock")}<span>${monthLabel(m)} ${m.slice(2, 4)}</span></button>`; }).join("")}</div>
    ${o.factures.length ? `<div class="sv-sub">Factures (${o.factures.length})</div>${invoicesListHTML([...o.factures].sort((a, b) => b.emiseLe - a.emiseLe), false)}` : `<p class="muted small" style="margin-top:10px">Une facture est créée automatiquement à chaque mois marqué payé.</p>`}
    <div class="abo-actions">${stopped || abo.fin ? `<button class="btn btn-ghost btn-sm" data-abo="resume">${I("rotate-ccw")} Réactiver l'abonnement</button>` : `<button class="btn btn-ghost btn-sm" data-abo="stop">${I("ban")} Arrêter l'abonnement</button>`}</div>`;
}

function renderDrawer(force = false) {
  const panel = $("#drawerPanel");
  if (ui.openId === "__new") { if (force) renderNewForm(); return; }
  if (ui.openId === "__sec") return;
  const o = orders.find((x) => x.id === ui.openId);
  if (!o) {
    if (ui.pendingId && ui.openId === ui.pendingId) { panel.innerHTML = `<div class="empty-state" style="margin-top:40vh">Création de la commande…</div>`; return; }
    closeDrawer(); return;
  }
  if (ui.pendingId === o.id) { ui.pendingId = null; force = true; }
  const keepScroll = force ? 0 : ($(".d-body", panel)?.scrollTop || 0);
  const typing = (panel.contains(document.activeElement) && /input|textarea|select/i.test(document.activeElement.tagName)) || !!window.LGMAVocal?.isRecording();
  if (!force && (typing || ui.editing === o.id)) {
    const sg = $(".seg", panel); if (sg) sg.outerHTML = segHTML(o);
    const cl = $("#chatList", panel); if (cl) { const atEnd = cl.scrollHeight - cl.scrollTop - cl.clientHeight < 40; cl.innerHTML = chatBubbles(o); if (atEnd) cl.scrollTop = cl.scrollHeight; }
    const dt = $(".dtabs", panel); if (dt) dt.outerHTML = dtabsHTML(o);
    return;
  }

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
          <p><span class="biz-ic">${BI(o.business)}</span> ${esc(o.business.name)}${c.entreprise ? ` · ${esc(c.entreprise)}` : ""}</p>
          <p class="d-fact">${factBadge(o)}${promoBadge(o)}${payChip(o)} <span>${isAnnual(o) ? `${euro(prixAnnuel(o))} €/an · soit ${euro(mensuelEff(o))} €/mois` : `${euro(o.total)} €/mois`}</span></p>
        </div>
        <div class="d-nav">
          <button class="icon-btn" data-nav="${prev?.id || ""}" ${prev ? "" : "disabled style='opacity:.3'"} title="Précédente">${I("chevron-up")}</button>
          <button class="icon-btn" data-nav="${next?.id || ""}" ${next ? "" : "disabled style='opacity:.3'"} title="Suivante">${I("chevron-down")}</button>
          <button class="icon-btn" data-close title="Fermer (Échap)">${I("x")}</button>
        </div>
      </div>
      ${segHTML(o)}
      <div class="quick">
        <a href="${telRaw ? `tel:${esc(telRaw)}` : "#"}" class="${telRaw ? "" : "off"}"><span>${I("phone")}</span>Appeler</a>
        <a href="${c.email ? `mailto:${esc(c.email)}?subject=${encodeURIComponent("Votre site avec LGMA")}` : "#"}" class="${c.email ? "" : "off"}"><span>${I("mail")}</span>E-mail</a>
        <a href="${telRaw ? `https://wa.me/${esc(waNum)}` : "#"}" target="_blank" rel="noopener" class="${telRaw ? "" : "off"}"><span>${I("message-circle")}</span>WhatsApp</a>
        <button data-quote><span>${I("file-text")}</span>Devis PDF</button>
        <button data-copy><span>${I("clipboard")}</span>Copier</button>
      </div>
      ${dtabsHTML(o)}
    </div>
    <div class="d-body">
      <div class="dpane" data-pane="projet" ${(ui.dtab || "projet") === "projet" ? "" : "hidden"}>
      <div class="box action-box ${a ? a.state : "none"}">
        <h4>${I("calendar")} Prochaine action ${a ? `<span class="act-state ${a.state}">${stateLabel[a.state]}</span>` : `<span class="act-state none">Rien de prévu</span>`}</h4>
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
        ${a ? `<button class="btn btn-ghost btn-sm btn-block act-done" data-act-done>${I("check")} C'est fait</button>` : ""}
      </div>

      ${livBoxHTML(o)}

      <div class="box">
        <h4>${I("circle-check")} Avancement du projet <span class="steps-count">${p.n}/${p.total}</span></h4>
        <div class="prog big"><i style="width:${p.pct}%"></i></div>
        <ul class="steps-list">
          ${STEPS.map((s) => {
            const at = o.etapes[s.id];
            return `<li><label class="step-item ${at ? "done" : ""}"><input type="checkbox" data-step="${s.id}" ${at ? "checked" : ""} /><span class="sbox"></span><span class="stxt">${s.label}</span>${at ? `<small>${new Date(at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</small>` : ""}</label></li>`;
          }).join("")}
        </ul>
        ${p.n === p.total && o.statut !== "terminee" ? `<button class="btn btn-primary btn-sm btn-block" data-seg="terminee" style="margin-top:12px">${I("party-popper")} Projet terminé : passer en « Terminée »</button>` : ""}
      </div>

      <div class="box" id="tagsBox">${tagsHTML(o)}</div>

      <div class="box">
        <h4>${I("pen-line")} Notes internes <span class="saved" id="savedFlag">Enregistré</span></h4>
        <textarea class="notes" id="notes" placeholder="Visible seulement par toi : couleurs validées, acompte reçu…">${esc(o.notes)}</textarea>
      </div>
      <div class="box">
        <h4>${I("clock")} Historique</h4>
        <ul class="timeline">
          ${[...o.historique].reverse().map((h) => `<li style="--c:${ST[h.statut]?.c || "#999"}"><span class="dot"></span><div><b>${h.note ? esc(h.note) : ST[h.statut]?.label || esc(h.statut)}</b><small>${fmtFull(new Date(h.at))}</small></div></li>`).join("") || `<li style="--c:${ST.nouvelle.c}"><span class="dot"></span><div><b>Commande reçue</b><small>${fmtFull(o.createdAt)}</small></div></li>`}
        </ul>
      </div>
      <div class="box d-danger">
        <span class="muted small">Mettre à la corbeille (restaurable pendant ${TRASH_DAYS} jours)</span>
        <button class="btn btn-danger btn-sm" data-delete>${I("trash-2")} Supprimer</button>
      </div>
      </div>
      <div class="dpane" data-pane="client" ${(ui.dtab || "projet") === "client" ? "" : "hidden"}>
      ${chatHTML(o)}
      ${espaceBoxHTML(o)}
      <div class="box">
        <h4>${I("user-plus")} Client</h4>
        <dl class="kv">
          <dt>Nom</dt><dd>${esc(c.nom)}</dd>
          ${c.entreprise ? `<dt>Entreprise</dt><dd>${esc(c.entreprise)}</dd>` : ""}
          <dt>Téléphone</dt><dd>${c.tel ? `<a href="tel:${esc(telRaw)}">${esc(c.tel)}</a>` : "—"}</dd>
          <dt>E-mail</dt><dd>${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : "—"}</dd>
          ${c.ville ? `<dt>Ville</dt><dd>${esc(c.ville)}</dd>` : ""}
          <dt>Adresse (factures)</dt><dd><input class="inp inp-inline" id="clientAdresse" placeholder="N°, rue, code postal" value="${esc(c.adresse || "")}" /></dd>
          <dt>Site / réseaux</dt><dd>${site}</dd>
          <dt>Délai souhaité</dt><dd>${esc(c.delai || "—")}</dd>
          <dt>Provenance</dt><dd>${o.manuel ? `Ajoutée à la main · ${esc(o.source || "—")}` : "Site internet"}</dd>
          <dt>Reçue le</dt><dd>${fmtFull(o.createdAt)}</dd>
        </dl>
      </div>
      <div class="box">
        <h4>${I("message-circle")} ${o.manuel ? "Infos / message" : "Message du client"}</h4>
        <div class="msg">${o.message ? esc(o.message) : '<span class="muted">Aucun détail supplémentaire.</span>'}</div>
      </div>
      <div class="box" id="msgBox">${messagesHTML(o)}</div>
      </div>
      <div class="dpane" data-pane="suivi" ${(ui.dtab || "projet") === "suivi" ? "" : "hidden"}>
      <div class="box suivi-box" id="suiviBox">${suiviHTML(o)}</div>
      </div>
      <div class="dpane" data-pane="argent" ${(ui.dtab || "projet") === "argent" ? "" : "hidden"}>
      ${payBoxHTML(o)}
      <div class="box" id="formulaBox">${ui.editing === o.id ? editFormulaHTML(o) : formulaHTML(o)}</div>
      ${o.statut === "terminee" ? `<div class="box abo-box" id="aboBox">${aboHTML(o)}</div>` : ""}
      ${o.statut !== "terminee" ? `<p class="muted small" style="padding:4px 6px">L'abonnement, les paiements mois par mois et les factures apparaîtront ici quand la commande passera en « Terminée ».</p>` : ""}
      </div>
    </div>`;

  $(".d-body", panel).scrollTop = keepScroll;
  const chl = $("#chatList", panel); if (chl) chl.scrollTop = chl.scrollHeight;
  if (ui.dtab === "client" && (o.retoursClient.some((r) => !r.lu) || o.messages.some((m) => !m.lu))) {
    clearTimeout(ui.mrT);
    ui.mrT = setTimeout(() => { const x = orders.find((y) => y.id === o.id); if (x && ui.openId === x.id && ui.dtab === "client") markRead(x); }, 1500);
  }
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
  return `<h4>${I("receipt")} Formule · ${esc(catLabel(o.business.cat))} <button class="link" data-edit>${I("pencil")} Modifier</button></h4>
    <div class="line"><span>Site professionnel (base)</span><b>${euro(o.base)} €</b></div>
    ${o.options.map((x) => `<div class="line"><span>${esc(x.name)}</span><b>+${euro(x.price)} €</b></div>`).join("") || `<div class="line"><span class="muted">Aucune option</span><b></b></div>`}
    ${o.remise ? `<div class="line remise"><span>Remise</span><b>−${euro(o.remise)} €</b></div>` : ""}
    ${o.promo?.code ? (isAnnual(o) ? `<div class="line promo-line off"><span>${I("ticket-percent")} Code ${esc(o.promo.code)} (−${o.promo.pct} %)</span><b>non appliqué en annuel</b></div>` : `<div class="line promo-line"><span>${I("ticket-percent")} Code ${esc(o.promo.code)} · 1er mois −${o.promo.pct} %</span><b>${euro(r2(o.total * (1 - o.promo.pct / 100)))} € le 1er mois</b></div>`) : ""}
    <div class="fact-seg" role="radiogroup" aria-label="Mode de paiement"><button class="${isAnnual(o) ? "" : "on"}" data-fact="mensuel">Mensuel</button><button class="${isAnnual(o) ? "on" : ""}" data-fact="annuel">Annuel −15 %</button></div>
    ${isAnnual(o) ? `<div class="line"><span>Sous-total</span><b>${euro(o.total)} €/mois</b></div>
    <div class="line remise"><span>Paiement annuel (−15 %)</span><b>−${euro(r2(o.total * 12 * ANNUAL_DISCOUNT))} €/an</b></div>
    <div class="line tot"><span>Total annuel</span><b>${euro(prixAnnuel(o))} €/an</b></div>
    <div class="line"><span class="muted">Soit, par mois</span><b class="muted">${euro(mensuelEff(o))} €/mois</b></div>` : `<div class="line tot"><span>Total mensuel</span><b>${euro(o.total)} €/mois</b></div>`}
    <button class="btn btn-ghost btn-sm btn-block" data-quote style="margin-top:12px">${I("printer")} Générer le devis PDF</button>`;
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

$("#drawerPanel").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.id === "tagNew") { e.preventDefault(); $("[data-tag-create]")?.click(); }
});
$("#drawerPanel").addEventListener("input", (e) => {
  if (e.target.closest("#editList") || e.target.id === "editRemise") {
    const o = orders.find((x) => x.id === ui.openId); if (!o) return;
    e.target.closest(".edit-opt")?.classList.toggle("on", e.target.checked);
    $("#editTotal").textContent = `${euro(readEdit(o).total)} €/mois`;
  }
});
$("#drawerPanel").addEventListener("change", async (e) => {
  const o = orders.find((x) => x.id === ui.openId); if (!o) return;
  if (e.target.id === "clientAdresse") {
    try { await api.update(o.id, { client: { ...o.client, adresse: e.target.value.trim() } }); toast("Adresse enregistrée"); } catch { toast("Impossible d'enregistrer l'adresse"); }
    return;
  }
  if (e.target.id === "aboDebut" && e.target.value) {
    const abo = aboOf(o);
    try { await api.update(o.id, { abo: { ...abo, debut: e.target.value } }); e.target.blur(); renderDrawer(true); toast("Date de début enregistrée"); } catch { toast("Impossible d'enregistrer"); }
    return;
  }
  const cb = e.target.closest("[data-step]");
  if (!cb) return;
  const step = STEPS.find((s) => s.id === cb.dataset.step);
  if (cb.checked && step.id === "enligne" && !payGuard(o)) { cb.checked = false; return; }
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
    syncSuivi(o, data);
    if (cb.checked && step.id === "enligne") confetti();
    toast(data.statut ? `${step.label} · statut → ${ST[data.statut].label}` : cb.checked ? `✓ ${step.label}` : "Étape décochée");
  } catch { toast("Impossible d'enregistrer l'étape"); }
});

$("#drawerPanel").addEventListener("click", async (e) => {
  if (ui.openId === "__new" || ui.openId === "__sec") return;
  const o = orders.find((x) => x.id === ui.openId);
  if (!o) return;
  const seg = e.target.closest("[data-seg]");
  if (seg) return setStatus(o.id, seg.dataset.seg);
  const nav = e.target.closest("[data-nav]");
  if (nav && nav.dataset.nav) { ui.editing = null; ui.msgTpl = null; ui.openId = nav.dataset.nav; renderDrawer(true); const n = orders.find((x) => x.id === ui.openId); if (n && !n.vu) api.update(n.id, { vu: true }).catch(() => {}); return; }

  if (e.target.closest("[data-quote]")) { printQuote(o); return; }

  // Étiquettes
  const tAdd = e.target.closest("[data-tag-add]"), tDel = e.target.closest("[data-tag-del]");
  if (tAdd || tDel || e.target.closest("[data-tag-create]")) {
    let tags = [...o.tags];
    if (tAdd) tags.push(tAdd.dataset.tagAdd);
    else if (tDel) tags = tags.filter((t) => t !== tDel.dataset.tagDel);
    else { const v = $("#tagNew").value.trim(); if (!v) return; if (!tags.includes(v)) tags.push(v); }
    try { await api.update(o.id, { tags }); $("#tagsBox").innerHTML = tagsHTML({ ...o, tags }); } catch { toast("Impossible d'enregistrer l'étiquette"); }
    return;
  }

  // Page de suivi
  const ut = e.target.closest("[data-updtype]");
  if (ut) { ui.updType = ut.dataset.updtype; $$("#suiviBox .sv-type").forEach((b) => b.classList.toggle("on", b === ut)); return; }
  const sv = e.target.closest("[data-suivi]");
  if (sv) {
    const act = sv.dataset.suivi;
    try {
      if (act === "create") {
        const suivi = { token: newToken(), updates: [{ id: "u" + Date.now(), type: "info", titre: "Votre projet démarre !", texte: "Bienvenue sur votre page de suivi. Vous verrez ici chaque étape de la création de votre site.", at: Date.now() }], maquetteUrl: "", siteUrl: "" };
        await api.setSuivi(suivi.token, buildSuivi({ ...o, suivi }));
        await api.update(o.id, { suivi, historique: addHist(o, "Page de suivi client créée") });
        toast("Page de suivi créée ! Envoie le lien à ton client");
      } else if (act === "copy") { navigator.clipboard?.writeText(suiviUrl(o.suivi.token)).then(() => toast("Lien copié !")); return; }
      else if (act === "post") {
        const titre = $("#updTitre").value.trim(), texte = $("#updTexte").value.trim();
        if (!titre) { toast("Écris au moins un titre"); $("#updTitre").focus(); return; }
        const suivi = { ...o.suivi, updates: [...o.suivi.updates, { id: "u" + Date.now(), type: ui.updType || "progress", titre, texte, at: Date.now() }] };
        await api.update(o.id, { suivi, historique: addHist(o, `Mise à jour publiée : ${titre}`) });
        syncSuivi(o, { suivi });
        toast("Publié sur la page du client");
        if ((ui.updType || "") === "launch") { confetti(); sendClientMail(o, "enligne", { titre, texte, site: o.suivi.siteUrl || ($("#svSite")?.value || "").trim() }); }
      } else if (act === "links") {
        const suivi = { ...o.suivi, siteUrl: $("#svSite").value.trim() };
        await api.update(o.id, { suivi }); syncSuivi(o, { suivi }); toast("Liens enregistrés");
      } else if (act === "off") {
        if (!sv.dataset.confirm) { sv.dataset.confirm = "1"; sv.textContent = "Confirmer : le lien ne marchera plus"; return; }
        await api.delSuivi(o.suivi.token).catch(() => {});
        await api.update(o.id, { suivi: null, historique: addHist(o, "Page de suivi désactivée") });
        toast("Page de suivi désactivée");
      }
      document.activeElement?.blur?.(); renderDrawer();
    } catch (err) { console.error(err); toast("Erreur : vérifie que les nouvelles règles Firestore sont publiées"); }
    return;
  }
  const ud = e.target.closest("[data-upd-del]");
  if (ud) {
    const suivi = { ...o.suivi, updates: o.suivi.updates.filter((u) => u.id !== ud.dataset.updDel) };
    try { await api.update(o.id, { suivi }); syncSuivi(o, { suivi }); toast("Mise à jour supprimée"); } catch { toast("Suppression impossible"); }
    return;
  }


  // Abonnement
  const mchip = e.target.closest("[data-month]");
  if (mchip) { await togglePayment(o, mchip.dataset.month); return; }
  const aboBtn = e.target.closest("[data-abo]");
  if (aboBtn) {
    const abo = aboOf(o);
    const stop = aboBtn.dataset.abo === "stop";
    try { await api.update(o.id, { abo: { ...abo, fin: stop ? toDateInput(new Date()) : "" }, historique: addHist(o, stop ? "Abonnement arrêté" : "Abonnement réactivé") }); toast(stop ? "Abonnement arrêté" : "Abonnement réactivé"); } catch { toast("Impossible de mettre à jour"); }
    return;
  }

  // Messages
  const tpl = e.target.closest("[data-tpl]");
  if (tpl) { ui.msgTpl = ui.msgTpl === tpl.dataset.tpl && ui.msgFor === o.id ? null : tpl.dataset.tpl; ui.msgFor = o.id; $("#msgBox").innerHTML = messagesHTML(o); return; }
  const send = e.target.closest("[data-send]");
  if (send) {
    const subject = $("#tplSubject").value, body = $("#tplBody").value;
    const tplLabel = TEMPLATES.find((x) => x.id === ui.msgTpl)?.label || "Message";
    if (send.dataset.send === "mail") location.href = `mailto:${o.client.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    if (send.dataset.send === "wa") window.open(`https://wa.me/${o.client.tel.replace(/[^\d+]/g, "").replace(/^0/, "33").replace(/^\+/, "")}?text=${encodeURIComponent(body)}`, "_blank");
    if (send.dataset.send === "copy") { navigator.clipboard?.writeText(body).then(() => toast("Message copié !")); return; }
    api.update(o.id, { historique: addHist(o, `Message envoyé : ${tplLabel} (${send.dataset.send === "mail" ? "e-mail" : "WhatsApp"})`) }).catch(() => {});
    return;
  }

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
      await api.update(o.id, { action: action || "Rappeler le client", actionDate, historique: addHist(o, `Action prévue : ${action || "Rappeler le client"}${actionDate ? " · " + fmtWhen(new Date(actionDate)) : ""}`) });
      document.activeElement?.blur(); renderDrawer(true); toast("Action enregistrée");
    } catch { toast("Impossible d'enregistrer l'action"); }
    return;
  }
  if (e.target.closest("[data-act-done]")) {
    try {
      await api.update(o.id, { action: "", actionDate: "", historique: addHist(o, `✓ Fait : ${o.action || "action"}`) });
      document.activeElement?.blur(); renderDrawer(true); toast("Action terminée");
    } catch { toast("Impossible de mettre à jour"); }
    return;
  }

  // Formule
  if (e.target.closest("[data-edit]")) { ui.editing = o.id; $("#formulaBox").innerHTML = editFormulaHTML(o); return; }
  if (e.target.closest("[data-edit-cancel]")) { ui.editing = null; renderDrawer(true); return; }
  if (e.target.closest("[data-edit-save]")) {
    const { opts, remise, total } = readEdit(o);
    try {
      await api.update(o.id, { options: opts, remise, total, historique: addHist(o, `Formule modifiée : ${euro(o.total)} → ${euro(total)} €/mois`) });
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
  if (e.target.closest("[data-delete]")) moveToTrash(o);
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
        <span class="cav" style="--h:85">${I("plus")}</span>
        <div class="d-title"><h2>Nouvelle commande</h2><p>Pour un client trouvé par téléphone, en personne, sur les réseaux…</p></div>
        <div class="d-nav"><button class="icon-btn" data-close title="Fermer (Échap)">${I("x")}</button></div>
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
        <button type="submit" class="btn btn-primary" id="nSubmit">Créer la commande ${I("arrow-right")}</button>
      </div>
    </form>`;
  $("#newForm").addEventListener("submit", createManual);
}
async function createManual(e) {
  e.preventDefault();
  const v = (id) => $(id).value.trim();
  if (!v("#nNom") || !v("#nBiz")) { toast("Il faut au moins le nom et le type d'entreprise"); return; }
  const found = BUSINESSES.find((b) => norm(b.name) === norm(v("#nBiz")));
  const business = found ? { name: found.name, cat: found.cat, icon: found.icon, custom: false } : { name: v("#nBiz"), cat: "autre", icon: "✨", custom: true };
  const statut = $("#nStatut").value;
  const source = $("#nSource").value;
  const now = Date.now();
  const base = typeof BASE_PRICE !== "undefined" ? BASE_PRICE : 50;
  const data = {
    statut, vu: true, manuel: true, source,
    business, options: [], base, total: base, remise: 0,
    client: { nom: v("#nNom"), entreprise: v("#nEnt"), email: v("#nEmail"), tel: v("#nTel"), ville: v("#nVille"), siteActuel: "", delai: "" },
    message: v("#nMsg"), notes: "", etapes: statut !== "nouvelle" ? { appel: now } : {}, action: "", actionDate: "",
    historique: [{ statut, at: now, note: `Ajoutée à la main (${source})` }],
  };
  const btn = $("#nSubmit"); btn.disabled = true; btn.textContent = "Création…";
  try {
    const id = await api.create(data);
    ui.pendingId = id; ui.openId = id; ui.editing = id;
    toast("Commande créée : choisis maintenant les options");
    renderDrawer(true);
  } catch (err) {
    console.error(err);
    toast(err.code === "permission-denied" ? "Refusé : mets à jour les règles Firestore (voir firestore.rules)" : "Création impossible");
    btn.disabled = false; btn.innerHTML = `Créer la commande ${I("arrow-right")}`;
  }
}

/* =========================================================
   SÉCURITÉ : double authentification (code par appli)
   ========================================================= */
const sec = { step: "home", secret: null, url: "", key: "", err: "" };
function mfaOn() { return !!(api && api.mfa && api.mfa.factors().length); }
function updateSecurityBadge() {
  const on = mfaOn();
  $$(".js-sec").forEach((b) => { b.classList.toggle("on", on); b.title = on ? "Double authentification activée" : "Double authentification désactivée : clique pour l'activer"; });
  const lbl = $("#secLabel"); if (lbl) lbl.textContent = on ? "A2F activée" : "Activer l'A2F";
  const bs = $("#badgeSettings"); if (bs) bs.textContent = !on && api && !api.demo && api.mfa ? "!" : "";
  if (ui.view === "settings") renderSettings();
  $("#secBanner").hidden = on || !api || api.demo || !api.mfa;
}
function loadQR() {
  if (window.qrcode) return Promise.resolve(window.qrcode);
  return new Promise((res, rej) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js"; s.onload = () => res(window.qrcode); s.onerror = rej; document.head.appendChild(s); });
}
function openSecurity() {
  ui.openId = "__sec"; ui.editing = null;
  sec.step = "home"; sec.err = ""; sec.secret = null; sec.needVerify = false; sec.info = ""; sec.pwDone = ""; sec.pwKeep = null;
  $("#drawer").classList.add("open");
  $("#drawer").setAttribute("aria-hidden", "false");
  document.body.classList.add("lock");
  renderSecurity();
}
function renderSecurity() {
  const on = mfaOn();
  const f = on ? api.mfa.factors()[0] : null;
  const head = `<div class="d-head"><div class="d-top">
      <span class="cav sec-cav ${on ? "on" : ""}">${I(on ? "badge-check" : "lock")}</span>
      <div class="d-title"><h2>Sécurité du compte</h2><p>Double authentification par code (Google Authenticator…)</p></div>
      <div class="d-nav"><button class="icon-btn" data-close title="Fermer">${I("x")}</button></div>
    </div></div>`;
  let body = "";
  if (!api || api.demo || !api.mfa) {
    body = `<div class="box"><p class="muted">Disponible quand tu es connecté avec ton vrai compte admin (pas en mode démo).</p></div>`;
  } else if (sec.step === "home") {
    body = on ? `
      <div class="box sec-ok"><h4>${I("badge-check")} Double authentification activée</h4>
        <p>À chaque connexion, le panel te demande le code à 6 chiffres de ton appli. Même avec ton mot de passe, personne ne peut entrer sans ton téléphone.</p>
        <p class="muted small" style="margin-top:8px">Appareil : <b>${esc(f.displayName || "Téléphone")}</b> · activée le ${fmtDay(new Date(f.enrollmentTime))}</p>
      </div>
      <div class="box"><h4>${I("circle-alert")} Désactiver</h4>
        <p class="muted small">À faire seulement si tu changes de téléphone (tu la réactives ensuite avec le nouveau).</p>
        <div class="sec-form">
          <input class="inp" type="password" id="secPass" placeholder="Ton mot de passe" autocomplete="current-password" />
          <input class="inp" id="secCode" inputmode="numeric" maxlength="6" placeholder="Code à 6 chiffres de l'appli" autocomplete="one-time-code" />
          <button class="btn btn-danger btn-sm" data-sec="disable">Désactiver la double authentification</button>
        </div>
      </div>` : `
      <div class="box sec-warn"><h4>${I("circle-alert")} Pas encore activée</h4>
        <p>Aujourd'hui, ton mot de passe suffit pour entrer. Avec la double authentification, il faudra aussi un code à 6 chiffres généré par ton téléphone.</p>
      </div>
      <div class="box"><h4>${I("smartphone")} Avant de commencer</h4>
        <ol class="sec-steps"><li>Installe <b>Google Authenticator</b> (gratuit) sur ton téléphone.</li><li>Entre ton mot de passe ci-dessous pour confirmer que c'est bien toi.</li></ol>
        <div class="sec-form">
          <input class="inp" type="password" id="secPass" placeholder="Ton mot de passe" autocomplete="current-password" />
          <button class="btn btn-primary" data-sec="start">${I("lock")} Activer la double authentification</button>
        </div>
      </div>`;
  } else if (sec.step === "scan") {
    body = `
      <div class="box"><h4>1 · Ajoute LGMA dans ton appli</h4>
        <p class="muted small">Sur ordinateur : ouvre Google Authenticator → <b>+</b> → <b>Scanner un code QR</b>.</p>
        <div class="qr-wrap" id="qrBox"><span class="muted small">Chargement du QR code…</span></div>
        <a class="btn btn-ghost btn-block" href="${esc(sec.url)}">${I("smartphone")} Sur ce téléphone ? Ajouter directement dans l'appli</a>
        <p class="muted small" style="margin-top:10px">Ou ajoute-le à la main avec cette clé :</p>
        <div class="sec-key"><code>${esc(sec.key.replace(/(.{4})/g, "$1 ").trim())}</code><button class="icon-btn" data-sec="copykey" title="Copier">${I("clipboard")}</button></div>
      </div>
      <div class="box"><h4>2 · Entre le code affiché dans l'appli</h4>
        <div class="sec-form">
          <input class="inp code-inp" id="secCode" inputmode="numeric" maxlength="6" placeholder="123456" autocomplete="one-time-code" />
          <button class="btn btn-primary" data-sec="finish">${I("check")} Valider et activer</button>
          <button class="btn btn-ghost btn-sm" data-sec="cancel">Annuler</button>
        </div>
      </div>`;
  } else if (sec.step === "done") {
    body = `<div class="box sec-ok"><h4>${I("party-popper")} C'est activé !</h4>
      <p>À ta prochaine connexion, le panel te demandera le code de ton appli.</p>
      <p style="margin-top:10px"><b>Dernière étape :</b> mets à jour les règles Firestore avec le nouveau fichier <code>firestore.rules</code> que je t'ai envoyé, pour que la base refuse tout accès sans le code.</p>
      <button class="btn btn-primary btn-block" data-close style="margin-top:14px">Terminer</button></div>`;
  }
  const verifyBox = sec.needVerify || sec.info ? `<div class="box sec-warn"><h4>${I("mail")} Vérifier ton adresse e-mail</h4>
      ${sec.info ? `<p>${esc(sec.info)}</p>` : `<p>Firebase demande une adresse e-mail vérifiée avant d'activer le code.</p>`}
      <div class="sec-form"><button class="btn btn-primary btn-sm" data-sec="sendverify">${I("send")} Envoyer l'e-mail de vérification</button><button class="btn btn-ghost btn-sm" data-sec="checkverify">${I("check")} J'ai vérifié mon e-mail</button></div></div>` : "";
  $("#drawerPanel").innerHTML = head + `<div class="d-body">${sec.err ? `<div class="sec-err">${esc(sec.err)}</div>` : ""}${verifyBox}${body}
    ${api && !api.demo && api.mfa ? pwBoxHTML(on) : ""}
    <div class="box"><h4>${I("circle-alert")} Téléphone perdu ?</h4><p class="muted small">Va dans la console Firebase → Authentication → Utilisateurs → ton compte → « Désactiver l'authentification multifacteur ». Tu pourras te reconnecter avec ton seul mot de passe, puis la réactiver.</p></div>
  </div>`;
  if (sec.pwKeep) { Object.entries(sec.pwKeep).forEach(([id, v]) => { const el = $("#" + id); if (!el) return; if (el.type === "checkbox") el.checked = v; else el.value = v; }); sec.pwKeep = null; }
  if (sec.step === "scan") loadQR().then((qr) => { const q = qr(0, "M"); q.addData(sec.url); q.make(); $("#qrBox").innerHTML = q.createSvgTag({ cellSize: 5, margin: 3, scalable: true }); }).catch(() => { $("#qrBox").innerHTML = `<span class="muted small">QR code indisponible : utilise la clé ci-dessous.</span>`; });
}
// Changer le mot de passe du compte admin
function pwBoxHTML(on) {
  if (sec.pwDone) return `<div class="box sec-ok"><h4>${I("badge-check")} Mot de passe changé</h4><p>${esc(sec.pwDone)}</p></div>`;
  return `<div class="box"><h4>${I("key-round")} Changer mon mot de passe</h4>
    <p class="muted small">À faire si tu as le moindre doute (appareil inconnu dans le journal, mot de passe donné à quelqu'un…).</p>
    <div class="sec-form">
      <input class="inp" type="password" id="pwOld" placeholder="Mot de passe actuel" autocomplete="current-password" />
      ${on ? `<input class="inp" id="pwCode" inputmode="numeric" maxlength="6" placeholder="Code à 6 chiffres de l'appli" autocomplete="one-time-code" />` : ""}
      <input class="inp" type="password" id="pwNew" placeholder="Nouveau mot de passe (8 caractères minimum)" autocomplete="new-password" />
      <input class="inp" type="password" id="pwNew2" placeholder="Répète le nouveau mot de passe" autocomplete="new-password" />
      <label class="pw-chk"><input type="checkbox" id="pwKick" checked /> Déconnecter aussi tous mes autres appareils</label>
      <button class="btn btn-primary btn-sm" data-sec="pw">${I("key-round")} Changer le mot de passe</button>
    </div>
  </div>`;
}
$$(".js-sec").forEach((b) => b.addEventListener("click", openSecurity));
$("#secBanner").addEventListener("click", (e) => { if (e.target.closest("[data-open-sec]")) openSecurity(); });
$("#drawerPanel").addEventListener("click", async (e) => {
  if (ui.openId !== "__sec") return;
  const b = e.target.closest("[data-sec]"); if (!b) return;
  const act = b.dataset.sec;
  const setBusy = (t) => { b.disabled = true; b.dataset.label = b.innerHTML; b.textContent = t; };
  const fail = (err) => { sec.err = LOGIN_ERRORS[err.code] || (err.message ? "Erreur : " + err.message : "Une erreur est survenue."); sec.needVerify = err.code === "auth/unverified-email"; renderSecurity(); };
  sec.err = "";
  try {
    if (act === "start") {
      const pass = $("#secPass").value; if (!pass) { sec.err = "Entre ton mot de passe."; return renderSecurity(); }
      setBusy("Préparation…");
      await api.mfa.reauth(pass);
      const r = await api.mfa.start();
      Object.assign(sec, r, { step: "scan" }); renderSecurity();
    } else if (act === "finish") {
      const code = $("#secCode").value.replace(/\D/g, "");
      if (code.length !== 6) { sec.err = "Le code fait 6 chiffres."; return renderSecurity(); }
      setBusy("Activation…");
      await api.mfa.finish(sec.secret, code);
      sec.step = "done"; sec.secret = null; updateSecurityBadge(); renderSecurity(); toast("Double authentification activée");
    } else if (act === "cancel") { sec.step = "home"; sec.secret = null; renderSecurity(); }
    else if (act === "sendverify") { setBusy("Envoi…"); await api.mfa.sendVerify(); sec.err = ""; sec.info = "E-mail envoyé ! Ouvre le lien reçu (regarde aussi les spams), puis clique sur « J'ai vérifié mon e-mail »."; renderSecurity(); }
    else if (act === "checkverify") { setBusy("Vérification…"); await api.mfa.reload(); sec.needVerify = false; sec.info = ""; sec.step = "home"; renderSecurity(); toast("Compte mis à jour : tu peux activer la double authentification"); }
    else if (act === "copykey") { navigator.clipboard?.writeText(sec.key).then(() => toast("Clé copiée")); }
    else if (act === "pw") {
      const old = $("#pwOld").value, np = $("#pwNew").value, np2 = $("#pwNew2").value, code = ($("#pwCode")?.value || "").replace(/\D/g, ""), kick = $("#pwKick").checked;
      sec.pwKeep = { pwOld: old, pwNew: np, pwNew2: np2, pwKick: kick }; // gardé si erreur (le code A2F est à retaper)
      if (!old) { sec.err = "Entre ton mot de passe actuel."; return renderSecurity(); }
      if (mfaOn() && code.length !== 6) { sec.err = "Entre aussi le code à 6 chiffres de ton appli."; return renderSecurity(); }
      if (np.length < 8 || !/[a-zA-Z]/.test(np) || !/\d/.test(np)) { sec.err = "Nouveau mot de passe : 8 caractères minimum, avec au moins une lettre et un chiffre."; return renderSecurity(); }
      if (np !== np2) { sec.err = "Les deux nouveaux mots de passe ne sont pas identiques."; return renderSecurity(); }
      if (np === old) { sec.err = "Le nouveau mot de passe doit être différent de l'actuel."; return renderSecurity(); }
      setBusy("Changement…");
      await api.mfa.reauth(old, code || undefined);
      await api.mfa.changePassword(np);
      let kicked = false;
      if (kick && api.revokeAllBut) {
        try { mySession = (await api.sessionId(true)) || mySession; await api.revokeAllBut(mySession); kicked = true; } catch (e2) { console.warn(e2); }
      }
      sec.pwKeep = null;
      sec.pwDone = kicked ? "Ton nouveau mot de passe est actif et tous tes autres appareils ont été déconnectés. Sur cet appareil, tu restes connecté." : "Ton nouveau mot de passe est actif. Tes autres appareils devront se reconnecter (Firebase les déconnecte d'ici une heure au plus).";
      renderSecurity(); toast("Mot de passe changé 🔒");
    }
    else if (act === "disable") {
      const pass = $("#secPass").value, code = $("#secCode").value.replace(/\D/g, "");
      if (!pass || code.length !== 6) { sec.err = "Entre ton mot de passe et le code à 6 chiffres."; return renderSecurity(); }
      setBusy("Désactivation…");
      await api.mfa.reauth(pass, code);
      await api.mfa.remove(api.mfa.factors()[0]);
      sec.step = "home"; updateSecurityBadge(); renderSecurity(); toast("Double authentification désactivée");
    }
  } catch (err) { console.error(err); fail(err); }
});

/* =========================================================
   EXPORT CSV (Excel)
   ========================================================= */
function downloadCSV(name, head, rows) {
  const csv = "﻿" + [head, ...rows].map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
}
function exportCSV() {
  if (ui.view === "clients") {
    const rows = clientRows();
    const cur = monthKey(new Date());
    downloadCSV("clients-lgma", ["Client", "Entreprise", "Téléphone", "E-mail", "Activité", "Montant €/mois", "Client depuis", "Arrêté le", "Statut ce mois", "Mois en retard"],
      rows.map((r) => [r.o.client.nom, r.o.client.entreprise, r.o.client.tel, r.o.client.email, r.o.business.name, String(r.o.total).replace(".", ","), r.abo.debut, r.abo.fin, { paye: "Payé", avenir: "À venir", retard: "En retard", stop: "Arrêté", na: "" }[r.active ? monthState(r.abo, cur) : "stop"], r.lateMonths]));
    toast(`${rows.length} client(s) exporté(s)`);
    return;
  }
  const list = ui.view === "list" ? filtered() : orders;
  downloadCSV("commandes-lgma", ["Date", "Statut", "Nom", "Entreprise", "Téléphone", "E-mail", "Ville", "Activité", "Secteur", "Options", "Total €/mois", "Délai", "Avancement", "Prochaine action", "Provenance", "Message", "Notes"],
    list.map((o) => [fmtFull(o.createdAt), ST[o.statut].label, o.client.nom, o.client.entreprise, o.client.tel, o.client.email, o.client.ville, o.business.name, catLabel(o.business.cat), o.options.map((x) => x.name).join(" | "), String(o.total).replace(".", ","), o.client.delai, `${progress(o).n}/${STEPS.length}`, o.action ? `${o.action}${o.actionDate ? " (" + fmtFull(new Date(o.actionDate)) + ")" : ""}` : "", o.manuel ? `Manuelle - ${o.source}` : "Site internet", o.message, o.notes]));
  toast(`${list.length} commande(s) exportée(s)`);
}

/* =========================================================
   APPLI SUR TÉLÉPHONE (installation)
   ========================================================= */
let installEvt = null;
const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
function updateInstallBtn() { $$(".install-trigger").forEach((b) => (b.hidden = isStandalone() || (!installEvt && !isIOS()))); }
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; updateInstallBtn(); });
addEventListener("appinstalled", () => { installEvt = null; updateInstallBtn(); toast("Appli installée ! Retrouve « LGMA Admin » sur ton écran d'accueil"); });
$$(".install-trigger").forEach((b) => b.addEventListener("click", async () => {
  if (installEvt) { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; updateInstallBtn(); return; }
  if (isIOS()) $("#iosHelp").hidden = false;
}));
$("#iosHelp").addEventListener("click", (e) => { if (e.target.closest("[data-close-ios]") || e.target === $("#iosHelp")) $("#iosHelp").hidden = true; });
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw-admin.js").catch(() => {});
updateInstallBtn();

/* ---------- Rafraîchir les "il y a…" chaque minute ---------- */
setInterval(() => { if (orders.length && !$("#appView").hidden && !($("#drawerPanel").contains(document.activeElement))) renderAll(); }, 60000);

boot();
setView("overview");

try { peReset(); } catch (e) { console.warn(e); }
