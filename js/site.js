document.documentElement.classList.add("js");
{
  /* Risheendra, site v4. Small instruments drawn at real pixel size.
     Every [data-demo] / [data-chart] / [data-flow] element is wired here; nothing runs if the element is absent. */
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

  /* ---------- pipeline glyph: boxes joined by arrows, data-flow='["a","b","c"]' ---------- */
  function flowGlyph(box) {
    let items; try { items = JSON.parse(box.getAttribute("data-flow")); } catch (e) { return; }
    stage(box, (g, w, h, C) => {
      const n = items.length, vertical = w < 560;
      g.font = "13px " + C.font;
      const wrapLines = (t, maxw) => { const words = t.split(" "), lines = []; let cur = ""; words.forEach((wd) => { const s = cur ? cur + " " + wd : wd; if (g.measureText(s).width > maxw && cur) { lines.push(cur); cur = wd; } else cur = s; }); lines.push(cur); return lines; };
      if (!vertical) {
        const gap = 20, bw = (w - gap * (n - 1)) / n, bh = Math.min(80, h - 8), y = (h - bh) / 2;
        items.forEach((t, i) => {
          const x = i * (bw + gap);
          g.strokeStyle = i === n - 1 ? C.accent : C.muted; g.lineWidth = i === n - 1 ? 1.6 : 1;
          g.beginPath(); if (g.roundRect) g.roundRect(x + 0.5, y + 0.5, bw - 1, bh - 1, 6); else g.rect(x + 0.5, y + 0.5, bw - 1, bh - 1); g.stroke();
          g.fillStyle = C.ink; g.textAlign = "center";
          const lines = wrapLines(t, bw - 12);
          lines.forEach((l, j) => g.fillText(fitText(g, l, bw - 8), x + bw / 2, y + bh / 2 + (j - (lines.length - 1) / 2) * 16));
          if (i < n - 1) { g.strokeStyle = C.muted; g.lineWidth = 1.2; const ax = x + bw + 3, bx = x + bw + gap - 3, ay = y + bh / 2; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, ay); g.lineTo(bx - 5, ay - 4); g.moveTo(bx, ay); g.lineTo(bx - 5, ay + 4); g.stroke(); }
        });
      } else {
        const gap = 14, bh = (h - gap * (n - 1)) / n;
        items.forEach((t, i) => {
          const y = i * (bh + gap);
          g.strokeStyle = i === n - 1 ? C.accent : C.muted; g.lineWidth = 1; g.strokeRect(0.5, y + 0.5, w - 1, bh - 1);
          g.fillStyle = C.ink; g.textAlign = "center";
          const lines = wrapLines(t, w - 16);
          lines.forEach((l, j) => g.fillText(fitText(g, l, w - 10), w / 2, y + bh / 2 + (j - (lines.length - 1) / 2) * 16));
          if (i < n - 1) { g.strokeStyle = C.muted; g.beginPath(); g.moveTo(w / 2, y + bh + 2); g.lineTo(w / 2, y + bh + gap - 2); g.lineTo(w / 2 - 4, y + bh + gap - 7); g.moveTo(w / 2, y + bh + gap - 2); g.lineTo(w / 2 + 4, y + bh + gap - 7); g.stroke(); }
        });
      }
    });
  }

  /* ================= the n-th prime by a segmented sieve (shared by the hero and the prime page) ================= */
  const KNOWN_P = { 1000: 7919, 10000: 104729, 100000: 1299709, 1000000: 15485863, 10000000: 179424673 };
  async function nthPrime(n, onSeg, isStale) {
    const limit = n < 6 ? 15 : Math.ceil(n * (Math.log(n) + Math.log(Math.log(n))));
    const r = Math.floor(Math.sqrt(limit)) + 1;
    const small = new Uint8Array(r + 1), base = [];
    for (let i = 2; i <= r; i++) { if (!small[i]) { base.push(i); for (let j = i * i; j <= r; j += i) small[j] = 1; } }
    const SEG = 1 << 17, mark = new Uint8Array(SEG);
    let count = 0, found = 0, lo = 0, last = performance.now();
    while (lo <= limit && !found) {
      const hi = Math.min(lo + SEG - 1, limit);
      mark.fill(0);
      for (let k = 0; k < base.length; k++) {
        const p = base[k]; if (p * p > hi) break;
        for (let j = Math.max(p * p, Math.ceil(lo / p) * p); j <= hi; j += p) mark[j - lo] = 1;
      }
      for (let x = Math.max(lo, 2); x <= hi; x++) if (!mark[x - lo]) { count++; if (count === n) { found = x; break; } }
      if (onSeg) onSeg(found || hi, count, limit);
      lo += SEG;
      if (performance.now() - last > 30) { await new Promise((res) => setTimeout(res, 0)); last = performance.now(); if (isStale && isStale()) return null; }
    }
    return { found, limit };
  }

  /* hero: the first row of the doubt log runs live */
  function heroPrime(box) {
    const out = box.querySelector("[data-live-out]"); if (!out) return;
    const t0 = performance.now();
    nthPrime(1e6).then((r) => {
      const ms = performance.now() - t0;
      out.textContent = "";
      out.append("Your browser just found the millionth prime, ");
      out.appendChild(el("b", { id: "hero-prime" }, fmt(r.found)));
      out.append(", in " + fmt(ms) + " ms. My assembly does the billionth in about 30 ms.");
      box.setAttribute("data-result", String(r.found));
    });
  }

  /* ================= prime page: pick n, sieve, draw the count curve ================= */
  function primeDemo(box) {
    const seg = el("div", { class: "row", role: "group", "aria-label": "Which prime" });
    const ns = [1e3, 1e4, 1e5, 1e6, 1e7];
    const btns = ns.map((n, i) => { const b = el("button", { class: "btn", type: "button", id: "prime-n" + (i + 3), "aria-pressed": "false" }, "n = 10" + sup(i + 3)); seg.appendChild(b); return b; });
    box.appendChild(seg);
    const big = el("p", { class: "big", id: "prime-out", "aria-live": "polite" }, "Pick n.");
    box.appendChild(big);
    const sb = stageBox(box, 160);
    const leg = el("ul", { class: "legend" });
    leg.innerHTML = '<li><i style="background:var(--accent)"></i>primes counted so far, π(x)</li><li><i style="background:var(--accent2)"></i>the old estimate x / ln x</li>';
    box.appendChild(leg);
    const out = el("p", { class: "out", id: "prime-note" }); box.appendChild(out);
    let curve = [], target = 0, limit = 1, job = 0;
    const s = stage(sb, (g, w, h, C) => {
      if (!curve.length) return;
      const B = 18, T = 8;
      const X = (x) => (x / limit) * (w - 2), Y = (y) => T + (1 - y / (target * 1.08)) * (h - T - B);
      g.strokeStyle = C.line; g.lineWidth = 1; g.beginPath(); g.moveTo(0, h - B); g.lineTo(w, h - B); g.stroke();
      g.strokeStyle = C.accent2; g.lineWidth = 1.5; g.setLineDash([5, 4]); g.beginPath();
      for (let i = 1; i <= 80; i++) { const x = (i / 80) * limit; const y = x / Math.log(x); if (i === 1) g.moveTo(X(x), Y(y)); else g.lineTo(X(x), Y(y)); }
      g.stroke(); g.setLineDash([]);
      g.strokeStyle = C.accent; g.lineWidth = 2.2; g.beginPath();
      curve.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke();
      const [lx, ly] = curve[curve.length - 1];
      g.fillStyle = C.accent; g.beginPath(); g.arc(X(lx), Y(ly), 3.5, 0, 7); g.fill();
      g.fillStyle = C.muted; g.font = "12.5px " + C.font; g.textAlign = "left"; g.fillText("0", 0, h - 7); g.textAlign = "right"; g.fillText("x = " + fmt(limit), w, h - 7);
    });
    async function run(n, b) {
      const my = ++job;
      btns.forEach((x) => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
      target = n; limit = n < 6 ? 15 : Math.ceil(n * (Math.log(n) + Math.log(Math.log(n)))); curve = [[0, 0]];
      big.textContent = "Sieving…"; out.textContent = "";
      const t0 = performance.now(); let segi = 0; const step = Math.max(1, Math.floor(limit / (1 << 17) / 60));
      const r = await nthPrime(n, (x, c) => { if (++segi % step === 0) { curve.push([x, c]); s.paint(); } }, () => my !== job);
      if (!r || my !== job) return;
      curve.push([r.found, n]);
      const ms = performance.now() - t0;
      s.paint();
      big.textContent = "p(" + fmt(n) + ") = " + fmt(r.found);
      out.textContent = "Your browser sieved " + fmt(r.found) + " numbers in " + fmt(ms) + " ms. ";
      out.appendChild(el("b", {}, KNOWN_P[n] === r.found ? "Matches the published table." : "Check failed."));
      box.setAttribute("data-result", String(r.found));
    }
    btns.forEach((b, i) => b.addEventListener("click", () => run(ns[i], b)));
    run(1e5, btns[2]);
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
  function schedDemo(box) {
    const P = 4, E = 8, FAST = 1.57; // 5.16 vs 3.29 GHz
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const tasks = [];
    for (let i = 0; i < 26; i++) tasks.push({ id: i, kind: "short", at: Math.floor(rnd() * 40), work: 1 + rnd() * 1.5 });
    for (let i = 0; i < 8; i++) tasks.push({ id: 100 + i, kind: "long", at: Math.floor(rnd() * 6), work: 14 + rnd() * 8 });
    tasks.sort((a, b) => a.at - b.at || a.id - b.id);
    function simulate(policy) {
      const free = new Array(P + E).fill(0), placed = []; let rr = 0;
      const speed = (c) => (c < P ? FAST : 1);
      tasks.forEach((t) => {
        let c;
        if (policy === "same") {
          const order = []; for (let q = 0; q < P + E; q++) order.push((rr + q) % (P + E));
          c = order.find((x) => free[x] <= t.at); if (c == null) c = free.indexOf(Math.min(...free)); rr = (c + 1) % (P + E);
        } else {
          const pick = (list) => list.find((x) => free[x] <= t.at);
          const ps = [0, 1, 2, 3], es = [4, 5, 6, 7, 8, 9, 10, 11];
          c = t.kind === "short" ? (pick(ps) ?? pick(es)) : (pick(es) ?? pick(ps));
          if (c == null) { let best = 0, bestEnd = Infinity; for (let q = 0; q < P + E; q++) { const end = free[q] + t.work / speed(q); if (end < bestEnd) { bestEnd = end; best = q; } } c = best; }
        }
        const start = Math.max(free[c], t.at), end = start + t.work / speed(c);
        free[c] = end; placed.push({ ...t, core: c, start, end });
      });
      const sh = placed.filter((x) => x.kind === "short"), lg = placed.filter((x) => x.kind === "long");
      return { placed, shortWait: sh.reduce((a, x) => a + (x.end - x.at), 0) / sh.length, longEnd: Math.max(...lg.map((x) => x.end)), shortOnP: sh.filter((x) => x.core < P).length, nShort: sh.length };
    }
    const res = { same: simulate("same"), aware: simulate("aware") };
    let mode = "same";
    const row = el("div", { class: "row", role: "group", "aria-label": "Placement rule" });
    const b1 = el("button", { class: "btn", type: "button", id: "sched-same", "aria-pressed": "true" }, "Any free core");
    const b2 = el("button", { class: "btn", type: "button", id: "sched-aware", "aria-pressed": "false" }, "Short tasks to fast cores");
    row.append(b1, b2); box.appendChild(row);
    const sb = stageBox(box, 236);
    const leg = el("ul", { class: "legend" });
    leg.innerHTML = '<li><i style="background:var(--accent)"></i>short, interactive task</li><li><i style="background:var(--accent2)"></i>long batch job</li>';
    box.appendChild(leg);
    const out = el("p", { class: "out", id: "sched-out", "aria-live": "polite" }); box.appendChild(out);
    const T_MAX = Math.max(...res.same.placed.map((x) => x.end), ...res.aware.placed.map((x) => x.end));
    const s = stage(sb, (g, w, h, C) => {
      const r = res[mode], L = 30, lane = (h - 22) / (P + E), X = (t) => L + (t / T_MAX) * (w - L - 2);
      g.font = "12.5px " + C.font;
      for (let c = 0; c < P + E; c++) {
        const y = c * lane + (c >= P ? 6 : 0);
        g.fillStyle = c < P ? C.ink : C.muted; g.textAlign = "left"; g.fillText((c < P ? "P" : "E") + (c < P ? c + 1 : c - P + 1), 0, y + lane / 2);
        g.fillStyle = C.line; g.fillRect(L, y + lane / 2 - 0.5, w - L - 2, 1);
      }
      r.placed.forEach((t) => { const y = t.core * lane + (t.core >= P ? 6 : 0); g.fillStyle = t.kind === "short" ? C.accent : C.accent2; g.fillRect(X(t.start), y + 2, Math.max(2, X(t.end) - X(t.start) - 1), lane - 4); });
      g.fillStyle = C.muted; g.textAlign = "right"; g.fillText("time →", w - 2, h - 8);
    });
    function show() {
      const r = res[mode];
      out.textContent = "Short tasks finish ";
      out.appendChild(el("b", { id: "sched-short" }, fmt(r.shortWait, 2) + " ms"));
      out.append(" after they arrive, on average (" + r.shortOnP + " of " + r.nShort + " ran on a fast core). The last batch job ends at ");
      out.appendChild(el("b", { id: "sched-long" }, fmt(r.longEnd, 1) + " ms"));
      out.append(".");
      s.paint();
    }
    [b1, b2].forEach((b) => b.addEventListener("click", () => { mode = b === b1 ? "same" : "aware"; b1.setAttribute("aria-pressed", String(mode === "same")); b2.setAttribute("aria-pressed", String(mode === "aware")); show(); }));
    show();
  }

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
  function graphDemo(box) {
    const PER_LAYER = 8, LAYERS = 32, TAIL = 2, PER_STEP = PER_LAYER * LAYERS + TAIL;
    const row = el("div", { class: "row" });
    const lab = el("label", { for: "graph-tokens" }); lab.append("Tokens to write ");
    const rng = el("input", { type: "range", id: "graph-tokens", min: "1", max: "1000", step: "1", value: "200" });
    const val = el("b", { id: "graph-tokens-out" }); lab.append(rng, val); row.appendChild(lab); box.appendChild(row);
    const sb = stageBox(box, 180);
    const out = el("p", { class: "out", id: "graph-out", "aria-live": "polite" }); box.appendChild(out);
    const s = stage(sb, (g, w, h, C) => {
      const n = +rng.value, y1 = 30, y2 = 74, tw = (w - 2) / PER_STEP;
      g.fillStyle = C.muted; g.textAlign = "left"; g.font = "12.5px " + C.font;
      g.fillText("one token, kernel by kernel: " + PER_STEP + " launches", 0, 9);
      for (let i = 0; i < PER_STEP; i++) { g.fillStyle = i % PER_LAYER === 0 ? C.ink : C.muted; g.fillRect(1 + i * tw, y1 - 8, Math.max(0.6, tw * 0.55), 16); }
      g.fillStyle = C.muted; g.fillText("one token, one CUDA graph: 1 launch", 0, y2 - 20);
      g.fillStyle = C.accent; g.fillRect(1, y2 - 8, Math.max(3, tw * 0.9), 16);
      const a = PER_STEP * n, b = n, by = 118, bh = 12;
      g.fillStyle = C.line; g.fillRect(0, by, w, bh); g.fillRect(0, by + bh + 20, w, bh);
      g.fillStyle = C.accent2; g.fillRect(0, by, w, bh);
      g.fillStyle = C.accent; g.fillRect(0, by + bh + 20, Math.max(2, (b / a) * w), bh);
      g.font = "600 12.5px " + C.font; g.fillStyle = C.ink;
      g.textAlign = "left"; g.fillText(fmt(a) + " launch calls one by one", 0, by - 12);
      g.fillText(fmt(b) + " with the graph", 0, by + 2 * bh + 32);
    });
    function upd() {
      const n = +rng.value; val.textContent = fmt(n);
      out.textContent = "Kernel by kernel the CPU makes ";
      out.appendChild(el("b", { id: "graph-a" }, fmt(PER_STEP * n)));
      out.append(" launch calls; with the graph it makes ");
      out.appendChild(el("b", { id: "graph-b" }, fmt(n)));
      out.append(". Measured: the summed kernel times and the graph's time for one step agree, 20.16 vs 20.12 ms, so launching costs nothing.");
      s.paint();
    }
    rng.addEventListener("input", upd); upd();
  }

  /* ================= syscalls per batch, epoll vs io_uring (a counting model, not a benchmark) ================= */
  function uringDemo(box) {
    const row = el("div", { class: "row" });
    const lab = el("label", { for: "uring-k" }); lab.append("Requests ready per loop ");
    const rng = el("input", { type: "range", id: "uring-k", min: "1", max: "64", step: "1", value: "16" });
    const val = el("b", { id: "uring-k-out" }); lab.append(rng, val); row.appendChild(lab); box.appendChild(row);
    const sb = stageBox(box, 140);
    const out = el("p", { class: "out", id: "uring-out", "aria-live": "polite" }); box.appendChild(out);
    const TOTAL = 1000;
    const counts = (k) => { const loops = Math.ceil(TOTAL / k); return { ep: loops + 2 * TOTAL, ur: loops }; };
    const s = stage(sb, (g, w, h, C) => {
      const c = counts(+rng.value), max = counts(1).ep;
      [["epoll: wait, then a read and a write per socket", c.ep, C.accent2, 26], ["io_uring: one enter per loop", c.ur, C.accent, 90]].forEach(([t, v, col, y]) => {
        g.fillStyle = C.muted; g.textAlign = "left"; g.font = "12.5px " + C.font; g.fillText(fitText(g, t, w), 0, y - 14);
        g.fillStyle = C.line; g.fillRect(0, y, w, 14);
        g.fillStyle = col; g.fillRect(0, y, Math.max(2, (v / max) * w), 14);
        g.fillStyle = C.ink; g.font = "600 12.5px " + C.font; g.fillText(fmt(v) + " system calls", 0, y + 28);
      });
    });
    function upd() {
      const k = +rng.value, c = counts(k); val.textContent = String(k);
      out.textContent = "For 1,000 requests at " + k + " per loop: epoll needs ";
      out.appendChild(el("b", { id: "uring-ep" }, fmt(c.ep)));
      out.append(" system calls, io_uring needs ");
      out.appendChild(el("b", { id: "uring-ur" }, fmt(c.ur)));
      out.append(". Each is a trip into the kernel and back.");
      s.paint();
    }
    rng.addEventListener("input", upd); upd();
  }

  /* ================= x402 handshake stepper ================= */
  function x402Demo(box) {
    const steps = [
      { from: 0, to: 1, t: "GET /tool", d: "The agent calls a paid tool like any other URL." },
      { from: 1, to: 0, t: "402 Payment Required", d: "The server answers with the price, for example a tenth of a cent.", acc: 1 },
      { from: 0, to: 1, t: "retry + signed payment", d: "The agent signs a two-transaction group and sends it back. Nothing is broadcast yet." },
      { from: 1, to: 2, t: "simulate", d: "The server checks the payment by simulating it against an Algorand node." },
      { self: 1, t: "run the tool", d: "Only now does the tool run." },
      { from: 1, to: 2, t: "submit group", d: "The tool worked, so the payment goes on chain.", ok: 1, fail: { self: 1, t: "release reservation", d: "The tool failed, so the signed payment is dropped. No transaction ever exists, so there is nothing to refund." } },
      { from: 1, to: 0, t: "200 + result", d: "The agent gets its answer and a receipt.", ok: 1, fail: { from: 1, to: 0, t: "error, not charged", d: "The agent gets the error and keeps its money." } },
    ];
    let i = 0, fail = false;
    const row = el("div", { class: "row" });
    const back = el("button", { class: "btn", type: "button", id: "x402-back" }, "Back");
    const next = el("button", { class: "btn", type: "button", id: "x402-next" }, "Next step");
    const tog = el("button", { class: "btn", type: "button", id: "x402-fail", "aria-pressed": "false" }, "Make the tool fail");
    row.append(back, next, tog); box.appendChild(row);
    const sb = stageBox(box, 250);
    const out = el("p", { class: "out", id: "x402-out", "aria-live": "polite" }); box.appendChild(out);
    const names = ["Agent", "Tool server", "Algorand"];
    const cur = () => steps.map((st, q) => (q >= 5 && fail ? st.fail : st));
    const s = stage(sb, (g, w, h, C) => {
      const xs = [Math.max(34, w * 0.1), w / 2, Math.min(w - 34, w * 0.9)];
      g.textAlign = "center"; g.font = "600 13px " + C.font;
      names.forEach((n, q) => { g.fillStyle = C.ink; const hw = g.measureText(n).width / 2; g.fillText(n, Math.min(Math.max(xs[q], hw), w - hw), 9); g.strokeStyle = C.line; g.lineWidth = 1; g.beginPath(); g.moveTo(xs[q], 22); g.lineTo(xs[q], h - 4); g.stroke(); });
      const list = cur(), dy = (h - 40) / list.length;
      list.forEach((st, q) => {
        if (q >= i) return;
        const y = 40 + q * dy, col = q === i - 1 ? (st.acc ? C.accent2 : st.ok ? C.good : C.accent) : C.muted;
        g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 1.5; g.font = "12.5px " + C.font;
        if (st.self != null) { const x = xs[st.self]; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); g.textAlign = "left"; g.fillText(fitText(g, st.t, w - x - 14), x + 10, y); return; }
        const a = xs[st.from], b = xs[st.to], d = b > a ? -1 : 1;
        g.beginPath(); g.moveTo(a, y); g.lineTo(b, y); g.moveTo(b, y); g.lineTo(b + d * 7, y - 4); g.moveTo(b, y); g.lineTo(b + d * 7, y + 4); g.stroke();
        g.textAlign = "center"; const mid = (a + b) / 2, tt = fitText(g, st.t, Math.abs(b - a) - 8), tw = g.measureText(tt).width + 10;
        g.fillStyle = C.panel; g.fillRect(mid - tw / 2, y - 17, tw, 14); g.fillStyle = col; g.fillText(tt, mid, y - 10);
      });
    });
    function upd() {
      const list = cur();
      back.disabled = i === 0; next.textContent = i >= list.length ? "Start over" : "Next step";
      out.textContent = i === 0 ? "Seven messages and one rule: the payment only exists if the tool worked." : list[i - 1].d;
      box.setAttribute("data-step", String(i));
      s.paint();
    }
    next.addEventListener("click", () => { i = i >= steps.length ? 0 : i + 1; upd(); });
    back.addEventListener("click", () => { i = Math.max(0, i - 1); upd(); });
    tog.addEventListener("click", () => { fail = !fail; tog.setAttribute("aria-pressed", String(fail)); upd(); });
    upd();
  }

  /* ================= escape velocity, rebuilt (RK4) ================= */
  function escapeDemo(box) {
    const GM = 6.674e-11 * 5.972e24, R = 6.371e6, YEAR = 365.25 * 86400, T_END = 2000 * YEAR;
    const VESC = Math.sqrt(2 * GM / R);
    let st, samples, v0 = 11286, raf = 0;
    const acc = (r) => -GM / (r * r);
    function reset(v) { v0 = v; st = { r: R, v: v0, t: 0, landed: false }; samples = [[1, v0]]; }
    function stepTo(T) {
      let { r, v, t } = st; let next = samples[samples.length - 1][0] * 1.02;
      while (t < T && !st.landed) {
        let dt = 1e-3 * Math.min(r / Math.max(Math.abs(v), 1e-9), Math.sqrt(r * r * r / GM)); if (dt > T - t) dt = T - t;
        const k1r = v, k1v = acc(r), k2r = v + 0.5 * dt * k1v, k2v = acc(r + 0.5 * dt * k1r), k3r = v + 0.5 * dt * k2v, k3v = acc(r + 0.5 * dt * k2r), k4r = v + dt * k3v, k4v = acc(r + dt * k3r);
        r += dt / 6 * (k1r + 2 * k2r + 2 * k3r + k4r); v += dt / 6 * (k1v + 2 * k2v + 2 * k3v + k4v); t += dt;
        if (r <= R) { r = R; st.landed = true; }
        if (t >= next || st.landed) { samples.push([t, v]); next = t * 1.02; }
      }
      st.r = r; st.v = v; st.t = t;
    }
    const row = el("div", { class: "row" });
    const b1 = el("button", { class: "btn", type: "button", id: "esc-his", "aria-pressed": "true" }, "Launch at 11,286 m/s");
    const b2 = el("button", { class: "btn", type: "button", id: "esc-low", "aria-pressed": "false" }, "Launch at 11,000 m/s");
    row.append(b1, b2); box.appendChild(row);
    const sb = stageBox(box, 170);
    const out = el("p", { class: "out", id: "esc-out", "aria-live": "polite" }); box.appendChild(out);
    reset(11286);
    const tt = [[1, "1 s"], [3600, "1 h"], [86400 * 30, "1 month"], [YEAR * 10, "10 yr"], [T_END, "2,000 yr"]];
    const s = stage(sb, (g, w, h, C) => {
      const B = 18, T = 10, x1 = Math.log10(T_END);
      const X = (t) => Math.log10(Math.max(t, 1)) / x1 * (w - 4);
      const vmax = 12800, vmin = v0 < VESC ? -vmax * 0.6 : -800;
      const Y = (v) => T + (vmax - v) / (vmax - vmin) * (h - T - B);
      g.strokeStyle = C.line; g.lineWidth = 1; g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(w, Y(0)); g.stroke();
      g.fillStyle = C.muted; g.font = "12.5px " + C.font;
      tt.forEach(([t, lab], q) => { if (w < 420 && (q === 1 || q === 3)) return; g.textAlign = q === 0 ? "left" : q === tt.length - 1 ? "right" : "center"; g.fillText(lab, X(t), h - 6); });
      g.textAlign = "left"; g.fillText("speed away from Earth", 0, 6);
      const vinf2 = v0 * v0 - VESC * VESC;
      if (vinf2 > 0) { const vi = Math.sqrt(vinf2); g.strokeStyle = C.accent2; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(0, Y(vi)); g.lineTo(w, Y(vi)); g.stroke(); g.setLineDash([]); g.fillStyle = C.accent2; g.textAlign = "right"; g.fillText("never below " + fmt(vi) + " m/s", w, Y(vi) - 11); }
      g.strokeStyle = C.ink; g.lineWidth = 2; g.beginPath();
      samples.forEach(([t, v], q) => (q ? g.lineTo(X(t), Y(v)) : g.moveTo(X(t), Y(v)))); g.stroke();
      g.fillStyle = C.accent; g.beginPath(); g.arc(X(Math.max(st.t, 1)), Y(st.v), 4, 0, 7); g.fill();
    });
    function say() {
      out.textContent = "";
      if (st.landed) { out.append("Below escape speed it comes back down, after " + fmt(st.t / 86400, 1) + " days."); return; }
      out.append("After " + fmt(st.t / YEAR) + " years it is still moving out at ");
      out.appendChild(el("b", { id: "esc-v" }, fmt(st.v) + " m/s"));
      if (st.t >= T_END - 1) { const a = GM / (st.r * st.r), e = Math.floor(Math.log10(a)); out.append(", slowing by " + fmt(a / Math.pow(10, e), 1) + "×10" + sup(e) + " m/s² and never stopping."); }
      else out.append(".");
    }
    function launch(v, b) {
      [b1, b2].forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      cancelAnimationFrame(raf); reset(v);
      if (reduce) { stepTo(T_END); s.paint(); say(); return; }
      const t0 = performance.now();
      const tick = (now) => {
        const f = Math.min(1, (now - t0) / 2400);
        stepTo(Math.pow(T_END, f)); s.paint(); say();
        if (f < 1 && !st.landed) raf = requestAnimationFrame(tick); else { stepTo(T_END); s.paint(); say(); }
      };
      raf = requestAnimationFrame(tick);
    }
    b1.addEventListener("click", () => launch(11286, b1));
    b2.addEventListener("click", () => launch(11000, b2));
    reset(11286); stepTo(T_END); s.paint(); say();
  }

  /* ================= Alephtex compile meter: first 2 s free, then 0.1 credit per second ================= */
  function compileDemo(box) {
    const row = el("div", { class: "row" });
    const lab = el("label", { for: "tex-secs" }); lab.append("Compile time ");
    const rng = el("input", { type: "range", id: "tex-secs", min: "0", max: "60", step: "0.5", value: "1" });
    const val = el("b", { id: "tex-secs-out" }); lab.append(rng, val); row.appendChild(lab);
    const lab2 = el("label", { for: "tex-bal" }); lab2.append("Balance ");
    const rng2 = el("input", { type: "range", id: "tex-bal", min: "1", max: "1500", step: "1", value: "100" });
    const val2 = el("b", { id: "tex-bal-out" }); lab2.append(rng2, val2); row.appendChild(lab2);
    box.appendChild(row);
    const out = el("p", { class: "out", id: "tex-out", "aria-live": "polite" }); box.appendChild(out);
    function upd() {
      const t = +rng.value, bal = +rng2.value, cost = Math.max(0, t - 2) * 0.1, cap = Math.min(600, bal / 0.1 * 0.8);
      val.textContent = fmt(t, 1) + " s"; val2.textContent = fmt(bal) + " credits";
      out.textContent = "This compile costs ";
      out.appendChild(el("b", { id: "tex-cost" }, fmt(cost, 2) + " credits"));
      out.append(" (" + (cost === 0 ? "inside the free first 2 seconds" : "₹" + fmt(cost * 0.5, 2) + " at the ₹50-for-100 rate") + "). With this balance the sandbox kills any compile after ");
      out.appendChild(el("b", { id: "tex-cap" }, fmt(cap) + " s"));
      out.append(", so nobody can run up a bill they cannot pay.");
    }
    rng.addEventListener("input", upd); rng2.addEventListener("input", upd); upd();
  }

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
  function rdtaiDemo(box) {
    const F = [
      { id: "wait", name: "Time spent waiting", bits: 3, opts: ["under 50 µs", "50 to 100 µs", "0.1 to 0.5 ms", "0.5 to 1 ms", "1 to 2 ms", "2 to 5 ms", "5 to 10 ms", "10 to 20 ms", "over 20 ms"], v: 2 },
      { id: "cache", name: "Cache misses last run", bits: 3, opts: ["under 100", "100 to 500", "500 to 1,500", "1,500 to 4,000", "4,000 to 10,000", "10,000 to 25,000", "25,000 to 60,000", "over 60,000"], v: 1 },
      { id: "block", name: "How often it blocks", bits: 2, opts: ["rarely", "sometimes", "often", "constantly"], v: 1 },
      { id: "avg", name: "Usual run length", bits: 2, opts: ["under 0.1 ms", "0.1 to 1 ms", "1 to 5 ms", "over 5 ms"], v: 2 },
      { id: "last", name: "Last run length", bits: 2, opts: ["under 0.1 ms", "0.1 to 1 ms", "1 to 5 ms", "over 5 ms"], v: 2 },
      { id: "waker", name: "Its waker is busy", bits: 1, opts: ["no", "yes"], v: 0 },
    ];
    const grid = el("div", { class: "rd-grid" });
    F.forEach((f, i) => {
      const lab = el("label", { for: "rd-" + f.id, class: "rd-field" });
      const name = el("span", { class: "rd-name" }, f.name);
      const rng = el("input", { type: "range", id: "rd-" + f.id, min: "0", max: String(f.opts.length - 1), step: "1", value: String(f.v) });
      const val = el("b", { class: "rd-val g" + i });
      lab.append(name, val, rng); grid.appendChild(lab);
      f.rng = rng; f.val = val;
      rng.addEventListener("input", upd);
    });
    box.appendChild(grid);
    const bits = el("div", { class: "rd-bits", "aria-hidden": "true" }); box.appendChild(bits);
    const out = el("p", { class: "out", id: "rd-out", "aria-live": "polite" }); box.appendChild(out);
    function upd() {
      F.forEach((f) => { f.v = +f.rng.value; f.val.textContent = f.opts[f.v]; });
      const starving = F[0].v === 8;
      bits.textContent = "";
      let state = 0;
      F.forEach((f, i) => {
        const b = Math.min(f.v, (1 << f.bits) - 1);
        state = (state << f.bits) | b;
        const grp = el("span", { class: "rd-grp g" + i });
        for (let k = f.bits - 1; k >= 0; k--) grp.appendChild(el("i", {}, String((b >> k) & 1)));
        bits.appendChild(grp);
      });
      out.textContent = "";
      if (starving) {
        out.append("It has waited over 20 ms, so the safety rule fires before the table is even read: ");
        out.appendChild(el("b", { id: "rd-move" }, "run now"));
        out.append(".");
        return;
      }
      out.append("State ");
      out.appendChild(el("b", { id: "rd-state" }, fmt(state)));
      out.append(" of 8,192. Starting move: ");
      out.appendChild(el("b", { id: "rd-move" }, F[0].v >= 4 ? "run now" : "keep local"));
      out.append(F[0].v >= 4 ? " (it has waited 1 ms or more)." : " (it hasn't waited long).");
      out.append(F[3].v <= 1 ? " It runs in short bursts, so it is never given a random exploratory move." : " While learning, it gets a random move 5% of the time at first.");
      if (F[1].v >= 3) out.append(" Its cache misses are high, so even if the table learns to migrate it, the veto keeps it local.");
    }
    upd();
  }


  /* Bayesian Active RAG: split the entropy of the candidate next words into "between meanings" and "within a meaning"
     (same arithmetic as engine/bayesian_active_rag.py: natural log, clusters by meaning, threshold scaled by word type) */
  function entropyDemo(box) {
    const PRESETS = {
      fact: { label: "The film Inception was directed by …", type: "name", rows: [["Christopher", 40, "A"], ["Chris", 20, "A"], ["Steven", 25, "B"], ["James", 15, "C"]] },
      style: { label: "The results were …", type: "word", rows: [["good", 35, "A"], ["great", 30, "A"], ["excellent", 20, "A"], ["poor", 15, "B"]] },
    };
    const TYPES = { name: ["a name or a number", 0.65 * 0.65], word: ["an ordinary word", 0.65], conn: ["a connector (the, of, and)", 0.65 * 2.2] };
    const top = el("div", { class: "row" });
    const bf = el("button", { class: "btn", type: "button", id: "ent-fact" }, "A fact"); const bs = el("button", { class: "btn", type: "button", id: "ent-style" }, "A choice of words");
    top.append(bf, bs); box.appendChild(top);
    const prompt = el("p", { class: "ent-prompt" }); box.appendChild(prompt);
    const tbl = el("div", { class: "ent-rows" }); box.appendChild(tbl);
    const trow = el("div", { class: "row" }); const tl = el("label", { for: "ent-type" }); tl.append("The next word is ");
    const tsel = el("select", { id: "ent-type" }); for (const k in TYPES) tsel.appendChild(el("option", { value: k }, TYPES[k][0]));
    tl.appendChild(tsel); trow.appendChild(tl); box.appendChild(trow);
    const bars = el("div", { class: "ent-bars", "aria-hidden": "true" }); box.appendChild(bars);
    const out = el("p", { class: "out", id: "ent-out", "aria-live": "polite" }); box.appendChild(out);
    let rows = [];
    function load(key) {
      const P = PRESETS[key]; prompt.textContent = P.label; tsel.value = P.type; tbl.textContent = "";
      rows = P.rows.map((r, i) => {
        const line = el("div", { class: "ent-row" });
        line.appendChild(el("b", {}, r[0]));
        const rng = el("input", { type: "range", min: "1", max: "100", value: String(r[1]), "aria-label": "Probability of " + r[0] });
        const pv = el("span", { class: "ent-p" });
        const sel = el("select", { "aria-label": "Meaning group of " + r[0] }); ["A", "B", "C", "D"].forEach((g) => sel.appendChild(el("option", { value: g }, "meaning " + g)));
        sel.value = r[2];
        line.append(rng, pv, sel); tbl.appendChild(line);
        rng.addEventListener("input", upd); sel.addEventListener("change", upd);
        return { rng, pv, sel };
      });
      upd();
    }
    const H = (ps) => -ps.reduce((a, p) => a + (p > 0 ? p * Math.log(p) : 0), 0);
    function bar(name, v, max, cls) {
      const r = el("div", { class: "ent-bar" }); r.appendChild(el("span", {}, name));
      const t = el("i", { class: cls }); t.style.width = Math.min(100, (v / max) * 100) + "%"; const tr = el("em"); tr.appendChild(t); r.appendChild(tr);
      r.appendChild(el("b", {}, fmt(v, 2) + " nats")); bars.appendChild(r);
    }
    function upd() {
      const raw = rows.map((r) => +r.rng.value), sum = raw.reduce((a, b) => a + b, 0), ps = raw.map((x) => x / sum);
      rows.forEach((r, i) => (r.pv.textContent = fmt(ps[i] * 100) + "%"));
      const groups = {}; rows.forEach((r, i) => (groups[r.sel.value] = (groups[r.sel.value] || 0) + ps[i]));
      const total = H(ps), between = H(Object.values(groups)), within = Math.max(0, total - between);
      const [tname, tau] = TYPES[tsel.value];
      bars.textContent = "";
      const max = Math.log(4);
      bar("All the doubt", total, max, "e-tot"); bar("Between meanings", between, max, "e-epi"); bar("Within a meaning", within, max, "e-ale");
      const mk = el("div", { class: "ent-tau" }); mk.style.left = "calc(var(--ent-l) + (100% - var(--ent-l) - var(--ent-r)) * " + Math.min(1, tau / max) + ")"; mk.appendChild(el("span", {}, "threshold " + fmt(tau, 2))); bars.appendChild(mk);
      out.textContent = "";
      const pause = between > tau && tsel.value !== "conn";
      out.append("Doubt between meanings is " + fmt(between, 2) + " nats against a threshold of " + fmt(tau, 2) + " for " + tname + ": ");
      out.appendChild(el("b", { id: "ent-verdict" }, pause ? "stop and look it up" : "keep writing"));
      out.append(tsel.value === "conn" ? ". Connectors never stop the model." : pause ? "." : ". The " + fmt(within, 2) + " nats of doubt inside one meaning is only about phrasing, so no search runs.");
    }
    bf.addEventListener("click", () => load("fact")); bs.addEventListener("click", () => load("style")); tsel.addEventListener("change", upd);
    load("fact");
  }

  /* highlight on scroll: marks start unlit and sweep in once they enter the viewport. Without JS, or with reduced motion, they are lit already. */
  if (!reduce && "IntersectionObserver" in window) {
    const marks = Array.from(document.querySelectorAll("main mark")).filter((m) => !m.closest(".tl, .tl-panel"));
    if (marks.length) {
      const hio = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("lit"); hio.unobserve(e.target); } }), { rootMargin: "0px 0px -15% 0px", threshold: 0 });
      marks.forEach((m) => { m.classList.add("hl-wait"); hio.observe(m); });
    }
  }

  const DEMOS = { entropy: entropyDemo, hero: heroPrime, prime: primeDemo, sched: schedDemo, graph: graphDemo, uring: uringDemo, x402: x402Demo, escape: escapeDemo, floor: floorDemo, sievewin: sieveWinDemo, compile: compileDemo, rdtai: rdtaiDemo };
  document.querySelectorAll("[data-demo]").forEach((b) => { const f = DEMOS[b.getAttribute("data-demo")]; if (f) { try { f(b); } catch (e) { console.warn("demo", e); } } });
  document.querySelectorAll("[data-chart]").forEach(chart);
  document.querySelectorAll("[data-flow]").forEach(flowGlyph);
}
