(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var waveVal = document.getElementById("waveVal");
  var scoreVal = document.getElementById("scoreVal");
  var credVal = document.getElementById("credVal");
  var hpVal = document.getElementById("hpVal");
  var upgBtn = document.getElementById("upgBtn");
  var muteBtn = document.getElementById("muteBtn");
  var startOverlay = document.getElementById("startOverlay");
  var overOverlay = document.getElementById("overOverlay");
  var playBtn = document.getElementById("playBtn");
  var retryBtn = document.getElementById("retryBtn");
  var repairBtn = document.getElementById("repairBtn");
  var fWave = document.getElementById("fWave");
  var fScore = document.getElementById("fScore");
  var fBest = document.getElementById("fBest");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var BEST_KEY = "turret_defense_best_v1";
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
    o.type = type || "square";
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(vol || 0.06, t);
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
  var score = 0;
  var credits = 0;
  var coreHp = 100;
  var turretAng = 0;
  var turretLvl = 1;
  var fireCd = 0;
  var firing = false;
  var spawnTimer = 0;
  var waveRemaining = 10;
  var bullets = [];
  var enemies = [];
  var particles = [];
  var repairedOnce = false;
  var runs = 0;

  function upgCost() { return 80 + turretLvl * 70; }

  function updateHud() {
    waveVal.textContent = String(wave);
    scoreVal.textContent = String(score);
    credVal.textContent = String(credits);
    hpVal.textContent = Math.max(0, Math.floor(coreHp)) + "%";
    var c = upgCost();
    upgBtn.textContent = "LVL " + turretLvl + " -> UP (" + c + ")";
    upgBtn.disabled = credits < c || state !== "playing";
  }

  function spawnParticles(x, y, col, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var s = 40 + Math.random() * 170;
      particles.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35, max: 0.35, col: col });
    }
  }

  function spawnEnemy() {
    var a = Math.random() * Math.PI * 2;
    var dist = Math.hypot(viewW, viewH) * 0.54;
    var heavy = wave >= 2 && Math.random() < 0.28;
    enemies.push({
      x: viewW * 0.5 + Math.cos(a) * dist,
      y: viewH * 0.5 + Math.sin(a) * dist,
      r: heavy ? 20 : 13,
      hp: heavy ? 2 + Math.floor(wave * 0.7) : 1 + Math.floor(wave * 0.3),
      spd: heavy ? 52 + wave * 3 : 82 + wave * 5,
      col: heavy ? "#f43f5e" : "#facc15"
    });
  }

  function startGame() {
    wave = 1;
    score = 0;
    credits = 0;
    coreHp = 100;
    turretLvl = 1;
    bullets = [];
    enemies = [];
    particles = [];
    waveRemaining = 10;
    spawnTimer = 0.4;
    repairedOnce = false;
    runs += 1;
    state = "playing";
    startOverlay.classList.add("hidden");
    overOverlay.classList.add("hidden");
    updateHud();
  }

  function gameOver() {
    state = "over";
    if (score > bestScore) {
      bestScore = score;
      try { window.localStorage.setItem(BEST_KEY, String(bestScore)); } catch (e) {}
    }
    fWave.textContent = String(wave);
    fScore.textContent = String(score);
    fBest.textContent = String(bestScore);
    repairBtn.classList.toggle("hidden", repairedOnce);
    overOverlay.classList.remove("hidden");
    tone(130, 0.35, "sawtooth", 0.14, 42);
  }

  playBtn.addEventListener("click", startGame);
  retryBtn.addEventListener("click", function () {
    if (runs % 3 === 0 && window.PlayDeskAds) window.PlayDeskAds.request("interstitial", "restart", startGame);
    else startGame();
  });
  repairBtn.addEventListener("click", function () {
    if (repairedOnce) return;
    var doRep = function () {
      repairedOnce = true;
      coreHp = 100;
      enemies = [];
      state = "playing";
      overOverlay.classList.add("hidden");
      updateHud();
    };
    if (window.PlayDeskAds) window.PlayDeskAds.request("rewarded", "repair", doRep);
    else doRep();
  });
  upgBtn.addEventListener("click", function () {
    var c = upgCost();
    if (credits >= c && state === "playing") {
      credits -= c;
      turretLvl += 1;
      coreHp = Math.min(100, coreHp + 20);
      tone(523, 0.14, "sine", 0.1, 880);
      updateHud();
    }
  });

  function aimAt(clientX, clientY) {
    var r = canvas.getBoundingClientRect();
    turretAng = Math.atan2(clientY - r.top - viewH * 0.5, clientX - r.left - viewW * 0.5);
  }

  canvas.addEventListener("pointermove", function (e) { aimAt(e.clientX, e.clientY); });
  canvas.addEventListener("pointerdown", function (e) { aimAt(e.clientX, e.clientY); firing = true; });
  window.addEventListener("pointerup", function () { firing = false; });
  window.addEventListener("keydown", function (e) {
    if (e.code === "KeyE") upgBtn.click();
    if (e.code === "Space" && state === "start") { e.preventDefault(); startGame(); }
  });

  function fireShots() {
    var cx = viewW * 0.5;
    var cy = viewH * 0.5;
    var count = turretLvl >= 4 ? 3 : turretLvl >= 2 ? 2 : 1;
    var spread = 0.12;
    for (var i = 0; i < count; i++) {
      var off = (i - (count - 1) * 0.5) * spread;
      var a = turretAng + off;
      bullets.push({
        x: cx + Math.cos(a) * 32,
        y: cy + Math.sin(a) * 32,
        vx: Math.cos(a) * 620,
        vy: Math.sin(a) * 620,
        dmg: 1 + Math.floor(turretLvl / 3)
      });
    }
    tone(520, 0.06, "square", 0.05, 280);
  }

  function update(dt) {
    for (var p = particles.length - 1; p >= 0; p--) {
      particles[p].x += particles[p].vx * dt;
      particles[p].y += particles[p].vy * dt;
      particles[p].life -= dt;
      if (particles[p].life <= 0) particles.splice(p, 1);
    }
    if (state !== "playing") return;

    if (fireCd > 0) fireCd -= dt;
    if (firing && fireCd <= 0) {
      fireShots();
      fireCd = Math.max(0.09, 0.24 - turretLvl * 0.02);
    }

    if (waveRemaining > 0) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnEnemy();
        waveRemaining -= 1;
        spawnTimer = Math.max(0.32, 1.05 - wave * 0.06);
      }
    } else if (enemies.length === 0) {
      wave += 1;
      waveRemaining = 10 + wave * 3;
      credits += 40;
      tone(587, 0.16, "triangle", 0.1, 880);
      updateHud();
    }

    for (var b = bullets.length - 1; b >= 0; b--) {
      var bl = bullets[b];
      bl.x += bl.vx * dt;
      bl.y += bl.vy * dt;
      if (bl.x < -20 || bl.x > viewW + 20 || bl.y < -20 || bl.y > viewH + 20) {
        bullets.splice(b, 1); continue;
      }
      for (var e = enemies.length - 1; e >= 0; e--) {
        var en = enemies[e];
        if (Math.hypot(bl.x - en.x, bl.y - en.y) < en.r + 6) {
          en.hp -= bl.dmg;
          bullets.splice(b, 1);
          spawnParticles(bl.x, bl.y, en.col, 6);
          if (en.hp <= 0) {
            score += 50;
            credits += 18;
            spawnParticles(en.x, en.y, en.col, 16);
            tone(180, 0.15, "sawtooth", 0.08, 60);
            enemies.splice(e, 1);
            updateHud();
          }
          break;
        }
      }
    }

    var cx = viewW * 0.5;
    var cy = viewH * 0.5;
    for (var k = enemies.length - 1; k >= 0; k--) {
      var en2 = enemies[k];
      var a = Math.atan2(cy - en2.y, cx - en2.x);
      en2.x += Math.cos(a) * en2.spd * dt;
      en2.y += Math.sin(a) * en2.spd * dt;
      if (Math.hypot(cx - en2.x, cy - en2.y) < 34 + en2.r) {
        coreHp -= 18;
        spawnParticles(en2.x, en2.y, "#fb7185", 16);
        enemies.splice(k, 1);
        tone(120, 0.25, "sawtooth", 0.12, 45);
        updateHud();
        if (coreHp <= 0) { gameOver(); return; }
      }
    }
  }

  function render() {
    ctx.fillStyle = "#060a14";
    ctx.fillRect(0, 0, viewW, viewH);

    var cx = viewW * 0.5;
    var cy = viewH * 0.5;

    /* Range rings */
    ctx.strokeStyle = "rgba(56, 189, 248, 0.12)";
    ctx.lineWidth = 1.5;
    for (var r = 90; r <= 360; r += 90) {
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    }

    /* Bullets */
    ctx.fillStyle = "#38bdf8";
    for (var b = 0; b < bullets.length; b++) {
      ctx.beginPath(); ctx.arc(bullets[b].x, bullets[b].y, 5, 0, Math.PI * 2); ctx.fill();
    }

    /* Enemies */
    for (var e = 0; e < enemies.length; e++) {
      var en = enemies[e];
      ctx.fillStyle = en.col;
      ctx.beginPath(); ctx.arc(en.x, en.y, en.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    /* Central Citadel & Rotating Turret */
    ctx.fillStyle = "#0f2038";
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, 32, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(turretAng);
    ctx.fillStyle = "#34d399";
    ctx.fillRect(8, -7, 32, 14);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    /* Particles */
    for (var p = 0; p < particles.length; p++) {
      ctx.globalAlpha = Math.max(0, particles[p].life / particles[p].max);
      ctx.fillStyle = particles[p].col;
      ctx.beginPath(); ctx.arc(particles[p].x, particles[p].y, 3.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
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
    wave = 5;
    score = 3450;
    credits = 260;
    turretLvl = 3;
    turretAng = -0.45;
    var cx = viewW * 0.5, cy = viewH * 0.5;
    enemies = [
      { x: cx + 220, y: cy - 110, r: 20, col: "#f43f5e" },
      { x: cx - 190, y: cy - 140, r: 14, col: "#facc15" },
      { x: cx + 170, y: cy + 165, r: 14, col: "#facc15" },
      { x: cx - 240, y: cy + 95, r: 20, col: "#f43f5e" }
    ];
    bullets = [
      { x: cx + 95, y: cy - 45 }, { x: cx + 150, y: cy - 72 },
      { x: cx + 100, y: cy - 28 }, { x: cx + 155, y: cy - 52 }
    ];
    spawnParticles(cx + 215, cy - 108, "#f43f5e", 16);
    updateHud();
    requestAnimationFrame(loop);
  } else {
    requestAnimationFrame(loop);
  }
})();
