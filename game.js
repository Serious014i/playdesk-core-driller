(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var frameVal = document.getElementById("frameVal");
  var scoreVal = document.getElementById("scoreVal");
  var bestVal = document.getElementById("bestVal");
  var ballBadge = document.getElementById("ballBadge");
  var muteBtn = document.getElementById("muteBtn");
  var banner = document.getElementById("banner");
  var startOverlay = document.getElementById("startOverlay");
  var overOverlay = document.getElementById("overOverlay");
  var playBtn = document.getElementById("playBtn");
  var retryBtn = document.getElementById("retryBtn");
  var fScore = document.getElementById("fScore");
  var fBest = document.getElementById("fBest");
  var fStrikes = document.getElementById("fStrikes");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var BEST_KEY = "neon_lanes_best_v1";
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

  /* Logical lane space: 460 x 700 */
  var LW = 460;
  var LH = 700;
  var LANE_L = 110;
  var LANE_R = 350;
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
    scale = Math.min((viewW - 20) / LW, (viewH - 56) / LH);
    offX = (viewW - LW * scale) * 0.5;
    offY = 48 + (viewH - 48 - LH * scale) * 0.5;
  }
  window.addEventListener("resize", resize);
  resize();

  var state = "start";
  var frame = 1;
  var rollInFrame = 1;
  var firstRollPins = 0;
  var score = 0;
  var strikes = 0;
  var bonusQueue = []; /* bonus multipliers for strikes/spares */
  var pins = [];
  var ball = { x: 230, y: 610, vx: 0, vy: 0, spin: 0, r: 17, rolling: false };
  var aimPhase = 0;
  var drag = null;
  var resolveTimer = 0;
  var bannerTimer = 0;
  var particles = [];
  var runs = 0;

  function showBanner(msg) {
    banner.textContent = msg;
    banner.classList.remove("hidden");
    bannerTimer = 1.4;
  }

  function setupPins() {
    pins = [];
    var rows = 4;
    var spacingX = 34;
    var spacingY = 28;
    var startY = 185;
    for (var r = 0; r < rows; r++) {
      var count = r + 1;
      var rowW = (count - 1) * spacingX;
      for (var c = 0; c < count; c++) {
        pins.push({
          x: LW * 0.5 - rowW * 0.5 + c * spacingX,
          y: startY - r * spacingY,
          vx: 0, vy: 0, r: 10, down: false
        });
      }
    }
  }

  function resetBall() {
    ball = { x: LW * 0.5, y: 615, vx: 0, vy: 0, spin: 0, r: 17, rolling: false };
    resolveTimer = 0;
    ballBadge.textContent = "BALL " + rollInFrame;
  }

  function updateHud() {
    frameVal.textContent = Math.min(10, frame) + " / 10";
    scoreVal.textContent = String(score);
    if (score > bestScore) { bestScore = score; bestVal.textContent = String(bestScore); }
  }

  function startGame() {
    frame = 1;
    rollInFrame = 1;
    firstRollPins = 0;
    score = 0;
    strikes = 0;
    bonusQueue = [];
    particles = [];
    runs += 1;
    state = "playing";
    startOverlay.classList.add("hidden");
    overOverlay.classList.add("hidden");
    setupPins();
    resetBall();
    updateHud();
  }

  function finishGame() {
    state = "over";
    try { window.localStorage.setItem(BEST_KEY, String(bestScore)); } catch (e) {}
    fScore.textContent = String(score);
    fBest.textContent = String(bestScore);
    fStrikes.textContent = String(strikes);
    overOverlay.classList.remove("hidden");
  }

  playBtn.addEventListener("click", startGame);
  retryBtn.addEventListener("click", function () {
    if (runs % 2 === 0 && window.PlayDeskAds) window.PlayDeskAds.request("interstitial", "restart", startGame);
    else startGame();
  });

  function launchBall(vx, vy, spin) {
    if (state !== "playing" || ball.rolling) return;
    ball.rolling = true;
    ball.vx = vx;
    ball.vy = vy;
    ball.spin = spin;
    resolveTimer = 2.6;
    tone(140, 0.16, "triangle", 0.09, 95);
  }

  canvas.addEventListener("pointerdown", function (e) {
    if (state !== "playing" || ball.rolling) return;
    var r = canvas.getBoundingClientRect();
    var wx = (e.clientX - r.left - offX) / scale;
    var wy = (e.clientY - r.top - offY) / scale;
    drag = { sx: wx, sy: wy, cx: wx, cy: wy };
    ball.x = Math.max(LANE_L + 22, Math.min(LANE_R - 22, wx));
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!drag || ball.rolling) return;
    var r = canvas.getBoundingClientRect();
    drag.cx = (e.clientX - r.left - offX) / scale;
    drag.cy = (e.clientY - r.top - offY) / scale;
  });
  window.addEventListener("pointerup", function () {
    if (!drag) return;
    var dx = drag.cx - drag.sx;
    var dy = drag.cy - drag.sy;
    drag = null;
    if (dy < -22) {
      var spd = Math.min(680, Math.max(380, -dy * 3.8));
      var vx = Math.max(-210, Math.min(210, dx * 2.0));
      var spin = -vx * 0.25;
      launchBall(vx, -spd, spin);
    }
  });

  window.addEventListener("keydown", function (e) {
    if (state === "start" && e.code === "Space") { e.preventDefault(); startGame(); return; }
    if (state !== "playing" || ball.rolling) return;
    if (e.code === "ArrowLeft" || e.code === "KeyA") ball.x = Math.max(LANE_L + 22, ball.x - 16);
    else if (e.code === "ArrowRight" || e.code === "KeyD") ball.x = Math.min(LANE_R - 22, ball.x + 16);
    else if (e.code === "Space" || e.code === "Enter") {
      e.preventDefault();
      var ang = Math.sin(aimPhase) * 0.28;
      launchBall(Math.sin(ang) * 580, -Math.cos(ang) * 580, -Math.sin(ang) * 110);
    }
  });

  function scoreRoll(knockedNow) {
    /* Apply active strike/spare bonuses */
    var mult = 1;
    for (var i = bonusQueue.length - 1; i >= 0; i--) {
      mult += 1;
      bonusQueue[i] -= 1;
      if (bonusQueue[i] <= 0) bonusQueue.splice(i, 1);
    }
    score += knockedNow * mult;

    if (rollInFrame === 1) {
      if (knockedNow === 10) {
        strikes += 1;
        if (frame < 10) bonusQueue.push(2);
        showBanner("STRIKE!");
        tone(523, 0.14, "triangle", 0.12, 784);
        setTimeout(function () { tone(784, 0.24, "sine", 0.13, 1046); }, 110);
        frame += 1;
        rollInFrame = 1;
        setupPins();
      } else {
        firstRollPins = knockedNow;
        rollInFrame = 2;
        if (knockedNow === 0) showBanner("GUTTER");
        else showBanner(knockedNow + " PINS");
        pins = pins.filter(function (p) { return !p.down; });
      }
    } else {
      if (firstRollPins + knockedNow === 10) {
        if (frame < 10) bonusQueue.push(1);
        showBanner("SPARE!");
        tone(587, 0.16, "triangle", 0.11, 880);
      } else {
        showBanner((firstRollPins + knockedNow) + " TOTAL");
      }
      frame += 1;
      rollInFrame = 1;
      firstRollPins = 0;
      setupPins();
    }

    updateHud();
    if (frame > 10) finishGame();
    else resetBall();
  }

  function update(dt) {
    aimPhase += dt * 2.4;
    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) banner.classList.add("hidden");
    }
    for (var p = particles.length - 1; p >= 0; p--) {
      particles[p].x += particles[p].vx * dt;
      particles[p].y += particles[p].vy * dt;
      particles[p].life -= dt;
      if (particles[p].life <= 0) particles.splice(p, 1);
    }

    if (state !== "playing" || !ball.rolling) return;

    ball.vx += ball.spin * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    /* Gutters */
    if (ball.x < LANE_L + ball.r) { ball.x = LANE_L + ball.r; ball.vx = 0; ball.spin = 0; }
    if (ball.x > LANE_R - ball.r) { ball.x = LANE_R - ball.r; ball.vx = 0; ball.spin = 0; }

    /* Ball -> Pin collisions */
    for (var i = 0; i < pins.length; i++) {
      var pn = pins[i];
      var dx = pn.x - ball.x;
      var dy = pn.y - ball.y;
      var d = Math.hypot(dx, dy);
      if (d < ball.r + pn.r) {
        var nx = dx / (d || 1);
        var ny = dy / (d || 1);
        pn.vx += nx * 360 + ball.vx * 0.45;
        pn.vy += ny * 360 + ball.vy * 0.45;
        if (!pn.down) {
          pn.down = true;
          tone(680 + Math.random() * 260, 0.08, "triangle", 0.09, 420);
          for (var sp = 0; sp < 5; sp++) {
            var a = Math.random() * Math.PI * 2;
            particles.push({ x: pn.x, y: pn.y, vx: Math.cos(a) * 140, vy: Math.sin(a) * 140, life: 0.35, max: 0.35, col: "#fde047" });
          }
        }
      }
    }

    /* Pin -> Pin chain scatter */
    for (var a = 0; a < pins.length; a++) {
      var pa = pins[a];
      pa.x += pa.vx * dt;
      pa.y += pa.vy * dt;
      pa.vx *= 0.94;
      pa.vy *= 0.94;
      for (var b = a + 1; b < pins.length; b++) {
        var pb = pins[b];
        var ddx = pb.x - pa.x;
        var ddy = pb.y - pa.y;
        var dd = Math.hypot(ddx, ddy);
        if (dd < pa.r + pb.r && (Math.hypot(pa.vx, pa.vy) > 35 || Math.hypot(pb.vx, pb.vy) > 35)) {
          var nnx = ddx / (dd || 1);
          var nny = ddy / (dd || 1);
          pb.vx += nnx * 220; pb.vy += nny * 220;
          pa.vx -= nnx * 120; pa.vy -= nny * 120;
          if (!pb.down) { pb.down = true; tone(780, 0.06, "triangle", 0.06, 500); }
          if (!pa.down) { pa.down = true; }
        }
      }
    }

    resolveTimer -= dt;
    if (ball.y < 30 || resolveTimer <= 0) {
      var knocked = pins.filter(function (x) { return x.down; }).length;
      scoreRoll(knocked);
    }
  }

  function render() {
    ctx.fillStyle = "#080515";
    ctx.fillRect(0, 0, viewW, viewH);

    ctx.save();
    ctx.translate(offX, offY);
    ctx.scale(scale, scale);

    /* Gutters */
    ctx.fillStyle = "#120c29";
    ctx.fillRect(LANE_L - 22, 40, (LANE_R - LANE_L) + 44, 620);

    /* Glowing Lane Boards */
    var lg = ctx.createLinearGradient(LANE_L, 0, LANE_R, 0);
    lg.addColorStop(0, "#1c1438");
    lg.addColorStop(0.5, "#261b4d");
    lg.addColorStop(1, "#1c1438");
    ctx.fillStyle = lg;
    ctx.fillRect(LANE_L, 40, LANE_R - LANE_L, 620);

    /* Neon lane rails */
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(LANE_L, 40); ctx.lineTo(LANE_L, 660);
    ctx.moveTo(LANE_R, 40); ctx.lineTo(LANE_R, 660);
    ctx.stroke();

    /* Aim arrows on lane */
    ctx.fillStyle = "rgba(244, 114, 182, 0.55)";
    for (var ar = -2; ar <= 2; ar++) {
      var ax = LW * 0.5 + ar * 34;
      var ay = 460 - Math.abs(ar) * 14;
      ctx.beginPath();
      ctx.moveTo(ax, ay - 10); ctx.lineTo(ax - 7, ay + 6); ctx.lineTo(ax + 7, ay + 6);
      ctx.closePath(); ctx.fill();
    }

    /* Aim line before roll */
    if (state === "playing" && !ball.rolling) {
      ctx.strokeStyle = "rgba(250, 204, 21, 0.7)";
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(ball.x, ball.y);
      if (drag) {
        ctx.lineTo(ball.x + (drag.cx - drag.sx), ball.y + (drag.cy - drag.sy));
      } else {
        var ang = Math.sin(aimPhase) * 0.28;
        ctx.lineTo(ball.x + Math.sin(ang) * 170, ball.y - Math.cos(ang) * 170);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    /* Pins */
    for (var i = 0; i < pins.length; i++) {
      var pn = pins[i];
      ctx.fillStyle = pn.down ? "rgba(248, 250, 252, 0.45)" : "#f8fafc";
      ctx.beginPath(); ctx.arc(pn.x, pn.y, pn.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#fb7185";
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    /* Bowling Ball */
    var bg = ctx.createRadialGradient(ball.x - 5, ball.y - 5, 2, ball.x, ball.y, ball.r);
    bg.addColorStop(0, "#7ee8fa");
    bg.addColorStop(0.55, "#0284c7");
    bg.addColorStop(1, "#0f172a");
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();

    /* Sparks */
    for (var p = 0; p < particles.length; p++) {
      ctx.globalAlpha = Math.max(0, particles[p].life / particles[p].max);
      ctx.fillStyle = particles[p].col;
      ctx.beginPath(); ctx.arc(particles[p].x, particles[p].y, 3, 0, Math.PI * 2); ctx.fill();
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

  setupPins();
  if (THUMB_MODE) {
    resize();
    state = "playing";
    startOverlay.classList.add("hidden");
    overOverlay.classList.add("hidden");
    frame = 6;
    score = 138;
    ball = { x: 234, y: 218, r: 17, rolling: true };
    pins[0].down = true; pins[0].x -= 18; pins[0].y -= 14;
    pins[1].down = true; pins[1].x -= 24; pins[1].y -= 8;
    pins[2].down = true; pins[2].x += 22; pins[2].y -= 10;
    for (var k = 0; k < 14; k++) {
      var a = (k / 14) * Math.PI * 2;
      particles.push({ x: 230 + Math.cos(a) * 28, y: 185 + Math.sin(a) * 24, life: 0.35, max: 0.35, col: "#fde047" });
    }
    showBanner("STRIKE!");
    updateHud();
    requestAnimationFrame(loop);
  } else {
    requestAnimationFrame(loop);
  }
})();
