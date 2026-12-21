// Drag Shot Basketball - Camera / layout and input (drag aim, buttons, keys, pause on hide).
// Classic script: shares top-level names with the other js/ files (load order = file number).
'use strict';

// ---------------------------------------------------------------- camera / layout
let cam = { sc: 50, ox: 0, oy: 0 };
function layout() {
  const r = canvas.getBoundingClientRect();
  W = Math.max(1, r.width); H = Math.max(1, r.height);
  dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ui = Math.max(0.55, Math.min(1.6, Math.min(W, H) / 720));
}
function fitCamera() {
  const v = G.A ? BTS.ARCADE.view : course().view;
  const hud = (G.A ? 108 : 78) * ui, pad = 14 * ui;   // arcade HUD (v9): time / bar / score / best stacked in the middle
  const vw = v.x1 - v.x0, vh = v.y1 - v.y0;
  const aw = W - (G.A ? 0 : pad * 2), ah = H - hud - pad * 2;   // arcade: no side padding, the court edge is the screen edge
  const sc = Math.max(1, Math.min(aw / vw, ah / vh));
  const top = hud + pad + (ah - vh * sc) * 0.8;   // spare height (portrait) goes above the court, not under the floor
  let oy = top + vh * sc + v.y0 * sc;
  if (G.A) {
    // 세로화면 구도 (A): the court goes up until the highest checked hoop's board / best shot sits right under the HUD;
    // the rest of a tall screen is ground under the court. Fixed per screen (not per goal). Landscape: unchanged.
    const hudBottom = 113 * ui + Math.max(12, BTS.BALL_R * sc);
    oy = Math.min(oy, hudBottom + BTS.arcadeNeedTop() * sc);
  }
  cam = { sc, ox: (W - vw * sc) / 2 - v.x0 * sc, oy };
}
// 화면순환 기획 (screen edge = wrap edge): in arcade the game area is exactly the court's width. On screens wider
// than that the rest is cropped (drawCrop), so the ball never vanishes while background is still showing.
function gameArea() {
  if (!G.A) return { x0: 0, x1: W };
  const v = BTS.ARCADE.view;
  return { x0: Math.max(0, cam.ox + v.x0 * cam.sc), x1: Math.min(W, cam.ox + v.x1 * cam.sc) };
}
// 세로 모드 하단 드래그 보조 영역: on a portrait screen the ground under the raised court is a place to start the same
// drag. From the court strip (+12 px) down to a 16 px bottom margin, the game area's width; only when it is at least
// 160 px tall. A drag started here works exactly like one started on the ball (same rights, same vector).
function lowerPad() {
  if (!G.A || H <= W) return null;
  const ga = gameArea(), top = sy(0) + Math.max(8, 0.55 * cam.sc) + 12 * ui, bottom = H - 16 * ui;
  return bottom - top >= 160 ? { x0: ga.x0, x1: ga.x1, y0: top, y1: bottom } : null;
}
// world y that stays clear of the arcade HUD (BEST line bottom + safe margin max(12 px, ball radius))
function roomTop() {
  fitCamera();
  const hudBottom = 113 * ui + Math.max(12, BTS.BALL_R * cam.sc);
  return (cam.oy - hudBottom) / cam.sc;
}
const sx = (x) => cam.ox + x * cam.sc;
const sy = (y) => cam.oy - y * cam.sc;
// Drag length is measured against the screen, not the world, so power feels the same on every screen size.
function dragRefPx() { return Math.max(140, Math.min(300, Math.min(W, H) * 0.32)); }

// ---------------------------------------------------------------- input
// round HUD buttons (mute top right, PAUSE top left): at least 44 px across as drawn (첫 진입 안내 v007), so the icon
// itself is a full touch target on phones
const hudRound = () => { const r = Math.max(22, 28 * ui); return { r, inset: Math.max(r + 4, 44 * ui), y: Math.max(r + 4, 40 * ui) }; };
function muteBtn() { const h = hudRound(); return { x: gameArea().x1 - h.inset, y: h.y, r: h.r }; }
const BTN_HIT_MIN = 22;   // touch targets are at least 44 CSS px across, however small the icon is drawn
// PAUSE (Basic Launch A): timed runs only (TUTORIAL has its CHANGE DIFFICULTY there), top left of the game area mirroring
// the mute button; opens the difficulty choice like ESC, so phones can reach the modes and TUTORIAL too
function pauseShown() { return MODE === 'arcade' && !!G.A && !G.A.practice && G.A.phase !== 'over' && !G.select; }
function pauseBtn() {
  const h = hudRound(), x = gameArea().x0 + h.inset, y = h.y, r = h.r, hr = Math.max(BTN_HIT_MIN, r + 10 * ui);
  return { x, y, r, w: hr * 2, h: hr * 2 };
}
function againBtn() {   // arcade result (UI v002) places the button under its content; Tour keeps the old spot
  if (G.select) return selectLayout().play;   // the difficulty screen's PLAY
  if (G.A && G.A.phase === 'over' && G.resultBtn) return G.resultBtn;
  return { x: W / 2, y: H / 2 + 120 * ui, w: 300 * ui, h: 76 * ui };
}

// End a drag. Without a launch, an arcade ball that was grabbed is let go where it was held (it drops).
function endAim(launching) {
  if (G.aim && canvas.hasPointerCapture && canvas.hasPointerCapture(G.aim.id)) {
    try { canvas.releasePointerCapture(G.aim.id); } catch (e) { /* already released */ }
  }
  if (G.aim && !launching && !G.aim.moving && G.A && G.shot && G.shot.state === 'aim') BTS.release(G.shot);   // v7: a flying ball is left alone
  G.aim = null;
}
function cancelAim() { endAim(false); }

function aimVec() {
  if (!G.aim) return null;
  const k = BTS.AIM.maxDrag / dragRefPx();
  return BTS.aimFromDrag(G.aim.dx * k, -G.aim.dy * k);
}

// Arcade grab area (기획 v5): around the ball as it is now. A resting ball keeps the wide Tour-style area;
// a moving one uses max(48 px, 3 x the ball radius on screen).
function grabRadius(s) {
  const moving = s.state !== 'aim' && !s.resting;
  return moving ? Math.max(48, BTS.BALL_R * cam.sc * 3) : Math.max(2.2 * cam.sc, 90 * ui);
}

canvas.addEventListener('pointerdown', (e) => {
  Sfx.ensure();
  G.input = true;                                     // the player has started (gameplayStart, 90_main.js)
  canvas.focus({ preventScroll: true });
  const px = e.offsetX, py = e.offsetY;
  const inBox = (b) => !!b && px >= b.x - b.w / 2 && px <= b.x + b.w / 2 && py >= b.y - b.h / 2 && py <= b.y + b.h / 2;
  // TUTORIAL's CHANGE DIFFICULTY works at any moment of practice, even with another finger while aiming (that aim is
  // cancelled); it opens the choice on release
  if (!G.select && !G.btnDown && G.A && G.A.practice && inBox(G.hudDiffBtn)) {
    cancelAim();
    G.btnDown = { id: e.pointerId, inside: true, box: 'hudDiff' }; try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ }
    e.preventDefault(); return;
  }
  if (!G.btnDown && pauseShown() && Math.hypot(px - pauseBtn().x, py - pauseBtn().y) <= pauseBtn().w / 2) {   // same for PAUSE
    cancelAim();
    G.btnDown = { id: e.pointerId, inside: true, box: 'pause' }; try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ }
    e.preventDefault(); return;
  }
  if (G.aim) return;                                  // one pointer at a time; extra fingers ignored
  const m = muteBtn();
  if (Math.hypot(px - m.x, py - m.y) < Math.max(BTN_HIT_MIN, m.r + 10 * ui)) { if (!Sfx.platformMuted) { Sfx.setMuted(!Sfx.muted); Sfx.play('click'); } return; }   // the platform's mute can't be undone here
  if (G.select) {                                     // difficulty screen: cards pick, PLAY starts (on release)
    if (G.btnDown) return;
    const L = selectLayout();
    const card = L.cards.find(c => px >= c.x && px <= c.x + c.w && py >= c.y && py <= c.y + c.h);
    if (card) { G.select.pressed = card.d; if (card.d !== G.select.choice) { G.select.choice = card.d; Sfx.play('click'); } return; }
    if (L.back && px >= L.back.x && px <= L.back.x + L.back.w && py >= L.back.y && py <= L.back.y + L.back.h) { G.select = null; Sfx.play('click'); return; }
    if (inBox(L.play)) { G.btnDown = { id: e.pointerId, inside: true, box: 'again' }; try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ } }
    return;
  }
  if (G.A && G.A.phase === 'over' && !G.btnDown && inBox(G.diffBtn)) {   // result: back to the choice (new run only, on release)
    G.btnDown = { id: e.pointerId, inside: true, box: 'diff' }; try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ } return;
  }
  if (G.tourDone || (G.A && G.A.phase === 'over')) {
    if (G.btnDown) return;
    const b = againBtn();
    if (Math.abs(px - b.x) < b.w / 2 && Math.abs(py - b.y) < b.h / 2) {
      G.btnDown = { id: e.pointerId, inside: true, box: 'again' };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ }
    }
    return;
  }
  if (G.paused) return;
  let s = G.shot, moving = false;
  if (G.A) {
    const A = G.A;
    if (A.phase !== 'play' || (A.started && A.timeLeft <= 0)) return;
    if (!BTS.grabbable(s)) return;                   // in the air before any contact, or already scored
    const b = s.ball, pad = lowerPad();
    const onBall = Math.hypot(px - sx(b.x), py - sy(b.y)) <= grabRadius(s);
    const onPad = !!pad && px >= pad.x0 && px <= pad.x1 && py >= pad.y0 && py <= pad.y1;
    if (!onBall && !onPad) { PT.log('tap_outside', {}); return; }
    G.A.inputSource = onBall ? 'ball' : 'lower_pad';
    const onTop = s.state !== 'aim' && s.floorHits === 0 && s.supportHits > 0 && s.t - s.supportT < 0.25;
    if (onTop) {
      // 장애물 위 정지: a ball held up by an obstacle top is held where it is, like a floor ball (cancel -> it drops back)
      const at = { x: b.x, y: b.y };
      G.A.grabFrom = 'obstacle_top';
      G.lastTrail = G.trail.length ? G.trail : G.lastTrail;
      G.shot = s = BTS.createShot(G.course, at);
      G.trail = [];
    } else if (s.state !== 'aim' && s.floorHits === 0) {
      // 기획 v7: after a rim touch the ball keeps flying while you aim; nothing about it changes until you let go,
      // then the new shot leaves from wherever the ball is at that moment
      G.A.grabFrom = 'rim'; moving = true;
    } else if (s.state !== 'aim') {
      // 기획 v3: a ball bouncing / rolling on the floor is held where it is; the drag starts at the press point
      const at = { x: b.x, y: Math.max(BTS.BALL_R, b.y) };
      G.A.grabFrom = s.floorHits > 0 ? 'floor' : 'drop';
      G.lastTrail = G.trail.length ? G.trail : G.lastTrail;
      G.shot = s = BTS.createShot(G.course, at);
      G.trail = [];
    } else G.A.grabFrom = 'rest';
  } else {
    if (s.state !== 'aim') return;                   // Tour: no second launch while the ball flies
    const b = s.ball;
    if (Math.hypot(px - sx(b.x), py - sy(b.y)) > Math.max(2.2 * cam.sc, 90 * ui)) { PT.log('tap_outside', {}); return; }
  }
  G.touchUI = e.pointerType === 'touch';
  G.aim = { id: e.pointerId, sx: px, sy: py, dx: 0, dy: 0, moving, pad: !!G.A && G.A.inputSource === 'lower_pad' };
  G.hintOn = false;
  if (G.A && G.A.started) startGoalClock('press');   // goals 2+: an accepted press starts the clock, no drag needed
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ }
  e.preventDefault();
});
// PLAY on the difficulty screen: a timed mode is remembered only now (a real start; TUTORIAL never), and the run
// starts fresh in it (score 0, first goal, full time). Leaving a practice run is not a loss: no result, no best.
function startFromSelect() {
  const d = G.select.choice, from = G.select.from;
  G.select = null;
  if (d !== 'tutorial') store('difficulty', d);
  Sfx.play('click');
  if (G.A && G.A.practice) PT.log('tutorial_exit', { to: d, goals: G.A.goals, score: G.A.score });
  else if (G.A && from === 'pause') PT.log('run_abandon', { to: d, goals: G.A.goals, score: G.A.score, round_no: G.A.roundNo });   // ESC mid-run: no result, no best
  PT.log('difficulty_selected', { difficulty: d, from, difficulty_config_version: BTS.ARCADE.DIFFICULTY_CONFIG_VERSION });
  arcadeStart(d);
}
// the choice over a running practice / run (ESC): aiming is cancelled and the ball, obstacles and clock stand still
// (90_main.js) until BACK (the run goes on as it was) or PLAY (a new run)
function openSelect(choice, from) {
  cancelAim();
  G.select = { choice, from };
  Sfx.play('click');
  PT.log('difficulty_menu_open', { from });
}
// BACK only where there is a game to go back to (not the warm-up's end: its next step is the real run)
function selectHasBack() { return !!G.select && G.select.from !== 'boot' && G.select.from !== 'onboard'; }
function overAgain(e) {
  const box = G.btnDown && G.btnDown.box, b = box === 'diff' ? G.diffBtn : box === 'hudDiff' ? G.hudDiffBtn : box === 'pause' ? pauseBtn() : againBtn();
  return !!b && Math.abs(e.offsetX - b.x) < b.w / 2 && Math.abs(e.offsetY - b.y) < b.h / 2;
}
function releaseBtn(e, act) {
  if (!G.btnDown || e.pointerId !== G.btnDown.id) return false;
  const hit = act && overAgain(e), box = G.btnDown.box;
  G.btnDown = null;
  if (hit && box === 'diff' && G.A && G.A.phase === 'over') { openSelect(G.A.diff, 'result'); return true; }
  if (box === 'hudDiff') {   // TUTORIAL: CHANGE DIFFICULTY; the first-time warm-up: SKIP
    if (hit && G.A && G.A.practice && !G.select) { if (G.A.onboard) { Sfx.play('click'); finishOnboarding('skip'); } else openSelect(defaultDifficulty(), 'tutorial'); }
    return true;
  }
  if (box === 'pause') { if (hit && pauseShown()) openSelect(G.A.diff, 'pause'); return true; }
  if (hit && G.select) { startFromSelect(); return true; }
  if (hit && (G.tourDone || (G.A && G.A.phase === 'over'))) {
    Sfx.play('click');
    PT.log('retry_selected', { context: G.tourDone ? 'tour_complete' : 'arcade_over' });
    if (G.tourDone) restartTour(); else arcadeStart();
  }
  return true;
}
canvas.addEventListener('pointermove', (e) => {
  if (G.btnDown && e.pointerId === G.btnDown.id) G.btnDown.inside = overAgain(e);
  if (!G.aim || e.pointerId !== G.aim.id) return;
  G.aim.dx = e.offsetX - G.aim.sx; G.aim.dy = e.offsetY - G.aim.sy;
});
canvas.addEventListener('pointerup', (e) => {
  if (G.select) G.select.pressed = null;            // card press look ends on release
  if (releaseBtn(e, true)) return;
  if (!G.aim || e.pointerId !== G.aim.id) return;
  G.aim.dx = e.offsetX - G.aim.sx; G.aim.dy = e.offsetY - G.aim.sy;
  const inside = e.offsetX >= 0 && e.offsetY >= 0 && e.offsetX <= W && e.offsetY <= H;
  const a = aimVec();
  const ok = inside && a && a.valid && !(G.A && G.A.started && G.A.timeLeft <= 0);
  const moving = G.aim.moving;
  endAim(ok);
  if (!ok) {                                        // released off-screen, too short or time is up: safe cancel
    PT.log('aim_cancel', { reason: !inside ? 'off_screen' : a && a.valid ? 'time_up' : 'too_short' });
    return;
  }
  if (moving && G.A) {
    // re-shoot from where the flying ball is right now (its old flight ends here, its speed is not added)
    const old = G.shot;
    if (old.made || G.A.phase !== 'play') return;
    if (old.launched && !old.result) logResolved(false, Object.assign({ reshot_in_air: true }, arcadeShotFields()));
    G.lastTrail = G.trail.length ? G.trail : G.lastTrail;
    G.shot = BTS.createShot(G.course, { x: old.ball.x, y: Math.max(BTS.BALL_R, old.ball.y) });
  }
  if (BTS.launch(G.shot, a.vx, a.vy)) {
    if (G.A) spawnLaunchFx(G.shot.ball, a.vx, a.vy);
    const now = performance.now();
    G.shots++; G.courseShots++; G.launchAt = now;
    const extra = {};
    if (G.A) {
      const A = G.A;
      if (A.guideOn) { A.guideOn = false; A.guideFadeT = 0.15; }   // first-shot guide fades out over 0.15 s
      if (A.roundShots >= 1) chainReset('second_launch');            // a re-shot on the same goal can't keep the chain
      G.launchCount = (G.launchCount || 0) + 1;                     // the pad's text gets quieter after 2 launches
      A.roundShots++; A.launchX = G.shot.ball.x;
      if (A.roundShots === 2) A.streak = 0;          // a second launch at the same goal ends the first-try streak
      Object.assign(extra, { regrab: A.grabFrom, air_reshoot: G.shot.ball.y > BTS.BALL_R + 0.05,
        time_to_reaim_ms: A.permAt ? Math.round(now - A.permAt) : null, time_left_on_goal: +A.timeLeft.toFixed(2) });
      A.permAt = 0; A.stillT = 0;
    }
    if (G.firstShotMs === null) {
      G.firstShotMs = Math.round(now - G.readyAt);
      PT.log('first_shot', { ready_to_shot_ms: G.firstShotMs });
    }
    PT.log('shot_fired', Object.assign({ shot_no: G.shots, course_attempt: G.courseShots, power: +a.power.toFixed(2) }, extra));
    G.trail = [];
    Sfx.play('shoot', 0.5 + a.power * 0.5);
    // user rule 2026-10-31: the run's clock starts when the FIRST ball is released (aiming / cancelling the first
    // shot costs no time: an easier first round), and the start whistle sounds at that same moment, once per run.
    // TUTORIAL: no clock, no whistle.
    if (G.A && !G.A.started) { G.A.started = true; if (!G.A.practice) { startGoalClock('first_release'); Sfx.play('run_start'); } }
  }
});
canvas.addEventListener('pointercancel', (e) => { releaseBtn(e, false); if (G.aim && e.pointerId === G.aim.id) cancelAim(); });
canvas.addEventListener('lostpointercapture', (e) => { if (G.aim && e.pointerId === G.aim.id) cancelAim(); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ESC (user 2026-10-31): in any mode, TUTORIAL included, opens the difficulty choice and the game pauses behind it (ball,
// obstacles, clock); BACK or ESC again goes on as it was, PLAY starts the chosen mode fresh. On the result screen it is the
// same as CHANGE DIFFICULTY. The PAUSE button does the same on touch screens.
function escMenu() {
  if (MODE !== 'arcade' || !G.A || G.paused) return;
  G.btnDown = null;
  if (G.select) { if (selectHasBack()) { G.select = null; Sfx.play('click'); PT.log('difficulty_menu_close', { by: 'esc' }); } return; }
  if (G.A.onboard) { Sfx.play('click'); finishOnboarding('skip'); return; }   // the warm-up: ESC = SKIP
  openSelect(G.A.practice ? defaultDifficulty() : G.A.diff, G.A.phase === 'over' ? 'result' : G.A.practice ? 'tutorial' : 'pause');
}
window.addEventListener('keydown', (e) => {
  G.input = true;
  if (e.code === 'Escape' && !e.repeat) { Sfx.ensure(); escMenu(); e.preventDefault(); return; }
  if (e.code === 'KeyM' && !e.repeat) { Sfx.ensure(); if (!Sfx.platformMuted) { Sfx.setMuted(!Sfx.muted); Sfx.play('click'); } e.preventDefault(); }
});

function setPaused(p) {
  G.paused = p;
  // hidden: gameplayStop (the main loop starts it again); back: audio resumes (or on the next tap if the browser wants a
  // gesture) and the frame clock restarts so no time jump (GPT 종합점검 F01: this branch had slid into the comment)
  if (p) { cancelAim(); Sfx.suspend(); }
  else { Sfx.ensure(); lastT = performance.now(); }
}
document.addEventListener('visibilitychange', () => setPaused(document.hidden));
window.addEventListener('blur', () => cancelAim());
window.addEventListener('resize', () => { cancelAim(); layout(); });   // rotation cancels aiming
