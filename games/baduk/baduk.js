/* 왓바랩 바둑(13줄) — 화면 (planning/dev.md #93). 규칙·컴퓨터 = baduk-engine.js(가능하면 Web Worker), 공용 = game-common.js·game-rank.js.
 * 흐름은 장기·체스와 같다: 설정(판 미리 보기) → ▶ 대국 시작 → 둘 다 패스하면 계가 → 결과 창. */
(function () {
  "use strict";
  const E = window.BadukEngine, W = window.WVLGame;
  const $ = (s) => document.querySelector(s);
  const NS = "http://www.w3.org/2000/svg";
  const L = E.N - 1, G = 34, M = 30, SIZE = L * G + 2 * M, R = 15.6; // 13줄: 칸 34, 돌 반지름 15.6
  const LV = window.WVLLevels, LEVEL_NAME = LV.name; // 난이도 이름·순서 = game-rank.js
  const COLOR_NAME = { 1: "흑", 2: "백" };
  const STORE = "wvl-baduk", STATS = "wvl-baduk-stats", MAX_MOVES = 400;
  const tak = () => W.tak({ tone: 2600, thump: 320, len: 0.035, vol: 0.9 }); // 바둑돌 "딱" — 장기 소리보다 높고 짧게

  // ---------- 상태 ----------
  const opt = { player: 1, level: LV.def };
  let g = null; // { player: 1 흑 | 2 백, level, moves: [], over, undos, hints, startedAt, endMs, final }
  let st, lastMove = -1, thinking = false, reqId = 0, phase = "setup", hintMove = null;

  // ---------- 판 ----------
  const svg = $("#board");
  svg.setAttribute("viewBox", `0 0 ${SIZE} ${SIZE}`);
  const mk = (tag, attrs, parent) => { const el = document.createElementNS(NS, tag); for (const k in attrs) el.setAttribute(k, attrs[k]); if (parent) parent.appendChild(el); return el; };
  const defs = mk("defs", {}, svg);
  defs.innerHTML = `<radialGradient id="stB" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#6b6f78"/><stop offset=".45" stop-color="#22252b"/><stop offset="1" stop-color="#050608"/></radialGradient>
    <radialGradient id="stW" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#eef1f5"/><stop offset="1" stop-color="#c3cad4"/></radialGradient>
    <filter id="stSh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="1" dy="2.5" stdDeviation="1.6" flood-color="#3d2606" flood-opacity=".45"/></filter>`;
  const layer = (cls) => mk("g", { class: cls }, svg);
  const gridL = layer("grid"), terrL = layer("terr"), stoneL = layer("stones"), markL = layer("marks"), ghostL = layer("ghost");
  const xy = (p) => [M + E.colOf(p) * G, M + E.rowOf(p) * G];
  function drawGrid() {
    gridL.innerHTML = "";
    mk("rect", { x: 4, y: 4, width: SIZE - 8, height: SIZE - 8, rx: 14, class: "wood" }, gridL);
    for (let i = 0; i <= L; i++) {
      mk("line", { x1: M, y1: M + i * G, x2: M + L * G, y2: M + i * G }, gridL);
      mk("line", { x1: M + i * G, y1: M, x2: M + i * G, y2: M + L * G }, gridL);
    }
    for (const [r, c] of [[3, 3], [3, 9], [9, 3], [9, 9], [6, 6]]) mk("circle", { cx: M + c * G, cy: M + r * G, r: 3.6, class: "star" }, gridL);
  }
  let stoneEls = {};
  function makeStone(p, color) {
    const [x, y] = xy(p);
    const el = mk("g", { class: "stone" }, stoneL);
    el.style.transform = `translate(${x}px, ${y}px)`;
    mk("circle", { cx: 0, cy: 0, r: R, fill: color === 1 ? "url(#stB)" : "url(#stW)", filter: "url(#stSh)" }, el);
    return el;
  }
  function renderAll() {
    stoneL.innerHTML = "";
    stoneEls = {};
    for (const p of E.POINTS) if (st.b[p] === 1 || st.b[p] === 2) stoneEls[p] = makeStone(p, st.b[p]);
    renderMarks();
  }
  function renderMarks() {
    markL.innerHTML = "";
    terrL.innerHTML = "";
    if (lastMove >= 0 && st.b[lastMove]) {
      const [x, y] = xy(lastMove);
      mk("circle", { cx: x, cy: y, r: 5.5, class: st.b[lastMove] === 1 ? "lastB" : "lastW" }, markL);
    }
    if (hintMove != null && hintMove >= 0) { const [x, y] = xy(hintMove); mk("circle", { cx: x, cy: y, r: R + 2, class: "hint" }, markL); }
    // 계가 결과: 집 표시 + 죽은 돌 흐리게
    if (g && g.final) {
      const dead = new Set(g.final.dead);
      for (const p of E.POINTS) {
        const o = g.final.owner[p];
        if (!o) continue;
        if (st.b[p] === 0 || dead.has(p)) {
          const [x, y] = xy(p);
          mk("rect", { x: x - 5.5, y: y - 5.5, width: 11, height: 11, rx: 2, class: o === 1 ? "tB" : "tW" }, terrL);
        }
      }
      for (const p of dead) if (stoneEls[p]) stoneEls[p].classList.add("dead");
    }
  }
  // 놓을 자리 미리 보기(마우스)
  svg.addEventListener("pointermove", (e) => {
    ghostL.innerHTML = "";
    if (e.pointerType !== "mouse" || !canPlay()) return;
    const p = ptAt(e);
    if (p < 0 || st.b[p] !== 0) return;
    const [x, y] = xy(p);
    mk("circle", { cx: x, cy: y, r: R, class: g.player === 1 ? "ghB" : "ghW" }, ghostL);
  });
  svg.addEventListener("pointerleave", () => (ghostL.innerHTML = ""));

  // ---------- 대국 진행 ----------
  const pack = (s) => ({ b: Array.from(s.b), turn: s.turn, ko: s.ko, passes: s.passes, caps: s.caps.slice(), moves: s.moves });
  function replay() {
    st = E.initial();
    lastMove = -1;
    for (const m of g.moves) { st = E.play(st, m); lastMove = m; }
  }
  function save() { W.store.set(STORE, { opt, g: phase === "play" ? g : null }); }
  function draft() { return { size: E.N, player: opt.player, level: opt.level, moves: [], over: null, undos: 0, hints: 0 }; }
  function setPhase(p) {
    phase = p;
    document.body.classList.toggle("phase-setup", p === "setup");
    $("#setup").hidden = p !== "setup";
    if (rankUI) requestAnimationFrame(rankUI.place);
  }
  function reset() { reqId++; thinking = false; pending = null; hintMove = null; ghostL.innerHTML = ""; }
  function enterSetup() {
    reset(); setPhase("setup");
    g = draft();
    replay(); drawGrid(); renderAll(); hideResult(); save(); renderStatus();
  }
  function refreshPreview() {
    if (phase !== "setup") return;
    g = draft(); replay(); renderAll(); renderStatus();
  }
  function newGame() {
    reset(); setPhase("play");
    g = draft();
    g.startedAt = Date.now(); // 타임어택: 시작부터 이길 때까지 실제 시간
    replay(); drawGrid(); renderAll(); hideResult(); save(); renderStatus();
    W.track("baduk_start", { level: g.level, side: g.player === 1 ? "black" : "white" });
    if (st.turn !== g.player) aiMove(false);
  }
  const canPlay = () => phase === "play" && g && !g.over && !thinking && st.turn === g.player;

  function playMove(m) {
    const before = st;
    st = E.play(st, m);
    g.moves.push(m);
    hintMove = null;
    if (m !== E.PASS) {
      lastMove = m;
      const el = makeStone(m, before.turn);
      stoneEls[m] = el;
      if (el.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const [x, y] = xy(m);
        el.animate([{ transform: `translate(${x}px, ${y - 6}px) scale(1.22)`, opacity: 0.6 }, { transform: `translate(${x}px, ${y}px) scale(1)`, opacity: 1 }], { duration: 170, easing: "cubic-bezier(.3,.7,.4,1)" });
      }
      setTimeout(tak, 150);
      for (const p of st.captured || []) {
        const ce = stoneEls[p];
        delete stoneEls[p];
        if (ce) setTimeout(() => { ce.classList.add("gone"); setTimeout(() => ce.remove(), 280); }, 260);
      }
      if ((st.captured || []).length) { const n = st.captured.length; setTimeout(() => W.toast(before.turn === g.player ? `돌 ${n}개를 따냈어요!` : `내 돌 ${n}개가 잡혔어요`), 300); }
    }
    renderMarks();
    afterMove(m);
  }
  function afterMove(m) {
    if (st.passes >= 2) return endByCount();
    if (g.moves.length >= MAX_MOVES) return endByCount();
    save(); renderStatus();
    if (st.turn !== g.player) aiMove(m === E.PASS);
  }
  let counting = false;
  function endByCount() {
    thinking = counting = true; renderStatus();
    setTimeout(() => {
      const fs = E.finalScore(st);
      g.final = { black: fs.black, white: fs.white, owner: Array.from(fs.owner), dead: fs.dead };
      thinking = counting = false;
      finish(fs.winner === g.player ? "win" : "lose", "count");
    }, 30);
  }

  // ---------- 컴퓨터 ----------
  let worker = null, pending = null, thinkStart = 0;
  try {
    worker = new Worker("baduk-engine.js?v=20");
    worker.onmessage = (e) => onThink(e.data);
    worker.onerror = () => { worker = null; if (pending) thinkHere(); };
  } catch (e) { worker = null; }
  function ask(level, kind, opponentPassed) {
    pending = { id: ++reqId, state: pack(st), level, opponentPassed: !!opponentPassed, kind };
    if (worker) worker.postMessage(pending); else thinkHere();
  }
  function thinkHere() {
    const job = pending;
    setTimeout(() => {
      if (!job || job.id !== reqId) return;
      const r = E.think(job.state, job.level, job.opponentPassed);
      onThink({ id: job.id, move: r.move, resign: !!r.resign });
    }, 60);
  }
  function aiMove(humanPassed) {
    if (g.over) return;
    thinking = true; thinkStart = Date.now(); renderStatus();
    ask(g.level, "move", humanPassed);
  }
  function onThink(res) {
    if (!pending || res.id !== reqId || g.over) return;
    const kind = pending.kind;
    pending = null;
    if (kind === "hint") {
      thinking = false;
      hintMove = res.move;
      renderMarks(); renderStatus();
      W.toast(res.move === E.PASS ? "💡 지금은 패스해도 괜찮아 보여요" : "💡 추천 자리를 초록 동그라미로 표시했어요");
      return;
    }
    const wait = Math.max(0, 500 - (Date.now() - thinkStart));
    const id = res.id;
    setTimeout(() => {
      if (id !== reqId || g.over) return;
      thinking = false;
      if (res.resign) return finish("win", "resign_ai");
      if (res.move === E.PASS) W.toast(st.passes >= 1 ? "컴퓨터도 패스 — 계가할게요" : "컴퓨터가 패스했어요 · 나도 패스하면 계가해요");
      playMove(res.move);
    }, wait);
  }

  // ---------- 내 차례: 누르기 ----------
  function ptAt(evt) {
    const pt = svg.createSVGPoint();
    pt.x = evt.clientX; pt.y = evt.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    const c = Math.round((p.x - M) / G), r = Math.round((p.y - M) / G);
    if (c < 0 || c > L || r < 0 || r > L) return -1;
    if (Math.hypot(p.x - (M + c * G), p.y - (M + r * G)) > G * 0.5) return -1;
    return E.idx(r, c);
  }
  svg.addEventListener("click", (evt) => {
    if (!canPlay()) return;
    const p = ptAt(evt);
    if (p < 0 || st.b[p] !== 0) return;
    if (p === st.ko) return W.toast("패: 방금 따낸 자리는 바로 되따낼 수 없어요");
    if (!E.isLegal(st, p)) return W.toast("돌을 놓자마자 잡히는 자리(자충수)라 둘 수 없어요");
    ghostL.innerHTML = "";
    playMove(p);
  });

  // ---------- 버튼 ----------
  $("#btn-undo").addEventListener("click", () => {
    if (!g || g.over || thinking) return;
    const ms = g.moves.slice();
    let removed = false;
    while (ms.length) {
      const mover = (ms.length - 1) % 2 === 0 ? 1 : 2; // 흑이 늘 먼저
      ms.pop();
      if (mover === g.player) { removed = true; break; }
    }
    if (!removed) return W.toast("아직 무를 수가 없어요");
    g.moves = ms; g.undos++;
    reset(); replay(); renderAll(); save(); renderStatus();
    W.toast("한 수 물렀어요");
  });
  $("#btn-pass").addEventListener("click", () => {
    if (!canPlay()) return;
    W.toast(st.passes >= 1 ? "둘 다 패스 — 계가할게요" : "패스했어요");
    playMove(E.PASS);
  });
  $("#btn-hint").addEventListener("click", () => {
    if (!canPlay()) return;
    g.hints++;
    thinking = true; thinkStart = Date.now(); renderStatus();
    ask(LV.hint, "hint", false);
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
  $("#btn-start").addEventListener("click", () => { W.unlock(); newGame(); $("#game").scrollIntoView({ behavior: "smooth", block: "start" }); });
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
  function renderStatus() {
    const me = g.player, ai = 3 - me;
    if (phase === "setup") {
      $("#st-turn").textContent = "미리 보기 · 설정을 고르고 시작하세요";
      $("#st-turn").classList.remove("think");
      $("#st-info").textContent = `나: ${COLOR_NAME[me]}${me === 1 ? "(먼저 둠)" : "(덤 6.5집)"} · 컴퓨터: ${LEVEL_NAME[g.level]}`;
      renderStats();
      return;
    }
    $("#st-turn").textContent = g.over ? "대국이 끝났어요"
      : counting ? "계가하는 중…"
      : thinking ? (pending && pending.kind === "hint" ? "추천 자리를 찾는 중…" : `컴퓨터(${LEVEL_NAME[g.level]})가 생각 중…`)
      : st.turn === me ? `내 차례예요 · ${COLOR_NAME[me]}` : "컴퓨터 차례";
    $("#st-turn").classList.toggle("think", thinking);
    $("#st-moves").textContent = `${g.moves.length}수`;
    $("#st-score").textContent = "백 덤 6.5";
    $("#st-info").textContent = `나: ${COLOR_NAME[me]}${me === 1 ? "(먼저 둠)" : "(덤 6.5집)"} · 컴퓨터: ${LEVEL_NAME[g.level]}`;
    const stone = (c, n) => n ? `<span class="cs ${c === 1 ? "b" : "w"}"></span> <b class="cn">${n}개</b>` : '<span class="none">아직 없음</span>';
    $("#cap-me").innerHTML = stone(ai, st.caps[me]);
    $("#cap-ai").innerHTML = stone(me, st.caps[ai]);
    const busy = g.over || thinking;
    $("#btn-undo").disabled = busy || !g.moves.length;
    $("#btn-pass").disabled = busy || st.turn !== me;
    $("#btn-hint").disabled = busy || st.turn !== me;
    $("#btn-resign").disabled = !!g.over;
    $("#btn-new").classList.toggle("hot", !!g.over);
    renderStats();
  }
  function renderStats() {
    const s = W.store.get(STATS) || {};
    $("#stats").innerHTML = LV.order.map((lv) => { const r = s[lv] || { w: 0, l: 0 }; return `<span><b>${LEVEL_NAME[lv]}</b> ${r.w}승 ${r.l}패</span>`; }).join("");
  }

  // ---------- 끝 ----------
  function finish(result, reason) {
    g.over = { result, reason };
    thinking = false;
    const s = W.store.get(STATS) || {};
    const r = s[g.level] || { w: 0, l: 0 };
    if (result === "win") r.w++; else r.l++;
    s[g.level] = r;
    W.store.set(STATS, s);
    if (g.startedAt) g.endMs = Date.now() - g.startedAt;
    submitRank();
    save(); renderAll(); renderStatus(); showResult();
    W.track("baduk_end", { result, reason, level: g.level, moves: g.moves.length, undos: g.undos, hints: g.hints });
  }
  function countText() {
    const f = g.final;
    const diff = Math.abs(f.black - f.white);
    return `흑 ${f.black}집 : 백 ${f.white - E.KOMI}+덤 ${E.KOMI} = ${f.white}집 → ${f.black > f.white ? "흑" : "백"} ${diff}집 승`;
  }
  function showResult() {
    const o = g.over, win = o.result === "win";
    $("#res-emoji").textContent = win ? "🎉" : o.reason === "resign" ? "🏳️" : "😵";
    $("#res-title").textContent = win ? `${LEVEL_NAME[g.level]} 컴퓨터를 이겼어요!` : `${LEVEL_NAME[g.level]} 컴퓨터에게 졌어요`;
    const why = o.reason === "count" && g.final ? countText() : o.reason === "resign_ai" ? "컴퓨터가 돌을 던졌어요(불계승)" : "기권했어요";
    const extra = [g.undos ? `무르기 ${g.undos}번` : "", g.hints ? `힌트 ${g.hints}번` : ""].filter(Boolean).join(" · ");
    $("#res-sub").textContent = `${why} · ${g.moves.length}수${extra ? " · " + extra : ""}`;
    renderResRank();
    $("#res-up").hidden = !(win && LV.step(g.level, 1));
    $("#res-down").hidden = !(!win && LV.step(g.level, -1));
    $("#result").hidden = false;
  }
  function hideResult() { $("#result").hidden = true; }

  // ---------- 랭킹 (공용 game-rank.js) — 무르기·힌트를 쓴 판은 제외 ----------
  const RK = window.WVLRank;
  const rankUI = RK ? RK.mountUI({ game: "baduk", levelName: LEVEL_NAME, timeDesc: "가장 빨리 이긴 기록이에요 (대국 시작부터 계가·불계승까지, 무르기·힌트 없이). 사람마다 최고 기록 하나.", undoText: "무르기·힌트를 써서 이번 판은 랭킹에 안 올라가요", toast: W.toast }) : null;
  function submitRank() {
    if (!rankUI || g.over.result !== "win") return;
    if (g.hints) { g.rank = { state: "undo" }; return; }
    rankUI.submit(g, { ms: g.endMs, moves: Math.max(1, Math.ceil(g.moves.length / 2)), timed: !!g.endMs }, () => { save(); renderResRank(); });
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
    const win = g.over && g.over.result === "win";
    const text = win ? `왓바랩 13줄 바둑 ${LEVEL_NAME[g.level]} 컴퓨터를 이겼다 😎 너도 이길 수 있음?` : `왓바랩 13줄 바둑 ${LEVEL_NAME[g.level]} 컴퓨터 생각보다 세다… 너도 한 판 해 봐`;
    const url = "https://whatvibelab.com/games/baduk/";
    W.track("baduk_share", { result: g.over ? g.over.result : "", level: g.level });
    if (navigator.share) { try { await navigator.share({ text, url }); } catch (e) {} return; }
    try { await navigator.clipboard.writeText(text + " " + url); W.toast("링크를 복사했어요"); } catch (e) { W.toast(url); }
  });

  // ---------- 시작 ----------
  const saved = W.store.get(STORE);
  if (saved && saved.opt) Object.assign(opt, saved.opt);
  LV.fix(opt);
  chips("#side-chips", "player");
  const syncLevel = chips("#level-chips", "level");
  if (saved && saved.g && Array.isArray(saved.g.moves) && saved.g.size === E.N) { // 판 크기가 바뀐 옛 판은 버림
    g = saved.g;
    if (g.hints == null) g.hints = 0;
    try { replay(); setPhase("play"); } catch (e) { g = null; }
  }
  if (!g) enterSetup();
  else {
    drawGrid(); renderAll(); renderStatus();
    if (g.over) showResult();
    else if (st.turn !== g.player) aiMove(g.moves.length > 0 && g.moves[g.moves.length - 1] === E.PASS);
  }

  window.WVL_BADUK = { get state() { return { g, st: pack(st), thinking, phase }; }, play: (m) => playMove(m) };
})();
