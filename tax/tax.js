/* 연말정산 미리보기 — 계산과 화면 동작. 2026년 귀속 기준, 해마다 수치 갱신(planning/dev.md #69) */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const MAN = 10000;

  // ================= 2026년 귀속 세법 (단순화) =================
  const LAW = {
    year: 2026,
    np: 0.0475, npCapMonthly: 6370000,       // 국민연금 근로자 몫, 기준소득월액 상한(대략)
    hi: 0.03595, ltc: 0.1314, ei: 0.009,     // 건강보험, 장기요양(건보료 대비), 고용보험
    person: 1500000, elder: 1000000,
    stdCredit: 130000,
  };
  // 12월 31일까지 = "올해 안에 더 넣기" 시즌, 1월부터 = 정산 시즌. 페이지 글자(HTML)는 1월 문구가 기본이고 12월에만 아래에서 바꾼다(dev.md #110)
  const IN_YEAR = new Date() <= new Date(LAW.year, 11, 31, 23, 59, 59);
  const earnedDeduction = (g) => {
    let d;
    if (g <= 5e6) d = g * 0.7;
    else if (g <= 15e6) d = 3.5e6 + (g - 5e6) * 0.4;
    else if (g <= 45e6) d = 7.5e6 + (g - 15e6) * 0.15;
    else if (g <= 1e8) d = 12e6 + (g - 45e6) * 0.05;
    else d = 14.75e6 + (g - 1e8) * 0.02;
    return Math.min(d, 2e7);
  };
  const BR = [[14e6, 0.06, 0], [50e6, 0.15, 1.26e6], [88e6, 0.24, 5.76e6], [150e6, 0.35, 15.44e6], [300e6, 0.38, 19.94e6], [500e6, 0.40, 25.94e6], [1e9, 0.42, 35.94e6], [Infinity, 0.45, 65.94e6]];
  const incomeTax = (base) => { if (base <= 0) return 0; for (const [up, r, k] of BR) if (base <= up) return base * r - k; return 0; };
  const marginal = (base) => { for (const [up, r] of BR) if (base <= up) return r; return 0.45; };
  const earnedCredit = (tax, g) => {
    let c = tax <= 1.3e6 ? tax * 0.55 : 715000 + (tax - 1.3e6) * 0.3;
    let lim;
    if (g <= 33e6) lim = 740000;
    else if (g <= 70e6) lim = Math.max(660000, 740000 - (g - 33e6) * 0.008);
    else if (g <= 120e6) lim = Math.max(500000, 660000 - (g - 70e6) * 0.5);
    else lim = Math.max(200000, 500000 - (g - 120e6) * 0.5);
    return Math.min(c, lim);
  };
  const childCredit = (n) => (n <= 0 ? 0 : n === 1 ? 250000 : n === 2 ? 550000 : 550000 + (n - 2) * 400000);

  // 신용카드 등 소득공제
  function cardDeduction(x) {
    const g = x.salary, low = g <= 70e6;
    const C = x.credit, K = low ? x.culture : 0, D = x.debit + (low ? 0 : x.culture), P = x.transit;
    const total = C + D + K + P, thr = g * 0.25;
    let ded = 0, addSrc = 0; // addSrc = 전통시장·대중교통·문화 몫(추가한도용)
    if (total > thr) {
      if (thr <= C) { ded = (C - thr) * 0.15 + D * 0.3 + K * 0.3 + P * 0.4; addSrc = K * 0.3 + P * 0.4; }
      else if (thr <= C + D) { ded = (C + D - thr) * 0.3 + K * 0.3 + P * 0.4; addSrc = K * 0.3 + P * 0.4; }
      else if (thr <= C + D + K) { ded = (C + D + K - thr) * 0.3 + P * 0.4; addSrc = (C + D + K - thr) * 0.3 + P * 0.4; }
      else { ded = (total - thr) * 0.4; addSrc = ded; }
    }
    const kids = x.kidsOld + x.kidsYoung;
    const baseLim = (low ? 3e6 : 2.5e6) + Math.min(kids, 2) * (low ? 5e5 : 2.5e5);
    const addLim = low ? 3e6 : 2e6;
    const basic = Math.min(ded, baseLim);
    const extra = Math.min(Math.max(0, ded - baseLim), addSrc, addLim);
    return { ded: basic + extra, raw: ded, thr, total, baseLim, addLim, full: ded >= baseLim && (ded - baseLim >= Math.min(addSrc, addLim)) };
  }

  // 결정세액 계산 (route A: 특별공제 받기, route B: 표준세액공제) — 낮은 쪽
  function compute(x) {
    const g = x.salary;
    const ed = earnedDeduction(g), ei = g - ed;
    const people = 1 + x.spouse + x.kidsOld + x.kidsYoung + x.parents;
    const personal = people * LAW.person + Math.min(x.elders, x.parents) * LAW.elder;
    const np = Math.min(g, LAW.npCapMonthly * 12) * LAW.np;
    const hiAmt = g * LAW.hi, social = hiAmt + hiAmt * LAW.ltc + g * LAW.ei;
    const nohome = x.home === "nohome";
    const sub = nohome && g <= 70e6 ? Math.min(x.sub, 3e6) * 0.4 : 0;
    const card = cardDeduction(x);

    const credits = (special) => {
      const out = {};
      out.child = childCredit(x.kidsOld) + [0, 300000, 500000, 700000][x.birth || 0];
      const pRate = g <= 55e6 ? 0.15 : 0.12;
      out.pension = (Math.min(Math.min(x.pension, 6e6) + x.irp, 9e6)) * pRate;
      const h = x.hometown;
      out.hometown = Math.min(h, 1e5) * (100 / 110) + Math.min(Math.max(h - 1e5, 0), 1e5) * 0.4 + Math.min(Math.max(h - 2e5, 0), 19.8e6) * 0.15;
      out.married = x.married ? 500000 : 0;
      if (special) {
        out.ins = Math.min(x.ins, 1e6) * 0.12;
        out.medical = Math.max(0, x.medical - g * 0.03) * 0.15;
        out.edu = x.edu * 0.15;
        out.donate = Math.min(x.donate, 1e7) * 0.15 + Math.max(0, x.donate - 1e7) * 0.3;
        out.rent = (nohome || (x.home === "none" && x.rent > 0)) && g <= 80e6 ? Math.min(x.rent * 12, 1e7) * (g <= 55e6 ? 0.17 : 0.15) : 0;
      } else out.std = LAW.stdCredit;
      return out;
    };
    const route = (special) => {
      const dedTotal = personal + np + (special ? social : 0) + sub + card.ded;
      const base = Math.max(0, ei - dedTotal);
      const calc = incomeTax(base);
      const ec = earnedCredit(calc, g);
      const cr = credits(special);
      const crSum = Object.values(cr).reduce((a, b) => a + b, 0);
      const decided = Math.max(0, calc - ec - crSum);
      return { special, base, calc, ec, cr, crSum, decided, dedTotal };
    };
    const A = route(true), B = route(false);
    const best = B.decided < A.decided ? B : A;
    return { g, ed, ei, personal, np, social, sub, card, ...best, rate: marginal(best.base) };
  }

  // 이미 낸 세금(원천징수) 추정 — 간이세액표와 비슷하게: 인적·4대보험·근로·자녀 공제만
  function estWithheld(x) {
    const g = x.salary;
    const ei = g - earnedDeduction(g);
    const people = 1 + x.spouse + x.kidsOld + x.kidsYoung + x.parents;
    const hiAmt = g * LAW.hi;
    const ded = people * LAW.person + Math.min(g, LAW.npCapMonthly * 12) * LAW.np + hiAmt + hiAmt * LAW.ltc + g * LAW.ei;
    const calc = incomeTax(Math.max(0, ei - ded));
    return Math.max(0, calc - earnedCredit(calc, g) - childCredit(x.kidsOld));
  }

  // ================= 입력 =================
  const st = { spouse: 0, kidsOld: 0, kidsYoung: 0, parents: 0, elders: 0, home: "none", married: 0, birth: 0 };
  const num = (s) => { const v = parseFloat(String(s || "").replace(/[^\d.]/g, "")); return isFinite(v) ? v : 0; };
  const fmtInput = (el) => {
    const raw = el.value.replace(/[^\d]/g, "");
    el.value = raw ? Number(raw).toLocaleString("ko-KR") : "";
  };
  $$(".money input").forEach((el) => el.addEventListener("input", () => { fmtInput(el); syncGo(); }));
  $$("[data-fill]").forEach((box) => box.addEventListener("click", (e) => {
    const b = e.target.closest(".chip"); if (!b) return;
    const inp = document.getElementById(box.dataset.fill); inp.value = Number(b.dataset.v).toLocaleString("ko-KR");
    $$(".chip", box).forEach((c) => c.setAttribute("aria-pressed", c === b)); syncGo();
  }));
  $$("[data-pick]").forEach((box) => box.addEventListener("click", (e) => {
    const b = e.target.closest(".chip"); if (!b) return;
    const k = box.dataset.pick, v = b.dataset.v;
    st[k] = k === "home" ? v : Number(v);
    $$(".chip", box).forEach((c) => c.setAttribute("aria-pressed", c === b));
  }));
  $$("[data-step]").forEach((box) => box.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const k = box.dataset.step;
    st[k] = Math.max(0, Math.min(9, st[k] + Number(b.dataset.d)));
    if (k === "parents" && st.elders > st.parents) { st.elders = st.parents; $("[data-step=elders] output").textContent = st.elders + "명"; }
    if (k === "elders" && st.elders > st.parents) st.elders = st.parents;
    $("output", box).textContent = st[k] + "명";
  }));
  $("#salary").addEventListener("input", () => $$("[data-fill=salary] .chip").forEach((c) => c.setAttribute("aria-pressed", "false")));

  // ---------- 간단 입력 (버튼) → 정확 입력칸에 값 채우기 ----------
  // 값 단위: 만 원. per = "m"(한 달) / "y"(1년). 버튼을 누르면 해당 정확 입력칸(1년 합계)을 채워 둠.
  const SIMPLE = [
    { grp: "카드·현금" },
    { id: "cardM", t: "한 달 카드값은 대략?", opt: "교통비·장보기·쇼핑 다 합쳐서", per: "m",
      ch: [[0, "거의 안 써요"], [50, "50만"], [100, "100만"], [150, "150만"], [200, "200만"], [300, "300만"], [400, "400만 이상"]] },
    { id: "cardMix", t: "주로 쓰는 건?", ch: [[0.85, "신용카드"], [0.5, "반반"], [0.15, "체크카드·현금영수증"]], def: 0.5,
      note: "체크카드·현금영수증이 신용카드보다 공제율이 2배예요." },
    { grp: "노후 준비·집" },
    { id: "rentM", t: "월세", opt: "없으면 비워 두세요", per: "rent", field: "rent", input: true },
    { id: "pensionM", t: "연금저축에 매달 넣는 돈", per: "m", field: "pension", input: true,
      note: `한 번에 몰아 넣은 돈이 있으면 위의 '카드사 앱·홈택스 금액 그대로 넣기'에서 ${LAW.year}년 합계로 넣어 주세요.` },
    { id: "irpM", t: "IRP(개인형 퇴직연금)에 매달 넣는 돈", opt: "회사가 넣어 주는 돈 말고", per: "m", field: "irp", input: true },
    { id: "subM", t: "주택청약 통장에 매달 넣는 돈", per: "m", field: "sub", input: true },
    { grp: "병원·교육·보험·기부" },
    { id: "medicalY", t: `${LAW.year}년 병원비·약값`, opt: "가족 것 포함 · 안경도", per: "y", field: "medical", ch: [[0, "거의 없음"], [50, "50만 정도"], [100, "100만 정도"], [200, "200만 정도"], [500, "500만 이상"]] },
    { id: "eduY", t: `${LAW.year}년 교육비`, opt: "본인 학비·자녀 학비·미취학 학원비", per: "y", field: "edu", ch: [[0, "없음"], [100, "100만"], [300, "300만"], [600, "600만"], [1000, "1천만 이상"]] },
    { id: "insM", t: "보장성 보험료 한 달", opt: "실손·자동차·종신 등", per: "m", field: "ins", ch: [[0, "없음"], [3, "3만"], [5, "5만"], [10, "10만 이상"]] },
    { id: "donateM", t: "기부 한 달", opt: "교회 헌금·후원 단체 등", per: "m", field: "donate", ch: [[0, "없음"], [1, "1만"], [3, "3만"], [10, "10만"], [30, "30만 이상"]] },
    { id: "hometownY", t: `${LAW.year}년 고향사랑기부`, per: "y", field: "hometown", ch: [[0, "안 했어요"], [10, "10만"], [20, "20만"], [50, "50만 이상"]] },
  ];
  const sv = { cardMix: 0.5 };
  const unitOf = (q) => (q.per === "y" ? "만 원/년" : "만 원/월");
  const moneyBox = (q, hidden) => `<div class="money${hidden ? " custom" : ""}"${hidden ? " hidden" : ""}><input data-si="${q.id}" inputmode="numeric" placeholder="${hidden ? "금액" : "0"}" autocomplete="off" /><span class="unit">${unitOf(q)}</span></div>`;
  $("#simple-qs").innerHTML = SIMPLE.map((q) => q.grp ? `<div class="grp">${q.grp}</div>` :
    `<div class="q"><div class="q-title">${q.t}${q.opt ? ` <span class="q-opt">${q.opt}</span>` : ""}</div>
      ${q.input ? moneyBox(q, false) :
        `<div class="chips" data-sc="${q.id}">${q.ch.map(([v, l]) => `<button class="chip" type="button" data-v="${v}" aria-pressed="${q.def === v}">${l}</button>`).join("")}${q.per ? `<button class="chip chip-own" type="button" data-v="custom" aria-pressed="false">✏️ 직접 입력할게요</button>` : ""}</div>${q.per ? moneyBox(q, true) : ""}`}
      ${q.note ? `<div class="q-note">${q.note}</div>` : ""}</div>`).join("");
  const setM = (field, manwon) => { const el = $(`[data-m="${field}"]`); el.value = manwon ? Math.round(manwon).toLocaleString("ko-KR") : ""; };
  function writeSimple(id) {
    if (id === "cardM" || id === "cardMix") {
      if (sv.cardM === undefined) return;
      const y = sv.cardM * 12;
      setM("credit", y * sv.cardMix); setM("debit", y * (1 - sv.cardMix)); setM("transit", 0); setM("culture", 0);
      $("#nine").checked = false;
      return;
    }
    const q = SIMPLE.find((x) => x.id === id);
    setM(q.field, q.per === "m" ? sv[id] * 12 : sv[id]);
  }
  $("#simple-qs").addEventListener("click", (e) => {
    const b = e.target.closest(".chip"); if (!b) return;
    const box = b.parentElement, id = box.dataset.sc;
    $$(".chip", box).forEach((c) => c.setAttribute("aria-pressed", c === b));
    const own = box.nextElementSibling && box.nextElementSibling.classList.contains("custom") ? box.nextElementSibling : null;
    if (b.dataset.v === "custom") {
      own.hidden = false; const inp = $("input", own); inp.focus();
      if (inp.value) { sv[id] = num(inp.value); writeSimple(id); } else delete sv[id];
      return;
    }
    if (own) own.hidden = true;
    sv[id] = Number(b.dataset.v);
    writeSimple(id);
  });
  // 입력칸(월세·연금 등, 그리고 '직접 입력할게요')
  $("#simple-qs").addEventListener("input", (e) => {
    const el = e.target.closest("[data-si]"); if (!el) return;
    fmtInput(el);
    const id = el.dataset.si;
    if (el.value === "") {
      delete sv[id];
      const q = SIMPLE.find((x) => x.id === id);
      if (q.field) setM(q.field, 0); else if (id === "cardM") { setM("credit", 0); setM("debit", 0); }
      return;
    }
    sv[id] = num(el.value); writeSimple(id);
  });
  // 정확 입력칸을 직접 고치면 해당 버튼 선택은 풀어 줌(값이 달라질 수 있으니)
  const FIELD_TO_SC = { credit: "cardM", debit: "cardM", pension: "pensionM", irp: "irpM", rent: "rentM", sub: "subM", medical: "medicalY", edu: "eduY", ins: "insM", donate: "donateM", hometown: "hometownY" };
  $$("[data-m]").forEach((el) => el.addEventListener("input", () => {
    const id = FIELD_TO_SC[el.dataset.m]; if (!id) return;
    delete sv[id]; $$(`[data-sc="${id}"] .chip`).forEach((c) => c.setAttribute("aria-pressed", "false"));
    const si = $(`[data-si="${id}"]`); if (si) si.value = "";
    const own = si && si.closest(".custom"); if (own) own.hidden = true;
  }));
  $("#mode-btn").addEventListener("click", () => {
    const card = $("#spend"), toExact = card.classList.contains("mode-simple");
    card.classList.toggle("mode-simple", !toExact); card.classList.toggle("mode-exact", toExact);
    $("#mode-btn").textContent = toExact ? "👆 간단히 고르기로 돌아가기" : "📋 카드사 앱·홈택스 금액 그대로 넣기";
  });

  function readInput() {
    const m = {}; $$("[data-m]").forEach((el) => (m[el.dataset.m] = num(el.value) * MAN));
    if ($("#nine").checked) for (const k of ["credit", "debit", "transit", "culture"]) m[k] = (m[k] * 12) / 9;
    return {
      salary: num($("#salary").value) * MAN, mtax: num($("#mtax").value),
      ...st, ...m, rent: m.rent, // 월세는 월 금액
    };
  }
  function syncGo() {
    const g = num($("#salary").value);
    const go = $("#go");
    go.disabled = !(g >= 500);
    go.textContent = g >= 500 ? "🧮 내 환급 미리 보기" : g > 0 ? "연봉을 만 원 단위로 넣어 주세요 (예: 4,500)" : "연봉을 넣으면 계산할 수 있어요";
  }

  // ================= D-day =================
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const end = new Date(LAW.year, 11, 31);
  const dleft = Math.round((end - today) / 864e5);
  const ddayEl = $("#dday");
  if (dleft >= 0) {
    ddayEl.innerHTML = `<b>D-${dleft === 0 ? "DAY" : dleft}</b><p>올해 공제는 <b>12월 31일</b>까지 쓴 돈·넣은 돈으로 정해져요. 지금 확인하면 아직 바꿀 수 있어요.</p>`;
    $("#dpill").textContent = dleft === 0 ? "D-DAY" : "D-" + dleft;
  } else {
    ddayEl.innerHTML = `<b>정산 시즌</b><p>${LAW.year}년분 연말정산 때예요. 홈택스 간소화 자료는 1월 15일부터 내려받을 수 있어요.</p>`;
    $("#dpill").textContent = "지난 해";
  }
  if (IN_YEAR) {   // 12월: 올해 안에 할 일 중심 문구로
    $("#hero-h").innerHTML = '12월에 미리 보는<br /><span class="hl">내 연말정산</span>';
    $("#hero-lead").innerHTML = '연봉과 올해 쓴 돈을 <b>대략</b> 넣으면 예상 환급액과,<br />12월 31일 전에 하면 <b>환급이 늘어나는 것</b>을 알려 드려요.';
    $("#exact-sub").innerHTML = "1월~12월 <b>1년치 예상</b>을 넣어 주세요. 카드사 앱의 '연말정산 예상'·'소득공제 사용액' 메뉴나 홈택스 '연말정산 미리보기'(1~9월 카드 사용액)를 보면 쉬워요.";
    $("#married-opt").textContent = `${LAW.year}년에 했거나 할 예정`;
    $("#tl").insertAdjacentHTML("afterbegin", `<li><b>12월 31일 (${"일월화수목금토"[end.getDay()]})</b><span>연금저축·IRP 납입, 기부, 카드 사용, 혼인신고 등 올해 공제의 마감. 은행·증권사는 31일보다 일찍 마감하기도 하니 며칠 여유를 두세요.</span></li>`);
    $("#acts-wrap").hidden = false;
  }

  // ================= 결과 =================
  const won = (v) => {
    const a = Math.abs(v);
    if (a < 1e4) return Math.round(a / 1000) * 1000 === 0 ? "0원" : Math.round(a / 1000) + "천 원";
    return Math.round(a / 1e4).toLocaleString("ko-KR") + "만 원";
  };
  const man = (v) => Math.round(v / 1e4).toLocaleString("ko-KR") + "만";
  let X = null, R = null, W = null, extra = {}, BASE = 0, countTok = 0;
  const kindOf = (v) => (Math.abs(v) < 3e4 ? "mixed" : v > 0 ? "plus" : "minus");
  const amtHtml = (v) => (kindOf(v) === "mixed" ? "거의 0원" : "<small>약</small>" + won(v));
  // 큰 카드 숫자·라벨 (live = 슬라이더 반영 값, count = 0부터 차오르기)
  function paintBig(v, live, count) {
    const big = $("#big"), kind = kindOf(v);
    big.classList.toggle("minus", kind === "minus"); big.classList.toggle("mixed", kind === "mixed");
    const lab = kind === "mixed" ? "환급·추가 납부" : kind === "plus" ? "이만큼 돌려받아요 🎉" : "이만큼 더 내야 해요";
    $("#big-k").textContent = !IN_YEAR ? "지금 넣은 대로면 2월 월급에" : live ? "🎯 아래에서 고른 대로 하면 내년 2월에" : "지금 이대로면 내년 2월에";
    $("#big-v").innerHTML = `<span class="big-lab">${lab}</span><span class="big-num" id="big-num">${amtHtml(v)}</span>`;
    const tok = ++countTok;
    if (count && kind !== "mixed" && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const el = $("#big-num"), target = Math.abs(v), t0 = performance.now();
      const tick = (t) => {
        if (tok !== countTok) return; // 그사이 슬라이더가 움직였으면 멈춤
        const k = Math.min(1, (t - t0) / 900), e = 1 - Math.pow(1 - k, 3);
        el.innerHTML = "<small>약</small>" + won(Math.max(1e4, target * e));
        if (k < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    } else if (live) {
      const el = $("#big-num"); el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump");
    }
  }

  function refundOf(x) { return (W.mid - compute(x).decided) * 1.1; }
  function withExtra(x, ex) {
    const y = { ...x };
    for (const k in ex) y[k] = (y[k] || 0) + ex[k];
    return y;
  }

  function render() {
    X = readInput();
    R = compute(X);
    const est = !(X.mtax > 0);
    const wMid = est ? estWithheld(X) : X.mtax * 12;
    const spread = est ? 0.12 : 0.03;
    W = { mid: wMid, lo: wMid * (1 - spread), hi: wMid * (1 + spread), est };
    const dLo = R.decided * 0.95, dHi = R.decided * 1.05;
    const lo = (W.lo - dHi) * 1.1, hi = (W.hi - dLo) * 1.1, mid = (W.mid - R.decided) * 1.1;

    // 큰 숫자는 가운데 값 하나, 범위는 작은 글씨로 (간단하게 보이도록)
    BASE = mid;
    const big = $("#big");
    big.style.animation = "none"; void big.offsetWidth; big.style.animation = "";
    paintBig(mid, false, true);
    const rng = lo >= 0 ? `환급 ${won(lo)} ~ ${won(hi)}` : hi <= 0 ? `추가 납부 ${won(hi)} ~ ${won(lo)}` : `추가 납부 ${won(lo)} ~ 환급 ${won(hi)}`;
    $("#big-s").innerHTML = `실제로는 <b>${rng}</b> 사이일 가능성이 커요${W.est ? " — 이미 낸 세금을 연봉으로 추정해서 폭이 넓어요" : ""}.<br>낼 세금 약 ${won(R.decided * 1.1)} · 이미 낸 세금 약 ${won(W.mid * 1.1)} (지방소득세 포함)`;
    $("#big-tags").innerHTML = [`내 세율 구간 ${Math.round(R.rate * 100)}%`, R.special ? "특별공제 적용" : "표준세액공제(13만 원) 적용", R.card.total > R.card.thr ? "카드 공제 받는 중" : "카드 공제 문턱 아래"].map((t) => `<span>${t}</span>`).join("");

    // 빠진 입력 안내
    const miss = [];
    if (W.est) miss.push("매달 떼는 소득세 — 넣으면 범위가 훨씬 좁아져요");
    if (!X.credit && !X.debit && !X.transit && sv.cardM === undefined) miss.push("한 달 카드값 — 대부분의 직장인이 받는 공제예요");
    if (!X.pension && !X.irp && sv.pensionM === undefined && sv.irpM === undefined) miss.push("연금저축·IRP — 안 고르면 0으로 계산했어요");
    $("#nudge").innerHTML = miss.length ? `<div class="nudge"><b>✍️ 더 넣으면 정확해져요</b><ul>${miss.map((m) => `<li>${m}</li>`).join("")}</ul><button type="button" id="nudge-btn">입력 더 하기 →</button></div>` : "";
    const nb = $("#nudge-btn"); if (nb) nb.addEventListener("click", backToForm);

    extra = {};
    renderActs();
    renderCheck();
    renderCalc();
    updateAfter();
  }

  // ---------- 올해 안에 할 일 ----------
  function gainFor(ex) { return (R.decided - compute(withExtra(X, ex)).decided) * 1.1; }
  function slider({ key, field, max, step, unit = "만 원", quick = [] }) {
    return `<div class="sl"><div class="sl-row"><span>더 넣을 금액</span><b><span data-slv="${key}">0</span>${unit}</b></div>
      <input type="range" min="0" max="${max / MAN}" step="${step / MAN}" value="0" data-sl="${key}" data-field="${field}" aria-label="더 넣을 금액">
      <div class="sl-ends"><span>0</span><span>${(max / MAN).toLocaleString("ko-KR")}${unit}</span></div>
      ${quick.length ? `<div class="sl-quick">${quick.map(([l, v]) => `<button type="button" data-q="${key}" data-v="${v / MAN}">${l}</button>`).join("")}</div>` : ""}</div>`;
  }
  function renderActs() {
    const x = X, g = x.salary, acts = [];
    const taxLeft = R.decided;
    const zeroTax = taxLeft < 1e4;

    // 1) 연금저축·IRP
    const used = Math.min(x.pension, 6e6) + x.irp;
    const room = Math.max(0, 9e6 - used);
    const pRate = g <= 55e6 ? 16.5 : 13.2;
    if (room > 0) {
      const full = gainFor({ irp: room });
      acts.push({
        score: full, ic: "🏦", key: "pension",
        t: "연금저축·IRP 더 넣기",
        d: `세액공제 한도 900만 원 중 <b>${man(room)} 원</b>이 남았어요. 넣은 돈의 <b>${pRate}%</b>를 세금에서 빼 줘요(연금저축 단독은 600만 원까지, 나머지는 IRP로).`,
        gain: full, gainLabel: "남은 한도 다 채우면",
        body: slider({ key: "pension", field: "irp", max: room, step: 1e5, quick: [["+100만", 1e6], ["+300만", 3e6], ["한도 끝까지", room]].filter((q) => q[1] <= room) }) +
          `<div class="warn">55세 전에 꺼내면 공제받은 세금을 다시 내야 해요. 당장 쓸 일이 없는 돈만 넣으세요. 31일 전에 마감하는 곳도 있어요.</div>`,
      });
    } else acts.push({ score: -1, ic: "🏦", t: "연금저축·IRP", d: "세액공제 한도 900만 원을 이미 다 채웠어요. 👍", gain: 0, done: true });

    // 2) 고향사랑기부
    const hLeft = Math.max(0, 2e5 - x.hometown);
    if (hLeft > 0) {
      const gH = gainFor({ hometown: hLeft });
      acts.push({
        score: gH + hLeft * 0.3 * 0.5, ic: "🏡", key: "hometown",
        t: "고향사랑기부 20만 원 채우기",
        d: `10만 원까지는 <b>전액</b>, 10만~20만 원은 <b>44%</b>(올해 새로 늘었어요)를 세금에서 빼 줘요. 기부액의 30%만큼 지역 <b>답례품</b>도 받아요. 지금 사는 곳이 아닌 지자체에, '고향사랑e음' 등에서.`,
        gain: gH, gainLabel: `20만 원 채우면 · 답례품 별도`,
        body: slider({ key: "hometown", field: "hometown", max: Math.max(hLeft, 5e5), step: 1e4, quick: [["10만", 1e5], ["20만까지", hLeft]].filter((q) => q[1] <= Math.max(hLeft, 5e5)) }),
      });
    }

    // 3) 일반 기부
    {
      const g100 = gainFor({ donate: 1e6 });
      acts.push({
        score: g100 * 0.6, ic: "💝", key: "donate",
        t: "연말 기부",
        d: `기부금의 <b>16.5%</b>(1천만 원 넘는 부분은 33%)를 세금에서 빼 줘요. 영수증이 홈택스에 올라오는 단체인지 확인하세요.`,
        gain: g100, gainLabel: "100만 원 기부하면",
        body: slider({ key: "donate", field: "donate", max: 3e6, step: 1e5 }),
      });
    }

    // 4) 카드 쓰는 방식
    {
      const c = R.card;
      let d, gain = 0, gl = "";
      if (c.total <= c.thr) {
        const gap = c.thr - c.total;
        gain = gainFor({ debit: gap + 1e6 }) ;
        d = `카드 공제는 연봉의 25%(<b>${man(c.thr)} 원</b>)를 넘게 쓴 부분부터예요. 지금 <b>${man(gap)} 원</b> 모자라서 공제가 0이에요. 그래도 공제받으려고 일부러 쓰는 건 손해예요 — 어차피 쓸 돈만 체크카드·현금영수증으로.`;
        gl = "문턱 넘겨 100만 원 더 쓰면";
      } else if (c.full) {
        d = `카드 공제 한도를 <b>다 채웠어요</b>. 남은 기간 더 써도 공제는 늘지 않아요. 💸 이제는 아끼는 게 이득!`;
      } else {
        const mv = Math.min(x.credit, 1e6);
        const gMove = mv > 0 ? gainFor({ credit: -mv, debit: mv }) : 0;
        gain = gainFor({ debit: 1e6 });
        d = `문턱(${man(c.thr)} 원)은 넘었어요. 이제부터는 <b>체크카드·현금영수증(30%)</b>이 신용카드(15%)보다 2배, <b>대중교통·전통시장(40%)</b>은 더 유리해요.` + (gMove > 0 ? ` 12월 신용카드 100만 원을 체크카드로 바꾸면 <b>+${won(gMove)}</b>.` : "");
        gl = "체크카드로 100만 원 쓰면";
      }
      acts.push({ score: gain * 0.5, ic: "💳", t: "남은 기간 카드 쓰는 법", d, gain, gainLabel: gl, info: true });
    }

    // 5) 주택청약
    if (x.home !== "other" && g <= 70e6 && x.sub < 3e6) {
      const left = 3e6 - x.sub;
      const gs = x.home === "nohome" ? gainFor({ sub: left }) : 0;
      acts.push({
        score: x.home === "nohome" ? gs : 1, ic: "🏠", key: x.home === "nohome" ? "sub" : null,
        t: "주택청약 통장 채우기",
        d: `무주택 세대주(또는 그 배우자)이고 연봉 7천만 원 이하면, 올해 넣은 돈 300만 원까지의 <b>40%</b>를 소득에서 빼 줘요. 은행에 '무주택 확인서'를 내야 해요.` + (x.home === "nohome" ? "" : " <b>(위에서 '무주택 세대주'를 고르면 금액을 계산해 드려요)</b>"),
        gain: gs, gainLabel: x.home === "nohome" ? `${man(left)} 원 채우면` : "",
        body: x.home === "nohome" ? slider({ key: "sub", field: "sub", max: left, step: 1e5 }) : "",
      });
    }

    // 6) 의료비
    {
      const thr = g * 0.03;
      let d, gain = 0, gl = "";
      if (x.medical <= thr) {
        d = `의료비는 연봉의 3%(<b>${man(thr)} 원</b>)를 넘은 부분만 공제돼요. 지금 ${man(x.medical)} 원이라 <b>${man(thr - x.medical)} 원</b> 더 써야 시작돼요. 미뤄 둔 치료가 있다면 올해 안에 몰아서 하는 게 유리할 수 있어요.`;
      } else {
        gain = gainFor({ medical: 1e6 });
        d = `이미 문턱(연봉의 3%)을 넘었어요. 미뤄 둔 치과·안경(1인 50만 원까지)·검진을 <b>올해 안에</b> 결제하면 15%를 더 공제받아요.`;
        gl = "100만 원 더 쓰면";
      }
      acts.push({ score: gain * 0.4, ic: "🏥", t: "의료비 올해 안에 결제", d, gain, gainLabel: gl, info: true });
    }

    // 7) 혼인신고
    if (!x.married) {
      const gm = gainFor({ married: 1 });
      acts.push({
        score: 0.5, ic: "💍", t: "결혼을 앞두고 있다면 — 올해 안에 혼인신고",
        d: `2026년 12월 31일까지 혼인신고를 하면 <b>한 사람당 50만 원</b>(부부 최대 100만 원) 세액공제. 2026년 혼인신고분이 <b>마지막</b>이에요(평생 1번).`,
        gain: gm, gainLabel: "내 몫", info: true,
      });
    }

    acts.sort((a, b) => b.score - a.score);
    // 연금 한도 + 고향사랑 20만 원을 채우면 늘어나는 환급(기부처럼 나가기만 하는 돈은 뺌)
    const combo = gainFor({ irp: room, hometown: hLeft });
    const sumBox = !zeroTax && combo >= 1e4 ? `<div class="sum-box"><div class="sb-k">⏰ 12월 31일까지 챙기면 최대</div><div class="sb-v"><small>+</small>${won(combo)} <small>더 받아요</small></div><div class="sb-s">${room > 0 ? `연금저축·IRP 남은 한도 ${man(room)} 원` : ""}${room > 0 && hLeft > 0 ? " + " : ""}${hLeft > 0 ? `고향사랑기부 ${man(hLeft)} 원` : ""}을 채웠을 때 기준이에요. 아래에서 금액을 골라 보세요.</div></div>` : "";
    const firstGain = acts.findIndex((a) => !a.done && a.gain >= 5e3);
    $("#acts").innerHTML = (zeroTax ? `<div class="nudge"><b>올해 낼 세금이 이미 거의 0이에요</b>공제를 더 받아도 돌려받을 세금이 늘지 않아요(이미 낸 세금은 전부 돌아와요). 아래 내용은 참고만 하세요.</div>` : sumBox) +
      acts.map((a, i) => `<div class="act${a.done ? " done" : ""}${i === firstGain ? " top" : ""}">
        <div class="act-top"><div class="act-ic">${a.ic}</div>
          <div class="act-main"><div class="act-t">${a.t}</div><div class="act-d">${a.d}</div></div>
        </div>
        ${a.done ? "" : `<div class="gain-row${a.gain < 5e3 ? " zero" : ""}"${a.key ? ` data-gain="${a.key}"` : ""}><span class="gain-pill${a.info ? " soft" : ""}"><b>+${won(a.gain)}</b><span>더 받아요</span></span><span class="gain-cap">${a.gainLabel || ""}</span></div>`}
        ${a.body || ""}</div>`).join("");

    $$("[data-sl]").forEach((el) => el.addEventListener("input", onSlide));
    $$("[data-q]").forEach((b) => b.addEventListener("click", () => {
      const el = $(`[data-sl="${b.dataset.q}"]`); el.value = b.dataset.v; onSlide({ target: el });
    }));
  }
  function onSlide(e) {
    const el = e.target, k = el.dataset.sl, v = Number(el.value) * MAN;
    extra[k] = { field: el.dataset.field, v };
    $(`[data-slv="${k}"]`).textContent = (v / MAN).toLocaleString("ko-KR");
    const gEl = $(`[data-gain="${k}"]`);
    if (gEl && v > 0) {
      const gv = gainFor({ [el.dataset.field]: v });
      gEl.innerHTML = `<span class="gain-pill"><b>+${won(gv)}</b><span>더 받아요</span></span><span class="gain-cap">${(v / MAN).toLocaleString("ko-KR")}만 원 넣으면</span>`;
      gEl.classList.toggle("zero", gv < 5e3);
    }
    updateAfter();
  }
  function updateAfter() {
    const ex = {}; let any = false;
    for (const k in extra) if (extra[k].v > 0) { ex[extra[k].field] = (ex[extra[k].field] || 0) + extra[k].v; any = true; }
    const box = $("#big-after");
    const gain = any ? gainFor(ex) : 0, spent = Object.values(ex).reduce((a, b) => a + b, 0);
    const now = any ? (W.mid - compute(withExtra(X, ex)).decided) * 1.1 : BASE;
    if (any) {
      paintBig(now, true, false);
      box.innerHTML = `지금 이대로면 ${amtHtml(BASE).replace(/<\/?small>/g, "")} → 아래에서 고른 대로 하면 <b>+${won(gain)}</b> 더 받아요<br><span style="font-weight:600;font-size:13px;opacity:.9">더 넣는 돈 ${won(spent)} · 연금은 내 돈으로 남고, 기부는 나가는 돈이에요</span>`;
      box.classList.add("on");
    } else if (box.classList.contains("on")) {
      paintBig(BASE, false, false);
      box.classList.remove("on");
    }
    paintBar(now, any ? gain : 0, spent);
  }
  // 위에 붙는 막대 내용
  function paintBar(v, gain, spent) {
    const bar = $("#after-bar"), kind = kindOf(v);
    bar.classList.toggle("minus", kind === "minus"); bar.classList.toggle("mixed", kind === "mixed");
    const word = kind === "minus" ? "추가 납부" : kind === "plus" ? "예상 환급" : "환급·추가 납부";
    bar.innerHTML = `<span class="ab-ic" aria-hidden="true">💰</span><div><div class="ab-k">${gain > 0 ? "고른 대로 하면 " : "지금 이대로면 "}${word}</div><div class="ab-v" id="ab-v">${amtHtml(v)}</div></div>` +
      (gain > 0 ? `<div class="ab-g"><b>+${won(gain)}</b><small>더 넣는 돈 ${won(spent)}</small></div>` : "");
    if (gain > 0) { const el = $("#ab-v"); el.classList.add("bump"); }
  }
  // 큰 카드가 화면 밖으로 나가면 위 막대를 보여 줌
  const io = new IntersectionObserver((ents) => {
    const e = ents[0];
    // 금액 줄이 조금이라도 화면 위로 가려지면(완전히 다 보이지 않으면) 막대를 보여 줌
    const hiddenTop = e.intersectionRatio < 0.98 && e.boundingClientRect.top < 40;
    $("#after-bar").classList.toggle("on", hiddenTop && $("#result").classList.contains("on"));
  }, { threshold: [0, 0.25, 0.5, 0.75, 0.98, 1] });
  io.observe($("#big-v"));

  // ---------- 점검표 ----------
  function renderCheck() {
    const x = X, g = x.salary, items = [];
    const it = (hot, t, s, isNew) => items.push({ hot, t, s, isNew });
    {
      const rentMsg = x.rent > 0 && x.home === "none" ? "<b>무주택 세대주라고 보고 계산했어요.</b> 조건: 연말 기준 집이 없는 세대주(세대원도 가능한 경우가 있어요), 국민주택규모(85㎡) 이하 또는 기준시가 4억 원 이하, 계약서 주소로 전입신고. 조건이 안 맞으면 환급이 그만큼 줄어요."
        : x.rent > 0 && x.home === "other" ? "집이 있거나 세대주가 아니라고 고르셔서 월세 공제는 빼고 계산했어요. 세대원이어도 세대주가 주택 관련 공제를 받지 않으면 받을 수 있으니 확인해 보세요."
        : "계약서·이체 내역이 필요해요. 간소화 자료에 안 나와서 직접 내야 해요.";
      it(x.rent > 0 && x.home !== "nohome", "<b>월세 세액공제</b> — 연봉 8천만 원 이하 무주택 세대주, 최대 17%", rentMsg);
    }
    it(false, "<b>주말부부 월세</b> — 따로 사는 무주택 배우자도 공제", "부부 합산 1,000만 원 한도 안에서 각각 받아요.", true);
    it(x.parents === 0, "<b>부모님 부양가족 공제</b> — 1명당 150만 원 소득공제(70세 이상 +100만)", "같이 살지 않아도 생활비를 드리면 가능해요. 형제자매 중 한 명만 받을 수 있어요.");
    it(x.kidsOld + x.kidsYoung > 0, "<b>카드 공제 한도 자녀 추가</b> — 자녀 1명당 +50만 원(최대 +100만)", "2026년부터 생긴 혜택이에요. 연봉 7천만 원 초과는 절반이에요.", true);
    it(x.kidsYoung > 0, "<b>초등 1·2학년 예체능 학원비</b> — 교육비 공제 대상에 추가", "태권도·피아노·미술 등. 자녀 1명당 300만 원 한도 안에서 15%.", true);
    it(false, "<b>안경·콘택트렌즈</b> — 1명당 50만 원까지 의료비", "간소화에 안 나오는 경우가 많아요. 안경점에서 영수증을 받아 두세요.");
    it(false, "<b>산후조리원</b> — 출산 1회당 200만 원까지 의료비", "");
    it(g <= 70e6 && x.culture === 0, "<b>헬스장·수영장·도서·공연</b> — 30% 공제(연봉 7천만 원 이하)", "체육시설 이용료도 들어가요. 결제할 때 문화비로 잡히는 곳인지 확인하세요.");
    it(false, "<b>중소기업 다니는 청년</b> — 소득세 90% 감면(5년, 연 200만 원까지)", "취업 당시 만 15~34세라면. 회사에 '감면 신청서'를 내야 적용돼요. 지난 해 것도 경정청구로 받을 수 있어요.");
    it(st.spouse === 0, "<b>맞벌이라면 몰아주기</b>", "의료비는 연봉이 적은 쪽, 카드는 보통 연봉이 높은 쪽, 부양가족은 세율이 높은 쪽에 몰면 유리한 경우가 많아요.");
    it(false, "<b>대학생 자녀 교육비</b> — 자녀 소득과 관계없이 공제", "알바하는 대학생 자녀도 이제 교육비 공제가 돼요.", true);
    items.sort((a, b) => b.hot - a.hot);
    $("#check").innerHTML = items.map((i) => `<li class="${i.hot ? "hot" : ""}"><span class="ck">${i.hot ? "!" : ""}</span><div>${i.t}${i.isNew ? '<span class="new">NEW</span>' : ""}${i.s ? `<small>${i.s}</small>` : ""}</div></li>`).join("");
  }

  // ---------- 계산 과정 ----------
  function renderCalc() {
    const r = R, rows = [];
    const row = (k, v, cls = "") => rows.push(`<tr class="${cls}"><td>${k}</td><td>${v}</td></tr>`);
    row("총급여", won(r.g));
    row("근로소득공제", "− " + won(r.ed), "sub");
    row("근로소득금액", won(r.ei));
    row("인적공제", "− " + won(r.personal), "sub");
    row("국민연금 보험료", "− " + won(r.np), "sub");
    if (r.special) row("건강·장기요양·고용보험료", "− " + won(r.social), "sub");
    if (r.sub) row("주택청약", "− " + won(r.sub), "sub");
    row("신용카드 등", "− " + won(r.card.ded), "sub");
    row("과세표준", won(r.base));
    row(`산출세액 (세율 구간 ${Math.round(r.rate * 100)}%)`, won(r.calc));
    row("근로소득세액공제", "− " + won(r.ec), "sub");
    const names = { child: "자녀", pension: "연금저축·IRP", hometown: "고향사랑기부", married: "결혼", ins: "보험료", medical: "의료비", edu: "교육비", donate: "기부금", rent: "월세", std: "표준세액공제" };
    for (const k in r.cr) if (r.cr[k] > 0) row(names[k] + " 세액공제" + (k === "rent" && X.home === "none" ? " (무주택 세대주로 가정)" : ""), "− " + won(r.cr[k]), "sub");
    row("결정세액 (소득세)", won(r.decided), "sum");
    row("+ 지방소득세 10%", won(r.decided * 0.1), "sub");
    row("이미 낸 세금" + (W.est ? " (추정)" : ""), won(W.mid * 1.1));
    const ref = (W.mid - r.decided) * 1.1;
    row(ref >= 0 ? "예상 환급 (가운데 값)" : "예상 추가 납부 (가운데 값)", won(ref), "sum");
    $("#calc").innerHTML = rows.join("");
  }

  // ---------- 화면 전환 ----------
  function backToForm() {
    $("#result").classList.remove("on"); $("#form-view").style.display = ""; $("#after-bar").classList.remove("on");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  $("#go").addEventListener("click", () => {
    render();
    $("#form-view").style.display = "none"; $("#result").classList.add("on");
    const hd = $("header"); const y = hd.offsetTop + hd.offsetHeight + 6; // 결과 카드는 애니메이션 중이라 위치를 못 믿음 → 머리글 바로 아래로
    window.scrollTo({ top: Math.max(0, y) });
  });
  $("#edit").addEventListener("click", backToForm);
  $("#share").addEventListener("click", async (e) => {
    const btn = e.currentTarget, url = location.origin + location.pathname;
    const text = IN_YEAR ? "올해 연말정산 미리 해 봤어! 12월 31일 전에 하면 환급 늘어나는 것도 알려 줌 🧮" : "연말정산 환급 미리 계산해 봤어! 2월 월급에 얼마 들어올지 알려 줌 🧮";
    try {
      if (navigator.share) { await navigator.share({ title: "연말정산 미리보기", text, url }); return; }
      await navigator.clipboard.writeText(text + "\n" + url);
      const old = btn.textContent; btn.textContent = "✅ 링크를 복사했어요"; setTimeout(() => (btn.textContent = old), 2000);
    } catch (err) {}
  });

  syncGo();
})();
