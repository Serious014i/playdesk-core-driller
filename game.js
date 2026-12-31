(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const turnEl = document.getElementById("turnVal");
  const pEl = document.getElementById("pVal");
  const aiEl = document.getElementById("aiVal");
  const hintBtn = document.getElementById("hintBtn");
  const newBtn = document.getElementById("newBtn");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  const GEM_COLORS = ["#38bdf8", "#f472b6", "#34d399", "#facc15", "#a855f7", "#fb923c"];
  let W = 1280, H = 720, dpr = 1;
  // pits 0..5 = player bottom (L->R), 6 = player store (right), 7..12 = AI top (R->L), 13 = AI store (left)
  let pits = [4,4,4,4,4,4,0, 4,4,4,4,4,4,0];
  let turn = "player", state = "menu", aiTimer = 0, hintPit = -1, wins = 0, muted = false, audioCtx = null;
  let pitGeom = [];

  try { wins = parseInt(localStorage.getItem("mancala_glow_wins") || "0", 10) || 0; } catch (_) {}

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
    osc.type = "triangle";
    osc.frequency.setValueAtTime(type === "bonus" ? 660 : 440, now);
    osc.frequency.exponentialRampToValueAtTime(type === "bonus" ? 990 : 580, now + 0.1);
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.start(now); osc.stop(now + 0.13);
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth || 1280;
    H = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function newGame() {
    pits = [4,4,4,4,4,4,0, 4,4,4,4,4,4,0];
    turn = "player"; state = "playing"; aiTimer = 0; hintPit = -1;
    overlay.classList.add("hidden");
    syncHud();
  }

  function syncHud() {
    turnEl.textContent = turn === "player" ? "YOUR MOVE" : "BOT THINKING";
    pEl.textContent = String(pits[6]);
    aiEl.textContent = String(pits[13]);
  }

  function sow(pitIdx, isPlayer) {
    let stones = pits[pitIdx];
    if (stones <= 0) return false;
    pits[pitIdx] = 0;
    let idx = pitIdx;
    while (stones > 0) {
      idx = (idx + 1) % 14;
      if (isPlayer && idx === 13) continue;
      if (!isPlayer && idx === 6) continue;
      pits[idx]++;
      stones--;
    }
    let extra = false;
    if (isPlayer && idx === 6) extra = true;
    if (!isPlayer && idx === 13) extra = true;

    if (isPlayer && idx >= 0 && idx <= 5 && pits[idx] === 1 && pits[12 - idx] > 0) {
      pits[6] += pits[idx] + pits[12 - idx];
      pits[idx] = 0; pits[12 - idx] = 0;
      sfx("bonus");
    } else if (!isPlayer && idx >= 7 && idx <= 12 && pits[idx] === 1 && pits[12 - idx] > 0) {
      pits[13] += pits[idx] + pits[12 - idx];
      pits[idx] = 0; pits[12 - idx] = 0;
      sfx("bonus");
    } else {
      sfx(extra ? "bonus" : "sow");
    }

    const pSum = pits.slice(0, 6).reduce((a, b) => a + b, 0);
    const aSum = pits.slice(7, 13).reduce((a, b) => a + b, 0);
    if (pSum === 0 || aSum === 0) {
      pits[6] += pSum; pits[13] += aSum;
      for (let i = 0; i < 6; i++) pits[i] = 0;
      for (let i = 7; i < 13; i++) pits[i] = 0;
      state = "gameover";
      const won = pits[6] > pits[13];
      if (won) { wins++; try { localStorage.setItem("mancala_glow_wins", String(wins)); } catch (_) {} }
      ovTitle.textContent = won ? "VICTORY!" : pits[6] === pits[13] ? "DRAW MATCH" : "BOT WINS";
      ovSub.textContent = "Score: You " + pits[6] + " - " + pits[13] + " Bot  |  Wins: " + wins;
      playBtn.textContent = "PLAY AGAIN";
      overlay.classList.remove("hidden");
      if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
      syncHud();
      return true;
    }

    if (!extra) turn = isPlayer ? "ai" : "player";
    if (turn === "ai") aiTimer = 0.7;
    hintPit = -1;
    syncHud();
    return true;
  }

  function bestMoveFor(isPlayer) {
    const start = isPlayer ? 0 : 7, end = isPlayer ? 6 : 13, store = isPlayer ? 6 : 13;
    let best = -1, bestScore = -1e9;
    for (let i = start; i < end; i++) {
      if (pits[i] === 0) continue;
      let sc = pits[i];
      const landing = (i + pits[i]) % 14;
      if (landing === store) sc += 12;
      if (landing >= start && landing < end && pits[landing] === 0 && pits[12 - landing] > 0) sc += pits[12 - landing] * 2;
      if (sc > bestScore) { bestScore = sc; best = i; }
    }
    return best;
  }

  function update(dt) {
    if (state === "playing" && turn === "ai") {
      aiTimer -= dt;
      if (aiTimer <= 0) {
        const mv = bestMoveFor(false);
        if (mv >= 0) sow(mv, false);
      }
    }
  }

  function drawGems(cx, cy, count, rad) {
    const show = Math.min(count, 12);
    for (let i = 0; i < show; i++) {
      const a = (i / Math.max(1, show)) * Math.PI * 2 + i * 0.4;
      const dist = show === 1 ? 0 : (i % 2 === 0 ? rad * 0.34 : rad * 0.56);
      ctx.fillStyle = GEM_COLORS[i % GEM_COLORS.length];
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, Math.max(5, rad * 0.16), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function render() {
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.5, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    bg.addColorStop(0, "#261838");
    bg.addColorStop(1, "#100a18");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const bw = Math.min(W - 32, 860);
    const bh = Math.min(H - 140, 320);
    const bx = (W - bw) * 0.5;
    const by = (H - bh) * 0.5 + 16;

    ctx.fillStyle = "#2b1b3d";
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 32); ctx.fill();
    ctx.strokeStyle = "rgba(251, 191, 36, 0.55)"; ctx.lineWidth = 3; ctx.stroke();

    const colW = bw / 8;
    const pitR = Math.min(colW * 0.38, bh * 0.21);
    pitGeom = [];

    // AI store (13) left, Player store (6) right
    for (const [idx, sx] of [[13, bx + colW * 0.5], [6, bx + bw - colW * 0.5]]) {
      ctx.fillStyle = "#190f26";
      ctx.beginPath(); ctx.roundRect(sx - pitR * 0.85, by + 26, pitR * 1.7, bh - 52, 24); ctx.fill();
      ctx.strokeStyle = idx === 6 ? "#38bdf8" : "#f43f5e"; ctx.lineWidth = 2; ctx.stroke();
      drawGems(sx, by + bh * 0.5, pits[idx], pitR);
      ctx.fillStyle = "#fff";
      ctx.font = "800 18px system-ui"; ctx.textAlign = "center";
      ctx.fillText(String(pits[idx]), sx, by + bh - 34);
    }

    // Top row: AI pits 12..7 (L->R)
    for (let i = 0; i < 6; i++) {
      const idx = 12 - i;
      const cx = bx + colW * (1.5 + i);
      const cy = by + bh * 0.28;
      ctx.fillStyle = "#190f26";
      ctx.beginPath(); ctx.arc(cx, cy, pitR, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(244, 63, 94, 0.45)"; ctx.lineWidth = 2; ctx.stroke();
      drawGems(cx, cy, pits[idx], pitR);
      ctx.fillStyle = "#fda4af";
      ctx.font = "800 14px system-ui"; ctx.textAlign = "center";
      ctx.fillText(String(pits[idx]), cx, cy - pitR - 8);
    }

    // Bottom row: Player pits 0..5 (L->R)
    for (let i = 0; i < 6; i++) {
      const cx = bx + colW * (1.5 + i);
      const cy = by + bh * 0.72;
      ctx.fillStyle = "#190f26";
      ctx.beginPath(); ctx.arc(cx, cy, pitR, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = i === hintPit ? "#facc15" : "rgba(56, 189, 248, 0.6)";
      ctx.lineWidth = i === hintPit ? 4 : 2; ctx.stroke();
      drawGems(cx, cy, pits[i], pitR);
      ctx.fillStyle = "#bae6fd";
      ctx.font = "800 14px system-ui"; ctx.textAlign = "center";
      ctx.fillText(String(pits[i]), cx, cy + pitR + 18);
      pitGeom.push({ idx: i, cx, cy, r: pitR });
    }
  }

  canvas.addEventListener("pointerdown", (e) => {
    initAudio();
    if (state !== "playing" || turn !== "player") return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    for (const p of pitGeom) {
      if (Math.hypot(x - p.cx, y - p.cy) <= p.r + 8 && pits[p.idx] > 0) {
        sow(p.idx, true);
        return;
      }
    }
  });

  hintBtn.addEventListener("click", () => {
    if (state !== "playing" || turn !== "player") return;
    const go = () => { hintPit = bestMoveFor(true); };
    if (window.PlayDeskAds) window.PlayDeskAds.requestRewarded(go, go); else go();
  });
  newBtn.addEventListener("click", () => { initAudio(); newGame(); });
  playBtn.addEventListener("click", () => { initAudio(); newGame(); });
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
    overlay.classList.add("hidden");
    pits = [2, 6, 1, 5, 3, 4, 14, 3, 5, 2, 4, 1, 2, 10];
    hintPit = 3;
    syncHud();
  }

  requestAnimationFrame(loop);
})();
