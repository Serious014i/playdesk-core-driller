(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var scoreVal = document.getElementById("scoreVal");
  var bestVal = document.getElementById("bestVal");
  var coinVal = document.getElementById("coinVal");
  var muteBtn = document.getElementById("muteBtn");
  var startOverlay = document.getElementById("startOverlay");
  var overOverlay = document.getElementById("overOverlay");
  var playBtn = document.getElementById("playBtn");
  var retryBtn = document.getElementById("retryBtn");
  var reviveBtn = document.getElementById("reviveBtn");
  var fScore = document.getElementById("fScore");
  var fCoins = document.getElementById("fCoins");
  var fBest = document.getElementById("fBest");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var BEST_KEY = "wall_hopper_best_v1";
  var bestHeight = 0;
  try { bestHeight = parseInt(window.localStorage.getItem(BEST_KEY) || "0", 10) || 0; } catch (e) {}
  bestVal.textContent = bestHeight + "m";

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

  var viewW = 1280;
  var viewH = 720;
  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = canvas.clientWidth || window.innerWidth || 1280;
    viewH = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  function shaft() {
    var w = Math.min(viewW * 0.72, 380);
    return { left: (viewW - w) * 0.5, right: (viewW + w) * 0.5, w: w };
  }

  var state = "start";
  var player = { x: 0, y: 0, vx: 0, vy: 0, r: 15, wall: -1, inv: 0 }; /* wall: -1 left, 1 right, 0 air */
  var camY = 0;
  var heightM = 0;
  var coins = 0;
  var nextY = -120;
  var saws = [];
  var orbs = [];
  var trail = [];
  var revivedOnce = false;
  var runs = 0;

  function genRow(yPos) {
    var sh = shaft();
    var side = Math.random() < 0.5 ? -1 : 1;
    saws.push({ x: side === -1 ? sh.left + 8 : sh.right - 8, y: yPos, r: 22, side: side });
    orbs.push({ x: viewW * 0.5 + (Math.random() - 0.5) * (sh.w * 0.45), y: yPos - 85, r: 9, taken: false });
  }

  function resetRun() {
    var sh = shaft();
    player = { x: sh.left + 16, y: 0, vx: 0, vy: -260, r: 15, wall: -1, inv: 1.4 };
    camY = -viewH * 0.65;
    heightM = 0;
    coins = 0;
    saws = [];
    orbs = [];
    trail = [];
    revivedOnce = false;
    nextY = -440;
    for (var i = 0; i < 8; i++) { genRow(nextY); nextY -= 210 + Math.random() * 60; }
    updateHud();
  }

  function updateHud() {
    scoreVal.textContent = Math.floor(heightM) + "m";
    if (Math.floor(heightM) > bestHeight) {
      bestHeight = Math.floor(heightM);
      bestVal.textContent = bestHeight + "m";
    }
    coinVal.textContent = String(coins);
  }

  function jump() {
    if (state !== "playing" || player.wall === 0) return;
    var sh = shaft();
    player.vx = -player.wall * (sh.w * 2.45);
    player.vy = -520;
    player.wall = 0;
    tone(420, 0.1, "triangle", 0.09, 720);
  }

  function die() {
    state = "over";
    try { window.localStorage.setItem(BEST_KEY, String(bestHeight)); } catch (e) {}
    fScore.textContent = Math.floor(heightM) + "m";
    fCoins.textContent = String(coins);
    fBest.textContent = bestHeight + "m";
    reviveBtn.classList.toggle("hidden", revivedOnce);
    overOverlay.classList.remove("hidden");
    tone(140, 0.34, "sawtooth", 0.14, 48);
  }

  function startGame() {
    resetRun();
    state = "playing";
    runs += 1;
    startOverlay.classList.add("hidden");
    overOverlay.classList.add("hidden");
  }

  playBtn.addEventListener("click", startGame);
  retryBtn.addEventListener("click", function () {
    if (runs % 3 === 0 && window.PlayDeskAds) window.PlayDeskAds.request("interstitial", "restart", startGame);
    else startGame();
  });
  reviveBtn.addEventListener("click", function () {
    if (revivedOnce) return;
    var doRev = function () {
      revivedOnce = true;
      player.inv = 2.0;
      player.vy = -340;
      state = "playing";
      overOverlay.classList.add("hidden");
    };
    if (window.PlayDeskAds) window.PlayDeskAds.request("rewarded", "revive", doRev);
    else doRev();
  });

  canvas.addEventListener("pointerdown", function (e) { e.preventDefault(); jump(); });
  window.addEventListener("keydown", function (e) {
    if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
      e.preventDefault();
      if (state === "start") startGame();
      else jump();
    }
  });

  function update(dt) {
    if (state !== "playing") return;
    var sh = shaft();
    if (player.inv > 0) player.inv -= dt;

    if (player.wall !== 0) {
      /* Auto-climb up the wall smoothly */
      var climbSpd = Math.min(340, 210 + heightM * 0.45);
      player.y -= climbSpd * dt;
      player.x = player.wall === -1 ? sh.left + player.r + 1 : sh.right - player.r - 1;
    } else {
      player.vy += 880 * dt;
      player.x += player.vx * dt;
      player.y += player.vy * dt;
      if (player.x <= sh.left + player.r + 1) {
        player.x = sh.left + player.r + 1;
        player.vx = 0; player.wall = -1;
        tone(300, 0.06, "sine", 0.06, 360);
      } else if (player.x >= sh.right - player.r - 1) {
        player.x = sh.right - player.r - 1;
        player.vx = 0; player.wall = 1;
        tone(300, 0.06, "sine", 0.06, 360);
      }
    }

    trail.push({ x: player.x, y: player.y });
    if (trail.length > 16) trail.shift();

    var targetCam = player.y - viewH * 0.62;
    if (targetCam < camY) camY += (targetCam - camY) * Math.min(1, dt * 8);
    heightM = Math.max(heightM, -player.y / 12);

    while (nextY > camY - 300) {
      genRow(nextY);
      nextY -= Math.max(135, 200 - heightM * 0.15) + Math.random() * 45;
    }
    while (saws.length && saws[0].y > camY + viewH + 80) saws.shift();
    while (orbs.length && orbs[0].y > camY + viewH + 80) orbs.shift();

    for (var o = 0; o < orbs.length; o++) {
      if (!orbs[o].taken && Math.hypot(player.x - orbs[o].x, player.y - orbs[o].y) < player.r + orbs[o].r + 5) {
        orbs[o].taken = true;
        coins += 1;
        tone(720, 0.1, "sine", 0.09, 1046);
      }
    }

    if (player.inv <= 0) {
      for (var s = 0; s < saws.length; s++) {
        if (Math.hypot(player.x - saws[s].x, player.y - saws[s].y) < player.r + saws[s].r - 4) {
          die(); return;
        }
      }
    }
    if (player.y > camY + viewH + 40) { die(); return; }

    updateHud();
  }

  function render(now) {
    var sh = shaft();
    ctx.fillStyle = "#060a16";
    ctx.fillRect(0, 0, viewW, viewH);

    /* Skyscraper side walls */
    ctx.fillStyle = "#101b36";
    ctx.fillRect(0, 0, sh.left, viewH);
    ctx.fillRect(sh.right, 0, viewW - sh.right, viewH);
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sh.left, 0); ctx.lineTo(sh.left, viewH);
    ctx.moveTo(sh.right, 0); ctx.lineTo(sh.right, viewH);
    ctx.stroke();

    ctx.save();
    ctx.translate(0, -camY);

    /* Saw blades */
    for (var s = 0; s < saws.length; s++) {
      var sw = saws[s];
      ctx.save();
      ctx.translate(sw.x, sw.y);
      ctx.fillStyle = "rgba(255, 64, 96, 0.28)";
      ctx.beginPath(); ctx.arc(0, 0, sw.r + 8, 0, Math.PI * 2); ctx.fill();
      ctx.rotate(now * 0.008 * sw.side);
      ctx.fillStyle = "#ff2e63";
      ctx.beginPath(); ctx.arc(0, 0, sw.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#fef08a";
      ctx.lineWidth = 4;
      ctx.setLineDash([7, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(0, 0, sw.r * 0.34, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    /* Coins */
    for (var o = 0; o < orbs.length; o++) {
      if (orbs[o].taken) continue;
      ctx.fillStyle = "#fde047";
      ctx.beginPath(); ctx.arc(orbs[o].x, orbs[o].y, orbs[o].r, 0, Math.PI * 2); ctx.fill();
    }

    /* Trail */
    for (var t = 1; t < trail.length; t++) {
      ctx.strokeStyle = "rgba(34, 211, 238, " + ((t / trail.length) * 0.65) + ")";
      ctx.lineWidth = (t / trail.length) * 12;
      ctx.beginPath(); ctx.moveTo(trail[t - 1].x, trail[t - 1].y); ctx.lineTo(trail[t].x, trail[t].y); ctx.stroke();
    }

    /* Climber */
    ctx.fillStyle = "#22d3ee";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.restore();
  }

  var last = performance.now();
  function loop(now) {
    var dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    if (!THUMB_MODE) update(dt);
    render(now);
    requestAnimationFrame(loop);
  }

  if (THUMB_MODE) {
    resize();
    resetRun();
    state = "playing";
    startOverlay.classList.add("hidden");
    overOverlay.classList.add("hidden");
    var sh = shaft();
    heightM = 148;
    coins = 26;
    camY = -900;
    player = { x: viewW * 0.5 + 24, y: -520, r: 15, wall: 0 };
    trail = [{ x: sh.left + 16, y: -420 }, { x: viewW * 0.5 - 30, y: -480 }, { x: player.x, y: player.y }];
    saws = [
      { x: sh.left + 8, y: -620, r: 24, side: -1 },
      { x: sh.right - 8, y: -440, r: 24, side: 1 },
      { x: sh.right - 8, y: -740, r: 24, side: 1 }
    ];
    orbs = [{ x: viewW * 0.5 + 45, y: -590, r: 10, taken: false }, { x: viewW * 0.5 - 40, y: -700, r: 10, taken: false }];
    updateHud();
    requestAnimationFrame(loop);
  } else {
    resetRun();
    requestAnimationFrame(loop);
  }
})();
