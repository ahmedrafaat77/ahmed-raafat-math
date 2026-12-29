(() => {
  const cfg = window.SITE_CONFIG;
  const KEY_STORAGE = "ahmed_math_gemini_key_v1";
  const $ = (sel) => document.querySelector(sel);
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (m) => {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m];
    });

  let selectedImage = null; // { base64, mimeType, sizeKB, name }

  let toastTimer = null;
  function showToast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function setStatus(text, isError = false) {
    const el = $("#hwStatus");
    el.textContent = text;
    el.classList.toggle("error", isError);
  }

  /**
   * تحجيم وضغط الصورة على المتصفح قبل إرسالها (أقصى عرض 1400px) لتقليل وقت الرفع والتوكنز.
   */
  function processImageFile(file) {
    return new Promise((resolve, reject) => {
      if (!file.type.startsWith("image/")) {
        reject(new Error("يرجى اختيار صورة (JPG أو PNG أو WebP)."));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 1400;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);

          const outMime = file.type === "image/png" ? "image/png" : "image/jpeg";
          const dataUrl = canvas.toDataURL(outMime, 0.85);
          const base64 = dataUrl.split(",")[1];
          const sizeKB = Math.round((base64.length * 3) / 4 / 1024);
          resolve({ dataUrl, base64, mimeType: outMime, sizeKB, name: file.name });
        };
        img.onerror = () => reject(new Error("تعذّر قراءة الصورة."));
        img.src = String(reader.result);
      };
      reader.onerror = () => reject(new Error("فشل تحميل الملف."));
      reader.readAsDataURL(file);
    });
  }

  async function handleFileSelected(file) {
    if (!file) return;
    try {
      const processed = await processImageFile(file);
      selectedImage = processed;
      $("#previewImg").src = processed.dataUrl;
      $("#previewImg").hidden = false;
      $("#dropPlaceholder").hidden = true;
      $("#previewActions").hidden = false;
      $("#imageInfoText").textContent = `${processed.name} (${processed.sizeKB} KB)`;
      setStatus("تم تجهيز الصورة — اضغط \"تصحيح الواجب الآن\".");
    } catch (err) {
      setStatus(err.message, true);
    }
  }

  function clearImage() {
    selectedImage = null;
    $("#hwImageInput").value = "";
    $("#previewImg").hidden = true;
    $("#previewImg").src = "";
    $("#dropPlaceholder").hidden = false;
    $("#previewActions").hidden = true;
    setStatus("");
  }

  // --- Call Gemini Interactions API (v1, multimodal image + structured JSON) ---
  async function gradeWithGemini() {
    if (!selectedImage) {
      throw new Error("من فضلك ارفع صورة حل الطالب أولاً.");
    }

    const endpointMode = $("#hwEndpointMode").value;
    const apiKey = $("#hwApiKey").value.trim();
    if (endpointMode === "direct" && !apiKey) {
      throw new Error("أدخل مفتاح Gemini API أولاً (أو اضغط \"معاينة مثال\" لتجربة الشكل).");
    }

    const studentName = $("#hwStudentName").value.trim() || "الطالب";
    const stageObj = cfg.stages.find((s) => s.id === $("#hwStage").value) || cfg.stages[0];
    const style = $("#hwStyle").value;
    const extraContext = $("#hwContext").value.trim();

    const styleInstruction =
      style === "hint"
        ? "الوضع المطلوب: تلميح فقط. لا تحرق الإجابة النهائية داخل whatsappFeedback، واكتب تلميحة مشجعة في hintForStudent."
        : "الوضع المطلوب: تصحيح شامل مع تحديد مكان الخطأ بالضبط وشرح الحل الصحيح خطوة بخطوة.";

    const prompt = [
      `أنت مدرس رياضيات عربي صبور ودقيق (${cfg.teacher.name}).`,
      `اقرأ صورة حل الطالب "${studentName}" (${stageObj.name}) بخط اليد وحلّل كل خطوة بعناية رياضية.`,
      extraContext ? `سياق إضافي من المعلم: ${extraContext}` : "",
      styleInstruction,
      `أجب باللغة العربية الواضحة وبأسلوب مشجّع ومناسب لعمر الطالب.`,
      `في whatsappFeedback اكتب رسالة قصيرة ومرتبة جاهزة للإرسال للطالب/ولي الأمر على واتساب.`,
    ]
      .filter(Boolean)
      .join("\n");

    const schema = {
      type: "object",
      properties: {
        verdict: { type: "string", enum: ["correct", "partial", "wrong"] },
        score: { type: "number" },
        summary: { type: "string" },
        extractedProblem: { type: "string" },
        stepAnalysis: {
          type: "array",
          items: {
            type: "object",
            properties: {
              step: { type: "string" },
              isCorrect: { type: "boolean" },
              comment: { type: "string" },
            },
            required: ["step", "isCorrect", "comment"],
          },
        },
        mistakeLocation: { type: "string" },
        hintForStudent: { type: "string" },
        correctSolution: { type: "string" },
        whatsappFeedback: { type: "string" },
      },
      required: [
        "verdict",
        "score",
        "summary",
        "extractedProblem",
        "stepAnalysis",
        "correctSolution",
        "whatsappFeedback",
      ],
    };

    const requestBody = {
      model: "gemini-helium",
      input: [
        { type: "text", text: prompt },
        {
          type: "image",
          data: selectedImage.base64,
          mime_type: selectedImage.mimeType,
        },
      ],
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema,
      },
    };

    const url =
      endpointMode === "proxy"
        ? "http://localhost:3001/api/grade-homework"
        : "https://generativelanguage.googleapis.com/v1/interactions";

    const headers = { "Content-Type": "application/json" };
    if (endpointMode === "direct") headers["x-goog-api-key"] = apiKey;

    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(requestBody),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json?.error?.message || `فشل الاتصال (HTTP ${res.status})`);
    }

    // REST returns generated text inside steps[] -> model_output -> content[] -> text
    let textOut = json.output_text || "";
    if (!textOut && Array.isArray(json.steps)) {
      const parts = [];
      for (const step of json.steps) {
        if (step.type === "model_output" && Array.isArray(step.content)) {
          for (const item of step.content) {
            if (item.type === "text" && item.text) parts.push(item.text);
          }
        }
      }
      textOut = parts.join("");
    }

    if (!textOut) throw new Error("لم يتم استلام رد نصي من Gemini API.");
    return JSON.parse(textOut);
  }

  function renderResult(data) {
    $("#resultEmpty").hidden = true;
    $("#resultContent").hidden = false;

    const banner = $("#scoreBanner");
    banner.className = "score-banner";
    let verdictText = "إجابة جزئية";
    if (data.verdict === "correct") {
      banner.classList.add("ok");
      verdictText = "إجابة صحيحة ممتازة ✓";
    } else if (data.verdict === "wrong") {
      banner.classList.add("wrong");
      verdictText = "تحتاج إلى مراجعة";
    } else {
      banner.classList.add("partial");
      verdictText = "محاولة جيدة — خطأ بسيط";
    }

    $("#resVerdict").textContent = verdictText;
    $("#resSummary").textContent = data.summary || "";
    $("#resScore").textContent = String(data.score ?? "—");
    $("#resProblem").textContent = data.extractedProblem || "—";

    $("#resSteps").innerHTML = (data.stepAnalysis || [])
      .map(
        (st) => `
      <div class="step-row ${st.isCorrect ? "" : "bad"}">
        <strong>${st.isCorrect ? "✓" : "✕"} ${esc(st.step)}</strong>
        <span>${esc(st.comment)}</span>
      </div>
    `
      )
      .join("");

    const mistakeBlock = $("#mistakeBlock");
    if (data.mistakeLocation && data.verdict !== "correct") {
      mistakeBlock.hidden = false;
      $("#resMistake").textContent = data.mistakeLocation;
    } else {
      mistakeBlock.hidden = true;
    }

    const hintBlock = $("#hintBlock");
    if (data.hintForStudent) {
      hintBlock.hidden = false;
      $("#resHint").textContent = data.hintForStudent;
    } else {
      hintBlock.hidden = true;
    }

    const showFullSolution = $("#hwStyle").value !== "hint" || data.verdict === "correct";
    $("#solutionBlock").hidden = !showFullSolution;
    $("#resSolution").textContent = data.correctSolution || "";

    $("#resWhatsappText").value = data.whatsappFeedback || "";
  }

  function showDemoResult() {
    const studentName = $("#hwStudentName").value.trim() || "عبدالله";
    renderResult({
      verdict: "partial",
      score: 7,
      summary: `مجهود رائع يا ${studentName}! فهمت خطوات الحل لكن حصل خطأ إشارة صغير عند نقل العدد للطرف الآخر.`,
      extractedProblem: "حل المعادلة:   3x − 7 = 14",
      stepAnalysis: [
        { step: "3x − 7 = 14", isCorrect: true, comment: "كتابة المعادلة صحيحة تماماً." },
        { step: "3x = 14 − 7", isCorrect: false, comment: "عند نقل (−7) للطرف الآخر تتغير إشارتها إلى (+7) وليس (−7)." },
        { step: "3x = 7 ⇒ x = 7/3", isCorrect: false, comment: "الخطوة سليمة رياضياً لكنها اعتمدت على الرقم الخطأ من السطر السابق." },
      ],
      mistakeLocation: "الخطوة الثانية: تم طرح 7 بدلاً من جمع 7 للطرفين عند التخلص من (−7).",
      hintForStudent: "للتخلص من الطرح (−7) نعمل العملية العكسية وهي الجمع (+7) للطرفين. جرّب تكمل من 3x = 14 + 7!",
      correctSolution: "1) 3x − 7 = 14\n2) نضيف 7 للطرفين: 3x = 14 + 7\n3) 3x = 21\n4) نقسم على 3: x = 7\n✓ التحقق: 3(7) − 7 = 21 − 7 = 14",
      whatsappFeedback: `السلام عليكم 🌟\nمراجعة سريعة لواجب الطالب ${studentName} (الدرجة: 7 / 10):\n✓ فهم ممتاز لفكرة حل المعادلة.\n⚠️ خطأ بسيط في الإشارة عند نقل (−7) للطرف الآخر (المفروض +7 فتصبح 3x = 21 ومنها x = 7).\nعاشت إيدك يا بطل ومع شوية تركيز في الإشارات هتقفل 10/10! — ${cfg.teacher.name}`,
    });
    setStatus("معروض مثال تجريبي لتجربة شكل النتيجة والتقرير.");
  }

  function init() {
    $("#hwTeacherLabel").textContent = `${cfg.teacher.name} — ارفع صورة الحل لتحديد مكان الخطأ والتصحيح خطوة بخطوة`;
    $("#hwStage").innerHTML = cfg.stages
      .map((s) => `<option value="${s.id}">${esc(s.name)}</option>`)
      .join("");
    $("#hwStage").value = "prep";

    const savedKey = localStorage.getItem(KEY_STORAGE) || "";
    if (savedKey) $("#hwApiKey").value = savedKey;

    const dropZone = $("#dropZone");
    const input = $("#hwImageInput");

    dropZone.addEventListener("click", () => input.click());
    dropZone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") input.click();
    });
    input.addEventListener("change", (e) => handleFileSelected(e.target.files?.[0]));

    ["dragenter", "dragover"].forEach((ev) => {
      dropZone.addEventListener(ev, (e) => {
        e.preventDefault();
        dropZone.classList.add("dragover");
      });
    });
    ["dragleave", "drop"].forEach((ev) => {
      dropZone.addEventListener(ev, (e) => {
        e.preventDefault();
        dropZone.classList.remove("dragover");
      });
    });
    dropZone.addEventListener("drop", (e) => {
      handleFileSelected(e.dataTransfer?.files?.[0]);
    });

    $("#removeImgBtn").addEventListener("click", clearImage);

    $("#hwEndpointMode").addEventListener("change", (e) => {
      $("#hwKeyWrap").style.display = e.target.value === "proxy" ? "none" : "block";
    });

    $("#hwApiKey").addEventListener("input", (e) => {
      const val = e.target.value.trim();
      if (val) localStorage.setItem(KEY_STORAGE, val);
      else localStorage.removeItem(KEY_STORAGE);
    });

    $("#demoBtn").addEventListener("click", showDemoResult);

    $("#gradeBtn").addEventListener("click", async () => {
      const btn = $("#gradeBtn");
      btn.disabled = true;
      setStatus("جارٍ قراءة خط اليد وتحليل الحل بـ Gemini AI...");
      try {
        const result = await gradeWithGemini();
        renderResult(result);
        setStatus("تم تصحيح الواجب بنجاح!");
      } catch (err) {
        setStatus(`تعذّر التصحيح: ${err.message}`, true);
        showToast("حدث خطأ أثناء التصحيح");
      } finally {
        btn.disabled = false;
      }
    });

    $("#copyWaBtn").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText($("#resWhatsappText").value);
        showToast("تم نسخ رسالة التصحيح");
      } catch {
        showToast("حدّد النص وانسخه يدوياً");
      }
    });

    $("#openWaBtn").addEventListener("click", () => {
      const text = $("#resWhatsappText").value;
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    });
  }

  init();
})();
