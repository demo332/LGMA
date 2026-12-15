/* =========================================================
   LGMA — Messages vocaux (enregistrement + lecture)
   Utilisé par : suivi.html (clients site), stats-nfc.html (support NFC), admin.html (panel).
   Le son est enregistré dans le navigateur, compressé, puis rangé dans Firestore (collection « vocaux »).
   Aucun serveur ni stockage de fichiers nécessaire : ça marche avec Firebase gratuit.
   ========================================================= */
window.LGMAVocal = (function () {
  const MAX = 60; // secondes max par vocal
  const css = `
  .lv-host .lv-mic,.lv-mic{flex:none;width:44px;height:44px;border-radius:12px;display:grid;place-items:center;cursor:pointer;border:1px solid rgba(255,255,255,.15);background:rgba(255,255,255,.05);color:#e6e6f0;padding:0}
  .lv-host .lv-mic:hover{border-color:rgba(198,255,61,.6);color:#c6ff3d}.lv-mic svg{width:19px;height:19px}
  .lv-host{position:relative}
  .lv-recbar{position:absolute;inset:0;z-index:3;display:flex;align-items:center;gap:10px;padding:0 8px 0 14px;border-radius:12px;background:#1a0f14;border:1px solid rgba(248,113,113,.55);color:#fecaca;font:700 14px/1 inherit}
  .lv-dot{width:10px;height:10px;border-radius:50%;background:#f87171;animation:lvp 1s infinite}@keyframes lvp{50%{opacity:.25}}
  .lv-time{font-variant-numeric:tabular-nums;color:#fff;min-width:38px}.lv-lab{flex:1;color:#fca5a5;font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lv-host .lv-recbar button{width:auto;height:36px;padding:0 12px;border-radius:10px;border:0;font:800 13px inherit;cursor:pointer;flex:none}
  .lv-host .lv-cancel{background:rgba(255,255,255,.08);color:#e6e6f0}.lv-host .lv-ok{background:#c6ff3d;color:#0a0a0f}.lv-recbar button[disabled]{opacity:.6}
  .lv-p{display:flex;align-items:center;gap:10px;min-width:190px;max-width:260px}
  .lv-play{flex:none;width:36px;height:36px;border-radius:50%;border:0;display:grid;place-items:center;cursor:pointer;background:rgba(255,255,255,.18);color:inherit;padding:0}
  .lv-play svg{width:16px;height:16px}
  .lv-bar{flex:1;height:5px;border-radius:9px;background:rgba(255,255,255,.22);overflow:hidden}.lv-bar i{display:block;height:100%;width:0;background:currentColor;border-radius:9px}
  .lv-t{font-size:12px;font-variant-numeric:tabular-nums;opacity:.85;min-width:32px;text-align:right}
  .lv-err{font-size:12px;opacity:.8;margin-top:4px}`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  const SVG = {
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/></svg>',
    load: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur=".8s" repeatCount="indefinite"/></path></svg>',
  };
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const supported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  function pickMime() {
    const list = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus", "audio/aac"];
    for (const m of list) { try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (e) {} }
    return "";
  }
  const baseMime = (m) => { const b = String(m || "").split(";")[0].trim(); return ["audio/webm", "audio/mp4", "audio/ogg", "audio/aac", "audio/mpeg"].includes(b) ? b : "audio/mp4"; };
  const toB64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = rej; r.readAsDataURL(blob); });
  const rid = () => { const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789", b = crypto.getRandomValues(new Uint8Array(20)); return Array.from(b, (x) => a[x % a.length]).join(""); };

  // Pendant un enregistrement, la page ne doit pas se redessiner (sinon la barre disparaît) :
  // isRecording() le dit, et l'évènement « lgma-vocal-fin » prévient quand c'est terminé.
  let recOn = false;
  const endRec = () => { recOn = false; document.dispatchEvent(new Event("lgma-vocal-fin")); };
  // ---------- Enregistrement : ajoute un bouton micro dans une zone de saisie ----------
  // host : l'élément qui contient la zone de texte et le bouton envoyer
  // onSend({ id, data, mime, duree }) : à toi d'enregistrer le vocal puis le message (doit renvoyer une promesse)
  function mount(host, { onSend, before, onError }) {
    if (!host || host.querySelector(".lv-mic")) return;
    const mic = document.createElement("button");
    mic.type = "button"; mic.className = "lv-mic"; mic.innerHTML = SVG.mic;
    mic.setAttribute("aria-label", "Enregistrer un message vocal"); mic.title = "Message vocal";
    host.classList.add("lv-host");
    if (before && host.contains(before)) host.insertBefore(mic, before); else host.appendChild(mic);
    const err = (m) => (onError ? onError(m) : alert(m));
    mic.addEventListener("click", async () => {
      if (!supported()) return err("Votre navigateur ne permet pas d'enregistrer un vocal. Écrivez votre message à la place.");
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
      catch (e) { return err("Micro refusé : autorisez le micro pour ce site dans les réglages du navigateur, puis réessayez."); }
      const mime = pickMime();
      let rec;
      try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 }); }
      catch (e) { try { rec = new MediaRecorder(stream); } catch (e2) { stream.getTracks().forEach((t) => t.stop()); return err("Enregistrement impossible sur cet appareil."); } }
      const chunks = []; rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      const t0 = Date.now(); let done = false; recOn = true;
      const bar = document.createElement("div"); bar.className = "lv-recbar";
      bar.innerHTML = `<span class="lv-dot"></span><span class="lv-time">0:00</span><span class="lv-lab">Enregistrement… (${MAX} s max)</span><button type="button" class="lv-cancel">Annuler</button><button type="button" class="lv-ok">Envoyer</button>`;
      host.appendChild(bar);
      const stopAll = () => { clearInterval(tick); stream.getTracks().forEach((t) => t.stop()); };
      const tick = setInterval(() => { const s = (Date.now() - t0) / 1000; bar.querySelector(".lv-time").textContent = fmt(s); if (s >= MAX) finish(); }, 250);
      function cancel() { if (done) return; done = true; rec.onstop = null; try { rec.stop(); } catch (e) {} stopAll(); bar.remove(); endRec(); }
      function finish() {
        if (done) return; done = true; clearInterval(tick);
        bar.querySelector(".lv-ok").disabled = true; bar.querySelector(".lv-cancel").disabled = true;
        bar.querySelector(".lv-lab").textContent = "Envoi…";
        rec.onstop = async () => {
          stopAll();
          try {
            const blob = new Blob(chunks, { type: rec.mimeType || mime || "audio/mp4" });
            const duree = Math.max(1, Math.min(MAX, Math.round((Date.now() - t0) / 1000)));
            if (blob.size < 500) throw new Error("vide");
            const data = await toB64(blob);
            if (data.length > 690000) throw new Error("trop long");
            await onSend({ id: rid(), data, mime: baseMime(blob.type), duree });
            bar.remove(); endRec();
          } catch (e) { console.error(e); bar.remove(); endRec(); err(e && e.message === "vide" ? "Vocal vide : réessayez en parlant près du micro." : "Le vocal n'a pas pu être envoyé. Vérifiez votre connexion et réessayez."); }
        };
        try { rec.requestData && rec.requestData(); } catch (e) {}
        rec.stop();
      }
      bar.querySelector(".lv-cancel").addEventListener("click", cancel);
      bar.querySelector(".lv-ok").addEventListener("click", finish);
      try { rec.start(250); } catch (e) { cancel(); err("Enregistrement impossible sur cet appareil."); }
    });
  }

  // ---------- Lecture ----------
  let loader = null; // async (id) => ({ data, mime })
  const cache = new Map();
  let cur = null; // { id, audio, el }
  function html(id, duree) {
    if (!/^[A-Za-z0-9]{20}$/.test(String(id || ""))) return "";
    return `<span class="lv-p" data-lv="${id}"><button type="button" class="lv-play" aria-label="Écouter le message vocal">${SVG.play}</button><span class="lv-bar"><i></i></span><span class="lv-t">${fmt(+duree || 0)}</span></span>`;
  }
  function setBtn(el, k) { const b = el && el.querySelector(".lv-play"); if (b) b.innerHTML = SVG[k]; }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest(".lv-play"); if (!b) return;
    const el = b.closest("[data-lv]"); const id = el.dataset.lv;
    if (cur && cur.id === id) { if (cur.audio.paused) { cur.audio.play(); setBtn(el, "pause"); } else { cur.audio.pause(); setBtn(el, "play"); } return; }
    if (cur) { cur.audio.pause(); document.querySelectorAll(`[data-lv="${cur.id}"]`).forEach((x) => setBtn(x, "play")); cur = null; }
    if (!loader) return;
    setBtn(el, "load");
    try {
      let src = cache.get(id);
      if (!src) { const v = await loader(id); if (!v || !v.data) throw new Error("introuvable"); src = `data:${baseMime(v.mime)};base64,${v.data}`; cache.set(id, src); }
      const audio = new Audio(src);
      cur = { id, audio };
      const all = () => document.querySelectorAll(`[data-lv="${id}"]`);
      audio.addEventListener("timeupdate", () => { const p = audio.duration && isFinite(audio.duration) ? (audio.currentTime / audio.duration) * 100 : 0; all().forEach((x) => { x.querySelector(".lv-bar i").style.width = p + "%"; x.querySelector(".lv-t").textContent = fmt(audio.currentTime); }); });
      audio.addEventListener("ended", () => { all().forEach((x) => { setBtn(x, "play"); x.querySelector(".lv-bar i").style.width = "0%"; }); if (cur && cur.id === id) cur = null; });
      audio.addEventListener("error", () => { all().forEach((x) => { setBtn(x, "play"); if (!x.querySelector(".lv-err")) x.insertAdjacentHTML("afterend", `<div class="lv-err">Ce vocal ne peut pas être lu sur cet appareil.</div>`); }); cur = null; });
      await audio.play(); all().forEach((x) => setBtn(x, "pause"));
    } catch (er) { console.warn("vocal :", er); setBtn(el, "play"); if (!el.parentNode.querySelector(".lv-err")) el.insertAdjacentHTML("afterend", `<div class="lv-err">Vocal indisponible pour le moment.</div>`); cur = null; }
  });

  return { MAX, supported, isRecording: () => recOn, mount, html, fmt, setLoader: (fn) => { loader = fn; }, label: (d) => `🎤 Message vocal (${fmt(+d || 0)})` };
})();

/* =========================================================
   Photos dans le chat + « Vu » + « en train d'écrire »
   ========================================================= */
window.LGMAPhoto = (function () {
  const css = `
  .lp-btn{flex:none;width:44px;height:44px;border-radius:12px;display:grid;place-items:center;cursor:pointer;border:1px solid rgba(255,255,255,.15);background:rgba(255,255,255,.05);color:#e6e6f0;padding:0}
  .lv-host .lp-btn{width:44px;height:44px;background:rgba(255,255,255,.05);color:#e6e6f0;border:1px solid rgba(255,255,255,.15)}
  .lv-host .lp-btn:hover{border-color:rgba(198,255,61,.6);color:#c6ff3d}.lp-btn svg{width:19px;height:19px}.lp-btn[disabled]{opacity:.5}
  .lp-img{display:block;width:220px;max-width:100%;aspect-ratio:4/3;border-radius:12px;background:rgba(255,255,255,.08);overflow:hidden;cursor:zoom-in;border:0;padding:0}
  .lp-img img{width:100%;height:100%;object-fit:cover;display:block}
  .lp-img.wait{display:grid;place-items:center;font-size:12px;opacity:.75;cursor:default}
  .lp-zoom{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.9);display:grid;place-items:center;padding:20px;cursor:zoom-out}
  .lp-zoom img{max-width:100%;max-height:100%;border-radius:10px}
  .lc-tick{margin-left:4px;letter-spacing:-2px;opacity:.75}.lc-tick.seen{color:#38bdf8;opacity:1}.bub.me .lc-tick.seen{color:#075985}
  .lc-typing{align-self:flex-start;display:inline-flex;align-items:center;gap:8px;padding:9px 14px;border-radius:16px;background:rgba(255,255,255,.07);font-size:13px;color:#c9c9da;margin-top:2px}
  .lc-dots{display:inline-flex;gap:3px}.lc-dots i{width:6px;height:6px;border-radius:50%;background:currentColor;animation:lcd 1.2s infinite}.lc-dots i:nth-child(2){animation-delay:.2s}.lc-dots i:nth-child(3){animation-delay:.4s}
  @keyframes lcd{0%,60%,100%{opacity:.25;transform:none}30%{opacity:1;transform:translateY(-3px)}}`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  const IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>';
  const rid = () => { const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789", b = crypto.getRandomValues(new Uint8Array(20)); return Array.from(b, (x) => a[x % a.length]).join(""); };
  // Réduit la photo dans le navigateur (1280 px max, JPEG) pour qu'elle tienne dans Firestore
  function reduce(file) {
    return new Promise((res, rej) => {
      if (!file || !/^image\//.test(file.type)) return rej(new Error("type"));
      const img = new Image(), u = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(u);
        let m = 1280, q = 0.82, out = "";
        for (let i = 0; i < 6; i++) {
          const k = Math.min(1, m / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
          const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
          const c = cv.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, w, h); c.drawImage(img, 0, 0, w, h);
          out = cv.toDataURL("image/jpeg", q).split(",")[1] || "";
          if (out.length <= 600000) return res({ data: out, mime: "image/jpeg" });
          m = Math.round(m * 0.8); q = Math.max(0.6, q - 0.06);
        }
        rej(new Error("taille"));
      };
      img.onerror = () => { URL.revokeObjectURL(u); rej(new Error("lecture")); };
      img.src = u;
    });
  }
  // Bouton « photo » dans la zone de saisie. onSend({ id, data, mime }) enregistre la photo puis le message.
  function mount(host, { onSend, before, onError }) {
    if (!host || host.querySelector(".lp-btn")) return;
    const b = document.createElement("button");
    b.type = "button"; b.className = "lp-btn"; b.innerHTML = IC; b.title = "Envoyer une photo"; b.setAttribute("aria-label", "Envoyer une photo");
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.hidden = true;
    host.classList.add("lv-host");
    if (before && host.contains(before)) host.insertBefore(b, before); else host.appendChild(b);
    host.appendChild(inp);
    const err = (m) => (onError ? onError(m) : alert(m));
    b.addEventListener("click", () => inp.click());
    inp.addEventListener("change", async () => {
      const f = inp.files && inp.files[0]; inp.value = ""; if (!f) return;
      b.disabled = true;
      try { const r = await reduce(f); const id = rid(); mem[id] = r; await onSend({ id, data: r.data, mime: r.mime }); }
      catch (e) { console.error(e); err(e && e.message === "type" ? "Ce fichier n'est pas une image." : "La photo n'a pas pu être envoyée. Vérifiez votre connexion et réessayez."); }
      b.disabled = false;
    });
  }
  let loader = null; const mem = {}, cache = new Map(), loading = new Map();
  function html(id) {
    if (!/^[A-Za-z0-9]{20}$/.test(String(id || ""))) return "";
    const src = cache.get(id);
    return src ? `<button type="button" class="lp-img" data-lp="${id}"><img src="${src}" alt="Photo envoyée" /></button>` : `<span class="lp-img wait" data-lp="${id}">Chargement…</span>`;
  }
  async function get(id) {
    if (cache.has(id)) return cache.get(id);
    if (loading.has(id)) return loading.get(id);
    const pr = (async () => {
      const v = mem[id] || (loader ? await loader(id) : null);
      if (!v || !v.data) throw new Error("introuvable");
      const src = `data:image/jpeg;base64,${v.data}`; cache.set(id, src); return src;
    })();
    loading.set(id, pr); pr.catch(() => loading.delete(id));
    return pr;
  }
  // Remplit les vignettes qui attendent (à appeler après chaque affichage du chat)
  function hydrate(root) {
    (root || document).querySelectorAll(".lp-img.wait[data-lp]").forEach((el) => {
      if (el.dataset.busy) return; el.dataset.busy = "1";
      get(el.dataset.lp).then((src) => { if (el.isConnected) el.outerHTML = `<button type="button" class="lp-img" data-lp="${el.dataset.lp}"><img src="${src}" alt="Photo envoyée" /></button>`; })
        .catch(() => { el.textContent = "Photo indisponible"; });
    });
  }
  document.addEventListener("click", (e) => {
    const t = e.target.closest("button.lp-img[data-lp]"); if (!t) { const z = e.target.closest(".lp-zoom"); if (z) z.remove(); return; }
    const src = cache.get(t.dataset.lp); if (!src) return;
    const z = document.createElement("div"); z.className = "lp-zoom"; z.innerHTML = `<img src="${src}" alt="Photo" />`; document.body.appendChild(z);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") document.querySelectorAll(".lp-zoom").forEach((z) => z.remove()); });
  return { mount, html, hydrate, setLoader: (fn) => { loader = fn; }, label: "📷 Photo" };
})();

// « Vu » et « en train d'écrire » : affichage commun aux 3 chats
window.LGMAChat = (function () {
  // container : la liste des messages ; mine : sélecteur des bulles envoyées par moi (avec data-at)
  // vu : date (ms) à laquelle l'autre a lu la conversation ; typing : texte à afficher ou "" ; scroll : faire défiler en bas
  function paint(container, { mine, vu, typing }) {
    if (!container) return;
    container.querySelectorAll(mine).forEach((b) => {
      const sm = b.querySelector("small"); if (!sm) return;
      let t = sm.querySelector(".lc-tick");
      const seen = vu && +b.dataset.at && +b.dataset.at <= vu;
      const txt = seen ? "✓✓" : "✓";
      if (!t) { t = document.createElement("span"); t.className = "lc-tick"; sm.appendChild(t); }
      if (t.textContent !== txt) t.textContent = txt;
      if (t.classList.contains("seen") !== !!seen) t.classList.toggle("seen", !!seen);
      if (t.title !== (seen ? "Vu" : "Envoyé")) t.title = seen ? "Vu" : "Envoyé";
    });
    let ty = container.querySelector(".lc-typing");
    if (typing && !ty) { ty = document.createElement("div"); ty.className = "lc-typing"; ty.innerHTML = `<span class="lc-dots"><i></i><i></i><i></i></span><span></span>`; container.appendChild(ty); container.scrollTop = container.scrollHeight; }
    if (typing && ty) { if (ty.lastChild.textContent !== typing) ty.lastChild.textContent = typing; if (ty !== container.lastElementChild) container.appendChild(ty); }
    if (!typing && ty) ty.remove();
  }
  // Suit un document « chatetat » : renvoie l'état utile (vu de l'autre + s'il écrit, pendant 6 s après chaque frappe)
  function tracker(otherVu, otherTape, onChange) {
    let lastTape = null, until = 0, timer = null, etat = { vu: 0, typing: false };
    function upd(doc) {
      const vu = doc && doc[otherVu] ? (doc[otherVu].toMillis ? doc[otherVu].toMillis() : +doc[otherVu]) : 0;
      const tp = doc && doc[otherTape] ? (doc[otherTape].toMillis ? doc[otherTape].toMillis() : +doc[otherTape]) : 0;
      if (lastTape !== null && tp && tp !== lastTape) until = Date.now() + 6000;
      lastTape = tp;
      etat = { vu, typing: Date.now() < until };
      onChange(etat);
      clearTimeout(timer); if (etat.typing) timer = setTimeout(() => { etat = { ...etat, typing: Date.now() < until }; onChange(etat); }, until - Date.now() + 50);
    }
    return { update: upd, get: () => etat, reset: () => { lastTape = null; until = 0; etat = { vu: 0, typing: false }; }, stopTyping: () => { until = 0; etat = { ...etat, typing: false }; onChange(etat); } };
  }
  // Limite d'écriture : « en train d'écrire » au plus toutes les 3 s
  function throttle(fn, ms) { let t = 0; return () => { const n = Date.now(); if (n - t > ms) { t = n; fn(); } }; }
  return { paint, tracker, throttle };
})();
