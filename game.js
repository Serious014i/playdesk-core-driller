(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("scoreVal");
  const moveEl = document.getElementById("moveVal");
  const bestEl = document.getElementById("bestVal");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");
  const adBtn = document.getElementById("adBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  const COLORS = ["#f43f5e", "#38bdf8", "#34d399", "#facc15", "#a855f7"];
  const ROWS = 9, COLS = 9;
  let W = 1280, H = 720, dpr = 1, bx = 0, by = 0, bSize = 480, cell = 52;
  let state = "menu", score = 0, moves = 25, best = 0, muted = false, audioCtx = null, usedAd = false;
  let grid = [], particles = [], pops = [];

  try { best = parseInt(localStorage.getItem("hexablock_pop_best") || "0", 10) || 0; } catch (_) {}
  bestEl.textContent = String(best);

  function saveBest() {
    if (score > best) {
      best = score;
      bestEl.textContent = String(best);
      try { localStorage.setItem("hexablock_pop_best", String(best)); } catch (_) {}
    }
  }

  function initAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  }

  function sfx(count) {
    if (muted || !audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.connect(g); g.connect(audioCtx.destination);
    osc.type = "triangle";
    osc.frequency.setValueAtTime(360 + Math.min(400, count * 35), now);
    osc.frequency.exponentialRampToValueAtTime(720 + Math.min(400, count * 40), now + 0.12);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.start(now); osc.stop(now + 0.15);
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth || 1280;
    H = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bSize = Math.min(W - 36, H - 104, 540);
    cell = bSize / COLS;
    bx = (W - bSize) * 0.5;
    by = (H - bSize) * 0.5 + 18;
  }

  function fillGrid() {
    grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => Math.floor(Math.random() * COLORS.length)));
  }

  function resetGame() {
    score = 0; moves = 25; usedAd = false; particles = []; pops = [];
    fillGrid();
    syncHud();
  }

  function syncHud() {
    scoreEl.textContent = String(score);
    moveEl.textContent = String(moves);
  }

  function findGroup(r, c) {
    const col = grid[r][c];
    if (col < 0) return [];
    const vis = new Set([r + "," + c]);
    const q = [[r, c]], out = [];
    while (q.length) {
      const [cr, cc] = q.shift();
      out.push([cr, cc]);
      for (const [dr, dc] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nr = cr + dr, nc = cc + dc, k = nr + "," + nc;
        if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && !vis.has(k) && grid[nr][nc] === col) {
          vis.add(k); q.push([nr, nc]);
        }
      }
    }
    return out;
  }

  function collapse() {
    for (let c = 0; c < COLS; c++) {
      let write = ROWS - 1;
      for (let r = ROWS - 1; r >= 0; r--) {
        if (grid[r][c] >= 0) {
          grid[write][c] = grid[r][c];
          if (write !== r) grid[r][c] = -1;
          write--;
        }
      }
      for (let r = write; r >= 0; r--) grid[r][c] = Math.floor(Math.random() * COLORS.length);
    }
  }

  canvas.addEventListener("pointerdown", (e) => {
    initAudio();
    if (state !== "playing") return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left - bx;
    const y = e.clientY - rect.top - by;
    if (x < 0 || y < 0 || x >= bSize || y >= bSize) return;
    const c = Math.floor(x / cell), r = Math.floor(y / cell);
    const grp = findGroup(r, c);
    if (grp.length < 2) return;

    const col = COLORS[grid[r][c]];
    for (const [gr, gc] of grp) {
      grid[gr][gc] = -1;
      const px = bx + (gc + 0.5) * cell, py = by + (gr + 0.5) * cell;
      for (let k = 0; k < 4; k++) {
        const a = Math.random() * Math.PI * 2;
        particles.push({ x: px, y: py, vx: Math.cos(a) * 140, vy: Math.sin(a) * 140, life: 0.4, color: col });
      }
    }
    const pts = grp.length * grp.length * 15;
    score += pts;
    moves -= 1;
    if (grp.length >= 8) moves += 1;
    pops.push({ x: bx + (c + 0.5) * cell, y: by + (r + 0.5) * cell, text: "+" + pts + (grp.length >= 8 ? " +1 MOVE!" : ""), life: 0.95, color: col });
    sfx(grp.length);
    collapse();
    syncHud();

    if (moves <= 0) {
      state = "gameover";
      saveBest();
      ovTitle.textContent = "OUT OF MOVES!";
      ovSub.textContent = "Final Score: " + score + "  |  Best: " + best;
      playBtn.textContent = "PLAY AGAIN";
      adBtn.classList.toggle("hidden", usedAd);
      overlay.classList.remove("hidden");
      if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
    }
  });

  function update(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      particles[i].x += particles[i].vx * dt; particles[i].y += particles[i].vy * dt; particles[i].life -= dt;
      if (particles[i].life <= 0) particles.splice(i, 1);
    }
    for (let i = pops.length - 1; i >= 0; i--) {
      pops[i].y -= 40 * dt; pops[i].life -= dt;
      if (pops[i].life <= 0) pops.splice(i, 1);
    }
  }

  function render() {
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.5, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    bg.addColorStop(0, "#241242");
    bg.addColorStop(1, "#0c0618");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "rgba(15, 10, 32, 0.9)";
    ctx.beginPath(); ctx.roundRect(bx - 10, by - 10, bSize + 20, bSize + 20, 16); ctx.fill();

    const pad = 4;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const v = grid[r] ? grid[r][c] : -1;
        if (v < 0) continue;
        const x = bx + c * cell + pad * 0.5;
        const y = by + r * cell + pad * 0.5;
        const s = cell - pad;
        ctx.fillStyle = COLORS[v];
        ctx.beginPath(); ctx.roundRect(x, y, s, s, 9); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        ctx.beginPath(); ctx.roundRect(x + 4, y + 4, s - 8, s * 0.32, 5); ctx.fill();
      }
    }

    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life * 2.5);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const p of pops) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = "#fde047";
      ctx.font = "800 20px system-ui";
      ctx.textAlign = "center";
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });
  playBtn.addEventListener("click", () => { initAudio(); resetGame(); state = "playing"; overlay.classList.add("hidden"); });
  adBtn.addEventListener("click", () => {
    if (usedAd) return;
    const go = () => { usedAd = true; moves = 10; state = "playing"; overlay.classList.add("hidden"); syncHud(); };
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
  fillGrid();
  resize();

  if (THUMB_MODE) {
    state = "playing";
    overlay.classList.add("hidden");
    score = 4860; moves = 14;
    pops = [{ x: W * 0.52, y: H * 0.44, text: "+960 +1 MOVE!", life: 1, color: "#38bdf8" }];
    syncHud();
  }

  requestAnimationFrame(loop);
})();
