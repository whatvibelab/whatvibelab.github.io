/* 나는 상위 몇 %일까? — 화면 동작(입력·검색·계산·결과 카드·공유). 비율 표는 data.js(먼저 불러옴) */
const FIELDS = [
  { id: "hs", no: "Q1", title: "졸업한 고등학교", optional: true, ph: "고등학교 이름을 입력해 보세요", items: [...(window.HIGHSCHOOL_LIST || []), ...(window.HIGHSCHOOL_ALL || [])],
    fallback: [["그 밖의 마이스터고", 0.015], ["그 밖의 외고·국제고", 0.015], ["그 밖의 예고", 0.01], ["해외 고등학교", 0.02], ["검정고시", 0.05]] },
  { id: "school", no: "Q2", title: "졸업한 대학교", optional: true, ph: "학교 이름을 입력해 보세요", items: SCHOOLS,
    fallback: [["그 밖의 4년제 대학", 0.45], ["그 밖의 전문대학", 0.55], ["그 밖의 해외 대학", 0.03], ["그 밖의 해외 전문대학 (커뮤니티 칼리지 등)", 0.08], ["그 밖의 사이버대학", 0.55], ["그 밖의 전문학교", 0.6]] },
  { id: "grad", no: "Q3", title: "대학원", optional: true, ph: "대학원을 나왔다면 학교 이름", items: SCHOOLS,
    fallback: [["그 밖의 대학원", 0.3]], degree: true },
  { id: "job", no: "Q4", title: "직장 또는 하는 일", ph: "회사 이름이나 직업을 입력해 보세요", items: JOBS,
    fallback: [["그 밖의 대기업", 0.08], ["중견기업", 0.08], ["중소기업", 0.45], ["스타트업", 0.04], ["자영업", 0.15], ["프리랜서", 0.06], ["학생·취업 준비", 1, "측정에서 빼요"]] },
  { id: "exp", no: "Q5", title: "해 본 것·할 줄 아는 것", optional: true, multi: true, keepOrder: true, ph: "해 본 것을 입력해 보세요", items: EXPS, fallback: [] },
];
const DEGREES = { ms: ["석사", 0.07], phd: ["박사", 0.012] };
const ADULTS = 44000000;
// 등급 (2026-12-12: "D까지 나누고 상위 10%를 A로") — 상위 몇 % 이하면 그 등급
const GRADES = [
  [0.0001, "SSS", "전설의 표본", "연구소 역사에 남을 조합이에요. 이런 표본은 다시 만나기 어려워요."], // 상위 0.01%
  [0.001, "SS", "국가 보호 표본", "전국을 다 뒤져도 손에 꼽을 만큼 드문 조합이에요."],          // 상위 0.1%
  [0.01, "S", "희귀 표본", "100명이 모여도 한 명 나올까 말까 한 조합이에요."],                 // 상위 1%
  [0.1, "A", "레어 표본", "10명 중 1명 안에 드는 조합이에요. 어느 모임에 가도 눈에 띄어요."],   // 상위 10%
  [0.3, "B", "반짝이는 표본", "평범해 보여도 자세히 보면 꽤 드문 조합이에요."],                  // 상위 30%
  [0.6, "C", "든든한 표준 표본", "흔하다는 건 어디서든 잘 어울린다는 뜻이에요."],                // 상위 60%
  [1, "D", "숨은 원석 표본", "아직 드러나지 않았을 뿐이에요. 항목을 더 적으면 숨은 희귀도가 보일 수 있어요."],
];

// ---------- 검색 (띄어쓰기 무시 · 초성 검색) ----------
const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const cho = (s) => [...s].map((ch) => { const c = ch.charCodeAt(0) - 0xac00; return c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : ch; }).join("");
const norm = (s) => s.toLowerCase().replace(/[\s()·]/g, "");
function search(items, q, keepOrder) {
  const n = norm(q);
  if (!n) return items.slice(0, 8);
  const onlyCho = /^[ㄱ-ㅎ]+$/.test(n);
  const scored = [];
  for (const it of items) {
    const [name, , alias] = it;
    const short = name.replace(/여자대학교/, "여대").replace(/대학교/, "대").replace(/고등학교/, "고") + " " + name.replace(/대학교|대학|고등학교/, "");
    const hay = norm(name + " " + (alias || "") + " " + short);
    const nn = norm(name);
    const target = onlyCho ? cho(hay) : hay;
    if (!target.includes(n)) continue;
    const head = onlyCho ? cho(nn) : nn;
    const words = (alias || "").split(/\s+/).map((w) => norm(w)).filter(Boolean).map((w) => (onlyCho ? cho(w) : w));
    const rank = head === n || words.includes(n) ? 0 : head.startsWith(n) ? 1 : (alias || "").split(/\s+/).some((w) => { const na = norm(w); return na && (onlyCho ? cho(na) : na).startsWith(n); }) ? 1 : 2;
    scored.push([rank, keepOrder ? scored.length : it.ord != null ? it.ord : 1e6 + name.length, it]);
  }
  return scored.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 12).map((x) => x[2]);
}

// ---------- 입력칸 + 자동완성 목록 ----------
const state = { hs: null, school: null, grad: null, job: null, exp: [], degree: null };
const box = document.getElementById("questions");
box.innerHTML = FIELDS.map((f) => `
  <div class="q" data-q="${f.id}">
    <div class="q-head"><span class="q-no">${f.no}</span><span class="q-title">${f.title}</span><span class="q-opt">${f.multi ? "자격증·수상처럼 검증된 것일수록 크게 반영돼요" : f.optional ? "없으면 비워 두세요" : ""}</span></div>
    ${f.multi ? `<div class="pills" data-pills></div>` : ""}
    <div class="ac">
      <div class="ac-picked hidden" data-picked><span data-picked-name></span><button type="button" class="ac-x" aria-label="지우기">✕</button></div>
      <input class="ac-input" type="text" autocomplete="off" placeholder="${f.ph}" aria-label="${f.title}" role="combobox" aria-expanded="false" />
      <ul class="ac-list hidden" role="listbox"></ul>
    </div>
    ${f.degree ? `<div class="chips deg hidden" data-deg><button type="button" class="chip" data-d="ms" aria-pressed="false">석사</button><button type="button" class="chip" data-d="phd" aria-pressed="false">박사</button></div>` : ""}
  </div>`).join("");

FIELDS.forEach((f) => {
  const root = box.querySelector(`[data-q="${f.id}"]`);
  const input = root.querySelector(".ac-input");
  const list = root.querySelector(".ac-list");
  const picked = root.querySelector("[data-picked]");
  let rows = [];
  let active = -1;

  function open() {
    const q = input.value.trim();
    if (!q) {
      rows = f.fallback.map((fb) => ({ item: fb }));
      if (!rows.length) { close(); return; }
      list.innerHTML = f.fallback.map((fb, j) => `<li role="option" data-i="${j}">${fb[0]}${fb[2] ? `<small>${fb[2]}</small>` : ""}</li>`).join("");
      list.classList.remove("hidden"); input.setAttribute("aria-expanded", "true"); active = -1; return;
    }
    const hits = search(f.items.filter((it) => !(f.multi && state.exp.some((e) => e[0] === it[0]))), q, f.keepOrder);
    const fbs = hits.length ? search(f.fallback, q) : f.fallback;
    rows = [...hits, ...fbs].map((h) => ({ item: h }));
    let html = hits.map((h, i) => `<li role="option" data-i="${i}">${hl(h[0], q)}</li>`).join("");
    if (!hits.length) html += `<li class="ac-empty">'${esc(q)}' — 목록에 없어요${fbs.length ? ". 가까운 걸 골라 주세요" : ""}</li>`;
    fbs.forEach((fb, j) => { html += `<li role="option" data-i="${hits.length + j}">${hl(fb[0], q)}${fb[2] ? `<small>${fb[2]}</small>` : ""}</li>`; });
    list.innerHTML = html;
    list.classList.remove("hidden");
    input.setAttribute("aria-expanded", "true");
    active = -1;
  }
  function close() { list.classList.add("hidden"); input.setAttribute("aria-expanded", "false"); }
  function choose(i) {
    const it = rows[i] && rows[i].item;
    if (!it) return;
    if (f.multi) { state.exp = state.exp.filter((e) => !(it[3] && e[3] === it[3])); state.exp.push(it); input.value = ""; renderPills(); open(); input.focus(); }
    else {
      state[f.id] = it;
      picked.querySelector("[data-picked-name]").textContent = it[0];
      picked.classList.remove("hidden"); input.classList.add("hidden"); input.value = ""; close();
      if (f.degree) root.querySelector("[data-deg]").classList.remove("hidden");
    }
    updateMeter();
  }
  function renderPills() {
    root.querySelector("[data-pills]").innerHTML = state.exp.map((e, i) => `<span class="pill">${e[0]}<button type="button" data-rm="${i}" aria-label="${e[0]} 빼기">✕</button></span>`).join("");
  }
  input.addEventListener("focus", open);
  input.addEventListener("input", open);
  input.addEventListener("blur", () => setTimeout(close, 150));
  input.addEventListener("keydown", (e) => {
    const opts = [...list.querySelectorAll('[role="option"]')];
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      active = (active + (e.key === "ArrowDown" ? 1 : -1) + opts.length) % opts.length;
      opts.forEach((o, i) => o.classList.toggle("on", i === active));
      if (opts[active]) opts[active].scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(active >= 0 ? +opts[active].dataset.i : 0);
    } else if (e.key === "Escape") close();
  });
  list.addEventListener("mousedown", (e) => {
    const li = e.target.closest('[role="option"]');
    if (li) { e.preventDefault(); choose(+li.dataset.i); }
  });
  picked.querySelector(".ac-x").addEventListener("click", () => {
    state[f.id] = null;
    picked.classList.add("hidden"); input.classList.remove("hidden"); input.focus();
    if (f.degree) { state.degree = null; const d = root.querySelector("[data-deg]"); d.classList.add("hidden"); d.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", "false")); }
    updateMeter();
  });
  if (f.multi) root.querySelector("[data-pills]").addEventListener("click", (e) => {
    const b = e.target.closest("[data-rm]");
    if (b) { state.exp.splice(+b.dataset.rm, 1); renderPills(); updateMeter(); }
  });
  if (f.degree) root.querySelector("[data-deg]").addEventListener("click", (e) => {
    const c = e.target.closest(".chip");
    if (!c) return;
    state.degree = state.degree === c.dataset.d ? null : c.dataset.d;
    root.querySelectorAll("[data-deg] .chip").forEach((x) => x.setAttribute("aria-pressed", x.dataset.d === state.degree ? "true" : "false"));
    updateMeter();
  });
});
function esc(s) { return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function hl(name, q) {
  const n = q.replace(/\s/g, "");
  const i = n && !/^[ㄱ-ㅎ]+$/.test(n) ? name.indexOf(n) : -1;
  return i < 0 ? esc(name) : esc(name.slice(0, i)) + "<b>" + esc(name.slice(i, i + n.length)) + "</b>" + esc(name.slice(i + n.length));
}

// ---------- 계산 ----------
// 학교: 학부·대학원 중 더 드문 쪽 하나만. 가장 드문 항목은 그대로, 나머지는 비율^0.6 (항목끼리 겹치는 정도를 단순 보정)
function factors() {
  const list = [];
  if (state.hs) list.push({ q: "고등학교", label: state.hs[0], p: state.hs[1] });
  const s = state.school, g = state.grad;
  if (s || g) {
    const useGrad = g && (!s || g[1] < s[1]);
    const it = useGrad ? g : s;
    list.push({ q: useGrad ? "대학원" : "대학교", label: it[0] + (useGrad && !/대학원/.test(it[0]) ? " 대학원" : ""), p: it[1] });
  }
  if (g && state.degree) list.push({ q: "학위", label: DEGREES[state.degree][0], p: DEGREES[state.degree][1] });
  if (state.job && state.job[1] < 1) list.push({ q: "직장·직업", label: state.job[0], p: state.job[1] });
  state.exp.forEach((e) => list.push({ q: "경험", label: e[0], p: e[1], verified: isVerified(e[0]) }));
  return list.sort((a, b) => a.p - b.p);
}
// 2026-12-12: "경험을 여러 개 쓸수록 올라가면 취미 많은 사람도 순위가 오름 → 대학교·직장에 무게, 경험은 검증된 능력만 크게"
//  · 학교·직장(핵심 항목)으로 기본 값을 내고, 경험은 그 값을 '조금' 깎아 주는 보너스로만 씀
//  · 검증된 것(자격증·시험 점수·수상·출간·구독자·공식 기록 등)은 0.25제곱, 취미·자기 신고는 0.08제곱, 뒤로 갈수록 더 약하게
//  · 경험 보너스는 다 합쳐도 최대 4배까지만 (아무리 많이 넣어도)
const VERIFIED_RE = /순자산|자격|기능사|기사$|산업기사|능력검정|컴퓨터활용능력|토익|면허|출간|연재|구독자|팔로워|방문자|수상|입상|1등|우승|출시|창업|서브3|철인 3종|강사|사범|레이팅|1단|3단|대회 출전|그랜드슬램|국토종주 인증|완등/;
function isVerified(name) { return VERIFIED_RE.test(name) && !/경품|복권/.test(name); } // 운은 능력이 아님
function expBonus(exps) {
  const ex = exps.slice().sort((a, b) => (a.verified === b.verified ? a.p - b.p : a.verified ? -1 : 1));
  const m = ex.reduce((acc, e, i) => acc * Math.pow(e.p, (e.verified ? 0.25 : 0.08) / (i + 1)), 1);
  return Math.max(m, 0.25);
}
function score(list) {
  const core = list.filter((f) => f.q !== "경험");
  const exps = list.filter((f) => f.q === "경험");
  const base = core.length ? rarity(core) : 0.75; // 학교·직장을 안 넣으면 '보통 사람'에서 시작
  return base * (exps.length ? expBonus(exps) : 1);
}
function rarity(list) {
  if (!list.length) return 1;
  // 2026-12-12: "너무 잘 주는 경향, 신빙성이 떨어져 보여요" — 항목끼리는 서로 겹치는 경우가 많아(좋은 학교 → 좋은 회사)
  // 가장 드문 항목만 온전히 쓰고, 나머지는 갈수록 약하게 (두 번째 0.3제곱, 세 번째 0.15제곱, 네 번째 0.1제곱 …)
  // → 흔한 걸 여러 개 쌓아도 크게 안 오르고, 진짜 드문 게 있어야 높게 나옴
  return list.reduce((acc, f, i) => acc * (i === 0 ? f.p : Math.pow(f.p, 0.3 / i)), 1);
}
function gradeOf(p) { return GRADES.find((g) => p <= g[0]); }
// 2026-12-11: "결과가 너무 좋게만 나와요, 10배로(소수점 한 칸)" — 작은 값은 ×10, 흔한 값은 100%를 넘지 않게 부드럽게
const LENIENCY = 20; // 2026-12-12: 10 → 20
const boost = (p) => (LENIENCY * p) / (1 + (LENIENCY - 1) * p);

const meterBar = document.getElementById("meter-bar");
const meterTxt = document.getElementById("meter-txt");
const goBtn = document.getElementById("go-btn");
function updateMeter() {
  const n = factors().length;
  meterBar.style.width = Math.min(100, n * 20) + "%";
  goBtn.disabled = n === 0;
  meterTxt.textContent = n === 0 ? "항목을 하나 이상 입력해 주세요" : n < 3 ? `${n}개 항목 · 더 넣으면 정밀해져요` : n < 5 ? `${n}개 항목 · 꽤 정밀해요` : `${n}개 항목 · 아주 정밀해요`;
}

// ---------- 숫자 표기 ----------
function fmtPct(p) {
  const v = p * 100;
  if (v >= 10) return Math.round(v).toString();
  if (v >= 1) return v.toFixed(1).replace(/\.0$/, "");
  if (v >= 0.01) return v.toFixed(2).replace(/0$/, "");
  if (v >= 0.0001) return v.toFixed(4).replace(/0+$/, "");
  return "0.0001 미만";
}
const won = (n) => Math.round(n).toLocaleString("ko-KR");

// ---------- 측정 → 결과 ----------
const views = { form: document.getElementById("form-view"), scan: document.getElementById("scan-view"), result: document.getElementById("result-view") };
function show(name) {
  views.form.classList.toggle("hidden", name !== "form");
  views.scan.classList.toggle("on", name === "scan");
  views.result.classList.toggle("on", name === "result");
  scrollTo({ top: 0 });
}

goBtn.addEventListener("click", () => {
  const list = factors();
  if (!list.length) return;
  show("scan");
  const steps = ["표본을 분석하고 있어요…", "겹치는 항목을 계산하는 중…", "대한민국 성인과 비교하는 중…"];
  let k = 0;
  const scanTxt = document.getElementById("scan-txt");
  scanTxt.textContent = steps[0];
  const tick = setInterval(() => { k = Math.min(k + 1, steps.length - 1); scanTxt.textContent = steps[k]; }, 550);
  setTimeout(() => { clearInterval(tick); renderResult(list); show("result"); }, 1700);
});

let lastShare = null;
function escapeHtml(t) { return String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function renderResult(list) {
  const p = Math.max(boost(score(list)), 0.0000005);
  const g = gradeOf(p);
  const badge = document.getElementById("g-badge");
  badge.textContent = g[1];
  const gk = g[1].toLowerCase();
  document.getElementById("g-wrap").className = "gb g-" + gk;
  const card = document.getElementById("id-card");
  card.classList.remove("c-s", "c-ss", "c-sss");
  if (["s", "ss", "sss"].includes(gk)) card.classList.add("c-" + gk);
  document.getElementById("g-name").textContent = g[2];
  document.getElementById("g-sub").textContent = g[3];
  // 드물면 "N명 중 1명", 흔하면(30% 이상) "10명 중 N명"
  document.getElementById("r-ratio").innerHTML = p >= 0.3 ? `<b>10명</b> 중 ${Math.round(p * 10)}명` : `<b>${won(1 / p)}명</b> 중 1명`;
  document.getElementById("r-people").textContent = won(ADULTS * p) + "명";
  document.getElementById("r-tags").innerHTML = list.map((f) => `<span>${f.label}</span>`).join("");

  // 퍼센트 숫자가 차르륵 줄어드는 연출
  const el = document.getElementById("r-pct");
  const start = performance.now();
  const from = 100;
  (function anim(now) {
    const t = Math.min(1, (now - start) / 900);
    const e = 1 - Math.pow(1 - t, 3);
    const cur = Math.exp(Math.log(from / 100) * (1 - e) + Math.log(p) * e);
    el.textContent = fmtPct(t < 1 ? cur : p);
    if (t < 1) requestAnimationFrame(anim);
  })(start);

  // 이름 (저장 안 함, 화면에만)
  const nm = document.getElementById("name-in").value.trim().slice(0, 10);
  lastShare = { nm, pct: fmtPct(p), g: g[1], gn: g[2] };
  document.getElementById("r-who").textContent = nm ? nm + "님은" : "당신은";

  // 등급 색 (배지와 같은 계열) — [밝은 쪽, 진한 쪽, 글자가 어두워야 하는지]
  const GC = { D: ["#a9b6c9", "#7a8aa3"], C: ["#8fd0ff", "#4aa8f0"], B: ["#4fa8ff", "#1d6fdc"], A: ["#b39dff", "#6d4aff"],
    S: ["#ffd96b", "#ff9f1a", 1], SS: ["#ff9cbc", "#ff5f8f"], SSS: ["#ffd36b", "#b27cff"] };
  const cv = (k) => `--c1:${GC[k][0]};--c2:${GC[k][1]}`;
  ["r-pos", "r-items"].forEach((id) => { const c = document.getElementById(id); c.style.setProperty("--g1", GC[g[1]][0]); c.style.setProperty("--g2", GC[g[1]][1]); });

  // 내 위치 피라미드 — 위가 SSS(가장 좁음), 아래가 D
  const who = nm ? escapeHtml(nm) : "나";
  const lyLabel = (gg, i) => (i === 0 ? "그 밖" : "상위 " + fmtPct(gg[0]) + "%");
  document.getElementById("r-pyr").innerHTML = GRADES.map((gg, k) => {
    const i = GRADES.length - 1 - k; // 0 = D
    const w = 100 - i * 11; // D 100% … SSS 34%
    const me = gg === g;
    const cls = ["ly", me ? "me" : "", gg[1] === "SSS" ? "holo" : "", GC[gg[1]][2] ? "light" : ""].filter(Boolean).join(" ");
    const pin = !me ? "" : `<div class="me-pin"><span class="mp-dot">📍</span><span class="mp-txt"><span class="mp-who">${who}<small>${nm ? "님" : ""}</small></span><span class="mp-pct">상위 <b>${fmtPct(p)}</b>%</span></span></div>`;
    return pin + `<div class="${cls}" style="width:${w}%;${cv(gg[1])};animation-delay:${(GRADES.length - 1 - k) * 0.07}s" title="${gg[1]} · ${gg[2]} · ${lyLabel(gg, i)}">${gg[1]} <small>${lyLabel(gg, i)}</small></div>`;
  }).join("");
  document.getElementById("r-pyr").setAttribute("aria-label", `등급 피라미드: ${g[1]} 층, 상위 ${fmtPct(p)}%`);

  // 항목 막대그래프 — 로그 눈금, 드물수록 길게 (100% → 0.01%), 막대 색 = 그 값의 등급 색
  const xOf = (v) => Math.min(100, Math.max(3, (-Math.log10(Math.max(v, 0.0001)) / 4) * 100));
  const barRow = (lab, sub, v, total) => {
    const x = xOf(v), gk = gradeOf(v)[1], inside = x > 62;
    const val = `<span class="fc-val${inside ? " in" : ""}${inside && GC[gk][2] ? " light" : ""}" data-x="${x}" data-in="${inside ? 1 : 0}" style="${inside ? "right:100%" : "left:0%"}">상위 ${fmtPct(v)}%</span>`;
    return `<div class="fc-row${total ? " total" : ""}" title="${escapeHtml(lab)} · 상위 ${fmtPct(v)}% · ${gk}등급"><div class="fc-lab">${escapeHtml(lab)}<small>${sub}</small></div>
      <div class="fc-track" style="${cv(gk)}"><span class="fc-bar${gk === "SSS" ? " holo" : ""}" data-x="${x}"></span><span class="fc-gb" data-x="${Math.min(x, 95)}" style="left:0%">${gk}</span>${val}</div></div>`;
  };
  document.getElementById("r-chart").innerHTML =
    `<div class="fc-zone"><i></i><i></i><i></i><i></i></div>`
    + list.map((f) => barRow(f.label, f.q, boost(f.p))).join("")
    + barRow("종합", "모두 겹치면", p, true)
    + `<div class="fc-axis"><span style="left:0%">100%</span><span style="left:25%"><b>A</b>10%</span><span style="left:50%"><b>S</b>1%</span><span style="left:75%"><b>SS</b>0.1%</span><span style="left:100%"><b>SSS</b>0.01%</span></div>`;
  // 막대가 쭉 자라는 연출
  requestAnimationFrame(() => requestAnimationFrame(() => {
    document.querySelectorAll("#r-chart .fc-bar").forEach((b) => (b.style.width = b.dataset.x + "%"));
    document.querySelectorAll("#r-chart .fc-gb").forEach((b) => (b.style.left = b.dataset.x + "%"));
    document.querySelectorAll("#r-chart .fc-val").forEach((b) => { if (b.dataset.in === "1") b.style.right = 100 - b.dataset.x + "%"; else b.style.left = b.dataset.x + "%"; });
  }));

  document.getElementById("r-rows").innerHTML = list.map((f) => {
    const bp = boost(f.p); // 이 항목 하나만 넣었을 때의 결과와 같은 값
    const w = Math.min(100, Math.max(6, Math.round((-Math.log10(bp) / 2) * 100))); // 드물수록 길게
    return `<div class="row"><b>${f.label} <span style="color:var(--ink-sub);font-weight:600">· ${f.q}</span></b><span class="pct">상위 ${fmtPct(bp)}%</span><span class="bar"><i style="width:${w}%"></i></span></div>`;
  }).join("");
  const restF = FIELDS.filter((f) => (f.multi ? !state.exp.length : !state[f.id]));
  const expFew = state.exp.length > 0 && state.exp.length <= 2; // 경험을 1~2개만 적은 사람 → 여러 개 적을 수 있다고 알려 주기
  const miss = document.getElementById("r-missing");
  miss.classList.toggle("hidden", !restF.length && !expFew);
  const expChip = expFew ? [`<span>해 본 것 더 적기 (지금 ${state.exp.length}개)</span>`] : [];
  document.getElementById("r-missing-chips").innerHTML = [...restF.map((f) => `<span>${f.title}</span>`), ...expChip].join("");
  if (restF.length) {
    document.getElementById("r-missing-t").innerHTML = `✍️ 아직 안 적은 항목이 <em>${restF.length}개</em> 있어요`;
    document.getElementById("r-missing-p").innerHTML = "지금 결과는 <b>적은 것만으로</b> 잰 값이에요. 빠진 항목을 채우면 순위가 더 올라갈 수 있어요."
      + (expFew ? " <b>해 본 것·할 줄 아는 것</b>은 여러 개 적을 수 있어요." : "");
  } else {
    document.getElementById("r-missing-t").innerHTML = `✍️ 해 본 것·할 줄 아는 것은 <em>여러 개</em> 적을 수 있어요`;
    document.getElementById("r-missing-p").innerHTML = `지금 <b>${state.exp.length}개</b>만 적었어요. 자격증·시험 점수·수상처럼 <b>검증된 것</b>을 더 적으면 순위가 올라갈 수 있어요.`;
  }
  miss.dataset.first = restF.length ? restF[0].id : "exp";
  document.getElementById("r-tip").textContent = "💡 막대가 길수록 드문 항목이에요. 학교·직장이 가장 크게 반영되고, 경험은 자격증·수상처럼 검증된 것일수록 크게 반영돼요.";
}

document.getElementById("retry-btn").addEventListener("click", () => show("form"));
// 그래프 / 목록 보기 전환
document.querySelectorAll(".seg [data-view]").forEach((b) => b.addEventListener("click", () => {
  document.querySelectorAll(".seg [data-view]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  document.getElementById("r-chart").classList.toggle("hidden", b.dataset.view !== "chart");
  document.getElementById("r-rows").classList.toggle("hidden", b.dataset.view !== "list");
}));
// 빠진 항목 채우기 → 입력 화면으로 가서 첫 빠진 칸에 커서
document.getElementById("fill-btn").addEventListener("click", () => {
  const id = document.getElementById("r-missing").dataset.first;
  show("form");
  const root = id && document.querySelector(`[data-q="${id}"]`);
  if (root) { root.scrollIntoView({ block: "center" }); const inp = root.querySelector(".ac-input"); setTimeout(() => inp && inp.focus({ preventScroll: true }), 50); }
});
// 결과 공유 — 휴대폰은 공유 창, 아니면 링크+문구 복사 (입력한 학교·직장은 보내지 않고 등급·%만)
document.getElementById("share-btn").addEventListener("click", async (e) => {
  const btn = e.currentTarget;
  const url = location.origin + location.pathname;
  const who = lastShare && lastShare.nm ? lastShare.nm + "님은" : "나는";
  const text = lastShare ? `${who} 상위 ${lastShare.pct}% · ${lastShare.g} ${lastShare.gn}! 너는 상위 몇 %야?` : "나는 상위 몇 %일까?";
  try {
    if (navigator.share) { await navigator.share({ title: "나는 상위 몇 %일까?", text, url }); return; }
    await navigator.clipboard.writeText(text + "\n" + url);
    const old = btn.textContent; btn.textContent = "✅ 공유 문구를 복사했어요"; setTimeout(() => (btn.textContent = old), 2000);
  } catch (err) { /* 공유 창을 닫은 경우 등 — 조용히 넘어감 */ }
});
