(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const pearlEl = document.getElementById("pearlVal");
  const fishEl = document.getElementById("fishVal");
  const dayEl = document.getElementById("dayVal");
  const buyFishBtn = document.getElementById("buyFishBtn");
  const buyAutoBtn = document.getElementById("buyAutoBtn");
  const adBtn = document.getElementById("adBtn");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const playBtn = document.getElementById("playBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  const COLORS = ["#22d3ee", "#f472b6", "#facc15", "#34d399", "#a78bfa", "#fb923c"];

  let W = 1280, H = 720, dpr = 1;
  let started = false, pearls = 60, autoFeeders = 0, day = 1, dayTimer = 0, muted = false, audioCtx = null;
  let fish = [], foods = [], drops = [], crabs = [], bubbles = [], pops = [];
  let crabTimer = 11, autoTimer = 3, elapsed = 0;

  try {
    const saved = JSON.parse(localStorage.getItem("aquarium_glow_save") || "null");
    if (saved && typeof saved.pearls === "number") {
      pearls = Math.max(40, saved.pearls);
      autoFeeders = saved.autoFeeders || 0;
      day = saved.day || 1;
    }
  } catch (_) {}

  function saveState() {
    try { localStorage.setItem("aquarium_glow_save", JSON.stringify({ pearls, autoFeeders, day })); } catch (_) {}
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
    if (type === "bloop") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.08);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now); osc.stop(now + 0.1);
    } else if (type === "pearl") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(680, now);
      osc.frequency.setValueAtTime(980, now + 0.06);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now); osc.stop(now + 0.17);
    } else if (type === "zap") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.12);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.start(now); osc.stop(now + 0.14);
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

  function spawnFish(x, y) {
    fish.push({
      x: x || 140 + Math.random() * (W - 280),
      y: y || 140 + Math.random() * (H - 260),
      vx: (Math.random() < 0.5 ? 1 : -1) * (55 + Math.random() * 45),
      vy: (Math.random() - 0.5) * 30,
      size: 16 + Math.random() * 10,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      hunger: 100,
      pearlCd: 5 + Math.random() * 4,
      wobble: Math.random() * 6
    });
  }

  function initReef() {
    fish = []; foods = []; drops = []; crabs = []; bubbles = []; pops = [];
    for (let i = 0; i < 4; i++) spawnFish();
    for (let i = 0; i < 28; i++) {
      bubbles.push({ x: Math.random() * W, y: Math.random() * H, r: 2 + Math.random() * 5, spd: 20 + Math.random() * 36 });
    }
    syncHud();
  }

  function syncHud() {
    pearlEl.textContent = String(pearls);
    fishEl.textContent = String(fish.length);
    dayEl.textContent = String(day);
    buyFishBtn.textContent = "+ FISH (" + (40 + Math.max(0, fish.length - 4) * 10) + ")";
    buyAutoBtn.textContent = "+ AUTO (" + (90 + autoFeeders * 70) + ")";
  }

  function update(dt) {
    elapsed += dt;
    for (const b of bubbles) {
      b.y -= b.spd * dt;
      b.x += Math.sin(elapsed * 2 + b.r) * 10 * dt;
      if (b.y < -10) { b.y = H + 10; b.x = Math.random() * W; }
    }
    if (!started) return;

    dayTimer += dt;
    if (dayTimer >= 35) { dayTimer = 0; day++; saveState(); syncHud(); }

    if (autoFeeders > 0) {
      autoTimer -= dt;
      if (autoTimer <= 0) {
        autoTimer = Math.max(1.2, 4.5 - autoFeeders * 0.6);
        foods.push({ x: 100 + Math.random() * (W - 200), y: 76, vy: 55 });
      }
    }

    crabTimer -= dt;
    if (crabTimer <= 0) {
      crabTimer = Math.max(7, 15 - day * 0.6);
      crabs.push({ x: Math.random() < 0.5 ? -30 : W + 30, y: H - 52, vx: 0, hp: 2 });
    }

    for (let i = foods.length - 1; i >= 0; i--) {
      foods[i].y += foods[i].vy * dt;
      if (foods[i].y > H - 30) foods.splice(i, 1);
    }

    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.y = Math.min(H - 42, d.y + 42 * dt);
      d.life -= dt;
      if (d.life <= 0) drops.splice(i, 1);
    }

    for (const f of fish) {
      f.wobble += dt * 7;
      f.hunger = Math.max(15, f.hunger - dt * 2.2);
      let targetFood = null, bestD = 320;
      for (const fd of foods) {
        const d = Math.hypot(fd.x - f.x, fd.y - f.y);
        if (d < bestD) { bestD = d; targetFood = fd; }
      }
      if (targetFood) {
        const ang = Math.atan2(targetFood.y - f.y, targetFood.x - f.x);
        f.vx += Math.cos(ang) * 260 * dt;
        f.vy += Math.sin(ang) * 260 * dt;
        if (bestD < f.size + 8) {
          foods.splice(foods.indexOf(targetFood), 1);
          f.hunger = 100;
          f.size = Math.min(34, f.size + 1.2);
          sfx("bloop");
        }
      } else {
        if (Math.random() < 0.015) f.vy += (Math.random() - 0.5) * 60;
      }

      const spd = Math.hypot(f.vx, f.vy);
      if (spd > 130) { f.vx = (f.vx / spd) * 130; f.vy = (f.vy / spd) * 130; }
      f.x += f.vx * dt; f.y += f.vy * dt;
      if (f.x < 45) { f.x = 45; f.vx = Math.abs(f.vx); }
      if (f.x > W - 45) { f.x = W - 45; f.vx = -Math.abs(f.vx); }
      if (f.y < 90) { f.y = 90; f.vy = Math.abs(f.vy); }
      if (f.y > H - 90) { f.y = H - 90; f.vy = -Math.abs(f.vy); }

      f.pearlCd -= dt;
      if (f.pearlCd <= 0) {
        f.pearlCd = 6.5 + Math.random() * 4;
        const val = Math.round(12 + (f.size - 15) * 1.4);
        drops.push({ x: f.x, y: f.y + 8, val, life: 14, color: val >= 25 ? "#fde047" : "#f8fafc" });
      }
    }

    for (let i = crabs.length - 1; i >= 0; i--) {
      const c = crabs[i];
      const targetX = W * 0.5;
      c.vx = c.x < targetX ? 46 : -46;
      c.x += c.vx * dt;
      if (Math.abs(c.x - targetX) < 20) {
        pearls = Math.max(0, pearls - 15);
        pops.push({ x: c.x, y: c.y - 24, text: "-15 PEARLS!", life: 1, color: "#fb7185" });
        crabs.splice(i, 1);
        syncHud();
      }
    }

    for (let i = pops.length - 1; i >= 0; i--) {
      pops[i].y -= 36 * dt;
      pops[i].life -= dt;
      if (pops[i].life <= 0) pops.splice(i, 1);
    }
  }

  function render() {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#04263f");
    bg.addColorStop(0.55, "#041c32");
    bg.addColorStop(1, "#020f1c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#0a2a38";
    ctx.fillRect(0, H - 46, W, 46);
    for (let i = 0; i < 8; i++) {
      const cx = (W / 8) * i + 60;
      ctx.fillStyle = i % 2 === 0 ? "#0d9488" : "#6d28d9";
      ctx.beginPath();
      ctx.ellipse(cx, H - 44, 34, 18 + (i % 3) * 8, 0, Math.PI, 0);
      ctx.fill();
    }

    for (const b of bubbles) {
      ctx.strokeStyle = "rgba(165, 243, 252, 0.32)";
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
    }

    for (const fd of foods) {
      ctx.fillStyle = "#fbbf24";
      ctx.beginPath(); ctx.arc(fd.x, fd.y, 5, 0, Math.PI * 2); ctx.fill();
    }

    for (const d of drops) {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.fillStyle = d.color;
      ctx.shadowColor = d.color;
      ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#0f172a";
      ctx.font = "800 10px system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("+" + d.val, 0, 1);
      ctx.restore();
    }

    for (const f of fish) {
      ctx.save();
      ctx.translate(f.x, f.y);
      if (f.vx < 0) ctx.scale(-1, 1);
      const tail = Math.sin(f.wobble) * 5;
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, f.size, f.size * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-f.size * 0.85, 0);
      ctx.lineTo(-f.size * 1.45, -f.size * 0.45 + tail);
      ctx.lineTo(-f.size * 1.45, f.size * 0.45 + tail);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.beginPath(); ctx.arc(f.size * 0.45, -f.size * 0.14, 3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    for (const c of crabs) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.fillStyle = "#e11d48";
      ctx.beginPath(); ctx.ellipse(0, 0, 22, 14, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fda4af";
      ctx.beginPath(); ctx.arc(-8, -6, 3.5, 0, Math.PI * 2); ctx.arc(8, -6, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    for (const p of pops) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.font = "800 17px system-ui";
      ctx.textAlign = "center";
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  canvas.addEventListener("pointerdown", (e) => {
    initAudio();
    if (!started) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    for (let i = crabs.length - 1; i >= 0; i--) {
      if (Math.hypot(x - crabs[i].x, y - crabs[i].y) < 34) {
        crabs[i].hp -= 1;
        sfx("zap");
        if (crabs[i].hp <= 0) {
          pearls += 25;
          pops.push({ x: crabs[i].x, y: crabs[i].y - 20, text: "+25 ZAPPED!", life: 1, color: "#34d399" });
          crabs.splice(i, 1);
          syncHud(); saveState();
        }
        return;
      }
    }

    for (let i = drops.length - 1; i >= 0; i--) {
      if (Math.hypot(x - drops[i].x, y - drops[i].y) < 28) {
        pearls += drops[i].val;
        pops.push({ x: drops[i].x, y: drops[i].y - 14, text: "+" + drops[i].val, life: 0.9, color: "#fde047" });
        drops.splice(i, 1);
        sfx("pearl");
        syncHud(); saveState();
        return;
      }
    }

    if (pearls >= 2) {
      pearls -= 2;
      foods.push({ x, y, vy: 58 });
      sfx("bloop");
      syncHud();
    }
  });

  buyFishBtn.addEventListener("click", () => {
    initAudio();
    const cost = 40 + Math.max(0, fish.length - 4) * 10;
    if (pearls >= cost && fish.length < 18) {
      pearls -= cost;
      spawnFish();
      sfx("pearl");
      syncHud(); saveState();
    }
  });
  buyAutoBtn.addEventListener("click", () => {
    initAudio();
    const cost = 90 + autoFeeders * 70;
    if (pearls >= cost && autoFeeders < 6) {
      pearls -= cost;
      autoFeeders++;
      sfx("pearl");
      syncHud(); saveState();
    }
  });
  adBtn.addEventListener("click", () => {
    const grant = () => { pearls += 120; syncHud(); saveState(); sfx("pearl"); };
    if (window.PlayDeskAds) window.PlayDeskAds.requestRewarded(grant, grant); else grant();
  });
  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });
  playBtn.addEventListener("click", () => { initAudio(); started = true; overlay.classList.add("hidden"); });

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
  initReef();

  if (THUMB_MODE) {
    started = true;
    overlay.classList.add("hidden");
    pearls = 340; day = 5;
    fish = [
      { x: W * 0.28, y: H * 0.36, vx: 60, vy: 0, size: 28, color: "#22d3ee", hunger: 100, pearlCd: 5, wobble: 0 },
      { x: W * 0.56, y: H * 0.44, vx: -70, vy: 0, size: 32, color: "#f472b6", hunger: 100, pearlCd: 5, wobble: 1 },
      { x: W * 0.74, y: H * 0.30, vx: -55, vy: 0, size: 26, color: "#facc15", hunger: 100, pearlCd: 5, wobble: 2 },
      { x: W * 0.42, y: H * 0.62, vx: 65, vy: 0, size: 24, color: "#34d399", hunger: 100, pearlCd: 5, wobble: 3 },
      { x: W * 0.68, y: H * 0.66, vx: -60, vy: 0, size: 27, color: "#a78bfa", hunger: 100, pearlCd: 5, wobble: 4 }
    ];
    drops = [
      { x: W * 0.34, y: H * 0.54, val: 28, life: 10, color: "#fde047" },
      { x: W * 0.60, y: H * 0.58, val: 32, life: 10, color: "#fde047" },
      { x: W * 0.50, y: H * 0.40, val: 18, life: 10, color: "#f8fafc" }
    ];
    crabs = [{ x: W * 0.84, y: H - 52, vx: -40, hp: 2 }];
    syncHud();
  }

  requestAnimationFrame(loop);
})();
