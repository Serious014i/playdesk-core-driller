(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("scoreVal");
  const starEl = document.getElementById("starVal");
  const bestEl = document.getElementById("bestVal");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");
  const adBtn = document.getElementById("adBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  let W = 1280, H = 720, dpr = 1;
  let state = "menu", altitude = 0, stars = 0, best = 0, muted = false, audioCtx = null, usedAd = false;

  try { best = parseInt(localStorage.getItem("trampoline_sky_best") || "0", 10) || 0; } catch (_) {}
  bestEl.textContent = best + "m";

  function saveBest() {
    if (altitude > best) {
      best = altitude;
      bestEl.textContent = best + "m";
      try { localStorage.setItem("trampoline_sky_best", String(best)); } catch (_) {}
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
    if (type === "bounce") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(560, now + 0.11);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start(now); osc.stop(now + 0.13);
    } else if (type === "spring") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(1120, now + 0.22);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now); osc.stop(now + 0.25);
    } else if (type === "star") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(740, now);
      osc.frequency.setValueAtTime(1040, now + 0.06);
      g.gain.setValueAtTime(0.1, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now); osc.stop(now + 0.17);
    } else if (type === "fall") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(70, now + 0.35);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.start(now); osc.stop(now + 0.37);
    }
  }

  const keys = { left: false, right: false };
  const player = { x: 640, y: 500, vx: 0, vy: 0, r: 16, squash: 0 };
  let pads = [], starItems = [], particles = [], camY = 0, pointerX = null;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth || 1280;
    H = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 50 + Math.random() * 140;
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.45, color });
    }
  }

  function makePad(y, forceNormal) {
    const pw = Math.max(76, 108 - altitude * 0.015);
    const x = 40 + Math.random() * Math.max(60, W - pw - 80);
    const r = Math.random();
    let kind = "normal";
    if (!forceNormal) {
      if (r < 0.16) kind = "spring";
      else if (r < 0.36) kind = "moving";
      else if (r < 0.52) kind = "fragile";
    }
    const pad = { x, y, w: pw, h: 14, kind, dir: Math.random() < 0.5 ? 1 : -1, spd: 85 + Math.random() * 75, broken: false };
    if (Math.random() < 0.25 && !forceNormal) {
      starItems.push({ x: x + pw * 0.5, y: y - 34, collected: false });
    }
    return pad;
  }

  function resetGame() {
    altitude = 0; stars = 0; usedAd = false; camY = 0;
    player.x = W * 0.5; player.y = H - 120; player.vx = 0; player.vy = -780; player.squash = 0;
    pads = []; starItems = []; particles = [];
    pads.push({ x: W * 0.5 - 70, y: H - 70, w: 140, h: 16, kind: "normal", dir: 1, spd: 0, broken: false });
    let y = H - 155;
    while (y > -H) {
      pads.push(makePad(y, y > H - 300));
      y -= 78 + Math.random() * 34;
    }
    syncHud();
  }

  function syncHud() {
    scoreEl.textContent = altitude + "m";
    starEl.textContent = String(stars);
  }

  function update(dt) {
    if (state !== "playing") return;

    const accel = 1800;
    if (pointerX !== null) {
      const diff = pointerX - player.x;
      player.vx += Math.max(-1, Math.min(1, diff / 80)) * accel * dt;
    } else {
      if (keys.left) player.vx -= accel * dt;
      if (keys.right) player.vx += accel * dt;
    }
    player.vx *= Math.pow(0.004, dt);
    player.vx = Math.max(-520, Math.min(520, player.vx));
    player.x += player.vx * dt;
    if (player.x < -16) player.x = W + 16;
    if (player.x > W + 16) player.x = -16;

    const prevY = player.y;
    player.vy += 1450 * dt;
    player.y += player.vy * dt;
    if (player.squash > 0) player.squash = Math.max(0, player.squash - dt * 5);

    for (const p of pads) {
      if (p.kind === "moving") {
        p.x += p.dir * p.spd * dt;
        if (p.x < 16) { p.x = 16; p.dir = 1; }
        if (p.x + p.w > W - 16) { p.x = W - 16 - p.w; p.dir = -1; }
      }
      if (!p.broken && player.vy > 0 && prevY + player.r <= p.y + 8 && player.y + player.r >= p.y && player.x >= p.x - 10 && player.x <= p.x + p.w + 10) {
        if (p.kind === "spring") {
          player.vy = -1260;
          player.squash = 1;
          sfx("spring");
          spawnParticles(player.x, p.y, "#f472b6", 16);
        } else if (p.kind === "fragile") {
          player.vy = -760;
          player.squash = 0.7;
          p.broken = true;
          sfx("bounce");
          spawnParticles(p.x + p.w * 0.5, p.y, "#fbbf24", 10);
        } else {
          player.vy = -820;
          player.squash = 0.8;
          sfx("bounce");
          spawnParticles(player.x, p.y, "#38bdf8", 8);
        }
      }
    }

    for (const s of starItems) {
      if (!s.collected && Math.hypot(player.x - s.x, player.y - s.y) < 28) {
        s.collected = true;
        stars++;
        altitude += 25;
        sfx("star");
        spawnParticles(s.x, s.y, "#fde047", 12);
      }
    }

    if (player.y < camY + H * 0.42) {
      camY = player.y - H * 0.42;
      const newAlt = Math.max(altitude, Math.floor(-camY * 0.14) + stars * 25);
      altitude = newAlt;
    }

    let highestY = camY;
    for (const p of pads) if (p.y < highestY) highestY = p.y;
    while (highestY > camY - H * 0.6) {
      highestY -= 78 + Math.random() * 38;
      pads.push(makePad(highestY, false));
    }

    pads = pads.filter((p) => p.y < camY + H + 80);
    starItems = starItems.filter((s) => !s.collected && s.y < camY + H + 80);

    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    if (player.y - camY > H + 45) {
      sfx("fall");
      state = "gameover";
      saveBest();
      ovTitle.textContent = "FELL OUT OF THE SKY";
      ovSub.textContent = "Altitude: " + altitude + "m  |  Stars: " + stars + "  |  Best: " + best + "m";
      playBtn.textContent = "CLIMB AGAIN";
      adBtn.classList.toggle("hidden", usedAd);
      overlay.classList.remove("hidden");
      if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
    }
    syncHud();
  }

  function render() {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0b0f2a");
    bg.addColorStop(0.55, "#1e1b4b");
    bg.addColorStop(1, "#3b1d5e");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "rgba(255,255,255,0.22)";
    for (let i = 0; i < 36; i++) {
      const sx = (i * 193) % W;
      const sy = ((i * 127 - camY * 0.25) % H + H) % H;
      ctx.fillRect(sx, sy, 2, 2);
    }

    ctx.save();
    ctx.translate(0, -camY);

    for (const p of pads) {
      if (p.broken) continue;
      const col = p.kind === "spring" ? "#f472b6" : p.kind === "moving" ? "#22d3ee" : p.kind === "fragile" ? "#fbbf24" : "#818cf8";
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.w, p.h, 7);
      ctx.fill();
      if (p.kind === "spring") {
        ctx.fillStyle = "#fdf2f8";
        ctx.fillRect(p.x + p.w * 0.35, p.y - 6, p.w * 0.3, 6);
      }
    }

    for (const s of starItems) {
      if (s.collected) continue;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const rad = i % 2 === 0 ? 13 : 6;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(player.x, player.y);
    const sx = 1 + player.squash * 0.28;
    const sy = 1 - player.squash * 0.25;
    ctx.scale(sx, sy);
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath(); ctx.arc(0, 0, player.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#e0f2fe"; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = "#0f172a";
    ctx.beginPath(); ctx.arc(-5, -3, 3, 0, Math.PI * 2); ctx.arc(5, -3, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    for (const pt of particles) {
      ctx.globalAlpha = Math.max(0, pt.life * 2);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!THUMB_MODE) update(dt);
    render();
    requestAnimationFrame(loop);
  }

  window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = true;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = true;
  });
  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = false;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = false;
  });
  canvas.addEventListener("pointerdown", (e) => { initAudio(); pointerX = e.clientX; });
  canvas.addEventListener("pointermove", (e) => { if (pointerX !== null) pointerX = e.clientX; });
  window.addEventListener("pointerup", () => { pointerX = null; });

  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });
  playBtn.addEventListener("click", () => { initAudio(); resetGame(); state = "playing"; overlay.classList.add("hidden"); });
  adBtn.addEventListener("click", () => {
    if (usedAd) return;
    const go = () => {
      usedAd = true;
      player.y = camY + H * 0.55;
      player.vy = -1150;
      state = "playing";
      overlay.classList.add("hidden");
    };
    if (window.PlayDeskAds) window.PlayDeskAds.requestRewarded(go, go); else go();
  });

  window.addEventListener("resize", resize);
  resize();

  if (THUMB_MODE) {
    state = "playing";
    overlay.classList.add("hidden");
    altitude = 640; stars = 12; camY = 0;
    player.x = W * 0.48; player.y = H * 0.42; player.squash = 0.2;
    syncHud();
    pads = [
      { x: W * 0.43, y: H * 0.60, w: 112, h: 14, kind: "spring", dir: 1, spd: 0, broken: false },
      { x: W * 0.26, y: H * 0.46, w: 108, h: 14, kind: "moving", dir: 1, spd: 0, broken: false },
      { x: W * 0.64, y: H * 0.36, w: 108, h: 14, kind: "normal", dir: 1, spd: 0, broken: false },
      { x: W * 0.36, y: H * 0.22, w: 104, h: 14, kind: "fragile", dir: 1, spd: 0, broken: false },
      { x: W * 0.58, y: H * 0.74, w: 112, h: 14, kind: "normal", dir: 1, spd: 0, broken: false },
      { x: W * 0.18, y: H * 0.78, w: 112, h: 14, kind: "normal", dir: 1, spd: 0, broken: false }
    ];
    starItems = [
      { x: W * 0.48, y: H * 0.29, collected: false },
      { x: W * 0.69, y: H * 0.28, collected: false }
    ];
    spawnParticles(W * 0.48, H * 0.58, "#f472b6", 18);
  }

  requestAnimationFrame(loop);
})();
