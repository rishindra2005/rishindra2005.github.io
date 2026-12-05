{
  /* ---------------- escape-velocity simulation ----------------
     One body launched straight up from Earth's surface, no air, no Sun, no Moon.
     a = -GM / r^2, integrated with classical RK4 and an adaptive step:
     dt = eta * min(r/|v|, sqrt(r^3/GM)), so steps stay small near the ground and near the top of a fall-back arc. */
  const cfgEl = document.getElementById("sim-config");
  let cfg = { G: 6.674e-11, M: 5.972e24, R: 6.371e6, v0: 11286, mark_years: 2000 };
  try { if (cfgEl) cfg = Object.assign(cfg, JSON.parse(cfgEl.textContent)); } catch (e) { /* keep defaults */ }

  const GM = cfg.G * cfg.M, R = cfg.R;
  const YEAR = 365.25 * 86400;
  const T_END = 1e4 * YEAR;              // plot horizon: 10,000 years
  const ETA = 1e-3;
  const VESC = Math.sqrt(2 * GM / R);

  const $ = (id) => document.getElementById(id);
  const canvas = $("sim-canvas"), strip = $("sim-strip");
  const speedIn = $("sim-speed"), rateIn = $("sim-rate");
  const speedOut = $("sim-speed-out"), rateOut = $("sim-rate-out");
  const out = { t: $("ro-time"), v: $("ro-v"), r: $("ro-r"), a: $("ro-a") };
  const statusEl = $("sim-status");
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let st, samples, running = false, raf = 0, lastFrame = 0, v0 = cfg.v0, peakR = R;

  const fmt = (x, d = 0) => x.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
  function fmtTime(s) {
    if (s < 60) return fmt(s, 0) + " s";
    if (s < 3600) return fmt(s / 60, 1) + " min";
    if (s < 86400) return fmt(s / 3600, 1) + " h";
    if (s < YEAR) return fmt(s / 86400, 1) + " days";
    return fmt(s / YEAR, s < 10 * YEAR ? 2 : 0) + " years";
  }
  function fmtDist(m) {
    const h = m - R;
    if (m < 1.496e10) return fmt(h / 1000, 0) + " km up";
    return fmt(m / 1.496e11, m < 1.496e13 ? 2 : 0) + " AU";
  }
  function sci(x) {
    if (x === 0) return "0";
    const e = Math.floor(Math.log10(Math.abs(x))), m = x / Math.pow(10, e);
    if (e > -3 && e < 4) return fmt(x, 3 - Math.max(0, e));
    return m.toFixed(2) + "×10" + String(e).replace("-", "⁻").replace(/\d/g, (c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[+c]);
  }
  function rateFromSlider(x) { return Math.pow(10, +x); }            // simulated seconds per real second
  function rateLabel(r) {
    if (r < 86400) return fmt(r / 3600, r < 36000 ? 1 : 0) + " hours per second";
    if (r < YEAR) return fmt(r / 86400, r < 864000 ? 1 : 0) + " days per second";
    return fmt(r / YEAR, r < 10 * YEAR ? 1 : 0) + " years per second";
  }

  function reset() {
    v0 = +speedIn.value;
    st = { r: R, v: v0, t: 0, landed: false };
    samples = [[1, v0]];
    peakR = R;
    paint();
  }
  const acc = (r) => -GM / (r * r);
  function stepTo(T) {
    let { r, v, t } = st;
    let next = samples.length ? samples[samples.length - 1][0] * 1.015 : 1;
    while (t < T && !st.landed) {
      let dt = ETA * Math.min(r / Math.max(Math.abs(v), 1e-9), Math.sqrt(r * r * r / GM));
      if (dt > T - t) dt = T - t;
      const k1r = v, k1v = acc(r);
      const k2r = v + 0.5 * dt * k1v, k2v = acc(r + 0.5 * dt * k1r);
      const k3r = v + 0.5 * dt * k2v, k3v = acc(r + 0.5 * dt * k2r);
      const k4r = v + dt * k3v, k4v = acc(r + dt * k3r);
      r += dt / 6 * (k1r + 2 * k2r + 2 * k3r + k4r);
      v += dt / 6 * (k1v + 2 * k2v + 2 * k3v + k4v);
      t += dt;
      if (r > peakR) peakR = r;
      if (r <= R) { const E0 = 0.5 * v * v - GM / r; v = -Math.sqrt(Math.max(0, 2 * (E0 + GM / R))); r = R; st.landed = true; }
      if (t >= next || st.landed) { samples.push([t, v]); next = t * 1.015; }
    }
    st.r = r; st.v = v; st.t = t;
  }

  /* drawing */
  function sizeCanvas(c) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = c.clientWidth, h = c.clientHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return [g, w, h];
  }
  const CHALK = "#EEF1E8", DIM = "rgba(238,241,232,.55)", FAINT = "rgba(238,241,232,.16)", YEL = "#F1D36B", PINK = "#F2A6A0";
  const FONT = "14px 'Public Sans', system-ui, sans-serif";
  const tTicks = [[1, "1 s"], [60, "1 min"], [3600, "1 h"], [86400, "1 day"], [30 * 86400, "1 month"], [YEAR, "1 yr"], [10 * YEAR, "10"], [100 * YEAR, "100"], [1000 * YEAR, ""], [1e4 * YEAR, "10,000 yr"]];

  function paint() {
    if (!canvas) return;
    const [g, w, h] = sizeCanvas(canvas);
    g.clearRect(0, 0, w, h);
    const narrow = w < 520;
    const L = narrow ? 48 : 76, Rt = 14, T = 34, B = 34;
    const x0 = 0, x1 = Math.log10(T_END);
    const X = (t) => L + (Math.log10(Math.max(t, 1)) - x0) / (x1 - x0) * (w - L - Rt);
    const vmax = Math.max(v0, 1000);
    const vmin = v0 < VESC ? -vmax : -0.3 * vmax;          // room below zero only when it will fall back
    const Y = (v) => T + (vmax - v) / (vmax - vmin) * (h - T - B);
    g.font = FONT; g.lineWidth = 1;
    // grid
    g.fillStyle = DIM; g.textAlign = "center"; g.textBaseline = "top";
    tTicks.forEach(([t, lab0], i) => {
      let lab = lab0;
      if (narrow && ![0, 2, 4, 9].includes(i)) { g.strokeStyle = FAINT; g.beginPath(); g.moveTo(X(t), T); g.lineTo(X(t), h - B); g.stroke(); return; }
      if (narrow && i === 6) lab = "10 yr";
      const x = X(t); g.strokeStyle = FAINT; g.beginPath(); g.moveTo(x, T); g.lineTo(x, h - B); g.stroke();
      g.textAlign = i === 0 ? "left" : i === tTicks.length - 1 ? "right" : "center";
      g.fillText(lab, i === 0 ? x : x, h - B + 8);
    });
    g.textAlign = "right"; g.textBaseline = "middle";
    [vmax, 0].concat(vmin === -vmax ? [-vmax] : []).forEach((v) => {
      g.strokeStyle = v === 0 ? DIM : FAINT; g.setLineDash(v === 0 ? [] : [2, 4]);
      g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(w - Rt, Y(v)); g.stroke(); g.setLineDash([]);
      g.fillStyle = DIM; g.fillText(v === 0 ? "0" : (v < 0 ? "\u2212" : "") + fmt(Math.abs(v) / 1000, 1) + (narrow ? "" : " km/s"), L - 8, Y(v));
    });
    // the speed it can never fall below (energy: v_inf^2 = v0^2 - 2GM/R)
    const vinf2 = v0 * v0 - VESC * VESC;
    if (vinf2 > 0) {
      const vi = Math.sqrt(vinf2);
      g.strokeStyle = YEL; g.setLineDash([6, 5]); g.beginPath(); g.moveTo(L, Y(vi)); g.lineTo(w - Rt, Y(vi)); g.stroke(); g.setLineDash([]);
      g.fillStyle = YEL; g.textAlign = "left"; g.textBaseline = "bottom";
      g.fillText("floor: " + fmt(vi, 0) + " m/s", L + 6, Y(vi) - 4);
    }
    // the curve
    g.strokeStyle = CHALK; g.lineWidth = 2.2; g.lineJoin = "round"; g.beginPath();
    samples.forEach(([t, v], i) => { const x = X(t), y = Y(v); i ? g.lineTo(x, y) : g.moveTo(x, y); });
    if (st.t > 1) g.lineTo(X(st.t), Y(st.v));
    g.stroke();
    // head
    g.fillStyle = st.v >= 0 ? YEL : PINK; g.beginPath(); g.arc(X(Math.max(st.t, 1)), Y(st.v), 4.5, 0, 7); g.fill();
    // axis captions
    g.fillStyle = DIM; g.textAlign = "left"; g.textBaseline = "top";
    g.fillText(narrow ? "speed" : "speed, away from Earth", 8, 9);
    g.textAlign = "right"; g.fillText(narrow ? "time, log scale" : "time since launch, log scale", w - Rt, 9);
    paintStrip();
    readouts();
  }

  const marks = [[3.844e8, "Moon"], [1.496e11, "Sun"], [7.78e11, "Jupiter"], [4.5e12, "Neptune"], [1.496e14, "1,000 AU"]];
  function paintStrip() {
    if (!strip) return;
    const [g, w, h] = sizeCanvas(strip);
    g.clearRect(0, 0, w, h);
    const L = 14, Rt = 14, a = Math.log10(R), b = Math.log10(1e15);
    const X = (r) => L + (Math.log10(r) - a) / (b - a) * (w - L - Rt);
    const y = 30;
    g.font = FONT; g.strokeStyle = DIM; g.lineWidth = 1;
    g.beginPath(); g.moveTo(L, y); g.lineTo(w - Rt, y); g.stroke();
    g.fillStyle = "#7FB3D5"; g.beginPath(); g.arc(L, y, 7, 0, 7); g.fill();
    g.fillStyle = DIM; g.textBaseline = "top"; g.textAlign = "left"; g.fillText("Earth", L - 4, y + 12);
    const small = w < 520;
    marks.forEach(([r, lab], i) => {
      if (small && (i === 2 || i === 4)) return;
      const x = X(r); g.strokeStyle = DIM; g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x, y + 5); g.stroke();
      g.textAlign = i === marks.length - 1 ? "right" : "center"; g.fillText(lab, x, y + 12);
    });
    // reach so far
    g.strokeStyle = "rgba(241,211,107,.45)"; g.lineWidth = 3; g.beginPath(); g.moveTo(L, y); g.lineTo(X(peakR), y); g.stroke();
    g.fillStyle = st.v >= 0 ? YEL : PINK; g.beginPath(); g.arc(X(st.r), y, 5, 0, 7); g.fill();
    g.fillStyle = DIM; g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillText("distance from Earth's centre, log scale", L + 14, 14);
  }

  function readouts() {
    out.t.textContent = fmtTime(st.t);
    out.v.textContent = fmt(st.v, Math.abs(st.v) < 100 ? 2 : 0) + " m/s";
    out.r.textContent = fmtDist(st.r);
    out.a.textContent = st.landed ? "landed" : sci(GM / (st.r * st.r)) + " m/s²";
    let s;
    const vinf2 = v0 * v0 - VESC * VESC;
    if (st.landed) s = "Back on the ground after " + fmtTime(st.t) + ". It went up " + fmtDist(peakR).replace(" up", "") + " first.";
    else if (st.v < 0) s = "It stopped at " + fmtDist(peakR).replace(" up", "") + " and is falling back.";
    else if (st.t >= T_END) s = "10,000 years in and still moving out at " + fmt(st.v, 0) + " m/s. It never reaches zero.";
    else if (vinf2 > 0) s = running ? "Slowing down forever, toward a floor it can't cross." : (st.t > 0 ? "Paused." : "Ready. Launch speed is above escape speed (" + fmt(VESC, 0) + " m/s).");
    else s = running ? "Below escape speed. Watch the line cross zero." : (st.t > 0 ? "Paused." : "Ready. This is below escape speed (" + fmt(VESC, 0) + " m/s), so it will come back.");
    statusEl.textContent = s;
  }

  function frame(now) {
    if (!running) return;
    const dtReal = Math.min((now - lastFrame) / 1000, 0.1);
    lastFrame = now;
    stepTo(Math.min(st.t + dtReal * rateFromSlider(rateIn.value), T_END));
    if (st.landed || st.t >= T_END) running = false;
    paint();
    updateButtons();
    if (running) raf = requestAnimationFrame(frame);
  }
  function start() {
    if (st.landed || st.t >= T_END) reset();
    running = true; lastFrame = performance.now(); updateButtons();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  }
  function pause() { running = false; cancelAnimationFrame(raf); updateButtons(); paint(); }
  function updateButtons() { $("sim-go").textContent = running ? "Pause" : (st.t > 0 && !st.landed && st.t < T_END ? "Resume" : "Launch"); }

  function jumpTo(years) {
    pause();
    if (st.t > years * YEAR) reset();
    stepTo(years * YEAR);
    paint(); updateButtons();
  }
  function hisRun() {
    speedIn.value = cfg.v0; speedOut.textContent = fmt(cfg.v0) + " m/s";
    reset(); jumpTo(cfg.mark_years);
    const r = $("sim-check");
    if (r) r.textContent = fmt(st.v, 0) + " m/s and " + sci(GM / (st.r * st.r)) + " m/s²";
  }

  if (canvas && speedIn) {
    speedIn.addEventListener("input", () => { speedOut.textContent = fmt(+speedIn.value) + " m/s"; pause(); reset(); });
    rateIn.addEventListener("input", () => { rateOut.textContent = rateLabel(rateFromSlider(rateIn.value)); });
    $("sim-go").addEventListener("click", () => (running ? pause() : start()));
    $("sim-reset").addEventListener("click", () => { pause(); reset(); });
    $("sim-his").addEventListener("click", hisRun);
    $("sim-below").addEventListener("click", () => {
      speedIn.value = 11000; speedOut.textContent = fmt(11000) + " m/s"; pause(); reset();
      rateIn.value = Math.log10(3 * 86400).toFixed(2); rateOut.textContent = rateLabel(rateFromSlider(rateIn.value)); start();
    });
    speedOut.textContent = fmt(+speedIn.value) + " m/s";
    rateOut.textContent = rateLabel(rateFromSlider(rateIn.value));
    let rt = 0;
    window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(paint, 80); });
    reset();
    // pre-compute the check line silently, from a separate state, so the stated number is what this code produces
    (function () {
      const saved = [st, samples, peakR, v0];
      v0 = cfg.v0; st = { r: R, v: v0, t: 0, landed: false }; samples = [[1, v0]];
      stepTo(cfg.mark_years * YEAR);
      const r = $("sim-check");
      if (r) r.textContent = fmt(st.v, 0) + " m/s and " + sci(GM / (st.r * st.r)) + " m/s²";
      [st, samples, peakR, v0] = saved;
    })();
    if (reduce) { jumpTo(cfg.mark_years); }
    else if (document.fonts && document.fonts.ready) { document.fonts.ready.then(() => { paint(); start(); }); }
    else start();
  }

  /* ---------------- routes: #slug opens that story ---------------- */
  function openFromHash() {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!/^[A-Za-z0-9-]+$/.test(id)) return;
    const el = document.getElementById(id);
    if (!el) return;
    const d = el.querySelector("details");
    if (d) d.open = true;
    el.scrollIntoView({ block: "start" });
  }
  window.addEventListener("hashchange", openFromHash);
  if (location.hash) setTimeout(openFromHash, 0);

  /* ---------------- copy email ---------------- */
  const copyBtn = $("copy-email"), note = $("copy-note");
  if (copyBtn) copyBtn.addEventListener("click", async () => {
    const addr = copyBtn.getAttribute("data-email");
    try { await navigator.clipboard.writeText(addr); note.textContent = "Copied " + addr; }
    catch (e) { note.textContent = "Copy didn't work here. Select the address above instead."; }
  });

  /* ---------------- n-th prime finder (only present if the record has a prime story) ---------------- */
  const pf = $("prime-go");
  if (pf) {
    const nIn = $("prime-n"), pOut = $("prime-out");
    let busy = false;
    pf.addEventListener("click", () => {
      if (busy) return;
      const n = Math.floor(+nIn.value);
      if (!(n >= 1 && n <= 2e7)) { pOut.textContent = "Pick a whole number from 1 to 20,000,000."; return; }
      busy = true; pf.disabled = true; pOut.textContent = "Sieving…";
      // upper bound for p(n) (Rosser/Dusart): n(ln n + ln ln n) for n >= 6
      const ln = Math.log(n), limit = n < 6 ? 15 : Math.ceil(n * (ln + Math.log(ln)));
      const t0 = performance.now();
      // odd-only segmented sieve, chunked so the page stays responsive
      const root = Math.floor(Math.sqrt(limit)) + 1;
      const small = new Uint8Array(root + 1), base = [];
      for (let i = 2; i <= root; i++) if (!small[i]) { base.push(i); for (let j = i * i; j <= root; j += i) small[j] = 1; }
      const SEG = 1 << 18;
      let count = 1, lo = 3, found = n === 1 ? 2 : 0;   // 2 counted
      const seg = new Uint8Array(SEG);                   // seg[k] -> number lo + 2k
      function chunk() {
        const until = performance.now() + 30;
        while (!found && lo <= limit && performance.now() < until) {
          seg.fill(0);
          const hi = lo + 2 * SEG;
          for (let bi = 1; bi < base.length; bi++) {
            const p = base[bi]; if (p * p >= hi) break;
            let s = Math.max(p * p, Math.ceil(lo / p) * p); if (!(s & 1)) s += p;
            for (let m = s; m < hi; m += 2 * p) seg[(m - lo) >> 1] = 1;
          }
          for (let k = 0; k < SEG; k++) if (!seg[k]) { const v = lo + 2 * k; if (v > limit) break; if (++count === n) { found = v; break; } }
          lo = hi;
        }
        if (found || lo > limit) {
          const ms = performance.now() - t0;
          pOut.textContent = found ? "p(" + fmt(n) + ") = " + fmt(found) + ", found by your browser in " + fmt(ms, 0) + " ms by sieving every odd number up to it."
                                   : "Ran past the bound without finding it; that shouldn't happen.";
          busy = false; pf.disabled = false;
        } else setTimeout(chunk, 0);
      }
      setTimeout(chunk, 0);
    });
  }
}
