/* =========================================================
   pose.js — 네컷 포즈 연구실 화면 (planning/dev.md #89)
   1) 포즈 뽑기: 인원·분위기 → 포즈 그림 4컷, 컷별 다시 뽑기, 이미지 저장, 링크 공유(?n=&p=)
   2) 포즈 채점: 사진을 브라우저 안에서만 분석(MediaPipe Pose, 서버 전송 없음) → 점수·유형·한 줄 평
   ========================================================= */
(() => {
  "use strict";
  const { POSES, MOODS, PEOPLE, BG, renderPose, byId } = window.WVL_POSE;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const track = (n, p) => { try { window.track && window.track(n, p); } catch (e) {} };
  const SITE = "https://whatvibelab.com/pose/";

  /* ---------------- 탭 ---------------- */
  const tabs = $$(".tab");
  function showTab(name, scroll) {
    tabs.forEach((t) => t.setAttribute("aria-selected", String(t.dataset.tab === name)));
    $("#tab-pick").hidden = name !== "pick";
    $("#tab-score").hidden = name !== "score";
    if (scroll) $("#tabs").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  tabs.forEach((t) => t.addEventListener("click", () => showTab(t.dataset.tab)));

  /* =========================================================
     1) 포즈 뽑기
     ========================================================= */
  const state = { n: 1, mood: "all", cuts: [] };
  function pool(n, mood) {
    const same = POSES.filter((p) => p.n === n);
    return mood === "all" ? same : same.filter((p) => p.mood === mood);
  }
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function drawFour(keepFirst) {
    let picks = shuffle(pool(state.n, state.mood));
    if (picks.length < 4) picks = picks.concat(shuffle(pool(state.n, "all").filter((p) => !picks.includes(p))));
    if (keepFirst) picks = [keepFirst].concat(picks.filter((p) => p !== keepFirst));
    state.cuts = picks.slice(0, 4);
  }
  function rerollOne(i) {
    const used = state.cuts.map((p) => p.id);
    let cand = pool(state.n, state.mood).filter((p) => !used.includes(p.id));
    if (!cand.length) cand = pool(state.n, "all").filter((p) => !used.includes(p.id));
    if (!cand.length) return;
    state.cuts[i] = cand[Math.floor(Math.random() * cand.length)];
    renderStrip(i);
  }
  function syncMoodChips() {
    $$("#mood-chips .chip").forEach((c) => {
      const m = c.dataset.v;
      const ok = m === "all" || pool(state.n, m).length > 0;
      c.hidden = !ok;
      if (!ok && state.mood === m) state.mood = "all";
      c.setAttribute("aria-pressed", String(state.mood === m));
    });
  }
  function renderStrip(onlyIdx) {
    const box = $("#strip");
    if (onlyIdx == null) {
      box.innerHTML = state.cuts.map((p, i) => cutHtml(p, i)).join("");
    } else {
      const el = box.children[onlyIdx];
      el.outerHTML = cutHtml(state.cuts[onlyIdx], onlyIdx);
      box.children[onlyIdx].classList.add("pop");
    }
    $("#strip-wrap").hidden = false;
    $$("#strip .reroll").forEach((b) => b.addEventListener("click", () => rerollOne(Number(b.dataset.i))));
    const q = new URLSearchParams({ n: state.n, p: state.cuts.map((p) => p.id).join(",") });
    history.replaceState(null, "", "?" + q.toString());
  }
  function cutHtml(p, i) {
    return `<article class="cut" style="--bg:${BG[i % 4]}">
      <div class="cut-top"><span class="cut-no">CUT ${i + 1}</span><span class="cut-mood">${MOODS[p.mood]}</span>
        <button class="reroll" type="button" data-i="${i}" aria-label="${i + 1}번 컷만 다시 뽑기">🔄 이 컷만</button></div>
      <div class="cut-art">${renderPose(p, { bg: BG[i % 4], title: p.name + " 포즈 그림" })}</div>
      <h3 class="cut-name">${esc(p.name)}</h3>
      <p class="cut-how">${esc(p.how)}</p>
    </article>`;
  }
  $$("#people-chips .chip").forEach((c) => c.addEventListener("click", () => {
    state.n = Number(c.dataset.v);
    $$("#people-chips .chip").forEach((x) => x.setAttribute("aria-pressed", String(x === c)));
    syncMoodChips();
  }));
  $$("#mood-chips .chip").forEach((c) => c.addEventListener("click", () => {
    state.mood = c.dataset.v;
    syncMoodChips();
  }));
  $("#draw").addEventListener("click", () => {
    drawFour();
    renderStrip();
    track("pose_pick", { people: state.n, mood: state.mood });
    $("#strip-wrap").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("#redraw").addEventListener("click", () => { drawFour(); renderStrip(); track("pose_pick", { people: state.n, mood: state.mood, again: 1 }); });
  $("#pick-share").addEventListener("click", async (e) => {
    const url = SITE + "?" + new URLSearchParams({ n: state.n, p: state.cuts.map((p) => p.id).join(",") });
    const text = `오늘 네컷 이 포즈로 찍자! 📸 ${state.cuts.map((p, i) => i + 1 + "." + p.name).join(" ")}`;
    shareOrCopy(e.currentTarget, "네컷 포즈 뽑기", text, url);
  });
  $("#pick-save").addEventListener("click", (e) => saveStrip(e.currentTarget));

  async function shareOrCopy(btn, title, text, url) {
    try {
      if (navigator.share) { await navigator.share({ title, text, url }); return; }
      await navigator.clipboard.writeText(text + "\n" + url);
      const old = btn.textContent; btn.textContent = "✅ 링크를 복사했어요"; setTimeout(() => (btn.textContent = old), 2000);
    } catch (err) {}
  }

  /* ---------- 이미지 저장 공용 ---------- */
  const svgImg = (svg) => new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  });
  function wrapText(ctx, text, maxW) {
    const out = []; let line = "";
    for (const ch of text) {
      const t = line + ch;
      if (ctx.measureText(t).width > maxW && line) { out.push(line); line = ch.trim() ? ch : ""; } else line = t;
    }
    if (line) out.push(line);
    return out;
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  async function fontsReady() { try { await Promise.all([document.fonts.load("40px Jua"), document.fonts.load("700 28px 'Pretendard Variable'")]); } catch (e) {} }
  function download(canvas, name, btn) {
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      if (btn) { const old = btn.textContent; btn.textContent = "✅ 저장했어요"; setTimeout(() => (btn.textContent = old), 2000); }
    }, "image/png");
  }
  const PF = "'Pretendard Variable', Pretendard, sans-serif";

  async function saveStrip(btn) {
    if (!state.cuts.length) return;
    await fontsReady();
    const Wd = 1080, rowH = 330, head = 170, foot = 90;
    const c = document.createElement("canvas");
    c.width = Wd; c.height = head + rowH * 4 + foot;
    const ctx = c.getContext("2d");
    const grd = ctx.createLinearGradient(0, 0, 0, c.height);
    grd.addColorStop(0, "#eaf4ff"); grd.addColorStop(1, "#ffeef5");
    ctx.fillStyle = grd; ctx.fillRect(0, 0, Wd, c.height);
    ctx.fillStyle = "#1d6fdc"; ctx.font = "30px Jua"; ctx.textAlign = "center";
    ctx.fillText(`${PEOPLE[state.n]} 찍는 네컷 포즈`, Wd / 2, 70);
    ctx.fillStyle = "#14223d"; ctx.font = "56px Jua";
    ctx.fillText("오늘의 네컷 포즈 📸", Wd / 2, 136);
    for (let i = 0; i < 4; i++) {
      const p = state.cuts[i], y = head + i * rowH;
      ctx.fillStyle = "#fff"; rr(ctx, 40, y, Wd - 80, rowH - 26, 28); ctx.fill();
      const im = await svgImg(renderPose(p, { bg: BG[i % 4] }));
      ctx.save(); rr(ctx, 58, y + 18, 380, 268, 22); ctx.clip(); ctx.drawImage(im, 58, y + 18, 380, 268); ctx.restore();
      ctx.textAlign = "left";
      ctx.fillStyle = "#1d6fdc"; ctx.font = `800 24px ${PF}`; ctx.fillText(`CUT ${i + 1} · ${MOODS[p.mood]}`, 470, y + 62);
      ctx.fillStyle = "#14223d"; ctx.font = "44px Jua"; ctx.fillText(p.name, 470, y + 118);
      ctx.fillStyle = "#3b4a68"; ctx.font = `600 26px ${PF}`;
      wrapText(ctx, p.how, Wd - 80 - 470 + 20).slice(0, 5).forEach((ln, k) => ctx.fillText(ln, 470, y + 168 + k * 38));
    }
    ctx.textAlign = "center"; ctx.fillStyle = "#526384"; ctx.font = `700 26px ${PF}`;
    ctx.fillText("왓바랩 · whatvibelab.com/pose", Wd / 2, c.height - 38);
    download(c, "네컷포즈.png", btn);
    track("pose_save", { kind: "strip" });
  }

  /* ---------- 포즈 도감: 정적 목록에 그림 붙이기 ---------- */
  $$(".dex-item").forEach((li, i) => {
    const p = byId(li.dataset.id);
    if (!p) return;
    const art = document.createElement("div");
    art.className = "dex-art";
    art.innerHTML = renderPose(p, { bg: BG[i % 4], title: p.name + " 포즈 그림" });
    li.prepend(art);
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "dex-use"; btn.textContent = "이 포즈로 네컷 뽑기";
    btn.addEventListener("click", () => usePose(p));
    li.append(btn);
  });
  $$("#dex-filter .chip").forEach((c) => c.addEventListener("click", () => {
    $$("#dex-filter .chip").forEach((x) => x.setAttribute("aria-pressed", String(x === c)));
    $$(".dex-group").forEach((g) => (g.hidden = c.dataset.v !== "all" && g.dataset.n !== c.dataset.v));
  }));
  function usePose(p) {
    state.n = p.n;
    $$("#people-chips .chip").forEach((x) => x.setAttribute("aria-pressed", String(Number(x.dataset.v) === p.n)));
    state.mood = "all"; syncMoodChips();
    drawFour(p); renderStrip();
    showTab("pick");
    $("#strip-wrap").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* =========================================================
     2) 포즈 채점 — MediaPipe Pose Landmarker (브라우저 안에서만 실행)
     ========================================================= */
  const MP_VER = "0.10.34";
  const MP_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}`;
  const MODEL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
  let landmarkerP = null;
  function getLandmarker() {
    if (!landmarkerP) {
      landmarkerP = (async () => {
        const vision = await import(`${MP_BASE}/vision_bundle.mjs`);
        const files = await vision.FilesetResolver.forVisionTasks(`${MP_BASE}/wasm`);
        return vision.PoseLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: MODEL, delegate: "CPU" },
          runningMode: "IMAGE", numPoses: 4, minPoseDetectionConfidence: 0.35, minPosePresenceConfidence: 0.35,
        });
      })();
      landmarkerP.catch(() => (landmarkerP = null));
    }
    return landmarkerP;
  }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const bell = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
  const avg = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);

  function personFeatures(lm, w, h) {
    const p = (i) => ({ x: lm[i].x * w, y: lm[i].y * h, v: lm[i].visibility == null ? 1 : lm[i].visibility });
    const nose = p(0), eL = p(2), eR = p(5), sL = p(11), sR = p(12), elL = p(13), elR = p(14), wL = p(15), wR = p(16);
    const hL = p(23), hR = p(24), kL = p(25), kR = p(26), aL = p(27), aR = p(28);
    const sw = Math.max(dist(sL, sR), 6);
    const shC = mid(sL, sR), hipC = mid(hL, hR);
    const hipVis = (hL.v + hR.v) / 2 > 0.5;
    const wv = [wL.v > 0.35, wR.v > 0.35];
    const raise = [wv[0] ? clamp((sL.y - wL.y) / sw, -2, 3) : -1.5, wv[1] ? clamp((sR.y - wR.y) / sw, -2, 3) : -1.5];
    // 얼굴 옆 손: 코에서 가깝고, 머리 위로 번쩍 든 손은 제외
    const faceD = [wv[0] && wL.y > nose.y - 0.5 * sw ? dist(wL, nose) / sw : 9, wv[1] && wR.y > nose.y - 0.5 * sw ? dist(wR, nose) / sw : 9];
    const near = faceD.filter((d) => d < 1.15).length;
    const spread = Math.max(wv[0] ? Math.abs(wL.x - shC.x) : 0, wv[1] ? Math.abs(wR.x - shC.x) : 0) / sw;
    let tilt = Math.abs((Math.atan2(eL.y - eR.y, eL.x - eR.x) * 180) / Math.PI);
    if (tilt > 90) tilt = 180 - tilt;
    const lean = hipVis ? Math.abs((Math.atan2(shC.x - hipC.x, hipC.y - shC.y) * 180) / Math.PI) : 0;
    let kneeLift = 0;
    const legVis = (kL.v + kR.v) / 2 > 0.55 && hipVis;
    if (legVis) {
      const torso = Math.max(dist(shC, hipC), sw);
      const lift = (k, hp) => clamp(1 - (k.y - hp.y) / (torso * 0.8), 0, 1);
      const l1 = lift(kL, hL), l2 = lift(kR, hR);
      // 한쪽 무릎만 든 자세 또는 발까지 올라간 점프. 두 무릎이 다 올라가도 발이 아래 있으면 앉은 자세라 빼요
      const ankleVis = (aL.v + aR.v) / 2 > 0.5;
      const tuck = ankleVis && Math.min(l1, l2) > 0.45 && (aL.y + aR.y) / 2 - hipC.y < torso * 0.55;
      kneeLift = Math.max(Math.abs(l1 - l2), tuck ? Math.min(l1, l2) : 0);
    }
    // 팔짱: 손목이 반대 팔에 가려 위치가 흔들리므로, 두 팔뚝이 가슴 높이에서 가로로 놓이고 한 손이라도 몸 가운데를 넘어가면 팔짱으로 봄
    const flat = (w, e) => w.v > 0.3 && e.v > 0.3 && Math.abs(w.y - e.y) < 0.42 * sw && w.y > shC.y + 0.25 * sw && w.y < shC.y + 1.9 * sw;
    const pastMid = (w, s) => (s.x - shC.x) * (w.x - shC.x) < 0; // 자기 어깨 반대편으로 넘어감
    const crossed = flat(wL, elL) && flat(wR, elR) && (pastMid(wL, sL) || pastMid(wR, sR));
    const r1 = Math.max(...raise), r2 = Math.min(...raise);
    const still = r1 < -0.6 && near === 0 && spread < 1.0 && tilt < 6 && lean < 6 && !crossed;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    lm.forEach((q) => { if ((q.visibility == null ? 1 : q.visibility) > 0.4) { minX = Math.min(minX, q.x * w); maxX = Math.max(maxX, q.x * w); minY = Math.min(minY, q.y * h); maxY = Math.max(maxY, q.y * h); } });
    minY = Math.min(minY, nose.y - sw * 0.9); // 정수리 보정
    return { sw, shC, nose, raise, r1, r2, faceD, near, spread, tilt, lean, kneeLift, crossed, still, box: { minX, minY, maxX, maxY } };
  }

  function frameScore(people, w, h, seed) {
    const n = people.length;
    if (!n) return { n: 0, score: null, type: "none", sub: null, people };
    const E = avg(people.map((p) => clamp(28 + 18 * clamp(p.r1 + 0.5, 0, 2) + 10 * clamp(p.r2 + 0.5, 0, 2) + 22 * clamp(p.spread - 0.75, 0, 1.2) + 38 * p.kneeLift + 0.8 * Math.min(p.lean, 25), 0, 100)));
    const Hd = avg(people.map((p) => clamp(22 + (p.near ? 60 + 16 * (p.near - 1) : 0) + 20 * clamp((1.15 - Math.min(...p.faceD)) / 1.15, 0, 1) + (p.r2 > 0.9 ? 35 : p.r1 > 0.6 ? 18 : 0) + (p.crossed ? 30 : 0), 0, 100)));
    const A = avg(people.map((p) => clamp(30 + 45 * bell(p.tilt, 15, 11) + 25 * bell(p.lean, 12, 9), 0, 100)));
    const bx = people.reduce((b, p) => ({ minX: Math.min(b.minX, p.box.minX), minY: Math.min(b.minY, p.box.minY), maxX: Math.max(b.maxX, p.box.maxX), maxY: Math.max(b.maxY, p.box.maxY) }), { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity });
    const cx = (bx.minX + bx.maxX) / 2 / w, hr = clamp((bx.maxY - bx.minY) / h, 0, 1.2);
    const F = clamp(40 + 30 * (1 - clamp(Math.abs(cx - 0.5) * 2.2, 0, 1)) + 30 * bell(hr, 0.75, 0.35), 0, 100);
    let C = null, gap = 0, sync = 0, levels = 0;
    if (n >= 2) {
      const ps = people.slice().sort((a, b) => a.shC.x - b.shC.x);
      const sws = avg(ps.map((p) => p.sw));
      const gaps = [];
      for (let i = 1; i < ps.length; i++) gaps.push(dist(ps[i].shC, ps[i - 1].shC) / ((ps[i].sw + ps[i - 1].sw) / 2));
      gap = avg(gaps);
      const vec = (p, m) => [clamp(m ? p.raise[1] : p.raise[0], -1.5, 2), clamp(m ? p.raise[0] : p.raise[1], -1.5, 2), clamp(p.spread, 0, 2.5), p.tilt / 25, p.near];
      const diffs = [];
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
        const a = vec(ps[i], false);
        const d1 = avg(a.map((v, k) => Math.abs(v - vec(ps[j], false)[k])));
        const d2 = avg(a.map((v, k) => Math.abs(v - vec(ps[j], true)[k])));
        diffs.push(Math.min(d1, d2));
      }
      sync = clamp(1 - avg(diffs) / 0.8, 0, 1);
      const ys = ps.map((p) => p.nose.y / sws), my = avg(ys);
      levels = Math.sqrt(avg(ys.map((y) => (y - my) ** 2)));
      C = Math.max(clamp(100 - (gap - 1.1) * 30, 25, 100), sync * 100);
    }
    const raw = n >= 2 ? 0.24 * E + 0.26 * Hd + 0.14 * A + 0.12 * F + 0.24 * C : 0.28 * E + 0.34 * Hd + 0.18 * A + 0.2 * F;
    const jitter = (seed % 5) - 2;
    const best = Math.max(E, Hd); // 보너스는 포즈 자체(움직임·손동작)가 확실할 때만
    const score = clamp(Math.round(58 + raw * 0.45 + (best >= 90 ? 5 : 0) + jitter), 60, 99); // 놀이 콘텐츠라 후하게: 그냥 서 있어도 80점 안팎, 포즈가 확실하면 90점대
    const fr = { n, score, E, H: Hd, A, F, C, gap, sync, levels, hr, people };
    fr.type = pickType(fr);
    fr.sub = [["에너지", E], ["손동작", Hd], ["각도", A], ["구도", F]].concat(C != null ? [["케미", C]] : []);
    return fr;
  }

  function pickType(fr) {
    const ps = fr.people, n = ps.length;
    const share = (fn) => ps.filter(fn).length / n;
    if (n >= 2 && fr.sync > 0.82 && fr.E > 50) return "kalgunmu";
    if (share((p) => p.kneeLift > 0.5) >= 0.5) return "gravity";
    if (share((p) => p.r2 > 0.9) >= 0.5) return "manse";
    if (n >= 2) {
      if (fr.gap < 1.25) return "ggumddak";
      if (fr.gap > 3.0) return "distance";
      if (fr.levels > 0.55) return "stairs";
    }
    if (fr.hr < 0.28) return "tiny";
    if (share((p) => p.crossed) >= 0.5) return "boss";
    if (share((p) => p.near >= 2) >= 0.5) return "bloom";
    if (share((p) => p.near >= 1) >= 0.5) return "vsign";
    if (share((p) => p.spread > 1.7) >= 0.5) return "eagle";
    if (avg(ps.map((p) => p.lean)) > 14) return "pisa";
    if (avg(ps.map((p) => p.tilt)) > 11) return "gaut";
    if (share((p) => p.still) >= 0.5) return "idphoto";
    return "steady";
  }

  // 결과 유형 — 자세만 보고 쓰는 한 줄 평 (얼굴·외모 평가는 하지 않음)
  const TYPES = {
    none: { e: "🫥", name: "투명 인간 컷", d: ["사람을 한 명도 못 찾았어요. 포즈가 너무 자연스러워서 배경과 하나가 된 걸까요? 상반신이 잘 보이는 사진으로 다시 올려 주세요."] },
    kalgunmu: { e: "🕺", name: "칼군무 아이돌 컷", d: ["여럿이 찍었는데 팔 각도가 거의 복사·붙여넣기예요. 연습실에서 몇 시간 맞춘 거 아니죠? 이 정도면 데뷔 날짜만 정하면 돼요.", "다 같이 한 몸처럼 같은 포즈를 잡았어요. 사진 부스가 순간 음악 방송 엔딩 무대가 됐어요."] },
    ggumddak: { e: "🧲", name: "껌딱지 컷", d: ["서로 너무 딱 붙어 있어서 AI가 사람 수를 세다가 잠깐 헷갈렸어요. 이 사진의 우정 밀도는 측정 불가예요.", "어깨와 어깨 사이에 빈틈이 없어요. 사진 부스가 넓어도 이 팀은 한 칸만 쓰는 팀."] },
    distance: { e: "📏", name: "사회적 거리두기 컷", d: ["한 프레임 안에 있는데 서로 사이가 꽤 멀어요. 싸운 거 아니죠? 다음엔 반 발짝씩만 가까이 와 주세요.", "각자 자기 구역을 철저히 지켰어요. 영역 표시 확실한 팀이에요."] },
    stairs: { e: "📶", name: "계단 구도 장인 컷", d: ["얼굴 높이가 계단처럼 착착 다르게 잡혔어요. 의도했다면 구도 천재, 우연이라면 운이 천재.", "높낮이가 살아 있어서 사진이 심심할 틈이 없어요. 앨범 표지 구도예요."] },
    tiny: { e: "🔍", name: "숨은그림찾기 컷", d: ["사람이 프레임에 비해 꽤 작게 나왔어요. 배경이 주인공인 줄 알았어요. 한두 걸음만 앞으로 와 주세요.", "AI가 돋보기를 들고 겨우 찾았어요. 다음엔 카메라와 조금 더 친해져 봐요."] },
    gravity: { e: "🚀", name: "중력 거부 컷", d: ["다리가 땅을 떠났거나 떠나려는 중이에요. 이 사진 속 중력은 잠시 휴가 중. 사진 부스 바닥이 무사한지 확인해 주세요.", "무릎이 번쩍 올라갔어요. 셔터 타이밍까지 맞췄다면 운동 신경 인정."] },
    manse: { e: "🙌", name: "만세 삼창 컷", d: ["두 팔이 하늘을 찔렀어요. 시험 끝난 날인가요, 월급날인가요? 에너지 하나는 이 구역 1등.", "양팔 번쩍! 사진에서 함성이 들리는 것 같아요."] },
    boss: { e: "🕴️", name: "팔짱 사장님 컷", d: ["팔짱 각도에서 '결재 올려 봐'가 들려요. 네컷 부스를 회의실로 만들어 버리는 카리스마.", "팔짱 하나로 분위기를 잡았어요. 말 안 해도 이 사진의 대표가 누군지 알겠어요."] },
    bloom: { e: "🌸", name: "꽃받침 장인 컷", d: ["두 손이 얼굴 근처에 딱 모였어요. 꽃받침인지 볼 감싸기인지 몰라도 귀여움 수치가 측정기를 넘었어요.", "양손이 얼굴 옆에 출동했어요. 네컷 포즈 교과서 1페이지에 나올 자세예요."] },
    vsign: { e: "✌️", name: "얼굴 옆 손 포즈 장인 컷", d: ["손이 얼굴 옆으로 자연스럽게 올라왔어요. 브이든 손하트든 볼 콕이든, 네컷 국룰을 정확히 아는 사람.", "한 손이 얼굴 근처에서 일하고 있어요. 손 하나로 사진 분위기를 바꾸는 법을 알아요."] },
    eagle: { e: "🦅", name: "날개 펼친 독수리 컷", d: ["팔을 양옆으로 활짝! 프레임 끝까지 다 쓰는 공간 활용 능력자예요. 옆 사람이 살짝 위험했을 수 있어요.", "날개를 편 듯한 자세예요. 이대로 바람만 불면 날아갈 것 같아요."] },
    pisa: { e: "🗼", name: "피사의 사탑 컷", d: ["몸이 꽤 기울어져 있어요. 넘어지기 직전의 긴장감이 사진에 생동감을 줬어요. 다행히 넘어지진 않은 걸로.", "기울어진 각도가 예술이에요. 관광 명소로 등록해도 될 기울기."] },
    gaut: { e: "🐶", name: "고개 갸웃 각도 장인 컷", d: ["고개를 기울인 각도가 딱 '귀여움 각'이에요. 강아지가 처음 듣는 소리를 들었을 때 그 각도.", "고개 하나 기울였을 뿐인데 사진이 말랑해졌어요. 각도 연구 끝낸 사람."] },
    idphoto: { e: "🪪", name: "증명사진 모범생 컷", d: ["차렷 자세에 고개도 반듯. 이대로 여권 사진으로 내도 통과할 것 같아요. 다음 컷에선 팔을 조금만 움직여 볼까요?", "흐트러짐 없는 바른 자세예요. 선생님이 칭찬할 포즈지만 네컷에선 조금 심심할 수도."] },
    steady: { e: "🙂", name: "무난함의 정석 컷", d: ["튀지도 않고 어색하지도 않은 딱 안정적인 포즈. 실패는 없지만 전설도 아직이에요.", "평균의 정석이에요. 여기에 손동작 하나만 더하면 점수가 확 뛰어요."] },
  };
  const BAND = [
    [95, "포즈 국가대표급! 사진 부스 샘플 사진으로 걸려도 이상하지 않아요."],
    [90, "포즈 고수예요. 친구들이 '어떻게 찍었어?' 물어볼 컷."],
    [82, "잘 나왔어요. 한 가지만 더하면 인생 컷."],
    [72, "무난하게 합격. 다음 컷에선 조금 더 과감하게!"],
    [0, "포즈 연습생. 아래 추천 포즈로 바로 레벨 업할 수 있어요."],
  ];
  const TIPS = {
    "에너지": ["팔을 머리 위로 올리거나 점프해 보세요. 움직임이 커질수록 사진이 살아나요.", { 1: "jumpbanzai", 2: "duojump", 3: "triojump" }],
    "손동작": ["손을 얼굴 옆으로! 브이나 손하트 하나만 더해도 점수가 쑥 올라요.", { 1: "bolcok", 2: "twinheart", 3: "trioheart" }],
    "각도": ["고개를 10~15도만 기울여 보세요. 같은 포즈도 훨씬 말랑해져요.", { 1: "kkotbat", 2: "twinbloom", 3: "triobloom" }],
    "구도": ["한 걸음 앞으로, 화면 가운데로 모여 보세요.", { 1: "crossarms", 2: "shoulderv", 3: "trioshoulder" }],
    "케미": ["서로 반 발짝씩 가까이 붙거나, 다 같이 같은 포즈를 맞춰 보세요.", { 1: "bolcok", 2: "cheektouch", 3: "trioshoulder" }],
  };

  // ---------- 화면 ----------
  const fileIn = $("#photo");
  const drop = $("#drop");
  let lastImg = null, lastMode = "single", lastResult = null, foundFrames = null;
  let want = 0, autoCount = 0; // want: 이용자가 고른 인원(0=자동, 3=셋 이상), autoCount: 자동으로 센 인원
  fileIn.addEventListener("change", () => { if (fileIn.files[0]) loadFile(fileIn.files[0]); fileIn.value = ""; });
  ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", (e) => { const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) loadFile(f); });
  $$("#mode-chips .chip").forEach((c) => c.addEventListener("click", () => {
    lastMode = c.dataset.v;
    $$("#mode-chips .chip").forEach((x) => x.setAttribute("aria-pressed", String(x === c)));
    if (lastImg) analyze(lastImg, lastMode);
  }));
  // 인원 고르기: 자동으로 센 인원이 틀렸으면 직접 골라서 다시 채점
  $$("#ppl-chips .chip").forEach((c) => c.addEventListener("click", () => {
    setWant(c.dataset.v === "auto" ? 0 : Number(c.dataset.v));
    if (lastImg) analyze(lastImg, lastMode);
  }));
  function setWant(v) { want = v; $$("#ppl-chips .chip").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.v === (v ? String(v) : "auto")))); }
  function autoChipLabel() {
    $('#ppl-chips .chip[data-v="auto"]').textContent = autoCount ? `🤖 자동 감지 (${autoCount}명)` : "🤖 자동 감지";
  }
  function setMode(m) { lastMode = m; $$("#mode-chips .chip").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.v === m))); }

  function loadFile(file) {
    if (!/^image\//.test(file.type)) { status("사진 파일(jpg·png 등)만 올릴 수 있어요.", true); return; }
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      // 긴 쪽 1400px 로 줄여서 분석 (원본은 어디에도 보내지 않음)
      const k = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      lastImg = c;
      setWant(0); autoCount = 0; autoChipLabel();
      foundFrames = findFrames(c);
      // 흰 테두리에 밝은 사진이 붙어 경계선이 약하면 칸을 덜 찾음 → 세로 띠 모양이면 '빈 줄로 나누기'로 4칸을 다시 찾아봄
      const oneColFound = foundFrames && foundFrames.every((f) => f.col === 0);
      if ((!foundFrames && c.height / c.width >= 1.6) || (oneColFound && foundFrames.length < 4)) {
        const sr = stripRects(c);
        if (sr) foundFrames = sr.map((r) => ({ ...r, col: 0 }));
      }
      const oneCol = foundFrames && foundFrames.every((f) => f.col === 0);
      setMode(foundFrames ? (oneCol ? "strip" : "grid") : c.height / c.width >= 2.2 ? "strip" : "single");
      $("#mode-row").hidden = false;
      analyze(c, lastMode);
    };
    im.onerror = () => { status("사진을 열지 못했어요. 다른 사진으로 해 볼까요?", true); URL.revokeObjectURL(url); };
    im.src = url;
  }
  function status(msg, bad) {
    const s = $("#score-status");
    s.hidden = !msg; s.textContent = msg || ""; s.classList.toggle("bad", !!bad);
  }
  function frameRects(c, mode) {
    const W = c.width, H = c.height;
    if (mode !== "single" && c === lastImg && foundFrames && foundFrames.length >= 2) return foundFrames;
    if (mode === "strip") return stripRects(c) || [0, 1, 2, 3].map((i) => ({ x: 0, y: Math.round((H * i) / 4), w: W, h: Math.round(H / 4) }));
    if (mode === "grid") return [0, 1, 2, 3].map((i) => ({ x: (i % 2) * Math.round(W / 2), y: Math.floor(i / 2) * Math.round(H / 2), w: Math.round(W / 2), h: Math.round(H / 2) }));
    return [{ x: 0, y: 0, w: W, h: H }];
  }
  // 사진 칸 자동 찾기: 필름·테두리 안의 사진 칸을 '길고 곧은 경계선'으로 찾음.
  // 세로 경계선으로 열을 나누고, 각 열 안에서 가로 경계선으로 칸을 나눈 뒤 크기가 고른 칸만 남김.
  // 똑같은 띠가 두 줄 인쇄된 사진(부스 기본 출력)은 두 번째 줄을 빼고 한 줄만 채점.
  function findFrames(c) {
    const k = Math.min(1, 480 / Math.max(c.width, c.height));
    const W = Math.max(8, Math.round(c.width * k)), H = Math.max(8, Math.round(c.height * k));
    const t = document.createElement("canvas"); t.width = W; t.height = H;
    const tx = t.getContext("2d", { willReadFrequently: true }); tx.drawImage(c, 0, 0, W, H);
    const d = tx.getImageData(0, 0, W, H).data;
    const at = (x, y) => (y * W + x) * 4;
    const diff = (a, b) => Math.abs(d[a] - d[b]) + Math.abs(d[a + 1] - d[b + 1]) + Math.abs(d[a + 2] - d[b + 2]);
    const T = 60;
    const groups = (prof, len, thr) => { // 기준을 넘는 연속 구간 → [시작, 끝], 양 끝(사진 가장자리)도 경계로 침
      const g = [[-1, -1]]; let st = -1;
      for (let i = 1; i < len - 1; i++) {
        if (prof[i] >= thr) { if (st < 0) st = i; }
        else if (st >= 0) { g.push([st, i - 1]); st = -1; }
      }
      if (st >= 0) g.push([st, len - 2]);
      g.push([len, len]);
      return g;
    };
    const lumStd = (x0, y0, w, h) => {
      let m = 0, m2 = 0, n = 0;
      for (let y = y0 + 1; y < y0 + h - 1; y += 2) for (let x = x0 + 1; x < x0 + w - 1; x += 2) {
        const i = at(x, y), l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; m += l; m2 += l * l; n++;
      }
      return n ? Math.sqrt(Math.max(0, m2 / n - (m / n) ** 2)) : 0;
    };
    const pv = new Float32Array(W);
    for (let x = 1; x < W - 1; x++) { let n = 0; for (let y = 0; y < H; y++) if (diff(at(x - 1, y), at(x + 1, y)) > T) n++; pv[x] = n / H; }
    const cols = groups(pv, W, 0.7); // 진짜 칸 경계는 거의 끊김 없이 이어짐 (사진 속 옷·팔 선은 0.7 아래)
    let cand = [];
    for (let ci = 0; ci < cols.length - 1; ci++) {
      const x0 = cols[ci][1] + 1, x1 = cols[ci + 1][0] - 1, w = x1 - x0 + 1;
      if (w < W * 0.12) continue;
      const ph = new Float32Array(H);
      for (let y = 1; y < H - 1; y++) { let n = 0; for (let x = x0 + 1; x < x1; x++) if (diff(at(x, y - 1), at(x, y + 1)) > T) n++; ph[y] = n / Math.max(1, w - 2); }
      const rows = groups(ph, H, 0.85);
      for (let ri = 0; ri < rows.length - 1; ri++) {
        const realTop = ri > 0, realBot = ri + 1 < rows.length - 1;
        const y0 = rows[ri][1] + 1, y1 = rows[ri + 1][0] - 1, h = y1 - y0 + 1;
        if (!realTop || !realBot || h < H * 0.06) continue; // 위아래가 진짜 경계선으로 막힌 칸만
        const asp = w / h;
        if (asp < 0.45 || asp > 2.4 || lumStd(x0, y0, w, h) < 16) continue;
        cand.push({ x: x0, y: y0, w, h, col: ci });
      }
    }
    if (cand.length < 2) return null;
    const med = (arr) => arr.slice().sort((a, b) => a - b)[arr.length >> 1];
    const mw = med(cand.map((f) => f.w)), mh = med(cand.map((f) => f.h));
    cand = cand.filter((f) => Math.abs(f.w - mw) <= 0.25 * mw && Math.abs(f.h - mh) <= 0.25 * mh);
    if (cand.length < 2) return null;
    // 열별로 묶고, 첫 열과 똑같은 열(같은 띠 두 번 인쇄)은 뺌
    const byCol = [];
    cand.forEach((f) => { let g = byCol.find((x) => x[0].col === f.col); if (!g) byCol.push((g = [])); g.push(f); });
    const thumb = (f) => { const q = document.createElement("canvas"); q.width = q.height = 12; const qx = q.getContext("2d", { willReadFrequently: true }); qx.drawImage(t, f.x, f.y, f.w, f.h, 0, 0, 12, 12); return qx.getImageData(0, 0, 12, 12).data; };
    const same = (a, b) => { const A = thumb(a), B = thumb(b); let s = 0; for (let i = 0; i < A.length; i += 4) s += Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]); return s / (A.length / 4) / 3 < 14; };
    const keep = [byCol[0]];
    byCol.slice(1).forEach((g) => { if (!(g.length === byCol[0].length && g.every((f, i) => same(f, byCol[0][i])))) keep.push(g); });
    const colMajor = keep.every((g) => g.length >= 3); // 세로 띠는 열 순서대로, 2×2 같은 판은 줄 순서대로
    let out = keep.flat();
    if (!colMajor) out.sort((a, b) => (Math.abs(a.y - b.y) < mh * 0.3 ? a.x - b.x : a.y - b.y));
    if (out.length < 2) return null;
    const s = c.width / W;
    return out.slice(0, 8).map((f) => ({ x: Math.round(f.x * s), y: Math.round(f.y * s), w: Math.round(f.w * s), h: Math.round(f.h * s), col: keep.indexOf(keep.find((g) => g.includes(f))) }));
  }
  // 네컷 띠의 칸 찾기: 가로로 한 가지 색인 줄(테두리·여백)을 경계로 보고, 내용이 있는 구간이 딱 4개면 그 구간을 씀
  function stripRects(c) {
    const sw = 80, sh = Math.round((c.height / c.width) * sw);
    const t = document.createElement("canvas"); t.width = sw; t.height = sh;
    const tx = t.getContext("2d"); tx.drawImage(c, 0, 0, sw, sh);
    const d = tx.getImageData(0, 0, sw, sh).data;
    const blank = [];
    for (let y = 0; y < sh; y++) {
      let m = 0, m2 = 0;
      for (let x = 2; x < sw - 2; x++) { const i = (y * sw + x) * 4, l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; m += l; m2 += l * l; }
      const n = sw - 4, sd = Math.sqrt(Math.max(0, m2 / n - (m / n) ** 2));
      blank.push(sd < 10);
    }
    const segs = []; let st = -1;
    for (let y = 0; y <= sh; y++) {
      const b = y === sh || blank[y];
      if (!b && st < 0) st = y;
      if (b && st >= 0) { if (y - st >= sh * 0.1) segs.push([st, y]); st = -1; }
    }
    if (segs.length !== 4) return null;
    const k = c.height / sh;
    return segs.map(([a, b]) => ({ x: 0, y: Math.round(a * k), w: c.width, h: Math.round((b - a) * k) }));
  }
  function hashLm(list) {
    let h = 7;
    list.forEach((lm) => lm.forEach((q, i) => { if (i % 3 === 0) h = (h * 31 + Math.round(q.x * 997 + q.y * 991)) >>> 0; }));
    return h;
  }

  async function analyze(c, mode) {
    $("#score-result").hidden = true;
    status("🧪 AI 연구원이 포즈를 분석하는 중… (처음 한 번은 분석기를 내려받느라 몇 초 걸려요)");
    $("#drop").classList.add("busy");
    let lmk;
    try { lmk = await getLandmarker(); }
    catch (e) { $("#drop").classList.remove("busy"); status("분석기를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 올려 주세요.", true); return; }
    const rects = frameRects(c, mode);
    const frames = rects.map((r) => {
      // 작은 칸은 키워서 분석 (부스 사진 한 칸이 작으면 사람을 놓침). 좌표는 0~1 비율이라 크기와 무관
      const up = Math.max(1, Math.min(4, 640 / Math.max(r.w, r.h)));
      const fc = document.createElement("canvas");
      fc.width = Math.round(r.w * up); fc.height = Math.round(r.h * up);
      fc.getContext("2d").drawImage(c, r.x, r.y, r.w, r.h, 0, 0, fc.width, fc.height);
      const vis = (p) => (p.visibility == null ? 1 : p.visibility);
      const visOf = (lm) => avg([0, 11, 12, 13, 14, 15, 16].map((i) => vis(lm[i])));
      // (x0, w) 비율 구간만 잘라서 찾고, 좌표를 칸 전체 기준으로 되돌림
      const detectIn = (x0, w) => {
        let src = fc;
        if (x0 > 0 || w < 1) {
          src = document.createElement("canvas");
          src.width = Math.round(fc.width * w); src.height = fc.height;
          src.getContext("2d").drawImage(fc, Math.round(fc.width * x0), 0, src.width, fc.height, 0, 0, src.width, fc.height);
        }
        let res;
        try { res = lmk.detect(src); } catch (e) { res = { landmarks: [] }; }
        const cutL = x0 > 0 ? x0 + 0.06 : -1, cutR = x0 + w < 1 ? x0 + w - 0.06 : 2; // 잘린 가장자리에 걸친 얼굴은 반쪽짜리라 버림
        return (res.landmarks || [])
          .filter((lm) => avg([0, 11, 12].map((i) => vis(lm[i]))) > 0.45)
          .map((lm) => (x0 > 0 || w < 1 ? lm.map((q) => ({ ...q, x: x0 + q.x * w })) : lm))
          .filter((lm) => lm[0].x > cutL && lm[0].x < cutR)
          // 반쪽 화면에선 손·팔을 사람으로 착각할 때가 있어서, 어깨가 너무 좁은(옆모습 아닌 가짜) 사람은 버림
          .filter((lm) => !(x0 > 0 || w < 1) || (Math.abs(lm[11].x - lm[12].x) * r.w >= 0.12 * r.w && lm[0].y < (lm[11].y + lm[12].y) / 2));
      };
      // 같은 사람을 두 번 찾은 경우(어깨·코 위치가 거의 같음) 하나만 남김
      const uniqOf = (list, minSep = 0) => {
        const u = [];
        list.slice().sort((a, b) => visOf(b) - visOf(a)).forEach((lm) => {
          const f = personFeatures(lm, r.w, r.h);
          if (!u.some((x) => dist(x.f.shC, f.shC) < 0.6 * Math.min(x.f.sw, f.sw) || dist(x.f.nose, f.nose) < Math.max(0.35 * Math.min(x.f.sw, f.sw), minSep * r.w))) u.push({ lm, f });
        });
        return u;
      };
      let uniq = uniqOf(detectIn(0, 1));
      // 꼭 붙어 찍은 두 사람은 한 사람으로 합쳐 보일 때가 많아서, 한 명 이하면 왼쪽·오른쪽 반을 따로 다시 봄
      // (이용자가 둘 이상이라고 골랐으면 사진 비율과 상관없이 시도)
      if ((want ? uniq.length < want : uniq.length <= 1) && (want >= 2 || r.w > r.h * 0.6)) {
        for (const [a, w] of [[0.38, 0.62], [0.5, 0.5]]) {
          const halves = uniqOf([...detectIn(0, w), ...detectIn(a, w)], 0.2);
          if (halves.length > uniq.length) uniq = halves;
          if (uniq.length >= Math.max(2, want)) break;
        }
      }
      // 셋 이상이라고 골랐는데 덜 찾았으면 세 조각으로 나눠 다시 봄
      if (want >= 3 && uniq.length < 3) {
        const thirds = uniqOf([...detectIn(0, 0.45), ...detectIn(0.275, 0.45), ...detectIn(0.55, 0.45)], 0.15);
        if (thirds.length > uniq.length) uniq = thirds;
      }
      // 고른 인원보다 많이 찾았으면 크게 찍힌(어깨가 넓은) 사람부터 남김. 셋 이상은 최대 4명
      if (want && uniq.length > (want >= 3 ? 4 : want)) {
        uniq = uniq.slice().sort((a, b) => b.f.sw - a.f.sw).slice(0, want >= 3 ? 4 : want).sort((a, b) => a.f.nose.x - b.f.nose.x);
      }
      const lms = uniq.map((u) => u.lm);
      const people = uniq.map((u) => u.f);
      const fr = frameScore(people, r.w, r.h, hashLm(lms));
      fr.rect = r; fr.lms = lms;
      return fr;
    });
    $("#drop").classList.remove("busy");
    status("");
    showResult(c, mode, frames);
  }

  function showResult(c, mode, frames) {
    const scored = frames.filter((f) => f.score != null);
    let score, type, sub, n, bestIdx = 0;
    if (!scored.length) { score = null; type = "none"; sub = null; n = 0; }
    else if (frames.length === 1) { score = frames[0].score; type = frames[0].type; sub = frames[0].sub; n = frames[0].n; }
    else {
      bestIdx = frames.indexOf(scored.reduce((a, b) => (b.score > a.score ? b : a)));
      const best = frames[bestIdx];
      const variety = new Set(scored.map((f) => f.type)).size;
      const mean = avg(frames.map((f) => (f.score == null ? 60 : f.score)));
      score = clamp(Math.round(mean * 0.7 + best.score * 0.3 + (variety >= 3 ? 3 : 0)), 60, 99);
      type = best.type; n = best.n;
      sub = best.sub.map(([k], i) => [k, avg(scored.map((f) => (f.sub[i] ? f.sub[i][1] : 0)))]);
    }
    // 자동으로 센 인원: 칸마다 찾은 인원 중 가장 많이 나온 값(같으면 큰 값)
    const counts = scored.map((f) => f.n).filter(Boolean);
    const freq = (v) => counts.filter((x) => x === v).length;
    const found = counts.length ? counts.slice().sort((a, b) => freq(b) - freq(a) || b - a)[0] : 0;
    if (!want) { autoCount = found; autoChipLabel(); }
    const T = TYPES[type];
    const seed = scored.length ? hashLm(scored[0].lms) : 0;
    const desc = T.d[seed % T.d.length];
    lastResult = { score, type, n, mode, sub };
    drawOverlay(c, frames, mode);
    $("#res-emoji").textContent = T.e;
    $("#res-score").innerHTML = score == null ? "?<small>점</small>" : `${score}<small>점</small>`;
    $("#res-type").textContent = T.name;
    $("#res-band").textContent = score == null ? "사람이 보이는 사진으로 다시 해 볼까요?" : BAND.find((b) => score >= b[0])[1];
    $("#res-desc").textContent = desc;
    const wantLabel = { 1: "혼자", 2: "둘이", 3: "셋 이상" }[want];
    $("#res-people").textContent = (want ? `${wantLabel} 찍은 사진 · AI가 찾은 사람 ${found}명` : n ? `찾은 사람 ${found || n}명` : "") + (n && frames.length > 1 ? ` · 네컷 ${frames.length}칸 분석` : "");
    if (want && found < Math.min(want, 3) && score != null) status(`AI가 ${found}명만 찾았어요. 찾은 사람만 보고 채점했어요. (서로 많이 겹치거나 얼굴이 가려지면 놓칠 수 있어요)`);
    // 세부 점수
    $("#res-sub").innerHTML = sub ? sub.map(([k, v]) => `<div class="bar"><span>${k}</span><i><b style="width:${Math.round(v)}%"></b></i><em>${Math.round(v)}</em></div>`).join("") : "";
    // 컷별 점수
    const cutsEl = $("#res-cuts");
    if (frames.length > 1) {
      cutsEl.hidden = false;
      cutsEl.innerHTML = frames.map((f, i) => `<div class="mini${i === bestIdx && f.score != null ? " best" : ""}"><b>CUT ${i + 1}</b><span>${f.score == null ? "?" : f.score + "점"}</span><em>${TYPES[f.type].e} ${TYPES[f.type].name.replace(/ 컷$/, "")}</em></div>`).join("");
    } else cutsEl.hidden = true;
    // 추천 포즈
    const tipBox = $("#res-tip");
    if (sub) {
      const low = sub.slice().sort((a, b) => a[1] - b[1])[0][0];
      const [tipText, recMap] = TIPS[low];
      const rec = byId(recMap[clamp(want || n, 1, 3)]);
      tipBox.innerHTML = `<div class="tip-art">${renderPose(rec, { bg: BG[1] })}</div><div><b>다음 컷엔 이 포즈 어때요?</b><p>${esc(tipText)}</p><p class="tip-name">추천: ${esc(rec.name)} — ${esc(rec.how)}</p><button type="button" class="btn sm" id="tip-use">이 포즈로 네컷 뽑기</button></div>`;
      $("#tip-use").addEventListener("click", () => usePose(rec));
      tipBox.hidden = false;
    } else tipBox.hidden = true;
    $("#score-result").hidden = false;
    $("#score-result").scrollIntoView({ behavior: "smooth", block: "start" });
    track("pose_score", { score: score == null ? -1 : score, type, mode, people: n, picked: want || 0 });
  }

  const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [0, 11], [0, 12]];
  function drawOverlay(c, frames, mode) {
    const cv = $("#res-canvas");
    const maxW = 900;
    const k = Math.min(1, maxW / c.width);
    cv.width = Math.round(c.width * k); cv.height = Math.round(c.height * k);
    const ctx = cv.getContext("2d");
    ctx.drawImage(c, 0, 0, cv.width, cv.height);
    ctx.fillStyle = "rgba(6, 20, 43, 0.28)"; ctx.fillRect(0, 0, cv.width, cv.height);
    const lw = Math.max(2.5, cv.width / 170);
    frames.forEach((f, fi) => {
      const r = f.rect;
      const tx = (x) => (r.x + x * r.w) * k, ty = (y) => (r.y + y * r.h) * k;
      ctx.save(); ctx.beginPath(); ctx.rect(r.x * k, r.y * k, r.w * k, r.h * k); ctx.clip(); // 선이 옆 컷으로 넘어가지 않게
      f.lms.forEach((lm, pi) => {
        const col = ["#5ae4ff", "#ff7ab8", "#ffd23c", "#4ff0b0"][pi % 4];
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = "round"; ctx.shadowColor = col; ctx.shadowBlur = lw * 2.5;
        BONES.forEach(([a, b]) => {
          const A = lm[a], B = lm[b];
          if ((A.visibility ?? 1) < 0.4 || (B.visibility ?? 1) < 0.4) return;
          ctx.beginPath(); ctx.moveTo(tx(A.x), ty(A.y)); ctx.lineTo(tx(B.x), ty(B.y)); ctx.stroke();
        });
        ctx.shadowBlur = 0; ctx.fillStyle = "#fff";
        [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].forEach((i) => {
          const q = lm[i];
          if ((q.visibility ?? 1) < 0.4) return;
          ctx.beginPath(); ctx.arc(tx(q.x), ty(q.y), lw * 1.1, 0, Math.PI * 2); ctx.fill();
        });
      });
      ctx.restore();
      if (frames.length > 1) {
        ctx.setLineDash([lw * 3, lw * 2]); ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = Math.max(1.5, lw / 2);
        ctx.strokeRect(r.x * k + 2, r.y * k + 2, r.w * k - 4, r.h * k - 4); ctx.setLineDash([]);
        const label = `CUT ${fi + 1} · ${f.score == null ? "?" : f.score + "점"}`;
        ctx.font = `800 ${Math.round(Math.max(13, cv.width / 30))}px ${PF}`;
        const tw = ctx.measureText(label).width + 16, th = Math.max(13, cv.width / 30) + 12;
        ctx.fillStyle = "rgba(6, 20, 43, 0.75)"; rr(ctx, r.x * k + 8, r.y * k + 8, tw, th, th / 2); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(label, r.x * k + 16, r.y * k + 8 + th / 2); ctx.textBaseline = "alphabetic";
      }
    });
  }

  $("#score-again").addEventListener("click", () => { $("#score-result").hidden = true; fileIn.click(); });
  $("#score-share").addEventListener("click", (e) => {
    if (!lastResult) return;
    const { score, type } = lastResult;
    const url = SITE + "?" + new URLSearchParams({ tab: "score", s: score == null ? "" : score, k: type });
    const text = score == null ? "AI가 내 사진에서 사람을 못 찾음 ㅋㅋ 너도 AI 포즈 채점받아 봐" : `AI가 채점한 내 네컷 포즈 ${score}점 나옴 ㅋㅋ '${TYPES[type].name}'이래. 너도 채점받아 봐 📸`;
    shareOrCopy(e.currentTarget, "내 포즈 몇 점?", text, url);
  });
  $("#score-save").addEventListener("click", (e) => saveScore(e.currentTarget));

  async function saveScore(btn) {
    if (!lastResult) return;
    await fontsReady();
    const withPhoto = $("#with-photo").checked;
    const Wd = 1080, Hc = 1350;
    const c = document.createElement("canvas"); c.width = Wd; c.height = Hc;
    const ctx = c.getContext("2d");
    const grd = ctx.createLinearGradient(0, 0, Wd, Hc);
    grd.addColorStop(0, "#5ab8ff"); grd.addColorStop(1, "#f0609a");
    ctx.fillStyle = grd; ctx.fillRect(0, 0, Wd, Hc);
    ctx.fillStyle = "#fff"; rr(ctx, 50, 50, Wd - 100, Hc - 100, 44); ctx.fill();
    ctx.textAlign = "center"; ctx.fillStyle = "#1d6fdc"; ctx.font = `800 28px ${PF}`;
    ctx.fillText("왓바랩 · AI 네컷 포즈 점수", Wd / 2, 118);
    let y = 150;
    if (withPhoto) {
      const src = $("#res-canvas");
      const boxW = Wd - 180, boxH = 560;
      const k = Math.min(boxW / src.width, boxH / src.height);
      const w = src.width * k, h = src.height * k;
      ctx.save(); rr(ctx, (Wd - w) / 2, y, w, h, 26); ctx.clip(); ctx.drawImage(src, (Wd - w) / 2, y, w, h); ctx.restore();
      y += h + 30;
    } else {
      ctx.font = "200px sans-serif"; ctx.fillText($("#res-emoji").textContent, Wd / 2, y + 220); y += 290;
    }
    const { score, type } = lastResult;
    ctx.fillStyle = "#14223d"; ctx.font = "150px Jua";
    ctx.fillText(score == null ? "?점" : `${score}점`, Wd / 2, y + 130); y += 175;
    ctx.fillStyle = "#f0609a"; ctx.font = "54px Jua";
    ctx.fillText(`${TYPES[type].e} ${TYPES[type].name}`, Wd / 2, y + 30); y += 80;
    ctx.fillStyle = "#3b4a68"; ctx.font = `600 30px ${PF}`;
    const lines = wrapText(ctx, $("#res-desc").textContent, Wd - 220);
    const sub = lastResult.sub || [];
    const barsH = sub.length ? sub.length * 46 + 30 : 0;
    const maxLines = Math.max(2, Math.floor((Hc - 150 - y - barsH) / 44));
    const shown = lines.slice(0, maxLines);
    shown.forEach((ln, i) => ctx.fillText(ln, Wd / 2, y + i * 44));
    y += shown.length * 44 + 24;
    if (sub.length && y + barsH < Hc - 120) {
      sub.forEach(([k, v], i) => {
        const by = y + i * 46;
        ctx.textAlign = "left"; ctx.fillStyle = "#14223d"; ctx.font = `800 26px ${PF}`; ctx.fillText(k, 170, by + 9);
        ctx.fillStyle = "#e1f0ff"; rr(ctx, 280, by - 10, 560, 22, 11); ctx.fill();
        const g2 = ctx.createLinearGradient(280, 0, 840, 0); g2.addColorStop(0, "#5ab8ff"); g2.addColorStop(1, "#ec5f8f");
        ctx.fillStyle = g2; rr(ctx, 280, by - 10, Math.max(22, 560 * v / 100), 22, 11); ctx.fill();
        ctx.textAlign = "right"; ctx.fillStyle = "#526384"; ctx.font = `800 24px ${PF}`; ctx.fillText(String(Math.round(v)), 910, by + 9);
      });
      ctx.textAlign = "center";
    }
    ctx.fillStyle = "#526384"; ctx.font = `700 26px ${PF}`;
    ctx.fillText("whatvibelab.com/pose", Wd / 2, Hc - 82);
    download(c, `포즈점수_${score == null ? "확인불가" : score}점.png`, btn);
    track("pose_save", { kind: "score" });
  }

  // 점검용 (콘솔에서 채점식 확인)
  window.WVL_POSE_SCORE = { personFeatures, frameScore, TYPES, findFrames, analyze: (c, m) => analyze(c, m || "single") };

  /* ---------------- 처음 열 때 ---------------- */
  const qs = new URLSearchParams(location.search);
  syncMoodChips();
  if (qs.get("p")) {
    const n = clamp(Number(qs.get("n")) || 1, 1, 3);
    const ids = qs.get("p").split(",").map(byId).filter((p) => p && p.n === n).slice(0, 4);
    if (ids.length) {
      state.n = n;
      $$("#people-chips .chip").forEach((x) => x.setAttribute("aria-pressed", String(Number(x.dataset.v) === n)));
      syncMoodChips();
      state.cuts = ids;
      while (state.cuts.length < 4) { const rest = pool(n, "all").filter((p) => !state.cuts.includes(p)); if (!rest.length) break; state.cuts.push(rest[0]); }
      renderStrip();
    }
  }
  if (qs.get("tab") === "score" || location.hash === "#score") {
    showTab("score");
    const k = qs.get("k"), s = Number(qs.get("s"));
    if (k && TYPES[k]) {
      const fb = $("#friend");
      fb.hidden = false;
      fb.innerHTML = `<b>친구의 포즈 점수</b><span class="fs">${s >= 35 && s <= 99 ? s + "점" : "?점"}</span><span>${TYPES[k].e} ${esc(TYPES[k].name)}</span><small>나는 몇 점일까? 아래에 사진을 올려 보세요.</small>`;
    }
  }

  /* ---------------- 낮/밤 ---------------- */
  const tb = $("#theme-btn");
  const syncTb = () => (tb.textContent = document.documentElement.dataset.theme === "dark" ? "☀️" : "🌙");
  syncTb();
  tb.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("wvl-theme", next); } catch (e) {}
    syncTb();
  });
})();
