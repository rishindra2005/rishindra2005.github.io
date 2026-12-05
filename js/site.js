{
  /* Risheendra, portfolio v3. Small instruments, each drawn at real pixel size.
     Every [data-demo] / [data-chart] element is wired here; nothing runs if the element is absent. */
  const reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const fmt = (x, d = 0) => Number(x).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
  const el = (tag, attrs = {}, text) => { const e = document.createElement(tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
  const redrawers = new Set();

  function colours(node) {
    const cs = getComputedStyle(node);
    const v = (n) => cs.getPropertyValue(n).trim();
    // light-dark() is resolved by computing `color` on a probe element
    const probe = (name) => { const p = document.createElement("span"); p.style.color = "var(" + name + ")"; p.style.display = "none"; node.appendChild(p); const c = getComputedStyle(p).color; p.remove(); return c || v(name); };
    return { ink: probe("--ink"), muted: probe("--muted"), line: probe("--line"), accent: probe("--accent"), accent2: probe("--accent2"), panel: probe("--panel"), panel2: probe("--panel2"), paper: probe("--paper"), good: probe("--good"), font: cs.fontFamily };
  }

  /* a canvas that always matches its box: ResizeObserver + devicePixelRatio */
  function stage(box, draw, height) {
    const c = document.createElement("canvas");
    c.setAttribute("aria-hidden", "true");
    c.style.width = "100%"; c.style.height = (height || box.clientHeight || 160) + "px";
    if (!height) c.style.height = "100%";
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
  // theme changes (system or data-theme) recolour every canvas
  const recolourAll = () => redrawers.forEach((r) => r.recolour());
  if (window.matchMedia) { const mq = window.matchMedia("(prefers-color-scheme: dark)"); mq.addEventListener && mq.addEventListener("change", recolourAll); }
  new MutationObserver(recolourAll).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(recolourAll);

  function fitText(g, s, max) { if (g.measureText(s).width <= max) return s; while (s.length > 2 && g.measureText(s + "…").width > max) s = s.slice(0, -1); return s + "…"; }

  /* ---------- static charts: data-chart='{"type":"bars"|"pairs"|"columns"|"line", ...}' ---------- */
  function chart(box) {
    let spec; try { spec = JSON.parse(box.getAttribute("data-chart")); } catch (e) { return; }
    const f = { bars: barsChart, pairs: pairsChart, columns: columnsChart, line: lineChart }[spec.type || "bars"];
    if (f) stage(box, (g, w, h, C) => f(g, w, h, C, spec));
  }
  // horizontal bars, optionally on a log scale with a marker value
  function barsChart(g, w, h, C, spec) {
    const rows = spec.rows || [], n = rows.length, gap = n > 2 ? 8 : 12;
    const lg = !!spec.log, lo = spec.log ? Math.log10(spec.min || 1) : 0;
    const max = spec.max || Math.max(...rows.map((r) => r.value)) || 1;
    const sc = (v) => (lg ? (Math.log10(v) - lo) / (Math.log10(max) - lo) : v / max);
    const labelH = 16, barH = Math.max(6, Math.min(14, (h - n * (labelH + gap)) / n));
    const block = labelH + barH + gap, top = Math.max(0, (h - n * block + gap) / 2);
    rows.forEach((r, i) => {
      const y = top + i * block;
      g.font = "12.5px " + C.font; g.fillStyle = C.muted; g.textAlign = "left";
      const vt = r.text || fmt(r.value); g.font = "550 12.5px " + C.font; const vw = g.measureText(vt).width;
      g.font = "12.5px " + C.font; g.fillText(fitText(g, r.label, w - vw - 12), 0, y + labelH / 2);
      g.fillStyle = r.hi ? C.accent : C.ink; g.textAlign = "right"; g.font = "550 12.5px " + C.font; g.fillText(vt, w, y + labelH / 2);
      g.fillStyle = C.line; g.fillRect(0, y + labelH + 2, w, barH);
      g.fillStyle = r.hi ? C.accent : (r.base ? C.accent2 : C.muted);
      g.fillRect(0, y + labelH + 2, Math.max(2, sc(r.value) * w), barH);
    });
    if (spec.mark) {
      const x = sc(spec.mark.value) * w; g.strokeStyle = C.ink; g.setLineDash([3, 3]); g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, top + 12); g.lineTo(x, top + n * block - gap + 2); g.stroke(); g.setLineDash([]);
    }
  }
  // groups of two bars (a = before/baseline, b = after/mine), each group scaled to its own max
  function pairsChart(g, w, h, C, spec) {
    const gs = spec.groups || [], n = gs.length;
    const gh = h / n, barH = Math.max(5, Math.min(11, (gh - 26) / 2));
    gs.forEach((gr, i) => {
      const y = i * gh, m = Math.max(gr.a.value, gr.b.value) || 1;
      g.font = "12.5px " + C.font; g.fillStyle = C.ink; g.textAlign = "left";
      const right = gr.delta || ""; g.font = "550 12.5px " + C.font; const rw = g.measureText(right).width;
      g.font = "12.5px " + C.font; g.fillText(fitText(g, gr.label, w - rw - 10), 0, y + 8);
      g.fillStyle = gr.bad ? C.muted : C.accent; g.textAlign = "right"; g.font = "550 12.5px " + C.font; g.fillText(right, w, y + 8);
      [[gr.a, C.accent2], [gr.b, gr.bad ? C.muted : C.accent]].forEach(([b, col], k) => {
        const by = y + 18 + k * (barH + 3);
        g.font = "12px " + C.font; const tw = g.measureText(b.text).width + 8;
        const bw = Math.max(2, (b.value / m) * (w - tw));
        g.fillStyle = col; g.fillRect(0, by, bw, barH);
        g.fillStyle = C.muted; g.textAlign = "left"; g.fillText(b.text, bw + 6, by + barH / 2);
      });
    });
  }
  // vertical columns with an optional dashed split between two of them
  function columnsChart(g, w, h, C, spec) {
    const cols = spec.cols || [], n = cols.length, max = Math.max(...cols.map((c) => c.value)) * 1.12;
    const B = 34, T = 18, cw = w / n, bw = Math.min(56, cw * 0.56);
    cols.forEach((c, i) => {
      const x = i * cw + (cw - bw) / 2, bh = (c.value / max) * (h - B - T);
      g.fillStyle = c.hi ? C.accent : (c.base ? C.accent2 : C.muted); g.fillRect(x, h - B - bh, bw, bh);
      g.fillStyle = C.ink; g.textAlign = "center"; g.font = "550 12.5px " + C.font; g.fillText(c.text || fmt(c.value, 1), x + bw / 2, h - B - bh - 9);
      g.fillStyle = C.muted; g.font = "12px " + C.font;
      const words = c.label.split(" "), half = Math.ceil(words.length / 2);
      const l1 = words.length > 2 ? words.slice(0, half).join(" ") : c.label, l2 = words.length > 2 ? words.slice(half).join(" ") : "";
      g.fillText(fitText(g, l1, cw - 4), i * cw + cw / 2, h - B + 11); if (l2) g.fillText(fitText(g, l2, cw - 4), i * cw + cw / 2, h - B + 26);
    });
    g.strokeStyle = C.line; g.lineWidth = 1; g.beginPath(); g.moveTo(0, h - B + 0.5); g.lineTo(w, h - B + 0.5); g.stroke();
    if (spec.split != null) {
      const x = spec.split * cw; g.strokeStyle = C.ink; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(x, 4); g.lineTo(x, h - B); g.stroke(); g.setLineDash([]);
      g.fillStyle = C.ink; g.textAlign = "right"; g.font = "12px " + C.font; g.fillText(spec.splitLabel || "", x - 6, 8);
    }
  }
  // points on a log-x axis joined by a line, with a horizontal reference value
  function lineChart(g, w, h, C, spec) {
    const pts = spec.points || [], L = 34, B = 22, T = 12, Rt = 10;
    const xs = pts.map((p) => p.x), lx0 = Math.min(...xs), lx1 = Math.max(...xs);
    const ys = pts.map((p) => p.y).concat([spec.ref || 0]), y0 = Math.min(...ys) * 0.9, y1 = Math.max(...ys) * 1.08;
    const X = (x) => L + (x - lx0) / (lx1 - lx0) * (w - L - Rt), Y = (y) => T + (y1 - y) / (y1 - y0) * (h - T - B);
    g.font = "12px " + C.font;
    if (spec.ref != null) {
      g.strokeStyle = C.muted; g.setLineDash([4, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(L, Y(spec.ref)); g.lineTo(w - Rt, Y(spec.ref)); g.stroke(); g.setLineDash([]);
      g.fillStyle = C.muted; g.textAlign = "right"; g.fillText(spec.refLabel || "", L - 6, Y(spec.ref));
    }
    g.strokeStyle = C.ink; g.lineWidth = 1.6; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(X(p.x), Y(p.y)) : g.moveTo(X(p.x), Y(p.y)))); g.stroke();
    const narrow = w < 420;
    pts.forEach((p, i) => {
      const up = p.y >= (spec.ref || 0);
      g.fillStyle = up ? C.accent : C.accent2; g.beginPath(); g.arc(X(p.x), Y(p.y), 3.6, 0, 7); g.fill();
      if (p.label && (!narrow || up)) { g.fillStyle = up ? C.accent : C.muted; g.textAlign = "center"; g.font = "550 12px " + C.font; g.fillText(p.label, X(p.x), Y(p.y) + (up ? -12 : 13)); }
      g.fillStyle = C.muted; g.font = "12px " + C.font; g.textAlign = "center";
      if (!narrow || i % 2 === 0 || i === pts.length - 1) g.fillText("10" + String(p.x).replace(/\d/g, (c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[+c]), X(p.x), h - 8);
    });
  }

  /* ---------- tiny glyph for a request/response handshake (x402 card) ---------- */
  function handshakeGlyph(box) {
    stage(box, (g, w, h, C) => {
      const steps = [["GET /tool", "ask"], ["402 + price", "quote"], ["signed payment", "pay"], ["tool runs", "work"], ["200 + result", "settle"]];
      const xA = 10, xB = w - 10, y0 = 14, dy = (h - 28) / (steps.length - 1);
      g.strokeStyle = C.line; g.lineWidth = 1;
      [xA, xB].forEach((x) => { g.beginPath(); g.moveTo(x, 4); g.lineTo(x, h - 4); g.stroke(); });
      steps.forEach(([lab], i) => {
        const y = y0 + i * dy, right = i % 2 === 0;
        if (i === 3) { g.fillStyle = C.muted; g.textAlign = "right"; g.font = "12.5px " + C.font; g.fillText(lab, xB - 10, y); return; }
        const a = right ? xA : xB, b = right ? xB : xA;
        g.strokeStyle = i === 1 ? C.accent : i === 4 ? C.good : C.ink; g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(a, y); g.lineTo(b, y); g.stroke();
        const d = right ? -1 : 1; g.beginPath(); g.moveTo(b, y); g.lineTo(b + d * 7, y - 4); g.moveTo(b, y); g.lineTo(b + d * 7, y + 4); g.stroke();
        g.fillStyle = C.paper; const tw = g.measureText(lab).width + 12; g.fillStyle = C.panel; g.fillRect(w / 2 - tw / 2, y - 9, tw, 18);
        g.fillStyle = g.strokeStyle; g.textAlign = "center"; g.font = "12.5px " + C.font; g.fillText(lab, w / 2, y);
      });
    });
  }

  /* ---------- pipeline glyph: boxes joined by arrows, data-flow='["a","b","c"]' ---------- */
  function flowGlyph(box) {
    let items; try { items = JSON.parse(box.getAttribute("data-flow")); } catch (e) { return; }
    stage(box, (g, w, h, C) => {
      const vertical = w < 300 && items.length > 3;
      const n = items.length;
      g.font = "12.5px " + C.font;
      if (!vertical) {
        const gap = 18, bw = (w - gap * (n - 1)) / n, bh = Math.min(64, h - 20), y = (h - bh) / 2;
        items.forEach((t, i) => {
          const x = i * (bw + gap);
          g.strokeStyle = i === n - 1 ? C.accent : C.muted; g.lineWidth = i === n - 1 ? 1.6 : 1;
          g.beginPath(); g.roundRect ? g.roundRect(x + 0.5, y + 0.5, bw - 1, bh - 1, 6) : g.rect(x + 0.5, y + 0.5, bw - 1, bh - 1); g.stroke();
          g.fillStyle = C.ink; g.textAlign = "center";
          const words = t.split(" "); const lines = []; let cur = "";
          words.forEach((wd) => { const tryS = cur ? cur + " " + wd : wd; if (g.measureText(tryS).width > bw - 10 && cur) { lines.push(cur); cur = wd; } else cur = tryS; });
          lines.push(cur);
          lines.forEach((l, j) => g.fillText(fitText(g, l, bw - 8), x + bw / 2, y + bh / 2 + (j - (lines.length - 1) / 2) * 15));
          if (i < n - 1) { g.strokeStyle = C.muted; g.lineWidth = 1.2; const ax = x + bw + 3, bx = x + bw + gap - 3, ay = y + bh / 2; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, ay); g.lineTo(bx - 5, ay - 4); g.moveTo(bx, ay); g.lineTo(bx - 5, ay + 4); g.stroke(); }
        });
      } else {
        const gap = 8, bh = (h - gap * (n - 1)) / n;
        items.forEach((t, i) => { const y = i * (bh + gap); g.strokeStyle = i === n - 1 ? C.accent : C.muted; g.strokeRect(0.5, y + 0.5, w - 1, bh - 1); g.fillStyle = C.ink; g.textAlign = "center"; g.fillText(fitText(g, t, w - 10), w / 2, y + bh / 2); });
      }
    });
  }

  /* ================= demo 1: n-th prime by segmented sieve, with the count curve ================= */
  const KNOWN_P = { 1e3: 7919, 1e4: 104729, 1e5: 1299709, 1e6: 15485863, 1e7: 179424673 };
  function primeDemo(box) {
    const ui = el("div");
    const seg = el("div", { class: "seg", role: "group", "aria-label": "Which prime" });
    const ns = [1e3, 1e4, 1e5, 1e6, 1e7];
    const sup = (k) => "10" + "⁰¹²³⁴⁵⁶⁷⁸⁹"[k];
    const btns = ns.map((n, i) => { const b = el("button", { class: "btn", type: "button", id: "prime-n" + (i + 3), "aria-pressed": "false" }, "n = " + sup(i + 3)); seg.appendChild(b); return b; });
    const row = el("div", { class: "row" }); row.appendChild(seg); ui.appendChild(row);
    const big = el("p", { class: "big", id: "prime-out", "aria-live": "polite" }, "Pick n.");
    const sb = el("div", { class: "stage" }); sb.style.height = "150px";
    const out = el("p", { class: "out", id: "prime-note" });
    const leg = el("ul", { class: "legend" });
    leg.innerHTML = '<li><i style="background:var(--accent)"></i>primes counted so far, π(x)</li><li><i style="background:var(--accent2)"></i>the estimate x / ln x</li>';
    ui.appendChild(big); ui.appendChild(sb); ui.appendChild(leg); ui.appendChild(out);
    box.appendChild(ui);
    let curve = [], target = 0, limit = 1, job = 0;
    const s = stage(sb, (g, w, h, C) => {
      if (!curve.length) { g.fillStyle = C.muted; g.textAlign = "left"; g.fillText("π(x): how many primes are at or below x", 0, h / 2); return; }
      const L = 0, B = 18, T = 8;
      const X = (x) => L + (x / limit) * (w - L - 2), Y = (y) => T + (1 - y / (target * 1.08)) * (h - T - B);
      g.strokeStyle = C.line; g.lineWidth = 1; g.beginPath(); g.moveTo(0, h - B); g.lineTo(w, h - B); g.stroke();
      // estimate
      g.strokeStyle = C.accent2; g.lineWidth = 1.5; g.setLineDash([5, 4]); g.beginPath();
      for (let i = 1; i <= 80; i++) { const x = (i / 80) * limit; const y = x / Math.log(x); i === 1 ? g.moveTo(X(x), Y(y)) : g.lineTo(X(x), Y(y)); }
      g.stroke(); g.setLineDash([]);
      g.strokeStyle = C.accent; g.lineWidth = 2.2; g.beginPath();
      curve.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke();
      const [lx, ly] = curve[curve.length - 1];
      g.fillStyle = C.accent; g.beginPath(); g.arc(X(lx), Y(ly), 3.5, 0, 7); g.fill();
      g.fillStyle = C.muted; g.textAlign = "left"; g.fillText("0", 0, h - 7); g.textAlign = "right"; g.fillText("x = " + fmt(limit), w, h - 7);
    });
    async function run(n, b) {
      const my = ++job;
      btns.forEach((x) => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
      target = n;
      limit = n < 6 ? 15 : Math.ceil(n * (Math.log(n) + Math.log(Math.log(n))));
      curve = [[0, 0]];
      big.textContent = "Sieving…"; out.textContent = "";
      const t0 = performance.now();
      const r = Math.floor(Math.sqrt(limit)) + 1;
      // small primes by plain sieve
      const small = new Uint8Array(r + 1); const base = [];
      for (let i = 2; i <= r; i++) { if (!small[i]) { base.push(i); for (let j = i * i; j <= r; j += i) small[j] = 1; } }
      const SEG = 1 << 17; const mark = new Uint8Array(SEG);
      let count = 0, found = 0, lo = 0, lastYield = performance.now();
      const step = Math.max(1, Math.floor(limit / SEG / 60));
      let segi = 0;
      while (lo <= limit && !found) {
        const hi = Math.min(lo + SEG - 1, limit);
        mark.fill(0);
        for (let k = 0; k < base.length; k++) {
          const p = base[k]; if (p * p > hi) break;
          let st = Math.max(p * p, Math.ceil(lo / p) * p);
          for (let j = st; j <= hi; j += p) mark[j - lo] = 1;
        }
        for (let x = Math.max(lo, 2); x <= hi; x++) {
          if (!mark[x - lo]) { count++; if (count === n) { found = x; break; } }
        }
        if (++segi % step === 0 || found) curve.push([found || hi, count]);
        lo += SEG;
        if (performance.now() - lastYield > 30) { s.paint(); await new Promise((res) => setTimeout(res, 0)); lastYield = performance.now(); if (my !== job) return; }
      }
      const ms = performance.now() - t0;
      s.paint();
      big.textContent = "p(" + fmt(n) + ") = " + fmt(found);
      const ok = KNOWN_P[n] === found;
      out.innerHTML = "";
      out.append("Your browser sieved " + fmt(found) + " numbers in " + fmt(ms, 0) + " ms. ");
      const v = el("b", {}, ok ? "Matches the published table." : "Check failed."); out.appendChild(v);
      box.setAttribute("data-result", String(found));
    }
    btns.forEach((b, i) => b.addEventListener("click", () => run(ns[i], b)));
    // start with the one-millionth prime, small enough to be instant
    run(1e6, btns[3]);
  }

  /* ================= demo 2: P-core / E-core placement toy ================= */
  function schedDemo(box) {
    // 4 fast cores (P) and 8 slow cores (E); a fast core does 1.57x the work per ms (5.16 vs 3.29 GHz).
    const P = 4, E = 8, FAST = 1.57;
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const tasks = [];
    for (let i = 0; i < 26; i++) tasks.push({ id: i, kind: "short", at: Math.floor(rnd() * 40), work: 1 + rnd() * 1.5 });
    for (let i = 0; i < 8; i++) tasks.push({ id: 100 + i, kind: "long", at: Math.floor(rnd() * 6), work: 14 + rnd() * 8 });
    tasks.sort((a, b) => a.at - b.at || a.id - b.id);
    function simulate(policy) {
      const free = new Array(P + E).fill(0); const placed = []; let rr = 0;
      const speed = (c) => (c < P ? FAST : 1);
      tasks.forEach((t) => {
        const idle = []; for (let c = 0; c < P + E; c++) if (free[c] <= t.at) idle.push(c);
        let c;
        if (policy === "same") {
          // any idle core is as good as any other: take the next one in turn
          const order = []; for (let k = 0; k < P + E; k++) order.push((rr + k) % (P + E));
          c = order.find((x) => free[x] <= t.at); if (c == null) c = free.indexOf(Math.min(...free)); rr = (c + 1) % (P + E);
        } else {
          const pick = (list) => list.find((x) => free[x] <= t.at);
          const ps = [0, 1, 2, 3], es = [4, 5, 6, 7, 8, 9, 10, 11];
          c = t.kind === "short" ? (pick(ps) ?? pick(es)) : (pick(es) ?? pick(ps));
          if (c == null) { // nobody idle: earliest finish wins, counting the speed difference
            let best = 0, bestEnd = Infinity;
            for (let k = 0; k < P + E; k++) { const end = free[k] + t.work / speed(k); if (end < bestEnd) { bestEnd = end; best = k; } }
            c = best;
          }
        }
        const start = Math.max(free[c], t.at), end = start + t.work / speed(c);
        free[c] = end; placed.push({ ...t, core: c, start, end });
      });
      const sh = placed.filter((x) => x.kind === "short"), lg = placed.filter((x) => x.kind === "long");
      return { placed, shortWait: sh.reduce((s, x) => s + (x.end - x.at), 0) / sh.length, longEnd: Math.max(...lg.map((x) => x.end)), shortOnP: sh.filter((x) => x.core < P).length, nShort: sh.length };
    }
    const res = { same: simulate("same"), aware: simulate("aware") };
    let mode = "same";
    const row = el("div", { class: "row seg", role: "group", "aria-label": "Placement rule" });
    const b1 = el("button", { class: "btn", type: "button", id: "sched-same", "aria-pressed": "true" }, "Default: any free core");
    const b2 = el("button", { class: "btn", type: "button", id: "sched-aware", "aria-pressed": "false" }, "OPTIMA's idea: short tasks to fast cores");
    row.append(b1, b2); box.appendChild(row);
    const sb = el("div", { class: "stage" }); sb.style.height = "236px"; box.appendChild(sb);
    const leg = el("ul", { class: "legend" });
    leg.innerHTML = '<li><i style="background:var(--accent)"></i>short, interactive task</li><li><i style="background:var(--accent2)"></i>long batch job</li>';
    box.appendChild(leg);
    const out = el("p", { class: "out", id: "sched-out", "aria-live": "polite" }); box.appendChild(out);
    const T_MAX = Math.max(res.same.longEnd, res.aware.longEnd, ...res.same.placed.map((x) => x.end), ...res.aware.placed.map((x) => x.end));
    const s = stage(sb, (g, w, h, C) => {
      const r = res[mode]; const L = 30, lane = (h - 22) / (P + E);
      const X = (t) => L + (t / T_MAX) * (w - L - 2);
      g.font = "12px " + C.font;
      for (let c = 0; c < P + E; c++) {
        const y = c * lane + (c >= P ? 6 : 0);
        g.fillStyle = c < P ? C.ink : C.muted; g.textAlign = "left";
        g.fillText((c < P ? "P" : "E") + (c < P ? c + 1 : c - P + 1), 0, y + lane / 2);
        g.fillStyle = C.line; g.fillRect(L, y + lane / 2 - 0.5, w - L - 2, 1);
      }
      r.placed.forEach((t) => {
        const y = t.core * lane + (t.core >= P ? 6 : 0);
        g.fillStyle = t.kind === "short" ? C.accent : C.accent2;
        g.fillRect(X(t.start), y + 2, Math.max(2, X(t.end) - X(t.start) - 1), lane - 4);
      });
      g.fillStyle = C.muted; g.textAlign = "right"; g.fillText("time", w - 2, h - 8);
    });
    function show() {
      const r = res[mode];
      out.innerHTML = "";
      out.append("Short tasks finish in ");
      out.appendChild(el("b", { id: "sched-short" }, fmt(r.shortWait, 2) + " ms"));
      out.append(" on average (" + r.shortOnP + " of " + r.nShort + " ran on a fast core). The last batch job ends at ");
      out.appendChild(el("b", { id: "sched-long" }, fmt(r.longEnd, 1) + " ms"));
      out.append(".");
      s.paint();
    }
    [b1, b2].forEach((b) => b.addEventListener("click", () => { mode = b === b1 ? "same" : "aware"; b1.setAttribute("aria-pressed", mode === "same"); b2.setAttribute("aria-pressed", mode === "aware"); show(); }));
    box._res = res;
    show();
  }

  /* ================= demo 3: kernel launches per token, one by one vs one CUDA graph ================= */
  function graphDemo(box) {
    // this engine's per-layer kernel list: QKV GEMM, mixer, out-proj, add+norm, gate+up, SwiGLU, down, reduce+add = 8,
    // times 32 layers, plus the LM head and the per-tile argmax = 258 kernels in one decode step.
    const PER_LAYER = 8, LAYERS = 32, TAIL = 2, PER_STEP = PER_LAYER * LAYERS + TAIL;
    const row = el("div", { class: "row" });
    const lab = el("label", { for: "graph-tokens" }); lab.append("Tokens to write ");
    const rng = el("input", { type: "range", id: "graph-tokens", min: "1", max: "1000", step: "1", value: "200" });
    const val = el("b", { id: "graph-tokens-out" }); lab.append(rng, val); row.appendChild(lab); box.appendChild(row);
    const sb = el("div", { class: "stage" }); sb.style.height = "190px"; box.appendChild(sb);
    const out = el("p", { class: "out", id: "graph-out", "aria-live": "polite" }); box.appendChild(out);
    const s = stage(sb, (g, w, h, C) => {
      const n = +rng.value;
      // top: one decode step as ticks, bottom: totals as bars
      const y1 = 26, y2 = 66;
      g.fillStyle = C.muted; g.textAlign = "left"; g.font = "12.5px " + C.font;
      g.fillText("one token, kernel by kernel: " + PER_STEP + " launches", 0, 9);
      const tw = (w - 2) / PER_STEP;
      for (let i = 0; i < PER_STEP; i++) { g.fillStyle = i % PER_LAYER === 0 ? C.ink : C.muted; g.fillRect(1 + i * tw, y1 - 8, Math.max(0.6, tw * 0.55), 16); }
      g.fillStyle = C.muted; g.fillText("one token, one CUDA graph: 1 launch", 0, y2 - 18);
      g.fillStyle = C.accent; g.fillRect(1, y2 - 8, Math.max(3, tw * 0.9), 16);
      const a = PER_STEP * n, b = n, max = a;
      const by = 108, bh = 14;
      g.fillStyle = C.muted; g.fillText("launch calls for " + fmt(n) + " tokens", 0, by - 12);
      g.fillStyle = C.line; g.fillRect(0, by, w, bh); g.fillRect(0, by + bh + 22, w, bh);
      g.fillStyle = C.accent2; g.fillRect(0, by, (a / max) * w, bh);
      g.fillStyle = C.accent; g.fillRect(0, by + bh + 22, Math.max(2, (b / max) * w), bh);
      g.font = "550 12.5px " + C.font; g.textAlign = "right"; g.fillStyle = C.ink;
      g.fillText(fmt(a) + " one by one", w, by + bh + 10);
      g.textAlign = "left"; g.fillText(fmt(b) + " with the graph", 0, by + 2 * bh + 36);
    });
    function upd() {
      const n = +rng.value; val.textContent = fmt(n);
      out.innerHTML = "";
      out.append("Kernel by kernel the CPU makes ");
      out.appendChild(el("b", { id: "graph-a" }, fmt(PER_STEP * n)));
      out.append(" launch calls; with the graph it makes ");
      out.appendChild(el("b", { id: "graph-b" }, fmt(n)));
      out.append(". Measured at 32 users: replaying the graph took 29.85 ms per step against 30.01 ms for the same kernels summed.");
      s.paint();
    }
    rng.addEventListener("input", upd); upd();
  }

  /* ================= demo 4: syscalls per batch, epoll vs io_uring ================= */
  function uringDemo(box) {
    // Model: k requests are ready per loop. epoll: 1 epoll_wait + read + write per request.
    // io_uring with multishot recv and batched submission: 1 io_uring_enter per loop.
    const row = el("div", { class: "row" });
    const lab = el("label", { for: "uring-k" }); lab.append("Requests ready per loop ");
    const rng = el("input", { type: "range", id: "uring-k", min: "1", max: "64", step: "1", value: "16" });
    const val = el("b", { id: "uring-k-out" }); lab.append(rng, val); row.appendChild(lab);
    const go = el("button", { class: "btn", type: "button", id: "uring-run" }, "Serve 1,000 requests");
    row.appendChild(go); box.appendChild(row);
    const sb = el("div", { class: "stage" }); sb.style.height = "150px"; box.appendChild(sb);
    const out = el("p", { class: "out", id: "uring-out", "aria-live": "polite" }); box.appendChild(out);
    const TOTAL = 1000; let served = TOTAL, raf = 0;
    const counts = (k, n) => { const loops = Math.ceil(n / k); return { ep: loops + 2 * n, ur: loops }; };
    const s = stage(sb, (g, w, h, C) => {
      const k = +rng.value, c = counts(k, served), max = counts(1, TOTAL).ep;
      const rowsY = [30, 96];
      [["epoll: wait, then read and write each socket", c.ep, C.accent2], ["io_uring: one enter per loop", c.ur, C.accent]].forEach(([t, v, col], i) => {
        const y = rowsY[i];
        g.fillStyle = C.muted; g.textAlign = "left"; g.font = "12.5px " + C.font; g.fillText(t, 0, y - 14);
        g.fillStyle = C.line; g.fillRect(0, y, w, 16);
        g.fillStyle = col; g.fillRect(0, y, Math.max(2, (v / max) * w), 16);
        g.fillStyle = C.ink; g.font = "550 12.5px " + C.font; g.textAlign = "left";
        const tx = Math.min(Math.max(2, (v / max) * w) + 6, w - 70); g.fillText(fmt(v) + " syscalls", tx, y + 30);
      });
      g.fillStyle = C.muted; g.textAlign = "right"; g.font = "12.5px " + C.font; g.fillText(fmt(served) + " / " + fmt(TOTAL) + " served", w, 9);
    });
    function text() {
      const k = +rng.value, c = counts(k, TOTAL);
      out.innerHTML = "";
      out.append("For 1,000 requests at " + k + " per loop: epoll needs ");
      out.appendChild(el("b", { id: "uring-ep" }, fmt(c.ep)));
      out.append(" system calls, io_uring needs ");
      out.appendChild(el("b", { id: "uring-ur" }, fmt(c.ur)));
      out.append(". Each one is a trip into the kernel and back.");
    }
    function upd() { val.textContent = rng.value; cancelAnimationFrame(raf); served = TOTAL; text(); s.paint(); }
    go.addEventListener("click", () => {
      cancelAnimationFrame(raf);
      if (reduce) { served = TOTAL; s.paint(); return; }
      served = 0; const t0 = performance.now();
      const tick = (now) => { served = Math.min(TOTAL, Math.round(((now - t0) / 1600) * TOTAL)); s.paint(); if (served < TOTAL) raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
    });
    rng.addEventListener("input", upd); upd();
  }

  /* ================= demo 5: x402 handshake stepper ================= */
  function x402Demo(box) {
    const steps = [
      { from: 0, to: 1, t: "GET /tool", d: "The agent calls a paid tool like any other URL." },
      { from: 1, to: 0, t: "402 Payment Required", d: "The server answers with the price: a tenth of a cent.", acc: 1 },
      { from: 0, to: 1, t: "retry + signed payment", d: "The agent signs a two-transaction group and sends it back. Nothing is broadcast yet." },
      { from: 1, to: 2, t: "simulate", d: "The server checks the payment by simulating it against an Algorand node." },
      { self: 1, t: "run the tool", d: "Only now does the tool run." },
      { from: 1, to: 2, t: "submit group", d: "The tool worked, so the payment goes on chain.", ok: 1, fail: { self: 1, t: "release reservation", d: "The tool failed, so the payment is dropped. No transaction ever exists." } },
      { from: 1, to: 0, t: "200 + result", d: "The agent gets its answer and a receipt.", ok: 1, fail: { from: 1, to: 0, t: "error, not charged", d: "The agent gets the error and keeps its money." } },
    ];
    let i = 0, fail = false;
    const row = el("div", { class: "row" });
    const back = el("button", { class: "btn", type: "button", id: "x402-back" }, "Back");
    const next = el("button", { class: "btn", type: "button", id: "x402-next" }, "Next step");
    const tog = el("button", { class: "btn", type: "button", id: "x402-fail", "aria-pressed": "false" }, "Make the tool fail");
    row.append(back, next, tog); box.appendChild(row);
    const sb = el("div", { class: "stage" }); sb.style.height = "250px"; box.appendChild(sb);
    const out = el("p", { class: "out", id: "x402-out", "aria-live": "polite" }); box.appendChild(out);
    const names = ["Agent", "Tool server", "Algorand"];
    const cur = () => steps.map((s, k) => (k >= 5 && fail ? s.fail : s));
    const s = stage(sb, (g, w, h, C) => {
      const xs = [16, w / 2, w - 16].map((x, k) => (k === 0 ? Math.max(30, w * 0.1) : k === 2 ? Math.min(w - 30, w * 0.9) : x));
      g.textAlign = "center"; g.font = "550 12.5px " + C.font;
      names.forEach((n, k) => { g.fillStyle = C.ink; g.fillText(n, Math.min(Math.max(xs[k], g.measureText(n).width / 2), w - g.measureText(n).width / 2), 9); g.strokeStyle = C.line; g.lineWidth = 1; g.beginPath(); g.moveTo(xs[k], 22); g.lineTo(xs[k], h - 4); g.stroke(); });
      const list = cur(), dy = (h - 40) / list.length;
      list.forEach((st, k) => {
        if (k >= i) return;
        const y = 38 + k * dy, col = k === i - 1 ? (st.acc ? C.accent : st.ok ? C.good : (fail && k >= 5) ? C.accent : C.ink) : C.muted;
        g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 1.5; g.font = "12.5px " + C.font;
        if (st.self != null) {
          const x = xs[st.self]; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill();
          g.textAlign = "left"; g.fillText(st.t, x + 10, y);
          return;
        }
        const a = xs[st.from], b = xs[st.to], d = b > a ? -1 : 1;
        g.beginPath(); g.moveTo(a, y); g.lineTo(b, y); g.moveTo(b, y); g.lineTo(b + d * 7, y - 4); g.moveTo(b, y); g.lineTo(b + d * 7, y + 4); g.stroke();
        g.textAlign = "center"; const mid = (a + b) / 2; const tt = fitText(g, st.t, Math.abs(b - a) - 8);
        const tw = g.measureText(tt).width + 10; g.fillStyle = C.panel; g.fillRect(mid - tw / 2, y - 16, tw, 13); g.fillStyle = col; g.fillText(tt, mid, y - 9);
      });
    });
    function upd() {
      const list = cur();
      back.disabled = i === 0; next.textContent = i >= list.length ? "Start over" : "Next step";
      out.textContent = i === 0 ? "Seven messages, one rule: the payment only exists if the tool worked." : list[i - 1].d;
      box.setAttribute("data-step", String(i));
      s.paint();
    }
    next.addEventListener("click", () => { i = i >= steps.length ? 0 : i + 1; upd(); });
    back.addEventListener("click", () => { i = Math.max(0, i - 1); upd(); });
    tog.addEventListener("click", () => { fail = !fail; tog.setAttribute("aria-pressed", String(fail)); upd(); });
    upd();
  }

  /* ================= demo 6: escape velocity, small (RK4 from v2) ================= */
  function escapeDemo(box) {
    const GM = 6.674e-11 * 5.972e24, R = 6.371e6, YEAR = 365.25 * 86400, T_END = 2000 * YEAR;
    const VESC = Math.sqrt(2 * GM / R);
    let st, samples, v0 = 11286, raf = 0;
    const acc = (r) => -GM / (r * r);
    function reset(v) { v0 = v; st = { r: R, v: v0, t: 0, landed: false, peak: R }; samples = [[1, v0]]; }
    function stepTo(T) {
      let { r, v, t } = st; let next = samples[samples.length - 1][0] * 1.02;
      while (t < T && !st.landed) {
        let dt = 1e-3 * Math.min(r / Math.max(Math.abs(v), 1e-9), Math.sqrt(r * r * r / GM)); if (dt > T - t) dt = T - t;
        const k1r = v, k1v = acc(r), k2r = v + 0.5 * dt * k1v, k2v = acc(r + 0.5 * dt * k1r), k3r = v + 0.5 * dt * k2v, k3v = acc(r + 0.5 * dt * k2r), k4r = v + dt * k3v, k4v = acc(r + dt * k3r);
        r += dt / 6 * (k1r + 2 * k2r + 2 * k3r + k4r); v += dt / 6 * (k1v + 2 * k2v + 2 * k3v + k4v); t += dt;
        if (r > st.peak) st.peak = r;
        if (r <= R) { r = R; st.landed = true; }
        if (t >= next || st.landed) { samples.push([t, v]); next = t * 1.02; }
      }
      st.r = r; st.v = v; st.t = t;
    }
    reset(11286);
    const row = el("div", { class: "row" });
    const b1 = el("button", { class: "btn", type: "button", id: "esc-his", "aria-pressed": "true" }, "Launch at 11,286 m/s");
    const b2 = el("button", { class: "btn", type: "button", id: "esc-low", "aria-pressed": "false" }, "Try 11,000 m/s");
    row.append(b1, b2); box.appendChild(row);
    const sb = el("div", { class: "stage" }); box.appendChild(sb);
    const out = el("p", { class: "out", id: "esc-out", "aria-live": "polite" }); box.appendChild(out);
    const tt = [[1, "1 s"], [3600, "1 h"], [86400 * 30, "1 mo"], [YEAR * 10, "10 yr"], [T_END, "2,000 yr"]];
    const s = stage(sb, (g, w, h, C) => {
      const L = 0, B = 18, T = 8, x1 = Math.log10(T_END);
      const X = (t) => L + Math.log10(Math.max(t, 1)) / x1 * (w - L - 4);
      const vmax = 12800, vmin = v0 < VESC ? -vmax * 0.6 : -800;
      const Y = (v) => T + (vmax - v) / (vmax - vmin) * (h - T - B);
      g.strokeStyle = C.line; g.lineWidth = 1; g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(w, Y(0)); g.stroke();
      g.fillStyle = C.muted; g.font = "12px " + C.font;
      tt.forEach(([t, lab], k) => { if (w < 380 && (k === 1 || k === 3)) return; g.textAlign = k === 0 ? "left" : k === tt.length - 1 ? "right" : "center"; g.fillText(lab, X(t), h - 7); });
      g.textAlign = "left"; g.fillText("speed", 0, 8); g.fillText("0", w - 10, Y(0) - 8);
      const vinf2 = v0 * v0 - VESC * VESC;
      if (vinf2 > 0) { const vi = Math.sqrt(vinf2); g.strokeStyle = C.accent2; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(0, Y(vi)); g.lineTo(w, Y(vi)); g.stroke(); g.setLineDash([]); g.fillStyle = C.accent2; g.textAlign = "right"; g.fillText("never below " + fmt(vi) + " m/s", w, Y(vi) - 10); }
      g.strokeStyle = C.ink; g.lineWidth = 2; g.beginPath();
      samples.forEach(([t, v], k) => (k ? g.lineTo(X(t), Y(v)) : g.moveTo(X(t), Y(v)))); g.stroke();
      g.fillStyle = C.accent; g.beginPath(); g.arc(X(Math.max(st.t, 1)), Y(st.v), 4, 0, 7); g.fill();
    });
    function say() {
      out.innerHTML = "";
      if (st.landed) { out.append("Below escape speed it comes back: down again after " + fmt(st.t / 86400, 1) + " days."); return; }
      out.append("After " + fmt(st.t / YEAR, 0) + " years: still moving out at ");
      out.appendChild(el("b", { id: "esc-v" }, fmt(st.v) + " m/s"));
      out.append(st.t >= T_END - 1 ? " in this rebuild (textbook constants; my original run said 1,476), slowing by " + (GM / (st.r * st.r)).toExponential(1).replace("e-", "×10⁻").replace(/(\d+)$/, (m) => m.replace(/\d/g, (c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[+c])) + " m/s² and never stopping." : ".");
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
    reset(11286);
    // start when the panel scrolls into view (not before), so the one motion is seen
    if ("IntersectionObserver" in window && !reduce) {
      const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); launch(11286, b1); } }, { threshold: 0.4 });
      io.observe(box);
    } else launch(11286, b1);
    s.paint(); say();
  }

  /* ================= demo 7: the weight-read floor, shared by many users ================= */
  function floorDemo(box) {
    // Measured (copy.json / engine benchmark report): 1 user 70.8 tok/s, 16 users 934, 32 users 1,340.
    // Step time = users / throughput. Between those three points the step time is interpolated linearly.
    const M = [[1, 1000 / 70.8], [16, 16000 / 934], [32, 32000 / 1340]];
    const stepAt = (u) => { for (let k = 0; k < M.length - 1; k++) { const [a, ta] = M[k], [b, tb] = M[k + 1]; if (u <= b) return ta + (tb - ta) * (u - a) / (b - a); } return M[M.length - 1][1]; };
    const row = el("div", { class: "row" });
    const lab = el("label", { for: "floor-users" }); lab.append("Users sharing one step ");
    const rng = el("input", { type: "range", id: "floor-users", min: "1", max: "32", step: "1", value: "16" });
    const val = el("b", { id: "floor-users-out" }); lab.append(rng, val); row.appendChild(lab); box.appendChild(row);
    const sb = el("div", { class: "stage" }); sb.style.height = "190px"; box.appendChild(sb);
    const leg = el("ul", { class: "legend" });
    leg.innerHTML = '<li><i style="background:var(--accent)"></i>tokens per second, all users</li><li><i style="background:var(--accent2)"></i>if each step cost only the 1-user step</li>';
    box.appendChild(leg);
    const out = el("p", { class: "out", id: "floor-out", "aria-live": "polite" }); box.appendChild(out);
    const s = stage(sb, (g, w, h, C) => {
      const u = +rng.value, L = 40, B = 20, T = 10, Rt = 8, ymax = 2400;
      const X = (x) => L + (x - 1) / 31 * (w - L - Rt), Y = (y) => T + (1 - y / ymax) * (h - T - B);
      g.font = "12px " + C.font; g.fillStyle = C.muted; g.textAlign = "right";
      [0, 1000, 2000].forEach((v) => { g.fillText(v ? fmt(v) : "0", L - 6, Y(v)); g.strokeStyle = C.line; g.lineWidth = 1; g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(w - Rt, Y(v)); g.stroke(); });
      g.textAlign = "center"; [1, 8, 16, 24, 32].forEach((x) => g.fillText(String(x), X(x), h - 7));
      g.strokeStyle = C.accent2; g.setLineDash([5, 4]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(1), Y(70.8)); g.lineTo(X(32), Y(32 * 70.8)); g.stroke(); g.setLineDash([]);
      g.strokeStyle = C.accent; g.lineWidth = 2.2; g.beginPath();
      for (let x = 1; x <= 32; x++) { const y = x * 1000 / stepAt(x); x === 1 ? g.moveTo(X(x), Y(y)) : g.lineTo(X(x), Y(y)); } g.stroke();
      M.forEach(([x, t]) => { g.fillStyle = C.accent; g.beginPath(); g.arc(X(x), Y(x * 1000 / t), 4, 0, 7); g.fill(); });
      g.strokeStyle = C.ink; g.lineWidth = 1; g.beginPath(); g.moveTo(X(u), T); g.lineTo(X(u), h - B); g.stroke();
      g.fillStyle = C.ink; g.beginPath(); g.arc(X(u), Y(u * 1000 / stepAt(u)), 3, 0, 7); g.fill();
    });
    function upd() {
      const u = +rng.value, t = stepAt(u), measured = M.find((m) => m[0] === u);
      val.textContent = String(u);
      out.innerHTML = "";
      out.append("One step reads the weights once and takes ");
      out.appendChild(el("b", { id: "floor-step" }, fmt(t, 1) + " ms"));
      out.append(", giving " + u + (u === 1 ? " token" : " tokens") + " at once: ");
      out.appendChild(el("b", { id: "floor-tps" }, fmt(u * 1000 / t, u === 1 ? 1 : 0) + " tok/s"));
      out.append(measured ? " (measured)." : " (between measured points).");
      s.paint();
    }
    rng.addEventListener("input", upd); upd();
  }

  /* ================= demo 8: two kinds of doubt (semantic vs lexical entropy) ================= */
  function entropyDemo(box) {
    const TH = 0.40;
    const cases = {
      words: { name: "The dog was ___", groups: [["big", "large", "huge"]], probs: (p) => [[p, (1 - p) * 0.64, (1 - p) * 0.36]] },
      facts: { name: "The capital of France is ___", groups: [["Paris"], ["Lyon"]], probs: (p) => [[p], [1 - p]] },
    };
    let cur = "facts";
    const row = el("div", { class: "row seg", role: "group", "aria-label": "Example" });
    const b1 = el("button", { class: "btn", type: "button", id: "ent-words", "aria-pressed": "false" }, "Synonyms");
    const b2 = el("button", { class: "btn", type: "button", id: "ent-facts", "aria-pressed": "true" }, "Two different answers");
    row.append(b1, b2); box.appendChild(row);
    const row2 = el("div", { class: "row" });
    const lab = el("label", { for: "ent-p" }); lab.append("Probability of the first candidate ");
    const rng = el("input", { type: "range", id: "ent-p", min: "0.40", max: "0.99", step: "0.01", value: "0.55" });
    const val = el("b"); lab.append(rng, val); row2.appendChild(lab); box.appendChild(row2);
    const sb = el("div", { class: "stage" }); sb.style.height = "170px"; box.appendChild(sb);
    const out = el("p", { class: "out", id: "ent-out", "aria-live": "polite" }); box.appendChild(out);
    const H = (ps) => -ps.reduce((a, p) => a + (p > 0 ? p * Math.log(p) : 0), 0);
    function calc() {
      const c = cases[cur], ps = c.probs(+rng.value), flat = ps.flat(), tot = H(flat), between = H(ps.map((g) => g.reduce((a, b) => a + b, 0)));
      return { c, ps, tot, between, within: tot - between };
    }
    const s = stage(sb, (g, w, h, C) => {
      const r = calc(); g.font = "12.5px " + C.font;
      // candidates as chips, grouped by meaning
      let x = 0; const y = 14;
      g.textAlign = "left"; g.fillStyle = C.muted; g.fillText(r.c.name, 0, y);
      r.c.groups.forEach((grp, gi) => {
        const gx = x;
        grp.forEach((wd, k) => { const t = wd + " " + Math.round(r.ps[gi][k] * 100) + "%"; const tw = g.measureText(t).width + 14; g.fillStyle = C.panel2; g.fillRect(x, 30, tw, 24); g.fillStyle = C.ink; g.fillText(t, x + 7, 42); x += tw + 4; });
        g.strokeStyle = gi ? C.accent2 : C.accent; g.lineWidth = 1.5; g.strokeRect(gx - 3 + 0.5, 27 + 0.5, x - gx + 2, 30); x += 14;
      });
      const max = 1.2, bx = 120, bw = w - bx - 50;
      const X = (v) => bx + Math.min(v, max) / max * bw;
      [["Doubt about wording", r.within, C.accent2], ["Doubt about meaning", r.between, C.accent]].forEach(([t, v, col], i) => {
        const yy = 86 + i * 34; g.fillStyle = C.muted; g.textAlign = "left"; g.fillText(fitText(g, t, bx - 8), 0, yy + 7);
        g.fillStyle = C.line; g.fillRect(bx, yy, bw, 14); g.fillStyle = col; g.fillRect(bx, yy, Math.max(1, X(v) - bx), 14);
        g.fillStyle = C.ink; g.font = "550 12.5px " + C.font; g.fillText(v.toFixed(2), X(v) + 6 > w - 40 ? w - 40 : X(v) + 6, yy + 7); g.font = "12.5px " + C.font;
      });
      const tx = X(TH); g.strokeStyle = C.ink; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(tx, 76); g.lineTo(tx, 158); g.stroke(); g.setLineDash([]);
      g.fillStyle = C.ink; g.textAlign = "center"; g.fillText("0.40", tx, h - 6);
    });
    function upd() {
      val.textContent = Math.round(+rng.value * 100) + "%";
      const r = calc();
      out.innerHTML = "";
      out.append("Entropy in nats: wording " + r.within.toFixed(2) + ", meaning " + r.between.toFixed(2) + ". ");
      out.appendChild(el("b", { id: "ent-verdict" }, r.between > TH ? "Above 0.40: pause and retrieve evidence." : "Below 0.40: keep writing, no retrieval."));
      box.setAttribute("data-between", r.between.toFixed(3));
      s.paint();
    }
    [b1, b2].forEach((b) => b.addEventListener("click", () => { cur = b === b1 ? "words" : "facts"; b1.setAttribute("aria-pressed", String(cur === "words")); b2.setAttribute("aria-pressed", String(cur === "facts")); upd(); }));
    rng.addEventListener("input", upd); upd();
  }

  /* ================= demo 9: one sieve window, crossed out prime by prime ================= */
  function sieveWinDemo(box) {
    const W = 120;
    let lo = 1000, base = [], k = 0, crossed = new Map();
    const isPrime = (n) => { if (n < 2) return false; for (let d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; };
    function reset() {
      base = []; for (let p = 2; p * p <= lo + W - 1; p++) if (isPrime(p)) base.push(p);
      k = 0; crossed = new Map();
    }
    const row = el("div", { class: "row" });
    const step = el("button", { class: "btn", type: "button", id: "sw-step" }, "Cross out the next prime");
    const all = el("button", { class: "btn", type: "button", id: "sw-all" }, "Finish this window");
    const nxt = el("button", { class: "btn", type: "button", id: "sw-next" }, "Slide to the next window");
    row.append(step, all, nxt); box.appendChild(row);
    const sb = el("div", { class: "stage" }); sb.style.height = "230px"; box.appendChild(sb);
    const leg = el("ul", { class: "legend" });
    leg.innerHTML = '<li><i style="background:var(--accent)"></i>still standing</li><li><i style="background:var(--accent2)"></i>just crossed out</li><li><i style="background:var(--line)"></i>crossed out earlier</li>';
    box.appendChild(leg);
    const out = el("p", { class: "out", id: "sw-out", "aria-live": "polite" }); box.appendChild(out);
    const s = stage(sb, (g, w, h, C) => {
      const cols = w < 520 ? 10 : 20, rows = W / cols, cw = w / cols, ch = h / rows;
      const last = k ? base[k - 1] : 0;
      g.textAlign = "center"; g.font = (cw < 34 ? "11px " : "12.5px ") + C.font;
      for (let i = 0; i < W; i++) {
        const n = lo + i, x = (i % cols) * cw, y = Math.floor(i / cols) * ch, by = crossed.get(n);
        g.fillStyle = by ? (by === last ? C.accent2 : C.line) : C.panel2;
        g.fillRect(x + 1, y + 1, cw - 2, ch - 2);
        g.fillStyle = by ? (by === last ? C.paper : C.muted) : (k === base.length ? C.accent : C.ink);
        if (!by && k === base.length) g.font = "600 " + (cw < 34 ? "11px " : "12.5px ") + C.font; else g.font = (cw < 34 ? "11px " : "12.5px ") + C.font;
        g.fillText(cw < 30 ? String(n).slice(-3) : String(n), x + cw / 2, y + ch / 2);
      }
    });
    function say() {
      const left = W - crossed.size;
      out.innerHTML = "";
      out.append("Window " + fmt(lo) + " to " + fmt(lo + W - 1) + ". ");
      if (k === 0) out.append("Only primes up to √" + fmt(lo + W - 1) + " ≈ " + Math.floor(Math.sqrt(lo + W - 1)) + " are needed: " + base.length + " of them.");
      else if (k < base.length) out.append("Crossed out multiples of " + base.slice(0, k).join(", ") + ". " + left + " numbers still standing.");
      else { const truth = Array.from({ length: W }, (_, i) => lo + i).filter(isPrime).length; out.appendChild(el("b", { id: "sw-count" }, left + " primes")); out.append(" in this window" + (truth === left ? ", the same as checking each number by trial division." : " (mismatch!).")); }
      step.disabled = all.disabled = k >= base.length;
      s.paint();
    }
    function cross() { const p = base[k++]; for (let m = Math.max(p * p, Math.ceil(lo / p) * p); m < lo + W; m += p) if (!crossed.has(m)) crossed.set(m, p); }
    step.addEventListener("click", () => { if (k < base.length) cross(); say(); });
    all.addEventListener("click", () => { while (k < base.length) cross(); say(); });
    nxt.addEventListener("click", () => { lo += W; reset(); say(); });
    reset(); say();
  }

  /* copy buttons for reproduce commands */
  document.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", async () => {
    const t = document.getElementById(b.dataset.copy); if (!t) return;
    try { await navigator.clipboard.writeText(t.textContent); b.textContent = "Copied"; } catch (e) { b.textContent = "Select and copy"; }
    setTimeout(() => (b.textContent = "Copy"), 1800);
  }));

  const DEMOS = { prime: primeDemo, sched: schedDemo, graph: graphDemo, uring: uringDemo, x402: x402Demo, escape: escapeDemo, floor: floorDemo, entropy: entropyDemo, sievewin: sieveWinDemo };
  document.querySelectorAll("[data-demo]").forEach((b) => { const f = DEMOS[b.getAttribute("data-demo")]; if (f) { try { f(b); } catch (e) { console.warn("demo", e); } } });
  document.querySelectorAll("[data-chart]").forEach(chart);
  document.querySelectorAll("[data-glyph='handshake']").forEach(handshakeGlyph);
  document.querySelectorAll("[data-flow]").forEach(flowGlyph);

  /* ================= archive: filter by tag and year, open from #slug ================= */
  const rows = document.querySelectorAll(".rows > li[data-tags]");
  if (rows.length) {
    let tag = "all", year = "all";
    const apply = () => {
      let shown = 0;
      rows.forEach((r) => { const ok = (tag === "all" || r.dataset.tags.split(" ").includes(tag)) && (year === "all" || r.dataset.year === year); r.hidden = !ok; if (ok) shown++; });
      document.querySelectorAll(".yearblock").forEach((b) => { b.hidden = !b.querySelector(".rows > li:not([hidden])"); });
      const c = document.getElementById("arc-count"); if (c) c.textContent = shown + (shown === 1 ? " entry" : " entries");
    };
    document.querySelectorAll("[data-filter-tag]").forEach((b) => b.addEventListener("click", () => { tag = b.dataset.filterTag; document.querySelectorAll("[data-filter-tag]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); apply(); }));
    document.querySelectorAll("[data-filter-year]").forEach((b) => b.addEventListener("click", () => { year = b.dataset.filterYear; document.querySelectorAll("[data-filter-year]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); apply(); }));
    const open = () => {
      const id = decodeURIComponent(location.hash.slice(1)); if (!/^[A-Za-z0-9-]+$/.test(id)) return;
      const t = document.getElementById(id); if (!t) return;
      if (t.hidden) { tag = "all"; year = "all"; document.querySelectorAll("[data-filter-tag='all'],[data-filter-year='all']").forEach((x) => x.click()); }
      const d = t.querySelector("details"); if (d) d.open = true;
      t.scrollIntoView({ block: "start" });
    };
    window.addEventListener("hashchange", open); open(); apply();
  }
}
