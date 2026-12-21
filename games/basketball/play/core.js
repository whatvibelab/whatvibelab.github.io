// Basketball Trick Shot Tour - core (no DOM). Physics, courses, aim math.
// Runs in the browser (window.BTS) and in Node tests (module.exports).
(function (root) {
  'use strict';

  const PHYSICS_VERSION = 7;    // 2: up through the ring can't score; 3: no goal after the floor, arcade bounce/roll + regrab; 4: arcade left/right wrap; 5: wrap at the edge line; 6: arcade ball may rest on an obstacle top (grabbable there); 7: obstacle materials (pad / mat) and one-way plates
  const DT = 1 / 240;            // fixed physics step
  const MAX_FRAME = 0.25;        // clamp long frames (tab switch etc.)
  const G = -16;                 // world units / s^2 (y is up)
  const BALL_R = 0.3;
  const RIM_R = 0.07;
  const BOARD_GAP = 0.2;         // back rim -> backboard
  const MAT = {                  // restitution / tangential friction
    floor: { e: 0.62, f: 0.12 },
    floorArcade: { e: 0.3, f: 0.45 },   // 기획 v3: small bounce (about half a ball diameter), keeps ~half its side speed, then rolls
    wall:  { e: 0.7,  f: 0.05 },
    board: { e: 0.55, f: 0.1 },
    rim:   { e: 0.45, f: 0.1 },
    pad:   { e: 0.9,  f: 0.08 },   // O12 탄성 패드: bounces back most of the fall (never adds speed)
    mat:   { e: 0.15, f: 0.6 },    // O13 마찰 매트: little bounce, rolling dies quickly (not glued)
  };
  const AIM = { minDrag: 0.35, maxDrag: 2.6, minSpeed: 7, maxSpeed: 17 };
  const SHOT = { timeout: 6, settleSpeed: 0.3, settleTime: 0.6, netDepth: 0.9 };
  const ROLL = { friction: 2.2, sleepSpeed: 0.12 };   // arcade rolling: vx loses ~89% in 1 s; below sleepSpeed it rests

  // Tour courses, layout v2 = GPT "스테이지 기획 v1" S01~S12 (4 sections of 3). Units: ball radius 0.3,
  // floor at y = 0, hoop faces left, hoop x/y = rim center, w = distance between the two rim points.
  // One shared view so the ball never jumps in size between courses (physics never depends on it).
  const LAYOUT_VERSION = 2;
  const VIEW = { x0: 0, x1: 11, y0: 0, y1: 7.2 };
  const LOW_WALL = { x1: 4.6, y1: 0, x2: 4.6, y2: 2.2, t: 0.18 };
  const C = (id, name, bx, by, hx, hy, w, walls) =>
    ({ id, name, ball: { x: bx, y: by }, hoop: { x: hx, y: hy, w }, walls: walls || [], view: VIEW });
  const COURSES = [
    C('s01', 'First Basket',     2.4, 1.3, 6.0, 2.6, 2.2),
    C('s02', 'One Step',         2.4, 1.3, 6.6, 2.6, 2.2),
    C('s03', 'Nice Arc',         2.4, 1.3, 7.2, 3.4, 2.0),
    C('s04', 'Higher Hoop',      2.4, 1.3, 7.2, 3.9, 2.0),
    C('s05', 'Easy Again',       2.4, 1.3, 6.2, 2.8, 2.2),
    C('s06', 'Little Wall',      2.0, 1.3, 7.4, 3.2, 2.0, [LOW_WALL]),
    C('s07', 'Backboard Friend', 3.0, 1.3, 7.2, 3.0, 2.2),
    C('s08', 'Soft Landing',     2.4, 2.2, 7.2, 2.8, 2.0),
    C('s09', 'Wall Return',      2.0, 1.3, 8.0, 3.2, 2.0, [LOW_WALL]),
    C('s10', 'Long Range',       1.3, 1.3, 8.6, 3.9, 1.8),
    C('s11', 'Bank Practice',    2.6, 1.3, 7.8, 3.5, 2.0),
    C('s12', 'Victory Shot',     2.4, 1.3, 7.0, 3.1, 2.2),
  ];
  const SECTION_SIZE = 3;

  // Layout v1 (proto-0.1~0.4, used in early playtest logs). Kept only so old logs can be read; not played.
  const LEGACY_COURSES_V1 = [
    { id: 'c01', name: '몸풀기',       ball: { x: 2.4, y: 1.3 }, hoop: { x: 7.2, y: 3.4, w: 2.0 },
      walls: [], view: { x0: 0, x1: 10, y0: 0, y1: 6.4 } },
    { id: 'c02', name: '먼 거리',    ball: { x: 1.3, y: 1.3 }, hoop: { x: 8.6, y: 3.9, w: 1.8 },
      walls: [], view: { x0: 0, x1: 11, y0: 0, y1: 6.8 } },
    { id: 'c03', name: '벽 넘기', ball: { x: 1.6, y: 1.3 }, hoop: { x: 8.2, y: 3.4, w: 1.7 },
      walls: [{ x1: 4.9, y1: 0, x2: 4.9, y2: 4.3, t: 0.18 }], view: { x0: 0, x1: 10.6, y0: 0, y1: 7.2 } },
  ];

  // dir 1 = faces left (board on the right, Tour), dir -1 = mirrored (faces right, board on the left).
  // fx = front rim point, bx = back rim point; lo/hi = left/right rim point whatever the direction.
  // ---------------------------------------------------------------- arcade (GPT 아케이드 교대 득점 기획 v2)
  // One goal at a time against a per-goal timer. First target is the right hoop, then left/right alternate.
  // The height and (from 5 points) an obstacle are chosen once per goal from ARCADE_POOL, which only holds setups
  // that tests/arcade_check.js validated: a practical make from every ball spot in `zone` (stretches of floor),
  // both directions. Rules for which heights / obstacles may appear: 높이_장애물_단계기획 (v11), by the shown score.
  const ARCADE = {
    RULES_VERSION: 10,   // 2: v3~v5 bounce/roll + grab, 10/8/10 s; 3: v8 wrap; 4: rim 1.3 then 0.82; 5: then 0.90; 6: v11 heights H1~H6 + obstacles by score; 7: upper heights H7~H9 + high-hoop pacing; 8: 6/8 s, ball x1.08; 9: 5/7 s, x1.12, random from goal 3 (5-goal bags); 10: obstacles O9~O14 + least-recently-seen kind first
    view: VIEW,
    hoopX: 8.2,                  // rim center of the right hoop; the left hoop mirrors it (VIEW width - 8.2)
    heights: { H1: 1.6, H2: 2.2, H3: 2.8, H4: 3.4, H5: 4.0, H6: 4.5,     // rim center y (v11 trial values)
      X1: 5.0, X2: 5.5, X3: 6.0, X4: 6.5, X5: 7.0 },                   // upper candidates for H7~H9 (v12 §2.1)
    // H7~H9 (높이_장애물 §2.1): placed in the empty space between the court and the HUD, so their real height
    // depends on the screen. game.js measures the room and maps H7/H8/H9 to the highest validated candidate X1~X5
    // under 70% / 85% / 100% of it; no room -> that height is unavailable on this screen. A candidate is only
    // validated with every make's apex inside board top + 0.1 (what such a screen is guaranteed to show).
    upper: { ids: ['X1', 'X2', 'X3', 'X4', 'X5'], share: { H7: 0.70, H8: 0.85, H9: 1.0 }, topRoom: 2.1, minAboveH6: 0.3 },
    widths: { first: 1.3, normal: 0.9 },   // 골대크기 기획: first goal of every run 1.3, then 0.90 (opening 0.76 for a 0.6 ball; was 0.82)
    time: { normal: 5, gimmick: 7 },   // real seconds per goal (추가 템포, user): no obstacle 5 s (first goal too), obstacle 7 s
    // 난이도 선택 기획 (2026-10-31): the modes differ only in the per-goal time and the dotted guide; physics, ball
    // speed, rims, re-shots and scoring are shared (HARD = NORMAL's time, user 2026-10-31; it differs by the guide). guide: full = easy long path + recommended make, short = normal
    // 0.45 s dots, first = hard (first-shot guide only, then no dots). The pool keeps a status per mode (easy / hard
    // sub-entries) because a setup checked for 5/7 s is not automatically fine for 4/6 s.
    // rec = the mode's record version: it goes up only when that mode's own conditions change, so the other modes'
    // bests are kept (2: EASY 10/12 -> 9/11 s; the 10/12 s EASY best stays saved under its old key; 3 / 2 / 2: timer
    // policy 2, every mode — the bests of policy 1 stay saved under their old keys and are not compared any more)
    DIFFICULTY_CONFIG_VERSION: 3,   // 1: easy 10/12, normal 5/7, hard 4/6 then 5/7 (never shipped); 2: easy 9/11; 3: timer policy 2 + TUTORIAL
    // when a goal's clock starts (난이도 §13, user 2026-10-31). 1: the run's first launch, then every later goal at
    // once when it is ready. 2: the run's first goal still on its first launch; goals 2+ on the first accepted press
    // on the ball / lower pad (the new goal can be looked at for free).
    TIMER_POLICY: 2,
    difficulty: {
      easy:   { time: { normal: 9, gimmick: 11 }, guide: 'full',  rec: 3 },   // user 2026-10-31 (GPT plan): 10/12 -> 9/11
      normal: { time: { normal: 5, gimmick: 7 },  guide: 'short', rec: 2 },
      hard:   { time: { normal: 5, gimmick: 7 },  guide: 'first', rec: 2 },   // user 2026-10-31: 4/6 -> +1 s each
    },
    // TUTORIAL (난이도 §13): EASY's run (pool, guide, rims, physics) with no clock, no result and no best; it is not a
    // fourth entry here so every EASY rule applies to it unchanged (30_state.js: diff 'easy' + practice)
    // the arcade ball's fixed-step physics runs 1.12x faster than real time (same paths, same heights, ~11% less time
    // in the air). Timers, UI, sound and transitions stay in real seconds. Pool times are converted to real seconds.
    timeScale: 1.12,
    // 3번째부터 전체 랜덤: height groups for the 5-goal height bag (low / mid / high / top / any)
    groups: { low: ['H1', 'H2', 'H3'], mid: ['H4', 'H5'], high: ['H6', 'X1', 'X2', 'X3'], top: ['X4', 'X5'] },
    // stages by the shown score (bonus included). chance = draw per goal that may have an obstacle; gap = normal
    // goals needed after an obstacle. Entering a stage only makes more kinds possible, it never forces the hardest.
    tiers: [
      // upper: H7~H9 allowed in this stage; top: the newest one (introduced once, then guaranteed within `pity` free
      // normal goals). When the screen has no room for it, the stage's highest regular height stands in (v12 §2.2).
      { id: 'A', min: 0,  heights: ['H2', 'H3'],                         types: [],                                            chance: 0,    gap: Infinity, upper: [] },
      { id: 'B', min: 5,  heights: ['H1', 'H2', 'H3', 'H4'],             types: ['O1', 'O2'],                                  chance: 0.25, gap: 2, upper: [] },
      { id: 'C', min: 10, heights: ['H1', 'H2', 'H3', 'H4', 'H5'],       types: ['O1', 'O2', 'O3', 'O4'],                      chance: 0.35, gap: 2, upper: ['H7'], top: 'H7', pity: 4 },
      { id: 'D', min: 20, heights: ['H1', 'H2', 'H3', 'H4', 'H5', 'H6'], types: ['O1', 'O2', 'O3', 'O4', 'O5', 'O6'],          chance: 0.40, gap: 1, upper: ['H7', 'H8'], top: 'H8', pity: 3 },
      { id: 'E', min: 35, heights: ['H1', 'H2', 'H3', 'H4', 'H5', 'H6'], types: ['O1', 'O2', 'O3', 'O4', 'O5', 'O6', 'O7', 'O8'], chance: 0.45, gap: 1, upper: ['H7', 'H8', 'H9'], top: 'H9', pity: 3 },
    ],
    // obstacle kinds. parts = segments in the hoop's frame: u = distance in front of the rim center (toward the
    // shooter), y = height; t = thickness. One kind per goal; O6's two parts are one checked unit.
    // O7 / O8 move: not built yet (기획 §5 3차), so they have no parts and never enter the pool.
    // 왓바랩: 장애물 이름(label)은 골마다 장애물 위에 잠깐 뜨는 글자라 한국어로 바꿈
    obstacles: {
      O1: { label: '낮은 벽',     heights: ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'X1', 'X2', 'X3', 'X4', 'X5'], parts: [{ u1: 2.8, y1: 0, u2: 2.8, y2: 1.4, t: 0.18 }] },
      O2: { label: '가림막',        heights: ['H2', 'H3', 'H4'], parts: [{ u1: 2.2, y1: 3.6, u2: 3.2, y2: 3.6, t: 0.16 }] },
      O3: { label: '비스듬한 판',   heights: ['H2', 'H3', 'H4', 'H5', 'H6'], parts: [{ u1: 1.49, y1: 4.08, u2: 2.51, y2: 4.72, t: 0.16 }] },   // 1.2 long, 32 deg
      O4: { label: '높은 막대',     heights: ['H1', 'H2', 'H3', 'H4'], parts: [{ u1: 1.6, y1: 4.6, u2: 3.6, y2: 4.6, t: 0.16 }] },
      O5: { label: '높은 벽',    heights: ['H2', 'H3', 'H4', 'H5'], parts: [{ u1: 2.8, y1: 0, u2: 2.8, y2: 2.2, t: 0.18 }] },   // old s06 wall
      O6: { label: '창문 벽',       heights: ['H2', 'H3', 'H4'], parts: [{ u1: 3.0, y1: 0, u2: 3.0, y2: 1.2, t: 0.18 }, { u1: 3.0, y1: 3.2, u2: 3.0, y2: 5.0, t: 0.18 }] },   // clear gap 1.82 (3 balls)
      // 장애물 기믹 도감 (2026-10-24) 1차·2차 — test shapes until GPT draws them; sizes are the plan's starting guesses
      O9:  { label: '범퍼',      heights: ['H2', 'H3', 'H4', 'H5', 'H6', 'X2'], parts: [{ u1: 3.0, y1: 2.0, u2: 3.0, y2: 2.0, t: 1.2 }] },   // circle d 1.2 (2 D)
      O10: { label: '계단',       heights: ['H2', 'H3', 'H4', 'H5', 'H6', 'X2'], parts: [{ u1: 4.6, y1: 0.7, u2: 3.0, y2: 0.7, t: 0.16 }, { u1: 3.0, y1: 1.3, u2: 1.6, y2: 1.3, t: 0.16 }] },
      O11: { label: 'V자 받침',      heights: ['H2', 'H3', 'H4', 'H5', 'H6', 'X2'], parts: [{ u1: 4.0, y1: 1.45, u2: 3.0, y2: 1.0, t: 0.16 }, { u1: 3.0, y1: 1.0, u2: 2.0, y2: 1.45, t: 0.16 }] },   // shallow V, 2.0 wide, 0.45 deep
      O12: { label: '통통 패드',  heights: ['H2', 'H3', 'H4', 'H5', 'H6', 'X2'], parts: [{ u1: 3.8, y1: 1.0, u2: 2.0, y2: 1.0, t: 0.16, mat: 'pad' }] },
      O13: { label: '끈끈이 매트',    heights: ['H2', 'H3', 'H4', 'H5', 'H6', 'X2'], parts: [{ u1: 3.8, y1: 1.0, u2: 2.0, y2: 1.0, t: 0.16, mat: 'mat' }] },
      O14: { label: '한쪽 통과판',     heights: ['H2', 'H3', 'H4', 'H5', 'H6', 'X2'], parts: [{ u1: 3.8, y1: 1.6, u2: 2.0, y2: 1.6, t: 0.16, oneway: true }] },   // up through, lands from above
      O7: { label: '움직이는 가림막', heights: ['H2', 'H3'], moving: true, parts: null },
      O8: { label: '흔들 판',  heights: ['H2', 'H3'], moving: true, parts: null },
    },
  };
  function arcadeTier(score) { let t = ARCADE.tiers[0]; for (const x of ARCADE.tiers) if (score >= x.min) t = x; return t; }

  function arcadeHoopX(dir) { return dir === 1 ? ARCADE.hoopX : (VIEW.x1 - VIEW.x0) - ARCADE.hoopX; }
  function arcadeKey(dir, height, w, gimmick) { return `${dir === 1 ? 'R' : 'L'}|${height}|${w}|${gimmick}`; }

  function arcadeTimeLimit(goals, gimmick, diff) {   // goals kept for older callers; the first goal has no exception any more
    const t = (ARCADE.difficulty[diff] || ARCADE.difficulty.normal).time;
    return gimmick !== 'none' ? t.gimmick : t.normal;
  }
  // a pool entry's verdict for one mode: normal = the entry itself, easy / hard = their own sub-entry
  function arcadeEntry(e, diff) { return e && diff && diff !== 'normal' && e[diff] ? e[diff] : e; }
  function arcadeLive(e, diff) { const d = arcadeEntry(e, diff); return !!d && d.status === 'active'; }

  // Builds the course object for one goal (same shape as a Tour course, plus floorMode / dir).
  function arcadeRound(dir, height, w, gimmick, ballX) {
    const hx = arcadeHoopX(dir), ob = ARCADE.obstacles[gimmick];
    const walls = ob && ob.parts ? ob.parts.map(q => ({ x1: hx - dir * q.u1, y1: q.y1, x2: hx - dir * q.u2, y2: q.y2, t: q.t, kind: gimmick,
      mat: q.mat || 'wall', oneway: !!q.oneway })) : [];
    return {
      id: 'arc-' + arcadeKey(dir, height, w, gimmick), name: ob ? ob.label : 'Arcade',
      ball: { x: ballX, y: BALL_R }, hoop: { x: hx, y: ARCADE.heights[height], w, dir }, walls, view: VIEW,
      floorMode: 'regrab', wrap: true, arcade: { dir, height, w, gimmick, key: arcadeKey(dir, height, w, gimmick) },
    };
  }

  // Seeded RNG so a run can be replayed from its logged seed.
  function rng32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Picks the next goal (높이_장애물 기획, 3번째부터 전체 랜덤). Score no longer matters.
  //   goal 1: right, H2, rim 1.3, no obstacle (first-shot guide)
  //   goal 2: left, a checked low / mid height, no obstacle
  //   goal 3+: two 5-goal bags drawn together — obstacles [3 yes, 2 no] (never 3 in a row, bag edges included) and
  //            heights [low, mid, high, top, any]; then a checked height x obstacle combination from that role.
  // st = { goals, roomTop (world y clear of the HUD on this screen: a height is usable only if its board top fits),
  //        lastType, heights (recent heights), pace (bags kept by the caller between goals) }.
  // Finite: if a role has no checked combination it falls back one step and says so (shortfall).
  function arcadePick(st, dir, rand) {
    const w = st.goals === 0 ? ARCADE.widths.first : ARCADE.widths.normal, H = ARCADE.heights, G = ARCADE.groups;
    const pace = st.pace || {};
    const fits = (h) => st.roomTop === undefined || H[h] + ARCADE.upper.topRoom <= st.roomTop + 1e-9;
    const diff = st.diff || 'normal';
    const live = (h, g) => arcadeLive(ARCADE_POOL[arcadeKey(dir, h, w, g)], diff);
    const gradeOf = (h, g) => (arcadeEntry(ARCADE_POOL[arcadeKey(dir, h, w, g)], diff) || {}).grade;
    const ok = (h, g) => live(h, g) && fits(h);
    // a very short screen (window squeezed, minimised) may fit no height at all: then the lowest checked one is used
    // anyway (its board is partly under the HUD) instead of crashing; H2 is checked in every pool
    const orLowest = (list) => list.length ? list : [Object.keys(H).filter(h => live(h, 'none')).sort((a, b) => H[a] - H[b])[0] || 'H2'];
    const pickOne = (list) => list[Math.floor(rand() * list.length)];
    const hist = st.heights || [], n = hist.length;
    const notThird = (list) => { const l = list.filter(h => !(n >= 2 && hist[n - 1] === h && hist[n - 2] === h)); return l.length ? l : list; };
    let gimmick = 'none', height, kind, group = null, shortfall = null;
    if (st.goals === 0) { height = 'H2'; kind = 'first'; }
    else if (st.goals === 1) {
      height = pickOne(notThird(orLowest(G.low.concat(G.mid).filter(h => ok(h, 'none'))))); kind = 'second';
    } else {
      kind = 'random';
      if (!pace.obs || !pace.obs.length) pace.obs = [1, 1, 1, 0, 0];
      if (!pace.hb || !pace.hb.length) { pace.hb = ['low', 'mid', 'high', 'top', 'any']; pace.r2 = 0; }   // new 5-goal bag
      // 높은 골대 재슛 밸런스 (user: obstacle goals only): an obstacle setup graded R2 (direct shot only, no rim / landing
      // recovery in time) at most once per 5-goal bag and never twice in a row. No-obstacle goals are not limited.
      const r2Blocked = (pace.r2 || 0) >= 1 || pace.lastR2;
      const obsOk = (h, t) => ok(h, t) && !(r2Blocked && gradeOf(h, t) === 'R2');
      const oh = pace.obsHist || [], two = oh.length >= 2 && oh[oh.length - 1] && oh[oh.length - 2];
      // obstacle flag: random from the bag, but a third obstacle in a row waits (it stays in the bag)
      const oi = pace.obs.map((v, i) => i).filter(i => !(two && pace.obs[i]));
      const want = oi.length ? pace.obs[oi[Math.floor(rand() * oi.length)]] : 0;
      if (oi.length) pace.obs.splice(pace.obs.indexOf(want), 1);
      const types = Object.keys(ARCADE.obstacles).filter(t => ARCADE.obstacles[t].parts);
      const groupHeights = (g) => g === 'any' ? Object.keys(H) : G[g];
      const third = (h) => n >= 2 && hist[n - 1] === h && hist[n - 2] === h;   // never the same height 3 times running
      const comboFor = (g) => {   // usable obstacle kinds for this role (kind first, then its heights)
        const hs = groupHeights(g);
        return types.filter(t => hs.some(h => ARCADE.obstacles[t].heights.includes(h) && obsOk(h, t) && !third(h)));
      };
      // height role: random from the bag; with an obstacle wanted, prefer a role that has a checked combination
      let order = pace.hb.slice().sort(() => rand() - 0.5);
      if (want) order = order.filter(g => comboFor(g).length).concat(order.filter(g => !comboFor(g).length));
      group = order[0];
      pace.hb.splice(pace.hb.indexOf(group), 1);
      if (want) {
        // the role has no checked obstacle combination here (e.g. 'top' on a landscape screen): keep the obstacle and
        // take it from any checked height instead (the role is still used up), so the bag stays at 3 in 5
        let og = group;
        if (!comboFor(og).length && comboFor('any').length) { og = 'any'; shortfall = group + '_obstacle_swapped'; }
        // 장애물 도감 §6: among the kinds usable here, the one not seen for longest goes first (never-seen first), never
        // the previous kind if another works; ties are random. Kind first, then its heights, so kinds with many
        // variants don't show up more often.
        const usable = comboFor(og), fresh = usable.filter(t => t !== st.lastType), pool = fresh.length ? fresh : usable;
        const seen = pace.seen || (pace.seen = {}), age = (t) => seen[t] === undefined ? -1 : seen[t];
        const oldest = pool.length ? Math.min(...pool.map(age)) : 0, from = pool.filter(t => age(t) === oldest);
        if (from.length) {
          gimmick = pickOne(from);
          pace.obsNo = (pace.obsNo || 0) + 1; seen[gimmick] = pace.obsNo;
          height = pickOne(groupHeights(og).filter(h => ARCADE.obstacles[gimmick].heights.includes(h) && obsOk(h, gimmick) && !third(h)));
        } else shortfall = 'obstacle_unavailable';
      }
      if (!height) {
        // no obstacle (or none fits): a checked height of the role; top -> high -> mid if this screen / pool has none
        const steps = group === 'top' ? ['top', 'high', 'mid'] : group === 'high' ? ['high', 'mid'] : [group];
        for (const g of steps) {
          const hs = groupHeights(g).filter(h => ok(h, 'none') && !third(h));
          if (hs.length) { height = pickOne(hs); if (g !== group) shortfall = (shortfall ? shortfall + ',' : '') + group + '_unavailable'; break; }
        }
        if (!height) { height = pickOne(notThird(orLowest(['H2', 'H3'].filter(h => ok(h, 'none'))))); shortfall = (shortfall ? shortfall + ',' : '') + 'fallback'; }
      }
      pace.obsHist = oh.concat(gimmick !== 'none' ? 1 : 0).slice(-4);
      const r2 = gimmick !== 'none' && gradeOf(height, gimmick) === 'R2';
      if (r2) pace.r2 = (pace.r2 || 0) + 1;
      pace.lastR2 = r2;
    }
    const entry = ARCADE_POOL[arcadeKey(dir, height, w, gimmick)];
    return { dir, height, label: height, w, gimmick, zone: entry.zone || arcadeEntry(entry, diff).zone, tier: group || kind, template: gimmick !== 'none' ? gimmick : kind,
      group, shortfall, grade: gradeOf(height, gimmick) || null, diff };
  }

  // the highest rim of any checked no-obstacle setup (both directions) + the room its board and best shot need above:
  // the portrait camera is fixed to show exactly this much over the court (세로화면 구도 A, GPT 수락)
  function arcadeNeedTop() {
    const H = ARCADE.heights, live = (h) => [1, -1].every(d => { const e = ARCADE_POOL[arcadeKey(d, h, ARCADE.widths.normal, 'none')]; return e && e.status === 'active'; });
    const top = Math.max(...Object.keys(H).filter(live).map(h => H[h]));
    return Math.max(ARCADE.view.y1, top + ARCADE.upper.topRoom);
  }

  function arcadeUpper(roomTop) {
    // the share is taken of the reachable part only: a tall phone has far more room than any checked candidate,
    // and H7/H8/H9 should still look different (top candidate = H9)
    const U = ARCADE.upper, H = ARCADE.heights, ymax = Math.min(roomTop - U.topRoom, H[U.ids[U.ids.length - 1]]), room = ymax - H.H2, out = {};
    for (const [id, share] of Object.entries(U.share)) {
      const target = H.H2 + share * room;
      const live = (x) => [1, -1].every(d => { const e = ARCADE_POOL[arcadeKey(d, x, ARCADE.widths.normal, 'none')]; return e && e.status === 'active'; });
      const pick = U.ids.filter(x => H[x] <= target + 1e-9 && H[x] >= H.H6 + U.minAboveH6 && live(x)).pop();   // checked ones only
      if (pick) out[id] = pick;
    }
    return out;
  }

  // Where the next shot starts: inside a validated stretch of floor (zone = [[x0, x1], ...]).
  // A spot already inside one stays put; otherwise it moves to the nearest stretch edge.
  function arcadeSafeX(x, zone) {
    let best = null;
    for (const [a, b] of zone) {
      const cx = Math.min(b, Math.max(a, x));
      if (best === null || Math.abs(cx - x) < Math.abs(best - x)) best = cx;
    }
    return { x: best, corrected: Math.abs(best - x) > 1e-6 };
  }

  // Setup pool: generated data in arcade_pool.js (loaded before this file in the browser, required in Node).
  const ARCADE_POOL = root.BTS_ARCADE_POOL || require('./arcade_pool.js');

  function hoopGeom(h) {
    const d = h.dir || 1;
    const fx = h.x - d * h.w / 2, bx = h.x + d * h.w / 2;
    const boardX = bx + d * BOARD_GAP;
    return {
      dir: d, fx, bx, lo: Math.min(fx, bx), hi: Math.max(fx, bx), y: h.y, boardX,
      board: { x1: boardX, y1: h.y - 0.4, x2: boardX, y2: h.y + 2.0, t: 0.06 },
    };
  }

  // at = {x, y} starts the ball somewhere else than course.ball (a ball grabbed mid-air / where it rolled to).
  function createShot(course, at) {
    const p = at || course.ball;
    return {
      course, geom: hoopGeom(course.hoop),
      ball: { x: p.x, y: p.y, vx: 0, vy: 0 },
      state: 'aim',        // aim -> flight -> (result set) ; flight keeps simulating for visuals
      t: 0, acc: 0, steps: 0,
      rimHits: 0, boardHits: 0, wallHits: 0, floorHits: 0,
      made: false, swish: false, result: null, resultT: 0, slowT: 0, landed: false, upThrough: false,
      launched: false,     // only a launched ball can score (a ball let go after a cancelled grab just drops)
      perm: false,         // arcade: grabbable while moving (carried over when a grab is cancelled)
      resting: false,      // arcade: asleep on the floor
      wraps: 0,            // arcade: times the ball went out one side and came in the other
      supportHits: 0,      // arcade: contacts with an obstacle's upper side (the ball is held up by it)
      supportT: -1,        // arcade: shot time of the last such contact
      events: [],          // collision/goal events for sound & fx; consumer clears
    };
  }

  // Drag vector in world units (y up) -> launch velocity. Drag points the way the ball goes.
  function aimFromDrag(dx, dy) {
    const len = Math.hypot(dx, dy);
    if (len < AIM.minDrag) return { valid: false, power: 0, vx: 0, vy: 0, len };
    const power = Math.min(1, (len - AIM.minDrag) / (AIM.maxDrag - AIM.minDrag));
    const speed = AIM.minSpeed + power * (AIM.maxSpeed - AIM.minSpeed);
    return { valid: true, power, vx: dx / len * speed, vy: dy / len * speed, len };
  }

  function launch(s, vx, vy) {
    if (s.state !== 'aim') return false;
    s.ball.vx = vx; s.ball.vy = vy;
    s.state = 'flight'; s.t = 0; s.acc = 0; s.launched = true;
    return true;
  }

  // Arcade (기획 v3/v5): a ball can be grabbed again once its launch touched the floor or the rim, or after a
  // cancelled grab - never after it scored. A resting ball that was never launched is in 'aim' and grabbable too.
  function grabbable(s) {
    if (s.made) return false;
    if (s.state === 'aim') return true;
    return s.course.floorMode === 'regrab' && s.state === 'flight' && (s.floorHits > 0 || s.rimHits > 0 || s.supportHits > 0 || s.perm);
  }

  // Let go of a grabbed ball without shooting: it drops from where it was held (no launch, can't score).
  function release(s) {
    if (s.state !== 'aim' || s.launched) return;
    if (s.ball.y > BALL_R + 1e-3 || s.course.floorMode === 'regrab') { s.state = 'flight'; s.perm = true; s.t = 0; }
  }

  function collideSeg(s, ax, ay, bx, by, rad, mat, kind) {
    const b = s.ball;
    const ex = bx - ax, ey = by - ay;
    const l2 = ex * ex + ey * ey;
    let u = l2 > 0 ? ((b.x - ax) * ex + (b.y - ay) * ey) / l2 : 0;
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    const px = ax + ex * u, py = ay + ey * u;
    let dx = b.x - px, dy = b.y - py;
    const R = BALL_R + rad;
    const d2 = dx * dx + dy * dy;
    if (d2 >= R * R) return false;
    let d = Math.sqrt(d2);
    if (d < 1e-6) { dx = 0; dy = 1; d = 1; }
    const nx = dx / d, ny = dy / d;
    s.contactNy = ny;                      // which way the surface faces at this contact (+1 = from below, a top)
    b.x = px + nx * R; b.y = py + ny * R;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      const tx = -ny, ty = nx;
      const vt = b.vx * tx + b.vy * ty;
      const m = MAT[mat];
      const vn2 = -vn * m.e, vt2 = vt * (1 - m.f);
      b.vx = nx * vn2 + tx * vt2; b.vy = ny * vn2 + ty * vt2;
      if (-vn > 0.6) s.events.push({ type: kind, speed: -vn, x: b.x, y: b.y, cx: px + nx * rad, cy: py + ny * rad, nx, ny });
      return -vn;
    }
    return 0;
  }

  function stepPhysics(s) {
    if (s.state !== 'flight') return;
    const b = s.ball, g = s.geom, c = s.course;
    const prevY = b.y;
    b.vy += G * DT;
    if (s.made && b.y < g.y && b.y > g.y - SHOT.netDepth && b.x > g.lo && b.x < g.hi) {
      b.vx *= 0.96; b.vy *= 0.975;   // net catches the ball a little (visual only after goal)
    }
    b.x += b.vx * DT; b.y += b.vy * DT;
    // 기획 v8: arcade play space is joined left/right like a loop exactly one court wide. When the ball's center
    // crosses one edge line it continues from the other edge line, keeping the overshoot, height, speed and spin.
    // (v5: the period is the court width itself, so game.js can draw the ball half on each side at the edge
    // without a gap.) A plain position change after the move: nothing in between (walls, rims) is touched or scored.
    if (c.wrap) {
      const lo = c.view.x0, hi = c.view.x1;
      if (b.x > hi) { b.x = lo + (b.x - hi); s.wraps++; }
      else if (b.x < lo) { b.x = hi - (lo - b.x); s.wraps++; }
    }
    s.t += DT; s.steps++;

    // floor. Arcade (floorMode 'regrab'): small bounce, then the ball rolls and slows down by time (not per frame)
    // and finally rests; the first touch ends the launch's chance to score and opens the grab.
    if (c.floorMode === 'regrab') {
      if (b.y < BALL_R) {
        b.y = BALL_R;
        if (b.vy < 0) {
          const imp = -b.vy;
          if (imp > 0.6) { s.events.push({ type: 'floor', speed: imp, x: b.x, y: 0 }); b.vy = imp * MAT.floorArcade.e; b.vx *= (1 - MAT.floorArcade.f); }
          else b.vy = 0;
          if (!s.floorHits) s.landed = true;
          s.floorHits++;
        }
      }
      if (b.y <= BALL_R + 1e-6 && b.vy === 0) {
        b.vx *= Math.max(0, 1 - ROLL.friction * DT);
        if (Math.abs(b.vx) < ROLL.sleepSpeed) { b.vx = 0; s.resting = true; } else s.resting = false;
      } else s.resting = false;
    } else if (b.y < BALL_R) {
      b.y = BALL_R;
      if (b.vy < 0) {
        const imp = -b.vy;
        b.vy = imp * MAT.floor.e; b.vx *= (1 - MAT.floor.f);
        if (imp > 0.6) s.events.push({ type: 'floor', speed: imp, x: b.x, y: 0 });
        s.floorHits++;
      }
    }
    for (const w of c.walls) {
      // O14 one-way plate (horizontal): only a ball that was above its top last step and is not rising touches it.
      // Passing up through it is no contact at all (no hit, no grab right, no swish loss).
      if (w.oneway && !(prevY >= Math.max(w.y1, w.y2) + w.t / 2 + BALL_R - 0.02 && b.vy <= 0)) continue;
      const nEv = s.events.length;
      const hit = collideSeg(s, w.x1, w.y1, w.x2, w.y2, w.t / 2, w.mat || 'wall', 'wall');
      if (s.events.length > nEv) s.events[s.events.length - 1].obstacle = w.kind;   // which obstacle (art reacts, e.g. O12)
      if (hit) s.wallHits++;
      // 장애물 위 정지 (기획): touching an obstacle's upper side holds the ball up. That opens the grab right away and
      // the ball may stay there (rolling / resting naturally) — it is not a floor touch and not a stuck ball.
      // Side / underside / backboard contacts do not count.
      if (hit !== false && c.floorMode === 'regrab' && s.contactNy > 0.5) { s.supportHits++; s.supportT = s.t; }
    }
    const bd = g.board;
    if (collideSeg(s, bd.x1, bd.y1, bd.x2, bd.y2, bd.t / 2, 'board', 'board')) s.boardHits++;
    if (collideSeg(s, g.fx, g.y, g.fx, g.y, RIM_R, 'rim', 'rim')) s.rimHits++;
    if (collideSeg(s, g.bx, g.y, g.bx, g.y, RIM_R, 'rim', 'rim')) s.rimHits++;

    // goal: only top -> bottom through the ring, once per shot. Going up through the ring from below
    // (where the net would stop a real ball) spoils the shot, so straight-up lobs from under the hoop don't count.
    if (!s.made && prevY < g.y && b.y >= g.y && b.vy > 0 && b.x > g.lo && b.x < g.hi) s.upThrough = true;
    if (!s.made && s.launched && !s.upThrough && s.floorHits === 0 &&
        prevY > g.y && b.y <= g.y && b.vy < 0 && b.x > g.lo + RIM_R && b.x < g.hi - RIM_R) {
      s.made = true;
      s.swish = s.rimHits === 0 && s.boardHits === 0 && s.wallHits === 0;   // clean: no rim, board, wall or obstacle
      s.events.push({ type: 'goal', swish: s.swish, bank: s.boardHits > 0 || s.wallHits > 0, x: b.x, y: g.y });
      setResult(s, 'made');
    }

    if (!s.result) {
      const v = c.view;
      if (s.floorHits > 0) setResult(s, 'miss');                       // trick shots never use the floor (MVP)
      else if (!c.wrap && (b.x < v.x0 - 1.5 || b.x > v.x1 + 1.5)) setResult(s, 'miss');   // arcade wraps instead
      else if (c.floorMode === 'regrab' && s.supportHits > 0 && s.t - s.supportT < 0.25) { /* on an obstacle top: stays, grabbable, no timeout */ }
      else if (s.t > SHOT.timeout) setResult(s, 'miss');
      else if (c.floorMode === 'regrab' && s.rimHits > 0) { /* resting on the rim is still grabbable - no settle miss */ }
      else {
        s.slowT = Math.hypot(b.vx, b.vy) < SHOT.settleSpeed ? s.slowT + DT : 0;
        if (s.slowT > SHOT.settleTime) setResult(s, 'miss');           // stuck on rim / wall top
      }
    } else {
      s.resultT += DT;
    }
  }

  function setResult(s, r) {
    if (s.result) return;
    s.result = r; s.resultT = 0;
    s.events.push({ type: r === 'made' ? 'made' : 'miss' });
  }

  // Fixed-step accumulator. Same inputs -> same steps regardless of render rate.
  function advance(s, frameDt) {
    s.acc += Math.min(frameDt, MAX_FRAME);
    let n = 0;
    while (s.acc >= DT) { s.acc -= DT; stepPhysics(s); n++; }
    return n;
  }

  // Dotted guide: same launch + gravity, stops at the first contact (no "answer path" past bounces).
  function predict(course, vx, vy, maxT, at, every = 6) {
    const s = createShot(course, at);
    launch(s, vx, vy);
    const pts = [];
    const maxSteps = Math.round(maxT / DT);
    for (let i = 0; i < maxSteps; i++) {
      stepPhysics(s);
      if (s.events.length || s.floorHits || s.rimHits || s.boardHits || s.wallHits || s.wraps) break;   // dots stop at a wrap
      if (i % every === every - 1) pts.push({ x: s.ball.x, y: s.ball.y });
    }
    return pts;
  }

  // 이지 추천 성공선 (난이도_선택_기획 §3): the most forgiving make from where the ball is now, found by a coarse
  // drag sweep (2 deg x 4% power) through the real physics. Prefers the centre of the largest block of makes (an
  // input error of one step still scores); a lone make is returned as narrow. null = no make from here.
  function findMake(course, at, dir) {
    const angs = [], pows = [];
    for (let a = 6; a <= 86; a += 2) angs.push(dir === 1 ? a : 180 - a);
    for (let p = 0; p <= 1 + 1e-9; p += 0.04) pows.push(+p.toFixed(2));
    const lim = Math.round((SHOT.timeout + 1) / DT);
    const made = angs.map(a => pows.map(p => {
      const len = AIM.minDrag + p * (AIM.maxDrag - AIM.minDrag), r = a * Math.PI / 180;
      const v = aimFromDrag(Math.cos(r) * len, Math.sin(r) * len), s = createShot(course, at);
      launch(s, v.vx, v.vy);
      for (let i = 0; i < lim && !s.result; i++) { stepPhysics(s); s.events.length = 0; }
      return s.made;
    }));
    let best = null;
    const dp = angs.map(() => new Array(pows.length).fill(0));
    for (let i = 0; i < angs.length; i++) for (let j = 0; j < pows.length; j++) {
      if (!made[i][j]) continue;
      dp[i][j] = i && j ? 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]) : 1;
      if (!best || dp[i][j] > best.k) best = { k: dp[i][j], i, j };
    }
    if (!best) return null;
    const ci = Math.round(best.i - (best.k - 1) / 2), cj = Math.round(best.j - (best.k - 1) / 2);
    return { angle: angs[ci], power: pows[cj], k: best.k };
  }

  // Run one whole shot headless (tests / solvability check).
  function simulateShot(course, vx, vy, maxT) {
    const s = createShot(course);
    launch(s, vx, vy);
    const limit = Math.round((maxT || SHOT.timeout + 1) / DT);
    for (let i = 0; i < limit && !s.result; i++) { stepPhysics(s); s.events.length = 0; }
    return s;
  }

  const BTS = {
    PHYSICS_VERSION, LAYOUT_VERSION, DT, G, BALL_R, RIM_R, AIM, SHOT, MAT, COURSES, SECTION_SIZE, LEGACY_COURSES_V1,
    hoopGeom, createShot, aimFromDrag, launch, stepPhysics, advance, predict, findMake, simulateShot,
    ARCADE, ARCADE_POOL, arcadeTier, arcadeUpper, arcadeNeedTop, arcadeHoopX, arcadeKey, arcadeRound, arcadePick, arcadeSafeX, arcadeTimeLimit, arcadeEntry, arcadeLive, rng32,
    grabbable, release, ROLL,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = BTS;
  else root.BTS = BTS;
})(typeof window !== 'undefined' ? window : globalThis);
