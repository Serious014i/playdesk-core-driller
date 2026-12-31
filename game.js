(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const lvlEl = document.getElementById("lvlVal");
  const rotEl = document.getElementById("rotVal");
  const hintBtn = document.getElementById("hintBtn");
  const resetBtn = document.getElementById("resetBtn");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const nextBtn = document.getElementById("nextBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  const N = 6;
  // dir: 0=R, 1=D, 2=L, 3=U. Mirror type: 1 = '/', 2 = '\'
  const DR = [0, 1, 0, -1], DC = [1, 0, -1, 0];

  const PUZZLES = [
    { src: [0,0,0], tgt: [5,5], walls: [[2,2],[3,3]], mirrors: [{r:0,c:4,sol:2},{r:3,c:4,sol:1},{r:3,c:1,sol:2},{r:5,c:1,sol:2}] },
    { src: [5,0,3], tgt: [0,5], walls: [[2,1],[3,4]], mirrors: [{r:1,c:0,sol:1},{r:1,c:3,sol:2},{r:4,c:3,sol:2},{r:4,c:5,sol:1}] },
    { src: [0,2,1], tgt: [4,5], walls: [[2,2],[2,4]], mirrors: [{r:4,c:2,sol:2},{r:4,c:0,sol:1},{r:1,c:0,sol:1},{r:1,c:5,sol:2}] },
    { src: [2,0,0], tgt: [2,5], walls: [[2,2],[2,3]], mirrors: [{r:2,c:1,sol:1},{r:0,c:1,sol:1},{r:0,c:4,sol:2},{r:2,c:4,sol:2}] },
    { src: [0,5,2], tgt: [5,0], walls: [[1,3],[4,2]], mirrors: [{r:0,c:1,sol:1},{r:3,c:1,sol:2},{r:3,c:4,sol:1},{r:5,c:4,sol:1}] }
  ];

  let W = 1280, H = 720, dpr = 1, bx = 0, by = 0, bSize = 480, cell = 80;
  let lvl = 0, rotations = 0, solved = false, muted = false, audioCtx = null;
  let cur = null, mirrors = [], beam = [];

  try { lvl = parseInt(localStorage.getItem("mirror_maze_lvl") || "0", 10) || 0; } catch (_) {}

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
    osc.frequency.setValueAtTime(type === "win" ? 660 : 480, now);
    osc.frequency.exponentialRampToValueAtTime(type === "win" ? 990 : 620, now + 0.08);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.start(now); osc.stop(now + 0.12);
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
    by = (H - bSize) * 0.5 + 18;
  }

  function traceBeam() {
    beam = [];
    let [r, c, d] = cur.src;
    beam.push([r, c]);
    let hitTarget = false;
    for (let step = 0; step < 50; step++) {
      r += DR[d]; c += DC[d];
      if (r < 0 || r >= N || c < 0 || c >= N) break;
      beam.push([r, c]);
      if (r === cur.tgt[0] && c === cur.tgt[1]) { hitTarget = true; break; }
      if (cur.walls.some((w) => w[0] === r && w[1] === c)) break;
      const m = mirrors.find((x) => x.r === r && x.c === c);
      if (m) {
        // '/' (1): R(0)->U(3), U(3)->R(0), D(1)->L(2), L(2)->D(1)
        // '\' (2): R(0)->D(1), D(1)->R(0), U(3)->L(2), L(2)->U(3)
        if (m.type === 1) d = [3, 2, 1, 0][d];
        else d = [1, 0, 3, 2][d];
      }
    }
    if (hitTarget && !solved && !THUMB_MODE) {
      solved = true;
      sfx("win");
      ovTitle.textContent = "LEVEL " + (lvl + 1) + " ENERGIZED!";
      overlay.classList.remove("hidden");
      if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
    }
  }

  function loadLevel(idx) {
    lvl = idx;
    cur = PUZZLES[idx % PUZZLES.length];
    mirrors = cur.mirrors.map((m) => ({ r: m.r, c: m.c, sol: m.sol, type: m.sol === 1 ? 2 : 1 }));
    rotations = 0; solved = false;
    overlay.classList.add("hidden");
    lvlEl.textContent = String(lvl + 1);
    rotEl.textContent = "0";
    traceBeam();
  }

  function render() {
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.5, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    bg.addColorStop(0, "#102240");
    bg.addColorStop(1, "#060c18");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "rgba(10, 18, 36, 0.92)";
    ctx.beginPath(); ctx.roundRect(bx - 10, by - 10, bSize + 20, bSize + 20, 16); ctx.fill();

    ctx.strokeStyle = "rgba(56, 189, 248, 0.16)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= N; i++) {
      ctx.beginPath(); ctx.moveTo(bx + i * cell, by); ctx.lineTo(bx + i * cell, by + bSize); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx, by + i * cell); ctx.lineTo(bx + bSize, by + i * cell); ctx.stroke();
    }

    for (const [wr, wc] of cur.walls) {
      ctx.fillStyle = "#334155";
      ctx.beginPath(); ctx.roundRect(bx + wc * cell + 6, by + wr * cell + 6, cell - 12, cell - 12, 8); ctx.fill();
    }

    if (beam.length > 1) {
      ctx.strokeStyle = "rgba(34, 211, 238, 0.35)";
      ctx.lineWidth = 14;
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.beginPath();
      beam.forEach(([r, c], i) => {
        const px = bx + (c + 0.5) * cell, py = by + (r + 0.5) * cell;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();

      ctx.strokeStyle = "#22d3ee";
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    const [sr, sc] = cur.src;
    ctx.fillStyle = "#f97316";
    ctx.beginPath(); ctx.arc(bx + (sc + 0.5) * cell, by + (sr + 0.5) * cell, cell * 0.28, 0, Math.PI * 2); ctx.fill();

    const [tr, tc] = cur.tgt;
    ctx.fillStyle = solved ? "#4ade80" : "#f43f5e";
    ctx.beginPath(); ctx.arc(bx + (tc + 0.5) * cell, by + (tr + 0.5) * cell, cell * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.stroke();

    for (const m of mirrors) {
      const cx = bx + (m.c + 0.5) * cell;
      const cy = by + (m.r + 0.5) * cell;
      const d = cell * 0.32;
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      if (m.type === 1) { ctx.moveTo(cx - d, cy + d); ctx.lineTo(cx + d, cy - d); }
      else { ctx.moveTo(cx - d, cy - d); ctx.lineTo(cx + d, cy + d); }
      ctx.stroke();
    }
  }

  canvas.addEventListener("pointerdown", (e) => {
    initAudio();
    if (solved) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left - bx, y = e.clientY - rect.top - by;
    if (x < 0 || y < 0 || x >= bSize || y >= bSize) return;
    const c = Math.floor(x / cell), r = Math.floor(y / cell);
    const m = mirrors.find((item) => item.r === r && item.c === c);
    if (m) {
      m.type = m.type === 1 ? 2 : 1;
      rotations++;
      rotEl.textContent = String(rotations);
      sfx("rot");
      traceBeam();
    }
  });

  hintBtn.addEventListener("click", () => {
    const go = () => {
      const wrong = mirrors.find((m) => m.type !== m.sol);
      if (wrong) { wrong.type = wrong.sol; sfx("rot"); traceBeam(); }
    };
    if (window.PlayDeskAds) window.PlayDeskAds.requestRewarded(go, go); else go();
  });
  resetBtn.addEventListener("click", () => loadLevel(lvl));
  nextBtn.addEventListener("click", () => {
    lvl++;
    try { localStorage.setItem("mirror_maze_lvl", String(lvl)); } catch (_) {}
    loadLevel(lvl);
  });
  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });

  function loop() { render(); requestAnimationFrame(loop); }

  window.addEventListener("resize", resize);
  loadLevel(lvl);
  resize();

  if (THUMB_MODE) {
    loadLevel(0);
    mirrors.forEach((m) => { m.type = m.sol; });
    traceBeam();
    solved = true;
  }

  requestAnimationFrame(loop);
})();
