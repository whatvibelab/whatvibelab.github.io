// Drag Shot Basketball - Setup: build id, URL options, save keys, palette, canvas, localStorage helper, playtest log stub.
// Classic script: shares top-level names with the other js/ files (load order = file number).
'use strict';

const BTS = window.BTS;
const BUILD_ID = 'proto-1.44';
const SCORE_RULES_VERSION = 4;       // 4 (arcade): swish chain n -> 1 + n (2, 3, 4 ...); 3: 1 + (n + 1); 2: swish +1; 1: 100 / +25
const QS = new URLSearchParams(location.search);
// QA-only entry points (?timer, ?rim, the console handle in 90_main.js). tools/make_crazygames_build.py writes false here
// for the portal build and removes that handle line (GPT 종합점검 R01).
const QA_HOOKS = false;   // 왓바랩: QA 진입점 끔
// Arcade (GPT 아케이드 교대 득점 기획 v2) is the main mode; ?mode=tour plays the 12-course Tour (kept as is).
const MODE = QS.get('mode') === 'tour' ? 'tour' : 'arcade';
const RIM_OVERRIDE = (QA_HOOKS && parseFloat(QS.get('rim'))) || null;   // QA: ?rim=1.3 narrows every Tour hoop (width comparison)
const SAVE_KEY = 'bts_v1_';          // localStorage prefix (version in key)
const FONT = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';   // 왓바랩: 한국어

const NAVY = '#24344B';   // Sunny Park outline colour; used to keep white UI readable on the bright sky
const TEAL = '#42B7A5', CREAM = '#FFF4DF', ORANGE = '#FF914D';

const REDUCED_MOTION = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
// Background props in world units (decoration only, no collision): trees at the far edges, fence + bench
// low in the middle, away from the rims and the shooting space.
const PROPS = [
  { art: 'tree', x: -0.9, h: 3.3 }, { art: 'tree', x: 11.9, h: 3.0, flip: true },
  { art: 'fence', x: 5.5, h: 0.95 }, { art: 'bench', x: 5.5, h: 0.7 },
];

const canvas = document.getElementById('game');
let ctx = canvas.getContext('2d');   // let: the background cache draws through it into its own canvas
let W = 0, H = 0, dpr = 1, ui = 1;

// Every value is also kept in memory for this session, so a browser that blocks storage still keeps this session's
// bests / choices between runs (GPT 종합점검 F02; nothing survives a reload there)
const STORE_MEM = {};
function store(key, val) {
  if (val === undefined) {
    try { const v = localStorage.getItem(SAVE_KEY + key); if (v !== null) return v; } catch (e) { /* storage blocked */ }
    return key in STORE_MEM ? STORE_MEM[key] : null;
  }
  STORE_MEM[key] = String(val);
  try { localStorage.setItem(SAVE_KEY + key, val); } catch (e) { /* storage blocked: keep playing */ }
  return null;
}

// Local error log (QA 2026-11-06): how many errors this build had in this browser, plus the first one's message and a short
// stack. Stays in this browser only: direct localStorage, never store() (no SDK copy), nothing is sent anywhere. To read it:
// localStorage.getItem('bts_v1_errlog_v1'). Written on the 1st, 10th, 100th ... error, so a repeating error costs no I/O.
const ERR_KEY = SAVE_KEY + 'errlog_v1';
let errLog = null;
function logError(src, err) {
  if (!errLog) {
    try { errLog = JSON.parse(localStorage.getItem(ERR_KEY)); } catch (e) { errLog = null; }
    if (!errLog || errLog.build !== BUILD_ID) errLog = { build: BUILD_ID, count: 0, first: null };
  }
  const msg = String((err && err.message) || err || 'unknown').slice(0, 200), stack = String((err && err.stack) || '').slice(0, 600);
  errLog.count++;
  if (!errLog.first) { errLog.first = { src, msg, stack }; console.error('[bts] ' + src + ': ' + msg); }
  if (errLog.count === 1 || /^10+$/.test(String(errLog.count))) try { localStorage.setItem(ERR_KEY, JSON.stringify(errLog)); } catch (e) { /* storage blocked */ }
}
window.addEventListener('error', (e) => logError('window', e.error || e.message));
window.addEventListener('unhandledrejection', (e) => logError('promise', e.reason));

// Playtest event log. A no-op unless the page is opened with ?test=T1 (see the QA block at the bottom).
let PT = { log() {} };
