(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var p1Val = document.getElementById("p1Val");
  var p2Val = document.getElementById("p2Val");
  var turnPill = document.getElementById("turnPill");
  var modeBtn = document.getElementById("modeBtn");
  var newBtn = document.getElementById("newBtn");
  var muteBtn = document.getElementById("muteBtn");
  var overOverlay = document.getElementById("overOverlay");
  var winTitle = document.getElementById("winTitle");
  var winSub = document.getElementById("winSub");
  var againBtn = document.getElementById("againBtn");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var DIRS = [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]];
  var WEIGHTS = [
    [100,-20,10,5,5,10,-20,100],
    [-20,-40,-2,-2,-2,-2,-40,-20],
    [10,-2,4,2,2,4,-2,10],
    [5,-2,2,1,1,2,-2,5],
    [5,-2,2,1,1,2,-2,5],
    [10,-2,4,2,2,4,-2,10],
    [-20,-40,-2,-2,-2,-2,-40,-20],
    [100,-20,10,5,5,10,-20,100]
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

  /* 0=empty, 1=Cyan(Player), 2=Rose(AI or P2) */
  var board = [];
  var turn = 1;
  var modes = ["VS AI (HARD)", "VS AI (EASY)", "2P LOCAL"];
  var modeIdx = 0;
  var over = false;
  var lastMove = null;
  var flipAnim = {};
  var aiTimer = null;
  var games = 0;
  var geom = { bx: 0, by: 0, cell: 50 };

  function resetGame() {
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
    board = [];
    for (var y = 0; y < 8; y++) {
      var row = [];
      for (var x = 0; x < 8; x++) row.push(0);
      board.push(row);
    }
    board[3][3] = 2; board[4][4] = 2;
    board[3][4] = 1; board[4][3] = 1;
    turn = 1;
    over = false;
    lastMove = null;
    flipAnim = {};
    games += 1;
    overOverlay.classList.add("hidden");
    updateHud();
  }

  function getFlips(x, y, player) {
    if (board[y][x] !== 0) return [];
    var opp = player === 1 ? 2 : 1;
    var all = [];
    for (var d = 0; d < 8; d++) {
      var dx = DIRS[d][0], dy = DIRS[d][1];
      var cx = x + dx, cy = y + dy;
      var line = [];
      while (cx >= 0 && cy >= 0 && cx < 8 && cy < 8 && board[cy][cx] === opp) {
        line.push({ x: cx, y: cy });
        cx += dx; cy += dy;
      }
      if (line.length > 0 && cx >= 0 && cy >= 0 && cx < 8 && cy < 8 && board[cy][cx] === player) {
        all = all.concat(line);
      }
    }
    return all;
  }

  function validMoves(player) {
    var out = [];
    for (var y = 0; y < 8; y++) {
      for (var x = 0; x < 8; x++) {
        var fl = getFlips(x, y, player);
        if (fl.length > 0) out.push({ x: x, y: y, flips: fl });
      }
    }
    return out;
  }

  function counts() {
    var c1 = 0, c2 = 0;
    for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
      if (board[y][x] === 1) c1 += 1;
      else if (board[y][x] === 2) c2 += 1;
    }
    return [c1, c2];
  }

  function updateHud() {
    var c = counts();
    p1Val.textContent = String(c[0]);
    p2Val.textContent = String(c[1]);
    turnPill.textContent = turn === 1 ? "CYAN TURN" : (modeIdx === 2 ? "ROSE TURN" : "AI THINKING...");
  }

  function finishGame() {
    over = true;
    var c = counts();
    winTitle.textContent = c[0] > c[1] ? "CYAN WINS!" : c[1] > c[0] ? "ROSE WINS!" : "DRAW GAME!";
    winSub.textContent = "Cyan " + c[0] + " — Rose " + c[1];
    overOverlay.classList.remove("hidden");
    tone(c[0] >= c[1] ? 523 : 200, 0.25, "triangle", 0.12, c[0] >= c[1] ? 880 : 120);
  }

  function playMove(x, y) {
    if (over) return false;
    var fl = getFlips(x, y, turn);
    if (fl.length === 0) return false;

    board[y][x] = turn;
    lastMove = { x: x, y: y };
    flipAnim[x + "," + y] = 1;
    for (var i = 0; i < fl.length; i++) {
      board[fl[i].y][fl[i].x] = turn;
      flipAnim[fl[i].x + "," + fl[i].y] = 1;
    }
    tone(turn === 1 ? 520 : 380, 0.09, "triangle", 0.09, turn === 1 ? 740 : 480);

    var next = turn === 1 ? 2 : 1;
    if (validMoves(next).length > 0) {
      turn = next;
    } else if (validMoves(turn).length === 0) {
      updateHud();
      finishGame();
      return true;
    }

    updateHud();
    if (!over && turn === 2 && modeIdx !== 2) {
      aiTimer = setTimeout(doAiMove, 380);
    }
    return true;
  }

  function doAiMove() {
    var moves = validMoves(2);
    if (moves.length === 0) return;
    var pick = moves[0];
    if (modeIdx === 1) {
      pick = moves[Math.floor(Math.random() * moves.length)];
    } else {
      var best = -1e9;
      for (var i = 0; i < moves.length; i++) {
        var m = moves[i];
        var sc = WEIGHTS[m.y][m.x] + m.flips.length * 3 + Math.random() * 2;
        if (sc > best) { best = sc; pick = m; }
      }
    }
    playMove(pick.x, pick.y);
  }

  modeBtn.addEventListener("click", function () {
    modeIdx = (modeIdx + 1) % modes.length;
    modeBtn.textContent = modes[modeIdx];
    resetGame();
  });
  newBtn.addEventListener("click", resetGame);
  againBtn.addEventListener("click", function () {
    if (games % 2 === 0 && window.PlayDeskAds) window.PlayDeskAds.request("interstitial", "rematch", resetGame);
    else resetGame();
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
    if (over || (turn === 2 && modeIdx !== 2)) return;
    var r = canvas.getBoundingClientRect();
    var gx = Math.floor((e.clientX - r.left - geom.bx) / geom.cell);
    var gy = Math.floor((e.clientY - r.top - geom.by) / geom.cell);
    if (gx >= 0 && gy >= 0 && gx < 8 && gy < 8) {
      playMove(gx, gy);
    }
  });

  function render(dt) {
    ctx.clearRect(0, 0, viewW, viewH);
    var cell = Math.floor(Math.min(viewW - 28, viewH - 24) / 8);
    var bw = cell * 8;
    var bx = Math.floor((viewW - bw) * 0.5);
    var by = Math.floor((viewH - bw) * 0.5);
    geom = { bx: bx, by: by, cell: cell };

    /* Board frame */
    ctx.fillStyle = "#0b1a2a";
    ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(bx - 6, by - 6, bw + 12, bw + 12, 12);
    ctx.fill();
    ctx.stroke();

    var hints = {};
    if (!over && (turn === 1 || modeIdx === 2)) {
      var vm = validMoves(turn);
      for (var v = 0; v < vm.length; v++) hints[vm[v].x + "," + vm[v].y] = true;
    }

    for (var y = 0; y < 8; y++) {
      for (var x = 0; x < 8; x++) {
        var cx = bx + x * cell;
        var cy = by + y * cell;
        ctx.fillStyle = (x + y) % 2 === 0 ? "#10283d" : "#0d2134";
        ctx.fillRect(cx + 1, cy + 1, cell - 2, cell - 2);

        if (lastMove && lastMove.x === x && lastMove.y === y) {
          ctx.strokeStyle = "rgba(250, 204, 21, 0.65)";
          ctx.lineWidth = 2;
          ctx.strokeRect(cx + 2, cy + 2, cell - 4, cell - 4);
        }

        var key = x + "," + y;
        if (flipAnim[key] > 0) flipAnim[key] = Math.max(0, flipAnim[key] - dt * 4);

        var val = board[y][x];
        if (val !== 0) {
          var pulse = flipAnim[key] ? 1 + Math.sin(flipAnim[key] * Math.PI) * 0.16 : 1;
          var r = cell * 0.37 * pulse;
          var px = cx + cell * 0.5;
          var py = cy + cell * 0.5;
          var g = ctx.createRadialGradient(px - r * 0.25, py - r * 0.25, 2, px, py, r);
          if (val === 1) {
            g.addColorStop(0, "#cffafe");
            g.addColorStop(0.55, "#22d3ee");
            g.addColorStop(1, "#0e7490");
          } else {
            g.addColorStop(0, "#ffe4e6");
            g.addColorStop(0.55, "#fb7185");
            g.addColorStop(1, "#9f1239");
          }
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
        } else if (hints[key]) {
          ctx.strokeStyle = turn === 1 ? "rgba(34, 211, 238, 0.6)" : "rgba(251, 113, 133, 0.6)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx + cell * 0.5, cy + cell * 0.5, cell * 0.18, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
  }

  var last = performance.now();
  function loop(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    render(dt);
    requestAnimationFrame(loop);
  }

  resetGame();
  if (THUMB_MODE) {
    resize();
    /* Mid-game showcase board */
    var seq = [[2,3],[2,2],[3,2],[2,4],[1,3],[4,2],[5,2],[3,5],[5,3],[2,5],[5,4],[4,5]];
    for (var s = 0; s < seq.length; s++) {
      var fl = getFlips(seq[s][0], seq[s][1], turn);
      if (fl.length) {
        board[seq[s][1]][seq[s][0]] = turn;
        for (var k = 0; k < fl.length; k++) board[fl[k].y][fl[k].x] = turn;
        lastMove = { x: seq[s][0], y: seq[s][1] };
        turn = turn === 1 ? 2 : 1;
      }
    }
    turn = 1;
    updateHud();
    requestAnimationFrame(loop);
  } else {
    requestAnimationFrame(loop);
  }
})();
