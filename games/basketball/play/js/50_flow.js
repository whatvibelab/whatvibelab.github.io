// Drag Shot Basketball - Shot events -> results, popups and particle updates.
// Classic script: shares top-level names with the other js/ files (load order = file number).
'use strict';

// ---------------------------------------------------------------- shot results / fx
function handleEvents() {
  const s = G.shot;
  const goalNow = s.events.some(ev => ev.type === 'goal');   // the goal effect wins over contact accents
  for (const ev of s.events) {
    const v = Math.max(0.2, Math.min(1, (ev.speed || 6) / 10));
    if ((ev.type === 'rim' || ev.type === 'board' || ev.type === 'wall') && !goalNow) spawnHitFx(ev);
    if ((ev.type === 'rim' || ev.type === 'board' || ev.type === 'wall') && G.A && s.launched && !s.made) chainReset('contact');
    if (ev.type === 'wall' && ev.obstacle === 'O12') G.padHitT = G.time;   // pad squash pose once per real contact
    if (ev.type === 'rim') { Sfx.play('rim', v); G.netAmp = Math.max(G.netAmp, 0.25 * v); }
    else if (ev.type === 'board') Sfx.play('board', v);
    else if (ev.type === 'wall') {                    // O9 / O12 / O13 have their own hit sounds; other walls and obstacles share wall
      const own = { O9: 'bumper', O12: 'pad', O13: 'mat' }[ev.obstacle];
      Sfx.play(own && Sfx.has(own) ? own : 'wall', v);
    }
    else if (ev.type === 'floor') Sfx.play('floor', v);
    else if (ev.type === 'goal') {
      // the designed goal sounds carry the net and the score together; without them: dummy swish (+ score on made)
      const goal = ev.swish ? 'goal_swish' : ev.bank ? 'goal_bank' : 'goal_nice';
      if (Sfx.has(goal)) { Sfx.play(goal); s.goalSound = true; } else Sfx.play('swish', ev.swish ? 1 : 0.55);
      G.netAmp = 1;
      const g = s.geom, b = s.ball;
      G.netAnim = { t0: G.time, shot: s, entryU: (b.x - g.fx) / (g.bx - g.fx), lateral: Math.max(-1, Math.min(1, b.vx * g.dir / 5)),
        strength: Math.max(0.65, Math.min(1.2, Math.hypot(b.vx, b.vy) / 8)) };
      if (G.A) spawnRewardFx(ev.x, ev.y, ev.swish, ev.bank);
      else if (!spawnGoalFx(ev.x, ev.y, ev.swish)) burst(ev.x, ev.y, ev.swish ? 22 : 14);
    } else if (ev.type === 'made') { if (G.A) arcadeMade(); else onMade(); }
    else if (ev.type === 'miss') { if (G.A) arcadeMiss(); else onMiss(); }   // arcade: no MISS sound (기획 v4)
  }
  s.events.length = 0;
}

function onMade() {
  const s = G.shot;
  G.makes++; G.streak++; G.bestStreak = Math.max(G.bestStreak, G.streak);
  const pts = s.swish ? 2 : 1;                      // 기획 v6: 1 per goal, swish +1, no streak bonus
  const label = s.swish ? '클린슛 +1' : s.boardHits || s.wallHits ? '뱅크슛!' : '골인!';
  G.score += pts;
  G.flash = 1;
  if (!s.goalSound) Sfx.play('score');
  const g = s.geom;
  popup(label, (g.fx + g.bx) / 2, g.y + 1.6, '#ffd84a', 1.25);
  popup('+1', (g.fx + g.bx) / 2, g.y + 0.9, '#ffffff', 0.9);
  logResolved(true);
  PT.log('course_complete', { attempts: G.courseShots, time_in_course_ms: Math.round(performance.now() - G.courseStartAt) });
}

function onMiss() {
  G.streak = 0;
  Sfx.play('miss');
  logResolved(false);
}

function logResolved(made, extra) {
  const s = G.shot;
  PT.log('shot_resolved', Object.assign({ shot_no: G.shots, made, swish: !!s.swish, rim: s.rimHits, board: s.boardHits,
    duration_ms: Math.round(performance.now() - G.launchAt) }, extra || {}));
}

function popup(text, x, y, color, size) { G.popups.push({ text, x, y, color, size, t: 0 }); }
function burst(x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 4;
    G.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + 2, life: 0.6 + Math.random() * 0.4, t: 0,
      c: ['#ffd84a', '#ff8a3d', '#ffffff', '#5fd3ff'][i % 4] });
  }
}

function updateFlow(dt) {
  const s = G.shot;
  if (s.state === 'flight') {
    G.ballRot += s.ball.vx * dt / BTS.BALL_R;
    if (s.wraps !== G.trailWraps) {                  // v8: trails restart on the other side
      if (s.wraps > (G.trailWraps || 0)) spawnWrapFx(s.ball.y);
      G.trailWraps = s.wraps; G.trail = []; G.hist = [];
    }
    if (G.histShot !== s) { G.histShot = s; G.hist = []; }                   // new shot / grab: forget the old tail
    if (!s.result) { G.hist.push({ x: s.ball.x, y: s.ball.y, t: G.time }); if (G.hist.length > 10) G.hist.shift(); }
    if (!G.trail.length || Math.hypot(s.ball.x - G.trail[G.trail.length - 1].x, s.ball.y - G.trail[G.trail.length - 1].y) > 0.25) {
      if (!s.result || s.result === 'made') G.trail.push({ x: s.ball.x, y: s.ball.y });
    }
  }
  if (G.A) updateArcade(dt);
  else if (s.result === 'made' && s.resultT > 1.0) {
    if (G.courseIdx + 1 < BTS.COURSES.length) { startCourse(G.courseIdx + 1); }
    else { G.tourDone = true; Sfx.play('complete'); PT.log('tour_complete', { score: G.score, makes: G.makes, shots: G.shots }); startCourse(0); G.shot.state = 'done'; }
  } else if (s.result === 'miss' && s.resultT > 0.4) {
    const t = G.trail; startCourse(G.courseIdx, true); G.lastTrail = t;   // same layout, last path stays as a ghost
  }
  for (const p of G.popups) p.t += dt;
  G.popups = G.popups.filter(p => p.t < 1.1);
  for (const p of G.parts) { p.t += dt; p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  for (const f of G.fx) f.t += dt;
  G.fx = G.fx.filter(f => f.t < FX_LIFE[f.kind]);
  if (G.launchGlowT !== undefined) G.launchGlowT += dt;
  if (G.netPulseT !== undefined) G.netPulseT += dt;
  if (G.A && G.A.scorePulseT !== undefined) G.A.scorePulseT += dt;
  if (G.A && G.A.guideFadeT > 0) G.A.guideFadeT = Math.max(0, G.A.guideFadeT - dt);
  if (G.A && G.A.bonusShowT > 0) G.A.bonusShowT = Math.max(0, G.A.bonusShowT - dt);
  G.parts = G.parts.filter(p => p.t < p.life);
  G.netAmp *= Math.pow(0.04, dt); G.flash *= Math.pow(0.02, dt);
}
