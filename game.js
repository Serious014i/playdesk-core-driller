(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var movesVal = document.getElementById("movesVal");
  var streakVal = document.getElementById("streakVal");
  var newBtn = document.getElementById("newBtn");
  var muteBtn = document.getElementById("muteBtn");
  var paletteEl = document.getElementById("palette");
  var resOverlay = document.getElementById("resOverlay");
  var resEye = document.getElementById("resEye");
  var resTitle = document.getElementById("resTitle");
  var resSub = document.getElementById("resSub");
  var againBtn = document.getElementById("againBtn");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var COLORS = ["#22d3ee", "#f43f5e", "#facc15", "#a855f7", "#22c55e", "#fb923c"];
  var N = 12;
  var MAX_MOVES = 22;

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
    o.type = type || "sine";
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

  var grid = [];
  var moves = 0;
  var streak = 0;
  var over = false;
  var games = 0;
  var swatches = [];
  var geom = { bx: 0, by: 0, cell: 32 };

  for (var i = 0; i < COLORS.length; i++) {
    (function (idx) {
      var btn = document.createElement("button");
      btn.className = "swatch";
      btn.type = "button";
      btn.style.background = COLORS[idx];
      btn.setAttribute("aria-label", "Color " + (idx + 1));
      btn.addEventListener("click", function () { flood(idx); });
      paletteEl.appendChild(btn);
      swatches.push(btn);
    })(i);
  }

  function newBoard() {
    grid = [];
    for (var y = 0; y < N; y++) {
      var row = [];
      for (var x = 0; x < N; x++) row.push(Math.floor(Math.random() * COLORS.length));
      grid.push(row);
    }
    moves = 0;
    over = false;
    games += 1;
    resOverlay.classList.add("hidden");
    updateHud();
  }

  function updateHud() {
    movesVal.textContent = moves + " / " + MAX_MOVES;
    streakVal.textContent = String(streak);
    var cur = grid[0][0];
    for (var i = 0; i < swatches.length; i++) {
      swatches[i].classList.toggle("active", i === cur);
    }
  }

  function isUnified() {
    var c = grid[0][0];
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) if (grid[y][x] !== c) return false;
    return true;
  }

  function flood(newCol) {
    if (over) return;
    var oldCol = grid[0][0];
    if (oldCol === newCol) return;

    var q = [[0, 0]];
    var seen = { "0,0": true };
    while (q.length) {
      var p = q.shift();
      var x = p[0], y = p[1];
      grid[y][x] = newCol;
      var dirs = [[1,0],[-1,0],[0,1],[0,-1]];
      for (var d = 0; d < 4; d++) {
        var nx = x + dirs[d][0], ny = y + dirs[d][1];
        var k = nx + "," + ny;
        if (nx >= 0 && ny >= 0 && nx < N && ny < N && !seen[k] && grid[ny][nx] === oldCol) {
          seen[k] = true;
          q.push([nx, ny]);
        }
      }
    }

    moves += 1;
    tone(360 + newCol * 75, 0.09, "sine", 0.09, 520 + newCol * 80);
    updateHud();

    if (isUnified()) {
      over = true;
      streak += 1;
      updateHud();
      resEye.textContent = "MATRIX UNIFIED";
      resTitle.textContent = "BOARD FLOODED!";
      resSub.textContent = "Solved in " + moves + " / " + MAX_MOVES + " moves";
      tone(523, 0.16, "triangle", 0.11, 1046);
      setTimeout(function () { resOverlay.classList.remove("hidden"); }, 220);
    } else if (moves >= MAX_MOVES) {
      over = true;
      streak = 0;
      updateHud();
      resEye.textContent = "OUT OF MOVES";
      resTitle.textContent = "TRY AGAIN";
      resSub.textContent = "Reached " + MAX_MOVES + " moves before unifying the board.";
      tone(160, 0.25, "sawtooth", 0.1, 85);
      setTimeout(function () { resOverlay.classList.remove("hidden"); }, 220);
    }
  }

  newBtn.addEventListener("click", newBoard);
  againBtn.addEventListener("click", function () {
    if (games % 3 === 0 && window.PlayDeskAds) window.PlayDeskAds.request("interstitial", "next_board", newBoard);
    else newBoard();
  });

  window.addEventListener("keydown", function (e) {
    var num = parseInt(e.key, 10);
    if (num >= 1 && num <= 6) flood(num - 1);
  });

  canvas.addEventListener("pointerdown", function (e) {
    var r = canvas.getBoundingClientRect();
    var gx = Math.floor((e.clientX - r.left - geom.bx) / geom.cell);
    var gy = Math.floor((e.clientY - r.top - geom.by) / geom.cell);
    if (gx >= 0 && gy >= 0 && gx < N && gy < N) flood(grid[gy][gx]);
  });

  var viewW = 1280;
  var viewH = 560;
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

  function render() {
    ctx.clearRect(0, 0, viewW, viewH);
    var cell = Math.floor(Math.min(viewW - 36, viewH - 28) / N);
    var bw = cell * N;
    var bx = Math.floor((viewW - bw) * 0.5);
    var by = Math.floor((viewH - bw) * 0.5);
    geom = { bx: bx, by: by, cell: cell };

    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        ctx.fillStyle = COLORS[grid[y][x]];
        ctx.fillRect(bx + x * cell + 1, by + y * cell + 1, cell - 2, cell - 2);
      }
    }
    ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    ctx.lineWidth = 3;
    ctx.strokeRect(bx, by, bw, bw);
  }

  function loop() {
    render();
    requestAnimationFrame(loop);
  }

  newBoard();
  if (THUMB_MODE) {
    resize();
    for (var y = 0; y < 7; y++) for (var x = 0; x < 7 - Math.floor(y * 0.5); x++) grid[y][x] = 0;
    moves = 8;
    streak = 4;
    updateHud();
    requestAnimationFrame(loop);
  } else {
    requestAnimationFrame(loop);
  }
})();
