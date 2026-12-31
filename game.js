(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const goalEl = document.getElementById("goalVal");
  const kickEl = document.getElementById("kickVal");
  const streakEl = document.getElementById("streakVal");
  const bestEl = document.getElementById("bestVal");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");
  const adBtn = document.getElementById("adBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  let W = 1280, H = 720, dpr = 1, gx = 320, gy = 140, gw = 640, gh = 260;
  let state = "menu", goals = 0, kicks = 5, streak = 0, best = 0, muted = false, audioCtx = null, usedAd = false;

  const ball = { x: 640, y: 600, sx: 640, sy: 600, tx: 640, ty: 240, t: 0, flying: false, r: 22 };
  const keeper = { x: 640, y: 340, tx: 640, ty: 340, w: 68, h: 92 };
  let banner = { text: "", color: "#34d399", life: 0 }, resetCd = 0;

  try { best = parseInt(localStorage.getItem("penalty_neon_best") || "0", 10) || 0; } catch (_) {}
  bestEl.textContent = String(best);

  function saveBest() {
    if (goals > best) {
      best = goals;
      bestEl.textContent = String(best);
      try { localStorage.setItem("penalty_neon_best", String(best)); } catch (_) {}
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
    if (type === "kick") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.1);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.start(now); osc.stop(now + 0.12);
    } else if (type === "goal") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(523, now);
      osc.frequency.setValueAtTime(659, now + 0.08);
      osc.frequency.setValueAtTime(784, now + 0.16);
      g.gain.setValueAtTime(0.13, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.start(now); osc.stop(now + 0.31);
    } else if (type === "save") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(90, now + 0.18);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.start(now); osc.stop(now + 0.2);
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth || 1280;
    H = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    gw = Math.min(W * 0.68, 660);
    gh = Math.min(H * 0.38, 270);
    gx = (W - gw) * 0.5;
    gy = H * 0.20;
    if (!ball.flying) {
      ball.x = ball.sx = W * 0.5;
      ball.y = ball.sy = H * 0.84;
      keeper.x = keeper.tx = W * 0.5;
      keeper.y = keeper.ty = gy + gh - 46;
    }
  }

  function resetBall() {
    ball.flying = false;
    ball.t = 0;
    ball.x = ball.sx = W * 0.5;
    ball.y = ball.sy = H * 0.84;
    ball.r = 22;
    keeper.x = keeper.tx = W * 0.5;
    keeper.y = keeper.ty = gy + gh - 46;
  }

  function resetGame() {
    goals = 0; kicks = 5; streak = 0; usedAd = false; resetCd = 0;
    resetBall();
    syncHud();
  }

  function syncHud() {
    goalEl.textContent = String(goals);
    kickEl.textContent = String(kicks);
    streakEl.textContent = String(streak);
  }

  function update(dt) {
    if (banner.life > 0) banner.life -= dt;
    if (state !== "playing") return;

    if (resetCd > 0) {
      resetCd -= dt;
      if (resetCd <= 0) {
        if (kicks <= 0) {
          state = "gameover";
          saveBest();
          ovTitle.textContent = "SHOOTOUT COMPLETE";
          ovSub.textContent = "Goals Scored: " + goals + "  |  Best: " + best;
          playBtn.textContent = "NEW SHOOTOUT";
          adBtn.classList.toggle("hidden", usedAd);
          overlay.classList.remove("hidden");
          if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
        } else {
          resetBall();
        }
      }
      return;
    }

    if (ball.flying) {
      ball.t = Math.min(1, ball.t + dt * 2.4);
      const ease = 1 - Math.pow(1 - ball.t, 2);
      ball.x = ball.sx + (ball.tx - ball.sx) * ease + Math.sin(ball.t * Math.PI) * 26;
      ball.y = ball.sy + (ball.ty - ball.sy) * ease - Math.sin(ball.t * Math.PI) * 34;
      ball.r = 22 - ball.t * 9;

      keeper.x += (keeper.tx - keeper.x) * Math.min(1, dt * 7);
      keeper.y += (keeper.ty - keeper.y) * Math.min(1, dt * 7);

      if (ball.t >= 1) {
        ball.flying = false;
        kicks -= 1;
        const inGoal = ball.tx >= gx + 12 && ball.tx <= gx + gw - 12 && ball.ty >= gy + 12 && ball.ty <= gy + gh - 8;
        const saved = Math.abs(ball.tx - keeper.x) < keeper.w * 0.62 && Math.abs(ball.ty - keeper.y) < keeper.h * 0.58;
        if (inGoal && !saved) {
          goals += 1;
          streak += 1;
          sfx("goal");
          banner = { text: "GOAL!!", color: "#34d399", life: 0.95 };
        } else if (saved) {
          streak = 0;
          sfx("save");
          banner = { text: "SAVED!", color: "#f43f5e", life: 0.95 };
        } else {
          streak = 0;
          sfx("save");
          banner = { text: "WIDE!", color: "#fb923c", life: 0.95 };
        }
        syncHud();
        resetCd = 0.85;
      }
    }
  }

  function render() {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#05141c");
    sky.addColorStop(0.54, "#0d2b38");
    sky.addColorStop(0.55, "#064e3b");
    sky.addColorStop(1, "#022c22");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(52, 211, 153, 0.25)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, gy + gh); ctx.lineTo(W, gy + gh); ctx.stroke();

    ctx.fillStyle = "rgba(15, 23, 42, 0.45)";
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.24)";
    ctx.lineWidth = 1;
    for (let x = gx; x <= gx + gw; x += 26) { ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x, gy + gh); ctx.stroke(); }
    for (let y = gy; y <= gy + gh; y += 26) { ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx + gw, y); ctx.stroke(); }

    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(gx, gy + gh); ctx.lineTo(gx, gy); ctx.lineTo(gx + gw, gy); ctx.lineTo(gx + gw, gy + gh);
    ctx.stroke();

    ctx.save();
    ctx.translate(keeper.x, keeper.y);
    ctx.fillStyle = "#f43f5e";
    ctx.beginPath(); ctx.roundRect(-keeper.w * 0.5, -keeper.h * 0.5, keeper.w, keeper.h, 14); ctx.fill();
    ctx.fillStyle = "#fde047";
    ctx.beginPath(); ctx.arc(0, -keeper.h * 0.3, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath(); ctx.arc(-keeper.w * 0.56, -8, 11, 0, Math.PI * 2); ctx.arc(keeper.w * 0.56, -8, 11, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath(); ctx.ellipse(ball.x, ball.y + ball.r + 6, ball.r * 0.9, ball.r * 0.32, 0, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = "#f8fafc";
    ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = "#0f172a";
    ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r * 0.36, 0, Math.PI * 2); ctx.fill();

    if (banner.life > 0) {
      ctx.globalAlpha = Math.min(1, banner.life * 2);
      ctx.fillStyle = banner.color;
      ctx.font = "900 44px system-ui";
      ctx.textAlign = "center";
      ctx.fillText(banner.text, W * 0.5, gy - 22);
      ctx.globalAlpha = 1;
    }
  }

  canvas.addEventListener("pointerdown", (e) => {
    initAudio();
    if (state !== "playing" || ball.flying || resetCd > 0) return;
    const rect = canvas.getBoundingClientRect();
    ball.tx = e.clientX - rect.left;
    ball.ty = e.clientY - rect.top;
    ball.flying = true;
    ball.t = 0;

    const diveSide = Math.random() < 0.38 ? (ball.tx < W * 0.5 ? -1 : 1) : (Math.random() < 0.5 ? -1 : 1);
    keeper.tx = Math.max(gx + 50, Math.min(gx + gw - 50, W * 0.5 + diveSide * (gw * 0.28 + Math.random() * gw * 0.14)));
    keeper.ty = gy + gh * (0.4 + Math.random() * 0.42);
    sfx("kick");
  });

  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });
  playBtn.addEventListener("click", () => { initAudio(); resetGame(); state = "playing"; overlay.classList.add("hidden"); });
  adBtn.addEventListener("click", () => {
    if (usedAd) return;
    const go = () => { usedAd = true; kicks = 3; resetBall(); state = "playing"; overlay.classList.add("hidden"); syncHud(); };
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
    goals = 4; kicks = 2; streak = 4;
    keeper.x = gx + gw * 0.30; keeper.y = gy + gh * 0.65;
    ball.x = gx + gw * 0.84; ball.y = gy + gh * 0.28; ball.r = 15;
    banner = { text: "TOP CORNER!", color: "#34d399", life: 1 };
    syncHud();
  }

  requestAnimationFrame(loop);
})();
