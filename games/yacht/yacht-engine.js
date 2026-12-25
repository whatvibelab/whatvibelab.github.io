/* 왓바랩 요트 다이스 — 규칙·컴퓨터 (planning/dev.md #111). 화면 = yacht.js
 * 족보 12칸: 0~5 = 1~6 모으기, 6 초이스, 7 포카드, 8 풀하우스, 9 스몰 스트레이트, 10 라지 스트레이트, 11 요트. 1~6 합이 63점 이상이면 보너스 35점.
 * 컴퓨터: 지금 칸을 채운 뒤 남는 판의 기대 점수(YACHT_TABLE, tools/gen-yacht-table.js 가 만듦)까지 더해 이번 차례의 기대값을 정확히 계산한다.
 *         난이도는 그 기대값에 섞는 "실수 크기"만 다르다. 주사위 눈은 사람과 컴퓨터가 같은 roll() 을 쓴다.
 * 시트(sheet) = 길이 12 배열(안 채운 칸은 null). 주사위 = 1~6 숫자 5개 배열. */
(function (root) {
  "use strict";
  const NC = 12, UP_GOAL = 63, BONUS = 35, POW = [1, 6, 36, 216, 1296, 7776];

  // ---------- 규칙 ----------
  function counts(dice) { const c = [0, 0, 0, 0, 0, 0]; for (const d of dice) c[d - 1]++; return c; }
  function scoreC(cat, c) {
    if (cat < 6) return c[cat] * (cat + 1);
    let sum = 0, max = 0, kinds = 0, run = 0, best = 0;
    for (let i = 0; i < 6; i++) {
      sum += c[i] * (i + 1);
      if (c[i] > max) max = c[i];
      if (c[i]) { kinds++; run++; if (run > best) best = run; } else run = 0;
    }
    if (cat === 6) return sum;
    if (cat === 7) return max >= 4 ? sum : 0;
    if (cat === 8) return max === 5 || (kinds === 2 && max === 3) ? sum : 0; // 같은 눈 5개도 풀하우스로 친다
    if (cat === 9) return best >= 4 ? 15 : 0;
    if (cat === 10) return best >= 5 ? 30 : 0;
    return max === 5 ? 50 : 0;
  }
  const score = (cat, dice) => scoreC(cat, counts(dice));
  const upper = (sheet) => sheet.slice(0, 6).reduce((a, v) => a + (v || 0), 0);
  const bonus = (sheet) => (upper(sheet) >= UP_GOAL ? BONUS : 0);
  const total = (sheet) => sheet.reduce((a, v) => a + (v || 0), 0) + bonus(sheet);
  const done = (sheet) => sheet.every((v) => v != null);
  function die() {
    // 0~5 를 치우침 없이: 252 이상은 버린다
    const cr = root.crypto;
    if (!cr || !cr.getRandomValues) return 1 + Math.floor(Math.random() * 6);
    const b = new Uint8Array(1);
    do cr.getRandomValues(b); while (b[0] >= 252);
    return 1 + (b[0] % 6);
  }
  // held[i] 가 참인 주사위는 그대로 두고 나머지만 굴린다
  const roll = (dice, held) => [0, 1, 2, 3, 4].map((i) => (dice && held && held[i] ? dice[i] : die()));

  // ---------- 이번 차례 계산 ----------
  // 주사위 0~5개의 모든 조합(462개). 크기 작은 것부터 번호를 매긴다.
  const SETS = [], ID = new Int16Array(46656).fill(-1), FIRST = [];
  const key = (c) => c.reduce((a, n, i) => a + n * POW[i], 0);
  for (let size = 0; size <= 5; size++) {
    FIRST.push(SETS.length);
    (function rec(i, left, c) {
      if (i === 5) { const x = c.concat(left); ID[key(x)] = SETS.length; SETS.push(x); return; }
      for (let n = left; n >= 0; n--) rec(i + 1, left - n, c.concat(n));
    })(0, size, []);
  }
  const NS = SETS.length, F5 = FIRST[5];
  const ADD = new Int16Array(NS * 6).fill(-1), SUB = new Int16Array(NS * 6).fill(-1);
  for (let s = 0; s < NS; s++) for (let f = 0; f < 6; f++) {
    const k = key(SETS[s]);
    if (s < F5) ADD[s * 6 + f] = ID[k + POW[f]];
    if (SETS[s][f]) SUB[s * 6 + f] = ID[k - POW[f]];
  }
  const SC = new Uint8Array(NS * NC);
  for (let s = F5; s < NS; s++) for (let c = 0; c < NC; c++) SC[s * NC + c] = scoreC(c, SETS[s]);

  // 다 굴린 뒤의 값 W(조합별) → 남겨 둘 조합마다 다시 굴렸을 때의 기대값 E
  function expect(W, E) {
    for (let s = F5; s < NS; s++) E[s] = W[s];
    for (let s = F5 - 1; s >= 0; s--) {
      let t = 0;
      for (let f = 0; f < 6; f++) t += E[ADD[s * 6 + f]];
      E[s] = t / 6;
    }
  }
  // 굴린 조합마다 가장 좋은 "남기기"의 기대값
  function bestKeep(E, B) {
    for (let s = 0; s < NS; s++) {
      let m = E[s];
      for (let f = 0; f < 6; f++) { const p = SUB[s * 6 + f]; if (p >= 0 && B[p] > m) m = B[p]; }
      B[s] = m;
    }
  }
  const MASK = (sheet) => sheet.reduce((a, v, i) => a | (v != null ? 1 << i : 0), 0);

  // 남은 판의 기대 점수: 윗칸 표(윗칸 상태 64 × 윗칸 합 64) + 아랫칸 표(64)
  let T = null;
  function setTable(up, low) { T = { up, low }; }
  function future(mask, up) { return T ? T.up[(mask & 63) * 64 + Math.min(up, UP_GOAL)] + T.low[mask >> 6] : 0; }
  const catValue = (mask, up, c, s) => {
    const pt = SC[s * NC + c];
    return pt + future(mask | (1 << c), c < 6 ? up + pt : up);
  };
  function finalValues(sheet) {
    const mask = MASK(sheet), up = upper(sheet), W = new Float64Array(NS);
    for (let s = F5; s < NS; s++) {
      let m = -1e9;
      for (let c = 0; c < NC; c++) if (!(mask & (1 << c))) { const v = catValue(mask, up, c, s); if (v > m) m = v; }
      W[s] = m;
    }
    return W;
  }
  // 난이도별 실수 크기(점). 번호는 game-rank.js WVLLevels 와 같다: 4 입문 · 5 중급 · 1 고급 · 2 지옥 · 3 힌트
  const NOISE = { 4: 5.6, 5: 3.4, 1: 1.6, 2: 0, 3: 0 };
  const jitter = (n) => (n ? n * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random()) : 0);

  /* 한 번의 판단: { hold: [불리언 5개] } = 이것만 남기고 다시 굴리기, 또는 { cat } = 이 칸에 적기 */
  function decide(sheet, dice, left, level) {
    const n = NOISE[level] || 0, mask = MASK(sheet), up = upper(sheet), s = ID[key(counts(dice))];
    let cat = -1, cv = -1e9;
    for (let c = 0; c < NC; c++) if (!(mask & (1 << c))) {
      const v = catValue(mask, up, c, s) + jitter(n);
      if (v > cv) { cv = v; cat = c; }
    }
    if (left <= 0) return { cat };
    const W = finalValues(sheet), E = new Float64Array(NS), B = new Float64Array(NS);
    expect(W, E);
    if (left > 1) { bestKeep(E, B); expect(B, E); }
    // 남길 수 있는 묶음 32가지(같은 조합은 한 번만)
    let best = W[s] + jitter(n), hold = null;
    const seen = new Set([s]);
    for (let m = 0; m < 31; m++) {
      const h = [0, 1, 2, 3, 4].map((i) => !!(m & (1 << i)));
      const id = ID[key(counts(dice.filter((_, i) => h[i])))];
      if (seen.has(id)) continue;
      seen.add(id);
      const v = E[id] + jitter(n);
      if (v > best + 1e-9) { best = v; hold = h; }
    }
    return hold ? { hold } : { cat };
  }

  const api = { NC, UP_GOAL, BONUS, counts, score, upper, bonus, total, done, roll, decide, setTable, NOISE,
    _: { NS, F5, SC, SETS, expect, bestKeep } };
  if (root.YACHT_TABLE) {
    const bin = atob(root.YACHT_TABLE), u = new Uint16Array(bin.length / 2);
    for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8);
    const f = Float64Array.from(u, (v) => v / 100 - 100);
    setTable(f.subarray(0, 4096), f.subarray(4096));
  }
  root.YachtEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
