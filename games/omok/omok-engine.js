/* 왓바랩 오목(15줄) — 규칙·컴퓨터 (planning/dev.md #98). 화면은 omok.js. Web Worker 로도, 그냥 스크립트로도 돈다.
 * 판: Int8Array(225), 칸 i = 행*15 + 열. 0 빈칸 · 1 흑 · 2 백. 흑이 먼저 둔다.
 * 규칙: 가로·세로·대각선으로 다섯 개 이상 이으면 승(여섯 개도 승). 쌍삼(열린 3을 한 번에 두 개)은 흑·백 모두 금지,
 *       단 그 수로 오목이 되면 둘 수 있다. 4-4·4-3 은 괜찮다. 판이 가득 차면 무승부.
 * 컴퓨터: 다섯 칸 묶음(창 572개)마다 흑·백 수를 세어 두고 점수를 매긴다 + 알파베타 탐색 + 4를 계속 만들어 이기는 수(VCF) 찾기.
 */
(function (root) {
  "use strict";
  const N = 15, SZ = N * N, EMPTY = 0, BLACK = 1, WHITE = 2;
  const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
  const idx = (r, c) => r * N + c, rowOf = (i) => (i / N) | 0, colOf = (i) => i % N;
  const on = (r, c) => r >= 0 && r < N && c >= 0 && c < N;

  // ---------- 다섯 칸 묶음(창) ----------
  const WIN = [], CELLWIN = Array.from({ length: SZ }, () => []);
  for (let d = 0; d < 4; d++) for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const [dr, dc] = DIRS[d];
    if (!on(r + dr * 4, c + dc * 4)) continue;
    const cells = [0, 1, 2, 3, 4].map((k) => idx(r + dr * k, c + dc * k));
    cells.forEach((p) => CELLWIN[p].push(WIN.length));
    WIN.push({ cells, d });
  }
  const NW = WIN.length;
  const WC = new Int16Array(NW * 5), WD = new Int8Array(NW);
  WIN.forEach((w, i) => { w.cells.forEach((p, k) => (WC[i * 5 + k] = p)); WD[i] = w.d; });
  const CW = CELLWIN.map((a) => Int16Array.from(a));
  // 두 칸 안쪽 이웃(둘 만한 자리 찾기)
  const NEAR = Array.from({ length: SZ }, (_, i) => {
    const out = [];
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) if ((dr || dc) && on(rowOf(i) + dr, colOf(i) + dc)) out.push(idx(rowOf(i) + dr, colOf(i) + dc));
    return Int16Array.from(out);
  });
  const CENTER = Int8Array.from({ length: SZ }, (_, i) => 7 - Math.max(Math.abs(rowOf(i) - 7), Math.abs(colOf(i) - 7)));

  // ---------- 규칙 ----------
  // p 에 놓인 돌이 만든 다섯 줄(없으면 null) — 여섯 개 이상이면 모두 돌려준다
  function fiveAt(b, p) {
    const c = b[p];
    if (!c) return null;
    for (const [dr, dc] of DIRS) {
      const line = [p];
      for (const s of [-1, 1]) {
        let r = rowOf(p) + dr * s, q = colOf(p) + dc * s;
        while (on(r, q) && b[idx(r, q)] === c) { s < 0 ? line.unshift(idx(r, q)) : line.push(idx(r, q)); r += dr * s; q += dc * s; }
      }
      if (line.length >= 5) return line;
    }
    return null;
  }
  // p(이미 color 가 놓임)를 지나는 d 방향 줄이 '열린 3'인가: 한 수 더 두면 양 끝이 빈 '열린 4'가 되는 3
  const at = (b, r, c) => (on(r, c) ? b[idx(r, c)] : 3);
  function openFourThrough(b, r, c, dr, dc, color) {
    let a = 0, z = 0;
    while (at(b, r - dr * (a + 1), c - dc * (a + 1)) === color) a++;
    while (at(b, r + dr * (z + 1), c + dc * (z + 1)) === color) z++;
    return { open: a + z + 1 === 4 && at(b, r - dr * (a + 1), c - dc * (a + 1)) === EMPTY && at(b, r + dr * (z + 1), c + dc * (z + 1)) === EMPTY, a, z };
  }
  function isOpenThree(b, p, d, color) {
    const [dr, dc] = DIRS[d], r = rowOf(p), c = colOf(p);
    // 이미 4(다음 수에 오목)면 3 이 아니다
    for (let s = -4; s <= 0; s++) {
      let mine = 0, empty = 0;
      for (let k = 0; k < 5; k++) { const v = at(b, r + dr * (s + k), c + dc * (s + k)); if (v === color) mine++; else if (v === EMPTY) empty++; }
      if (mine === 4 && empty === 1) return false;
    }
    for (let k = -3; k <= 3; k++) {
      if (!k) continue;
      const r2 = r + dr * k, c2 = c + dc * k;
      if (at(b, r2, c2) !== EMPTY) continue;
      const q = idx(r2, c2);
      b[q] = color;
      const o = openFourThrough(b, r, c, dr, dc, color);
      b[q] = EMPTY;
      if (o.open && k >= -o.a && k <= o.z) return true; // 새 돌이 그 4 안에 들어 있어야 함
    }
    return false;
  }
  // 쌍삼 금지 자리인가 (p 는 빈칸)
  function isDoubleThree(b, p, color) {
    // 빠른 거르기: 내 돌이 2개 이상 있고 상대 돌이 없는 창이 두 방향 이상이어야 가능
    let dirs = 0;
    const ws = CW[p];
    for (let i = 0; i < ws.length; i++) {
      const w = ws[i];
      let m = 0;
      for (let k = 0; k < 5; k++) { const v = b[WC[w * 5 + k]]; if (v === color) m++; else if (v) { m = -9; } }
      if (m >= 2) dirs |= 1 << WD[w];
    }
    if (!(dirs & (dirs - 1))) return false;
    b[p] = color;
    let n = 0;
    if (!fiveAt(b, p)) for (let d = 0; d < 4; d++) if (dirs & (1 << d) && isOpenThree(b, p, d, color)) n++;
    b[p] = EMPTY;
    return n >= 2;
  }

  // 국면: { b, turn, moves, win: [칸…] | null, full }
  function initial() { return { b: new Int8Array(SZ), turn: BLACK, moves: 0, win: null, full: false }; }
  const isLegal = (s, p) => p >= 0 && p < SZ && !s.win && s.b[p] === EMPTY && !isDoubleThree(s.b, p, s.turn);
  function play(s, p) {
    const b = Int8Array.from(s.b);
    b[p] = s.turn;
    return { b, turn: 3 - s.turn, moves: s.moves + 1, win: fiveAt(b, p), full: s.moves + 1 >= SZ };
  }
  function forbidden(s) {
    const out = [];
    for (let p = 0; p < SZ; p++) if (!s.b[p] && isDoubleThree(s.b, p, s.turn)) out.push(p);
    return out;
  }
  const hasMove = (s) => { for (let p = 0; p < SZ; p++) if (isLegal(s, p)) return true; return false; };

  // ---------- 탐색용 판(창 개수를 함께 들고 다님) ----------
  const VAL = [0, 2, 14, 90, 700, 0]; // 창 안에 내 돌 n개·상대 0개일 때 점수
  const ZOB = [0, 1, 2].map(() => Array.from({ length: SZ }, () => [(Math.random() * 4294967296) | 0, (Math.random() * 2097152) | 0]));
  const INF = 1e9, MATE = 1e7;
  function Search(board, turn) {
    this.b = new Int8Array(SZ);
    this.n = [null, new Int8Array(NW), new Int8Array(NW)];
    this.sc = [0, 0, 0];      // 색별 점수 합
    this.four = [0, 0, 0];    // 색별 '4개 + 빈칸 1' 창 수
    this.three = [0, 0, 0];   // 색별 '3개 + 빈칸 2' 창 수
    this.h1 = 0; this.h2 = 0;
    this.near = new Int16Array(SZ);
    this.count = 0; this.won = 0;
    for (let p = 0; p < SZ; p++) if (board[p]) this.put(p, board[p]);
    this.turn = turn;
    this.nodes = 0; this.deadline = Infinity; this.stop = false;
  }
  Search.prototype.tally = function (w, sign) {
    const a = this.n[1][w], z = this.n[2][w];
    if (a && !z) { this.sc[1] += sign * VAL[a]; if (a === 4) this.four[1] += sign; else if (a === 3) this.three[1] += sign; else if (a === 5) this.won = sign > 0 ? 1 : 0; }
    else if (z && !a) { this.sc[2] += sign * VAL[z]; if (z === 4) this.four[2] += sign; else if (z === 3) this.three[2] += sign; else if (z === 5) this.won = sign > 0 ? 2 : 0; }
  };
  Search.prototype.put = function (p, c) {
    const ws = CW[p], nc = this.n[c];
    for (let i = 0; i < ws.length; i++) { const w = ws[i]; this.tally(w, -1); nc[w]++; this.tally(w, 1); }
    this.b[p] = c; this.count++;
    this.h1 ^= ZOB[c][p][0]; this.h2 ^= ZOB[c][p][1];
    const nb = NEAR[p];
    for (let i = 0; i < nb.length; i++) this.near[nb[i]]++;
  };
  Search.prototype.take = function (p) {
    const c = this.b[p], ws = CW[p], nc = this.n[c];
    for (let i = 0; i < ws.length; i++) { const w = ws[i]; this.tally(w, -1); nc[w]--; this.tally(w, 1); }
    this.won = 0;
    this.b[p] = EMPTY; this.count--;
    this.h1 ^= ZOB[c][p][0]; this.h2 ^= ZOB[c][p][1];
    const nb = NEAR[p];
    for (let i = 0; i < nb.length; i++) this.near[nb[i]]--;
  };
  // color 가 바로 오목이 되는 빈칸들(최대 limit 개)
  Search.prototype.fiveCells = function (color, limit) {
    const out = [];
    if (!this.four[color]) return out;
    const a = this.n[color], z = this.n[3 - color];
    for (let w = 0; w < NW; w++) if (a[w] === 4 && !z[w]) {
      for (let k = 0; k < 5; k++) { const p = WC[w * 5 + k]; if (!this.b[p]) { if (!out.includes(p)) out.push(p); break; } }
      if (out.length >= limit) break;
    }
    return out;
  };
  // 자리 점수: 내가 두면 좋은 정도 + 상대가 두면 아픈 정도
  const ATT = [1, 6, 40, 260, 100000], DEF = [1, 5, 32, 210, 20000];
  Search.prototype.cellScore = function (p, c, attackOnly) {
    const ws = CW[p], a = this.n[c], z = this.n[3 - c];
    let s = CENTER[p];
    for (let i = 0; i < ws.length; i++) {
      const w = ws[i], m = a[w], o = z[w];
      if (!o) s += ATT[m];
      if (!m && !attackOnly) s += DEF[o];
    }
    return s;
  };
  // 둘 만한 자리 목록(점수 높은 순)
  Search.prototype.gen = function (c, width) {
    const list = [];
    for (let p = 0; p < SZ; p++) if (!this.b[p] && this.near[p]) list.push({ p, s: this.cellScore(p, c) });
    if (!list.length) { for (let p = 0; p < SZ; p++) if (!this.b[p]) list.push({ p, s: CENTER[p] }); }
    list.sort((x, y) => y.s - x.s);
    const out = [];
    for (let i = 0; i < list.length && out.length < width; i++) if (!isDoubleThree(this.b, list[i].p, c)) out.push(list[i].p);
    return out;
  };
  // 4를 계속 만들어서 이기는 첫 수(없으면 -1)
  Search.prototype.vcf = function (c, depth) {
    if ((++this.nodes & 255) === 0 && Date.now() > this.deadline) this.stop = true;
    if (this.stop) return -1;
    const mine = this.fiveCells(c, 1);
    if (mine.length) return mine[0];
    if (depth <= 0 || !this.three[c]) return -1;
    const o = 3 - c, must = this.fiveCells(o, 2);
    if (must.length > 1) return -1;
    const a = this.n[c], z = this.n[o], tried = new Set();
    for (let w = 0; w < NW; w++) {
      if (a[w] !== 3 || z[w]) continue;
      for (let k = 0; k < 5; k++) {
        const p = WC[w * 5 + k];
        if (this.b[p] || tried.has(p) || (must.length && must[0] !== p)) continue;
        tried.add(p);
        if (isDoubleThree(this.b, p, c)) continue;
        this.put(p, c);
        let ok = false;
        const win = this.fiveCells(c, 2);
        if (win.length && !this.fiveCells(o, 1).length) {
          if (win.length > 1) ok = true;
          else if (isDoubleThree(this.b, win[0], o)) ok = true; // 막을 자리가 상대에게 금수
          else { this.put(win[0], o); ok = !this.won && this.vcf(c, depth - 1) >= 0; this.take(win[0]); }
        }
        this.take(p);
        if (ok) return p;
        if (this.stop) return -1;
      }
    }
    return -1;
  };
  const TT_BITS = 18, TT_N = 1 << TT_BITS;
  Search.prototype.initTT = function () {
    this.tk1 = new Int32Array(TT_N); this.tk2 = new Int32Array(TT_N); this.td = new Int8Array(TT_N).fill(-1);
    this.tf = new Int8Array(TT_N); this.tv = new Int32Array(TT_N); this.tm = new Int16Array(TT_N).fill(-1);
  };
  // 음수맥스 알파베타. 막아야만 하는 수는 깊이를 쓰지 않는다
  Search.prototype.ab = function (c, depth, alpha, beta, ply, width) {
    if ((++this.nodes & 255) === 0 && Date.now() > this.deadline) this.stop = true;
    if (this.stop) return 0;
    const o = 3 - c;
    if (this.four[c]) return MATE - ply; // 다음 수에 오목
    const must = this.four[o] ? this.fiveCells(o, 2) : null;
    if (must && must.length > 1) return -(MATE - ply - 1);
    if (this.count >= SZ - 1) return 0;
    if (!must && depth <= 0) {
      if (this.three[c] && this.vcf(c, 3) >= 0) return MATE - ply - 4;
      return Math.round(this.sc[c] * 1.25 - this.sc[o]);
    }
    const h1 = this.h1 ^ (c === 1 ? 0x5bd1e995 : 0), slot = h1 & (TT_N - 1);
    let best = -INF, bm = -1, ttm = -1;
    if (this.tk1[slot] === h1 && this.tk2[slot] === this.h2 && this.td[slot] >= 0) {
      ttm = this.tm[slot];
      if (this.td[slot] >= depth) {
        const v = this.tv[slot], f = this.tf[slot];
        if (f === 0 || (f === 1 && v >= beta) || (f === 2 && v <= alpha)) return v;
      }
    }
    let ms;
    if (must) {
      if (isDoubleThree(this.b, must[0], c)) return -(MATE - ply - 1);
      ms = must;
    } else {
      ms = this.gen(c, width);
      const i = ms.indexOf(ttm);
      if (i > 0) { ms.splice(i, 1); ms.unshift(ttm); }
    }
    if (!ms.length) return 0;
    const a0 = alpha;
    for (const p of ms) {
      this.put(p, c);
      const v = -this.ab(o, must ? Math.min(depth, 12 - (ply >> 1)) - (ply > 20 ? 1 : 0) : depth - 1, -beta, -alpha, ply + 1, width);
      this.take(p);
      if (this.stop) return 0;
      if (v > best) { best = v; bm = p; if (v > alpha) alpha = v; if (alpha >= beta) break; }
    }
    this.tk1[slot] = h1; this.tk2[slot] = this.h2; this.td[slot] = Math.max(0, Math.min(100, depth)); this.tv[slot] = best; this.tm[slot] = bm;
    this.tf[slot] = best >= beta ? 1 : best <= a0 ? 2 : 0;
    return best;
  };
  // 맨 위: 한 수씩 깊게 → { move, score, depth, ranked }
  Search.prototype.root = function (c, maxDepth, ms, width) {
    this.initTT();
    this.deadline = Date.now() + ms;
    let moves = this.gen(c, width), best = { move: moves[0], score: -INF, depth: 0 };
    for (let d = 1; d <= maxDepth; d++) {
      let alpha = -INF, cur = null;
      const scored = [];
      for (const p of moves) {
        this.put(p, c);
        const v = -this.ab(3 - c, d - 1, -INF, -alpha, 1, width);
        this.take(p);
        if (this.stop) break;
        scored.push({ p, v });
        if (v > alpha) { alpha = v; cur = p; }
      }
      if (cur != null && (!this.stop || scored.length)) best = { move: cur, score: alpha, depth: d };
      if (this.stop) break;
      scored.sort((x, y) => y.v - x.v);
      moves = scored.map((x) => x.p);
      if (Math.abs(best.score) > MATE - 100) break;
    }
    return best;
  };

  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  // 입문·중급·고급: 한 수 앞만 보고 정도껏 실수한다(EASY 표) · 지옥: 3수 · 힌트: 시간 안에서 최대한 깊게 + VCF
  // 난이도 번호 = 컴퓨터 세기(랭킹 판 번호와 같아서 바꾸지 않는다): 4 입문 · 5 중급 · 1 고급(옛 입문) · 2 지옥(옛 보통) · 3 힌트 전용(옛 고수) — dev.md #100
  // 쉬운 단계의 사람 같은 실수: five 다섯 개 완성을 봄 · block 상대 4를 막음 · blind 상대 수를 아예 안 봄 · lo 점수 흔들림(작을수록 엉뚱)
  const EASY = {
    4: { five: 0.85, block: 0.6, blind: 0.65, lo: 0.1, n: 24 },
    5: { five: 0.95, block: 0.78, blind: 0.45, lo: 0.3, n: 18 },
    1: { five: 1, block: 0.92, blind: 0.3, lo: 0.45, n: 14 },
  };
  function think(state, level, opt) {
    const c = state.turn, s = new Search(state.b, c), o = 3 - c;
    const ms3 = (opt && opt.ms) || 1600;
    if (!s.count) return { move: idx(7, 7) };
    if (s.count === 1 && s.b[idx(7, 7)]) return { move: idx(7 + pick([-1, 1]), 7 + pick([-1, 0, 1])) };
    const five = s.fiveCells(c, 1);
    const e = EASY[level];
    if (five.length && (!e || Math.random() < e.five)) return { move: five[0] };
    const block = s.fiveCells(o, 2).filter((p) => !isDoubleThree(s.b, p, c));
    if (e) {
      if (block.length && Math.random() < e.block) return { move: block[0] };
      // 가끔은 상대 수를 안 보고 자기 모양만 만든다(열린 3을 놓침)
      const blind = Math.random() < e.blind;
      const list = s.gen(c, e.n).map((p) => ({ p, v: s.cellScore(p, c, blind) * (e.lo + Math.random() * (1.2 - e.lo)) }));
      list.sort((x, y) => y.v - x.v);
      return { move: list.length ? list[0].p : -1 };
    }
    if (block.length) return { move: block[0] };
    if (level === 2) {
      const v = s.vcf(c, 2);
      if (v >= 0) return { move: v };
      const r = s.root(c, 3, 900, 10);
      // 초반에는 비슷하게 좋은 수를 섞어서 매번 다른 판이 되게
      if (s.count < 6 && Math.random() < 0.35) return { move: pick(s.gen(c, 4)) };
      return r;
    }
    s.deadline = Date.now() + 350;
    const v = s.vcf(c, 12);
    if (v >= 0) return { move: v, vcf: true };
    s.stop = false;
    return s.root(c, 14, ms3, 14);
  }

  const api = { N, SZ, EMPTY, BLACK, WHITE, idx, rowOf, colOf, initial, isLegal, isDoubleThree, forbidden, hasMove, play, fiveAt, think, Search };
  root.OmokEngine = api;

  if (typeof root.importScripts === "function" && typeof root.document === "undefined") {
    root.onmessage = (e) => {
      const { id, state, level } = e.data;
      root.postMessage({ id, move: think(state, level).move });
    };
  }
})(typeof self !== "undefined" ? self : globalThis);
