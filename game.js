(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var scoreVal = document.getElementById("scoreVal");
  var gateVal = document.getElementById("gateVal");
  var comboVal = document.getElementById("comboVal");
  var hpVal = document.getElementById("hpVal");
  var muteBtn = document.getElementById("muteBtn");
  var startOverlay = document.getElementById("startOverlay");
  var overOverlay = document.getElementById("overOverlay");
  var playBtn = document.getElementById("playBtn");
  var retryBtn = document.getElementById("retryBtn");
  var reviveBtn = document.getElementById("reviveBtn");
  var fScore = document.getElementById("fScore");
  var fGates = document.getElementById("fGates");
  var fBest = document.getElementById("fBest");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var BEST_KEY = "hydro_slalom_best_v1";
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
  var boat = { x: 0, vx: 0, hp: 3, inv: 0, tilt: 0 };
  var score = 0;
  var gatesCleared = 0;
  var combo = 1;
  var speed = 290;
  var scrollY = 0;
  var gates = [];
  var rocks = [];
  var wakes = [];
  var nextSpawnY = -120;
  var revivedOnce = false;
  var runs = 0;
  var keys = {};
  var pointerX = null;

  function riverBounds() {
    var rw = Math.min(viewW * 0.78, 720);
    return { left: (viewW - rw) * 0.5, right: (viewW + rw) * 0.5, w: rw };
  }

  function spawnRow(yPos) {
    var rb = riverBounds();
    var gw = Math.max(115, rb.w * 0.25);
    var gx = rb.left + 35 + Math.random() * (rb.w - gw - 70);
    gates.push({ x: gx, y: yPos, w: gw, cleared: false, missed: false });

    if (Math.random() < 0.75) {
      var rx = gx > viewW * 0.5 ? rb.left + 40 + Math.random() * (gx - rb.left - 70) : gx + gw + 40 + Math.random() * (rb.right - (gx + gw) - 70);
      if (rx > rb.left + 25 && rx < rb.right - 25) {
        rocks.push({ x: rx, y: yPos - 90 + Math.random() * 180, r: 22 + Math.random() * 10 });
      }
    }
  }

  function resetRun() {
    boat = { x: viewW * 0.5, vx: 0, hp: 3, inv: 1.2, tilt: 0 };
    score = 0;
    gatesCleared = 0;
    combo = 1;
    speed = 290;
    gates = [];
    rocks = [];
    wakes = [];
    revivedOnce = false;
    for (var i = 0; i < 4; i++) spawnRow(120 - i * 240);
    nextSpawnY = -80;
    updateHud();
  }

  function updateHud() {
    scoreVal.textContent = String(Math.floor(score));
    gateVal.textContent = String(gatesCleared);
    comboVal.textContent = "x" + combo;
    var h = "";
    for (var i = 0; i < boat.hp; i++) h += "♥";
    hpVal.textContent = h || "—";
  }

  function startGame() {
    resetRun();
    state = "playing";
    runs += 1;
    startOverlay.classList.add("hidden");
    overOverlay.classList.add("hidden");
  }

  function endGame() {
    state = "over";
    if (Math.floor(score) > bestScore) {
      bestScore = Math.floor(score);
      try { window.localStorage.setItem(BEST_KEY, String(bestScore)); } catch (e) {}
    }
    fScore.textContent = String(Math.floor(score));
    fGates.textContent = String(gatesCleared);
    fBest.textContent = String(bestScore);
    reviveBtn.classList.toggle("hidden", revivedOnce);
    overOverlay.classList.remove("hidden");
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
      boat.hp = 2;
      boat.inv = 2.0;
      state = "playing";
      overOverlay.classList.add("hidden");
      updateHud();
    };
    if (window.PlayDeskAds) window.PlayDeskAds.request("rewarded", "revive", doRev);
    else doRev();
  });

  window.addEventListener("keydown", function (e) {
    keys[e.code] = true;
    if (e.code === "Space" && state === "start") { e.preventDefault(); startGame(); }
  });
  window.addEventListener("keyup", function (e) { keys[e.code] = false; });

  canvas.addEventListener("pointerdown", function (e) { pointerX = e.clientX; });
  canvas.addEventListener("pointermove", function (e) { if (pointerX !== null) pointerX = e.clientX; });
  window.addEventListener("pointerup", function () { pointerX = null; });

  function update(dt) {
    if (state !== "playing") return;

    var turbo = !!keys.Space;
    var targetSpd = (turbo ? 460 : 300) + Math.min(180, gatesCleared * 4);
    speed += (targetSpd - speed) * Math.min(1, dt * 4);
    scrollY = (scrollY + speed * dt) % 60;
    score += speed * dt * 0.08;

    if (boat.inv > 0) boat.inv -= dt;

    var steer = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
    if (pointerX !== null) {
      var diff = pointerX - boat.x;
      if (Math.abs(diff) > 10) steer = Math.max(-1, Math.min(1, diff / 90));
    }

    boat.vx += (steer * 420 - boat.vx) * Math.min(1, dt * 9);
    boat.x += boat.vx * dt;
    boat.tilt = boat.vx / 480;

    var rb = riverBounds();
    boat.x = Math.max(rb.left + 22, Math.min(rb.right - 22, boat.x));

    var boatY = viewH * 0.76;
    wakes.push({ x: boat.x, y: boatY + 24, r: 8, life: 0.6 });
    for (var w = wakes.length - 1; w >= 0; w--) {
      wakes[w].y += speed * dt * 0.85;
      wakes[w].r += 42 * dt;
      wakes[w].life -= dt;
      if (wakes[w].life <= 0) wakes.splice(w, 1);
    }

    nextSpawnY += speed * dt;
    if (nextSpawnY >= 240) {
      nextSpawnY = 0;
      spawnRow(-60);
    }

    for (var g = gates.length - 1; g >= 0; g--) {
      var gt = gates[g];
      gt.y += speed * dt;
      if (!gt.cleared && !gt.missed && gt.y >= boatY - 8) {
        if (boat.x >= gt.x && boat.x <= gt.x + gt.w) {
          gt.cleared = true;
          gatesCleared += 1;
          combo = Math.min(8, combo + 1);
          score += 100 * combo;
          tone(520 + combo * 55, 0.12, "sine", 0.1, 820 + combo * 60);
        } else {
          gt.missed = true;
          combo = 1;
          tone(220, 0.12, "triangle", 0.07, 160);
        }
      }
      if (gt.y > viewH + 60) gates.splice(g, 1);
    }

    for (var r = rocks.length - 1; r >= 0; r--) {
      var rk = rocks[r];
      rk.y += speed * dt;
      if (boat.inv <= 0 && Math.hypot(boat.x - rk.x, boatY - rk.y) < rk.r + 16) {
        boat.hp -= 1;
        boat.inv = 1.6;
        combo = 1;
        rocks.splice(r, 1);
        tone(130, 0.3, "sawtooth", 0.14, 45);
        if (boat.hp <= 0) { updateHud(); endGame(); return; }
        continue;
      }
      if (rk.y > viewH + 60) rocks.splice(r, 1);
    }

    updateHud();
  }

  function render() {
    var rb = riverBounds();

    /* Canyon banks */
    ctx.fillStyle = "#081c2e";
    ctx.fillRect(0, 0, viewW, viewH);

    /* River channel */
    var wg = ctx.createLinearGradient(rb.left, 0, rb.right, 0);
    wg.addColorStop(0, "#0c4a6e");
    wg.addColorStop(0.5, "#0284c7");
    wg.addColorStop(1, "#0c4a6e");
    ctx.fillStyle = wg;
    ctx.fillRect(rb.left, 0, rb.w, viewH);

    /* Water flow lines */
    ctx.strokeStyle = "rgba(186, 230, 253, 0.18)";
    ctx.lineWidth = 2;
    for (var ly = scrollY - 60; ly < viewH + 60; ly += 60) {
      ctx.beginPath();
      ctx.moveTo(rb.left + 30, ly); ctx.lineTo(rb.left + 30, ly + 26);
      ctx.moveTo(rb.right - 30, ly + 20); ctx.lineTo(rb.right - 30, ly + 46);
      ctx.stroke();
    }

    /* Bank foam borders */
    ctx.strokeStyle = "#7dd3fc";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(rb.left, 0); ctx.lineTo(rb.left, viewH);
    ctx.moveTo(rb.right, 0); ctx.lineTo(rb.right, viewH);
    ctx.stroke();

    /* Wakes */
    for (var w = 0; w < wakes.length; w++) {
      ctx.strokeStyle = "rgba(224, 242, 254, " + (wakes[w].life * 0.7) + ")";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(wakes[w].x, wakes[w].y, wakes[w].r, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    }

    /* Gates */
    for (var g = 0; g < gates.length; g++) {
      var gt = gates[g];
      var col = gt.cleared ? "#4ade80" : gt.missed ? "#fb7185" : "#fde047";
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.moveTo(gt.x, gt.y); ctx.lineTo(gt.x + gt.w, gt.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(gt.x, gt.y, 9, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(gt.x + gt.w, gt.y, 9, 0, Math.PI * 2); ctx.fill();
    }

    /* Rocks */
    for (var r = 0; r < rocks.length; r++) {
      var rk = rocks[r];
      ctx.fillStyle = "#1e293b";
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(rk.x, rk.y, rk.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    /* Speedboat */
    var by = viewH * 0.76;
    ctx.save();
    ctx.translate(boat.x, by);
    ctx.rotate(boat.tilt * 0.4);
    ctx.fillStyle = "#f8fafc";
    ctx.strokeStyle = "#f43f5e";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -28);
    ctx.lineTo(16, 12);
    ctx.lineTo(12, 24);
    ctx.lineTo(-12, 24);
    ctx.lineTo(-16, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#0ea5e9";
    ctx.fillRect(-6, -4, 12, 14);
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
    score = 3850;
    gatesCleared = 16;
    combo = 5;
    boat.x = viewW * 0.47;
    boat.tilt = 0.25;
    gates = [
      { x: viewW * 0.41, y: viewH * 0.56, w: 165, cleared: false, missed: false },
      { x: viewW * 0.52, y: viewH * 0.26, w: 165, cleared: false, missed: false },
      { x: viewW * 0.36, y: viewH * 0.82, w: 165, cleared: true, missed: false }
    ];
    rocks = [
      { x: viewW * 0.65, y: viewH * 0.52, r: 28 },
      { x: viewW * 0.34, y: viewH * 0.36, r: 25 }
    ];
    wakes = [
      { x: boat.x - 4, y: viewH * 0.8, r: 16, life: 0.8 },
      { x: boat.x - 10, y: viewH * 0.86, r: 28, life: 0.55 },
      { x: boat.x - 16, y: viewH * 0.92, r: 40, life: 0.35 }
    ];
    updateHud();
    requestAnimationFrame(loop);
  } else {
    resetRun();
    requestAnimationFrame(loop);
  }
})();
