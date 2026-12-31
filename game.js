(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var w1Val = document.getElementById("w1Val");
  var w2Val = document.getElementById("w2Val");
  var turnPill = document.getElementById("turnPill");
  var modeBtn = document.getElementById("modeBtn");
  var newBtn = document.getElementById("newBtn");
  var muteBtn = document.getElementById("muteBtn");
  var overOverlay = document.getElementById("overOverlay");
  var winTitle = document.getElementById("winTitle");
  var againBtn = document.getElementById("againBtn");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var COLS = 7;
  var ROWS = 6;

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
    g.gain.setValueAtTime(vol || 0.09, t);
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

  var board = [];
  var turn = 1;
  var over = false;
  var winCells = [];
  var hoverCol = 3;
  var wins = [0, 0];
  var modes = ["VS AI (HARD)", "VS AI (EASY)", "2P LOCAL"];
  var modeIdx = 0;
  var matches = 0;
  var aiTimer = null;
  var geom = { bx: 0, by: 0, cell: 64 };

  function resetMatch() {
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
    board = [];
    for (var r = 0; r < ROWS; r++) {
      var row = [];
      for (var c = 0; c < COLS; c++) row.push(0);
      board.push(row);
    }
    turn = 1;
    over = false;
    winCells = [];
    matches += 1;
    overOverlay.classList.add("hidden");
    updateHud();
  }

  function updateHud() {
    w1Val.textContent = String(wins[0]);
    w2Val.textContent = String(wins[1]);
    turnPill.textContent = turn === 1 ? "CYAN TURN" : (modeIdx === 2 ? "GOLD TURN" : "AI THINKING...");
  }

  function findDropRow(col) {
    for (var r = ROWS - 1; r >= 0; r--) {
      if (board[r][col] === 0) return r;
    }
    return -1;
  }

  function checkWinner(p) {
    var dirs = [[1,0],[0,1],[1,1],[1,-1]];
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        if (board[r][c] !== p) continue;
        for (var d = 0; d < 4; d++) {
          var cells = [{ r: r, c: c }];
          for (var k = 1; k < 4; k++) {
            var nr = r + dirs[d][1] * k;
            var nc = c + dirs[d][0] * k;
            if (nr >= 0 && nc >= 0 && nr < ROWS && nc < COLS && board[nr][nc] === p) {
              cells.push({ r: nr, c: nc });
            } else break;
          }
          if (cells.length === 4) return cells;
        }
      }
    }
    return null;
  }

  function isDraw() {
    for (var c = 0; c < COLS; c++) if (board[0][c] === 0) return false;
    return true;
  }

  function dropInCol(col) {
    if (over) return false;
    var row = findDropRow(col);
    if (row < 0) return false;
    board[row][col] = turn;
    tone(turn === 1 ? 460 : 340, 0.09, "triangle", 0.09, turn === 1 ? 260 : 210);

    var w = checkWinner(turn);
    if (w) {
      over = true;
      winCells = w;
      wins[turn - 1] += 1;
      updateHud();
      winTitle.textContent = turn === 1 ? "CYAN WINS!" : (modeIdx === 2 ? "GOLD WINS!" : "AI WINS!");
      tone(523, 0.16, "sine", 0.11, 880);
      setTimeout(function () { overOverlay.classList.remove("hidden"); }, 450);
      return true;
    }
    if (isDraw()) {
      over = true;
      winTitle.textContent = "DRAW GAME!";
      setTimeout(function () { overOverlay.classList.remove("hidden"); }, 350);
      return true;
    }

    turn = turn === 1 ? 2 : 1;
    updateHud();
    if (turn === 2 && modeIdx !== 2) {
      aiTimer = setTimeout(aiMove, 320);
    }
    return true;
  }

  function evalBoard() {
    var sc = 0;
    for (var r = 0; r < ROWS; r++) {
      if (board[r][3] === 2) sc += 4;
      else if (board[r][3] === 1) sc -= 4;
    }
    return sc;
  }

  function minimax(depth, alpha, beta, maxing) {
    if (checkWinner(2)) return 10000 + depth;
    if (checkWinner(1)) return -10000 - depth;
    if (depth === 0 || isDraw()) return evalBoard();

    var order = [3, 2, 4, 1, 5, 0, 6];
    if (maxing) {
      var best = -1e9;
      for (var i = 0; i < 7; i++) {
        var c = order[i];
        var r = findDropRow(c);
        if (r < 0) continue;
        board[r][c] = 2;
        var v = minimax(depth - 1, alpha, beta, false);
        board[r][c] = 0;
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
      }
      return best;
    } else {
      var bestMin = 1e9;
      for (var j = 0; j < 7; j++) {
        var c2 = order[j];
        var r2 = findDropRow(c2);
        if (r2 < 0) continue;
        board[r2][c2] = 1;
        var v2 = minimax(depth - 1, alpha, beta, true);
        board[r2][c2] = 0;
        if (v2 < bestMin) bestMin = v2;
        if (v2 < beta) beta = v2;
        if (alpha >= beta) break;
      }
      return bestMin;
    }
  }

  function aiMove() {
    var valid = [];
    for (var c = 0; c < COLS; c++) if (findDropRow(c) >= 0) valid.push(c);
    if (!valid.length) return;
    if (modeIdx === 1) {
      dropInCol(valid[Math.floor(Math.random() * valid.length)]);
      return;
    }
    var bestCol = valid[0];
    var bestVal = -1e9;
    for (var i = 0; i < valid.length; i++) {
      var col = valid[i];
      var r = findDropRow(col);
      board[r][col] = 2;
      var val = minimax(3, -1e9, 1e9, false) + Math.random() * 1.5;
      board[r][col] = 0;
      if (val > bestVal) { bestVal = val; bestCol = col; }
    }
    dropInCol(bestCol);
  }

  modeBtn.addEventListener("click", function () {
    modeIdx = (modeIdx + 1) % modes.length;
    modeBtn.textContent = modes[modeIdx];
    resetMatch();
  });
  newBtn.addEventListener("click", resetMatch);
  againBtn.addEventListener("click", function () {
    if (matches % 2 === 0 && window.PlayDeskAds) window.PlayDeskAds.request("interstitial", "rematch", resetMatch);
    else resetMatch();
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

  canvas.addEventListener("pointermove", function (e) {
    var r = canvas.getBoundingClientRect();
    var c = Math.floor((e.clientX - r.left - geom.bx) / geom.cell);
    if (c >= 0 && c < COLS) hoverCol = c;
  });
  canvas.addEventListener("pointerdown", function (e) {
    if (over || (turn === 2 && modeIdx !== 2)) return;
    var r = canvas.getBoundingClientRect();
    var c = Math.floor((e.clientX - r.left - geom.bx) / geom.cell);
    if (c >= 0 && c < COLS) dropInCol(c);
  });
  window.addEventListener("keydown", function (e) {
    if (over || (turn === 2 && modeIdx !== 2)) return;
    var num = parseInt(e.key, 10);
    if (num >= 1 && num <= 7) dropInCol(num - 1);
  });

  function render() {
    ctx.clearRect(0, 0, viewW, viewH);
    var cell = Math.floor(Math.min((viewW - 36) / COLS, (viewH - 48) / (ROWS + 0.8)));
    var bw = cell * COLS;
    var bh = cell * ROWS;
    var bx = Math.floor((viewW - bw) * 0.5);
    var by = Math.floor((viewH - bh) * 0.5 + cell * 0.35);
    geom = { bx: bx, by: by, cell: cell };

    /* Preview disc above hovered col */
    if (!over && (turn === 1 || modeIdx === 2)) {
      ctx.fillStyle = turn === 1 ? "rgba(34, 211, 238, 0.78)" : "rgba(250, 204, 21, 0.78)";
      ctx.beginPath();
      ctx.arc(bx + (hoverCol + 0.5) * cell, by - cell * 0.44, cell * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }

    /* Frame */
    ctx.fillStyle = "#122146";
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(bx - 10, by - 10, bw + 20, bh + 20, 16);
    ctx.fill();
    ctx.stroke();

    var winMap = {};
    for (var w = 0; w < winCells.length; w++) winMap[winCells[w].r + "," + winCells[w].c] = true;

    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var px = bx + (c + 0.5) * cell;
        var py = by + (r + 0.5) * cell;
        var rad = cell * 0.38;
        var val = board[r][c];
        ctx.fillStyle = val === 1 ? "#22d3ee" : val === 2 ? "#facc15" : "#070c1b";
        ctx.beginPath(); ctx.arc(px, py, rad, 0, Math.PI * 2); ctx.fill();
        if (winMap[r + "," + c]) {
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 4;
          ctx.stroke();
        }
      }
    }
  }

  function loop() {
    render();
    requestAnimationFrame(loop);
  }

  resetMatch();
  if (THUMB_MODE) {
    resize();
    var demo = [3, 2, 3, 4, 2, 3, 4, 2, 5, 1, 4, 5, 5];
    for (var i = 0; i < demo.length; i++) {
      var r = findDropRow(demo[i]);
      if (r >= 0) { board[r][demo[i]] = (i % 2) + 1; }
    }
    wins = [3, 2];
    updateHud();
    requestAnimationFrame(loop);
  } else {
    requestAnimationFrame(loop);
  }
})();
