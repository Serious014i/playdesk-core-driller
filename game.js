(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const turnEl = document.getElementById("turnVal");
  const streakEl = document.getElementById("streakVal");
  const bestEl = document.getElementById("bestVal");
  const hintBtn = document.getElementById("hintBtn");
  const newBtn = document.getElementById("newBtn");
  const muteBtn = document.getElementById("muteBtn");
  const takeBtn = document.getElementById("takeBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  const ROW_COLORS = ["#38bdf8", "#a855f7", "#f472b6", "#34d399"];

  let W = 1280, H = 720, dpr = 1;
  let rows = [1, 3, 5, 7], selRow = -1, selCount = 0, hintRow = -1, hintCount = 0;
  let turn = "player", state = "menu", streak = 0, best = 0, muted = false, audioCtx = null, aiTimer = 0;
  let stoneRects = [];

  try { best = parseInt(localStorage.getItem("nim_stones_best") || "0", 10) || 0; } catch (_) {}
  bestEl.textContent = String(best);

  function saveBest() {
    if (streak > best) {
      best = streak;
      bestEl.textContent = String(best);
      try { localStorage.setItem("nim_stones_best", String(best)); } catch (_) {}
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
    if (type === "sel") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, now);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.start(now); osc.stop(now + 0.07);
    } else if (type === "take") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.12);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.start(now); osc.stop(now + 0.14);
    } else if (type === "win") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(523, now);
      osc.frequency.setValueAtTime(784, now + 0.09);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now); osc.stop(now + 0.26);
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

  function newBoard() {
    rows = [1 + Math.floor(Math.random() * 2), 3 + Math.floor(Math.random() * 2), 4 + Math.floor(Math.random() * 3), 5 + Math.floor(Math.random() * 3)];
    selRow = -1; selCount = 0; hintRow = -1; hintCount = 0;
    turn = "player"; state = "playing"; aiTimer = 0;
    overlay.classList.add("hidden");
    syncHud();
  }

  function syncHud() {
    turnEl.textContent = turn === "player" ? "YOUR MOVE" : "ORACLE THINKING";
    streakEl.textContent = String(streak);
    takeBtn.disabled = !(state === "playing" && turn === "player" && selRow >= 0 && selCount > 0);
  }

  function computeOptimalMove() {
    let xor = 0;
    for (const r of rows) xor ^= r;
    if (xor !== 0) {
      for (let i = 0; i < rows.length; i++) {
        const target = rows[i] ^ xor;
        if (target < rows[i]) return { row: i, take: rows[i] - target };
      }
    }
    const nonEmpty = rows.map((n, i) => ({ n, i })).filter((x) => x.n > 0);
    const pick = nonEmpty[Math.floor(Math.random() * nonEmpty.length)];
    return { row: pick.i, take: 1 };
  }

  function totalStones() { return rows.reduce((a, b) => a + b, 0); }

  function endMatch(playerWon) {
    state = "gameover";
    if (playerWon) { streak++; saveBest(); sfx("win"); }
    else { streak = 0; }
    ovTitle.textContent = playerWon ? "YOU OUTSMARTED THE ORACLE!" : "ORACLE CLAIMS VICTORY";
    ovSub.textContent = playerWon ? "Win Streak: " + streak + "  |  Best: " + best : "Study the XOR parity and try again!";
    playBtn.textContent = "NEXT DUEL";
    overlay.classList.remove("hidden");
    if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
    syncHud();
  }

  function update(dt) {
    if (state === "playing" && turn === "ai") {
      aiTimer -= dt;
      if (aiTimer <= 0) {
        let mv;
        if (Math.random() < 0.78) mv = computeOptimalMove();
        else {
          const nonEmpty = rows.map((n, i) => ({ n, i })).filter((x) => x.n > 0);
          const pick = nonEmpty[Math.floor(Math.random() * nonEmpty.length)];
          mv = { row: pick.i, take: 1 + Math.floor(Math.random() * pick.n) };
        }
        rows[mv.row] -= mv.take;
        sfx("take");
        if (totalStones() === 0) {
          endMatch(false);
        } else {
          turn = "player";
          syncHud();
        }
      }
    }
  }

  function drawCrystal(x, y, rad, color, selected, hinted) {
    ctx.save();
    ctx.translate(x, y);
    if (selected) {
      ctx.fillStyle = "rgba(250, 204, 21, 0.25)";
      ctx.beginPath(); ctx.arc(0, 0, rad * 1.38, 0, Math.PI * 2); ctx.fill();
    } else if (hinted) {
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, rad * 1.25, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = selected ? "#facc15" : color;
    ctx.beginPath();
    ctx.moveTo(0, -rad * 1.25);
    ctx.lineTo(rad * 0.88, 0);
    ctx.lineTo(0, rad * 1.25);
    ctx.lineTo(-rad * 0.88, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.3)";
    ctx.beginPath();
    ctx.moveTo(0, -rad * 1.25);
    ctx.lineTo(rad * 0.4, -rad * 0.1);
    ctx.lineTo(0, rad * 0.2);
    ctx.lineTo(-rad * 0.4, -rad * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function render() {
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.5, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    bg.addColorStop(0, "#1f143b");
    bg.addColorStop(1, "#0c0818");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    stoneRects = [];
    const usableH = H - 180;
    const rowStep = usableH / rows.length;
    const rad = Math.min(28, Math.max(16, Math.min(W / 24, rowStep * 0.34)));
    const gap = rad * 2.5;

    for (let r = 0; r < rows.length; r++) {
      const count = rows[r];
      const cy = 96 + rowStep * (r + 0.5);
      const totalW = (count - 1) * gap;
      const startX = W * 0.5 - totalW * 0.5;
      for (let i = 0; i < count; i++) {
        const cx = startX + i * gap;
        const selected = selRow === r && i >= count - selCount;
        const hinted = hintRow === r && i >= count - hintCount;
        drawCrystal(cx, cy, rad, ROW_COLORS[r % ROW_COLORS.length], selected, hinted);
        stoneRects.push({ r, i, cx, cy, rad: rad * 1.35 });
      }
    }
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (state !== "playing" || turn !== "player") return;
    initAudio();
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    for (const s of stoneRects) {
      if (Math.hypot(x - s.cx, y - s.cy) <= s.rad) {
        const takeFromHere = rows[s.r] - s.i;
        if (selRow === s.r && selCount === takeFromHere) {
          selRow = -1; selCount = 0;
        } else {
          selRow = s.r; selCount = takeFromHere;
        }
        sfx("sel");
        syncHud();
        return;
      }
    }
  });

  takeBtn.addEventListener("click", () => {
    if (state !== "playing" || turn !== "player" || selRow < 0 || selCount <= 0) return;
    initAudio();
    rows[selRow] -= selCount;
    selRow = -1; selCount = 0; hintRow = -1; hintCount = 0;
    sfx("take");
    if (totalStones() === 0) {
      endMatch(true);
    } else {
      turn = "ai";
      aiTimer = 0.65;
      syncHud();
    }
  });

  hintBtn.addEventListener("click", () => {
    if (state !== "playing" || turn !== "player") return;
    const show = () => {
      const mv = computeOptimalMove();
      hintRow = mv.row; hintCount = mv.take;
      selRow = mv.row; selCount = mv.take;
      syncHud();
    };
    if (window.PlayDeskAds) window.PlayDeskAds.requestRewarded(show, show); else show();
  });

  newBtn.addEventListener("click", () => { initAudio(); newBoard(); });
  playBtn.addEventListener("click", () => { initAudio(); newBoard(); });
  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });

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
    turn = "player";
    overlay.classList.add("hidden");
    rows = [2, 3, 5, 6];
    selRow = 2; selCount = 3; streak = 4; best = 7;
    bestEl.textContent = "7";
    syncHud();
  }

  requestAnimationFrame(loop);
})();
