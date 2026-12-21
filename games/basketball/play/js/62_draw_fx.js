// Drag Shot Basketball - Drawing: goal / launch / bank / hit effects, ball fire, swish twinkles.
// Classic script: shares top-level names with the other js/ files (load order = file number).
'use strict';

// ---- goal effects (batch10): V01 four stars 340 ms, V02 swish ring 320 ms; only on a confirmed goal
function spawnGoalFx(x, y, swish) {
  G.netPulseT = 0;
  if (REDUCED_MOTION || !ART.fxStar) return false;
  for (const deg of [35, 75, 105, 145]) G.fx.push({ kind: 'star', x, y, ang: deg * Math.PI / 180, t: 0 });
  if (swish && ART.fxRing) G.fx.push({ kind: 'ring', x, y, t: 0 });
  return true;
}
// FX01 contact accent: at the real contact point, 1~2 short strokes along the bounce direction, 120 ms.
// rim gold, board cream, wall / obstacle teal; the same target again within 120 ms is skipped; at most 4 alive.
const FX_LIFE = { star: 0.34, ring: 0.32, hit: 0.12, wrap: 0.17, launch: 0.16, bankhit: 0.16, rays: 0.44 };

// 발사·특수샷 보상 연출 v002. D = ball diameter on screen. Nothing here gives points; the score already changed.
//   launch : cream arc + teal speed strokes behind the ball, 160 ms, ~1.6 D (real launch only, in-air re-shots too)
//   bankhit: chevron impact at a real board / wall contact, pointing the bounce way, 160 ms, ~1.15 D
//   goal   : normal = small stars; bank = gold/teal wedges + ring + stars, 440 ms, up to ~5.1 D;
//            swish = double ring + more stars (wins when bank and swish are both true: one bundle, never two)
//   lights : 1 (or 2 for a swish +1) small gold lights fly from the hoop to just under the score, 80~440 ms,
//            then a small bracket there glows. Reduced motion: only the bracket (150 ms).
function spawnLaunchFx(b, vx, vy) {
  G.launchGlowT = 0;
  if (REDUCED_MOTION || !ART.fxLaunch) return;
  G.fx = G.fx.filter(f => f.kind !== 'launch');
  G.fx.push({ kind: 'launch', x: b.x, y: b.y, ang: Math.atan2(-vy, vx), t: 0 });
}
// 공을 감싸는 불꽃 v004 (GPT, user correction): the goal effect sits on the real ball. NICE (rim only) = no celebration
// at all (no fire, no score light). BANK = orange fire, SWISH = gold fire (+ the second score light). One per goal.
function spawnRewardFx(x, y, swish, bank) {
  G.netPulseT = 0;
  if (!swish && !bank) return;
  G.lights = (G.lights || []).concat(Array.from({ length: swish ? 2 : 1 }, (_, i) => ({ x, y, t: -0.08 - i * 0.09 })));
  G.ballFire = { shot: G.shot, t0: G.time, kind: swish ? 'fire_gold' : 'fire', ang: null };
  if (REDUCED_MOTION) G.bracketT = 0;
}
// back sheet (under the net) or thin front edge (over the ball), on the ball's centre every frame, scaled to the ball
// on screen (art ball = 160 px, origin 160,350), turned so the tail trails the motion (art: falling ball, tail up).
// 35 ms in, 640 ms total, last 150 ms out; the 3 back shapes cross-fade at ~5 Hz. Ends if this ball is replaced.
// Swish 큰 별 v006: big stars over the gold fire, in the fire's frame (ball centre = 0,0; art canvas 448x576 with the
// ball centre at 224,382, ball 160 px). Each star: 90% size, full in 12 ms, full until 110 ms, then fades to its end,
// drifting a little. The bundle fades in over 12 ms and out over the last 110 ms of 640. At most 4 at once
// (narrow screens: main stars only, at most 2). Nothing inside a radius of 82 (the ball). Reduced motion: none.
const TWINKLES = [
  ['cross', 0, 210, 117, 342, 104, -8, -17, -10, 1], ['cross', 40, 210, 333, 304, 96, 6, -20, 12, 1],
  ['diamond', 130, 200, 147, 213, 40, -4, -18, 0, 2], ['cross', 100, 200, 286, 147, 56, 5, -14, 0, 2],
  ['cross', 210, 210, 334, 417, 92, 4, -18, 12, 1], ['cross', 250, 210, 139, 263, 90, -6, -24, -12, 1],
  ['diamond', 300, 200, 295, 224, 38, 5, -20, 10, 2], ['cross', 420, 200, 116, 414, 90, -5, -18, 10, 1],
  ['mote', 400, 160, 195, 110, 24, -4, -16, 0, 3], ['cross', 460, 180, 325, 331, 86, 5, -16, -12, 1],
];
function drawTwinkles(t) {
  const ms = t * 1000, narrow = W < 600, cap = narrow ? 2 : 4;
  const all = ms < 12 ? ms / 12 : ms > 530 ? Math.max(0, (640 - ms) / 110) : 1;
  let shown = 0;
  for (const [n, start, life, x, y, size, dx, dy, ang, pri] of TWINKLES) {
    const e = ms - start;
    if (e < 0 || e > life || (narrow && pri !== 1) || shown >= cap) continue;
    const img = ART['twinkle_' + n];
    if (!img) continue;
    shown++;
    const a = (e < 12 ? e / 12 : e <= 110 ? 1 : Math.max(0, 1 - (e - 110) / (life - 110))) * all;
    const sc = 0.9 + 0.1 * Math.min(1, e / 12), u = e / life, px = x - 224 + dx * u, py = y - 382 + dy * u;
    ctx.save(); ctx.globalAlpha = a; ctx.translate(px, py); ctx.rotate(ang * Math.PI / 180);
    ctx.drawImage(img, -size * sc / 2, -size * sc / 2, size * sc, size * sc); ctx.restore();
  }
}
function drawBallFire(layer) {
  const f = G.ballFire;
  if (!f) return;
  const t = G.time - f.t0, s = G.shot;
  if (t > 0.64 || f.shot !== s) { G.ballFire = null; return; }
  const b = s.ball, D = BTS.BALL_R * 2 * cam.sc, k = D / 160;
  const a = (t < 0.035 ? t / 0.035 : 1) * (t > 0.49 ? Math.max(0, (0.64 - t) / 0.15) : 1);
  if (REDUCED_MOTION) {             // still thin warm ring, 150 ms
    if (layer !== 'front' || t > 0.15) return;
    ctx.globalAlpha = 0.8; ctx.strokeStyle = f.kind === 'fire_gold' ? '#FFD166' : '#F79445'; ctx.lineWidth = Math.max(2, 0.08 * D);
    ctx.beginPath(); ctx.arc(sx(b.x), sy(b.y), D * 0.55, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
    return;
  }
  const sp = Math.hypot(b.vx, b.vy);
  if (sp > 0.6 || f.ang === null) f.ang = Math.atan2(-b.vy, b.vx) - Math.PI / 2;   // screen y is down; keep the last way when slow
  ctx.save(); ctx.translate(sx(b.x), sy(b.y)); ctx.rotate(f.ang); ctx.scale(k, k);
  if (layer === 'front') {
    const img = ART[f.kind + 'Front'];
    if (img) { ctx.globalAlpha = a; ctx.drawImage(img, -160, -350, 320, 512); }
    if (f.kind === 'fire_gold') drawTwinkles(t);
  } else {
    const ph = (t * 5) % 3, i = Math.floor(ph), u = ph - i, step = W < 600;
    const i1 = ART[f.kind + 'Back' + i], i2 = ART[f.kind + 'Back' + ((i + 1) % 3)];
    if (i1) { ctx.globalAlpha = a * (step ? 1 : 1 - u); ctx.drawImage(i1, -160, -350, 320, 512); }
    if (i2 && !step) { ctx.globalAlpha = a * u; ctx.drawImage(i2, -160, -350, 320, 512); }
  }
  ctx.restore(); ctx.globalAlpha = 1;
}
// score lights + bracket, drawn in the HUD layer (under the HUD text)
function drawScoreLights(dt) {
  const A = G.A;
  if (!A) return;
  const ga = gameArea(), tx = (ga.x0 + ga.x1) / 2, ty = 78 * ui + Math.max(14, 26 * ui);   // just under the score
  const D = BTS.BALL_R * 2 * cam.sc;
  for (const L of G.lights || []) {
    L.t += dt;
    if (L.t < 0) continue;
    const u = Math.min(1, L.t / 0.36), e = u * u * (3 - 2 * u), x0 = sx(L.x), y0 = sy(L.y);
    const px = x0 + (tx - x0) * e, py = y0 + (ty - y0) * e - Math.sin(Math.PI * e) * 60 * ui;
    const r = Math.max(3, 0.16 * D);
    ctx.globalAlpha = 0.35; ctx.strokeStyle = '#FFD166'; ctx.lineWidth = r; ctx.lineCap = 'round';
    const pe = Math.max(0, e - 0.08), qx = x0 + (tx - x0) * pe, qy = y0 + (ty - y0) * pe - Math.sin(Math.PI * pe) * 60 * ui;
    ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(px, py); ctx.stroke();
    ctx.globalAlpha = 1; ctx.fillStyle = '#FFD166'; ctx.strokeStyle = NAVY; ctx.lineWidth = Math.max(1.5, 2 * ui);
    ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (u >= 1 && !L.done) { L.done = true; G.bracketT = 0; }
  }
  G.lights = (G.lights || []).filter(L => !L.done);
  if (G.bracketT !== undefined && G.bracketT < (REDUCED_MOTION ? 0.15 : 0.22)) {
    G.bracketT += dt;
    const k = 1 - G.bracketT / (REDUCED_MOTION ? 0.15 : 0.22), w = 46 * ui, h = 7 * ui;
    ctx.globalAlpha = Math.max(0, k); ctx.strokeStyle = '#FFD166'; ctx.lineWidth = Math.max(2, 3 * ui); ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(tx - w / 2, ty - h); ctx.lineTo(tx - w / 2, ty); ctx.lineTo(tx + w / 2, ty); ctx.lineTo(tx + w / 2, ty - h); ctx.stroke();
    ctx.globalAlpha = 1;
  }
}
function spawnHitFx(ev) {
  if (ev.cx === undefined || G.time - (G.hitAt[ev.type] || -1) < 0.12) return;
  G.hitAt[ev.type] = G.time;
  if (G.fx.filter(f => f.kind === 'hit').length >= 4) return;
  if (G.A && ev.type !== 'rim' && ART.fxBankHit && !REDUCED_MOTION) G.fx.push({ kind: 'bankhit', x: ev.cx, y: ev.cy, nx: ev.nx, ny: ev.ny, t: 0 });
  else G.fx.push({ kind: 'hit', mat: ev.type, x: ev.cx, y: ev.cy, nx: ev.nx, ny: ev.ny, big: ev.speed > 4, t: 0 });
}
// FX02: on a real wrap, the edge marks on both sides light up once at the ball's height (UX03 marks reused)
function spawnWrapFx(y) {
  if (REDUCED_MOTION) return;
  G.fx = G.fx.filter(f => f.kind !== 'wrap');
  G.fx.push({ kind: 'wrap', y, t: 0 });
}
const HIT_COL = { rim: '#F2B52E', board: CREAM, wall: TEAL };
function drawHit(f) {
  const D = BTS.BALL_R * 2 * cam.sc, len = (f.big ? 0.3 : 0.18) * D, x = sx(f.x), y = sy(f.y);
  ctx.globalAlpha = Math.max(0, 1 - f.t / FX_LIFE.hit);
  ctx.lineCap = 'round';
  const ang = Math.atan2(-f.ny, f.nx), spread = f.big ? [-0.55, 0.55] : [0];
  for (const [col, lw] of [[NAVY, Math.max(3, 0.09 * D)], [HIT_COL[f.mat], Math.max(1.5, 0.05 * D)]]) {
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
    for (const a of spread) {
      const c = Math.cos(ang + a), sn = Math.sin(ang + a);
      ctx.moveTo(x + c * len * 0.35, y + sn * len * 0.35); ctx.lineTo(x + c * len * 1.35, y + sn * len * 1.35);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
// UX03: small low-contrast chevrons pointing out of the play space, on its real left / right edge just above
// the court line. Static, no collider, nothing happens when touched. bright: 0..1 for the wrap accent.
function drawEdgeMarks(c, y, bright) {
  const D = BTS.BALL_R * 2 * cam.sc, h = Math.max(7, 0.28 * D), gap = Math.max(5, 0.22 * D);
  const yy = sy(y);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const side of [-1, 1]) {
    const ex = sx(side < 0 ? c.view.x0 : c.view.x1) - side * Math.max(6, 0.25 * D);   // just inside the edge
    for (const [col, lw, a] of [[NAVY, Math.max(3, 4 * ui), 0.35 + 0.4 * bright], [CREAM, Math.max(1.5, 2 * ui), 0.55 + 0.45 * bright]]) {
      ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
      for (const off of [0, gap]) {
        const tip = ex + side * off;
        ctx.moveTo(tip - side * h * 0.6, yy - h); ctx.lineTo(tip, yy); ctx.lineTo(tip - side * h * 0.6, yy + h);
      }
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}
function drawFx() {
  const D = BTS.BALL_R * 2 * cam.sc;
  for (const f of G.fx) {
    if (f.kind === 'hit') { drawHit(f); continue; }
    if (f.t < 0) continue;
    if (f.kind === 'launch') {      // behind the ball, facing the shot (the art's fan sits left of its pivot)
      const sz = 3.2 * D, a = 1 - f.t / FX_LIFE.launch;
      ctx.save(); ctx.globalAlpha = Math.max(0, a); ctx.translate(sx(f.x), sy(f.y)); ctx.rotate(-f.ang);
      ctx.scale(0.8 + 0.4 * (1 - a), 0.8 + 0.4 * (1 - a)); ctx.drawImage(ART.fxLaunch, -sz / 2, -sz / 2, sz, sz); ctx.restore();
      continue;
    }
    if (f.kind === 'bankhit') {     // chevrons point the bounce way (contact normal)
      const sz = 1.15 * D * 192 / 121, a = 1 - f.t / FX_LIFE.bankhit;
      ctx.save(); ctx.globalAlpha = Math.max(0, a); ctx.translate(sx(f.x), sy(f.y)); ctx.rotate(Math.atan2(-f.ny, f.nx));
      ctx.drawImage(ART.fxBankHit, -sz * 72 / 192, -sz * 72 / 192, sz, sz); ctx.restore();
      continue;
    }
    if (f.kind === 'rays') {        // grows out to ~5.1 D, hollow centre so ball and rim stay readable
      const u = f.t / FX_LIFE.rays, e = 1 - (1 - u) * (1 - u), sz = (2.2 + 2.9 * e) * D * 256 / 234;
      ctx.globalAlpha = u < 0.6 ? 1 : Math.max(0, 1 - (u - 0.6) / 0.4);
      ctx.drawImage(ART.fxRays, sx(f.x) - sz / 2, sy(f.y) - sz / 2, sz, sz);
      continue;
    }
    if (f.kind === 'wrap') {
      const u = f.t / FX_LIFE.wrap, a = u < 0.4 ? u / 0.4 : 1 - (u - 0.4) / 0.6;
      const y = Math.min(course().view.y1 - 0.3, Math.max(0.5, f.y));
      drawEdgeMarks(course(), y, a);
      continue;
    }
    if (f.kind === 'star') {
      const t = f.t, u = Math.min(1, t / 0.34), e = 1 - (1 - u) * (1 - u);
      const size = 0.32 * D * (t < 0.08 ? 0.4 + 0.6 * t / 0.08 : 1), dist = D * (0.28 + 0.62 * e);
      ctx.globalAlpha = t < 0.16 ? 1 : Math.max(0, 1 - (t - 0.16) / 0.18);
      const px = sx(f.x) + Math.cos(f.ang) * dist, py = sy(f.y) - Math.sin(f.ang) * dist;
      ctx.drawImage(ART.fxStar, px - size / 2, py - size / 2, size, size);
    } else {
      const t = f.t, diam = 1.8 * D * (0.65 + 0.6 * Math.min(1, t / 0.3)), canvasPx = diam * 256 / 210;
      ctx.globalAlpha = t < 0.06 ? t / 0.06 : t > 0.18 ? Math.max(0, 1 - (t - 0.18) / 0.14) : 1;
      ctx.drawImage(ART.fxRing, sx(f.x) - canvasPx / 2, sy(f.y) - canvasPx / 2, canvasPx, canvasPx);
    }
  }
  ctx.globalAlpha = 1;
}
