(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var lvlVal = document.getElementById("lvlVal");
  var movesVal = document.getElementById("movesVal");
  var parVal = document.getElementById("parVal");
  var prevBtn = document.getElementById("prevBtn");
  var nextBtn = document.getElementById("nextBtn");
  var hintBtn = document.getElementById("hintBtn");
  var resetBtn = document.getElementById("resetBtn");
  var muteBtn = document.getElementById("muteBtn");
  var winOverlay = document.getElementById("winOverlay");
  var winTitle = document.getElementById("winTitle");
  var winSub = document.getElementById("winSub");
  var continueBtn = document.getElementById("continueBtn");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  /* 15 guaranteed-solvable levels (generated from exact solution click lists) */
  var LEVELS = [
    { n: 4, sol: [[1,1],[2,2]] },
    { n: 4, sol: [[0,0],[3,3],[1,2]] },
    { n: 4, sol: [[0,1],[2,0],[2,3],[3,2]] },
    { n: 4, sol: [[1,0],[1,3],[0,2],[3,1]] },
    { n: 5, sol: [[2,2],[0,0],[4,4]] },
    { n: 5, sol: [[1,1],[3,1],[2,3],[4,2]] },
    { n: 5, sol: [[0,2],[2,0],[2,4],[4,2],[2,2]] },
    { n: 5, sol: [[1,0],[3,0],[1,4],[3,4],[2,2]] },
    { n: 5, sol: [[0,0],[0,4],[4,0],[4,4],[1,2],[3,2]] },
    { n: 5, sol: [[0,1],[1,3],[2,1],[3,4],[4,0],[2,3]] },
    { n: 6, sol: [[1,1],[4,1],[1,4],[4,4],[2,3]] },
    { n: 6, sol: [[0,2],[2,0],[3,5],[5,3],[2,2],[3,3]] },
    { n: 6, sol: [[0,0],[1,2],[2,4],[3,1],[4,3],[5,5]] },
    { n: 6, sol: [[0,3],[1,1],[2,5],[3,0],[4,4],[5,2],[2,2]] },
    { n: 6, sol: [[0,1],[1,4],[2,0],[3,3],[4,5],[5,1],[2,3],[4,2]] }
  ];

  var audioCtx = null;
  var muted = false;
  function tone(freq, dur, type, vol, slide) {
    if (muted) return;
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (!audioCtx) return;
    if (audioCtx.state === "suspended") audioCtx.resume().catch(function () {});
    var t = audioCtx.currentTime;
    var o = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    o.type = type || "triangle";
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(vol || 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  muteBtn.addEventListener("click", function () {
    muted = !muted;
    muteBtn.textContent = muted ? "SFX OFF" : "SFX ON";
  });

  var lvlIdx = 0;
  var n = 4;
  var grid = [];
  var solParity = [];
  var moves = 0;
  var won = false;
  var hintCell = null;
  var hintTimer = 0;
  var geom = { bx: 0, by: 0, cell: 64 };

  function toggleRaw(x, y) {
    var pts = [[x,y],[x-1,y],[x+1,y],[x,y-1],[x,y+1]];
    for (var i = 0; i < pts.length; i++) {
      var px = pts[i][0], py = pts[i][1];
      if (px >= 0 && py >= 0 && px < n && py < n) grid[py][px] = 1 - grid[py][px];
    }
  }

  function loadLevel(idx) {
    lvlIdx = (idx + LEVELS.length) % LEVELS.length;
    var lv = LEVELS[lvlIdx];
    n = lv.n;
    grid = [];
    solParity = [];
    for (var y = 0; y < n; y++) {
      var r = [], s = [];
      for (var x = 0; x < n; x++) { r.push(0); s.push(0); }
      grid.push(r);
      solParity.push(s);
    }
    for (var i = 0; i < lv.sol.length; i++) {
      var cx = lv.sol[i][0], cy = lv.sol[i][1];
      toggleRaw(cx, cy);
      solParity[cy][cx] = 1 - solParity[cy][cx];
    }
    moves = 0;
    won = false;
    hintCell = null;
    hintTimer = 0;
    winOverlay.classList.add("hidden");
    updateHud();
  }

  function updateHud() {
    lvlVal.textContent = (lvlIdx + 1) + " / " + LEVELS.length;
    movesVal.textContent = String(moves);
    parVal.textContent = String(LEVELS[lvlIdx].sol.length);
  }

  function isCleared() {
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (grid[y][x] === 1) return false;
    return true;
  }

  function clickCell(x, y) {
    if (won) return;
    toggleRaw(x, y);
    solParity[y][x] = 1 - solParity[y][x];
    moves += 1;
    hintCell = null;
    tone(420 + (x + y) * 35, 0.08, "triangle", 0.08, 560);
    updateHud();

    if (isCleared()) {
      won = true;
      winTitle.textContent = lvlIdx === LEVELS.length - 1 ? "ALL 15 BOARDS CLEARED!" : "BOARD " + (lvlIdx + 1) + " CLEARED";
      winSub.textContent = "Solved in " + moves + " moves (Par " + LEVELS[lvlIdx].sol.length + ")";
      tone(523, 0.14, "sine", 0.11, 784);
      setTimeout(function () { tone(784, 0.22, "sine", 0.12, 1046); }, 100);
      setTimeout(function () { winOverlay.classList.remove("hidden"); }, 220);
    }
  }

  prevBtn.addEventListener("click", function () { loadLevel(lvlIdx - 1); });
  nextBtn.addEventListener("click", function () { loadLevel(lvlIdx + 1); });
  resetBtn.addEventListener("click", function () { loadLevel(lvlIdx); });
  continueBtn.addEventListener("click", function () {
    if ((lvlIdx + 1) % 4 === 0 && window.PlayDeskAds) {
      window.PlayDeskAds.request("interstitial", "next_board", function () { loadLevel(lvlIdx + 1); });
    } else {
      loadLevel(lvlIdx + 1);
    }
  });
  hintBtn.addEventListener("click", function () {
    if (won) return;
    var show = function () {
      for (var y = 0; y < n; y++) {
        for (var x = 0; x < n; x++) {
          if (solParity[y][x] === 1) {
            hintCell = { x: x, y: y };
            hintTimer = 2.4;
            tone(740, 0.12, "sine", 0.1, 980);
            return;
          }
        }
      }
    };
    if (window.PlayDeskAds && moves > 0) window.PlayDeskAds.request("rewarded", "hint", show);
    else show();
  });

  var viewW = 1280;
  var viewH = 600;
  function resize() {
    var rect = canvas.parentElement.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = Math.max(200, rect.width);
    viewH = Math.max(200, rect.height);
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  canvas.addEventListener("pointerdown", function (e) {
    var r = canvas.getBoundingClientRect();
    var gx = Math.floor((e.clientX - r.left - geom.bx) / geom.cell);
    var gy = Math.floor((e.clientY - r.top - geom.by) / geom.cell);
    if (gx >= 0 && gy >= 0 && gx < n && gy < n) clickCell(gx, gy);
  });

  function render(now) {
    ctx.clearRect(0, 0, viewW, viewH);
    var cell = Math.floor(Math.min(viewW - 44, viewH - 36) / n);
    var bw = cell * n;
    var bx = Math.floor((viewW - bw) * 0.5);
    var by = Math.floor((viewH - bw) * 0.5);
    geom = { bx: bx, by: by, cell: cell };

    ctx.fillStyle = "#0b1428";
    ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(bx - 10, by - 10, bw + 20, bw + 20, 16);
    ctx.fill();
    ctx.stroke();

    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        var cx = bx + x * cell;
        var cy = by + y * cell;
        var lit = grid[y][x] === 1;

        ctx.fillStyle = lit ? "#22d3ee" : "#15213c";
        ctx.strokeStyle = lit ? "#a5f3fc" : "#283a61";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(cx + 6, cy + 6, cell - 12, cell - 12, 12);
        ctx.fill();
        ctx.stroke();

        if (lit) {
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(cx + cell * 0.5, cy + cell * 0.5, cell * 0.14, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    if (hintCell && hintTimer > 0) {
      var hx = bx + (hintCell.x + 0.5) * cell;
      var hy = by + (hintCell.y + 0.5) * cell;
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(hx, hy, cell * (0.36 + Math.sin(now * 0.012) * 0.04), 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  var last = performance.now();
  function loop(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (hintTimer > 0) hintTimer = Math.max(0, hintTimer - dt);
    render(now);
    requestAnimationFrame(loop);
  }

  if (THUMB_MODE) {
    resize();
    loadLevel(7);
    hintCell = { x: 2, y: 2 };
    hintTimer = 2;
    requestAnimationFrame(loop);
  } else {
    loadLevel(0);
    requestAnimationFrame(loop);
  }
})();
