/* ==========================================================================
   analytics.js — GA4 로더 + 이벤트 헬퍼(window.track).
   ANALYTICS_CONFIG.gaId 가 비어 있으면 외부 요청 없이 track()이 아무 일도
   하지 않는다. 실제 사이트 주소(LIVE_HOSTS)가 아니면 gaId 가 있어도 똑같이 꺼진다
   — 로컬 확인용 접속이 방문 통계에 섞이지 않게(dev.md #99). 엔진(engine.js)은 항상 track()을 호출해도 안전하다.

   측정 이벤트 (marketing.md §8 KPI 용):
     test_start / test_complete / share_link / save_image / recommend_click
   내 연구원 (profile.js, dev.md #52):
     attendance / xp_gain / level_up / badge_earned / title_change / customize / profile_view
   ========================================================================== */

(function () {
  "use strict";

  const cfg = window.ANALYTICS_CONFIG || {};
  const LIVE_HOSTS = ["whatvibelab.com", "www.whatvibelab.com"];
  const enabled = LIVE_HOSTS.includes(location.hostname) && typeof cfg.gaId === "string" && /^G-[A-Z0-9]+$/i.test(cfg.gaId.trim());

  window.track = function (name, params) {
    if (!enabled || typeof window.gtag !== "function") return;
    try {
      window.gtag("event", name, params || {});
    } catch (e) {
      /* 분석 실패가 서비스 동작에 영향을 주면 안 됨 */
    }
  };

  if (!enabled) return;

  const id = cfg.gaId.trim();
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () {
    window.dataLayer.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", id);

  const s = document.createElement("script");
  s.async = true;
  s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(id);
  document.head.appendChild(s);
})();
