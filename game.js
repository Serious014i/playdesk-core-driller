(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var waveVal = document.getElementById("waveVal");
  var koVal = document.getElementById("koVal");
  var bestVal = document.getElementById("bestVal");
  var muteBtn = document.getElementById("muteBtn");
  var startOverlay = document.getElementById("startOverlay");
  var overOverlay = document.getElementById("overOverlay");
  var playBtn = document.getElementById("playBtn");
  var retryBtn = document.getElementById("retryBtn");
  var reviveBtn = document.getElementById("reviveBtn");
  var fWave = document.getElementById("fWave");
  var fKo = document.getElementById("fKo");
  var fBest = document.getElementById("fBest");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var BEST_KEY = "bumper_arena_best_v1";
  var bestKo = 0;
  try { bestKo = parseInt(window.localStorage.getItem(BEST_KEY) || "0", 10) || 0; } catch (e) {}
  bestVal.textContent = String(bestKo);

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
  var wave = 1;
  var ko = 0;
  var arenaR = 260;
  var player = { x: 0, y: 0, vx: 0, vy: 0, r: 22, boostCd: 0 };
  var rivals = [];
  var sparks = [];
  var shake = 0;
  var revivedOnce = false;
  var runs = 0;
  var keys = {};
  var pointer = null;

  var RIVAL_COLS = ["#fb7185", "#facc15", "#c084fc", "#fb923c", "#34d399"];

  function spawnSparks(x, y, col, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var s = 60 + Math.random() * 190;
      sparks.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35, max: 0.35, col: col });
    }
  }

  function spawnWave(w) {
    wave = w;
    arenaR = Math.min(viewW, viewH) * 0.4;
    rivals = [];
    var count = Math.min(7, 2 + w);
    for (var i = 0; i < count; i++) {
      var a = (i / count) * Math.PI * 2;
      var dist = arenaR * 0.62;
      rivals.push({
        x: Math.cos(a) * dist,
        y: Math.sin(a) * dist,
        vx: 0, vy: 0,
        r: i === 0 && w >= 3 ? 28 : 21,
        col: RIVAL_COLS[i % RIVAL_COLS.length],
        spd: 175 + w * 14
      });
    }
    updateHud();
  }

  function updateHud() {
    waveVal.textContent = String(wave);
    koVal.textContent = String(ko);
    if (ko > bestKo) { bestKo = ko; bestVal.textContent = String(bestKo); }
  }

  function startGame() {
    player = { x: 0, y: 0, vx: 0, vy: 0, r: 22, boostCd: 0 };
    ko = 0;
    sparks = [];
    revivedOnce = false;
    runs += 1;
    state = "playing";
    startOverlay.classList.add("hidden");
    overOverlay.classList.add("hidden");
    spawnWave(1);
  }

  function ringOut() {
    state = "over";
    try { window.localStorage.setItem(BEST_KEY, String(bestKo)); } catch (e) {}
    fWave.textContent = String(wave);
    fKo.textContent = String(ko);
    fBest.textContent = String(bestKo);
    reviveBtn.classList.toggle("hidden", revivedOnce);
    overOverlay.classList.remove("hidden");
    tone(140, 0.34, "sawtooth", 0.14, 48);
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
      player.x = 0; player.y = 0; player.vx = 0; player.vy = 0;
      state = "playing";
      overOverlay.classList.add("hidden");
    };
    if (window.PlayDeskAds) window.PlayDeskAds.request("rewarded", "revive", doRev);
    else doRev();
  });

  function boostRam() {
    if (state !== "playing" || player.boostCd > 0) return;
    var spd = Math.hypot(player.vx, player.vy);
    var ang = spd > 15 ? Math.atan2(player.vy, player.vx) : 0;
    player.vx += Math.cos(ang) * 340;
    player.vy += Math.sin(ang) * 340;
    player.boostCd = 0.9;
    spawnSparks(player.x, player.y, "#22d3ee", 12);
    tone(480, 0.12, "triangle", 0.1, 880);
  }

  window.addEventListener("keydown", function (e) {
    keys[e.code] = true;
    if (e.code === "Space") {
      e.preventDefault();
      if (state === "start") startGame();
      else boostRam();
    }
  });
  window.addEventListener("keyup", function (e) { keys[e.code] = false; });

  canvas.addEventListener("pointerdown", function (e) { pointer = { x: e.clientX - viewW * 0.5, y: e.clientY - viewH * 0.5 }; });
  canvas.addEventListener("pointermove", function (e) { if (pointer) pointer = { x: e.clientX - viewW * 0.5, y: e.clientY - viewH * 0.5 }; });
  window.addEventListener("pointerup", function () { pointer = null; });

  function collidePair(a, b, aHeavy) {
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var d = Math.hypot(dx, dy);
    if (d < a.r + b.r && d > 0.001) {
      var nx = dx / d;
      var ny = dy / d;
      var overlap = a.r + b.r - d;
      a.x -= nx * overlap * 0.5; a.y -= ny * overlap * 0.5;
      b.x += nx * overlap * 0.5; b.y += ny * overlap * 0.5;

      var relVx = b.vx - a.vx;
      var relVy = b.vy - a.vy;
      var vn = relVx * nx + relVy * ny;
      if (vn < 0) {
        var imp = -vn * 1.45 + 115;
        a.vx -= nx * imp * (aHeavy ? 0.65 : 1);
        a.vy -= ny * imp * (aHeavy ? 0.65 : 1);
        b.vx += nx * imp * (aHeavy ? 1.35 : 1);
        b.vy += ny * imp * (aHeavy ? 1.35 : 1);
        shake = Math.max(shake, 6);
        spawnSparks((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, "#fde047", 10);
        tone(260, 0.09, "square", 0.08, 130);
      }
    }
  }

  function update(dt) {
    if (shake > 0) shake = Math.max(0, shake - dt * 26);
    for (var s = sparks.length - 1; s >= 0; s--) {
      sparks[s].x += sparks[s].vx * dt;
      sparks[s].y += sparks[s].vy * dt;
      sparks[s].life -= dt;
      if (sparks[s].life <= 0) sparks.splice(s, 1);
    }
    if (state !== "playing") return;

    arenaR = Math.max(Math.min(viewW, viewH) * 0.22, arenaR - dt * 5.5);
    if (player.boostCd > 0) player.boostCd -= dt;

    var ax = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    var ay = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    if (ax === 0 && ay === 0 && pointer) {
      var pd = Math.hypot(pointer.x - player.x, pointer.y - player.y);
      if (pd > 10) { ax = (pointer.x - player.x) / pd; ay = (pointer.y - player.y) / pd; }
    }
    var al = Math.hypot(ax, ay);
    if (al > 1) { ax /= al; ay /= al; }

    player.vx = (player.vx + ax * 680 * dt) * Math.pow(0.24, dt);
    player.vy = (player.vy + ay * 680 * dt) * Math.pow(0.24, dt);
    player.x += player.vx * dt;
    player.y += player.vy * dt;

    for (var i = 0; i < rivals.length; i++) {
      var rv = rivals[i];
      var ang = Math.atan2(player.y - rv.y, player.x - rv.x);
      rv.vx = (rv.vx + Math.cos(ang) * rv.spd * 2.4 * dt) * Math.pow(0.32, dt);
      rv.vy = (rv.vy + Math.sin(ang) * rv.spd * 2.4 * dt) * Math.pow(0.32, dt);
      rv.x += rv.vx * dt;
      rv.y += rv.vy * dt;
      collidePair(player, rv, player.boostCd > 0.55);
    }

    for (var a = 0; a < rivals.length; a++) {
      for (var b = a + 1; b < rivals.length; b++) collidePair(rivals[a], rivals[b], false);
    }

    for (var r = rivals.length - 1; r >= 0; r--) {
      if (Math.hypot(rivals[r].x, rivals[r].y) > arenaR + 12) {
        ko += 1;
        spawnSparks(rivals[r].x, rivals[r].y, rivals[r].col, 18);
        tone(560, 0.14, "sine", 0.1, 880);
        rivals.splice(r, 1);
        updateHud();
      }
    }

    if (Math.hypot(player.x, player.y) > arenaR + 14) {
      ringOut();
      return;
    }

    if (rivals.length === 0) {
      spawnWave(wave + 1);
    }
  }

  function render() {
    ctx.fillStyle = "#060512";
    ctx.fillRect(0, 0, viewW, viewH);

    ctx.save();
    var sx = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    var sy = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    ctx.translate(viewW * 0.5 + sx, viewH * 0.52 + sy);

    /* Plasma platform */
    var ag = ctx.createRadialGradient(0, 0, 20, 0, 0, arenaR);
    ag.addColorStop(0, "#151a38");
    ag.addColorStop(0.85, "#11102a");
    ag.addColorStop(1, "#3b0d32");
    ctx.fillStyle = ag;
    ctx.beginPath(); ctx.arc(0, 0, arenaR, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#f43f5e";
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.strokeStyle = "rgba(56, 189, 248, 0.2)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, arenaR * 0.55, 0, Math.PI * 2); ctx.stroke();

    /* Rivals */
    for (var i = 0; i < rivals.length; i++) {
      var rv = rivals[i];
      ctx.fillStyle = rv.col;
      ctx.beginPath(); ctx.arc(rv.x, rv.y, rv.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    /* Player */
    ctx.fillStyle = "#22d3ee";
    ctx.beginPath(); ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3.5;
    ctx.stroke();

    /* Sparks */
    for (var s = 0; s < sparks.length; s++) {
      ctx.globalAlpha = Math.max(0, sparks[s].life / sparks[s].max);
      ctx.fillStyle = sparks[s].col;
      ctx.beginPath(); ctx.arc(sparks[s].x, sparks[s].y, 3.5, 0, Math.PI * 2); ctx.fill();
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
    arenaR = Math.min(viewW, viewH) * 0.39;
    wave = 4;
    ko = 17;
    player = { x: -42, y: 18, r: 24 };
    rivals = [
      { x: 18, y: -12, r: 22, col: "#fb7185" },
      { x: 130, y: 85, r: 26, col: "#facc15" },
      { x: -135, y: -95, r: 21, col: "#c084fc" },
      { x: 120, y: -115, r: 21, col: "#34d399" }
    ];
    spawnSparks(-12, 4, "#fde047", 18);
    updateHud();
    requestAnimationFrame(loop);
  } else {
    arenaR = Math.min(viewW, viewH) * 0.4;
    requestAnimationFrame(loop);
  }
})();
