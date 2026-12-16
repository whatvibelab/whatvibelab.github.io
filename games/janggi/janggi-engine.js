/* 왓바랩 장기 엔진 (planning/dev.md #91) — 규칙(수 만들기·장군 판정)과 컴퓨터 생각(알파베타 탐색).
 * 브라우저 창과 Web Worker 양쪽에서 돈다. 화면 코드는 janggi.js.
 *
 * 판: 10줄 × 9줄 교차점 90칸, 칸 번호 = 줄(0~9, 위→아래) × 9 + 칸(0~8, 왼→오).
 * 한(漢)이 위(0~3줄), 초(楚)가 아래(6~9줄). 초가 먼저 둔다.
 * 기물 값: 초는 +, 한은 −.  1 궁 · 2 사 · 3 상 · 4 마 · 5 차 · 6 포 · 7 졸(병)
 * 수 = 출발칸 × 90 + 도착칸, 한 수 쉬기 = -1.
 */
(function (root) {
  "use strict";
  const K = 1, A = 2, E = 3, H = 4, R = 5, C = 6, P = 7;
  const PASS = -1;
  // 점수(장기 기물 점수 × 100): 차 13 · 포 7 · 마 5 · 상 3 · 사 3 · 졸 2
  const VAL = [0, 0, 300, 300, 500, 1300, 700, 200];
  const POINTS = [0, 0, 3, 3, 5, 13, 7, 2];
  const MATE = 1000000;

  const row = (s) => (s / 9) | 0;
  const col = (s) => s % 9;
  const on = (r, c) => r >= 0 && r < 10 && c >= 0 && c < 9;

  // ---------- 미리 계산해 두는 길 ----------
  const inPal = new Uint8Array(90); // 궁성 안이면 1
  for (const r of [0, 1, 2, 7, 8, 9]) for (let c = 3; c <= 5; c++) inPal[r * 9 + c] = 1;

  // 궁성 대각선: 모서리 → [가운데, 맞은편 모서리], 가운데 → [모서리] 네 갈래
  const palRays = Array.from({ length: 90 }, () => []);
  [[3, 13, 23], [5, 13, 21], [66, 76, 86], [68, 76, 84]].forEach(([a, m, b]) => {
    palRays[a].push([m, b]);
    palRays[b].push([m, a]);
    palRays[m].push([a], [b]);
  });

  const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const orthRays = [];
  const horseM = [];
  const elephM = [];
  for (let s = 0; s < 90; s++) {
    const r = row(s), c = col(s);
    orthRays.push(
      ORTH.map(([dr, dc]) => {
        const ray = [];
        for (let rr = r + dr, cc = c + dc; on(rr, cc); rr += dr, cc += dc) ray.push(rr * 9 + cc);
        return ray;
      }).filter((ray) => ray.length)
    );
    const hm = [], em = [];
    for (const [dr, dc] of ORTH) {
      if (!on(r + dr, c + dc)) continue;
      const b1 = (r + dr) * 9 + (c + dc);
      for (const sgn of [-1, 1]) {
        const pr = dc ? sgn : 0, pc = dr ? sgn : 0; // 옆 방향
        const hr = r + 2 * dr + pr, hc = c + 2 * dc + pc;
        if (on(hr, hc)) hm.push([b1, hr * 9 + hc]);
        const er = r + 3 * dr + 2 * pr, ec = c + 3 * dc + 2 * pc;
        if (on(er, ec)) em.push([b1, hr * 9 + hc, er * 9 + ec]);
      }
    }
    horseM.push(hm);
    elephM.push(em);
  }

  // ---------- 처음 판 ----------
  // 상차림(왼쪽부터 내 쪽에서 본 마·상 순서): 0 마상마상 · 1 상마상마 · 2 마상상마 · 3 상마마상
  const SETUPS = [[H, E, H, E], [E, H, E, H], [H, E, E, H], [E, H, H, E]];
  function initialBoard(choSetup, hanSetup) {
    const b = new Int8Array(90);
    const place = (side, setup) => {
      const back = side > 0 ? 9 : 0, kingR = side > 0 ? 8 : 1, canR = side > 0 ? 7 : 2, solR = side > 0 ? 6 : 3;
      // 내 쪽에서 본 왼쪽: 초는 0번 칸, 한은 8번 칸
      const cols = side > 0 ? [1, 2, 6, 7] : [7, 6, 2, 1];
      b[back * 9 + 0] = R * side; b[back * 9 + 8] = R * side;
      b[back * 9 + 3] = A * side; b[back * 9 + 5] = A * side;
      SETUPS[setup].forEach((p, i) => (b[back * 9 + cols[i]] = p * side));
      b[kingR * 9 + 4] = K * side;
      b[canR * 9 + 1] = C * side; b[canR * 9 + 7] = C * side;
      for (const c of [0, 2, 4, 6, 8]) b[solR * 9 + c] = P * side;
    };
    place(1, choSetup);
    place(-1, hanSetup);
    return b;
  }

  // ---------- 수 만들기 (자기 궁이 잡히는지는 따지지 않는 '그냥 수') ----------
  function gen(b, side, out, capOnly) {
    const push = (s, d) => {
      const q = b[d];
      if (q) { if ((q > 0) === (side > 0)) return; }
      else if (capOnly) return;
      out.push(s * 90 + d);
    };
    for (let s = 0; s < 90; s++) {
      const p = b[s];
      if (!p || (p > 0) !== (side > 0)) continue;
      const t = p > 0 ? p : -p;
      if (t === K || t === A) {
        const r = row(s), c = col(s);
        for (const [dr, dc] of ORTH) {
          const rr = r + dr, cc = c + dc;
          if (on(rr, cc) && inPal[rr * 9 + cc]) push(s, rr * 9 + cc);
        }
        for (const ray of palRays[s]) push(s, ray[0]);
      } else if (t === P) {
        const r = row(s), c = col(s), fr = r - side; // 초는 위로(줄 번호 감소), 한은 아래로
        if (fr >= 0 && fr <= 9) push(s, fr * 9 + c);
        if (c > 0) push(s, s - 1);
        if (c < 8) push(s, s + 1);
        for (const ray of palRays[s]) if (row(ray[0]) === fr) push(s, ray[0]);
      } else if (t === H) {
        for (const [blk, d] of horseM[s]) if (!b[blk]) push(s, d);
      } else if (t === E) {
        for (const [b1, b2, d] of elephM[s]) if (!b[b1] && !b[b2]) push(s, d);
      } else if (t === R) {
        for (const ray of orthRays[s]) slide(b, s, ray, side, out, capOnly);
        for (const ray of palRays[s]) slide(b, s, ray, side, out, capOnly);
      } else if (t === C) {
        for (const ray of orthRays[s]) jump(b, s, ray, side, out, capOnly);
        for (const ray of palRays[s]) if (ray.length === 2) jump(b, s, ray, side, out, capOnly);
      }
    }
    return out;
  }
  function slide(b, s, ray, side, out, capOnly) {
    for (let i = 0; i < ray.length; i++) {
      const d = ray[i], q = b[d];
      if (!q) { if (!capOnly) out.push(s * 90 + d); continue; }
      if ((q > 0) !== (side > 0)) out.push(s * 90 + d);
      return;
    }
  }
  // 포: 포가 아닌 기물 하나를 넘어서만 움직이고, 포는 잡지 못한다
  function jump(b, s, ray, side, out, capOnly) {
    let i = 0;
    while (i < ray.length && !b[ray[i]]) i++;
    if (i >= ray.length || Math.abs(b[ray[i]]) === C) return;
    for (i++; i < ray.length; i++) {
      const d = ray[i], q = b[d];
      if (!q) { if (!capOnly) out.push(s * 90 + d); continue; }
      if ((q > 0) !== (side > 0) && Math.abs(q) !== C) out.push(s * 90 + d);
      return;
    }
  }

  function kingSq(b, side) {
    for (const s of [3, 4, 5, 12, 13, 14, 21, 22, 23, 66, 67, 68, 75, 76, 77, 84, 85, 86]) if (b[s] === K * side) return s;
    return -1;
  }
  function inCheck(b, side) {
    const k = kingSq(b, side);
    if (k < 0) return true;
    const mv = gen(b, -side, [], true);
    for (let i = 0; i < mv.length; i++) if (mv[i] % 90 === k) return true;
    return false;
  }
  function legalMoves(b, side) {
    const out = [];
    for (const m of gen(b, side, [], false)) {
      const f = (m / 90) | 0, t = m % 90, cap = b[t];
      b[t] = b[f]; b[f] = 0;
      if (!inCheck(b, side)) out.push(m);
      b[f] = b[t]; b[t] = cap;
    }
    return out;
  }
  function points(b, side) {
    let n = 0;
    for (let s = 0; s < 90; s++) if (b[s] && (b[s] > 0) === (side > 0)) n += POINTS[Math.abs(b[s])];
    return n;
  }

  // ---------- 형세 판단 (초 기준 점수) ----------
  // 졸은 앞으로 나갈수록, 마·포는 가운데 가까울수록 조금 더 쳐준다.
  const POS = [];
  for (let t = 0; t <= 7; t++) {
    POS.push(new Int16Array(90));
    for (let s = 0; s < 90; s++) {
      const r = row(s), c = col(s), center = 4 - Math.abs(4 - c);
      let v = 0;
      if (t === P) v = Math.max(0, 6 - r) * 12 + (r <= 2 && c >= 3 && c <= 5 ? 25 : 0) - (r <= 0 ? 30 : 0);
      else if (t === H) v = center * 6 + (r >= 3 && r <= 7 ? 10 : 0) - (r === 9 ? 10 : 0);
      else if (t === C) v = (c === 4 ? 12 : 0) + (r === 7 || r === 8 ? 8 : 0);
      else if (t === R) v = (r <= 3 ? 12 : 0) + center * 2;
      else if (t === E) v = center * 3;
      POS[t][s] = v; // 초 쪽 기준. 한은 위아래를 뒤집어서 본다.
    }
  }
  function evaluate(b) {
    let v = 0;
    for (let s = 0; s < 90; s++) {
      const p = b[s];
      if (!p) continue;
      if (p > 0) v += VAL[p] + POS[p][s];
      else v -= VAL[-p] + POS[-p][89 - s];
    }
    return v;
  }

  // ---------- 컴퓨터 생각 ----------
  class Abort extends Error {}
  function search(b, side, opts) {
    const deadline = Date.now() + (opts.timeMs || 1000);
    const maxDepth = opts.depth || 3;
    let nodes = 0;
    const killers = [];

    const order = (mv, ply) => {
      const sc = new Int32Array(mv.length);
      for (let i = 0; i < mv.length; i++) {
        const m = mv[i], q = b[m % 90];
        sc[i] = q ? 10000 + VAL[Math.abs(q)] * 10 - VAL[Math.abs(b[(m / 90) | 0])] : killers[ply] === m ? 5000 : 0;
      }
      const idx = Array.from(mv.keys()).sort((x, y) => sc[y] - sc[x]);
      return idx.map((i) => mv[i]);
    };

    function qs(side, alpha, beta, ply) {
      if (opts.naive) return evaluate(b) * side;
      if ((++nodes & 2047) === 0 && Date.now() > deadline) throw new Abort();
      const stand = evaluate(b) * side;
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
      const mv = order(gen(b, side, [], true), 60);
      for (const m of mv) {
        const f = (m / 90) | 0, t = m % 90, cap = b[t];
        if (Math.abs(cap) === K) return MATE - ply;
        b[t] = b[f]; b[f] = 0;
        const v = -qs(-side, -beta, -alpha, ply + 1);
        b[f] = b[t]; b[t] = cap;
        if (v >= beta) return v;
        if (v > alpha) alpha = v;
      }
      return alpha;
    }

    function ab(side, depth, alpha, beta, ply) {
      if (depth <= 0) return qs(side, alpha, beta, ply);
      if ((++nodes & 2047) === 0 && Date.now() > deadline) throw new Abort();
      const mv = order(gen(b, side, [], false), ply);
      let best = -MATE;
      for (const m of mv) {
        const f = (m / 90) | 0, t = m % 90, cap = b[t];
        if (Math.abs(cap) === K) return MATE - ply;
        b[t] = b[f]; b[f] = 0;
        const v = -ab(-side, depth - 1, -beta, -alpha, ply + 1);
        b[f] = b[t]; b[t] = cap;
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) { if (!cap) killers[ply] = m; break; }
      }
      // 둘 수 있는 수가 모두 궁을 내주는 경우 = 외통(장기는 쉬기가 있지만 탐색에선 단순하게 본다)
      return best;
    }

    // 뿌리: 규칙에 맞는 수만, 깊이를 1씩 늘려 가며 (시간이 다 되면 직전 깊이 결과를 씀)
    let root = legalMoves(b, side);
    if (!root.length) return { move: PASS, score: 0, depth: 0 };
    const seen = opts.seen || {};
    const noise = opts.noise || 0;
    const rnd = opts.random || Math.random;
    let scores = new Map(root.map((m) => [m, 0]));
    let done = 0;
    for (let d = 1; d <= maxDepth; d++) {
      const cur = new Map();
      try {
        let alpha = -MATE - 1;
        for (const m of root) {
          const f = (m / 90) | 0, t = m % 90, cap = b[t];
          b[t] = b[f]; b[f] = 0;
          let v;
          try {
            // 노이즈가 있으면 모든 수의 실제 점수를 알아야 해서 창을 넓게 둔다
            v = -ab(-side, d - 1, -MATE - 1, noise ? MATE + 1 : -alpha, 1);
          } finally {
            b[f] = b[t]; b[t] = cap;
          }
          cur.set(m, v);
          if (v > alpha) alpha = v;
        }
      } catch (e) {
        if (!(e instanceof Abort)) throw e;
        break;
      }
      scores = cur;
      done = d;
      root = root.slice().sort((x, y) => cur.get(y) - cur.get(x));
      if (cur.get(root[0]) >= MATE - 50) break; // 외통수를 찾았으면 그만
    }
    // 같은 판을 되풀이하는 수는 조금 깎고, 난이도별 흔들림(노이즈)을 더해 고른다
    let best = root[0], bestV = -Infinity;
    for (const m of root) {
      let v = scores.get(m);
      if (seen[keyAfter(b, side, m)]) v -= 60;
      if (noise && Math.abs(v) < MATE - 1000) v += rnd() * noise;
      if (opts.miss && b[m % 90]) v -= 5000; // 잡을 수 있는 걸 못 봄
      if (v > bestV) { bestV = v; best = m; }
    }
    return { move: best, score: scores.get(best), depth: done, nodes };
  }

  function key(b, side) {
    return side + ":" + Array.prototype.join.call(b, ",");
  }
  function keyAfter(b, side, m) {
    const f = (m / 90) | 0, t = m % 90, cap = b[t];
    b[t] = b[f]; b[f] = 0;
    const k = key(b, -side);
    b[f] = b[t]; b[t] = cap;
    return k;
  }

  // 난이도 번호 = 컴퓨터 세기(랭킹 판 번호와 같아서 바꾸지 않는다): 4 입문 · 5 중급 · 1 고급(옛 입문) · 2 지옥(옛 보통) · 3 힌트 전용(옛 고수) — dev.md #100
  // 1번(2026-12-13 woody "너무 어렵다"): 1수 앞만 읽고, 흔들림을 크게(마·포 정도는 놓침), 4번 중 1번은 아무 수나 둔다
  const LEVELS = {
    1: { depth: 1, timeMs: 300, noise: 650, blunder: 0.25 },
    2: { depth: 3, timeMs: 1200, noise: 40 },
    3: { depth: 6, timeMs: 1800, noise: 0 },
    4: { depth: 1, timeMs: 300, noise: 750, blunder: 0.32, naive: 0.65, miss: 0.35 },
    5: { depth: 1, timeMs: 300, noise: 680, blunder: 0.28, naive: 0.3, miss: 0.16 },
  };
  function think(board, side, level, seen) {
    const b = Int8Array.from(board);
    const o = LEVELS[level] || LEVELS[2];
    if (o.blunder && Math.random() < o.blunder) {
      const ms = legalMoves(b, side);
      if (ms.length) return { move: ms[Math.floor(Math.random() * ms.length)], score: 0, depth: 0 };
    }
    return search(b, side, { depth: o.depth, timeMs: o.timeMs, noise: o.noise, seen: seen || {}, naive: Math.random() < (o.naive || 0), miss: Math.random() < (o.miss || 0) });
  }

  const api = { K, A, E, H, R, C, P, PASS, POINTS, SETUPS, initialBoard, gen, legalMoves, inCheck, points, evaluate, think, key, inPal, row, col };
  root.JanggiEngine = api;

  // Web Worker 로 불렸을 때: { board, side, level, seen } → { move, score, depth }
  if (typeof root.importScripts === "function" && typeof root.document === "undefined") {
    root.onmessage = (e) => {
      const { id, board, side, level, seen } = e.data;
      const res = think(board, side, level, seen);
      root.postMessage({ id, move: res.move, score: res.score, depth: res.depth });
    };
  }
})(typeof self !== "undefined" ? self : globalThis);
