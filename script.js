/* =========================================================
   LGMA — Script
   ========================================================= */

// 👉 Mets ici ton adresse e-mail : les commandes y seront envoyées
const CONTACT_EMAIL = "lgmaservices76@gmail.com";

// 👉 Mets ici ton "Website ID" Crisp (crisp.chat → Settings → Workspace Settings → Setup & Integrations)
const CRISP_WEBSITE_ID = "3af31a98-8962-414f-b511-77184af3d1bb";
// 👉 Chat du site : false = notre propre chat LGMA (réponses depuis le panel admin)
//    Mets true pour revenir à Crisp.
const USE_CRISP = false;

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const euro = (n) => (Number.isInteger(n) ? n : n.toFixed(2).replace(".", ","));

/* ---------- Icônes dessinées ---------- */
$$("[data-ico]").forEach((el) => (el.innerHTML = ico(el.dataset.ico)));

/* ---------- Divers ---------- */
$("#year").textContent = new Date().getFullYear();
$("#mailLink").href = `mailto:${CONTACT_EMAIL}`;
$("#mailLink").textContent = CONTACT_EMAIL;
// Icône téléphone devant le numéro (rubrique Contact)
if ($("#telLink .tel-ic") && typeof ico === "function") $("#telLink .tel-ic").innerHTML = ico("phone");

const nav = $("#nav");
addEventListener("scroll", () => nav.classList.toggle("scrolled", scrollY > 20), { passive: true });
$("#burger").addEventListener("click", (e) => {
  e.currentTarget.classList.toggle("open");
  $("#navLinks").classList.toggle("open");
});
$$("#navLinks a").forEach((a) => a.addEventListener("click", () => {
  $("#burger").classList.remove("open");
  $("#navLinks").classList.remove("open");
}));

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("show"), 2200);
}

/* ---------- Chat support Crisp ---------- */
const crispReady = USE_CRISP && CRISP_WEBSITE_ID && !CRISP_WEBSITE_ID.startsWith("COLLE");
if (crispReady) {
  window.$crisp = [];
  window.CRISP_WEBSITE_ID = CRISP_WEBSITE_ID;
  // On cache la bulle par défaut de Crisp : c'est notre bouton "Support" qui ouvre le chat
  $crisp.push(["do", "chat:hide"]);
  $crisp.push(["on", "chat:closed", () => {
    $crisp.push(["do", "chat:hide"]);
    $("#supportBtn").classList.remove("hidden");
  }]);
  $crisp.push(["on", "message:received", () => {
    // un message arrive : on affiche le chat
    $crisp.push(["do", "chat:show"]);
    $("#supportBtn").classList.add("hidden");
  }]);
  const s = document.createElement("script");
  s.src = "https://client.crisp.chat/l.js";
  s.async = true;
  document.head.appendChild(s);
}
$("#supportBtn").addEventListener("click", () => {
  if (crispReady) {
    $crisp.push(["do", "chat:show"]);
    $crisp.push(["do", "chat:open"]);
    $("#supportBtn").classList.add("hidden");
  } else if (typeof openSiteChat === "function" && (window.FIREBASE_READY || /[?&]chatdemo/.test(location.search))) {
    openSiteChat();
  } else {
    window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Support LGMA")}`;
  }
});

/* ---------- Marquee ---------- */
const marqueeItems = BUSINESSES.filter((_, i) => i % 3 === 0).map((b) => `<span>${bizIco(b)} ${esc(b.name)}</span>`).join("");
$("#marquee").innerHTML = marqueeItems + marqueeItems;

/* ---------- Carte d'option ---------- */
function optHTML(o, checked) {
  const help = typeof OPTION_HELP !== "undefined" && OPTION_HELP[o.id];
  return `<label class="opt${checked ? " on" : ""}" data-id="${o.id}">
    <input type="checkbox" ${checked ? "checked" : ""} />
    <span class="box"></span>
    <span class="ot">
      <span class="on-name">${esc(o.name)}${help ? `<button type="button" class="help-btn" aria-label="À quoi sert cette option ?" aria-expanded="false" title="À quoi ça sert ?">?</button>` : ""}${o.tag ? `<span class="tag">${esc(o.tag)}</span>` : ""}</span>
      <span class="od">${esc(o.desc)}</span>
      ${help ? `<span class="help-text" role="note">${esc(help)}</span>` : ""}
    </span>
    <span class="op">+${euro(o.price)}€</span>
  </label>`;
}

// Bouton "?" : ouvre / ferme l'explication sans cocher l'option
document.addEventListener("click", (e) => {
  const btn = e.target.closest(".help-btn");
  if (!btn) return;
  e.preventDefault();
  e.stopPropagation();
  const card = btn.closest(".opt");
  const open = !card.classList.contains("help-open");
  card.classList.toggle("help-open", open);
  btn.setAttribute("aria-expanded", String(open));
}, true);

/* ---------- Section offre : configurateur ---------- */
$("#includedList").innerHTML = INCLUDED.map((i) => `<li>${esc(i)}</li>`).join("");
const configSel = new Set(["hebergement", "domaine"]);

function renderConfig() {
  $("#configList").innerHTML = COMMON_OPTIONS.map((o) => optHTML(o, configSel.has(o.id))).join("");
  updateConfigTotal();
}
function updateConfigTotal() {
  const total = BASE_PRICE + COMMON_OPTIONS.filter((o) => configSel.has(o.id)).reduce((s, o) => s + o.price, 0);
  animateNumber($("#configTotal"), total);
}
$("#configList").addEventListener("click", (e) => {
  const card = e.target.closest(".opt");
  if (!card) return;
  e.preventDefault();
  const id = card.dataset.id;
  configSel.has(id) ? configSel.delete(id) : configSel.add(id);
  card.classList.toggle("on");
  updateConfigTotal();
});
renderConfig();

function animateNumber(el, to) {
  const from = parseFloat(String(el.textContent).replace(",", ".")) || 0;
  if (from === to) return;
  const start = performance.now();
  const dur = 350;
  cancelAnimationFrame(el._raf);
  const step = (t) => {
    const p = Math.min(1, (t - start) / dur);
    const v = from + (to - from) * (1 - Math.pow(1 - p, 3));
    el.textContent = p < 1 ? Math.round(v) : euro(to);
    if (p < 1) el._raf = requestAnimationFrame(step);
  };
  el._raf = requestAnimationFrame(step);
}

/* ---------- Section secteurs ---------- */
$("#sectors").innerHTML = Object.entries(CATEGORIES)
  .filter(([k]) => k !== "autre")
  .map(([k, c]) => `<button class="sector reveal" data-cat="${k}">
      <span class="si">${catIco(k)}</span>
      <h3>${esc(c.label)}</h3>
      <ul>${c.options.slice(0, 3).map((o) => `<li>${esc(o.name)}</li>`).join("")}</ul>
      <span class="go">Commander pour ce secteur →</span>
    </button>`)
  .join("");
$("#sectors").addEventListener("click", (e) => {
  const s = e.target.closest(".sector");
  if (s) openOrder({ cat: s.dataset.cat });
});

/* ---------- Effets visuels ---------- */
const prog = $("#scrollProgress");
const sections = $$("section[id]");
const navAs = $$("#navLinks a");
function onScroll() {
  const max = document.documentElement.scrollHeight - innerHeight;
  prog.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
  let cur = "";
  sections.forEach((sec) => { if (sec.getBoundingClientRect().top < innerHeight * 0.4) cur = sec.id; });
  navAs.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === `#${cur}`));
}
addEventListener("scroll", onScroll, { passive: true });
onScroll();

// Projecteur qui suit la souris sur les cartes
$$(".sector, .step, .why-card, .offer-config, .offer-base, .faq details").forEach((el) => el.classList.add("spot"));
document.addEventListener("pointermove", (e) => {
  if (e.pointerType && e.pointerType !== "mouse") return; // pas sur écran tactile (évite les clics « avalés » par Safari iPhone)
  const el = e.target.closest?.(".spot");
  if (!el) return;
  const r = el.getBoundingClientRect();
  el.style.setProperty("--mx", `${e.clientX - r.left}px`);
  el.style.setProperty("--my", `${e.clientY - r.top}px`);
});

// Inclinaison 3D du visuel du hero
const hv = $(".hero-visual");
if (hv && matchMedia("(hover: hover)").matches) {
  const hero = $(".hero");
  hero.addEventListener("pointermove", (e) => {
    const r = hero.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    hv.style.transform = `perspective(1200px) rotateY(${x * 8}deg) rotateX(${-y * 6}deg)`;
  });
  hero.addEventListener("pointerleave", () => (hv.style.transform = ""));
}

/* ---------- Apparition au scroll ---------- */
const io = new IntersectionObserver((entries) => {
  entries.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
  });
}, { threshold: 0.12 });
$$(".reveal").forEach((el, i) => { el.style.transitionDelay = `${(i % 4) * 70}ms`; io.observe(el); });

/* =========================================================
   TUNNEL DE COMMANDE
   ========================================================= */
const state = {
  step: 1,
  business: null,       // { name, cat, icon, spec, custom? }
  selected: new Map(),  // id -> option
  filterCat: "all",
  query: "",
  details: { nom: "", entreprise: "", email: "", tel: "", ville: "", siteActuel: "", delai: "Dès que possible", message: "", website: "" },
  billing: "mensuel",   // "mensuel" ou "annuel" (-15 %)
  promo: null,          // { code, pct } — seulement en mensuel, sur le 1er mois
  sent: false,
};
// 👉 Réduction pour le paiement annuel (0.15 = -15 %)
const ANNUAL_DISCOUNT = 0.15;
const r2 = (n) => Math.round(n * 100) / 100;
const euro2 = (n) => (Number.isInteger(r2(n)) ? String(r2(n)) : r2(n).toFixed(2).replace(".", ","));

const modal = $("#orderModal");
const body = $("#modalBody");
const prevBtn = $("#prevBtn");
const nextBtn = $("#nextBtn");

function availableOptions() {
  if (!state.business) return COMMON_OPTIONS;
  const list = [...(SPECIFIC[state.business.spec] || []), ...CATEGORIES[state.business.cat].options, ...COMMON_OPTIONS];
  const seen = new Set();
  return list.filter((o) => (seen.has(o.id) ? false : seen.add(o.id)));
}
function total() {
  let t = BASE_PRICE;
  state.selected.forEach((o) => (t += o.price));
  return t;
}
function annualPrice() { return r2(total() * 12 * (1 - ANNUAL_DISCOUNT)); }
function annualMonthly() { return r2(total() * (1 - ANNUAL_DISCOUNT)); }
const promoOn = () => state.promo && state.billing === "mensuel";
const firstMonth = () => (promoOn() ? r2(total() * (1 - state.promo.pct / 100)) : total());
function annualSaving() { return r2(total() * 12 - annualPrice()); }
// Vérifie un code promo dans Firebase (collection « promos », créée depuis le panel)
async function checkPromo(code) {
  if (!window.FIREBASE_READY) return code === "DEMO20" ? { pct: 20 } : null; // mode démo
  const { initializeApp, getApps } = await import(FIREBASE_SDK + "firebase-app.js");
  const { getFirestore, doc, getDoc } = await import(FIREBASE_SDK + "firebase-firestore.js");
  const app = getApps()[0] || initializeApp(FIREBASE_CONFIG);
  const snap = await getDoc(doc(getFirestore(app), "promos", code));
  if (!snap.exists()) return null;
  const p = snap.data();
  const today = new Date().toISOString().slice(0, 10);
  if (!p.actif || (p.expire && p.expire < today) || !(p.pct >= 1 && p.pct <= 90)) return null;
  return { pct: p.pct };
}
function refreshTotal() {
  const annual = state.billing === "annuel";
  const box = $(".mf-total");
  box.querySelector("span").textContent = annual ? "/an" : "/mois";
  if (annual) { cancelAnimationFrame($("#orderTotal")._raf); $("#orderTotal").textContent = euro2(annualPrice()); }
  else animateNumber($("#orderTotal"), total());
  box.querySelector("small").textContent = annual ? "Annuel −15 %" : promoOn() ? `1er mois : ${euro2(firstMonth())} €` : "Total";
  box.classList.remove("bump"); void box.offsetWidth; box.classList.add("bump");
}

function openOrder({ cat, fromConfig } = {}) {
  state.sent = false;
  state.sentMode = null;
  state.clientMailed = false;
  if (!state.openedAt) state.openedAt = Date.now();
  state.step = 1;
  if (cat) { state.filterCat = cat; state.query = ""; }
  if (fromConfig) {
    COMMON_OPTIONS.forEach((o) => {
      if (configSel.has(o.id)) state.selected.set(o.id, o);
      else state.selected.delete(o.id);
    });
  } else if (state.selected.size === 0) {
    ["hebergement", "domaine"].forEach((id) => state.selected.set(id, COMMON_OPTIONS.find((o) => o.id === id)));
  }
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  document.body.classList.add("lock");
  try { render(); refreshTotal(); } catch (err) { console.error("Commande :", err); }
  setTimeout(() => $("#bizSearch")?.focus({ preventScroll: true }), 300);
}
function closeOrder() {
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("lock");
}
// Un seul écouteur pour tous les boutons « Commander » (plus fiable sur Safari iPhone)
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-order]");
  if (!b) return;
  e.preventDefault();
  openOrder({ fromConfig: b.hasAttribute("data-from-config") });
});
$$("[data-close]").forEach((b) => b.addEventListener("click", closeOrder));
addEventListener("keydown", (e) => { if (e.key === "Escape" && modal.classList.contains("open")) closeOrder(); });

prevBtn.addEventListener("click", () => { if (state.step > 1) { state.step--; render(); } });
nextBtn.addEventListener("click", () => {
  if (state.step === 3 && !validateDetails()) return;
  if (state.step < 4) { state.step++; render(); }
  else sendOrder();
});

function render() {
  $$("#stepper span").forEach((s) => {
    const n = +s.dataset.s;
    s.classList.toggle("active", n === state.step);
    s.classList.toggle("done", n < state.step);
  });
  $("#progressBar").style.width = `${state.step * 25}%`;
  $("#modalFoot").style.display = state.sent ? "none" : "";
  prevBtn.style.visibility = state.step === 1 ? "hidden" : "visible";
  nextBtn.innerHTML = state.step === 4 ? (innerWidth < 420 ? "Envoyer ✓" : "Envoyer ma demande ✓") : "Continuer →";
  nextBtn.disabled = state.step === 1 && !state.business;

  if (state.sent) return renderSuccess();
  [renderStep1, renderStep2, renderStep3, renderStep4][state.step - 1]();
  body.scrollTop = 0;
}

/* ----- Étape 1 : type d'entreprise ----- */
function renderStep1() {
  body.innerHTML = `
    <h3 class="step-title">Quel est votre type d'entreprise ?</h3>
    <p class="step-sub">On vous proposera ensuite les options les plus utiles pour votre activité.</p>
    <div class="search">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input id="bizSearch" type="search" placeholder="Rechercher : coiffeur, restaurant, plombier, tatouage…" value="${esc(state.query)}" autocomplete="off" />
    </div>
    <div class="chips" id="chips">
      <button class="chip${state.filterCat === "all" ? " on" : ""}" data-cat="all">Tous</button>
      ${Object.entries(CATEGORIES).map(([k, c]) => `<button class="chip${state.filterCat === k ? " on" : ""}" data-cat="${k}">${catIco(k)} ${esc(c.label)}</button>`).join("")}
    </div>
    <div class="biz-grid" id="bizGrid"></div>`;

  const input = $("#bizSearch");
  input.addEventListener("input", () => { state.query = input.value; renderBizGrid(); });
  $("#chips").addEventListener("click", (e) => {
    const c = e.target.closest(".chip");
    if (!c) return;
    state.filterCat = c.dataset.cat;
    $$(".chip").forEach((x) => x.classList.toggle("on", x === c));
    renderBizGrid();
  });
  $("#bizGrid").addEventListener("click", (e) => {
    const b = e.target.closest(".biz");
    if (!b) return;
    if (b.dataset.custom) {
      selectBusiness({ name: state.query.trim(), cat: "autre", icon: "✨", spec: null, custom: true });
    } else {
      selectBusiness(BUSINESSES[+b.dataset.i]);
    }
  });
  renderBizGrid();
}

function renderBizGrid() {
  const q = norm(state.query);
  const words = q.split(/\s+/).filter(Boolean);
  const list = BUSINESSES.map((b, i) => ({ ...b, i })).filter((b) => {
    if (state.filterCat !== "all" && b.cat !== state.filterCat && !q) return false;
    if (!words.length) return true;
    const hay = norm(`${b.name} ${b.kw} ${CATEGORIES[b.cat].label}`);
    return words.every((w) => hay.includes(w));
  });
  const cur = state.business;
  let html = list.map((b) => `<button class="biz${cur && !cur.custom && cur.name === b.name ? " on" : ""}" data-i="${b.i}">
      <span class="be">${bizIco(b)}</span><span>${esc(b.name)}<small>${esc(CATEGORIES[b.cat].label)}</small></span>
    </button>`).join("");
  if (q) {
    html += `<button class="biz custom${cur && cur.custom ? " on" : ""}" data-custom="1">
      <span class="be">${ico("sparkles")}</span><span>Mon activité : « ${esc(state.query.trim())} »<small>Je ne trouve pas mon métier</small></span>
    </button>`;
  }
  if (!list.length && !q) html = `<p class="empty">Aucun résultat.</p>`;
  $("#bizGrid").innerHTML = html;
}

function selectBusiness(b) {
  state.business = b;
  // on garde les options encore disponibles pour ce métier
  const avail = new Map(availableOptions().map((o) => [o.id, o]));
  [...state.selected.keys()].forEach((id) => {
    if (!avail.has(id)) state.selected.delete(id);
    else state.selected.set(id, avail.get(id));
  });
  refreshTotal();
  state.step = 2;
  render();
}

/* ----- Étape 2 : options ----- */
function renderStep2() {
  const b = state.business;
  const cat = CATEGORIES[b.cat];
  const spec = SPECIFIC[b.spec] || [];
  const specIds = new Set(spec.map((o) => o.id));
  const catOpts = [...spec, ...cat.options.filter((o) => !specIds.has(o.id))];
  const catIds = new Set(catOpts.map((o) => o.id));
  const common = COMMON_OPTIONS.filter((o) => !catIds.has(o.id));

  body.innerHTML = `
    <div class="sel-biz">${bizIco(b)} ${esc(b.name)} <button id="changeBiz">changer</button></div>
    <h3 class="step-title">Choisissez vos options</h3>
    <p class="step-sub">Cochez ce qui vous intéresse — vous pourrez toujours en ajouter ou en retirer plus tard.</p>

    <div class="group">
      <h4>${ico("circle-check")} Inclus dans la base · ${BASE_PRICE}€/mois</h4>
      <div class="included">${INCLUDED.map((i) => `<span>${esc(i)}</span>`).join("")}</div>
    </div>

    <div class="group">
      <h4>${catIco(b.cat)} Recommandé pour ${esc(b.custom ? "votre activité" : b.name.toLowerCase())}</h4>
      <p>Les fonctionnalités les plus utiles dans votre secteur.</p>
      <div class="opt-grid" data-group>${catOpts.map((o) => optHTML(o, state.selected.has(o.id))).join("")}</div>
    </div>

    <div class="group">
      <h4>${ico("globe")} Hébergement, visibilité & extras</h4>
      <p>L'hébergement et le nom de domaine sont recommandés pour mettre votre site en ligne à votre nom.</p>
      <div class="opt-grid" data-group>${common.map((o) => optHTML(o, state.selected.has(o.id))).join("")}</div>
    </div>`;

  $("#changeBiz").addEventListener("click", () => { state.step = 1; render(); });
  const all = new Map([...catOpts, ...common].map((o) => [o.id, o]));
  $$("[data-group]").forEach((g) => g.addEventListener("click", (e) => {
    const card = e.target.closest(".opt");
    if (!card) return;
    e.preventDefault();
    const id = card.dataset.id;
    if (state.selected.has(id)) state.selected.delete(id);
    else state.selected.set(id, all.get(id));
    card.classList.toggle("on");
    refreshTotal();
  }));
}

/* ----- Étape 3 : détails ----- */
const IDEAS = ["J'ai déjà un logo", "J'ai besoin de photos pro", "Couleurs : noir et or", "Style moderne et épuré", "J'ai déjà un nom de domaine", "Je veux un site comme …", "Lien Instagram / TikTok : …", "Horaires d'ouverture : …"];

function renderStep3() {
  const d = state.details;
  body.innerHTML = `
    <h3 class="step-title">Parlez-nous de votre projet</h3>
    <p class="step-sub">Plus vous en dites, plus votre site vous ressemblera.</p>
    <div class="form" id="detailsForm">
      <div class="field full">
        <label for="f-message">Détails supplémentaires</label>
        <textarea id="f-message" data-k="message" placeholder="Écrivez tout ce que vous voulez : vos envies, couleurs, sites que vous aimez, textes, services, horaires, fonctionnalités spéciales…">${esc(d.message)}</textarea>
        <div class="ideas" id="ideas">${IDEAS.map((i) => `<button type="button">+ ${esc(i)}</button>`).join("")}</div>
      </div>
      <div class="field"><label for="f-nom">Votre nom <em>*</em></label><input id="f-nom" data-k="nom" value="${esc(d.nom)}" placeholder="Prénom Nom" autocomplete="name" /></div>
      <div class="field"><label for="f-ent">Nom de l'entreprise</label><input id="f-ent" data-k="entreprise" value="${esc(d.entreprise)}" placeholder="Ex : Le Salon de Léa" autocomplete="organization" /></div>
      <div class="field"><label for="f-email">E-mail <em>*</em></label><input id="f-email" type="email" data-k="email" value="${esc(d.email)}" placeholder="vous@exemple.fr" autocomplete="email" /></div>
      <div class="field"><label for="f-tel">Téléphone <em>*</em></label><input id="f-tel" type="tel" data-k="tel" value="${esc(d.tel)}" placeholder="06 12 34 56 78" autocomplete="tel" /></div>
      <div class="field"><label for="f-ville">Ville</label><input id="f-ville" data-k="ville" value="${esc(d.ville)}" placeholder="Ex : Lyon" autocomplete="address-level2" /></div>
      <div class="field"><label for="f-delai">Pour quand ?</label>
        <select id="f-delai" data-k="delai">${["Dès que possible", "Dans le mois", "Dans 1 à 3 mois", "Pas pressé"].map((o) => `<option${o === d.delai ? " selected" : ""}>${o}</option>`).join("")}</select>
      </div>
      <div class="field full"><label for="f-site">Site actuel ou réseaux sociaux (facultatif)</label><input id="f-site" data-k="siteActuel" value="${esc(d.siteActuel)}" placeholder="https://… ou @votrecompte" /></div>
      <div class="hp" aria-hidden="true"><label for="f-website">Ne pas remplir ce champ</label><input id="f-website" data-k="website" tabindex="-1" autocomplete="off" value="" /></div>
      <p class="hint full">* champs obligatoires. Vos informations servent uniquement à vous recontacter.</p>
    </div>`;

  $("#detailsForm").addEventListener("input", (e) => {
    const k = e.target.dataset.k;
    if (k) { state.details[k] = e.target.value; e.target.closest(".field")?.classList.remove("err"); }
  });
  $("#ideas").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const ta = $("#f-message");
    const txt = b.textContent.replace(/^\+ /, "");
    ta.value = (ta.value.trim() ? ta.value.trimEnd() + "\n" : "") + txt;
    state.details.message = ta.value;
    ta.focus();
    const pos = ta.value.length; ta.setSelectionRange(pos, pos);
  });
}

function validateDetails() {
  const d = state.details;
  const checks = [
    ["nom", d.nom.trim().length > 1],
    ["email", /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())],
    ["tel", d.tel.replace(/\D/g, "").length >= 9],
  ];
  let ok = true;
  checks.forEach(([k, valid]) => {
    const f = $(`[data-k="${k}"]`)?.closest(".field");
    if (!valid) { ok = false; f?.classList.add("err"); }
  });
  if (!ok) toast("Merci de remplir nom, e-mail et téléphone");
  return ok;
}

/* ----- Étape 4 : récap ----- */
function renderStep4() {
  const d = state.details;
  const b = state.business;
  const opts = [...state.selected.values()];
  const annual = state.billing === "annuel";
  body.innerHTML = `
    <h3 class="step-title">Récapitulatif de votre demande</h3>
    <p class="step-sub">Choisissez comment payer, vérifiez tout, puis envoyez : on vous recontacte rapidement pour valider ensemble.</p>
    <div class="billing">
      <div class="bill-head"><b>Comment souhaitez-vous payer ?</b><span>Même site, mêmes options : seul le mode de paiement change.</span></div>
      <div class="bill-opts" role="radiogroup" aria-label="Mode de paiement">
        <button type="button" class="bill ${annual ? "" : "on"}" data-bill="mensuel" role="radio" aria-checked="${!annual}">
          <span class="bill-top"><span class="bill-radio"></span><span class="bill-name">Mensuel</span></span>
          <span class="bill-price"><b>${euro2(total())} €</b><small>/mois</small></span>
          <span class="bill-sub">Payé chaque mois, soit ${euro2(total() * 12)} € sur un an</span>
        </button>
        <button type="button" class="bill annual ${annual ? "on" : ""}" data-bill="annuel" role="radio" aria-checked="${annual}">
          <span class="bill-badge">−15 %</span>
          <span class="bill-top"><span class="bill-radio"></span><span class="bill-name">Annuel</span></span>
          <span class="bill-price"><b>${euro2(annualMonthly())} €</b><small>/mois</small></span>
          <span class="bill-sub">Un seul paiement de <b>${euro2(annualPrice())} €/an</b> au lieu de <s>${euro2(total() * 12)} €</s></span>
          <span class="bill-save">${ico("party-popper")} Vous économisez ${euro2(annualSaving())} € par an</span>
        </button>
      </div>
    </div>
    <p class="pay-later">${ico("shield-check")}<span><b>Aucun paiement maintenant.</b> Vous réglez seulement après avoir validé votre maquette : en ligne (carte, Apple Pay, Google Pay) ou sur place (espèces, virement, carte).</span></p>
    <div class="promo-box ${annual ? "dis" : ""} ${promoOn() ? "ok" : ""}">
      ${annual ? `<p class="promo-off">${ico("ticket-percent")}<span>Les codes promo sont réservés au paiement <b>mensuel</b> : l'annuel profite déjà de −15 %.</span></p>`
        : promoOn() ? `<div class="promo-ok"><span class="promo-tag">${ico("ticket-percent")} ${esc(state.promo.code)}</span><span><b>−${state.promo.pct} % sur votre 1er mois</b> : ${euro2(firstMonth())} € au lieu de ${euro2(total())} €</span><button type="button" class="promo-rm" id="promoRm">Retirer</button></div>`
        : `<label for="promoIn">${ico("ticket-percent")} Avez-vous un code promo ?</label>
           <div class="promo-in"><input id="promoIn" maxlength="20" autocomplete="off" autocapitalize="characters" placeholder="Votre code" /><button type="button" class="btn btn-ghost" id="promoApply">Appliquer</button></div>
           <p class="promo-err" id="promoErr"></p>`}
    </div>
    <div class="recap">
      <div class="rc">
        <h4>${bizIco(b)} Site pour : ${esc(b.name)}</h4>
        <div class="rline"><span>Site professionnel (base)</span><b>${BASE_PRICE}€</b></div>
        ${opts.map((o) => `<div class="rline"><span>${esc(o.name)}</span><b>+${euro(o.price)}€</b></div>`).join("")}
        ${promoOn() ? `<div class="rline tot"><span>Total mensuel</span><b>${euro(total())}€/mois</b></div>
        <div class="rline disc"><span>Code ${esc(state.promo.code)} (−${state.promo.pct} %, 1er mois)</span><b>−${euro2(total() - firstMonth())}€</b></div>
        <div class="rline eq first"><span>Votre 1er mois</span><b>${euro2(firstMonth())}€</b></div>` : annual ? `<div class="rline"><span>Sous-total</span><b>${euro2(total())}€/mois</b></div>
        <div class="rline disc"><span>Paiement annuel (−15 %)</span><b>−${euro2(annualSaving())}€/an</b></div>
        <div class="rline tot"><span>Total annuel</span><b>${euro2(annualPrice())}€/an</b></div>
        <div class="rline eq"><span>Soit, par mois</span><b>${euro2(annualMonthly())}€/mois</b></div>` : `<div class="rline tot"><span>Total mensuel</span><b>${euro(total())}€/mois</b></div>`}
      </div>
      <div class="rc">
        <h4>Vos coordonnées</h4>
        <div class="rinfo">
          <div><span>Nom</span>${esc(d.nom)}</div>
          ${d.entreprise ? `<div><span>Entreprise</span>${esc(d.entreprise)}</div>` : ""}
          <div><span>Contact</span>${esc(d.email)} · ${esc(d.tel)}</div>
          ${d.ville ? `<div><span>Ville</span>${esc(d.ville)}</div>` : ""}
          <div><span>Délai</span>${esc(d.delai)}</div>
        </div>
        ${d.message.trim() ? `<h4 style="margin-top:16px">Détails</h4><div class="rdetails">${esc(d.message)}</div>` : ""}
      </div>
    </div>
    <div class="send-row">
      <button class="btn btn-ghost" id="copyBtn">${ico("clipboard")} Copier le récap</button>
      <button class="btn btn-ghost" id="editBtn">${ico("pencil")} Modifier les options</button>
    </div>`;
  const redraw = () => { const st = body.scrollTop; renderStep4(); body.scrollTop = st; refreshTotal(); };
  const apply = async () => {
    const inp = $("#promoIn"), btn = $("#promoApply"), err = $("#promoErr");
    const code = inp.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length < 3) { err.textContent = "Entrez votre code promo."; return; }
    btn.disabled = true; btn.textContent = "Vérification…"; err.textContent = "";
    try {
      const p = await checkPromo(code);
      if (!p) { btn.disabled = false; btn.textContent = "Appliquer"; err.textContent = "Ce code n'existe pas ou n'est plus valable."; return; }
      state.promo = { code, pct: p.pct }; redraw(); toast(`Code ${code} appliqué : −${p.pct} % sur le 1er mois 🎉`);
    } catch (e2) { console.error(e2); btn.disabled = false; btn.textContent = "Appliquer"; err.textContent = "Vérification impossible, réessayez."; }
  };
  $("#promoApply")?.addEventListener("click", apply);
  $("#promoIn")?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); apply(); } });
  $("#promoIn")?.addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); $("#promoErr").textContent = ""; });
  $("#promoRm")?.addEventListener("click", () => { state.promo = null; redraw(); });
  $$("[data-bill]", body).forEach((b) => b.addEventListener("click", () => {
    if (state.billing === b.dataset.bill) return;
    state.billing = b.dataset.bill;
    if (state.billing === "annuel" && state.promo) toast("Le code promo ne s'applique pas au paiement annuel");
    redraw();
  }));
  $("#copyBtn").addEventListener("click", () => {
    navigator.clipboard?.writeText(buildSummary()).then(() => toast("Récap copié !"), () => toast("Copie impossible"));
  });
  $("#editBtn").addEventListener("click", () => { state.step = 2; render(); });
}

function buildSummary() {
  const d = state.details;
  const lines = [
    `NOUVELLE COMMANDE DE SITE — LGMA`,
    ``,
    `Type d'entreprise : ${state.business.name} (${CATEGORIES[state.business.cat].label})`,
    ``,
    `FORMULE`,
    `- Site professionnel (base) : ${BASE_PRICE}€/mois`,
    ...[...state.selected.values()].map((o) => `- ${o.name} : +${euro(o.price)}€/mois`),
    state.billing === "annuel"
      ? `PAIEMENT ANNUEL (−15 %) : ${euro2(annualPrice())}€/an (soit ${euro2(annualMonthly())}€/mois au lieu de ${euro(total())}€)`
      : `TOTAL : ${euro(total())}€/mois (paiement mensuel)${promoOn() ? ` · CODE PROMO ${state.promo.code} (−${state.promo.pct} %) : 1er mois à ${euro2(firstMonth())}€` : ""}`,
    ``,
    `CLIENT`,
    `Nom : ${d.nom}`,
    d.entreprise ? `Entreprise : ${d.entreprise}` : null,
    `E-mail : ${d.email}`,
    `Téléphone : ${d.tel}`,
    d.ville ? `Ville : ${d.ville}` : null,
    d.siteActuel ? `Site / réseaux : ${d.siteActuel}` : null,
    `Délai : ${d.delai}`,
    ``,
    `DÉTAILS SUPPLÉMENTAIRES`,
    d.message.trim() || "(aucun)",
  ];
  return lines.filter((l) => l !== null).join("\n");
}

/* ---------- Anti-spam ---------- */
const LAST_ORDER_KEY = "lgma_last_order";
function spamCheck() {
  // 1) Champ piège invisible : un humain ne le voit pas, un robot le remplit
  if (state.details.website && state.details.website.trim()) return "bot";
  // 2) Commande remplie trop vite pour être humaine (moins de 6 s)
  if (Date.now() - (state.openedAt || 0) < 6000) return "bot";
  // 3) Une seule commande toutes les 3 minutes depuis le même navigateur
  try {
    const last = +localStorage.getItem(LAST_ORDER_KEY) || 0;
    if (Date.now() - last < 3 * 60 * 1000) return "recent";
  } catch {}
  return "ok";
}

/* ---------- E-mails automatiques (EmailJS) ---------- */
function loadEmailJS() {
  if (window.emailjs) return Promise.resolve(window.emailjs);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/@emailjs/browser@4/dist/email.min.js";
    s.onload = () => (window.emailjs ? resolve(window.emailjs) : reject(new Error("EmailJS absent")));
    s.onerror = reject;
    document.head.appendChild(s);
  });
}
function emailParams(orderId) {
  const d = state.details;
  const opts = [...state.selected.values()];
  return {
    order_id: orderId || "—",
    order_date: new Date().toLocaleString("fr-FR", { dateStyle: "full", timeStyle: "short" }),
    business: state.business.name,
    client_name: d.nom.trim(),
    client_first: d.nom.trim().split(/\s+/)[0],
    client_email: d.email.trim(),
    client_phone: d.tel.trim(),
    client_company: d.entreprise.trim() || "—",
    client_city: d.ville.trim() || "—",
    client_site: d.siteActuel.trim() || "—",
    delay: d.delai,
    base_price: `${BASE_PRICE} €/mois`,
    options_text: opts.length ? opts.map((o) => `• ${o.name} : +${euro(o.price)} €/mois`).join("\n") : "Aucune option (formule de base)",
    total: state.billing === "annuel" ? `${euro2(annualPrice())} €/an (paiement annuel −15 %, soit ${euro2(annualMonthly())} €/mois)` : `${euro(total())} €/mois`,
    facturation: state.billing === "annuel" ? "Annuel (−15 %)" : "Mensuel",
    promo: promoOn() ? `${state.promo.code} (−${state.promo.pct} % sur le 1er mois : ${euro2(firstMonth())} €)` : "—",
    message: d.message.trim().slice(0, 3000) || "(aucun détail supplémentaire)",
    admin_url: typeof ADMIN_URL !== "undefined" ? ADMIN_URL : "",
    contact_email: CONTACT_EMAIL,
    ...universalMail(d, opts),
  };
}
// Champs du modèle client « universel » (le même modèle sert aussi pour « maquette prête » et « site en ligne »)
function universalMail(d, opts) {
  const h = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const first = d.nom.trim().split(/\s+/)[0];
  const step = (n, color, t, txt) => `<tr><td width="34" valign="top" style="padding:6px 0;"><span style="display:inline-block;width:24px;height:24px;line-height:24px;text-align:center;border-radius:50%;background:${color};color:#fff;font-weight:bold;font-size:12px;">${n}</span></td><td style="padding:6px 0;"><b style="color:#1d1b2e;">${t}</b> ${txt}</td></tr>`;
  const lines = opts.length ? opts.map((o) => `• ${h(o.name)} : +${euro(o.price)} €/mois`).join("<br>") : "Aucune option (formule de base)";
  return {
    sujet: "Votre demande de site est bien reçue ✔",
    badge: "✓ Demande bien reçue",
    titre: `Merci ${first}, on s'occupe de tout !`,
    intro_html: `Nous avons bien reçu votre demande de site pour <b>${h(state.business.name)}</b>. On vous recontacte très vite${d.tel.trim() ? ` au <b>${h(d.tel.trim())}</b>` : ""} ou par e-mail pour en parler ensemble et valider chaque détail.`,
    contenu_html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f6fd;border:1px solid #e6e3f5;border-radius:14px;margin-top:20px;">
      <tr><td style="padding:18px 20px 6px;font-size:12px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#7b77a0;">Récapitulatif de votre formule</td></tr>
      <tr><td style="padding:4px 20px;font-size:14px;color:#1d1b2e;">• Site professionnel (base) : ${BASE_PRICE} €/mois</td></tr>
      <tr><td style="padding:4px 20px 12px;font-size:14px;line-height:1.7;color:#1d1b2e;">${lines}</td></tr>
      ${state.billing === "annuel"
        ? `<tr><td style="padding:4px 20px 12px;font-size:14px;color:#15803d;font-weight:bold;">• Paiement annuel : −15 % (vous économisez ${euro2(annualSaving())} € par an)</td></tr>
      <tr><td style="padding:14px 20px 18px;border-top:1px solid #e6e3f5;font-size:15px;color:#1d1b2e;">Total annuel : <span style="font-size:22px;font-weight:900;color:#5b21b6;">${euro2(annualPrice())} €/an</span><br><span style="font-size:13px;color:#7b77a0;">soit ${euro2(annualMonthly())} €/mois au lieu de ${euro(total())} €</span></td></tr>`
        : `${promoOn() ? `<tr><td style="padding:4px 20px 12px;font-size:14px;color:#be185d;font-weight:bold;">• Code promo ${h(state.promo.code)} : −${state.promo.pct} % sur votre 1er mois</td></tr>` : ""}<tr><td style="padding:14px 20px 18px;border-top:1px solid #e6e3f5;font-size:15px;color:#1d1b2e;">Total mensuel : <span style="font-size:22px;font-weight:900;color:#5b21b6;">${euro(total())} €/mois</span>${promoOn() ? `<br><span style="font-size:13px;color:#be185d;font-weight:bold;">Votre 1er mois : ${euro2(firstMonth())} € seulement</span>` : ""}</td></tr>`}
    </table>
    <div style="font-size:12px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#7b77a0;margin:24px 0 10px;">La suite</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;color:#4a4760;line-height:1.5;">
      ${step(1, "#7c3aed", "On vous appelle", "pour caler vos couleurs, vos textes et vos photos.")}
      ${step(2, "#4f46e5", "On crée votre site", "et on vous le montre avant la mise en ligne.")}
      ${step(3, "#0891b2", "Votre site est en ligne", "et on reste là pour le faire évoluer.")}
    </table>`,
    bouton_html: "",
    pied: `Vous recevez cet e-mail car vous avez fait une demande sur le site LGMA le ${new Date().toLocaleString("fr-FR", { dateStyle: "full", timeStyle: "short" })}. Si ce n'est pas vous, ignorez simplement ce message.`,
  };
}
async function sendEmails(orderId) {
  const res = { admin: false, client: false };
  if (typeof EMAILJS_READY === "undefined" || !EMAILJS_READY) return res;
  try {
    const ejs = await loadEmailJS();
    const params = emailParams(orderId);
    const opts = (id) => ({ publicKey: EMAILJS_CONFIG.publicKey, blockHeadless: true, limitRate: { id, throttle: 15000 } });
    const jobs = [];
    if (EMAILJS_CONFIG.templateAdmin) jobs.push(ejs.send(EMAILJS_CONFIG.serviceId, EMAILJS_CONFIG.templateAdmin, params, opts("lgma-admin")).then(() => (res.admin = true)));
    if (EMAILJS_CONFIG.templateClient) jobs.push(ejs.send(EMAILJS_CONFIG.serviceId, EMAILJS_CONFIG.templateClient, params, opts("lgma-client")).then(() => (res.client = true)));
    await Promise.allSettled(jobs);
  } catch (err) {
    console.error("Envoi des e-mails impossible :", err);
  }
  return res;
}

async function sendOrder() {
  if (state.sending) return;

  const spam = spamCheck();
  if (spam === "recent") { toast("Vous venez déjà d'envoyer une demande. Réessayez dans quelques minutes."); return; }
  if (spam === "bot") { state.sentMode = "online"; state.sent = true; render(); return; } // on fait semblant

  state.sending = true;
  nextBtn.disabled = true;
  nextBtn.textContent = "Envoi en cours…";

  let savedOnline = false;
  let orderId = "";

  // 1) Enregistrement dans Firebase (le panel admin la reçoit en direct)
  if (typeof FIREBASE_READY !== "undefined" && FIREBASE_READY) {
    try {
      const { initializeApp, getApps } = await import(FIREBASE_SDK + "firebase-app.js");
      const { getFirestore, collection, addDoc, serverTimestamp } = await import(FIREBASE_SDK + "firebase-firestore.js");
      const app = getApps()[0] || initializeApp(FIREBASE_CONFIG);
      const d = state.details;
      const ref = await addDoc(collection(getFirestore(app), "commandes"), {
        statut: "nouvelle",
        vu: false,
        createdAt: serverTimestamp(),
        business: { name: state.business.name, cat: state.business.cat, icon: state.business.icon || "✨", custom: !!state.business.custom },
        options: [...state.selected.values()].map((o) => ({ id: o.id, name: o.name, price: o.price })),
        base: BASE_PRICE,
        total: total(),
        facturation: state.billing === "annuel" ? "annuel" : "mensuel",
        ...(promoOn() ? { promo: { code: state.promo.code, pct: state.promo.pct } } : {}),
        client: {
          nom: d.nom.trim(), entreprise: d.entreprise.trim(), email: d.email.trim(), tel: d.tel.trim(),
          ville: d.ville.trim(), siteActuel: d.siteActuel.trim(), delai: d.delai,
        },
        message: d.message.trim().slice(0, 6000),
      });
      orderId = ref.id;
      savedOnline = true;
    } catch (err) {
      console.error("Envoi Firebase impossible :", err);
    }
  }

  // 2) E-mails automatiques : à nous + confirmation au client
  const mailed = await sendEmails(orderId);
  state.clientMailed = mailed.client;

  if (savedOnline || mailed.admin) {
    try { localStorage.setItem(LAST_ORDER_KEY, String(Date.now())); } catch {}
    state.sentMode = "online";
    state.sent = true;
    state.sending = false;
    render();
    return;
  }

  // 3) Secours : ouverture de la messagerie avec le récap
  toast("Envoi en ligne impossible, on passe par votre messagerie");
  const subject = `Commande site — ${state.business.name} — ${state.details.entreprise || state.details.nom}`;
  window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(buildSummary())}`;
  state.sentMode = "mail";
  state.sent = true;
  state.sending = false;
  render();
}

function renderSuccess() {
  $("#progressBar").style.width = "100%";
  body.innerHTML = `
    <div class="success">
      <div class="ok">✓</div>
      ${state.sentMode === "online" ? `
      <h3>Commande envoyée !</h3>
      <p>Merci ${esc(state.details.nom.split(" ")[0])}, on a bien reçu votre demande. On vous recontacte très vite au <b>${esc(state.details.tel)}</b> ou par e-mail pour en parler ensemble.</p>
      ${state.clientMailed ? `<p class="mail-note">${ico("mail-check")} Un e-mail de confirmation vient d'être envoyé à <b>${esc(state.details.email)}</b>. Pensez à vérifier vos spams.</p>` : ""}` : `
      <h3>Demande prête à partir !</h3>
      <p>Votre messagerie s'est ouverte avec le récapitulatif : cliquez sur <b>Envoyer</b> pour nous le transmettre. Si rien ne s'est ouvert, copiez le récap et envoyez-le à <b>${esc(CONTACT_EMAIL)}</b>.</p>`}
      <div class="hero-cta center">
        <button class="btn btn-ghost" id="copyBtn2">${ico("clipboard")} Copier le récap</button>
        <button class="btn btn-primary" data-close-success>Terminer</button>
      </div>
    </div>`;
  $("#copyBtn2").addEventListener("click", () => navigator.clipboard?.writeText(buildSummary()).then(() => toast("Récap copié !")));
  $("[data-close-success]").addEventListener("click", closeOrder);
}

/* ---------- Bouton "Commander" fixé en bas (mobile) ---------- */
(() => {
  const bar = $("#stickyCta");
  if (!bar) return;
  const watch = [$(".hero-cta"), $("#contact .cta-box")].filter(Boolean);
  const visible = new Set();
  const update = () => {
    const show = scrollY > 300 && visible.size === 0;
    bar.classList.toggle("show", show);
    bar.setAttribute("aria-hidden", String(!show));
    bar.querySelector("button").tabIndex = show ? 0 : -1;
    document.body.classList.toggle("sticky-on", show);
  };
  const io2 = new IntersectionObserver((entries) => {
    entries.forEach((en) => (en.isIntersecting ? visible.add(en.target) : visible.delete(en.target)));
    update();
  }, { threshold: 0.15 });
  watch.forEach((el) => io2.observe(el));
  addEventListener("scroll", update, { passive: true });
  update();
})();

/* =========================================================
   AVIS CLIENTS : chargés depuis Firestore (publiés depuis le panel admin)
   ========================================================= */
(function loadReviews() {
  const sec = document.getElementById("avis");
  if (!sec || !window.FIREBASE_READY || !window.FIREBASE_CONFIG) return;
  const cfg = window.FIREBASE_CONFIG;
  const url = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/avis?pageSize=60&key=${cfg.apiKey}`;
  const val = (f) => (f ? f.stringValue ?? (f.integerValue != null ? +f.integerValue : f.doubleValue ?? f.booleanValue ?? null) : null);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  fetch(url).then((r) => (r.ok ? r.json() : { documents: [] })).then((j) => {
    const list = (j.documents || []).map((d) => {
      const f = d.fields || {};
      return { nom: val(f.nom) || "Client", metier: val(f.metier) || "", ville: val(f.ville) || "", note: Math.max(1, Math.min(5, +val(f.note) || 5)), texte: val(f.texte) || "", at: +val(f.at) || 0 };
    }).filter((a) => a.texte).sort((a, b) => b.note - a.note || b.at - a.at);
    if (!list.length) return;
    const moy = list.reduce((s, a) => s + a.note, 0) / list.length;
    document.getElementById("avisSummary").innerHTML = `<span class="rv-stars">${"★".repeat(Math.round(moy))}</span> <b>${moy.toFixed(1).replace(".", ",")}/5</b> · ${list.length} avis vérifié${list.length > 1 ? "s" : ""} de nos clients`;
    document.getElementById("reviews").innerHTML = list.slice(0, 9).map((a) => `
      <figure class="review">
        <div class="rv-stars">${"★".repeat(a.note)}<span>${"★".repeat(5 - a.note)}</span></div>
        <blockquote>« ${esc(a.texte)} »</blockquote>
        <figcaption><span class="rv-av">${esc(a.nom.trim()[0] || "?").toUpperCase()}</span><span><b>${esc(a.nom)}</b><small>${esc([a.metier, a.ville].filter(Boolean).join(" · "))}</small></span></figcaption>
      </figure>`).join("");
    sec.hidden = false;
  }).catch(() => {});
})();

/* =========================================================
   CHAT DU SITE (remplace Crisp) — conversations enregistrées dans Firebase
   Le visiteur garde sa conversation grâce à un code secret (ex : K7P4-QXM2)
   ========================================================= */
let openSiteChat;
(function siteChat() {
  if (USE_CRISP) return;
  const LS_KEY = "lgma_chat_code";
  const SEEN_KEY = "lgma_chat_seen";
  const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const DEMO = !window.FIREBASE_READY || /[?&]chatdemo/.test(location.search);
  let fb = null, code = null, chat = null, msgs = [], unsub = null, busy = false, view = "start", opened = false;
  try { code = localStorage.getItem(LS_KEY); } catch {}
  const fmtCode = (c) => (c ? c.slice(0, 4) + "-" + c.slice(4) : "");
  const cleanCode = (v) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/[O]/g, "0").replace(/[I]/g, "1");
  const newCode = () => { const a = new Uint32Array(8); crypto.getRandomValues(a); return [...a].map((n) => ALPHA[n % ALPHA.length]).join(""); };
  const hhmm = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const ic = (n) => (typeof ico === "function" ? ico(n) : "");

  // ----- Interface -----
  const box = document.createElement("div");
  box.className = "lchat"; box.id = "lchat"; box.hidden = true;
  box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Discuter avec LGMA");
  box.innerHTML = `
    <div class="lc-head">
      <img data-logo alt="LGMA" class="lc-logo" />
      <div class="lc-ht"><b>Une question ?</b><small id="lcStatus"><i></i><span>On vous répond dans la journée</span></small></div>
      <button class="lc-x" data-lc="close" aria-label="Fermer">${ic("x") || "×"}</button>
    </div>
    <div class="lc-body" id="lcBody"></div>`;
  document.body.appendChild(box);
  if (typeof LGMA_LOGO !== "undefined") box.querySelector(".lc-logo").src = LGMA_LOGO;

  function render() {
    const b = document.getElementById("lcBody");
    if (view === "start") {
      b.innerHTML = `
        <div class="lc-intro">
          <div class="lc-bub them"><p>Bonjour 👋 Une question sur votre futur site, les options ou les prix ? Écrivez-nous ici !</p></div>
        </div>
        <form class="lc-form" id="lcStart" autocomplete="on">
          <div class="lc-two">
            <label><span>Prénom *</span><input name="nom" required maxlength="60" autocomplete="given-name" placeholder="Votre prénom" /></label>
            <label><span>Téléphone</span><input name="tel" maxlength="30" autocomplete="tel" inputmode="tel" placeholder="Facultatif" /></label>
          </div>
          <label><span>E-mail *</span><input name="email" type="email" required maxlength="120" autocomplete="email" placeholder="Pour vous répondre si vous quittez le site" /></label>
          <label><span>Votre message *</span><textarea name="texte" required maxlength="1900" rows="3" placeholder="Ex : Je suis coiffeuse, est-ce que la prise de rendez-vous est incluse ?"></textarea></label>
          <input name="website" class="lc-hp" tabindex="-1" autocomplete="off" aria-hidden="true" />
          <p class="lc-err" id="lcErr"></p>
          <button class="lc-btn" ${busy ? "disabled" : ""}>${busy ? "Envoi…" : "Démarrer la conversation"}</button>
          <button type="button" class="lc-link" data-lc="resume">J'ai déjà une conversation (code)</button>
        </form>`;
      setTimeout(() => b.querySelector("input[name=nom]")?.focus({ preventScroll: true }), 60);
    } else if (view === "resume") {
      b.innerHTML = `
        <form class="lc-form" id="lcResume">
          <p class="lc-lead">Entrez le code de votre conversation, affiché en haut de votre chat (ex : <b>K7P4-QXM2</b>).</p>
          <label><span>Code de conversation</span><input name="code" required maxlength="12" autocomplete="off" autocapitalize="characters" placeholder="XXXX-XXXX" class="lc-code-in" /></label>
          <p class="lc-err" id="lcErr"></p>
          <button class="lc-btn" ${busy ? "disabled" : ""}>${busy ? "Recherche…" : "Reprendre ma conversation"}</button>
          <button type="button" class="lc-link" data-lc="start">← Nouvelle conversation</button>
        </form>`;
      setTimeout(() => b.querySelector("input")?.focus(), 60);
    } else {
      let lastDay = "";
      const firstIdx = msgs.findIndex((m) => m.from !== "lgma");
      const autoMsg = (at) => `<div class="lc-bub them auto"><p>Merci d'avoir contacté l'assistance LGMA 👋 Votre message est bien reçu, on vous répond très rapidement ici.${chat?.email ? `\nSi vous quittez le site, pas d'inquiétude : on vous répondra aussi par e-mail (${esc(chat.email)}).` : ""}</p><small>${hhmm(new Date(at))} · Message automatique</small></div>`;
      b.innerHTML = `
        <div class="lc-code"><span>${ic("lock")} Votre code : <b>${fmtCode(code)}</b></span><button data-lc="copy">Copier</button></div>
        <p class="lc-codehint">Gardez ce code pour reprendre la discussion sur un autre appareil.</p>
        <div class="lc-msgs" id="lcMsgs">${msgs.map((m, i) => {
          const d = m.at ? new Date(m.at) : new Date(); const k = d.toDateString();
          const sep = k !== lastDay ? `<div class="lc-day">${d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}</div>` : "";
          lastDay = k;
          return `${sep}<div class="lc-bub ${m.from === "lgma" ? "them" : "me"}"><p>${esc(m.texte)}</p><small>${hhmm(d)}${m.from === "lgma" ? " · LGMA" : ""}</small></div>${i === firstIdx ? autoMsg(m.at || Date.now()) : ""}`;
        }).join("")}</div>
        <form class="lc-send" id="lcSend"><textarea name="texte" rows="1" maxlength="1900" placeholder="Votre message…" required></textarea><button ${busy ? "disabled" : ""} aria-label="Envoyer">${ic("send") || "➤"}</button></form>
        <p class="lc-err" id="lcErr"></p>
        <button class="lc-link lc-new" data-lc="forget">Ce n'est pas vous ? Nouvelle conversation</button>`;
      const m = document.getElementById("lcMsgs"); m.scrollTop = m.scrollHeight;
    }
  }
  const err = (t) => { const e = document.getElementById("lcErr"); if (e) e.textContent = t; };

  // ----- Firebase -----
  async function initFb() {
    if (fb || DEMO) return fb;
    const appMod = await import(FIREBASE_SDK + "firebase-app.js");
    const fs = await import(FIREBASE_SDK + "firebase-firestore.js");
    const app = appMod.getApps().length ? appMod.getApps()[0] : appMod.initializeApp(FIREBASE_CONFIG);
    fb = { fs, db: fs.getFirestore(app) };
    return fb;
  }
  const demoStore = (window.__lgmaChat ||= {});
  async function loadChat(c) {
    if (DEMO) return demoStore[c] ? demoStore[c].chat : null;
    const { fs, db } = await initFb();
    const snap = await fs.getDoc(fs.doc(db, "chats", c));
    return snap.exists() ? snap.data() : null;
  }
  function listen() {
    unsub?.();
    if (DEMO) { msgs = demoStore[code]?.msgs || []; afterMsgs(); return; }
    const { fs, db } = fb;
    unsub = fs.onSnapshot(fs.query(fs.collection(db, "chats", code, "messages"), fs.orderBy("at")), (snap) => {
      msgs = snap.docs.map((d) => { const x = d.data({ serverTimestamps: "estimate" }); return { from: x.from, texte: x.texte, at: x.at?.toMillis ? x.at.toMillis() : Date.now() }; });
      afterMsgs();
    }, (e) => console.warn("chat :", e.code));
  }
  function afterMsgs() {
    if (opened && view === "chat") { render(); markSeen(); }
    updateBadge();
  }
  function markSeen() { try { localStorage.setItem(SEEN_KEY, String(Date.now())); } catch {} updateBadge(); }
  function updateBadge() {
    const seen = +(localStorage.getItem(SEEN_KEY) || 0);
    const n = opened ? 0 : msgs.filter((m) => m.from === "lgma" && m.at > seen).length;
    const bdg = document.getElementById("sbBadge");
    if (bdg) { bdg.hidden = !n; bdg.textContent = n; }
  }
  async function sendMsg(texte) {
    const preview = texte.slice(0, 180);
    if (DEMO) {
      demoStore[code].msgs.push({ from: "visiteur", texte, at: Date.now() }); msgs = demoStore[code].msgs; afterMsgs();
      if (!demoStore[code].msgs.some((m) => m.from === "lgma")) setTimeout(() => { demoStore[code].msgs.push({ from: "lgma", texte: "Merci pour votre message 🙂 (démo : dans la vraie version, c'est toi qui réponds depuis le panel admin)", at: Date.now() }); afterMsgs(); }, 2200);
      return;
    }
    const { fs, db } = fb;
    await fs.addDoc(fs.collection(db, "chats", code, "messages"), { from: "visiteur", texte, at: fs.serverTimestamp() });
    await fs.updateDoc(fs.doc(db, "chats", code), { preview, majLe: fs.serverTimestamp(), lastFrom: "visiteur", nonLuAdmin: true });
  }
  // Limite anti-spam côté navigateur : 15 messages par heure
  function rateOk() {
    let log = []; try { log = JSON.parse(localStorage.getItem("lgma_chat_rate") || "[]"); } catch {}
    log = log.filter((t) => Date.now() - t < 3600000);
    if (log.length >= 15) return false;
    log.push(Date.now()); try { localStorage.setItem("lgma_chat_rate", JSON.stringify(log)); } catch {}
    return true;
  }

  // ----- Ouverture / fermeture -----
  openSiteChat = async function () {
    opened = true;
    box.hidden = false; requestAnimationFrame(() => box.classList.add("open"));
    document.body.classList.add("lchat-open");
    $("#supportBtn")?.classList.add("hidden");
    if (code) {
      view = "chat"; render();
      try {
        await initFb();
        if (!chat) { chat = await loadChat(code); if (!chat) { forget(); return; } }
        listen(); markSeen();
      } catch (e) { console.error(e); err("Connexion impossible pour le moment. Réessayez dans un instant."); }
    } else { view = "start"; render(); initFb().catch(() => {}); }
  };
  function close() {
    opened = false; box.classList.remove("open");
    document.body.classList.remove("lchat-open");
    setTimeout(() => { if (!opened) box.hidden = true; }, 250);
    $("#supportBtn")?.classList.remove("hidden");
    updateBadge();
  }
  function forget() { unsub?.(); unsub = null; code = null; chat = null; msgs = []; try { localStorage.removeItem(LS_KEY); } catch {} view = "start"; render(); updateBadge(); }

  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-lc]"); if (!b) return;
    const a = b.dataset.lc;
    if (a === "close") close();
    else if (a === "resume") { view = "resume"; render(); }
    else if (a === "start") { view = "start"; render(); }
    else if (a === "copy") { navigator.clipboard?.writeText(fmtCode(code)).then(() => { b.textContent = "Copié ✓"; setTimeout(() => (b.textContent = "Copier"), 1600); }); }
    else if (a === "forget") { if (b.dataset.sure) forget(); else { b.dataset.sure = "1"; b.textContent = "Confirmer : oublier cette conversation sur cet appareil"; } }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && opened) close();
    if (e.key === "Enter" && !e.shiftKey && e.target.closest?.("#lcSend") && innerWidth > 760) { e.preventDefault(); e.target.form.requestSubmit(); }
  });
  box.addEventListener("input", (e) => { if (e.target.matches("#lcSend textarea")) { e.target.style.height = "auto"; e.target.style.height = Math.min(120, e.target.scrollHeight) + "px"; } });

  box.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    const f = e.target, data = Object.fromEntries(new FormData(f));
    if (f.id === "lcStart") {
      if (data.website) return; // robot
      const nom = data.nom.trim(), email = data.email.trim(), tel = (data.tel || "").trim(), texte = data.texte.trim();
      if (!nom || !/^\S+@\S+\.\S+$/.test(email) || !texte) return err("Merci de remplir votre prénom, un e-mail valide et votre message.");
      if (!rateOk()) return err("Trop de messages envoyés, réessayez un peu plus tard.");
      busy = true; render();
      try {
        const c = newCode();
        chat = { nom, email, tel, preview: texte.slice(0, 180), lastFrom: "visiteur", nonLuAdmin: true };
        if (DEMO) { demoStore[c] = { chat, msgs: [] }; }
        else {
          const { fs, db } = await initFb();
          await fs.setDoc(fs.doc(db, "chats", c), { ...chat, createdAt: fs.serverTimestamp(), majLe: fs.serverTimestamp() });
        }
        code = c; try { localStorage.setItem(LS_KEY, c); } catch {}
        view = "chat"; busy = false; render();
        await sendMsg(texte);
        listen(); markSeen();
      } catch (e2) {
        console.error(e2); busy = false; render();
        const fr = document.getElementById("lcStart"); if (fr) { fr.nom.value = nom; fr.email.value = email; fr.tel.value = tel; fr.texte.value = texte; }
        err("L'envoi n'a pas marché. Vérifiez votre connexion ou écrivez-nous à " + CONTACT_EMAIL);
      }
    } else if (f.id === "lcResume") {
      const c = cleanCode(data.code);
      if (c.length !== 8) return err("Le code fait 8 caractères (ex : K7P4-QXM2).");
      busy = true; render();
      try {
        const found = await loadChat(c);
        busy = false;
        if (!found) { render(); document.querySelector("#lcResume input").value = data.code; return err("Aucune conversation trouvée avec ce code."); }
        chat = found; code = c; try { localStorage.setItem(LS_KEY, c); } catch {}
        view = "chat"; render(); listen(); markSeen();
      } catch (e2) { console.error(e2); busy = false; render(); err("Connexion impossible, réessayez."); }
    } else if (f.id === "lcSend") {
      const texte = (data.texte || "").trim(); if (!texte) return;
      if (!rateOk()) return err("Vous avez envoyé beaucoup de messages : on vous répond très vite !");
      busy = true; f.querySelector("button").disabled = true;
      try { await sendMsg(texte); busy = false; f.reset(); render(); }
      catch (e2) { console.error(e2); busy = false; f.querySelector("button").disabled = false; err("Message non envoyé, réessayez."); }
    }
  });

  // ----- Statut « en ligne » : vert quand le panel admin est ouvert, orange sinon -----
  let presOn = false, presVu = 0;
  function applyPresence() {
    const online = presOn && Date.now() - presVu < 180000;
    document.body.classList.toggle("lgma-online", online);
    const st = document.getElementById("lcStatus");
    if (st) st.querySelector("span").textContent = online ? "En ligne · réponse rapide" : "Hors ligne · réponse dans la journée";
    const sb = document.getElementById("supportBtn");
    if (sb) sb.title = online ? "Support : on est en ligne" : "Support : laissez-nous un message";
  }
  applyPresence();
  setInterval(applyPresence, 30000);
  if (DEMO) { presOn = true; presVu = Date.now() + 1e12; applyPresence(); }
  else {
    const watchPresence = () => initFb().then(({ fs, db }) => {
      fs.onSnapshot(fs.doc(db, "presence", "admin"), (snap) => {
        const x = snap.exists() ? snap.data({ serverTimestamps: "estimate" }) : {};
        presOn = !!x.enLigne; presVu = x.vu?.toMillis ? x.vu.toMillis() : 0; applyPresence();
      }, () => {});
    }).catch(() => {});
    ("requestIdleCallback" in window) ? requestIdleCallback(watchPresence, { timeout: 3000 }) : setTimeout(watchPresence, 1500);
  }

  // Conversation existante : on écoute les réponses en arrière-plan pour afficher la pastille
  if (code && !DEMO) {
    const start = () => initFb().then(() => loadChat(code)).then((c) => { if (c) { chat = c; listen(); } else forget(); }).catch(() => {});
    ("requestIdleCallback" in window) ? requestIdleCallback(start, { timeout: 4000 }) : setTimeout(start, 2500);
  }
})();
