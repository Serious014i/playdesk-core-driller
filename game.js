(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var enVal = document.getElementById("enVal");
  var myVal = document.getElementById("myVal");
  var statusPill = document.getElementById("statusPill");
  var newBtn = document.getElementById("newBtn");
  var muteBtn = document.getElementById("muteBtn");
  var overOverlay = document.getElementById("overOverlay");
  var winTitle = document.getElementById("winTitle");
  var winSub = document.getElementById("winSub");
  var againBtn = document.getElementById("againBtn");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var N = 10;
  var SHIPS = [5, 4, 3, 3, 2];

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

  /* 0=water, 1=ship, 2=miss, 3=hit */
  var myGrid = [];
  var enGrid = [];
  var myShips = [];
  var enShips = [];
  var aiQueue = [];
  var playerTurn = true;
  var over = false;
  var shots = 0;
  var matches = 0;
  var hoverEn = null;
  var geom = { lx: 0, ly: 0, rx: 0, ry: 0, cell: 32 };

  function makeBoard() {
    var g = [];
    for (var y = 0; y < N; y++) {
      var row = [];
      for (var x = 0; x < N; x++) row.push(0);
      g.push(row);
    }
    var ships = [];
    for (var s = 0; s < SHIPS.length; s++) {
      var len = SHIPS[s];
      var placed = false;
      for (var tries = 0; tries < 200 && !placed; tries++) {
        var horiz = Math.random() < 0.5;
        var sx = Math.floor(Math.random() * (horiz ? N - len + 1 : N));
        var sy = Math.floor(Math.random() * (horiz ? N : N - len + 1));
        var ok = true;
        var cells = [];
        for (var k = 0; k < len; k++) {
          var cx = sx + (horiz ? k : 0);
          var cy = sy + (horiz ? 0 : k);
          if (g[cy][cx] !== 0) { ok = false; break; }
          cells.push({ x: cx, y: cy });
        }
        if (ok) {
          for (var c = 0; c < cells.length; c++) g[cells[c].y][cells[c].x] = 1;
          ships.push({ cells: cells, sunk: false });
          placed = true;
        }
      }
    }
    return { grid: g, ships: ships };
  }

  function aliveCount(ships, g) {
    var cnt = 0;
    for (var i = 0; i < ships.length; i++) {
      var sunk = ships[i].cells.every(function (c) { return g[c.y][c.x] === 3; });
      ships[i].sunk = sunk;
      if (!sunk) cnt += 1;
    }
    return cnt;
  }

  function resetBattle() {
    var m = makeBoard();
    var e = makeBoard();
    myGrid = m.grid; myShips = m.ships;
    enGrid = e.grid; enShips = e.ships;
    aiQueue = [];
    playerTurn = true;
    over = false;
    shots = 0;
    matches += 1;
    overOverlay.classList.add("hidden");
    statusPill.textContent = "YOUR SALVO";
    updateHud();
  }

  function updateHud() {
    enVal.textContent = String(aliveCount(enShips, enGrid));
    myVal.textContent = String(aliveCount(myShips, myGrid));
  }

  function playerFire(x, y) {
    if (over || !playerTurn || enGrid[y][x] >= 2) return;
    shots += 1;
    if (enGrid[y][x] === 1) {
      enGrid[y][x] = 3;
      statusPill.textContent = "DIRECT HIT!";
      tone(240, 0.16, "sawtooth", 0.11, 90);
    } else {
      enGrid[y][x] = 2;
      statusPill.textContent = "SPLASH — MISS";
      tone(420, 0.1, "sine", 0.06, 260);
    }
    updateHud();

    if (aliveCount(enShips, enGrid) === 0) {
      over = true;
      winTitle.textContent = "FLEET VICTORY!";
      winSub.textContent = "All 5 enemy ships sunk in " + shots + " salvos.";
      tone(523, 0.18, "sine", 0.12, 1046);
      setTimeout(function () { overOverlay.classList.remove("hidden"); }, 350);
      return;
    }

    playerTurn = false;
    setTimeout(aiFire, 320);
  }

  function aiFire() {
    if (over) return;
    var target = null;
    while (aiQueue.length && !target) {
      var cand = aiQueue.shift();
      if (cand.x >= 0 && cand.y >= 0 && cand.x < N && cand.y < N && myGrid[cand.y][cand.x] < 2) target = cand;
    }
    if (!target) {
      var open = [];
      for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) if (myGrid[y][x] < 2) open.push({ x: x, y: y });
      if (!open.length) return;
      target = open[Math.floor(Math.random() * open.length)];
    }

    if (myGrid[target.y][target.x] === 1) {
      myGrid[target.y][target.x] = 3;
      aiQueue.push({ x: target.x + 1, y: target.y }, { x: target.x - 1, y: target.y }, { x: target.x, y: target.y + 1 }, { x: target.x, y: target.y - 1 });
      tone(170, 0.18, "sawtooth", 0.1, 75);
    } else {
      myGrid[target.y][target.x] = 2;
    }
    updateHud();

    if (aliveCount(myShips, myGrid) === 0) {
      over = true;
      winTitle.textContent = "FLEET LOST";
      winSub.textContent = "Enemy radar overwhelmed your fleet.";
      setTimeout(function () { overOverlay.classList.remove("hidden"); }, 350);
      return;
    }
    playerTurn = true;
  }

  newBtn.addEventListener("click", resetBattle);
  againBtn.addEventListener("click", function () {
    if (matches % 2 === 0 && window.PlayDeskAds) window.PlayDeskAds.request("interstitial", "rematch", resetBattle);
    else resetBattle();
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
    var gx = Math.floor((e.clientX - r.left - geom.rx) / geom.cell);
    var gy = Math.floor((e.clientY - r.top - geom.ry) / geom.cell);
    hoverEn = (gx >= 0 && gy >= 0 && gx < N && gy < N) ? { x: gx, y: gy } : null;
  });
  canvas.addEventListener("pointerdown", function (e) {
    var r = canvas.getBoundingClientRect();
    var gx = Math.floor((e.clientX - r.left - geom.rx) / geom.cell);
    var gy = Math.floor((e.clientY - r.top - geom.ry) / geom.cell);
    if (gx >= 0 && gy >= 0 && gx < N && gy < N) playerFire(gx, gy);
  });

  function drawGrid(bx, by, cell, g, showShips, label, accent) {
    ctx.fillStyle = accent;
    ctx.font = "800 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, bx + (cell * N) * 0.5, by - 12);

    ctx.fillStyle = "#071a26";
    ctx.fillRect(bx, by, cell * N, cell * N);

    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        var cx = bx + x * cell;
        var cy = by + y * cell;
        var v = g[y][x];
        if (v === 1 && showShips) {
          ctx.fillStyle = "#1e4b66";
          ctx.fillRect(cx + 2, cy + 2, cell - 4, cell - 4);
        } else if (v === 2) {
          ctx.fillStyle = "rgba(148, 163, 184, 0.45)";
          ctx.beginPath(); ctx.arc(cx + cell * 0.5, cy + cell * 0.5, cell * 0.18, 0, Math.PI * 2); ctx.fill();
        } else if (v === 3) {
          ctx.fillStyle = "#f43f5e";
          ctx.beginPath(); ctx.arc(cx + cell * 0.5, cy + cell * 0.5, cell * 0.32, 0, Math.PI * 2); ctx.fill();
        }
        ctx.strokeStyle = "rgba(52, 211, 153, 0.22)";
        ctx.lineWidth = 1;
        ctx.strokeRect(cx, cy, cell, cell);
      }
    }

    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(bx, by, cell * N, cell * N);
  }

  function render() {
    ctx.clearRect(0, 0, viewW, viewH);
    var stacked = viewW < 620;
    var gap = stacked ? 34 : 42;
    var cell = stacked
      ? Math.floor(Math.min((viewW - 32) / N, (viewH - gap - 54) / (N * 2)))
      : Math.floor(Math.min((viewW - gap - 44) / (N * 2), (viewH - 56) / N));
    var bw = cell * N;

    var lx, ly, rx, ry;
    if (stacked) {
      lx = Math.floor((viewW - bw) * 0.5);
      ly = Math.floor((viewH - (bw * 2 + gap)) * 0.5 + 14);
      rx = lx;
      ry = ly + bw + gap;
    } else {
      lx = Math.floor((viewW - (bw * 2 + gap)) * 0.5);
      ly = Math.floor((viewH - bw) * 0.5 + 10);
      rx = lx + bw + gap;
      ry = ly;
    }
    geom = { lx: lx, ly: ly, rx: rx, ry: ry, cell: cell };

    drawGrid(lx, ly, cell, myGrid, true, "YOUR FLEET", "#38bdf8");
    drawGrid(rx, ry, cell, enGrid, false, "ENEMY RADAR (CLICK TO FIRE)", "#34d399");

    if (hoverEn && playerTurn && !over) {
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 2.5;
      ctx.strokeRect(rx + hoverEn.x * cell + 1, ry + hoverEn.y * cell + 1, cell - 2, cell - 2);
    }
  }

  function loop() {
    render();
    requestAnimationFrame(loop);
  }

  resetBattle();
  if (THUMB_MODE) {
    resize();
    for (var i = 0; i < 18; i++) {
      var x = (i * 3) % N;
      var y = (i * 7) % N;
      enGrid[y][x] = enGrid[y][x] === 1 ? 3 : 2;
      myGrid[y][x] = myGrid[y][x] === 1 ? 3 : 2;
    }
    statusPill.textContent = "DIRECT HIT!";
    updateHud();
    requestAnimationFrame(loop);
  } else {
    requestAnimationFrame(loop);
  }
})();
