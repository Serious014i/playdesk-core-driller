(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const enEl = document.getElementById("enVal");
  const epsEl = document.getElementById("epsVal");
  const popEl = document.getElementById("popVal");
  const adBtn = document.getElementById("adBtn");
  const muteBtn = document.getElementById("muteBtn");
  const shopBar = document.getElementById("shopBar");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  let W = 1280, H = 720, dpr = 1;
  let energy = 0, flareTimer = 0, muted = false, audioCtx = null, pulse = 1, elapsed = 0;
  let pops = [], beams = [];

  const modules = [
    { name: "Solar Array", baseCost: 15, count: 1, eps: 2, pop: 2, color: "#38bdf8" },
    { name: "Bio-Dome", baseCost: 60, count: 0, eps: 10, pop: 12, color: "#34d399" },
    { name: "Thermal Drill", baseCost: 240, count: 0, eps: 38, pop: 25, color: "#fb923c" },
    { name: "Fusion Core", baseCost: 980, count: 0, eps: 145, pop: 60, color: "#a855f7" },
    { name: "Orbital Mirror", baseCost: 4200, count: 0, eps: 600, pop: 150, color: "#facc15" }
  ];

  try {
    const saved = JSON.parse(localStorage.getItem("solar_colony_save") || "null");
    if (saved && typeof saved.energy === "number") {
      energy = saved.energy;
      if (Array.isArray(saved.counts)) saved.counts.forEach((c, i) => { if (modules[i]) modules[i].count = c; });
    }
  } catch (_) {}

  function saveState() {
    try { localStorage.setItem("solar_colony_save", JSON.stringify({ energy, counts: modules.map((m) => m.count) })); } catch (_) {}
  }

  function initAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  }

  function sfx(type) {
    if (muted || !audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.connect(g); g.connect(audioCtx.destination);
    osc.type = type === "buy" ? "triangle" : "sine";
    osc.frequency.setValueAtTime(type === "buy" ? 540 : 660, now);
    osc.frequency.exponentialRampToValueAtTime(type === "buy" ? 880 : 940, now + 0.08);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.start(now); osc.stop(now + 0.11);
  }

  function fmt(n) {
    if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
    if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
    return String(Math.floor(n));
  }
  function getCost(m) { return Math.floor(m.baseCost * Math.pow(1.3, m.count)); }
  function getEps() {
    let s = 0;
    for (const m of modules) s += m.eps * m.count;
    return s * (flareTimer > 0 ? 2 : 1);
  }
  function getPop() {
    let p = 8;
    for (const m of modules) p += m.pop * m.count;
    return p;
  }

  const nodes = [];
  function buildShop() {
    shopBar.textContent = "";
    nodes.length = 0;
    modules.forEach((m) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "upgrade-btn";
      const nm = document.createElement("div"); nm.className = "u-name";
      const mt = document.createElement("div"); mt.className = "u-meta";
      btn.appendChild(nm); btn.appendChild(mt);
      btn.addEventListener("click", () => {
        initAudio();
        const cost = getCost(m);
        if (energy >= cost) {
          energy -= cost;
          m.count++;
          sfx("buy");
          saveState();
          syncHud();
        }
      });
      shopBar.appendChild(btn);
      nodes.push({ btn, nm, mt, m });
    });
  }

  function syncHud() {
    enEl.textContent = fmt(energy);
    epsEl.textContent = fmt(getEps()) + "/s";
    popEl.textContent = String(getPop());
    nodes.forEach(({ btn, nm, mt, m }) => {
      const cost = getCost(m);
      nm.textContent = m.name + " (" + m.count + ")";
      mt.textContent = fmt(cost) + " E | +" + m.eps + "/s";
      btn.classList.toggle("ready", energy >= cost);
      btn.classList.toggle("disabled", energy < cost);
    });
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth || 1280;
    H = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  let saveTick = 0;
  function update(dt) {
    elapsed += dt;
    if (flareTimer > 0) flareTimer = Math.max(0, flareTimer - dt);
    energy += getEps() * dt;
    pulse += (1 - pulse) * Math.min(1, dt * 10);
    for (let i = pops.length - 1; i >= 0; i--) {
      pops[i].y -= 42 * dt; pops[i].life -= dt;
      if (pops[i].life <= 0) pops.splice(i, 1);
    }
    for (let i = beams.length - 1; i >= 0; i--) {
      beams[i].life -= dt;
      if (beams[i].life <= 0) beams.splice(i, 1);
    }
    saveTick += dt;
    if (saveTick >= 3) { saveTick = 0; saveState(); }
    syncHud();
  }

  function render() {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#120919");
    sky.addColorStop(0.55, "#421c1d");
    sky.addColorStop(1, "#7c2d12");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "rgba(255,255,255,0.35)";
    for (let i = 0; i < 42; i++) ctx.fillRect((i * 197) % W, (i * 89) % (H * 0.55), 2, 2);

    ctx.fillStyle = "#9a3412";
    ctx.beginPath();
    ctx.ellipse(W * 0.5, H * 0.92, W * 0.65, H * 0.34, 0, Math.PI, 0);
    ctx.fill();

    const cx = W * 0.5, cy = H * 0.54;
    const rad = Math.min(W, H) * 0.14 * pulse;

    for (const b of beams) {
      ctx.strokeStyle = "rgba(250, 204, 21, " + (b.life * 2) + ")";
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(b.x, 0); ctx.lineTo(cx, cy); ctx.stroke();
    }

    ctx.fillStyle = "rgba(56, 189, 248, 0.25)";
    ctx.beginPath(); ctx.arc(cx, cy, rad * 1.18, Math.PI, 0); ctx.fill();
    ctx.fillStyle = "#0ea5e9";
    ctx.beginPath(); ctx.arc(cx, cy, rad, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = "#bae6fd"; ctx.lineWidth = 4; ctx.stroke();

    modules.forEach((m, idx) => {
      if (m.count === 0) return;
      const sx = cx + (idx - 2) * (rad * 1.45);
      const sy = cy + 16;
      ctx.fillStyle = m.color;
      ctx.beginPath(); ctx.roundRect(sx - 24, sy - 14, 48, 28, 7); ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.font = "800 12px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("x" + m.count, sx, sy);
    });

    for (const p of pops) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = "#fde047";
      ctx.font = "800 20px system-ui";
      ctx.textAlign = "center";
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  canvas.addEventListener("pointerdown", (e) => {
    initAudio();
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    const gain = Math.max(2, Math.floor(2 + getEps() * 0.15)) * (flareTimer > 0 ? 2 : 1);
    energy += gain;
    pulse = 1.1;
    beams.push({ x, life: 0.4 });
    pops.push({ x, y: y - 14, text: "+" + fmt(gain) + " E", life: 0.85 });
    sfx("tap");
    syncHud();
  });

  adBtn.addEventListener("click", () => {
    const go = () => { flareTimer = 30; sfx("buy"); syncHud(); };
    if (window.PlayDeskAds) window.PlayDeskAds.requestRewarded(go, go); else go();
  });
  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!THUMB_MODE) update(dt);
    render();
    requestAnimationFrame(loop);
  }

  window.addEventListener("resize", resize);
  resize();
  buildShop();

  if (THUMB_MODE) {
    energy = 8420; flareTimer = 20;
    modules[0].count = 8; modules[1].count = 5; modules[2].count = 3; modules[3].count = 2; modules[4].count = 1;
    beams = [{ x: W * 0.35, life: 0.45 }, { x: W * 0.68, life: 0.45 }];
    pops = [{ x: W * 0.5, y: H * 0.36, text: "+240 E", life: 1 }];
    syncHud();
  }

  requestAnimationFrame(loop);
})();
