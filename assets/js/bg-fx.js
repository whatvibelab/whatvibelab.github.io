/* ==========================================================================
   bg-fx.js — 왓바랩 공용 배경 "떠다니는 분자" (dev.md #70 메인 → #79 전 페이지 공용)
   점이 가까우면 선으로 이어지고 마우스 쪽으로 살짝 끌려온다. <html data-theme="dark"> 면 밝은 하늘색.
   <canvas id="bg-fx"> 가 없으면 만들어 body 맨 앞에 넣는다. 움직임 줄이기 설정이면 멈춘 그림 한 장.
   메인·테스트 모음·도구(연말정산·상위 몇 % 등) 페이지는 tools/build-static.js 가 SEO 블록에
   <script defer src=".../bg-fx.js"> 를 자동으로 넣는다 → 새 페이지도 build-static 의 PAGES 에
   kind "tool" 로 등록하면 같은 배경이 나온다.
   ========================================================================== */
(() => {
  let cv = document.getElementById("bg-fx");
  if (!cv) {
    cv = document.createElement("canvas");
    cv.id = "bg-fx";
    cv.setAttribute("aria-hidden", "true");
    document.body.prepend(cv);
  }
  // 기본 위치(페이지 CSS가 따로 정하면 그쪽이 우선하도록 head 맨 앞에 넣는다)
  const st = document.createElement("style");
  st.textContent = "#bg-fx{position:fixed;inset:0;z-index:-1;width:100%;height:100%;pointer-events:none;display:block}";
  document.head.prepend(st);
  const ctx = cv.getContext && cv.getContext("2d");
  if (!ctx) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const root = document.documentElement;
  let W = 0, H = 0, P = [], raf = 0, ink = "29,111,220", aDot = 0.4, aLine = 0.22;
  const mouse = { x: -9999, y: -9999 };
  const theme = () => {
    const dark = root.dataset.theme === "dark";
    ink = dark ? "130,203,255" : "29,111,220"; aDot = dark ? 0.55 : 0.4; aLine = dark ? 0.28 : 0.22;
    if (reduce.matches) draw();
  };
  const size = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.max(24, Math.min(90, Math.round((W * H) / 17000)));
    while (P.length < n) P.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 0.25, vy: (Math.random() - 0.5) * 0.25, r: Math.random() * 1.8 + 1.2 });
    P.length = n;
    if (reduce.matches) draw();
  };
  const step = () => {
    for (const p of P) {
      const dx = mouse.x - p.x, dy = mouse.y - p.y, dm = Math.hypot(dx, dy);
      if (dm < 180 && dm > 1) { p.vx += (dx / dm) * 0.012; p.vy += (dy / dm) * 0.012; }
      p.vx *= 0.99; p.vy *= 0.99;
      if (Math.hypot(p.vx, p.vy) < 0.12) { p.vx += (Math.random() - 0.5) * 0.05; p.vy += (Math.random() - 0.5) * 0.05; }
      p.x += p.vx; p.y += p.vy;
      if (p.x < -20) p.x = W + 20; else if (p.x > W + 20) p.x = -20;
      if (p.y < -20) p.y = H + 20; else if (p.y > H + 20) p.y = -20;
    }
  };
  const draw = () => {
    ctx.clearRect(0, 0, W, H);
    const D = W < 600 ? 110 : 130;
    ctx.lineWidth = 1;
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const a = P[i], b = P[j], dx = a.x - b.x, dy = a.y - b.y;
      if (Math.abs(dx) > D || Math.abs(dy) > D) continue;
      const d = Math.hypot(dx, dy);
      if (d < D) { ctx.strokeStyle = `rgba(${ink},${(1 - d / D) * aLine})`; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }
    ctx.fillStyle = `rgba(${ink},${aDot})`;
    for (const p of P) { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); }
  };
  const loop = () => { step(); draw(); raf = requestAnimationFrame(loop); };
  const start = () => { cancelAnimationFrame(raf); if (reduce.matches) draw(); else raf = requestAnimationFrame(loop); };
  addEventListener("resize", size);
  addEventListener("pointermove", (e) => { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
  document.addEventListener("pointerleave", () => { mouse.x = mouse.y = -9999; });
  document.addEventListener("visibilitychange", () => { if (document.hidden) cancelAnimationFrame(raf); else start(); });
  new MutationObserver(theme).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  reduce.addEventListener && reduce.addEventListener("change", start);
  theme(); size(); start();
})();
