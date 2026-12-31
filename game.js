(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var scoreVal = document.getElementById("scoreVal");
  var waveVal = document.getElementById("waveVal");
  var bestVal = document.getElementById("bestVal");
  var hpVal = document.getElementById("hpVal");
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

  var BEST_KEY = "sub_sonar_best_v1";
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

  var WW = 1000;
  var WH = 580;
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
    scale = Math.min(viewW / WW, viewH / WH);
    offX = (viewW - WW * scale) * 0.5;
    offY = (viewH - WH * scale) * 0.5;
  }
  window.addEventListener("resize", resize);
  resize();

  var state = "start";
  var sub = { x: 500, y: 290, ang: 0, hp: 3, cd: 0, inv: 0 };
  var score = 0;
  var wave = 1;
  var torpedoes = [];
  var enemies = [];
  var pings = [];
  var particles = [];
  var autoPing = 0;
  var repairedOnce = false;
  var runs = 0;
  var keys = {};

  function spawnParticles(x, y, col, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var s = 40 + Math.random() * 160;
      particles.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + Math.random() * 0.3, max: 0.7, r: 2.5 + Math.random() * 3, col: col });
    }
  }

  function triggerPing() {
    pings.push({ x: sub.x, y: sub.y, r: 16, maxR: 560, life: 1.0 });
    tone(1280, 0.25, "sine", 0.08, 1240);
  }

  function spawnWave(w) {
    wave = w;
    var count = 4 + w * 2;
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2;
      var dist = 360 + Math.random() * 160;
      var ex = Math.max(40, Math.min(WW - 40, sub.x + Math.cos(ang) * dist));
      var ey = Math.max(60, Math.min(WH - 40, sub.y + Math.sin(ang) * dist));
      var isMine = i % 3 === 0;
      enemies.push({
        x: ex, y: ey, r: isMine ? 14 : 18,
        kind: isMine ? "mine" : "hunter",
        hp: isMine ? 1 : (w >= 3 && i % 4 === 1 ? 2 : 1),
        spd: isMine ? 22 : (48 + w * 6),
        vis: 0.25
      });
    }
    triggerPing();
    updateHud();
  }

  function updateHud() {
    scoreVal.textContent = String(score);
    waveVal.textContent = String(wave);
    if (score > bestScore) { bestScore = score; bestVal.textContent = String(bestScore); }
    var h = "";
    for (var i = 0; i < sub.hp; i++) h += "♥";
    hpVal.textContent = h || "—";
  }

  function startGame() {
    sub = { x: WW * 0.5, y: WH * 0.5, ang: 0, hp: 3, cd: 0, inv: 1.2 };
    score = 0;
    torpedoes = [];
    enemies = [];
    pings = [];
    particles = [];
    repairedOnce = false;
    runs += 1;
    state = "playing";
    startOverlay.classList.add("hidden");
    overOverlay.classList.add("hidden");
    spawnWave(1);
  }

  function gameOver() {
    state = "over";
    try { window.localStorage.setItem(BEST_KEY, String(bestScore)); } catch (e) {}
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
      sub.hp = 2;
      sub.inv = 2.2;
      state = "playing";
      overOverlay.classList.add("hidden");
      triggerPing();
      updateHud();
    };
    if (window.PlayDeskAds) window.PlayDeskAds.request("rewarded", "repair", doRep);
    else doRep();
  });

  function fireTorpedo(tx, ty) {
    if (state !== "playing" || sub.cd > 0) return;
    var ang = Math.atan2(ty - sub.y, tx - sub.x);
    sub.ang = ang;
    torpedoes.push({ x: sub.x + Math.cos(ang) * 22, y: sub.y + Math.sin(ang) * 22, vx: Math.cos(ang) * 420, vy: Math.sin(ang) * 420, life: 2.2 });
    sub.cd = 0.24;
    tone(320, 0.12, "triangle", 0.08, 160);
  }

  canvas.addEventListener("pointerdown", function (e) {
    if (state !== "playing") return;
    var r = canvas.getBoundingClientRect();
    fireTorpedo((e.clientX - r.left - offX) / scale, (e.clientY - r.top - offY) / scale);
  });

  window.addEventListener("keydown", function (e) {
    keys[e.code] = true;
    if (e.code === "Space") {
      e.preventDefault();
      if (state === "start") startGame();
      else if (state === "playing") triggerPing();
    }
  });
  window.addEventListener("keyup", function (e) { keys[e.code] = false; });

  function update(dt) {
    for (var p = particles.length - 1; p >= 0; p--) {
      particles[p].x += particles[p].vx * dt;
      particles[p].y += particles[p].vy * dt;
      particles[p].life -= dt;
      if (particles[p].life <= 0) particles.splice(p, 1);
    }
    for (var g = pings.length - 1; g >= 0; g--) {
      pings[g].r += 420 * dt;
      pings[g].life = Math.max(0, 1 - pings[g].r / pings[g].maxR);
      for (var e = 0; e < enemies.length; e++) {
        var d = Math.hypot(enemies[e].x - pings[g].x, enemies[e].y - pings[g].y);
        if (Math.abs(d - pings[g].r) < 34) enemies[e].vis = 1;
      }
      if (pings[g].r >= pings[g].maxR) pings.splice(g, 1);
    }

    if (state !== "playing") return;

    if (sub.cd > 0) sub.cd -= dt;
    if (sub.inv > 0) sub.inv -= dt;

    autoPing -= dt;
    if (autoPing <= 0) {
      triggerPing();
      autoPing = 3.2;
    }

    var mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    var my = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    var ml = Math.hypot(mx, my);
    if (ml > 0) {
      mx /= ml; my /= ml;
      sub.x = Math.max(30, Math.min(WW - 30, sub.x + mx * 180 * dt));
      sub.y = Math.max(55, Math.min(WH - 30, sub.y + my * 180 * dt));
      sub.ang = Math.atan2(my, mx);
    }

    for (var t = torpedoes.length - 1; t >= 0; t--) {
      var tp = torpedoes[t];
      tp.x += tp.vx * dt; tp.y += tp.vy * dt; tp.life -= dt;
      if (tp.life <= 0 || tp.x < 0 || tp.x > WW || tp.y < 0 || tp.y > WH) {
        torpedoes.splice(t, 1); continue;
      }
      for (var ei = enemies.length - 1; ei >= 0; ei--) {
        var en = enemies[ei];
        if (Math.hypot(tp.x - en.x, tp.y - en.y) < en.r + 7) {
          en.hp -= 1;
          en.vis = 1;
          torpedoes.splice(t, 1);
          if (en.hp <= 0) {
            score += en.kind === "mine" ? 100 : 180;
            spawnParticles(en.x, en.y, en.kind === "mine" ? "#facc15" : "#fb7185", 18);
            tone(160, 0.22, "sawtooth", 0.12, 48);
            enemies.splice(ei, 1);
            updateHud();
          } else {
            spawnParticles(tp.x, tp.y, "#34d399", 8);
          }
          break;
        }
      }
    }

    for (var k = enemies.length - 1; k >= 0; k--) {
      var en2 = enemies[k];
      en2.vis = Math.max(0.22, en2.vis - dt * 0.28);
      var ang = Math.atan2(sub.y - en2.y, sub.x - en2.x);
      en2.x += Math.cos(ang) * en2.spd * dt;
      en2.y += Math.sin(ang) * en2.spd * dt;

      if (sub.inv <= 0 && Math.hypot(sub.x - en2.x, sub.y - en2.y) < en2.r + 18) {
        sub.hp -= 1;
        sub.inv = 1.5;
        spawnParticles(en2.x, en2.y, "#fb7185", 20);
        enemies.splice(k, 1);
        tone(120, 0.3, "sawtooth", 0.14, 42);
        updateHud();
        if (sub.hp <= 0) { gameOver(); return; }
      }
    }

    if (enemies.length === 0) {
      score += 250;
      spawnWave(wave + 1);
    }
  }

  function render() {
    ctx.fillStyle = "#031014";
    ctx.fillRect(0, 0, viewW, viewH);

    ctx.save();
    ctx.translate(offX, offY);
    ctx.scale(scale, scale);

    /* Sonar radar grid */
    ctx.strokeStyle = "rgba(52, 211, 153, 0.12)";
    ctx.lineWidth = 1.5;
    for (var r = 90; r <= 450; r += 90) {
      ctx.beginPath(); ctx.arc(WW * 0.5, WH * 0.5, r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, WH * 0.5); ctx.lineTo(WW, WH * 0.5);
    ctx.moveTo(WW * 0.5, 0); ctx.lineTo(WW * 0.5, WH);
    ctx.stroke();

    /* Expanding Sonar Pings */
    for (var g = 0; g < pings.length; g++) {
      ctx.strokeStyle = "rgba(52, 211, 153, " + (pings[g].life * 0.75) + ")";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(pings[g].x, pings[g].y, pings[g].r, 0, Math.PI * 2); ctx.stroke();
    }

    /* Enemies */
    for (var e = 0; e < enemies.length; e++) {
      var en = enemies[e];
      ctx.globalAlpha = en.vis;
      if (en.kind === "mine") {
        ctx.fillStyle = "#facc15";
        ctx.beginPath(); ctx.arc(en.x, en.y, en.r * 0.75, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#facc15"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(en.x, en.y, en.r + 3, 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.fillStyle = "#fb7185";
        ctx.beginPath();
        ctx.ellipse(en.x, en.y, en.r + 4, en.r * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffe4e6"; ctx.lineWidth = 2; ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    /* Torpedoes */
    for (var t = 0; t < torpedoes.length; t++) {
      var tp = torpedoes[t];
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath(); ctx.arc(tp.x, tp.y, 5, 0, Math.PI * 2); ctx.fill();
    }

    /* Player Submarine */
    ctx.save();
    ctx.translate(sub.x, sub.y);
    ctx.rotate(sub.ang);
    ctx.fillStyle = "#10b981";
    ctx.strokeStyle = "#a7f3d0";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 24, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath(); ctx.arc(10, 0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    /* Particles */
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
    score = 2640;
    wave = 4;
    sub = { x: 460, y: 310, ang: -0.35, hp: 3 };
    pings = [{ x: 460, y: 310, r: 215, maxR: 560, life: 0.72 }, { x: 460, y: 310, r: 95, maxR: 560, life: 0.9 }];
    enemies = [
      { x: 690, y: 210, r: 18, kind: "hunter", vis: 1 },
      { x: 740, y: 380, r: 18, kind: "hunter", vis: 0.95 },
      { x: 280, y: 200, r: 14, kind: "mine", vis: 0.9 },
      { x: 310, y: 420, r: 14, kind: "mine", vis: 0.85 }
    ];
    torpedoes = [{ x: 585, y: 262 }, { x: 635, y: 238 }];
    spawnParticles(690, 210, "#fb7185", 14);
    updateHud();
    requestAnimationFrame(loop);
  } else {
    requestAnimationFrame(loop);
  }
})();
