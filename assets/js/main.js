/* 메인(index.html) — 아무 실험이나 버튼 · 연구원 캐릭터 · 밝기 전환. 3D 실험대는 main-3d.js */
// ---------- 아무 실험이나: 운영 중인 테스트 중 하나로 ----------
document.getElementById("random-btn").addEventListener("click", () => {
  const live = (window.TESTS || []).filter((t) => t.status === "live");
  location.href = live.length ? live[Math.floor(Math.random() * live.length)].path : "tests/index.html";
});

// ---------- 연구원 도트 캐릭터 (마스코트 — 이 화면에서 유일한 도트 그림, 기록을 못 읽을 때의 기본 모습) ----------
const PX = [
  "....HHHHH....",
  "...HHHHHHH...",
  "..HHHHHHHHH..",
  "..HHSSSSSHH..",
  "..HSSSSSSSH..",
  "..SSKSSSKSS..",
  "..SSSSSSSSS..",
  "...SPSMSPS...",
  "....SSSSS....",
  "..WWWWBWWWW..",
  ".WWWWWBWWWWW.",
  ".WWGWWBWWGWW.",
  ".SWWWWWWWWWS.",
  "..WWWWWWWWW..",
  "..WWWW.WWWW..",
  "...DD...DD...",
];
const PC = { H: "#5a3b2e", S: "#ffd9b8", K: "#2b2320", P: "#ff9d8f", M: "#d9534f", W: "#ffffff", B: "#1d6fdc", G: "#9fb3cc", D: "#3b4256" };
function pixelSvg(cropRows) {
  const rows = cropRows ? PX.slice(0, cropRows) : PX;
  let r = "";
  rows.forEach((line, y) => [...line].forEach((ch, x) => { if (PC[ch]) r += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${PC[ch]}"/>`; }));
  // 흰 가운이 바탕에 묻히지 않도록 아주 옅은 외곽
  return `<svg viewBox="0 0 13 ${rows.length}" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
}
// 기본 그림(기록을 못 읽을 때) → 내 연구원 기록이 있으면 그 모습으로 바꾼다
document.querySelectorAll('[data-pixel="mini"]').forEach((el) => (el.innerHTML = pixelSvg(10)));
document.querySelectorAll('[data-pixel="big"]').forEach((el) => (el.innerHTML = pixelSvg()));

// ---------- 내 연구원 (assets/js/profile.js, defer 라 DOMContentLoaded 때 준비됨) ----------
document.addEventListener("DOMContentLoaded", () => {
  const P = window.Profile;
  if (!P || !P.view) return;
  let v;
  try { P.ready(); v = P.view(); } catch (e) { return; }
  const nick = P.getNick ? P.getNick() : "";
  const name = nick || "견습 연구원";
  const pct = v.need ? Math.round((v.into / v.need) * 100) : 0;
  const $ = (id) => document.getElementById(id);
  $("chip-name").textContent = name;
  $("chip-lv").textContent = "LV." + v.level;
  $("id-name").textContent = name;
  $("id-title").textContent = v.hasTitle ? v.title : "테스트 하나만 해도 칭호가 생겨요";
  $("id-xp").textContent = "LV." + v.level + " · NEXT " + pct + "%";
  $("id-bar").style.width = pct + "%";
  const st = $("st-tests");
  st.textContent = (v.collected ? "✓ " : "") + "유형 테스트 " + v.collected + (v.liveTotal ? "/" + v.liveTotal : "");
  st.classList.toggle("done", v.collected > 0);
  const room = P.getRoom && P.getRoom();
  const rs = $("st-room");
  if (room) { rs.textContent = "✓ 연구실 꾸미기"; rs.classList.add("done"); }
  if (P.avatarCanvas) {
    document.querySelectorAll('[data-pixel="mini"]').forEach((el) => el.replaceChildren(P.avatarCanvas("", v.look)));
    document.querySelectorAll('[data-pixel="big"]').forEach((el) => el.replaceChildren(P.avatarCanvas("", v.look)));
  }
});

// ---------- 낮/밤 실험실 전환 ----------
(function () {
  const btn = document.getElementById("theme-btn");
  const sync = () => btn.setAttribute("aria-label", document.documentElement.dataset.theme === "dark" ? "밝은 화면으로 바꾸기" : "어두운 화면으로 바꾸기");
  sync();
  btn.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("wvl-theme", next); } catch (e) {}
    sync();
    window.dispatchEvent(new CustomEvent("wvl-theme", { detail: next }));
  });
  // 직접 고른 적 없으면 기기 설정이 바뀔 때 따라간다
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
    let saved = null;
    try { saved = localStorage.getItem("wvl-theme"); } catch (err) {}
    if (saved) return;
    document.documentElement.dataset.theme = e.matches ? "dark" : "light";
    sync();
    window.dispatchEvent(new CustomEvent("wvl-theme", { detail: document.documentElement.dataset.theme }));
  });
})();
