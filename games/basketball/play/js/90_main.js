// Drag Shot Basketball - Main loop and boot (load last).
// Classic script: shares top-level names with the other js/ files (load order = file number).
'use strict';

// ---------------------------------------------------------------- main loop
let lastT = performance.now();
// An error in one frame must not stop the game for good (QA 2026-11-06): it is logged, that frame is dropped, and the next
// one is always scheduled. The canvas state is put back without clearing it, so a repeating draw error still leaves a picture.
function frame(now) {
  try { step(now); } catch (e) { logError('frame', e); recoverCanvas(); }
  schedule();
}
function recoverCanvas() {
  for (let i = 0; i < 64; i++) ctx.restore();   // whatever save() the failed draw left open (restoring an empty stack does nothing)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.setLineDash([]); ctx.shadowBlur = 0;
  if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '0px';
}
function step(now) {
  const dt = Math.min(0.1, Math.max(0, (now - lastT) / 1000));
  lastT = now;
  if (!G.paused) {
    G.time += dt;
    if (!G.select) {   // the difficulty choice stops the world behind it (ball, obstacles, clock); after BACK the run goes on as it was
      BTS.advance(G.shot, G.A ? dt * BTS.ARCADE.timeScale : dt);   // 템포 조정: arcade ball runs 1.12x, timers stay real
      handleEvents();
      updateFlow(dt); G.lastDt = dt;
    }
    // BGM ducks to 0.7 (−3 dB) in the last 3 s (tick first) and stays low on the result screen
    // CrazyGames gameplayStart/Stop. Since the game opens straight on a run (1.41), gameplay counts as started only once
    // the page has finished loading and the player has touched / pressed something: a gameplayStart sent right at SDK
    // init, before the page's load, was not picked up by the portal (QA log: sdkInit, gameLoaded, no gameplayStart)
    if (G.A) Sfx.setBgm(G.A.phase === 'over' || (G.A.timerOn && G.A.timeLeft <= 3) ? 0.7 : 1);
  }
  draw();
}
const useTimer = QA_HOOKS && /[?&]timer\b/.test(location.search);   // QA: the app preview pane can pause rAF
function schedule() { if (useTimer) setTimeout(() => frame(performance.now()), 16); else requestAnimationFrame(frame); }

// every event a browser may count as the user's go-ahead for sound: a touch counts only when the finger lifts
// (touchend / pointerup), a mouse when pressed
const WAKE_EVENTS = ['pointerdown', 'mousedown', 'touchstart', 'pointerup', 'touchend', 'mouseup', 'keydown', 'click'];
function boot() {
  layout();
  if (MODE === 'arcade') {
    // Basic Launch A (GPT 2026-11-02): no choice screen first — the game opens straight on a run of the last timed mode
    // really played (a new player: EASY), the first ball and guide ready. The choice is in PAUSE / ESC / the result.
    // A mode that arrives later with the SDK data only applies from the next choice (the run is never swapped).
    migrateBest();
    if (isNewPlayer()) startOnboarding();
    else arcadeStart(defaultDifficulty());
  } else startCourse(0);
  G.readyAt = performance.now();
  // BGM from the first frame: start audio now (works where the browser allows autoplay); otherwise the browser holds it
  // until the first tap / key anywhere on the page (not only a throw), which resumes it
  // 왓바랩: 소리는 첫 터치 뒤에 켠다(배경음악 파일도 그때 내려받음)
  const wake = () => { Sfx.ensure(); if (Sfx.running) for (const ev of WAKE_EVENTS) removeEventListener(ev, wake, true); };
  for (const ev of WAKE_EVENTS) addEventListener(ev, wake, true);
  PT.log('session_start', { screen: Math.round(W) + 'x' + Math.round(H), ua: navigator.userAgent.slice(0, 200) });
  PT.log('game_ready', { load_ms: Math.round(G.readyAt) });
  schedule();
}

if (QA_HOOKS) window.__bts = { G, BTS, BUILD_ID, MODE, aimVec, Sfx, draw, bgCache, get cam() { return cam; }, dragRefPx };   // QA

if (typeof qaStartup !== 'function' || !qaStartup()) boot();   // 80_playtest.js is optional
