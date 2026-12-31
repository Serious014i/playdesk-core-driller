(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const lvlEl = document.getElementById("lvlVal");
  const flowEl = document.getElementById("flowVal");
  const hintBtn = document.getElementById("hintBtn");
  const clearBtn = document.getElementById("clearBtn");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const nextBtn = document.getElementById("nextBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  const PALETTE = ["#f43f5e", "#38bdf8", "#34d399", "#facc15", "#a855f7", "#fb923c"];

  const LEVELS = [
    { size: 5, pairs: [
      [[0,0],[4,1]], [[0,2],[3,2]], [[0,4],[4,3]], [[1,3],[3,4]], [[2,0],[4,4]]
    ], sol: [
      [[0,0],[1,0],[1,1],[2,1],[3,1],[4,1]],
      [[0,2],[1,2],[2,2],[3,2]],
      [[0,4],[0,3],[1,4],[2,4],[2,3],[3,3],[4,3]],
      [[1,3],[2,3]]
    ]},
    { size: 5, pairs: [
      [[0,0],[3,0]], [[0,1],[4,0]], [[0,4],[3,4]], [[1,2],[4,2]], [[2,3],[4,4]]
    ]},
    { size: 6, pairs: [
      [[0,0],[5,0]], [[0,2],[3,1]], [[0,5],[4,4]], [[1,3],[5,3]], [[2,2],[5,5]], [[1,1],[4,2]]
    ]},
    { size: 6, pairs: [
      [[0,0],[4,1]], [[0,3],[5,2]], [[0,5],[5,5]], [[1,1],[3,3]], [[2,4],[4,3]], [[3,0],[5,0]]
    ]},
    { size: 6, pairs: [
      [[0,1],[5,1]], [[0,4],[3,5]], [[1,0],[4,0]], [[1,2],[4,3]], [[2,2],[5,4]], [[0,5],[2,5]]
    ]}
  ];

  function genLevel(idx) {
    if (idx < LEVELS.length) {
      const base = LEVELS[idx];
      return { size: base.size, pairs: base.pairs.map((p, ci) => ({ color: ci, a: p[0], b: p[1] })) };
    }
    const size = 6;
    const grid = Array.from({ length: size }, () => Array(size).fill(-1));
    const pairs = [];
    for (let c = 0; c < 6; c++) {
      let r = -1, col = -1;
      for (let t = 0; t < 40; t++) {
        const rr = Math.floor(Math.random() * size), cc = Math.floor(Math.random() * size);
        if (grid[rr][cc] === -1) { r = rr; col = cc; break; }
      }
      if (r < 0) break;
      const path = [[r, col]];
      grid[r][col] = c;
      const len = 3 + Math.floor(Math.random() * 5);
      for (let s = 0; s < len; s++) {
        const dirs = [[1,0],[-1,0],[0,1],[0,-1]].sort(() => Math.random() - 0.5);
        let moved = false;
        for (const [dr, dc] of dirs) {
          const nr = r + dr, nc = col + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size && grid[nr][nc] === -1) {
            r = nr; col = nc; grid[r][col] = c; path.push([r, col]); moved = true; break;
          }
        }
        if (!moved) break;
      }
      if (path.length >= 3) pairs.push({ color: c, a: path[0], b: path[path.length - 1], hintPath: path });
      else for (const [pr, pc] of path) grid[pr][pc] = -1;
    }
    return { size, pairs };
  }

  let W = 1280, H = 720, dpr = 1;
  let bx = 0, by = 0, bSize = 440, cell = 88;
  let levelIdx = 0, level = null, paths = {}, activeColor = -1, dragging = false, muted = false, audioCtx = null;

  try { levelIdx = parseInt(localStorage.getItem("color_pipes_lvl") || "0", 10) || 0; } catch (_) {}

  function saveLvl() {
    try { localStorage.setItem("color_pipes_lvl", String(levelIdx)); } catch (_) {}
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
    if (type === "step") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(420, now);
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.start(now); osc.stop(now + 0.05);
    } else if (type === "link") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(560, now);
      osc.frequency.setValueAtTime(840, now + 0.06);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.start(now); osc.stop(now + 0.16);
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth || 1280;
    H = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (level) {
      bSize = Math.min(W - 40, H - 110, 520);
      cell = bSize / level.size;
      bx = (W - bSize) * 0.5;
      by = (H - bSize) * 0.5 + 18;
    }
  }

  function loadLevel(idx) {
    levelIdx = idx;
    level = genLevel(idx);
    paths = {};
    for (const p of level.pairs) paths[p.color] = [];
    activeColor = -1;
    dragging = false;
    overlay.classList.add("hidden");
    resize();
    syncHud();
  }

  function eq(a, b) { return a && b && a[0] === b[0] && a[1] === b[1]; }
  function isComplete(p) {
    const arr = paths[p.color];
    if (!arr || arr.length < 2) return false;
    const first = arr[0], last = arr[arr.length - 1];
    return (eq(first, p.a) && eq(last, p.b)) || (eq(first, p.b) && eq(last, p.a));
  }

  function syncHud() {
    lvlEl.textContent = String(levelIdx + 1);
    const done = level.pairs.filter(isComplete).length;
    flowEl.textContent = done + "/" + level.pairs.length;
    if (done === level.pairs.length && !THUMB_MODE) {
      ovTitle.textContent = "LEVEL " + (levelIdx + 1) + " LINKED!";
      overlay.classList.remove("hidden");
      if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
    }
  }

  function getCell(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left - bx;
    const y = e.clientY - rect.top - by;
    if (x < 0 || y < 0 || x >= bSize || y >= bSize) return null;
    return [Math.floor(y / cell), Math.floor(x / cell)];
  }

  function endpointColorAt(rc) {
    for (const p of level.pairs) if (eq(p.a, rc) || eq(p.b, rc)) return p.color;
    return -1;
  }

  function pathColorAt(rc) {
    for (const p of level.pairs) {
      const arr = paths[p.color];
      if (arr.some((c) => eq(c, rc))) return p.color;
    }
    return -1;
  }

  canvas.addEventListener("pointerdown", (e) => {
    initAudio();
    const rc = getCell(e);
    if (!rc) return;
    const ep = endpointColorAt(rc);
    if (ep >= 0) {
      activeColor = ep;
      paths[ep] = [rc];
      dragging = true;
      sfx("step");
      syncHud();
      return;
    }
    const pc = pathColorAt(rc);
    if (pc >= 0) {
      activeColor = pc;
      const arr = paths[pc];
      const idx = arr.findIndex((c) => eq(c, rc));
      paths[pc] = arr.slice(0, idx + 1);
      dragging = true;
      syncHud();
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!dragging || activeColor < 0) return;
    const rc = getCell(e);
    if (!rc) return;
    const arr = paths[activeColor];
    const last = arr[arr.length - 1];
    if (eq(last, rc)) return;
    if (Math.abs(last[0] - rc[0]) + Math.abs(last[1] - rc[1]) !== 1) return;

    const existingIdx = arr.findIndex((c) => eq(c, rc));
    if (existingIdx >= 0) {
      paths[activeColor] = arr.slice(0, existingIdx + 1);
      syncHud();
      return;
    }

    const ep = endpointColorAt(rc);
    if (ep >= 0 && ep !== activeColor) return;

    for (const p of level.pairs) {
      if (p.color === activeColor) continue;
      const other = paths[p.color];
      const cut = other.findIndex((c) => eq(c, rc));
      if (cut >= 0) paths[p.color] = other.slice(0, cut);
    }

    arr.push(rc);
    const pair = level.pairs.find((p) => p.color === activeColor);
    if (isComplete(pair)) {
      sfx("link");
      dragging = false;
    } else {
      sfx("step");
    }
    syncHud();
  });

  window.addEventListener("pointerup", () => { dragging = false; activeColor = -1; });

  clearBtn.addEventListener("click", () => {
    for (const p of level.pairs) paths[p.color] = [];
    syncHud();
  });
  nextBtn.addEventListener("click", () => {
    levelIdx++;
    saveLvl();
    loadLevel(levelIdx);
  });
  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });
  hintBtn.addEventListener("click", () => {
    const go = () => {
      const target = level.pairs.find((p) => !isComplete(p));
      if (!target) return;
      if (target.hintPath) { paths[target.color] = target.hintPath.slice(); syncHud(); return; }
      const q = [[target.a]];
      const vis = new Set([target.a.join(",")]);
      while (q.length) {
        const cur = q.shift();
        const [r, c] = cur[cur.length - 1];
        if (eq([r, c], target.b)) { paths[target.color] = cur; sfx("link"); syncHud(); return; }
        for (const [dr, dc] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          const nr = r + dr, nc = c + dc;
          const k = nr + "," + nc;
          if (nr < 0 || nr >= level.size || nc < 0 || nc >= level.size || vis.has(k)) continue;
          const ep = endpointColorAt([nr, nc]);
          if (ep >= 0 && ep !== target.color) continue;
          vis.add(k);
          q.push([...cur, [nr, nc]]);
        }
      }
    };
    if (window.PlayDeskAds) window.PlayDeskAds.requestRewarded(go, go); else go();
  });

  function render() {
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.5, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    bg.addColorStop(0, "#14203b");
    bg.addColorStop(1, "#090e1c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    if (!level) return;
    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.beginPath();
    ctx.roundRect(bx - 10, by - 10, bSize + 20, bSize + 20, 16);
    ctx.fill();

    ctx.strokeStyle = "rgba(148, 163, 184, 0.18)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= level.size; i++) {
      ctx.beginPath(); ctx.moveTo(bx + i * cell, by); ctx.lineTo(bx + i * cell, by + bSize); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx, by + i * cell); ctx.lineTo(bx + bSize, by + i * cell); ctx.stroke();
    }

    for (const p of level.pairs) {
      const arr = paths[p.color];
      const col = PALETTE[p.color % PALETTE.length];
      if (arr && arr.length > 1) {
        ctx.strokeStyle = col;
        ctx.lineWidth = cell * 0.34;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        arr.forEach(([r, c], i) => {
          const px = bx + (c + 0.5) * cell;
          const py = by + (r + 0.5) * cell;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        });
        ctx.stroke();
      }
    }

    for (const p of level.pairs) {
      const col = PALETTE[p.color % PALETTE.length];
      for (const [r, c] of [p.a, p.b]) {
        const px = bx + (c + 0.5) * cell;
        const py = by + (r + 0.5) * cell;
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(px, py, cell * 0.32, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.stroke();
      }
    }
  }

  function loop() {
    render();
    requestAnimationFrame(loop);
  }

  window.addEventListener("resize", resize);
  loadLevel(levelIdx);

  if (THUMB_MODE) {
    loadLevel(0);
    paths[0] = [[0,0],[1,0],[1,1],[2,1],[3,1],[4,1]];
    paths[1] = [[0,2],[1,2],[2,2],[3,2]];
    paths[2] = [[0,4],[0,3],[1,3],[1,4],[2,4],[3,4],[4,4],[4,3]];
    syncHud();
  }

  requestAnimationFrame(loop);
})();
