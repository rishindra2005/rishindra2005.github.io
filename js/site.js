document.documentElement.classList.add("js");
{
  /* Risheendra, site v4. Small instruments drawn at real pixel size.
     Every [data-demo] / [data-chart] element is wired here; nothing runs if the element is absent. */
  const reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const fmt = (x, d = 0) => Number(x).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
  const el = (tag, attrs = {}, text) => { const e = document.createElement(tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
  const sup = (s) => String(s).replace(/[-\d]/g, (c) => (c === "-" ? "⁻" : "⁰¹²³⁴⁵⁶⁷⁸⁹"[+c]));
  const redrawers = new Set();

  function colours(node) {
    const cs = getComputedStyle(node);
    const probe = (name) => { const p = document.createElement("span"); p.style.color = "var(" + name + ")"; p.style.display = "none"; node.appendChild(p); const c = getComputedStyle(p).color; p.remove(); return c; };
    return { ink: probe("--ink"), muted: probe("--muted"), line: probe("--line"), accent: probe("--accent"), accent2: probe("--accent2"), panel: probe("--panel"), panel2: probe("--panel2"), paper: probe("--paper"), good: probe("--good"), font: cs.fontFamily };
  }

  /* a canvas that always matches its box: ResizeObserver + devicePixelRatio */
  function stage(box, draw) {
    const c = document.createElement("canvas");
    c.setAttribute("aria-hidden", "true");
    c.style.width = "100%"; c.style.height = "100%";
    box.appendChild(c);
    let C = colours(box);
    const paint = () => {
      const w = Math.max(1, Math.round(c.clientWidth)), h = Math.max(1, Math.round(c.clientHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      const g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      g.font = "13px " + C.font; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineCap = "round";
      draw(g, w, h, C);
    };
    if ("ResizeObserver" in window) new ResizeObserver(() => paint()).observe(c); else window.addEventListener("resize", paint);
    const api = { paint, recolour() { C = colours(box); paint(); }, canvas: c };
    redrawers.add(api);
    paint();
    return api;
  }
  const recolourAll = () => redrawers.forEach((r) => r.recolour());
  if (window.matchMedia) { const mq = window.matchMedia("(prefers-color-scheme: dark)"); if (mq.addEventListener) mq.addEventListener("change", recolourAll); }
  new MutationObserver(recolourAll).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(recolourAll);

  function fitText(g, s, max) { if (g.measureText(s).width <= max) return s; while (s.length > 2 && g.measureText(s + "…").width > max) s = s.slice(0, -1); return s + "…"; }
  function stageBox(parent, h) { const sb = el("div", { class: "stage" }); sb.style.height = h + "px"; parent.appendChild(sb); return sb; }

  /* ---------- static charts: data-chart='{"type":"bars"|"pairs"|"columns", ...}' ---------- */
  function chart(box) {
    let spec; try { spec = JSON.parse(box.getAttribute("data-chart")); } catch (e) { return; }
    const f = { bars: barsChart, pairs: pairsChart, columns: columnsChart }[spec.type || "bars"];
    if (f) stage(box, (g, w, h, C) => f(g, w, h, C, spec));
  }
  // horizontal bars, label above each bar, value at the right
  function barsChart(g, w, h, C, spec) {
    const rows = spec.rows || [], n = rows.length, gap = 10;
    const max = spec.max || Math.max(...rows.map((r) => r.value)) || 1;
    const labelH = 17, barH = Math.max(6, Math.min(14, (h - n * (labelH + gap)) / n));
    const block = labelH + barH + gap, top = Math.max(0, (h - n * block + gap) / 2);
    rows.forEach((r, i) => {
      const y = top + i * block, vt = r.text || fmt(r.value);
      g.font = "600 13px " + C.font; const vw = g.measureText(vt).width;
      g.font = "13px " + C.font; g.fillStyle = C.muted; g.textAlign = "left"; g.fillText(fitText(g, r.label, w - vw - 12), 0, y + labelH / 2);
      g.font = "600 13px " + C.font; g.fillStyle = r.hi ? C.accent : C.ink; g.textAlign = "right"; g.fillText(vt, w, y + labelH / 2);
      g.fillStyle = C.line; g.fillRect(0, y + labelH + 2, w, barH);
      g.fillStyle = r.hi ? C.accent : (r.base ? C.accent2 : C.muted);
      g.fillRect(0, y + labelH + 2, Math.max(2, (r.value / max) * w), barH);
    });
  }
  // groups of two bars (a = baseline, b = mine), each group scaled to its own max
  function pairsChart(g, w, h, C, spec) {
    const gs = spec.groups || [], n = gs.length;
    const gh = h / n, barH = Math.max(5, Math.min(11, (gh - 28) / 2));
    gs.forEach((gr, i) => {
      const y = i * gh, m = Math.max(gr.a.value, gr.b.value) || 1;
      const right = gr.delta || ""; g.font = "600 13px " + C.font; const rw = g.measureText(right).width;
      g.font = "13px " + C.font; g.fillStyle = C.ink; g.textAlign = "left"; g.fillText(fitText(g, gr.label, w - rw - 10), 0, y + 8);
      g.font = "600 13px " + C.font; g.fillStyle = gr.bad ? C.muted : C.accent; g.textAlign = "right"; g.fillText(right, w, y + 8);
      [[gr.a, C.accent2], [gr.b, gr.bad ? C.muted : C.accent]].forEach(([b, col], k) => {
        const by = y + 19 + k * (barH + 3);
        g.font = "13px " + C.font; const tw = g.measureText(b.text).width + 8;
        const bw = Math.max(2, (b.value / m) * (w - tw));
        g.fillStyle = col; g.fillRect(0, by, bw, barH);
        g.fillStyle = C.muted; g.textAlign = "left"; g.fillText(b.text, bw + 6, by + barH / 2);
      });
    });
  }
  // vertical columns with optional reference line
  function columnsChart(g, w, h, C, spec) {
    const cols = spec.cols || [], n = cols.length, max = (spec.max || Math.max(...cols.map((c) => c.value))) * 1.12;
    const B = 38, T = 18, cw = w / n, bw = Math.min(54, cw * 0.58);
    const Y = (v) => h - B - (v / max) * (h - B - T);
    cols.forEach((c, i) => {
      const x = i * cw + (cw - bw) / 2;
      g.fillStyle = c.hi ? C.accent : (c.base ? C.accent2 : C.muted); g.fillRect(x, Y(c.value), bw, h - B - Y(c.value));
      g.fillStyle = C.ink; g.textAlign = "center"; g.font = "600 13px " + C.font; g.fillText(c.text || fmt(c.value, 1), x + bw / 2, Y(c.value) - 9);
      g.fillStyle = C.muted; g.font = "12.5px " + C.font;
      const words = c.label.split(" "), half = Math.ceil(words.length / 2);
      const l1 = words.length > 1 ? words.slice(0, half).join(" ") : c.label, l2 = words.length > 1 ? words.slice(half).join(" ") : "";
      g.fillText(fitText(g, l1, cw - 4), i * cw + cw / 2, h - B + 12); if (l2) g.fillText(fitText(g, l2, cw - 4), i * cw + cw / 2, h - B + 28);
    });
    g.strokeStyle = C.line; g.lineWidth = 1; g.beginPath(); g.moveTo(0, h - B + 0.5); g.lineTo(w, h - B + 0.5); g.stroke();
    (spec.refs || []).forEach((r) => {
      const y = Y(r.value); g.strokeStyle = C.ink; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); g.setLineDash([]);
      g.fillStyle = C.ink; g.textAlign = "left"; g.font = "12.5px " + C.font; g.fillText(r.label, 2, y - 8);
    });
  }

  /* ================= one sieve window, crossed out prime by prime ================= */
  function sieveWinDemo(box) {
    const W = 120;
    let lo = 1000, base = [], k = 0, crossed = new Map();
    const isPrime = (n) => { if (n < 2) return false; for (let d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; };
    function reset() { base = []; for (let p = 2; p * p <= lo + W - 1; p++) if (isPrime(p)) base.push(p); k = 0; crossed = new Map(); }
    const row = el("div", { class: "row" });
    const step = el("button", { class: "btn", type: "button", id: "sw-step" }, "Cross out the next prime");
    const all = el("button", { class: "btn", type: "button", id: "sw-all" }, "Finish this window");
    const nxt = el("button", { class: "btn", type: "button", id: "sw-next" }, "Slide to the next window");
    row.append(step, all, nxt); box.appendChild(row);
    const sb = stageBox(box, 230);
    const leg = el("ul", { class: "legend" });
    leg.innerHTML = '<li><i style="background:var(--panel2);outline:1px solid var(--line)"></i>still standing</li><li><i style="background:var(--accent2)"></i>just crossed out</li><li><i style="background:var(--line)"></i>crossed out earlier</li>';
    box.appendChild(leg);
    const out = el("p", { class: "out", id: "sw-out", "aria-live": "polite" }); box.appendChild(out);
    const s = stage(sb, (g, w, h, C) => {
      const cols = w < 520 ? 10 : 20, rows = W / cols, cw = w / cols, ch = h / rows;
      const last = k ? base[k - 1] : 0, done = k === base.length, fs = (cw < 34 ? "11px " : "12.5px ");
      g.textAlign = "center";
      for (let i = 0; i < W; i++) {
        const n = lo + i, x = (i % cols) * cw, y = Math.floor(i / cols) * ch, by = crossed.get(n);
        g.fillStyle = by ? (by === last ? C.accent2 : C.line) : (done ? C.accent : C.panel2);
        g.fillRect(x + 1, y + 1, cw - 2, ch - 2);
        g.fillStyle = by ? (by === last ? C.paper : C.muted) : (done ? C.paper : C.ink);
        g.font = (!by && done ? "700 " : "") + fs + C.font;
        g.fillText(cw < 30 ? String(n).slice(-3) : String(n), x + cw / 2, y + ch / 2);
      }
    });
    function say() {
      const left = W - crossed.size;
      out.textContent = "Window " + fmt(lo) + " to " + fmt(lo + W - 1) + ". ";
      if (k === 0) out.append("Only primes up to √" + fmt(lo + W - 1) + " ≈ " + Math.floor(Math.sqrt(lo + W - 1)) + " are needed: " + base.length + " of them.");
      else if (k < base.length) out.append("Crossed out multiples of " + base.slice(0, k).join(", ") + ". " + left + " numbers still standing.");
      else { const truth = Array.from({ length: W }, (_, i) => lo + i).filter(isPrime).length; out.appendChild(el("b", { id: "sw-count" }, left + " primes")); out.append(" in this window" + (truth === left ? ", the same answer as testing each number on its own." : " (mismatch!).")); }
      step.disabled = all.disabled = k >= base.length;
      s.paint();
    }
    function cross() { const p = base[k++]; for (let m = Math.max(p * p, Math.ceil(lo / p) * p); m < lo + W; m += p) if (!crossed.has(m)) crossed.set(m, p); }
    step.addEventListener("click", () => { if (k < base.length) cross(); say(); });
    all.addEventListener("click", () => { while (k < base.length) cross(); say(); });
    nxt.addEventListener("click", () => { lo += W; reset(); say(); });
    reset(); say();
  }

  /* ================= P-core / E-core placement toy ================= */

  /* ================= the weight-read floor: measured step times on real weights, engine vs llama.cpp ================= */
  function floorDemo(box) {
    // optimise docs/ARCHITECTURE.md s.11 (v2 engine, Dec 2026). step ms = users * 1000 / aggregate tok/s. ENG = with MTP draft head, LCP = plain decode
    const PTS = [1, 2, 4, 8, 16, 32], MTPS = [91, 179, 276, 458, 907, 1100], PLAIN = [41, 80, 155, 293, 529, 844];
    const ENG = PTS.map((u, i) => [u, u * 1000 / MTPS[i]]);
    const LCP = PTS.map((u, i) => [u, u * 1000 / PLAIN[i]]);
    const stepAt = (M, u) => { for (let q = 0; q < M.length - 1; q++) { const [a, ta] = M[q], [b, tb] = M[q + 1]; if (u <= b) return ta + (tb - ta) * (u - a) / (b - a); } return M[M.length - 1][1]; };
    const row = el("div", { class: "row" });
    const lab = el("label", { for: "floor-users" }); lab.append("People sharing one pass over the weights ");
    const rng = el("input", { type: "range", id: "floor-users", min: "1", max: "32", step: "1", value: "32" });
    const val = el("b", { id: "floor-users-out" }); lab.append(rng, val); row.appendChild(lab); box.appendChild(row);
    const sb = stageBox(box, 200);
    const leg = el("ul", { class: "legend" });
    leg.innerHTML = '<li><i style="background:var(--accent)"></i>with the draft head, tokens per second for everyone</li><li><i style="background:var(--accent2)"></i>plain decode, one token per pass</li>';
    box.appendChild(leg);
    const out = el("p", { class: "out", id: "floor-out", "aria-live": "polite" }); box.appendChild(out);
    const s = stage(sb, (g, w, h, C) => {
      const u = +rng.value, L = 44, B = 20, T = 10, Rt = 8, ymax = 1200;
      const X = (x) => L + (x - 1) / 31 * (w - L - Rt), Y = (y) => T + (1 - y / ymax) * (h - T - B);
      g.font = "12.5px " + C.font; g.fillStyle = C.muted; g.textAlign = "right";
      [0, 300, 600, 900, 1200].forEach((v) => { g.fillText(fmt(v), L - 6, Y(v)); g.strokeStyle = C.line; g.lineWidth = 1; g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(w - Rt, Y(v)); g.stroke(); });
      g.textAlign = "center"; [1, 8, 16, 24, 32].forEach((x) => g.fillText(String(x), X(x), h - 7));
      [[LCP, C.accent2], [ENG, C.accent]].forEach(([M, col]) => {
        g.strokeStyle = col; g.lineWidth = 2.2; g.beginPath();
        for (let x = 1; x <= 32; x++) { const y = x * 1000 / stepAt(M, x); if (x === 1) g.moveTo(X(x), Y(y)); else g.lineTo(X(x), Y(y)); } g.stroke();
        M.forEach(([x, t]) => { g.fillStyle = col; g.beginPath(); g.arc(X(x), Y(x * 1000 / t), 4, 0, 7); g.fill(); });
      });
      g.strokeStyle = C.ink; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(X(u), T); g.lineTo(X(u), h - B); g.stroke(); g.setLineDash([]);
    });
    function upd() {
      const u = +rng.value, te = stepAt(ENG, u), tl = stepAt(LCP, u), measured = ENG.some((m) => m[0] === u);
      val.textContent = String(u);
      out.textContent = (u === 1 ? "That one person gets" : "Each of the " + u + " gets") + " a new token every ";
      out.appendChild(el("b", { id: "floor-step" }, fmt(te, 1) + " ms"));
      out.append(" with the draft head, every " + fmt(tl, 1) + " ms without it. Together that is ");
      out.appendChild(el("b", { id: "floor-tps" }, fmt(u * 1000 / te) + " tok/s"));
      out.append(" against " + fmt(u * 1000 / tl) + " plain (" + fmt(tl / te, 1) + "x)" + (measured ? ", measured." : ", between measured points."));
      s.paint();
    }
    rng.addEventListener("input", upd); upd();
  }

  /* ================= kernel launches per token: one by one vs one CUDA graph ================= */

  /* ================= syscalls per batch, epoll vs io_uring (a counting model, not a benchmark) ================= */

  /* ================= x402 handshake stepper ================= */

  /* ================= escape velocity, rebuilt (RK4) ================= */

  /* ================= Alephtex compile meter: first 2 s free, then 0.1 credit per second ================= */

  /* copy buttons */
  document.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", async () => {
    const t = document.getElementById(b.dataset.copy); if (!t) return;
    try { await navigator.clipboard.writeText(t.textContent.trim()); b.textContent = "Copied"; } catch (e) { b.textContent = "Select it and copy"; }
    setTimeout(() => (b.textContent = "Copy"), 1800);
  }));

  /* home mosaic: play the silent loops only while visible, and never when motion is reduced */
  const loops = document.querySelectorAll("video.loop");
  if (loops.length && !matchMedia("(prefers-reduced-motion: reduce)").matches && "IntersectionObserver" in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.play().catch(() => {}); } else { e.target.pause(); } }), { threshold: 0.25 });
    loops.forEach((v) => io.observe(v));
  }

  /* timeline: hover or focus shows the story in a side panel on wide screens; on narrow screens the entry
     nearest the middle of the screen opens as you scroll, and a tap toggles it */
  const tlItems = Array.from(document.querySelectorAll(".tl > li"));
  const panel = document.querySelector(".tl-panel");
  if (tlItems.length) {
    const wide = matchMedia("(min-width: 1240px)");
    let active = null;
    const show = (li) => {
      if (!wide.matches || !panel || li === active) return;
      if (active) active.classList.remove("active");
      active = li; li.classList.add("active");
      panel.textContent = "";
      panel.appendChild(el("h3", {}, li.querySelector(".w b").textContent));
      const meta = li.querySelector(".w > span"); 
      panel.appendChild(el("p", { class: "pd" }, li.querySelector(".d").textContent + (meta ? ", " + meta.textContent : "")));
      li.querySelectorAll(".more p").forEach((p) => panel.appendChild(p.cloneNode(true)));
      const link = li.querySelector(".w > a");
      if (link) { const pa = el("p"); const a = link.cloneNode(true); a.textContent = link.textContent === "page" ? "Read the full page" : link.textContent === "story" ? "Read the story" : "See the " + link.textContent; pa.appendChild(a); panel.appendChild(pa); }
    };
    tlItems.forEach((li) => { li.addEventListener("mouseenter", () => show(li)); li.addEventListener("focusin", () => show(li)); });
    let openLi = null;
    const setOpen = (li) => { if (li === openLi) return; if (openLi) openLi.classList.remove("open"); openLi = li; if (li) li.classList.add("open"); };
    tlItems.forEach((li) => li.addEventListener("click", (e) => { if (wide.matches || e.target.closest("a")) return; setOpen(openLi === li ? null : li); }));
    let raf = 0;
    const centre = () => {
      raf = 0; if (wide.matches) return;
      const mid = innerHeight / 2; let best = null, bd = 1e9;
      for (const li of tlItems) { const r = li.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) continue; const d = Math.abs(r.top + Math.min(r.height, 60) / 2 - mid); if (d < bd) { bd = d; best = li; } }
      if (best && bd < innerHeight * 0.3) setOpen(best);
    };
    addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(centre); }, { passive: true });
  }

  /* rail: mark the section being read */
  const toc = Array.from(document.querySelectorAll(".rail-toc a"));
  if (toc.length && "IntersectionObserver" in window) {
    const map = new Map(toc.map((a) => [a.getAttribute("href").slice(1), a]));
    const heads = Array.from(map.keys()).map((id) => document.getElementById(id)).filter(Boolean);
    let cur = null;
    const mark = () => {
      let best = heads[0];
      for (const h of heads) if (h.getBoundingClientRect().top < window.innerHeight * 0.35) best = h;
      const a = best && map.get(best.id);
      if (a === cur) return;
      if (cur) cur.removeAttribute("aria-current");
      if (a) a.setAttribute("aria-current", "location");
      cur = a;
    };
    let raf = 0;
    window.addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; mark(); }); }, { passive: true });
    mark();
  }


  /* scx_rdtai: six measurements -> buckets -> a 13-bit state (bucket edges from main.bpf.c) */


  /* Bayesian Active RAG: split the entropy of the candidate next words into "between meanings" and "within a meaning"
     (same arithmetic as engine/bayesian_active_rag.py: natural log, clusters by meaning, threshold scaled by word type) */

  /* highlight on scroll: marks start unlit and sweep in once they enter the viewport. Without JS, or with reduced motion, they are lit already. */
  if (!reduce && "IntersectionObserver" in window) {
    const marks = Array.from(document.querySelectorAll("main mark")).filter((m) => !m.closest(".tl, .tl-panel"));
    if (marks.length) {
      const hio = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("lit"); hio.unobserve(e.target); } }), { rootMargin: "0px 0px -15% 0px", threshold: 0 });
      marks.forEach((m) => { m.classList.add("hl-wait"); hio.observe(m); });
    }
  }

  /* diagrams: when a wide figure has to scroll inside its frame (phones), mark it so the caption shows a swipe hint */
  const frames = document.querySelectorAll(".dia-frame");
  const markScroll = () => frames.forEach((f) => f.classList.toggle("scrolls", f.scrollWidth > f.clientWidth + 2));
  if (frames.length) { markScroll(); addEventListener("resize", markScroll, { passive: true }); }

  const DEMOS = { floor: floorDemo, sievewin: sieveWinDemo };
  document.querySelectorAll("[data-demo]").forEach((b) => { const f = DEMOS[b.getAttribute("data-demo")]; if (f) { try { f(b); } catch (e) { console.warn("demo", e); } } });
  document.querySelectorAll("[data-chart]").forEach(chart);
}
