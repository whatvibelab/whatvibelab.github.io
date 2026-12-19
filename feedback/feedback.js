/* 의견함 화면 (planning/dev.md #102, 기획 planning/의견함_기획_2026-12-19.md)
 * 받는 곳 = 구글 시트에 붙은 스크립트. 주소(ENDPOINT)는 원래 공개되는 값이라 여기 둬도 된다.
 * 실제 사이트(LIVE)가 아니면 시트로 보내지 않고 화면만 흉내 낸다. 로컬에서 ?fail 을 붙이면 실패 화면을 볼 수 있다. */
(function () {
  "use strict";
  const ENDPOINT = "https://script.google.com/macros/s/AKfycbxNN3facBoGr7haIEgpTUFeg233DAFm55haWVql9udxK6MAmyunj_ICBoRMtm4gI1KP/exec";
  const LIVE = ["whatvibelab.com", "www.whatvibelab.com"].includes(location.hostname);
  const MIN = 5, MAX = 500, PER_DAY = 5, WAIT = 20000, LS = "wvl-feedback-day";
  const $ = (s) => document.querySelector(s);
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  const track = (name, p) => { if (typeof window.track === "function") window.track(name, p); };

  // ---------- 종류 ----------
  const KINDS = {
    bug: { name: "오류", ask: "무슨 일이 있었나요?", ph: "예: 오목에서 무르기를 눌러도 돌이 그대로예요. 무엇을 누른 다음 생겼는지 적어 주시면 빨리 찾을 수 있어요." },
    idea: { name: "제안", ask: "무엇이 있으면 좋을까요?", ph: "예: 테스트 결과를 친구와 나란히 비교해 보고 싶어요." },
    etc: { name: "기타", ask: "어떤 이야기인가요?", ph: "예: 이 테스트 재미있었어요. / 게임 랭킹 기록을 지우고 싶어요(닉네임과 게임 이름을 적어 주세요)." },
  };
  let kind = "bug";
  function setKind(k) {
    kind = k;
    document.querySelectorAll("#kinds button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.kind === k)));
    $("#ask").textContent = KINDS[k].ask;
    $("#text").placeholder = KINDS[k].ph;
  }

  // ---------- 어디에서 ----------
  const PLACES = [
    ["", "잘 모르겠어요 / 사이트 전체"],
    ["/", "메인"],
    ["/tests/", "테스트 모음"],
    ["/pose/", "AI 네컷 포즈 점수"],
    ["/games/", "게임 코너"],
    ["/games/janggi/", "게임 - 장기"],
    ["/games/chess/", "게임 - 체스"],
    ["/games/baduk/", "게임 - 바둑"],
    ["/games/omok/", "게임 - 오목"],
    ["/prompt/", "이미지 프롬프트"],
    ["/rarity/", "나는 상위 몇 %일까?"],
    ["/tax/", "연말정산 미리보기"],
    ["/archive.html", "연구 카드"],
  ];
  const place = $("#place");
  const cut = (p) => p.replace(/index\.html$/, "");
  const add = (box, v, t) => { const o = document.createElement("option"); o.value = v; o.textContent = t; box.appendChild(o); };
  PLACES.forEach(([v, t]) => add(place, v, t));
  const group = document.createElement("optgroup");
  group.label = "유형 테스트";
  (window.TESTS || []).filter((t) => t.status === "live").slice().reverse().forEach((t) => add(group, cut("/" + t.path), t.title));
  place.appendChild(group);
  // 들어온 페이지: 같은 사이트일 때만, 주소 뒤의 값(결과 등)은 떼고 쓴다.
  // 따라다니는 칸(fb-tab.js)은 새 탭이라 referrer 가 비는 브라우저가 있어 #from=/경로 로 넘긴다.
  let backUrl = "";
  try {
    const from = (location.hash.match(/^#from=(\/[\w\-./]*)$/) || [])[1];
    const r = new URL(from ? location.origin + from : document.referrer);
    if (r.origin === location.origin && cut(r.pathname) !== cut(location.pathname)) {
      backUrl = r.href;
      const p = cut(r.pathname);
      if ([...place.options].some((o) => o.value === p)) place.value = p;
    }
  } catch (e) {}

  // ---------- 같이 보내는 정보 ----------
  function device() {
    const ua = navigator.userAgent;
    const os = /Android/.test(ua) ? "안드로이드" : /iPhone|iPod/.test(ua) ? "아이폰" : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "아이패드" : /Windows/.test(ua) ? "윈도우" : /Macintosh/.test(ua) ? "맥" : /Linux/.test(ua) ? "리눅스" : "기타 기기";
    const pick = [
      [/KAKAOTALK\/?([\d]+)?/i, "카카오톡 안"], [/Instagram ([\d]+)/, "인스타그램 안"], [/NAVER\(inapp[^)]*\)/, "네이버 앱 안"],
      [/SamsungBrowser\/([\d]+)/, "삼성 인터넷"], [/Edg(?:A|iOS)?\/([\d]+)/, "엣지"], [/Whale\/([\d]+)/, "웨일"], [/(?:Firefox|FxiOS)\/([\d]+)/, "파이어폭스"],
      [/(?:Chrome|CriOS)\/([\d]+)/, "크롬"], [/Version\/([\d]+).*Safari/, "사파리"],
    ].map(([re, n]) => { const m = ua.match(re); return m ? (n + (m[1] ? " " + m[1] : "")) : null; }).find(Boolean) || "기타 브라우저";
    const dark = document.documentElement.dataset.theme === "dark" ? "다크" : "밝은 화면";
    return `${os} · ${pick} · 화면 ${innerWidth}×${innerHeight} · ${dark}`;
  }
  const showInfo = () => ($("#info-text").textContent = device());
  showInfo();
  addEventListener("resize", showInfo);

  // ---------- 쓰기 ----------
  const text = $("#text"), send = $("#send"), msg = $("#msg");
  const body = () => text.value.trim();
  function count() {
    $("#count").textContent = `${text.value.length}/${MAX}`;
    if (msg.dataset.kind === "short" && body().length >= MIN) say("");
  }
  text.addEventListener("input", count);
  function say(t, k) {
    msg.textContent = t;
    msg.hidden = !t;
    msg.dataset.kind = k || "";
    $("#retry").hidden = k !== "fail";
  }

  // ---------- 보내기 ----------
  const today = () => new Date().toLocaleDateString("sv-SE");
  const sentToday = () => { const [d, n] = (ls.get(LS) || "").split("|"); return d === today() ? Number(n) || 0 : 0; };
  const opened = Date.now();
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  let rid = newId(), busy = false; // 같은 글을 다시 보내도 시트에 한 번만 적히게 하는 번호

  async function post(data) {
    if (!LIVE) {
      await new Promise((r) => setTimeout(r, 500));
      console.info("[의견함 시험] 보내지 않음", data);
      return /[?&]fail\b/.test(location.search) ? { ok: false, why: "net" } : { ok: true };
    }
    if (!ENDPOINT) return { ok: false, why: "closed" };
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), WAIT);
    try {
      // 글자 그대로(text/plain) 보내야 구글 스크립트가 받을 수 있다
      const r = await fetch(ENDPOINT, { method: "POST", credentials: "omit", body: JSON.stringify(data), signal: ac.signal });
      return await r.json();
    } catch (e) {
      return { ok: false, why: "net" };
    } finally {
      clearTimeout(timer);
    }
  }
  const WHY = {
    full: "오늘은 의견이 너무 많이 들어와서 더 받지 못해요. 글을 복사해 두었다가 내일 다시 보내 주세요.",
    closed: "지금은 의견함이 잠시 쉬고 있어요. 글을 복사해 두었다가 나중에 다시 보내 주세요.",
    net: "보내지 못했어요. 쓴 글은 그대로 있으니 인터넷 연결을 확인하고 다시 보내 주세요.",
  };

  async function submit() {
    if (busy) return;
    const t = body();
    if (t.length < MIN) { say(`${MIN}글자 이상 적어 주세요.`, "short"); text.focus(); return; }
    if (sentToday() >= PER_DAY) { say(`하루에 ${PER_DAY}번까지 보낼 수 있어요. 내일 다시 들려주세요.`, "limit"); return; }
    busy = true;
    send.disabled = true;
    send.textContent = "보내는 중…";
    say("");
    // 열자마자 보낸 글은 자동 글로 보고 받지 않으므로, 빠른 사람은 3초를 채워서 보낸다
    await new Promise((r) => setTimeout(r, Math.max(0, 3200 - (Date.now() - opened))));
    const res = await post({
      id: rid, kind, place: place.value, text: t.slice(0, MAX),
      info: $("#info-on").checked ? device() : "", ms: Date.now() - opened, extra: $("#extra").value,
    });
    busy = false;
    send.disabled = false;
    send.textContent = "보내기";
    if (!res || !res.ok) { say(WHY[res && res.why] || WHY.net, "fail"); return; }
    ls.set(LS, today() + "|" + (sentToday() + 1));
    track("feedback_send", { kind }); // 글 내용은 통계로 보내지 않는다
    $("#write").hidden = true;
    $("#done").hidden = false;
    $("#done h2").focus();
    scrollTo(0, 0);
  }

  $("#kinds").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setKind(b.dataset.kind); });
  $("#form").addEventListener("submit", (e) => { e.preventDefault(); submit(); });
  $("#copy").addEventListener("click", async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(text.value); ok = true; } catch (e) {
      text.select();
      try { ok = document.execCommand("copy"); } catch (e2) {}
    }
    $("#copy").textContent = ok ? "복사했어요" : "글을 길게 눌러 복사해 주세요";
    setTimeout(() => ($("#copy").textContent = "글 복사"), 2000);
  });
  $("#again").addEventListener("click", () => {
    rid = newId();
    text.value = "";
    count();
    $("#done").hidden = true;
    $("#write").hidden = false;
    text.focus();
  });
  if (backUrl) { const b = $("#go-back"); b.href = backUrl; b.textContent = "보던 화면으로 돌아가기"; }

  // ---------- 낮/밤 ----------
  const tb = $("#theme-btn");
  const syncTb = () => (tb.textContent = document.documentElement.dataset.theme === "dark" ? "☀️" : "🌙");
  syncTb();
  tb.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    ls.set("wvl-theme", next);
    syncTb();
    showInfo();
  });

  if (!LIVE) $("#local-note").hidden = false;
  setKind("bug");
  count();
  track("feedback_open", { from: place.value || "none" });
})();
