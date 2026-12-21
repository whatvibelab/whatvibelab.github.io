// Drag Shot Basketball - Game state, Tour flow and the Arcade run (goals, score, swish chain, timer, run end).
// Classic script: shares top-level names with the other js/ files (load order = file number).
'use strict';

// ---------------------------------------------------------------- game state
const G = {
  courseIdx: 0, shot: null,
  shots: 0, makes: 0, streak: 0, bestStreak: 0, score: 0,
  tourDone: false, paused: false,
  hintOn: true, readyAt: 0, firstShotMs: null,
  trail: [], lastTrail: [], ballRot: 0, aimDots: {},
  popups: [], parts: [], netAmp: 0, flash: 0, hitAt: {}, ringShot: null, ringT: 0, fx: [], hist: [], histShot: null, btnDown: null,
  aim: null,           // { id, sx, sy, dx, dy, a } while dragging
  time: 0,
  courseShots: 0, launchAt: 0, courseStartAt: 0,
  touchUI: !!(window.matchMedia && matchMedia('(pointer:coarse)').matches),
  course: null,        // the course being played (a Tour course or the current arcade goal)
  A: null,             // arcade run state
};

function course() { return G.course; }

function tourCourse(idx) {
  const c = BTS.COURSES[idx];
  return RIM_OVERRIDE ? Object.assign({}, c, { hoop: Object.assign({}, c.hoop, { w: RIM_OVERRIDE }) }) : c;
}

function startCourse(idx, keepTrail) {
  G.courseIdx = idx;
  G.course = tourCourse(idx);
  G.shot = BTS.createShot(course());
  G.trail = [];
  if (!keepTrail) { G.lastTrail = []; G.courseShots = 0; G.courseStartAt = performance.now(); }   // keepTrail = retry after a miss
  G.aim = null;
}

function restartTour() {
  G.shots = G.makes = G.streak = G.bestStreak = G.score = 0;
  G.tourDone = false;
  startCourse(0);
}

// ---------------------------------------------------------------- arcade run (rules v2: 기획 v3·v4·v5)
// phase: play -> scored (wait for the ball under the net) -> transition (new hoop on the other side) -> play ...
//        correct: a ball resting where it can't be shot from / flown off screen slides to the nearest safe spot
//        over: time ran out
// Timer: the mode's per-goal time, full again for every goal (TIMER_POLICY 2, 난이도 §13, user 2026-10-31): the run's
// first goal starts its clock on the run's first launch, goals 2+ on their first accepted press (startGoalClock); before
// that a goal can be looked at for free. Once started it does not stop for cancels / re-shots / wraps, and it does not
// run during scored / transition / correct. TUTORIAL (practice) never starts a clock.
// A shot already in the air at 0 s still counts until it scores or touches the floor ("LAST SHOT").
// Grab (v3/v5): a ball that touched the floor or the rim (or a never-launched resting ball) can be grabbed again,
// even while it bounces / rolls / flies, with no limit; it freezes where it is and the drag starts there.
// First-try streak (v4/v5): +1 when a goal goes in with its first launch, back to 0 when a 2nd launch is released.
// 난이도 선택 기획: one best per mode, keyed by score rules 4 + the mode's record version (best_s4_d3_easy /
// best_s4_d2_normal / best_s4_d2_hard since timer policy 2). The bests of timer policy 1 (best_s4_d2_easy / _d1_normal /
// _d1_hard) stay saved as they were and are not compared with the new ones (난이도 §13.4). The old single record
// arcade_best_v4 (score rules 4, before modes) is kept untouched; it is copied once into policy 1's NORMAL (same times,
// guide and clock), never into EASY / HARD or a policy 2 best (migrateBest, flag best_migrated_v4).
// TUTORIAL is a practice run of EASY (A.diff 'easy', A.practice): no clock, no result, no best.
const DIFFS = ['easy', 'normal', 'hard'];
const DIFF_LABEL = { tutorial: '연습', easy: '입문', normal: '중급', hard: '고급' };
const OLD_NORMAL_BEST = `best_s${SCORE_RULES_VERSION}_d1_normal`;   // NORMAL under timer policy 1 (arcade_best_v4 goes here)
const runMode = (A) => A.practice ? 'tutorial' : A.diff;
const bestKey = (d) => `best_s${SCORE_RULES_VERSION}_d${BTS.ARCADE.difficulty[d].rec}_${d}`;   // EASY d2 since 9/11 s
// 왓바랩: 원래 js/15_sdk.js(CrazyGames)에 있던 저장 키 목록 — 처음 온 사람인지 가릴 때 쓴다
const BEST_KEYS = DIFFS.map(d => `best_s${SCORE_RULES_VERSION}_d${BTS.ARCADE.difficulty[d].rec}_${d}`);
const OLD_BEST_KEYS = ['d2_easy', 'd1_normal', 'd1_hard'].map(k => `best_s${SCORE_RULES_VERSION}_${k}`).concat(['arcade_best_v4']);
function parseBest(txt) {
  try { return Object.assign({ goals: 0, score: 0, streak: 0 }, JSON.parse(txt || '{}')); } catch (e) { return { goals: 0, score: 0, streak: 0 }; }
}
function betterBest(a, b) { return a.score > b.score || (a.score === b.score && a.goals > b.goals); }
function loadBest(diff) { return parseBest(store(bestKey(diff || 'normal'))); }
function migrateBest() {   // also called after the SDK data arrives (an old best only the SDK copy had)
  if (store('best_migrated_v4') === '1') return;
  const old = store('arcade_best_v4');
  if (!old) return;
  const o = parseBest(old), n = parseBest(store(OLD_NORMAL_BEST));
  if (betterBest(o, n)) store(OLD_NORMAL_BEST, JSON.stringify(o));
  store('best_migrated_v4', '1');
}
// first screen choice: the last timed mode a run was really started with (TUTORIAL is never remembered or picked by
// itself); a new player starts on EASY, someone who played before the modes existed (an old best / earlier play) on NORMAL
function defaultDifficulty() {
  const d = store('difficulty');
  if (DIFFS.includes(d)) return d;
  const played = ['arcade_best_v4', 'arcade_best_v3', 'arcade_best_v2', 'arcade_best', 'install_id'].some(k => store(k));
  return played ? 'normal' : 'easy';
}

// 최초 진입 짧은 튜토리얼 (GPT 검토안 2026-11-02, user go-ahead): a first-time player starts on a 2-basket warm-up
// (TUTORIAL rules: EASY's first two settling goals with their guides, no clock); after the 2nd basket — or SKIP / ESC at
// any moment — the choice opens with EASY picked (no BACK) and one PLAY starts the real run. Done / skipped is saved
// ('onboarded') and never shown again. Anyone with any trace of earlier play (a mode, a best, old records, a mute
// setting) is not new, so no returning player is taught again.
const ONBOARD_GOALS = 2;
function isNewPlayer() {
  const traces = ['onboarded', 'difficulty', 'mute', 'best_migrated_v4', 'arcade_best_v3', 'arcade_best_v2', 'arcade_best']
    .concat(BEST_KEYS, OLD_BEST_KEYS);
  return !traces.some(k => store(k) !== null);
}
function startOnboarding() {
  arcadeStart('tutorial');
  G.A.onboard = true;
  PT.log('onboarding_start', {});
}
// the warm-up ends: 'done' after the 2nd basket, 'skip' from SKIP / ESC. Saved at once (a reload shows the normal game)
function finishOnboarding(how) {
  const A = G.A;
  if (!A || !A.onboard || G.select) return;
  store('onboarded', how);
  cancelAim();
  G.btnDown = null;
  G.select = { choice: 'easy', from: 'onboard' };
  if (how === 'done') Sfx.play('timeup');   // the result window's sound when the 2 shots are done (user 2026-11-03); SKIP keeps its click
  PT.log(how === 'skip' ? 'onboarding_skip' : 'onboarding_complete', { goals: A.goals, score: A.score });
}

// 개인 등급·다음 목표 (GPT 2026-11-04, test values): a tier from a score — this run's (RUN TIER) or the mode's best
// (BEST TIER). Same cuts for every mode for now; derived from the existing bests (no new save key, nothing reset).
const TIER_TABLE_VERSION = 1;
const TIERS = [{ id: 'bronze', name: '브론즈', min: 1, color: '#A86B32' }, { id: 'silver', name: '실버', min: 5, color: '#6F7F91' },
  { id: 'gold', name: '골드', min: 12, color: '#B8860B' }, { id: 'platinum', name: '플래티넘', min: 25, color: '#2F8FA6' }];
function tierIndex(score) { let i = -1; TIERS.forEach((t, j) => { if (score >= t.min) i = j; }); return i; }   // -1 = UNRANKED
function tierName(score) { const i = tierIndex(score); return i < 0 ? '등급 없음' : TIERS[i].name; }
function tierColor(score) { const i = tierIndex(score); return i < 0 ? UI_MUTED_TIER : TIERS[i].color; }
const UI_MUTED_TIER = '#52606D';
// the next cut above a best: { name, need, cut } or null at the top
function nextTier(best) { const t = TIERS[tierIndex(best) + 1]; return t ? { name: t.name, cut: t.min, need: t.min - best } : null; }

function arcadeStart(mode) {
  const practice = mode === 'tutorial';
  const diff = practice ? 'easy' : DIFFS.includes(mode) ? mode : (G.A && G.A.diff) || 'normal';
  const seed = (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0;
  const first = BTS.arcadeTimeLimit(0, 'none', diff);   // first goal: no obstacle time of the mode
  G.guideRec = null;
  G.A = {
    diff, practice, guide: BTS.ARCADE.difficulty[diff].guide,   // fixed for the whole run (a late SDK load never changes it)
    goals: 0, score: 0, best: practice ? parseBest(null) : loadBest(diff), limit: first, timeLeft: first, timerOn: false, started: false,
    dir: 1, sinceGimmick: Infinity, lastGimmick: false, lastType: null, heights: [], seed, rand: BTS.rng32(seed), roundNo: 0,
    phase: 'play', phaseT: 0, pick: null, roundShots: 0, roundStartAt: 0, launchX: 0, over: null, newBest: false,
    streak: 0, maxStreak: 0, permAt: 0, stillT: 0, arrowT: 0, bestFlashT: 0, bestAnnounced: false,
    pace: {}, guideOn: true, guideFadeT: 0,
  };
  G.shots = G.makes = G.streak = G.bestStreak = G.score = 0;
  G.lastTrail = [];
  const tm = BTS.ARCADE.difficulty[diff].time;
  PT.log('run_start', { seed, ball_timescale: BTS.ARCADE.timeScale, time_normal_s: practice ? null : tm.normal,
    time_gimmick_s: practice ? null : tm.gimmick, rules_version: BTS.ARCADE.RULES_VERSION, guide_mode: G.A.guide,
    timer_policy: practice ? null : BTS.ARCADE.TIMER_POLICY, is_practice: practice });
  if (practice) PT.log('tutorial_start', {});
  arcadeNewGoal(BTS.arcadeHoopX(-1));
}

function arcadeNewGoal(ballX) {
  const A = G.A;
  // 기획 v11: the stage comes from the shown score after the last goal was settled
  const top = roomTop();   // v12: H7~H9 use the empty space under the HUD on this screen
  // rules 9: goal 3+ is random from 5-goal bags (score does not matter); a height is usable on this screen only if
  // its board top fits under the HUD (roomTop)
  A.pick = BTS.arcadePick({ goals: A.goals, roomTop: top, lastType: A.lastType, heights: A.heights, pace: A.pace, diff: A.diff }, A.dir, A.rand);
  A.heights = A.heights.concat(A.pick.height).slice(-4);
  const safe = BTS.arcadeSafeX(ballX, A.pick.zone);
  A.roundNo++; A.roundShots = 0; A.roundStartAt = performance.now(); A.permAt = performance.now();
  A.limit = BTS.arcadeTimeLimit(A.goals, A.pick.gimmick, A.diff);
  A.timeLeft = A.limit; A.arrowT = 0.9;
  A.timerOn = false;   // TIMER_POLICY 2: waits for the goal's first accepted press (startGoalClock), never starts by itself
  setArcadeBall(safe.x);
  G.lastTrail = [];
  if (G.course.walls.length) {   // name the obstacle once, above its highest point
    const ws = G.course.walls, top = Math.max(...ws.map(w => Math.max(w.y1, w.y2)));
    const mid = ws.reduce((a, w) => a + w.x1 + w.x2, 0) / (ws.length * 2);
    popup(G.course.name, mid, Math.min(top + 0.7, 6.6), '#ffffff', 0.7);
  }
  PT.log('round_start', { round_no: A.roundNo, dir: A.dir === 1 ? 'right' : 'left', height: A.pick.height, rim_w: A.pick.w,
    gimmick: A.pick.gimmick, obstacle_type: A.pick.gimmick, tier: A.pick.tier, score: A.score, goals: A.goals, template: A.pick.template, ball_x: +safe.x.toFixed(2), corrected: safe.corrected, time_limit_s: A.practice ? null : A.limit,
    height_id: A.pick.label, hoop_world_y: BTS.ARCADE.heights[A.pick.height], room_top: +top.toFixed(2),
    height_group: A.pick.group, shortfall: A.pick.shortfall, grade: A.pick.grade,
    speed_policy: 'timescale', viewport: Math.round(W) + 'x' + Math.round(H), orientation: H > W ? 'portrait' : 'landscape' });
}

// a goal's clock starts (TIMER_POLICY 2): 'first_release' = the run's first launch (goal 1), 'press' = the first accepted
// press on the ball / lower pad of goals 2+. Once per goal; practice never.
function startGoalClock(trigger) {
  const A = G.A;
  if (!A || A.practice || A.timerOn || A.phase !== 'play') return;
  A.timerOn = true;
  PT.log('round_timer_start', { round_no: A.roundNo, trigger, ready_wait_ms: Math.round(performance.now() - A.roundStartAt),
    time_limit_s: A.limit, timer_policy: BTS.ARCADE.TIMER_POLICY });
}

function setArcadeBall(x) {
  const p = G.A.pick;
  G.course = BTS.arcadeRound(p.dir, p.height, p.w, p.gimmick, x);
  G.shot = BTS.createShot(G.course);
  G.trail = []; G.aim = null;
}

function arcadeMade() {
  const A = G.A, s = G.shot;
  A.goals++; G.makes++;
  const firstTry = A.roundShots === 1;
  if (firstTry) { A.streak++; A.maxStreak = Math.max(A.maxStreak, A.streak); }
  // 점수 기획 (연속 Swish, score rules 4 — user's latest): 1 per goal; a swish adds a bonus equal to the swish chain —
  // 1st +1, 2nd +2, 3rd +3 ... (totals 2, 3, 4 ...). Any other goal is 1 and ends the chain.
  const chainBefore = A.chain || 0;
  let bonus = 0;
  if (s.swish) { A.chain = chainBefore + 1; bonus = A.chain; A.swishes = (A.swishes || 0) + 1; A.maxChain = Math.max(A.maxChain || 0, A.chain); }
  else chainReset('non_swish_goal');
  const pts = 1 + bonus;
  const label = s.swish ? `클린슛 +${pts}` : s.boardHits || s.wallHits ? '뱅크슛 +1' : '골인 +1';
  A.score += pts; A.bonus = (A.bonus || 0) + bonus; G.score = A.score; A.scorePulseT = 0;
  A.lastBonus = bonus;
  if (bonus) A.bonusShowT = 0.9;   // UI v002: the bonus shows beside the score for a moment (score already includes it)
  PT.log('goal_scored', { goal_id: A.roundNo, score_rules_version: SCORE_RULES_VERSION, base_points: 1, bonus_points: bonus, awarded_points: pts,
    score_after: A.score, swish_chain_before: chainBefore, swish_chain_after: A.chain || 0, max_swish_chain: A.maxChain || 0,
    first_attempt_streak: A.streak });
  if (A.pick.gimmick !== 'none') { A.sinceGimmick = 0; A.lastGimmick = true; A.lastType = A.pick.gimmick; } else { A.sinceGimmick++; A.lastGimmick = false; }
  if (!A.practice && !A.bestAnnounced && A.best.score > 0 && A.score > A.best.score) { A.bestAnnounced = true; A.bestFlashT = 1.4; }
  G.flash = 1;
  if (!s.goalSound) Sfx.play('score');               // a designed goal sound already has the score in it
  const g = s.geom;
  popup(label, (g.lo + g.hi) / 2, g.y + 1.6, '#ffd84a', 1.25);   // one popup with the goal's total (no separate +1)
  A.timerOn = false; A.phase = 'scored'; A.phaseT = 0;
  cancelAim();                                        // v7: aiming at a ball that went in by itself
  logResolved(true, arcadeShotFields());
  PT.log('round_complete', { round_no: A.roundNo, shots: A.roundShots, time_used_ms: Math.round((A.limit - A.timeLeft) * 1000),
    time_left_on_goal: +A.timeLeft.toFixed(2), first_attempt_make: firstTry, first_attempt_streak: A.streak });
}

// the swish chain ends on: a real rim / board / wall contact of the live shot, a second launch on the same goal, a
// miss, a non-swish goal, or the end of the run (logged once with the reason). Cancels, pauses and wraps don't end it.
function chainReset(reason) {
  const A = G.A;
  if (!A || !A.chain) return;
  PT.log('swish_chain_reset', { reason, chain: A.chain, round_no: A.roundNo });
  A.chain = 0;
}
function arcadeShotFields() {
  const A = G.A, s = G.shot;
  return { first_attempt: A.roundShots === 1, time_left_on_goal: +A.timeLeft.toFixed(2), input_source: A.inputSource || 'ball',
    orientation: H > W ? 'portrait' : 'landscape',
    uncontrollable_flight_ms: Math.round((s.made || !A.permAt || A.permAt < G.launchAt ? performance.now() : A.permAt) - G.launchAt) };
}

// A launch ended without a goal: first floor touch (the ball keeps rolling and can be grabbed), flew off screen,
// or got stuck. No big MISS feedback (기획 v4): the player just grabs the ball again.
function arcadeMiss() {
  const A = G.A, s = G.shot;
  if (!s.launched) return;                          // a dropped (cancelled) grab, not a shot
  chainReset('miss');
  G.lastTrail = G.trail;
  logResolved(false, Object.assign({ landed: s.landed, landed_x: s.landed ? +s.ball.x.toFixed(2) : null }, arcadeShotFields()));
  if (A.timeLeft <= 0 && A.started) return arcadeOver('time');
  if (!s.landed) startCorrect(s.ball.x, 'off_or_stuck');
}

function startCorrect(fromX, why) {
  const A = G.A, s = G.shot, v = course().view;
  const safe = BTS.arcadeSafeX(Math.min(v.x1, Math.max(v.x0, fromX)), A.pick.zone);
  A.phase = 'correct'; A.phaseT = 0;
  A.correctFrom = { x: Math.min(v.x1, Math.max(v.x0, s.ball.x)), y: Math.max(BTS.BALL_R, Math.min(v.y1, s.ball.y)) };
  A.correctTo = safe.x;
  cancelAim();
  PT.log('ball_reset', { from_x: +fromX.toFixed(2), to_x: +safe.x.toFixed(2), reason: why });
}

function arcadeOver(reason) {
  const A = G.A;
  if (A.phase === 'over' || A.practice) return;   // practice has no end
  cancelAim();
  A.phase = 'over'; A.timerOn = false; A.over = reason;
  A.newBest = betterBest(A, A.best);
  // C: the run raised the mode's best into a higher tier (a real finished run only; ties, same-score goal gains and
  // bests that arrive later from the SDK never count)
  A.tierUp = A.newBest && A.score > A.best.score && tierIndex(A.score) > tierIndex(A.best.score) ? TIERS[tierIndex(A.score)].name : null;
  A.overAt = G.time;
  if (A.newBest) { A.best = { score: A.score, goals: A.goals, streak: Math.max(A.best.streak || 0, A.maxStreak) }; store(bestKey(A.diff), JSON.stringify(A.best)); }
  chainReset('run_end');
  // 왓바랩: 판이 끝나면 바깥 페이지(랭킹·공유)에 점수를 알린다
  try { if (parent !== window) parent.postMessage({ type: 'wvl-bb-over', diff: A.diff, score: A.score, goals: A.goals, best: A.best.score, newBest: A.newBest }, location.origin); } catch (e) {}
  Sfx.play(A.newBest && Sfx.has('new_best') ? 'new_best' : 'timeup');   // one result sound: new best replaces time up
  PT.log('run_end', { goals: A.goals, score: A.score, bonus: A.bonus || 0, reason, rounds: A.roundNo, new_best: A.newBest, max_first_attempt_streak: A.maxStreak,
    swishes: A.swishes || 0, max_swish_chain: A.maxChain || 0, score_rules_version: SCORE_RULES_VERSION,
    run_tier: tierName(A.score), best_tier: tierName(A.best.score), tier_up: A.tierUp, tier_table_version: TIER_TABLE_VERSION });
}

// the shot fired before 0 s is still in the air and may score: show "LAST SHOT" and wait for it
function arcadeLastShot() {
  const A = G.A, s = G.shot;
  return A.phase === 'play' && A.started && A.timeLeft <= 0 && s.launched && !s.result && !G.aim;
}

function updateArcade(dt) {
  const A = G.A, s = G.shot;
  if (A.phase === 'over') return;
  A.arrowT = Math.max(0, A.arrowT - dt); A.bestFlashT = Math.max(0, A.bestFlashT - dt);
  if (A.phase === 'play' && A.timerOn) {
    const before = A.timeLeft;
    A.timeLeft = Math.max(0, A.timeLeft - dt);
    if (A.timeLeft <= 3 && Math.ceil(A.timeLeft) < Math.ceil(before) && A.timeLeft > 0) {
      const n = 'tick' + Math.ceil(A.timeLeft);       // 3 / 2 / 1 each have their own tick
      Sfx.play(Sfx.has(n) ? n : 'tick');
    }
  }
  if (A.phase === 'play' && A.started && A.timeLeft <= 0) {
    if (G.aim) { const flying = G.aim.moving; cancelAim(); if (!flying) return arcadeOver('time'); }   // holding a ball
    if (!G.shot.launched || G.shot.result) return arcadeOver('time');      // resting / already missed
    const still = Math.hypot(s.ball.vx, s.ball.vy) < 0.3;                     // last shot sitting on the rim
    A.stillT = still ? A.stillT + dt : 0;
    if (A.stillT > 0.6) return arcadeOver('time');
  }
  if (A.phase === 'play' && s.launched && !A.permAt && BTS.grabbable(s)) A.permAt = performance.now();
  if (A.phase === 'scored') {
    // the net slows the ball; switch sides once it reaches the floor (or after 0.7 s, whichever is first)
    A.phaseT += dt;
    if (s.floorHits > 0 || A.phaseT > 0.7) { A.phase = 'transition'; A.phaseT = 0; A.landX = s.ball.x; }
    return;
  }
  if (A.phase === 'transition') {
    A.phaseT += dt;
    if (A.phaseT >= 0.4) {
      if (A.onboard && A.goals >= ONBOARD_GOALS) return finishOnboarding('done');   // the next goal never appears
      A.dir = -A.dir; A.phase = 'play'; A.phaseT = 0; arcadeNewGoal(A.landX);
    }
    return;
  }
  if (A.phase === 'correct') {
    A.phaseT += dt;
    const k = Math.min(1, A.phaseT / 0.35), e = k * k * (3 - 2 * k);
    s.ball.x = A.correctFrom.x + (A.correctTo - A.correctFrom.x) * e;
    s.ball.y = A.correctFrom.y + (BTS.BALL_R - A.correctFrom.y) * e;
    if (k >= 1) { const trail = G.lastTrail; A.phase = 'play'; setArcadeBall(A.correctTo); G.lastTrail = trail; }
    return;
  }
  // a ball that came to rest somewhere it can't be shot from (under / behind the hoop) moves to a safe spot
  if (A.phase === 'play' && s.resting && !G.aim && BTS.arcadeSafeX(s.ball.x, A.pick.zone).corrected) startCorrect(s.ball.x, 'rest_unsafe');
}
