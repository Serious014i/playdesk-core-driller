(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var scoreVal = document.getElementById("scoreVal");
  var bestVal = document.getElementById("bestVal");
  var multVal = document.getElementById("multVal");
  var ballVal = document.getElementById("ballVal");
  var muteBtn = document.getElementById("muteBtn");
  var leftFlipBtn = document.getElementById("leftFlipBtn");
  var rightFlipBtn = document.getElementById("rightFlipBtn");
  var launchBtn = document.getElementById("launchBtn");
  var startOverlay = document.getElementById("startOverlay");
  var overOverlay = document.getElementById("overOverlay");
  var playBtn = document.getElementById("playBtn");
  var retryBtn = document.getElementById("retryBtn");
  var extraBallBtn = document.getElementById("extraBallBtn");
  var fScore = document.getElementById("fScore");
  var fBest = document.getElementById("fBest");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var BEST_KEY = "neon_pinball_best_v1";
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

  /* Logical table: 420 x 700 */
  var TW = 420;
  var TH = 700;
  var viewW = 1280;
  var viewH = 720;
  var scale = 1;
  var offX = 0;
  var offY = 0;

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = canvas.clientWidth || window.innerWidth || 1280;
    viewH = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scale = Math.min((viewW - 24) / TW, (viewH - 64) / TH);
    offX = (viewW - TW * scale) * 0.5;
    offY = 48 + (viewH - 48 - TH * scale) * 0.5;
  }
  window.addEventListener("resize", resize);
  resize();

  /* Table elements */
  var bumpers = [
    { x: 145, y: 200, r: 26, col: "#e879f9", pts: 150, hit: 0 },
    { x: 245, y: 200, r: 26, col: "#38bdf8", pts: 150, hit: 0 },
    { x: 195, y: 285, r: 30, col: "#facc15", pts: 250, hit: 0 },
    { x: 105, y: 340, r: 20, col: "#34d399", pts: 100, hit: 0 },
    { x: 285, y: 340, r: 20, col: "#fb7185", pts: 100, hit: 0 }
  ];

  var lanes = [
    { x: 125, y: 102, lit: false },
    { x: 195, y: 88, lit: false },
    { x: 265, y: 102, lit: false }
  ];

  /* Static wall segments (guide rails + slingshots + shooter lane wall) */
  var segments = [
    { x1: 356, y1: 165, x2: 356, y2: 675 }, /* Shooter lane divider */
    { x1: 28, y1: 500, x2: 112, y2: 590 },  /* Left inlane */
    { x1: 356, y1: 500, x2: 276, y2: 590 }, /* Right inlane */
    { x1: 68, y1: 430, x2: 112, y2: 515, boost: 1.35 },  /* Left slingshot */
    { x1: 320, y1: 430, x2: 276, y2: 515, boost: 1.35 }  /* Right slingshot */
  ];

  /* Flippers */
  var leftFlip = { px: 112, py: 590, len: 74, rest: 0.42, up: -0.52, ang: 0.42, prevAng: 0.42, active: false };
  var rightFlip = { px: 276, py: 590, len: 74, rest: Math.PI - 0.42, up: Math.PI + 0.52, ang: Math.PI - 0.42, prevAng: Math.PI - 0.42, active: false };

  var state = "start";
  var score = 0;
  var mult = 1;
  var ballNum = 1;
  var maxBalls = 3;
  var ball = { x: 382, y: 615, vx: 0, vy: 0, r: 10.5, inShooter: true };
  var trail = [];
  var particles = [];
  var extraUsed = false;
  var runs = 0;

  function spawnSparks(x, y, col, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var s = 60 + Math.random() * 160;
      particles.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35 + Math.random() * 0.2, max: 0.55, r: 2.5, col: col });
    }
  }

  function resetBall() {
    ball = { x: 384, y: 620, vx: 0, vy: 0, r: 10.5, inShooter: true };
    trail = [];
    updateHud();
  }

  function launchBall() {
    if (state !== "playing" || !ball.inShooter) return;
    ball.vy = -1080 - Math.random() * 120;
    ball.vx = -20;
    ball.inShooter = false;
    tone(220, 0.18, "sawtooth", 0.1, 660);
  }

  function updateHud() {
    scoreVal.textContent = String(score);
    if (score > bestScore) {
      bestScore = score;
      bestVal.textContent = String(bestScore);
    }
    multVal.textContent = "x" + mult;
    ballVal.textContent = ballNum + " / " + maxBalls;
  }

  function startGame() {
    score = 0;
    mult = 1;
    ballNum = 1;
    maxBalls = 3;
    extraUsed = false;
    runs += 1;
    for (var i = 0; i < lanes.length; i++) lanes[i].lit = false;
    state = "playing";
    startOverlay.classList.add("hidden");
    overOverlay.classList.add("hidden");
    resetBall();
  }

  function gameOver() {
    state = "over";
    try { window.localStorage.setItem(BEST_KEY, String(bestScore)); } catch (e) {}
    fScore.textContent = String(score);
    fBest.textContent = String(bestScore);
    extraBallBtn.classList.toggle("hidden", extraUsed);
    overOverlay.classList.remove("hidden");
  }

  playBtn.addEventListener("click", startGame);
  retryBtn.addEventListener("click", function () {
    if (runs % 3 === 0 && window.PlayDeskAds) window.PlayDeskAds.request("interstitial", "restart", startGame);
    else startGame();
  });
  extraBallBtn.addEventListener("click", function () {
    if (extraUsed) return;
    var doExtra = function () {
      extraUsed = true;
      maxBalls += 1;
      ballNum = maxBalls;
      state = "playing";
      overOverlay.classList.add("hidden");
      resetBall();
    };
    if (window.PlayDeskAds) window.PlayDeskAds.request("rewarded", "extra_ball", doExtra);
    else doExtra();
  });

  /* Controls */
  window.addEventListener("keydown", function (e) {
    if (e.code === "ArrowLeft" || e.code === "KeyA" || e.code === "KeyZ") {
      if (!leftFlip.active) tone(300, 0.05, "square", 0.05, 420);
      leftFlip.active = true;
    }
    if (e.code === "ArrowRight" || e.code === "KeyD" || e.code === "KeyM") {
      if (!rightFlip.active) tone(300, 0.05, "square", 0.05, 420);
      rightFlip.active = true;
    }
    if (e.code === "Space" || e.code === "ArrowDown") {
      e.preventDefault();
      if (state === "start") startGame();
      else launchBall();
    }
  });
  window.addEventListener("keyup", function (e) {
    if (e.code === "ArrowLeft" || e.code === "KeyA" || e.code === "KeyZ") leftFlip.active = false;
    if (e.code === "ArrowRight" || e.code === "KeyD" || e.code === "KeyM") rightFlip.active = false;
  });

  function bindHold(el, flip) {
    el.addEventListener("pointerdown", function (e) { e.preventDefault(); flip.active = true; tone(300, 0.05, "square", 0.05, 420); });
    el.addEventListener("pointerup", function () { flip.active = false; });
    el.addEventListener("pointercancel", function () { flip.active = false; });
    el.addEventListener("pointerleave", function () { flip.active = false; });
  }
  bindHold(leftFlipBtn, leftFlip);
  bindHold(rightFlipBtn, rightFlip);
  launchBtn.addEventListener("pointerdown", function (e) { e.preventDefault(); launchBall(); });

  function collideSegment(x1, y1, x2, y2, restitution, extraVel) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len2 = dx * dx + dy * dy || 1;
    var t = Math.max(0, Math.min(1, ((ball.x - x1) * dx + (ball.y - y1) * dy) / len2));
    var cx = x1 + t * dx;
    var cy = y1 + t * dy;
    var distX = ball.x - cx;
    var distY = ball.y - cy;
    var dist = Math.hypot(distX, distY);
    if (dist < ball.r + 3.5) {
      var nx = distX / (dist || 1);
      var ny = distY / (dist || 1);
      ball.x = cx + nx * (ball.r + 3.6);
      ball.y = cy + ny * (ball.r + 3.6);
      var vn = ball.vx * nx + ball.vy * ny;
      if (vn < 0) {
        ball.vx -= (1 + restitution) * vn * nx;
        ball.vy -= (1 + restitution) * vn * ny;
      }
      if (extraVel) {
        ball.vx += nx * extraVel;
        ball.vy += ny * extraVel;
      }
      return true;
    }
    return false;
  }

  function stepPhysics(dt) {
    /* Update flippers */
    var flippers = [leftFlip, rightFlip];
    for (var f = 0; f < 2; f++) {
      var fl = flippers[f];
      fl.prevAng = fl.ang;
      var target = fl.active ? fl.up : fl.rest;
      fl.ang += (target - fl.ang) * Math.min(1, dt * 28);
    }

    if (ball.inShooter) return;

    ball.vy += 860 * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    /* Speed cap */
    var spd = Math.hypot(ball.vx, ball.vy);
    if (spd > 1250) {
      ball.vx = (ball.vx / spd) * 1250;
      ball.vy = (ball.vy / spd) * 1250;
    }

    /* Outer walls & top arch */
    if (ball.x < 28 + ball.r) { ball.x = 28 + ball.r; ball.vx = Math.abs(ball.vx) * 0.82; }
    if (ball.x > TW - 14 - ball.r) { ball.x = TW - 14 - ball.r; ball.vx = -Math.abs(ball.vx) * 0.82; }
    if (ball.y < 36 + ball.r) {
      ball.y = 36 + ball.r;
      ball.vy = Math.abs(ball.vy) * 0.78;
      if (ball.x > 330) ball.vx -= 280; /* Kick out of shooter arch into table */
    }

    /* Segments */
    for (var s = 0; s < segments.length; s++) {
      var sg = segments[s];
      if (collideSegment(sg.x1, sg.y1, sg.x2, sg.y2, sg.boost ? 1.05 : 0.75, sg.boost ? 140 : 0) && sg.boost) {
        score += 50 * mult;
        spawnSparks(ball.x, ball.y, "#38bdf8", 8);
        tone(540, 0.08, "triangle", 0.08, 720);
      }
    }

    /* Flippers collision */
    for (var fli = 0; fli < 2; fli++) {
      var fp = flippers[fli];
      var ex = fp.px + Math.cos(fp.ang) * fp.len;
      var ey = fp.py + Math.sin(fp.ang) * fp.len;
      var angVel = (fp.ang - fp.prevAng) / dt;
      var kick = fp.active && Math.abs(angVel) > 1 ? 520 : 0;
      if (collideSegment(fp.px, fp.py, ex, ey, 0.55, kick)) {
        if (kick > 0) {
          ball.vy = Math.min(ball.vy, -580);
          spawnSparks(ball.x, ball.y, "#fde047", 8);
          tone(480, 0.09, "triangle", 0.09, 820);
        }
      }
    }

    /* Bumpers */
    for (var b = 0; b < bumpers.length; b++) {
      var bm = bumpers[b];
      var dx = ball.x - bm.x;
      var dy = ball.y - bm.y;
      var d = Math.hypot(dx, dy);
      if (d < bm.r + ball.r) {
        var nx = dx / (d || 1);
        var ny = dy / (d || 1);
        ball.x = bm.x + nx * (bm.r + ball.r + 1);
        ball.y = bm.y + ny * (bm.r + ball.r + 1);
        ball.vx = nx * 560;
        ball.vy = ny * 560;
        bm.hit = 1;
        score += bm.pts * mult;
        spawnSparks(bm.x + nx * bm.r, bm.y + ny * bm.r, bm.col, 12);
        tone(600 + b * 85, 0.1, "sine", 0.11, 950 + b * 85);
        updateHud();
      }
    }

    /* Top rollover lanes */
    for (var l = 0; l < lanes.length; l++) {
      if (Math.hypot(ball.x - lanes[l].x, ball.y - lanes[l].y) < 18 && !lanes[l].lit) {
        lanes[l].lit = true;
        score += 200 * mult;
        tone(740, 0.11, "sine", 0.1, 1080);
        if (lanes.every(function (x) { return x.lit; })) {
          mult = Math.min(6, mult + 1);
          score += 500 * mult;
          for (var c = 0; c < lanes.length; c++) lanes[c].lit = false;
          tone(523, 0.18, "triangle", 0.12, 1046);
        }
        updateHud();
      }
    }

    /* Drain */
    if (ball.y > TH + 25) {
      tone(150, 0.3, "sawtooth", 0.12, 55);
      if (ballNum >= maxBalls) {
        gameOver();
      } else {
        ballNum += 1;
        mult = 1;
        resetBall();
      }
    }
  }

  function update(dt) {
    for (var b = 0; b < bumpers.length; b++) {
      if (bumpers[b].hit > 0) bumpers[b].hit = Math.max(0, bumpers[b].hit - dt * 5);
    }
    for (var p = particles.length - 1; p >= 0; p--) {
      particles[p].x += particles[p].vx * dt;
      particles[p].y += particles[p].vy * dt;
      particles[p].life -= dt;
      if (particles[p].life <= 0) particles.splice(p, 1);
    }
    if (state !== "playing") return;

    /* 4 sub-steps for rock-solid collision physics */
    var sub = dt / 4;
    for (var i = 0; i < 4; i++) stepPhysics(sub);

    trail.push({ x: ball.x, y: ball.y });
    if (trail.length > 16) trail.shift();
  }

  function render() {
    ctx.fillStyle = "#060512";
    ctx.fillRect(0, 0, viewW, viewH);

    ctx.save();
    ctx.translate(offX, offY);
    ctx.scale(scale, scale);

    /* Table cabinet */
    ctx.fillStyle = "#0d0a24";
    ctx.strokeStyle = "#e879f9";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(22, 30, TW - 32, TH - 40, 26);
    ctx.fill();
    ctx.stroke();

    /* Rollover lanes */
    for (var l = 0; l < lanes.length; l++) {
      var ln = lanes[l];
      ctx.fillStyle = ln.lit ? "#fde047" : "rgba(250, 204, 21, 0.18)";
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(ln.x, ln.y, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    /* Segments */
    for (var s = 0; s < segments.length; s++) {
      var sg = segments[s];
      ctx.strokeStyle = sg.boost ? "#38bdf8" : "#6366f1";
      ctx.lineWidth = sg.boost ? 7 : 5;
      ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(sg.x1, sg.y1); ctx.lineTo(sg.x2, sg.y2); ctx.stroke();
    }

    /* Bumpers */
    for (var b = 0; b < bumpers.length; b++) {
      var bm = bumpers[b];
      var r = bm.r + bm.hit * 5;
      ctx.fillStyle = bm.hit > 0.2 ? "#ffffff" : bm.col;
      ctx.beginPath(); ctx.arc(bm.x, bm.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    /* Flippers */
    var fls = [leftFlip, rightFlip];
    for (var f = 0; f < 2; f++) {
      var fp = fls[f];
      ctx.strokeStyle = "#22d3ee";
      ctx.lineWidth = 14;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(fp.px, fp.py);
      ctx.lineTo(fp.px + Math.cos(fp.ang) * fp.len, fp.py + Math.sin(fp.ang) * fp.len);
      ctx.stroke();
    }

    /* Ball trail */
    for (var t = 1; t < trail.length; t++) {
      ctx.strokeStyle = "rgba(56, 189, 248, " + ((t / trail.length) * 0.6) + ")";
      ctx.lineWidth = (t / trail.length) * 10;
      ctx.beginPath(); ctx.moveTo(trail[t - 1].x, trail[t - 1].y); ctx.lineTo(trail[t].x, trail[t].y); ctx.stroke();
    }

    /* Plasma ball */
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();

    /* Sparks */
    for (var p = 0; p < particles.length; p++) {
      ctx.globalAlpha = Math.max(0, particles[p].life / particles[p].max);
      ctx.fillStyle = particles[p].col;
      ctx.beginPath(); ctx.arc(particles[p].x, particles[p].y, particles[p].r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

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
    state = "playing";
    startOverlay.classList.add("hidden");
    overOverlay.classList.add("hidden");
    score = 12450;
    mult = 4;
    lanes[0].lit = true;
    lanes[1].lit = true;
    bumpers[2].hit = 0.8;
    ball = { x: 222, y: 245, r: 10.5, inShooter: false };
    trail = [{ x: 165, y: 390 }, { x: 195, y: 318 }, { x: 222, y: 245 }];
    spawnSparks(195, 285, "#facc15", 18);
    updateHud();
    requestAnimationFrame(loop);
  } else {
    requestAnimationFrame(loop);
  }
})();
