(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var scoreVal = document.getElementById("scoreVal");
  var streakVal = document.getElementById("streakVal");
  var bestVal = document.getElementById("bestVal");
  var timeVal = document.getElementById("timeVal");
  var muteBtn = document.getElementById("muteBtn");
  var banner = document.getElementById("banner");
  var startOverlay = document.getElementById("startOverlay");
  var overOverlay = document.getElementById("overOverlay");
  var playBtn = document.getElementById("playBtn");
  var retryBtn = document.getElementById("retryBtn");
  var overtimeBtn = document.getElementById("overtimeBtn");
  var fScore = document.getElementById("fScore");
  var fBest = document.getElementById("fBest");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var BEST_KEY = "hoop_arc_best_v1";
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

  var state = "start";
  var score = 0;
  var streak = 1;
  var timeLeft = 60;
  var hoop = { x: 860, y: 260, w: 96, dir: 1, baseY: 260 };
  var ball = null;
  var drag = null;
  var trail = [];
  var bannerTimer = 0;
  var overtimeUsed = false;
  var runs = 0;

  function showBanner(msg) {
    banner.textContent = msg;
    banner.classList.remove("hidden");
    bannerTimer = 1.25;
  }

  function resetBall() {
    ball = {
      x: viewW * 0.24 + (Math.random() - 0.5) * 40,
      y: viewH * 0.72,
      vx: 0, vy: 0, r: 22,
      flying: false, scored: false, hitRim: false
    };
    trail = [];
  }

  function updateHud() {
    scoreVal.textContent = String(score);
    streakVal.textContent = "x" + streak;
    if (score > bestScore) { bestScore = score; bestVal.textContent = String(bestScore); }
    timeVal.textContent = Math.ceil(timeLeft) + "s";
  }

  function startGame() {
    score = 0;
    streak = 1;
    timeLeft = 60;
    overtimeUsed = false;
    runs += 1;
    hoop.x = viewW * 0.76;
    hoop.y = viewH * 0.38;
    hoop.baseY = hoop.y;
    state = "playing";
    startOverlay.classList.add("hidden");
    overOverlay.classList.add("hidden");
    resetBall();
    updateHud();
  }

  function finishGame() {
    state = "over";
    try { window.localStorage.setItem(BEST_KEY, String(bestScore)); } catch (e) {}
    fScore.textContent = String(score);
    fBest.textContent = String(bestScore);
    overtimeBtn.classList.toggle("hidden", overtimeUsed);
    overOverlay.classList.remove("hidden");
  }

  playBtn.addEventListener("click", startGame);
  retryBtn.addEventListener("click", function () {
    if (runs % 3 === 0 && window.PlayDeskAds) window.PlayDeskAds.request("interstitial", "restart", startGame);
    else startGame();
  });
  overtimeBtn.addEventListener("click", function () {
    if (overtimeUsed) return;
    var doExt = function () {
      overtimeUsed = true;
      timeLeft = 20;
      state = "playing";
      overOverlay.classList.add("hidden");
      resetBall();
      updateHud();
    };
    if (window.PlayDeskAds) window.PlayDeskAds.request("rewarded", "overtime", doExt);
    else doExt();
  });

  canvas.addEventListener("pointerdown", function (e) {
    if (state !== "playing" || !ball || ball.flying) return;
    var r = canvas.getBoundingClientRect();
    drag = { sx: e.clientX - r.left, sy: e.clientY - r.top, cx: e.clientX - r.left, cy: e.clientY - r.top };
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!drag) return;
    var r = canvas.getBoundingClientRect();
    drag.cx = e.clientX - r.left;
    drag.cy = e.clientY - r.top;
  });
  window.addEventListener("pointerup", function () {
    if (!drag || !ball || ball.flying) return;
    var vx = (drag.sx - drag.cx) * 5.2;
    var vy = (drag.sy - drag.cy) * 5.2;
    drag = null;
    if (Math.hypot(vx, vy) > 160) {
      ball.vx = Math.max(-900, Math.min(1150, vx));
      ball.vy = Math.max(-1250, Math.min(200, vy));
      ball.flying = true;
      tone(220, 0.12, "triangle", 0.08, 380);
    }
  });

  function bouncePoint(px, py) {
    var dx = ball.x - px;
    var dy = ball.y - py;
    var d = Math.hypot(dx, dy);
    if (d < ball.r + 5) {
      var nx = dx / (d || 1);
      var ny = dy / (d || 1);
      ball.x = px + nx * (ball.r + 5.5);
      ball.y = py + ny * (ball.r + 5.5);
      var vn = ball.vx * nx + ball.vy * ny;
      if (vn < 0) {
        ball.vx -= 1.65 * vn * nx;
        ball.vy -= 1.65 * vn * ny;
        ball.hitRim = true;
        tone(340, 0.07, "square", 0.06, 220);
      }
    }
  }

  function update(dt) {
    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) banner.classList.add("hidden");
    }
    if (state !== "playing") return;

    timeLeft -= dt;
    if (timeLeft <= 0) { timeLeft = 0; updateHud(); finishGame(); return; }

    /* Move hoop gently after score >= 6 */
    hoop.x = viewW * 0.76;
    if (score >= 6) {
      hoop.y += hoop.dir * Math.min(110, 45 + score * 2) * dt;
      if (hoop.y < viewH * 0.24) { hoop.y = viewH * 0.24; hoop.dir = 1; }
      if (hoop.y > viewH * 0.54) { hoop.y = viewH * 0.54; hoop.dir = -1; }
    }

    if (ball && ball.flying) {
      var prevY = ball.y;
      ball.vy += 1280 * dt;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      trail.push({ x: ball.x, y: ball.y });
      if (trail.length > 18) trail.shift();

      /* Backboard */
      var boardX = hoop.x + hoop.w * 0.5 + 8;
      if (ball.x + ball.r > boardX && ball.x - ball.r < boardX + 14 && ball.y > hoop.y - 95 && ball.y < hoop.y + 18) {
        ball.x = boardX - ball.r;
        ball.vx = -Math.abs(ball.vx) * 0.72;
        ball.hitRim = true;
        tone(280, 0.06, "triangle", 0.07, 180);
      }

      /* Rim endpoints */
      bouncePoint(hoop.x - hoop.w * 0.5, hoop.y);
      bouncePoint(hoop.x + hoop.w * 0.5, hoop.y);

      /* Score check passing downward through hoop */
      if (!ball.scored && ball.vy > 0 && prevY <= hoop.y && ball.y >= hoop.y) {
        if (ball.x > hoop.x - hoop.w * 0.42 && ball.x < hoop.x + hoop.w * 0.42) {
          ball.scored = true;
          var pts = (ball.hitRim ? 2 : 3) * streak;
          score += pts;
          streak = Math.min(5, streak + 1);
          showBanner(ball.hitRim ? "BUCKET! +" + pts : "SWISH! +" + pts);
          tone(523, 0.14, "sine", 0.11, 880);
          setTimeout(function () { tone(784, 0.2, "sine", 0.11, 1046); }, 90);
        }
      }

      if (ball.y > viewH + 40 || ball.x > viewW + 60 || ball.x < -60) {
        if (!ball.scored) streak = 1;
        resetBall();
      }
    }

    updateHud();
  }

  function render() {
    var bg = ctx.createLinearGradient(0, 0, 0, viewH);
    bg.addColorStop(0, "#140b24");
    bg.addColorStop(1, "#251330");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, viewW, viewH);

    /* Court floor */
    ctx.fillStyle = "#2b1718";
    ctx.fillRect(0, viewH * 0.84, viewW, viewH * 0.16);
    ctx.fillStyle = "#fb923c";
    ctx.fillRect(0, viewH * 0.84, viewW, 4);

    /* Backboard & Pole */
    var bx = hoop.x + hoop.w * 0.5 + 8;
    ctx.fillStyle = "#334155";
    ctx.fillRect(bx + 12, hoop.y - 40, 14, viewH * 0.84 - (hoop.y - 40));
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 4;
    ctx.fillRect(bx, hoop.y - 95, 12, 112);
    ctx.strokeRect(bx, hoop.y - 95, 12, 112);

    /* Net */
    ctx.strokeStyle = "rgba(255,255,255,0.6)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hoop.x - hoop.w * 0.48, hoop.y);
    ctx.lineTo(hoop.x - hoop.w * 0.3, hoop.y + 56);
    ctx.lineTo(hoop.x + hoop.w * 0.3, hoop.y + 56);
    ctx.lineTo(hoop.x + hoop.w * 0.48, hoop.y);
    ctx.stroke();

    /* Aim parabola preview */
    if (drag && ball && !ball.flying) {
      var pvx = (drag.sx - drag.cx) * 5.2;
      var pvy = (drag.sy - drag.cy) * 5.2;
      ctx.fillStyle = "rgba(253, 224, 71, 0.72)";
      for (var t = 0.06; t < 0.7; t += 0.065) {
        var px = ball.x + pvx * t;
        var py = ball.y + pvy * t + 0.5 * 1280 * t * t;
        ctx.beginPath(); ctx.arc(px, py, 4.5, 0, Math.PI * 2); ctx.fill();
      }
    }

    /* Ball trail */
    for (var i = 1; i < trail.length; i++) {
      ctx.strokeStyle = "rgba(251, 146, 60, " + ((i / trail.length) * 0.7) + ")";
      ctx.lineWidth = (i / trail.length) * 16;
      ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(trail[i - 1].x, trail[i - 1].y); ctx.lineTo(trail[i].x, trail[i].y); ctx.stroke();
    }

    /* Basketball */
    if (ball) {
      var bg2 = ctx.createRadialGradient(ball.x - 6, ball.y - 6, 3, ball.x, ball.y, ball.r);
      bg2.addColorStop(0, "#fdba74");
      bg2.addColorStop(0.6, "#ea580c");
      bg2.addColorStop(1, "#7c2d12");
      ctx.fillStyle = bg2;
      ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#1c1917";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ball.x - ball.r, ball.y); ctx.lineTo(ball.x + ball.r, ball.y);
      ctx.moveTo(ball.x, ball.y - ball.r); ctx.lineTo(ball.x, ball.y + ball.r);
      ctx.stroke();
    }

    /* Rim (front) */
    ctx.strokeStyle = "#f43f5e";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(hoop.x - hoop.w * 0.5, hoop.y);
    ctx.lineTo(hoop.x + hoop.w * 0.5, hoop.y);
    ctx.stroke();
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
    score = 34;
    streak = 4;
    timeLeft = 28;
    hoop.x = viewW * 0.74;
    hoop.y = viewH * 0.38;
    ball = { x: hoop.x - 18, y: hoop.y - 42, r: 22, flying: true };
    trail = [
      { x: viewW * 0.24, y: viewH * 0.72 },
      { x: viewW * 0.42, y: viewH * 0.34 },
      { x: viewW * 0.58, y: viewH * 0.22 },
      { x: hoop.x - 18, y: hoop.y - 42 }
    ];
    showBanner("SWISH! +12");
    updateHud();
    requestAnimationFrame(loop);
  } else {
    hoop.x = viewW * 0.76;
    hoop.y = viewH * 0.38;
    resetBall();
    requestAnimationFrame(loop);
  }
})();
