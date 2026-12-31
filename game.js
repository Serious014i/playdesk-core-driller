(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var scoreVal = document.getElementById("scoreVal");
  var arrowVal = document.getElementById("arrowVal");
  var bestVal = document.getElementById("bestVal");
  var windPill = document.getElementById("windPill");
  var muteBtn = document.getElementById("muteBtn");
  var banner = document.getElementById("banner");
  var startOverlay = document.getElementById("startOverlay");
  var overOverlay = document.getElementById("overOverlay");
  var playBtn = document.getElementById("playBtn");
  var retryBtn = document.getElementById("retryBtn");
  var fScore = document.getElementById("fScore");
  var fBest = document.getElementById("fBest");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var BEST_KEY = "archery_wind_best_v1";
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
  var arrowsLeft = 10;
  var windX = 0;
  var windY = 0;
  var drawing = false;
  var aim = { x: 640, y: 360 };
  var swayT = 0;
  var pins = [];
  var bannerTimer = 0;
  var runs = 0;

  function showBanner(msg) {
    banner.textContent = msg;
    banner.classList.remove("hidden");
    bannerTimer = 1.25;
  }

  function rollWind() {
    windX = (Math.random() - 0.5) * 110;
    windY = (Math.random() - 0.5) * 60;
    var speed = Math.hypot(windX, windY) / 14;
    var arrow = windX >= 0 ? "→" : "←";
    windPill.textContent = "WIND " + speed.toFixed(1) + " " + arrow;
  }

  function updateHud() {
    scoreVal.textContent = String(score);
    arrowVal.textContent = String(arrowsLeft);
    if (score > bestScore) { bestScore = score; bestVal.textContent = String(bestScore); }
  }

  function startGame() {
    score = 0;
    arrowsLeft = 10;
    pins = [];
    drawing = false;
    runs += 1;
    state = "playing";
    startOverlay.classList.add("hidden");
    overOverlay.classList.add("hidden");
    rollWind();
    updateHud();
  }

  function finishGame() {
    state = "over";
    try { window.localStorage.setItem(BEST_KEY, String(bestScore)); } catch (e) {}
    fScore.textContent = score + " / 100";
    fBest.textContent = String(bestScore);
    overOverlay.classList.remove("hidden");
  }

  playBtn.addEventListener("click", startGame);
  retryBtn.addEventListener("click", function () {
    if (runs % 2 === 0 && window.PlayDeskAds) window.PlayDeskAds.request("interstitial", "restart", startGame);
    else startGame();
  });

  function sightPos() {
    var rad = Math.min(viewW, viewH) * 0.045;
    return {
      x: aim.x + Math.sin(swayT * 2.3) * rad,
      y: aim.y + Math.cos(swayT * 1.7) * rad * 0.85
    };
  }

  function looseArrow() {
    if (!drawing || state !== "playing") return;
    drawing = false;
    var sp = sightPos();
    var hitX = sp.x + windX;
    var hitY = sp.y + windY;
    var cx = viewW * 0.5;
    var cy = viewH * 0.52;
    var maxR = Math.min(viewW, viewH) * 0.34;
    var d = Math.hypot(hitX - cx, hitY - cy);
    var ring = Math.max(0, 10 - Math.floor((d / maxR) * 10));

    pins.push({ dx: hitX - cx, dy: hitY - cy });
    score += ring;
    arrowsLeft -= 1;

    if (ring === 10) {
      showBanner("BULLSEYE! +10");
      tone(784, 0.2, "sine", 0.12, 1046);
    } else if (ring >= 7) {
      showBanner("GREAT SHOT! +" + ring);
      tone(587, 0.14, "triangle", 0.1, 784);
    } else if (ring > 0) {
      showBanner("+" + ring + " PTS");
      tone(340, 0.12, "triangle", 0.08, 280);
    } else {
      showBanner("MISS");
      tone(160, 0.2, "sawtooth", 0.09, 90);
    }

    updateHud();
    if (arrowsLeft <= 0) setTimeout(finishGame, 700);
    else rollWind();
  }

  canvas.addEventListener("pointerdown", function (e) {
    if (state !== "playing") return;
    var r = canvas.getBoundingClientRect();
    aim.x = e.clientX - r.left;
    aim.y = e.clientY - r.top;
    drawing = true;
    tone(240, 0.08, "sine", 0.06, 360);
  });
  canvas.addEventListener("pointermove", function (e) {
    var r = canvas.getBoundingClientRect();
    aim.x = e.clientX - r.left;
    aim.y = e.clientY - r.top;
  });
  window.addEventListener("pointerup", looseArrow);

  function render() {
    /* Forest range backdrop */
    var bg = ctx.createLinearGradient(0, 0, 0, viewH);
    bg.addColorStop(0, "#0b2421");
    bg.addColorStop(0.55, "#113830");
    bg.addColorStop(1, "#081b17");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, viewW, viewH);

    var cx = viewW * 0.5;
    var cy = viewH * 0.52;
    var maxR = Math.min(viewW, viewH) * 0.34;

    /* Target rings */
    var colors = ["#f8fafc", "#f8fafc", "#1e293b", "#1e293b", "#38bdf8", "#38bdf8", "#f43f5e", "#f43f5e", "#facc15", "#fde047"];
    for (var i = 0; i < 10; i++) {
      var r = maxR * (1 - i / 10);
      ctx.fillStyle = colors[i];
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.25)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    /* Wind compass indicator on left */
    var wx = Math.max(70, viewW * 0.14);
    var wy = viewH * 0.52;
    ctx.strokeStyle = "rgba(250, 204, 21, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(wx, wy, 38, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.lineTo(wx + windX * 0.55, wy + windY * 0.55);
    ctx.stroke();
    ctx.fillStyle = "#fde047";
    ctx.font = "800 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("WIND", wx, wy + 54);

    /* Landed arrows */
    for (var p = 0; p < pins.length; p++) {
      var ax = cx + pins[p].dx;
      var ay = cy + pins[p].dy;
      ctx.fillStyle = "#0f172a";
      ctx.beginPath(); ctx.arc(ax, ay, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#34d399";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + 12, ay - 16); ctx.stroke();
    }

    /* Active Bow Sight */
    if (drawing && state === "playing") {
      var sp = sightPos();
      ctx.strokeStyle = "#34d399";
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(sp.x, sp.y, 22, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sp.x - 30, sp.y); ctx.lineTo(sp.x + 30, sp.y);
      ctx.moveTo(sp.x, sp.y - 30); ctx.lineTo(sp.x, sp.y + 30);
      ctx.stroke();
    }
  }

  var last = performance.now();
  function loop(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    swayT += dt;
    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) banner.classList.add("hidden");
    }
    render();
    requestAnimationFrame(loop);
  }

  if (THUMB_MODE) {
    resize();
    state = "playing";
    startOverlay.classList.add("hidden");
    overOverlay.classList.add("hidden");
    score = 48;
    arrowsLeft = 5;
    windX = 42;
    windY = -14;
    windPill.textContent = "WIND 3.2 →";
    pins = [{ dx: -6, dy: 4 }, { dx: 12, dy: -8 }, { dx: 2, dy: 14 }, { dx: -18, dy: -12 }, { dx: 4, dy: -2 }];
    drawing = true;
    aim = { x: viewW * 0.5 - 38, y: viewH * 0.52 + 12 };
    updateHud();
    requestAnimationFrame(loop);
  } else {
    rollWind();
    requestAnimationFrame(loop);
  }
})();
