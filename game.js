(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var scoreVal = document.getElementById("scoreVal");
  var streakVal = document.getElementById("streakVal");
  var timeVal = document.getElementById("timeVal");
  var muteBtn = document.getElementById("muteBtn");
  var startOverlay = document.getElementById("startOverlay");
  var overOverlay = document.getElementById("overOverlay");
  var playBtn = document.getElementById("playBtn");
  var retryBtn = document.getElementById("retryBtn");
  var overtimeBtn = document.getElementById("overtimeBtn");
  var fScore = document.getElementById("fScore");
  var fServed = document.getElementById("fServed");
  var fBest = document.getElementById("fBest");
  var itemBtns = document.querySelectorAll(".item-btn");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var ITEMS = [
    { name: "ESPRESSO", icon: "☕", col: "#b45309" },
    { name: "MATCHA", icon: "🍵", col: "#16a34a" },
    { name: "FRAPPE", icon: "🧋", col: "#a855f7" },
    { name: "PASTRY", icon: "🥐", col: "#d97706" },
    { name: "CAKE", icon: "🍰", col: "#ec4899" }
  ];
  var SHIRTS = ["#38bdf8", "#f472b6", "#34d399", "#fbbf24", "#a78bfa"];

  var BEST_KEY = "cafe_rush_best_v1";
  var bestScore = 0;
  try { bestScore = parseInt(window.localStorage.getItem(BEST_KEY) || "0", 10) || 0; } catch (e) {}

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

  var viewW = 1280;
  var viewH = 500;
  function resize() {
    var rect = canvas.parentElement.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = Math.max(200, rect.width);
    viewH = Math.max(150, rect.height);
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  var state = "start";
  var slots = [null, null, null, null];
  var score = 0;
  var served = 0;
  var streak = 1;
  var timeLeft = 60;
  var spawnCd = 0;
  var floaters = [];
  var overtimeUsed = false;
  var runs = 0;

  function spawnGuest() {
    var empty = [];
    for (var i = 0; i < 4; i++) if (!slots[i]) empty.push(i);
    if (!empty.length) return;
    var s = empty[Math.floor(Math.random() * empty.length)];
    var count = Math.random() < 0.45 ? 2 : 1;
    var order = [];
    for (var k = 0; k < count; k++) order.push(Math.floor(Math.random() * ITEMS.length));
    slots[s] = {
      order: order,
      maxTime: 10 + count * 3.5,
      time: 10 + count * 3.5,
      shirt: SHIRTS[Math.floor(Math.random() * SHIRTS.length)]
    };
  }

  function updateHud() {
    scoreVal.textContent = "$" + score;
    streakVal.textContent = "x" + streak;
    timeVal.textContent = Math.ceil(timeLeft) + "s";
  }

  function startGame() {
    slots = [null, null, null, null];
    score = 0;
    served = 0;
    streak = 1;
    timeLeft = 60;
    spawnCd = 0.4;
    floaters = [];
    overtimeUsed = false;
    runs += 1;
    state = "playing";
    startOverlay.classList.add("hidden");
    overOverlay.classList.add("hidden");
    spawnGuest();
    spawnGuest();
    updateHud();
  }

  function finishShift() {
    state = "over";
    if (score > bestScore) {
      bestScore = score;
      try { window.localStorage.setItem(BEST_KEY, String(bestScore)); } catch (e) {}
    }
    fScore.textContent = "$" + score;
    fServed.textContent = String(served);
    fBest.textContent = "$" + bestScore;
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
      updateHud();
    };
    if (window.PlayDeskAds) window.PlayDeskAds.request("rewarded", "overtime", doExt);
    else doExt();
  });

  function serveItem(itemIdx) {
    if (state !== "playing") return;
    /* Find most urgent guest needing itemIdx */
    var bestSlot = -1;
    var lowestTime = Infinity;
    for (var i = 0; i < 4; i++) {
      var g = slots[i];
      if (!g) continue;
      if (g.order.indexOf(itemIdx) !== -1 && g.time < lowestTime) {
        lowestTime = g.time;
        bestSlot = i;
      }
    }
    if (bestSlot === -1) {
      streak = 1;
      tone(170, 0.14, "sawtooth", 0.08, 110);
      updateHud();
      return;
    }

    var guest = slots[bestSlot];
    var pos = guest.order.indexOf(itemIdx);
    guest.order.splice(pos, 1);
    var gx = ((bestSlot + 0.5) / 4) * viewW;

    if (guest.order.length === 0) {
      var tip = 15 * streak;
      score += tip;
      served += 1;
      streak = Math.min(6, streak + 1);
      floaters.push({ x: gx, y: viewH * 0.42, text: "+$" + tip, life: 1.0, col: "#fde047" });
      slots[bestSlot] = null;
      tone(587, 0.12, "sine", 0.1, 880);
    } else {
      tone(460, 0.08, "triangle", 0.08, 620);
    }
    updateHud();
  }

  for (var b = 0; b < itemBtns.length; b++) {
    (function (btn) {
      btn.addEventListener("click", function () {
        serveItem(parseInt(btn.getAttribute("data-item"), 10));
      });
    })(itemBtns[b]);
  }

  window.addEventListener("keydown", function (e) {
    if (e.code === "Space" && state === "start") { e.preventDefault(); startGame(); return; }
    var n = parseInt(e.key, 10);
    if (n >= 1 && n <= 5) serveItem(n - 1);
  });

  function update(dt) {
    for (var f = floaters.length - 1; f >= 0; f--) {
      floaters[f].y -= 36 * dt;
      floaters[f].life -= dt;
      if (floaters[f].life <= 0) floaters.splice(f, 1);
    }
    if (state !== "playing") return;

    timeLeft -= dt;
    if (timeLeft <= 0) { timeLeft = 0; finishShift(); return; }

    spawnCd -= dt;
    if (spawnCd <= 0) {
      spawnGuest();
      spawnCd = Math.max(1.2, 2.7 - served * 0.04);
    }

    for (var i = 0; i < 4; i++) {
      var g = slots[i];
      if (!g) continue;
      g.time -= dt;
      if (g.time <= 0) {
        slots[i] = null;
        streak = 1;
        tone(150, 0.2, "sawtooth", 0.09, 80);
      }
    }
    updateHud();
  }

  function render() {
    var bg = ctx.createLinearGradient(0, 0, 0, viewH);
    bg.addColorStop(0, "#241712");
    bg.addColorStop(1, "#170f0c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, viewW, viewH);

    /* Warm cafe awning stripes */
    var sw = viewW / 12;
    for (var s = 0; s < 12; s++) {
      ctx.fillStyle = s % 2 === 0 ? "#7c2d12" : "#451a03";
      ctx.fillRect(s * sw, 0, sw + 1, 22);
    }

    /* Wood counter shelf */
    ctx.fillStyle = "#3f261b";
    ctx.fillRect(0, viewH * 0.78, viewW, viewH * 0.22);
    ctx.fillStyle = "#78350f";
    ctx.fillRect(0, viewH * 0.78, viewW, 6);

    /* Guests */
    for (var i = 0; i < 4; i++) {
      var g = slots[i];
      if (!g) continue;
      var cx = ((i + 0.5) / 4) * viewW;
      var cy = viewH * 0.62;
      var r = Math.min(viewW * 0.06, viewH * 0.14);

      /* Shoulders */
      ctx.fillStyle = g.shirt;
      ctx.beginPath();
      ctx.roundRect(cx - r * 1.1, cy + r * 0.35, r * 2.2, r * 1.2, 16);
      ctx.fill();

      /* Head */
      ctx.fillStyle = "#fde68a";
      ctx.beginPath(); ctx.arc(cx, cy - r * 0.15, r * 0.72, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#1c1917";
      ctx.beginPath(); ctx.arc(cx - r * 0.24, cy - r * 0.2, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + r * 0.24, cy - r * 0.2, 3.5, 0, Math.PI * 2); ctx.fill();

      /* Order bubble */
      var bw = Math.max(84, g.order.length * 46 + 22);
      var bh = 54;
      var bx = cx - bw * 0.5;
      var by = cy - r * 1.15 - bh;
      ctx.fillStyle = "rgba(255, 251, 235, 0.96)";
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 14);
      ctx.fill();
      ctx.stroke();

      ctx.font = "28px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (var k = 0; k < g.order.length; k++) {
        var ix = bx + (bw / (g.order.length + 1)) * (k + 1);
        ctx.fillText(ITEMS[g.order[k]].icon, ix, by + bh * 0.5);
      }

      /* Patience bar */
      var pct = Math.max(0, g.time / g.maxTime);
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(bx, by - 12, bw, 7);
      ctx.fillStyle = pct > 0.45 ? "#22c55e" : pct > 0.22 ? "#facc15" : "#ef4444";
      ctx.fillRect(bx, by - 12, bw * pct, 7);
    }

    /* Floaters */
    ctx.font = "900 22px system-ui, sans-serif";
    ctx.textAlign = "center";
    for (var f = 0; f < floaters.length; f++) {
      ctx.globalAlpha = Math.min(1, floaters[f].life);
      ctx.fillStyle = floaters[f].col;
      ctx.fillText(floaters[f].text, floaters[f].x, floaters[f].y);
    }
    ctx.globalAlpha = 1;
  }

  var last = performance.now();
  function loop(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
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
    score = 435;
    streak = 5;
    timeLeft = 38;
    slots = [
      { order: [0, 3], maxTime: 16, time: 13, shirt: "#38bdf8" },
      { order: [2], maxTime: 13, time: 9, shirt: "#f472b6" },
      { order: [1, 4], maxTime: 16, time: 14, shirt: "#34d399" },
      { order: [4], maxTime: 13, time: 6, shirt: "#a78bfa" }
    ];
    floaters.push({ x: viewW * 0.38, y: viewH * 0.3, text: "+$75", life: 1, col: "#fde047" });
    updateHud();
    requestAnimationFrame(loop);
  } else {
    requestAnimationFrame(loop);
  }
})();
