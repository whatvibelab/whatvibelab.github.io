// Drag Shot Basketball - Drawing: HUD, mute button, arcade HUD, result screen, Tour end.
// Classic script: shares top-level names with the other js/ files (load order = file number).
'use strict';

// white HUD text with a navy outline so it reads on the bright sky
function hudText(text, x, y) {
  ctx.lineJoin = 'round'; ctx.strokeStyle = NAVY; ctx.lineWidth = Math.max(3, 5 * ui);
  ctx.strokeText(text, x, y); ctx.fillText(text, x, y);
}

function drawHud() {
  const n = BTS.COURSES.length, per = BTS.SECTION_SIZE;
  ctx.textBaseline = 'middle';
  // course progress: 4 sections of 3 dots, a little gap between sections
  const r = 7 * ui, gap = 19 * ui, sgap = 12 * ui, x0 = 22 * ui, y0 = 30 * ui;
  for (let i = 0; i < n; i++) {
    const x = x0 + i * gap + Math.floor(i / per) * sgap;
    ctx.beginPath(); ctx.arc(x, y0, r, 0, Math.PI * 2);
    ctx.fillStyle = i < G.courseIdx || G.tourDone ? '#ffd84a' : i === G.courseIdx ? '#ffffff' : 'rgba(36,52,75,0.35)';
    ctx.fill(); ctx.strokeStyle = NAVY; ctx.lineWidth = 2 * ui; ctx.stroke();
  }
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.max(15, 26 * ui)}px ${FONT}`;
  const sec = Math.floor(G.courseIdx / per) + 1, step = G.courseIdx % per + 1;
  hudText(`${sec}-${step}  ${course().name.toUpperCase()}`, x0 - r, y0 + 34 * ui);
  // score + streak
  ctx.textAlign = 'center';
  const midX = W / 2 + (W < 600 ? 60 * ui : 0);
  ctx.font = `800 ${Math.max(18, 34 * ui)}px ${FONT}`;
  if (W >= 600 || G.streak < 2) hudText(String(G.score), midX, y0);
  if (G.streak >= 2) {
    ctx.fillStyle = '#ffd84a'; ctx.font = `800 ${Math.max(16, 30 * ui)}px ${FONT}`;
    hudText(G.streak + '연속', W >= 600 ? midX + 170 * ui : midX, y0);
  }
  drawMute();
}

// PAUSE (v007 icon_pause): the mute button's round navy back (0.7, pressed 0.9) with the symbol on top; two plain bars
// until the art has loaded
function drawPause() {
  const p = pauseBtn(), down = !!G.btnDown && G.btnDown.box === 'pause' && G.btnDown.inside;
  ctx.fillStyle = down ? 'rgba(36,52,75,0.9)' : 'rgba(36,52,75,0.7)'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  if (ART.pauseIcon) { ctx.drawImage(ART.pauseIcon, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); return; }
  const bw = p.r * 0.22, bh = p.r * 0.84, gap = p.r * 0.2;
  ctx.fillStyle = '#ffffff';
  roundRect(p.x - gap / 2 - bw, p.y - bh / 2, bw, bh, bw * 0.35); ctx.fill();
  roundRect(p.x + gap / 2, p.y - bh / 2, bw, bh, bw * 0.35); ctx.fill();
}

function drawMute() {
  const m = muteBtn();
  const icon = Sfx.muted ? ART.soundOff : ART.soundOn;   // shows the current state, like before
  if (icon) {
    ctx.fillStyle = 'rgba(36,52,75,0.7)'; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill();
    const sz = m.r * 2;
    ctx.drawImage(icon, m.x - sz / 2, m.y - sz / 2, sz, sz);
    return;
  }
  ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(m.x, m.y); ctx.scale(ui, ui);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(-14, -6); ctx.lineTo(-6, -6); ctx.lineTo(4, -14); ctx.lineTo(4, 14); ctx.lineTo(-6, 6); ctx.lineTo(-14, 6); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  if (Sfx.muted) { ctx.beginPath(); ctx.moveTo(9, -7); ctx.lineTo(19, 7); ctx.moveTo(19, -7); ctx.lineTo(9, 7); ctx.stroke(); }
  else { ctx.beginPath(); ctx.arc(6, 0, 8, -0.8, 0.8); ctx.stroke(); ctx.beginPath(); ctx.arc(6, 0, 14, -0.8, 0.8); ctx.stroke(); }
  ctx.restore();
}

function drawArcadeHud() {
  // 플레이HUD 기획(v9): time -> thin bar -> big current score -> small BEST, all on the exact screen center line.
  // Streak and NEW BEST sit at the top left so they never push or cover the score.
  // UI v002: same centre axis on the game area (after the side crop). BEST / STREAK / NEW BEST are extras: shown
  // only when the game area is at least 600 wide and the screen 500 tall. A bonus shows beside the score.
  const A = G.A, ga = gameArea(), cx = (ga.x0 + ga.x1) / 2, aux = ga.x1 - ga.x0 >= 600 && H >= 500;
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  if (A.practice) return drawTutorialHud(A, ga, cx, aux);
  const t = A.timeLeft, low = A.timerOn && t <= 3;   // last 3 s: red + number pulse + tick, time only (기획 v3)
  const ty = 26 * ui, by = 50 * ui, sy0 = 78 * ui, besty = 103 * ui;
  const pulse = low && !REDUCED_MOTION ? 1 + 0.08 * Math.sin(G.time * 12) : 1;
  if (arcadeLastShot()) {
    ctx.font = `800 ${Math.max(16, 28 * ui)}px ${FONT}`; ctx.fillStyle = '#ffd84a';
    hudText('마지막 슛', cx, ty);
  } else {
    ctx.font = `800 ${Math.max(20, 38 * ui * pulse)}px ${FONT}`; ctx.fillStyle = low ? '#ff5d5d' : '#ffffff';
    hudText(String(Math.ceil(t)), cx, ty);
  }
  const bwid = Math.min(200 * ui, W * 0.42), bh = Math.max(3, 5 * ui);
  ctx.fillStyle = 'rgba(36,52,75,0.45)'; ctx.fillRect(cx - bwid / 2, by - bh / 2, bwid, bh);
  ctx.fillStyle = low ? '#ff5d5d' : '#ffd84a'; ctx.fillRect(cx - bwid / 2, by - bh / 2, bwid * Math.max(0, Math.min(1, t / A.limit)), bh);
  drawHudScore(A, cx, sy0, Math.max(22, 40 * ui), aux);
  ctx.font = `700 ${Math.max(11, 18 * ui)}px ${FONT}`; ctx.fillStyle = '#ffffff';
  hudText(aux ? `${DIFF_LABEL[A.diff]} · 최고 ${A.best.score}` : DIFF_LABEL[A.diff], cx, besty);   // small fixed mode label
  if (pauseShown()) drawPause();
  // side info, top left after PAUSE (extras: hidden on small game areas)
  const x0 = ga.x0 + 84 * ui;
  if (!aux) { drawMute(); return; }
  ctx.textAlign = 'left';
  ctx.font = `800 ${Math.max(14, 24 * ui)}px ${FONT}`;
  if (A.streak >= 2) { ctx.fillStyle = '#ffd84a'; hudText(`${A.streak}연속`, x0, ty); }
  if (A.bestFlashT > 0) {
    ctx.globalAlpha = Math.min(1, A.bestFlashT / 0.3); ctx.fillStyle = '#ffd84a';
    hudText('최고 기록!', x0, A.streak >= 2 ? ty + 30 * ui : ty); ctx.globalAlpha = 1;
  }
  drawMute();
}


// current score: big, centered, grows from its own center on a change so its place never moves
function drawHudScore(A, cx, y, size, aux, text = String(A.score)) {
  const sp = A.scorePulseT, pulseK = REDUCED_MOTION || sp === undefined || sp >= 0.18 ? 1 : sp < 0.065 ? 1 + 0.12 * sp / 0.065 : 1.12 - 0.12 * (sp - 0.065) / 0.115;
  ctx.textAlign = 'center'; ctx.font = `800 ${size * pulseK}px ${FONT}`; ctx.fillStyle = '#ffffff';
  hudText(text, cx, y);
  if (text !== String(A.score)) return;   // the warm-up shows its progress, no bonus
  if (A.bonusShowT > 0) {   // never moves the score: placed after its widest (pulsed) size
    ctx.font = `800 ${size * 1.12}px ${FONT}`;
    const sw = ctx.measureText(String(A.score)).width;
    ctx.font = `800 ${Math.max(11, 17 * ui)}px ${FONT}`; ctx.textAlign = 'left'; ctx.fillStyle = '#FFD166';
    ctx.globalAlpha = Math.min(1, A.bonusShowT / 0.25);
    hudText(aux ? `보너스 +${A.lastBonus}` : `+${A.lastBonus}`, cx + sw / 2 + 12 * ui, y + 3 * ui);
    ctx.globalAlpha = 1; ctx.textAlign = 'center';
  }
}

// 튜토리얼 HUD v005, top to bottom on the centre line: small purple TUTORIAL pill (symbol + name) -> NO TIME LIMIT ->
// big practice score -> PRACTICE SCORE caption. No clock, bar, warning, LAST SHOT, BEST or NEW BEST. Packed to end inside
// the timed HUD's band (113 * ui + margin) so the court, the hoops and the room for H7~H9 are exactly EASY's.
// CHANGE DIFFICULTY sits top left on every screen, the mute button stays top right.
function tutorialHudLayout() {
  const pillH = Math.max(22, 34 * ui), pillTop = Math.max(3, 8 * ui), nl = Math.max(9, 12 * ui);
  const score = Math.max(22, 40 * ui), cap = Math.max(8.5, 10 * ui);
  const pillY = pillTop + pillH / 2, nlY = pillTop + pillH + 3 + nl * 0.6;
  const scoreY = nlY + nl * 0.6 + 1 + score * 0.5, capY = scoreY + score * 0.42 + 2 + cap * 0.6;
  return { pillH, pillY, nl, nlY, score, scoreY, cap, capY };
}
function drawTutorialHud(A, ga, cx, aux) {
  const L = tutorialHudLayout(), U = DIFF_UI.tutorial;
  // pill: decorative mode label, not a button
  const pf = L.pillH * 0.46, ih = L.pillH * 0.7, iw = ih * 96 / 88, pad = L.pillH * 0.32, gap = L.pillH * 0.16;
  ctx.font = `900 ${pf}px ${FONT}`;
  const step = Math.min(A.goals + 1, ONBOARD_GOALS), narrowW = W <= 340;
  const pImg = A.onboard && ART[`ob_practice_${narrowW ? 'compact_' : ''}step${step}`];
  if (pImg) {   // v008: PRACTICE | n / 2 in one cream capsule (image), centred, level with SKIP and mute
    const h = (W <= 620 || H <= 500 ? 44 : 48 * Math.max(1, ui)), w = h * pImg.width / pImg.height;
    ctx.drawImage(pImg, cx - w / 2, hudRound().y - h / 2, w, h);
    drawHudDiffButton(); drawMute(); return;
  }
  const pill = A.onboard ? '연습' : '연습 모드';
  const pw = pad * 2 + (ART.tutIcon ? iw + gap : 0) + ctx.measureText(pill).width, px0 = cx - pw / 2;
  ctx.fillStyle = U.tint; roundRect(px0, L.pillY - L.pillH / 2, pw, L.pillH, L.pillH / 2); ctx.fill();
  ctx.strokeStyle = U.border; ctx.lineWidth = 1.5; ctx.stroke();
  if (ART.tutIcon) ctx.drawImage(ART.tutIcon, px0 + pad, L.pillY - ih / 2, iw, ih);
  uiText(pill, px0 + pad + (ART.tutIcon ? iw + gap : 0), L.pillY + 1, pf, U.dark, 900, 'left');
  if (A.onboard) {   // the first-time warm-up (v007): which of the 2 shots this is, under the pill
    uiText(`${Math.min(A.goals + 1, ONBOARD_GOALS)} / ${ONBOARD_GOALS}번째 슛`, cx, L.nlY, Math.max(10, 11 * ui), NAVY, 900, 'center', Math.max(0.7, 1 * ui));
  } else {
    uiText('시간 제한 없음', cx, L.nlY, L.nl, '#44576A', 800);
    drawHudScore(A, cx, L.scoreY, L.score, aux);
    uiText('연습 점수', cx, L.capY, L.cap, NAVY, 800, 'center', Math.max(0.5, 1.2 * ui));
  }
  const btn = drawHudDiffButton();
  if (aux && A.streak >= 2 && !A.onboard) {   // the extra stays, under the button (not in the 2-shot warm-up)
    ctx.textAlign = 'left'; ctx.font = `800 ${Math.max(14, 24 * ui)}px ${FONT}`; ctx.fillStyle = '#ffd84a';
    hudText(`${A.streak}연속`, btn.x - btn.w / 2 + 6 * ui, btn.y + btn.h / 2 + 22 * ui);
  }
  drawMute();
}

// TUTORIAL's always-there CHANGE DIFFICULTY (튜토리얼 HUD v005): game area top left, the secondary button art (weaker
// than PLAY, clearer than the sky), at least 44 px tall. Wide: icon + one line; narrow (<= 620): 100 px, CHANGE /
// DIFFICULTY on two lines, no icon; short landscape: smaller one line.
function hudDiffLayout() {
  const ga = gameArea(), narrow = W <= 620, short = !narrow && H <= 500, kk = narrow || short ? 1 : Math.max(1, ui);
  const tw = (t, px) => { ctx.font = `800 ${px}px ${FONT}`; return ctx.measureText(t).width; };
  const skip = !!(G.A && G.A.onboard);   // the warm-up has SKIP here
  if (skip) {   // v008: one image (navy capsule, lettering inside), centred on the mute button's height; 80x48 / phone 73x44
    const h = (narrow || short ? 44 : 48) * kk, w = h * 160 / 96, x0 = ga.x0 + (narrow || short ? 12 : 20) * kk, cy = hudRound().y;
    return { x: x0 + w / 2, y: cy, w, h, fs: 15, lines: ['건너뛰기'], icon: false, img: 'skip' };
  }
  if (narrow) {
    const w = skip ? 80 : 100, h = 48, x0 = ga.x0 + 10, y0 = 10;   // SKIP: 80 wide (v007)
    return { x: x0 + w / 2, y: y0 + h / 2, w, h, fs: skip ? 15 : 11, lines: skip ? ['건너뛰기'] : ['난이도', '바꾸기'], icon: false };
  }
  if (skip) {
    const fs = (short ? 12 : 15) * kk, h = Math.max(44, (short ? 44 : 48) * kk), w = Math.max(96 * kk, tw('건너뛰기', fs) + 48 * kk);
    const x0 = ga.x0 + (short ? 12 : 16) * kk, y0 = (short ? 8 : 12) * kk;
    return { x: x0 + w / 2, y: y0 + h / 2, w, h, fs, lines: ['건너뛰기'], icon: false };
  }
  const fs = (short ? 12 : 15) * kk, h = Math.max(44, (short ? 44 : 48) * kk), padX = (short ? 10 : 14) * kk, is = 20 * kk;
  const w = padX * 2 + is + 9 * kk + tw('난이도 바꾸기', fs), x0 = ga.x0 + (short ? 12 : 16) * kk, y0 = (short ? 8 : 12) * kk;
  return { x: x0 + w / 2, y: y0 + h / 2, w, h, fs, lines: ['난이도 바꾸기'], icon: true, is, gap: 9 * kk };
}
function drawSecFrame(d, down, k) {   // the secondary button art (384x80, 24 px end caps kept, middle stretched)
  const img = down ? ART.btnSecPressed : ART.btnSec;
  if (img) {
    const e = 24 * d.h / 80;
    ctx.drawImage(img, 0, 0, 24, 80, d.x - d.w / 2, d.y - d.h / 2, e, d.h);
    ctx.drawImage(img, 24, 0, 336, 80, d.x - d.w / 2 + e, d.y - d.h / 2, d.w - 2 * e, d.h);
    ctx.drawImage(img, 360, 0, 24, 80, d.x + d.w / 2 - e, d.y - d.h / 2, e, d.h);
  } else { ctx.fillStyle = '#EEF3E8'; roundRect(d.x - d.w / 2, d.y - d.h / 2, d.w, d.h, 12 * k); ctx.fill(); ctx.strokeStyle = '#6B7C8E'; ctx.lineWidth = 2 * k; ctx.stroke(); }
}
function drawHudDiffButton() {
  const d = hudDiffLayout(), down = !!G.btnDown && G.btnDown.box === 'hudDiff' && G.btnDown.inside, dy = down ? 3 : 0;
  G.hudDiffBtn = d;
  const art = d.img && ART['ob_skip_' + (down ? 'pressed' : 'default')];
  if (art) { ctx.drawImage(art, d.x - d.w / 2, d.y - d.h / 2, d.w, d.h); return d; }   // pressed = darker backing only
  drawSecFrame(d, down, Math.max(0.7, ui));
  ctx.font = `800 ${d.fs}px ${FONT}`;
  const tw = Math.max(...d.lines.map(t => ctx.measureText(t).width)), is = d.icon ? d.is : 0, gap = d.icon ? d.gap : 0;
  const tx0 = d.x - (is + gap + tw) / 2, lh = d.fs * 1.1;
  if (d.icon && ART.changeDiff) ctx.drawImage(ART.changeDiff, tx0, d.y - is / 2 + dy, is, is);
  d.lines.forEach((t, i) => uiText(t, d.icon ? tx0 + is + gap : d.x, d.y + dy + 1 + (i - (d.lines.length - 1) / 2) * lh, d.fs, NAVY, 800, d.icon ? 'left' : 'center'));
  return d;
}

// U01: 320x96 primary button, ends (40 px) kept, middle stretched; pressed art + content move down 6 px
function drawAgainButton(mid, label = '다시 하기', withIcon = true) {
  const b = againBtn(), down = !!G.btnDown && G.btnDown.inside;
  const img = down ? ART.btnPressed : ART.btn;
  let dy = 0;
  if (img) {
    const k = b.h / 96 * 1.2, ew = 40 * k, x0 = b.x - b.w / 2 - 10 * k, w = b.w + 20 * k, y0 = b.y - 48 * k;
    ctx.drawImage(img, 0, 0, 40, 96, x0, y0, ew, 96 * k);
    ctx.drawImage(img, 40, 0, 240, 96, x0 + ew, y0, w - 2 * ew, 96 * k);
    ctx.drawImage(img, 280, 0, 40, 96, x0 + w - ew, y0, ew, 96 * k);
    dy = down ? 6 * k : 0;
  } else {
    ctx.fillStyle = '#ff7a2f';
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 20 * ui) : ctx.rect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h); ctx.fill();
  }
  ctx.fillStyle = NAVY; ctx.font = `800 ${mid}px ${FONT}`;   // 결과창 v003: navy label on the teal button
  const icon = withIcon ? ART.retry : null, isz = b.h * 0.56;
  if (icon) {
    const tw = ctx.measureText(label).width, gap = 10 * ui, x0 = b.x - (isz + gap + tw) / 2;
    ctx.fillStyle = '#FFF4E0'; ctx.beginPath(); ctx.arc(x0 + isz / 2, b.y + dy, isz * 0.5, 0, Math.PI * 2); ctx.fill();   // keeps the teal arrow visible on the teal button
    ctx.drawImage(icon, x0, b.y - isz / 2 + dy, isz, isz);
    ctx.fillStyle = NAVY; ctx.textAlign = 'left'; ctx.fillText(label, x0 + isz + gap, b.y + 2 + dy); ctx.textAlign = 'center';
  } else ctx.fillText(label, b.x, b.y + 2 + dy);
}

// U02: 640x480 result panel, 9-slice with 56 px edges kept
function drawResultPanel(px, py, pw, ph) {   // no arguments: the Tour result box (unchanged)
  const img = ART.panel;
  if (!img) return false;
  const w = pw !== undefined ? pw : Math.min(W - 24, 680 * ui), h = ph !== undefined ? ph : Math.min(H - 24, 460 * ui);
  const x = px !== undefined ? px : W / 2 - w / 2, y = py !== undefined ? py : H / 2 - 265 * ui;
  const e = 56, k = Math.min(1, ui * 1.1), ek = e * k;
  const sxs = [0, e, 640 - e, 640], sys = [0, e, 480 - e, 480];
  const R = Math.round, dxs = [R(x), R(x + ek), R(x + w - ek), R(x + w)], dys = [R(y), R(y + ek), R(y + h - ek), R(y + h)];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)   // whole pixels + 1 px overlap so no hairline seams between slices
    ctx.drawImage(img, sxs[i], sys[j], sxs[i + 1] - sxs[i], sys[j + 1] - sys[j], dxs[i], dys[j], dxs[i + 1] - dxs[i] + (i < 2 ? 1 : 0), dys[j + 1] - dys[j] + (j < 2 ? 1 : 0));
  return true;
}
function resultTitle(text, big) {
  ctx.font = `800 ${big}px ${FONT}`; ctx.lineJoin = 'round';
  ctx.strokeStyle = NAVY; ctx.lineWidth = Math.max(4, 7 * ui); ctx.strokeText(text, W / 2, H / 2 - 110 * ui);
  ctx.fillStyle = ORANGE; ctx.fillText(text, W / 2, H / 2 - 110 * ui);
}

function drawStar(y) {
  const img = ART.star;
  if (!img) return;
  const h = Math.max(48, 96 * ui), w = h * img.width / img.height;
  ctx.drawImage(img, W / 2 - w / 2, y - h / 2, w, h);
}

function drawTourDone() {
  ctx.fillStyle = 'rgba(12,10,36,0.78)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const big = Math.max(30, 64 * ui), mid = Math.max(18, 34 * ui);
  const panel = drawResultPanel();
  drawStar(H / 2 - 200 * ui);
  if (panel) resultTitle('투어 완료!', big); else { ctx.fillStyle = '#ffd84a'; ctx.font = `800 ${big}px ${FONT}`; ctx.fillText('투어 완료!', W / 2, H / 2 - 110 * ui); }
  ctx.fillStyle = panel ? NAVY : '#ffffff'; ctx.font = `700 ${mid}px ${FONT}`;
  ctx.fillText(`슛 ${G.shots}번 중 ${G.makes}골`, W / 2, H / 2 - 30 * ui);
  ctx.fillText(`점수 ${G.score}   최고 연속 ${G.bestStreak}`, W / 2, H / 2 + 22 * ui);
  drawAgainButton(mid);
}

// ---------------------------------------------------------------- 난이도 선택 v003 / 결과창 v003 (GPT UI, 2026-10-31)
// Layout classes shared by both screens, with the design's CSS-px sizes; a layout that does not fit is scaled down
// as a whole (never cropped). Text is drawn at run time (English only); the art is blank frames + icons.
const DIFF_UI = {
  // TUTORIAL (튜토리얼 UI v005): its own purple practice row (frame art tutStrip_*, symbol tutIcon), not a card
  tutorial: { tint: '#F0EAFB', accent: '#B9A0E7', dark: '#65508C', border: '#C6B6DF', level: 0, feel: '연습', guide: '궤적 전부 보기 · 연습', brief: '시간 제한 없음' },
  easy:   { tint: '#E6F4EB', accent: '#46B38D', dark: '#236D50', border: '#A0CDB5', level: 1, feel: '감 잡기', guide: '매번 궤적 전부 보기', brief: '궤적 전부 보기' },
  normal: { tint: '#E9F1FF', accent: '#5D98DE', dark: '#235E9B', border: '#AAC5E9', level: 2, feel: '기본 속도', guide: '조준할 때 궤적 조금', brief: '궤적 조금 보기' },
  hard:   { tint: '#FFF0E5', accent: '#E68D58', dark: '#99451F', border: '#E6BB9D', level: 3, feel: '감으로 던지기', guide: '첫 슛만 궤적 보기', brief: '첫 슛만 궤적' },
};
const UI_MUTED = '#52606D';
// screen classes of shared_modal_frame_v004.css: landscape = short landscape phone (H <= 500), portrait / smallPortrait
// = narrow (W <= 620; small when H <= 740), wide = everything else (PC)
function uiClass() {
  if (H <= 500 && W > H) return 'landscape';
  if (W <= 620) return H <= 740 ? 'smallPortrait' : 'portrait';
  return 'wide';
}
function roundRect(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
function slice9(img, x, y, w, h, e, de) {   // 9-slice: source edge e px, drawn edge de px
  const sw = img.width, sh = img.height, xs = [0, e, sw - e, sw], ys = [0, e, sh - e, sh];
  const dx = [x, x + de, x + w - de, x + w], dy = [y, y + de, y + h - de, y + h];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
    ctx.drawImage(img, xs[i], ys[j], xs[i + 1] - xs[i], ys[j + 1] - ys[j], dx[i], dy[j], dx[i + 1] - dx[i] + (i < 2 ? 0.5 : 0), dy[j + 1] - dy[j] + (j < 2 ? 0.5 : 0));
}
function uiPanel(x, y, w, h, r) {   // cream panel, navy outline, offset navy shadow (no baked art)
  ctx.fillStyle = NAVY; roundRect(x, y + 8 * r / 28, w, h, r); ctx.fill();
  ctx.fillStyle = '#FFF4E0'; roundRect(x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = NAVY; ctx.lineWidth = Math.max(2, 3 * r / 28); ctx.stroke();
}
function uiText(text, x, y, px, color, weight = 800, align = 'center', spacing = 0) {
  if (/[가-힣]/.test(text)) spacing = 0;   // 왓바랩: 영어 대문자용 글자 간격은 한글에선 띄엄띄엄해 보여서 뺀다
  ctx.font = `${weight} ${px}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  if (spacing && ctx.letterSpacing !== undefined) ctx.letterSpacing = spacing + 'px';
  ctx.fillText(text, x, y);
  if (spacing && ctx.letterSpacing !== undefined) ctx.letterSpacing = '0px';
}
// Trebuchet MS bold draws "&" as a small curled glyph that reads as broken (user 2026-11-02): text with "&" draws that one
// character in Arial, the rest in the game font, centred as one line
const AMP_FONT = 'Arial, "Segoe UI", sans-serif';
function ampParts(text) { return text.split(/(&)/).filter(Boolean); }
function ampTextWidth(text, px, weight) {
  return ampParts(text).reduce((w, t) => { ctx.font = `${weight} ${px}px ${t === '&' ? AMP_FONT : FONT}`; return w + ctx.measureText(t).width; }, 0);
}
function uiAmpText(text, cx, y, px, color, weight = 800) {
  let x = cx - ampTextWidth(text, px, weight) / 2;
  ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  for (const t of ampParts(text)) { ctx.font = `${weight} ${px}px ${t === '&' ? AMP_FONT : FONT}`; ctx.fillText(t, x, y); x += ctx.measureText(t).width; }
}
function drawCheck(cx, cy, r) {
  ctx.fillStyle = NAVY; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2, r * 0.22); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(cx - r * 0.42, cy + r * 0.02); ctx.lineTo(cx - r * 0.1, cy + r * 0.34); ctx.lineTo(cx + r * 0.45, cy - r * 0.3); ctx.stroke();
}
function drawBars(x, yBottom, level, col, k) {   // 1 / 2 / 3 filled bars: the mode's strength, not a reward
  for (let i = 0; i < 3; i++) {
    const w = 7 * k, h = (7 + i * 5) * k, bx = x + i * 10 * k;
    ctx.fillStyle = i < level ? col : 'rgba(36,52,75,0.15)'; roundRect(bx, yBottom - h, w, h, 2 * k); ctx.fill();
  }
}

// --- 공통 창 v004: the choice and the result share one window per screen class (same x / y / size / corner /
// shadow) with the ball + hoop badge at its top left. Sizes in design px (shared_modal_frame_v004.css); k < 1 only
// when the screen is shorter than the window.
const MODAL = {
  wide:          { w: (W) => Math.min(W - 32, 760), h: 556, r: 25, badge: [48, 36, 36, 27] },   // badge w, h, left, top
  portrait:      { w: (W) => W - 28, h: 582, r: 22, badge: [42, 32, 18, 25] },
  smallPortrait: { w: (W) => W - 24, h: 488, r: 22, badge: [36, 28, 15, 15] },
  landscape:     { w: (W) => Math.min(W - 24, 940), h: 282, r: 22, badge: [40, 30, 20, 22] },
};
function modalFrame() {
  const cls = uiClass(), M = MODAL[cls], k = Math.max(0.05, Math.min(1, (H - 16) / M.h));   // a 0-size frame (hidden iframe) must not throw
  const w = M.w(W), h = M.h * k, x = (W - w) / 2, y = (H - h) / 2;
  return { cls, k, x, y, w, h, r: M.r * k, badge: M.badge };
}
function drawModal(F) {
  ctx.fillStyle = 'rgba(16,30,48,0.55)'; ctx.fillRect(0, 0, W, H);
  uiPanel(F.x, F.y, F.w, F.h, F.r);
  const [bw, bh, bl, bt] = F.badge;   // decorative: not a button, reward or state
  if (ART.basketBadge) ctx.drawImage(ART.basketBadge, F.x + bl * F.k, F.y + bt * F.k, bw * F.k, bh * F.k);
}

// --- difficulty choice v005 (inside the shared v004 window): a purple TUTORIAL practice row on top, then the three timed
// modes (columns on PC / short landscape, rows on portrait) with big names, real times, guide line, check; big PLAY in
// the chosen mode's colour. Sizes in design px from tutorial_select_v005.css; short landscape drops the pictures and bars.
const SEL = {   // pad x / y, heading + gap, gap, footer gap, play h / w (0 = full) / px, title / name px, practice row h, times px (base / unit / obstacle), guide px
  wide:          { px: 28, py: 24, head: 54, gap: 12, foot: 18, playH: 80, playW: 430, play: 36, title: 28, name: 44, strip: 64, base: 34, unit: 17, obs: 12, guide: 12 },
  // 모바일 v006: heading 42 + 16 (34 + 12), rows 12 (10) apart, a fixed TIME PER BASKET panel (46 / 40, 12 / 10 above it)
  portrait:      { px: 18, py: 20, head: 58, gap: 12, foot: 14, playH: 74, playW: 0,   play: 32, title: 21, name: 36, strip: 64, headH: 42, detail: 46, detailGap: 12 },
  smallPortrait: { px: 15, py: 15, head: 46, gap: 10, foot: 10, playH: 66, playW: 0,   play: 28, title: 18, name: 32, strip: 56, headH: 34, detail: 40, detailGap: 10 },
  landscape:     { px: 18, py: 14, head: 36, gap: 8,  foot: 10, playH: 64, playW: 360, play: 28, title: 22, name: 32, strip: 44, base: 24, unit: 12, obs: 11, guide: 10.5 },
};
// 첫 진입 안내 v007: after the warm-up the heading is taller (title + helper row); short landscape cards get smaller
// type so it fits in the same window
const ONBOARD_SEL = {   // heading + gap, heading height, title centre, helper row centre (from the heading top), helper px
  wide:          { head: 72, headH: 58, title: 18, help: 48, hp: 12 },
  portrait:      { head: 56, headH: 44, title: 13, help: 36, hp: 11, titleText: '난이도를 골라요', titlePx: 20 },
  smallPortrait: { head: 52, headH: 42, title: 12, help: 34, hp: 10, titleText: '난이도를 골라요', titlePx: 18 },
  landscape:     { head: 47, headH: 39, title: 11, help: 32, hp: 10, titlePx: 18, name: 26, base: 19, unit: 10, obs: 10, guide: 10 },
};
function selectLayout() {
  const F = modalFrame(), O = G.select && G.select.from === 'onboard' ? ONBOARD_SEL[F.cls] : null;
  // short landscape (not the warm-up): PLAY 64 -> 54 px and footer 10 -> 8 so the cards get the 5th row (MY BEST + next tier, 2026-11-04)
  const S = O ? Object.assign({}, SEL[F.cls], { head: O.head }, O.name ? { name: O.name, base: O.base, unit: O.unit, obs: O.obs, guide: O.guide } : {})
    : F.cls === 'landscape' ? Object.assign({}, SEL.landscape, { playH: 54, foot: 8 }) : SEL[F.cls];
  const k = F.k, rows = F.cls === 'portrait' || F.cls === 'smallPortrait';
  const ix = F.x + S.px * k, iw = F.w - 2 * S.px * k, top = F.y + (S.py + S.head) * k;
  const playTop = F.y + F.h - (S.py + S.playH) * k;
  // portrait (v006): the selected mode's time sits in one fixed panel between the rows and PLAY
  const detail = rows ? { x: ix, y: playTop - (S.foot + S.detail) * k, w: iw, h: S.detail * k } : null;
  const areaH = (detail ? detail.y - S.detailGap * k : playTop - S.foot * k) - top;
  const sh = Math.max(44, S.strip * k), y0 = top + sh + S.gap * k, ah = areaH - sh - S.gap * k;
  const cards = [{ d: 'tutorial', strip: true, x: ix, y: top, w: iw, h: sh }].concat(DIFFS.map((d, i) => rows
    ? { d, x: ix, y: y0 + i * (ah + S.gap * k) / 3, w: iw, h: (ah - 2 * S.gap * k) / 3 }
    : { d, x: ix + i * (iw + S.gap * k) / 3, y: y0, w: (iw - 2 * S.gap * k) / 3, h: ah }));
  const play = { x: F.x + F.w / 2, y: playTop + S.playH * k / 2, w: S.playW ? Math.min(S.playW * k, iw) : iw, h: S.playH * k };
  const ty = F.y + (O ? S.py + O.title : rows ? S.py + S.headH / 2 : S.py + S.head / 2 - 6) * k;   // title line
  const back = selectHasBack() ? { x: F.x + F.w - 112 * k, y: ty - 22, w: 100 * k, h: 44 } : null;   // 44 px tall, on the title line
  return { F, S, k, cls: F.cls, rows, cards, play, back, detail, ty, O };
}
function fitPx(text, px, weight, maxW) { ctx.font = `${weight} ${px}px ${FONT}`; const w = ctx.measureText(text).width; return w > maxW ? px * maxW / w : px; }
function drawContain(img, x, y, w, h) {   // the whole picture inside the box, centred, never stretched
  if (!img) return;
  const q = Math.min(w / img.width, h / img.height), dw = img.width * q, dh = img.height * q;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}
// the practice row on PC / short landscape: symbol, TUTORIAL, what it is (two lines on PC, one line on short landscape),
// check on the right
const STRIP = {   // symbol box w / h / left, name px, gap, copy px (strong / rest), check r / right (portrait: drawMobileRow)
  wide:          { iw: 48, ih: 44, il: 14, name: 29, gap: 14, strong: 16, rest: 13, cr: 11, cright: 13 },
  landscape:     { iw: 34, ih: 30, il: 10, name: 24, gap: 10, strong: 13, rest: 11, cr: 8,  cright: 14 },
};
function drawTutorialRow(c, cls, k, on, pressed) {
  const U = DIFF_UI.tutorial, T = STRIP[cls], img = ART['tutStrip_' + (pressed ? 'pressed' : on ? 'selected' : 'default')];
  if (img) slice9(img, c.x, c.y, c.w, c.h, 24, Math.min(24 * k, c.h / 2));
  else { ctx.fillStyle = U.tint; roundRect(c.x, c.y, c.w, c.h, 16 * k); ctx.fill(); ctx.strokeStyle = on ? NAVY : U.border; ctx.lineWidth = (on ? 4 : 2) * k; ctx.stroke(); }
  const my = c.y + c.h * 0.47, ix = c.x + T.il * k, right = c.x + c.w - (2 * T.cr + T.cright + 8) * k;   // frame face sits a little above its shadow
  drawContain(ART.tutIcon, ix, my - T.ih * k / 2, T.iw * k, T.ih * k);
  const nx = ix + (T.iw + T.gap) * k;
  {
    const np = fitPx('연습 모드', T.name * k, 900, (right - nx) * 0.45);
    uiText('연습 모드', nx, my, np, U.dark, 900, 'left');
    ctx.font = `900 ${np}px ${FONT}`;
    const cx0 = nx + ctx.measureText('연습 모드').width + T.gap * k, room = right - cx0;
    if (cls === 'wide') {
      uiText('시간 제한 없음', cx0, my - 9 * k, fitPx('시간 제한 없음', T.strong * k, 800, room), U.dark, 800, 'left');
      uiText(U.guide, cx0, my + 10 * k, fitPx(U.guide, T.rest * k, 700, room), UI_MUTED, 700, 'left');
    } else {   // short landscape: one line
      const sp = fitPx('시간 제한 없음', T.strong * k, 800, room * 0.5);
      uiText('시간 제한 없음', cx0, my + 1, sp, U.dark, 800, 'left');
      ctx.font = `800 ${sp}px ${FONT}`;
      const gx = cx0 + ctx.measureText('시간 제한 없음').width + 8 * k;
      uiText(U.guide, gx, my + 1, fitPx(U.guide, T.rest * k, 700, right - gx), UI_MUTED, 700, 'left');
    }
  }
  if (on) drawCheck(c.x + c.w - (T.cright + T.cr) * k, my, T.cr * k);
}
// 모바일 v006 portrait row (every mode, TUTORIAL too): drawn in code without the cards' top stripe — tint, mode-colour
// border (navy + a 3 px drop when chosen), picture on the left, big name over one short line, check right-centred
function drawMobileRow(c, cls, k, on, pressed) {
  const small = cls === 'smallPortrait', U = DIFF_UI[c.d], tut = c.d === 'tutorial', r = 16 * k, dy = pressed ? 2 * k : 0;
  if (on) { ctx.fillStyle = NAVY; roundRect(c.x, c.y + 3 * k, c.w, c.h, r); ctx.fill(); }
  ctx.fillStyle = U.tint; roundRect(c.x, c.y + dy, c.w, c.h, r); ctx.fill();
  ctx.strokeStyle = on ? NAVY : U.border; ctx.lineWidth = (on ? 3 : 2) * k; ctx.stroke();
  const my = c.y + c.h / 2 + dy;
  if (tut) drawContain(ART.tutIcon, c.x + (small ? 12 : 17) * k, my - (small ? 18 : 21) * k, (small ? 36 : 44) * k, (small ? 36 : 42) * k);
  else drawContain(ART['diffGuide_' + c.d], c.x + (small ? 9 : 12) * k, my - (small ? 17.5 : 21) * k, (small ? 44 : 54) * k, (small ? 35 : 42) * k);
  const tx = c.x + (small ? 64 : 80) * k, name = DIFF_LABEL[c.d];
  let room = c.x + c.w - (small ? 28 : 32) * k - tx;
  let np = (tut ? (small ? 24 : 26) : (small ? 32 : 36)) * k;
  const nlh = np * (small && !tut ? 1.12 : 1.18);
  const bp = (small ? 12 : 13) * k, gap = (small ? 2 : tut ? 4 : 3) * k, top = my - (nlh + gap + bp * 1.3) / 2;
  const ny = top + nlh / 2, by = top + nlh + gap + bp * 0.65;
  if (!tut) {   // MY BEST block, right-aligned before the check; the mode name and the block share the room
    const t = selBest(c.d), right = c.x + c.w - (small ? 28 : 34) * k;
    let tp = (small ? 12 : 13) * k, mr = (small ? 8 : 9) * k, sp = (small ? 12 : 13) * k;
    ctx.font = `900 ${tp}px ${FONT}`; const tw = mr * 2 + 4 * k + ctx.measureText(t.b > 0 ? t.name : '등급 없음').width;
    ctx.font = `900 ${sp}px ${FONT}`; const bw = ctx.measureText(t.b > 0 ? `최고 ${t.b}` : '기록 없음').width;
    ctx.font = `900 ${np}px ${FONT}`; const nw = ctx.measureText(name).width;
    let blockW = Math.max(tw, bw); const avail = right - tx - 10 * k;
    if (nw + blockW > avail) { const q = Math.max(0.75, avail / (nw + blockW)); tp *= q; mr *= q; sp *= q; blockW *= q; }
    room = right - blockW - 10 * k - tx;
    const tierCol = t.idx < 0 ? UI_MUTED : TIERS[t.idx].color;
    ctx.font = `900 ${tp}px ${FONT}`; const tw2 = mr * 2 + 4 * k + ctx.measureText(t.b > 0 ? t.name : '등급 없음').width;
    drawTierMedal(right - tw2 + mr, ny + dy * 0, mr, t.idx);
    uiText(t.b > 0 ? t.name : '등급 없음', right, ny + 0.5, tp, tierCol, 900, 'right');
    uiText(t.b > 0 ? `최고 ${t.b}` : '기록 없음', right, by, sp, t.b > 0 ? NAVY : UI_MUTED, 900, 'right');
  }
  uiText(name, tx, ny, fitPx(name, np, 900, room), U.dark, 900, 'left');
  uiText(U.brief, tx, by, fitPx(U.brief, bp, 700, room), UI_MUTED, 700, 'left');
  if (on) drawCheck(c.x + c.w - (small ? 16 : 19) * k, my, (small ? 8 : 9) * k);
}
// RECOMMENDED tag (v007): light green chip, thumb symbol + runtime text; a recommendation, never the selection check
function recTagWidth(tp, ip) { ctx.font = `900 ${tp}px ${FONT}`; return (ART.recIcon ? ip + 4 * tp / 10 : 0) + ctx.measureText('추천').width + tp * 1.2; }
function drawRecTag(x, cy, tp, ip) {
  const w = recTagWidth(tp, ip), h = Math.max(ip, tp * 1.1) + tp * 0.4;
  ctx.fillStyle = '#E1F1E5'; roundRect(x, cy - h / 2, w, h, Math.min(7, h / 2)); ctx.fill();
  ctx.strokeStyle = '#A0CDB5'; ctx.lineWidth = 1; ctx.stroke();
  let tx = x + tp * 0.6;
  if (ART.recIcon) { ctx.drawImage(ART.recIcon, tx - tp * 0.15, cy - ip / 2, ip, ip); tx += ip + 4 * tp / 10 - tp * 0.15; }
  uiText('추천', tx, cy + 0.5, tp, '#236D50', 900, 'left', 0.2 * tp / 10);
}
function drawMiniPause(cx, cy, d) {   // the PAUSE symbol on its navy circle, as a pointer to the real button
  ctx.fillStyle = NAVY; ctx.beginPath(); ctx.arc(cx, cy, d / 2, 0, Math.PI * 2); ctx.fill();
  if (ART.pauseIcon) ctx.drawImage(ART.pauseIcon, cx - d / 2, cy - d / 2, d, d);
}
// the chosen mode's time per basket (real settings), or the practice note; same height for every mode
function drawSelectedDetail(L, sel) {
  const D = L.detail, k = L.k, small = L.cls === 'smallPortrait', x = D.x + (small ? 2 : 4) * k, tut = sel === 'tutorial';
  const t = tut ? null : BTS.ARCADE.difficulty[sel].time;
  const lab = tut ? '연습 모드' : '한 골마다 주는 시간', main = tut ? '시간 제한 없음' : `${t.normal}초`, sub = tut ? '궤적 전부 보기' : `장애물 있으면 ${t.gimmick}초`;
  const lp = (small ? 9 : 10) * k, mp = (tut ? (small ? 16 : 18) : (small ? 21 : 23)) * k, sp = (small ? 12 : 13) * k, g = (small ? 2 : 3) * k;
  const top = D.y + (D.h - (lp * 1.3 + g + mp * 1.2)) / 2, my = top + lp * 1.3 + g + mp * 0.6;
  uiText(lab, x, top + lp * 0.65, lp, UI_MUTED, 800, 'left', (small ? 0.9 : 1.1) * k);
  if (L.O && sel === 'easy') { const tp = 10 * k, ip = 13 * k; drawRecTag(D.x + D.w - k - recTagWidth(tp, ip), top + lp * 0.65, tp, ip); }
  uiText(main, x, my, mp, tut ? DIFF_UI.tutorial.dark : NAVY, 900, 'left');
  ctx.font = `900 ${mp}px ${FONT}`;
  const subX = x + ctx.measureText(main).width + (small ? 10 : 12) * k;
  uiText(sub, subX, my + (mp - sp) * 0.28, sp, UI_MUTED, 600, 'left');   // on the main line's baseline
  if (!tut && !L.O) {   // NEXT TIER for the chosen mode, right-aligned (the warm-up choice has RECOMMENDED there and no best)
    ctx.font = `600 ${sp}px ${FONT}`;
    const right = D.x + D.w - (small ? 2 : 4) * k, room = right - (subX + ctx.measureText(sub).width) - 12 * k;
    uiText('다음 등급', right, top + lp * 0.65, lp, UI_MUTED, 800, 'right', (small ? 0.9 : 1.1) * k);
    drawNextGoalLine(sel, right, my, (small ? 13 : 14) * k, room, 'right');
  }
}
function drawDifficultySelect() {
  const L = selectLayout(), { F, S, k, cls, ty } = L, sel = G.select.choice, cx = F.x + F.w / 2;
  drawModal(F);
  const title = L.rows ? '난이도' : '난이도 고르기', bp = (L.rows ? 12 : 15) * k;   // v006: the short title on phones
  if (L.back) {   // from the result / practice: ‹ BACK on the right; the title sits between the badge and it (smaller if needed)
    ctx.font = `800 ${bp}px ${FONT}`;
    const bx = L.back.x + L.back.w - 8 * k, bl = bx - ctx.measureText('‹ 돌아가기').width - 12 * k, al = F.x + (F.badge[2] + F.badge[0] + 10) * k;
    ctx.font = `800 ${S.title * k}px ${FONT}`;
    const tw0 = ctx.measureText(title).width, q = Math.min(1, (bl - al) / tw0), half = tw0 * q / 2;
    uiText(title, Math.max(al + half, Math.min(bl - half, cx)), ty, S.title * k * q, NAVY);   // centred if it fits
    uiText('‹ 돌아가기', bx, L.back.y + L.back.h / 2, bp, NAVY, 800, 'right');
  } else if (L.O) {   // after the warm-up (v007): title, then RECOMMENDED (PC / landscape, while EASY is picked) + mini PAUSE
    const O = L.O, t = O.titleText || title, hy = F.y + (S.py + O.help) * k, hp = O.hp * k;
    uiText(t, cx, ty, fitPx(t, (O.titlePx || S.title) * k, 800, F.w - 2 * (F.badge[2] + F.badge[0] + 10) * k), NAVY);
    const tag = !L.rows && sel === 'easy', gapX = (cls === 'landscape' ? 12 : 18) * k;
    const tagW = tag ? recTagWidth(cls === 'landscape' ? 8 * k : 10 * k, 13 * k) : 0;
    ctx.font = `600 ${hp}px ${FONT}`;
    const help = '난이도는 일시정지에서 바꿀 수 있어요', ms = (L.rows ? 15 : cls === 'landscape' ? 13 : 18) * k, helpW = ms + 5 * k + ctx.measureText(help).width;
    let x = cx - (tagW + (tag ? gapX : 0) + helpW) / 2;
    if (tag) { drawRecTag(x, hy, cls === 'landscape' ? 8 * k : 10 * k, 13 * k); x += tagW + gapX; }
    drawMiniPause(x + ms / 2, hy, ms);
    uiText(help, x + ms + 5 * k, hy, hp, UI_MUTED, 600, 'left');
  } else uiText(title, cx, ty, S.title * k, NAVY);
  if (L.rows) drawSelectedDetail(L, sel);
  for (const c of L.cards) {
    const U = DIFF_UI[c.d], on = c.d === sel, pressed = G.select.pressed === c.d;
    if (L.rows) { drawMobileRow(c, cls, k, on, pressed); continue; }
    if (c.strip) { drawTutorialRow(c, cls, k, on, pressed); continue; }
    const img = ART['diffCard_' + c.d + '_' + (pressed ? 'pressed' : on ? 'selected' : 'default')];
    if (img) slice9(img, c.x, c.y, c.w, c.h, 28, Math.min((cls === 'landscape' ? 14 : 20) * k, c.h / 2.2));   // short cards: thinner edge, stripe nearer the top
    else { ctx.fillStyle = U.tint; roundRect(c.x, c.y, c.w, c.h, 16 * k); ctx.fill(); ctx.strokeStyle = on ? NAVY : U.border; ctx.lineWidth = (on ? 4 : 2) * k; ctx.stroke(); }
    const icon = ART['diffGuide_' + c.d], mx = c.x + c.w / 2, inner = c.w - 16 * k, name = DIFF_LABEL[c.d];
    if (cls === 'wide') {   // name, picture (126x82 box), times, guide; bars bottom left, check bottom right
      uiText(name, mx, c.y + 40 * k, fitPx(name, S.name * k, 900, inner), U.dark, 900);
      const bh = Math.max(30 * k, Math.min(82 * k, c.h - 216 * k));   // MY BEST takes a row of its own under the guide
      drawContain(icon, mx - 63 * k, c.y + 79 * k, 126 * k, bh);
      const tyy = c.y + 79 * k + bh + 30 * k;
      drawTimes(c.d, mx, tyy, k, S, 'center', inner);
      uiText(U.guide, mx, tyy + 30 * k, fitPx(U.guide, S.guide * k, 800, inner), NAVY, 800);
      drawBars(c.x + 14 * k, c.y + c.h - 14 * k, U.level, U.dark, k);
      drawTierChip(c.d, mx, tyy + 54 * k, 16 * k, 13 * k, inner - 8 * k);
      drawNextGoalLine(c.d, mx, Math.max(tyy + 80 * k, c.y + c.h - 24 * k), 13 * k, c.w - 2 * 44 * k);
      if (on) drawCheck(c.x + c.w - 22 * k, c.y + c.h - 22 * k, 11 * k);
    } else if (cls === 'landscape') {   // name, times, guide (no picture / bars); check top right
      // rows (the card art's top stripe sits ~6 px in): name / times / guide / MY BEST / points to the next tier
      // at 21 / 42 / 58 / 73 / 88 %; the warm-up choice (no best yet) keeps 24 / 50 / 68 / 86 % without the last row
      const R = L.O ? [0.24, 0.50, 0.68, 0.86] : [0.21, 0.42, 0.575, 0.725, 0.865];
      uiText(name, mx, c.y + c.h * R[0], fitPx(name, S.name * (L.O ? 0.86 : 0.74) * k, 900, inner - (on ? 30 * k : 0)), U.dark, 900);
      drawTimes(c.d, mx, c.y + c.h * R[1], k * (L.O ? 0.9 : 0.8), S, 'center', inner);
      uiText(U.guide, mx, c.y + c.h * R[2], fitPx(U.guide, S.guide * k, 800, inner), NAVY, 800);
      drawTierChip(c.d, mx, c.y + c.h * R[3], 10.5 * k, 7 * k, inner);
      if (!L.O) drawNextGoalLine(c.d, mx, c.y + c.h * R[4], 10 * k, inner);
      if (on) drawCheck(c.x + c.w - 12.5 * k, c.y + 12.5 * k, 7.5 * k);
    }
  }
  // PLAY <mode>: the chosen mode's colour, navy text, one line (320 wide: PLAY TUTORIAL at 26 px)
  const b = L.play, U = DIFF_UI[sel], down = !!G.btnDown && G.btnDown.inside, dy = down ? 4 * k : 0, r = 14 * k;
  ctx.fillStyle = NAVY; roundRect(b.x - b.w / 2, b.y - b.h / 2 + 6 * k, b.w, b.h, r); ctx.fill();
  ctx.fillStyle = U.accent; roundRect(b.x - b.w / 2, b.y - b.h / 2 + dy, b.w, b.h, r); ctx.fill();
  ctx.strokeStyle = NAVY; ctx.lineWidth = 3 * k; ctx.stroke();
  const label = DIFF_LABEL[sel] + ' 시작';
  let fs = (sel === 'tutorial' && cls === 'smallPortrait' ? 26 : S.play) * k;
  fs = fitPx(label, fs, 800, b.w - fs * 1.2 - 28 * k);
  ctx.font = `800 ${fs}px ${FONT}`;
  const tw = ctx.measureText(label).width, tri = fs * 0.5, gap = fs * 0.35, x0 = b.x - (tri + gap + tw) / 2;
  ctx.fillStyle = NAVY; ctx.beginPath(); ctx.moveTo(x0, b.y + dy - tri * 0.55); ctx.lineTo(x0 + tri, b.y + dy); ctx.lineTo(x0, b.y + dy + tri * 0.55); ctx.closePath(); ctx.fill();
  uiText(label, x0 + tri + gap, b.y + dy + 1, fs, NAVY, 800, 'left');
  G.resultBtn = b;
}
// MY BEST on the difficulty choice (user 2026-11-04): each timed mode shows its own BEST and the tier it earns,
// [medal] TIER · BEST n (no best yet: dashed ring + NO BEST YET). TUTORIAL has no best.
function selBest(d) { const b = loadBest(d).score || 0; return { b, idx: tierIndex(b), name: b > 0 ? tierName(b) : '아직 기록 없음' }; }
function tierChipWidth(t, px, r) {
  ctx.font = `900 ${px}px ${FONT}`; let w = r * 2 + px * 0.4 + ctx.measureText(t.name).width;
  if (t.b > 0) { ctx.font = `800 ${px}px ${FONT}`; w += ctx.measureText(`  ·  최고 ${t.b}`).width; }
  return w;
}
function drawTierChip(d, cx, cy, px, r, maxW) {   // one centred line
  const t = selBest(d), w0 = tierChipWidth(t, px, r), q = Math.min(1, maxW / w0);
  px *= q; r *= q;
  const x0 = cx - w0 * q / 2;
  drawTierMedal(x0 + r, cy, r, t.idx);
  let x = x0 + r * 2 + px * 0.4;
  uiText(t.name, x, cy + 0.5, px, t.idx < 0 ? UI_MUTED : TIERS[t.idx].color, 900, 'left');
  if (t.b > 0) { ctx.font = `900 ${px}px ${FONT}`; x += ctx.measureText(t.name).width; uiText(`  ·  최고 ${t.b}`, x, cy + 0.5, px, NAVY, 800, 'left'); }
}
// points to the next tier from this mode's BEST (user 2026-11-04): big number in the next tier's colour + PTS TO + tier
// name; no best yet = 1 PT TO BRONZE; top tier = TOP TIER. align 'center' / 'right'; shrinks to maxW
function nextGoalParts(d, px) {
  const b = loadBest(d).score || 0, n = nextTier(b);
  if (!n) return [{ t: '최고 등급', px, w: 900, c: TIERS[tierIndex(b)].color }];
  const col = TIERS[tierIndex(n.cut)].color;
  return [{ t: `${n.need}`, px: px * 1.35, w: 900, c: col }, { t: '\u2009점 더 따면 ', px, w: 800, c: NAVY }, { t: n.name, px, w: 900, c: col }];
}
function drawNextGoalLine(d, x, cy, px, maxW, align = 'center') {
  let parts = nextGoalParts(d, px);
  const width = () => parts.reduce((w, p) => { ctx.font = `${p.w} ${p.px}px ${FONT}`; return w + ctx.measureText(p.t).width; }, 0);
  let w = width();
  if (w > maxW) { parts = nextGoalParts(d, px * maxW / w); w = width(); }
  let x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  for (const p of parts) { uiText(p.t, x0, cy + (p.px > parts[parts.length - 1].px ? -p.px * 0.04 : 0.5), p.px, p.c, p.w, 'left'); ctx.font = `${p.w} ${p.px}px ${FONT}`; x0 += ctx.measureText(p.t).width; }
  return w;
}
function drawTimes(d, x, y, k, S, align = 'center', maxW = Infinity) {   // "9s  Obstacle 11s" from the real mode times
  const t = BTS.ARCADE.difficulty[d].time, a = `${t.normal}`, s = '초', o = `장애물 ${t.gimmick}초`;
  const measure = () => {
    ctx.font = `900 ${S.base * k}px ${FONT}`; const wa = ctx.measureText(a).width;
    ctx.font = `800 ${S.unit * k}px ${FONT}`; const ws = ctx.measureText(s).width;
    ctx.font = `700 ${S.obs * k}px ${FONT}`; const wo = ctx.measureText(o).width;
    return [wa, ws, wo, wa + ws + S.base * 0.27 * k + wo];
  };
  let [wa, ws, wo, total] = measure();
  if (total > maxW) { k *= maxW / total; [wa, ws, wo, total] = measure(); }   // a narrow card: the whole line gets smaller
  const x0 = align === 'center' ? x - total / 2 : x, low = y + S.base * 0.18 * k;
  uiText(a, x0, y, S.base * k, NAVY, 900, 'left');
  uiText(s, x0 + wa + 1 * k, low, S.unit * k, NAVY, 800, 'left');
  uiText(o, x0 + wa + ws + S.base * 0.27 * k, low, S.obs * k, UI_MUTED, 700, 'left');
}

// --- result v003 inside the shared window (v004): status (stopwatch + TIME UP / NEW BEST, same height) -> SCORE ·
// MODE -> the biggest number -> four record fields -> PLAY AGAIN (main) -> CHANGE DIFFICULTY (lighter, same width).
// Short landscape: score on the left, records and buttons on the right (v004 sample).
const RES_SIZES = {
  wide:          { score: 120, lab: 14, val: 24, play: 32, playH: 76, sec: 23, secH: 60, btnW: 440, statsH: 88 },
  portrait:      { score: 104, lab: 11, val: 22, play: 29, playH: 72, sec: 19, secH: 56, btnW: 0, statsH: 64 },   // records: one row of 4 (2026-11-04)
  smallPortrait: { score: 88,  lab: 10, val: 20, play: 26, playH: 62, sec: 17, secH: 52, btnW: 0, statsH: 56 },
  landscape:     { score: 96,  lab: 12, val: 21, play: 27, playH: 62, sec: 19, secH: 48, btnW: 0, statsH: 88 },
};
function drawStatus(A, cx, y, k, left = -Infinity, right = Infinity) {   // left / right: keep clear of the badge (GPT QA 11-05)
  const best = A.newBest && A.score > 0, st = A.tierUp ? `${A.tierUp} 달성!` : best ? '최고 기록!' : '시간 끝', icon = best ? null : ART.timeUp;
  ctx.font = `800 ${20 * k}px ${FONT}`;
  const w0 = ctx.measureText(st).width + (icon ? 38 * k : 0);
  if (w0 > right - left) k *= (right - left) / w0;
  ctx.font = `800 ${20 * k}px ${FONT}`;
  const sw = ctx.measureText(st).width, isz = 30 * k, w = sw + (icon ? isz + 8 * k : 0);
  cx = Math.max(left + w / 2, Math.min(right - w / 2, cx));
  const x0 = cx - w / 2;
  if (icon) ctx.drawImage(icon, x0, y - isz / 2, isz, isz);
  uiText(st, x0 + (icon ? isz + 8 * k : 0), y, 20 * k, best ? '#1F7F72' : UI_MUTED, 800, 'left', 1 * k);
}
// 개인 등급 (B): RUN TIER under the score; BEST TIER + the gap to the next cut (from the mode's best after this run) and
// what one run must score for it. A best that arrives later only changes these lines, never the status.
function runTierLine(A) { return { label: '이번 판 등급 · ', name: tierName(A.score), color: tierColor(A.score) }; }
function bestGoalLines(A) {
  const b = A.best.score, n = nextTier(b);
  const top = b <= 0 ? { label: '최고 등급 · ', name: '등급 없음', color: tierColor(0) } : { label: '최고 등급 · ', name: tierName(b), color: tierColor(b) };
  const goal = b <= 0 ? '한 골만 넣으면 브론즈' : n ? `${n.need}점 더 따면 ${n.name}` : '최고 등급 달성';
  return { top, goal, target: n && b > 0 ? `다음 목표 ${n.cut}점` : '' };
}
function drawTierText(parts, x, y, px, align = 'center') {   // "LABEL · " muted + tier name in its colour (+ optional tail)
  ctx.font = `800 ${px}px ${FONT}`;
  const ws = parts.map(p => { ctx.font = `${p.w || 800} ${px}px ${FONT}`; return ctx.measureText(p.t).width; }), total = ws.reduce((a, b) => a + b, 0);
  let x0 = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  parts.forEach((p, i) => { uiText(p.t, x0, y, px, p.c, p.w || 800, 'left'); x0 += ws[i]; });
}
// C: a short brightness pulse (0.5 s, once) behind the status when the best's tier went up
function drawTierFlash(A, cx, y, w, h) {
  if (!A.tierUp || REDUCED_MOTION) return;
  const t = G.time - (A.overAt || 0);
  if (t < 0 || t > 0.5) return;
  ctx.globalAlpha = 0.55 * (1 - t / 0.5); ctx.fillStyle = '#FFE8A3'; roundRect(cx - w / 2, y - h / 2, w, h, h / 2); ctx.fill(); ctx.globalAlpha = 1;
}
// tier medal. PLACEHOLDER until GPT's tier icons arrive (ART.tier_<name>, request 2026-11-04): a disc in the tier colour,
// navy rim, the existing reward star on top; UNRANKED = an empty dashed ring
function drawTierMedal(cx, cy, r, idx) {
  const img = ART['tier_' + (idx < 0 ? 'unranked' : TIERS[idx].id)];
  if (img) { const s = r * 2 * 256 / 230; ctx.drawImage(img, cx - s / 2, cy - s / 2, s, s); return; }   // GPT v001: disc 230 of 256
  if (idx < 0) {
    ctx.strokeStyle = 'rgba(36,52,75,0.35)'; ctx.lineWidth = Math.max(1.5, r * 0.12); ctx.setLineDash([r * 0.32, r * 0.22]);
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); return;
  }
  const col = TIERS[idx].color;
  ctx.fillStyle = NAVY; ctx.beginPath(); ctx.arc(cx, cy + r * 0.1, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = NAVY; ctx.lineWidth = Math.max(1.5, r * 0.11); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = Math.max(1, r * 0.08); ctx.beginPath(); ctx.arc(cx, cy, r * 0.74, 0, Math.PI * 2); ctx.stroke();
  if (ART.star) { const s = r * 1.15; ctx.drawImage(ART.star, cx - s / 2, cy - s / 2 - r * 0.02, s, s * ART.star.height / ART.star.width); }
}
// 등급 메달 반짝이 v001 (GPT medal_fx_v001.json, MEDAL_FX in 11_art.js): around the big RUN TIER medal only, one 2.45 s
// cycle from the result opening, each track [angle (deg, clockwise from right), distance xR, sprite size xR, delay ms,
// life ms, peak alpha] with GPT's envelope; motes = circles, PLATINUM arcs. Skipped under 36 px, in reduced motion, and
// per track when it would leave the box keep (the panel / the left column).
function medalEnvelope(u) { const E = MEDAL_FX.envelope; return u <= 0 || u >= 1 ? 0 : u < E.attackEnd ? u / E.attackEnd : u < E.holdEnd ? 1 : Math.pow((1 - u) / (1 - E.holdEnd), E.decayPower); }
function drawMedalFx(cx, cy, r, idx, t, keep) {
  if (REDUCED_MOTION || typeof MEDAL_FX === 'undefined' || r * 2 < MEDAL_FX.nominalMinDiameterPx || t < 0) return;
  const key = idx < 0 ? 'unranked' : TIERS[idx].id, T = MEDAL_FX.tiers[key], img = ART['medalFx_' + key], E = MEDAL_FX.envelope;
  if (!T) return;
  const ms = (t * 1000) % MEDAL_FX.periodMs, rad = (d) => d * Math.PI / 180;
  const inside = (x, y, h) => !keep || (x - h >= keep.x0 && x + h <= keep.x1 && y - h >= keep.y0 && y + h <= keep.y1);
  ctx.save();
  for (const a of T.arcs || []) {
    const u = (ms - a.delay) / a.life, e = medalEnvelope(u);
    if (!e) continue;
    const rr = r * (a.radius + 0.12 * u), a0 = rad(a.angles[0] - u * 6), a1 = rad(a.angles[1] - u * 6);
    if (!inside(cx + Math.cos(a0) * rr, cy + Math.sin(a0) * rr, 0) || !inside(cx + Math.cos(a1) * rr, cy + Math.sin(a1) * rr, 0)) continue;
    ctx.globalAlpha = e * 0.64; ctx.strokeStyle = a.color; ctx.lineWidth = r * 0.052; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, rr, a0, a1); ctx.stroke();
  }
  for (const [tracks, mote] of [[T.tracks, false], [T.motes || [], true]]) for (const [ang, dist, size, delay, life, peak] of tracks) {
    const u = (ms - delay) / life, e = medalEnvelope(u);
    if (!e) continue;
    const d = r * (dist + E.driftR * u), x = cx + Math.cos(rad(ang)) * d, y = cy + Math.sin(rad(ang)) * d, sz = size * r * (E.startScale + (1 - E.startScale) * e);
    if (!inside(x, y, sz / 2)) continue;
    ctx.globalAlpha = e * peak;
    if (mote) { ctx.fillStyle = T.accent && ang < 190 ? T.accent : T.edge; ctx.beginPath(); ctx.arc(x, y, sz / 2, 0, Math.PI * 2); ctx.fill(); }
    else if (img) ctx.drawImage(img, x - sz / 2, y - sz / 2, sz, sz);
  }
  ctx.restore();
}
// RUN TIER, second only to the score (user 2026-11-04: big, with effects, readable at a glance): medal + small caption +
// a big outlined tier name in its colour. Pops in when the result opens, then a breathing glow in the tier colour and
// two twinkles (existing Swish twinkle art). Reduced motion: still, no glow pulse.
const easeOutBack = (u) => { const c = 1.7; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };
function resultAge(A) { return G.time - (A.overAt || 0); }
function drawRunTierRow(A, cx, cy, k, keep, maxW = Infinity) {
  const idx = tierIndex(A.score), name = tierName(A.score), col = idx < 0 ? UI_MUTED : TIERS[idx].color, anim = !REDUCED_MOTION;
  ctx.font = `900 ${42 * k}px ${FONT}`;   // long names in a narrow column get smaller, pop overshoot (x1.1) included (GPT QA 11-05)
  k *= Math.min(1, maxW / ((54 * k + 12 * k + ctx.measureText(name).width + 42 * k * 0.12) * 1.1));
  const r = 27 * k, np = 36 * k, cp = 11 * k, gap = 12 * k, t = resultAge(A);   // 왓바랩: 한글은 키가 커서 42 -> 36
  ctx.font = `900 ${np}px ${FONT}`; const nw = ctx.measureText(name).width;
  const total = r * 2 + gap + nw, x0 = cx - total / 2;
  if (idx >= 0) {   // glow behind the whole row, breathing
    const a = anim ? 0.26 + 0.12 * Math.sin(G.time * 3.2) : 0.3, rx = total * 0.62, ry = np * 1.05;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,244,224,0)');
    ctx.globalAlpha = a; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill(); ctx.restore(); ctx.globalAlpha = 1;
  }
  const pop = anim && t >= 0 && t < 0.35 ? Math.max(0.01, easeOutBack(Math.min(1, t / 0.35))) : 1;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(pop, pop); ctx.translate(-cx, -cy);
  drawTierMedal(x0 + r, cy, r, idx);
  const tx = x0 + r * 2 + gap;
  uiText('이번 판 등급', tx + 2 * k, cy - np * 0.8, cp, UI_MUTED, 800, 'left', 1.4 * k);
  ctx.font = `900 ${np}px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.strokeStyle = NAVY; ctx.lineWidth = np * 0.12; ctx.strokeText(name, tx, cy + np * 0.12);
  ctx.fillStyle = col; ctx.fillText(name, tx, cy + np * 0.12);
  ctx.restore();
  drawMedalFx(x0 + r, cy, r * pop, idx, t, keep);   // GPT v001 sparkles replace the shared twinkles (with the pop scale)
  return { x0, w: total };
}
// NEXT GOAL, right under the tier: a big number of points still needed (next tier's colour, outlined, breathing), then
// [current medal] ===bar with a moving shine=== [next medal with a pulsing ring], then a small BEST / NEXT RUN TARGET
// line (dropped when compact). BEST 0: FIRST BASKET FOR BRONZE; top tier: TOP TIER REACHED. Returns its height.
function drawNextGoal(A, cx, y0, w, k, compact) {
  const b = A.best.score, ci = tierIndex(b), n = nextTier(b), anim = !REDUCED_MOTION, lines = bestGoalLines(A);
  const breathe = anim ? 1 + 0.06 * Math.sin(G.time * 4.2) : 1, big = 32 * k, mid = 17 * k, sp = 11 * k, mr = 14 * k;
  const ly = y0 + big * 0.55;
  const drawLine = (parts) => {   // [text, px, colour, outlined]
    // 왓바랩: 테두리 두른 큰 숫자 뒤에 틈을 둔다(한국어는 '6점'처럼 붙여 써서 테두리가 '점'에 닿았음)
    const ws = parts.map(([t, px, c, outline]) => { ctx.font = `900 ${px}px ${FONT}`; return ctx.measureText(t).width + (outline && /^\d+$/.test(t) ? px * 0.16 : 0); }), tw = ws.reduce((a, c) => a + c, 0);
    ctx.save(); ctx.translate(cx, ly); ctx.scale(breathe, breathe); ctx.translate(-cx, -ly);
    let x = cx - tw / 2;
    parts.forEach(([t, px, c, outline], i) => {
      ctx.font = `900 ${px}px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      if (outline) { ctx.strokeStyle = NAVY; ctx.lineWidth = px * 0.13; ctx.strokeText(t, x, ly); }
      ctx.fillStyle = c; ctx.fillText(t, x, ly); x += ws[i];
    });
    ctx.restore();
  };
  if (!n) {   // top tier
    const col = TIERS[ci].color;
    drawLine([['최고 등급', big * 0.8, col, true], [' 달성', mid, NAVY]]);
    if (!compact) uiText(`최고 ${b}`, cx, y0 + big + 10 * k, sp, UI_MUTED, 800, 'center', 0.8 * k);
    return big + (compact ? 6 : 22) * k;
  }
  const nc = TIERS[tierIndex(n.cut)].color;
  if (b <= 0) drawLine([['한 골', big * 0.75, nc, true], ['만 넣으면 ', mid, NAVY], ['브론즈', mid, nc]]);
  else drawLine([[String(n.need), big, nc, true], ['점 더 따면 ', mid, NAVY], [n.name, mid, nc]]);
  const by = y0 + big + 10 * k + mr, bx0 = cx - w / 2 + mr * 2 + 8 * k, bx1 = cx + w / 2 - mr * 2 - 8 * k, bh = 11 * k;
  const from = ci < 0 ? 0 : TIERS[ci].min, frac = Math.max(0, Math.min(1, (b - from) / (n.cut - from))), fw = Math.max(bh, (bx1 - bx0) * frac);
  ctx.fillStyle = 'rgba(36,52,75,0.14)'; roundRect(bx0, by - bh / 2, bx1 - bx0, bh, bh / 2); ctx.fill();
  if (frac > 0) {
    ctx.fillStyle = nc; roundRect(bx0, by - bh / 2, fw, bh, bh / 2); ctx.fill();
    if (anim) {   // a light band running along the filled part
      ctx.save(); roundRect(bx0, by - bh / 2, fw, bh, bh / 2); ctx.clip();
      const sx0 = bx0 + ((G.time * 0.7) % 1.5 - 0.25) * fw, g = ctx.createLinearGradient(sx0 - 20 * k, 0, sx0 + 20 * k, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(sx0 - 20 * k, by - bh, 40 * k, bh * 2); ctx.restore();
    }
  }
  ctx.strokeStyle = NAVY; ctx.lineWidth = Math.max(1, 1.5 * k); roundRect(bx0, by - bh / 2, bx1 - bx0, bh, bh / 2); ctx.stroke();
  drawTierMedal(cx - w / 2 + mr, by, mr, ci);
  const nx = cx + w / 2 - mr;
  if (anim) {   // the target medal calls: a ring that grows and fades
    const u = (G.time * 0.9) % 1;
    ctx.globalAlpha = 0.6 * (1 - u); ctx.strokeStyle = nc; ctx.lineWidth = 2.5 * k;
    ctx.beginPath(); ctx.arc(nx, by, mr * (1.1 + 0.7 * u), 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
  }
  drawTierMedal(nx, by, mr, tierIndex(n.cut));
  if (!compact) uiText(b <= 0 ? '아직 기록 없음' : `최고 ${b}  ·  ${lines.target}`, cx, by + mr + 10 * k, sp, UI_MUTED, 800, 'center', 0.8 * k);
  return big + 10 * k + mr * 2 + (compact ? 2 : 22) * k;
}
function drawScoreNumber(A, cx, y, size, maxW) {   // only a very long number gets smaller
  let fsc = size;
  ctx.font = `900 ${fsc}px ${FONT}`;
  const nw = ctx.measureText(String(A.score)).width;
  if (nw > maxW) fsc *= maxW / nw;
  ctx.font = `900 ${fsc}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.strokeStyle = NAVY; ctx.lineWidth = Math.max(3, fsc * 0.045); ctx.strokeText(String(A.score), cx, y);
  ctx.fillStyle = '#EF895A'; ctx.fillText(String(A.score), cx, y);
}
function drawRecords(A, gx0, y, gwid, h, cols, S, k, lr) {   // fixed fields with thin rules, navy values
  const items = [['골', A.goals], ['보너스', A.bonus || 0], ['최고', A.best.score], ['최대 연속', A.maxStreak]], rule = 'rgba(36,52,75,0.16)';
  ctx.fillStyle = rule; ctx.fillRect(gx0, y, gwid, 1.2 * k); ctx.fillRect(gx0, y + h, gwid, 1.2 * k);
  if (cols === 4) {
    const cw = gwid / 4;
    items.forEach(([l, v], i) => {
      const mx = gx0 + cw * (i + 0.5);
      if (i) { ctx.fillStyle = rule; ctx.fillRect(gx0 + cw * i, y + 14 * k, 1.2 * k, h - 28 * k); }
      uiText(l, mx, y + h * 0.32, fitPx(l, S.lab * k, 800, cw - 8 * k), UI_MUTED, 800, 'center', 0.5 * k);
      uiText(String(v), mx, y + h * 0.66, fitPx(String(v), S.val * k, 800, cw - 8 * k), NAVY, 800);
    });
    return;
  }
  const cw = gwid / 2, rh = h / 2;
  ctx.fillStyle = rule; ctx.fillRect(gx0 + cw, y, 1.2 * k, h); ctx.fillRect(gx0, y + rh, gwid, 1.2 * k);
  items.forEach(([l, v], i) => {
    const cx0 = gx0 + cw * (i % 2), cy0 = y + rh * Math.floor(i / 2);
    if (lr) {   // label left, value right
      ctx.font = `800 ${S.val * k}px ${FONT}`; const vw = ctx.measureText(String(v)).width;   // value first, label shrinks (GPT QA 11-05 #4)
      uiText(l, cx0 + 10 * k, cy0 + rh / 2, fitPx(l, S.lab * k, 800, cw - 30 * k - vw), UI_MUTED, 800, 'left', 0.5 * k);
      uiText(String(v), cx0 + cw - 12 * k, cy0 + rh / 2, S.val * k, NAVY, 800, 'right');
    } else {
      uiText(l, cx0 + cw / 2, cy0 + rh * 0.32, S.lab * k, UI_MUTED, 800, 'center', 0.5 * k);
      uiText(String(v), cx0 + cw / 2, cy0 + rh * 0.68, S.val * k, NAVY, 800);
    }
  });
}
function drawSecondaryButton(d, S, k) {
  G.diffBtn = d;                                       // back to the choice: a new run in the chosen mode
  const down = !!G.btnDown && G.btnDown.box === 'diff' && G.btnDown.inside;
  drawSecFrame(d, down, k);
  const dy = down ? 3 * k : 0, fs = S.sec * k, lab = '난이도 바꾸기';
  ctx.font = `800 ${fs}px ${FONT}`;
  const tw = ctx.measureText(lab).width, is = fs * 1.15, tx0 = d.x - (is + 10 * k + tw) / 2;
  if (ART.changeDiff) ctx.drawImage(ART.changeDiff, tx0, d.y - is / 2 + dy, is, is);
  uiText(lab, tx0 + is + 10 * k, d.y + dy + 1, fs, NAVY, 800, 'left');
}
function drawArcadeOver() {
  const A = G.A, F = modalFrame(), S = RES_SIZES[F.cls], k = F.k, cx = F.x + F.w / 2;
  drawModal(F);
  if (F.cls === 'landscape') {   // two columns: score, tier and next goal on the left; records and buttons on the right
    const lw = F.w * 0.42, lcx = F.x + lw / 2 + 8 * k, rx = F.x + lw, rw = F.w - lw - 18 * k;
    const badgeR = F.x + (F.badge[2] + F.badge[0] + 6) * k, colR = rx - 12 * k;   // ball+hoop badge right edge, column edge
    drawStatus(A, lcx, F.y + 30 * k, k * 0.9, badgeR, colR);
    uiText(`점수 · ${DIFF_LABEL[A.diff]}`, lcx, F.y + 54 * k, 11 * k, NAVY, 800, 'center', 2 * k);
    drawScoreNumber(A, lcx, F.y + 98 * k, S.score * 0.82 * k, lw - 48 * k);
    drawTierFlash(A, lcx, F.y + 160 * k, lw - 30 * k, 52 * k);
    drawRunTierRow(A, lcx, F.y + 160 * k, k * 0.78, { x0: F.x + 6 * k, x1: colR, y0: F.y + 6 * k, y1: F.y + F.h - 6 * k },   // sparkles stay in the left column
      2 * Math.min(lcx - (F.x + 10 * k), colR - lcx));
    drawNextGoal(A, lcx, F.y + 194 * k, lw - 40 * k, k * 0.78, true);
    drawRecords(A, rx, F.y + 22 * k, rw, S.statsH * k, 2, S, k, true);
    const top = F.y + F.h - (14 + S.secH + 10 + S.playH) * k;
    G.resultBtn = { x: rx + rw / 2, y: top + S.playH * k / 2, w: rw, h: S.playH * k };
    drawAgainButton(S.play * k);
    drawSecondaryButton({ x: rx + rw / 2, y: top + (S.playH + 10 + S.secH / 2) * k, w: rw, h: S.secH * k }, S, k);
    return;
  }
  // stacked (top to bottom): status, SCORE label, the score, RUN TIER (big), next goal, records, buttons; natural height,
  // centred in the window and squeezed only if it does not fit
  const gaps = [26, 30, 16, 18, 12];   // status, label->number, number->tier, records->buttons, between buttons
  const tierH = 66, goalH = nextTier(A.best.score) ? 100 : 70;   // top tier has no bar: BEST ~18 px above the records (GPT QA 11-05)
  const nat = 30 + gaps[1] + S.score * 0.95 + tierH + goalH + S.statsH + gaps[3] + S.playH + gaps[4] + S.secH;
  const q = Math.min(1, (F.h / k - 2 * 20) / nat), kk = k * q;
  let y = F.y + (F.h - nat * kk) / 2 + 15 * kk;
  const bR = (F.badge[2] + F.badge[0] + 6) * k;
  drawStatus(A, cx, y, kk, F.x + bR, F.x + F.w - bR);
  y += gaps[1] * kk;
  uiText(`점수 · ${DIFF_LABEL[A.diff]}`, cx, y, 13 * kk, NAVY, 800, 'center', 2 * kk);
  y += (gaps[2] + S.score * 0.5) * kk;
  drawScoreNumber(A, cx, y, S.score * kk, F.w - 60 * k);
  y += S.score * 0.45 * kk;
  drawTierFlash(A, cx, y + tierH * 0.5 * kk, Math.min(F.w - 40 * k, 300 * kk), tierH * kk);
  drawRunTierRow(A, cx, y + tierH * 0.5 * kk, kk, { x0: F.x + 8 * k, x1: F.x + F.w - 8 * k, y0: F.y + 8 * k, y1: F.y + F.h - 8 * k }, F.w - 32 * k);
  y += tierH * kk;
  const pad = F.cls === 'wide' ? 36 : 20, gx0 = F.x + pad * k, gwid = F.w - 2 * pad * k;
  drawNextGoal(A, cx, y + 4 * kk, Math.min(gwid, 420 * kk), kk, false);
  y += goalH * kk;
  drawRecords(A, gx0, y, gwid, S.statsH * kk, 4, S, kk, false);
  y += (S.statsH + gaps[3]) * kk;
  const bw = S.btnW ? Math.min(S.btnW * k, gwid) : gwid;
  G.resultBtn = { x: cx, y: y + S.playH * kk / 2, w: bw, h: S.playH * kk };
  drawAgainButton(S.play * kk);                        // same mode
  y += (S.playH + gaps[4]) * kk;
  drawSecondaryButton({ x: cx, y: y + S.secH * kk / 2, w: bw, h: S.secH * kk }, S, kk);
}
