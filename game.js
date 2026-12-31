(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const distEl = document.getElementById("distVal");
  const ringEl = document.getElementById("ringVal");
  const bestEl = document.getElementById("bestVal");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");
  const adBtn = document.getElementById("adBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  let W = 1280, H = 720, dpr = 1;
  let state = "menu", distM = 0, ringCount = 0, best = 0, muted = false, audioCtx = null, usedAd = false;

  const p = { x: 180, y: 280, vx: 260, vy: -80, r: 15, trail: [] };
  let anchors = [], rings = [], camX = 0, latched = null, ropeLen = 160, holding = false;

  try { best = parseInt(localStorage.getItem("rope_swinger_best") || "0", 10) || 0; } catch (_) {}
  bestEl.textContent = best + "m";

  function saveBest() {
    if (distM > best) {
      best = distM;
      bestEl.textContent = best + "m";
      try { localStorage.setItem("rope_swinger_best", String(best)); } catch (_) {}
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
    if (type === "latch") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(680, now + 0.06);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.start(now); osc.stop(now + 0.08);
    } else if (type === "ring") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.setValueAtTime(990, now + 0.06);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now); osc.stop(now + 0.17);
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

  function genAhead() {
    let lastX = anchors.length ? anchors[anchors.length - 1].x : 180;
    while (lastX < camX + W + 600) {
      lastX += 240 + Math.random() * 110;
      const ay = 105 + Math.random() * 110;
      anchors.push({ x: lastX, y: ay });
      if (Math.random() < 0.65) {
        rings.push({ x: lastX + 115, y: ay + 150 + Math.random() * 90, got: false });
      }
    }
  }

  function resetGame() {
    distM = 0; ringCount = 0; usedAd = false; camX = 0; latched = null; holding = false;
    p.x = 180; p.y = H * 0.42; p.vx = 290; p.vy = -120; p.trail = [];
    anchors = [{ x: 260, y: 120 }];
    rings = [];
    genAhead();
    syncHud();
  }

  function syncHud() {
    distEl.textContent = distM + "m";
    ringEl.textContent = String(ringCount);
  }

  function grab() {
    if (state !== "playing") return;
    initAudio();
    holding = true;
    let bestA = null, bestD = 420;
    for (const a of anchors) {
      if (a.x < p.x - 90) continue;
      const d = Math.hypot(a.x - p.x, a.y - p.y);
      if (d < bestD) { bestD = d; bestA = a; }
    }
    if (bestA) {
      latched = bestA;
      ropeLen = Math.max(95, Math.min(260, bestD));
      sfx("latch");
    }
  }

  function release() {
    holding = false;
    if (latched) {
      p.vx += 45;
      p.vy -= 40;
      latched = null;
    }
  }

  function update(dt) {
    if (state !== "playing") return;

    p.vy += 980 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    if (latched) {
      const dx = p.x - latched.x, dy = p.y - latched.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > ropeLen) {
        const nx = dx / d, ny = dy / d;
        p.x = latched.x + nx * ropeLen;
        p.y = latched.y + ny * ropeLen;
        const radial = p.vx * nx + p.vy * ny;
        if (radial > 0) {
          p.vx -= radial * nx;
          p.vy -= radial * ny;
        }
        p.vx += 130 * dt;
      }
    }

    p.trail.push({ x: p.x, y: p.y });
    if (p.trail.length > 20) p.trail.shift();

    camX = Math.max(camX, p.x - W * 0.28);
    distM = Math.max(distM, Math.floor((p.x - 180) * 0.05) + ringCount * 15);
    genAhead();

    for (const r of rings) {
      if (!r.got && Math.hypot(p.x - r.x, p.y - r.y) < 34) {
        r.got = true;
        ringCount++;
        p.vx += 85;
        sfx("ring");
      }
    }

    anchors = anchors.filter((a) => a.x > camX - 200);
    rings = rings.filter((r) => !r.got && r.x > camX - 100);

    if (p.y > H + 50 || p.y < -120) {
      state = "gameover";
      latched = null;
      saveBest();
      ovTitle.textContent = "CANYON DROP!";
      ovSub.textContent = "Distance: " + distM + "m  |  Rings: " + ringCount + "  |  Best: " + best + "m";
      playBtn.textContent = "SWING AGAIN";
      adBtn.classList.toggle("hidden", usedAd);
      overlay.classList.remove("hidden");
      if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
    }
    syncHud();
  }

  function render() {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0b1026");
    bg.addColorStop(0.65, "#1f1542");
    bg.addColorStop(1, "#3b174a");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(-camX, 0);

    for (const a of anchors) {
      ctx.fillStyle = latched === a ? "#fde047" : "#38bdf8";
      ctx.beginPath(); ctx.arc(a.x, a.y, 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(56, 189, 248, 0.45)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(a.x, a.y, 18, 0, Math.PI * 2); ctx.stroke();
    }

    for (const r of rings) {
      if (r.got) continue;
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(r.x, r.y, 20, 0, Math.PI * 2); ctx.stroke();
    }

    if (latched) {
      ctx.strokeStyle = "#f472b6";
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(latched.x, latched.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    }

    if (p.trail.length > 1) {
      ctx.strokeStyle = "rgba(244, 114, 182, 0.45)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      p.trail.forEach((pt, i) => { if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y); });
      ctx.stroke();
    }

    ctx.fillStyle = "#22d3ee";
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.stroke();

    ctx.restore();
  }

  window.addEventListener("keydown", (e) => { if (e.code === "Space" && !holding) { e.preventDefault(); grab(); } });
  window.addEventListener("keyup", (e) => { if (e.code === "Space") release(); });
  canvas.addEventListener("pointerdown", () => { grab(); });
  window.addEventListener("pointerup", () => { release(); });

  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });
  playBtn.addEventListener("click", () => { initAudio(); resetGame(); state = "playing"; overlay.classList.add("hidden"); });
  adBtn.addEventListener("click", () => {
    if (usedAd) return;
    const go = () => { usedAd = true; p.y = H * 0.35; p.vy = -180; p.vx = 320; state = "playing"; overlay.classList.add("hidden"); };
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
    distM = 485; ringCount = 9; camX = 0;
    anchors = [{ x: W * 0.25, y: H * 0.22 }, { x: W * 0.52, y: H * 0.20 }, { x: W * 0.78, y: H * 0.24 }];
    latched = anchors[1];
    p.x = W * 0.44; p.y = H * 0.52;
    for (let i = 1; i <= 14; i++) p.trail.push({ x: p.x - i * 14, y: p.y - Math.sin(i * 0.22) * 35 });
    rings = [{ x: W * 0.65, y: H * 0.44, got: false }, { x: W * 0.86, y: H * 0.48, got: false }];
    syncHud();
  }

  requestAnimationFrame(loop);
})();
