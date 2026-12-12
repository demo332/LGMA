/* =========================================================
   Statistiques des cartes NFC (utilisé par le panel admin et par stats-nfc.html)
   Les scans sont comptés par jour : jours = { "2026-12-08": 3, ... } (jours en UTC)
   ========================================================= */
(function () {
  const DAY = 86400000;
  const pad = (n) => String(n).padStart(2, "0");
  const keyOf = (d) => d.toISOString().slice(0, 10);
  const utcDay = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const monday = (d) => { const x = utcDay(d); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x; };
  const sumRange = (jours, from, to) => { let s = 0; for (let t = from.getTime(); t < to.getTime(); t += DAY) s += +(jours[keyOf(new Date(t))] || 0); return s; };
  const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  const JOURS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];

  // Découpe les scans en périodes : "jour" (14 derniers jours), "semaine" (12 dernières), "mois" (12 derniers)
  function buckets(jours, period, now = new Date()) {
    jours = jours || {};
    const out = [];
    if (period === "jour") {
      const today = utcDay(now);
      for (let i = 13; i >= 0; i--) {
        const d = new Date(today.getTime() - i * DAY);
        out.push({ label: i === 0 ? "Auj." : `${JOURS[d.getUTCDay()]} ${d.getUTCDate()}`, full: i === 0 ? "aujourd'hui" : i === 1 ? "hier" : `le ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`, n: +(jours[keyOf(d)] || 0) });
      }
    } else if (period === "semaine") {
      const m0 = monday(now);
      for (let i = 11; i >= 0; i--) {
        const a = new Date(m0.getTime() - i * 7 * DAY), b = new Date(a.getTime() + 7 * DAY);
        out.push({ label: `${a.getUTCDate()} ${MOIS[a.getUTCMonth()]}`, full: i === 0 ? "cette semaine" : i === 1 ? "la semaine dernière" : `semaine du ${a.getUTCDate()} ${MOIS[a.getUTCMonth()]}`, n: sumRange(jours, a, b) });
      }
    } else {
      const y = now.getUTCFullYear(), m = now.getUTCMonth();
      for (let i = 11; i >= 0; i--) {
        const a = new Date(Date.UTC(y, m - i, 1)), b = new Date(Date.UTC(y, m - i + 1, 1));
        out.push({ label: MOIS[a.getUTCMonth()], full: i === 0 ? "ce mois-ci" : i === 1 ? "le mois dernier" : `${MOIS[a.getUTCMonth()]} ${a.getUTCFullYear()}`, n: sumRange(jours, a, b) });
      }
    }
    return out;
  }
  const PERIOD_TXT = { jour: ["Aujourd'hui", "hier"], semaine: ["Cette semaine", "la semaine dernière"], mois: ["Ce mois-ci", "le mois dernier"] };
  // Compare la période en cours à la précédente
  function compare(b, period) {
    const cur = b[b.length - 1].n, prev = b[b.length - 2].n;
    let pct = null, trend = "same";
    if (prev > 0) { pct = Math.round(((cur - prev) / prev) * 100); trend = pct > 0 ? "up" : pct < 0 ? "down" : "same"; }
    else if (cur > 0) trend = "new";
    const [now, before] = PERIOD_TXT[period];
    const txt = trend === "new" ? `Nouveau : aucun scan ${before}` : pct === null ? `Aucun scan ${before}` : `${pct > 0 ? "+" : ""}${pct} % par rapport à ${before}`;
    return { cur, prev, pct, trend, now, before, txt, badge: trend === "new" ? "Nouveau" : pct === null ? "—" : `${pct > 0 ? "+" : ""}${pct} %` };
  }
  // Courbe SVG (thème sombre)
  function chart(b, opts = {}) {
    const narrow = (opts.w || window.innerWidth) < 640;
    const W = narrow ? 360 : 640, H = opts.h || (narrow ? 230 : 220), L = 30, R = 12, T = 16, B = 30;
    const max = Math.max(4, ...b.map((x) => x.n));
    const step = Math.max(1, Math.ceil(max / 4)), top = step * 4;
    const X = (i) => L + (i * (W - L - R)) / (b.length - 1);
    const Y = (v) => T + (H - T - B) * (1 - v / top);
    const pts = b.map((x, i) => [X(i), Y(x.n)]);
    const line = pts.map((p, i) => {
      if (!i) return `M${p[0]},${p[1]}`;
      const q = pts[i - 1], cx = (q[0] + p[0]) / 2;
      return `C${cx},${q[1]} ${cx},${p[1]} ${p[0]},${p[1]}`;
    }).join(" ");
    const area = `${line} L${X(b.length - 1)},${Y(0)} L${X(0)},${Y(0)} Z`;
    const id = "g" + Math.random().toString(36).slice(2, 8);
    const grid = [0, 1, 2, 3, 4].map((k) => `<line x1="${L}" x2="${W - R}" y1="${Y(k * step)}" y2="${Y(k * step)}" stroke="rgba(255,255,255,.07)"/><text x="${L - 8}" y="${Y(k * step) + 4}" text-anchor="end" font-size="11" fill="#8b8ba3">${k * step}</text>`).join("");
    const every = narrow ? (b.length > 12 ? 4 : 3) : b.length > 12 ? 2 : 1;
    const labels = b.map((x, i) => (i % every === (b.length - 1) % every ? `<text x="${X(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="${i === b.length - 1 ? "#d9f99d" : "#8b8ba3"}" ${i === b.length - 1 ? 'font-weight="700"' : ""}>${x.label}</text>` : "")).join("");
    const dots = pts.map((p, i) => `<g class="pt" data-tip-n="${b[i].n}" data-tip-l="${b[i].full}"><circle cx="${p[0]}" cy="${p[1]}" r="${i === b.length - 1 ? 5.5 : 3.5}" fill="${i === b.length - 1 ? "#c6ff3d" : "#0d0d16"}" stroke="#c6ff3d" stroke-width="2"/><circle cx="${p[0]}" cy="${p[1]}" r="${narrow ? 14 : 18}" fill="transparent" style="cursor:pointer"/></g>`).join("");
    return `<svg viewBox="0 0 ${W} ${H}" class="nfc-chart" role="img" aria-label="Évolution des scans" preserveAspectRatio="none" style="width:100%;height:auto;display:block">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c6ff3d" stop-opacity=".35"/><stop offset="1" stop-color="#c6ff3d" stop-opacity="0"/></linearGradient>
      <linearGradient id="${id}l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a78bfa"/><stop offset=".6" stop-color="#22d3ee"/><stop offset="1" stop-color="#c6ff3d"/></linearGradient></defs>
      ${grid}<path d="${area}" fill="url(#${id})"/><path d="${line}" fill="none" stroke="url(#${id}l)" stroke-width="3" stroke-linecap="round"/>${dots}${labels}</svg>`;
  }
  // Bloc complet : sélecteur Jour/Semaine/Mois + chiffres + courbe
  function block(carte, period, opts = {}) {
    const b = buckets(carte.jours, period);
    const c = compare(b, period);
    const tot = b.reduce((s, x) => s + x.n, 0);
    const best = b.reduce((m, x) => (x.n > m.n ? x : m), b[0]);
    const span = { jour: "14 derniers jours", semaine: "12 dernières semaines", mois: "12 derniers mois" }[period];
    return `<div class="ns" data-ns>
      <div class="ns-tabs" role="tablist">${[["jour", "Jour"], ["semaine", "Semaine"], ["mois", "Mois"]].map(([k, l]) => `<button type="button" class="${k === period ? "on" : ""}" data-nsp="${k}">${l}</button>`).join("")}</div>
      <div class="ns-kpis">
        <div class="ns-k main"><small>${c.now}</small><b>${c.cur}</b><span>scan${c.cur > 1 ? "s" : ""}</span><em class="ns-trend ${c.trend}">${c.trend === "up" ? "▲" : c.trend === "down" ? "▼" : c.trend === "new" ? "✦" : "="} ${c.badge}</em><p>${c.txt}</p></div>
        <div class="ns-k"><small>${c.before.replace(/^./, (x) => x.toUpperCase())}</small><b>${c.prev}</b><span>scan${c.prev > 1 ? "s" : ""}</span></div>
        <div class="ns-k"><small>Sur les ${span}</small><b>${tot}</b><span>scan${tot > 1 ? "s" : ""}</span></div>
        <div class="ns-k"><small>Depuis le début</small><b>${carte.scans || 0}</b><span>${best.n ? `pic récent : ${best.n} (${best.full})` : "scans au total"}</span></div>
      </div>
      <div class="ns-chart">${chart(b, opts)}</div>
    </div>`;
  }
  // Les 10 derniers scans, avec date et heure (heure de Paris)
  function lastScans(carte, n = 10) {
    const d = carte.derniers || {};
    return Object.values(d).map((v) => (typeof v === "number" ? v : Date.parse(v))).filter((v) => v > 0).sort((a, b) => b - a).slice(0, n);
  }
  function history(carte) {
    const list = lastScans(carte);
    const fmt = (ms) => {
      const d = new Date(ms), today = new Date(), y = new Date(Date.now() - DAY);
      const same = (a, b) => a.toLocaleDateString("fr-FR") === b.toLocaleDateString("fr-FR");
      const day = same(d, today) ? "Aujourd'hui" : same(d, y) ? "Hier" : d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }).replace(/^./, (c) => c.toUpperCase());
      return [day, d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })];
    };
    return `<section class="ns-hist">
      <h3>🕒 Historique des scans <small>les ${list.length > 1 ? list.length + " derniers" : "derniers"}</small></h3>
      ${list.length ? `<ol>${list.map((ms, i) => { const [d, h] = fmt(ms); return `<li class="${i === 0 ? "last" : ""}"><i></i><span>${d}</span><b>${h}</b>${i === 0 ? "<em>Dernier</em>" : ""}</li>`; }).join("")}</ol>`
        : `<p>Les prochains scans apparaîtront ici, avec la date et l'heure.</p>`}
    </section>`;
  }
  // Info-bulle sur les points du graphique (souris et doigt)
  let tip = null;
  function showTip(g) {
    if (!tip) { tip = document.createElement("div"); tip.className = "ns-tip"; document.body.appendChild(tip); }
    const n = +g.dataset.tipN;
    tip.innerHTML = `<b>${n} scan${n > 1 ? "s" : ""}</b><span>${g.dataset.tipL}</span>`;
    const r = g.querySelector("circle").getBoundingClientRect();
    tip.style.display = "block";
    const w = tip.offsetWidth, h = tip.offsetHeight;
    const x = Math.min(window.innerWidth - w - 8, Math.max(8, r.left + r.width / 2 - w / 2));
    const yTop = r.top - h - 10;
    tip.style.left = x + window.scrollX + "px";
    tip.style.top = (yTop < 8 ? r.bottom + 10 : yTop) + window.scrollY + "px";
    document.querySelectorAll(".nfc-chart .pt.on").forEach((e) => e.classList.remove("on")); g.classList.add("on");
  }
  function hideTip() { if (tip) tip.style.display = "none"; document.querySelectorAll(".nfc-chart .pt.on").forEach((e) => e.classList.remove("on")); }
  if (!window.__nsTip) {
    window.__nsTip = true;
    document.addEventListener("pointerover", (e) => { const g = e.target.closest && e.target.closest(".nfc-chart .pt"); if (g && e.pointerType === "mouse") showTip(g); });
    document.addEventListener("pointerout", (e) => { const g = e.target.closest && e.target.closest(".nfc-chart .pt"); if (g && e.pointerType === "mouse" && !g.contains(e.relatedTarget)) hideTip(); });
    document.addEventListener("click", (e) => { const g = e.target.closest && e.target.closest(".nfc-chart .pt"); if (g) showTip(g); else hideTip(); });
    window.addEventListener("scroll", hideTip, { passive: true });
  }
  const CSS = `
  .ns-tabs{display:inline-grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:4px;border-radius:12px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);margin-bottom:14px}
  .ns-tabs button{font:inherit;font-size:13.5px;font-weight:700;padding:8px 16px;border-radius:9px;border:0;background:none;color:#9a9ab0;cursor:pointer;transition:.15s}
  .ns-tabs button:hover{color:#f2f2f7}.ns-tabs button.on{background:#c6ff3d;color:#0a0a0f}
  .ns-kpis{display:grid;grid-template-columns:1.4fr 1fr 1fr 1fr;gap:10px;margin-bottom:14px}
  .ns-k{padding:14px;border-radius:14px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08);min-width:0}
  .ns-k small{display:block;font-size:12px;font-weight:700;color:#9a9ab0}
  .ns-k b{font-size:30px;font-weight:800;letter-spacing:-.03em;line-height:1.1;margin-right:5px}.ns-k span{font-size:12.5px;color:#9a9ab0}
  .ns-k.main{border-color:rgba(198,255,61,.35);background:linear-gradient(135deg,rgba(198,255,61,.08),rgba(139,92,246,.06))}
  .ns-k.main b{font-size:40px}
  .ns-k p{font-size:12.5px;color:#cfcfe0;margin-top:4px}
  .ns-trend{display:inline-block;margin-left:6px;font-style:normal;font-size:12.5px;font-weight:800;padding:3px 9px;border-radius:999px;vertical-align:6px}
  .ns-trend.up{color:#052e1c;background:#34d399}.ns-trend.down{color:#fff;background:#f87171}.ns-trend.same{color:#cfcfe0;background:rgba(255,255,255,.1)}.ns-trend.new{color:#0a0a0f;background:#c6ff3d}
  .ns-chart{padding:10px 6px 4px;border-radius:14px;background:rgba(255,255,255,.02);border:1px solid rgba(255,255,255,.06)}
  .nfc-chart .pt:hover circle:first-child,.nfc-chart .pt.on circle:first-child{r:7;fill:#c6ff3d}
  .ns-tip{position:absolute;z-index:9999;display:none;pointer-events:none;padding:9px 13px;border-radius:12px;background:#f2f2f7;color:#0a0a0f;box-shadow:0 12px 30px -8px rgba(0,0,0,.6);text-align:center;white-space:nowrap}
  .ns-tip b{display:block;font-size:15px;font-weight:800}.ns-tip span{font-size:12px;color:#4b4b5e;font-weight:600}
  .ns-hist{margin-top:16px;padding:20px;border-radius:22px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.035)}
  .ns-hist h3{font-size:19px;letter-spacing:-.02em;margin-bottom:12px;display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
  .ns-hist h3 small{font-size:12.5px;color:#9a9ab0;font-weight:700}
  .ns-hist ol{list-style:none;margin:0;padding:0}
  .ns-hist li{display:flex;align-items:center;gap:12px;padding:10px 4px;border-bottom:1px solid rgba(255,255,255,.06);font-size:14.5px}
  .ns-hist li:last-child{border-bottom:0}
  .ns-hist li i{width:9px;height:9px;border-radius:50%;background:rgba(198,255,61,.45);flex:none}
  .ns-hist li span{color:#cfcfe0;font-weight:600}
  .ns-hist li b{margin-left:auto;font-weight:800;font-variant-numeric:tabular-nums}
  .ns-hist li em{font-style:normal;font-size:11.5px;font-weight:800;padding:2px 8px;border-radius:999px;color:#0a0a0f;background:#c6ff3d}
  .ns-hist li.last i{background:#c6ff3d;box-shadow:0 0 0 4px rgba(198,255,61,.18)}
  .ns-hist p{font-size:14px;color:#9a9ab0}
  @media(max-width:760px){.ns-kpis{grid-template-columns:1fr 1fr}.ns-k.main{grid-column:1/-1}.ns-tabs{display:grid;width:100%}}`;
  if (!document.getElementById("nsCss")) { const st = document.createElement("style"); st.id = "nsCss"; st.textContent = CSS; document.head.appendChild(st); }
  window.NfcStats = { buckets, compare, chart, block, keyOf, history, lastScans };
})();
