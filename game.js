(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const coinEl = document.getElementById("coinVal");
  const cpsEl = document.getElementById("cpsVal");
  const starEl = document.getElementById("starVal");
  const adBtn = document.getElementById("adBtn");
  const muteBtn = document.getElementById("muteBtn");
  const shopBar = document.getElementById("shopBar");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  let W = 1280, H = 720, dpr = 1;
  let coins = 0, totalEarned = 0, rushTimer = 0, prestigeMult = 1, muted = false, audioCtx = null;
  let ovenScale = 1, elapsed = 0;
  let pops = [], pastries = [];

  const stations = [
    { id: "click", name: "Golden Whisk", baseCost: 15, count: 1, clickBonus: 2, cps: 0, color: "#fbbf24" },
    { id: "croissant", name: "Croissant Oven", baseCost: 40, count: 0, clickBonus: 0, cps: 4, color: "#fb923c" },
    { id: "macaron", name: "Macaron Bar", baseCost: 180, count: 0, clickBonus: 0, cps: 18, color: "#f472b6" },
    { id: "tart", name: "Berry Tart Chef", baseCost: 750, count: 0, clickBonus: 0, cps: 72, color: "#a78bfa" },
    { id: "glaze", name: "Glaze Robot", baseCost: 3200, count: 0, clickBonus: 0, cps: 280, color: "#38bdf8" }
  ];

  try {
    const saved = JSON.parse(localStorage.getItem("bakery_tycoon_save") || "null");
    if (saved && typeof saved.coins === "number") {
      coins = saved.coins;
      totalEarned = saved.totalEarned || coins;
      prestigeMult = saved.prestigeMult || 1;
      if (Array.isArray(saved.counts)) {
        saved.counts.forEach((c, i) => { if (stations[i]) stations[i].count = c; });
      }
    }
  } catch (_) {}

  function saveState() {
    try {
      localStorage.setItem("bakery_tycoon_save", JSON.stringify({
        coins, totalEarned, prestigeMult, counts: stations.map((s) => s.count)
      }));
    } catch (_) {}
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
    if (type === "bake") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520 + Math.random() * 140, now);
      osc.frequency.exponentialRampToValueAtTime(840, now + 0.07);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.start(now); osc.stop(now + 0.09);
    } else if (type === "buy") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.setValueAtTime(930, now + 0.06);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now); osc.stop(now + 0.17);
    }
  }

  function fmt(n) {
    if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
    if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
    return String(Math.floor(n));
  }

  function getCost(s) { return Math.floor(s.baseCost * Math.pow(1.28, s.count)); }
  function getCps() {
    let total = 0;
    for (const s of stations) total += s.cps * s.count;
    return total * prestigeMult * (rushTimer > 0 ? 2 : 1);
  }
  function getClickPower() {
    return (1 + stations[0].count * stations[0].clickBonus) * prestigeMult * (rushTimer > 0 ? 2 : 1);
  }

  const btnNodes = [];
  function buildShop() {
    shopBar.textContent = "";
    btnNodes.length = 0;
    stations.forEach((s) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "upgrade-btn";
      const nm = document.createElement("div");
      nm.className = "u-name";
      const mt = document.createElement("div");
      mt.className = "u-meta";
      btn.appendChild(nm);
      btn.appendChild(mt);
      btn.addEventListener("click", () => {
        initAudio();
        const cost = getCost(s);
        if (coins >= cost) {
          coins -= cost;
          s.count += 1;
          sfx("buy");
          saveState();
          syncHud();
        }
      });
      shopBar.appendChild(btn);
      btnNodes.push({ btn, nm, mt, s });
    });
  }

  function syncHud() {
    coinEl.textContent = fmt(coins);
    cpsEl.textContent = fmt(getCps()) + "/s";
    starEl.textContent = "x" + (prestigeMult * (rushTimer > 0 ? 2 : 1));
    btnNodes.forEach(({ btn, nm, mt, s }) => {
      const cost = getCost(s);
      nm.textContent = s.name + " (" + s.count + ")";
      mt.textContent = "Cost: " + fmt(cost) + (s.cps > 0 ? " | +" + s.cps + "/s" : " | +2/tap");
      btn.classList.toggle("ready", coins >= cost);
      btn.classList.toggle("disabled", coins < cost);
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

  function spawnPastry(x, y, col) {
    pastries.push({
      x, y,
      vx: (Math.random() - 0.5) * 180,
      vy: -140 - Math.random() * 120,
      r: 10 + Math.random() * 7,
      color: col || "#fbbf24",
      life: 1.1
    });
  }

  let saveTick = 0;
  function update(dt) {
    elapsed += dt;
    if (rushTimer > 0) rushTimer = Math.max(0, rushTimer - dt);
    const earn = getCps() * dt;
    coins += earn;
    totalEarned += earn;
    ovenScale += (1 - ovenScale) * Math.min(1, dt * 12);

    if (getCps() > 0 && Math.random() < Math.min(0.4, dt * 3)) {
      spawnPastry(W * 0.5 + (Math.random() - 0.5) * 180, H * 0.44, stations[1 + Math.floor(Math.random() * 4)].color);
    }

    for (let i = pastries.length - 1; i >= 0; i--) {
      const p = pastries[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.life -= dt;
      if (p.life <= 0) pastries.splice(i, 1);
    }
    for (let i = pops.length - 1; i >= 0; i--) {
      pops[i].y -= 48 * dt; pops[i].life -= dt;
      if (pops[i].life <= 0) pops.splice(i, 1);
    }

    saveTick += dt;
    if (saveTick >= 3) { saveTick = 0; saveState(); }
    syncHud();
  }

  function render() {
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.42, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    bg.addColorStop(0, "#3b1d2e");
    bg.addColorStop(1, "#180c14");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const cx = W * 0.5, cy = H * 0.45;
    const rad = Math.min(W, H) * 0.17 * ovenScale;

    if (rushTimer > 0) {
      ctx.fillStyle = "rgba(250, 204, 21, 0.16)";
      ctx.beginPath(); ctx.arc(cx, cy, rad * 1.45, 0, Math.PI * 2); ctx.fill();
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = "#f97316";
    ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#fde047"; ctx.lineWidth = 5; ctx.stroke();

    ctx.fillStyle = "#fed7aa";
    ctx.beginPath(); ctx.ellipse(0, 6, rad * 0.65, rad * 0.36, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ea580c";
    ctx.beginPath(); ctx.arc(-rad * 0.25, 2, rad * 0.18, 0, Math.PI * 2); ctx.arc(rad * 0.25, 2, rad * 0.18, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = "#fff7ed";
    ctx.font = "800 16px system-ui";
    ctx.textAlign = "center";
    ctx.fillText("TAP TO BAKE", 0, rad + 26);
    ctx.restore();

    stations.forEach((s, idx) => {
      if (idx === 0 || s.count === 0) return;
      const angle = (idx - 1) * (Math.PI / 2) + elapsed * 0.35;
      const ox = cx + Math.cos(angle) * (rad * 1.75);
      const oy = cy + Math.sin(angle) * (rad * 1.15);
      ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(ox, oy, 20, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.font = "800 12px system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("x" + s.count, ox, oy);
    });

    for (const p of pastries) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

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
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const gain = getClickPower();
    coins += gain;
    totalEarned += gain;
    ovenScale = 1.12;
    sfx("bake");
    spawnPastry(x, y, "#fbbf24");
    pops.push({ x, y: y - 16, text: "+" + fmt(gain), life: 0.85 });
    syncHud();
  });

  adBtn.addEventListener("click", () => {
    const go = () => { rushTimer = 30; sfx("buy"); syncHud(); };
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
    coins = 4820; rushTimer = 25;
    stations[0].count = 6; stations[1].count = 8; stations[2].count = 5; stations[3].count = 2; stations[4].count = 1;
    for (let i = 0; i < 12; i++) {
      pastries.push({ x: W * (0.25 + i * 0.045), y: H * (0.28 + (i % 3) * 0.14), vx: 0, vy: 0, r: 13, color: stations[1 + (i % 4)].color, life: 1 });
    }
    pops = [
      { x: W * 0.52, y: H * 0.30, text: "+26", life: 1 },
      { x: W * 0.44, y: H * 0.36, text: "+26", life: 1 }
    ];
    syncHud();
  }

  requestAnimationFrame(loop);
})();
