// Drag Shot Basketball - Drawing: cached static background, floor, shadow, ball, net, aim guide, input hint.
// Classic script: shares top-level names with the other js/ files (load order = file number).
'use strict';

// sky, park, props and floor never move during play: drawn once into a canvas the size of the screen and copied
// each frame. Rebuilt when the screen size, camera or loaded art changes.
const bgCache = { cv: null, key: '' };
function drawStaticBackground(floorY) {
  const key = [canvas.width, canvas.height, dpr, cam.sc, cam.ox, cam.oy, course().view.x0, !!course().wrap, Object.keys(ART).length].join();
  if (bgCache.key !== key) {
    const cv = bgCache.cv || (bgCache.cv = document.createElement('canvas'));
    cv.width = canvas.width; cv.height = canvas.height;
    const main = ctx;
    ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    try { drawBackdrop(floorY); drawFloorArt(floorY); if (course().wrap) drawEdgeMarks(course(), 0.55, 0); } finally { ctx = main; }
    bgCache.key = key;
  }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bgCache.cv, 0, 0); ctx.restore();
}

function drawTrail(t, color) {
  if (t.length < 2) return;
  ctx.fillStyle = color;
  for (let i = 0; i < t.length; i += 1) {
    ctx.beginPath(); ctx.arc(sx(t[i].x), sy(t[i].y), Math.max(1.5, 0.06 * cam.sc), 0, Math.PI * 2); ctx.fill();
  }
}

function drawBackdrop(floorY) {
  // cover the area above the floor; both layers share one scale and sit on the floor line (no squashing)
  const sky = ART.sky, base = floorY + 4;
  const k = Math.max(W / sky.width, base / sky.height);
  const w = sky.width * k, x = (W - w) / 2;
  ctx.drawImage(sky, x, base - sky.height * k, w, sky.height * k);
  if (ART.distant) ctx.drawImage(ART.distant, x, base - ART.distant.height * k, w, ART.distant.height * k);
  for (const p of PROPS) {
    const img = ART[p.art];
    if (!img) continue;
    const h = p.h * cam.sc, wd = h * img.width / img.height;
    ctx.save(); ctx.translate(sx(p.x), floorY + 1);
    if (p.flip) ctx.scale(-1, 1);
    ctx.drawImage(img, -wd / 2, -h, wd, h);
    ctx.restore();
  }
}

function drawShadow(b, fade) {
  // contact shadow on the court under the ball: smaller and fainter the higher the ball is
  const img = ART.shadow;
  if (!img) return;
  const k = Math.max(0.35, 1 - Math.max(0, b.y - BTS.BALL_R) / 5);
  const w = BTS.BALL_R * 2 * 1.4 * cam.sc * (0.6 + 0.4 * k), h = w / 4;
  ctx.globalAlpha = k * fade; ctx.drawImage(img, sx(b.x) - w / 2, sy(0) - h / 2, w, h); ctx.globalAlpha = 1;
}

function drawFloorArt(floorY) {
  // strip: 0.55 world units tall, tiles alternate mirrored so the lighter/darker ends meet their own kind
  const img = ART.floor;
  const th = Math.max(8, 0.55 * cam.sc), tw = th * img.width / img.height;
  ctx.fillStyle = '#1d3346'; ctx.fillRect(0, floorY + th - 1, W, H - floorY - th + 1);
  const below = H - floorY - th;
  if (G.A && below > 80) {
    // temporary ground for tall screens until GPT's art (세로화면_하단전경): low-contrast paving in front of the
    // court, a grass edge at the bottom. No collider, nothing to tap.
    const g = ctx.createLinearGradient(0, floorY + th, 0, H);
    g.addColorStop(0, '#2B4A55'); g.addColorStop(0.75, '#35575A'); g.addColorStop(1, '#3E6650');
    ctx.fillStyle = g; ctx.fillRect(0, floorY + th - 1, W, below + 1);
    ctx.fillStyle = 'rgba(255,244,223,0.06)';
    for (let y = floorY + th + 28 * ui; y < H - 40 * ui; y += 34 * ui) ctx.fillRect(0, Math.round(y), W, 1);   // paving joints
    ctx.fillStyle = '#4F8A58'; ctx.fillRect(0, H - Math.min(below * 0.12, 60 * ui), W, Math.min(below * 0.12, 60 * ui));
  }
  const x0 = sx(course().view.x0);
  let i = Math.floor(-x0 / tw) - 1;
  for (let x = x0 + i * tw; x < W; x += tw, i++) {
    if (i % 2 === 0) ctx.drawImage(img, x, floorY, tw + 1, th);
    else { ctx.save(); ctx.translate(x + tw, floorY); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0, tw + 1, th); ctx.restore(); }
  }
}

function drawBall(x, y) {
  const r = BTS.BALL_R * cam.sc, cx = sx(x), cy = sy(y);
  ctx.save(); ctx.translate(cx, cy);
  if (!ART.shadow) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(r * 0.12, r * 0.15, r, 0, Math.PI * 2); ctx.fill(); }
  if (ART.ball) {
    ctx.rotate(-G.ballRot);
    ctx.drawImage(ART.ball, -r, -r, r * 2, r * 2);
    ctx.restore();
    return;
  }
  const gr = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
  gr.addColorStop(0, '#ffb066'); gr.addColorStop(1, '#e0601e');
  ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(-G.ballRot);
  ctx.strokeStyle = '#5a2208'; ctx.lineWidth = Math.max(1, r * 0.1);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
  ctx.beginPath(); ctx.arc(-r * 1.25, 0, r * 0.75, -0.9, 0.9); ctx.stroke();
  ctx.beginPath(); ctx.arc(r * 1.25, 0, r * 0.75, Math.PI - 0.9, Math.PI + 0.9); ctx.stroke();
  ctx.restore();
}

function drawNet(g, s) {
  const depth = 0.85, rows = 4, cols = 5;
  const sw = Math.sin(G.time * 22) * G.netAmp * 0.18;
  const pt = (i, j) => {
    const v = j / rows, wTop = g.hi - g.lo, wBot = wTop * 0.62;
    const w = wTop + (wBot - wTop) * v;
    const cx = (g.lo + g.hi) / 2 + sw * v * (j % 2 ? 1 : -1);
    return [sx(cx - w / 2 + w * i / cols), sy(g.y - depth * v - G.netAmp * 0.15 * v)];
  };
  const lw = Math.max(1, 0.035 * cam.sc);
  for (const [col, width] of [['rgba(36,52,75,0.55)', lw * 2.4], ['rgba(255,255,255,0.9)', lw]]) {
    ctx.strokeStyle = col; ctx.lineWidth = width;
    for (let i = 0; i <= cols; i++) {
      ctx.beginPath();
      for (let j = 0; j <= rows; j++) { const p = pt(i + (j % 2) * 0.5 * (i < cols ? 1 : 0), j); j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }
      ctx.stroke();
    }
    for (let j = 1; j <= rows; j++) {
      ctx.beginPath(); const a = pt(0, j), b = pt(cols, j); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
  }
}

function drawAim(s) {
  const a = aimVec(), b = s.ball;
  const cx = sx(b.x), cy = sy(b.y);
  if (!a || !a.valid) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2 * ui; ctx.setLineDash([6 * ui, 6 * ui]);
    ctx.beginPath(); ctx.arc(cx, cy, BTS.BALL_R * cam.sc + 14 * ui, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    return;
  }
  // dots by mode (난이도_선택_기획): NORMAL 0.45 s; EASY the long path (up to the shot's 6 s life, first contact /
  // goal / wrap, at most 96 dots); HARD only before the run's first launch, then none (arrow + power ring stay)
  const mode = G.A ? G.A.guide : 'short', long = mode === 'full', none = mode === 'first' && !G.A.guideOn;
  const pk = [a.vx, a.vy, b.x, b.y, mode].join();   // same aim + same ball -> same dots: no new prediction
  if (G.aimDots.key !== pk || G.aimDots.course !== s.course) G.aimDots = { key: pk, course: s.course,
    pts: none ? [] : long ? BTS.predict(s.course, a.vx, a.vy, BTS.SHOT.timeout, { x: b.x, y: b.y }, 8).slice(0, 96) : BTS.predict(s.course, a.vx, a.vy, 0.45, { x: b.x, y: b.y }) };
  const pts = G.aimDots.pts;
  ctx.fillStyle = CREAM; ctx.strokeStyle = NAVY; ctx.lineWidth = Math.max(1.5, 2 * ui);
  pts.forEach((p, i) => {
    ctx.globalAlpha = 1 - i / (pts.length + 2);
    ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), Math.max(2.5, 0.08 * cam.sc), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  });
  ctx.globalAlpha = 1;
  // arrow: direction = shot direction, length/colour = power
  const len = (0.9 + a.power * 1.6) * cam.sc;
  const ang = Math.atan2(-a.vy, a.vx);
  const col = TEAL;                                   // H01: teal with a navy outline; length (not colour) shows power
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
  const lw = Math.max(4, 0.12 * cam.sc), r0 = BTS.BALL_R * cam.sc + 6, hs = Math.max(12, 0.3 * cam.sc);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const head = () => { ctx.beginPath(); ctx.moveTo(r0 + len + hs, 0); ctx.lineTo(r0 + len - hs * 0.2, -hs * 0.7); ctx.lineTo(r0 + len - hs * 0.2, hs * 0.7); ctx.closePath(); };
  ctx.strokeStyle = NAVY; ctx.lineWidth = lw + Math.max(3, 4 * ui);
  ctx.beginPath(); ctx.moveTo(r0, 0); ctx.lineTo(r0 + len, 0); ctx.stroke(); head(); ctx.stroke();
  ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = lw;
  ctx.beginPath(); ctx.moveTo(r0, 0); ctx.lineTo(r0 + len, 0); ctx.stroke(); head(); ctx.fill();
  ctx.restore();
  // power ring (navy under teal); full power also gets a small diamond at the top so it isn't colour-only
  const rr = BTS.BALL_R * cam.sc + 12 * ui, end = -Math.PI / 2 + Math.PI * 2 * a.power;
  ctx.strokeStyle = NAVY; ctx.lineWidth = Math.max(5, 8 * ui);
  ctx.beginPath(); ctx.arc(cx, cy, rr, -Math.PI / 2, end); ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = Math.max(3, 5 * ui);
  ctx.beginPath(); ctx.arc(cx, cy, rr, -Math.PI / 2, end); ctx.stroke();
  if (a.power >= 0.999) {
    const dz = Math.max(6, 9 * ui);
    ctx.beginPath(); ctx.moveTo(cx, cy - rr - dz); ctx.lineTo(cx + dz, cy - rr); ctx.lineTo(cx, cy - rr + dz); ctx.lineTo(cx - dz, cy - rr); ctx.closePath();
    ctx.fillStyle = CREAM; ctx.strokeStyle = NAVY; ctx.lineWidth = Math.max(2, 3 * ui); ctx.fill(); ctx.stroke();
  }
}

// 첫 진입 안내 v007: "DRAG & RELEASE" in a cream box above the ball, on the side toward the hoop, inside the game area
function drawDragCallout(s) {
  const b = s.ball, ga = gameArea(), narrow = W <= 620, short = !narrow && H <= 500, img = ART.ob_drag_release;
  const fs = short ? 17 : narrow ? 18 : Math.max(18, 22 * Math.min(ui, 1.3)), padX = fs * 0.62;
  // v008: one image with the lettering outlined (288 / 248 / 232 wide on PC / phone / small or short screens)
  const iw = W <= 340 || short ? 232 : narrow ? 248 : 288, h = img ? iw * img.height / img.width : fs * 2.05;
  const w = img ? iw : ampTextWidth('드래그', fs, 900) + padX * 2;
  const cx = Math.min(ga.x1 - w / 2 - 8, Math.max(ga.x0 + w / 2 + 8, sx(b.x) + s.geom.dir * w * 0.25));
  const y = sy(b.y) - BTS.BALL_R * cam.sc - Math.max(70, 96 * ui) - h;
  if (img) { ctx.drawImage(img, cx - w / 2, y, w, h); return; }
  ctx.fillStyle = 'rgba(36,52,75,0.4)'; roundRect(cx - w / 2, y + 3, w, h, 12); ctx.fill();
  ctx.fillStyle = '#FFF4DF'; roundRect(cx - w / 2, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = NAVY; ctx.lineWidth = 2; ctx.stroke();
  uiAmpText('드래그', cx, y + h / 2 + 1, fs, NAVY, 900);
}
function drawHint(s) {
  // H02 (input_hint_motion_spec): touch -> fingertip on the ball, mouse -> icon just below/behind the ball.
  // 1.2 s loop: hold 0.2 s, move along the shot direction 0.65 s, fade 0.2 s, hidden 0.15 s. Gone on first press.
  // Travel is half the drag reference, not the spec's 24 px: a 24 px drag is below the minimum and would cancel.
  const b = s.ball, cx = sx(b.x), cy = sy(b.y);
  const ang = s.geom.dir === 1 ? -Math.PI / 4 : -Math.PI * 3 / 4;   // toward the hoop's side
  const dx = Math.cos(ang), dy = Math.sin(ang);
  const t = G.time % 1.2;
  let u = 0, a = 1;
  if (t >= 0.2 && t < 0.85) { const q = (t - 0.2) / 0.65; u = q * q * (3 - 2 * q); }
  else if (t >= 0.85 && t < 1.05) { u = 1; a = 1 - (t - 0.85) / 0.2; }
  else if (t >= 1.05) { a = 0; }
  const travel = Math.max(24 * ui, dragRefPx() * 0.5);
  const img = G.touchUI ? ART.hintTouch : ART.hintMouse;
  const size = Math.max(44, Math.min(96, 72 * ui));
  const px = cx + dx * travel * u, py = cy + dy * travel * u;
  ctx.globalAlpha = a;
  ctx.strokeStyle = 'rgba(36,52,75,0.6)'; ctx.lineWidth = Math.max(3, 4 * ui); ctx.setLineDash([10 * ui, 8 * ui]);
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(px, py); ctx.stroke(); ctx.setLineDash([]);
  if (img) {
    if (G.touchUI) ctx.drawImage(img, px - size * 57 / 128, py - size * 16 / 128, size, size);
    else {
      // beside the ball on the side away from the hoop (below it would sink into the court when the ball sits on the floor)
      const ox = -s.geom.dir * size * 0.75, oy = -size * 0.05;
      ctx.drawImage(img, px + ox - size / 2, py + oy - size / 2, size, size);
    }
  } else {
    ctx.save(); ctx.translate(px, py + 18 * ui); ctx.scale(ui, ui);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1d1f45'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-8, -26, 16, 34, 8) : ctx.rect(-8, -26, 16, 34); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-20, 0, 40, 34, 12) : ctx.rect(-20, 0, 40, 34); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
