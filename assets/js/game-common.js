/* 왓바랩 게임랩 공용 도우미 (planning/dev.md #93) — 체스·바둑이 같이 쓴다 (장기는 같은 내용을 janggi.js 안에 갖고 있음).
 * WVLGame.store.get/set · WVLGame.tak() 착수음 · WVLGame.soundButton(el) · WVLGame.toast(msg) · WVLGame.themeButton(el) · WVLGame.track(name, params)
 */
(function () {
  "use strict";
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };

  // 착수 소리 "탁" — 파일 없이 Web Audio 로 합성(짧은 나무 딱 소리 + 낮은 울림). 칠 때마다 볼륨·피치 0.9~1.1배 무작위 (woody 지정)
  let audio = null;
  let soundOn = store.get("wvl-game-sound") !== false;
  function unlock() {
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
    } catch (e) { audio = null; }
  }
  // opt.tone: 소리 높이 기본값(기본 1800Hz). 바둑돌은 조금 더 높고 짧게
  function tak(opt) {
    if (!soundOn || !audio || audio.state !== "running") return;
    try {
      const o2 = opt || {};
      const vol = (0.9 + Math.random() * 0.2) * (o2.vol || 1), pitch = 0.9 + Math.random() * 0.2;
      const t = audio.currentTime + 0.005;
      const n = Math.floor(audio.sampleRate * (o2.len || 0.05));
      const buf = audio.createBuffer(1, n, audio.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 7);
      const src = audio.createBufferSource();
      src.buffer = buf;
      const bp = audio.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = (o2.tone || 1800) * pitch;
      bp.Q.value = 1.6;
      const g1 = audio.createGain();
      g1.gain.value = 1.25 * vol;
      src.connect(bp).connect(g1).connect(audio.destination);
      src.start(t);
      const o = audio.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime((o2.thump || 250) * pitch, t);
      o.frequency.exponentialRampToValueAtTime(80 * pitch, t + 0.09);
      const g2 = audio.createGain();
      g2.gain.setValueAtTime(0.45 * vol, t);
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      o.connect(g2).connect(audio.destination);
      o.start(t);
      o.stop(t + 0.13);
    } catch (e) {}
  }
  document.addEventListener("pointerdown", unlock, { passive: true });
  function soundButton(el) {
    const sync = () => { el.textContent = soundOn ? "🔊" : "🔇"; el.setAttribute("aria-label", soundOn ? "소리 끄기" : "소리 켜기"); };
    sync();
    el.addEventListener("click", () => {
      soundOn = !soundOn;
      store.set("wvl-game-sound", soundOn);
      sync();
      unlock();
      if (soundOn) setTimeout(tak, 30);
    });
  }

  let toastT = 0;
  function toast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(() => el.classList.remove("show"), 1700);
  }

  function themeButton(tb) {
    const sync = () => (tb.textContent = document.documentElement.dataset.theme === "dark" ? "☀️" : "🌙");
    sync();
    tb.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem("wvl-theme", next); } catch (e) {}
      sync();
    });
  }
  const track = (n, p) => { try { window.track && window.track(n, p); } catch (e) {} };

  // 두 번 눌러야 하는 버튼(기권·새 대국): 첫 번째는 글자만 바꾸고 3초 안에 다시 누르면 진짜
  function armButton(el, armedText, needArm, action) {
    const normal = el.textContent;
    let armed = 0;
    el.addEventListener("click", () => {
      if (needArm() && Date.now() - armed > 3000) {
        armed = Date.now();
        el.textContent = armedText;
        el.classList.add("armed");
        setTimeout(() => { el.textContent = normal; el.classList.remove("armed"); }, 3000);
        return;
      }
      armed = 0;
      el.textContent = normal;
      el.classList.remove("armed");
      action();
    });
  }

  window.WVLGame = { store, unlock, tak, soundButton, toast, themeButton, track, armButton, get soundOn() { return soundOn; } };
})();
