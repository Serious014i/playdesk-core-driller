(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var scoreVal = document.getElementById("scoreVal");
  var comboVal = document.getElementById("comboVal");
  var bestVal = document.getElementById("bestVal");
  var hpVal = document.getElementById("hpVal");
  var muteBtn = document.getElementById("muteBtn");
  var judgeEl = document.getElementById("judge");
  var startOverlay = document.getElementById("startOverlay");
  var overOverlay = document.getElementById("overOverlay");
  var playBtn = document.getElementById("playBtn");
  var retryBtn = document.getElementById("retryBtn");
  var encoreBtn = document.getElementById("encoreBtn");
  var fScore = document.getElementById("fScore");
  var fCombo = document.getElementById("fCombo");
  var fBest = document.getElementById("fBest");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var LANE_COLS = ["#22d3ee", "#e879f9", "#facc15", "#34d399"];
  var LANE_KEYS = ["D", "F", "J", "K"];
  var SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

  var BEST_KEY = "rhythm_pulse_best_v1";
  var bestScore = 0;
  try { bestScore = parseInt(window.localStorage.getItem(BEST_KEY) || "0", 10) || 0; } catch (e) {}
  bestVal.textContent = String(bestScore);

  var audioCtx = null;
  var muted = false;
  function playNote(freq, dur, type, vol) {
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
    g.gain.setValueAtTime(vol || 0.11, t);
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
  var combo = 0;
  var maxCombo = 0;
  var energy = 100;
  var notes = [];
  var flash = [0, 0, 0, 0];
  var spawnTimer = 0;
  var beatIdx = 0;
  var judgeTimer = 0;
  var encoreUsed = false;
  var runs = 0;

  function showJudge(txt, col) {
    judgeEl.textContent = txt;
    judgeEl.style.color = col;
    judgeEl.classList.remove("hidden");
    judgeTimer = 0.65;
  }

  function trackBounds() {
    var tw = Math.min(viewW * 0.86, 460);
    return { left: (viewW - tw) * 0.5, w: tw, laneW: tw / 4, hitY: viewH * 0.82 };
  }

  function updateHud() {
    scoreVal.textContent = String(score);
    comboVal.textContent = String(combo);
    if (score > bestScore) { bestScore = score; bestVal.textContent = String(bestScore); }
    hpVal.textContent = Math.max(0, Math.floor(energy)) + "%";
  }

  function startGame() {
    score = 0;
    combo = 0;
    maxCombo = 0;
    energy = 100;
    notes = [];
    flash = [0, 0, 0, 0];
    spawnTimer = 0.3;
    beatIdx = 0;
    encoreUsed = false;
    runs += 1;
    state = "playing";
    startOverlay.classList.add("hidden");
    overOverlay.classList.add("hidden");
    updateHud();
  }

  function endGame() {
    state = "over";
    try { window.localStorage.setItem(BEST_KEY, String(bestScore)); } catch (e) {}
    fScore.textContent = String(score);
    fCombo.textContent = String(maxCombo);
    fBest.textContent = String(bestScore);
    encoreBtn.classList.toggle("hidden", encoreUsed);
    overOverlay.classList.remove("hidden");
  }

  playBtn.addEventListener("click", startGame);
  retryBtn.addEventListener("click", function () {
    if (runs % 3 === 0 && window.PlayDeskAds) window.PlayDeskAds.request("interstitial", "restart", startGame);
    else startGame();
  });
  encoreBtn.addEventListener("click", function () {
    if (encoreUsed) return;
    var doEnc = function () {
      encoreUsed = true;
      energy = 80;
      notes = [];
      state = "playing";
      overOverlay.classList.add("hidden");
      updateHud();
    };
    if (window.PlayDeskAds) window.PlayDeskAds.request("rewarded", "encore", doEnc);
    else doEnc();
  });

  function hitLane(lane) {
    if (state !== "playing") return;
    flash[lane] = 1;
    var tb = trackBounds();
    var bestIdx = -1;
    var bestDist = 72;
    for (var i = 0; i < notes.length; i++) {
      if (notes[i].lane !== lane) continue;
      var d = Math.abs(notes[i].y - tb.hitY);
      if (d < bestDist) { bestDist = d; bestIdx = i; }
    }
    if (bestIdx !== -1) {
      var nt = notes[bestIdx];
      notes.splice(bestIdx, 1);
      combo += 1;
      if (combo > maxCombo) maxCombo = combo;
      var mult = 1 + Math.min(4, Math.floor(combo / 10));
      if (bestDist < 26) {
        score += 100 * mult;
        energy = Math.min(100, energy + 4);
        showJudge("PERFECT!", "#fde047");
      } else {
        score += 60 * mult;
        energy = Math.min(100, energy + 2);
        showJudge("GREAT", "#34d399");
      }
      playNote(nt.freq, 0.22, "triangle", 0.12);
    } else {
      combo = 0;
      energy = Math.max(0, energy - 6);
      showJudge("MISS", "#fb7185");
      playNote(130, 0.12, "sawtooth", 0.08);
      if (energy <= 0) endGame();
    }
    updateHud();
  }

  window.addEventListener("keydown", function (e) {
    if (e.repeat) return;
    if (e.code === "Space" && state === "start") { e.preventDefault(); startGame(); return; }
    if (e.code === "KeyD" || e.code === "ArrowLeft") hitLane(0);
    else if (e.code === "KeyF" || e.code === "ArrowDown") hitLane(1);
    else if (e.code === "KeyJ" || e.code === "ArrowUp") hitLane(2);
    else if (e.code === "KeyK" || e.code === "ArrowRight") hitLane(3);
  });

  canvas.addEventListener("pointerdown", function (e) {
    if (state !== "playing") return;
    var tb = trackBounds();
    var r = canvas.getBoundingClientRect();
    var lx = e.clientX - r.left - tb.left;
    var lane = Math.floor(lx / tb.laneW);
    if (lane >= 0 && lane < 4) hitLane(lane);
  });

  function update(dt) {
    for (var f = 0; f < 4; f++) if (flash[f] > 0) flash[f] = Math.max(0, flash[f] - dt * 5);
    if (judgeTimer > 0) {
      judgeTimer -= dt;
      if (judgeTimer <= 0) judgeEl.classList.add("hidden");
    }
    if (state !== "playing") return;

    var spd = Math.min(540, 290 + beatIdx * 2.4);
    var interval = Math.max(0.24, 0.48 - beatIdx * 0.0022);
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      var lane = Math.floor(Math.random() * 4);
      notes.push({ lane: lane, y: -24, freq: SCALE[(lane * 2 + (beatIdx % 3)) % SCALE.length] });
      beatIdx += 1;
      spawnTimer = interval;
    }

    var tb = trackBounds();
    for (var i = notes.length - 1; i >= 0; i--) {
      notes[i].y += spd * dt;
      if (notes[i].y > tb.hitY + 66) {
        notes.splice(i, 1);
        combo = 0;
        energy = Math.max(0, energy - 12);
        showJudge("MISS", "#fb7185");
        updateHud();
        if (energy <= 0) { endGame(); return; }
      }
    }
  }

  function render() {
    var bg = ctx.createLinearGradient(0, 0, 0, viewH);
    bg.addColorStop(0, "#0a051d");
    bg.addColorStop(1, "#180a36");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, viewW, viewH);

    var tb = trackBounds();

    /* Highway lanes */
    for (var i = 0; i < 4; i++) {
      var lx = tb.left + i * tb.laneW;
      ctx.fillStyle = flash[i] > 0 ? "rgba(255, 255, 255, " + (flash[i] * 0.16) + ")" : (i % 2 === 0 ? "rgba(18, 12, 40, 0.85)" : "rgba(24, 15, 52, 0.85)");
      ctx.fillRect(lx, 0, tb.laneW, viewH);
      ctx.strokeStyle = "rgba(232, 121, 249, 0.2)";
      ctx.lineWidth = 2;
      ctx.strokeRect(lx, 0, tb.laneW, viewH);

      /* Hit receptor */
      ctx.fillStyle = flash[i] > 0 ? LANE_COLS[i] : "rgba(255,255,255,0.1)";
      ctx.strokeStyle = LANE_COLS[i];
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(lx + 10, tb.hitY - 16, tb.laneW - 20, 32, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = "900 16px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(LANE_KEYS[i], lx + tb.laneW * 0.5, tb.hitY);
    }

    /* Falling notes */
    for (var n = 0; n < notes.length; n++) {
      var nt = notes[n];
      var nx = tb.left + nt.lane * tb.laneW + 12;
      var nw = tb.laneW - 24;
      ctx.fillStyle = LANE_COLS[nt.lane];
      ctx.beginPath();
      ctx.roundRect(nx, nt.y - 14, nw, 28, 9);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.fillRect(nx + 8, nt.y - 5, nw - 16, 6);
    }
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
    score = 8420;
    combo = 34;
    flash = [0, 0.9, 0, 0.5];
    var tb = trackBounds();
    notes = [
      { lane: 0, y: tb.hitY - 190 }, { lane: 1, y: tb.hitY - 18 },
      { lane: 2, y: tb.hitY - 110 }, { lane: 3, y: tb.hitY - 270 },
      { lane: 0, y: tb.hitY - 350 }, { lane: 2, y: tb.hitY - 410 }
    ];
    showJudge("PERFECT!", "#fde047");
    updateHud();
    requestAnimationFrame(loop);
  } else {
    requestAnimationFrame(loop);
  }
})();
