// Drag Shot Basketball - Drawing: draw() frame order, crop, lower pad, first-shot guide, grab ring, trail, next arrow.
// Classic script: shares top-level names with the other js/ files (load order = file number).
'use strict';

// ---------------------------------------------------------------- drawing
function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  fitCamera();
  const c = course(), s = G.shot, g = s.geom;
  const floorY = sy(0);

  // Sunny Park sky + park + props, or the old gym placeholder until the art has loaded
  if (ART.sky && ART.floor) drawStaticBackground(floorY);
  else if (ART.sky) drawBackdrop(floorY);
  else {
    const bg = ctx.createLinearGradient(0, 0, 0, floorY);
    bg.addColorStop(0, '#1d1f45'); bg.addColorStop(1, '#3b2f6b');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, floorY);
    ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1;
    for (let x = Math.floor(c.view.x0) - 20; x < c.view.x1 + 20; x += 1.5) {
      ctx.beginPath(); ctx.moveTo(sx(x), 0); ctx.lineTo(sx(x), floorY); ctx.stroke();
    }
  }
  if (ART.floor) { if (!ART.sky) drawFloorArt(floorY); }
  else {
    const fl = ctx.createLinearGradient(0, floorY, 0, H);
    fl.addColorStop(0, '#c98a4b'); fl.addColorStop(1, '#8a5a2e');
    ctx.fillStyle = fl; ctx.fillRect(0, floorY, W, H - floorY);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(0, floorY, W, Math.max(2, 3 * ui));
  }

  // walls
  for (const w of c.walls) {
    if (drawWallArt(w, floorY)) continue;
    ctx.strokeStyle = '#8d94b8'; ctx.lineCap = 'round'; ctx.lineWidth = w.t * cam.sc;
    ctx.beginPath(); ctx.moveTo(sx(w.x1), sy(w.y1)); ctx.lineTo(sx(w.x2), sy(w.y2)); ctx.stroke();
    ctx.strokeStyle = '#c7cce6'; ctx.lineWidth = Math.max(1, w.t * cam.sc * 0.3);
    ctx.beginPath(); ctx.moveTo(sx(w.x1), sy(w.y1)); ctx.lineTo(sx(w.x2), sy(w.y2)); ctx.stroke();
  }

  // pole + backboard (dir -1 = mirrored hoop on the left); hoops fade in when the arcade switches sides
  const hoopAlpha = G.A && G.A.phase === 'transition' ? Math.max(0, 1 - G.A.phaseT / 0.2) : 1;
  ctx.globalAlpha = hoopAlpha;
  const bd = g.board, d = g.dir;
  G.fireBackDone = false;
  const hoopArtDrawn = drawHoopBack(g, c);
  if (!hoopArtDrawn) {
  ctx.fillStyle = '#5d6383';
  ctx.fillRect(sx(bd.x1 + d * 0.25 - (d < 0 ? 0.18 : 0)), sy(bd.y1 + 0.3), 0.18 * cam.sc, floorY - sy(bd.y1 + 0.3));
  ctx.fillRect(sx(d > 0 ? bd.x1 : bd.x1 - 0.3), sy(bd.y1 + 0.55), 0.3 * cam.sc, 0.12 * cam.sc);
  ctx.fillStyle = '#f4f6ff'; ctx.strokeStyle = '#9aa3c9'; ctx.lineWidth = Math.max(1, 0.03 * cam.sc);
  const bw = 0.16 * cam.sc;
  ctx.fillRect(sx(bd.x1) - bw / 2, sy(bd.y2), bw, sy(bd.y1) - sy(bd.y2));
  ctx.strokeRect(sx(bd.x1) - bw / 2, sy(bd.y2), bw, sy(bd.y1) - sy(bd.y2));
  ctx.fillStyle = '#e8473d';
  ctx.fillRect(d > 0 ? sx(bd.x1) - bw / 2 : sx(bd.x1), sy(g.y + 0.9), bw * 0.5, 0.7 * cam.sc);
  }
  ctx.globalAlpha = 1;
  drawFx();                                           // goal stars / swish ring: behind the ball and the front rim

  // last miss path (ghost) + current trail
  drawTrail(G.lastTrail, 'rgba(36,52,75,0.28)');
  if (s.state === 'flight') drawTrail(G.trail, 'rgba(255,200,120,0.35)');

  // net (behind ball top half is fine for placeholder)
  if (!hoopArtDrawn) { ctx.globalAlpha = hoopAlpha; drawNet(g, s); ctx.globalAlpha = 1; }

  // ball tee (Tour only; arcade shots start from the floor)
  if (!c.floorMode) {
    ctx.fillStyle = '#2b2d55';
    ctx.fillRect(sx(c.ball.x - 0.08), sy(c.ball.y - BTS.BALL_R), 0.16 * cam.sc, floorY - sy(c.ball.y - BTS.BALL_R));
    ctx.fillRect(sx(c.ball.x - 0.45), floorY - 0.12 * cam.sc, 0.9 * cam.sc, 0.12 * cam.sc);
  }

  // ball (+ shadow, streak trail). Arcade wrap (user feedback): one ball, always fully drawn where it is; when its
  // center crosses an edge line it simply shows up at the other edge (no fade, no second copy)
  if (s.state !== 'done') {
    const streak = G.A && G.A.streak >= 2 && s.state === 'flight' && !s.result && !REDUCED_MOTION;
    drawShadow(s.ball, 1);
    if (streak) drawStreakTrail(1);
    if (!G.fireBackDone) drawBallFire('back');     // no hoop art: back sheet right under the ball
    drawBall(s.ball.x, s.ball.y);
    drawBallFire('front');
  }
  if (G.A && G.A.phase === 'play' && !G.aim && s.state === 'flight' && BTS.grabbable(s)) drawGrabRing(s.ball);
  if (G.A && (G.A.phase === 'transition' || G.A.arrowT > 0)) drawNextArrow();

  // front rim drawn over the ball. It never moves (UI·이펙트 기획 FX01): the drawing stays on the collision rim,
  // a hit is shown by a small accent at the contact point instead
  ctx.globalAlpha = hoopAlpha;
  if (!drawRimFront(g, c)) {
    ctx.strokeStyle = '#ff6a2b'; ctx.lineCap = 'round'; ctx.lineWidth = BTS.RIM_R * 2 * cam.sc;
    ctx.beginPath(); ctx.moveTo(sx(g.fx), sy(g.y)); ctx.lineTo(sx(g.bx), sy(g.y)); ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // first-shot guide (every run's first real shot), then aim arrow + guide dots on top
  if (G.A && G.A.goals === 0 && (G.A.guideOn || G.A.guideFadeT > 0)) drawFirstGuide(s);
  if (G.A && G.A.guide === 'full' && G.A.phase === 'play' && !G.aim && !G.select && !G.paused) drawEasyGuide(s);
  if (G.aim && (s.state === 'aim' || G.aim.moving)) drawAim(s);   // v7: the guide follows the flying ball

  // particles / popups
  for (const p of G.parts) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life); ctx.fillStyle = p.c;
    ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), Math.max(2, 0.07 * cam.sc), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const p of G.popups) {
    const k = Math.min(1, p.t / 0.12);
    ctx.globalAlpha = p.t > 0.8 ? Math.max(0, 1 - (p.t - 0.8) / 0.3) : 1;
    const size = Math.max(22, 54 * ui * p.size * (0.7 + 0.3 * k));
    ctx.font = `800 ${size}px ${FONT}`;
    ctx.lineWidth = size * 0.16; ctx.strokeStyle = 'rgba(20,16,50,0.85)'; ctx.fillStyle = p.color;
    const y = sy(p.y + p.t * 0.6);
    // keep the whole text on screen (a hoop near the edge of a narrow portrait screen used to cut "BANK SHOT +1")
    const ga = gameArea(), half = ctx.measureText(p.text).width / 2 + ctx.lineWidth / 2 + 8 * ui;
    const x = ga.x1 - ga.x0 > half * 2 ? Math.min(ga.x1 - half, Math.max(ga.x0 + half, sx(p.x))) : (ga.x0 + ga.x1) / 2;
    ctx.strokeText(p.text, x, y); ctx.fillText(p.text, x, y);
  }
  ctx.globalAlpha = 1;

  if (G.flash > 0.02) { ctx.fillStyle = `rgba(255,230,150,${G.flash * 0.18})`; ctx.fillRect(0, 0, W, H); }
  if (G.A) { drawCrop(); drawLowerPad(); }
  if (G.hintOn && s.state === 'aim' && !G.tourDone && !(G.A && G.A.phase !== 'play')) { drawHint(s); if (G.A && G.A.onboard) drawDragCallout(s); }
  if (G.A && !G.paused) drawScoreLights(G.lastDt || 0);
  if (G.A) drawArcadeHud(); else drawHud();
  if (G.tourDone) drawTourDone();
  if (G.A && G.A.phase === 'over') drawArcadeOver();
  if (G.select) drawDifficultySelect();
  if (G.paused) {
    ctx.fillStyle = 'rgba(10,10,30,0.6)'; ctx.fillRect(0, 0, W, H);
  }    // QA: a caption for SFX reference videos (set from the console; never in normal play)
  if (G.qaLabel) {
    ctx.font = `800 ${Math.max(14, 22 * ui)}px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    const lines = G.qaLabel.split('|'), x = gameArea().x0 + 16 * ui;
    lines.forEach((l, i) => { ctx.lineWidth = 5; ctx.strokeStyle = NAVY; ctx.strokeText(l, x, 130 * ui + i * 28 * ui); ctx.fillStyle = i ? CREAM : '#FFD166'; ctx.fillText(l, x, 130 * ui + i * 28 * ui); });
  }
}

// side crop on screens wider than the court: plain dark bands with a thin line, so the game area ends exactly where
// the ball wraps (no background left past the wrap edge)
function drawCrop() {
  const a = gameArea();
  if (a.x0 < 0.5 && a.x1 > W - 0.5) return;
  ctx.fillStyle = '#16212F';
  ctx.fillRect(0, 0, Math.ceil(a.x0), H); ctx.fillRect(Math.floor(a.x1), 0, W - Math.floor(a.x1), H);
  ctx.fillStyle = 'rgba(255,244,223,0.18)';
  ctx.fillRect(Math.ceil(a.x0) - 1, 0, 1, H); ctx.fillRect(Math.floor(a.x1), 0, 1, H);
}

// the pad: a quiet rounded frame + "DRAG HERE TO SHOOT" with an up chevron (text fades to faint after 2 launches);
// while a drag from the pad is held, a thin line from the press point to the finger
function drawLowerPad() {
  const pad = lowerPad();
  if (!pad || G.A.phase === 'over') return;
  const w = pad.x1 - pad.x0 - 32 * ui, h = pad.y1 - pad.y0, x = pad.x0 + 16 * ui, r = 18 * ui;
  const quiet = (G.launchCount || 0) >= 2, live = G.A.phase === 'play' && BTS.grabbable(G.shot) && !G.aim;
  ctx.save();
  ctx.strokeStyle = `rgba(255,244,223,${live ? 0.22 : 0.1})`; ctx.lineWidth = Math.max(1.5, 2 * ui); ctx.setLineDash([8 * ui, 8 * ui]);
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, pad.y0, w, h, r) : ctx.rect(x, pad.y0, w, h); ctx.stroke(); ctx.setLineDash([]);
  const cx = (pad.x0 + pad.x1) / 2, cy = pad.y0 + h * 0.5;
  ctx.globalAlpha = (quiet ? 0.35 : 0.85) * (live ? 1 : 0.5);
  ctx.fillStyle = CREAM; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.max(14, (quiet ? 18 : 24) * ui)}px ${FONT}`;
  ctx.fillText('여기서 드래그해서 슛', cx, cy);
  const ch = Math.max(8, 12 * ui);
  ctx.strokeStyle = CREAM; ctx.lineWidth = Math.max(2, 3 * ui); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const k of [0, 1]) {
    const y = cy - 34 * ui - k * 14 * ui;
    ctx.beginPath(); ctx.moveTo(cx - ch, y + ch * 0.6); ctx.lineTo(cx, y); ctx.lineTo(cx + ch, y + ch * 0.6); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (G.aim && G.aim.pad) {
    const ax = G.aim.sx, ay = G.aim.sy;
    ctx.strokeStyle = 'rgba(255,244,223,0.6)'; ctx.lineWidth = Math.max(2, 3 * ui);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + G.aim.dx, ay + G.aim.dy); ctx.stroke();
    ctx.fillStyle = 'rgba(255,244,223,0.6)'; ctx.beginPath(); ctx.arc(ax, ay, Math.max(4, 6 * ui), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// first-shot guide (슈팅_재슛_입력기획): the real path of a checked direct make from the first ball spot (wide
// teal dots that stay put) and the drag that makes it (teal arrow from the ball, length from the same
// screen-based power conversion as real input). Nothing is aimed or fired for the player.
function firstGuidePath(s) {
  const e = BTS.ARCADE_POOL[BTS.arcadeKey(1, 'H2', BTS.ARCADE.widths.first, 'none')], gd = e && e.guide;
  if (!gd || s.course.arcade.height !== 'H2' || s.course.hoop.w !== BTS.ARCADE.widths.first) return null;
  if (G.guidePath && G.guidePath.course === s.course) return G.guidePath;
  if (Math.abs(s.course.ball.x - gd.x) > 1e-6) return null;      // only from the checked spot
  const len = BTS.AIM.minDrag + gd.power * (BTS.AIM.maxDrag - BTS.AIM.minDrag), r = gd.angle * Math.PI / 180;
  const aim = BTS.aimFromDrag(Math.cos(r) * len, Math.sin(r) * len);
  const t = BTS.createShot(s.course);
  BTS.launch(t, aim.vx, aim.vy);
  const pts = [];
  for (let i = 0; i < 240 * 3 && !t.made; i++) {
    BTS.stepPhysics(t); t.events.length = 0;
    if (i % 14 === 0) pts.push({ x: t.ball.x, y: t.ball.y });
  }
  if (!t.made) return null;                                      // never draw a fake answer
  pts.push({ x: t.ball.x, y: t.ball.y });
  G.guidePath = { course: s.course, pts, dx: Math.cos(r) * len, dy: Math.sin(r) * len };
  return G.guidePath;
}
function drawFirstGuide(s) {
  const gp = firstGuidePath(s);
  if (!gp) return;
  const A = G.A, fade = A.guideOn ? 1 : A.guideFadeT / 0.15, dim = G.aim ? 0.55 : 1;   // fainter while aiming
  ctx.fillStyle = TEAL; ctx.strokeStyle = NAVY; ctx.lineWidth = Math.max(1, 1.5 * ui);
  for (const p of gp.pts) {
    ctx.globalAlpha = 0.55 * fade * dim;
    ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), Math.max(2.5, 0.07 * cam.sc), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  if (A.guideOn && !G.aim && s.state === 'aim') {
    // recommended drag: same direction as the shot, length = world drag / (maxDrag / dragRefPx)
    const k = BTS.AIM.maxDrag / dragRefPx(), bx = sx(s.ball.x), by = sy(s.ball.y);
    const ex = bx + gp.dx / k, ey = by - gp.dy / k, ang = Math.atan2(ey - by, ex - bx), hd = Math.max(10, 16 * ui);
    ctx.globalAlpha = 0.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const pad = lowerPad(), starts = [[bx, by]];
    if (pad) starts.push([(pad.x0 + pad.x1) / 2 - (ex - bx) / 2, pad.y0 + (pad.y1 - pad.y0) * 0.78]);   // same drag from the pad
    for (const [ox, oy] of starts) for (const [col, lw] of [[NAVY, Math.max(5, 8 * ui)], [TEAL, Math.max(3, 4 * ui)]]) {
      const tx = ox + (ex - bx), ty = oy + (ey - by);
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(col === TEAL ? [10 * ui, 7 * ui] : []);
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(tx - hd * Math.cos(ang - 0.5), ty - hd * Math.sin(ang - 0.5)); ctx.lineTo(tx, ty);
      ctx.lineTo(tx - hd * Math.cos(ang + 0.5), ty - hd * Math.sin(ang + 0.5)); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- EASY guide (난이도_선택_기획 §3)
// Not dragging: a ball standing still (new goal, rest on the floor, held up by an obstacle) shows a checked make from
// exactly there (pale teal, "recommended"); a ball in the air shows where it is going now until its first contact
// (cream). While dragging, drawAim draws the long path of the current drag instead. Nothing here changes the shot.
// The make is searched by BTS.findMake in a worker (the game never waits for it, the clock keeps running); without
// a worker the same search runs once on the main thread. No make found -> no recommended line (logged).
let recWorker;   // undefined = not tried, null = unavailable
function guideWorker() {
  if (recWorker !== undefined) return recWorker;
  try {
    const base = location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
    const src = `self.window = self; importScripts('${base}arcade_pool.js', '${base}core.js');
      onmessage = (e) => { const d = e.data; postMessage({ key: d.key, m: BTS.findMake(d.course, d.at, d.dir) }); };`;
    recWorker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    recWorker.onmessage = (e) => { if (G.guideRec && G.guideRec.key === e.data.key) setRecommended(e.data.m); };
    recWorker.onerror = () => { recWorker = null; if (G.guideRec && !G.guideRec.done) requestRecommended(G.shot, G.guideRec.key, true); };
  } catch (e) { recWorker = null; }
  return recWorker;
}
function ballStill(s) {
  if (s.state === 'aim' || s.resting) return true;
  return s.floorHits === 0 && s.supportHits > 0 && s.t - s.supportT < 0.25 && Math.hypot(s.ball.vx, s.ball.vy) < 0.05;   // on an obstacle top
}
function requestRecommended(s, key, mainThread) {
  const at = { x: s.ball.x, y: Math.max(BTS.BALL_R, s.ball.y) };
  G.guideRec = { key, course: s.course, at, t0: performance.now(), done: false, pts: null };
  const w = mainThread ? null : guideWorker();
  if (w) w.postMessage({ key, course: JSON.parse(JSON.stringify(s.course)), at, dir: s.course.hoop.dir });
  else setRecommended(BTS.findMake(s.course, at, s.course.hoop.dir));
}
function setRecommended(m) {
  const r = G.guideRec;
  r.done = true; r.ms = Math.round(performance.now() - r.t0);
  if (m) {   // the real path of that drag, kept only if it really scores
    const len = BTS.AIM.minDrag + m.power * (BTS.AIM.maxDrag - BTS.AIM.minDrag), a = m.angle * Math.PI / 180;
    const v = BTS.aimFromDrag(Math.cos(a) * len, Math.sin(a) * len), t = BTS.createShot(r.course, r.at);
    BTS.launch(t, v.vx, v.vy);
    const pts = [];
    for (let i = 0; i < 240 * 7 && !t.made && !t.result; i++) { BTS.stepPhysics(t); t.events.length = 0; if (i % 12 === 0) pts.push({ x: t.ball.x, y: t.ball.y }); }
    if (t.made) { pts.push({ x: t.ball.x, y: t.ball.y }); r.pts = pts.slice(-96); r.make = m; }
  }
  PT.log(r.pts ? 'guide_recommended' : 'guide_missing', { course: r.course.id, ball_x: +r.at.x.toFixed(2), ball_y: +r.at.y.toFixed(2),
    calc_ms: r.ms, slack_cells: m ? m.k : 0 });
}
function drawEasyGuide(s) {
  if (s.made) return;   // a goal hides it; a missed ball still bouncing / rolling keeps its path (GPT 종합점검 F03)
  const dot = (p, col, a, rad) => { ctx.globalAlpha = a; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), rad, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); };
  ctx.strokeStyle = NAVY; ctx.lineWidth = Math.max(1, 1.5 * ui);
  if (ballStill(s)) {
    if (G.A.goals === 0 && G.A.guideOn) return;                     // the first-shot guide already shows this one
    const key = s.course.id + '|' + s.ball.x.toFixed(2) + '|' + s.ball.y.toFixed(2);
    if (!G.guideRec || G.guideRec.key !== key) requestRecommended(s, key);
    const r = G.guideRec;
    if (r.pts) for (const p of r.pts) dot(p, TEAL, 0.5, Math.max(2.5, 0.07 * cam.sc));
  } else if (s.launched || s.state === 'flight') {
    // where the moving ball is going now: same physics, from its current spot and speed, until the first contact /
    // goal / edge wrap or the shot's remaining life (no answer path past a bounce)
    const b = s.ball, key = Math.round(G.time * 30);                // refreshed at most 30 times a second
    if (!G.flightDots || G.flightDots.key !== key || G.flightDots.shot !== s) {
      const left = Math.max(0, BTS.SHOT.timeout - s.t);
      G.flightDots = { key, shot: s, pts: left > 0 ? BTS.predict(s.course, b.vx, b.vy, left, { x: b.x, y: b.y }, 8).slice(0, 96) : [] };
    }
    G.flightDots.pts.forEach((p, i) => dot(p, CREAM, 0.6 * (1 - i / (G.flightDots.pts.length + 4)), Math.max(2, 0.06 * cam.sc)));
  }
  ctx.globalAlpha = 1;
}

// arcade: thin ring = "you can grab this ball now" (moving ball after a floor / rim touch)
function drawGrabRing(b) {
  // UX02: a short grow-and-settle (180 ms) the first time the ring shows for this ball, then a fixed thin ring
  if (G.ringShot !== G.shot) { G.ringShot = G.shot; G.ringT = G.time; }
  const k = REDUCED_MOTION ? 0 : Math.max(0, 1 - (G.time - G.ringT) / 0.18);
  const r = BTS.BALL_R * cam.sc + (5 + 7 * k) * ui, cx = sx(b.x), cy = sy(b.y);
  ctx.lineWidth = Math.max(3, 4 * ui); ctx.strokeStyle = NAVY;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = Math.max(1.5, 2 * ui); ctx.strokeStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
}

// arcade: 3+ first-try goals in a row -> short warm glow behind the ball in flight (기획 v4 D)
function drawStreakTrail(fade) {
  // V03: a short line through the ball's last positions (<= 10 points, <= 150 ms). 2 in a row: teal thin,
  // 3: teal, 5+: gold. Length / width in ball diameters D; hidden below 2 D per second. Not a prediction.
  const st = G.A.streak, b = G.shot.ball, D = BTS.BALL_R * 2;
  const tier = st >= 5 ? { len: 2.25, w: 0.16, a: 0.65, c: '#F2B52E' } : st >= 3 ? { len: 1.75, w: 0.12, a: 0.52, c: TEAL } : { len: 1.25, w: 0.08, a: 0.38, c: TEAL };
  if (Math.hypot(b.vx, b.vy) < 2 * D) return;
  const pts = [{ x: b.x, y: b.y }];
  let left = tier.len * D;
  for (let i = G.hist.length - 1; i >= 0 && left > 0; i--) {
    const h = G.hist[i];
    if (G.time - h.t > 0.15) break;
    const p = pts[pts.length - 1], d = Math.hypot(h.x - p.x, h.y - p.y);
    if (d > left) { const k = left / d; pts.push({ x: p.x + (h.x - p.x) * k, y: p.y + (h.y - p.y) * k }); break; }
    pts.push(h); left -= d;
  }
  if (pts.length < 2) return;
  ctx.globalAlpha = tier.a * fade; ctx.strokeStyle = tier.c; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2, tier.w * D * cam.sc);
  ctx.beginPath(); ctx.moveTo(sx(pts[0].x), sy(pts[0].y));
  for (let i = 1; i < pts.length; i++) ctx.lineTo(sx(pts[i].x), sy(pts[i].y));
  ctx.stroke(); ctx.globalAlpha = 1;
}

// arcade: which side the next hoop is on, shown above the ball while the hoops swap and just after
function drawNextArrow() {
  const A = G.A, b = G.shot.ball;
  const d = A.phase === 'transition' ? -A.dir : A.dir;
  const a = A.phase === 'transition' ? 1 : Math.min(1, A.arrowT / 0.3);
  const cx = sx(b.x), cy = sy(b.y) - BTS.BALL_R * cam.sc - 34 * ui, L = 26 * ui, T = 12 * ui;
  ctx.globalAlpha = a; ctx.save(); ctx.translate(cx, cy); ctx.scale(d, 1);
  ctx.beginPath(); ctx.moveTo(-L, -T * 0.5); ctx.lineTo(L * 0.2, -T * 0.5); ctx.lineTo(L * 0.2, -T * 1.3); ctx.lineTo(L, 0);
  ctx.lineTo(L * 0.2, T * 1.3); ctx.lineTo(L * 0.2, T * 0.5); ctx.lineTo(-L, T * 0.5); ctx.closePath();
  ctx.fillStyle = '#ffd84a'; ctx.strokeStyle = NAVY; ctx.lineWidth = Math.max(2, 3 * ui); ctx.fill(); ctx.stroke();
  ctx.restore(); ctx.globalAlpha = 1;
}
