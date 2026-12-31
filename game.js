(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("scoreVal");
  const sigEl = document.getElementById("sigVal");
  const bestEl = document.getElementById("bestVal");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");
  const adBtn = document.getElementById("adBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  const CAR_COLORS = ["#38bdf8", "#f43f5e", "#facc15", "#a855f7", "#fb923c", "#34d399"];
  let W = 1280, H = 720, dpr = 1, cx = 640, cy = 360, roadW = 128;
  let state = "menu", cleared = 0, best = 0, nsGreen = true, muted = false, audioCtx = null, usedAd = false;
  let cars = [], spawnTimer = 0;

  try { best = parseInt(localStorage.getItem("traffic_pulse_best") || "0", 10) || 0; } catch (_) {}
  bestEl.textContent = String(best);

  function saveBest() {
    if (cleared > best) {
      best = cleared;
      bestEl.textContent = String(best);
      try { localStorage.setItem("traffic_pulse_best", String(best)); } catch (_) {}
    }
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
    if (type === "toggle") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(nsGreen ? 640 : 480, now);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.start(now); osc.stop(now + 0.07);
    } else if (type === "crash") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.25);
      g.gain.setValueAtTime(0.15, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.start(now); osc.stop(now + 0.27);
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth || 1280;
    H = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx = W * 0.5;
    cy = H * 0.5;
  }

  function spawnCar() {
    const dir = Math.floor(Math.random() * 4);
    const spd = 155 + Math.min(115, cleared * 2.2);
    const col = CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)];
    let x, y, vx = 0, vy = 0;
    if (dir === 0) { x = cx - 30; y = -35; vy = spd; }
    else if (dir === 1) { x = cx + 30; y = H + 35; vy = -spd; }
    else if (dir === 2) { x = -35; y = cy + 30; vx = spd; }
    else { x = W + 35; y = cy - 30; vx = -spd; }
    for (const c of cars) if (Math.hypot(c.x - x, c.y - y) < 76) return;
    cars.push({ x, y, vx, vy, baseSpd: spd, dir, color: col, passed: false });
  }

  function resetGame() {
    cleared = 0; nsGreen = true; usedAd = false;
    cars = []; spawnTimer = 0.4;
    syncHud();
  }

  function syncHud() {
    scoreEl.textContent = String(cleared);
    sigEl.textContent = nsGreen ? "N-S GREEN" : "E-W GREEN";
  }

  function toggleLight() {
    if (state !== "playing") return;
    initAudio();
    nsGreen = !nsGreen;
    sfx("toggle");
    syncHud();
  }

  function shouldStop(c) {
    const half = roadW * 0.5 + 24;
    if (c.dir === 0 && !nsGreen && c.y < cy - half + 10 && c.y > cy - half - 22) return true;
    if (c.dir === 1 && !nsGreen && c.y > cy + half - 10 && c.y < cy + half + 22) return true;
    if (c.dir === 2 && nsGreen && c.x < cx - half + 10 && c.x > cx - half - 22) return true;
    if (c.dir === 3 && nsGreen && c.x > cx + half - 10 && c.x < cx + half + 22) return true;

    for (const o of cars) {
      if (o === c || o.dir !== c.dir) continue;
      if (c.dir === 0 && o.y > c.y && o.y - c.y < 54) return true;
      if (c.dir === 1 && o.y < c.y && c.y - o.y < 54) return true;
      if (c.dir === 2 && o.x > c.x && o.x - c.x < 54) return true;
      if (c.dir === 3 && o.x < c.x && c.x - o.x < 54) return true;
    }
    return false;
  }

  function update(dt) {
    if (state !== "playing") return;
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnCar();
      spawnTimer = Math.max(0.42, 1.05 - cleared * 0.008);
    }

    for (let i = cars.length - 1; i >= 0; i--) {
      const c = cars[i];
      if (!shouldStop(c)) {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
      }
      if (c.x < -70 || c.x > W + 70 || c.y < -70 || c.y > H + 70) {
        cleared++;
        cars.splice(i, 1);
        syncHud();
      }
    }

    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i], b = cars[j];
        if ((a.dir < 2) === (b.dir < 2)) continue;
        if (Math.hypot(a.x - b.x, a.y - b.y) < 30) {
          sfx("crash");
          state = "gameover";
          saveBest();
          ovTitle.textContent = "INTERSECTION COLLISION!";
          ovSub.textContent = "Cars Cleared: " + cleared + "  |  Best: " + best;
          playBtn.textContent = "RESTART SHIFT";
          adBtn.classList.toggle("hidden", usedAd);
          overlay.classList.remove("hidden");
          if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
          return;
        }
      }
    }
  }

  function render() {
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#1e293b";
    ctx.fillRect(cx - roadW * 0.5, 0, roadW, H);
    ctx.fillRect(0, cy - roadW * 0.5, W, roadW);

    ctx.strokeStyle = "rgba(250, 204, 21, 0.55)";
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 12]);
    ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(W, cy); ctx.stroke();
    ctx.setLineDash([]);

    const half = roadW * 0.5;
    ctx.fillStyle = nsGreen ? "#22c55e" : "#ef4444";
    ctx.fillRect(cx - half, cy - half - 6, half, 6);
    ctx.fillRect(cx, cy + half, half, 6);
    ctx.fillStyle = !nsGreen ? "#22c55e" : "#ef4444";
    ctx.fillRect(cx - half - 6, cy, 6, half);
    ctx.fillRect(cx + half, cy - half, 6, half);

    for (const c of cars) {
      ctx.save();
      ctx.translate(c.x, c.y);
      const vert = c.dir < 2;
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.roundRect(vert ? -13 : -20, vert ? -20 : -13, vert ? 26 : 40, vert ? 40 : 26, 6);
      ctx.fill();
      ctx.fillStyle = "#e0f2fe";
      ctx.fillRect(vert ? -9 : -8, vert ? -8 : -9, vert ? 18 : 16, vert ? 16 : 18);
      ctx.restore();
    }
  }

  window.addEventListener("keydown", (e) => { if (e.code === "Space") { e.preventDefault(); toggleLight(); } });
  canvas.addEventListener("pointerdown", () => { toggleLight(); });
  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });
  playBtn.addEventListener("click", () => { initAudio(); resetGame(); state = "playing"; overlay.classList.add("hidden"); });
  adBtn.addEventListener("click", () => {
    if (usedAd) return;
    const go = () => { usedAd = true; cars = []; state = "playing"; overlay.classList.add("hidden"); };
    if (window.PlayDeskAds) window.PlayDeskAds.requestRewarded(go, go); else go();
  });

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

  if (THUMB_MODE) {
    state = "playing";
    overlay.classList.add("hidden");
    cleared = 48; nsGreen = true;
    cars = [
      { x: cx - 30, y: cy - 30, vx: 0, vy: 180, dir: 0, color: "#38bdf8" },
      { x: cx - 30, y: cy - 120, vx: 0, vy: 180, dir: 0, color: "#facc15" },
      { x: cx + 30, y: cy + 50, vx: 0, vy: -180, dir: 1, color: "#34d399" },
      { x: cx - 115, y: cy + 30, vx: 0, vy: 0, dir: 2, color: "#f43f5e" },
      { x: cx - 175, y: cy + 30, vx: 0, vy: 0, dir: 2, color: "#a855f7" },
      { x: cx + 115, y: cy - 30, vx: 0, vy: 0, dir: 3, color: "#fb923c" }
    ];
    syncHud();
  }

  requestAnimationFrame(loop);
})();
