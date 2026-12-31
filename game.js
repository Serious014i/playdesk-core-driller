(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("scoreVal");
  const lapEl = document.getElementById("lapVal");
  const bestEl = document.getElementById("bestVal");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");
  const adBtn = document.getElementById("adBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  let W = 1280, H = 720, dpr = 1, cx = 640, cy = 360, innerR = 125, outerR = 265;
  let state = "menu", score = 0, laps = 0, best = 0, holding = false, muted = false, audioCtx = null, usedAd = false;

  const car = { ang: -Math.PI * 0.5, rad: 195, spd: 1.8, prevAng: -Math.PI * 0.5, trail: [] };
  let orbs = [], blockers = [];

  try { best = parseInt(localStorage.getItem("drift_ring_best") || "0", 10) || 0; } catch (_) {}
  bestEl.textContent = String(best);

  function saveBest() {
    const s = Math.floor(score);
    if (s > best) {
      best = s;
      bestEl.textContent = String(best);
      try { localStorage.setItem("drift_ring_best", String(best)); } catch (_) {}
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
    if (type === "orb") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.setValueAtTime(960, now + 0.06);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now); osc.stop(now + 0.15);
    } else if (type === "crash") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(150, now);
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
    cx = W * 0.5; cy = H * 0.52;
    const m = Math.min(W, H);
    innerR = m * 0.19;
    outerR = m * 0.42;
  }

  function spawnRingItems() {
    orbs = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.random() * 0.8;
      orbs.push({ ang: a, rad: innerR + 24 + Math.random() * (outerR - innerR - 48) });
    }
    blockers = [];
    const n = Math.min(5, 2 + Math.floor(laps / 2));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.4;
      blockers.push({ ang: a, rad: innerR + 26 + Math.random() * (outerR - innerR - 52), spd: (i % 2 ? 1 : -1) * (0.4 + laps * 0.05) });
    }
  }

  function resetGame() {
    score = 0; laps = 0; usedAd = false; holding = false;
    car.ang = -Math.PI * 0.5; car.prevAng = car.ang; car.rad = (innerR + outerR) * 0.5; car.spd = 1.85; car.trail = [];
    spawnRingItems();
    syncHud();
  }

  function syncHud() {
    scoreEl.textContent = String(Math.floor(score));
    lapEl.textContent = String(laps);
  }

  function update(dt) {
    if (state !== "playing") return;
    car.spd = Math.min(3.4, 1.85 + laps * 0.09);
    const prev = car.ang;
    car.ang += car.spd * dt;
    if (Math.floor((prev + Math.PI * 0.5) / (Math.PI * 2)) < Math.floor((car.ang + Math.PI * 0.5) / (Math.PI * 2))) {
      laps++;
      score += 150;
      spawnRingItems();
    }

    car.rad += (holding ? -220 : 185) * dt;
    car.rad = Math.max(innerR + 14, Math.min(outerR - 14, car.rad));
    score += dt * 35;

    const px = cx + Math.cos(car.ang) * car.rad;
    const py = cy + Math.sin(car.ang) * car.rad;
    car.trail.push({ x: px, y: py });
    if (car.trail.length > 26) car.trail.shift();

    for (let i = orbs.length - 1; i >= 0; i--) {
      const ox = cx + Math.cos(orbs[i].ang) * orbs[i].rad;
      const oy = cy + Math.sin(orbs[i].ang) * orbs[i].rad;
      if (Math.hypot(px - ox, py - oy) < 28) {
        score += 120;
        sfx("orb");
        orbs.splice(i, 1);
      }
    }

    for (const b of blockers) {
      b.ang += b.spd * dt;
      const bx = cx + Math.cos(b.ang) * b.rad;
      const by = cy + Math.sin(b.ang) * b.rad;
      if (Math.hypot(px - bx, py - by) < 24) {
        sfx("crash");
        state = "gameover";
        saveBest();
        ovTitle.textContent = "SPINOUT!";
        ovSub.textContent = "Score: " + Math.floor(score) + "  |  Laps: " + laps + "  |  Best: " + best;
        playBtn.textContent = "DRIFT AGAIN";
        adBtn.classList.toggle("hidden", usedAd);
        overlay.classList.remove("hidden");
        if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
        return;
      }
    }
    syncHud();
  }

  function render() {
    const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, Math.max(W, H) * 0.72);
    bg.addColorStop(0, "#1d1238");
    bg.addColorStop(1, "#080614");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = outerR - innerR;
    ctx.beginPath(); ctx.arc(cx, cy, (innerR + outerR) * 0.5, 0, Math.PI * 2); ctx.stroke();

    ctx.strokeStyle = "#22d3ee"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, outerR, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#f472b6"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, innerR, 0, Math.PI * 2); ctx.stroke();

    for (const o of orbs) {
      const ox = cx + Math.cos(o.ang) * o.rad, oy = cy + Math.sin(o.ang) * o.rad;
      ctx.fillStyle = "#facc15";
      ctx.beginPath(); ctx.arc(ox, oy, 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#fef9c3"; ctx.lineWidth = 2; ctx.stroke();
    }

    for (const b of blockers) {
      const bx = cx + Math.cos(b.ang) * b.rad, by = cy + Math.sin(b.ang) * b.rad;
      ctx.fillStyle = "#f43f5e";
      ctx.beginPath(); ctx.arc(bx, by, 14, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#fda4af"; ctx.lineWidth = 2.5; ctx.stroke();
    }

    if (car.trail.length > 1) {
      ctx.strokeStyle = holding ? "rgba(244, 114, 182, 0.55)" : "rgba(34, 211, 238, 0.45)";
      ctx.lineWidth = 7;
      ctx.beginPath();
      car.trail.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
      ctx.stroke();
    }

    const px = cx + Math.cos(car.ang) * car.rad, py = cy + Math.sin(car.ang) * car.rad;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(car.ang + Math.PI * 0.5 + (holding ? -0.35 : 0.15));
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath(); ctx.roundRect(-14, -8, 28, 16, 4); ctx.fill();
    ctx.fillStyle = "#e0f2fe";
    ctx.fillRect(2, -5, 7, 10);
    ctx.restore();
  }

  window.addEventListener("keydown", (e) => { if (e.code === "Space") { e.preventDefault(); holding = true; } });
  window.addEventListener("keyup", (e) => { if (e.code === "Space") holding = false; });
  canvas.addEventListener("pointerdown", () => { initAudio(); holding = true; });
  window.addEventListener("pointerup", () => { holding = false; });

  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });
  playBtn.addEventListener("click", () => { initAudio(); resetGame(); state = "playing"; overlay.classList.add("hidden"); });
  adBtn.addEventListener("click", () => {
    if (usedAd) return;
    const go = () => { usedAd = true; blockers = []; state = "playing"; overlay.classList.add("hidden"); };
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
    score = 2940; laps = 7; holding = true;
    car.ang = -0.35; car.rad = innerR + (outerR - innerR) * 0.42;
    for (let i = 1; i <= 22; i++) {
      const a = car.ang - i * 0.055;
      car.trail.push({ x: cx + Math.cos(a) * (car.rad + i * 2), y: cy + Math.sin(a) * (car.rad + i * 2) });
    }
    orbs = [{ ang: 0.4, rad: innerR + 55 }, { ang: 2.0, rad: outerR - 45 }, { ang: 4.1, rad: innerR + 75 }];
    blockers = [{ ang: 1.2, rad: innerR + 65, spd: 0 }, { ang: 3.1, rad: outerR - 55, spd: 0 }, { ang: 5.0, rad: innerR + 50, spd: 0 }];
    syncHud();
  }

  requestAnimationFrame(loop);
})();
