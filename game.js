(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const floorEl = document.getElementById("floorVal");
  const keyEl = document.getElementById("keyVal");
  const torchEl = document.getElementById("torchVal");
  const bestEl = document.getElementById("bestVal");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");
  const adBtn = document.getElementById("adBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  let W = 1280, H = 720, dpr = 1;
  let state = "menu", floor = 1, keysFound = 0, torch = 100, best = 1, muted = false, audioCtx = null, usedAd = false;

  try { best = parseInt(localStorage.getItem("dungeon_torch_best") || "1", 10) || 1; } catch (_) {}
  bestEl.textContent = String(best);

  function saveBest() {
    if (floor > best) {
      best = floor;
      bestEl.textContent = String(best);
      try { localStorage.setItem("dungeon_torch_best", String(best)); } catch (_) {}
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
    if (type === "key") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.setValueAtTime(990, now + 0.07);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now); osc.stop(now + 0.19);
    } else if (type === "ember") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.1);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start(now); osc.stop(now + 0.13);
    } else if (type === "hit") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.25);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.start(now); osc.stop(now + 0.27);
    }
  }

  const keys = { up: false, down: false, left: false, right: false };
  const hero = { x: 160, y: 360, r: 14 };
  let pillars = [], keyItems = [], embers = [], wraiths = [], portal = { x: 1100, y: 360, r: 28 };
  let pointer = null, elapsed = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth || 1280;
    H = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function setupFloor() {
    keysFound = 0;
    hero.x = 90; hero.y = H * 0.5;
    portal = { x: W - 90, y: H * 0.5, r: 28 };
    pillars = []; keyItems = []; embers = []; wraiths = [];

    for (let i = 0; i < 6; i++) {
      pillars.push({ x: 220 + Math.random() * (W - 440), y: 110 + Math.random() * (H - 220), r: 28 + Math.random() * 14 });
    }
    for (let i = 0; i < 3; i++) {
      keyItems.push({ x: 200 + Math.random() * (W - 360), y: 100 + Math.random() * (H - 180), got: false });
    }
    for (let i = 0; i < 4; i++) {
      embers.push({ x: 160 + Math.random() * (W - 320), y: 95 + Math.random() * (H - 170), got: false });
    }
    const wCount = Math.min(7, 2 + floor);
    for (let i = 0; i < wCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 70 + floor * 12;
      wraiths.push({ x: 300 + Math.random() * (W - 420), y: 100 + Math.random() * (H - 200), vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: 16 });
    }
    syncHud();
  }

  function resetGame() {
    floor = 1; torch = 100; usedAd = false;
    setupFloor();
  }

  function syncHud() {
    floorEl.textContent = String(floor);
    keyEl.textContent = keysFound + "/3";
    torchEl.textContent = Math.max(0, Math.round(torch)) + "%";
  }

  function gameOver(reason) {
    state = "gameover";
    saveBest();
    ovTitle.textContent = reason;
    ovSub.textContent = "Reached Floor " + floor + "  |  Best Floor: " + best;
    playBtn.textContent = "TRY AGAIN";
    adBtn.classList.toggle("hidden", usedAd);
    overlay.classList.remove("hidden");
    if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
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
      const dx = pointer.x - hero.x, dy = pointer.y - hero.y;
      const d = Math.hypot(dx, dy);
      if (d > 10) { ix = dx / d; iy = dy / d; }
    }
    const len = Math.hypot(ix, iy);
    if (len > 0) { ix /= len; iy /= len; }

    let nx = Math.max(24, Math.min(W - 24, hero.x + ix * 245 * dt));
    let ny = Math.max(68, Math.min(H - 24, hero.y + iy * 245 * dt));
    for (const p of pillars) {
      const d = Math.hypot(nx - p.x, ny - p.y);
      if (d < hero.r + p.r) {
        const ang = Math.atan2(ny - p.y, nx - p.x);
        nx = p.x + Math.cos(ang) * (hero.r + p.r);
        ny = p.y + Math.sin(ang) * (hero.r + p.r);
      }
    }
    hero.x = nx; hero.y = ny;

    torch -= (4.2 + floor * 0.35) * dt;
    if (torch <= 0) { torch = 0; sfx("hit"); gameOver("TORCH EXTINGUISHED"); syncHud(); return; }

    for (const k of keyItems) {
      if (!k.got && Math.hypot(hero.x - k.x, hero.y - k.y) < hero.r + 16) {
        k.got = true; keysFound++; sfx("key");
      }
    }
    for (const em of embers) {
      if (!em.got && Math.hypot(hero.x - em.x, hero.y - em.y) < hero.r + 16) {
        em.got = true; torch = Math.min(100, torch + 28); sfx("ember");
      }
    }

    if (keysFound >= 3 && Math.hypot(hero.x - portal.x, hero.y - portal.y) < hero.r + portal.r) {
      floor++;
      torch = Math.min(100, torch + 30);
      saveBest();
      sfx("key");
      setupFloor();
      return;
    }

    for (const w of wraiths) {
      w.x += w.vx * dt; w.y += w.vy * dt;
      if (w.x < 30 || w.x > W - 30) w.vx *= -1;
      if (w.y < 72 || w.y > H - 30) w.vy *= -1;
      if (Math.hypot(hero.x - w.x, hero.y - w.y) < hero.r + w.r - 2) {
        sfx("hit");
        gameOver("CAUGHT BY WRAITH");
        return;
      }
    }
    syncHud();
  }

  function render() {
    ctx.fillStyle = "#1c1917";
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 56) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 56) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    for (const p of pillars) {
      ctx.fillStyle = "#44403c";
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#78716c"; ctx.lineWidth = 3; ctx.stroke();
    }

    ctx.fillStyle = keysFound >= 3 ? "#22d3ee" : "#475569";
    ctx.beginPath(); ctx.arc(portal.x, portal.y, portal.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = keysFound >= 3 ? "#a5f3fc" : "#94a3b8"; ctx.lineWidth = 4; ctx.stroke();

    for (const k of keyItems) {
      if (k.got) continue;
      ctx.fillStyle = "#facc15";
      ctx.beginPath(); ctx.arc(k.x, k.y, 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#fef9c3"; ctx.lineWidth = 2; ctx.stroke();
    }

    for (const em of embers) {
      if (em.got) continue;
      ctx.fillStyle = "#f97316";
      ctx.beginPath(); ctx.arc(em.x, em.y, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fde047";
      ctx.beginPath(); ctx.arc(em.x, em.y, 5, 0, Math.PI * 2); ctx.fill();
    }

    for (const w of wraiths) {
      ctx.fillStyle = "#a855f7";
      ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#f43f5e";
      ctx.beginPath(); ctx.arc(w.x - 5, w.y - 3, 3, 0, Math.PI * 2); ctx.arc(w.x + 5, w.y - 3, 3, 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = "#fb923c";
    ctx.beginPath(); ctx.arc(hero.x, hero.y, hero.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#fef08a"; ctx.lineWidth = 3; ctx.stroke();

    const lightR = Math.max(95, (140 + torch * 2.2) + Math.sin(elapsed * 14) * 6);
    const dark = ctx.createRadialGradient(hero.x, hero.y, lightR * 0.25, hero.x, hero.y, lightR);
    dark.addColorStop(0, "rgba(255, 190, 90, 0.08)");
    dark.addColorStop(0.65, "rgba(10, 8, 16, 0.52)");
    dark.addColorStop(1, "rgba(6, 5, 10, 0.94)");
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, W, H);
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
    const go = () => { usedAd = true; torch = 100; hero.x = 90; hero.y = H * 0.5; state = "playing"; overlay.classList.add("hidden"); syncHud(); };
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
    floor = 4; keysFound = 2; torch = 100;
    hero.x = W * 0.48; hero.y = H * 0.52;
    portal = { x: W * 0.68, y: H * 0.48, r: 30 };
    pillars = [
      { x: W * 0.34, y: H * 0.38, r: 34 },
      { x: W * 0.60, y: H * 0.66, r: 36 }
    ];
    keyItems = [{ x: W * 0.56, y: H * 0.40, got: false }];
    embers = [{ x: W * 0.40, y: H * 0.60, got: false }];
    wraiths = [
      { x: W * 0.38, y: H * 0.48, vx: 0, vy: 0, r: 17 },
      { x: W * 0.58, y: H * 0.54, vx: 0, vy: 0, r: 17 }
    ];
    syncHud();
  }

  requestAnimationFrame(loop);
})();
