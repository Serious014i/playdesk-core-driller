(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("scoreVal");
  const waveEl = document.getElementById("waveVal");
  const hpEl = document.getElementById("hpVal");
  const bestEl = document.getElementById("bestVal");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");
  const adBtn = document.getElementById("adBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  let W = 1280, H = 720, dpr = 1;
  let state = "menu", score = 0, wave = 1, kills = 0, best = 0, muted = false, audioCtx = null, usedAd = false;

  try { best = parseInt(localStorage.getItem("mech_walker_best") || "0", 10) || 0; } catch (_) {}
  bestEl.textContent = String(best);

  function saveBest() {
    if (score > best) {
      best = score;
      bestEl.textContent = String(best);
      try { localStorage.setItem("mech_walker_best", String(best)); } catch (_) {}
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
    if (type === "fire") {
      osc.type = "square";
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.06);
      g.gain.setValueAtTime(0.07, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.start(now); osc.stop(now + 0.08);
    } else if (type === "boom") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.18);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.start(now); osc.stop(now + 0.2);
    } else if (type === "emp") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(600, now);
      osc.frequency.exponentialRampToValueAtTime(90, now + 0.28);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.start(now); osc.stop(now + 0.31);
    }
  }

  const keys = { up: false, down: false, left: false, right: false };
  const mech = { x: 640, y: 360, ang: 0, hp: 100, fireCd: 0, empCd: 0, empRing: 0 };
  let bullets = [], drones = [], particles = [], spawnTimer = 0, aimX = 800, aimY = 360, firing = false;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth || 1280;
    H = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawnDrone() {
    const edge = Math.floor(Math.random() * 4);
    const x = edge === 0 ? -24 : edge === 1 ? W + 24 : Math.random() * W;
    const y = edge === 2 ? -24 : edge === 3 ? H + 24 : Math.random() * H;
    const heavy = wave >= 2 && Math.random() < 0.24;
    drones.push({ x, y, hp: heavy ? 4 : 1, maxHp: heavy ? 4 : 1, r: heavy ? 22 : 14, spd: heavy ? 78 + wave * 6 : 115 + wave * 10, heavy });
  }

  function resetGame() {
    score = 0; wave = 1; kills = 0; usedAd = false;
    mech.x = W * 0.5; mech.y = H * 0.5; mech.hp = 100; mech.fireCd = 0; mech.empCd = 0; mech.empRing = 0;
    bullets = []; drones = []; particles = []; spawnTimer = 0.5;
    syncHud();
  }

  function syncHud() {
    scoreEl.textContent = String(score);
    waveEl.textContent = String(wave);
    hpEl.textContent = String(Math.max(0, Math.round(mech.hp)));
  }

  function triggerEmp() {
    if (state !== "playing" || mech.empCd > 0) return;
    mech.empCd = 6;
    mech.empRing = 1;
    sfx("emp");
    for (let i = drones.length - 1; i >= 0; i--) {
      if (Math.hypot(drones[i].x - mech.x, drones[i].y - mech.y) < 220) {
        score += drones[i].heavy ? 180 : 60;
        kills++;
        drones.splice(i, 1);
      }
    }
    syncHud();
  }

  function update(dt) {
    if (state !== "playing") return;
    let ix = 0, iy = 0;
    if (keys.left) ix -= 1;
    if (keys.right) ix += 1;
    if (keys.up) iy -= 1;
    if (keys.down) iy += 1;
    const len = Math.hypot(ix, iy);
    if (len > 0) { ix /= len; iy /= len; }
    mech.x = Math.max(30, Math.min(W - 30, mech.x + ix * 240 * dt));
    mech.y = Math.max(70, Math.min(H - 30, mech.y + iy * 240 * dt));
    mech.ang = Math.atan2(aimY - mech.y, aimX - mech.x);

    if (mech.fireCd > 0) mech.fireCd -= dt;
    if (mech.empCd > 0) mech.empCd -= dt;
    if (mech.empRing > 0) mech.empRing = Math.max(0, mech.empRing - dt * 2.5);

    if (firing && mech.fireCd <= 0) {
      mech.fireCd = 0.13;
      const ca = Math.cos(mech.ang), sa = Math.sin(mech.ang);
      const px = -sa * 10, py = ca * 10;
      bullets.push({ x: mech.x + ca * 24 + px, y: mech.y + sa * 24 + py, vx: ca * 760, vy: sa * 760 });
      bullets.push({ x: mech.x + ca * 24 - px, y: mech.y + sa * 24 - py, vx: ca * 760, vy: sa * 760 });
      sfx("fire");
    }

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnDrone();
      spawnTimer = Math.max(0.28, 0.95 - wave * 0.06);
    }

    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20) bullets.splice(i, 1);
    }

    for (let i = drones.length - 1; i >= 0; i--) {
      const d = drones[i];
      const ang = Math.atan2(mech.y - d.y, mech.x - d.x);
      d.x += Math.cos(ang) * d.spd * dt;
      d.y += Math.sin(ang) * d.spd * dt;

      for (let j = bullets.length - 1; j >= 0; j--) {
        if (Math.hypot(bullets[j].x - d.x, bullets[j].y - d.y) < d.r + 6) {
          bullets.splice(j, 1);
          d.hp -= 1;
          if (d.hp <= 0) {
            score += d.heavy ? 180 : 60;
            kills++;
            if (kills >= 12 + wave * 5) { wave++; kills = 0; }
            sfx("boom");
            for (let k = 0; k < 10; k++) {
              const a = Math.random() * Math.PI * 2;
              particles.push({ x: d.x, y: d.y, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, life: 0.4, color: d.heavy ? "#fb923c" : "#f43f5e" });
            }
            drones.splice(i, 1);
            syncHud();
            break;
          }
        }
      }

      if (drones[i] && Math.hypot(d.x - mech.x, d.y - mech.y) < d.r + 20) {
        mech.hp -= d.heavy ? 24 : 12;
        sfx("boom");
        drones.splice(i, 1);
        syncHud();
        if (mech.hp <= 0) {
          state = "gameover";
          saveBest();
          ovTitle.textContent = "MECH DESTROYED";
          ovSub.textContent = "Score: " + score + "  |  Wave: " + wave + "  |  Best: " + best;
          playBtn.textContent = "REDEPLOY";
          adBtn.classList.toggle("hidden", usedAd);
          overlay.classList.remove("hidden");
          if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
          return;
        }
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      particles[i].x += particles[i].vx * dt; particles[i].y += particles[i].vy * dt; particles[i].life -= dt;
      if (particles[i].life <= 0) particles.splice(i, 1);
    }
  }

  function render() {
    ctx.fillStyle = "#0b101b";
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(56, 189, 248, 0.08)";
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    if (mech.empRing > 0) {
      ctx.strokeStyle = "rgba(56, 189, 248, " + mech.empRing + ")";
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(mech.x, mech.y, (1 - mech.empRing) * 230, 0, Math.PI * 2); ctx.stroke();
    }

    for (const b of bullets) {
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, Math.PI * 2); ctx.fill();
    }

    for (const d of drones) {
      ctx.fillStyle = d.heavy ? "#fb923c" : "#f43f5e";
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#fde047"; ctx.lineWidth = 2; ctx.stroke();
    }

    ctx.save();
    ctx.translate(mech.x, mech.y);
    ctx.rotate(mech.ang);
    ctx.fillStyle = "#334155";
    ctx.fillRect(-16, -22, 32, 44);
    ctx.fillStyle = "#0ea5e9";
    ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#bae6fd";
    ctx.fillRect(10, -14, 18, 6);
    ctx.fillRect(10, 8, 18, 6);
    ctx.restore();

    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life * 2.5);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowUp" || e.code === "KeyW") keys.up = true;
    if (e.code === "ArrowDown" || e.code === "KeyS") keys.down = true;
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = true;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = true;
    if (e.code === "Space") { e.preventDefault(); triggerEmp(); }
  });
  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowUp" || e.code === "KeyW") keys.up = false;
    if (e.code === "ArrowDown" || e.code === "KeyS") keys.down = false;
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = false;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = false;
  });
  canvas.addEventListener("pointermove", (e) => { const r = canvas.getBoundingClientRect(); aimX = e.clientX - r.left; aimY = e.clientY - r.top; });
  canvas.addEventListener("pointerdown", (e) => { initAudio(); const r = canvas.getBoundingClientRect(); aimX = e.clientX - r.left; aimY = e.clientY - r.top; firing = true; });
  window.addEventListener("pointerup", () => { firing = false; });

  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });
  playBtn.addEventListener("click", () => { initAudio(); resetGame(); state = "playing"; overlay.classList.add("hidden"); });
  adBtn.addEventListener("click", () => {
    if (usedAd) return;
    const go = () => { usedAd = true; mech.hp = 100; drones = []; state = "playing"; overlay.classList.add("hidden"); syncHud(); };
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
    score = 3240; wave = 4; mech.hp = 82; mech.x = W * 0.45; mech.y = H * 0.52; mech.ang = -0.25; mech.empRing = 0.42;
    drones = [
      { x: W * 0.72, y: H * 0.36, hp: 3, maxHp: 4, r: 24, spd: 0, heavy: true },
      { x: W * 0.66, y: H * 0.60, hp: 1, maxHp: 1, r: 15, spd: 0, heavy: false },
      { x: W * 0.24, y: H * 0.34, hp: 1, maxHp: 1, r: 15, spd: 0, heavy: false },
      { x: W * 0.28, y: H * 0.70, hp: 3, maxHp: 4, r: 24, spd: 0, heavy: true }
    ];
    bullets = [
      { x: W * 0.54, y: H * 0.47, vx: 0, vy: 0 },
      { x: W * 0.55, y: H * 0.51, vx: 0, vy: 0 },
      { x: W * 0.62, y: H * 0.43, vx: 0, vy: 0 },
      { x: W * 0.63, y: H * 0.47, vx: 0, vy: 0 }
    ];
    syncHud();
  }

  requestAnimationFrame(loop);
})();
