(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var c1Val = document.getElementById("c1Val");
  var c2Val = document.getElementById("c2Val");
  var turnPill = document.getElementById("turnPill");
  var modeBtn = document.getElementById("modeBtn");
  var newBtn = document.getElementById("newBtn");
  var muteBtn = document.getElementById("muteBtn");
  var overOverlay = document.getElementById("overOverlay");
  var winTitle = document.getElementById("winTitle");
  var againBtn = document.getElementById("againBtn");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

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

  /* Piece: 0 empty, 1 cyan man, 2 cyan king, -1 rose man, -2 rose king */
  var board = [];
  var turn = 1; /* 1=Cyan (moves up), -1=Rose (moves down) */
  var selected = null;
  var over = false;
  var modes = ["VS AI (HARD)", "VS AI (EASY)", "2P LOCAL"];
  var modeIdx = 0;
  var matches = 0;
  var aiTimer = null;
  var geom = { bx: 0, by: 0, cell: 56 };

  function resetMatch() {
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
    board = [];
    for (var y = 0; y < 8; y++) {
      var row = [];
      for (var x = 0; x < 8; x++) {
        if ((x + y) % 2 === 1 && y < 3) row.push(-1);
        else if ((x + y) % 2 === 1 && y > 4) row.push(1);
        else row.push(0);
      }
      board.push(row);
    }
    turn = 1;
    selected = null;
    over = false;
    matches += 1;
    overOverlay.classList.add("hidden");
    updateHud();
  }

  function pieceOwner(v) { return v > 0 ? 1 : v < 0 ? -1 : 0; }

  function movesForPiece(x, y, b) {
    var v = b[y][x];
    var ow = pieceOwner(v);
    if (!ow) return { jumps: [], steps: [] };
    var isKing = Math.abs(v) === 2;
    var dirs = isKing ? [[-1,-1],[1,-1],[-1,1],[1,1]] : (ow === 1 ? [[-1,-1],[1,-1]] : [[-1,1],[1,1]]);
    var jumps = [];
    var steps = [];
    for (var d = 0; d < dirs.length; d++) {
      var nx = x + dirs[d][0], ny = y + dirs[d][1];
      if (nx < 0 || ny < 0 || nx >= 8 || ny >= 8) continue;
      if (b[ny][nx] === 0) {
        steps.push({ fx: x, fy: y, tx: nx, ty: ny, cap: null });
      } else if (pieceOwner(b[ny][nx]) === -ow) {
        var jx = nx + dirs[d][0], jy = ny + dirs[d][1];
        if (jx >= 0 && jy >= 0 && jx < 8 && jy < 8 && b[jy][jx] === 0) {
          jumps.push({ fx: x, fy: y, tx: jx, ty: jy, cap: { x: nx, y: ny } });
        }
      }
    }
    return { jumps: jumps, steps: steps };
  }

  function allLegalMoves(player, b) {
    var jumps = [];
    var steps = [];
    for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
      if (pieceOwner(b[y][x]) !== player) continue;
      var m = movesForPiece(x, y, b);
      jumps = jumps.concat(m.jumps);
      steps = steps.concat(m.steps);
    }
    return jumps.length ? jumps : steps;
  }

  function updateHud() {
    var c1 = 0, c2 = 0;
    for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
      if (board[y][x] > 0) c1 += 1;
      else if (board[y][x] < 0) c2 += 1;
    }
    c1Val.textContent = String(c1);
    c2Val.textContent = String(c2);
    turnPill.textContent = turn === 1 ? "CYAN TURN" : (modeIdx === 2 ? "ROSE TURN" : "AI THINKING...");
  }

  function applyMove(m, b) {
    var v = b[m.fy][m.fx];
    b[m.fy][m.fx] = 0;
    if (m.cap) b[m.cap.y][m.cap.x] = 0;
    if (v === 1 && m.ty === 0) v = 2;
    if (v === -1 && m.ty === 7) v = -2;
    b[m.ty][m.tx] = v;
  }

  function executeMove(m) {
    applyMove(m, board);
    tone(m.cap ? 580 : 380, 0.1, "triangle", 0.09, m.cap ? 860 : 480);

    /* Multi-jump check */
    if (m.cap) {
      var follow = movesForPiece(m.tx, m.ty, board).jumps;
      if (follow.length > 0) {
        selected = { x: m.tx, y: m.ty };
        updateHud();
        if (turn === -1 && modeIdx !== 2) {
          aiTimer = setTimeout(function () { executeMove(follow[0]); }, 320);
        }
        return;
      }
    }

    selected = null;
    turn = -turn;
    updateHud();

    var nextMoves = allLegalMoves(turn, board);
    if (nextMoves.length === 0) {
      over = true;
      winTitle.textContent = turn === -1 ? "CYAN WINS!" : (modeIdx === 2 ? "ROSE WINS!" : "AI WINS!");
      tone(523, 0.18, "sine", 0.12, 1046);
      setTimeout(function () { overOverlay.classList.remove("hidden"); }, 350);
      return;
    }

    if (turn === -1 && modeIdx !== 2) {
      aiTimer = setTimeout(doAi, 360);
    }
  }

  function evalState(b) {
    var sc = 0;
    for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
      var v = b[y][x];
      if (v === -1) sc += 10 + y;
      else if (v === -2) sc += 18;
      else if (v === 1) sc -= 10 + (7 - y);
      else if (v === 2) sc -= 18;
    }
    return sc;
  }

  function cloneBoard(b) { return b.map(function (r) { return r.slice(); }); }

  function doAi() {
    var moves = allLegalMoves(-1, board);
    if (!moves.length) return;
    if (modeIdx === 1) {
      executeMove(moves[Math.floor(Math.random() * moves.length)]);
      return;
    }
    var best = moves[0];
    var bestScore = -1e9;
    for (var i = 0; i < moves.length; i++) {
      var nb = cloneBoard(board);
      applyMove(moves[i], nb);
      var opp = allLegalMoves(1, nb);
      var worstReply = 1e9;
      if (opp.length === 0) worstReply = 9999;
      else {
        for (var j = 0; j < opp.length; j++) {
          var nb2 = cloneBoard(nb);
          applyMove(opp[j], nb2);
          var ev = evalState(nb2);
          if (ev < worstReply) worstReply = ev;
        }
      }
      var score = worstReply + Math.random() * 1.5;
      if (score > bestScore) { bestScore = score; best = moves[i]; }
    }
    executeMove(best);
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

  canvas.addEventListener("pointerdown", function (e) {
    if (over || (turn === -1 && modeIdx !== 2)) return;
    var r = canvas.getBoundingClientRect();
    var gx = Math.floor((e.clientX - r.left - geom.bx) / geom.cell);
    var gy = Math.floor((e.clientY - r.top - geom.by) / geom.cell);
    if (gx < 0 || gy < 0 || gx >= 8 || gy >= 8) return;

    var legal = allLegalMoves(turn, board);
    if (selected) {
      for (var i = 0; i < legal.length; i++) {
        if (legal[i].fx === selected.x && legal[i].fy === selected.y && legal[i].tx === gx && legal[i].ty === gy) {
          executeMove(legal[i]);
          return;
        }
      }
    }
    if (pieceOwner(board[gy][gx]) === turn) {
      var hasMove = legal.some(function (m) { return m.fx === gx && m.fy === gy; });
      if (hasMove) selected = { x: gx, y: gy };
    }
  });

  function render() {
    ctx.clearRect(0, 0, viewW, viewH);
    var cell = Math.floor(Math.min(viewW - 28, viewH - 24) / 8);
    var bw = cell * 8;
    var bx = Math.floor((viewW - bw) * 0.5);
    var by = Math.floor((viewH - bw) * 0.5);
    geom = { bx: bx, by: by, cell: cell };

    ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
    ctx.lineWidth = 3;
    ctx.strokeRect(bx - 4, by - 4, bw + 8, bw + 8);

    var legal = (!over && (turn === 1 || modeIdx === 2)) ? allLegalMoves(turn, board) : [];
    var targets = {};
    if (selected) {
      for (var i = 0; i < legal.length; i++) {
        if (legal[i].fx === selected.x && legal[i].fy === selected.y) targets[legal[i].tx + "," + legal[i].ty] = true;
      }
    }

    for (var y = 0; y < 8; y++) {
      for (var x = 0; x < 8; x++) {
        var cx = bx + x * cell;
        var cy = by + y * cell;
        ctx.fillStyle = (x + y) % 2 === 1 ? "#121a34" : "#1d2747";
        ctx.fillRect(cx, cy, cell, cell);

        if (targets[x + "," + y]) {
          ctx.fillStyle = "rgba(250, 204, 21, 0.28)";
          ctx.fillRect(cx + 2, cy + 2, cell - 4, cell - 4);
        }

        var v = board[y][x];
        if (v !== 0) {
          var isSel = selected && selected.x === x && selected.y === y;
          var px = cx + cell * 0.5;
          var py = cy + cell * 0.5;
          var r = cell * 0.36;
          ctx.fillStyle = v > 0 ? "#22d3ee" : "#fb7185";
          ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = isSel ? "#fde047" : "#ffffff";
          ctx.lineWidth = isSel ? 4 : 2;
          ctx.stroke();

          if (Math.abs(v) === 2) {
            ctx.fillStyle = "#fde047";
            ctx.font = "900 " + Math.floor(cell * 0.42) + "px system-ui, sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("★", px, py + 1);
          }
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
    board[5][2] = 0; board[4][3] = 1;
    board[2][5] = 0; board[3][4] = -1;
    board[0][1] = 2;
    selected = { x: 3, y: 4 };
    updateHud();
    requestAnimationFrame(loop);
  } else {
    requestAnimationFrame(loop);
  }
})();
