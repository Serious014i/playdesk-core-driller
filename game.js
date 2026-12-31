(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var timeVal = document.getElementById("timeVal");
  var livesVal = document.getElementById("livesVal");
  var diffBtn = document.getElementById("diffBtn");
  var hintBtn = document.getElementById("hintBtn");
  var newBtn = document.getElementById("newBtn");
  var muteBtn = document.getElementById("muteBtn");
  var numpad = document.getElementById("numpad");
  var overOverlay = document.getElementById("overOverlay");
  var resEye = document.getElementById("resEye");
  var resTitle = document.getElementById("resTitle");
  var resSub = document.getElementById("resSub");
  var againBtn = document.getElementById("againBtn");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var BASE = [
    [5,3,4,6,7,8,9,1,2],[6,7,2,1,9,5,3,4,8],[1,9,8,3,4,2,5,6,7],
    [8,5,9,7,6,1,4,2,3],[4,2,6,8,5,3,7,9,1],[7,1,3,9,2,4,8,5,6],
    [9,6,1,5,3,7,2,8,4],[2,8,7,4,1,9,6,3,5],[3,4,5,2,8,6,1,7,9]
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

  var DIFFS = [{ name: "EASY", blanks: 34 }, { name: "MEDIUM", blanks: 44 }, { name: "HARD", blanks: 52 }];
  var diffIdx = 1;
  var sol = [];
  var board = [];
  var fixed = [];
  var sel = { x: 4, y: 4 };
  var lives = 3;
  var elapsed = 0;
  var over = false;
  var games = 0;
  var geom = { bx: 0, by: 0, cell: 48 };

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function generate() {
    var digits = shuffle([1,2,3,4,5,6,7,8,9]);
    var rowBands = shuffle([0,1,2]);
    var colBands = shuffle([0,1,2]);
    var rowOrder = [], colOrder = [];
    for (var rb = 0; rb < 3; rb++) {
      var rIn = shuffle([0,1,2]);
      for (var i = 0; i < 3; i++) rowOrder.push(rowBands[rb] * 3 + rIn[i]);
    }
    for (var cb = 0; cb < 3; cb++) {
      var cIn = shuffle([0,1,2]);
      for (var j = 0; j < 3; j++) colOrder.push(colBands[cb] * 3 + cIn[j]);
    }

    sol = [];
    board = [];
    fixed = [];
    for (var y = 0; y < 9; y++) {
      var sr = [], br = [], fr = [];
      for (var x = 0; x < 9; x++) {
        var v = digits[BASE[rowOrder[y]][colOrder[x]] - 1];
        sr.push(v); br.push(v); fr.push(true);
      }
      sol.push(sr); board.push(br); fixed.push(fr);
    }

    var positions = [];
    for (var p = 0; p < 81; p++) positions.push(p);
    shuffle(positions);
    var blanks = DIFFS[diffIdx].blanks;
    for (var k = 0; k < blanks; k++) {
      var py = Math.floor(positions[k] / 9);
      var px = positions[k] % 9;
      board[py][px] = 0;
      fixed[py][px] = false;
    }

    lives = 3;
    elapsed = 0;
    over = false;
    games += 1;
    overOverlay.classList.add("hidden");
    updateHud();
  }

  function fmtTime(sec) {
    var m = Math.floor(sec / 60);
    var s = Math.floor(sec % 60);
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function updateHud() {
    timeVal.textContent = fmtTime(elapsed);
    var h = "";
    for (var i = 0; i < lives; i++) h += "♥";
    livesVal.textContent = h || "0";
  }

  function checkSolved() {
    for (var y = 0; y < 9; y++) for (var x = 0; x < 9; x++) if (board[y][x] !== sol[y][x]) return false;
    over = true;
    resEye.textContent = "LOGIC MASTERED";
    resTitle.textContent = "SUDOKU COMPLETE!";
    resSub.textContent = "Solved " + DIFFS[diffIdx].name + " in " + fmtTime(elapsed);
    tone(523, 0.16, "triangle", 0.11, 1046);
    setTimeout(function () { overOverlay.classList.remove("hidden"); }, 240);
    return true;
  }

  function placeDigit(d) {
    if (over || fixed[sel.y][sel.x]) return;
    if (d === 0) { board[sel.y][sel.x] = 0; return; }
    if (sol[sel.y][sel.x] === d) {
      board[sel.y][sel.x] = d;
      tone(440 + d * 45, 0.08, "sine", 0.08, 620 + d * 45);
      checkSolved();
    } else {
      lives -= 1;
      tone(160, 0.2, "sawtooth", 0.11, 95);
      updateHud();
      if (lives <= 0) {
        over = true;
        resEye.textContent = "OUT OF LIVES";
        resTitle.textContent = "TRY AGAIN";
        resSub.textContent = "Too many conflicts on this board.";
        overOverlay.classList.remove("hidden");
      }
    }
  }

  /* Numpad */
  for (var n = 1; n <= 9; n++) {
    (function (num) {
      var b = document.createElement("button");
      b.className = "num-btn";
      b.type = "button";
      b.textContent = String(num);
      b.addEventListener("click", function () { placeDigit(num); });
      numpad.appendChild(b);
    })(n);
  }
  var eraseBtn = document.createElement("button");
  eraseBtn.className = "num-btn erase";
  eraseBtn.type = "button";
  eraseBtn.textContent = "CLR";
  eraseBtn.addEventListener("click", function () { placeDigit(0); });
  numpad.appendChild(eraseBtn);

  diffBtn.addEventListener("click", function () {
    diffIdx = (diffIdx + 1) % DIFFS.length;
    diffBtn.textContent = DIFFS[diffIdx].name;
    generate();
  });
  newBtn.addEventListener("click", generate);
  againBtn.addEventListener("click", function () {
    if (games % 2 === 0 && window.PlayDeskAds) window.PlayDeskAds.request("interstitial", "new_sudoku", generate);
    else generate();
  });
  hintBtn.addEventListener("click", function () {
    if (over) return;
    var doHint = function () {
      if (board[sel.y][sel.x] !== sol[sel.y][sel.x]) {
        board[sel.y][sel.x] = sol[sel.y][sel.x];
        tone(740, 0.12, "sine", 0.1, 980);
        checkSolved();
        return;
      }
      for (var y = 0; y < 9; y++) for (var x = 0; x < 9; x++) {
        if (board[y][x] !== sol[y][x]) {
          sel = { x: x, y: y };
          board[y][x] = sol[y][x];
          tone(740, 0.12, "sine", 0.1, 980);
          checkSolved();
          return;
        }
      }
    };
    if (window.PlayDeskAds) window.PlayDeskAds.request("rewarded", "hint", doHint);
    else doHint();
  });

  window.addEventListener("keydown", function (e) {
    if (e.code === "ArrowRight") sel.x = (sel.x + 1) % 9;
    else if (e.code === "ArrowLeft") sel.x = (sel.x + 8) % 9;
    else if (e.code === "ArrowDown") sel.y = (sel.y + 1) % 9;
    else if (e.code === "ArrowUp") sel.y = (sel.y + 8) % 9;
    else if (e.code === "Backspace" || e.code === "Delete") placeDigit(0);
    else {
      var num = parseInt(e.key, 10);
      if (num >= 1 && num <= 9) placeDigit(num);
    }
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

  canvas.addEventListener("pointerdown", function (e) {
    var r = canvas.getBoundingClientRect();
    var gx = Math.floor((e.clientX - r.left - geom.bx) / geom.cell);
    var gy = Math.floor((e.clientY - r.top - geom.by) / geom.cell);
    if (gx >= 0 && gy >= 0 && gx < 9 && gy < 9) sel = { x: gx, y: gy };
  });

  function render() {
    ctx.clearRect(0, 0, viewW, viewH);
    var cell = Math.floor(Math.min(viewW - 28, viewH - 22) / 9);
    var bw = cell * 9;
    var bx = Math.floor((viewW - bw) * 0.5);
    var by = Math.floor((viewH - bw) * 0.5);
    geom = { bx: bx, by: by, cell: cell };

    var selVal = board[sel.y][sel.x];

    for (var y = 0; y < 9; y++) {
      for (var x = 0; x < 9; x++) {
        var cx = bx + x * cell;
        var cy = by + y * cell;
        var isSel = x === sel.x && y === sel.y;
        var sameLine = x === sel.x || y === sel.y;
        var sameNum = selVal !== 0 && board[y][x] === selVal;

        ctx.fillStyle = isSel ? "rgba(56, 189, 248, 0.34)" : sameNum ? "rgba(167, 139, 250, 0.24)" : sameLine ? "rgba(56, 189, 248, 0.1)" : "#0e172c";
        ctx.fillRect(cx, cy, cell, cell);
        ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
        ctx.lineWidth = 1;
        ctx.strokeRect(cx, cy, cell, cell);

        if (board[y][x] !== 0) {
          ctx.fillStyle = fixed[y][x] ? "#f8fafc" : "#38bdf8";
          ctx.font = (fixed[y][x] ? "800 " : "900 ") + Math.floor(cell * 0.54) + "px system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(board[y][x]), cx + cell * 0.5, cy + cell * 0.52);
        }
      }
    }

    /* 3x3 Bold Box Dividers */
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3;
    for (var k = 0; k <= 9; k += 3) {
      ctx.beginPath(); ctx.moveTo(bx + k * cell, by); ctx.lineTo(bx + k * cell, by + bw); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx, by + k * cell); ctx.lineTo(bx + bw, by + k * cell); ctx.stroke();
    }
  }

  var last = performance.now();
  function loop(now) {
    var dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!over && !THUMB_MODE) {
      elapsed += dt;
      timeVal.textContent = fmtTime(elapsed);
    }
    render();
    requestAnimationFrame(loop);
  }

  generate();
  if (THUMB_MODE) {
    resize();
    elapsed = 142;
    sel = { x: 4, y: 4 };
    updateHud();
    requestAnimationFrame(loop);
  } else {
    requestAnimationFrame(loop);
  }
})();
