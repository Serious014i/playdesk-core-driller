(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("scoreVal");
  const timeEl = document.getElementById("timeVal");
  const streakEl = document.getElementById("streakVal");
  const bestEl = document.getElementById("bestVal");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");
  const adBtn = document.getElementById("adBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  const COLORS = ["#f43f5e", "#38bdf8", "#34d399", "#a78bfa", "#fb923c"];
  let W = 1280, H = 720, dpr = 1;
  let state = "menu", score = 0, timeLeft = 45, streak = 1, best = 0, muted = false, audioCtx = null, usedAd = false;
  let balloons = [], particles = [], pops = [], spawnTimer = 0, elapsed = 0, aimX = 640, aimY = 360;

  try { best = parseInt(localStorage.getItem("balloon_sniper_best") || "0", 10) || 0; } catch (_) {}
  bestEl.textContent = String(best);

  function saveBest() {
    if (score > best) {
      best = score;
      bestEl.textContent = String(best);
      try { localStorage.setItem("balloon_sniper_best", String(best)); } catch (_) {}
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
    if (type === "pop") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(420 + streak * 50, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.08);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now); osc.stop(now + 0.1);
    } else if (type === "gold") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(780, now);
      osc.frequency.setValueAtTime(1180, now + 0.07);
      g.gain.setValueAtTime(0.13, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.start(now); osc.stop(now + 0.21);
    } else if (type === "bomb") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(40, now + 0.25);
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
  }

  function spawnBalloon() {
    const r = Math.random();
    const kind = r < 0.14 ? "gold" : r < 0.28 ? "bomb" : "normal";
    const rad = kind === "gold" ? 22 : kind === "bomb" ? 28 : 26 + Math.random() * 14;
    balloons.push({
      x: 60 + Math.random() * (W - 120),
      y: H + rad + 20,
      vy: -(95 + Math.random() * 115 + (kind === "gold" ? 75 : 0)),
      sway: 18 + Math.random() * 34,
      phase: Math.random() * 6,
      r: rad,
      kind,
      color: kind === "gold" ? "#facc15" : kind === "bomb" ? "#1e293b" : COLORS[Math.floor(Math.random() * COLORS.length)]
    });
  }

  function resetGame() {
    score = 0; timeLeft = 45; streak = 1; usedAd = false;
    balloons = []; particles = []; pops = []; spawnTimer = 0.2;
    syncHud();
  }

  function syncHud() {
    scoreEl.textContent = String(score);
    timeEl.textContent = Math.max(0, Math.ceil(timeLeft)) + "s";
    streakEl.textContent = "x" + streak;
  }

  function burst(x, y, col, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 60 + Math.random() * 180;
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.45, color: col });
    }
  }

  function update(dt) {
    elapsed += dt;
    if (state !== "playing") return;
    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      state = "gameover";
      saveBest();
      ovTitle.textContent = "ROUND COMPLETE!";
      ovSub.textContent = "Score: " + score + "  |  Best: " + best;
      playBtn.textContent = "PLAY AGAIN";
      adBtn.classList.toggle("hidden", usedAd);
      overlay.classList.remove("hidden");
      if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
      syncHud();
      return;
    }

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnBalloon();
      spawnTimer = Math.max(0.28, 0.62 - (45 - timeLeft) * 0.006);
    }

    for (let i = balloons.length - 1; i >= 0; i--) {
      const b = balloons[i];
      b.y += b.vy * dt;
      b.x += Math.sin(elapsed * 2.4 + b.phase) * b.sway * dt;
      if (b.y < -b.r - 50) balloons.splice(i, 1);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      particles[i].x += particles[i].vx * dt;
      particles[i].y += particles[i].vy * dt;
      particles[i].life -= dt;
      if (particles[i].life <= 0) particles.splice(i, 1);
    }
    for (let i = pops.length - 1; i >= 0; i--) {
      pops[i].y -= 36 * dt;
      pops[i].life -= dt;
      if (pops[i].life <= 0) pops.splice(i, 1);
    }
    syncHud();
  }

  function render() {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#120926");
    bg.addColorStop(0.6, "#241142");
    bg.addColorStop(1, "#3b1752");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.fillRect((i * 179) % W, (i * 97) % (H * 0.65), 2, 2);
    }

    for (const b of balloons) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, b.r * 1.15); ctx.quadraticCurveTo(6, b.r * 1.7, -4, b.r * 2.2); ctx.stroke();

      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.ellipse(0, 0, b.r, b.r * 1.18, 0, 0, Math.PI * 2); ctx.fill();
      if (b.kind === "bomb") {
        ctx.strokeStyle = "#f43f5e"; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = "#f43f5e";
        ctx.font = "800 18px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("X", 0, 1);
      } else {
        ctx.fillStyle = "rgba(255,255,255,0.32)";
        ctx.beginPath(); ctx.ellipse(-b.r * 0.3, -b.r * 0.35, b.r * 0.22, b.r * 0.38, -0.35, 0, Math.PI * 2); ctx.fill();
        if (b.kind === "gold") {
          ctx.fillStyle = "#422006";
          ctx.font = "800 14px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText("3X", 0, 2);
        }
      }
      ctx.restore();
    }

    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life * 2.2);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const p of pops) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.font = "800 20px system-ui";
      ctx.textAlign = "center";
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;

    if (state === "playing") {
      ctx.strokeStyle = "rgba(250, 204, 21, 0.8)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(aimX, aimY, 18, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(aimX - 24, aimY); ctx.lineTo(aimX - 10, aimY);
      ctx.moveTo(aimX + 10, aimY); ctx.lineTo(aimX + 24, aimY);
      ctx.moveTo(aimX, aimY - 24); ctx.lineTo(aimX, aimY - 10);
      ctx.moveTo(aimX, aimY + 10); ctx.lineTo(aimX, aimY + 24);
      ctx.stroke();
    }
  }

  canvas.addEventListener("pointermove", (e) => {
    const rect = canvas.getBoundingClientRect();
    aimX = e.clientX - rect.left;
    aimY = e.clientY - rect.top;
  });

  canvas.addEventListener("pointerdown", (e) => {
    initAudio();
    if (state !== "playing") return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    aimX = x; aimY = y;

    for (let i = balloons.length - 1; i >= 0; i--) {
      const b = balloons[i];
      if (Math.hypot(x - b.x, y - b.y) <= b.r * 1.25) {
        if (b.kind === "bomb") {
          streak = 1;
          score = Math.max(0, score - 120);
          sfx("bomb");
          burst(b.x, b.y, "#f43f5e", 18);
          pops.push({ x: b.x, y: b.y, text: "-120 BOOM!", life: 1, color: "#fb7185" });
        } else if (b.kind === "gold") {
          const pts = 150 * streak;
          score += pts;
          streak = Math.min(8, streak + 1);
          timeLeft = Math.min(60, timeLeft + 2);
          sfx("gold");
          burst(b.x, b.y, "#facc15", 16);
          pops.push({ x: b.x, y: b.y, text: "+" + pts + " +2s", life: 1, color: "#fde047" });
        } else {
          const pts = 40 * streak;
          score += pts;
          streak = Math.min(8, streak + 1);
          sfx("pop");
          burst(b.x, b.y, b.color, 12);
          pops.push({ x: b.x, y: b.y, text: "+" + pts, life: 0.9, color: b.color });
        }
        balloons.splice(i, 1);
        syncHud();
        return;
      }
    }
    streak = 1;
    syncHud();
  });

  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });
  playBtn.addEventListener("click", () => { initAudio(); resetGame(); state = "playing"; overlay.classList.add("hidden"); });
  adBtn.addEventListener("click", () => {
    if (usedAd) return;
    const go = () => { usedAd = true; timeLeft = 20; state = "playing"; overlay.classList.add("hidden"); syncHud(); };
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
    score = 2640; timeLeft = 27; streak = 6;
    aimX = W * 0.52; aimY = H * 0.42;
    balloons = [
      { x: W * 0.24, y: H * 0.42, vy: 0, sway: 0, phase: 0, r: 34, kind: "normal", color: "#f43f5e" },
      { x: W * 0.52, y: H * 0.42, vy: 0, sway: 0, phase: 0, r: 28, kind: "gold", color: "#facc15" },
      { x: W * 0.72, y: H * 0.36, vy: 0, sway: 0, phase: 0, r: 32, kind: "normal", color: "#38bdf8" },
      { x: W * 0.38, y: H * 0.66, vy: 0, sway: 0, phase: 0, r: 30, kind: "normal", color: "#34d399" },
      { x: W * 0.66, y: H * 0.68, vy: 0, sway: 0, phase: 0, r: 30, kind: "bomb", color: "#1e293b" },
      { x: W * 0.84, y: H * 0.54, vy: 0, sway: 0, phase: 0, r: 32, kind: "normal", color: "#a78bfa" }
    ];
    burst(W * 0.38, H * 0.32, "#fb923c", 16);
    pops = [{ x: W * 0.38, y: H * 0.26, text: "+240 x6", life: 1, color: "#fde047" }];
    syncHud();
  }

  requestAnimationFrame(loop);
})();
