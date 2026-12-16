/* 왓바랩 체스 — 규칙·컴퓨터 (planning/dev.md #93). 화면은 chess.js. Web Worker 로도, 그냥 스크립트로도 돈다.
 * 판: Int8Array(64), 칸 = 행*8+열, 행 0 = 8랭크(흑 쪽, 위), 행 7 = 1랭크(백 쪽, 아래).
 * 기물: 1 P 폰 · 2 N 나이트 · 3 B 비숍 · 4 R 룩 · 5 Q 퀸 · 6 K 킹 — 양수 = 백, 음수 = 흑. 백이 먼저 둔다.
 * 수: from | to<<6 | promo<<12 (promo = 승진 기물 2~5, 없으면 0)
 * 국면: { b, side, castle(1 백킹쪽 2 백퀸쪽 4 흑킹쪽 8 흑퀸쪽), ep(앙파상 칸 또는 -1), half(50수 규칙) }
 */
(function (root) {
  "use strict";
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  const VAL = [0, 100, 320, 330, 500, 900, 0];
  const MATE = 100000;

  const row = (s) => s >> 3, col = (s) => s & 7;
  const mv = (f, t, pr) => f | (t << 6) | ((pr || 0) << 12);
  const mFrom = (m) => m & 63, mTo = (m) => (m >> 6) & 63, mPromo = (m) => m >> 12;

  // ---------- 미리 계산한 이동 ----------
  const KNIGHT = [], KING = [], RAYS = { d: [], o: [] };
  const KD = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const GD = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const DD = [[-1, -1], [-1, 1], [1, -1], [1, 1]], OD = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (let s = 0; s < 64; s++) {
    const r = row(s), c = col(s);
    const on = (rr, cc) => rr >= 0 && rr < 8 && cc >= 0 && cc < 8;
    KNIGHT[s] = KD.filter(([a, b]) => on(r + a, c + b)).map(([a, b]) => (r + a) * 8 + c + b);
    KING[s] = GD.filter(([a, b]) => on(r + a, c + b)).map(([a, b]) => (r + a) * 8 + c + b);
    for (const [key, dirs] of [["d", DD], ["o", OD]]) {
      RAYS[key][s] = dirs.map(([a, b]) => {
        const ray = [];
        for (let k = 1; on(r + a * k, c + b * k); k++) ray.push((r + a * k) * 8 + c + b * k);
        return ray;
      }).filter((x) => x.length);
    }
  }

  // ---------- 위치 점수 (백 기준, 행 0 = 8랭크). 흑은 위아래를 뒤집어 쓴다 ----------
  const PST = {
    1: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    2: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    3: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    4: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    5: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    6: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
    7: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50],
  };
  const mirror = (s) => (7 - row(s)) * 8 + col(s);

  // ---------- 처음 배치 ----------
  function initial() {
    const b = new Int8Array(64);
    const back = [R, N, B, Q, K, B, N, R];
    for (let c = 0; c < 8; c++) {
      b[c] = -back[c]; b[8 + c] = -P;
      b[48 + c] = P; b[56 + c] = back[c];
    }
    return { b, side: 1, castle: 15, ep: -1, half: 0 };
  }

  // ---------- 공격 받는지 ----------
  function attacked(b, s, by) {
    const r = row(s), c = col(s);
    // 폰: 백 폰은 위(행 -1)로 공격하므로, s 를 공격하는 백 폰은 s 의 한 행 아래에 있다
    const pr = by > 0 ? r + 1 : r - 1;
    if (pr >= 0 && pr < 8) {
      if (c > 0 && b[pr * 8 + c - 1] === P * by) return true;
      if (c < 7 && b[pr * 8 + c + 1] === P * by) return true;
    }
    for (const t of KNIGHT[s]) if (b[t] === N * by) return true;
    for (const t of KING[s]) if (b[t] === K * by) return true;
    for (const ray of RAYS.d[s]) for (const t of ray) { const p = b[t]; if (p) { if (p === B * by || p === Q * by) return true; break; } }
    for (const ray of RAYS.o[s]) for (const t of ray) { const p = b[t]; if (p) { if (p === R * by || p === Q * by) return true; break; } }
    return false;
  }
  function kingSq(b, side) { const k = K * side; for (let s = 0; s < 64; s++) if (b[s] === k) return s; return -1; }
  function inCheck(pos, side) {
    const sd = side == null ? pos.side : side;
    const k = kingSq(pos.b, sd);
    return k >= 0 && attacked(pos.b, k, -sd);
  }

  // ---------- 수 만들기 (킹이 잡히는지는 따로 거른다) ----------
  function gen(pos, capsOnly) {
    const b = pos.b, side = pos.side, out = [];
    const fwd = side > 0 ? -8 : 8, startR = side > 0 ? 6 : 1, lastR = side > 0 ? 0 : 7;
    for (let s = 0; s < 64; s++) {
      const p = b[s];
      if (!p || (p > 0) !== (side > 0)) continue;
      const t = p * side, r = row(s), c = col(s);
      if (t === P) {
        const one = s + fwd;
        if (!b[one]) {
          if (row(one) === lastR) { out.push(mv(s, one, Q)); if (!capsOnly) out.push(mv(s, one, R), mv(s, one, B), mv(s, one, N)); }
          else if (!capsOnly) {
            out.push(mv(s, one));
            if (r === startR && !b[one + fwd]) out.push(mv(s, one + fwd));
          }
        }
        for (const dc of [-1, 1]) {
          const cc = c + dc;
          if (cc < 0 || cc > 7) continue;
          const to = one + dc, q = b[to];
          if ((q && (q > 0) !== (side > 0)) || to === pos.ep) {
            if (row(to) === lastR) { out.push(mv(s, to, Q)); if (!capsOnly) out.push(mv(s, to, R), mv(s, to, B), mv(s, to, N)); }
            else out.push(mv(s, to));
          }
        }
      } else if (t === N || t === K) {
        for (const to of (t === N ? KNIGHT : KING)[s]) {
          const q = b[to];
          if (q && (q > 0) === (side > 0)) continue;
          if (capsOnly && !q) continue;
          out.push(mv(s, to));
        }
        if (t === K && !capsOnly) castles(pos, s, out);
      } else {
        const sets = t === B ? [RAYS.d[s]] : t === R ? [RAYS.o[s]] : [RAYS.d[s], RAYS.o[s]];
        for (const rays of sets) for (const ray of rays) for (const to of ray) {
          const q = b[to];
          if (q) { if ((q > 0) !== (side > 0)) out.push(mv(s, to)); break; }
          if (!capsOnly) out.push(mv(s, to));
        }
      }
    }
    return out;
  }
  function castles(pos, s, out) {
    const b = pos.b, side = pos.side, cr = pos.castle;
    if (side > 0 && s === 60) {
      if (cr & 1 && !b[61] && !b[62] && b[63] === R && !attacked(b, 60, -1) && !attacked(b, 61, -1) && !attacked(b, 62, -1)) out.push(mv(60, 62));
      if (cr & 2 && !b[59] && !b[58] && !b[57] && b[56] === R && !attacked(b, 60, -1) && !attacked(b, 59, -1) && !attacked(b, 58, -1)) out.push(mv(60, 58));
    } else if (side < 0 && s === 4) {
      if (cr & 4 && !b[5] && !b[6] && b[7] === -R && !attacked(b, 4, 1) && !attacked(b, 5, 1) && !attacked(b, 6, 1)) out.push(mv(4, 6));
      if (cr & 8 && !b[3] && !b[2] && !b[1] && b[0] === -R && !attacked(b, 4, 1) && !attacked(b, 3, 1) && !attacked(b, 2, 1)) out.push(mv(4, 2));
    }
  }
  const CASTLE_MASK = new Array(64).fill(15);
  CASTLE_MASK[60] = 15 & ~3; CASTLE_MASK[63] = 15 & ~1; CASTLE_MASK[56] = 15 & ~2;
  CASTLE_MASK[4] = 15 & ~12; CASTLE_MASK[7] = 15 & ~4; CASTLE_MASK[0] = 15 & ~8;

  // 수를 둔 새 국면 (원래 국면은 그대로). 잡힌 기물·특수 수 정보도 함께 돌려준다
  function make(pos, m) {
    const b = pos.b.slice(), f = mFrom(m), t = mTo(m), pr = mPromo(m);
    const p = b[f], side = pos.side;
    let cap = b[t], epCap = -1, rook = null;
    if (Math.abs(p) === P && t === pos.ep && !cap) { epCap = t - (side > 0 ? -8 : 8); cap = b[epCap]; b[epCap] = 0; }
    b[t] = pr ? pr * side : p;
    b[f] = 0;
    if (Math.abs(p) === K && Math.abs(t - f) === 2) {
      const rf = t > f ? f + 3 : f - 4, rt = t > f ? f + 1 : f - 1;
      b[rt] = b[rf]; b[rf] = 0;
      rook = [rf, rt];
    }
    const ep = Math.abs(p) === P && Math.abs(t - f) === 16 ? (f + t) >> 1 : -1;
    return {
      b, side: -side,
      castle: pos.castle & CASTLE_MASK[f] & CASTLE_MASK[t],
      ep,
      half: Math.abs(p) === P || cap ? 0 : pos.half + 1,
      cap, epCap, rook,
    };
  }
  function legalMoves(pos) {
    const out = [];
    for (const m of gen(pos, false)) {
      const np = make(pos, m);
      if (!inCheck(np, pos.side)) out.push(m);
    }
    return out;
  }

  // ---------- 판정 ----------
  function key(pos) {
    return pos.side + ":" + pos.castle + ":" + pos.ep + ":" + Array.prototype.join.call(pos.b, ",");
  }
  function material(b, side) {
    let v = 0;
    for (let s = 0; s < 64; s++) if (b[s] && (b[s] > 0) === (side > 0)) v += VAL[Math.abs(b[s])];
    return v;
  }
  function insufficient(b) {
    let minors = [0, 0];
    for (let s = 0; s < 64; s++) {
      const p = b[s], t = Math.abs(p);
      if (!p || t === K) continue;
      if (t === P || t === R || t === Q) return false;
      minors[p > 0 ? 0 : 1]++;
    }
    return minors[0] <= 1 && minors[1] <= 1;
  }
  // seen: { 국면 key: 나온 횟수 } (이 국면 포함)
  function status(pos, seen) {
    const legal = legalMoves(pos);
    if (!legal.length) return inCheck(pos) ? { over: true, winner: -pos.side, reason: "mate" } : { over: true, winner: 0, reason: "stalemate" };
    if (insufficient(pos.b)) return { over: true, winner: 0, reason: "material" };
    if (pos.half >= 100) return { over: true, winner: 0, reason: "fifty" };
    if (seen && seen[key(pos)] >= 3) return { over: true, winner: 0, reason: "repeat" };
    return { over: false, legal };
  }

  // ---------- 평가 (둘 차례 쪽 기준) ----------
  function evaluate(pos) {
    const b = pos.b;
    let mat = [0, 0], v = 0, queens = 0, wk = -1, bk = -1;
    for (let s = 0; s < 64; s++) {
      const p = b[s];
      if (!p) continue;
      const t = Math.abs(p);
      if (t === Q) queens++;
      if (t === K) { if (p > 0) wk = s; else bk = s; continue; }
      if (t !== P) mat[p > 0 ? 0 : 1] += VAL[t];
      const ps = PST[t][p > 0 ? s : mirror(s)];
      v += p > 0 ? VAL[t] + ps : -(VAL[t] + ps);
    }
    const end = queens === 0 || (mat[0] <= 1300 && mat[1] <= 1300);
    const kt = end ? 7 : 6;
    if (wk >= 0) v += PST[kt][wk];
    if (bk >= 0) v -= PST[kt][mirror(bk)];
    // 끝내기: 크게 이기는 쪽은 상대 킹을 가장자리로 몰고 내 킹을 붙인다(체크메이트를 끝까지 해내도록)
    if (end && wk >= 0 && bk >= 0) {
      const lead = v;
      if (Math.abs(lead) > 250) {
        const loser = lead > 0 ? bk : wk, winner = lead > 0 ? wk : bk;
        const edge = Math.max(3 - row(loser), row(loser) - 4) + Math.max(3 - col(loser), col(loser) - 4);
        const dist = Math.abs(row(loser) - row(winner)) + Math.abs(col(loser) - col(winner));
        const bonus = edge * 12 + (14 - dist) * 5;
        v += lead > 0 ? bonus : -bonus;
      }
    }
    return pos.side > 0 ? v : -v;
  }

  // ---------- 찾기 ----------
  class Abort {}
  function search(pos, opts) {
    const deadline = Date.now() + opts.timeMs;
    const maxDepth = opts.depth;
    const seen = opts.seen || {};
    let nodes = 0;
    const killers = [];
    const path = [];

    function order(p, ms, ply) {
      const b = p.b, sc = new Array(ms.length);
      for (let i = 0; i < ms.length; i++) {
        const m = ms[i], q = b[mTo(m)];
        sc[i] = q ? 10000 + VAL[Math.abs(q)] * 10 - VAL[Math.abs(b[mFrom(m)])] : mPromo(m) ? 9000 : killers[ply] === m ? 5000 : 0;
      }
      const idx = ms.map((_, i) => i).sort((a, c) => sc[c] - sc[a]);
      return idx.map((i) => ms[i]);
    }
    function quiesce(p, alpha, beta, ply) {
      if (opts.naive) return evaluate(p);
      if ((++nodes & 2047) === 0 && Date.now() > deadline) throw new Abort();
      const stand = evaluate(p);
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
      if (ply > 30) return stand;
      for (const m of order(p, gen(p, true), ply)) {
        const np = make(p, m);
        if (inCheck(np, p.side)) continue;
        const v = -quiesce(np, -beta, -alpha, ply + 1);
        if (v >= beta) return v;
        if (v > alpha) alpha = v;
      }
      return alpha;
    }
    function ab(p, depth, alpha, beta, ply) {
      if ((++nodes & 2047) === 0 && Date.now() > deadline) throw new Abort();
      if (p.half >= 100) return 0;
      const k = key(p);
      if (path.includes(k) || seen[k] >= 2) return 0; // 되풀이 = 무승부 쪽으로 본다
      const check = inCheck(p);
      if (check && ply < 20) depth++; // 체크 받으면 한 수 더 본다
      if (depth <= 0) return quiesce(p, alpha, beta, ply);
      path.push(k);
      let best = -MATE - 1, any = false;
      try {
        for (const m of order(p, gen(p, false), ply)) {
          const np = make(p, m);
          if (inCheck(np, p.side)) continue;
          any = true;
          const v = -ab(np, depth - 1, -beta, -alpha, ply + 1);
          if (v > best) best = v;
          if (v > alpha) alpha = v;
          if (alpha >= beta) { if (!p.b[mTo(m)]) killers[ply] = m; break; }
        }
      } finally { path.pop(); }
      if (!any) return check ? -MATE + ply : 0;
      return best;
    }

    let root = legalMoves(pos);
    if (!root.length) return { move: -1, score: 0, depth: 0 };
    const noise = opts.noise || 0, rnd = opts.random || Math.random;
    let scores = new Map(root.map((m) => [m, 0]));
    let done = 0;
    root = order(pos, root, 0);
    for (let d = 1; d <= maxDepth; d++) {
      const cur = new Map();
      try {
        let alpha = -MATE - 1;
        path.push(key(pos));
        for (const m of root) {
          const np = make(pos, m);
          const v = -ab(np, d - 1, -MATE - 1, noise ? MATE + 1 : -alpha, 1);
          cur.set(m, v);
          if (v > alpha) alpha = v;
        }
        path.pop();
      } catch (e) {
        if (!(e instanceof Abort)) throw e;
        path.length = 0;
        break;
      }
      scores = cur;
      done = d;
      root = root.slice().sort((x, y) => cur.get(y) - cur.get(x));
      if (cur.get(root[0]) >= MATE - 100) break; // 메이트를 찾았으면 그만
    }
    let best = root[0], bestV = -Infinity;
    for (const m of root) {
      let v = scores.get(m);
      if (noise && Math.abs(v) < MATE - 1000) v += rnd() * noise;
      if (opts.miss && pos.b[mTo(m)]) v -= 5000; // 잡을 수 있는 걸 못 봄
      if (v > bestV) { bestV = v; best = m; }
    }
    return { move: best, score: scores.get(best), depth: done, nodes };
  }

  // 난이도 번호 = 컴퓨터 세기(랭킹 판 번호와 같아서 바꾸지 않는다): 4 입문 · 5 중급 · 1 고급(옛 입문) · 2 지옥(옛 보통) · 3 힌트 전용(옛 고수) — dev.md #100
  // (1번은 장기처럼 1수 앞만 + 크게 흔들림 + 4번 중 1번 아무 수)
  const LEVELS = {
    1: { depth: 1, timeMs: 300, noise: 300, blunder: 0.25 },
    2: { depth: 3, timeMs: 1200, noise: 35 },
    3: { depth: 5, timeMs: 2000, noise: 0 },
    4: { depth: 1, timeMs: 300, noise: 380, blunder: 0.35, naive: 0.8, miss: 0.5 },
    5: { depth: 1, timeMs: 300, noise: 330, blunder: 0.3, naive: 0.4, miss: 0.25 },
  };
  function think(pos, level, seen) {
    const o = LEVELS[level] || LEVELS[2];
    const p = { b: Int8Array.from(pos.b), side: pos.side, castle: pos.castle, ep: pos.ep, half: pos.half };
    if (o.blunder && Math.random() < o.blunder) {
      const ms = legalMoves(p);
      if (ms.length) {
        // 아무 수라도 바로 메이트 당하는 수는 피한다(너무 어이없지 않게)
        const ok = ms.filter((m) => { const np = make(p, m); return !legalMoves(np).some((r) => { const nn = make(np, r); return !legalMoves(nn).length && inCheck(nn); }); });
        const pool = ok.length ? ok : ms;
        return { move: pool[Math.floor(Math.random() * pool.length)], score: 0, depth: 0 };
      }
    }
    return search(p, { depth: o.depth, timeMs: o.timeMs, noise: o.noise, seen: seen || {}, naive: Math.random() < (o.naive || 0), miss: Math.random() < (o.miss || 0) });
  }

  const api = { P, N, B, R, Q, K, VAL, MATE, initial, gen, make, legalMoves, inCheck, attacked, status, key, material, evaluate, think, row, col, mv, mFrom, mTo, mPromo };
  root.ChessEngine = api;

  // Web Worker 로 쓰일 때
  if (typeof root.importScripts === "function" && typeof root.document === "undefined") {
    root.onmessage = (e) => {
      const { id, pos, level, seen } = e.data;
      const r = think(pos, level, seen);
      root.postMessage({ id, move: r.move, score: r.score, depth: r.depth });
    };
  }
})(typeof self !== "undefined" ? self : globalThis);
