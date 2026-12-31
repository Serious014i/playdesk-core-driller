(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("scoreVal");
  const hpEl = document.getElementById("hpVal");
  const comboEl = document.getElementById("comboVal");
  const bestEl = document.getElementById("bestVal");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");
  const adBtn = document.getElementById("adBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  let W = 1280, H = 720, dpr = 1, cx = 640, cy = 360, planetR = 46, shieldR = 88;
  let state = "menu", score = 0, hp = 5, combo = 1, best = 0, muted = false, audioCtx = null, usedAd = false;
  let shieldAng = -Math.PI * 0.5, shieldSpan = 1.25;
  let meteors = [], particles = [], spawnTimer = 0, elapsed = 0;
  const keys = { left: false, right: false };

  try { best = parseInt(localStorage.getItem("meteor_catch_best") || "0", 10) || 0; } catch (_) {}
  bestEl.textContent = String(best);

  function saveBest() {
    if (score > best) {
      best = score;
      bestEl.textContent = String(best);
      try { localStorage.setItem("meteor_catch_best", String(best)); } catch (_) {}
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
    if (type === "block") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(420 + combo * 35, now);
      osc.frequency.exponentialRampToValueAtTime(760 + combo * 35, now + 0.08);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now); osc.stop(now + 0.1);
    } else if (type === "hit") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(40, now + 0.24);
      g.gain.setValueAtTime(0.15, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now); osc.stop(now + 0.26);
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
    planetR = Math.min(W, H) * 0.075;
    shieldR = planetR + 42;
  }

  function angDiff(a, b) {
    let d = (a - b + Math.PI) % (Math.PI * 2) - Math.PI;
    if (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d);
  }

  function spawnMeteor() {
    const a = Math.random() * Math.PI * 2;
    const dist = Math.hypot(W, H) * 0.56;
    const star = Math.random() < 0.18;
    const spd = 140 + Math.min(220, elapsed * 3.2) + Math.random() * 50;
    meteors.push({
      x: cx + Math.cos(a) * dist,
      y: cy + Math.sin(a) * dist,
      ang: a,
      dist,
      spd,
      r: star ? 12 : 14 + Math.random() * 6,
      star
    });
  }

  function resetGame() {
    score = 0; hp = 5; combo = 1; elapsed = 0; usedAd = false;
    meteors = []; particles = []; spawnTimer = 0.5;
    syncHud();
  }

  function syncHud() {
    scoreEl.textContent = String(score);
    hpEl.textContent = String(hp);
    comboEl.textContent = "x" + combo;
  }

  function burst(x, y, col) {
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      particles.push({ x, y, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, life: 0.4, color: col });
    }
  }

  function update(dt) {
    if (state !== "playing") return;
    elapsed += dt;
    if (keys.left) shieldAng -= 4.2 * dt;
    if (keys.right) shieldAng += 4.2 * dt;

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnMeteor();
      spawnTimer = Math.max(0.32, 0.98 - elapsed * 0.01);
    }

    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      m.dist -= m.spd * dt;
      m.x = cx + Math.cos(m.ang) * m.dist;
      m.y = cy + Math.sin(m.ang) * m.dist;

      if (m.dist <= shieldR + m.r && m.dist >= shieldR - 14 && angDiff(m.ang, shieldAng) <= shieldSpan * 0.55) {
        const pts = (m.star ? 150 : 50) * combo;
        score += pts;
        combo = Math.min(10, combo + 1);
        if (m.star) hp = Math.min(5, hp + 1);
        sfx("block");
        burst(m.x, m.y, m.star ? "#fde047" : "#38bdf8");
        meteors.splice(i, 1);
        syncHud();
        continue;
      }

      if (m.dist <= planetR + m.r * 0.6) {
        if (!m.star) {
          hp -= 1;
          combo = 1;
          sfx("hit");
          burst(m.x, m.y, "#f43f5e");
        }
        meteors.splice(i, 1);
        syncHud();
        if (hp <= 0) {
          state = "gameover";
          saveBest();
          ovTitle.textContent = "PLANET SHATTERED";
          ovSub.textContent = "Score: " + score + "  |  Best: " + best;
          playBtn.textContent = "DEFEND AGAIN";
          adBtn.classList.toggle("hidden", usedAd);
          overlay.classList.remove("hidden");
          if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
          return;
        }
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      particles[i].x += particles[i].vx * dt; particles[i].y += particles[i].vy * dt; particles[i].life -= dt;
      if (particles[i].life <= 0) particles.splice(i, 1);
    }
  }

  function render() {
    const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, Math.max(W, H) * 0.72);
    bg.addColorStop(0, "#131b38");
    bg.addColorStop(1, "#050712");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "rgba(255,255,255,0.3)";
    for (let i = 0; i < 48; i++) ctx.fillRect((i * 199) % W, (i * 113) % H, 2, 2);

    ctx.strokeStyle = "rgba(56, 189, 248, 0.14)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, shieldR, 0, Math.PI * 2); ctx.stroke();

    ctx.fillStyle = "#0ea5e9";
    ctx.beginPath(); ctx.arc(cx, cy, planetR, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#10b981";
    ctx.beginPath(); ctx.arc(cx - planetR * 0.25, cy - planetR * 0.15, planetR * 0.36, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#7dd3fc"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, planetR, 0, Math.PI * 2); ctx.stroke();

    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx, cy, shieldR, shieldAng - shieldSpan * 0.5, shieldAng + shieldSpan * 0.5);
    ctx.stroke();

    for (const m of meteors) {
      ctx.fillStyle = m.star ? "#facc15" : "#f97316";
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = m.star ? "#fef9c3" : "#fde047"; ctx.lineWidth = 2.5; ctx.stroke();
    }

    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life * 2.5);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = true;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = true;
  });
  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = false;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = false;
  });
  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    shieldAng = Math.atan2(e.clientY - r.top - cy, e.clientX - r.left - cx);
  });
  canvas.addEventListener("pointerdown", (e) => {
    initAudio();
    const r = canvas.getBoundingClientRect();
    shieldAng = Math.atan2(e.clientY - r.top - cy, e.clientX - r.left - cx);
  });

  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });
  playBtn.addEventListener("click", () => { initAudio(); resetGame(); state = "playing"; overlay.classList.add("hidden"); });
  adBtn.addEventListener("click", () => {
    if (usedAd) return;
    const go = () => { usedAd = true; hp = 5; meteors = []; state = "playing"; overlay.classList.add("hidden"); syncHud(); };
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
    score = 4150; hp = 5; combo = 7; shieldAng = -0.6;
    meteors = [
      { x: cx + Math.cos(-0.55) * 145, y: cy + Math.sin(-0.55) * 145, ang: -0.55, dist: 145, spd: 0, r: 17, star: false },
      { x: cx + Math.cos(1.2) * 210, y: cy + Math.sin(1.2) * 210, ang: 1.2, dist: 210, spd: 0, r: 15, star: true },
      { x: cx + Math.cos(2.6) * 185, y: cy + Math.sin(2.6) * 185, ang: 2.6, dist: 185, spd: 0, r: 18, star: false },
      { x: cx + Math.cos(-2.1) * 230, y: cy + Math.sin(-2.1) * 230, ang: -2.1, dist: 230, spd: 0, r: 16, star: false }
    ];
    burst(cx + Math.cos(-0.6) * shieldR, cy + Math.sin(-0.6) * shieldR, "#38bdf8");
    syncHud();
  }

  requestAnimationFrame(loop);
})();
