(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var essVal = document.getElementById("essVal");
  var epsVal = document.getElementById("epsVal");
  var flaskVal = document.getElementById("flaskVal");
  var multInfo = document.getElementById("multInfo");
  var upgList = document.getElementById("upgList");
  var boostBtn = document.getElementById("boostBtn");
  var transBtn = document.getElementById("transBtn");
  var muteBtn = document.getElementById("muteBtn");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var STATIONS = [
    { id: "mortar", name: "Silver Mortar", desc: "+2 essence / tap", base: 12, mult: 1.5, tap: 2, auto: 0 },
    { id: "still", name: "Moonlight Still", desc: "+4 essence/s", base: 35, mult: 1.52, tap: 0, auto: 4 },
    { id: "alembic", name: "Crystal Alembic", desc: "+18 essence/s", base: 190, mult: 1.56, tap: 0, auto: 18 },
    { id: "kiln", name: "Phoenix Kiln", desc: "+75/s & +14 tap", base: 980, mult: 1.6, tap: 14, auto: 75 },
    { id: "astral", name: "Astral Condenser", desc: "+320 essence/s", base: 5200, mult: 1.64, tap: 0, auto: 320 },
    { id: "loom", name: "Aether Loom", desc: "+1.6K essence/s", base: 26000, mult: 1.68, tap: 0, auto: 1600 }
  ];

  var SAVE_KEY = "potion_atelier_save_v1";
  var data = { ess: 0, total: 0, flasks: 0, lvls: { mortar: 0, still: 0, alembic: 0, kiln: 0, astral: 0, loom: 0 } };
  try {
    var raw = window.localStorage.getItem(SAVE_KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed.ess === "number") data = parsed;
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

  function fmt(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
    if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
    return String(Math.floor(n));
  }

  var boostTimer = 0;
  var bubbles = [];
  var floaters = [];
  var wisp = null;
  var wispCd = 10;
  var pulse = 0;
  var saveCd = 0;

  function flaskMult() { return 1 + data.flasks * 0.3; }
  function boostMult() { return boostTimer > 0 ? 2 : 1; }
  function tapPower() {
    var b = 1;
    for (var i = 0; i < STATIONS.length; i++) b += STATIONS[i].tap * (data.lvls[STATIONS[i].id] || 0);
    return b * flaskMult() * boostMult();
  }
  function autoRate() {
    var b = 0;
    for (var i = 0; i < STATIONS.length; i++) b += STATIONS[i].auto * (data.lvls[STATIONS[i].id] || 0);
    return b * flaskMult() * boostMult();
  }
  function costOf(st) { return Math.floor(st.base * Math.pow(st.mult, data.lvls[st.id] || 0)); }

  var refs = [];
  for (var i = 0; i < STATIONS.length; i++) {
    (function (st) {
      var btn = document.createElement("button");
      btn.className = "upg-btn";
      btn.type = "button";
      var left = document.createElement("div");
      left.className = "upg-left";
      var nm = document.createElement("div"); nm.className = "upg-name"; nm.textContent = st.name;
      var ds = document.createElement("div"); ds.className = "upg-desc"; ds.textContent = st.desc;
      left.appendChild(nm); left.appendChild(ds);
      var right = document.createElement("div"); right.className = "upg-right";
      var cs = document.createElement("div"); cs.className = "upg-cost";
      var lv = document.createElement("div"); lv.className = "upg-lvl";
      right.appendChild(cs); right.appendChild(lv);
      btn.appendChild(left); btn.appendChild(right);
      btn.addEventListener("click", function () {
        var c = costOf(st);
        if (data.ess >= c) {
          data.ess -= c;
          data.lvls[st.id] = (data.lvls[st.id] || 0) + 1;
          tone(540, 0.1, "triangle", 0.09, 820);
          refreshUI();
        }
      });
      upgList.appendChild(btn);
      refs.push({ st: st, btn: btn, cs: cs, lv: lv });
    })(STATIONS[i]);
  }

  function refreshUI() {
    essVal.textContent = fmt(data.ess);
    epsVal.textContent = fmt(autoRate()) + "/s";
    flaskVal.textContent = String(data.flasks);
    multInfo.textContent = "Bonus: +" + (data.flasks * 30) + "%";

    var pending = Math.floor(Math.sqrt(data.total / 5000));
    transBtn.disabled = pending < 1;
    transBtn.textContent = pending > 0 ? "TRANSMUTE (+" + pending + ")" : "TRANSMUTE (5K)";
    boostBtn.textContent = boostTimer > 0 ? "2x: " + Math.ceil(boostTimer) + "s" : "2x BREW (AD)";
    boostBtn.disabled = boostTimer > 0;

    for (var i = 0; i < refs.length; i++) {
      var c = costOf(refs[i].st);
      refs[i].cs.textContent = fmt(c);
      refs[i].lv.textContent = "Lv " + (data.lvls[refs[i].st.id] || 0);
      refs[i].btn.disabled = data.ess < c;
    }
  }

  boostBtn.addEventListener("click", function () {
    if (boostTimer > 0) return;
    var go = function () { boostTimer = 30; tone(660, 0.18, "sine", 0.1, 1046); refreshUI(); };
    if (window.PlayDeskAds) window.PlayDeskAds.request("rewarded", "brew_boost", go);
    else go();
  });

  transBtn.addEventListener("click", function () {
    var pending = Math.floor(Math.sqrt(data.total / 5000));
    if (pending < 1) return;
    data.flasks += pending;
    data.ess = 0;
    data.total = 0;
    data.lvls = { mortar: 0, still: 0, alembic: 0, kiln: 0, astral: 0, loom: 0 };
    tone(480, 0.25, "sine", 0.11, 960);
    refreshUI();
  });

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

  function spawnBubble(cx, cy, col) {
    bubbles.push({
      x: cx + (Math.random() - 0.5) * 90,
      y: cy,
      vy: -45 - Math.random() * 75,
      r: 4 + Math.random() * 8,
      life: 1.4,
      col: col || (Math.random() < 0.5 ? "#34d399" : "#c084fc")
    });
  }

  function brewTap(mx, my) {
    var gain = tapPower();
    data.ess += gain;
    data.total += gain;
    pulse = 1;
    for (var i = 0; i < 6; i++) spawnBubble(mx || viewW * 0.5, my || viewH * 0.48);
    floaters.push({ x: mx || viewW * 0.5, y: (my || viewH * 0.44) - 10, text: "+" + fmt(gain), life: 0.9, col: "#6ee7b7" });
    tone(380 + Math.random() * 140, 0.08, "sine", 0.07, 620);
    refreshUI();
  }

  canvas.addEventListener("pointerdown", function (e) {
    var r = canvas.getBoundingClientRect();
    var mx = e.clientX - r.left;
    var my = e.clientY - r.top;
    if (wisp && Math.hypot(mx - wisp.x, my - wisp.y) < 34) {
      var bonus = Math.max(40, autoRate() * 16 + tapPower() * 20);
      data.ess += bonus;
      data.total += bonus;
      floaters.push({ x: wisp.x, y: wisp.y, text: "WISP +" + fmt(bonus), life: 1.2, col: "#fde047" });
      tone(820, 0.16, "sine", 0.11, 1240);
      wisp = null;
      refreshUI();
      return;
    }
    brewTap(mx, my);
  });

  window.addEventListener("keydown", function (e) {
    if (e.code === "Space") { e.preventDefault(); brewTap(); }
  });

  function update(dt) {
    if (boostTimer > 0) boostTimer = Math.max(0, boostTimer - dt);
    if (pulse > 0) pulse = Math.max(0, pulse - dt * 5);

    var rate = autoRate();
    if (rate > 0) {
      data.ess += rate * dt;
      data.total += rate * dt;
    }

    if (Math.random() < 0.25) spawnBubble(viewW * 0.5, viewH * 0.5);

    if (!wisp) {
      wispCd -= dt;
      if (wispCd <= 0) {
        wisp = { x: viewW * (0.2 + Math.random() * 0.6), y: viewH * (0.22 + Math.random() * 0.35), life: 7 };
        wispCd = 14 + Math.random() * 10;
      }
    } else {
      wisp.life -= dt;
      if (wisp.life <= 0) wisp = null;
    }

    for (var b = bubbles.length - 1; b >= 0; b--) {
      bubbles[b].y += bubbles[b].vy * dt;
      bubbles[b].life -= dt;
      if (bubbles[b].life <= 0) bubbles.splice(b, 1);
    }
    for (var f = floaters.length - 1; f >= 0; f--) {
      floaters[f].y -= 40 * dt;
      floaters[f].life -= dt;
      if (floaters[f].life <= 0) floaters.splice(f, 1);
    }

    saveCd += dt;
    if (saveCd > 2.5) {
      saveCd = 0;
      try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) {}
    }
    refreshUI();
  }

  function render() {
    var bg = ctx.createRadialGradient(viewW * 0.5, viewH * 0.55, 20, viewW * 0.5, viewH * 0.55, Math.max(viewW, viewH) * 0.7);
    bg.addColorStop(0, "#231042");
    bg.addColorStop(1, "#0b0614");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, viewW, viewH);

    var cx = viewW * 0.5;
    var cy = viewH * 0.56;
    var rad = Math.min(viewW, viewH) * 0.24 * (1 + pulse * 0.06);

    /* Cauldron glow */
    var gl = ctx.createRadialGradient(cx, cy - rad * 0.4, 10, cx, cy - rad * 0.4, rad * 1.6);
    gl.addColorStop(0, boostTimer > 0 ? "rgba(250, 204, 21, 0.55)" : "rgba(52, 211, 153, 0.48)");
    gl.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gl;
    ctx.beginPath(); ctx.arc(cx, cy - rad * 0.4, rad * 1.6, 0, Math.PI * 2); ctx.fill();

    /* Cauldron body */
    ctx.fillStyle = "#1e1b2e";
    ctx.strokeStyle = "#c084fc";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    /* Glowing brew surface */
    ctx.fillStyle = boostTimer > 0 ? "#fde047" : "#34d399";
    ctx.beginPath();
    ctx.ellipse(cx, cy - rad * 0.58, rad * 0.76, rad * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();

    /* Bubbles */
    for (var b = 0; b < bubbles.length; b++) {
      ctx.globalAlpha = Math.min(1, bubbles[b].life);
      ctx.fillStyle = bubbles[b].col;
      ctx.beginPath(); ctx.arc(bubbles[b].x, bubbles[b].y, bubbles[b].r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* Mana Wisp */
    if (wisp) {
      ctx.fillStyle = "rgba(250, 204, 21, 0.3)";
      ctx.beginPath(); ctx.arc(wisp.x, wisp.y, 26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fde047";
      ctx.beginPath(); ctx.arc(wisp.x, wisp.y, 14, 0, Math.PI * 2); ctx.fill();
    }

    /* Floaters */
    ctx.font = "900 18px system-ui, sans-serif";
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
    data.ess = 14280;
    data.total = 32000;
    data.flasks = 5;
    data.lvls = { mortar: 7, still: 6, alembic: 4, kiln: 2, astral: 1, loom: 0 };
    wisp = { x: viewW * 0.75, y: viewH * 0.28, life: 5 };
    for (var i = 0; i < 16; i++) {
      bubbles.push({ x: viewW * 0.5 + (Math.random() - 0.5) * 110, y: viewH * (0.24 + Math.random() * 0.24), r: 5 + Math.random() * 9, life: 1, col: i % 2 === 0 ? "#34d399" : "#c084fc" });
    }
    floaters.push({ x: viewW * 0.5, y: viewH * 0.34, text: "+320", life: 1, col: "#6ee7b7" });
    refreshUI();
    requestAnimationFrame(loop);
  } else {
    refreshUI();
    requestAnimationFrame(loop);
  }
})();
