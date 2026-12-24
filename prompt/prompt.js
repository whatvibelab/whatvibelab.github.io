/* 이미지 프롬프트 코너 — 화면 (planning/dev.md #101). 항목·문구·공개일은 prompts.js 에만 둔다. */
(function () {
  "use strict";
  const ALL = window.WVL_PROMPTS || [];
  const $ = (s) => document.querySelector(s);
  const track = (n, p) => { try { window.track && window.track(n, p); } catch (e) {} };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const qs = new URLSearchParams(location.search);

  // ---------- 공개일 (이용자 기기 날짜 기준, YYYY-MM-DD 글자 비교) ----------
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const isPast = (it) => !!it.close && today > it.close;
  const shown = ALL.filter((it) => !it.open || today >= it.open);

  // ---------- 고른 것: { 항목: { 줄: 선택지 이름 } } ----------
  const chosen = {};
  let cur = null, tab = "photo", fromResult = false;
  for (const it of shown) {
    chosen[it.id] = {};
    for (const p of it.picks) chosen[it.id][p.key] = p.options[0].v;
  }
  // 테스트 결과에서 넘어온 직업 (?job=…)
  const jobItem = shown.find((it) => it.from), job = qs.get("job");
  if (jobItem && job && jobItem.picks[0].options.some((o) => o.v === job)) { chosen[jobItem.id].job = job; fromResult = true; }

  // 프롬프트 조각: [{ t 글, hit 고른 말인지 }]
  function pieces(it) {
    const m = {};
    for (const p of it.picks) {
      const o = p.options.find((x) => x.v === chosen[it.id][p.key]);
      m[p.key] = o.say;
      if (o.also) Object.assign(m, o.also);
    }
    return it.text.split(/(\{\w+\})/).map((s) => (/^\{\w+\}$/.test(s) ? { t: m[s.slice(1, -1)] || "", hit: true } : { t: s })).filter((x) => x.t);
  }
  const plain = (it) => pieces(it).map((x) => x.t).join("");
  function needsPhoto(it) {
    if (typeof it.photo !== "string") return !!it.photo;
    const [k, v] = it.photo.split(":");
    return chosen[it.id][k] === v;
  }

  // ---------- 목록 ----------
  const thumb = (it) => it.example
    ? `<img src="${esc(it.example)}" alt="${esc(it.name)} 예시 그림" loading="lazy" />`
    : `<span class="ph" aria-hidden="true"><b>${it.emoji}</b></span>`;
  const card = (it) => `<button class="item" type="button" data-id="${it.id}" style="--c:${it.color}"><span class="pic">${thumb(it)}${it.season ? `<i>${esc(it.season)}</i>` : ""}</span><span class="tx"><b>${esc(it.name)}</b><small>${esc(it.desc)}</small></span></button>`;
  function renderList() {
    document.querySelectorAll("#tabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
    $("#tab-note").textContent = tab === "photo" ? "📷 내 사진 1장이 필요해요. 사진은 AI 앱에 직접 올려요." : "✨ 사진 없이 글만 붙여 넣으면 돼요.";
    const mine = shown.filter((it) => it.tab === tab), past = mine.filter(isPast);
    const now = mine.filter((it) => !isPast(it)).sort((a, b) => !!b.season - !!a.season); // 지금 시즌을 맨 앞으로
    $("#items").innerHTML = now.map(card).join("");
    $("#past").hidden = !past.length;
    $("#past-items").innerHTML = past.map(card).join("");
  }

  // ---------- 만들기 ----------
  function renderPrompt() {
    $("#out").innerHTML = pieces(cur).map((x) => (x.hit ? `<mark>${esc(x.t)}</mark>` : esc(x.t))).join("");
    const ph = needsPhoto(cur);
    $("#need").textContent = ph ? "📷 사진 1장을 같이 올려야 해요" : "✨ 사진 없이 글만 있으면 돼요";
    $("#photo-warn").hidden = !ph;
    $("#after").hidden = true;
  }
  function openItem(it) {
    cur = it;
    $("#list-view").hidden = true;
    $("#make-view").hidden = false;
    $("#make-view").style.setProperty("--c", it.color);
    $("#m-pic").innerHTML = thumb(it);
    $("#m-name").textContent = it.name;
    const came = fromResult && it === jobItem;
    $("#m-desc").textContent = came ? "테스트에서 나온 내 직업을 골라 뒀어요" : it.desc;
    $("#m-from").hidden = !it.from || came;
    if (it.from) { $("#m-from").href = it.from.href; $("#m-from").textContent = it.from.label + " →"; }
    $("#warn").hidden = !it.warn;
    $("#warn").textContent = it.warn ? "⚠️ " + it.warn : "";
    $("#fix").innerHTML = it.fix.map((t) => `<button type="button" class="fix"><span>${esc(t)}</span><em>복사</em></button>`).join("");
    $("#picks").innerHTML = it.picks.map((p) => {
      const chips = p.options.map((o) => `<button class="chip" type="button" data-v="${o.v}" aria-pressed="${chosen[it.id][p.key] === o.v}">${esc(o.label)}</button>`).join("");
      return `<div class="q"><div class="q-title" id="q-${p.key}">${esc(p.label)}</div><div class="chips" role="group" aria-labelledby="q-${p.key}" data-key="${p.key}">${chips}</div></div>`;
    }).join("");
    renderPrompt();
    track("prompt_view", { item: it.id });
  }
  // 주소의 #항목 에 맞춰 목록/만들기를 바꾼다 (뒤로 가기도 그대로 됨)
  function route(first) {
    const it = shown.find((x) => x.id === location.hash.slice(1));
    if (it) { tab = it.tab; openItem(it); }
    else { cur = null; $("#list-view").hidden = false; $("#make-view").hidden = true; }
    renderList();
    if (it) window.scrollTo(0, Math.max(0, $("#make-view").offsetTop - 12));
    else if (!first) window.scrollTo(0, 0);
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
    // 앱 안 브라우저(카카오톡 등)에서 클립보드가 막혔을 때
    const t = document.createElement("textarea");
    t.value = text;
    t.readOnly = true;
    t.style.cssText = "position:fixed;top:0;opacity:0";
    document.body.appendChild(t);
    t.select();
    t.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) {}
    t.remove();
    return ok;
  }
  let toastT = 0;
  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(() => el.classList.remove("show"), 1800);
  }

  // ---------- 누르기 ----------
  $("#tabs").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { tab = b.dataset.tab; renderList(); } });
  $("#list-view").addEventListener("click", (e) => { const b = e.target.closest(".item"); if (b) location.hash = b.dataset.id; });
  $("#back").addEventListener("click", () => { location.hash = ""; });
  window.addEventListener("hashchange", () => route());
  $("#picks").addEventListener("click", (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    const box = b.closest(".chips");
    chosen[cur.id][box.dataset.key] = b.dataset.v;
    box.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", String(c === b)));
    renderPrompt();
  });
  $("#copy").addEventListener("click", async () => {
    if (!(await copy(plain(cur)))) {
      // 끝내 막히면 글을 골라 둬서 길게 눌러 복사하게
      getSelection().selectAllChildren($("#out"));
      return toast("글을 길게 눌러 복사해 주세요");
    }
    $("#after-text").textContent = needsPhoto(cur) ? "챗GPT나 제미나이에 붙여 넣으세요. 사진도 함께 올려 주세요." : "챗GPT나 제미나이에 붙여 넣으세요.";
    $("#after").hidden = false;
    toast("프롬프트를 복사했어요");
    track("prompt_copy", { item: cur.id, picks: cur.picks.map((p) => chosen[cur.id][p.key]).join("/") });
  });
  $("#fix").addEventListener("click", async (e) => {
    const b = e.target.closest(".fix");
    if (b) toast((await copy(b.querySelector("span").textContent)) ? "이어서 보낼 말을 복사했어요" : "글을 길게 눌러 복사해 주세요");
  });

  // 아래 "프롬프트 전체 보기"(빌드 때 만든 글)의 복사 버튼
  const all = document.getElementById("prompt-all");
  if (all) all.addEventListener("click", async (e) => {
    const b = e.target.closest(".pa-copy");
    if (!b) return;
    const out = b.closest(".pa").querySelector(".pa-out");
    if (await copy(out.textContent)) { toast("프롬프트를 복사했어요"); track("prompt_copy", { item: b.dataset.copy, picks: "all-default" }); }
    else { getSelection().selectAllChildren(out); toast("글을 길게 눌러 복사해 주세요"); }
  });

  route(true);
})();
