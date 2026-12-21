// Drag Shot Basketball - Dummy audio: WebAudio synth SFX + live BGM score (human-made sounds replace it later).
// Classic script: shares top-level names with the other js/ files (load order = file number).
'use strict';

// ---------------------------------------------------------------- audio (dummy synth; human-made files replace it)
const Sfx = (() => {
  // To use a real file: put it in build/audio/ and add e.g.  swish: 'audio/swish.mp3',
  // human-made sounds (사용자 REAPER 세션 20261025_DragShotBasketball, exported 2026-10-27; originals in 04_사운드/sfx).
  // Several files per name = variants, one picked at random per play. A name without a loaded file falls back to
  // the synth dummy below (or to the listed fallback at the call site).
  const SOUND_FILES = Object.fromEntries(Object.entries({
    shoot: ['sfx_ball_shoot_01', 'sfx_ball_shoot_02'],
    floor: ['sfx_ball_floor_bounce_01', 'sfx_ball_floor_bounce_02'],
    rim: ['sfx_ball_rim_hit_01', 'sfx_ball_rim_hit_02'],
    board: ['sfx_ball_backboard_hit_01', 'sfx_ball_backboard_hit_02'],
    wall: ['sfx_ball_wall_hit_01', 'sfx_ball_wall_hit_02'],
    pad: ['sfx_obstacle_bounce_pad_hit'],          // O12
    mat: ['sfx_obstacle_grip_mat_hit'],            // O13
    bumper: ['sfx_obstacle_bumper_hit'],           // O9
    goal_swish: ['sfx_goal_swish'],                // clean swish (net + score in one sound, replaces swish + score)
    goal_bank: ['sfx_goal_bank'],                  // bank shot (board / wall first)
    goal_nice: ['sfx_goal_nice'],                  // any other goal (rim touched) — 세션 마커 35
    tick3: ['sfx_ui_countdown_tick_3_st'], tick2: ['sfx_ui_countdown_tick_2_st'], tick1: ['sfx_ui_countdown_tick_1_st'],
    timeup: ['sfx_ui_time_up'],
    new_best: ['sfx_ui_new_best_st'],              // plays instead of timeup on a new best
    click: ['sfx_ui_button_click_st'],
    run_start: ['sfx_ui_run_start_whistle'],       // the run's clock starts (= its first launch) — 세션 마커 36
    // BGM (사용자 REAPER 세션 20261027_DragShotBasketball_BGM, 락 버전 300–360 s): 60.000 s seamless loop
    // (32 bars, 128 BPM; the ring-out is folded onto the start), original in 04_사운드/BGM
    bgm: ['bgm/bgm_rock_main_loop_128bpm_st'],
  }).map(([k, v]) => [k, v.map(n => n.includes('/') ? `audio/${n}.mp3` : `audio/sfx/${n}.mp3`)]));
  const BGM_LOOP_SECONDS = 60.0;
  // level match (user 2026-10-27: "작은 것들 다른 것들과 비슷하게"): dB added to quiet files at play time, files untouched.
  // Measured momentary-max loudness (400 ms, K-weighted, mono on both speakers): contacts lifted toward -20 LUFS, NICE
  // goal to -17, click to -20, the three ticks together (+1.7, keeps 3 < 2 < 1). Each lift is capped so the file peak
  // stays under -1 dBFS after the 0.8 master and the +10% variation. Louder files are never turned down.
  const FILE_GAIN_DB = {
    sfx_ball_backboard_hit_01: +1.2,
    sfx_ball_backboard_hit_02: +1.2,
    sfx_ball_floor_bounce_01: +1.3,
    sfx_ball_rim_hit_01: +1.6,
    sfx_ball_shoot_01: +1.0,
    sfx_ball_shoot_02: +1.6,
    sfx_ball_wall_hit_01: +5.8,
    sfx_ball_wall_hit_02: +6.4,
    sfx_goal_nice: +3.1,
    sfx_goal_swish: +2.0,   // user 2026-10-28: Swish +2 dB (peak in game ~ -1.6 dBFS with +10% variation)
    sfx_obstacle_bounce_pad_hit: +3.1,
    sfx_obstacle_grip_mat_hit: +4.9,
    sfx_ui_button_click_st: +1.4,
    sfx_ui_countdown_tick_1_st: +1.7,
    sfx_ui_countdown_tick_2_st: +1.7,
    sfx_ui_countdown_tick_3_st: +1.7,
    // BGM file at the dummy's in-game loudness (dummy measured -26.9 LUFS after BGM_LEVEL; file -17.5 LUFS)
    bgm_rock_main_loop_128bpm_st: -5.0,
  };
  let bgmFileFailed = false;   // the BGM file could not load: the dummy score plays instead
  // download every sound file at page load (no AudioContext needed yet), so the BGM is ready to decode the moment audio starts
  // 왓바랩: 효과음은 바로, 배경음악(1.4MB)은 소리를 켤 때(첫 터치) 내려받는다
  const fileBytes = {};
  const getBytes = (url) => fileBytes[url] || (fileBytes[url] = fetch(url).then(r => r.arrayBuffer()));
  for (const k in SOUND_FILES) if (k !== 'bgm') for (const url of [].concat(SOUND_FILES[k])) getBytes(url);
  let ac = null, master = null, noise = null, pk = 1;   // pk: pitch factor of the sound being made (variation)
  let muted = store('mute') === '1', platformMuted = false;   // platformMuted: CrazyGames muteAudio (wins over our button)
  const level = () => (muted || platformMuted ? 0 : 0.8);
  const buffers = {}, last = {};
  let askedAt = -1e9;   // when resume() was last asked for (the context runs again a moment later, not at once)

  function ensure() {
    if (!ac) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain(); master.gain.value = level(); master.connect(ac.destination);
        noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        for (const k in SOUND_FILES) {
          for (const url of [].concat(SOUND_FILES[k])) {
            getBytes(url).then(a => ac.decodeAudioData(a))
              .then(b => {
                const g = Math.pow(10, (FILE_GAIN_DB[url.slice(url.lastIndexOf('/') + 1, -4)] || 0) / 20);
                (buffers[k] = buffers[k] || []).push({ b, g });
                if (k === 'bgm') startBgm();             // the BGM waits for its file (no dummy first)
              }).catch(() => { if (k === 'bgm') { bgmFileFailed = true; startBgm(); } });
          }
        }
      } catch (e) { ac = null; return; }
    }
    if (ac.state === 'suspended') { askedAt = performance.now(); ac.resume().catch(() => {}); }
    startBgm();
  }
  function suspend() { if (ac && ac.state === 'running') ac.suspend().catch(() => {}); }
  function setMuted(m) { muted = m; store('mute', m ? '1' : '0'); if (master) master.gain.value = level(); }
  function setPlatformMuted(m) { platformMuted = !!m; if (master) master.gain.value = level(); }

  function tone(type, f0, f1, t, dur, vol, out) {
    const o = ac.createOscillator(), g = ac.createGain();
    f0 *= pk; f1 *= pk;
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out || master); o.start(t); o.stop(t + dur + 0.02);
  }
  function hiss(filter, f0, f1, t, dur, vol, q, attack, out) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    f0 *= pk; f1 *= pk;
    s.buffer = noise; f.type = filter; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + (attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out || master); s.start(t); s.stop(t + dur + 0.02);
  }
  const SYN = {
    shoot:    (t, v) => hiss('bandpass', 500, 2400, t, 0.18, 0.35 * v, 1.2, 0.04),
    rim:      (t, v) => { tone('square', 1250, 1210, t, 0.22, 0.09 * v); tone('triangle', 1870, 1850, t, 0.32, 0.1 * v); hiss('highpass', 3000, 3000, t, 0.03, 0.2 * v); },
    board:    (t, v) => { tone('sine', 150, 90, t, 0.14, 0.5 * v); hiss('lowpass', 900, 500, t, 0.06, 0.3 * v); },
    wall:     (t, v) => { tone('sine', 120, 70, t, 0.12, 0.45 * v); hiss('lowpass', 600, 400, t, 0.05, 0.3 * v); },
    floor:    (t, v) => tone('sine', 200, 70, t, 0.13, 0.55 * v),
    swish:    (t, v) => hiss('bandpass', 3200, 1800, t, 0.34, 0.4 * v, 0.7, 0.03),
    score:    (t, v) => { [660, 830, 990].forEach((f, i) => tone('triangle', f, f, t + i * 0.07, 0.2, 0.18 * v)); },
    miss:     (t, v) => tone('sine', 330, 220, t, 0.2, 0.14 * v),
    click:    (t, v) => tone('square', 900, 900, t, 0.03, 0.06 * v),
    complete: (t, v) => { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, t + i * 0.1, 0.35, 0.2 * v)); },
    tick:     (t, v) => tone('square', 1500, 1500, t, 0.04, 0.05 * v),
    timeup:   (t, v) => { [523, 392, 262].forEach((f, i) => tone('triangle', f, f * 0.98, t + i * 0.14, 0.3, 0.2 * v)); },
  };
  // 사운드 기획: only the six play sounds that repeat a lot get a fresh volume and pitch factor (0.9~1.1 each, drawn
  // separately) on every play, for files and synth alike; every layer of one sound shares the pair. UI sounds and
  // the BGM stay at 1.0. Math.random is used on purpose: it never touches the game's seeded RNG.
  // obstacles = wall family; goal sounds too (user 2026-10-27: their net + score mix varies a little like the swish)
  const VARY = new Set(['shoot', 'rim', 'board', 'wall', 'floor', 'swish', 'pad', 'mat', 'bumper', 'goal_swish', 'goal_bank', 'goal_nice']);
  const rnd = () => 0.9 + Math.random() * 0.2;
  function play(name, vol) {
    if (!ac || muted || platformMuted) return;
    // the first tap resumes the context, which takes a moment: a sound asked for right then (the first click) is
    // started anyway and is heard the moment the context runs. Older plays while suspended are dropped (no burst).
    if (ac.state !== 'running' && performance.now() - askedAt > 1000) return;
    const t = ac.currentTime;
    if (last[name] && t - last[name] < 0.05) return;   // anti-spam per sound
    last[name] = t;
    const vary = VARY.has(name), rv = vary ? rnd() : 1, rp = vary ? rnd() : 1;
    const v = (vol === undefined ? 1 : vol) * rv;
    const list = buffers[name];
    if (list && list.length) {
      const s = ac.createBufferSource(), g = ac.createGain();
      const pick = list[Math.floor(Math.random() * list.length)];
      s.buffer = pick.b; s.playbackRate.value = rp; g.gain.value = v * pick.g; s.connect(g); g.connect(master); s.start(t);
      return;
    }
    if (SYN[name]) { pk = rp; try { SYN[name](t, v); } finally { pk = 1; } }
  }

  // dummy BGM v002 "Sunny Park Game Day": casual + sporty (user feedback on v001). 120 BPM, 4/4, C major, C-Am7-Dm7-G,
  // 32 bars A/B/A'/B' (64 s): four-on-the-floor kick, snare + clap backbeat, 16th / open hats, octave bass, synth
  // brass stabs and pushes, pluck call / brass response. No vocals, crowd, whistle or crash. The score comes from
  // 04_사운드/도구/make_dummy_bgm_v002.py (audio/bgm_dummy_score.json; the tool also renders a WAV for listening).
  // Played live with small synth voices a little ahead of time: no seam, nothing restarts on goals / retries.
  // Ducked by setBgm. Missing score -> silent BGM, the game plays on.
  // A human-made loop replaces it: put it in SOUND_FILES as bgm and it is looped instead.
  // The plan's 0.18 was relative to an SFX bus of 0.65; our SFX play at full level, so 0.18 measured ~-43 dBFS RMS
  // (36 dB under a board hit = inaudible on laptop speakers). with the v002 score 0.6 measures about -10 dBFS peak / -32 RMS, a step under the SFX.
  const BGM_LEVEL = 0.6;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  let bgm = null, bgmLevel = 1, bgmScore = null, bgmLoading = false;
  // synth brass: a sawtooth whose low-pass closes quickly (bright attack, short body) — v002 sports-broadcast stabs
  function brass(f, t, dur, vol, o) {
    const osc = ac.createOscillator(), lp = ac.createBiquadFilter(), g = ac.createGain();
    osc.type = 'sawtooth'; osc.frequency.setValueAtTime(f, t);
    lp.type = 'lowpass'; lp.Q.value = 0.8; lp.frequency.setValueAtTime(f * 9, t); lp.frequency.exponentialRampToValueAtTime(f * 2.2, t + 0.08);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(lp); lp.connect(g); g.connect(o); osc.start(t); osc.stop(t + dur + 0.02);
  }
  function bgmVoice(name, m, v, t, o) {   // instruments of the dummy score (v002: 04_사운드/도구/make_dummy_bgm_v002.py)
    const f = mtof(m);
    if (name === 'kick') { tone('sine', 138, 48, t, 0.2, 0.5 * v, o); hiss('highpass', 2500, 2500, t, 0.008, 0.15 * v, 1, 0.0005, o); }
    else if (name === 'snare') { tone('sine', 190, 170, t, 0.1, 0.16 * v, o); hiss('bandpass', 3000, 2500, t, 0.15, 0.32 * v, 0.7, 0.001, o); }
    else if (name === 'clap') { hiss('bandpass', 1800, 1600, t, 0.08, 0.22 * v, 1.2, 0.001, o); hiss('bandpass', 1800, 1600, t + 0.012, 0.1, 0.15 * v, 1.2, 0.001, o); }
    else if (name === 'hat') hiss('highpass', 8000, 8000, t, 0.035, 0.07 * v, 1, 0.0005, o);
    else if (name === 'ohat') hiss('highpass', 7000, 7000, t, 0.16, 0.07 * v, 1, 0.002, o);
    else if (name === 'tom') tone('sine', f * 1.4, f, t, 0.22, 0.4 * v, o);
    else if (name === 'bass') { tone('sine', f, f, t, 0.24, 0.3 * v, o); tone('sine', f * 2, f * 2, t, 0.07, 0.11 * v, o); tone('sine', f * 3, f * 3, t, 0.04, 0.05 * v, o); }
    else if (name === 'keys') { tone('sine', f, f, t, 0.2, 0.035 * v, o); tone('sine', f * 2, f * 2, t, 0.08, 0.014 * v, o); }
    else if (name === 'brass') brass(f, t, 0.28, 0.06 * v, o);
    else if (name === 'sawbass') brass(f, t, 0.22, 0.2 * v, o);   // v003: a tougher saw bass (same closing filter)
    else if (name === 'pluck') { tone('sine', f, f, t, 0.4, 0.13 * v, o); tone('sine', f * 3, f * 3, t, 0.05, 0.045 * v, o); }
  }
  function startBgm() {
    if (!ac || bgm) return;
    if (SOUND_FILES.bgm && !buffers.bgm && !bgmFileFailed) return;   // file still loading: startBgm runs again when it is in
    if (!buffers.bgm && !bgmScore) {   // load the dummy score once, then start
      if (!bgmLoading) {
        bgmLoading = true;
        // listening test: ?bgm=v002 / v003 picks another dummy score (default = audio/bgm_dummy_score.json = v003 since proto-1.16)
        const pick = (new URLSearchParams(location.search).get('bgm') || '').match(/^v\d{3}$/);
        fetch(pick ? `audio/bgm_dummy_score_${pick[0]}.json` : 'audio/bgm_dummy_score.json').then(r => r.json())
          .then(d => { bgmScore = d; startBgm(); }).catch(() => {});
      }
      return;
    }
    const out = ac.createGain(); out.gain.value = BGM_LEVEL * bgmLevel; out.connect(master);
    bgm = { out, start: ac.currentTime + 0.1, next: 0, timer: 0, src: null };
    if (buffers.bgm) {
      // loop exactly BGM_LOOP_SECONDS from the first sound (skips any decoder lead-in of the MP3), file gain on its own node
      const { b, g } = buffers.bgm[0], d = b.getChannelData(0);
      let i0 = 0;
      while (i0 < Math.min(d.length, b.sampleRate * 0.2) && Math.abs(d[i0]) < 1e-3) i0++;
      const t0 = i0 / b.sampleRate;
      const s = ac.createBufferSource(), fg = ac.createGain();
      s.buffer = b; s.loop = true; s.loopStart = t0; s.loopEnd = Math.min(b.duration, t0 + BGM_LOOP_SECONDS);
      fg.gain.value = g; s.connect(fg); fg.connect(out); s.start(bgm.start, t0); bgm.src = s;
      return;
    }
    const sc = bgmScore, step = 60 / sc.bpm / 4, loopSteps = sc.bars * sc.stepsPerBar, ev = sc.events;
    const sched = () => {
      if (ac.state !== 'running') return;
      // catch up after a long pause (tab hidden): skip ahead whole loops instead of playing a burst
      while (bgm.start + loopSteps * step < ac.currentTime) bgm.start += loopSteps * step;
      while (true) {
        const e = ev[bgm.next], t = bgm.start + e[0] * step + (e[0] % 2 ? sc.swing * step : 0);
        if (t > ac.currentTime + 0.4) break;
        if (t >= ac.currentTime - 0.05) bgmVoice(e[1], e[2], e[3], Math.max(t, ac.currentTime), bgm.out);
        bgm.next++;
        if (bgm.next >= ev.length) { bgm.next = 0; bgm.start += loopSteps * step; }   // next loop, no gap
      }
    };
    sched(); bgm.timer = setInterval(sched, 100);
  }
  function setBgm(level) {   // 1 normal, 0.7 last 3 s / result
    if (level === bgmLevel) return;
    const down = level < bgmLevel;
    bgmLevel = level;
    // gentle ducking: down settles in ~0.9 s (tc 0.3), back up in ~1.5 s (tc 0.5); was 0.15 both ways
    if (bgm && ac) bgm.out.gain.setTargetAtTime(BGM_LEVEL * level, ac.currentTime, down ? 0.3 : 0.5);
  }
  // QA: an analyser on the master output (loudness checks); not used by the game
  function qaTap() { if (!ac) return null; const an = ac.createAnalyser(); an.fftSize = 32768; master.connect(an); return an; }
  // QA: the master output as a MediaStream (recording SFX reference videos); not used by the game
  function qaStream() { if (!ac) return null; const d = ac.createMediaStreamDestination(); master.connect(d); return d.stream; }
  // QA (BGM reference capture): start the dummy loop over from bar 1 (0.1 s from now) and return a 2-channel stream,
  // L = the whole game mix (mono), R = the BGM alone, so one recording keeps both in sync. Not used by the game.
  function qaBgmCapture() {
    if (!ac || !bgm || !bgmScore) return null;
    clearInterval(bgm.timer); bgm.out.disconnect(); bgm = null;
    startBgm();
    const m = ac.createChannelMerger(2), d = ac.createMediaStreamDestination();
    master.connect(m, 0, 0); bgm.out.connect(m, 0, 1); m.connect(d);
    return { stream: d.stream, loopStart: bgm.start, loopSeconds: bgmScore.bars * bgmScore.stepsPerBar * 60 / bgmScore.bpm / 4, now: ac.currentTime };
  }
  const has = (name) => !!(buffers[name] && buffers[name].length);   // a human-made file is loaded for this name
  return { ensure, suspend, play, has, setMuted, setPlatformMuted, startBgm, setBgm, qaTap, qaStream, qaBgmCapture, get muted() { return muted || platformMuted; }, get platformMuted() { return platformMuted; }, get running() { return !!ac && ac.state === 'running'; } };
})();
