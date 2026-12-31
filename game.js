(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const movesEl = document.getElementById("movesVal");
  const timeEl = document.getElementById("timeVal");
  const bestEl = document.getElementById("bestVal");
  const sz3Btn = document.getElementById("sz3Btn");
  const sz4Btn = document.getElementById("sz4Btn");
  const sz5Btn = document.getElementById("sz5Btn");
  const hintBtn = document.getElementById("hintBtn");
  const resetBtn = document.getElementById("resetBtn");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  let W = 1280, H = 720, dpr = 1;
  let N = 4, board = [], moves = 0, elapsed = 0, solved = false, started = false, muted = false, audioCtx = null;
  let bx = 0, by = 0, bSize = 400, cell = 100;
  let highlightIdx = -1;

  function loadBest() {
    let v = "--";
    try { const s = localStorage.getItem("slide_rush_best_" + N); if (s) v = s + "m"; } catch (_) {}
    bestEl.textContent = v;
  }

  function saveBest() {
    try {
      const key = "slide_rush_best_" + N;
      const cur = parseInt(localStorage.getItem(key) || "999999", 10);
      if (moves < cur) localStorage.setItem(key, String(moves));
    } catch (_) {}
    loadBest();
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
    if (type === "slide") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(380, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.05);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.start(now); osc.stop(now + 0.07);
    } else if (type === "win") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(523, now);
      osc.frequency.setValueAtTime(659, now + 0.08);
      osc.frequency.setValueAtTime(784, now + 0.16);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.start(now); osc.stop(now + 0.31);
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth || 1280;
    H = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bSize = Math.min(W - 40, H - 110, 520);
    cell = bSize / N;
    bx = (W - bSize) * 0.5;
    by = (H - bSize) * 0.5 + 20;
  }

  function initBoard() {
    board = [];
    for (let i = 1; i < N * N; i++) board.push(i);
    board.push(0);
    let empty = N * N - 1, prev = -1;
    const steps = N * N * 18;
    for (let s = 0; s < steps; s++) {
      const r = Math.floor(empty / N), c = empty % N;
      const nbs = [];
      if (r > 0) nbs.push(empty - N);
      if (r < N - 1) nbs.push(empty + N);
      if (c > 0) nbs.push(empty - 1);
      if (c < N - 1) nbs.push(empty + 1);
      const filtered = nbs.filter((x) => x !== prev);
      const pick = filtered[Math.floor(Math.random() * filtered.length)];
      board[empty] = board[pick];
      board[pick] = 0;
      prev = empty;
      empty = pick;
    }
    moves = 0; elapsed = 0; solved = false; started = false; highlightIdx = -1;
    overlay.classList.add("hidden");
    loadBest();
    syncHud();
  }

  function syncHud() {
    movesEl.textContent = String(moves);
    timeEl.textContent = elapsed.toFixed(1) + "s";
  }

  function isSolved() {
    for (let i = 0; i < N * N - 1; i++) if (board[i] !== i + 1) return false;
    return board[N * N - 1] === 0;
  }

  function tryMove(idx) {
    if (solved || idx < 0 || idx >= N * N) return;
    const empty = board.indexOf(0);
    const r1 = Math.floor(idx / N), c1 = idx % N;
    const r2 = Math.floor(empty / N), c2 = empty % N;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return;
    initAudio();
    started = true;
    board[empty] = board[idx];
    board[idx] = 0;
    moves++;
    highlightIdx = -1;
    sfx("slide");
    syncHud();
    if (isSolved()) {
      solved = true;
      sfx("win");
      saveBest();
      ovTitle.textContent = N + "x" + N + " SOLVED!";
      ovSub.textContent = "Moves: " + moves + "  |  Time: " + elapsed.toFixed(1) + "s";
      overlay.classList.remove("hidden");
      if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
    }
  }

  function setSize(sz) {
    N = sz;
    sz3Btn.classList.toggle("active", N === 3);
    sz4Btn.classList.toggle("active", N === 4);
    sz5Btn.classList.toggle("active", N === 5);
    resize();
    initBoard();
  }

  function update(dt) {
    if (started && !solved) {
      elapsed += dt;
      timeEl.textContent = elapsed.toFixed(1) + "s";
    }
  }

  function render() {
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.5, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    bg.addColorStop(0, "#15233d");
    bg.addColorStop(1, "#090f1d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.beginPath();
    ctx.roundRect(bx - 12, by - 12, bSize + 24, bSize + 24, 18);
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.4)";
    ctx.lineWidth = 2;
    ctx.stroke();

    const gap = 8;
    for (let i = 0; i < N * N; i++) {
      const val = board[i];
      if (val === 0) continue;
      const r = Math.floor(i / N), c = i % N;
      const tx = bx + c * cell + gap * 0.5;
      const ty = by + r * cell + gap * 0.5;
      const tw = cell - gap;
      const correct = val === i + 1;

      const grad = ctx.createLinearGradient(tx, ty, tx + tw, ty + tw);
      if (i === highlightIdx) {
        grad.addColorStop(0, "#facc15");
        grad.addColorStop(1, "#f59e0b");
      } else if (correct) {
        grad.addColorStop(0, "#10b981");
        grad.addColorStop(1, "#059669");
      } else {
        grad.addColorStop(0, "#38bdf8");
        grad.addColorStop(1, "#4f46e5");
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(tx, ty, tw, tw, 12);
      ctx.fill();

      ctx.fillStyle = "#fff";
      ctx.font = "800 " + Math.round(tw * 0.42) + "px system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(val), tx + tw * 0.5, ty + tw * 0.52);
    }
  }

  canvas.addEventListener("pointerdown", (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left - bx;
    const y = e.clientY - rect.top - by;
    if (x < 0 || y < 0 || x >= bSize || y >= bSize) return;
    const c = Math.floor(x / cell);
    const r = Math.floor(y / cell);
    tryMove(r * N + c);
  });

  window.addEventListener("keydown", (e) => {
    const empty = board.indexOf(0);
    const r = Math.floor(empty / N), c = empty % N;
    if (e.code === "ArrowUp" || e.code === "KeyW") { if (r < N - 1) tryMove(empty + N); }
    if (e.code === "ArrowDown" || e.code === "KeyS") { if (r > 0) tryMove(empty - N); }
    if (e.code === "ArrowLeft" || e.code === "KeyA") { if (c < N - 1) tryMove(empty + 1); }
    if (e.code === "ArrowRight" || e.code === "KeyD") { if (c > 0) tryMove(empty - 1); }
  });

  sz3Btn.addEventListener("click", () => setSize(3));
  sz4Btn.addEventListener("click", () => setSize(4));
  sz5Btn.addEventListener("click", () => setSize(5));
  resetBtn.addEventListener("click", initBoard);
  playBtn.addEventListener("click", initBoard);
  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });
  hintBtn.addEventListener("click", () => {
    const doHint = () => {
      const empty = board.indexOf(0);
      const r = Math.floor(empty / N), c = empty % N;
      const nbs = [];
      if (r > 0) nbs.push(empty - N);
      if (r < N - 1) nbs.push(empty + N);
      if (c > 0) nbs.push(empty - 1);
      if (c < N - 1) nbs.push(empty + 1);
      let bestNb = nbs[0], bestScore = 1e9;
      for (const nb of nbs) {
        const v = board[nb] - 1;
        const tr = Math.floor(v / N), tc = v % N;
        const dist = Math.abs(r - tr) + Math.abs(c - tc);
        if (dist < bestScore) { bestScore = dist; bestNb = nb; }
      }
      highlightIdx = bestNb;
    };
    if (window.PlayDeskAds) window.PlayDeskAds.requestRewarded(doHint, doHint); else doHint();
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
  setSize(4);

  if (THUMB_MODE) {
    board = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 11, 13, 14, 0, 12];
    moves = 28; elapsed = 19.4; highlightIdx = 15;
    syncHud();
  }

  requestAnimationFrame(loop);
})();
