(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var scoreVal = document.getElementById("scoreVal");
  var bagVal = document.getElementById("bagVal");
  var bestVal = document.getElementById("bestVal");
  var airFill = document.getElementById("airFill");
  var muteBtn = document.getElementById("muteBtn");
  var startOverlay = document.getElementById("startOverlay");
  var overOverlay = document.getElementById("overOverlay");
  var playBtn = document.getElementById("playBtn");
  var retryBtn = document.getElementById("retryBtn");
  var refillBtn = document.getElementById("refillBtn");
  var fScore = document.getElementById("fScore");
  var fBest = document.getElementById("fBest");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var BEST_KEY = "relic_diver_best_v1";
  var bestScore = 0;
  try { bestScore = parseInt(window.localStorage.getItem(BEST_KEY) || "0", 10) || 0; } catch (e) {}
  bestVal.textContent = "$" + bestScore;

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
  var diver = { x: 640, y: 120, r: 16, inv: 0 };
  var banked = 0;
  var bag = 0;
  var air = 100;
  var relics = [];
  var hazards = [];
  var bubbles = [];
  var refilledOnce = false;
  var runs = 0;
  var keys = {};
  var pointer = null;

  function surfaceY() { return Math.max(82, viewH * 0.14); }

  function spawnWorld() {
    relics = [];
    hazards = [];
    var sy = surfaceY();
    for (var i = 0; i < 8; i++) {
      var depth = sy + 90 + Math.random() * (viewH - sy - 130);
      var val = depth > viewH * 0.72 ? 250 : depth > viewH * 0.45 ? 120 : 60;
      relics.push({ x: 50 + Math.random() * (viewW - 100), y: depth, val: val, r: 12 });
    }
    for (var j = 0; j < 5; j++) {
      var hy = sy + 110 + (j / 5) * (viewH - sy - 160);
      hazards.push({
        x: 60 + Math.random() * (viewW - 120),
        y: hy,
        vx: (Math.random() < 0.5 ? -1 : 1) * (65 + j * 14),
        r: 18,
        kind: j % 2 === 0 ? "jelly" : "shark"
      });
    }
  }

  function updateHud() {
    scoreVal.textContent = "$" + banked;
    bagVal.textContent = "$" + bag;
    if (banked > bestScore) { bestScore = banked; bestVal.textContent = "$" + bestScore; }
    airFill.style.width = Math.max(0, Math.floor(air)) + "%";
  }

  function startGame() {
    diver = { x: viewW * 0.5, y: surfaceY() + 10, r: 16, inv: 0 };
    banked = 0;
    bag = 0;
    air = 100;
    bubbles = [];
    refilledOnce = false;
    runs += 1;
    state = "playing";
    startOverlay.classList.add("hidden");
    overOverlay.classList.add("hidden");
    spawnWorld();
    updateHud();
  }

  function endGame() {
    state = "over";
    try { window.localStorage.setItem(BEST_KEY, String(bestScore)); } catch (e) {}
    fScore.textContent = "$" + banked;
    fBest.textContent = "$" + bestScore;
    refillBtn.classList.toggle("hidden", refilledOnce);
    overOverlay.classList.remove("hidden");
    tone(140, 0.35, "sawtooth", 0.13, 48);
  }

  playBtn.addEventListener("click", startGame);
  retryBtn.addEventListener("click", function () {
    if (runs % 3 === 0 && window.PlayDeskAds) window.PlayDeskAds.request("interstitial", "restart", startGame);
    else startGame();
  });
  refillBtn.addEventListener("click", function () {
    if (refilledOnce) return;
    var doRef = function () {
      refilledOnce = true;
      air = 100;
      diver.inv = 2.0;
      state = "playing";
      overOverlay.classList.add("hidden");
      updateHud();
    };
    if (window.PlayDeskAds) window.PlayDeskAds.request("rewarded", "oxygen", doRef);
    else doRef();
  });

  window.addEventListener("keydown", function (e) {
    keys[e.code] = true;
    if (e.code === "Space" && state === "start") { e.preventDefault(); startGame(); }
  });
  window.addEventListener("keyup", function (e) { keys[e.code] = false; });

  canvas.addEventListener("pointerdown", function (e) { pointer = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener("pointermove", function (e) { if (pointer) pointer = { x: e.clientX, y: e.clientY }; });
  window.addEventListener("pointerup", function () { pointer = null; });

  function update(dt) {
    if (state !== "playing") return;
    if (diver.inv > 0) diver.inv -= dt;

    var mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    var my = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    if (mx === 0 && my === 0 && pointer) {
      var d = Math.hypot(pointer.x - diver.x, pointer.y - diver.y);
      if (d > 10) { mx = (pointer.x - diver.x) / d; my = (pointer.y - diver.y) / d; }
    }
    var ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }

    var sy = surfaceY();
    var spd = Math.max(135, 225 - bag * 0.06);
    diver.x = Math.max(24, Math.min(viewW - 24, diver.x + mx * spd * dt));
    diver.y = Math.max(sy, Math.min(viewH - 26, diver.y + my * spd * dt));

    if (diver.y <= sy + 18) {
      air = Math.min(100, air + dt * 55);
      if (bag > 0) {
        banked += bag;
        bag = 0;
        tone(660, 0.16, "triangle", 0.11, 1046);
      }
    } else {
      var depthFactor = 1 + ((diver.y - sy) / (viewH - sy)) * 1.1;
      air -= dt * 4.5 * depthFactor;
      if (air <= 0) { air = 0; updateHud(); endGame(); return; }
    }

    if (Math.random() < 0.2) bubbles.push({ x: diver.x, y: diver.y - 10, vy: -55, r: 3 + Math.random() * 3 });
    for (var b = bubbles.length - 1; b >= 0; b--) {
      bubbles[b].y += bubbles[b].vy * dt;
      if (bubbles[b].y < sy) bubbles.splice(b, 1);
    }

    for (var r = relics.length - 1; r >= 0; r--) {
      if (Math.hypot(diver.x - relics[r].x, diver.y - relics[r].y) < diver.r + relics[r].r + 4) {
        bag += relics[r].val;
        relics.splice(r, 1);
        tone(587, 0.1, "sine", 0.1, 880);
      }
    }
    if (relics.length < 4) {
      var dep = sy + 100 + Math.random() * (viewH - sy - 140);
      relics.push({ x: 50 + Math.random() * (viewW - 100), y: dep, val: dep > viewH * 0.7 ? 250 : 120, r: 12 });
    }

    for (var h = 0; h < hazards.length; h++) {
      var hz = hazards[h];
      hz.x += hz.vx * dt;
      if (hz.x < 30 || hz.x > viewW - 30) hz.vx *= -1;
      if (diver.inv <= 0 && Math.hypot(diver.x - hz.x, diver.y - hz.y) < diver.r + hz.r) {
        air = Math.max(0, air - 28);
        diver.inv = 1.4;
        tone(170, 0.2, "sawtooth", 0.12, 70);
      }
    }

    updateHud();
  }

  function render(now) {
    var sy = surfaceY();

    /* Sky */
    ctx.fillStyle = "#082f49";
    ctx.fillRect(0, 0, viewW, sy);

    /* Ocean depth gradient */
    var og = ctx.createLinearGradient(0, sy, 0, viewH);
    og.addColorStop(0, "#0284c7");
    og.addColorStop(0.5, "#075985");
    og.addColorStop(1, "#081c30");
    ctx.fillStyle = og;
    ctx.fillRect(0, sy, viewW, viewH - sy);

    /* Surface boat */
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(viewW * 0.5 - 48, sy - 16, 96, 16);
    ctx.fillStyle = "#f43f5e";
    ctx.fillRect(viewW * 0.5 - 24, sy - 30, 48, 14);

    /* Relics */
    for (var r = 0; r < relics.length; r++) {
      var rl = relics[r];
      ctx.fillStyle = rl.val >= 250 ? "#fde047" : "#fb923c";
      ctx.beginPath();
      ctx.roundRect(rl.x - 11, rl.y - 9, 22, 18, 5);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    /* Hazards */
    for (var h = 0; h < hazards.length; h++) {
      var hz = hazards[h];
      if (hz.kind === "jelly") {
        ctx.fillStyle = "#e879f9";
        ctx.beginPath(); ctx.arc(hz.x, hz.y, hz.r, Math.PI, 0); ctx.fill();
        ctx.strokeStyle = "#f0abfc"; ctx.lineWidth = 2;
        for (var t = -1; t <= 1; t++) {
          ctx.beginPath(); ctx.moveTo(hz.x + t * 8, hz.y); ctx.lineTo(hz.x + t * 8 + Math.sin(now * 0.008 + t) * 5, hz.y + 18); ctx.stroke();
        }
      } else {
        ctx.fillStyle = "#64748b";
        ctx.beginPath(); ctx.ellipse(hz.x, hz.y, hz.r + 8, hz.r * 0.58, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#f43f5e";
        ctx.beginPath(); ctx.arc(hz.x + (hz.vx > 0 ? 12 : -12), hz.y - 2, 3, 0, Math.PI * 2); ctx.fill();
      }
    }

    /* Bubbles */
    ctx.strokeStyle = "rgba(224, 242, 254, 0.7)";
    ctx.lineWidth = 1.5;
    for (var b = 0; b < bubbles.length; b++) {
      ctx.beginPath(); ctx.arc(bubbles[b].x, bubbles[b].y, bubbles[b].r, 0, Math.PI * 2); ctx.stroke();
    }

    /* Diver */
    ctx.fillStyle = "#fde047";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(diver.x, diver.y, diver.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(diver.x - 8, diver.y - 6, 16, 8);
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
    spawnWorld();
    state = "playing";
    startOverlay.classList.add("hidden");
    overOverlay.classList.add("hidden");
    banked = 1480;
    bag = 370;
    air = 68;
    diver = { x: viewW * 0.48, y: viewH * 0.56, r: 16, inv: 0 };
    bubbles = [{ x: diver.x - 6, y: diver.y - 30, r: 4 }, { x: diver.x + 8, y: diver.y - 58, r: 6 }, { x: diver.x - 2, y: diver.y - 95, r: 5 }];
    updateHud();
    requestAnimationFrame(loop);
  } else {
    spawnWorld();
    requestAnimationFrame(loop);
  }
})();
