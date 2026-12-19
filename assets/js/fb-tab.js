/* ==========================================================================
   fb-tab.js — 화면 오른쪽에 따라다니는 "제보·의견" 칸 (planning/dev.md #102, 2026-12-19 woody)
   - 넓은 PC(1300px~, 본문 옆에 빈칸이 있을 때): 카드. 게임 랭킹(.rank)·내 연구원(.me-card)처럼
     오른쪽에 이미 따라다니는 칸이 있으면 그 바로 아래, 없으면 오른쪽 아래.
   - 그보다 좁으면: 오른쪽 아래 작은 알약 버튼. 본문을 덮는 폭에서는 문제 푸는 중·대국 중에 숨긴다
     (잘못 눌러 하던 것이 끊기지 않게). 밑에 버튼·입력 칸이 있으면 비키고, 화면 아래 붙는 막대가 있으면 그 위로, 푸터 링크가 보이면 숨긴다.
   - 새 탭으로 연다(하던 화면 유지). 어느 페이지에서 왔는지는 #from=/경로 로 넘긴다.
   build-static.js 가 의견함을 뺀 모든 페이지 SEO 블록에 넣는다. 페이지에 따로 적지 않는다.
   ========================================================================== */
(function () {
  "use strict";
  const me = document.currentScript;
  const href = me.src.replace(/assets\/js\/fb-tab\.js.*$/, "feedback/index.html") + "#from=" + location.pathname;
  const GAP = 12, EDGE = 24, MIN_PANEL = 130;

  const st = document.createElement("style");
  st.textContent = `
#fb-tab{--s:#fff;--i:#14223d;--b:#526384;--l:#d6e5f6;--a:#1d6fdc;position:fixed;z-index:20;box-sizing:border-box;display:flex;align-items:center;gap:10px;
  font-family:"Pretendard Variable",Pretendard,"Noto Sans KR",sans-serif;text-decoration:none;word-break:keep-all;
  color:var(--i);background:var(--s);border:1px solid var(--l);box-shadow:0 10px 30px rgba(21,87,181,.14);transition:opacity .2s,border-color .2s}
:root[data-theme="dark"] #fb-tab,html.test-dark #fb-tab{--s:#12203c;--i:#eaf3ff;--b:#9fb4d4;--l:#2b4168;--a:#6cb8ff;box-shadow:0 10px 30px rgba(0,0,0,.4)}
#fb-tab:hover{border-color:var(--a)}
#fb-tab:focus-visible{outline:3px solid var(--a);outline-offset:2px}
#fb-tab .e{font-size:20px;line-height:1;flex:none}
#fb-tab b{display:block;font-weight:800;font-size:14.5px;line-height:1.3}
#fb-tab small{display:block;margin-top:2px;font-size:12px;line-height:1.4;color:var(--b)}
#fb-tab.fb-card{border-radius:18px;padding:12px 14px}
#fb-tab.fb-pill{right:14px;border-radius:999px;padding:10px 14px;gap:6px}
#fb-tab.fb-pill .e{font-size:16px}#fb-tab.fb-pill b{font-size:13.5px}#fb-tab.fb-pill small{display:none}
#fb-tab.fb-off{opacity:0;visibility:hidden;pointer-events:none}
@media (max-width:719px){#fb-tab.fb-pill{right:10px}#fb-tab.fb-pill .w{display:none}}
@media print{#fb-tab{display:none}}`;
  document.head.appendChild(st);

  const a = document.createElement("a");
  a.id = "fb-tab";
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener";
  a.setAttribute("aria-label", "제보·의견 보내기 (새 탭)");
  a.innerHTML = '<span class="e" aria-hidden="true">💬</span><span><b><span class="w">제보·</span>의견</b><small>오류나 바라는 점을 알려 주세요</small></span>';
  document.body.appendChild(a);

  const $ = (s) => document.querySelector(s);
  const wide = window.matchMedia("(min-width: 1300px)");
  const set = (el, k, v) => { if (el.style[k] !== v) el.style[k] = v; };
  const main = $("#panel-tests") ? null : $(".wrap");
  let footSeen = false, queued = false, watched = null, squeezed = null;

  // 오른쪽에 이미 따라다니는 칸 (화면 폭이 좁으면 본문 안에 있으니 position 으로 확인)
  function sidePanel() {
    for (const el of document.querySelectorAll(".rank, .me-card")) {
      if (el.getClientRects().length && getComputedStyle(el).position === "fixed") return el;
    }
    return null;
  }
  const playing = () => {
    const quiz = $("#screen-quiz");
    if (quiz) return !quiz.hidden;
    return !!$("#setup") && !!$("#board") && !document.body.classList.contains("phase-setup");
  };
  // 작은 버튼 밑에 시작 버튼·입력 칸·실험체 이름표가 있으면 비킨다 (스크롤하면 다시 나온다)
  function onControl() {
    const r = a.getBoundingClientRect(), my = r.top + r.height / 2, mx = r.left + r.width / 2;
    return [[r.left + 2, my], [r.right - 2, my], [mx, r.top + 2], [mx, r.bottom - 2], [r.left + 12, r.top + 6], [r.left + 12, r.bottom - 6]].some(([x, y]) =>
      document.elementsFromPoint(x, y).some((e) => e !== a && !a.contains(e) && e.closest("button, input, select, textarea, .start-btn, .tag")));
  }
  function release() {
    if (squeezed) { squeezed.style.maxHeight = ""; squeezed.style.visibility = ""; squeezed = null; }
  }

  function place() {
    queued = false;
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const half = Math.max(380, main ? main.offsetWidth / 2 : 380);
    const room = vw / 2 - half - EDGE * 2;
    const panel = wide.matches ? sidePanel() : null;
    const card = !!panel || (wide.matches && room >= 170);
    a.classList.toggle("fb-card", card);
    a.classList.toggle("fb-pill", !card);
    if (card) a.classList.remove("fb-off");

    if (card) {
      const r = panel && panel.getBoundingClientRect();
      set(a, "left", (r ? r.left : vw / 2 + half + EDGE) + "px");
      set(a, "width", (r ? r.width : Math.min(280, room)) + "px");
      const h = a.offsetHeight;
      if (!r) { release(); set(a, "top", "auto"); set(a, "bottom", EDGE + "px"); return; }
      // 칸이 길면 안에서 스크롤되게 줄여서, 칸과 버튼이 늘 한 화면에 같이 보이게
      const space = vh - r.top - EDGE - GAP - h;
      if (squeezed !== panel) release();
      squeezed = panel;
      set(panel, "maxHeight", Math.max(MIN_PANEL, Math.floor(space)) + "px");
      const fits = space >= MIN_PANEL;
      set(panel, "visibility", fits ? "" : "hidden"); // 칸이 아직 화면 아래로 벗어나 있을 때
      set(a, "bottom", "auto");
      set(a, "top", Math.round(fits ? panel.getBoundingClientRect().bottom + GAP : vh - EDGE - h) + "px");
      if (watched !== panel) {
        watched = panel;
        if (ro) ro.observe(panel);
        new MutationObserver(queue).observe(panel, { attributes: true, attributeFilter: ["style", "hidden"], childList: true });
      }
      return;
    }

    release();
    set(a, "left", "auto"); set(a, "width", "auto"); set(a, "top", "auto");
    const bar = $(".meter, .go-wrap");
    const b = bar && bar.getClientRects().length ? bar.getBoundingClientRect() : null;
    const onBar = b && b.top < vh && b.bottom > vh - 90;
    set(a, "bottom", (onBar ? Math.round(vh - b.top + 10) : 16) + "px");
    const covers = (vw - Math.min(vw, half * 2)) / 2 < a.offsetWidth + 14;
    a.classList.toggle("fb-off", (covers && (footSeen || playing())) || onControl());
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(place); } }

  const ro = "ResizeObserver" in window ? new ResizeObserver(queue) : null;
  if (ro) ro.observe(document.body);
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue);
  window.addEventListener("load", () => { queue(); setTimeout(queue, 1500); setTimeout(queue, 4000); }); // 메인 이름표가 자리 잡은 뒤 한 번 더
  // 단계가 바뀔 때(문제 풀이·대국 시작, 내 연구원 카드가 채워질 때)
  new MutationObserver(queue).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  document.querySelectorAll("#screen-quiz, #me-card").forEach((el) => new MutationObserver(queue).observe(el, { attributes: true, attributeFilter: ["hidden"], childList: el.id === "me-card" }));
  // 푸터에 같은 링크가 보이면 작은 버튼은 쉰다 (마지막 줄을 가리지 않게)
  const links = [...document.querySelectorAll('a[href*="feedback/index.html"]')].filter((l) => l !== a);
  const foot = links[links.length - 1];
  if (foot && "IntersectionObserver" in window) {
    new IntersectionObserver((es) => { footSeen = es[es.length - 1].isIntersecting; queue(); }).observe(foot);
  }
  place();
})();
