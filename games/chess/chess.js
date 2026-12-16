/* 왓바랩 체스 — 화면 (planning/dev.md #93). 규칙·컴퓨터 = chess-engine.js(가능하면 Web Worker), 공용 = game-common.js·game-rank.js.
 * 흐름은 장기와 같다: 설정(phase "setup", 판 미리 보기) → ▶ 대국 시작(phase "play") → 끝나면 결과 창. */
(function () {
  "use strict";
  const E = window.ChessEngine, W = window.WVLGame;
  const $ = (s) => document.querySelector(s);
  const NS = "http://www.w3.org/2000/svg";
  const S = 64, M = 26, SIZE = 8 * S + 2 * M;
  // 기물 글자: 백·흑 모두 '채운 모양' 글리프를 쓰고 색으로 구분(글꼴마다 속 빈 모양이 들쭉날쭉해서). ︎ = 그림 글자(이모지)로 바뀌지 않게
  const GLYPH = { 1: "♟︎", 2: "♞︎", 3: "♝︎", 4: "♜︎", 5: "♛︎", 6: "♚︎" };
  const NAME = { 1: "폰", 2: "나이트", 3: "비숍", 4: "룩", 5: "퀸", 6: "킹" };
  const PTS = { 1: 1, 2: 3, 3: 3, 4: 5, 5: 9, 6: 0 };
  const LV = window.WVLLevels, LEVEL_NAME = LV.name; // 난이도 이름·순서 = game-rank.js
  const SIDE_NAME = { 1: "백", "-1": "흑" };
  const STORE = "wvl-chess", STATS = "wvl-chess-stats";
  const tak = () => W.tak({ tone: 1500, thump: 210 });

  // ---------- 상태 ----------
  const opt = { player: 1, level: LV.def };
  let g = null; // { player, level, moves: [], over, undos, hints, startedAt, endMs }
  let pos, seen, caps, lastMove = -1;
  let sel = -1, targets = [], thinking = false, reqId = 0, phase = "setup";

  // ---------- 판 ----------
  const svg = $("#board");
  svg.setAttribute("viewBox", `0 0 ${SIZE} ${SIZE}`);
  const mk = (tag, attrs, parent) => { const el = document.createElementNS(NS, tag); for (const k in attrs) el.setAttribute(k, attrs[k]); if (parent) parent.appendChild(el); return el; };
  const layer = (cls) => mk("g", { class: cls }, svg);
  const gridL = layer("grid"), markL = layer("marks"), pieceL = layer("pieces"), dotL = layer("dots");
  const flip = () => g && g.player < 0;
  function xy(s) {
    let r = E.row(s), c = E.col(s);
    if (flip()) { r = 7 - r; c = 7 - c; }
    return [M + c * S + S / 2, M + r * S + S / 2];
  }
  function drawGrid() {
    gridL.innerHTML = "";
    mk("rect", { x: 3, y: 3, width: SIZE - 6, height: SIZE - 6, rx: 14, class: "frame" }, gridL);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) mk("rect", { x: M + c * S, y: M + r * S, width: S, height: S, class: (r + c) % 2 ? "sq dk" : "sq lt" }, gridL);
    const files = "abcdefgh";
    for (let i = 0; i < 8; i++) {
      const f = flip() ? files[7 - i] : files[i], rk = flip() ? i + 1 : 8 - i;
      mk("text", { x: M + i * S + S / 2, y: SIZE - 8, class: "coord", "text-anchor": "middle" }, gridL).textContent = f;
      mk("text", { x: 13, y: M + i * S + S / 2 + 4, class: "coord", "text-anchor": "middle" }, gridL).textContent = rk;
    }
  }
  let pieceEls = new Array(64).fill(null);
  function makePiece(s, p) {
    const king = Math.abs(p) === E.K;
    const el = mk("g", { class: `pc ${p > 0 ? "w" : "b"}${king ? " k" : ""}` });
    if (king) mk("circle", { cx: 0, cy: 1, r: 28.5, class: "kring" }, el); // 킹은 금색 고리로 퀸과 한눈에 구분
    const tx = mk("text", { x: 0, y: 3, "text-anchor": "middle", "dominant-baseline": "central" }, el);
    tx.textContent = GLYPH[Math.abs(p)];
    const [x, y] = xy(s);
    el.style.transform = `translate(${x}px, ${y}px)`;
    pieceL.appendChild(el);
    return el;
  }
  function renderAll() {
    pieceL.innerHTML = "";
    pieceEls = new Array(64).fill(null);
    for (let s = 0; s < 64; s++) if (pos.b[s]) pieceEls[s] = makePiece(s, pos.b[s]);
    renderMarks();
  }
  const rectAt = (s, cls, parent) => { const [x, y] = xy(s); return mk("rect", { x: x - S / 2, y: y - S / 2, width: S, height: S, class: cls }, parent); };
  let hintMove = -1;
  function renderMarks() {
    markL.innerHTML = "";
    dotL.innerHTML = "";
    if (lastMove >= 0) { rectAt(E.mFrom(lastMove), "last", markL); rectAt(E.mTo(lastMove), "last", markL); }
    if (hintMove >= 0) { rectAt(E.mFrom(hintMove), "hintsq", markL); rectAt(E.mTo(hintMove), "hintsq", markL); }
    if (g && !g.over && E.inCheck(pos)) {
      for (let s = 0; s < 64; s++) if (pos.b[s] === E.K * pos.side) { const [x, y] = xy(s); mk("circle", { cx: x, cy: y, r: 29, class: "check" }, markL); }
    }
    if (sel >= 0) {
      rectAt(sel, "selsq", markL);
      for (const t of new Set(targets.map(E.mTo))) {
        const [x, y] = xy(t);
        const isCap = pos.b[t] || (Math.abs(pos.b[sel]) === E.P && E.col(t) !== E.col(sel));
        if (isCap) mk("circle", { cx: x, cy: y, r: 28, class: "hit" }, dotL);
        else mk("circle", { cx: x, cy: y, r: 10, class: "dot" }, dotL);
      }
    }
  }

  // ---------- 이동 애니메이션: 장기처럼 집어 들고 지나가는 칸을 한 칸씩 짚으며("탁") 내려놓는다. 나이트는 한 번에 뛰어넘는다 ----------
  let animUntil = 0;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function movePath(f, t, jump) {
    if (jump) return [f, t];
    const dr = E.row(t) - E.row(f), dc = E.col(t) - E.col(f);
    const n = Math.max(Math.abs(dr), Math.abs(dc)), sr = Math.sign(dr), sc = Math.sign(dc);
    const path = [f];
    for (let k = 1; k <= n; k++) path.push((E.row(f) + sr * k) * 8 + E.col(f) + sc * k);
    return path;
  }
  function moveAnim(el, f, t, jump, delay) {
    pieceL.appendChild(el);
    const pts = movePath(f, t, jump).map(xy);
    const end = pts[pts.length - 1];
    el.style.transform = `translate(${end[0]}px, ${end[1]}px)`;
    if (reduceMotion || !el.animate) return { dur: 0, taps: [0] };
    let total = 0;
    const segs = [];
    for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / S; segs.push(d); total += d; }
    const lift = jump ? 1.28 : 1.14, touch = 1.04;
    const unit = jump ? Math.min(110, 520 / total) : Math.min(140, 900 / total);
    const up = 100, down = 110, travel = Math.max(jump ? 260 : 140, total * unit), dur = up + travel + down;
    const tf = (p, sc) => `translate(${p[0]}px, ${p[1]}px) scale(${sc})`;
    const frames = [{ transform: tf(pts[0], 1), offset: 0 }, { transform: tf(pts[0], lift), offset: up / dur, easing: "ease-out" }];
    const taps = [];
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const t0 = up + (travel * acc) / total;
      acc += segs[i - 1];
      const t1 = up + (travel * acc) / total, a = pts[i - 1], b = pts[i], last = i === pts.length - 1;
      frames.push({ transform: tf([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], jump ? lift + 0.16 : lift), offset: ((t0 + t1) / 2) / dur, easing: "ease-in" });
      frames.push({ transform: tf(b, last ? lift : touch), offset: t1 / dur, easing: "ease-out" });
      if (!last) taps.push(t1);
    }
    frames.push({ transform: tf(end, 1), offset: 1 });
    el.animate(frames, { duration: dur, easing: "linear", delay: delay || 0, fill: "backwards" });
    taps.push(dur - 20);
    return { dur: dur + (delay || 0), taps: taps.map((x) => x + (delay || 0)) };
  }

  // ---------- 대국 진행 ----------
  const pack = (p) => ({ b: Array.from(p.b), side: p.side, castle: p.castle, ep: p.ep, half: p.half });
  function replay() {
    pos = E.initial();
    seen = {};
    seen[E.key(pos)] = 1;
    caps = [];
    lastMove = -1;
    for (const m of g.moves) {
      const np = E.make(pos, m);
      if (np.cap) caps.push(np.cap);
      pos = np;
      lastMove = m;
      const k = E.key(pos);
      seen[k] = (seen[k] || 0) + 1;
    }
  }
  function save() { W.store.set(STORE, { opt, g: phase === "play" ? g : null }); }
  function draft() { return { player: opt.player, level: opt.level, moves: [], over: null, undos: 0, hints: 0 }; }
  function setPhase(p) {
    phase = p;
    document.body.classList.toggle("phase-setup", p === "setup");
    $("#setup").hidden = p !== "setup";
    if (rankUI) requestAnimationFrame(rankUI.place);
  }
  function reset() { reqId++; thinking = false; pending = null; sel = -1; targets = []; hintMove = -1; hidePromo(); }
  function enterSetup() {
    reset();
    setPhase("setup");
    g = draft();
    replay(); drawGrid(); renderAll(); hideResult(); save(); renderStatus();
  }
  function refreshPreview() {
    if (phase !== "setup") return;
    g = draft();
    replay(); drawGrid(); renderAll(); renderStatus();
  }
  function newGame() {
    reset();
    setPhase("play");
    g = draft();
    g.startedAt = Date.now(); // 타임어택: 시작부터 체크메이트까지 실제 시간
    replay(); drawGrid(); renderAll(); hideResult(); save(); renderStatus();
    W.track("chess_start", { level: g.level, side: g.player > 0 ? "white" : "black" });
    if (pos.side !== g.player) aiMove();
  }

  function play(m) {
    const f = E.mFrom(m), t = E.mTo(m), kind = Math.abs(pos.b[f]);
    const np = E.make(pos, m);
    const capSq = np.epCap >= 0 ? np.epCap : t;
    const capEl = np.cap ? pieceEls[capSq] : null;
    if (np.cap) caps.push(np.cap);
    const el = pieceEls[f];
    pieceEls[f] = null;
    pieceEls[capSq] = null;
    pieceEls[t] = el;
    pos = np;
    g.moves.push(m);
    lastMove = m;
    hintMove = -1;
    const k = E.key(pos);
    seen[k] = (seen[k] || 0) + 1;
    let a = el ? moveAnim(el, f, t, kind === E.N) : { dur: 0, taps: [0] };
    if (np.rook) { // 캐슬링: 킹이 내려앉은 뒤 룩이 건너온다
      const rEl = pieceEls[np.rook[0]];
      pieceEls[np.rook[0]] = null;
      pieceEls[np.rook[1]] = rEl;
      if (rEl) { const r2 = moveAnim(rEl, np.rook[0], np.rook[1], false, a.dur); a = { dur: r2.dur, taps: a.taps.concat(r2.taps) }; }
    }
    if (E.mPromo(m) && el) setTimeout(() => { el.querySelector("text").textContent = GLYPH[E.mPromo(m)]; }, Math.max(0, a.dur - 100));
    animUntil = Date.now() + a.dur;
    if (capEl) setTimeout(() => { capEl.classList.add("gone"); setTimeout(() => capEl.remove(), 260); }, Math.max(0, a.dur - 60));
    a.taps.forEach((ms) => setTimeout(tak, Math.max(0, ms)));
    sel = -1; targets = [];
    afterMove();
  }
  function afterMove() {
    const st = E.status(pos, seen);
    renderMarks();
    if (st.over) return finish(st.winner === 0 ? "draw" : st.winner === g.player ? "win" : "lose", st.reason);
    if (E.inCheck(pos)) W.toast(pos.side === g.player ? "체크! 킹을 지키세요" : "체크!");
    save();
    renderStatus();
    if (pos.side !== g.player) aiMove();
  }

  // ---------- 컴퓨터 ----------
  let worker = null, pending = null, thinkStart = 0;
  try {
    worker = new Worker("chess-engine.js?v=20");
    worker.onmessage = (e) => onThink(e.data);
    worker.onerror = () => { worker = null; if (pending) thinkHere(); };
  } catch (e) { worker = null; }
  function ask(level, kind) {
    pending = { id: ++reqId, pos: pack(pos), level, seen, kind };
    if (worker) worker.postMessage(pending); else thinkHere();
  }
  function thinkHere() {
    const job = pending;
    setTimeout(() => {
      if (!job || job.id !== reqId) return;
      const r = E.think(job.pos, job.level, job.seen);
      onThink({ id: job.id, move: r.move });
    }, 60);
  }
  function aiMove() {
    if (g.over) return;
    thinking = true;
    thinkStart = Date.now();
    renderStatus();
    ask(g.level, "move");
  }
  function onThink(res) {
    if (!pending || res.id !== reqId || g.over) return;
    const kind = pending.kind;
    pending = null;
    if (kind === "hint") {
      thinking = false;
      hintMove = res.move;
      renderMarks(); renderStatus();
      W.toast("💡 추천 수를 초록 칸으로 표시했어요");
      return;
    }
    const wait = Math.max(0, 450 - (Date.now() - thinkStart), animUntil - Date.now() + 180);
    const id = res.id;
    setTimeout(() => {
      if (id !== reqId || g.over) return;
      thinking = false;
      play(res.move);
    }, wait);
  }

  // ---------- 내 차례: 누르기 ----------
  function sqAt(evt) {
    const pt = svg.createSVGPoint();
    pt.x = evt.clientX; pt.y = evt.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    let c = Math.floor((p.x - M) / S), r = Math.floor((p.y - M) / S);
    if (c < 0 || c > 7 || r < 0 || r > 7) return -1;
    if (flip()) { r = 7 - r; c = 7 - c; }
    return r * 8 + c;
  }
  svg.addEventListener("click", (evt) => {
    if (phase !== "play" || !g || g.over || thinking || pos.side !== g.player || !$("#promo").hidden) return;
    const s = sqAt(evt);
    if (s < 0) return;
    const hits = sel >= 0 ? targets.filter((m) => E.mTo(m) === s) : [];
    if (hits.length === 1) return play(hits[0]);
    if (hits.length > 1) return showPromo(hits);
    const p = pos.b[s];
    if (p && (p > 0) === (g.player > 0)) {
      if (sel === s) { sel = -1; targets = []; }
      else {
        sel = s;
        targets = E.legalMoves(pos).filter((m) => E.mFrom(m) === s);
        if (!targets.length) W.toast(E.inCheck(pos) ? "체크를 먼저 막아야 해요" : "이 기물은 지금 움직일 수 없어요");
      }
    } else { sel = -1; targets = []; }
    renderMarks();
  });
  // 폰 승진: 퀸·룩·비숍·나이트 중 고르기
  function showPromo(ms) {
    const box = $("#promo"), row2 = box.querySelector(".promo-row");
    row2.innerHTML = "";
    for (const t of [E.Q, E.R, E.B, E.N]) {
      const m = ms.find((x) => E.mPromo(x) === t);
      if (m == null) continue;
      const b = document.createElement("button");
      b.type = "button";
      b.className = g.player > 0 ? "w" : "b";
      b.innerHTML = `<span>${GLYPH[t]}</span><small>${NAME[t]}</small>`;
      b.addEventListener("click", () => { hidePromo(); play(m); });
      row2.appendChild(b);
    }
    box.hidden = false;
  }
  function hidePromo() { $("#promo").hidden = true; }
  $("#promo-cancel").addEventListener("click", () => { hidePromo(); sel = -1; targets = []; renderMarks(); });

  // ---------- 버튼 ----------
  $("#btn-undo").addEventListener("click", () => {
    if (!g || g.over || thinking) return;
    const ms = g.moves.slice();
    // 내 마지막 수까지 되돌린다(컴퓨터 수가 뒤에 있으면 그것도)
    const firstMover = 1; // 체스는 늘 백이 먼저
    let removed = false;
    while (ms.length) {
      const mover = (ms.length - 1) % 2 === 0 ? firstMover : -firstMover;
      ms.pop();
      if (mover === g.player) { removed = true; break; }
    }
    if (!removed) return W.toast("아직 무를 수가 없어요");
    g.moves = ms;
    g.undos++;
    reset();
    replay(); renderAll(); save(); renderStatus();
    W.toast("한 수 물렀어요");
  });
  $("#btn-hint").addEventListener("click", () => {
    if (!g || g.over || thinking || pos.side !== g.player) return;
    g.hints++;
    thinking = true;
    thinkStart = Date.now();
    renderStatus();
    ask(LV.hint, "hint");
  });
  W.armButton($("#btn-resign"), "정말 기권?", () => true, () => {
    if (!g || g.over) return;
    reset();
    finish("lose", "resign");
  });
  W.armButton($("#btn-new"), "⚠️ 한 번 더 누르면 새 대국", () => !!(g && !g.over && g.moves.length), () => {
    enterSetup();
    $("#setup").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("#btn-start").addEventListener("click", () => {
    W.unlock();
    newGame();
    $("#game").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  function chips(id, key) {
    const box = $(id);
    const sync = () => box.querySelectorAll(".chip").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.v) === opt[key])));
    box.addEventListener("click", (e) => {
      const b = e.target.closest(".chip");
      if (!b) return;
      opt[key] = Number(b.dataset.v);
      sync(); save(); refreshPreview();
    });
    sync();
    return sync;
  }
  W.soundButton($("#btn-sound"));
  W.themeButton($("#theme-btn"));

  // ---------- 상태 표시 ----------
  const points = (sd) => { let v = 0; for (let s = 0; s < 64; s++) if (pos.b[s] && (pos.b[s] > 0) === (sd > 0)) v += PTS[Math.abs(pos.b[s])]; return v; };
  function renderStatus() {
    const me = g.player;
    if (phase === "setup") {
      $("#st-turn").textContent = "미리 보기 · 설정을 고르고 시작하세요";
      $("#st-turn").classList.remove("think");
      $("#st-info").textContent = `나: ${SIDE_NAME[me]}${me > 0 ? "(먼저 둠)" : ""} · 컴퓨터: ${LEVEL_NAME[g.level]}`;
      renderStats();
      return;
    }
    $("#st-turn").textContent = g.over ? "대국이 끝났어요"
      : thinking ? (pending && pending.kind === "hint" ? "추천 수를 찾는 중…" : `컴퓨터(${LEVEL_NAME[g.level]})가 생각 중…`)
      : pos.side === me ? `내 차례예요 · ${SIDE_NAME[me]}` : "컴퓨터 차례";
    $("#st-turn").classList.toggle("think", thinking);
    $("#st-moves").textContent = `${Math.ceil(g.moves.length / 2)}수`;
    $("#st-score").textContent = `백 ${points(1)} : ${points(-1)} 흑`;
    $("#st-info").textContent = `나: ${SIDE_NAME[me]}${me > 0 ? "(먼저 둠)" : ""} · 컴퓨터: ${LEVEL_NAME[g.level]}`;
    const fmt = (arr) => arr.sort((a, b) => Math.abs(b) - Math.abs(a)).map((p) => `<span class="cp ${p > 0 ? "w" : "b"}">${GLYPH[Math.abs(p)]}</span>`).join("");
    $("#cap-me").innerHTML = fmt(caps.filter((p) => (p > 0) !== (me > 0))) || '<span class="none">아직 없음</span>';
    $("#cap-ai").innerHTML = fmt(caps.filter((p) => (p > 0) === (me > 0))) || '<span class="none">아직 없음</span>';
    const busy = g.over || thinking;
    $("#btn-undo").disabled = busy || !g.moves.length;
    $("#btn-hint").disabled = busy || pos.side !== me;
    $("#btn-resign").disabled = !!g.over;
    $("#btn-new").classList.toggle("hot", !!g.over);
    renderStats();
  }
  function renderStats() {
    const s = W.store.get(STATS) || {};
    $("#stats").innerHTML = LV.order.map((lv) => {
      const r = s[lv] || { w: 0, l: 0, d: 0 };
      return `<span><b>${LEVEL_NAME[lv]}</b> ${r.w}승 ${r.d || 0}무 ${r.l}패</span>`;
    }).join("");
  }

  // ---------- 끝 ----------
  const WHY = {
    mate: (win) => (win ? "체크메이트로 이겼어요" : "체크메이트를 당했어요"),
    resign: () => "기권했어요",
    stalemate: () => "스테일메이트 — 둘 곳은 없지만 체크도 아니라서 비겼어요",
    material: () => "남은 기물로는 체크메이트를 할 수 없어 비겼어요",
    fifty: () => "50수 동안 잡거나 폰을 움직이지 않아 비겼어요",
    repeat: () => "같은 국면이 세 번 나와 비겼어요",
  };
  function finish(result, reason) {
    g.over = { result, reason };
    thinking = false;
    const s = W.store.get(STATS) || {};
    const r = s[g.level] || { w: 0, l: 0, d: 0 };
    if (result === "win") r.w++; else if (result === "draw") r.d = (r.d || 0) + 1; else r.l++;
    s[g.level] = r;
    W.store.set(STATS, s);
    if (g.startedAt) g.endMs = Date.now() - g.startedAt;
    submitRank();
    save(); renderMarks(); renderStatus(); showResult();
    W.track("chess_end", { result, reason, level: g.level, moves: g.moves.length, undos: g.undos, hints: g.hints });
  }
  function showResult() {
    const o = g.over, n = Math.ceil(g.moves.length / 2);
    const win = o.result === "win", draw = o.result === "draw";
    $("#res-emoji").textContent = win ? "🎉" : draw ? "🤝" : o.reason === "resign" ? "🏳️" : "😵";
    $("#res-title").textContent = win ? `${LEVEL_NAME[g.level]} 컴퓨터를 이겼어요!` : draw ? "비겼어요" : `${LEVEL_NAME[g.level]} 컴퓨터에게 졌어요`;
    const extra = [g.undos ? `무르기 ${g.undos}번` : "", g.hints ? `힌트 ${g.hints}번` : ""].filter(Boolean).join(" · ");
    $("#res-sub").textContent = `${WHY[o.reason](win)} · ${n}수${extra ? " · " + extra : ""}`;
    renderResRank();
    $("#res-up").hidden = !(win && LV.step(g.level, 1));
    $("#res-down").hidden = !(o.result === "lose" && LV.step(g.level, -1));
    $("#result").hidden = false;
  }
  function hideResult() { $("#result").hidden = true; }

  // ---------- 랭킹 (공용 game-rank.js) — 무르기·힌트를 쓴 판은 제외 ----------
  const R = window.WVLRank;
  const rankUI = R ? R.mountUI({ game: "chess", levelName: LEVEL_NAME, timeDesc: "체크메이트로 가장 빨리 이긴 기록이에요 (대국 시작부터, 무르기·힌트 없이). 사람마다 최고 기록 하나.", undoText: "무르기·힌트를 써서 이번 판은 랭킹에 안 올라가요", toast: W.toast }) : null;
  function submitRank() {
    if (!rankUI || g.over.result !== "win") return;
    if (g.hints) { g.rank = { state: "undo" }; return; }
    rankUI.submit(g, { ms: g.endMs, moves: Math.ceil(g.moves.length / 2), timed: g.over.reason === "mate" && !!g.endMs }, () => { save(); renderResRank(); });
  }
  function renderResRank() {
    const el = $("#res-rank");
    const ln = rankUI && g.over && g.over.result === "win" ? rankUI.line(g) : null;
    el.hidden = !ln;
    if (ln) { el.textContent = ln.text; el.classList.toggle("ok", ln.ok); }
  }
  setInterval(() => {
    if (!g) return;
    const ms = g.endMs != null ? g.endMs : g.startedAt && phase === "play" ? Date.now() - g.startedAt : 0;
    const s2 = Math.floor(ms / 1000);
    $("#st-time").textContent = `⏱️ ${Math.floor(s2 / 60)}:${String(s2 % 60).padStart(2, "0")}`;
  }, 500);

  $("#res-again").addEventListener("click", newGame);
  $("#res-up").addEventListener("click", () => { opt.level = LV.step(g.level, 1) || g.level; syncLevel(); newGame(); });
  $("#res-down").addEventListener("click", () => { opt.level = LV.step(g.level, -1) || g.level; syncLevel(); newGame(); });
  $("#res-close").addEventListener("click", hideResult);
  $("#res-setup").addEventListener("click", () => { enterSetup(); $("#setup").scrollIntoView({ behavior: "smooth", block: "start" }); });
  $("#res-share").addEventListener("click", async () => {
    const win = g.over && g.over.result === "win", n = Math.ceil(g.moves.length / 2);
    const text = win ? `왓바랩 체스 ${LEVEL_NAME[g.level]} 컴퓨터를 ${n}수 만에 체크메이트 😎 너도 이길 수 있음?` : `왓바랩 체스 ${LEVEL_NAME[g.level]} 컴퓨터 생각보다 세다… 너도 한 판 해 봐`;
    const url = "https://whatvibelab.com/games/chess/";
    W.track("chess_share", { result: g.over ? g.over.result : "", level: g.level });
    if (navigator.share) { try { await navigator.share({ text, url }); } catch (e) {} return; }
    try { await navigator.clipboard.writeText(text + " " + url); W.toast("링크를 복사했어요"); } catch (e) { W.toast(url); }
  });

  // ---------- 시작 ----------
  const saved = W.store.get(STORE);
  if (saved && saved.opt) Object.assign(opt, saved.opt);
  LV.fix(opt);
  chips("#side-chips", "player");
  const syncLevel = chips("#level-chips", "level");
  if (saved && saved.g && Array.isArray(saved.g.moves)) {
    g = saved.g;
    if (g.hints == null) g.hints = 0;
    try { replay(); setPhase("play"); } catch (e) { g = null; }
  }
  if (!g) enterSetup();
  else {
    drawGrid(); renderAll(); renderStatus();
    if (g.over) showResult();
    else if (pos.side !== g.player) aiMove();
  }

  // 디버그·검사용
  window.WVL_CHESS = { get state() { return { g, pos: pack(pos), thinking, phase }; }, play: (m) => play(m) };
})();
