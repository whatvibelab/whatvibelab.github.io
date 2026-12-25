/* 요트 다이스 — 주사위 굴러가는 소리. 진짜 주사위를 굴린 녹음(audio/roll-1~7.mp3, CC0)을 굴릴 때마다 무작위로 골라 겹쳐 낸다.
 * DiceSound.play([주사위마다 구르는 시간 ms]) — 1~2개면 녹음 한 겹, 3개부터 두 겹, 5개면 세 겹.
 * 느낌은 DiceSound.style 로 조절: rate 낮을수록 묵직하고 느리게, low/high 는 낮은 소리·높은 소리 크기(dB) */
(function () {
  "use strict";
  const dir = document.currentScript.src.replace(/[^/]*$/, "") + "audio/", COUNT = 7;
  const style = { rate: 0.86, low: 6, high: -5, vol: 0.9, layers: (n) => (n >= 5 ? 3 : n >= 3 ? 2 : 1) };
  const clips = [];
  let ctx = null, loading = false, lastPick = -1;

  function unlock() { // 휴대폰은 손으로 누른 순간에만 소리를 켤 수 있다. 녹음도 처음 누를 때 받는다(약 80KB)
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state !== "running") ctx.resume();
    } catch (e) { ctx = null; }
    if (!ctx || loading) return;
    loading = true;
    for (let i = 1; i <= COUNT; i++) {
      fetch(dir + "roll-" + i + ".mp3").then((r) => r.arrayBuffer()).then((b) => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no))).then((b) => clips.push(b)).catch(() => {});
    }
  }

  function play(times) {
    if (!window.WVLGame.soundOn || !ctx || ctx.state !== "running" || !clips.length || !times.length) return;
    try {
      const t = ctx.currentTime + 0.005, end = Math.max(...times) / 1000 + 0.16;
      const low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter(), out = ctx.createGain(), press = ctx.createDynamicsCompressor();
      low.type = "lowshelf"; low.frequency.value = 420; low.gain.value = style.low;
      high.type = "highshelf"; high.frequency.value = 4200; high.gain.value = style.high;
      press.threshold.value = -10; press.ratio.value = 6; press.attack.value = 0.001; press.release.value = 0.08; // 겹쳐도 찢어지지 않게
      out.gain.setValueAtTime(style.vol, t);
      out.gain.setValueAtTime(style.vol, t + end * 0.8);
      out.gain.linearRampToValueAtTime(0.0001, t + end); // 주사위가 멈출 때 같이 잦아든다
      low.connect(high).connect(press).connect(out).connect(ctx.destination);
      let pick = Math.floor(Math.random() * clips.length);
      if (pick === lastPick) pick = (pick + 1) % clips.length; // 같은 녹음이 이어서 나오지 않게
      lastPick = pick;
      const step = 1 + Math.floor(Math.random() * 2);
      for (let k = 0; k < style.layers(times.length); k++) {
        const src = ctx.createBufferSource(), g = ctx.createGain();
        src.buffer = clips[(pick + k * step) % clips.length];
        src.playbackRate.value = style.rate * (0.96 + Math.random() * 0.08);
        g.gain.value = (k ? 0.75 : 1) * (0.9 + Math.random() * 0.2) * (times.length === 1 ? 0.7 : 1);
        src.connect(g).connect(low);
        src.start(t + k * (0.025 + Math.random() * 0.04));
        src.stop(t + end + 0.05);
      }
    } catch (e) {}
  }
  window.DiceSound = { play, style, get ready() { return clips.length === COUNT; } };
  ["pointerdown", "pointerup", "keydown"].forEach((t) => document.addEventListener(t, unlock, { passive: true }));
})();
