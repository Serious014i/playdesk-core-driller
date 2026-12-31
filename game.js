(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("scoreVal");
  const gemEl = document.getElementById("gemVal");
  const bestEl = document.getElementById("bestVal");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");
  const adBtn = document.getElementById("adBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  let W = 1280, H = 720, dpr = 1;
  let state = "menu", score = 0, gems = 0, best = 0, speed = 340, muted = false, audioCtx = null, usedAd = false;

  const p = { x: 200, y: 380, vy: 0, r: 17, jumps: 2 };
  let clouds = [], gemItems = [], storms = [], particles = [];

  try { best = parseInt(localStorage.getItem("cloud_jumper_best") || "0", 10) || 0; } catch (_) {}
  bestEl.textContent = String(best);

  function saveBest() {
    const s = Math.floor(score);
    if (s > best) {
      best = s;
      bestEl.textContent = String(best);
      try { localStorage.setItem("cloud_jumper_best", String(best)); } catch (_) {}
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
    if (type === "jump") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.1);
      g.gain.setValueAtTime(0.1, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.start(now); osc.stop(now + 0.12);
    } else if (type === "gem") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(720, now);
      osc.frequency.setValueAtTime(1040, now + 0.05);
      g.gain.setValueAtTime(0.1, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.start(now); osc.stop(now + 0.16);
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth || 1280;
    H = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    p.x = Math.max(100, Math.min(220, W * 0.18));
  }

  function genAhead() {
    let lastX = clouds.length ? clouds[clouds.length - 1].x + clouds[clouds.length - 1].w : 0;
    while (lastX < W + 450) {
      const gap = 90 + Math.random() * 115;
      const w = 150 + Math.random() * 140;
      const y = H * 0.42 + Math.random() * (H * 0.34);
      clouds.push({ x: lastX + gap, y, w, h: 26 });
      if (Math.random() < 0.7) gemItems.push({ x: lastX + gap + w * 0.5, y: y - 46, got: false });
      if (Math.random() < 0.32 && lastX > 500) storms.push({ x: lastX + gap + w * 0.5, y: y - 105, r: 22 });
      lastX += gap + w;
    }
  }

  function resetGame() {
    score = 0; gems = 0; speed = 340; usedAd = false;
    clouds = [{ x: 40, y: H * 0.62, w: 360, h: 26 }];
    gemItems = []; storms = []; particles = [];
    p.y = H * 0.62 - p.r - 4; p.vy = 0; p.jumps = 2;
    genAhead();
    syncHud();
  }

  function syncHud() {
    scoreEl.textContent = String(Math.floor(score));
    gemEl.textContent = String(gems);
  }

  function jump() {
    if (state !== "playing" || p.jumps <= 0) return;
    initAudio();
    p.vy = -650;
    p.jumps--;
    sfx("jump");
    for (let i = 0; i < 8; i++) {
      particles.push({ x: p.x, y: p.y + p.r, vx: -60 - Math.random() * 90, vy: (Math.random() - 0.5) * 90, life: 0.35, color: "#fef08a" });
    }
  }

  function gameOver() {
    state = "gameover";
    saveBest();
    ovTitle.textContent = "FELL BELOW THE CLOUDS";
    ovSub.textContent = "Score: " + Math.floor(score) + "  |  Gems: " + gems + "  |  Best: " + best;
    playBtn.textContent = "RUN AGAIN";
    adBtn.classList.toggle("hidden", usedAd);
    overlay.classList.remove("hidden");
    if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
  }

  function update(dt) {
    if (state !== "playing") return;
    speed = Math.min(640, speed + dt * 7);
    score += dt * 30;

    const prevY = p.y;
    p.vy += 1650 * dt;
    p.y += p.vy * dt;

    for (const c of clouds) {
      c.x -= speed * dt;
      if (p.vy >= 0 && prevY + p.r <= c.y + 10 && p.y + p.r >= c.y && p.x + p.r * 0.6 >= c.x && p.x - p.r * 0.6 <= c.x + c.w) {
        p.y = c.y - p.r;
        p.vy = 0;
        p.jumps = 2;
      }
    }

    for (const g of gemItems) {
      g.x -= speed * dt;
      if (!g.got && Math.hypot(p.x - g.x, p.y - g.y) < p.r + 16) {
        g.got = true; gems++; score += 120; sfx("gem");
      }
    }

    for (const st of storms) {
      st.x -= speed * dt;
      if (Math.hypot(p.x - st.x, p.y - st.y) < p.r + st.r - 4) {
        gameOver();
        return;
      }
    }

    clouds = clouds.filter((c) => c.x + c.w > -80);
    gemItems = gemItems.filter((g) => !g.got && g.x > -50);
    storms = storms.filter((s) => s.x > -60);
    genAhead();

    for (let i = particles.length - 1; i >= 0; i--) {
      particles[i].x += particles[i].vx * dt; particles[i].y += particles[i].vy * dt; particles[i].life -= dt;
      if (particles[i].life <= 0) particles.splice(i, 1);
    }

    if (p.y > H + 50) { gameOver(); return; }
    syncHud();
  }

  function render() {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#1d1440");
    sky.addColorStop(0.55, "#6b2d5c");
    sky.addColorStop(1, "#f2845c");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    for (const c of clouds) {
      ctx.fillStyle = "#fff7ed";
      ctx.beginPath(); ctx.roundRect(c.x, c.y, c.w, c.h, 14); ctx.fill();
      ctx.beginPath(); ctx.arc(c.x + c.w * 0.25, c.y, 18, 0, Math.PI * 2); ctx.arc(c.x + c.w * 0.65, c.y - 2, 22, 0, Math.PI * 2); ctx.fill();
    }

    for (const g of gemItems) {
      if (g.got) continue;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = "#facc15";
      ctx.fillRect(-10, -10, 20, 20);
      ctx.strokeStyle = "#fef9c3"; ctx.lineWidth = 2; ctx.strokeRect(-10, -10, 20, 20);
      ctx.restore();
    }

    for (const st of storms) {
      ctx.fillStyle = "#4c1d95";
      ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#c084fc"; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = "#fde047";
      ctx.beginPath(); ctx.moveTo(st.x + 2, st.y - 10); ctx.lineTo(st.x - 6, st.y + 2); ctx.lineTo(st.x + 1, st.y + 2); ctx.lineTo(st.x - 3, st.y + 12); ctx.lineTo(st.x + 7, st.y - 1); ctx.lineTo(st.x, st.y - 1); ctx.closePath(); ctx.fill();
    }

    ctx.fillStyle = "#38bdf8";
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#e0f2fe"; ctx.lineWidth = 3; ctx.stroke();

    for (const pt of particles) {
      ctx.globalAlpha = Math.max(0, pt.life * 2.5);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") { e.preventDefault(); jump(); }
  });
  canvas.addEventListener("pointerdown", () => { jump(); });
  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });
  playBtn.addEventListener("click", () => { initAudio(); resetGame(); state = "playing"; overlay.classList.add("hidden"); });
  adBtn.addEventListener("click", () => {
    if (usedAd) return;
    const go = () => { usedAd = true; p.y = H * 0.35; p.vy = -450; p.jumps = 2; storms = []; state = "playing"; overlay.classList.add("hidden"); };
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
    score = 2180; gems = 14;
    p.x = W * 0.32; p.y = H * 0.44;
    clouds = [
      { x: W * 0.10, y: H * 0.64, w: 240, h: 26 },
      { x: W * 0.42, y: H * 0.56, w: 220, h: 26 },
      { x: W * 0.72, y: H * 0.66, w: 240, h: 26 }
    ];
    gemItems = [
      { x: W * 0.52, y: H * 0.44, got: false },
      { x: W * 0.80, y: H * 0.54, got: false }
    ];
    storms = [{ x: W * 0.64, y: H * 0.38, r: 24 }];
    syncHud();
  }

  requestAnimationFrame(loop);
})();
