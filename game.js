(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const pScoreEl = document.getElementById("pScore");
  const aiScoreEl = document.getElementById("aiScore");
  const rallyEl = document.getElementById("rallyVal");
  const winsEl = document.getElementById("winsVal");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovSub = document.getElementById("ovSub");
  const playBtn = document.getElementById("playBtn");
  const adBtn = document.getElementById("adBtn");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  let W = 1280, H = 720, dpr = 1;
  let tx = 240, ty = 70, tw = 800, th = 580;
  let state = "menu", pScore = 0, aiScore = 0, rally = 0, wins = 0, muted = false, audioCtx = null;

  try { wins = parseInt(localStorage.getItem("table_rally_wins") || "0", 10) || 0; } catch (_) {}
  winsEl.textContent = String(wins);

  function saveWins() {
    winsEl.textContent = String(wins);
    try { localStorage.setItem("table_rally_wins", String(wins)); } catch (_) {}
  }

  function initAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  }

  function sfx(type) {
    if (muted || !audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.connect(g); g.connect(audioCtx.destination);
    if (type === "hit") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520 + Math.min(300, rally * 20), now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.06);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.start(now); osc.stop(now + 0.08);
    } else if (type === "point") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.setValueAtTime(880, now + 0.07);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now); osc.stop(now + 0.19);
    }
  }

  const keys = { left: false, right: false };
  const player = { x: 640, prevX: 640, w: 108, h: 16 };
  const ai = { x: 640, w: 104, h: 16 };
  const ball = { x: 640, y: 360, vx: 0, vy: 0, spin: 0, r: 10, trail: [] };
  let servePause = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth || 1280;
    H = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    tw = Math.min(W - 40, 560);
    th = Math.min(H - 96, 620);
    tx = (W - tw) * 0.5;
    ty = (H - th) * 0.5 + 16;
    player.w = Math.max(82, tw * 0.21);
    ai.w = Math.max(80, tw * 0.20);
    player.x = Math.max(tx + player.w * 0.5, Math.min(tx + tw - player.w * 0.5, player.x));
    ai.x = Math.max(tx + ai.w * 0.5, Math.min(tx + tw - ai.w * 0.5, ai.x));
  }

  function serve(toPlayer) {
    rally = 0;
    ball.x = tx + tw * 0.5;
    ball.y = ty + th * 0.5;
    ball.vx = (Math.random() - 0.5) * 240;
    ball.vy = toPlayer ? 350 : -350;
    ball.spin = 0;
    ball.trail = [];
    servePause = 0.45;
    syncHud();
  }

  function resetMatch(startLead) {
    pScore = startLead || 0;
    aiScore = 0;
    player.x = tx + tw * 0.5;
    ai.x = tx + tw * 0.5;
    serve(true);
    syncHud();
  }

  function syncHud() {
    pScoreEl.textContent = String(pScore);
    aiScoreEl.textContent = String(aiScore);
    rallyEl.textContent = String(rally);
  }

  function update(dt) {
    if (state !== "playing") return;

    player.prevX = player.x;
    if (keys.left) player.x -= 520 * dt;
    if (keys.right) player.x += 520 * dt;
    player.x = Math.max(tx + player.w * 0.5, Math.min(tx + tw - player.w * 0.5, player.x));

    const aiTarget = ball.vy < 0 ? ball.x : tx + tw * 0.5;
    const aiSpd = 340 + Math.min(180, pScore * 14);
    const diff = aiTarget - ai.x;
    ai.x += Math.max(-aiSpd * dt, Math.min(aiSpd * dt, diff));
    ai.x = Math.max(tx + ai.w * 0.5, Math.min(tx + tw - ai.w * 0.5, ai.x));

    if (servePause > 0) { servePause -= dt; return; }

    ball.vx += ball.spin * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > 14) ball.trail.shift();

    if (ball.x - ball.r < tx) { ball.x = tx + ball.r; ball.vx = Math.abs(ball.vx); }
    if (ball.x + ball.r > tx + tw) { ball.x = tx + tw - ball.r; ball.vx = -Math.abs(ball.vx); }

    const py = ty + th - 28;
    if (ball.vy > 0 && ball.y + ball.r >= py - player.h * 0.5 && ball.y - ball.r <= py + player.h * 0.5 && Math.abs(ball.x - player.x) <= player.w * 0.5 + ball.r) {
      const hitOff = (ball.x - player.x) / (player.w * 0.5);
      const paddleVel = (player.x - player.prevX) / Math.max(0.008, dt);
      const spd = Math.min(720, Math.abs(ball.vy) * 1.05 + 24);
      ball.vy = -spd;
      ball.vx = hitOff * 360 + paddleVel * 0.22;
      ball.spin = Math.max(-380, Math.min(380, paddleVel * 0.45));
      ball.y = py - player.h * 0.5 - ball.r;
      rally++;
      sfx("hit");
      syncHud();
    }

    const ay = ty + 28;
    if (ball.vy < 0 && ball.y - ball.r <= ay + ai.h * 0.5 && ball.y + ball.r >= ay - ai.h * 0.5 && Math.abs(ball.x - ai.x) <= ai.w * 0.5 + ball.r) {
      const hitOff = (ball.x - ai.x) / (ai.w * 0.5);
      const spd = Math.min(700, Math.abs(ball.vy) * 1.04 + 20);
      ball.vy = spd;
      ball.vx = hitOff * 320;
      ball.spin = -hitOff * 180;
      ball.y = ay + ai.h * 0.5 + ball.r;
      rally++;
      sfx("hit");
      syncHud();
    }

    if (ball.y > ty + th + 20) {
      aiScore++;
      sfx("point");
      checkEnd(false);
    } else if (ball.y < ty - 20) {
      pScore++;
      sfx("point");
      checkEnd(true);
    }
  }

  function checkEnd(playerScored) {
    syncHud();
    if (pScore >= 11 || aiScore >= 11) {
      state = "gameover";
      const won = pScore > aiScore;
      if (won) { wins++; saveWins(); }
      ovTitle.textContent = won ? "SET VICTORY!" : "BOT TAKES THE SET";
      ovSub.textContent = "Final Score: " + pScore + " - " + aiScore + "  |  Career Wins: " + wins;
      playBtn.textContent = "PLAY NEW SET";
      adBtn.classList.toggle("hidden", won);
      overlay.classList.remove("hidden");
      if (window.PlayDeskAds) window.PlayDeskAds.onNaturalTransition();
    } else {
      serve(!playerScored);
    }
  }

  function render() {
    ctx.fillStyle = "#061520";
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#0c3547";
    ctx.fillRect(tx, ty, tw, th);
    ctx.strokeStyle = "#34d399";
    ctx.lineWidth = 4;
    ctx.strokeRect(tx, ty, tw, th);

    ctx.strokeStyle = "rgba(255,255,255,0.2)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(tx + tw * 0.5, ty); ctx.lineTo(tx + tw * 0.5, ty + th); ctx.stroke();

    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath(); ctx.moveTo(tx - 8, ty + th * 0.5); ctx.lineTo(tx + tw + 8, ty + th * 0.5); ctx.stroke();
    ctx.setLineDash([]);

    for (let i = 0; i < ball.trail.length; i++) {
      const t = ball.trail[i];
      ctx.globalAlpha = (i + 1) / ball.trail.length * 0.45;
      ctx.fillStyle = "#fde047";
      ctx.beginPath(); ctx.arc(t.x, t.y, ball.r * ((i + 1) / ball.trail.length), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = "#f43f5e";
    ctx.beginPath(); ctx.roundRect(ai.x - ai.w * 0.5, ty + 28 - ai.h * 0.5, ai.w, ai.h, 8); ctx.fill();

    ctx.fillStyle = "#38bdf8";
    ctx.beginPath(); ctx.roundRect(player.x - player.w * 0.5, ty + th - 28 - player.h * 0.5, player.w, player.h, 8); ctx.fill();

    ctx.fillStyle = "#fef08a";
    ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();
  }

  window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = true;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = true;
  });
  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = false;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = false;
  });
  canvas.addEventListener("pointermove", (e) => {
    if (state !== "playing") return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    player.x = Math.max(tx + player.w * 0.5, Math.min(tx + tw - player.w * 0.5, x));
  });
  canvas.addEventListener("pointerdown", (e) => {
    initAudio();
    if (state !== "playing") return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    player.x = Math.max(tx + player.w * 0.5, Math.min(tx + tw - player.w * 0.5, x));
  });

  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });
  playBtn.addEventListener("click", () => { initAudio(); resetMatch(0); state = "playing"; overlay.classList.add("hidden"); });
  adBtn.addEventListener("click", () => {
    const go = () => { resetMatch(3); state = "playing"; overlay.classList.add("hidden"); };
    if (window.PlayDeskAds) window.PlayDeskAds.requestRewarded(go, go); else go();
  });

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!THUMB_MODE) update(dt);
    render();
    requestAnimationFrame(loop);
  }

  window.addEventListener("resize", resize);
  resize();

  if (THUMB_MODE) {
    state = "playing";
    overlay.classList.add("hidden");
    pScore = 8; aiScore = 6; rally = 11; wins = 4;
    player.x = tx + tw * 0.58;
    ai.x = tx + tw * 0.44;
    ball.x = tx + tw * 0.52; ball.y = ty + th * 0.44;
    for (let i = 0; i < 12; i++) ball.trail.push({ x: ball.x + (12 - i) * 6, y: ball.y + (12 - i) * 14 });
    syncHud();
  }

  requestAnimationFrame(loop);
})();
