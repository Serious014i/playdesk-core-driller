(function () {
  "use strict";

  var canvas = document.getElementById("gameCanvas");
  var ctx = canvas.getContext("2d");

  var stageVal = document.getElementById("stageVal");
  var goalVal = document.getElementById("goalVal");
  var scoreVal = document.getElementById("scoreVal");
  var muteBtn = document.getElementById("muteBtn");
  var startOverlay = document.getElementById("startOverlay");
  var resOverlay = document.getElementById("resOverlay");
  var resEye = document.getElementById("resEye");
  var resTitle = document.getElementById("resTitle");
  var resSub = document.getElementById("resSub");
  var playBtn = document.getElementById("playBtn");
  var nextBtn = document.getElementById("nextBtn");

  var THUMB_MODE = window.location.search.indexOf("thumb=1") !== -1;

  var STAGES = [
    { count: 14, goal: 4 }, { count: 18, goal: 7 }, { count: 22, goal: 10 },
    { count: 26, goal: 14 }, { count: 30, goal: 18 }, { count: 34, goal: 22 },
    { count: 38, goal: 26 }, { count: 42, goal: 31 }, { count: 46, goal: 36 },
    { count: 50, goal: 41 }, { count: 54, goal: 46 }, { count: 60, goal: 53 }
  ];
  var COLORS = ["#22d3ee", "#f472b6", "#facc15", "#a78bfa", "#34d399", "#fb7185"];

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

  var state = "start"; /* start | aim | chain | result */
  var stageIdx = 0;
  var score = 0;
  var popped = 0;
  var orbs = [];
  var blasts = [];
  var passed = false;

  function loadStage(idx) {
    stageIdx = idx % STAGES.length;
    var st = STAGES[stageIdx];
    orbs = [];
    blasts = [];
    popped = 0;
    passed = false;
    var spd = 75 + stageIdx * 5;
    for (var i = 0; i < st.count; i++) {
      var a = Math.random() * Math.PI * 2;
      orbs.push({
        x: 40 + Math.random() * (viewW - 80),
        y: 70 + Math.random() * (viewH - 110),
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: Math.max(9, Math.min(14, Math.min(viewW, viewH) * 0.02)),
        col: COLORS[i % COLORS.length],
        alive: true
      });
    }
    state = "aim";
    resOverlay.classList.add("hidden");
    updateHud();
  }

  function updateHud() {
    stageVal.textContent = (stageIdx + 1) + " / " + STAGES.length;
    goalVal.textContent = popped + " / " + STAGES[stageIdx].goal;
    scoreVal.textContent = String(score);
  }

  function spawnBlast(x, y, col, chainDepth) {
    var maxR = Math.max(46, Math.min(72, Math.min(viewW, viewH) * 0.1));
    blasts.push({ x: x, y: y, r: 8, maxR: maxR, col: col, phase: "grow", hold: 1.05, alpha: 0.72, depth: chainDepth });
  }

  playBtn.addEventListener("click", function () {
    score = 0;
    startOverlay.classList.add("hidden");
    loadStage(0);
  });

  nextBtn.addEventListener("click", function () {
    var go = function () {
      if (passed) loadStage(stageIdx + 1);
      else loadStage(stageIdx);
    };
    if (passed && (stageIdx + 1) % 3 === 0 && window.PlayDeskAds) {
      window.PlayDeskAds.request("interstitial", "stage_next", go);
    } else {
      go();
    }
  });

  canvas.addEventListener("pointerdown", function (e) {
    if (state !== "aim") return;
    var r = canvas.getBoundingClientRect();
    state = "chain";
    spawnBlast(e.clientX - r.left, e.clientY - r.top, "#ffffff", 1);
    tone(420, 0.14, "sine", 0.1, 780);
  });

  function update(dt) {
    for (var i = 0; i < orbs.length; i++) {
      var o = orbs[i];
      if (!o.alive) continue;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      if (o.x < o.r || o.x > viewW - o.r) { o.vx *= -1; o.x = Math.max(o.r, Math.min(viewW - o.r, o.x)); }
      if (o.y < 52 + o.r || o.y > viewH - o.r) { o.vy *= -1; o.y = Math.max(52 + o.r, Math.min(viewH - o.r, o.y)); }
    }

    if (state !== "chain") return;

    for (var b = blasts.length - 1; b >= 0; b--) {
      var bl = blasts[b];
      if (bl.phase === "grow") {
        bl.r += 170 * dt;
        if (bl.r >= bl.maxR) { bl.r = bl.maxR; bl.phase = "hold"; }
      } else if (bl.phase === "hold") {
        bl.hold -= dt;
        if (bl.hold <= 0) bl.phase = "shrink";
      } else {
        bl.r -= 150 * dt;
        bl.alpha = Math.max(0, bl.r / bl.maxR);
        if (bl.r <= 2) { blasts.splice(b, 1); continue; }
      }

      for (var k = 0; k < orbs.length; k++) {
        var ob = orbs[k];
        if (!ob.alive) continue;
        if (Math.hypot(ob.x - bl.x, ob.y - bl.y) < bl.r + ob.r) {
          ob.alive = false;
          popped += 1;
          var pts = 25 * Math.min(10, bl.depth);
          score += pts;
          spawnBlast(ob.x, ob.y, ob.col, bl.depth + 1);
          tone(360 + Math.min(16, popped) * 45, 0.12, "sine", 0.08, 600 + Math.min(16, popped) * 55);
          updateHud();
        }
      }
    }

    if (blasts.length === 0) {
      state = "result";
      var st = STAGES[stageIdx];
      passed = popped >= st.goal;
      resEye.textContent = passed ? "STAGE CLEARED" : "CHAIN TOO SHORT";
      resTitle.textContent = passed ? (stageIdx === STAGES.length - 1 ? "ALL 12 STAGES CLEARED!" : "EXCELLENT CHAIN!") : "TRY AGAIN";
      resSub.textContent = "Popped " + popped + " / " + st.goal + " required orbs";
      nextBtn.textContent = passed ? (stageIdx === STAGES.length - 1 ? "PLAY AGAIN" : "NEXT STAGE") : "RETRY STAGE";
      resOverlay.classList.remove("hidden");
    }
  }

  function render() {
    ctx.fillStyle = "#070615";
    ctx.fillRect(0, 0, viewW, viewH);

    for (var b = 0; b < blasts.length; b++) {
      var bl = blasts[b];
      ctx.globalAlpha = bl.alpha * 0.42;
      ctx.fillStyle = bl.col;
      ctx.beginPath(); ctx.arc(bl.x, bl.y, bl.r, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = bl.alpha;
      ctx.strokeStyle = bl.col;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (var i = 0; i < orbs.length; i++) {
      var o = orbs[i];
      if (!o.alive) continue;
      ctx.fillStyle = o.col;
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.beginPath(); ctx.arc(o.x - o.r * 0.3, o.y - o.r * 0.3, o.r * 0.3, 0, Math.PI * 2); ctx.fill();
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
    loadStage(5);
    state = "chain";
    startOverlay.classList.add("hidden");
    popped = 19;
    score = 4850;
    blasts = [
      { x: 460, y: 340, r: 72, maxR: 72, col: "#22d3ee", alpha: 0.8 },
      { x: 545, y: 295, r: 68, maxR: 72, col: "#f472b6", alpha: 0.85 },
      { x: 630, y: 375, r: 72, maxR: 72, col: "#facc15", alpha: 0.85 },
      { x: 715, y: 315, r: 62, maxR: 72, col: "#a78bfa", alpha: 0.9 },
      { x: 580, y: 445, r: 64, maxR: 72, col: "#34d399", alpha: 0.85 }
    ];
    updateHud();
    requestAnimationFrame(loop);
  } else {
    loadStage(0);
    state = "start";
    requestAnimationFrame(loop);
  }
})();
