(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var puzVal = document.getElementById("puzVal");
  var livesVal = document.getElementById("livesVal");
  var solvedVal = document.getElementById("solvedVal");
  var modeBtn = document.getElementById("modeBtn");
  var prevBtn = document.getElementById("prevBtn");
  var nextBtn = document.getElementById("nextBtn");
  var hintBtn = document.getElementById("hintBtn");
  var muteBtn = document.getElementById("muteBtn");
  var winOverlay = document.getElementById("winOverlay");
  var winTitle = document.getElementById("winTitle");
  var winSub = document.getElementById("winSub");
  var continueBtn = document.getElementById("continueBtn");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var PUZZLES = [
    { name: "HEART", col: "#fb7185", rows: ["01010","11111","11111","01110","00100"] },
    { name: "CROWN", col: "#facc15", rows: ["10101","11111","11111","11111","01110"] },
    { name: "ANCHOR", col: "#38bdf8", rows: ["00100","01110","00100","10101","01110"] },
    { name: "GEM", col: "#c084fc", rows: ["01110","11111","11111","01110","00100"] },
    { name: "ROCKET", col: "#34d399", rows: ["001100","011110","011110","111111","010010","100001"] },
    { name: "COFFEE", col: "#fb923c", rows: ["010100","000000","111110","111111","111110","011100"] },
    { name: "CAT", col: "#f472b6", rows: ["100001","110011","111111","101101","111111","011110"] },
    { name: "SHIELD", col: "#60a5fa", rows: ["1111111","1111111","1110111","1100011","0110110","0011100","0001000"] },
    { name: "TROPHY", col: "#fde047", rows: ["1111111","1011101","1111111","0111110","0011100","0001000","0111110"] },
    { name: "LANTERN", col: "#fbbf24", rows: ["0011100","0111110","0101010","0111110","0101010","0111110","0011100"] },
    { name: "CASTLE", col: "#a78bfa", rows: ["10101010","11111111","01111110","01100110","01100110","11100111","11111111","11111111"] },
    { name: "GALAXY", col: "#22d3ee", rows: ["00111100","01100010","11001101","10011101","10111001","10110011","01000110","00111100"] }
  ];

  var SAVE_KEY = "nonogram_vault_solved_v1";
  var solvedMap = {};
  try { solvedMap = JSON.parse(window.localStorage.getItem(SAVE_KEY) || "{}") || {}; } catch (e) {}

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

  var puzIdx = 0;
  var size = 5;
  var sol = [];
  var board = []; /* 0=empty, 1=filled, 2=X */
  var rowClues = [];
  var colClues = [];
  var lives = 3;
  var mode = 1; /* 1=fill, 2=X */
  var won = false;
  var geom = { gx: 0, gy: 0, cell: 40 };

  function computeClues(arr) {
    var out = [];
    var run = 0;
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] === 1) run += 1;
      else if (run > 0) { out.push(run); run = 0; }
    }
    if (run > 0) out.push(run);
    return out.length ? out : [0];
  }

  function loadPuzzle(idx) {
    puzIdx = (idx + PUZZLES.length) % PUZZLES.length;
    var pz = PUZZLES[puzIdx];
    size = pz.rows.length;
    sol = [];
    board = [];
    for (var y = 0; y < size; y++) {
      var sRow = [];
      var bRow = [];
      for (var x = 0; x < size; x++) {
        sRow.push(pz.rows[y][x] === "1" ? 1 : 0);
        bRow.push(0);
      }
      sol.push(sRow);
      board.push(bRow);
    }
    rowClues = [];
    for (var r = 0; r < size; r++) rowClues.push(computeClues(sol[r]));
    colClues = [];
    for (var c = 0; c < size; c++) {
      var colArr = [];
      for (var ry = 0; ry < size; ry++) colArr.push(sol[ry][c]);
      colClues.push(computeClues(colArr));
    }
    lives = 3;
    won = false;
    winOverlay.classList.add("hidden");
    updateHud();
  }

  function updateHud() {
    puzVal.textContent = (puzIdx + 1) + " / " + PUZZLES.length;
    var h = "";
    for (var i = 0; i < lives; i++) h += "♥";
    livesVal.textContent = h || "0";
    solvedVal.textContent = Object.keys(solvedMap).length + " / " + PUZZLES.length;
  }

  function checkSolved() {
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        if (sol[y][x] === 1 && board[y][x] !== 1) return false;
      }
    }
    won = true;
    solvedMap[puzIdx] = true;
    try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(solvedMap)); } catch (e) {}
    updateHud();
    winTitle.textContent = PUZZLES[puzIdx].name;
    winSub.textContent = "Lives remaining: " + lives + " / 3";
    tone(523, 0.14, "sine", 0.11, 784);
    setTimeout(function () { tone(784, 0.24, "sine", 0.12, 1046); }, 110);
    setTimeout(function () { winOverlay.classList.remove("hidden"); }, 260);
    return true;
  }

  function applyCell(x, y, tool) {
    if (won || board[y][x] !== 0) return;
    if (tool === 1) {
      if (sol[y][x] === 1) {
        board[y][x] = 1;
        tone(520, 0.07, "triangle", 0.08, 660);
        checkSolved();
      } else {
        board[y][x] = 2;
        lives -= 1;
        tone(170, 0.18, "sawtooth", 0.1, 110);
        if (lives <= 0) {
          loadPuzzle(puzIdx);
          return;
        }
        updateHud();
      }
    } else {
      board[y][x] = 2;
      tone(300, 0.05, "sine", 0.05, 250);
    }
  }

  modeBtn.addEventListener("click", function () {
    mode = mode === 1 ? 2 : 1;
    modeBtn.textContent = mode === 1 ? "MODE: FILL" : "MODE: MARK X";
    modeBtn.classList.toggle("active", mode === 1);
  });
  prevBtn.addEventListener("click", function () { loadPuzzle(puzIdx - 1); });
  nextBtn.addEventListener("click", function () { loadPuzzle(puzIdx + 1); });
  continueBtn.addEventListener("click", function () {
    if ((puzIdx + 1) % 3 === 0 && window.PlayDeskAds) {
      window.PlayDeskAds.request("interstitial", "next_puzzle", function () { loadPuzzle(puzIdx + 1); });
    } else {
      loadPuzzle(puzIdx + 1);
    }
  });
  hintBtn.addEventListener("click", function () {
    if (won) return;
    var reveal = function () {
      for (var y = 0; y < size; y++) {
        for (var x = 0; x < size; x++) {
          if (sol[y][x] === 1 && board[y][x] !== 1) {
            board[y][x] = 1;
            tone(740, 0.12, "sine", 0.1, 980);
            checkSolved();
            return;
          }
        }
      }
    };
    if (window.PlayDeskAds) window.PlayDeskAds.request("rewarded", "hint", reveal);
    else reveal();
  });

  /* Resize */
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

  canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  canvas.addEventListener("pointerdown", function (e) {
    var r = canvas.getBoundingClientRect();
    var mx = e.clientX - r.left;
    var my = e.clientY - r.top;
    var gx = Math.floor((mx - geom.gx) / geom.cell);
    var gy = Math.floor((my - geom.gy) / geom.cell);
    if (gx >= 0 && gy >= 0 && gx < size && gy < size) {
      var tool = e.button === 2 ? 2 : mode;
      applyCell(gx, gy, tool);
    }
  });

  function render() {
    ctx.clearRect(0, 0, viewW, viewH);
    var cluePad = Math.min(viewW, viewH) * 0.2;
    var maxGrid = Math.min(viewW - cluePad - 32, viewH - cluePad - 24);
    var cell = Math.floor(maxGrid / size);
    var gw = cell * size;
    var gx = Math.floor((viewW - (gw + cluePad)) * 0.5 + cluePad);
    var gy = Math.floor((viewH - (gw + cluePad)) * 0.5 + cluePad);
    geom = { gx: gx, gy: gy, cell: cell };

    var pzCol = PUZZLES[puzIdx].col;

    /* Grid background */
    ctx.fillStyle = "#11192e";
    ctx.fillRect(gx, gy, gw, gw);

    /* Cells */
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var cx = gx + x * cell;
        var cy = gy + y * cell;
        if (board[y][x] === 1) {
          ctx.fillStyle = pzCol;
          ctx.fillRect(cx + 3, cy + 3, cell - 6, cell - 6);
        } else if (board[y][x] === 2) {
          ctx.strokeStyle = "#64748b";
          ctx.lineWidth = 2.5;
          var p = cell * 0.26;
          ctx.beginPath();
          ctx.moveTo(cx + p, cy + p); ctx.lineTo(cx + cell - p, cy + cell - p);
          ctx.moveTo(cx + cell - p, cy + p); ctx.lineTo(cx + p, cy + cell - p);
          ctx.stroke();
        }
        ctx.strokeStyle = "rgba(148, 163, 184, 0.28)";
        ctx.lineWidth = 1;
        ctx.strokeRect(cx, cy, cell, cell);
      }
    }

    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(gx, gy, gw, gw);

    /* Row & Column Clues */
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "800 " + Math.max(12, Math.floor(cell * 0.36)) + "px system-ui, sans-serif";
    ctx.textBaseline = "middle";

    ctx.textAlign = "right";
    for (var r = 0; r < size; r++) {
      ctx.fillText(rowClues[r].join("  "), gx - 12, gy + (r + 0.5) * cell);
    }

    ctx.textAlign = "center";
    for (var c = 0; c < size; c++) {
      var cl = colClues[c];
      for (var k = 0; k < cl.length; k++) {
        var yy = gy - 14 - (cl.length - 1 - k) * Math.max(15, cell * 0.42);
        ctx.fillText(String(cl[k]), gx + (c + 0.5) * cell, yy);
      }
    }
  }

  function loop() {
    render();
    requestAnimationFrame(loop);
  }

  if (THUMB_MODE) {
    resize();
    loadPuzzle(8); /* Trophy 7x7 */
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        if (y < 5) board[y][x] = sol[y][x] === 1 ? 1 : 2;
      }
    }
    requestAnimationFrame(loop);
  } else {
    loadPuzzle(0);
    requestAnimationFrame(loop);
  }
})();
