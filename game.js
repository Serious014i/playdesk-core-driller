(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var lvlVal = document.getElementById("lvlVal");
  var movesVal = document.getElementById("movesVal");
  var solvedVal = document.getElementById("solvedVal");
  var prevBtn = document.getElementById("prevBtn");
  var nextBtn = document.getElementById("nextBtn");
  var undoBtn = document.getElementById("undoBtn");
  var resetBtn = document.getElementById("resetBtn");
  var muteBtn = document.getElementById("muteBtn");
  var winOverlay = document.getElementById("winOverlay");
  var winTitle = document.getElementById("winTitle");
  var winSub = document.getElementById("winSub");
  var continueBtn = document.getElementById("continueBtn");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  /* # wall, . goal, $ crate, @ player, * crate on goal, + player on goal */
  var LEVELS = [
    ["#######","# . . #","# $ $ #","#  @  #","#     #","#######"],
    ["#######","#.    #","# $ # #","# @ $ #","#   . #","#######"],
    ["########","#  ..  #","# $$#  #","#  @   #","#  #   #","########"],
    ["########","#.   . #","# $#$  #","#  @   #","#  $ . #","########"],
    ["#########","#   #   #","# $ @ $ #","# . # . #","#   $   #","#   .   #","#########"],
    ["#########","#..   ..#","#  $$$  #","# # @ # #","#   $   #","#       #","#########"],
    ["#########","# . # . #","# $   $ #","#  #@#  #","# $   $ #","# . # . #","#########"],
    ["##########","#  .  .  #","# $##$   #","#   @  $ #","#  #  .  #","#        #","##########"],
    ["##########","#.  #   .#","# $   $  #","#  #@#   #","#  $  $  #","#.  #   .#","##########"],
    ["##########","#...  ...#","#  $$$$  #","# # @@ # #","#   $$   #","#        #","##########"].map(function (r) { return r.replace("@@", "@ "); })
  ];

  var SAVE_KEY = "sokoban_forge_solved_v1";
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

  var lvlIdx = 0;
  var rows = 0;
  var cols = 0;
  var walls = {};
  var goals = {};
  var crates = {};
  var player = { x: 0, y: 0 };
  var history = [];
  var moves = 0;
  var won = false;

  function key(x, y) { return x + "," + y; }

  function loadLevel(idx) {
    lvlIdx = (idx + LEVELS.length) % LEVELS.length;
    var map = LEVELS[lvlIdx];
    rows = map.length;
    cols = map[0].length;
    walls = {};
    goals = {};
    crates = {};
    history = [];
    moves = 0;
    won = false;
    winOverlay.classList.add("hidden");

    for (var y = 0; y < rows; y++) {
      for (var x = 0; x < cols; x++) {
        var ch = map[y][x];
        if (ch === "#") walls[key(x, y)] = true;
        if (ch === "." || ch === "*" || ch === "+") goals[key(x, y)] = true;
        if (ch === "$" || ch === "*") crates[key(x, y)] = true;
        if (ch === "@" || ch === "+") player = { x: x, y: y };
      }
    }
    updateHud();
  }

  function updateHud() {
    lvlVal.textContent = (lvlIdx + 1) + " / " + LEVELS.length;
    movesVal.textContent = String(moves);
    solvedVal.textContent = Object.keys(solvedMap).length + " / " + LEVELS.length;
  }

  function checkWin() {
    for (var k in goals) {
      if (!crates[k]) return false;
    }
    won = true;
    solvedMap[lvlIdx] = true;
    try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(solvedMap)); } catch (e) {}
    updateHud();
    winTitle.textContent = "LEVEL " + (lvlIdx + 1) + " CLEARED";
    winSub.textContent = "Completed in " + moves + " moves";
    tone(523, 0.14, "sine", 0.11, 784);
    setTimeout(function () { tone(784, 0.24, "sine", 0.12, 1046); }, 110);
    setTimeout(function () { winOverlay.classList.remove("hidden"); }, 220);
    return true;
  }

  function move(dx, dy) {
    if (won) return;
    var nx = player.x + dx;
    var ny = player.y + dy;
    var nk = key(nx, ny);
    if (walls[nk]) return;

    var snap = { px: player.x, py: player.y, pushedFrom: null, pushedTo: null };
    if (crates[nk]) {
      var bx = nx + dx;
      var by = ny + dy;
      var bk = key(bx, by);
      if (walls[bk] || crates[bk]) return;
      delete crates[nk];
      crates[bk] = true;
      snap.pushedFrom = nk;
      snap.pushedTo = bk;
      tone(goals[bk] ? 640 : 320, 0.08, "triangle", 0.09, goals[bk] ? 880 : 260);
    } else {
      tone(220, 0.04, "sine", 0.04, 240);
    }

    history.push(snap);
    player.x = nx;
    player.y = ny;
    moves += 1;
    updateHud();
    checkWin();
  }

  function undo() {
    if (won || history.length === 0) return;
    var snap = history.pop();
    player.x = snap.px;
    player.y = snap.py;
    if (snap.pushedFrom) {
      delete crates[snap.pushedTo];
      crates[snap.pushedFrom] = true;
    }
    moves = Math.max(0, moves - 1);
    updateHud();
  }

  prevBtn.addEventListener("click", function () { loadLevel(lvlIdx - 1); });
  nextBtn.addEventListener("click", function () { loadLevel(lvlIdx + 1); });
  undoBtn.addEventListener("click", undo);
  resetBtn.addEventListener("click", function () { loadLevel(lvlIdx); });
  continueBtn.addEventListener("click", function () {
    if ((lvlIdx + 1) % 3 === 0 && window.PlayDeskAds) {
      window.PlayDeskAds.request("interstitial", "next_level", function () { loadLevel(lvlIdx + 1); });
    } else {
      loadLevel(lvlIdx + 1);
    }
  });

  window.addEventListener("keydown", function (e) {
    if (e.code === "ArrowUp" || e.code === "KeyW") { e.preventDefault(); move(0, -1); }
    else if (e.code === "ArrowDown" || e.code === "KeyS") { e.preventDefault(); move(0, 1); }
    else if (e.code === "ArrowLeft" || e.code === "KeyA") { e.preventDefault(); move(-1, 0); }
    else if (e.code === "ArrowRight" || e.code === "KeyD") { e.preventDefault(); move(1, 0); }
    else if (e.code === "KeyZ") undo();
    else if (e.code === "KeyR") loadLevel(lvlIdx);
    else if (e.code === "Space" && won) loadLevel(lvlIdx + 1);
  });

  var swipe = null;
  canvas.addEventListener("pointerdown", function (e) { swipe = { x: e.clientX, y: e.clientY }; });
  window.addEventListener("pointerup", function (e) {
    if (!swipe) return;
    var dx = e.clientX - swipe.x;
    var dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.hypot(dx, dy) < 22) return;
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 1 : -1, 0);
    else move(0, dy > 0 ? 1 : -1);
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

  function render() {
    ctx.clearRect(0, 0, viewW, viewH);
    var cell = Math.floor(Math.min((viewW - 36) / cols, (viewH - 36) / rows));
    var bw = cell * cols;
    var bh = cell * rows;
    var bx = Math.floor((viewW - bw) * 0.5);
    var by = Math.floor((viewH - bh) * 0.5);

    for (var y = 0; y < rows; y++) {
      for (var x = 0; x < cols; x++) {
        var cx = bx + x * cell;
        var cy = by + y * cell;
        var k = key(x, y);
        if (walls[k]) {
          ctx.fillStyle = "#2b243b";
          ctx.fillRect(cx + 1, cy + 1, cell - 2, cell - 2);
          ctx.strokeStyle = "#4c3f68";
          ctx.lineWidth = 2;
          ctx.strokeRect(cx + 2, cy + 2, cell - 4, cell - 4);
        } else {
          ctx.fillStyle = (x + y) % 2 === 0 ? "#141020" : "#181326";
          ctx.fillRect(cx, cy, cell, cell);
        }

        if (goals[k]) {
          ctx.strokeStyle = "#f59e0b";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx + cell * 0.5, cy + cell * 0.5, cell * 0.24, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (crates[k]) {
          var onGoal = !!goals[k];
          ctx.fillStyle = onGoal ? "#22c55e" : "#f97316";
          ctx.strokeStyle = onGoal ? "#bbf7d0" : "#fed7aa";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.roundRect(cx + 6, cy + 6, cell - 12, cell - 12, 8);
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    /* Player robot */
    var px = bx + (player.x + 0.5) * cell;
    var py = by + (player.y + 0.5) * cell;
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath(); ctx.arc(px, py, cell * 0.34, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  function loop() {
    render();
    requestAnimationFrame(loop);
  }

  if (THUMB_MODE) {
    resize();
    loadLevel(6);
    crates[key(2, 1)] = true;
    delete crates[key(2, 2)];
    moves = 9;
    updateHud();
    requestAnimationFrame(loop);
  } else {
    loadLevel(0);
    requestAnimationFrame(loop);
  }
})();
