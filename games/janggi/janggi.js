/* 왓바랩 장기 — 화면 (planning/dev.md #91). 규칙·컴퓨터 생각은 janggi-engine.js (가능하면 Web Worker 에서). */
(function () {
  "use strict";
  const J = window.JanggiEngine;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const track = (n, p) => { try { window.track && window.track(n, p); } catch (e) {} };
  const NS = "http://www.w3.org/2000/svg";

  const G = 60, M = 38, W = 8 * G + 2 * M, HGT = 9 * G + 2 * M;
  const LABEL = {
    ko: { 1: ["초", "한"], 2: "사", 3: "상", 4: "마", 5: "차", 6: "포", 7: ["졸", "병"] },
    hanja: { 1: ["楚", "漢"], 2: "士", 3: "象", 4: "馬", 5: "車", 6: "包", 7: ["卒", "兵"] },
  };
  const KO = { 1: "궁", 2: "사", 3: "상", 4: "마", 5: "차", 6: "포", 7: "졸" };
  const LEVEL_NAME = { 1: "입문", 2: "보통", 3: "고수" };
  const SIDE_NAME = { 1: "초", "-1": "한" };
  const MAX_PLY = 200; // 200수가 넘으면 점수로 판정 (한은 덤 1.5점)
  const STORE = "wvl-janggi", STATS = "wvl-janggi-stats";

  // ---------- 상태 ----------
  const opt = { player: 1, level: 2, setup: 0, hanja: true }; // 고른 설정 (다음 대국에 적용)
  let g = null; // 지금 대국: { player, level, cho, han, moves: [], over: null, undos }
  let board, side, caps; // moves 를 처음부터 다시 둬서 만든다
  let sel = -1, targets = [], thinking = false, reqId = 0, lastMove = -1;

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };

  // ---------- 착수 소리 "탁" (파일 없이 Web Audio 로 합성: 짧은 나무 딱 소리 + 낮은 울림) ----------
  let audio = null;
  let soundOn = store.get("wvl-game-sound") !== false;
  function unlockAudio() {
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
    } catch (e) { audio = null; }
  }
  // 소리는 한 종류. 칠 때마다 볼륨 0.9~1.1배, 피치 0.9~1.1배로 무작위 (woody 지정)
  function tak() {
    if (!soundOn || !audio || audio.state !== "running") return;
    try {
      const vol = 0.9 + Math.random() * 0.2, pitch = 0.9 + Math.random() * 0.2;
      const t = audio.currentTime + 0.005;
      const n = Math.floor(audio.sampleRate * 0.05);
      const buf = audio.createBuffer(1, n, audio.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 7);
      const src = audio.createBufferSource();
      src.buffer = buf;
      const bp = audio.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1800 * pitch;
      bp.Q.value = 1.6;
      const g1 = audio.createGain();
      g1.gain.value = 1.25 * vol;
      src.connect(bp).connect(g1).connect(audio.destination);
      src.start(t);
      const o = audio.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime(250 * pitch, t);
      o.frequency.exponentialRampToValueAtTime(80 * pitch, t + 0.09);
      const g2 = audio.createGain();
      g2.gain.setValueAtTime(0.45 * vol, t);
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      o.connect(g2).connect(audio.destination);
      o.start(t);
      o.stop(t + 0.13);
    } catch (e) {}
  }
  document.addEventListener("pointerdown", unlockAudio, { passive: true });

  // ---------- 판 그리기 ----------
  const svg = $("#board");
  svg.setAttribute("viewBox", `0 0 ${W} ${HGT}`);
  const layer = (cls) => { const el = document.createElementNS(NS, "g"); el.setAttribute("class", cls); svg.appendChild(el); return el; };
  const mk = (tag, attrs, parent) => {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  };
  const gridL = layer("grid"), markL = layer("marks"), pieceL = layer("pieces"), dotL = layer("dots");

  function pos(s) {
    let r = J.row(s), c = J.col(s);
    if (g && g.player < 0) { r = 9 - r; c = 8 - c; }
    return [M + c * G, M + r * G];
  }
  function drawGrid() {
    gridL.innerHTML = "";
    mk("rect", { x: 6, y: 6, width: W - 12, height: HGT - 12, rx: 14, class: "wood" }, gridL);
    for (let r = 0; r < 10; r++) mk("line", { x1: M, y1: M + r * G, x2: M + 8 * G, y2: M + r * G }, gridL);
    for (let c = 0; c < 9; c++) mk("line", { x1: M + c * G, y1: M, x2: M + c * G, y2: M + 9 * G }, gridL);
    for (const top of [0, 7]) {
      mk("line", { x1: M + 3 * G, y1: M + top * G, x2: M + 5 * G, y2: M + (top + 2) * G }, gridL);
      mk("line", { x1: M + 5 * G, y1: M + top * G, x2: M + 3 * G, y2: M + (top + 2) * G }, gridL);
    }
  }
  function octagon(rad) {
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (i * Math.PI) / 4;
      pts.push((Math.cos(a) * rad).toFixed(1) + "," + (Math.sin(a) * rad).toFixed(1));
    }
    return pts.join(" ");
  }
  function pieceLabel(p) {
    const t = Math.abs(p), lab = LABEL[opt.hanja ? "hanja" : "ko"][t];
    return Array.isArray(lab) ? lab[p > 0 ? 0 : 1] : lab;
  }
  let pieceEls = new Array(90).fill(null);
  function makePiece(s) {
    const p = board[s], t = Math.abs(p);
    const size = t === J.K ? "k" : t === J.A || t === J.P ? "s" : "m";
    const rad = size === "k" ? 27 : size === "m" ? 24 : 19;
    const el = mk("g", { class: `pc ${p > 0 ? "cho" : "han"} ${size}` });
    mk("polygon", { points: octagon(rad) }, el);
    const tx = mk("text", { x: 0, y: 1, "text-anchor": "middle", "dominant-baseline": "central" }, el);
    tx.textContent = pieceLabel(p);
    place(el, s, false);
    pieceL.appendChild(el);
    return el;
  }
  function place(el, s, anim) {
    const [x, y] = pos(s);
    el.classList.toggle("anim", !!anim);
    el.style.transform = `translate(${x}px, ${y}px)`;
  }
  function renderAll() {
    pieceL.innerHTML = "";
    pieceEls = new Array(90).fill(null);
    for (let s = 0; s < 90; s++) if (board[s]) pieceEls[s] = makePiece(s);
    renderMarks();
  }
  function renderMarks() {
    markL.innerHTML = "";
    dotL.innerHTML = "";
    if (lastMove >= 0) {
      for (const s of [(lastMove / 90) | 0, lastMove % 90]) {
        const [x, y] = pos(s);
        mk("circle", { cx: x, cy: y, r: 29, class: "last" }, markL);
      }
    }
    if (!g.over && J.inCheck(board, side)) {
      const k = findKing(side);
      if (k >= 0) { const [x, y] = pos(k); mk("circle", { cx: x, cy: y, r: 33, class: "check" }, markL); }
    }
    if (sel >= 0) {
      const [x, y] = pos(sel);
      mk("circle", { cx: x, cy: y, r: 31, class: "sel" }, markL);
      for (const t of targets) {
        const [tx, ty] = pos(t);
        if (board[t]) mk("circle", { cx: tx, cy: ty, r: 30, class: "hit" }, dotL);
        else mk("circle", { cx: tx, cy: ty, r: 9, class: "dot" }, dotL);
      }
    }
  }
  function findKing(sd) {
    for (let s = 0; s < 90; s++) if (board[s] === J.K * sd) return s;
    return -1;
  }

  // ---------- 기물 이동 애니메이션: 사람이 손으로 옮기듯 집어 들고 지나가는 칸을 한 칸씩 짚으며("탁") 옮겨 내려놓는다 ----------
  // 차·궁·사·졸: 곧게(궁성 대각선 포함) 한 칸씩 / 마: 곧게 한 칸 → 대각선 / 상: 곧게 한 칸 → 대각선 두 칸 / 포: 다리를 뛰어넘어 한 번에
  let animUntil = 0;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function movePath(f, t, kind) {
    const fr = J.row(f), fc = J.col(f), tr = J.row(t), tc = J.col(t);
    const dr = tr - fr, dc = tc - fc, sr = Math.sign(dr), sc = Math.sign(dc);
    const at = (r, c) => r * 9 + c;
    if (kind === J.H) {
      return Math.abs(dr) === 2 ? [f, at(fr + sr, fc), t] : [f, at(fr, fc + sc), t];
    }
    if (kind === J.E) {
      return Math.abs(dr) === 3
        ? [f, at(fr + sr, fc), at(fr + 2 * sr, fc + sc), t]
        : [f, at(fr, fc + sc), at(fr + sr, fc + 2 * sc), t];
    }
    if (kind === J.C) return [f, t];
    const steps = Math.max(Math.abs(dr), Math.abs(dc));
    const path = [f];
    for (let k = 1; k <= steps; k++) path.push(at(fr + sr * k, fc + sc * k));
    return path;
  }
  // 반환: { dur: 전체 길이(ms), taps: 칸을 짚는 순간들(ms, 마지막이 내려놓는 순간) }
  function moveAnim(el, f, t, kind) {
    pieceL.appendChild(el); // 움직이는 기물이 다른 기물 위로 지나가게
    el.classList.remove("anim");
    const pts = movePath(f, t, kind).map(pos);
    const [x1, y1] = pts[pts.length - 1];
    el.style.transform = `translate(${x1}px, ${y1}px)`;
    if (reduceMotion || !el.animate) return { dur: 0, taps: [0] };
    const segs = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / G;
      segs.push(d);
      total += d;
    }
    const jump = kind === J.C;
    const lift = jump ? 1.3 : 1.15, touch = 1.04; // 들어 올린 크기 / 칸을 짚을 때 크기
    const unit = jump ? Math.min(90, 520 / total) : Math.min(150, 1000 / total); // 한 칸 가는 시간(먼 길은 조금 빠르게)
    const up = 100, down = 110;
    const travel = Math.max(jump ? 260 : 150, total * unit);
    const dur = up + travel + down;
    const tf = (p, sc) => `translate(${p[0]}px, ${p[1]}px) scale(${sc})`;
    const frames = [{ transform: tf(pts[0], 1), offset: 0 }, { transform: tf(pts[0], lift), offset: up / dur }];
    const taps = [];
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const t0 = up + (travel * acc) / total;
      acc += segs[i - 1];
      const t1 = up + (travel * acc) / total;
      const a = pts[i - 1], b = pts[i];
      const last = i === pts.length - 1;
      // 칸 사이에서는 들어 올리고, 칸에 닿을 때 살짝 내려앉음(짚기)
      frames.push({ transform: tf([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], jump ? lift + 0.18 : lift), offset: ((t0 + t1) / 2) / dur, easing: "ease-in" });
      frames.push({ transform: tf(b, last ? lift : touch), offset: t1 / dur, easing: "ease-out" });
      if (!last) taps.push(t1);
    }
    frames.push({ transform: tf(pts[pts.length - 1], 1), offset: 1 });
    frames[1].easing = "ease-out";
    el.animate(frames, { duration: dur, easing: "linear" });
    taps.push(dur - 20);
    return { dur, taps };
  }

  // ---------- 대국 진행 ----------
  function replay() {
    board = J.initialBoard(g.cho, g.han);
    side = 1;
    caps = [];
    lastMove = -1;
    for (const m of g.moves) {
      if (m !== J.PASS) {
        const f = (m / 90) | 0, t = m % 90;
        if (board[t]) caps.push(board[t]);
        board[t] = board[f];
        board[f] = 0;
        lastMove = m;
      }
      side = -side;
    }
  }
  function seenKeys() {
    const b = J.initialBoard(g.cho, g.han);
    let sd = 1;
    const seen = {};
    seen[J.key(b, sd)] = 1;
    for (const m of g.moves) {
      if (m !== J.PASS) { const f = (m / 90) | 0, t = m % 90; b[t] = b[f]; b[f] = 0; }
      sd = -sd;
      const k = J.key(b, sd);
      seen[k] = (seen[k] || 0) + 1;
    }
    return seen;
  }
  function save() { store.set(STORE, { opt, g: phase === "play" ? g : null }); }

  // 대국 흐름: 설정(phase "setup", 판은 미리 보기) → 대국 시작(phase "play") → 끝나면 결과 창.
  // 편·실력·상차림은 시작 전에만 고른다(woody: 게임 중에 바꿔도 적용 안 되는 건 헷갈림). 글자·소리는 언제든.
  let phase = "setup";
  let previewAi = Math.floor(Math.random() * 4); // 컴퓨터 상차림(무작위) — 미리 보기와 실제 대국이 같도록 미리 뽑아 둠
  function draft() {
    return { player: opt.player, level: opt.level, cho: opt.player > 0 ? opt.setup : previewAi, han: opt.player > 0 ? previewAi : opt.setup, moves: [], over: null, undos: 0 };
  }
  function setPhase(p) {
    phase = p;
    document.body.classList.toggle("phase-setup", p === "setup");
    $("#setup").hidden = p !== "setup";
    if (window.WVL_PLACE_RANK) requestAnimationFrame(window.WVL_PLACE_RANK);
  }
  function enterSetup() {
    reqId++;
    thinking = false;
    pending = null;
    setPhase("setup");
    g = draft();
    sel = -1; targets = [];
    replay();
    drawGrid();
    renderAll();
    hideResult();
    save();
    renderStatus();
  }
  function refreshPreview() {
    if (phase !== "setup") return;
    g = draft();
    replay();
    renderAll();
    renderStatus();
  }
  function newGame() {
    setPhase("play");
    g = draft();
    g.startedAt = Date.now(); // 타임어택: 시작부터 외통까지 실제 시간 (새로고침해도 이어짐)
    previewAi = Math.floor(Math.random() * 4);
    reqId++;
    thinking = false;
    pending = null;
    sel = -1; targets = [];
    replay();
    drawGrid();
    renderAll();
    hideResult();
    save();
    renderStatus();
    track("janggi_start", { level: g.level, side: g.player > 0 ? "cho" : "han", setup: opt.setup });
    if (side !== g.player) aiMove();
  }

  function play(m, who) {
    const wasCheck = J.inCheck(board, side);
    if (m === J.PASS) {
      g.moves.push(m);
      side = -side;
    } else {
      const f = (m / 90) | 0, t = m % 90;
      const capEl = pieceEls[t];
      const kind = Math.abs(board[f]);
      if (board[t]) caps.push(board[t]);
      board[t] = board[f];
      board[f] = 0;
      g.moves.push(m);
      lastMove = m;
      const el = pieceEls[f];
      pieceEls[f] = null;
      pieceEls[t] = el;
      const { dur, taps } = el ? moveAnim(el, f, t, kind) : { dur: 0, taps: [0] };
      animUntil = Date.now() + dur;
      if (capEl) setTimeout(() => { capEl.classList.add("gone"); setTimeout(() => capEl.remove(), 260); }, Math.max(0, dur - 60));
      taps.forEach((ms) => setTimeout(tak, Math.max(0, ms))); // 칸을 짚을 때마다, 내려놓을 때 "탁"
      side = -side;
    }
    sel = -1; targets = [];
    afterMove(wasCheck, m === J.PASS ? who : null);
  }

  function afterMove(wasCheck, passed) {
    const check = J.inCheck(board, side);
    const legal = J.legalMoves(board, side);
    renderMarks();
    if (!legal.length) {
      if (check) return finish(side === g.player ? "lose" : "win", "mate");
      toast(`${side === g.player ? "둘 수 있는 수가 없어" : "컴퓨터가 둘 수가 없어"} 한 수 쉬어요`);
      g.moves.push(J.PASS);
      side = -side;
    } else if (check) {
      toast(side === g.player ? "장군! 궁을 지키세요" : "장군!");
    } else if (passed) {
      toast(passed === "ai" ? "컴퓨터가 한 수 쉬었어요" : "한 수 쉬었어요");
    } else if (wasCheck) {
      toast("멍군!");
    }
    if (g.moves.length >= MAX_PLY) {
      const cho = J.points(board, 1), han = J.points(board, -1) + 1.5;
      const meWin = (cho > han) === (g.player > 0);
      return finish(meWin ? "win" : "lose", "points");
    }
    save();
    renderStatus();
    if (side !== g.player) aiMove();
  }

  // ---------- 컴퓨터 ----------
  let worker = null;
  try {
    worker = new Worker("janggi-engine.js");
    worker.onmessage = (e) => onThink(e.data);
    worker.onerror = () => { worker = null; if (thinking) thinkHere(); };
  } catch (e) { worker = null; }
  let thinkStart = 0, pending = null;
  function aiMove() {
    if (g.over) return;
    thinking = true;
    thinkStart = Date.now();
    renderStatus();
    pending = { id: ++reqId, board: Array.from(board), side, level: g.level, seen: seenKeys() };
    if (worker) worker.postMessage(pending);
    else thinkHere();
  }
  function thinkHere() {
    const job = pending;
    setTimeout(() => {
      if (!job || job.id !== reqId) return;
      const r = J.think(job.board, job.side, job.level, job.seen);
      onThink({ id: job.id, move: r.move });
    }, 60);
  }
  function onThink(res) {
    if (!pending || res.id !== reqId || g.over) return;
    pending = null;
    // 너무 빨리 두면 어색해서 살짝 기다림 + 내 기물이 다 내려앉은 뒤에 둠
    const wait = Math.max(0, 450 - (Date.now() - thinkStart), animUntil - Date.now() + 180);
    const id = res.id;
    setTimeout(() => {
      if (id !== reqId || g.over) return;
      thinking = false;
      play(res.move, "ai");
    }, wait);
  }

  // ---------- 내 차례: 누르기 ----------
  function sqAt(evt) {
    const pt = svg.createSVGPoint();
    pt.x = evt.clientX; pt.y = evt.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    let c = Math.round((p.x - M) / G), r = Math.round((p.y - M) / G);
    if (c < 0 || c > 8 || r < 0 || r > 9) return -1;
    if (Math.hypot(p.x - (M + c * G), p.y - (M + r * G)) > G * 0.48) return -1;
    if (g.player < 0) { r = 9 - r; c = 8 - c; }
    return r * 9 + c;
  }
  svg.addEventListener("click", (evt) => {
    if (phase !== "play" || !g || g.over || thinking || side !== g.player) return;
    const s = sqAt(evt);
    if (s < 0) return;
    if (sel >= 0 && targets.includes(s)) return play(sel * 90 + s, "me");
    if (board[s] && (board[s] > 0) === (g.player > 0)) {
      if (sel === s) { sel = -1; targets = []; }
      else {
        sel = s;
        targets = J.legalMoves(board, side).filter((m) => ((m / 90) | 0) === s).map((m) => m % 90);
        if (!targets.length) toast("이 기물은 지금 움직일 수 없어요");
      }
    } else { sel = -1; targets = []; }
    renderMarks();
  });

  // ---------- 버튼 ----------
  $("#btn-undo").addEventListener("click", () => {
    if (!g || g.over || thinking) return;
    const ms = g.moves.slice();
    let removed = false;
    while (ms.length) {
      const mover = (ms.length - 1) % 2 === 0 ? 1 : -1;
      ms.pop();
      if (mover === g.player) { removed = true; break; }
    }
    if (!removed) return toast("아직 무를 수가 없어요");
    g.moves = ms;
    g.undos++;
    sel = -1; targets = [];
    replay();
    renderAll();
    save();
    renderStatus();
    toast("한 수 물렀어요");
  });
  $("#btn-pass").addEventListener("click", () => {
    if (!g || g.over || thinking || side !== g.player) return;
    if (J.inCheck(board, side)) return toast("장군을 받은 때는 쉴 수 없어요");
    play(J.PASS, "me");
  });
  let resignArmed = 0;
  $("#btn-resign").addEventListener("click", (e) => {
    if (!g || g.over) return;
    if (Date.now() - resignArmed > 3000) {
      resignArmed = Date.now();
      e.currentTarget.textContent = "정말 기권?";
      setTimeout(() => ($("#btn-resign").textContent = "🏳️ 기권"), 3000);
      return;
    }
    reqId++;
    thinking = false;
    finish("lose", "resign");
  });
  // 새 대국 = 설정 화면으로. 두던 판이 있으면 두 번 눌러야(실수 방지)
  let newArmed = 0;
  $("#btn-new").addEventListener("click", (e) => {
    if (g && !g.over && g.moves.length && Date.now() - newArmed > 3000) {
      newArmed = Date.now();
      e.currentTarget.textContent = "⚠️ 한 번 더 누르면 새 대국";
      e.currentTarget.classList.add("armed");
      setTimeout(() => { $("#btn-new").textContent = "🔄 새 대국"; $("#btn-new").classList.remove("armed"); }, 3000);
      return;
    }
    $("#btn-new").textContent = "🔄 새 대국";
    $("#btn-new").classList.remove("armed");
    enterSetup();
    $("#setup").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("#btn-start").addEventListener("click", () => {
    unlockAudio();
    newGame();
    $("#game").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  // 설정 칩
  function chips(id, key, parse) {
    const box = $(id);
    const sync = () => box.querySelectorAll(".chip").forEach((b) => b.setAttribute("aria-pressed", String(parse(b.dataset.v) === opt[key])));
    box.addEventListener("click", (e) => {
      const b = e.target.closest(".chip");
      if (!b) return;
      opt[key] = parse(b.dataset.v);
      sync();
      if (key === "player" || key === "setup") previewAi = Math.floor(Math.random() * 4);
      save();
      refreshPreview();
    });
    sync();
    return sync;
  }

  const fb = $("#btn-font");
  const syncFont = () => { fb.textContent = opt.hanja ? "漢" : "가"; fb.setAttribute("aria-label", opt.hanja ? "기물 글자를 한글로" : "기물 글자를 한자로"); };
  syncFont();
  fb.addEventListener("click", () => {
    opt.hanja = !opt.hanja;
    syncFont();
    save();
    renderAll();
    renderStatus();
  });

  const sb = $("#btn-sound");
  const syncSound = () => { sb.textContent = soundOn ? "🔊" : "🔇"; sb.setAttribute("aria-label", soundOn ? "소리 끄기" : "소리 켜기"); };
  syncSound();
  sb.addEventListener("click", () => {
    soundOn = !soundOn;
    store.set("wvl-game-sound", soundOn);
    syncSound();
    unlockAudio();
    if (soundOn) setTimeout(tak, 30);
  });

  // ---------- 상태 표시 ----------
  const SETUP_NAME = ["마상마상", "상마상마", "마상상마", "상마마상"];
  function renderStatus() {
    const me = g.player;
    if (phase === "setup") {
      $("#st-turn").textContent = "미리 보기 · 설정을 고르고 시작하세요";
      $("#st-turn").classList.remove("think");
      $("#st-info").textContent = `나: ${SIDE_NAME[me]} · 컴퓨터: ${LEVEL_NAME[g.level]} · 내 상차림: ${SETUP_NAME[opt.setup]}`;
      renderStats();
      return;
    }
    $("#st-turn").textContent = g.over
      ? "대국이 끝났어요"
      : thinking
        ? `컴퓨터(${LEVEL_NAME[g.level]})가 생각 중…`
        : side === me
          ? `내 차례예요 · ${SIDE_NAME[me]}`
          : "컴퓨터 차례";
    $("#st-turn").classList.toggle("think", thinking);
    $("#st-moves").textContent = `${g.moves.length}수`;
    const cho = J.points(board, 1), han = J.points(board, -1) + 1.5;
    $("#st-score").textContent = `초 ${cho} : ${han} 한`;
    $("#st-info").textContent = `나: ${SIDE_NAME[me]}${me > 0 ? "(먼저 둠)" : ""} · 컴퓨터: ${LEVEL_NAME[g.level]}`;
    const fmt = (arr) => arr.map((p) => `<span class="cp ${p > 0 ? "cho" : "han"}">${pieceLabel(p)}</span>`).join("");
    $("#cap-me").innerHTML = fmt(caps.filter((p) => (p > 0) !== (me > 0))) || '<span class="none">아직 없음</span>';
    $("#cap-ai").innerHTML = fmt(caps.filter((p) => (p > 0) === (me > 0))) || '<span class="none">아직 없음</span>';
    const busy = g.over || thinking;
    $("#btn-undo").disabled = busy || !g.moves.length;
    $("#btn-pass").disabled = busy || side !== me;
    $("#btn-resign").disabled = !!g.over;
    $("#btn-new").classList.toggle("hot", !!g.over);
    renderStats();
  }
  function renderStats() {
    const s = store.get(STATS) || {};
    $("#stats").innerHTML = [1, 2, 3]
      .map((lv) => {
        const r = s[lv] || { w: 0, l: 0 };
        return `<span><b>${LEVEL_NAME[lv]}</b> ${r.w}승 ${r.l}패</span>`;
      })
      .join("");
  }

  // ---------- 끝 ----------
  function finish(result, reason) {
    g.over = { result, reason };
    thinking = false;
    const s = store.get(STATS) || {};
    const r = s[g.level] || { w: 0, l: 0 };
    if (result === "win") r.w++; else r.l++;
    s[g.level] = r;
    store.set(STATS, s);
    if (g.startedAt) g.endMs = Date.now() - g.startedAt;
    submitRank();
    save();
    renderMarks();
    renderStatus();
    showResult();
    track("janggi_end", { result, reason, level: g.level, moves: g.moves.length, undos: g.undos });
  }
  function showResult() {
    const o = g.over, n = Math.ceil(g.moves.length / 2);
    const win = o.result === "win";
    const why = o.reason === "mate" ? (win ? "외통으로 이겼어요" : "외통을 당했어요")
      : o.reason === "resign" ? "기권했어요"
      : `200수가 넘어 점수로 판정했어요 (초 ${J.points(board, 1)} : ${J.points(board, -1) + 1.5} 한)`;
    $("#res-emoji").textContent = win ? "🎉" : o.reason === "resign" ? "🏳️" : "😵";
    $("#res-title").textContent = win ? `${LEVEL_NAME[g.level]} 컴퓨터를 이겼어요!` : `${LEVEL_NAME[g.level]} 컴퓨터에게 졌어요`;
    $("#res-sub").textContent = `${why} · ${n}수${g.undos ? ` · 무르기 ${g.undos}번` : ""}`;
    renderResRank();
    $("#res-up").hidden = !(win && g.level < 3);
    $("#res-down").hidden = !(!win && g.level > 1);
    $("#result").hidden = false;
  }
  function hideResult() { $("#result").hidden = true; }

  // ---------- 랭킹 (dev.md #92) ----------
  const R = window.WVLRank;
  function submitRank() {
    if (!R || g.over.result !== "win") return;
    if (g.undos) { g.rank = { state: "undo" }; return; }
    if (!R.available) { g.rank = { state: "off" }; return; }
    g.rank = { state: "sending" };
    const timed = g.over.reason === "mate" && !!g.endMs;
    R.submitWin("janggi", g.level, { ms: g.endMs, moves: Math.ceil(g.moves.length / 2), timed })
      .then((res) => { g.rank = Object.assign({ state: "ok", timed }, res); })
      .catch(() => { g.rank = { state: "fail" }; })
      .then(() => { save(); renderResRank(); loadRank(); });
  }
  function renderResRank() {
    const el = $("#res-rank"), rk = g.rank;
    if (!rk || !g.over || g.over.result !== "win") { el.hidden = true; return; }
    el.hidden = false;
    el.classList.toggle("ok", rk.state === "ok");
    const t = g.endMs && R ? `⏱️ ${R.fmtTime(g.endMs)} · ` : "";
    el.textContent =
      rk.state === "undo" ? "무르기를 써서 이번 판은 랭킹에 안 올라가요"
      : rk.state === "off" ? "랭킹은 곧 열려요"
      : rk.state === "sending" ? `${t}랭킹에 올리는 중…`
      : rk.state === "fail" ? "랭킹에 올리지 못했어요 (인터넷 연결을 확인해 주세요)"
      : `${t}🏆 ${R.getNick()} · ${LEVEL_NAME[g.level]} ${rk.wins}승` + (rk.timed ? (rk.best ? " · 내 최고 기록!" : ` · 최고 기록 ${R.fmtTime(rk.bestMs)}`) : "");
  }
  // 닉네임 위젯 (설정 카드·랭킹 판 두 곳)
  function syncNick() {
    if (!R) return;
    const auto = R.isAutoNick();
    $$(".nick-show").forEach((e) => (e.textContent = R.getNick()));
    $$(".nick-msg").forEach((e) => {
      e.classList.remove("err");
      e.textContent = auto ? "랜덤으로 지어 둔 이름이에요. 내 이름으로 바꾸면 랭킹에서 찾기 쉬워요! 바꿔도 기록은 그대로예요." : "바꿔도 지금까지의 기록은 그대로 이어져요.";
    });
  }
  $$(".nick-widget").forEach((w) => {
    const form = w.querySelector(".nick-form"), input = w.querySelector(".nick-input"), msg = w.querySelector(".nick-msg");
    w.querySelector(".nick-edit").addEventListener("click", () => { form.hidden = false; input.value = R ? R.getNick() : ""; input.focus(); input.select(); });
    w.querySelector(".nick-cancel").addEventListener("click", () => { form.hidden = true; syncNick(); });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const res = await R.setNick(input.value);
      if (res.error) { msg.textContent = res.error; msg.classList.add("err"); return; }
      form.hidden = true;
      syncNick();
      toast("이름을 바꿨어요");
      loadRank();
    });
  });
  syncNick();
  // 랭킹 판
  const rk = { kind: "time", level: 2 };
  const DESC = { time: "외통으로 가장 빨리 이긴 기록이에요 (대국 시작부터, 무르기 없이). 사람마다 최고 기록 하나.", wins: "이긴 판이 많은 순서예요 (무르기 없이 이긴 판만)." };
  function rankChips(id, key, parse) {
    const box = $(id);
    const sync = () => box.querySelectorAll(".chip").forEach((b) => b.setAttribute("aria-pressed", String(parse(b.dataset.v) === rk[key])));
    box.addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (!b) return; rk[key] = parse(b.dataset.v); sync(); loadRank(); });
    sync();
  }
  rankChips("#rank-kind", "kind", String);
  rankChips("#rank-level", "level", Number);
  let rankLoaded = false;
  function loadRank() {
    const list = $("#rank-list");
    $("#rank-desc").textContent = DESC[rk.kind];
    if (!R || !R.available) { list.innerHTML = '<li class="rank-empty">랭킹은 곧 열려요 🏗️</li>'; return; }
    rankLoaded = true;
    list.innerHTML = '<li class="rank-empty">랭킹을 불러오는 중…</li>';
    const want = rk.kind + rk.level;
    R.top("janggi", rk.level, rk.kind, 20).then(({ rows, me }) => {
      if (rk.kind + rk.level !== want) return;
      if (!rows.length) { list.innerHTML = '<li class="rank-empty">아직 기록이 없어요. 첫 번째 주인공이 되어 보세요!</li>'; return; }
      const medal = ["🥇", "🥈", "🥉"];
      const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
      list.innerHTML = rows.map((r, i) => {
        const val = rk.kind === "time" ? `${R.fmtTime(r.ms)}<small>${r.moves}수</small>` : `${r.wins}승`;
        return `<li class="${r.uid === me ? "me" : ""}"><span class="no">${medal[i] || i + 1}</span><span class="nm">${esc(r.nick)}${r.uid === me ? "<small>나</small>" : ""}</span><span class="val">${val}</span></li>`;
      }).join("");
    }).catch(() => { list.innerHTML = '<li class="rank-empty">랭킹을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</li>'; });
  }
  // 랭킹 판이 화면에 보일 때 처음 불러옴 (Firebase 는 그때 내려받음)
  if ("IntersectionObserver" in window) {
    const rio = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting) && !rankLoaded) { rio.disconnect(); loadRank(); } }, { rootMargin: "200px" });
    rio.observe($("#rank"));
  } else loadRank();
  // 넓은 화면: 랭킹 판 윗변을 장기판 윗변과 같은 높이에 맞추고, 스크롤하면 화면 위(24px)에 닿을 때까지 같이 올라갔다가 거기서 따라다님
  const wide = window.matchMedia("(min-width: 1300px)");
  let placeQueued = false;
  function placeRank() {
    placeQueued = false;
    const el = $("#rank");
    if (!wide.matches) { el.style.top = ""; return; }
    el.style.top = Math.max(24, Math.round($("#board").getBoundingClientRect().top)) + "px";
  }
  const queuePlace = () => { if (!placeQueued) { placeQueued = true; requestAnimationFrame(placeRank); } };
  window.WVL_PLACE_RANK = placeRank;
  window.addEventListener("scroll", queuePlace, { passive: true });
  window.addEventListener("resize", queuePlace);
  if ("ResizeObserver" in window) new ResizeObserver(queuePlace).observe(document.body);
  placeRank();
  // 시간 표시
  setInterval(() => {
    if (!g) return;
    const ms = g.endMs != null ? g.endMs : g.startedAt && phase === "play" ? Date.now() - g.startedAt : 0;
    const s2 = Math.floor(ms / 1000);
    $("#st-time").textContent = `⏱️ ${Math.floor(s2 / 60)}:${String(s2 % 60).padStart(2, "0")}`;
  }, 500);

  $("#res-again").addEventListener("click", newGame);
  $("#res-up").addEventListener("click", () => { opt.level = Math.min(3, g.level + 1); syncLevel(); newGame(); });
  $("#res-down").addEventListener("click", () => { opt.level = Math.max(1, g.level - 1); syncLevel(); newGame(); });
  $("#res-close").addEventListener("click", hideResult);
  $("#res-setup").addEventListener("click", () => { enterSetup(); $("#setup").scrollIntoView({ behavior: "smooth", block: "start" }); });
  $("#res-share").addEventListener("click", async () => {
    const win = g.over && g.over.result === "win";
    const n = Math.ceil(g.moves.length / 2);
    const text = win
      ? `왓바랩 장기 ${LEVEL_NAME[g.level]} 컴퓨터를 ${n}수 만에 이겼다 😎 너도 이길 수 있음?`
      : `왓바랩 장기 ${LEVEL_NAME[g.level]} 컴퓨터 생각보다 세다… 너도 한 판 해 봐`;
    const url = "https://whatvibelab.com/games/janggi/";
    track("janggi_share", { result: win ? "win" : "lose", level: g.level });
    if (navigator.share) { try { await navigator.share({ text, url }); return; } catch (e) { return; } }
    try { await navigator.clipboard.writeText(text + " " + url); toast("링크를 복사했어요"); } catch (e) { toast(url); }
  });

  // ---------- 토스트 ----------
  let toastT = 0;
  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(() => el.classList.remove("show"), 1700);
  }

  // ---------- 밝기 버튼 ----------
  const tb = $("#theme-btn");
  const syncTb = () => (tb.textContent = document.documentElement.dataset.theme === "dark" ? "☀️" : "🌙");
  syncTb();
  tb.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("wvl-theme", next); } catch (e) {}
    syncTb();
  });

  // ---------- 시작 ----------
  const saved = store.get(STORE);
  if (saved && saved.opt) Object.assign(opt, saved.opt);
  chips("#side-chips", "player", Number);
  const syncLevel = chips("#level-chips", "level", Number);
  chips("#setup-chips", "setup", Number);
  if (saved && saved.g && Array.isArray(saved.g.moves)) {
    g = saved.g;
    try { replay(); setPhase("play"); } catch (e) { g = null; }
  }
  if (!g) enterSetup();
  else {
    drawGrid();
    renderAll();
    renderStatus();
    if (g.over) showResult();
    else if (side !== g.player) aiMove();
  }

  // 디버그·검사용
  window.WVL_JANGGI = { get state() { return { g, board: Array.from(board), side, thinking, phase }; }, play: (m) => play(m, "me") };
})();
