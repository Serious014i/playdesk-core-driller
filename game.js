(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("scoreVal");
  const dartsEl = document.getElementById("dartsVal");
  const lastEl = document.getElementById("lastVal");
  const bestEl = document.getElementById("bestVal");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");
  const adBtn = document.getElementById("adBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  const SECTORS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

  let W = 1280, H = 720, dpr = 1, cx = 640, cy = 370, R = 240;
  let state = "menu", phase = "aimX", score = 0, dartsLeft = 9, best = 0, muted = false, audioCtx = null, usedAd = false;
  let aimX = 0, aimY = 0, tAim = 0, windX = 0, windY = 0;
  let landed = [], pops = [];

  try { best = parseInt(localStorage.getItem("neon_darts_best") || "0", 10) || 0; } catch (_) {}
  bestEl.textContent = String(best);

  function saveBest() {
    if (score > best) {
      best = score;
      bestEl.textContent = String(best);
      try { localStorage.setItem("neon_darts_best", String(best)); } catch (_) {}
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
    if (type === "lock") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(580, now);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.start(now); osc.stop(now + 0.07);
    } else if (type === "thud") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(170, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.11);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start(now); osc.stop(now + 0.13);
    } else if (type === "bull") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.setValueAtTime(990, now + 0.08);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now); osc.stop(now + 0.25);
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
    cy = H * 0.54;
    R = Math.min(W * 0.36, H * 0.37);
  }

  function rollWind() {
    windX = (Math.random() - 0.5) * 0.18;
    windY = (Math.random() - 0.5) * 0.18;
  }

  function resetGame() {
    score = 0; dartsLeft = 9; usedAd = false; landed = []; pops = [];
    phase = "aimX"; tAim = 0; aimX = 0; aimY = 0;
    rollWind();
    lastEl.textContent = "--";
    syncHud();
  }

  function syncHud() {
    scoreEl.textContent = String(score);
    dartsEl.textContent = String(dartsLeft);
  }

  function scoreDart(nx, ny) {
    const dist = Math.hypot(nx, ny);
    if (dist <= 0.08) return { pts: 50, label: "BULL 50!" };
    if (dist <= 0.17) return { pts: 25, label: "OUTER 25" };
    if (dist > 1.0) return { pts: 0, label: "MISS" };
    let ang = Math.atan2(ny, nx) + Math.PI / 2;
    if (ang < 0) ang += Math.PI * 2;
    const idx = Math.floor(((ang + Math.PI / 20) % (Math.PI * 2)) / (Math.PI / 10));
    const base = SECTORS[idx % 20];
    if (dist >= 0.54 && dist <= 0.65) return { pts: base * 3, label: "T" + base + " (" + (base * 3) + ")" };
    if (dist >= 0.89 && dist <= 1.0) return { pts: base * 2, label: "D" + base + " (" + (base * 2) + ")" };
    return { pts: base, label: String(base) };
  }

  function handleAction() {
    if (state !== "playing") return;
    initAudio();
    if (phase === "aimX") {
      sfx("lock");
      phase = "aimY";
      tAim = 0;
    } else if (phase === "aimY") {
      const fx = aimX + windX;
      const fy = aimY + windY;
      const res = scoreDart(fx, fy);
      score += res.pts;
      dartsLeft -= 1;
      lastEl.textContent = res.label;
      landed.push({ nx: fx, ny: fy, color: res.pts >= 50 ? "#facc15" : res.pts >= 30 ? "#34d399" : "#38bdf8" });
      pops.push({ x: cx + fx * R, y: cy + fy * R - 18, text: res.label, life: 1.1, color: res.pts >= 50 ? "#facc15" : "#34d399" });
      sfx(res.pts >= 50 ? "bull" : "thud");
      syncHud();
      if (dartsLeft <= 0) {
        state = "gameover";
        saveBest();
        ovTitle.textContent = "MATCH COMPLETE";
        ovSub.textContent = "Final Score: " + score + "  |  Best: " + best;
        playBtn.textContent = "PLAY AGAIN";
        adBtn.classList.toggle("hidden", usedAd);
        overlay.classList.remove("hidden");
        if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
      } else {
        phase = "aimX";
        tAim = 0;
        rollWind();
      }
    }
  }

  function update(dt) {
    if (state === "playing") {
      const spd = 2.4 + (9 - dartsLeft) * 0.14;
      tAim += dt * spd;
      if (phase === "aimX") aimX = Math.sin(tAim) * 1.05;
      else if (phase === "aimY") aimY = Math.sin(tAim * 1.12) * 1.05;
    }
    for (let i = pops.length - 1; i >= 0; i--) {
      pops[i].y -= 35 * dt;
      pops[i].life -= dt;
      if (pops[i].life <= 0) pops.splice(i, 1);
    }
  }

  function drawBoard() {
    ctx.save();
    ctx.translate(cx, cy);

    ctx.fillStyle = "#090d16";
    ctx.beginPath(); ctx.arc(0, 0, R * 1.18, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(52, 211, 153, 0.45)";
    ctx.lineWidth = 3;
    ctx.stroke();

    const step = (Math.PI * 2) / 20;
    for (let i = 0; i < 20; i++) {
      const a0 = -Math.PI / 2 - step / 2 + i * step;
      const a1 = a0 + step;
      const even = i % 2 === 0;

      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, a0, a1); ctx.closePath();
      ctx.fillStyle = even ? "#111827" : "#f1f5f9";
      ctx.fill();

      ctx.beginPath(); ctx.arc(0, 0, R, a0, a1); ctx.arc(0, 0, R * 0.89, a1, a0, true); ctx.closePath();
      ctx.fillStyle = even ? "#ef4444" : "#10b981";
      ctx.fill();

      ctx.beginPath(); ctx.arc(0, 0, R * 0.65, a0, a1); ctx.arc(0, 0, R * 0.54, a1, a0, true); ctx.closePath();
      ctx.fillStyle = even ? "#ef4444" : "#10b981";
      ctx.fill();

      const mid = (a0 + a1) / 2;
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "800 " + Math.max(11, Math.round(R * 0.085)) + "px system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(SECTORS[i]), Math.cos(mid) * R * 1.09, Math.sin(mid) * R * 1.09);
    }

    ctx.beginPath(); ctx.arc(0, 0, R * 0.17, 0, Math.PI * 2); ctx.fillStyle = "#10b981"; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, R * 0.08, 0, Math.PI * 2); ctx.fillStyle = "#ef4444"; ctx.fill();

    ctx.restore();
  }

  function render() {
    const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, Math.max(W, H) * 0.75);
    bg.addColorStop(0, "#172033");
    bg.addColorStop(1, "#090c14");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    drawBoard();

    for (const d of landed) {
      const dx = cx + d.nx * R;
      const dy = cy + d.ny * R;
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx + 16, dy - 18); ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(dx, dy, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = d.color;
      ctx.beginPath(); ctx.moveTo(dx + 16, dy - 18); ctx.lineTo(dx + 24, dy - 20); ctx.lineTo(dx + 18, dy - 28); ctx.closePath(); ctx.fill();
    }

    if (state === "playing") {
      const tx = cx + aimX * R;
      const ty = phase === "aimX" ? cy : cy + aimY * R;
      ctx.strokeStyle = "rgba(56, 189, 248, 0.75)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(tx, cy - R * 1.15); ctx.lineTo(tx, cy + R * 1.15); ctx.stroke();
      if (phase === "aimY") {
        ctx.strokeStyle = "rgba(250, 204, 21, 0.85)";
        ctx.beginPath(); ctx.moveTo(cx - R * 1.15, ty); ctx.lineTo(cx + R * 1.15, ty); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(tx, ty, 11, 0, Math.PI * 2); ctx.strokeStyle = "#facc15"; ctx.lineWidth = 2.5; ctx.stroke();

      const wx = cx + R * 1.45;
      const wy = cy;
      if (wx + 50 < W) {
        ctx.fillStyle = "rgba(15, 23, 42, 0.8)";
        ctx.beginPath(); ctx.arc(wx, wy, 38, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = "#94a3b8"; ctx.font = "700 10px system-ui"; ctx.textAlign = "center";
        ctx.fillText("WIND", wx, wy - 44);
        ctx.strokeStyle = "#facc15"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx + windX * 160, wy + windY * 160); ctx.stroke();
      }
    }

    for (const p of pops) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.font = "800 20px system-ui";
      ctx.textAlign = "center";
      ctx.fillText(p.text, p.x, p.y);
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
    if (e.code === "Space") { e.preventDefault(); handleAction(); }
  });
  canvas.addEventListener("pointerdown", () => { handleAction(); });
  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });
  playBtn.addEventListener("click", () => { initAudio(); resetGame(); state = "playing"; overlay.classList.add("hidden"); });
  adBtn.addEventListener("click", () => {
    if (usedAd) return;
    const go = () => { usedAd = true; dartsLeft = 3; phase = "aimX"; state = "playing"; overlay.classList.add("hidden"); syncHud(); };
    if (window.PlayDeskAds) window.PlayDeskAds.requestRewarded(go, go); else go();
  });

  window.addEventListener("resize", resize);
  resize();

  if (THUMB_MODE) {
    state = "playing";
    phase = "aimY";
    overlay.classList.add("hidden");
    score = 215; dartsLeft = 4; aimX = 0.03; aimY = -0.58; windX = 0.08; windY = -0.05;
    lastEl.textContent = "T20 (60)";
    syncHud();
    landed = [
      { nx: 0.02, ny: 0.01, color: "#facc15" },
      { nx: -0.03, ny: -0.59, color: "#34d399" },
      { nx: 0.05, ny: -0.57, color: "#34d399" }
    ];
    pops = [{ x: cx, y: cy - R * 0.68, text: "T20 (60)!", life: 1, color: "#facc15" }];
  }

  requestAnimationFrame(loop);
})();
