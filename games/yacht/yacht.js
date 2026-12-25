/* 왓바랩 요트 다이스 — 화면 (planning/dev.md #111). 규칙·컴퓨터 = yacht-engine.js + yacht-table.js, 공용 = game-common.js·game-rank.js.
 * 흐름은 다른 게임과 같다: 설정 → ▶ 시작 → 번갈아 12번씩 → 결과 창. 랭킹 = 최고 점수(난이도 구분 없음) + 난이도별 승리 수. */
(function () {
  "use strict";
  const E = window.YachtEngine, W = window.WVLGame;
  const $ = (s) => document.querySelector(s);
  const LV = window.WVLLevels, LEVEL_NAME = LV.name;
  const STORE = "wvl-yacht", STATS = "wvl-yacht-stats", BEST = "wvl-yacht-best", SCORE_LV = 9; // 9 = 난이도 구분 없는 점수판
  const CATS = [
    ["1 모으기", "주사위에서 1만 골라 더한 점수예요"], ["2 모으기", "2만 골라 더한 점수예요"], ["3 모으기", "3만 골라 더한 점수예요"],
    ["4 모으기", "4만 골라 더한 점수예요"], ["5 모으기", "5만 골라 더한 점수예요"], ["6 모으기", "6만 골라 더한 점수예요"],
    ["초이스", "아무 조합이나 다섯 개를 모두 더한 점수예요"], ["포카드", "같은 눈이 4개 이상이면 다섯 개를 모두 더해요"],
    ["풀하우스", "같은 눈 3개 + 2개면 다섯 개를 모두 더해요"], ["스몰 스트레이트", "이어진 숫자 4개(예: 1-2-3-4)면 15점이에요"],
    ["라지 스트레이트", "이어진 숫자 5개(예: 2-3-4-5-6)면 30점이에요"], ["요트", "다섯 개가 모두 같은 눈이면 50점이에요"],
  ];
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- 상태 ----------
  const opt = { player: 1, level: LV.def, fast: false };
  let g = null; // { player: 1 내가 먼저 | 2 컴퓨터 먼저, level, sheets: [나, 컴퓨터], who: 0|1, dice, held, left: 남은 굴리기, over, hints }
  let phase = "setup", busy = false, sel = -1, run = 0, last = null, msg = "";

  // ---------- 화면 뼈대 ----------
  const FACE = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  const SIDE = { 1: "", 2: "rotateX(-90deg)", 3: "rotateY(90deg)", 4: "rotateY(-90deg)", 5: "rotateX(90deg)", 6: "rotateY(180deg)" }; // 면이 붙은 자리
  const TURN = { 1: [0, 0], 2: [90, 0], 3: [0, -90], 4: [0, 90], 5: [-90, 0], 6: [0, 180] }; // 그 면이 앞으로 오는 각도
  const spin = [0, 1, 2, 3, 4].map(() => [0, 0]);
  $("#dice").innerHTML = [0, 1, 2, 3, 4].map((i) => `<button class="die" type="button" data-i="${i}"><span class="cube">${[1, 2, 3, 4, 5, 6].map((n) =>
    `<span class="f f${n}" style="transform:${SIDE[n]} translateZ(calc(var(--s) / 2))">${FACE[n].map((p) => `<i style="grid-area:${Math.ceil(p / 3)}/${((p - 1) % 3) + 1}"></i>`).join("")}</span>`).join("")}</span><em>고정</em></button>`).join("");
  const dies = [...document.querySelectorAll(".die")];
  // 점수표는 한 장: 족보 | 나 | 컴퓨터. 맨 윗줄이 지금 점수
  const row = (c) => `<tr${c === 6 ? ' class="cut"' : ""}><th scope="row"><button type="button" data-help="${c}">${CATS[c][0]}</button></th><td class="me" id="me-${c}"></td><td class="cpu" id="cpu-${c}"></td></tr>`;
  $("#sheet").innerHTML = `<table><colgroup><col class="c1"><col><col></colgroup><thead><tr><th scope="col">점수표</th><th scope="col" class="v-me"><span>나</span> <b id="me-total">0</b></th><th scope="col" class="v-cpu"><span>컴퓨터</span> <b id="cpu-total">0</b></th></tr></thead><tbody>` +
    [0, 1, 2, 3, 4, 5].map(row).join("") +
    `<tr class="sum"><th scope="row"><button type="button" data-help="bonus">보너스 <small>63점부터</small></button></th><td class="me" id="me-b"></td><td class="cpu" id="cpu-b"></td></tr>` +
    [6, 7, 8, 9, 10, 11].map(row).join("") + "</tbody></table>";

  // 주사위를 g.dice 눈으로 돌려놓는다. rolled[i] 면 몇 바퀴 더 굴린다
  const rollMs = (i) => (calm ? 300 : opt.fast && g.who === 1 ? 300 : 620 + i * 60); // 주사위마다 멈추는 때가 조금씩 다르다
  function showDice(rolled) {
    dies.forEach((el, i) => {
      const [x, y] = TURN[g.dice[i]], r = spin[i], roll = rolled && rolled[i];
      const near = (cur, to) => { const t = cur + (((to - cur) % 360) + 540) % 360 - 180; return roll ? t + 360 * (1 + Math.floor(Math.random() * 2)) * (Math.random() < 0.5 ? -1 : 1) : t; };
      r[0] = near(r[0], x); r[1] = near(r[1], y);
      const cube = el.firstElementChild;
      cube.style.transitionDuration = roll && !calm ? rollMs(i) + "ms" : "0ms";
      cube.style.transform = `translateZ(calc(var(--s) / -2)) rotateX(${r[0]}deg) rotateY(${r[1]}deg)`;
    });
  }

  // ---------- 그리기 ----------
  const myTurn = () => phase === "play" && g && !g.over && g.who === 0;
  const rolled = () => g.left < 3;
  const round = () => Math.min(12, g.sheets[g.player === 1 ? 0 : 1].filter((v) => v != null).length + (g.over || g.who !== (g.player === 1 ? 0 : 1) ? 0 : 1));
  function render() {
    const [me, ai] = g.sheets, can = myTurn() && rolled() && !busy;
    $("#dice").classList.toggle("idle", !rolled() || !!g.over);
    dies.forEach((el, i) => {
      const h = rolled() && g.held[i];
      el.classList.toggle("held", !!h);
      el.disabled = !(can && g.left > 0);
      el.setAttribute("aria-pressed", String(!!h));
      el.setAttribute("aria-label", rolled() ? `${i + 1}번째 주사위 ${g.dice[i]}${h ? ", 고정됨" : ""}` : `${i + 1}번째 주사위`);
    });
    for (let c = 0; c < 12; c++) {
      const m = $("#me-" + c), a = $("#cpu-" + c);
      if (me[c] == null && can) {
        const p = E.score(c, g.dice);
        m.innerHTML = `<button class="cell${p ? "" : " zero"}${sel === c ? " sel" : ""}" type="button" data-c="${c}" aria-pressed="${sel === c}" aria-label="${CATS[c][0]}에 ${p}점">${p}</button>`;
      } else m.textContent = me[c] == null ? "" : me[c];
      a.textContent = ai[c] == null ? "" : ai[c];
      m.classList.toggle("last", !!last && last[0] === 0 && last[1] === c);
      a.classList.toggle("last", !!last && last[0] === 1 && last[1] === c);
    }
    [[me, "me"], [ai, "cpu"]].forEach(([s, id]) => {
      const u = E.upper(s);
      $(`#${id}-b`).innerHTML = u >= E.UP_GOAL ? "+35" : `<small>${u}/63</small>`;
      $(`#${id}-total`).textContent = E.total(s);
    });
    $(".v-me").classList.toggle("on", phase === "play" && !g.over && g.who === 0);
    $(".v-cpu").classList.toggle("on", phase === "play" && !g.over && g.who === 1);

    // 버튼 두 개
    const br = $("#btn-roll"), bw = $("#btn-write"), all = rolled() && g.held.every(Boolean);
    br.disabled = !myTurn() || busy || g.left === 0 || all;
    br.textContent = !myTurn() ? (g.over ? "🎲 끝났어요" : "🎲 컴퓨터 차례") : g.left === 3 ? "🎲 주사위 굴리기" : g.left === 0 ? "🎲 다 굴렸어요" : all ? "🎲 모두 고정했어요" : `🎲 다시 굴리기 (${g.left}번 남음)`;
    const p = can && sel >= 0 ? E.score(sel, g.dice) : 0;
    bw.disabled = !(can && sel >= 0);
    bw.textContent = can && sel >= 0 ? (p ? `✏️ ${CATS[sel][0]}에 ${p}점 적기` : `✏️ ${CATS[sel][0]} 0점으로 버리기`) : "✏️ 적을 칸 고르기";

    // 상태 줄
    $("#st-turn").textContent = phase === "setup" ? "미리 보기 · 설정을 고르고 시작하세요" : g.over ? "게임이 끝났어요" : g.who === 0 ? "내 차례예요" : "컴퓨터 차례예요";
    $("#st-turn").classList.toggle("think", phase === "play" && !g.over && g.who === 1);
    $("#st-info").textContent = `${g.player === 1 ? "내가 먼저" : "컴퓨터가 먼저"} · 컴퓨터: ${LEVEL_NAME[g.level]}`;
    $("#st-moves").textContent = `${round()}/12 라운드`;
    $("#tray-msg").textContent = msg || (phase === "setup" ? "주사위 다섯 개, 한 차례에 세 번까지 굴려요" : g.over ? "" : busy ? "데굴데굴… 굴리는 중" : g.who === 1 ? "" : !rolled() ? "주사위를 굴려 주세요" : g.left ? "남길 주사위를 누르고 다시 굴리거나, 칸을 골라 적으세요" : "아래 점수표에서 적을 칸을 골라 주세요");
    $("#btn-hint").disabled = !can;
    $("#btn-resign").disabled = !!g.over;
    $("#btn-fast").setAttribute("aria-pressed", String(opt.fast));
    $("#btn-fast").classList.toggle("hot", opt.fast);
    $("#btn-new").classList.toggle("hot", !!g.over);
    const s = W.store.get(STATS) || {}, best = W.store.get(BEST);
    $("#stats").innerHTML = (best ? `<span><b>내 최고</b> ${best}점</span>` : "") + LV.order.map((lv) => { const r = s[lv] || { w: 0, l: 0 }; return `<span><b>${LEVEL_NAME[lv]}</b> ${r.w}승 ${r.l}패</span>`; }).join("");
  }
  const save = () => W.store.set(STORE, { opt, g: phase === "play" ? g : null });

  // ---------- 진행 ----------
  function draft() {
    return { player: opt.player, level: opt.level, sheets: [Array(12).fill(null), Array(12).fill(null)], who: opt.player === 1 ? 0 : 1, dice: [1, 2, 3, 4, 5], held: Array(5).fill(false), left: 3, over: null, hints: 0 };
  }
  function setPhase(p) {
    phase = p;
    document.body.classList.toggle("phase-setup", p === "setup");
    $("#setup").hidden = p !== "setup";
    if (rankUI) requestAnimationFrame(rankUI.place);
  }
  function reset() { run++; busy = false; sel = -1; last = null; msg = ""; $("#result").hidden = true; }
  function enterSetup() { reset(); setPhase("setup"); g = draft(); showDice(); save(); render(); }
  function newGame() {
    reset(); setPhase("play"); g = draft(); save(); showDice(); render();
    W.track("yacht_start", { level: g.level, side: g.player === 1 ? "first" : "second" });
    if (g.who === 1) aiTurn();
  }
  // 굴리기: 결과를 먼저 저장하고 움직임을 보여 준다(새로고침해도 눈이 안 바뀐다)
  function doRoll(then) {
    const keep = rolled() ? g.held.slice() : Array(5).fill(false), id = run;
    g.dice = E.roll(g.dice, keep);
    g.held = keep;
    g.left--;
    sel = -1; last = null; msg = ""; busy = true;
    save(); render(); showDice(keep.map((h) => !h)); window.DiceSound.play([0, 1, 2, 3, 4].filter((i) => !keep[i]).map(rollMs));
    const quick = calm || (opt.fast && g.who === 1);
    setTimeout(() => {
      if (id !== run) return;
      busy = false;
      if (E.score(11, g.dice)) { const t = $("#tray"); t.classList.remove("yacht"); void t.offsetWidth; t.classList.add("yacht"); msg = "🎉 요트! 다섯 개가 모두 같아요"; }
      render();
      if (then) then();
    }, quick ? 330 : 900);
  }
  function write(cat) {
    const p = E.score(cat, g.dice), who = g.who;
    g.sheets[who][cat] = p;
    last = [who, cat]; sel = -1;
    g.held = Array(5).fill(false); g.left = 3; g.who = 1 - who;
    msg = who === 1 ? `컴퓨터가 ${CATS[cat][0]}에 ${p}점을 적었어요 · 내 차례!` : "";
    W.tak({ tone: 1500, thump: 200, vol: 0.9 });
    if (E.done(g.sheets[0]) && E.done(g.sheets[1])) { msg = ""; return finish("end"); }
    save(); render();
    if (g.who === 1) aiTurn();
  }

  // ---------- 컴퓨터 ----------
  function aiTurn() {
    const id = run, k = () => (opt.fast ? 0.3 : 1);
    const wait = (ms, f) => setTimeout(() => { if (id === run && phase === "play" && !g.over) f(); }, ms * k());
    const step = () => {
      const m = E.decide(g.sheets[1], g.dice, g.left, g.level);
      if (m.hold) {
        g.held = m.hold; msg = m.hold.some(Boolean) ? "컴퓨터가 남길 주사위를 골랐어요" : "컴퓨터가 다섯 개를 모두 다시 굴려요";
        render();
        wait(900, () => doRoll(() => wait(500, step)));
      } else {
        g.held = Array(5).fill(false);
        msg = `컴퓨터의 선택: ${CATS[m.cat][0]} ${E.score(m.cat, g.dice)}점`; render();
        wait(1200, () => write(m.cat));
      }
    };
    if (rolled()) return wait(500, step); // 새로고침 뒤 이어서
    wait(900, () => doRoll(() => wait(500, step)));
  }

  // ---------- 내 차례 ----------
  $("#btn-roll").addEventListener("click", () => { if (myTurn() && !busy && g.left > 0 && !(rolled() && g.held.every(Boolean))) doRoll(); });
  $("#dice").addEventListener("click", (e) => {
    const b = e.target.closest(".die");
    if (!b || !myTurn() || busy || !rolled() || !g.left) return;
    const i = Number(b.dataset.i);
    g.held[i] = !g.held[i]; msg = "";
    W.tak({ tone: 2400, vol: 0.4 });
    save(); render();
  });
  const doWrite = (c) => { if (myTurn() && !busy && rolled() && g.sheets[0][c] == null) write(c); };
  $("#sheet").addEventListener("click", (e) => {
    const h = e.target.closest("[data-help]"), b = e.target.closest(".cell");
    if (h) return W.toast(h.dataset.help === "bonus" ? "1~6 모으기 합이 63점 이상이면 +35점이에요" : CATS[h.dataset.help][1]);
    if (!b) return;
    const c = Number(b.dataset.c);
    if (sel === c) return doWrite(c); // 고른 칸을 한 번 더 누르면 바로 적기
    sel = c; render();
    const again = $(`.cell[data-c="${c}"]`);
    if (again) again.focus({ preventScroll: true });
  });
  $("#btn-write").addEventListener("click", () => { if (sel >= 0) doWrite(sel); });
  $("#btn-hint").addEventListener("click", () => {
    if (!myTurn() || busy || !rolled()) return;
    g.hints++;
    const m = E.decide(g.sheets[0], g.dice, g.left, LV.hint);
    if (m.hold) { g.held = m.hold; sel = -1; msg = m.hold.some(Boolean) ? "💡 고정한 주사위만 남기고 다시 굴려 보세요" : "💡 다섯 개 모두 다시 굴려 보세요"; }
    else { sel = m.cat; msg = `💡 ${CATS[m.cat][0]}에 적는 걸 추천해요`; }
    save(); render();
  });
  $("#btn-fast").addEventListener("click", () => { opt.fast = !opt.fast; save(); render(); W.toast(opt.fast ? "컴퓨터 차례를 빠르게 보여 줘요" : "컴퓨터 차례를 천천히 보여 줘요"); });
  W.armButton($("#btn-resign"), "정말 기권?", () => true, () => { if (g && !g.over) { run++; busy = false; finish("resign"); } });
  const toBoard = () => $("#game .status").scrollIntoView({ behavior: "smooth", block: "start" });
  const toSetup = () => { enterSetup(); $("#setup").scrollIntoView({ behavior: "smooth", block: "start" }); };
  W.armButton($("#btn-new"), "⚠️ 한 번 더 누르면 새 게임", () => !!(g && !g.over && (rolled() || g.sheets.some((s) => s.some((v) => v != null)))), toSetup);
  $("#btn-start").addEventListener("click", () => { W.unlock(); newGame(); toBoard(); });
  W.soundButton($("#btn-sound"));
  function chips(id, key) {
    const box = $(id);
    const sync = () => box.querySelectorAll(".chip").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.v) === opt[key])));
    box.addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (!b) return; opt[key] = Number(b.dataset.v); sync(); if (phase === "setup") { g = draft(); showDice(); render(); } save(); });
    sync();
    return sync;
  }

  // ---------- 끝 ----------
  function finish(reason) {
    const a = E.total(g.sheets[0]), b = E.total(g.sheets[1]);
    const result = reason === "resign" ? "lose" : a > b ? "win" : a < b ? "lose" : "draw";
    g.over = { result, reason, me: a, ai: b };
    const s = W.store.get(STATS) || {}, r = s[g.level] || { w: 0, l: 0 };
    if (result === "win") r.w++; else if (result === "lose") r.l++; // 무승부는 전적에 넣지 않는다
    s[g.level] = r; W.store.set(STATS, s);
    if (reason === "end" && !g.hints && a > (W.store.get(BEST) || 0)) { W.store.set(BEST, a); g.over.best = true; }
    submitRank(); save(); render();
    const mine = g;
    setTimeout(() => { if (g === mine && g.over) showResult(); }, reason === "end" ? 1100 : 200);
    W.track("yacht_end", { result, reason, level: g.level, score: a, hints: g.hints });
  }
  function showResult() {
    const o = g.over, win = o.result === "win", draw = o.result === "draw";
    $("#res-emoji").textContent = win ? "🎉" : draw ? "🤝" : o.reason === "resign" ? "🏳️" : "😵";
    $("#res-title").textContent = win ? `${LEVEL_NAME[g.level]} 컴퓨터를 이겼어요!` : draw ? "비겼어요!" : `${LEVEL_NAME[g.level]} 컴퓨터에게 졌어요`;
    $("#res-sub").textContent = `${o.reason === "resign" ? "기권했어요 · " : ""}나 ${o.me}점 : 컴퓨터 ${o.ai}점${g.hints ? ` · 힌트 ${g.hints}번` : ""}${o.best ? " · 이 기기 최고 점수!" : ""}`;
    renderResRank();
    $("#res-up").hidden = !(win && LV.step(g.level, 1));
    $("#res-down").hidden = !(o.result === "lose" && LV.step(g.level, -1));
    $("#result").hidden = false;
  }

  // ---------- 랭킹 (공용 game-rank.js) — 끝까지 한 판만, 힌트를 쓴 판은 제외 ----------
  const RK = window.WVLRank;
  const rankUI = RK ? RK.mountUI({ game: "yacht", kind: "score", scoreLevel: SCORE_LV, scoreUnit: "칸 득점", levelName: LEVEL_NAME, scoreDesc: "끝까지 한 판의 점수가 높은 순서예요 (힌트 없이, 이기든 지든). 사람마다 최고 점수 하나.", winsDesc: "컴퓨터를 이긴 판이 많은 순서예요 (힌트 없이 이긴 판만).", toast: W.toast }) : null;
  function submitRank() {
    const o = g.over, me = g;
    if (!RK || o.reason !== "end") return;
    if (g.hints) { g.rank = "힌트를 써서 이번 판은 랭킹에 안 올라가요"; return; }
    if (!RK.available) { g.rank = "랭킹은 곧 열려요"; return; }
    g.rank = "랭킹에 올리는 중…";
    const goals = g.sheets[0].filter(Boolean).length, lv = g.level;
    // 처음 하는 사람이 두 번 로그인되지 않게 차례로 올린다
    RK.submitScore("yacht", SCORE_LV, { score: o.me, goals: Math.max(1, goals) })
      .then((sc) => (o.result === "win" ? RK.submitWin("yacht", lv, { timed: false }) : Promise.resolve(null)).then((w) => {
        me.rankOk = true;
        me.rank = `🏆 ${RK.getNick()} · ${sc.best ? "내 최고 점수!" : `최고 ${sc.bestScore}점`}${w ? ` · ${LEVEL_NAME[lv]} ${w.wins}승` : ""}`;
      }))
      .catch(() => { me.rank = "랭킹에 올리지 못했어요 (인터넷 연결을 확인해 주세요)"; })
      .then(() => { if (g === me) { save(); renderResRank(); } if (rankUI) rankUI.load(); });
  }
  function renderResRank() {
    const el = $("#res-rank");
    el.hidden = !g.rank;
    el.textContent = g.rank || "";
    el.classList.toggle("ok", !!g.rankOk);
  }
  $("#res-again").addEventListener("click", () => { newGame(); toBoard(); });
  $("#res-up").addEventListener("click", () => { opt.level = LV.step(g.level, 1) || g.level; syncLevel(); newGame(); toBoard(); });
  $("#res-down").addEventListener("click", () => { opt.level = LV.step(g.level, -1) || g.level; syncLevel(); newGame(); toBoard(); });
  $("#res-close").addEventListener("click", () => { $("#result").hidden = true; });
  $("#res-setup").addEventListener("click", toSetup);
  $("#res-share").addEventListener("click", async () => {
    const o = g.over || {}, text = o.result === "win" ? `왓바랩 요트 다이스에서 ${o.me}점으로 ${LEVEL_NAME[g.level]} 컴퓨터를 이겼다 🎲 너는 몇 점?` : `왓바랩 요트 다이스 ${LEVEL_NAME[g.level]} 컴퓨터 만만치 않다 🎲 너도 한 판 해 봐`;
    const url = "https://whatvibelab.com/games/yacht/";
    W.track("yacht_share", { result: o.result || "", level: g.level });
    if (navigator.share) { try { await navigator.share({ text, url }); } catch (e) {} return; }
    try { await navigator.clipboard.writeText(text + " " + url); W.toast("링크를 복사했어요"); } catch (e) { W.toast(url); }
  });

  // ---------- 시작 ----------
  const saved = W.store.get(STORE);
  if (saved && saved.opt) Object.assign(opt, saved.opt);
  LV.fix(opt);
  chips("#side-chips", "player");
  const syncLevel = chips("#level-chips", "level");
  const ok = saved && saved.g && Array.isArray(saved.g.sheets) && saved.g.sheets.length === 2 && Array.isArray(saved.g.dice) && saved.g.dice.length === 5;
  if (!ok) enterSetup();
  else {
    g = saved.g; setPhase("play"); showDice(); render();
    if (g.over) showResult(); else if (g.who === 1) aiTurn();
  }
  window.WVL_YACHT = { get state() { return { g, phase, busy, sel }; } };
})();
