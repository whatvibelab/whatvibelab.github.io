/* 왓바랩 게임 랭킹 공용 모듈 (planning/dev.md #92) — 모든 게임이 같이 쓴다.
 *
 * - 사람 구분: Firebase 익명 로그인 uid (가입 없음, 같은 브라우저면 유지). IP 는 쓰지 않는다.
 * - 닉네임: 처음엔 랜덤("느긋한 수달 27"), 바꾸면 이름만 바뀌고 기록은 그대로(uid 기준).
 * - 저장 위치: Firestore boards/{게임-난이도-time|wins}/entries/{uid}  (보안 규칙 원본: planning/firebase/firestore.rules)
 * - Firebase SDK 는 랭킹을 볼 때·기록을 올릴 때만 내려받는다(처음 화면을 무겁게 하지 않음).
 * 설정값은 assets/js/firebase-config.js 의 window.WVL_FIREBASE_CONFIG. 없으면 랭킹만 꺼지고 게임은 그대로 된다.
 *
 * 쓰는 법: WVLRank.getNick() / WVLRank.setNick(name) / WVLRank.submitWin(game, level, { ms, moves, timed })
 *          WVLRank.top(game, level, "time" | "wins", n) → { rows: [{ uid, nick, ms?, moves?, wins? }], me: uid|null }
 */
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
    const wRef = doc(f.db, "boards", wId, "entries", uid);
    await setDoc(wRef, { nick, wins: increment(1), at: serverTimestamp() }, { merge: true });
    rememberBoard(wId);
    const wSnap = await getDoc(wRef);
    const out = { wins: wSnap.exists() ? wSnap.data().wins : 1, best: false, bestMs: null };
    if (rec.timed && rec.ms >= 10000) {
      const tId = board(game, level, "time");
      const tRef = doc(f.db, "boards", tId, "entries", uid);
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
        await Promise.all(boards.map((b) => updateDoc(doc(f.db, "boards", b, "entries", uid), { nick: c.nick, at: serverTimestamp() }).catch(() => {})));
      } catch (e) {}
    }
    return { nick: c.nick };
  }

  async function top(game, level, kind, n) {
    const f = await fb();
    const { collection, query, orderBy, limit, getDocs } = f.fsM;
    const q = query(
      collection(f.db, "boards", board(game, level, kind), "entries"),
      kind === "time" ? orderBy("ms", "asc") : orderBy("wins", "desc"),
      limit(n || 20)
    );
    const [snap, me] = await Promise.all([getDocs(q), currentUid().catch(() => null)]);
    return { rows: snap.docs.map((d) => Object.assign({ uid: d.id }, d.data())), me };
  }

  const fmtTime = (ms) => {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };

  window.WVLRank = {
    get available() { return !!(window.WVL_FIREBASE_CONFIG && window.WVL_FIREBASE_CONFIG.apiKey); },
    getNick, setNick, isAutoNick, cleanNick, randomNick, submitWin, top, fmtTime,
  };
})();
