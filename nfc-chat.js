/* =========================================================
   SUPPORT NFC — chat entre le commerçant (page stats-nfc.html) et LGMA
   La conversation est liée à l'adresse de suivi de la carte : pas besoin de nom ni d'e-mail.
   Côté LGMA, les messages arrivent dans le panel, onglet « Support NFC ».
   ========================================================= */
(function () {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ic = (n) => (typeof ico === "function" ? ico(n) : "");
  const hhmm = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const DEMO = /[?&]demo/.test(location.search) || !window.FIREBASE_READY;
  let token = null, carteId = null, carte = null, fb = null, msgs = [], unsub = null, opened = false, busy = false, exists = false, presOn = false, presVu = 0;

  const css = `
  .ncs-btn{position:fixed;right:22px;bottom:calc(22px + env(safe-area-inset-bottom));z-index:60;display:flex;align-items:center;gap:10px;padding:7px 18px 7px 7px;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:rgba(18,18,31,.92);backdrop-filter:blur(14px);color:#f2f2f7;font:inherit;font-weight:800;font-size:14.5px;cursor:pointer;box-shadow:0 14px 40px -10px rgba(99,102,241,.7);transition:.25s}
  .ncs-btn:hover{transform:translateY(-3px)}.ncs-btn.hide{opacity:0;pointer-events:none;transform:translateY(20px)}
  .ncs-ic{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(135deg,#8b5cf6,#22d3ee);color:#fff}.ncs-ic .ico{width:19px;height:19px}
  .ncs-dot{position:absolute;top:6px;left:36px;width:11px;height:11px;border-radius:50%;background:#fb923c;border:2px solid #12121f}
  .ncs-on .ncs-dot{background:#c6ff3d}
  .ncs-badge{position:absolute;top:-6px;right:-6px;min-width:20px;height:20px;padding:0 6px;border-radius:999px;display:grid;place-items:center;font-size:11.5px;font-weight:800;background:#f87171;color:#fff}
  .ncs-badge[hidden]{display:none}
  .ncs{position:fixed;right:22px;bottom:22px;z-index:70;width:380px;height:min(600px,calc(100vh - 44px));display:flex;flex-direction:column;overflow:hidden;border-radius:24px;border:1px solid rgba(255,255,255,.15);background:#0d0d16;box-shadow:0 30px 90px -20px rgba(0,0,0,.85);opacity:0;transform:translateY(18px) scale(.97);transform-origin:bottom right;transition:opacity .22s,transform .25s cubic-bezier(.2,.8,.2,1)}
  .ncs.open{opacity:1;transform:none}.ncs[hidden]{display:none}
  .ncs-head{display:flex;align-items:center;gap:10px;padding:13px 14px;border-bottom:1px solid rgba(255,255,255,.08);background:radial-gradient(circle at 0% 0%,rgba(139,92,246,.35),transparent 60%)}
  .ncs-head .ncs-ic{width:42px;height:42px;flex:none}
  .ncs-ht{flex:1;min-width:0}.ncs-ht b{display:block;font-size:16.5px}.ncs-ht small{display:flex;align-items:center;gap:6px;font-size:12.5px;color:#9a9ab0}
  .ncs-ht small i{width:7px;height:7px;border-radius:50%;background:#fb923c}.ncs-on .ncs-ht small i{background:#34d399}
  .ncs-x{width:36px;height:36px;border-radius:11px;display:grid;place-items:center;color:#9a9ab0;border:1px solid rgba(255,255,255,.1);background:none;cursor:pointer}.ncs-x .ico{width:18px;height:18px}
  .ncs-msgs{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:7px;padding:14px;overscroll-behavior:contain}
  .ncs-b{max-width:86%;padding:10px 14px;border-radius:18px;font-size:14.5px;line-height:1.45}
  .ncs-b p{white-space:pre-wrap;word-break:break-word}.ncs-b small{display:block;font-size:11px;margin-top:3px;opacity:.65}
  .ncs-b.them{align-self:flex-start;background:rgba(255,255,255,.07);border-bottom-left-radius:6px}
  .ncs-b.me{align-self:flex-end;background:linear-gradient(135deg,#8b5cf6,#6366f1);color:#fff;border-bottom-right-radius:6px}.ncs-b.me small{text-align:right}
  .ncs-b.auto{background:rgba(139,92,246,.12);border:1px solid rgba(167,139,250,.25)}.ncs-b.auto small{font-style:italic}
  .ncs-day{align-self:center;font-size:11.5px;font-weight:700;color:#9a9ab0;padding:3px 10px;border-radius:999px;background:rgba(255,255,255,.05);margin:6px 0 2px}
  .ncs-quick{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}
  .ncs-quick button{font:inherit;font-size:13px;font-weight:700;padding:8px 12px;border-radius:999px;border:1px solid rgba(167,139,250,.4);background:rgba(139,92,246,.1);color:#ddd6fe;cursor:pointer}
  .ncs-quick button:hover{background:rgba(139,92,246,.22)}
  .ncs-send{display:flex;gap:8px;align-items:flex-end;padding:10px 14px calc(12px + env(safe-area-inset-bottom));border-top:1px solid rgba(255,255,255,.08)}
  .ncs-send textarea{flex:1;font:inherit;font-size:15px;color:#f2f2f7;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.15);border-radius:12px;padding:10px 12px;outline:none;resize:none;min-height:44px;max-height:120px}
  .ncs-send textarea:focus{border-color:rgba(198,255,61,.6)}
  .ncs-send button{width:46px;height:44px;border-radius:12px;border:0;display:grid;place-items:center;color:#0a0a0f;background:linear-gradient(180deg,#d9ff6b,#b8f22c);cursor:pointer;flex:none}.ncs-send button .ico{width:18px;height:18px}.ncs-send button[disabled]{opacity:.5}
  .ncs-err{color:#fca5a5;font-size:13px;font-weight:600;padding:0 14px 8px}.ncs-err:empty{display:none}
  @media(max-width:560px){.ncs{right:0;left:0;bottom:0;top:0;width:auto;height:auto;border-radius:0;border:0;padding-top:env(safe-area-inset-top)}.ncs-btn{right:14px;bottom:calc(14px + env(safe-area-inset-bottom))}body.ncs-lock{overflow:hidden}}`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  const btn = document.createElement("button");
  btn.className = "ncs-btn"; btn.hidden = true; btn.setAttribute("aria-label", "Ouvrir le support NFC");
  btn.innerHTML = `<span class="ncs-ic">${ic("message-circle")}</span><span>Support NFC</span><span class="ncs-dot"></span><span class="ncs-badge" hidden></span>`;
  const box = document.createElement("div");
  box.className = "ncs"; box.hidden = true; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Support NFC LGMA");
  box.innerHTML = `<div class="ncs-head"><span class="ncs-ic">${ic("nfc") || ic("message-circle")}</span><div class="ncs-ht"><b>Support NFC</b><small><i></i><span id="ncsSt">Hors ligne · réponse dans la journée</span></small></div><button class="ncs-x" data-ncs-close aria-label="Fermer">${ic("x") || "×"}</button></div>
    <div class="ncs-msgs" id="ncsMsgs"></div><p class="ncs-err" id="ncsErr"></p>
    <form class="ncs-send" id="ncsSend"><textarea rows="1" maxlength="1900" placeholder="Votre message…"></textarea><button aria-label="Envoyer">${ic("send") || "➤"}</button></form>`;
  document.body.append(btn, box);

  const AUTO = "Merci d'avoir contacté le support NFC LGMA 👋 Votre message est bien reçu, on vous répond très rapidement ici, sur cette page.";
  const QUICK = ["Ma carte ne fonctionne plus", "Je veux changer le lien de ma carte", "J'ai besoin d'une nouvelle carte", "J'ai une question sur mes statistiques"];
  function render() {
    const box2 = document.getElementById("ncsMsgs");
    const firstIdx = msgs.findIndex((m) => m.from === "client");
    let lastDay = "";
    box2.innerHTML = `<div class="ncs-b them"><p>Bonjour 👋 Un souci avec votre carte « ${esc(carte?.nom || "NFC")} » ou une modification à demander ? Écrivez-nous ici.</p></div>
      ${msgs.map((m, i) => {
        const d = new Date(m.at || Date.now()), k = d.toDateString();
        const sep = k !== lastDay ? `<div class="ncs-day">${d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}</div>` : "";
        lastDay = k;
        return `${sep}<div class="ncs-b ${m.from === "lgma" ? "them" : "me"}" data-at="${+m.at || 0}">${m.photo && window.LGMAPhoto ? LGMAPhoto.html(m.photo) : m.vocal && window.LGMAVocal ? LGMAVocal.html(m.vocal, m.duree) : `<p>${esc(m.texte)}</p>`}<small>${hhmm(d)}${m.from === "lgma" ? " · LGMA" : ""}</small></div>${i === firstIdx ? `<div class="ncs-b them auto"><p>${AUTO}</p><small>${hhmm(d)} · Message automatique</small></div>` : ""}`;
      }).join("")}
      ${msgs.length ? "" : `<div class="ncs-quick">${QUICK.map((q) => `<button type="button" data-ncs-q="${esc(q)}">${esc(q)}</button>`).join("")}</div>`}`;
    box2.scrollTop = box2.scrollHeight;
    if (window.LGMAPhoto) LGMAPhoto.hydrate(box2);
    paintEtat(); markVu();
  }
  const SEEN = () => "lgma_ncs_seen_" + token;
  function badge() {
    const seen = +(localStorage.getItem(SEEN()) || 0);
    const n = opened ? 0 : msgs.filter((m) => m.from === "lgma" && m.at > seen).length;
    const b = btn.querySelector(".ncs-badge"); b.hidden = !n; b.textContent = n;
  }
  function seenNow() { try { localStorage.setItem(SEEN(), String(Date.now())); } catch {} badge(); }
  function presence() {
    const on = presOn && Date.now() - presVu < 180000;
    btn.classList.toggle("ncs-on", on); box.classList.toggle("ncs-on", on);
    document.getElementById("ncsSt").textContent = on ? "En ligne · réponse rapide" : "Hors ligne · réponse dans la journée";
  }
  setInterval(presence, 30000);

  async function initFb() {
    if (fb || DEMO) return fb;
    const appMod = await import(FIREBASE_SDK + "firebase-app.js");
    const fs = await import(FIREBASE_SDK + "firebase-firestore.js");
    const app = appMod.getApps().length ? appMod.getApps()[0] : appMod.initializeApp(FIREBASE_CONFIG);
    fb = { fs, db: fs.getFirestore(app) };
    return fb;
  }
  async function start() {
    if (DEMO) {
      msgs = [{ from: "client", texte: "Bonjour, la carte du comptoir ne réagit plus quand on la scanne", at: Date.now() - 864e5 }, { from: "lgma", texte: "Bonjour ! On regarde ça tout de suite. Essayez de la scanner avec le haut du téléphone, sans la coque si elle est épaisse 🙂", at: Date.now() - 864e5 + 1800e3 }];
      presOn = true; presVu = Date.now() + 1e12; presence(); render(); badge(); return;
    }
    const { fs, db } = await initFb();
    fs.onSnapshot(fs.doc(db, "presence", "admin"), (snap) => { const x = snap.exists() ? snap.data({ serverTimestamps: "estimate" }) : {}; presOn = !!x.enLigne; presVu = x.vu?.toMillis ? x.vu.toMillis() : 0; presence(); }, () => {});
    unsub = fs.onSnapshot(fs.query(fs.collection(db, "chatsnfc", token, "messages"), fs.orderBy("at")), (snap) => {
      msgs = snap.docs.map((d) => { const x = d.data({ serverTimestamps: "estimate" }); return { from: x.from, texte: x.texte, vocal: x.vocal || "", duree: x.duree || 0, photo: x.photo || "", at: x.at?.toMillis ? x.at.toMillis() : Date.now() }; });
      exists = exists || msgs.length > 0;
      startEtat();
      render(); if (opened) seenNow(); else badge();
    }, () => {});
  }
  // Crée la conversation si c'est le premier message
  async function ensureChat(fs, db, ref, apercu) {
    if (exists) return;
    const snap = await fs.getDoc(ref).catch(() => null);
    if (!snap || !snap.exists()) await fs.setDoc(ref, { carteId, nom: String(carte?.nom || "Carte NFC").slice(0, 80), createdAt: fs.serverTimestamp(), majLe: fs.serverTimestamp(), preview: apercu.slice(0, 180), lastFrom: "client", nonLuAdmin: true });
    exists = true;
  }
  // ---------- Messages vocaux ----------
  const vocMem = {};
  if (window.LGMAVocal) {
    LGMAVocal.setLoader(async (id) => {
      if (vocMem[id]) return vocMem[id];
      if (DEMO) return null;
      const { fs, db } = await initFb();
      const x = await fs.getDoc(fs.doc(db, "vocaux", id));
      return x.exists() ? x.data() : null;
    });
    LGMAVocal.mount(box.querySelector(".ncs-send"), {
      before: box.querySelector(".ncs-send button"),
      onError: (m) => { document.getElementById("ncsErr").textContent = m; },
      onSend: async (v) => {
        document.getElementById("ncsErr").textContent = "";
        let log = []; try { log = JSON.parse(localStorage.getItem("lgma_ncs_rate") || "[]"); } catch {}
        log = log.filter((t) => Date.now() - t < 3600000);
        if (log.length >= 15) throw new Error("trop");
        const texte = LGMAVocal.label(v.duree);
        vocMem[v.id] = { data: v.data, mime: v.mime };
        if (DEMO) { msgs.push({ from: "client", texte, vocal: v.id, duree: v.duree, at: Date.now() }); render(); demoReply(); return; }
        const { fs, db } = await initFb();
        const ref = fs.doc(db, "chatsnfc", token);
        await ensureChat(fs, db, ref, texte);
        await fs.setDoc(fs.doc(db, "vocaux", v.id), { k: "nfc", t: token, from: "client", mime: v.mime, data: v.data, duree: v.duree, at: fs.serverTimestamp() });
        await fs.addDoc(fs.collection(db, "chatsnfc", token, "messages"), { from: "client", texte, vocal: v.id, duree: v.duree, at: fs.serverTimestamp() });
        await fs.updateDoc(ref, { preview: texte, majLe: fs.serverTimestamp(), lastFrom: "client", nonLuAdmin: true });
        log.push(Date.now()); try { localStorage.setItem("lgma_ncs_rate", JSON.stringify(log)); } catch {}
      },
    });
  }
  // ---------- Photos ----------
  const photoMem = {};
  if (window.LGMAPhoto) {
    LGMAPhoto.setLoader(async (id) => {
      if (photoMem[id]) return photoMem[id];
      if (DEMO) return null;
      const { fs, db } = await initFb();
      const x = await fs.getDoc(fs.doc(db, "photoschat", id));
      return x.exists() ? x.data() : null;
    });
    LGMAPhoto.mount(box.querySelector(".ncs-send"), {
      before: box.querySelector(".ncs-send .lv-mic") || box.querySelector(".ncs-send button:not(.lv-mic)"),
      onError: (m) => { document.getElementById("ncsErr").textContent = m; },
      onSend: async (v) => {
        document.getElementById("ncsErr").textContent = "";
        const texte = LGMAPhoto.label;
        photoMem[v.id] = { data: v.data, mime: v.mime };
        if (DEMO) { msgs.push({ from: "client", texte, photo: v.id, at: Date.now() }); render(); demoReply(); return; }
        const { fs, db } = await initFb();
        const ref = fs.doc(db, "chatsnfc", token);
        await ensureChat(fs, db, ref, texte);
        await fs.setDoc(fs.doc(db, "photoschat", v.id), { k: "nfc", t: token, from: "client", mime: v.mime, data: v.data, at: fs.serverTimestamp() });
        await fs.addDoc(fs.collection(db, "chatsnfc", token, "messages"), { from: "client", texte, photo: v.id, at: fs.serverTimestamp() });
        await fs.updateDoc(ref, { preview: texte, majLe: fs.serverTimestamp(), lastFrom: "client", nonLuAdmin: true });
      },
    });
  }
  // ---------- « Vu » et « LGMA écrit… » ----------
  const etat = window.LGMAChat ? LGMAChat.tracker("lgmaVu", "lgmaTape", () => paintEtat()) : null;
  function paintEtat() {
    if (!etat) return;
    const e = etat.get();
    LGMAChat.paint(document.getElementById("ncsMsgs"), { mine: ".ncs-b.me", vu: e.vu, typing: e.typing ? "LGMA est en train d'écrire…" : "" });
  }
  let etatOn = false, lastVuW = 0;
  async function startEtat() {
    if (etatOn || DEMO || !etat || !token) return; etatOn = true;
    const { fs, db } = await initFb();
    fs.onSnapshot(fs.doc(db, "chatetat", "n-" + token), (x) => etat.update(x.exists() ? x.data() : null), () => {});
  }
  async function writeEtat(field) {
    if (DEMO || !token || !exists) return; // pas de conversation encore : rien à marquer
    try { const { fs, db } = await initFb(); await fs.setDoc(fs.doc(db, "chatetat", "n-" + token), { [field]: fs.serverTimestamp() }, { merge: true }); } catch (e) {}
  }
  function markVu() {
    if (!opened || document.visibilityState !== "visible") return;
    const lastLgma = Math.max(0, ...msgs.filter((m) => m.from === "lgma").map((m) => +m.at || 0));
    if (lastVuW && lastLgma <= lastVuW && Date.now() - lastVuW < 60000) return;
    lastVuW = Date.now(); writeEtat("clientVu");
  }
  document.addEventListener("visibilitychange", () => { lastVuW = 0; markVu(); });
  const tapeEtat = window.LGMAChat ? LGMAChat.throttle(() => writeEtat("clientTape"), 3000) : () => {};
  function demoReply() {
    if (!etat) return;
    setTimeout(() => etat.update({ lgmaVu: Date.now() + 1000, lgmaTape: 0 }), 600);
    setTimeout(() => etat.update({ lgmaVu: Date.now() + 1000, lgmaTape: Date.now() }), 1100);
  }
  async function send(texte) {
    texte = texte.trim(); if (!texte || busy) return;
    const err = document.getElementById("ncsErr"); err.textContent = "";
    let log = []; try { log = JSON.parse(localStorage.getItem("lgma_ncs_rate") || "[]"); } catch {}
    log = log.filter((t) => Date.now() - t < 3600000);
    if (log.length >= 15) { err.textContent = "Vous avez envoyé beaucoup de messages : on vous répond très vite !"; return; }
    busy = true; box.querySelector(".ncs-send button").disabled = true;
    try {
      if (DEMO) {
        msgs.push({ from: "client", texte, at: Date.now() }); render(); demoReply();
        setTimeout(() => { etat && etat.stopTyping(); msgs.push({ from: "lgma", texte: "Bien reçu 👍 (démo : dans la vraie version, c'est toi qui réponds depuis le panel, onglet Support NFC)", at: Date.now() }); render(); badge(); }, 2000);
      } else {
        const { fs, db } = await initFb();
        const ref = fs.doc(db, "chatsnfc", token);
        await ensureChat(fs, db, ref, texte);
        await fs.addDoc(fs.collection(db, "chatsnfc", token, "messages"), { from: "client", texte, at: fs.serverTimestamp() });
        await fs.updateDoc(ref, { preview: texte.slice(0, 180), majLe: fs.serverTimestamp(), lastFrom: "client", nonLuAdmin: true });
      }
      log.push(Date.now()); try { localStorage.setItem("lgma_ncs_rate", JSON.stringify(log)); } catch {}
      box.querySelector("textarea").value = ""; box.querySelector("textarea").style.height = "";
    } catch (e) { console.error(e); err.textContent = "Message non envoyé, vérifiez votre connexion et réessayez."; }
    busy = false; box.querySelector(".ncs-send button").disabled = false;
  }
  function open() {
    if (!token) return;
    opened = true; box.hidden = false; requestAnimationFrame(() => box.classList.add("open"));
    btn.classList.add("hide"); document.body.classList.add("ncs-lock"); seenNow(); lastVuW = 0; render();
    if (innerWidth > 760) setTimeout(() => box.querySelector("textarea").focus(), 150);
  }
  function close() {
    opened = false; box.classList.remove("open"); btn.classList.remove("hide"); document.body.classList.remove("ncs-lock");
    setTimeout(() => { if (!opened) box.hidden = true; }, 250); badge();
  }
  btn.addEventListener("click", open);
  box.addEventListener("click", (e) => {
    if (e.target.closest("[data-ncs-close]")) close();
    const q = e.target.closest("[data-ncs-q]"); if (q) { const t = box.querySelector("textarea"); t.value = q.dataset.ncsQ + " : "; t.focus(); }
  });
  box.addEventListener("submit", (e) => { e.preventDefault(); send(box.querySelector("textarea").value); });
  box.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
    if (e.key === "Enter" && !e.shiftKey && e.target.tagName === "TEXTAREA" && innerWidth > 760) { e.preventDefault(); send(e.target.value); }
  });
  box.addEventListener("input", (e) => { if (e.target.tagName === "TEXTAREA") { tapeEtat(); e.target.style.height = "auto"; e.target.style.height = Math.min(120, e.target.scrollHeight) + "px"; } });

  window.openNfcChat = open;
  window.nfcChatReady = function (t, cid, c) {
    carte = c;
    if (token) return; // déjà démarré (rafraîchissement des stats)
    token = t; carteId = cid; btn.hidden = false;
    start().catch((e) => console.warn("support NFC :", e));
  };
})();
