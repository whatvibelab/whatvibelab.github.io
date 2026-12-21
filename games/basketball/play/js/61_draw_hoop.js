// Drag Shot Basketball - Drawing: hoop art, net mesh, walls and obstacle art.
// Classic script: shares top-level names with the other js/ files (load order = file number).
'use strict';

// ---- side hoop art (GPT batch12): local frame = front rim point, 128 px per world unit, mirrored for dir -1
function hoopArt(c) {
  const w = c.hoop.w, key = w.toFixed(1), h = HOOP_ART[key];
  if (h && Math.abs(w - parseFloat(key)) < 1e-6) {
    const A = ART['hoopA' + key], C = ART['hoopC' + key];
    // 그물 v003: a rim drawn under 48 px wide uses the compact net (fewer, thicker meshes) so it does not turn to mush
    const small = w * cam.sc < 48 && ART['hoopBc' + key] && h.Bc;
    const B = small ? ART['hoopBc' + key] : ART['hoopB' + key], hB = small ? h.Bc : h.B;
    return A && B && C ? { h, hB, A, B, C, w, shift: 0 } : null;
  }
  // narrower than every drawing (widths with no layer, e.g. a future one): nothing is stretched. The 1.3 body is moved
  // left (board and post sit at back rim + 0.2 for every width), the 1.3 front lip loses part of its straight middle,
  // and the net is drawn in code in the art's colours.
  const base = HOOP_ART['1.3'];
  if (base && w < 1.3 && ART['hoopA1.3'] && ART['hoopC1.3']) return { h: base, A: ART['hoopA1.3'], C: ART['hoopC1.3'], w, shift: (w - 1.3) * 128 };
  return null;
}
// net in the art's colours (cream strings, navy edge) for widths without a drawing; local hoop frame, 128 px / unit
function drawArtNet(w) {
  const depth = 108.8 * netScale(), rows = 4, cols = Math.max(3, Math.round(w * 4)), top = w * 128;
  const pt = (i, j) => { const v = j / rows, ww = top * (1 - 0.38 * v); return [top / 2 - ww / 2 + ww * i / cols, depth * v]; };
  for (const [col, lw] of [[NAVY, 5], [CREAM, 2.4]]) {
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round';
    for (let i = 0; i <= cols; i++) {
      ctx.beginPath();
      for (let j = 0; j <= rows; j++) { const q = pt(i + (j % 2 ? 0.5 : 0) * (i < cols ? 1 : 0), j); j ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }
      ctx.stroke();
    }
    for (let j = 1; j <= rows; j++) { ctx.beginPath(); const a = pt(0, j), b = pt(cols, j); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
  }
}
function hoopFrame(g) {
  const k = cam.sc / 128;
  ctx.translate(sx(g.fx), sy(g.y)); ctx.scale(g.dir * k, k);
}
function netScale() {
  // V05 net: 0/70/150/280 ms -> height x 1 / 1.16 / 0.97 / 1 after a goal; the rim and the hit lines never move
  const t = G.netPulseT;
  if (REDUCED_MOTION || t === undefined || t >= 0.28) return 1;
  const K = [[0, 1], [0.07, 1.16], [0.15, 0.97], [0.28, 1]];
  for (let i = 1; i < K.length; i++) if (t <= K[i][0]) {
    const u = (t - K[i - 1][0]) / (K[i][0] - K[i - 1][0]);
    return K[i - 1][1] + (K[i][1] - K[i - 1][1]) * u;
  }
  return 1;
}
function drawHoopBack(g, c) {
  const art = hoopArt(c);
  if (!art) return false;
  const { h, hB, A, B, shift } = art, floorPx = g.y * 128;
  ctx.save(); hoopFrame(g);
  ctx.save(); ctx.beginPath(); ctx.rect(-4000, -4000, 8000, 4000 + floorPx); ctx.clip();   // post ends at the court
  ctx.drawImage(A, h.A.ox + shift, h.A.oy, h.A.w, h.A.h);
  if (ART.postTile) for (let y = h.postBottomY - 1; y < floorPx; y += 127) ctx.drawImage(ART.postTile, h.postX + shift - 16, y, 32, 128);
  ctx.restore();
  // v004: the ball's back fire sheet goes between the hoop body and the net / back rim
  ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); drawBallFire('back'); ctx.restore(); G.fireBackDone = true;
  if (!B) { drawArtNet(art.w); ctx.restore(); return true; }
  if (drawMeshNet(g, art)) { ctx.restore(); return true; }
  const split = Math.max(1, Math.min(hB.h - 1, 4 - hB.oy));   // v003: rows down to y 292 (rim) stay, the net below stretches
  ctx.drawImage(B, 0, 0, hB.w, split, hB.ox, hB.oy, hB.w, split);
  ctx.drawImage(B, 0, split, hB.w, hB.h - split, hB.ox, hB.oy + split, hB.w, (hB.h - split) * netScale());
  ctx.restore();
  return true;
}
// 그물 모션 v004 (GPT 원본 net_motion_v004.mjs의 deformPoint를 옮김): after a goal the knots near the ball swell,
// the lower rows follow late, a small uneven ripple decays, and at 0.8 s the net is exactly back at rest. The top
// knots (on the rim) never move; the back rim (E) and front rim (C) are fixed images. Uses the real ball while it is
// in the net, the art's time profile after. Reduced motion: the net stays still. Art px, front rim at (32, 288).
const clamp01 = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (t) => { const x = clamp01(t); return x * x * (3 - 2 * x); };
function deformKnot(x, y, width, time, o) {
  const top = 292, depth = 104.8, span = width * 128, v = clamp01((y - top) / depth), restSpan = span * (1 - 0.28 * v), u = (x - 32 - span * 0.14 * v) / restSpan;
  if (time <= 0 || time >= 0.8 || v < 1e-8) return [x, y];
  const force = clamp01(o.strength, 0.65, 1.2), entry = clamp01(o.entryU, 0.15, 0.85), side = clamp01(o.lateral, -1, 1), hinge = Math.pow(v, 1.35);
  const center = clamp01(o.ballDepth != null ? o.ballDepth : time / 0.24, -0.25, 1.4), cu = clamp01(o.ballU != null ? o.ballU : entry + side * 0.1 * Math.min(time, 0.3), 0.15, 0.85);
  const squeeze = smooth(time / 0.03) * (1 - smooth((time - 0.20) / 0.14));
  const local = Math.exp(-Math.pow((v - center) / 0.27, 2)), across = Math.exp(-Math.pow((u - cu) / 0.68, 2));
  const tau = Math.max(0, time - (0.13 + 0.035 * v)), ripple = smooth(tau / 0.04) * Math.exp(-6 * tau);
  const fade = 1 - smooth((time - 0.60) / 0.20);
  const dxLoad = span * (0.09 * Math.tanh((u - cu) / 0.20) * local + 0.05 * side * local) * squeeze * hinge;
  const dyLoad = depth * 0.16 * (0.28 + 0.72 * local) * across * squeeze * hinge;
  const dxWave = span * 0.045 * hinge * ripple * ((side * 0.6 + (0.5 - entry) * 1.1) * Math.sin(2 * Math.PI * 4.4 * tau) + 0.25 * Math.sin(2 * Math.PI * 5.2 * tau + 0.6 * u));
  const dyWave = depth * 0.045 * hinge * ripple * Math.sin(2 * Math.PI * 5 * tau + 0.35 * u);
  return [x + force * fade * (dxLoad + dxWave), y + force * fade * (dyLoad + dyWave)];
}
function drawMeshNet(g, art) {
  if (!NET || art.shift) return false;
  const key = art.w.toFixed(1), E = ART['hoopE' + key], hE = art.h.E;
  const lod = art.w * cam.sc < 48 ? 'compact' : 'regular';
  const m = NET.meshes.find(q => Math.abs(q.width - art.w) < 1e-6 && q.lod === lod);
  if (!m || !E || !hE) return false;
  ctx.drawImage(E, hE.ox, hE.oy, hE.w, hE.h);
  const a = G.netAnim, t = a && !REDUCED_MOTION ? G.time - a.t0 : 1;
  let pts = m.v;
  if (t > 0 && t < 0.8) {
    // the real ball while it is inside the net (net-local, art px)
    const b = a.shot.ball, bx = 32 + (b.x - g.fx) * g.dir * 128, by = 288 + (g.y - b.y) * 128;
    const span = art.w * 128, d = (by - 292) / 104.8, inside = d >= -0.25 && d <= 1.4 && bx > 0 && bx < 64 + span;
    const o = { entryU: a.entryU, lateral: a.lateral, strength: a.strength, ballDepth: inside ? d : null,
      ballU: inside ? (bx - 32 - span * 0.14 * clamp01(d)) / (span * (1 - 0.28 * clamp01(d))) : null };
    pts = m.v.map(([x, y]) => deformKnot(x, y, art.w, t, o));
  } else if (a && t >= 0.8) G.netAnim = null;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [col, lw] of [['#4F6B78', m.outer], [CREAM, m.inner]]) {
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
    for (const ids of m.lines) ids.forEach((id, i) => { const q = pts[id]; i ? ctx.lineTo(q[0] - 32, q[1] - 288) : ctx.moveTo(q[0] - 32, q[1] - 288); });
    ctx.stroke();
  }
  return true;
}

function drawRimFront(g, c) {
  const art = hoopArt(c);
  if (!art) return false;
  ctx.save(); hoopFrame(g);
  const C = art.h.C, y = C.oy;
  if (!art.shift) ctx.drawImage(art.C, C.ox, y, C.w, C.h);
  else {
    // shorter lip: both rounded ends of the 1.3 lip, the straight middle cut down (not squeezed)
    const total = C.w + art.shift, half = Math.ceil(total / 2);
    ctx.drawImage(art.C, 0, 0, half, C.h, C.ox, y, half, C.h);
    ctx.drawImage(art.C, C.w - (total - half), 0, total - half, C.h, C.ox + half, y, total - half, C.h);
  }
  ctx.restore();
  return true;
}
// wall (batch12): 0.18-wide side module; caps centered on the segment ends, middle tile repeated, cut at the court
function drawWallArt(w, floorY) {
  if (w.x1 !== w.x2 || (Math.min(w.y1, w.y2) > 0 && w.kind !== 'O6')) return drawPanel(w);   // O1 / O5 / O6 (both parts) reuse the side-wall art
  if (!(ART.wallTop && ART.wallMid && ART.wallBase)) return false;
  const k = cam.sc / 128, cx = sx(w.x1), top = sy(Math.max(w.y1, w.y2)), bot = sy(Math.min(w.y1, w.y2));
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, floorY); ctx.clip();
  for (let y = top; y < bot; y += 128 * k) {
    const hpx = Math.min(128, (bot - y) / k + 1);
    ctx.drawImage(ART.wallMid, 0, 0, 32, hpx, cx - 16 * k, y, 32 * k, hpx * k);
  }
  ctx.drawImage(ART.wallTop, cx - 16 * k, top - 16 * k, 32 * k, 32 * k);
  ctx.drawImage(ART.wallBase, cx - 16 * k, bot - 16 * k, 32 * k, 32 * k);
  ctx.restore();
  return true;
}

// v11 obstacle panels (blocks, slanted panel, bars, hanging window wall) until GPT draws them: a navy-edged
// capsule exactly as thick as the collision segment, a lighter top line and a bolt at each end.
// Bank panel (O3) is gold so the one that is meant to be bounced off reads differently.
// 장애물 아트 v001: one image per collision part, pivot = the part's centre (bumper: circle centre, cradle: its lower
// vertex), turned to the part's angle (kept upright), scaled cam/128. Images match the collision capsules exactly.
const OB_ART = { O2: ['block_l100'], O3: ['bank_panel_l120'], O4: ['high_bar_l200'], O9: ['bumper_d120'],
  O10: ['step_l160', 'step_l140'], O12: ['elastic_pad_rest'], O13: ['grip_mat'], O14: ['oneway_top'] };
const OB_PIVOT = { block_l100: [96, 32], high_bar_l200: [160, 32], bank_panel_l120: [104, 32], bumper_d120: [96, 96],
  step_l160: [136, 32], step_l140: [120, 32], elastic_pad_rest: [144, 32], elastic_pad_compress: [144, 32],
  elastic_pad_release: [144, 32], grip_mat: [144, 32], oneway_top: [144, 32], oneway_up_cue: [48, 20], cradle_assembled: [160, 80] };
function drawObstacleArt(w) {
  const ws = course().walls, part = ws.filter(q => q.kind === w.kind).indexOf(w), k = cam.sc / 128;
  if (w.kind === 'O11') {           // one assembled V, placed on its lower vertex (end of part 0 = start of part 1)
    const img = ART.ob_cradle_assembled;
    if (!img) return false;
    if (part === 0) { const p = OB_PIVOT.cradle_assembled; ctx.save(); ctx.translate(sx(w.x2), sy(w.y2)); ctx.scale(k, k); ctx.drawImage(img, -p[0], -p[1]); ctx.restore(); }
    return true;
  }
  const names = OB_ART[w.kind];
  if (!names) return false;
  let name = names[Math.min(part, names.length - 1)];
  if (w.kind === 'O12' && G.padHitT !== undefined && !REDUCED_MOTION) {   // 0~55 ms squash, 55~120 release, then rest
    const e = (G.time - G.padHitT) * 1000;
    if (e < 55) name = 'elastic_pad_compress'; else if (e < 120) name = 'elastic_pad_release';
  }
  const img = ART['ob_' + name];
  if (!img) return false;
  let ang = Math.atan2(sy(w.y2) - sy(w.y1), sx(w.x2) - sx(w.x1));
  if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI;   // keep the top side up
  const p = OB_PIVOT[name];
  ctx.save(); ctx.translate(sx((w.x1 + w.x2) / 2), sy((w.y1 + w.y2) / 2)); ctx.rotate(ang); ctx.scale(k, k);
  ctx.drawImage(img, -p[0], -p[1]);
  if (w.kind === 'O14' && ART.ob_oneway_up_cue) { const q = OB_PIVOT.oneway_up_cue; ctx.drawImage(ART.ob_oneway_up_cue, -q[0], 32 - q[1]); }   // no collision
  ctx.restore();
  return true;
}
function drawPanel(w) {
  if (drawObstacleArt(w)) return true;
  const x1 = sx(w.x1), y1 = sy(w.y1), x2 = sx(w.x2), y2 = sy(w.y2), th = w.t * cam.sc;
  const line = (col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
  ctx.lineCap = 'round';
  line(NAVY, th + Math.max(3, 4 * ui));
  // O3 gold (meant to bounce off), O12 coral pad, O13 dark-green mat, O14 cream top over a dashed body, others teal
  const fill = { O3: '#F2B52E', O12: '#E8664A', O13: '#3E6B4F', O14: '#9FD9CF' }[w.kind] || TEAL;
  line(fill, th);
  if (w.kind === 'O14') { ctx.save(); ctx.setLineDash([th * 0.6, th * 0.6]); line(NAVY, Math.max(1, th * 0.25)); ctx.restore(); }
  ctx.save(); ctx.translate(0, -th * 0.22); line('rgba(255,255,255,0.45)', Math.max(1, th * 0.22)); ctx.restore();
  ctx.fillStyle = NAVY;
  for (const [x, y] of [[x1, y1], [x2, y2]]) { ctx.beginPath(); ctx.arc(x, y, Math.max(1.5, th * 0.18), 0, Math.PI * 2); ctx.fill(); }
  return true;
}
