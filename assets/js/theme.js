/* ==========================================================================
   theme.js — 머리말 🌙/☀️ 밝기 버튼. 메인(main.js)만 빼고 모든 페이지가 쓴다. localStorage "wvl-theme".
   바꾸면 window 에 "wvl-theme" 이벤트를 보낸다(detail = "light"|"dark").
   <html data-theme> 를 바꾸고, 테스트 화면이면 html.test-dark(common.css)도 같이 켜고 끈다.
   처음 밝기는 head 의 초기화 스크립트(build-static)가 정하므로 여기선 버튼만 다룬다.
   ========================================================================== */
(() => {
  const root = document.documentElement;
  const BTN = ".site-theme-btn, .theme-btn"; // 공통 머리말 / 도구·게임 코너 머리말
  const isTest = !!document.getElementById("screen-intro");
  const cur = () => (isTest ? (root.classList.contains("test-dark") ? "dark" : "light") : root.dataset.theme === "dark" ? "dark" : "light");
  const meta = document.querySelector('meta[name="theme-color"]');
  const metaLight = isTest && meta ? meta.content : "#f1f8ff"; // 테스트는 스킨 바탕색 그대로
  const paint = () => {
    const dark = cur() === "dark";
    document.querySelectorAll(BTN).forEach((b) => {
      b.textContent = dark ? "☀️" : "🌙";
      b.setAttribute("aria-label", dark ? "밝은 화면으로 바꾸기" : "어두운 화면으로 바꾸기");
    });
    if (meta) meta.content = dark ? "#0a1428" : metaLight;
  };
  document.querySelectorAll(BTN).forEach((b) =>
    b.addEventListener("click", () => {
      const next = cur() === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      if (isTest) root.classList.toggle("test-dark", next === "dark");
      try { localStorage.setItem("wvl-theme", next); } catch (e) {}
      paint();
      window.dispatchEvent(new CustomEvent("wvl-theme", { detail: next }));
    })
  );
  paint();
})();
