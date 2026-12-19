/* ==========================================================================
   engine.js — 모든 MBTI 컨셉 테스트가 공유하는 퀴즈 엔진.
   각 테스트 폴더의 config.js가 window.QUIZ_CONFIG 를 채워주면,
   이 파일이 인트로 → 질문 → 결과 화면 전환과 MBTI 스코어링, 공유를 전부 처리한다.

   필요한 config 형태는 tests/dujjonku/config.js 의 주석을 참고.
   필요한 DOM id 계약은 tests/dujjonku/index.html 의 스켈레톤을 그대로 복사해서 쓰면 됨.
   ========================================================================== */

(function () {
  "use strict";

  const SITE_NAME = "왓바랩";
  const SITE_LOGO_SRC = "../../assets/img/logo.svg"; // 테스트 페이지(tests/<id>/) 기준 경로
  const NICKNAME_KEY = "musunsang_nickname";
  const OPTION_TAP_GUARD_MS = 250; // 새 질문이 뜬 직후 이 시간 동안은 선택지 탭을 무시 (더블탭 오입력 방지)
  const ARCHIVE_KEY = "musunsang_archive"; // { "<testId>": { code, date } } — 테스트당 최신 결과 1건만 (archive.html이 읽음)

  // 내가 직접 완주한 결과만 기록한다(공유 링크로 남의 결과를 보러 온 경우는 저장하지 않음).
  // ending: 희망편·절망편 테스트(config.endings)면 "good"|"bad" — 연구 카드(archive.html, dev.md #74)가 쓴다
  function saveToArchive(testId, code, ending) {
    try {
      const raw = localStorage.getItem(ARCHIVE_KEY);
      const archive = raw ? JSON.parse(raw) : {};
      archive[testId] = { code: code, date: new Date().toISOString().slice(0, 10) };
      if (ending) archive[testId].ending = ending;
      localStorage.setItem(ARCHIVE_KEY, JSON.stringify(archive));
    } catch (e) {
      /* 시크릿 모드 등 localStorage 접근 불가 시 조용히 무시 */
    }
  }

  // 닉네임/기본값("당신")은 둘 다 받침 있는 글자로 끝나서(님/신) 뒤에
  // 어떤 조사(은/이/을)를 붙여도 항상 자연스럽다 — 매번 조사를 골라 붙이지
  // 않아도 되게 하는 트릭.
  function getDisplayName(raw) {
    const trimmed = (raw || "").trim();
    return trimmed ? trimmed + "님" : "당신";
  }

  const AXIS_PAIRS = [
    ["E", "I"],
    ["S", "N"],
    ["T", "F"],
    ["J", "P"],
  ];

  function $(id) {
    return document.getElementById(id);
  }

  // analytics.js가 없어도(또는 GA ID가 비어 있어도) 안전하게 호출할 수 있는 이벤트 헬퍼.
  // 결과는 4글자 코드 대신 결과 이름으로만 기록한다.
  function track(name, params) {
    if (typeof window.track === "function") window.track(name, params);
  }

  // 이미지 저장 도구(html2canvas, 약 45KB)는 필요할 때만 받는다
  let h2cLoading = null;
  function loadHtml2Canvas() {
    if (window.html2canvas) return Promise.resolve(window.html2canvas);
    if (!h2cLoading) {
      h2cLoading = new Promise((ok, fail) => {
        const s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js";
        s.onload = () => ok(window.html2canvas);
        s.onerror = () => { h2cLoading = null; s.remove(); fail(new Error("html2canvas")); };
        document.head.appendChild(s);
      });
    }
    return h2cLoading;
  }

  function showScreen(name) {
    ["intro", "quiz", "result"].forEach((s) => {
      const el = $("screen-" + s);
      if (el) el.hidden = s !== name;
    });
    // 크롤러용 정적 설명 블록(#static-info)은 퀴즈 진행 중에만 숨긴다.
    const info = $("static-info");
    if (info) info.hidden = name === "quiz";
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  }

  function getParam(key) {
    return new URLSearchParams(window.location.search).get(key);
  }

  function buildShareUrl(type, nickname, ending) {
    const url = new URL(window.location.href);
    url.search = "";
    url.searchParams.set("r", type);
    if (ending === "bad") url.searchParams.set("e", "bad");
    if (nickname) url.searchParams.set("n", nickname);
    return url.toString();
  }

  // 네 글자를 모두 반대로 (E↔I, S↔N, T↔F, J↔P) — 잘 안 맞는 궁합 계산용
  const OPPOSITE = { E: "I", I: "E", S: "N", N: "S", T: "F", F: "T", J: "P", P: "J" };
  function oppositeCode(code) {
    if (typeof code !== "string" || code.length !== 4) return null;
    let out = "";
    for (const ch of code) {
      if (!OPPOSITE[ch]) return null;
      out += OPPOSITE[ch];
    }
    return out;
  }

  function computeType(answers) {
    const tally = { E: 0, I: 0, S: 0, N: 0, T: 0, F: 0, J: 0, P: 0 };
    answers.forEach((a) => {
      if (a && a.dir) tally[a.dir] += 1; // 위기 질문(fate)은 dir 이 없어 유형 집계에서 빠진다
    });
    return AXIS_PAIRS.map(([left, right]) => {
      // 동점이면 왼쪽 글자(E/S/T/J)를 기본값으로 채택
      return tally[left] >= tally[right] ? left : right;
    }).join("");
  }

  function initQuiz(config) {
    const state = {
      index: 0,
      nickname: "",
      answers: new Array(config.questions.length).fill(null),
      renderedAt: 0, // 마지막으로 질문을 그린 시각 (selectOption 의 연속 탭 방지용)
    };

    // ---------- 인트로 ----------
    function renderIntro() {
      const intro = config.intro;
      setText("intro-kicker", intro.kicker);
      // 제목 둘째 줄("GTA 플레이어일까?")을 형광펜으로 강조 (dev.md #77). 줄바꿈이 없으면 그대로.
      const titleEl = $("intro-title");
      const tParts = String(intro.title || "").split("\n");
      if (titleEl && tParts.length > 1) {
        titleEl.textContent = tParts[0] + "\n";
        const hl = document.createElement("span");
        hl.className = "hl";
        hl.textContent = tParts.slice(1).join("\n");
        titleEl.appendChild(hl);
      } else {
        setText("intro-title", intro.title);
      }
      setText("intro-emoji", intro.emoji || "🍪");
      setText("intro-desc", intro.description);
      setText(
        "intro-meta",
        `질문 ${config.questions.length}개 · 약 ${intro.estMinutes || 1}분`
      );
      setText("start-btn", intro.startLabel || "테스트 시작하기");
      // meta.pageTitle(선택): 검색 결과용 제목. 공유·연구 카드에는 계속 meta.title을 쓴다.
      document.title = config.meta.pageTitle || config.meta.title;

      const nickInput = $("nickname-input");
      if (nickInput) {
        let saved = "";
        try {
          saved = localStorage.getItem(NICKNAME_KEY) || "";
          if (saved) nickInput.value = saved;
        } catch (e) {
          /* 시크릿 모드 등 localStorage 접근 불가 시 그냥 빈 값으로 둠 */
        }
        setupNicknameField(nickInput, saved.trim());
      }
    }

    // 닉네임 = "내 연구원" 이름(사이트 공통, 홈 카드에서 처음 정함 — dev.md #55).
    // 이미 정했으면 입력칸 대신 "○○님으로 테스트해요 · 바꾸기" 한 줄만 보여준다.
    // 아직 없으면(공유 링크로 테스트에 바로 들어온 사람 등) 입력칸을 그대로 두고, 여기서 정한 이름이 사이트 공통 이름이 된다.
    function setupNicknameField(nickInput, saved) {
      const field = nickInput.closest(".nickname-field");
      if (!field) return;
      const label = field.querySelector(".nickname-label");
      let chip = field.querySelector(".nick-chip");
      if (!saved) {
        field.classList.remove("has-nick");
        if (label) label.textContent = "내 연구원 이름(닉네임)을 정해 주세요";
        nickInput.placeholder = "닉네임 입력 (선택) — 다음부터는 묻지 않아요";
        if (chip) chip.hidden = true;
        return;
      }
      field.classList.add("has-nick");
      if (!chip) {
        chip = document.createElement("p");
        chip.className = "nick-chip";
        field.insertBefore(chip, field.firstChild);
      }
      chip.hidden = false;
      chip.innerHTML = "";
      const who = document.createElement("span");
      who.textContent = `🧪 ${saved}님으로 테스트해요`;
      const change = document.createElement("button");
      change.type = "button";
      change.className = "nick-change";
      change.textContent = "바꾸기";
      change.addEventListener("click", () => {
        field.classList.remove("has-nick");
        chip.hidden = true;
        if (label) label.textContent = "바꿀 이름을 입력해 주세요";
        nickInput.focus();
        nickInput.select();
      });
      chip.appendChild(who);
      chip.appendChild(change);
    }

    // ---------- 퀴즈 ----------
    function renderQuestion() {
      const total = config.questions.length;
      const q = config.questions[state.index];
      const pct = Math.round((state.index / total) * 100);

      $("progress-fill").style.width = pct + "%";
      setText("quiz-count", `${state.index + 1} / ${total}`);
      setText("quiz-question", q.text);

      // 희망편·절망편 테스트(config.endings)의 위기 질문: 질문 위에 "⚠️ 위기 상황" 표시
      const qEl = $("quiz-question");
      let fateEl = $("quiz-fate");
      if (q.fate && !fateEl && qEl) {
        fateEl = document.createElement("div");
        fateEl.id = "quiz-fate";
        fateEl.className = "quiz-fate";
        qEl.insertAdjacentElement("beforebegin", fateEl);
      }
      if (fateEl) {
        fateEl.hidden = !q.fate;
        fateEl.textContent = (config.endings && config.endings.fateLabel) || "⚠️ 위기 상황";
      }
      const screenQuiz = $("screen-quiz");
      if (screenQuiz) screenQuiz.classList.toggle("is-fate", !!q.fate);

      const backBtn = $("quiz-back-btn");
      if (backBtn) backBtn.hidden = state.index === 0;

      // 직전 탭의 포커스가 남지 않게 하고, 새 질문이 그려진 직후 잠깐은 탭을 무시한다
      // (모바일에서 빠른 연속 탭·더블탭이 다음 질문 답으로 바로 들어가는 것 방지)
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      state.renderedAt = Date.now();

      const optionsWrap = $("quiz-options");
      optionsWrap.innerHTML = "";
      q.options.forEach((opt) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "option-btn";
        btn.textContent = opt.text;
        const prev = state.answers[state.index];
        const chosen = prev && (prev.text ? prev.text === opt.text : prev.dir === opt.dir);
        if (chosen) btn.classList.add("selected");
        btn.addEventListener("click", () => selectOption(opt));
        optionsWrap.appendChild(btn);
      });
    }

    function selectOption(opt) {
      if (Date.now() - state.renderedAt < OPTION_TAP_GUARD_MS) return;
      const q = config.questions[state.index];
      state.answers[state.index] = { axis: opt.axis, dir: opt.dir, text: opt.text, fate: !!q.fate, risk: !!opt.risk };
      const total = config.questions.length;
      if (state.index < total - 1) {
        state.index += 1;
        renderQuestion();
      } else {
        $("progress-fill").style.width = "100%";
        finishQuiz();
      }
    }

    function goBack() {
      if (state.index === 0) return;
      state.index -= 1;
      renderQuestion();
    }

    function finishQuiz() {
      const type = computeType(state.answers);
      // 희망편·절망편(config.endings, 선택 기능): 위기 질문에서 무모한 선택(risk)이 threshold 번 이상이면 절망편
      let ending = null;
      let fateChoices = null;
      if (config.endings) {
        fateChoices = state.answers.filter((a) => a && a.fate).map((a) => ({ text: a.text, risk: a.risk }));
        const risky = fateChoices.filter((a) => a.risk).length;
        ending = risky >= (config.endings.threshold || 2) ? "bad" : "good";
      }
      const r = resolveResult(type, ending);
      track("test_complete", { test_id: config.meta.id, result_name: r ? r.name : "" });
      showResult(type, { shared: false, ending, fateChoices });
    }

    // 결말이 있는 테스트는 results[type].bad 를 덮어써서 절망편을 만든다(궁합 등 나머지는 공통).
    function resolveResult(type, ending) {
      const base = config.results[type];
      if (!base) return null;
      if (config.endings && ending === "bad" && base.bad) return Object.assign({}, base, base.bad);
      return base;
    }

    // 결과 화면의 결말 블록: 희망편/절망편 표시 + 운명을 가른 선택 (다른 결말 보기 버튼은 2026-12-12 요청으로 뺌)
    function renderEnding(type, opts, ending) {
      const tagEl = $("result-tagline");
      let box = $("result-ending");
      if (!config.endings) {
        if (box) box.hidden = true;
        return;
      }
      if (!box && tagEl) {
        box = document.createElement("div");
        box.id = "result-ending";
        box.className = "result-ending";
        tagEl.insertAdjacentElement("afterend", box);
      }
      if (!box) return;
      const E = config.endings;
      const info = (ending === "bad" ? E.bad : E.good) || {};
      box.hidden = false;
      box.className = "result-ending is-" + ending;
      let html = `<div class="ending-pill">${escapeHtml((info.emoji || "") + " " + (info.label || ""))}</div>`;
      const choices = opts.fateChoices;
      if (choices && choices.length) {
        const risky = choices.filter((c) => c.risk);
        if (ending === "bad") {
          html += `<div class="ending-why"><b>운명을 가른 선택</b><ul>${risky.map((c) => `<li>${escapeHtml(c.text)}</li>`).join("")}</ul></div>`;
        } else {
          html += `<div class="ending-why"><b>위기 ${choices.length}번 중 ${choices.length - risky.length}번 참았어요</b>${risky.length ? `<ul><li>아슬아슬했던 순간: ${escapeHtml(risky[0].text)}</li></ul>` : ""}</div>`;
        }
      }
      box.innerHTML = html;
    }

    // ---------- 결과 ----------
    // 결과별 "따라 하는 법"(선택, results[].howto = [{label, text}]). 쓰는 테스트에서만
    // 설명 아래에 블록을 만들고, 다른 테스트의 화면·마크업은 그대로 둔다. 결과 이미지 카드에는 넣지 않는다.
    function renderHowto(result) {
      let el = $("result-howto");
      const items = result.howto || [];
      if (!el) {
        if (!items.length) return;
        const traits = $("result-traits");
        if (!traits) return;
        el = document.createElement("div");
        el.className = "result-howto";
        el.id = "result-howto";
        traits.parentNode.insertBefore(el, traits);
      }
      el.hidden = !items.length;
      el.innerHTML = "";
      if (!items.length) return;
      const title = document.createElement("p");
      title.className = "result-howto-title";
      title.textContent = config.howtoTitle || "이렇게 따라 해 보세요";
      el.appendChild(title);
      const list = document.createElement("dl");
      items.forEach((item) => {
        const dt = document.createElement("dt");
        dt.textContent = item.label;
        const dd = document.createElement("dd");
        dd.textContent = item.text;
        list.appendChild(dt);
        list.appendChild(dd);
      });
      el.appendChild(list);
    }

    // 결과를 다른 코너로 이어 주는 작은 링크(선택, config.resultLink = { label, href, event, key }). 직접 끝낸 결과에만 나온다.
    // href 의 {key} 자리에 results[type][key] 값이 들어간다 (dev.md #101)
    function renderResultLink(result, shared) {
      const L = config.resultLink;
      const val = L && result[L.key];
      let a = $("result-link");
      if (!val || shared) {
        if (a) a.hidden = true;
        return;
      }
      const actions = document.querySelector(".result-actions");
      if (!actions) return;
      if (!a) {
        a = document.createElement("a");
        a.id = "result-link";
        a.className = "result-link";
        actions.insertAdjacentElement("afterend", a);
      }
      a.hidden = false;
      a.textContent = L.label;
      a.href = L.href.replace("{key}", encodeURIComponent(val));
      a.onclick = () => track(L.event || "result_link", { test_id: config.meta.id, result_key: val });
    }

    function showResult(type, opts) {
      opts = opts || {};
      const ending = config.endings ? (opts.ending === "bad" ? "bad" : "good") : null;
      const result = resolveResult(type, ending);
      if (!result) {
        // 방어 코드: 알 수 없는 타입이면 인트로로
        showScreen("intro");
        renderIntro();
        return;
      }
      const shared = !!(opts && opts.shared);
      // "내 연구원"(profile.js, dev.md #52): 직접 끝낸 결과에만 경험치·칭호·상장 반영.
      // profile.js 가 없으면 아무 일도 하지 않는다. 판정을 위해 saveToArchive 보다 먼저 부른다.
      let reward = null;
      if (!shared && window.Profile) {
        try {
          reward = window.Profile.recordResult(config.meta.id, type);
        } catch (e) {
          reward = null;
        }
      }
      if (!shared) saveToArchive(config.meta.id, type, ending);
      if (window.Profile) window.Profile.renderReward(reward);
      // 공유 링크로 들어온 경우 URL의 닉네임(보낸 사람)을, 아니면 방금
      // 입력한 내 닉네임을 결과 화면 전체에서 이어서 쓴다.
      const sharerNickname = shared ? (opts && opts.sharerNickname) || "" : "";
      const rawNickname = shared ? sharerNickname : state.nickname;
      const displayName = getDisplayName(rawNickname);

      setText(
        "result-badge",
        shared
          ? (sharerNickname ? `${displayName}이 보낸 결과예요 👀` : "친구의 결과예요 👀")
          : `${displayName}의 결과가 나왔어요 🎉`
      );
      setText("result-emoji", result.emoji);
      setText("result-name", result.name);
      setText("result-tagline", result.tagline);
      setText("result-desc", result.desc);
      renderEnding(type, opts, ending);
      renderHowto(result);
      renderResultLink(result, shared);

      const traitsEl = $("result-traits");
      traitsEl.innerHTML = "";
      (result.traits || []).forEach((t) => {
        const li = document.createElement("li");
        li.textContent = t;
        traitsEl.appendChild(li);
      });

      const matchEl = $("result-match");
      if (result.match && config.results[result.match]) {
        const m = config.results[result.match];
        matchEl.hidden = false;
        matchEl.innerHTML = "";
        const label = document.createElement("span");
        label.className = "result-match-label";
        label.textContent = "잘 맞는 궁합";
        const value = document.createElement("span");
        value.className = "result-match-value";
        value.textContent = `${m.emoji} ${m.name}`;
        matchEl.appendChild(label);
        matchEl.appendChild(value);
      } else if (matchEl) {
        matchEl.hidden = true;
      }

      // 잘 안 맞는 궁합 (dev.md #65): config 에 mismatch 가 있으면 그것, 없으면 네 글자를 모두 뒤집은 결과.
      // 화면에는 이름·이모지만 (내부 코드는 노출하지 않음). 자리는 잘 맞는 궁합 바로 아래에 만든다.
      let mismatchEl = $("result-mismatch");
      if (!mismatchEl && matchEl) {
        mismatchEl = document.createElement("div");
        mismatchEl.className = "result-match result-mismatch";
        mismatchEl.id = "result-mismatch";
        mismatchEl.hidden = true;
        matchEl.insertAdjacentElement("afterend", mismatchEl);
      }
      const mismatchKey = result.mismatch || oppositeCode(type);
      const mm = mismatchKey && mismatchKey !== type && mismatchKey !== result.match ? config.results[mismatchKey] : null;
      if (mismatchEl && mm) {
        mismatchEl.hidden = false;
        mismatchEl.innerHTML = "";
        const label = document.createElement("span");
        label.className = "result-match-label";
        label.textContent = "잘 안 맞는 궁합";
        const value = document.createElement("span");
        value.className = "result-match-value";
        value.textContent = `${mm.emoji} ${mm.name}`;
        mismatchEl.appendChild(label);
        mismatchEl.appendChild(value);
      } else if (mismatchEl) {
        mismatchEl.hidden = true;
      }
      // 두 줄이 다 있으면 한 묶음처럼 간격을 좁힌다
      if (matchEl) matchEl.classList.toggle("has-pair", !matchEl.hidden && !!mismatchEl && !mismatchEl.hidden);

      const saveCardBtn = $("save-card-btn");
      if (saveCardBtn) {
        saveCardBtn.textContent = "이미지로 저장 🖼️";
        saveCardBtn.onclick = () => saveResultCard(result, displayName);
      }

      const shareBtn = $("share-btn");
      shareBtn.textContent = "링크 공유하기";
      shareBtn.onclick = () => shareResult(type, result, rawNickname, ending);

      const retakeBtn = $("retake-btn");
      retakeBtn.textContent = shared ? "나도 테스트 하러가기 →" : "다시 테스트하기";
      retakeBtn.onclick = () => {
        if (shared) {
          const url = new URL(window.location.href);
          url.search = "";
          window.location.href = url.toString();
        } else {
          restart();
        }
      };

      renderRecommendations();

      showScreen("result");
      loadHtml2Canvas().catch(() => {}); // 결과를 보는 동안 미리 받아 둔다(저장 버튼을 누르면 바로 만들도록)
    }

    // ---------- 다른 테스트 추천 ----------
    function renderRecommendations() {
      const section = $("result-recommend");
      const list = $("result-recommend-list");
      if (!section || !list) return;

      const all = Array.isArray(window.TESTS) ? window.TESTS : [];
      const currentId = config.meta && config.meta.id;
      const others = all.filter((t) => t.status === "live" && t.id !== currentId);

      if (others.length === 0) {
        section.hidden = true;
        return;
      }

      const picked = shuffle(others.slice()).slice(0, 2);

      list.innerHTML = "";
      picked.forEach((t) => {
        const a = document.createElement("a");
        a.className = "test-card live";
        a.href = "../../" + t.path;
        a.addEventListener("click", () => track("recommend_click", { from: currentId, to: t.id }));

        const emoji = document.createElement("div");
        emoji.className = "test-card-emoji";
        emoji.style.background = t.color || "#f1e8dd";
        emoji.textContent = t.emoji;

        const body = document.createElement("div");
        body.className = "test-card-body";

        const title = document.createElement("p");
        title.className = "test-card-title";
        title.textContent = t.title;

        const sub = document.createElement("p");
        sub.className = "test-card-sub";
        sub.textContent = t.subtitle;

        body.appendChild(title);
        body.appendChild(sub);

        const badge = document.createElement("span");
        badge.className = "test-card-badge";
        badge.textContent = "테스트 하기";

        a.appendChild(emoji);
        a.appendChild(body);
        a.appendChild(badge);
        list.appendChild(a);
      });

      section.hidden = false;
    }

    function shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    }

    function shareResult(type, result, rawNickname, ending) {
      track("share_link", { test_id: config.meta.id, result_name: result.name });
      const url = buildShareUrl(type, rawNickname, ending);
      const displayName = getDisplayName(rawNickname);
      const shareText = (config.share && config.share.textTemplate)
        ? config.share.textTemplate.replace("{name}", result.name).replace("{nickname}", displayName)
        : `${displayName}은 ${result.name}래! 너는 어떤 결과일지 궁금하지 않아?`;

      if (navigator.share) {
        navigator
          .share({ title: config.meta.title, text: shareText, url })
          .catch(() => {
            /* 사용자가 공유를 취소한 경우 등은 무시 */
          });
        return;
      }

      copyToClipboard(url);
    }

    // ---------- 결과 이미지 카드 ----------
    function saveResultCard(result, displayName) {
      track("save_image", { test_id: config.meta.id, result_name: result.name });
      const saveBtn = $("save-card-btn");
      const originalLabel = saveBtn ? saveBtn.textContent : "";
      const resetBtn = () => {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.textContent = originalLabel;
        }
      };
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = "카드 만드는 중...";
      }

      let card = null;
      loadHtml2Canvas()
        .then((html2canvas) => {
          card = buildShareCard(result, displayName);
          document.body.appendChild(card);
          return html2canvas(card, { scale: 1, backgroundColor: null });
        })
        .then((canvas) => {
          if (card.parentNode) document.body.removeChild(card);
          canvas.toBlob((blob) => {
            if (!blob) {
              showToast("이미지 생성에 실패했어요. 다시 시도해주세요.");
              resetBtn();
              return;
            }
            deliverCardImage(blob, result, displayName);
            resetBtn();
          }, "image/png");
        })
        .catch(() => {
          if (card && card.parentNode) document.body.removeChild(card);
          showToast(card ? "이미지 생성에 실패했어요. 다시 시도해주세요." : "이미지 생성 기능을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해주세요.");
          resetBtn();
        });
    }

    function buildShareCard(result, displayName) {
      const card = document.createElement("div");
      card.style.cssText = [
        "position:fixed",
        "left:-9999px",
        "top:0",
        "width:1080px",
        "height:1350px",
        "display:flex",
        "flex-direction:column",
        "align-items:center",
        "justify-content:center",
        "box-sizing:border-box",
        "padding:100px 90px",
        "background:var(--bg)",
        "font-family:'Pretendard Variable',Pretendard,'Noto Sans KR',-apple-system,BlinkMacSystemFont,'Malgun Gothic',sans-serif",
        "text-align:center",
      ].join(";");

      const traitsHtml = (result.traits || [])
        .map(
          (t) =>
            `<div style="background:var(--card-bg);border:2px solid var(--border);border-radius:20px;padding:18px 30px;font-size:28px;font-weight:700;color:var(--text);margin:10px 0;">✓ ${escapeHtml(t)}</div>`
        )
        .join("");

      card.innerHTML = `
        <div style="display:flex;align-items:center;gap:14px;font-size:32px;font-weight:800;color:var(--accent-dark);letter-spacing:0.02em;"><img src="${SITE_LOGO_SRC}" width="52" height="52" alt="" style="display:block;" />${SITE_NAME}</div>
        <div style="font-size:28px;font-weight:700;color:var(--text-sub);margin-top:16px;">${escapeHtml(displayName)}의 결과</div>
        <div style="font-size:220px;margin:36px 0 20px;line-height:1;">${result.emoji}</div>
        <div style="font-size:76px;font-weight:800;color:var(--text);line-height:1.3;">${escapeHtml(result.name)}</div>
        <div style="font-size:36px;font-weight:700;color:var(--accent-dark);margin-top:18px;">${escapeHtml(result.tagline)}</div>
        <div style="font-size:30px;color:var(--text);line-height:1.7;margin-top:40px;max-width:840px;">${escapeHtml(result.desc)}</div>
        <div style="display:flex;flex-direction:column;align-items:stretch;width:100%;max-width:840px;margin-top:50px;">${traitsHtml}</div>
        <div style="font-size:26px;color:var(--text-sub);margin-top:60px;">${escapeHtml(config.meta.title.split("|")[0].trim())} · ${SITE_NAME}에서 나도 해보기</div>
      `;

      return card;
    }

    function deliverCardImage(blob, result, displayName) {
      const safeName = (result.name || "result").replace(/\s+/g, "");
      const fileName = `${SITE_NAME}_${safeName}.png`;
      let file = null;
      try {
        file = new File([blob], fileName, { type: "image/png" });
      } catch (e) {
        file = null;
      }

      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        const shareText = (config.share && config.share.textTemplate)
          ? config.share.textTemplate.replace("{name}", result.name).replace("{nickname}", displayName)
          : "";
        navigator
          .share({ files: [file], title: config.meta.title, text: shareText })
          .catch(() => {
            /* 사용자가 공유를 취소한 경우 등은 무시 */
          });
        return;
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast("이미지가 저장됐어요! 갤러리에서 확인해보세요 🖼️");
    }

    function escapeHtml(str) {
      const div = document.createElement("div");
      div.textContent = str == null ? "" : String(str);
      return div.innerHTML;
    }

    function copyToClipboard(text) {
      const done = () => showToast("링크가 복사됐어요! 친구에게 붙여넣기 해보세요 📋");
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
      } else {
        fallbackCopy(text, done);
      }
    }

    function fallbackCopy(text, done) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        done();
      } catch (e) {
        showToast("복사에 실패했어요. 직접 주소창의 링크를 복사해주세요.");
      }
      document.body.removeChild(ta);
    }

    let toastTimer = null;
    function showToast(msg) {
      const toast = $("toast");
      if (!toast) return;
      toast.textContent = msg;
      toast.classList.add("show");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove("show"), 2400);
    }

    function restart() {
      state.index = 0;
      state.answers = new Array(config.questions.length).fill(null);
      showScreen("intro");
      renderIntro();
    }

    // ---------- 초기 진입 ----------
    const backBtn = $("quiz-back-btn");
    if (backBtn) backBtn.addEventListener("click", goBack);

    const startBtn = $("start-btn");
    if (startBtn) {
      startBtn.addEventListener("click", () => {
        const nickInput = $("nickname-input");
        state.nickname = nickInput ? nickInput.value.trim() : "";
        try {
          localStorage.setItem(NICKNAME_KEY, state.nickname);
        } catch (e) {
          /* 시크릿 모드 등 localStorage 접근 불가 시 그냥 이번 판만 기억 */
        }
        state.index = 0;
        track("test_start", { test_id: config.meta.id });
        showScreen("quiz");
        renderQuestion();
      });
    }

    const sharedType = getParam("r");
    if (sharedType && config.results[sharedType.toUpperCase()]) {
      renderIntro(); // 홈 링크 등 배경 텍스트 채워두기
      showResult(sharedType.toUpperCase(), { shared: true, sharerNickname: getParam("n"), ending: getParam("e") === "bad" ? "bad" : "good" });
    } else {
      renderIntro();
      showScreen("intro");
    }
  }

  function setText(id, text) {
    const el = $(id);
    if (el && text != null) el.textContent = text;
  }

  window.MbtiEngine = { init: initQuiz };
})();
