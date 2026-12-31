(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var lvlVal = document.getElementById("lvlVal");
  var holdVal = document.getElementById("holdVal");
  var tryVal = document.getElementById("tryVal");
  var clearBtn = document.getElementById("clearBtn");
  var muteBtn = document.getElementById("muteBtn");
  var winOverlay = document.getElementById("winOverlay");
  var winTitle = document.getElementById("winTitle");
  var winSub = document.getElementById("winSub");
  var nextBtn = document.getElementById("nextBtn");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var MISSIONS = [
    { name: "LOW ORBIT", mass: 5200000, planetR: 46, padDist: 165, minR: 130, maxR: 205, moon: null },
    { name: "MEDIUM RING", mass: 5800000, planetR: 48, padDist: 205, minR: 170, maxR: 240, moon: null },
    { name: "TIGHT CORRIDOR", mass: 6200000, planetR: 50, padDist: 185, minR: 158, maxR: 212, moon: null },
    { name: "HIGH TRANSFER", mass: 6600000, planetR: 46, padDist: 145, minR: 195, maxR: 255, moon: null },
    { name: "LUNAR GRAVITY", mass: 5800000, planetR: 46, padDist: 175, minR: 145, maxR: 215, moon: { dist: 270, r: 18, mass: 700000, spd: 0.45 } },
    { name: "SUPER EARTH", mass: 8200000, planetR: 58, padDist: 215, minR: 182, maxR: 246, moon: null },
    { name: "INNER SKIM", mass: 5400000, planetR: 48, padDist: 155, minR: 112, maxR: 166, moon: null },
    { name: "BINARY DRIFT", mass: 6400000, planetR: 48, padDist: 190, minR: 160, maxR: 222, moon: { dist: 265, r: 20, mass: 950000, spd: -0.55 } }
  ];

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
  var stars = [];
  for (var s = 0; s < 100; s++) stars.push({ x: Math.random(), y: Math.random(), r: 0.8 + Math.random() * 1.5, a: 0.3 + Math.random() * 0.6 });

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

  var mIdx = 0;
  var sat = null;
  var drag = null;
  var holdTime = 0;
  var launches = 0;
  var moonAng = 0.8;
  var won = false;

  function padPos() {
    var ms = MISSIONS[mIdx];
    return { x: viewW * 0.5 - ms.padDist, y: viewH * 0.52 };
  }

  function loadMission(idx) {
    mIdx = idx % MISSIONS.length;
    sat = null;
    drag = null;
    holdTime = 0;
    launches = 0;
    won = false;
    winOverlay.classList.add("hidden");
    updateHud();
  }

  function updateHud() {
    lvlVal.textContent = (mIdx + 1) + " / " + MISSIONS.length;
    holdVal.textContent = holdTime.toFixed(1) + " / 4.0s";
    tryVal.textContent = String(launches);
  }

  clearBtn.addEventListener("click", function () { sat = null; holdTime = 0; updateHud(); });
  nextBtn.addEventListener("click", function () {
    if ((mIdx + 1) % 3 === 0 && window.PlayDeskAds) {
      window.PlayDeskAds.request("interstitial", "next_mission", function () { loadMission(mIdx + 1); });
    } else {
      loadMission(mIdx + 1);
    }
  });

  canvas.addEventListener("pointerdown", function (e) {
    if (won) return;
    var r = canvas.getBoundingClientRect();
    var mx = e.clientX - r.left;
    var my = e.clientY - r.top;
    drag = { sx: mx, sy: my, cx: mx, cy: my };
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!drag) return;
    var r = canvas.getBoundingClientRect();
    drag.cx = e.clientX - r.left;
    drag.cy = e.clientY - r.top;
  });
  window.addEventListener("pointerup", function () {
    if (!drag || won) return;
    var vx = (drag.sx - drag.cx) * 2.1;
    var vy = (drag.sy - drag.cy) * 2.1;
    drag = null;
    if (Math.hypot(vx, vy) > 25) {
      var pp = padPos();
      sat = { x: pp.x, y: pp.y, vx: vx, vy: vy, trail: [] };
      holdTime = 0;
      launches += 1;
      tone(320, 0.16, "triangle", 0.09, 640);
      updateHud();
    }
  });

  function accelAt(x, y, mAng) {
    var ms = MISSIONS[mIdx];
    var cx = viewW * 0.5;
    var cy = viewH * 0.52;
    var dx = cx - x, dy = cy - y;
    var d2 = Math.max(900, dx * dx + dy * dy);
    var d = Math.sqrt(d2);
    var ax = (ms.mass / d2) * (dx / d);
    var ay = (ms.mass / d2) * (dy / d);
    if (ms.moon) {
      var mx = cx + Math.cos(mAng) * ms.moon.dist;
      var my = cy + Math.sin(mAng) * ms.moon.dist;
      var mdx = mx - x, mdy = my - y;
      var md2 = Math.max(400, mdx * mdx + mdy * mdy);
      var md = Math.sqrt(md2);
      ax += (ms.moon.mass / md2) * (mdx / md);
      ay += (ms.moon.mass / md2) * (mdy / md);
    }
    return { ax: ax, ay: ay };
  }

  function update(dt) {
    var ms = MISSIONS[mIdx];
    if (ms.moon) moonAng += ms.moon.spd * dt;
    if (won || !sat) return;

    var sub = dt / 3;
    var cx = viewW * 0.5;
    var cy = viewH * 0.52;

    for (var s = 0; s < 3; s++) {
      var ac = accelAt(sat.x, sat.y, moonAng);
      sat.vx += ac.ax * sub;
      sat.vy += ac.ay * sub;
      sat.x += sat.vx * sub;
      sat.y += sat.vy * sub;

      var d = Math.hypot(sat.x - cx, sat.y - cy);
      if (d < ms.planetR + 7 || d > Math.max(viewW, viewH) * 0.9) {
        sat = null;
        holdTime = 0;
        tone(150, 0.22, "sawtooth", 0.1, 55);
        updateHud();
        return;
      }
    }

    sat.trail.push({ x: sat.x, y: sat.y });
    if (sat.trail.length > 90) sat.trail.shift();

    var dist = Math.hypot(sat.x - cx, sat.y - cy);
    if (dist >= ms.minR && dist <= ms.maxR) {
      holdTime += dt;
      if (holdTime >= 4.0) {
        won = true;
        winTitle.textContent = ms.name + " LOCKED!";
        winSub.textContent = "Stabilized in " + launches + " launch" + (launches === 1 ? "" : "es") + ".";
        tone(523, 0.16, "sine", 0.11, 1046);
        setTimeout(function () { winOverlay.classList.remove("hidden"); }, 220);
      }
    } else {
      holdTime = Math.max(0, holdTime - dt * 1.4);
    }
    updateHud();
  }

  function render() {
    var ms = MISSIONS[mIdx];
    ctx.fillStyle = "#040814";
    ctx.fillRect(0, 0, viewW, viewH);

    /* Stars */
    for (var s = 0; s < stars.length; s++) {
      ctx.fillStyle = "rgba(220, 240, 255, " + stars[s].a + ")";
      ctx.beginPath(); ctx.arc(stars[s].x * viewW, stars[s].y * viewH, stars[s].r, 0, Math.PI * 2); ctx.fill();
    }

    var cx = viewW * 0.5;
    var cy = viewH * 0.52;

    /* Target Orbit Band */
    ctx.strokeStyle = holdTime > 0 ? "rgba(52, 211, 153, 0.32)" : "rgba(52, 211, 153, 0.16)";
    ctx.lineWidth = ms.maxR - ms.minR;
    ctx.beginPath();
    ctx.arc(cx, cy, (ms.minR + ms.maxR) * 0.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(52, 211, 153, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.arc(cx, cy, ms.minR, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, ms.maxR, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);

    /* Planet */
    var pg = ctx.createRadialGradient(cx - 12, cy - 12, 6, cx, cy, ms.planetR);
    pg.addColorStop(0, "#7dd3fc");
    pg.addColorStop(0.55, "#0284c7");
    pg.addColorStop(1, "#0f172a");
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.arc(cx, cy, ms.planetR, 0, Math.PI * 2); ctx.fill();

    /* Moon if present */
    if (ms.moon) {
      var mx = cx + Math.cos(moonAng) * ms.moon.dist;
      var my = cy + Math.sin(moonAng) * ms.moon.dist;
      ctx.fillStyle = "#cbd5e1";
      ctx.beginPath(); ctx.arc(mx, my, ms.moon.r, 0, Math.PI * 2); ctx.fill();
    }

    /* Launch Pad */
    var pp = padPos();
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(pp.x, pp.y, 12, 0, Math.PI * 2); ctx.stroke();

    /* Predicted Trajectory when dragging */
    if (drag) {
      var pvx = (drag.sx - drag.cx) * 2.1;
      var pvy = (drag.sy - drag.cy) * 2.1;
      var simX = pp.x, simY = pp.y, simVx = pvx, simVy = pvy;
      ctx.fillStyle = "rgba(253, 224, 71, 0.72)";
      for (var k = 0; k < 42; k++) {
        var ac = accelAt(simX, simY, moonAng);
        simVx += ac.ax * 0.04;
        simVy += ac.ay * 0.04;
        simX += simVx * 0.04;
        simY += simVy * 0.04;
        if (Math.hypot(simX - cx, simY - cy) < ms.planetR) break;
        if (k % 2 === 0) {
          ctx.beginPath(); ctx.arc(simX, simY, 3, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    /* Satellite & Trail */
    if (sat) {
      for (var t = 1; t < sat.trail.length; t++) {
        ctx.strokeStyle = "rgba(56, 189, 248, " + ((t / sat.trail.length) * 0.75) + ")";
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(sat.trail[t - 1].x, sat.trail[t - 1].y); ctx.lineTo(sat.trail[t].x, sat.trail[t].y); ctx.stroke();
      }
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(sat.x, sat.y, 7, 0, Math.PI * 2); ctx.fill();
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

  loadMission(0);
  if (THUMB_MODE) {
    resize();
    loadMission(4);
    var cx = viewW * 0.5, cy = viewH * 0.52;
    var r = 180;
    sat = { x: cx + r * 0.7, y: cy - r * 0.71, trail: [] };
    for (var i = 0; i < 65; i++) {
      var a = -0.8 - i * 0.07;
      sat.trail.unshift({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
    holdTime = 2.8;
    launches = 1;
    updateHud();
    requestAnimationFrame(loop);
  } else {
    requestAnimationFrame(loop);
  }
})();
