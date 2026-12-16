/* 왓바랩 바둑(13줄) — 규칙·컴퓨터 (planning/dev.md #93). 화면은 baduk.js. Web Worker 로도, 그냥 스크립트로도 돈다.
 * 판: Int8Array((N+2)²) = 테두리를 두른 (N+2)×(N+2). 칸 i = (행+1)*11 + (열+1). 0 빈칸 · 1 흑 · 2 백 · 3 테두리.
 * 수: 칸 번호, PASS = -1. 흑이 먼저 둔다. 계가: 중국식(돌 + 집), 백 덤 6.5. 패는 단순 패(바로 되따기 금지)만, 자충수 금지.
 * 컴퓨터: 몬테카를로 트리 탐색(UCT + RAVE). 끝까지 무작위로 둬 본 결과를 모아서 수를 고른다.
 */
(function (root) {
  "use strict";
  const N = 13, W = N + 2, SZ = W * W, PASS = -1, KOMI = 6.5;
  const EMPTY = 0, BLACK = 1, WHITE = 2, EDGE = 3;
  const DIR = [-W, 1, W, -1], DIAG = [-W - 1, -W + 1, W - 1, W + 1];
  const POINTS = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) POINTS.push((r + 1) * W + c + 1);
  const idx = (r, c) => (r + 1) * W + c + 1, rowOf = (i) => ((i / W) | 0) - 1, colOf = (i) => (i % W) - 1;
  const other = (c) => 3 - c;

  function emptyBoard() {
    const b = new Int8Array(SZ).fill(EDGE);
    for (const p of POINTS) b[p] = EMPTY;
    return b;
  }
  // 국면: { b, turn, ko, passes, caps: [_, 흑이 잡은 수, 백이 잡은 수], moves }
  function initial() { return { b: emptyBoard(), turn: BLACK, ko: -1, passes: 0, caps: [0, 0, 0], moves: 0 }; }
  function clone(s) { return { b: Int8Array.from(s.b), turn: s.turn, ko: s.ko, passes: s.passes, caps: s.caps.slice(), moves: s.moves }; }

  // ---------- 무리(연결된 돌)와 활로 ----------
  const mark = new Int32Array(SZ), stack = new Int16Array(SZ), lmark = new Int32Array(SZ);
  let stamp = 0;
  // 무리의 활로 수 (limit 개를 찾으면 멈춤)
  function libs(b, i, limit) {
    const color = b[i];
    stamp++;
    let sp = 0, n = 0;
    stack[sp++] = i; mark[i] = stamp;
    while (sp) {
      const p = stack[--sp];
      for (let d = 0; d < 4; d++) {
        const q = p + DIR[d], v = b[q];
        if (v === EMPTY) { if (lmark[q] !== stamp) { lmark[q] = stamp; if (++n >= limit) return n; } }
        else if (v === color && mark[q] !== stamp) { mark[q] = stamp; stack[sp++] = q; }
      }
    }
    return n;
  }
  function removeGroup(b, i) {
    const color = b[i];
    let sp = 0, n = 0;
    stack[sp++] = i; b[i] = EMPTY; n++;
    while (sp) {
      const p = stack[--sp];
      for (let d = 0; d < 4; d++) { const q = p + DIR[d]; if (b[q] === color) { b[q] = EMPTY; stack[sp++] = q; n++; } }
    }
    return n;
  }
  function groupOf(b, i) {
    const color = b[i], out = [i];
    stamp++; mark[i] = stamp;
    for (let k = 0; k < out.length; k++) for (let d = 0; d < 4; d++) { const q = out[k] + DIR[d]; if (b[q] === color && mark[q] !== stamp) { mark[q] = stamp; out.push(q); } }
    return out;
  }

  function isLegal(s, i) {
    if (i === PASS) return true;
    const b = s.b;
    if (b[i] !== EMPTY || i === s.ko) return false;
    const me = s.turn, op = other(me);
    for (let d = 0; d < 4; d++) {
      const q = i + DIR[d], v = b[q];
      if (v === EMPTY) return true;
      if (v === me && libs(b, q, 2) >= 2) return true; // 내 무리에 다른 활로가 있음
      if (v === op && libs(b, q, 2) === 1) return true; // 상대를 잡음
    }
    return false; // 자충수
  }
  // 둘 수 있다고 본 수를 둔다 (s 를 바꾼다). 잡은 돌 칸들을 돌려준다
  function playInPlace(s, i, wantCaptured) {
    s.moves++;
    if (i === PASS) { s.passes++; s.ko = -1; s.turn = other(s.turn); return wantCaptured ? [] : 0; }
    const b = s.b, me = s.turn, op = other(me);
    b[i] = me;
    let captured = 0, lastCap = -1;
    const capList = wantCaptured ? [] : null;
    for (let d = 0; d < 4; d++) {
      const q = i + DIR[d];
      if (b[q] === op && libs(b, q, 1) === 0) {
        if (capList) capList.push(...groupOf(b, q));
        const n = removeGroup(b, q);
        captured += n;
        lastCap = q;
      }
    }
    s.caps[me] += captured;
    // 단순 패: 한 점을 따냈고, 방금 둔 돌이 홀로 활로 1개면 그 자리는 바로 되딸 수 없다
    s.ko = -1;
    if (captured === 1) {
      let lone = true;
      for (let d = 0; d < 4; d++) if (b[i + DIR[d]] === me) { lone = false; break; }
      if (lone && libs(b, i, 2) === 1) s.ko = lastCap;
    }
    s.passes = 0;
    s.turn = op;
    return capList || captured;
  }
  function play(s, i) { const n = clone(s); const caps = playInPlace(n, i, true); n.captured = caps; return n; }

  // 내 집(눈)을 메우는 수인지: 네 방향이 모두 내 돌/테두리, 대각선 상대 돌이 많지 않음
  function isEye(b, i, color) {
    for (let d = 0; d < 4; d++) { const v = b[i + DIR[d]]; if (v !== color && v !== EDGE) return false; }
    let bad = 0, edge = 0;
    for (let d = 0; d < 4; d++) { const v = b[i + DIAG[d]]; if (v === EDGE) edge = 1; else if (v === other(color)) bad++; }
    return bad + edge < 2;
  }
  function legalMoves(s) {
    const out = [];
    for (const p of POINTS) if (s.b[p] === EMPTY && isLegal(s, p)) out.push(p);
    return out;
  }

  // ---------- 계가 (중국식: 돌 + 한 색으로만 둘러싸인 빈칸) ----------
  // dead: 죽은 돌로 볼 칸 집합(Set) — 들어내고 센다. 반환: { black, white, owner: Int8Array(SZ) }
  function score(b0, dead) {
    const b = Int8Array.from(b0);
    if (dead) for (const p of dead) b[p] = EMPTY;
    const owner = new Int8Array(SZ);
    let black = 0, white = 0;
    const seen = new Uint8Array(SZ);
    for (const p of POINTS) {
      if (b[p] === BLACK) { black++; owner[p] = BLACK; continue; }
      if (b[p] === WHITE) { white++; owner[p] = WHITE; continue; }
      if (seen[p]) continue;
      const region = [p];
      seen[p] = 1;
      let touch = 0;
      for (let k = 0; k < region.length; k++) {
        for (let d = 0; d < 4; d++) {
          const q = region[k] + DIR[d], v = b[q];
          if (v === EMPTY && !seen[q]) { seen[q] = 1; region.push(q); }
          else if (v === BLACK) touch |= 1;
          else if (v === WHITE) touch |= 2;
        }
      }
      const who = touch === 1 ? BLACK : touch === 2 ? WHITE : 0;
      if (who === BLACK) black += region.length;
      if (who === WHITE) white += region.length;
      for (const q of region) owner[q] = who;
    }
    return { black, white: white + KOMI, owner };
  }

  // ---------- 무작위 끝까지 두기 (playout) ----------
  const cand = new Int16Array(N * N);
  function randomMove(s, rnd) {
    const b = s.b, me = s.turn;
    let n = 0;
    for (const p of POINTS) if (b[p] === EMPTY) cand[n++] = p;
    while (n) {
      const k = (rnd() * n) | 0, p = cand[k];
      cand[k] = cand[--n];
      if (isEye(b, p, me)) continue;
      if (isLegal(s, p)) return p;
    }
    return PASS;
  }
  // 무작위 두기 중 '단수에 걸린 상대 돌 잡기'를 먼저 본다(조금 덜 엉뚱하게)
  function captureMove(s) {
    const b = s.b, op = other(s.turn);
    for (const p of POINTS) {
      if (b[p] !== EMPTY || p === s.ko) continue;
      for (let d = 0; d < 4; d++) { const q = p + DIR[d]; if (b[q] === op && libs(b, q, 2) === 1) { if (isLegal(s, p)) return p; break; } }
    }
    return PASS;
  }
  // s 를 끝까지 둔다(바꾼다). amaf: 처음 둔 색을 기록(칸 → 색). 반환: 흑 승리 여부
  function playout(s, rnd, amaf) {
    let limit = N * N * 3;
    while (s.passes < 2 && limit--) {
      let m = PASS;
      if (rnd() < 0.5) m = captureMove(s);
      if (m === PASS) m = randomMove(s, rnd);
      if (amaf && m !== PASS && !amaf[m]) amaf[m] = s.turn;
      playInPlace(s, m, false);
    }
    const sc = fastScore(s.b);
    return sc;
  }
  function fastScore(b) {
    // 무작위로 끝까지 둔 판은 빈칸이 거의 눈뿐이라 이웃 한 칸만 보고 센다
    let black = 0, white = 0;
    for (const p of POINTS) {
      const v = b[p];
      if (v === BLACK) black++;
      else if (v === WHITE) white++;
      else {
        let t = 0;
        for (let d = 0; d < 4; d++) { const q = b[p + DIR[d]]; if (q === BLACK) t |= 1; else if (q === WHITE) t |= 2; }
        if (t === 1) black++; else if (t === 2) white++;
      }
    }
    return black - white - KOMI; // > 0 이면 흑 승
  }

  // ---------- 죽은 돌 판정: 지금 판에서 여러 번 끝까지 둬 보고, 대부분 상대 땅이 되는 돌은 죽은 것으로 본다 ----------
  function deadStones(s0, n, rnd) {
    rnd = rnd || Math.random;
    n = n || 240;
    const own = new Float32Array(SZ);
    for (let k = 0; k < n; k++) {
      const s = clone(s0);
      s.passes = 0;
      s.ko = -1;
      s.turn = k & 1 ? WHITE : BLACK; // 누가 먼저 두느냐에 따라 치우치지 않게 번갈아
      playout(s, rnd, null);
      const b = s.b;
      for (const p of POINTS) {
        let v = b[p];
        if (v === EMPTY) { let t = 0; for (let d = 0; d < 4; d++) { const q = b[p + DIR[d]]; if (q === BLACK) t |= 1; else if (q === WHITE) t |= 2; } v = t === 1 ? BLACK : t === 2 ? WHITE : 0; }
        if (v === BLACK) own[p] += 1; else if (v === WHITE) own[p] -= 1;
      }
    }
    // 돌 하나하나가 아니라 이어진 무리 단위로 판단한다(같은 무리는 같이 살고 같이 죽는다)
    const dead = new Set(), seen = new Uint8Array(SZ);
    for (const p of POINTS) {
      const v = s0.b[p];
      if ((v !== BLACK && v !== WHITE) || seen[p]) continue;
      const grp = groupOf(s0.b, p);
      let sum = 0;
      for (const q of grp) { seen[q] = 1; sum += own[q]; }
      const o = sum / grp.length / n;
      if ((v === BLACK && o < -0.3) || (v === WHITE && o > 0.3)) for (const q of grp) dead.add(q);
    }
    return dead;
  }
  function finalScore(s, rnd) {
    const dead = deadStones(s, 300, rnd);
    const sc = score(s.b, dead);
    return { black: sc.black, white: sc.white, owner: sc.owner, dead: [...dead], winner: sc.black > sc.white ? BLACK : WHITE };
  }

  // 단수(활로 1개)에 걸린 무리가 있고 그 활로에 둘 수 있으면, 아직 패스로 끝낼 때가 아니다
  function urgent(s) {
    const seen = new Uint8Array(SZ);
    for (const p of POINTS) {
      const v = s.b[p];
      if ((v !== BLACK && v !== WHITE) || seen[p]) continue;
      const grp = groupOf(s.b, p);
      let lib = -1, two = false;
      for (const q of grp) {
        seen[q] = 1;
        for (let d = 0; d < 4 && !two; d++) { const r = q + DIR[d]; if (s.b[r] === EMPTY) { if (lib < 0) lib = r; else if (r !== lib) two = true; } }
      }
      if (!two && lib >= 0 && isLegal(s, lib)) return true;
    }
    return false;
  }

  // ---------- 몬테카를로 트리 탐색 (UCT + RAVE) ----------
  function Node(move, parent, color) {
    this.move = move; this.parent = parent; this.color = color; // color = 이 수를 둔 쪽
    this.n = 0; this.w = 0; this.rn = 0; this.rw = 0;
    this.kids = null;
  }
  function expand(node, s) {
    const me = s.turn;
    node.kids = [];
    for (const p of POINTS) if (s.b[p] === EMPTY && !isEye(s.b, p, me) && isLegal(s, p)) node.kids.push(new Node(p, node, me));
    node.kids.push(new Node(PASS, node, me));
  }
  const RAVE_K = 600;
  function pick(node) {
    let best = null, bv = -Infinity;
    const logn = Math.log(node.n + 1);
    for (const c of node.kids) {
      let v;
      if (c.n === 0 && c.rn === 0) v = 10 + Math.random(); // 아직 안 본 수 먼저
      else {
        const q = c.n ? c.w / c.n : 0.5, rq = c.rn ? c.rw / c.rn : 0.5;
        const beta = c.rn / (c.n + c.rn + 4 * c.n * c.rn / RAVE_K + 1e-9);
        v = (1 - beta) * q + beta * rq + 0.35 * Math.sqrt(logn / (c.n + 1));
        if (c.move === PASS) v -= 0.08; // 패스는 꼭 필요할 때만
      }
      if (v > bv) { bv = v; best = c; }
    }
    return best;
  }
  function mcts(s0, opts) {
    const rnd = opts.random || Math.random;
    const rootN = new Node(null, null, other(s0.turn));
    expand(rootN, s0);
    const deadline = Date.now() + opts.timeMs;
    let it = 0;
    const amaf = new Int8Array(SZ);
    while (it < opts.playouts && (it & 31 || Date.now() < deadline)) {
      it++;
      const s = clone(s0);
      let node = rootN;
      amaf.fill(0);
      // 내려가기
      while (node.kids && node.kids.length && s.passes < 2) {
        const c = pick(node);
        if (c.move !== PASS && !isLegal(s, c.move)) { node.kids.splice(node.kids.indexOf(c), 1); continue; }
        if (c.move !== PASS && !amaf[c.move]) amaf[c.move] = s.turn;
        playInPlace(s, c.move, false);
        node = c;
        if (node.n === 0) break;
      }
      if (!node.kids && node.n > 0 && s.passes < 2) {
        expand(node, s);
        const c = pick(node);
        if (c) {
          if (c.move !== PASS && !amaf[c.move]) amaf[c.move] = s.turn;
          playInPlace(s, c.move, false);
          node = c;
        }
      }
      const res = s.passes >= 2 ? fastScore(s.b) : playout(s, rnd, amaf);
      const blackWin = res > 0 ? 1 : 0;
      // 올라가며 기록
      for (let x = node; x; x = x.parent) {
        x.n++;
        x.w += x.color === BLACK ? blackWin : 1 - blackWin;
        if (x.kids) for (const c of x.kids) {
          if (c.move !== PASS && amaf[c.move] === c.color) { c.rn++; c.rw += c.color === BLACK ? blackWin : 1 - blackWin; }
        }
      }
    }
    let best = null;
    for (const c of rootN.kids) if (!best || c.n > best.n) best = c;
    const rate = best && best.n ? best.w / best.n : 0.5;
    const ranked = rootN.kids.filter((c) => c.n > 0).sort((a, b) => b.n - a.n);
    return { move: best ? best.move : PASS, rate, playouts: it, ranked: ranked.slice(0, 8).map((c) => ({ move: c.move, n: c.n, rate: c.w / c.n })) };
  }

  // 난이도 번호 = 컴퓨터 세기(랭킹 판 번호와 같아서 바꾸지 않는다): 4 입문 · 5 중급 · 1 고급(옛 입문) · 2 지옥(옛 보통) · 3 힌트 전용(옛 고수) — dev.md #100
  const LEVELS = {
    1: { playouts: 160, timeMs: 400, blunder: 0.3 },
    2: { playouts: 2500, timeMs: 1000 },
    3: { playouts: 40000, timeMs: 2200 },
    4: { playouts: 24, timeMs: 400, blunder: 0.8, near: true },
    5: { playouts: 60, timeMs: 400, blunder: 0.6, near: true },
  };
  function nearStone(b, p) {
    const r = rowOf(p), c = colOf(p);
    if (!r || !c || r === N - 1 || c === N - 1) return false;
    for (let y = Math.max(0, r - 2); y <= Math.min(N - 1, r + 2); y++) for (let x = Math.max(0, c - 2); x <= Math.min(N - 1, c + 2); x++) { const v = b[idx(y, x)]; if (v === BLACK || v === WHITE) return true; }
    return false;
  }
  // opponentPassed: 사람이 방금 패스했으면, 지금 세어서 이기고 있을 때 같이 패스해서 끝낸다
  function think(sIn, level, opponentPassed) {
    const s = { b: Int8Array.from(sIn.b), turn: sIn.turn, ko: sIn.ko, passes: sIn.passes, caps: sIn.caps.slice(), moves: sIn.moves };
    const o = LEVELS[level] || LEVELS[2];
    const me = s.turn;
    const hot = urgent(s);
    // 아직 둘 만한 경계(공배): 죽은 돌을 들어낸 판에서 누구 집도 아닌 빈 점 중, 두자마자 단수가 되지 않는 곳
    let fsCache = null;
    const fsNow = () => fsCache || (fsCache = finalScore(s));
    const safe = (p) => { if (!isLegal(s, p)) return false; const t = clone(s); playInPlace(t, p, false); return libs(t.b, p, 2) >= 2; };
    const openPoints = () => { const fs = fsNow(); return POINTS.filter((p) => s.b[p] === EMPTY && fs.owner[p] === 0 && !isEye(s.b, p, me) && safe(p)); };
    const settled = () => !hot && openPoints().length === 0;
    // 상대가 패스했고, 판이 다 정리됐으면 같이 패스해서 계가한다
    if (opponentPassed && settled()) return { move: PASS, reason: "count" };
    const r = mcts(s, o);
    // 크게 지고 있으면 돌을 던진다(지옥만, 판이 어느 정도 진행된 뒤)
    if (level === 2 && s.moves > 30 && r.rate < 0.06) return { move: PASS, resign: true, rate: r.rate };
    let move = r.move;
    // 입문·중급은 조금만 둬 보고 고르니, 초·중반에 맨 가장자리를 고르면(돌을 따내는 수는 빼고) 돌 근처 수로 바꾼다
    const r0 = move === PASS ? 1 : rowOf(move), c0 = move === PASS ? 1 : colOf(move);
    const silly = o.near && s.moves < 70 && (!r0 || !c0 || r0 === N - 1 || c0 === N - 1) && !playInPlace(clone(s), move, false);
    if (silly || (o.blunder && Math.random() < o.blunder)) {
      let ms = legalMoves(s).filter((p) => !isEye(s.b, p, me));
      // 입문·중급의 실수는 아무 데나가 아니라 돌 근처에서(맨 가장자리는 빼고) — 초보가 둘 법한 수
      if (o.near) { const t = ms.filter((p) => nearStone(s.b, p)); if (t.length) ms = t; }
      if (ms.length) move = ms[Math.floor(Math.random() * ms.length)];
    }
    // 패스는 판이 다 정리됐을 때만. 그 전에 패스를 골랐으면 다음으로 많이 둬 본 수로 바꾼다
    if (move === PASS && !settled()) {
      const alt = r.ranked.find((c) => c.move !== PASS);
      if (alt) move = alt.move;
    }
    // 끝내기: 판 후반에 이미 누구 집으로 정해진 곳에 두려 하면, 남은 경계로 옮기거나(없으면) 패스한다
    if (move !== PASS && s.moves >= Math.round(N * N / 3) && !hot && fsNow().owner[move] !== 0) {
      const opens = openPoints();
      if (!opens.length) return { move: PASS, rate: r.rate, reason: "settled" };
      const alt = r.ranked.find((c) => c.move !== PASS && opens.includes(c.move));
      move = alt ? alt.move : opens[Math.floor(Math.random() * opens.length)];
    }
    return { move, rate: r.rate, playouts: r.playouts };
  }

  const api = { N, W, PASS, KOMI, EMPTY, BLACK, WHITE, POINTS, idx, rowOf, colOf, other, initial, clone, isLegal, urgent, play, playInPlace, legalMoves, score, finalScore, deadStones, think, mcts, isEye, groupOf };
  root.BadukEngine = api;

  if (typeof root.importScripts === "function" && typeof root.document === "undefined") {
    root.onmessage = (e) => {
      const { id, state, level, opponentPassed } = e.data;
      const r = think(state, level, opponentPassed);
      root.postMessage({ id, move: r.move, resign: !!r.resign, rate: r.rate });
    };
  }
})(typeof self !== "undefined" ? self : globalThis);
