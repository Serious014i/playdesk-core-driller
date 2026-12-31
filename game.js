(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("scoreVal");
  const waveEl = document.getElementById("waveVal");
  const domeEl = document.getElementById("domeVal");
  const bestEl = document.getElementById("bestVal");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");
  const adBtn = document.getElementById("adBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  let W = 1280, H = 720, dpr = 1;
  let state = "menu", score = 0, wave = 1, kills = 0, best = 0, muted = false, audioCtx = null, usedAd = false;
  let domes = [], shells = [], blasts = [], threats = [], spawnTimer = 0;

  try { best = parseInt(localStorage.getItem("flak_commander_best") || "0", 10) || 0; } catch (_) {}
  bestEl.textContent = String(best);

  function saveBest() {
    if (score > best) {
      best = score;
      bestEl.textContent = String(best);
      try { localStorage.setItem("flak_commander_best", String(best)); } catch (_) {}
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
    if (type === "launch") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.08);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now); osc.stop(now + 0.1);
    } else if (type === "boom") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.22);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
      osc.start(now); osc.stop(now + 0.24);
    }
  }

  function buildDomes() {
    domes = [
      { x: W * 0.22, alive: true },
      { x: W * 0.50, alive: true },
      { x: W * 0.78, alive: true }
    ];
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth || 1280;
    H = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (domes.length === 3) {
      domes[0].x = W * 0.22;
      domes[1].x = W * 0.50;
      domes[2].x = W * 0.78;
    }
  }

  function resetGame() {
    score = 0; wave = 1; kills = 0; usedAd = false;
    buildDomes();
    shells = []; blasts = []; threats = []; spawnTimer = 0.6;
    syncHud();
  }

  function syncHud() {
    scoreEl.textContent = String(score);
    waveEl.textContent = String(wave);
    domeEl.textContent = String(domes.filter((d) => d.alive).length);
  }

  function spawnThreat() {
    const alive = domes.filter((d) => d.alive);
    if (!alive.length) return;
    const tgt = alive[Math.floor(Math.random() * alive.length)];
    const sx = 60 + Math.random() * (W - 120);
    const sy = -16;
    const dx = tgt.x - sx, dy = H - 56 - sy;
    const dist = Math.hypot(dx, dy) || 1;
    const spd = 72 + wave * 12 + Math.random() * 45;
    threats.push({ sx, sy, x: sx, y: sy, vx: (dx / dist) * spd, vy: (dy / dist) * spd, fast: Math.random() < 0.22 });
  }

  function update(dt) {
    if (state !== "playing") return;

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnThreat();
      spawnTimer = Math.max(0.42, 1.35 - wave * 0.08);
    }

    for (let i = shells.length - 1; i >= 0; i--) {
      const s = shells[i];
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (Math.hypot(s.tx - s.x, s.ty - s.y) < 16 || s.y <= s.ty) {
        blasts.push({ x: s.tx, y: s.ty, r: 8, maxR: 62, life: 0.45, maxLife: 0.45 });
        sfx("boom");
        shells.splice(i, 1);
      }
    }

    for (let i = blasts.length - 1; i >= 0; i--) {
      const b = blasts[i];
      b.life -= dt;
      const t = 1 - b.life / b.maxLife;
      b.r = t < 0.5 ? b.maxR * (t * 2) : b.maxR * (1 - (t - 0.5) * 1.4);
      for (let j = threats.length - 1; j >= 0; j--) {
        if (Math.hypot(threats[j].x - b.x, threats[j].y - b.y) < Math.max(12, b.r)) {
          score += threats[j].fast ? 150 : 100;
          kills++;
          if (kills >= 8 + wave * 4) { wave++; kills = 0; }
          threats.splice(j, 1);
          syncHud();
        }
      }
      if (b.life <= 0) blasts.splice(i, 1);
    }

    for (let i = threats.length - 1; i >= 0; i--) {
      const th = threats[i];
      th.x += th.vx * dt; th.y += th.vy * dt;
      if (th.y >= H - 56) {
        for (const d of domes) {
          if (d.alive && Math.abs(d.x - th.x) < 52) d.alive = false;
        }
        blasts.push({ x: th.x, y: H - 56, r: 10, maxR: 48, life: 0.35, maxLife: 0.35 });
        sfx("boom");
        threats.splice(i, 1);
        syncHud();
        if (domes.every((d) => !d.alive)) {
          state = "gameover";
          saveBest();
          ovTitle.textContent = "BASE OVERRUN";
          ovSub.textContent = "Score: " + score + "  |  Wave: " + wave + "  |  Best: " + best;
          playBtn.textContent = "PLAY AGAIN";
          adBtn.classList.toggle("hidden", usedAd);
          overlay.classList.remove("hidden");
          if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
          return;
        }
      }
    }
  }

  function render() {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#050a18");
    bg.addColorStop(0.75, "#101e3b");
    bg.addColorStop(1, "#1e293b");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, H - 54, W, 54);
    ctx.fillStyle = "#fb923c";
    ctx.fillRect(0, H - 56, W, 3);

    for (const d of domes) {
      if (!d.alive) continue;
      ctx.fillStyle = "#0ea5e9";
      ctx.beginPath(); ctx.arc(d.x, H - 54, 34, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = "#7dd3fc"; ctx.lineWidth = 3; ctx.stroke();
    }

    ctx.fillStyle = "#fb923c";
    ctx.fillRect(W * 0.5 - 18, H - 70, 36, 16);

    for (const th of threats) {
      ctx.strokeStyle = th.fast ? "rgba(244, 63, 94, 0.7)" : "rgba(251, 146, 60, 0.65)";
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(th.sx, th.sy); ctx.lineTo(th.x, th.y); ctx.stroke();
      ctx.fillStyle = th.fast ? "#f43f5e" : "#fde047";
      ctx.beginPath(); ctx.arc(th.x, th.y, 6, 0, Math.PI * 2); ctx.fill();
    }

    for (const s of shells) {
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(s.sx, s.sy); ctx.lineTo(s.x, s.y); ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(s.x, s.y, 4, 0, Math.PI * 2); ctx.fill();
    }

    for (const b of blasts) {
      ctx.globalAlpha = Math.max(0, b.life / b.maxLife);
      ctx.fillStyle = "rgba(251, 146, 60, 0.45)";
      ctx.beginPath(); ctx.arc(b.x, b.y, Math.max(2, b.r), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fef08a";
      ctx.beginPath(); ctx.arc(b.x, b.y, Math.max(2, b.r * 0.55), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  canvas.addEventListener("pointerdown", (e) => {
    initAudio();
    if (state !== "playing") return;
    const rect = canvas.getBoundingClientRect();
    const tx = e.clientX - rect.left;
    const ty = Math.min(H - 80, e.clientY - rect.top);
    const sx = W * 0.5, sy = H - 68;
    const dx = tx - sx, dy = ty - sy;
    const dist = Math.hypot(dx, dy) || 1;
    const spd = 760;
    shells.push({ sx, sy, x: sx, y: sy, tx, ty, vx: (dx / dist) * spd, vy: (dy / dist) * spd });
    sfx("launch");
  });

  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });
  playBtn.addEventListener("click", () => { initAudio(); resetGame(); state = "playing"; overlay.classList.add("hidden"); });
  adBtn.addEventListener("click", () => {
    if (usedAd) return;
    const go = () => { usedAd = true; buildDomes(); threats = []; state = "playing"; overlay.classList.add("hidden"); syncHud(); };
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
  buildDomes();
  resize();

  if (THUMB_MODE) {
    state = "playing";
    overlay.classList.add("hidden");
    score = 2450; wave = 4;
    threats = [
      { sx: W * 0.14, sy: 0, x: W * 0.24, y: H * 0.38, vx: 0, vy: 0, fast: false },
      { sx: W * 0.62, sy: 0, x: W * 0.56, y: H * 0.32, vx: 0, vy: 0, fast: true },
      { sx: W * 0.86, sy: 0, x: W * 0.78, y: H * 0.44, vx: 0, vy: 0, fast: false }
    ];
    shells = [{ sx: W * 0.5, sy: H - 68, x: W * 0.34, y: H * 0.45, tx: W * 0.28, ty: H * 0.36, vx: 0, vy: 0 }];
    blasts = [
      { x: W * 0.56, y: H * 0.32, r: 58, maxR: 62, life: 0.3, maxLife: 0.45 },
      { x: W * 0.74, y: H * 0.28, r: 42, maxR: 62, life: 0.22, maxLife: 0.45 }
    ];
    syncHud();
  }

  requestAnimationFrame(loop);
})();
