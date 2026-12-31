(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("scoreVal");
  const timeEl = document.getElementById("timeVal");
  const shieldEl = document.getElementById("shieldVal");
  const bestEl = document.getElementById("bestVal");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");
  const adBtn = document.getElementById("adBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  let W = 1280, H = 720, dpr = 1;
  let state = "menu", score = 0, survived = 0, best = 0, muted = false, audioCtx = null, usedAd = false;

  try { best = parseInt(localStorage.getItem("laser_dodger_best") || "0", 10) || 0; } catch (_) {}
  bestEl.textContent = String(best);

  function saveBest() {
    if (score > best) {
      best = score;
      bestEl.textContent = String(best);
      try { localStorage.setItem("laser_dodger_best", String(best)); } catch (_) {}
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
    if (type === "beam") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.start(now); osc.stop(now + 0.16);
    } else if (type === "prism") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.setValueAtTime(960, now + 0.06);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.start(now); osc.stop(now + 0.16);
    } else if (type === "hit") {
      osc.type = "square";
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.25);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.start(now); osc.stop(now + 0.27);
    }
  }

  const keys = { up: false, down: false, left: false, right: false };
  const player = { x: 640, y: 360, r: 14, shield: 1, invuln: 0, dashCd: 0 };
  let lasers = [], prisms = [], particles = [], pointer = null, spawnTimer = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth || 1280;
    H = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawnPrism() {
    prisms.push({ x: 80 + Math.random() * (W - 160), y: 95 + Math.random() * (H - 170), r: 13 });
  }

  function spawnLaser() {
    const mode = Math.random();
    let x1, y1, x2, y2;
    if (mode < 0.38) {
      const y = 75 + Math.random() * (H - 140);
      x1 = 0; y1 = y; x2 = W; y2 = y;
    } else if (mode < 0.76) {
      const x = 75 + Math.random() * (W - 150);
      x1 = x; y1 = 0; x2 = x; y2 = H;
    } else {
      const ang = Math.random() * Math.PI;
      const cx = player.x + (Math.random() - 0.5) * 180;
      const cy = player.y + (Math.random() - 0.5) * 140;
      const dx = Math.cos(ang) * 1600, dy = Math.sin(ang) * 1600;
      x1 = cx - dx; y1 = cy - dy; x2 = cx + dx; y2 = cy + dy;
    }
    lasers.push({ x1, y1, x2, y2, warn: Math.max(0.55, 1.05 - survived * 0.008), active: 0.42, fired: false, w: 18 });
  }

  function distPointSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const lenSq = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function resetGame() {
    score = 0; survived = 0; usedAd = false; spawnTimer = 0.6;
    player.x = W * 0.5; player.y = H * 0.5; player.shield = 1; player.invuln = 0; player.dashCd = 0;
    lasers = []; prisms = []; particles = [];
    for (let i = 0; i < 3; i++) spawnPrism();
    syncHud();
  }

  function syncHud() {
    scoreEl.textContent = String(Math.floor(score));
    timeEl.textContent = survived.toFixed(1) + "s";
    shieldEl.textContent = String(player.shield);
  }

  function dash() {
    if (state !== "playing" || player.dashCd > 0) return;
    player.dashCd = 1.4;
    player.invuln = Math.max(player.invuln, 0.3);
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      particles.push({ x: player.x, y: player.y, vx: Math.cos(a) * 140, vy: Math.sin(a) * 140, life: 0.35, color: "#38bdf8" });
    }
  }

  function update(dt) {
    if (state !== "playing") return;
    survived += dt;
    score += dt * 15;
    if (player.invuln > 0) player.invuln -= dt;
    if (player.dashCd > 0) player.dashCd -= dt;

    let ix = 0, iy = 0;
    if (keys.left) ix -= 1;
    if (keys.right) ix += 1;
    if (keys.up) iy -= 1;
    if (keys.down) iy += 1;
    if (pointer && ix === 0 && iy === 0) {
      const dx = pointer.x - player.x, dy = pointer.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d > 8) { ix = dx / d; iy = dy / d; }
    }
    const len = Math.hypot(ix, iy);
    if (len > 0) { ix /= len; iy /= len; }
    const spd = player.invuln > 0 && player.dashCd > 1.1 ? 560 : 340;
    player.x = Math.max(24, Math.min(W - 24, player.x + ix * spd * dt));
    player.y = Math.max(66, Math.min(H - 24, player.y + iy * spd * dt));

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      const count = 1 + Math.min(3, Math.floor(survived / 14));
      for (let k = 0; k < count; k++) spawnLaser();
      spawnTimer = Math.max(0.42, 1.15 - survived * 0.012);
    }

    for (let i = lasers.length - 1; i >= 0; i--) {
      const l = lasers[i];
      if (l.warn > 0) {
        l.warn -= dt;
        if (l.warn <= 0 && !l.fired) { l.fired = true; sfx("beam"); }
      } else {
        l.active -= dt;
        if (player.invuln <= 0 && distPointSeg(player.x, player.y, l.x1, l.y1, l.x2, l.y2) < player.r + l.w * 0.42) {
          sfx("hit");
          if (player.shield > 0) {
            player.shield -= 1;
            player.invuln = 1.2;
          } else {
            state = "gameover";
            saveBest();
            ovTitle.textContent = "VAPORIZED!";
            ovSub.textContent = "Score: " + Math.floor(score) + "  |  Time: " + survived.toFixed(1) + "s  |  Best: " + Math.floor(best);
            playBtn.textContent = "TRY AGAIN";
            adBtn.classList.toggle("hidden", usedAd);
            overlay.classList.remove("hidden");
            if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
            return;
          }
        }
        if (l.active <= 0) lasers.splice(i, 1);
      }
    }

    for (let i = prisms.length - 1; i >= 0; i--) {
      if (Math.hypot(player.x - prisms[i].x, player.y - prisms[i].y) < player.r + prisms[i].r + 4) {
        score += 120;
        sfx("prism");
        for (let k = 0; k < 10; k++) {
          const a = Math.random() * Math.PI * 2;
          particles.push({ x: prisms[i].x, y: prisms[i].y, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, life: 0.4, color: "#22d3ee" });
        }
        prisms.splice(i, 1);
        spawnPrism();
      }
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
    ctx.fillStyle = "#090714";
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(168, 85, 247, 0.1)";
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    for (const l of lasers) {
      ctx.save();
      if (l.warn > 0) {
        ctx.strokeStyle = "rgba(251, 113, 133, 0.55)";
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 8]);
        ctx.beginPath(); ctx.moveTo(l.x1, l.y1); ctx.lineTo(l.x2, l.y2); ctx.stroke();
      } else {
        ctx.strokeStyle = "rgba(244, 63, 94, 0.4)";
        ctx.lineWidth = l.w + 12;
        ctx.beginPath(); ctx.moveTo(l.x1, l.y1); ctx.lineTo(l.x2, l.y2); ctx.stroke();
        ctx.strokeStyle = "#f43f5e";
        ctx.lineWidth = l.w;
        ctx.beginPath(); ctx.moveTo(l.x1, l.y1); ctx.lineTo(l.x2, l.y2); ctx.stroke();
        ctx.strokeStyle = "#fff1f2";
        ctx.lineWidth = l.w * 0.35;
        ctx.beginPath(); ctx.moveTo(l.x1, l.y1); ctx.lineTo(l.x2, l.y2); ctx.stroke();
      }
      ctx.restore();
    }

    for (const p of prisms) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = "#22d3ee";
      ctx.fillRect(-10, -10, 20, 20);
      ctx.strokeStyle = "#cffafe"; ctx.lineWidth = 2; ctx.strokeRect(-10, -10, 20, 20);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(player.x, player.y);
    if (player.shield > 0) {
      ctx.strokeStyle = "rgba(56, 189, 248, 0.7)";
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, player.r + 7, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = player.invuln > 0 ? "#fde047" : "#38bdf8";
    ctx.beginPath(); ctx.arc(0, 0, player.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(0, 0, player.r * 0.45, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    for (const pt of particles) {
      ctx.globalAlpha = Math.max(0, pt.life * 2.5);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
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
    if (e.code === "ArrowUp" || e.code === "KeyW") keys.up = true;
    if (e.code === "ArrowDown" || e.code === "KeyS") keys.down = true;
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = true;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = true;
    if (e.code === "Space") { e.preventDefault(); dash(); }
  });
  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowUp" || e.code === "KeyW") keys.up = false;
    if (e.code === "ArrowDown" || e.code === "KeyS") keys.down = false;
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = false;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = false;
  });
  canvas.addEventListener("pointerdown", (e) => { initAudio(); pointer = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener("pointermove", (e) => { if (pointer) pointer = { x: e.clientX, y: e.clientY }; });
  window.addEventListener("pointerup", () => { pointer = null; });

  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });
  playBtn.addEventListener("click", () => { initAudio(); resetGame(); state = "playing"; overlay.classList.add("hidden"); });
  adBtn.addEventListener("click", () => {
    if (usedAd) return;
    const go = () => { usedAd = true; player.shield = 2; player.invuln = 2; lasers = []; state = "playing"; overlay.classList.add("hidden"); syncHud(); };
    if (window.PlayDeskAds) window.PlayDeskAds.requestRewarded(go, go); else go();
  });

  window.addEventListener("resize", resize);
  resize();

  if (THUMB_MODE) {
    state = "playing";
    overlay.classList.add("hidden");
    score = 1940; survived = 42.6; player.x = W * 0.48; player.y = H * 0.52; player.shield = 1;
    lasers = [
      { x1: 0, y1: H * 0.28, x2: W, y2: H * 0.28, warn: 0, active: 0.4, fired: true, w: 18 },
      { x1: W * 0.30, y1: 0, x2: W * 0.30, y2: H, warn: 0, active: 0.4, fired: true, w: 18 },
      { x1: W * 0.72, y1: 0, x2: W * 0.56, y2: H, warn: 0, active: 0.4, fired: true, w: 18 },
      { x1: 0, y1: H * 0.74, x2: W, y2: H * 0.74, warn: 0.5, active: 0.4, fired: false, w: 18 }
    ];
    prisms = [
      { x: W * 0.42, y: H * 0.42, r: 13 },
      { x: W * 0.78, y: H * 0.48, r: 13 },
      { x: W * 0.18, y: H * 0.62, r: 13 }
    ];
    syncHud();
  }

  requestAnimationFrame(loop);
})();
