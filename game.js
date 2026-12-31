(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const lapEl = document.getElementById("lapVal");
  const timeEl = document.getElementById("timeVal");
  const spdEl = document.getElementById("spdVal");
  const bestEl = document.getElementById("bestVal");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");
  const adBtn = document.getElementById("adBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  let W = 1280, H = 720, dpr = 1, cx = 640, cy = 360, rx = 440, ry = 230, trackW = 115;
  let state = "menu", lap = 1, raceTime = 0, bestTime = 0, muted = false, audioCtx = null, halfCheck = false;

  try { bestTime = parseFloat(localStorage.getItem("cyber_kart_best") || "0") || 0; } catch (_) {}
  bestEl.textContent = bestTime > 0 ? bestTime.toFixed(1) + "s" : "--";

  function saveBest() {
    if (bestTime === 0 || raceTime < bestTime) {
      bestTime = raceTime;
      bestEl.textContent = bestTime.toFixed(1) + "s";
      try { localStorage.setItem("cyber_kart_best", String(bestTime)); } catch (_) {}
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
    if (type === "boost") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(680, now + 0.16);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now); osc.stop(now + 0.19);
    } else if (type === "lap") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.setValueAtTime(780, now + 0.08);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now); osc.stop(now + 0.23);
    }
  }

  const keys = { left: false, right: false, up: false, down: false, boost: false };
  const kart = { x: 640, y: 590, ang: 0, speed: 0, boostTimer: 0, trail: [] };
  const rivals = [
    { t: 0.12, lane: -24, spd: 0.42, color: "#f43f5e" },
    { t: 0.45, lane: 24, spd: 0.39, color: "#a855f7" },
    { t: 0.78, lane: 0, spd: 0.44, color: "#fb923c" }
  ];
  const pads = [0.25, 0.75];

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth || 1280;
    H = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx = W * 0.5;
    cy = H * 0.53;
    rx = Math.min(W * 0.38, 460);
    ry = Math.min(H * 0.34, 240);
    trackW = Math.max(76, Math.min(120, Math.min(rx, ry) * 0.48));
  }

  function resetRace(turbo) {
    lap = 1; raceTime = 0; halfCheck = false;
    kart.x = cx; kart.y = cy + ry; kart.ang = 0; kart.speed = turbo ? 360 : 0; kart.boostTimer = turbo ? 2 : 0; kart.trail = [];
    rivals[0].t = 0.05; rivals[1].t = 0.96; rivals[2].t = 0.92;
    syncHud();
  }

  function syncHud() {
    lapEl.textContent = Math.min(3, lap) + "/3";
    timeEl.textContent = raceTime.toFixed(1) + "s";
    spdEl.textContent = String(Math.round(Math.abs(kart.speed) * 0.65));
  }

  function update(dt) {
    if (state !== "playing") return;
    raceTime += dt;
    if (kart.boostTimer > 0) kart.boostTimer -= dt;

    const norm = Math.hypot((kart.x - cx) / rx, (kart.y - cy) / ry);
    const band = trackW / Math.min(rx, ry) * 0.55;
    const onTrack = Math.abs(norm - 1) <= band;

    const maxSpd = (onTrack ? 380 : 185) + (kart.boostTimer > 0 ? 150 : 0);
    if (keys.up) kart.speed += 480 * dt;
    else if (keys.down) kart.speed -= 420 * dt;
    else kart.speed *= Math.pow(0.18, dt);

    kart.speed = Math.max(-140, Math.min(maxSpd, kart.speed));
    const steerRate = 2.85 * (0.45 + Math.min(1, Math.abs(kart.speed) / 260) * 0.55);
    if (keys.left) kart.ang -= steerRate * dt;
    if (keys.right) kart.ang += steerRate * dt;

    kart.x = Math.max(24, Math.min(W - 24, kart.x + Math.cos(kart.ang) * kart.speed * dt));
    kart.y = Math.max(66, Math.min(H - 24, kart.y + Math.sin(kart.ang) * kart.speed * dt));
    kart.trail.push({ x: kart.x, y: kart.y });
    if (kart.trail.length > 22) kart.trail.shift();

    for (const pt of pads) {
      const a = pt * Math.PI * 2;
      const px = cx + Math.cos(a) * rx;
      const py = cy + Math.sin(a) * ry;
      if (Math.hypot(kart.x - px, kart.y - py) < 42 && kart.boostTimer <= 0.1) {
        kart.boostTimer = 1.4;
        sfx("boost");
      }
    }

    const prevHalf = halfCheck;
    if (kart.y < cy - ry * 0.4) halfCheck = true;
    if (halfCheck && kart.y > cy + ry * 0.5 && Math.abs(kart.x - cx) < 42 && kart.speed > 0) {
      halfCheck = false;
      lap++;
      sfx("lap");
      if (lap > 3) {
        state = "gameover";
        saveBest();
        ovTitle.textContent = "FINISH LINE!";
        ovSub.textContent = "3-Lap Time: " + raceTime.toFixed(2) + "s  |  Track Best: " + bestTime.toFixed(2) + "s";
        playBtn.textContent = "RACE AGAIN";
        adBtn.classList.remove("hidden");
        overlay.classList.remove("hidden");
        if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
        syncHud();
        return;
      }
    }
    void prevHalf;

    for (const r of rivals) {
      r.t = (r.t + r.spd * dt * 0.15) % 1;
      const a = r.t * Math.PI * 2;
      const rvx = cx + Math.cos(a) * (rx + r.lane);
      const rvy = cy + Math.sin(a) * (ry + r.lane);
      if (Math.hypot(kart.x - rvx, kart.y - rvy) < 26) {
        kart.speed *= 0.75;
      }
    }
    syncHud();
  }

  function drawKart(x, y, ang, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.roundRect(-16, -9, 32, 18, 5); ctx.fill();
    ctx.fillStyle = "#e0f2fe";
    ctx.fillRect(2, -5, 8, 10);
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(-13, -12, 8, 4); ctx.fillRect(5, -12, 8, 4);
    ctx.fillRect(-13, 8, 8, 4); ctx.fillRect(5, 8, 8, 4);
    ctx.restore();
  }

  function render() {
    ctx.fillStyle = "#080c1a";
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(56, 189, 248, 0.08)";
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = trackW + 12;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();

    ctx.strokeStyle = "#334155";
    ctx.lineWidth = trackW;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();

    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx + trackW * 0.5, ry + trackW * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#ec4899";
    ctx.beginPath(); ctx.ellipse(cx, cy, rx - trackW * 0.5, ry - trackW * 0.5, 0, 0, Math.PI * 2); ctx.stroke();

    ctx.fillStyle = "#fff";
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? "#fff" : "#0f172a";
      ctx.fillRect(cx - 6, cy + ry - trackW * 0.5 + i * (trackW / 6), 12, trackW / 6);
    }

    for (const pt of pads) {
      const a = pt * Math.PI * 2;
      const px = cx + Math.cos(a) * rx;
      const py = cy + Math.sin(a) * ry;
      ctx.fillStyle = "rgba(34, 211, 238, 0.5)";
      ctx.beginPath(); ctx.arc(px, py, 22, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#22d3ee"; ctx.lineWidth = 3; ctx.stroke();
    }

    if (kart.trail.length > 1) {
      ctx.strokeStyle = kart.boostTimer > 0 ? "rgba(250, 204, 21, 0.6)" : "rgba(56, 189, 248, 0.4)";
      ctx.lineWidth = 6;
      ctx.beginPath();
      kart.trail.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
      ctx.stroke();
    }

    for (const r of rivals) {
      const a = r.t * Math.PI * 2;
      const rvx = cx + Math.cos(a) * (rx + r.lane);
      const rvy = cy + Math.sin(a) * (ry + r.lane);
      const tang = Math.atan2(Math.cos(a) * (ry + r.lane), -Math.sin(a) * (rx + r.lane));
      drawKart(rvx, rvy, tang, r.color);
    }

    drawKart(kart.x, kart.y, kart.ang, "#22d3ee");
  }

  window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = true;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = true;
    if (e.code === "ArrowUp" || e.code === "KeyW") keys.up = true;
    if (e.code === "ArrowDown" || e.code === "KeyS") keys.down = true;
  });
  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = false;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = false;
    if (e.code === "ArrowUp" || e.code === "KeyW") keys.up = false;
    if (e.code === "ArrowDown" || e.code === "KeyS") keys.down = false;
  });

  function bindTouch(id, key) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("pointerdown", (e) => { e.preventDefault(); initAudio(); keys[key] = true; });
    el.addEventListener("pointerup", () => { keys[key] = false; });
    el.addEventListener("pointerleave", () => { keys[key] = false; });
  }
  bindTouch("btnLeft", "left");
  bindTouch("btnRight", "right");
  bindTouch("btnGas", "up");

  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });
  playBtn.addEventListener("click", () => { initAudio(); resetRace(false); state = "playing"; overlay.classList.add("hidden"); });
  adBtn.addEventListener("click", () => {
    const go = () => { resetRace(true); state = "playing"; overlay.classList.add("hidden"); };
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
    lap = 2; raceTime = 24.8; kart.speed = 460; kart.boostTimer = 1.2;
    const a = 0.14 * Math.PI * 2;
    kart.x = cx + Math.cos(a) * rx; kart.y = cy + Math.sin(a) * ry; kart.ang = a + Math.PI * 0.5;
    for (let i = 1; i <= 14; i++) {
      const pa = a - i * 0.02;
      kart.trail.push({ x: cx + Math.cos(pa) * rx, y: cy + Math.sin(pa) * ry });
    }
    rivals[0].t = 0.18; rivals[1].t = 0.09; rivals[2].t = 0.62;
    syncHud();
  }

  requestAnimationFrame(loop);
})();
