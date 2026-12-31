(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("scoreVal");
  const orbEl = document.getElementById("orbVal");
  const bestEl = document.getElementById("bestVal");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");
  const adBtn = document.getElementById("adBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  let W = 1280, H = 720, dpr = 1, ceilY = 120, floorY = 600;
  let state = "menu", score = 0, orbCount = 0, best = 0, speed = 380, muted = false, audioCtx = null, usedAd = false;

  try { best = parseInt(localStorage.getItem("gravity_flip_best") || "0", 10) || 0; } catch (_) {}
  bestEl.textContent = String(best);

  function saveBest() {
    const s = Math.floor(score);
    if (s > best) {
      best = s;
      bestEl.textContent = String(best);
      try { localStorage.setItem("gravity_flip_best", String(best)); } catch (_) {}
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
    if (type === "flip") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(player.gDir > 0 ? 320 : 540, now);
      osc.frequency.exponentialRampToValueAtTime(player.gDir > 0 ? 600 : 280, now + 0.09);
      g.gain.setValueAtTime(0.1, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now); osc.stop(now + 0.11);
    } else if (type === "orb") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(720, now);
      osc.frequency.setValueAtTime(1020, now + 0.05);
      g.gain.setValueAtTime(0.1, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now); osc.stop(now + 0.15);
    } else if (type === "crash") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(40, now + 0.24);
      g.gain.setValueAtTime(0.15, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now); osc.stop(now + 0.26);
    }
  }

  const player = { x: 220, y: 570, vy: 0, size: 28, gDir: 1, grounded: true, rot: 0, trail: [] };
  let spikes = [], orbs = [], particles = [], spawnTimer = 0, distX = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth || 1280;
    H = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const band = Math.max(70, Math.min(120, H * 0.16));
    ceilY = band;
    floorY = H - band;
    player.x = Math.max(100, Math.min(240, W * 0.2));
  }

  function flipGravity() {
    if (state !== "playing" || !player.grounded) return;
    initAudio();
    player.gDir *= -1;
    player.grounded = false;
    player.vy = player.gDir * 240;
    sfx("flip");
    for (let i = 0; i < 8; i++) {
      particles.push({ x: player.x, y: player.y, vx: -60 - Math.random() * 120, vy: (Math.random() - 0.5) * 140, life: 0.35, color: "#22d3ee" });
    }
  }

  function spawnObstacle() {
    const top = Math.random() < 0.5;
    const count = Math.random() < 0.45 ? 2 : 1;
    const baseX = W + 60;
    for (let i = 0; i < count; i++) {
      spikes.push({ x: baseX + i * 36, top, w: 34, h: 36 + Math.random() * 18 });
    }
    if (Math.random() < 0.65) {
      orbs.push({ x: baseX + 18, y: top ? floorY - 46 : ceilY + 46, r: 12 });
    }
  }

  function resetGame() {
    score = 0; orbCount = 0; speed = 390; usedAd = false; distX = 0;
    player.gDir = 1; player.y = floorY - player.size * 0.5; player.vy = 0; player.grounded = true; player.rot = 0; player.trail = [];
    spikes = []; orbs = []; particles = []; spawnTimer = 0.7;
    syncHud();
  }

  function syncHud() {
    scoreEl.textContent = String(Math.floor(score));
    orbEl.textContent = String(orbCount);
  }

  function update(dt) {
    if (state !== "playing") return;
    speed = Math.min(760, speed + dt * 9);
    distX += speed * dt;
    score += dt * 25;

    player.vy += player.gDir * 2900 * dt;
    player.y += player.vy * dt;
    if (player.y + player.size * 0.5 >= floorY) {
      player.y = floorY - player.size * 0.5;
      player.vy = 0;
      player.grounded = true;
    }
    if (player.y - player.size * 0.5 <= ceilY) {
      player.y = ceilY + player.size * 0.5;
      player.vy = 0;
      player.grounded = true;
    }
    player.rot += player.gDir * (player.grounded ? 4 : 9) * dt;
    player.trail.push({ x: player.x, y: player.y });
    for (let i = player.trail.length - 1; i >= 0; i--) {
      player.trail[i].x -= speed * dt;
      if (player.trail[i].x < -30) player.trail.splice(i, 1);
    }

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnObstacle();
      spawnTimer = Math.max(0.45, 1.08 - (speed - 390) * 0.0012);
    }

    for (let i = spikes.length - 1; i >= 0; i--) {
      const s = spikes[i];
      s.x -= speed * dt;
      const sx = s.x + s.w * 0.5;
      const sy = s.top ? ceilY + s.h * 0.5 : floorY - s.h * 0.5;
      if (Math.abs(player.x - sx) < player.size * 0.42 + s.w * 0.34 && Math.abs(player.y - sy) < player.size * 0.42 + s.h * 0.38) {
        sfx("crash");
        state = "gameover";
        saveBest();
        ovTitle.textContent = "SHATTERED!";
        ovSub.textContent = "Score: " + Math.floor(score) + "  |  Orbs: " + orbCount + "  |  Best: " + best;
        playBtn.textContent = "RUN AGAIN";
        adBtn.classList.toggle("hidden", usedAd);
        overlay.classList.remove("hidden");
        if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
        return;
      }
      if (s.x + s.w < -40) spikes.splice(i, 1);
    }

    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i];
      o.x -= speed * dt;
      if (Math.hypot(player.x - o.x, player.y - o.y) < player.size * 0.5 + o.r + 4) {
        orbCount++;
        score += 100;
        sfx("orb");
        for (let k = 0; k < 10; k++) {
          const a = Math.random() * Math.PI * 2;
          particles.push({ x: o.x, y: o.y, vx: Math.cos(a) * 140, vy: Math.sin(a) * 140, life: 0.35, color: "#fde047" });
        }
        orbs.splice(i, 1);
      } else if (o.x < -40) orbs.splice(i, 1);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      particles[i].x += particles[i].vx * dt;
      particles[i].y += particles[i].vy * dt;
      particles[i].life -= dt;
      if (particles[i].life <= 0) particles.splice(i, 1);
    }
    syncHud();
  }

  function render() {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0b1126");
    bg.addColorStop(0.5, "#151a3d");
    bg.addColorStop(1, "#0b1126");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(99, 102, 241, 0.14)";
    ctx.lineWidth = 1;
    const offX = -(distX * 0.5 % 72);
    for (let x = offX; x < W; x += 72) {
      ctx.beginPath(); ctx.moveTo(x, ceilY); ctx.lineTo(x, floorY); ctx.stroke();
    }

    ctx.fillStyle = "#1e1b4b";
    ctx.fillRect(0, 0, W, ceilY);
    ctx.fillRect(0, floorY, W, H - floorY);
    ctx.fillStyle = "#22d3ee";
    ctx.fillRect(0, ceilY - 4, W, 4);
    ctx.fillRect(0, floorY, W, 4);

    if (player.trail.length > 1) {
      ctx.strokeStyle = "rgba(34, 211, 238, 0.45)";
      ctx.lineWidth = 6;
      ctx.beginPath();
      for (let i = 0; i < player.trail.length; i++) {
        if (i === 0) ctx.moveTo(player.trail[i].x, player.trail[i].y);
        else ctx.lineTo(player.trail[i].x, player.trail[i].y);
      }
      ctx.stroke();
    }

    for (const s of spikes) {
      ctx.fillStyle = "#f43f5e";
      ctx.beginPath();
      if (s.top) {
        ctx.moveTo(s.x, ceilY);
        ctx.lineTo(s.x + s.w * 0.5, ceilY + s.h);
        ctx.lineTo(s.x + s.w, ceilY);
      } else {
        ctx.moveTo(s.x, floorY);
        ctx.lineTo(s.x + s.w * 0.5, floorY - s.h);
        ctx.lineTo(s.x + s.w, floorY);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#fda4af"; ctx.lineWidth = 2; ctx.stroke();
    }

    for (const o of orbs) {
      ctx.fillStyle = "#fde047";
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();
    }

    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.rot);
    ctx.fillStyle = "#22d3ee";
    ctx.fillRect(-player.size * 0.5, -player.size * 0.5, player.size, player.size);
    ctx.strokeStyle = "#ecfeff"; ctx.lineWidth = 3;
    ctx.strokeRect(-player.size * 0.5, -player.size * 0.5, player.size, player.size);
    ctx.restore();

    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life * 2.5);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" || e.code === "ArrowUp" || e.code === "ArrowDown" || e.code === "KeyW" || e.code === "KeyS") {
      e.preventDefault();
      flipGravity();
    }
  });
  canvas.addEventListener("pointerdown", () => { flipGravity(); });
  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });
  playBtn.addEventListener("click", () => { initAudio(); resetGame(); state = "playing"; overlay.classList.add("hidden"); });
  adBtn.addEventListener("click", () => {
    if (usedAd) return;
    const go = () => { usedAd = true; spikes = spikes.filter((s) => s.x > player.x + 260); state = "playing"; overlay.classList.add("hidden"); };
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
    score = 3150; orbCount = 19;
    player.y = ceilY + 80; player.rot = 0.6;
    for (let i = 0; i < 12; i++) player.trail.push({ x: player.x - i * 16, y: player.y + Math.pow(i, 1.5) * 6 });
    spikes = [
      { x: W * 0.36, top: false, w: 36, h: 48 },
      { x: W * 0.36 + 38, top: false, w: 36, h: 48 },
      { x: W * 0.56, top: true, w: 36, h: 52 },
      { x: W * 0.74, top: false, w: 36, h: 46 }
    ];
    orbs = [
      { x: W * 0.40, y: ceilY + 55, r: 13 },
      { x: W * 0.58, y: floorY - 55, r: 13 },
      { x: W * 0.76, y: ceilY + 55, r: 13 }
    ];
    syncHud();
  }

  requestAnimationFrame(loop);
})();
