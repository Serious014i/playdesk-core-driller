(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const goldEl = document.getElementById("goldVal");
  const waterEl = document.getElementById("waterVal");
  const oasisEl = document.getElementById("oasisVal");
  const bestEl = document.getElementById("bestVal");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");
  const adBtn = document.getElementById("adBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  let W = 1280, H = 720, dpr = 1;
  let state = "menu", gold = 0, water = 100, oases = 0, best = 0, muted = false, audioCtx = null, usedAd = false;

  try { best = parseInt(localStorage.getItem("oasis_caravan_best") || "0", 10) || 0; } catch (_) {}
  bestEl.textContent = String(best);

  function saveBest() {
    if (gold > best) {
      best = gold;
      bestEl.textContent = String(best);
      try { localStorage.setItem("oasis_caravan_best", String(best)); } catch (_) {}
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
    if (type === "oasis") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(660, now + 0.08);
      osc.frequency.setValueAtTime(880, now + 0.16);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now); osc.stop(now + 0.29);
    } else if (type === "coin") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(1140, now + 0.09);
      g.gain.setValueAtTime(0.1, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.start(now); osc.stop(now + 0.12);
    } else if (type === "storm") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(130, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.22);
      g.gain.setValueAtTime(0.13, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now); osc.stop(now + 0.25);
    }
  }

  const keys = { up: false, down: false, left: false, right: false };
  const caravan = { x: 640, y: 360, vx: 0, vy: 0, trail: [] };
  let oasis = { x: 960, y: 260, r: 42 };
  let crates = [], storms = [], pops = [];
  let pointer = null, elapsed = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth || 1280;
    H = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawnOasis() {
    let nx, ny;
    for (let k = 0; k < 20; k++) {
      nx = 90 + Math.random() * (W - 180);
      ny = 110 + Math.random() * (H - 200);
      if (Math.hypot(nx - caravan.x, ny - caravan.y) > Math.min(W, H) * 0.42) break;
    }
    oasis = { x: nx, y: ny, r: 42 };
  }

  function spawnCrate() {
    crates.push({ x: 70 + Math.random() * (W - 140), y: 95 + Math.random() * (H - 170), val: 50 + oases * 10 });
  }

  function spawnStorm() {
    const edge = Math.floor(Math.random() * 4);
    const x = edge === 0 ? -30 : edge === 1 ? W + 30 : Math.random() * W;
    const y = edge === 2 ? -30 : edge === 3 ? H + 30 : Math.random() * H;
    const ang = Math.atan2(H * 0.5 - y, W * 0.5 - x) + (Math.random() - 0.5) * 0.9;
    const spd = 85 + Math.min(130, oases * 8);
    storms.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: 24 + Math.random() * 14, rot: 0 });
  }

  function resetGame() {
    gold = 0; water = 100; oases = 0; usedAd = false;
    caravan.x = W * 0.25; caravan.y = H * 0.52; caravan.vx = 0; caravan.vy = 0; caravan.trail = [];
    crates = []; storms = []; pops = [];
    spawnOasis();
    for (let i = 0; i < 4; i++) spawnCrate();
    for (let i = 0; i < 3; i++) spawnStorm();
    syncHud();
  }

  function syncHud() {
    goldEl.textContent = String(gold);
    waterEl.textContent = Math.max(0, Math.round(water)) + "%";
    oasisEl.textContent = String(oases);
  }

  function update(dt) {
    elapsed += dt;
    if (state !== "playing") return;

    let ix = 0, iy = 0;
    if (keys.left) ix -= 1;
    if (keys.right) ix += 1;
    if (keys.up) iy -= 1;
    if (keys.down) iy += 1;
    if (pointer && ix === 0 && iy === 0) {
      const dx = pointer.x - caravan.x;
      const dy = pointer.y - caravan.y;
      const d = Math.hypot(dx, dy);
      if (d > 14) { ix = dx / d; iy = dy / d; }
    }
    const len = Math.hypot(ix, iy);
    if (len > 0) { ix /= len; iy /= len; }

    const spd = 250;
    caravan.vx += (ix * spd - caravan.vx) * Math.min(1, dt * 8);
    caravan.vy += (iy * spd - caravan.vy) * Math.min(1, dt * 8);
    caravan.x = Math.max(28, Math.min(W - 28, caravan.x + caravan.vx * dt));
    caravan.y = Math.max(70, Math.min(H - 28, caravan.y + caravan.vy * dt));

    if (caravan.trail.length === 0 || Math.hypot(caravan.x - caravan.trail[0].x, caravan.y - caravan.trail[0].y) > 18) {
      caravan.trail.unshift({ x: caravan.x, y: caravan.y });
      if (caravan.trail.length > 6) caravan.trail.pop();
    }

    water -= (5.2 + oases * 0.25) * dt;

    if (Math.hypot(caravan.x - oasis.x, caravan.y - oasis.y) < oasis.r + 16) {
      oases++;
      water = 100;
      const bonus = 120 + oases * 20;
      gold += bonus;
      sfx("oasis");
      pops.push({ x: oasis.x, y: oasis.y - 24, text: "OASIS +" + bonus + "g", life: 1.1, color: "#2dd4bf" });
      spawnOasis();
      while (crates.length < 4) spawnCrate();
      if (storms.length < Math.min(9, 3 + Math.floor(oases / 2))) spawnStorm();
    }

    for (let i = crates.length - 1; i >= 0; i--) {
      if (Math.hypot(caravan.x - crates[i].x, caravan.y - crates[i].y) < 28) {
        gold += crates[i].val;
        sfx("coin");
        pops.push({ x: crates[i].x, y: crates[i].y - 16, text: "+" + crates[i].val + "g", life: 0.9, color: "#fde047" });
        crates.splice(i, 1);
        spawnCrate();
      }
    }

    for (let i = storms.length - 1; i >= 0; i--) {
      const s = storms[i];
      s.x += s.vx * dt; s.y += s.vy * dt; s.rot += dt * 4;
      if (s.x < -70 || s.x > W + 70 || s.y < -70 || s.y > H + 70) {
        storms.splice(i, 1);
        spawnStorm();
        continue;
      }
      if (Math.hypot(caravan.x - s.x, caravan.y - s.y) < s.r + 14) {
        water -= 24;
        sfx("storm");
        pops.push({ x: caravan.x, y: caravan.y - 22, text: "-24% WATER!", life: 0.9, color: "#fb7185" });
        storms.splice(i, 1);
        spawnStorm();
      }
    }

    for (let i = pops.length - 1; i >= 0; i--) {
      pops[i].y -= 32 * dt;
      pops[i].life -= dt;
      if (pops[i].life <= 0) pops.splice(i, 1);
    }

    if (water <= 0) {
      water = 0;
      state = "gameover";
      saveBest();
      ovTitle.textContent = "CARAVAN PARCHED";
      ovSub.textContent = "Gold: " + gold + "  |  Oases Reached: " + oases + "  |  Best: " + best;
      playBtn.textContent = "NEW EXPEDITION";
      adBtn.classList.toggle("hidden", usedAd);
      overlay.classList.remove("hidden");
      if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
    }
    syncHud();
  }

  function render() {
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#452314");
    bg.addColorStop(0.5, "#6b381e");
    bg.addColorStop(1, "#3b1c0e");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(251, 191, 36, 0.1)";
    ctx.lineWidth = 2;
    for (let y = 80; y < H; y += 90) {
      ctx.beginPath();
      for (let x = 0; x <= W; x += 40) {
        const wy = y + Math.sin(x * 0.01 + y) * 16;
        if (x === 0) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(oasis.x, oasis.y);
    ctx.fillStyle = "rgba(16, 185, 129, 0.25)";
    ctx.beginPath(); ctx.arc(0, 0, oasis.r + 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#06b6d4";
    ctx.beginPath(); ctx.ellipse(0, 0, oasis.r, oasis.r * 0.78, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#67e8f9"; ctx.lineWidth = 3; ctx.stroke();
    for (const [px, py] of [[-oasis.r * 0.85, -16], [oasis.r * 0.82, -10]]) {
      ctx.fillStyle = "#10b981";
      ctx.beginPath(); ctx.arc(px, py, 12, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    for (const c of crates) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.fillStyle = "#f59e0b";
      ctx.fillRect(-11, -11, 22, 22);
      ctx.strokeStyle = "#fef08a"; ctx.lineWidth = 2; ctx.strokeRect(-11, -11, 22, 22);
      ctx.restore();
    }

    for (const s of storms) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.strokeStyle = "rgba(253, 186, 116, 0.82)";
      ctx.lineWidth = 3;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.arc(0, 0, s.r * (0.4 + k * 0.28), k, k + Math.PI * 1.3);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (let i = caravan.trail.length - 1; i >= 0; i--) {
      const t = caravan.trail[i];
      ctx.fillStyle = "#d97706";
      ctx.beginPath(); ctx.arc(t.x, t.y, 9 - i * 0.7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#fef3c7"; ctx.lineWidth = 1.5; ctx.stroke();
    }

    ctx.fillStyle = "#fde047";
    ctx.beginPath(); ctx.arc(caravan.x, caravan.y, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5; ctx.stroke();

    for (const p of pops) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.font = "800 18px system-ui";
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
    if (e.code === "ArrowUp" || e.code === "KeyW") keys.up = true;
    if (e.code === "ArrowDown" || e.code === "KeyS") keys.down = true;
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = true;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = true;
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
    const go = () => { usedAd = true; water = 100; state = "playing"; overlay.classList.add("hidden"); syncHud(); };
    if (window.PlayDeskAds) window.PlayDeskAds.requestRewarded(go, go); else go();
  });

  window.addEventListener("resize", resize);
  resize();

  if (THUMB_MODE) {
    state = "playing";
    overlay.classList.add("hidden");
    gold = 1280; water = 78; oases = 6;
    caravan.x = W * 0.42; caravan.y = H * 0.56;
    caravan.trail = [
      { x: W * 0.39, y: H * 0.59 },
      { x: W * 0.36, y: H * 0.62 },
      { x: W * 0.33, y: H * 0.64 },
      { x: W * 0.30, y: H * 0.65 }
    ];
    oasis = { x: W * 0.74, y: H * 0.36, r: 48 };
    crates = [
      { x: W * 0.56, y: H * 0.48, val: 90 },
      { x: W * 0.24, y: H * 0.34, val: 90 },
      { x: W * 0.64, y: H * 0.72, val: 90 }
    ];
    storms = [
      { x: W * 0.54, y: H * 0.28, vx: 0, vy: 0, r: 34, rot: 0.6 },
      { x: W * 0.78, y: H * 0.66, vx: 0, vy: 0, r: 30, rot: 1.5 }
    ];
    pops = [{ x: W * 0.74, y: H * 0.24, text: "OASIS +240g", life: 1, color: "#2dd4bf" }];
    syncHud();
  }

  requestAnimationFrame(loop);
})();
