/* 왓바랩 게임 랭킹 공용 모듈 (planning/dev.md #92) — 모든 게임이 같이 쓴다.
 *
 * - 사람 구분: Firebase 익명 로그인 uid (가입 없음, 같은 브라우저면 유지). IP 는 쓰지 않는다.
 * - 닉네임: 처음엔 랜덤("느긋한 수달 27"), 바꾸면 이름만 바뀌고 기록은 그대로(uid 기준).
 * - 저장 위치: Firestore games/{게임-난이도-time|wins|score}/entries/{uid}  (Firebase 프로젝트 whatvibelab-52029, 2026-12-21 새로 만듦)  (score = 점수 게임, 농구)  (보안 규칙 원본: planning/firebase/firestore.rules)
 * - Firebase SDK 는 랭킹을 볼 때·기록을 올릴 때만 내려받는다(처음 화면을 무겁게 하지 않음).
 * 설정값은 assets/js/firebase-config.js 의 window.WVL_FIREBASE_CONFIG. 없으면 랭킹만 꺼지고 게임은 그대로 된다.
 *
 * 쓰는 법: WVLRank.getNick() / WVLRank.setNick(name) / WVLRank.submitWin(game, level, { ms, moves, timed })
 *          WVLRank.submitScore(game, level, { score, goals }) → { best: 이번이 최고 점수인지, bestScore }
 *          WVLRank.top(game, level, "time" | "wins" | "score", n) → { rows: [{ uid, nick, ms?, moves?, wins?, score?, goals? }], me: uid|null }
 */
/* 난이도 이름·순서 — 모든 게임 공용 (planning/dev.md #100).
 * 번호는 컴퓨터 세기이자 랭킹 판·전적 번호라서 바꾸지 않는다: 4 입문 · 5 중급 · 1 고급(옛 입문) · 2 지옥(옛 보통) · 3 힌트 전용(옛 고수) */
(function () {
  "use strict";
  const order = [4, 5, 1, 2], def = 4;
  window.WVLLevels = {
    order, def, hint: 3,
    name: { 4: "입문", 5: "중급", 1: "고급", 2: "지옥", 3: "옛 고수" },
    // 한 단계 위(+1)/아래(-1) 난이도. 없으면 null
    step(lv, d) { const i = order.indexOf(lv); return order[(i < 0 ? order.length : i) + d] || null; },
    // 이름이 바뀌기 전에 저장된 설정이면 기본 난이도부터 다시 고르게 한다
    fix(opt) { if (opt.lv !== 1) { opt.level = def; opt.lv = 1; } },
  };
})();

(function () {
  "use strict";
  const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
  const LS_NICK = "wvl-nick", LS_AUTO = "wvl-nick-auto", LS_BOARDS = "wvl-rank-boards";

  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };

  // ---------- 닉네임 ----------
  const ADJ = ["느긋한", "용감한", "졸린", "배고픈", "수상한", "반짝이는", "씩씩한", "엉뚱한", "다정한", "조용한", "신난", "똑똑한", "말랑한", "재빠른", "꼼꼼한", "행복한", "부지런한", "멋진", "귀여운", "궁금한"];
  const NOUN = ["수달", "펭귄", "판다", "고양이", "여우", "다람쥐", "부엉이", "햄스터", "고래", "토끼", "거북이", "너구리", "알파카", "코알라", "강아지", "오리", "사슴", "두더지", "하마", "물개"];
  const BAD = ["시발", "씨발", "ㅅㅂ", "병신", "ㅂㅅ", "좆", "존나", "개새", "새끼", "섹스", "보지", "자지", "니미", "느금", "애미", "애비", "fuck", "shit", "sex", "운영자", "관리자", "왓바랩", "admin"];
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  function randomNick() {
    return `${pick(ADJ)} ${pick(NOUN)} ${String(Math.floor(Math.random() * 90) + 10)}`;
  }
  function getNick() {
    let n = ls.get(LS_NICK);
    if (!n) {
      n = randomNick();
      ls.set(LS_NICK, n);
      ls.set(LS_AUTO, "1");
    }
    return n;
  }
  const isAutoNick = () => ls.get(LS_AUTO) === "1";
  // 고칠 수 없으면 { error: "이유" }
  function cleanNick(raw) {
    const n = String(raw || "").replace(/[<>"'`\\]/g, "").replace(/\s+/g, " ").trim();
    if (n.length < 2) return { error: "2글자 이상으로 지어 주세요" };
    if (n.length > 12) return { error: "12글자까지 쓸 수 있어요" };
    const flat = n.replace(/\s/g, "").toLowerCase();
    if (BAD.some((w) => flat.includes(w))) return { error: "쓸 수 없는 단어가 들어 있어요" };
    return { nick: n };
  }

  // ---------- Firebase (필요할 때만) ----------
  let loading = null;
  function fb() {
    const cfg = window.WVL_FIREBASE_CONFIG;
    if (!cfg || !cfg.apiKey) return Promise.reject(new Error("no-config"));
    if (loading) return loading;
    loading = Promise.all([
      import(SDK + "firebase-app.js"),
      import(SDK + "firebase-auth.js"),
      import(SDK + "firebase-firestore.js"),
    ]).then(([appM, authM, fsM]) => {
      const app = appM.getApps().length ? appM.getApp() : appM.initializeApp(cfg);
      const auth = authM.getAuth(app);
      const db = fsM.getFirestore(app);
      // 이미 익명 로그인한 적이 있으면 그 uid 를 다시 씀(새로 만들지 않음)
      const restored = new Promise((res) => {
        const off = authM.onAuthStateChanged(auth, (u) => { off(); res(u); });
      });
      return { authM, fsM, auth, db, restored };
    });
    loading.catch(() => (loading = null));
    return loading;
  }
  async function currentUid() {
    const f = await fb();
    const u = (await f.restored) || f.auth.currentUser; // 방금 로그인했으면 currentUser 쪽에 있음
    return u ? u.uid : null;
  }
  async function signIn() {
    const f = await fb();
    const u = (await f.restored) || f.auth.currentUser;
    if (u) return { f, uid: u.uid };
    const cred = await f.authM.signInAnonymously(f.auth);
    return { f, uid: cred.user.uid };
  }
  // 데이터베이스 맨 위 폴더 = 카테고리. 게임 랭킹은 games (다른 코너가 생기면 옆에 폴더를 하나 더 만든다)
  const ROOT = "games";
  const board = (game, level, kind) => `${game}-${level}-${kind}`;
  function rememberBoard(id) {
    const list = JSON.parse(ls.get(LS_BOARDS) || "[]");
    if (!list.includes(id)) { list.push(id); ls.set(LS_BOARDS, JSON.stringify(list)); }
  }

  // 이긴 판 올리기 → { wins, best: 이번이 최고 기록인지, bestMs }
  async function submitWin(game, level, rec) {
    const { f, uid } = await signIn();
    const { doc, getDoc, setDoc, increment, serverTimestamp } = f.fsM;
    const nick = getNick();
    const wId = board(game, level, "wins");
    const wRef = doc(f.db, ROOT, wId, "entries", uid);
    await setDoc(wRef, { nick, wins: increment(1), at: serverTimestamp() }, { merge: true });
    rememberBoard(wId);
    const wSnap = await getDoc(wRef);
    const out = { wins: wSnap.exists() ? wSnap.data().wins : 1, best: false, bestMs: null };
    if (rec.timed && rec.ms >= 10000) {
      const tId = board(game, level, "time");
      const tRef = doc(f.db, ROOT, tId, "entries", uid);
      const old = await getDoc(tRef);
      const oldMs = old.exists() ? old.data().ms : null;
      const ms = Math.round(rec.ms);
      if (oldMs == null || ms < oldMs) {
        await setDoc(tRef, { nick, ms, moves: rec.moves, at: serverTimestamp() });
        out.best = true;
        out.bestMs = ms;
      } else out.bestMs = oldMs;
      rememberBoard(tId);
    }
    return out;
  }

  // 점수 게임(농구) 한 판 올리기: 사람마다 최고 점수 하나, 더 높을 때만 바꾼다 → { best, bestScore }
  async function submitScore(game, level, rec) {
    const { f, uid } = await signIn();
    const { doc, getDoc, setDoc, serverTimestamp } = f.fsM;
    const id = board(game, level, "score");
    const ref = doc(f.db, ROOT, id, "entries", uid);
    const old = await getDoc(ref);
    const oldScore = old.exists() ? old.data().score : null;
    const score = Math.round(rec.score), goals = Math.round(rec.goals);
    rememberBoard(id);
    if (oldScore != null && score <= oldScore) return { best: false, bestScore: oldScore };
    await setDoc(ref, { nick: getNick(), score, goals, at: serverTimestamp() });
    return { best: true, bestScore: score };
  }

  // 닉네임 바꾸기: 이 기기에서 기록을 올린 랭킹 판의 이름도 함께 바꾼다(기록 숫자는 그대로)
  async function setNick(raw) {
    const c = cleanNick(raw);
    if (c.error) return c;
    ls.set(LS_NICK, c.nick);
    ls.set(LS_AUTO, "0");
    const boards = JSON.parse(ls.get(LS_BOARDS) || "[]");
    if (boards.length) {
      try {
        const { f, uid } = await signIn();
        const { doc, updateDoc, serverTimestamp } = f.fsM;
        await Promise.all(boards.map((b) => updateDoc(doc(f.db, ROOT, b, "entries", uid), { nick: c.nick, at: serverTimestamp() }).catch(() => {})));
      } catch (e) {}
    }
    return { nick: c.nick };
  }

  async function top(game, level, kind, n) {
    const f = await fb();
    const { collection, query, orderBy, limit, getDocs } = f.fsM;
    const q = query(
      collection(f.db, ROOT, board(game, level, kind), "entries"),
      kind === "time" ? orderBy("ms", "asc") : orderBy(kind === "score" ? "score" : "wins", "desc"),
      limit(n || 20)
    );
    const [snap, me] = await Promise.all([getDocs(q), currentUid().catch(() => null)]);
    return { rows: snap.docs.map((d) => Object.assign({ uid: d.id }, d.data())), me };
  }

  const fmtTime = (ms) => {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };

  const available = () => !!(window.WVL_FIREBASE_CONFIG && window.WVL_FIREBASE_CONFIG.apiKey);

  /* ---------- 게임 페이지 공용 화면: 닉네임 위젯 · 랭킹 판 · 결과 창 한 줄 ----------
   * 필요한 마크업: .nick-widget(여러 개 가능), #rank > #rank-kind/#rank-level 칩, #rank-desc, #rank-list, 판 #board
   * opts: { game, levelName: WVLLevels.name, timeDesc, scoreDesc, winsDesc, toast(msg), scoreLevel: 난이도 구분 없는 점수판 번호(요트 9), scoreUnit: 점수 옆 작은 단위(기본 "골") }
   * 반환: { load(), submit(g, { ms, moves, timed }, after), line(g) → { text, ok } | null }
   *   g 는 게임 상태 객체(g.level, g.undos, g.endMs 를 읽고 g.rank 에 결과를 적는다)
   */
  function mountUI(opts) {
    const $ = (s) => document.querySelector(s);
    const $$ = (s) => [...document.querySelectorAll(s)];
    const toast = opts.toast || (() => {});
    const LV = opts.levelName;
    function syncNick() {
      const auto = isAutoNick();
      $$(".nick-show").forEach((e) => (e.textContent = getNick()));
      $$(".nick-msg").forEach((e) => {
        e.classList.remove("err");
        e.textContent = auto ? "랜덤으로 지어 둔 이름이에요. 내 이름으로 바꾸면 랭킹에서 찾기 쉬워요! 바꿔도 기록은 그대로예요." : "바꿔도 지금까지의 기록은 그대로 이어져요.";
      });
    }
    $$(".nick-widget").forEach((w) => {
      const form = w.querySelector(".nick-form"), input = w.querySelector(".nick-input"), msg = w.querySelector(".nick-msg");
      w.querySelector(".nick-edit").addEventListener("click", () => { form.hidden = false; input.value = getNick(); input.focus(); input.select(); });
      w.querySelector(".nick-cancel").addEventListener("click", () => { form.hidden = true; syncNick(); });
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const res = await setNick(input.value);
        if (res.error) { msg.textContent = res.error; msg.classList.add("err"); return; }
        form.hidden = true;
        syncNick();
        toast("이름을 바꿨어요");
        load();
      });
    });
    syncNick();

    const rk = { kind: opts.kind || "time", level: window.WVLLevels.def };
    const DESC = { time: opts.timeDesc || "가장 빨리 이긴 기록이에요 (대국 시작부터, 무르기 없이). 사람마다 최고 기록 하나.", wins: opts.winsDesc || "이긴 판이 많은 순서예요 (무르기 없이 이긴 판만).", score: opts.scoreDesc || "한 판 최고 점수가 높은 순서예요. 사람마다 최고 기록 하나." };
    function chips(id, key, parse) {
      const box = $(id);
      if (!box) return;
      const sync = () => box.querySelectorAll(".chip").forEach((b) => b.setAttribute("aria-pressed", String(parse(b.dataset.v) === rk[key])));
      box.addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (!b) return; rk[key] = parse(b.dataset.v); sync(); load(); });
      sync();
    }
    chips("#rank-kind", "kind", String);
    chips("#rank-level", "level", Number);
    let loaded = false;
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    function load() {
      const list = $("#rank-list");
      if (!list) return;
      $("#rank-desc").textContent = DESC[rk.kind];
      // 난이도 구분 없는 점수판(요트 다이스): 점수 탭에서는 난이도 칩을 숨기고 정해진 판 하나만 본다
      const oneBoard = rk.kind === "score" && opts.scoreLevel, lv = oneBoard ? opts.scoreLevel : rk.level;
      if (opts.scoreLevel) $("#rank-level").hidden = !!oneBoard;
      if (!available()) { list.innerHTML = '<li class="rank-empty">랭킹은 곧 열려요 🏗️</li>'; return; }
      loaded = true;
      list.innerHTML = '<li class="rank-empty">랭킹을 불러오는 중…</li>';
      const want = rk.kind + rk.level;
      top(opts.game, lv, rk.kind, 20).then(({ rows, me }) => {
        if (rk.kind + rk.level !== want) return;
        if (!rows.length) { list.innerHTML = '<li class="rank-empty">아직 기록이 없어요. 첫 번째 주인공이 되어 보세요!</li>'; return; }
        const medal = ["🥇", "🥈", "🥉"];
        list.innerHTML = rows.map((r, i) => {
          const val = rk.kind === "time" ? `${fmtTime(r.ms)}<small>${r.moves}수</small>` : rk.kind === "score" ? `${r.score}점<small>${r.goals}${opts.scoreUnit || "골"}</small>` : `${r.wins}승`;
          return `<li class="${r.uid === me ? "me" : ""}"><span class="no">${medal[i] || i + 1}</span><span class="nm">${esc(r.nick)}${r.uid === me ? "<small>나</small>" : ""}</span><span class="val">${val}</span></li>`;
        }).join("");
      }).catch(() => { list.innerHTML = '<li class="rank-empty">랭킹을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</li>'; });
    }
    // 랭킹 판이 화면에 보일 때 처음 불러옴 (Firebase 는 그때 내려받음)
    const panel = $("#rank");
    if (panel && "IntersectionObserver" in window) {
      const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting) && !loaded) { io.disconnect(); load(); } }, { rootMargin: "200px" });
      io.observe(panel);
    } else load();
    // 넓은 화면: 랭킹 판 윗변을 판 윗변과 같은 높이에 맞추고, 스크롤하면 화면 위(24px)까지 같이 올라갔다가 거기서 따라다님
    const wide = window.matchMedia("(min-width: 1300px)");
    let queued = false;
    function place() {
      queued = false;
      if (!panel) return;
      if (!wide.matches) { panel.style.top = ""; return; }
      const b = $("#board");
      if (b) panel.style.top = Math.max(24, Math.round(b.getBoundingClientRect().top)) + "px";
    }
    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(place); } };
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    if ("ResizeObserver" in window) new ResizeObserver(queue).observe(document.body);
    place();

    function submit(g, rec, after) {
      if (g.undos) { g.rank = { state: "undo" }; return; }
      if (!available()) { g.rank = { state: "off" }; return; }
      g.rank = { state: "sending" };
      submitWin(opts.game, g.level, rec)
        .then((res) => { g.rank = Object.assign({ state: "ok", timed: !!rec.timed }, res); })
        .catch(() => { g.rank = { state: "fail" }; })
        .then(() => { if (after) after(); load(); });
    }
    function line(g) {
      const r = g.rank;
      if (!r) return null;
      const t = g.endMs ? `⏱️ ${fmtTime(g.endMs)} · ` : "";
      const text =
        r.state === "undo" ? (opts.undoText || "무르기를 써서 이번 판은 랭킹에 안 올라가요")
        : r.state === "off" ? "랭킹은 곧 열려요"
        : r.state === "sending" ? `${t}랭킹에 올리는 중…`
        : r.state === "fail" ? "랭킹에 올리지 못했어요 (인터넷 연결을 확인해 주세요)"
        : `${t}🏆 ${getNick()} · ${LV[g.level]} ${r.wins}승` + (r.timed ? (r.best ? " · 내 최고 기록!" : ` · 최고 기록 ${fmtTime(r.bestMs)}`) : "");
      return { text, ok: r.state === "ok" };
    }
    return { load, submit, line, place };
  }

  window.WVLRank = {
    get available() { return available(); },
    getNick, setNick, isAutoNick, cleanNick, randomNick, submitWin, submitScore, top, fmtTime, mountUI,
  };
})();
