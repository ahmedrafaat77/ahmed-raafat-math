(() => {
  const cfg = window.SITE_CONFIG;
  const KEY_STORAGE = "ahmed_math_gemini_key_v1";
  const $ = (sel) => document.querySelector(sel);
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (m) => {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m];
    });

  const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const pick = (arr) => arr[rand(0, arr.length - 1)];
  const shuffle = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const gcd = (a, b) => (b === 0 ? Math.abs(a) : gcd(b, a % b));

  let currentQuestions = [];
  let currentSource = "مولّد سريع (محلي)";

  let toastTimer = null;
  function showToast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function makeMcqOptions(correctVal, wrongVals) {
    const unique = new Set([String(correctVal)]);
    for (const w of wrongVals) {
      if (unique.size >= 4) break;
      const str = String(w);
      if (str !== String(correctVal)) unique.add(str);
    }
    let fallbackOffset = 1;
    while (unique.size < 4) {
      const num = Number(correctVal);
      if (Number.isFinite(num)) {
        unique.add(String(num + fallbackOffset));
      } else {
        unique.add(`${correctVal} (${fallbackOffset})`);
      }
      fallbackOffset += 1;
    }
    const opts = shuffle([...unique]);
    return { options: opts, answerText: String(correctVal) };
  }

  // --- Built-in Randomized Math Engine (works with zero API key) ---
  function genPrimaryQuestion(difficulty, wantMcq) {
    const maxN = difficulty === "easy" ? 9 : difficulty === "medium" ? 15 : 25;
    const type = pick(["arith", "fraction", "perimeter", "area", "word"]);

    if (type === "arith") {
      const a = rand(3, maxN);
      const b = rand(2, difficulty === "easy" ? 9 : 12);
      const c = rand(2, 10);
      const ans = a * b + c;
      const q = `احسب قيمة:  (${a} × ${b}) + ${c}`;
      const steps = `أولاً نضرب: ${a} × ${b} = ${a * b}، ثم نجمع: ${a * b} + ${c} = ${ans}.`;
      return wantMcq
        ? { question: q, type: "mcq", ...makeMcqOptions(ans, [ans + 2, ans - b, a + b + c]), steps }
        : { question: q, type: "open", answerText: String(ans), steps };
    }

    if (type === "fraction") {
      const d1 = pick(difficulty === "easy" ? [4, 6, 8] : [4, 5, 6, 8, 10]);
      const n1 = rand(1, d1 - 1);
      const n2 = rand(1, d1 - 1);
      const sumN = n1 + n2;
      const g = gcd(sumN, d1);
      const sn = sumN / g;
      const sd = d1 / g;
      const ans = sd === 1 ? `${sn}` : `${sn}/${sd}`;
      const q = `أوجد ناتج الجمع في أبسط صورة:  ${n1}/${d1} + ${n2}/${d1}`;
      const steps = `المقام موحّد (${d1}): نجمع البسطين ${n1} + ${n2} = ${sumN} فنحصل على ${sumN}/${d1}، وبالتبسيط تصبح ${ans}.`;
      return wantMcq
        ? {
            question: q,
            type: "mcq",
            ...makeMcqOptions(ans, [`${sumN}/${d1 * 2}`, `${sn + 1}/${sd || 1}`, `${n1 + n2}/${d1 + 1}`]),
            steps,
          }
        : { question: q, type: "open", answerText: ans, steps };
    }

    if (type === "perimeter") {
      const l = rand(4, maxN);
      const w = rand(3, l);
      const ans = 2 * (l + w);
      const q = `مستطيل طوله ${l} سم وعرضه ${w} سم، أوجد محيطه.`;
      const steps = `محيط المستطيل = 2 × (الطول + العرض) = 2 × (${l} + ${w}) = 2 × ${l + w} = ${ans} سم.`;
      return wantMcq
        ? { question: q, type: "mcq", ...makeMcqOptions(`${ans} سم`, [`${l * w} سم`, `${l + w} سم`, `${ans + 4} سم`]), steps }
        : { question: q, type: "open", answerText: `${ans} سم`, steps };
    }

    if (type === "area") {
      const l = rand(4, maxN);
      const w = rand(3, 12);
      const ans = l * w;
      const q = `أوجد مساحة مستطيل طوله ${l} سم وعرضه ${w} سم.`;
      const steps = `مساحة المستطيل = الطول × العرض = ${l} × ${w} = ${ans} سم².`;
      return wantMcq
        ? { question: q, type: "mcq", ...makeMcqOptions(`${ans} سم²`, [`${2 * (l + w)} سم²`, `${ans + w} سم²`, `${ans - l} سم²`]), steps }
        : { question: q, type: "open", answerText: `${ans} سم²`, steps };
    }

    // word problem
    const price = rand(3, difficulty === "easy" ? 8 : 15);
    const qty = rand(3, 9);
    const paid = price * qty + rand(5, 20);
    const change = paid - price * qty;
    const q = `اشترى طالب ${qty} دفاتر سعر الواحد ${price} ريال، ودفع ${paid} ريال. كم الباقي؟`;
    const steps = `ثمن الدفاتر = ${qty} × ${price} = ${price * qty} ريال. الباقي = ${paid} − ${price * qty} = ${change} ريال.`;
    return wantMcq
      ? {
          question: q,
          type: "mcq",
          ...makeMcqOptions(`${change} ريال`, [`${change + 3} ريال`, `${paid - price} ريال`, `${price * qty} ريال`]),
          steps,
        }
      : { question: q, type: "open", answerText: `${change} ريال`, steps };
  }

  function genPrepQuestion(difficulty, wantMcq) {
    const type = pick(["linear", "triangle", "percent", "pythagoras", "expand"]);

    if (type === "linear") {
      const x = rand(2, difficulty === "easy" ? 9 : 14);
      const a = rand(2, difficulty === "easy" ? 5 : 8);
      const b = rand(1, 15);
      const op = pick(["+", "-"]);
      const rhs = op === "+" ? a * x + b : a * x - b;
      const q = `حل المعادلة لإيجاد قيمة x:   ${a}x ${op === "+" ? "+" : "−"} ${b} = ${rhs}`;
      const steps =
        op === "+"
          ? `نطرح ${b} من الطرفين: ${a}x = ${rhs - b}، ثم نقسم على ${a} ⇒ x = ${x}.`
          : `نضيف ${b} للطرفين: ${a}x = ${rhs + b}، ثم نقسم على ${a} ⇒ x = ${x}.`;
      return wantMcq
        ? { question: q, type: "mcq", ...makeMcqOptions(`x = ${x}`, [`x = ${x + 1}`, `x = ${x - 1}`, `x = ${x + 2}`]), steps }
        : { question: q, type: "open", answerText: `x = ${x}`, steps };
    }

    if (type === "triangle") {
      const a1 = rand(35, 80);
      const a2 = rand(30, 75);
      const ans = 180 - a1 - a2;
      const q = `مثلث قياس زاويتين فيه ${a1}° و ${a2}°، أوجد قياس الزاوية الثالثة.`;
      const steps = `مجموع زوايا المثلث الداخلية = 180°. إذن الزاوية الثالثة = 180° − (${a1}° + ${a2}°) = ${ans}°.`;
      return wantMcq
        ? { question: q, type: "mcq", ...makeMcqOptions(`${ans}°`, [`${ans + 10}°`, `${ans - 5}°`, `${90 - Math.min(a1, 70)}°`]), steps }
        : { question: q, type: "open", answerText: `${ans}°`, steps };
    }

    if (type === "percent") {
      const p = pick(difficulty === "easy" ? [10, 20, 25, 50] : [15, 20, 30, 40, 75]);
      const base = pick([80, 120, 200, 240, 300, 400]);
      const ans = (p / 100) * base;
      const q = `أوجد قيمة ${p}% من العدد ${base}.`;
      const steps = `${p}% من ${base} = (${p} ÷ 100) × ${base} = ${ans}.`;
      return wantMcq
        ? { question: q, type: "mcq", ...makeMcqOptions(ans, [ans + 10, ans * 2, Math.max(1, ans - 10)]), steps }
        : { question: q, type: "open", answerText: String(ans), steps };
    }

    if (type === "pythagoras") {
      const triples = [
        [3, 4, 5],
        [6, 8, 10],
        [5, 12, 13],
        [9, 12, 15],
        [8, 15, 17],
      ];
      const [a, b, c] = pick(difficulty === "easy" ? triples.slice(0, 2) : triples);
      const q = `مثلث قائم الزاوية طولا ضلعي القائمة فيه ${a} سم و ${b} سم. أوجد طول الوتر.`;
      const steps = `حسب نظرية فيثاغورس: الوتر² = ${a}² + ${b}² = ${a * a} + ${b * b} = ${c * c}، إذن الوتر = √${c * c} = ${c} سم.`;
      return wantMcq
        ? { question: q, type: "mcq", ...makeMcqOptions(`${c} سم`, [`${a + b} سم`, `${c + 1} سم`, `${c - 1} سم`]), steps }
        : { question: q, type: "open", answerText: `${c} سم`, steps };
    }

    // expand
    const k = rand(2, 6);
    const m = rand(2, 9);
    const ans = `${k}x + ${k * m}`;
    const q = `فك القوس وبسّط:   ${k}(x + ${m})`;
    const steps = `نوزّع الضرب على الجمع: ${k} × x + ${k} × ${m} = ${ans}.`;
    return wantMcq
      ? { question: q, type: "mcq", ...makeMcqOptions(ans, [`${k}x + ${m}`, `${k + 1}x + ${k * m}`, `${k}x + ${k + m}`]), steps }
      : { question: q, type: "open", answerText: ans, steps };
  }

  function genSecondaryQuestion(difficulty, wantMcq) {
    const type = pick(["derivative", "limit", "trig", "quadratic", "evalFunc"]);

    if (type === "derivative") {
      const a = rand(2, 6);
      const n = difficulty === "easy" ? 2 : pick([2, 3, 4]);
      const b = rand(2, 9);
      const c = rand(1, 10);
      const f = `f(x) = ${a}x^${n} + ${b}x − ${c}`;
      const ans = n === 2 ? `${a * 2}x + ${b}` : `${a * n}x^${n - 1} + ${b}`;
      const q = `أوجد المشتقة الأولى f'(x) للدالة:   ${f}`;
      const steps = `نستخدم قاعدة القوة: مشتقة ${a}x^${n} هي ${a * n}x^${n - 1 === 1 ? "" : n - 1}، ومشتقة ${b}x هي ${b}، ومشتقة الثابت صفر. إذن f'(x) = ${ans}.`;
      return wantMcq
        ? {
            question: q,
            type: "mcq",
            ...makeMcqOptions(ans, [`${a}x^${n - 1} + ${b}`, `${a * n}x^${n} + ${b}`, `${a * n}x^${n - 1} − ${c}`]),
            steps,
          }
        : { question: q, type: "open", answerText: ans, steps };
    }

    if (type === "limit") {
      const a = rand(2, 7);
      const ans = 2 * a;
      const q = `احسب النهاية:   lim (x → ${a})  (x² − ${a * a}) / (x − ${a})`;
      const steps = `نحلّل البسط فرق بين مربعين: (x − ${a})(x + ${a}) / (x − ${a}) = x + ${a}، وبالتعويض عند x = ${a} نحصل على ${ans}.`;
      return wantMcq
        ? { question: q, type: "mcq", ...makeMcqOptions(ans, [a, a * a, 0]), steps }
        : { question: q, type: "open", answerText: String(ans), steps };
    }

    if (type === "trig") {
      const bank = [
        { q: "أوجد قيمة:  sin(30°) + cos(60°)", ans: "1", steps: "sin(30°) = 0.5 و cos(60°) = 0.5، إذن المجموع = 1.", wrong: ["0.5", "√3", "2"] },
        { q: "ما قيمة tan(45°)؟", ans: "1", steps: "tan(45°) = sin(45°) / cos(45°) = 1.", wrong: ["0", "√2", "1/2"] },
        { q: "إذا كان cos(θ) = 1/2 و θ زاوية حادة، فما قيمة θ؟", ans: "60°", steps: "من النسب المثلثية للزوايا الخاصة: cos(60°) = 1/2.", wrong: ["30°", "45°", "90°"] },
        { q: "ما قيمة sin²(θ) + cos²(θ) لأي زاوية θ؟", ans: "1", steps: "هذه المتطابقة المثلثية الأساسية دائماً تساوي 1.", wrong: ["0", "2", "sin(2θ)"] },
      ];
      const item = pick(bank);
      return wantMcq
        ? { question: item.q, type: "mcq", ...makeMcqOptions(item.ans, item.wrong), steps: item.steps }
        : { question: item.q, type: "open", answerText: item.ans, steps: item.steps };
    }

    if (type === "quadratic") {
      const r1 = rand(1, 6);
      const r2 = rand(1, 6);
      const sum = r1 + r2;
      const prod = r1 * r2;
      const q = `أوجد جذور المعادلة التربيعية:   x² − ${sum}x + ${prod} = 0`;
      const ans = r1 === r2 ? `x = ${r1}` : `x = ${Math.min(r1, r2)} أو x = ${Math.max(r1, r2)}`;
      const steps = `بالتحليل: (x − ${r1})(x − ${r2}) = 0، إذن الجذور هي ${ans}.`;
      return wantMcq
        ? {
            question: q,
            type: "mcq",
            ...makeMcqOptions(ans, [`x = −${r1} أو x = −${r2}`, `x = ${r1 + 1} أو x = ${r2}`, `x = ${prod}`]),
            steps,
          }
        : { question: q, type: "open", answerText: ans, steps };
    }

    // evalFunc
    const a = rand(2, 5);
    const b = rand(1, 7);
    const xVal = rand(2, 5);
    const ans = a * xVal * xVal - b * xVal + 1;
    const q = `إذا كانت f(x) = ${a}x² − ${b}x + 1، فأوجد f(${xVal}).`;
    const steps = `نعوّض بـ x = ${xVal}: ${a}(${xVal})² − ${b}(${xVal}) + 1 = ${a * xVal * xVal} − ${b * xVal} + 1 = ${ans}.`;
    return wantMcq
      ? { question: q, type: "mcq", ...makeMcqOptions(ans, [ans + b, ans - 2, a * xVal - b]), steps }
      : { question: q, type: "open", answerText: String(ans), steps };
  }

  function generateLocalWorksheet(opts) {
    const questions = [];
    const seen = new Set();
    let guard = 0;

    while (questions.length < opts.count && guard < 120) {
      guard += 1;
      const wantMcq =
        opts.qType === "mcq" ? true : opts.qType === "open" ? false : questions.length % 2 === 0;
      const item =
        opts.stageId === "primary"
          ? genPrimaryQuestion(opts.difficulty, wantMcq)
          : opts.stageId === "prep"
            ? genPrepQuestion(opts.difficulty, wantMcq)
            : genSecondaryQuestion(opts.difficulty, wantMcq);

      if (seen.has(item.question) && guard < 80) continue;
      seen.add(item.question);
      questions.push(item);
    }
    return questions;
  }

  // --- Gemini Interactions API (v1 stable, structured JSON output) ---
  async function generateWithGemini(opts) {
    const endpointMode = $("#geminiEndpointMode").value;
    const apiKey = $("#geminiApiKey").value.trim();

    if (endpointMode === "direct" && !apiKey) {
      throw new Error("من فضلك أدخل مفتاح Gemini API أو اختر المولّد السريع الفوري.");
    }

    const stageObj = cfg.stages.find((s) => s.id === opts.stageId) || cfg.stages[0];
    const diffLabel =
      opts.difficulty === "easy" ? "سهل (تأسيس)" : opts.difficulty === "hard" ? "متقدّم للتميّز" : "متوسط";
    const typeLabel =
      opts.qType === "mcq"
        ? "جميع الأسئلة اختيار من متعدد (4 خيارات لكل سؤال)"
        : opts.qType === "open"
          ? "جميع الأسئلة مسائل مقالية مفتوحة بدون خيارات"
          : "خليط متوازن بين اختيار من متعدد (4 خيارات) ومسائل مقالية";

    const prompt = [
      `أنت مدرس رياضيات خبير في المناهج العربية.`,
      `أنشئ ورقة اختبار رياضيات باللغة العربية الفصحى الواضحة.`,
      `• المرحلة: ${stageObj.name} — الصف: ${opts.grade}`,
      `• المنهج: ${opts.curriculum}`,
      `• الدرس/الموضوع: ${opts.topic || "مراجعة عامة مناسبة للصف"}`,
      `• مستوى الصعوبة: ${diffLabel}`,
      `• عدد الأسئلة: ${opts.count} أسئلة بالضبط`,
      `• نوع الأسئلة: ${typeLabel}`,
      `تأكد أن جميع الحسابات الرياضية والنتائج صحيحة 100%. اكتب شرح الحل خطوة بخطوة في حقل steps.`,
    ].join("\n");

    const schema = {
      type: "object",
      properties: {
        questions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              question: { type: "string" },
              type: { type: "string", enum: ["mcq", "open"] },
              options: { type: "array", items: { type: "string" } },
              answerText: { type: "string" },
              steps: { type: "string" },
            },
            required: ["question", "type", "answerText", "steps"],
          },
        },
      },
      required: ["questions"],
    };

    const requestBody = {
      model: "gemini-helium",
      input: prompt,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema,
      },
    };

    const url =
      endpointMode === "proxy"
        ? "http://localhost:3001/api/generate-worksheet"
        : "https://generativelanguage.googleapis.com/v1/interactions";

    const headers = { "Content-Type": "application/json" };
    if (endpointMode === "direct") {
      headers["x-goog-api-key"] = apiKey;
    }

    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(requestBody),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = json?.error?.message || `فشل الاتصال (HTTP ${res.status})`;
      throw new Error(msg);
    }

    // REST returns output text inside steps[] -> model_output -> content[] -> text
    let textOut = json.output_text || "";
    if (!textOut && Array.isArray(json.steps)) {
      const chunks = [];
      for (const step of json.steps) {
        if (step.type === "model_output" && Array.isArray(step.content)) {
          for (const item of step.content) {
            if (item.type === "text" && item.text) chunks.push(item.text);
          }
        }
      }
      textOut = chunks.join("");
    }

    if (!textOut) {
      throw new Error("لم يتم استلام نص من Gemini API.");
    }

    const parsed = JSON.parse(textOut);
    if (!Array.isArray(parsed.questions) || !parsed.questions.length) {
      throw new Error("تنسيق الاستجابة غير متوقع.");
    }
    return parsed.questions;
  }

  // --- Rendering ---
  function renderWorksheet() {
    const title = $("#wsTitle").value.trim() || "اختبار رياضيات قصير";
    const grade = $("#wsGrade").value;
    const curriculum = $("#wsCurriculum").value;
    const topic = $("#wsTopic").value.trim();
    const studentName = $("#wsStudentName").value.trim();
    const showAnswers = $("#toggleAnswers").checked;
    const separatePage = $("#separateAnswerPage").checked;

    const todayStr = new Intl.DateTimeFormat("ar-EG", {
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(new Date());

    $("#sheetTitle").textContent = title;
    $("#answerSubtitle").textContent = `${title} — ${cfg.teacher.name}`;
    $("#sheetSubtitle").textContent = `${cfg.teacher.name} — ${cfg.teacher.title}`;
    $("#sheetFooterContact").textContent = `تمنياتي بالتوفيق والتميّز • ${cfg.teacher.name}`;
    $("#sheetStudentName").textContent = studentName || "........................................";
    $("#sheetDate").textContent = todayStr;
    $("#sheetGrade").textContent = grade;
    $("#sheetCurriculum").textContent = curriculum;
    $("#sheetTotalScore").textContent = `— / ${currentQuestions.length}`;
    $("#sheetSourceBadge").textContent = currentSource;

    const topicBar = $("#sheetTopicBar");
    if (topic) {
      topicBar.hidden = false;
      topicBar.textContent = `الموضوع: ${topic}`;
    } else {
      topicBar.hidden = true;
    }

    const letters = ["أ", "ب", "ج", "د"];
    $("#questionsList").innerHTML = currentQuestions
      .map((q, idx) => {
        const isMcq = q.type === "mcq" && Array.isArray(q.options) && q.options.length > 0;
        return `
        <li class="q-item">
          <div class="q-text">
            ${esc(q.question)}
            <span class="q-marks">(درجة واحدة)</span>
          </div>
          ${
            isMcq
              ? `<div class="q-options">
                  ${q.options
                    .slice(0, 4)
                    .map((opt, i) => `<div class="q-opt-item"><strong>${letters[i]})</strong> ${esc(opt)}</div>`)
                    .join("")}
                </div>`
              : `<div class="q-work-space" aria-label="مساحة للحل"></div>`
          }
        </li>
      `;
      })
      .join("");

    $("#answersList").innerHTML = currentQuestions
      .map(
        (q, idx) => `
      <li class="a-item">
        <div class="a-ans">س${idx + 1}: ${esc(q.answerText)}</div>
        <div class="a-steps">خطوات الحل: ${esc(q.steps || "")}</div>
      </li>
    `
      )
      .join("");

    const answerSheet = $("#answerSheet");
    answerSheet.classList.toggle("hidden", !showAnswers);
    answerSheet.classList.toggle("page-break", showAnswers && separatePage);
  }

  function buildWhatsAppWorksheetText() {
    const title = $("#wsTitle").value.trim() || "اختبار رياضيات قصير";
    const grade = $("#wsGrade").value;
    const topic = $("#wsTopic").value.trim();
    const letters = ["أ", "ب", "ج", "د"];

    const lines = [
      `📝 *${title}*`,
      `${cfg.teacher.name} | ${grade}${topic ? ` — ${topic}` : ""}`,
      `-------------------------`,
    ];

    currentQuestions.forEach((q, idx) => {
      lines.push(`\n${idx + 1}) ${q.question}`);
      if (q.type === "mcq" && Array.isArray(q.options)) {
        lines.push(q.options.slice(0, 4).map((o, i) => `   ${letters[i]}) ${o}`).join("\n"));
      }
    });

    lines.push(`\nبالتوفيق! أرسل صورة الحل للتصحيح 🌟`);
    return lines.join("\n");
  }

  // --- Init ---
  function populateGrades(stageId) {
    const stage = cfg.stages.find((s) => s.id === stageId) || cfg.stages[0];
    $("#wsGrade").innerHTML = stage.grades
      .map((g) => `<option value="${esc(g)}">${esc(g)}</option>`)
      .join("");
  }

  function initSelectors() {
    $("#wsTeacherLabel").textContent = `${cfg.teacher.name} — أسئلة فورية أو مخصّصة بالذكاء الاصطناعي مع نموذج إجابة`;
    $("#wsStage").innerHTML = cfg.stages
      .map((s) => `<option value="${s.id}">${esc(s.name)}</option>`)
      .join("");
    $("#wsCurriculum").innerHTML = [
      ...cfg.curricula,
      "قدرات وتحصيلي",
    ]
      .map((c) => `<option value="${esc(c)}">${esc(c)}</option>`)
      .join("");
    $("#wsStage").value = "prep";
    populateGrades("prep");

    const savedKey = localStorage.getItem(KEY_STORAGE) || "";
    if (savedKey) $("#geminiApiKey").value = savedKey;
  }

  function setStatus(text, isError = false) {
    const el = $("#genStatus");
    el.textContent = text;
    el.classList.toggle("error", isError);
  }

  function bindEvents() {
    $("#wsStage").addEventListener("change", (e) => populateGrades(e.target.value));

    document.querySelectorAll('input[name="genMode"]').forEach((radio) => {
      radio.addEventListener("change", () => {
        const isGemini = document.querySelector('input[name="genMode"]:checked').value === "gemini";
        $("#geminiSettings").hidden = !isGemini;
        $("#generateBtn").textContent = isGemini
          ? "✨ توليد الأسئلة بـ Gemini AI"
          : "🎲 توليد الاختبار الآن";
      });
    });

    $("#geminiEndpointMode").addEventListener("change", (e) => {
      $("#apiKeyWrap").style.display = e.target.value === "proxy" ? "none" : "block";
    });

    $("#geminiApiKey").addEventListener("input", (e) => {
      const val = e.target.value.trim();
      if (val) localStorage.setItem(KEY_STORAGE, val);
      else localStorage.removeItem(KEY_STORAGE);
    });

    ["#wsTitle", "#wsStudentName", "#wsGrade", "#wsCurriculum", "#wsTopic", "#toggleAnswers", "#separateAnswerPage"].forEach(
      (sel) => {
        $(sel).addEventListener("input", renderWorksheet);
        $(sel).addEventListener("change", renderWorksheet);
      }
    );

    $("#generatorForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const mode = document.querySelector('input[name="genMode"]:checked').value;
      const opts = {
        stageId: $("#wsStage").value,
        grade: $("#wsGrade").value,
        curriculum: $("#wsCurriculum").value,
        difficulty: $("#wsDifficulty").value,
        count: Number($("#wsCount").value) || 8,
        qType: $("#wsType").value,
        topic: $("#wsTopic").value.trim(),
      };

      const btn = $("#generateBtn");
      btn.disabled = true;
      setStatus(mode === "gemini" ? "جارٍ توليد الأسئلة عبر Gemini AI..." : "جارٍ تجهيز أسئلة جديدة...");

      try {
        if (mode === "gemini") {
          currentQuestions = await generateWithGemini(opts);
          currentSource = "✨ مولّد Gemini AI (gemini-helium)";
          setStatus(`تم توليد ${currentQuestions.length} أسئلة بنجاح بـ Gemini AI!`);
        } else {
          currentQuestions = generateLocalWorksheet(opts);
          currentSource = "⚡ مولّد سريع (محلي)";
          setStatus(`تم توليد ${currentQuestions.length} أسئلة جديدة بنجاح.`);
        }
        renderWorksheet();
      } catch (err) {
        setStatus(`تعذّر التوليد: ${err.message}`, true);
        showToast("حدث خطأ أثناء التوليد");
      } finally {
        btn.disabled = false;
      }
    });

    $("#printBtn").addEventListener("click", () => {
      window.print();
    });

    $("#copyWaBtn").addEventListener("click", async () => {
      const text = buildWhatsAppWorksheetText();
      try {
        await navigator.clipboard.writeText(text);
        showToast("تم نسخ الاختبار بصيغة مناسبة لواتساب");
      } catch {
        showToast("تعذّر النسخ التلقائي");
      }
    });
  }

  initSelectors();
  bindEvents();
  currentQuestions = generateLocalWorksheet({
    stageId: "prep",
    difficulty: "medium",
    count: 8,
    qType: "mixed",
  });
  renderWorksheet();
})();
