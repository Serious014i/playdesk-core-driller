(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var scoreVal = document.getElementById("scoreVal");
  var bestVal = document.getElementById("bestVal");
  var gemVal = document.getElementById("gemVal");
  var muteBtn = document.getElementById("muteBtn");
  var startOverlay = document.getElementById("startOverlay");
  var overOverlay = document.getElementById("overOverlay");
  var playBtn = document.getElementById("playBtn");
  var retryBtn = document.getElementById("retryBtn");
  var reviveBtn = document.getElementById("reviveBtn");
  var fScore = document.getElementById("fScore");
  var fGems = document.getElementById("fGems");
  var fBest = document.getElementById("fBest");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var BEST_KEY = "jetpack_cavern_best_v1";
  var bestScore = 0;
  try { bestScore = parseInt(window.localStorage.getItem(BEST_KEY) || "0", 10) || 0; } catch (e) {}
  bestVal.textContent = String(bestScore);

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

  var WH = 540;
  var viewW = 1280;
  var viewH = 720;
  var scale = 1;
  var worldW = 960;

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = canvas.clientWidth || window.innerWidth || 1280;
    viewH = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scale = viewH / WH;
    worldW = viewW / scale;
  }
  window.addEventListener("resize", resize);
  resize();

  var state = "start";
  var thrusting = false;
  var player = { x: 200, y: 270, vy: 0, r: 15, inv: 0 };
  var camX = 0;
  var nextX = 0;
  var pillars = [];
  var gems = [];
  var particles = [];
  var score = 0;
  var gemCount = 0;
  var speed = 260;
  var revivedOnce = false;
  var runs = 0;

  function genPillar() {
    var gapH = Math.max(145, 220 - score * 0.02);
    var gapY = 95 + Math.random() * (WH - 190 - gapH);
    pillars.push({ x: nextX, w: 54, topH: gapY, botY: gapY + gapH });
    for (var i = 0; i < 3; i++) {
      gems.push({ x: nextX + 90 + i * 32, y: gapY + gapH * 0.5 + Math.sin(i) * 24, r: 8, taken: false });
    }
    nextX += 265 + Math.random() * 55;
  }

  function resetRun() {
    player = { x: 180, y: 270, vy: 0, r: 15, inv: 0 };
    camX = 0;
    nextX = 520;
    pillars = [];
    gems = [];
    particles = [];
    score = 0;
    gemCount = 0;
    speed = 260;
    thrusting = false;
    revivedOnce = false;
    for (var i = 0; i < 7; i++) genPillar();
    updateHud();
  }

  function updateHud() {
    scoreVal.textContent = String(Math.floor(score));
    if (score > bestScore) { bestScore = Math.floor(score); bestVal.textContent = String(bestScore); }
    gemVal.textContent = String(gemCount);
  }

  function crash() {
    state = "over";
    thrusting = false;
    tone(140, 0.34, "sawtooth", 0.14, 42);
    try { window.localStorage.setItem(BEST_KEY, String(bestScore)); } catch (e) {}
    fScore.textContent = String(Math.floor(score));
    fGems.textContent = String(gemCount);
    fBest.textContent = String(bestScore);
    reviveBtn.classList.toggle("hidden", revivedOnce);
    overOverlay.classList.remove("hidden");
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
      player.y = WH * 0.5;
      player.vy = 0;
      player.inv = 2.0;
      state = "playing";
      overOverlay.classList.add("hidden");
    };
    if (window.PlayDeskAds) window.PlayDeskAds.request("rewarded", "revive", doRev);
    else doRev();
  });

  canvas.addEventListener("pointerdown", function (e) { e.preventDefault(); if (state === "playing") thrusting = true; });
  window.addEventListener("pointerup", function () { thrusting = false; });
  window.addEventListener("pointercancel", function () { thrusting = false; });
  window.addEventListener("keydown", function (e) {
    if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
      e.preventDefault();
      if (state === "start") startGame();
      else if (state === "playing") thrusting = true;
    }
  });
  window.addEventListener("keyup", function (e) {
    if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") thrusting = false;
  });

  function update(dt) {
    for (var p = particles.length - 1; p >= 0; p--) {
      particles[p].x += particles[p].vx * dt;
      particles[p].y += particles[p].vy * dt;
      particles[p].life -= dt;
      if (particles[p].life <= 0) particles.splice(p, 1);
    }
    if (state !== "playing") return;

    if (player.inv > 0) player.inv -= dt;
    speed = Math.min(440, 260 + score * 0.035);
    player.x += speed * dt;
    player.vy += (thrusting ? -980 : 820) * dt;
    player.vy = Math.max(-360, Math.min(420, player.vy));
    player.y += player.vy * dt;

    if (thrusting) {
      particles.push({ x: player.x - 10, y: player.y + 12, vx: -120 + (Math.random() - 0.5) * 40, vy: 120 + Math.random() * 80, life: 0.28, max: 0.28, r: 4, col: "#fb923c" });
    }

    camX = player.x - worldW * 0.26;
    score += speed * dt * 0.08;

    while (nextX < camX + worldW + 450) genPillar();
    while (pillars.length && pillars[0].x + pillars[0].w < camX - 100) pillars.shift();
    while (gems.length && gems[0].x < camX - 100) gems.shift();

    for (var g = 0; g < gems.length; g++) {
      if (!gems[g].taken && Math.hypot(player.x - gems[g].x, player.y - gems[g].y) < player.r + gems[g].r + 5) {
        gems[g].taken = true;
        gemCount += 1;
        score += 40;
        tone(680 + (gemCount % 6) * 55, 0.1, "sine", 0.09, 980);
      }
    }

    if (player.y < 24 || player.y > WH - 24) {
      if (player.inv > 0) { player.y = Math.max(28, Math.min(WH - 28, player.y)); player.vy = 0; }
      else { crash(); return; }
    }

    if (player.inv <= 0) {
      for (var i = 0; i < pillars.length; i++) {
        var pl = pillars[i];
        if (player.x + player.r - 4 > pl.x && player.x - player.r + 4 < pl.x + pl.w) {
          if (player.y - player.r + 4 < pl.topH || player.y + player.r - 4 > pl.botY) {
            crash(); return;
          }
        }
      }
    }

    updateHud();
  }

  function render() {
    var bg = ctx.createLinearGradient(0, 0, 0, viewH);
    bg.addColorStop(0, "#120926");
    bg.addColorStop(0.5, "#1d103b");
    bg.addColorStop(1, "#0d061c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, viewW, viewH);

    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(-camX, 0);

    /* Ceiling & floor rock borders */
    ctx.fillStyle = "#2b194f";
    ctx.fillRect(camX, 0, worldW, 18);
    ctx.fillRect(camX, WH - 18, worldW, 18);

    /* Stalactite & Stalagmite crystal pillars */
    for (var i = 0; i < pillars.length; i++) {
      var pl = pillars[i];
      ctx.fillStyle = "#2e1a57";
      ctx.strokeStyle = "#a855f7";
      ctx.lineWidth = 3;
      ctx.fillRect(pl.x, 0, pl.w, pl.topH);
      ctx.strokeRect(pl.x, 0, pl.w, pl.topH);
      ctx.fillRect(pl.x, pl.botY, pl.w, WH - pl.botY);
      ctx.strokeRect(pl.x, pl.botY, pl.w, WH - pl.botY);
    }

    /* Gems */
    for (var g = 0; g < gems.length; g++) {
      if (gems[g].taken) continue;
      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      ctx.moveTo(gems[g].x, gems[g].y - 10);
      ctx.lineTo(gems[g].x + 8, gems[g].y);
      ctx.lineTo(gems[g].x, gems[g].y + 10);
      ctx.lineTo(gems[g].x - 8, gems[g].y);
      ctx.closePath();
      ctx.fill();
    }

    /* Flame particles */
    for (var p = 0; p < particles.length; p++) {
      ctx.globalAlpha = Math.max(0, particles[p].life / particles[p].max);
      ctx.fillStyle = particles[p].col;
      ctx.beginPath(); ctx.arc(particles[p].x, particles[p].y, particles[p].r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* Courier with Jetpack */
    ctx.fillStyle = "#38bdf8";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fb923c";
    ctx.fillRect(player.x - 20, player.y - 8, 9, 18);

    ctx.restore();
  }

  var last = performance.now();
  function loop(now) {
    var dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    if (!THUMB_MODE) update(dt);
    render();
    requestAnimationFrame(loop);
  }

  if (THUMB_MODE) {
    resize();
    resetRun();
    state = "playing";
    startOverlay.classList.add("hidden");
    overOverlay.classList.add("hidden");
    score = 1620;
    gemCount = 29;
    player.x = 690;
    player.y = 265;
    camX = player.x - worldW * 0.28;
    for (var i = 0; i < 14; i++) {
      particles.push({ x: player.x - 14 - i * 8, y: player.y + 12 + i * 5, life: 0.25, max: 0.28, r: 5 - i * 0.2, col: i % 2 === 0 ? "#fde047" : "#fb923c" });
    }
    updateHud();
    requestAnimationFrame(loop);
  } else {
    resetRun();
    requestAnimationFrame(loop);
  }
})();
