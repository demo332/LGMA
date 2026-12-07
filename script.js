/* =========================================================
   LGMA — Script
   ========================================================= */

// 👉 Mets ici ton adresse e-mail : les commandes y seront envoyées
const CONTACT_EMAIL = "lgmaservices76@gmail.com";

// 👉 Mets ici ton "Website ID" Crisp (crisp.chat → Settings → Workspace Settings → Setup & Integrations)
const CRISP_WEBSITE_ID = "3af31a98-8962-414f-b511-77184af3d1bb";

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
const crispReady = CRISP_WEBSITE_ID && !CRISP_WEBSITE_ID.startsWith("COLLE");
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
  sent: false,
};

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
function refreshTotal() {
  animateNumber($("#orderTotal"), total());
  const box = $(".mf-total");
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
  render();
  refreshTotal();
  setTimeout(() => $("#bizSearch")?.focus({ preventScroll: true }), 300);
}
function closeOrder() {
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("lock");
}
$$("[data-order]").forEach((b) => b.addEventListener("click", () => openOrder({ fromConfig: b.hasAttribute("data-from-config") })));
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
  nextBtn.innerHTML = state.step === 4 ? "Envoyer ma demande ✓" : "Continuer →";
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
  body.innerHTML = `
    <h3 class="step-title">Récapitulatif de votre demande</h3>
    <p class="step-sub">Vérifiez tout, puis envoyez : on vous recontacte rapidement pour valider ensemble.</p>
    <div class="recap">
      <div class="rc">
        <h4>${bizIco(b)} Site pour : ${esc(b.name)}</h4>
        <div class="rline"><span>Site professionnel (base)</span><b>${BASE_PRICE}€</b></div>
        ${opts.map((o) => `<div class="rline"><span>${esc(o.name)}</span><b>+${euro(o.price)}€</b></div>`).join("")}
        <div class="rline tot"><span>Total mensuel</span><b>${euro(total())}€/mois</b></div>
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
    `TOTAL : ${euro(total())}€/mois`,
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
    total: `${euro(total())} €/mois`,
    message: d.message.trim().slice(0, 3000) || "(aucun détail supplémentaire)",
    admin_url: typeof ADMIN_URL !== "undefined" ? ADMIN_URL : "",
    contact_email: CONTACT_EMAIL,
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
