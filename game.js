(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const holeEl = document.getElementById("holeVal");
  const strokeEl = document.getElementById("strokeVal");
  const totEl = document.getElementById("totVal");
  const mullBtn = document.getElementById("mullBtn");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  // Normalized course coords [0..1, 0..1]
  const HOLES = [
    { start: [0.16, 0.50], cup: [0.84, 0.50], walls: [[0.46, 0.25, 0.06, 0.35]], bumpers: [] },
    { start: [0.15, 0.78], cup: [0.85, 0.22], walls: [[0.45, 0.0, 0.05, 0.62], [0.65, 0.38, 0.05, 0.62]], bumpers: [] },
    { start: [0.16, 0.50], cup: [0.84, 0.50], walls: [], bumpers: [[0.40, 0.50, 0.05], [0.58, 0.32, 0.05], [0.58, 0.68, 0.05]] },
    { start: [0.14, 0.20], cup: [0.86, 0.80], walls: [[0.35, 0.0, 0.05, 0.65], [0.65, 0.35, 0.05, 0.65]], bumpers: [[0.50, 0.50, 0.045]] },
    { start: [0.15, 0.50], cup: [0.85, 0.50], walls: [[0.48, 0.22, 0.04, 0.56]], bumpers: [[0.30, 0.28, 0.04], [0.30, 0.72, 0.04], [0.70, 0.28, 0.04], [0.70, 0.72, 0.04]] },
    { start: [0.15, 0.82], cup: [0.15, 0.18], walls: [[0.0, 0.47, 0.72, 0.06]], bumpers: [[0.84, 0.50, 0.05]] },
    { start: [0.15, 0.50], cup: [0.85, 0.50], walls: [[0.35, 0.30, 0.05, 0.40], [0.62, 0.0, 0.05, 0.36], [0.62, 0.64, 0.05, 0.36]], bumpers: [] },
    { start: [0.14, 0.18], cup: [0.86, 0.18], walls: [[0.48, 0.0, 0.05, 0.72]], bumpers: [[0.28, 0.72, 0.05], [0.72, 0.72, 0.05]] },
    { start: [0.14, 0.50], cup: [0.88, 0.50], walls: [[0.34, 0.0, 0.04, 0.42], [0.34, 0.58, 0.04, 0.42], [0.66, 0.24, 0.04, 0.52]], bumpers: [[0.50, 0.50, 0.05]] }
  ];

  let W = 1280, H = 720, dpr = 1, gx = 100, gy = 90, gw = 900, gh = 520;
  let state = "menu", holeIdx = 0, strokes = 0, totalStrokes = 0, bestTotal = 0, muted = false, audioCtx = null;
  const ball = { x: 200, y: 360, vx: 0, vy: 0, r: 11, prevX: 200, prevY: 360 };
  let dragStart = null, dragCur = null;

  try { bestTotal = parseInt(localStorage.getItem("golf_mini_neon_best") || "0", 10) || 0; } catch (_) {}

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
    if (type === "putt") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.07);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.start(now); osc.stop(now + 0.09);
    } else if (type === "cup") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(523, now);
      osc.frequency.setValueAtTime(784, now + 0.08);
      g.gain.setValueAtTime(0.13, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now); osc.stop(now + 0.23);
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth || 1280;
    H = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    gw = Math.min(W - 44, 920);
    gh = Math.min(H - 110, gw * 0.56);
    gx = (W - gw) * 0.5;
    gy = (H - gh) * 0.5 + 18;
  }

  function loadHole(idx) {
    holeIdx = idx;
    strokes = 0;
    const h = HOLES[idx];
    ball.x = ball.prevX = gx + h.start[0] * gw;
    ball.y = ball.prevY = gy + h.start[1] * gh;
    ball.vx = 0; ball.vy = 0;
    syncHud();
  }

  function resetCourse() {
    totalStrokes = 0;
    loadHole(0);
  }

  function syncHud() {
    holeEl.textContent = (holeIdx + 1) + "/9";
    strokeEl.textContent = String(strokes);
    totEl.textContent = String(totalStrokes);
  }

  function update(dt) {
    if (state !== "playing") return;
    const h = HOLES[holeIdx];

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const damp = Math.pow(0.14, dt);
    ball.vx *= damp;
    ball.vy *= damp;
    if (Math.hypot(ball.vx, ball.vy) < 10) { ball.vx = 0; ball.vy = 0; }

    if (ball.x - ball.r < gx) { ball.x = gx + ball.r; ball.vx = Math.abs(ball.vx) * 0.85; }
    if (ball.x + ball.r > gx + gw) { ball.x = gx + gw - ball.r; ball.vx = -Math.abs(ball.vx) * 0.85; }
    if (ball.y - ball.r < gy) { ball.y = gy + ball.r; ball.vy = Math.abs(ball.vy) * 0.85; }
    if (ball.y + ball.r > gy + gh) { ball.y = gy + gh - ball.r; ball.vy = -Math.abs(ball.vy) * 0.85; }

    for (const [wx, wy, ww, wh] of h.walls) {
      const rx = gx + wx * gw, ry = gy + wy * gh, rw = ww * gw, rh = wh * gh;
      const cx = Math.max(rx, Math.min(ball.x, rx + rw));
      const cy = Math.max(ry, Math.min(ball.y, ry + rh));
      const dx = ball.x - cx, dy = ball.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < ball.r && dist > 0.001) {
        const nx = dx / dist, ny = dy / dist;
        ball.x = cx + nx * ball.r;
        ball.y = cy + ny * ball.r;
        const dot = ball.vx * nx + ball.vy * ny;
        ball.vx -= 1.85 * dot * nx;
        ball.vy -= 1.85 * dot * ny;
      }
    }

    for (const [bx, by, br] of h.bumpers) {
      const px = gx + bx * gw, py = gy + by * gh, pr = br * Math.min(gw, gh);
      const dx = ball.x - px, dy = ball.y - py;
      const dist = Math.hypot(dx, dy);
      if (dist < ball.r + pr && dist > 0.001) {
        const nx = dx / dist, ny = dy / dist;
        ball.x = px + nx * (ball.r + pr);
        ball.y = py + ny * (ball.r + pr);
        const spd = Math.max(240, Math.hypot(ball.vx, ball.vy) * 1.1);
        ball.vx = nx * spd;
        ball.vy = ny * spd;
        sfx("putt");
      }
    }

    const cupX = gx + h.cup[0] * gw, cupY = gy + h.cup[1] * gh;
    if (Math.hypot(ball.x - cupX, ball.y - cupY) < 19 && Math.hypot(ball.vx, ball.vy) < 420) {
      sfx("cup");
      if (holeIdx + 1 >= HOLES.length) {
        state = "gameover";
        if (bestTotal === 0 || totalStrokes < bestTotal) {
          bestTotal = totalStrokes;
          try { localStorage.setItem("golf_mini_neon_best", String(bestTotal)); } catch (_) {}
        }
        ovTitle.textContent = "COURSE COMPLETE!";
        ovSub.textContent = "9-Hole Total: " + totalStrokes + " Strokes  |  Best: " + bestTotal;
        playBtn.textContent = "PLAY AGAIN";
        overlay.classList.remove("hidden");
        if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
      } else {
        loadHole(holeIdx + 1);
      }
    }
  }

  function render() {
    ctx.fillStyle = "#061411";
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#065f46";
    ctx.beginPath(); ctx.roundRect(gx, gy, gw, gh, 16); ctx.fill();
    ctx.strokeStyle = "#34d399"; ctx.lineWidth = 4; ctx.stroke();

    const h = HOLES[holeIdx];
    for (const [wx, wy, ww, wh] of h.walls) {
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(gx + wx * gw, gy + wy * gh, ww * gw, wh * gh);
      ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 2;
      ctx.strokeRect(gx + wx * gw, gy + wy * gh, ww * gw, wh * gh);
    }

    for (const [bx, by, br] of h.bumpers) {
      const px = gx + bx * gw, py = gy + by * gh, pr = br * Math.min(gw, gh);
      ctx.fillStyle = "#f43f5e";
      ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#fda4af"; ctx.lineWidth = 3; ctx.stroke();
    }

    const cupX = gx + h.cup[0] * gw, cupY = gy + h.cup[1] * gh;
    ctx.fillStyle = "#020617";
    ctx.beginPath(); ctx.arc(cupX, cupY, 17, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#facc15"; ctx.lineWidth = 2.5; ctx.stroke();

    if (dragStart && dragCur) {
      const dx = dragStart.x - dragCur.x, dy = dragStart.y - dragCur.y;
      const len = Math.min(180, Math.hypot(dx, dy));
      const ang = Math.atan2(dy, dx);
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.moveTo(ball.x, ball.y); ctx.lineTo(ball.x + Math.cos(ang) * len, ball.y + Math.sin(ang) * len); ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.fillStyle = "#f8fafc";
    ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 2; ctx.stroke();
  }

  canvas.addEventListener("pointerdown", (e) => {
    initAudio();
    if (state !== "playing" || Math.hypot(ball.vx, ball.vy) > 5) return;
    const r = canvas.getBoundingClientRect();
    dragStart = { x: e.clientX - r.left, y: e.clientY - r.top };
    dragCur = { ...dragStart };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!dragStart) return;
    const r = canvas.getBoundingClientRect();
    dragCur = { x: e.clientX - r.left, y: e.clientY - r.top };
  });
  window.addEventListener("pointerup", () => {
    if (!dragStart || !dragCur) return;
    const dx = dragStart.x - dragCur.x, dy = dragStart.y - dragCur.y;
    const dist = Math.min(200, Math.hypot(dx, dy));
    if (dist > 10) {
      ball.prevX = ball.x; ball.prevY = ball.y;
      const ang = Math.atan2(dy, dx);
      const pwr = dist * 4.6;
      ball.vx = Math.cos(ang) * pwr;
      ball.vy = Math.sin(ang) * pwr;
      strokes++; totalStrokes++;
      sfx("putt");
      syncHud();
    }
    dragStart = null; dragCur = null;
  });

  mullBtn.addEventListener("click", () => {
    if (state !== "playing" || strokes <= 0) return;
    const undo = () => {
      ball.x = ball.prevX; ball.y = ball.prevY; ball.vx = 0; ball.vy = 0;
      strokes = Math.max(0, strokes - 1);
      totalStrokes = Math.max(0, totalStrokes - 1);
      syncHud();
    };
    if (window.PlayDeskAds) window.PlayDeskAds.requestRewarded(undo, undo); else undo();
  });
  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });
  playBtn.addEventListener("click", () => { initAudio(); resetCourse(); state = "playing"; overlay.classList.add("hidden"); });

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
  loadHole(0);

  if (THUMB_MODE) {
    state = "playing";
    overlay.classList.add("hidden");
    loadHole(4);
    strokes = 1; totalStrokes = 11;
    ball.x = gx + gw * 0.22; ball.y = gy + gh * 0.56;
    dragStart = { x: ball.x, y: ball.y };
    dragCur = { x: ball.x - 130, y: ball.y + 42 };
    syncHud();
  }

  requestAnimationFrame(loop);
})();
