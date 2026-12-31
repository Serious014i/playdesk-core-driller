(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var oreVal = document.getElementById("oreVal");
  var opsVal = document.getElementById("opsVal");
  var depthVal = document.getElementById("depthVal");
  var stratumPill = document.getElementById("stratumPill");
  var shardInfo = document.getElementById("shardInfo");
  var upgradeList = document.getElementById("upgradeList");
  var boostBtn = document.getElementById("boostBtn");
  var prestigeBtn = document.getElementById("prestigeBtn");
  var muteBtn = document.getElementById("muteBtn");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var STRATA = [
    { name: "CRUST", min: 0, rock: "#3b2a22", vein: "#d97706" },
    { name: "BASALT", min: 80, rock: "#272736", vein: "#60a5fa" },
    { name: "QUARTZ", min: 220, rock: "#2d1f44", vein: "#e879f9" },
    { name: "MAGMA", min: 450, rock: "#451414", vein: "#f97316" },
    { name: "OBSIDIAN", min: 800, rock: "#141122", vein: "#a78bfa" },
    { name: "DIAMOND", min: 1300, rock: "#0f2c3c", vein: "#38bdf8" },
    { name: "MANTLE", min: 2000, rock: "#4a1909", vein: "#facc15" },
    { name: "PLANETARY CORE", min: 3200, rock: "#52142b", vein: "#fde047" }
  ];

  var UPGRADE_DEFS = [
    { id: "bit", name: "Titanium Bit", desc: "+2 ore per tap", base: 15, mult: 1.55, tap: 2, auto: 0 },
    { id: "auger", name: "Auto-Auger", desc: "+3 ore/s", base: 40, mult: 1.5, tap: 0, auto: 3 },
    { id: "drones", name: "Excavator Drones", desc: "+14 ore/s", base: 220, mult: 1.55, tap: 0, auto: 14 },
    { id: "plasma", name: "Plasma Cutter", desc: "+65 ore/s & +12 tap", base: 1100, mult: 1.6, tap: 12, auto: 65 },
    { id: "refinery", name: "Magma Refinery", desc: "+280 ore/s", base: 5800, mult: 1.62, tap: 0, auto: 280 },
    { id: "quantum", name: "Quantum Bore", desc: "+1.4K ore/s", base: 28000, mult: 1.68, tap: 0, auto: 1400 }
  ];

  var SAVE_KEY = "core_driller_save_v1";
  var data = { ore: 0, totalOre: 0, depth: 0, shards: 0, lvls: { bit: 0, auger: 0, drones: 0, plasma: 0, refinery: 0, quantum: 0 } };
  try {
    var raw = window.localStorage.getItem(SAVE_KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed.ore === "number") data = parsed;
    }
  } catch (e) {}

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

  function fmt(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
    if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
    return String(Math.floor(n));
  }

  var boostTimer = 0;
  var drillRot = 0;
  var scrollOffset = 0;
  var particles = [];
  var floaters = [];
  var geode = null;
  var geodeCd = 9;
  var saveTimer = 0;

  function shardMult() { return 1 + data.shards * 0.25; }
  function boostMult() { return boostTimer > 0 ? 2 : 1; }
  function tapPower() {
    var base = 1;
    for (var i = 0; i < UPGRADE_DEFS.length; i++) base += UPGRADE_DEFS[i].tap * (data.lvls[UPGRADE_DEFS[i].id] || 0);
    return base * shardMult() * boostMult();
  }
  function autoRate() {
    var base = 0;
    for (var i = 0; i < UPGRADE_DEFS.length; i++) base += UPGRADE_DEFS[i].auto * (data.lvls[UPGRADE_DEFS[i].id] || 0);
    return base * shardMult() * boostMult();
  }
  function costOf(def) {
    return Math.floor(def.base * Math.pow(def.mult, data.lvls[def.id] || 0));
  }
  function currentStratum() {
    for (var i = STRATA.length - 1; i >= 0; i--) {
      if (data.depth >= STRATA[i].min) return STRATA[i];
    }
    return STRATA[0];
  }

  /* Build upgrade buttons once */
  var btnRefs = [];
  for (var u = 0; u < UPGRADE_DEFS.length; u++) {
    (function (def) {
      var btn = document.createElement("button");
      btn.className = "upg-btn";
      btn.type = "button";
      var left = document.createElement("div");
      left.className = "upg-left";
      var nm = document.createElement("div");
      nm.className = "upg-name";
      nm.textContent = def.name;
      var ds = document.createElement("div");
      ds.className = "upg-desc";
      ds.textContent = def.desc;
      left.appendChild(nm);
      left.appendChild(ds);

      var right = document.createElement("div");
      right.className = "upg-right";
      var cs = document.createElement("div");
      cs.className = "upg-cost";
      var lv = document.createElement("div");
      lv.className = "upg-lvl";
      right.appendChild(cs);
      right.appendChild(lv);

      btn.appendChild(left);
      btn.appendChild(right);
      btn.addEventListener("click", function () {
        var c = costOf(def);
        if (data.ore >= c) {
          data.ore -= c;
          data.lvls[def.id] = (data.lvls[def.id] || 0) + 1;
          tone(520, 0.1, "triangle", 0.09, 780);
          refreshUI();
        }
      });
      upgradeList.appendChild(btn);
      btnRefs.push({ def: def, btn: btn, cs: cs, lv: lv });
    })(UPGRADE_DEFS[u]);
  }

  function refreshUI() {
    oreVal.textContent = fmt(data.ore);
    opsVal.textContent = fmt(autoRate()) + "/s";
    depthVal.textContent = Math.floor(data.depth) + "m";
    stratumPill.textContent = currentStratum().name;
    shardInfo.textContent = "Shards: " + data.shards + " (+" + (data.shards * 25) + "%)";

    var pendingShards = Math.floor(Math.max(0, data.depth - 400) / 150);
    prestigeBtn.disabled = pendingShards < 1;
    prestigeBtn.textContent = pendingShards > 0 ? "PRESTIGE (+" + pendingShards + ")" : "PRESTIGE (550m)";

    boostBtn.textContent = boostTimer > 0 ? "2x: " + Math.ceil(boostTimer) + "s" : "2x BOOST (AD)";
    boostBtn.disabled = boostTimer > 0;

    for (var i = 0; i < btnRefs.length; i++) {
      var ref = btnRefs[i];
      var c = costOf(ref.def);
      ref.cs.textContent = fmt(c) + " ore";
      ref.lv.textContent = "Lv " + (data.lvls[ref.def.id] || 0);
      ref.btn.disabled = data.ore < c;
    }
  }

  boostBtn.addEventListener("click", function () {
    if (boostTimer > 0) return;
    var doBoost = function () {
      boostTimer = 30;
      tone(660, 0.18, "sine", 0.11, 1046);
      refreshUI();
    };
    if (window.PlayDeskAds) window.PlayDeskAds.request("rewarded", "drill_boost", doBoost);
    else doBoost();
  });

  prestigeBtn.addEventListener("click", function () {
    var pending = Math.floor(Math.max(0, data.depth - 400) / 150);
    if (pending < 1) return;
    data.shards += pending;
    data.ore = 0;
    data.depth = 0;
    data.lvls = { bit: 0, auger: 0, drones: 0, plasma: 0, refinery: 0, quantum: 0 };
    tone(440, 0.28, "sawtooth", 0.11, 880);
    refreshUI();
  });

  /* Resize */
  var viewW = 700;
  var viewH = 600;
  function resize() {
    var rect = canvas.parentElement.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = Math.max(200, rect.width);
    viewH = Math.max(200, rect.height);
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  function spawnChips(x, y, col, count) {
    for (var i = 0; i < count; i++) {
      var a = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
      var spd = 70 + Math.random() * 140;
      particles.push({ x: x, y: y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: 0.45 + Math.random() * 0.3, max: 0.75, r: 2.5 + Math.random() * 3.5, col: col });
    }
  }

  function manualDrill(px, py) {
    var gain = tapPower();
    data.ore += gain;
    data.totalOre += gain;
    data.depth += 0.45 * boostMult();
    drillRot += 0.55;
    var st = currentStratum();
    spawnChips(px || viewW * 0.5, py || viewH * 0.62, st.vein, 8);
    floaters.push({ x: px || viewW * 0.5, y: (py || viewH * 0.56) - 10, text: "+" + fmt(gain), life: 0.85, col: "#fde047" });
    tone(220 + Math.random() * 80, 0.07, "square", 0.06, 150);
    refreshUI();
  }

  canvas.addEventListener("pointerdown", function (e) {
    var r = canvas.getBoundingClientRect();
    var mx = e.clientX - r.left;
    var my = e.clientY - r.top;
    if (geode && Math.hypot(mx - geode.x, my - geode.y) < 34) {
      var bonus = Math.max(50, autoRate() * 18 + tapPower() * 25);
      data.ore += bonus;
      data.totalOre += bonus;
      spawnChips(geode.x, geode.y, "#fde047", 20);
      floaters.push({ x: geode.x, y: geode.y, text: "GEODE +" + fmt(bonus), life: 1.2, col: "#fde047" });
      tone(784, 0.18, "sine", 0.12, 1174);
      geode = null;
      refreshUI();
      return;
    }
    manualDrill(mx, my);
  });

  window.addEventListener("keydown", function (e) {
    if (e.code === "Space") {
      e.preventDefault();
      manualDrill();
    }
  });

  function update(dt) {
    if (boostTimer > 0) boostTimer = Math.max(0, boostTimer - dt);

    var rate = autoRate();
    if (rate > 0) {
      data.ore += rate * dt;
      data.totalOre += rate * dt;
      data.depth += (0.25 + Math.log10(rate + 1) * 1.4) * dt * boostMult();
    }

    var spinSpd = 2.5 + Math.min(14, Math.log10(rate + 1) * 3) + (boostTimer > 0 ? 6 : 0);
    drillRot += spinSpd * dt;
    scrollOffset = (scrollOffset + (20 + spinSpd * 8) * dt) % 64;

    if (rate > 0 && Math.random() < 0.35) {
      spawnChips(viewW * 0.5, viewH * 0.65, currentStratum().vein, 1);
    }

    /* Golden Geode spawner */
    if (!geode) {
      geodeCd -= dt;
      if (geodeCd <= 0) {
        geode = { x: viewW * (0.25 + Math.random() * 0.5), y: viewH * (0.35 + Math.random() * 0.35), life: 7 };
        geodeCd = 14 + Math.random() * 10;
      }
    } else {
      geode.life -= dt;
      if (geode.life <= 0) geode = null;
    }

    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (var f = floaters.length - 1; f >= 0; f--) {
      floaters[f].y -= 42 * dt;
      floaters[f].life -= dt;
      if (floaters[f].life <= 0) floaters.splice(f, 1);
    }

    saveTimer += dt;
    if (saveTimer > 2.5) {
      saveTimer = 0;
      try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) {}
    }

    refreshUI();
  }

  function render() {
    var st = currentStratum();
    ctx.fillStyle = st.rock;
    ctx.fillRect(0, 0, viewW, viewH);

    /* Stratified rock bands scrolling up */
    ctx.fillStyle = "rgba(0, 0, 0, 0.2)";
    for (var y = -scrollOffset; y < viewH + 64; y += 64) {
      ctx.fillRect(0, y, viewW, 28);
    }

    /* Glowing ore veins in side walls */
    var shaftW = Math.min(200, viewW * 0.44);
    var shaftL = (viewW - shaftW) * 0.5;
    var shaftR = shaftL + shaftW;

    ctx.fillStyle = st.vein;
    for (var vy = -scrollOffset; vy < viewH + 64; vy += 64) {
      ctx.globalAlpha = 0.55;
      ctx.fillRect(shaftL - 36, vy + 10, 22, 10);
      ctx.fillRect(shaftR + 14, vy + 36, 26, 10);
    }
    ctx.globalAlpha = 1;

    /* Borehole dark shaft */
    ctx.fillStyle = "#0a0710";
    ctx.fillRect(shaftL, 0, shaftW, viewH * 0.66);
    ctx.strokeStyle = "rgba(251, 146, 60, 0.45)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(shaftL, 0); ctx.lineTo(shaftL, viewH * 0.66);
    ctx.moveTo(shaftR, 0); ctx.lineTo(shaftR, viewH * 0.66);
    ctx.stroke();

    /* Drill column & spinning plasma cone */
    var cx = viewW * 0.5;
    var drillY = viewH * 0.46;
    ctx.fillStyle = "#334155";
    ctx.fillRect(cx - 18, 0, 36, drillY);
    ctx.fillStyle = "#fb923c";
    ctx.fillRect(cx - 42, drillY - 12, 84, 24);

    /* Drill bit cone */
    var coneH = Math.min(115, viewH * 0.22);
    var coneW = Math.min(54, shaftW * 0.34);
    ctx.fillStyle = boostTimer > 0 ? "#38bdf8" : "#e2e8f0";
    ctx.beginPath();
    ctx.moveTo(cx - coneW, drillY + 12);
    ctx.lineTo(cx + coneW, drillY + 12);
    ctx.lineTo(cx, drillY + 12 + coneH);
    ctx.closePath();
    ctx.fill();

    /* Spiral flute lines */
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 4;
    for (var s = 0; s < 4; s++) {
      var frac = ((s / 4) + (drillRot * 0.15 % 1)) % 1;
      var sy = drillY + 12 + frac * coneH;
      var sw = coneW * (1 - frac);
      ctx.beginPath();
      ctx.moveTo(cx - sw, sy);
      ctx.lineTo(cx + sw, sy + 8);
      ctx.stroke();
    }

    /* Impact glow at tip */
    var tipY = drillY + 12 + coneH;
    var ig = ctx.createRadialGradient(cx, tipY, 4, cx, tipY, 54);
    ig.addColorStop(0, boostTimer > 0 ? "#38bdf8" : "#fde047");
    ig.addColorStop(0.5, "rgba(249, 115, 22, 0.5)");
    ig.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = ig;
    ctx.beginPath(); ctx.arc(cx, tipY, 54, 0, Math.PI * 2); ctx.fill();

    /* Golden Geode */
    if (geode) {
      ctx.fillStyle = "rgba(250, 204, 21, 0.25)";
      ctx.beginPath(); ctx.arc(geode.x, geode.y, 26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fde047";
      ctx.beginPath(); ctx.arc(geode.x, geode.y, 16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = "900 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("BONUS", geode.x, geode.y - 24);
    }

    /* Particles */
    for (var p = 0; p < particles.length; p++) {
      var pt = particles[p];
      ctx.globalAlpha = Math.max(0, pt.life / pt.max);
      ctx.fillStyle = pt.col;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* Floaters */
    ctx.font = "900 16px system-ui, sans-serif";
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
    data.ore = 18450;
    data.depth = 620;
    data.shards = 4;
    data.lvls = { bit: 8, auger: 6, drones: 5, plasma: 3, refinery: 1, quantum: 0 };
    boostTimer = 18;
    geode = { x: viewW * 0.72, y: viewH * 0.42, life: 5 };
    spawnChips(viewW * 0.5, viewH * 0.65, "#f97316", 20);
    floaters.push({ x: viewW * 0.5, y: viewH * 0.52, text: "+240", life: 1, col: "#fde047" });
    refreshUI();
    requestAnimationFrame(loop);
  } else {
    refreshUI();
    requestAnimationFrame(loop);
  }
})();
