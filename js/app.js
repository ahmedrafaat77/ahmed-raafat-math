(() => {
  const cfg = window.SITE_CONFIG;
  const STORAGE_KEY = "math_tutor_booking_requests_v1";

  const state = {
    countryId: "sa",
    pricingStageId: "primary",
    quizStageId: "primary",
    quizIndex: 0,
    quizAnswered: false,
    quizCorrect: 0,
    quizTotal: 0,
    selectedStageId: "primary",
    selectedPackageId: "monthly",
    selectedSlotId: cfg.weeklySlotsCairo[0]?.id || null,
  };

  // Helpers
  const $ = (sel) => document.querySelector(sel);
  const escapeHtml = (str) =>
    String(str ?? "").replace(/[&<>"']/g, (m) => {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m];
    });

  const getCountry = (id = state.countryId) =>
    cfg.countries.find((c) => c.id === id) || cfg.countries[0];

  const getStage = (id) =>
    cfg.stages.find((s) => s.id === id) || cfg.stages[0];

  const getPackage = (id) =>
    cfg.packages.find((p) => p.id === id) || cfg.packages[0];

  const getTargetTimezone = (country) => {
    if (country.useBrowserTimezone) {
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      } catch {
        return "UTC";
      }
    }
    return country.timezone;
  };

  /**
   * تحويل تاريخ ووقت محلي في منطقة زمنية معيّنة (القاهرة) إلى كائن Date حقيقي (UTC)
   * مع مراعاة التوقيت الصيفي بدقة باستخدام Intl.DateTimeFormat.
   */
  function wallTimeToUtcDate(year, month, day, hour, minute, timeZone) {
    const getOffsetMs = (utcMs) => {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).formatToParts(new Date(utcMs));
      const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
      const h = Number(map.hour) % 24;
      const asUtc = Date.UTC(
        Number(map.year),
        Number(map.month) - 1,
        Number(map.day),
        h,
        Number(map.minute)
      );
      return asUtc - utcMs;
    };

    const guess = Date.UTC(year, month - 1, day, hour, minute);
    const first = guess - getOffsetMs(guess);
    return new Date(guess - getOffsetMs(first));
  }

  function getCairoTodayParts() {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: cfg.teacher.baseTimezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return {
      year: Number(map.year),
      month: Number(map.month),
      day: Number(map.day),
    };
  }

  function buildSlotDates(slot) {
    const today = getCairoTodayParts();
    const d = new Date(Date.UTC(today.year, today.month - 1, today.day + slot.dayOffset));
    const realDate = wallTimeToUtcDate(
      d.getUTCFullYear(),
      d.getUTCMonth() + 1,
      d.getUTCDate(),
      slot.hour,
      slot.minute,
      cfg.teacher.baseTimezone
    );
    return realDate;
  }

  function formatDateInTz(date, timeZone) {
    const dayStr = new Intl.DateTimeFormat("ar-EG", {
      timeZone,
      weekday: "long",
      day: "numeric",
      month: "short",
    }).format(date);
    const timeStr = new Intl.DateTimeFormat("ar-EG", {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(date);
    return `${dayStr} • ${timeStr}`;
  }

  function formatPrice(amount, country) {
    if (amount === 0) return "مجانية";
    if (country.currencyCode === "USD") return `$${amount}`;
    return `${amount.toLocaleString("en-US")} ${country.currencyLabel}`;
  }

  function buildDirectWaUrl(message) {
    const num = cfg.teacher.whatsappNumber.replace(/[^\d]/g, "");
    return `https://wa.me/${num}?text=${encodeURIComponent(message)}`;
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
  }

  // Hydrate static config details
  function initBranding() {
    $("#brandShort").textContent = cfg.teacher.brandShort;
    $("#headerTeacherName").textContent = cfg.teacher.name;
    $("#headerTeacherTitle").textContent = cfg.teacher.title;
    $("#footerTeacherName").textContent = cfg.teacher.name;
    $("#heroTagline").textContent = `${cfg.teacher.tagline} — بمواعيد مضبوطة تلقائياً حسب توقيت بلدك ومناهج مصر والخليج.`;
    $("#statStudents").textContent = cfg.teacher.studentsCount;
    $("#statExp").textContent = `+${cfg.teacher.experienceYears}`;
    $("#statCountries").textContent = String(cfg.teacher.countriesServed);
    $("#footerYear").textContent = `© ${new Date().getFullYear()} ${cfg.teacher.name} — جميع الحقوق محفوظة`;

    const directMsg = `السلام عليكم، أرغب في الاستفسار عن دروس الرياضيات الأونلاين.`;
    $("#floatingWaBtn").href = buildDirectWaUrl(directMsg);
    $("#bannerWhatsAppBtn").href = buildDirectWaUrl(directMsg);

    $("#heroCurriculaTags").innerHTML = cfg.curricula
      .map((c) => `<span class="tag-light">${escapeHtml(c)}</span>`)
      .join("");
  }

  // Country Selectors & Chips
  function initCountryControls() {
    const optionsHtml = cfg.countries
      .map((c) => `<option value="${c.id}">${c.flag} ${escapeHtml(c.name)} (${escapeHtml(c.currencyLabel)})</option>`)
      .join("");
    $("#headerCountrySelect").innerHTML = optionsHtml;
    $("#bookCountry").innerHTML = optionsHtml;

    $("#tzChipList").innerHTML = cfg.countries
      .map(
        (c) =>
          `<button type="button" class="tz-chip" data-country="${c.id}">${c.flag} ${escapeHtml(c.name)}</button>`
      )
      .join("");

    $("#headerCountrySelect").addEventListener("change", (e) => setCountry(e.target.value));
    $("#bookCountry").addEventListener("change", (e) => setCountry(e.target.value));
    $("#tzChipList").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-country]");
      if (btn) setCountry(btn.dataset.country);
    });
  }

  function setCountry(countryId) {
    state.countryId = countryId;
    const country = getCountry(countryId);
    const tz = getTargetTimezone(country);

    $("#headerCountrySelect").value = countryId;
    $("#bookCountry").value = countryId;

    document.querySelectorAll(".tz-chip").forEach((chip) => {
      chip.classList.toggle("active", chip.dataset.country === countryId);
    });

    const tzDisplay = country.useBrowserTimezone ? tz : country.timezoneLabel;
    $("#heroTzPill").textContent = `${country.flag} ${tzDisplay}`;
    $("#currentTzSummary").textContent = `الأسعار والمواعيد معروضة حسب ${country.name} (${country.currencyLabel} • ${tzDisplay}).`;

    const minSession = Math.round((country.prices.primary.monthly / 8) * 100) / 100;
    const minLabel =
      country.currencyCode === "USD"
        ? `$${minSession}`
        : `${minSession} ${country.currencyLabel}`;
    const heroBadgeText = $("#heroBadgeText");
    if (heroBadgeText) {
      heroBadgeText.textContent = `تبدأ الحصة من ${minLabel} — مصر والخليج ودول أخرى`;
    }
    $("#heroTagline").textContent = `تأسيس متقن وتفوّق في الرياضيات لمراحل الابتدائي والإعدادي والثانوي — تبدأ الحصة من ${minLabel} بمواعيد مضبوطة تلقائياً حسب توقيت بلدك.`;

    // Suggest matching curriculum automatically
    const curriculumMap = {
      eg: "المنهج المصري",
      sa: "المنهج السعودي",
      kw: "المنهج الكويتي",
      ae: "المنهج الإماراتي",
      qa: "المنهج القطري",
    };
    if (curriculumMap[countryId]) {
      $("#bookCurriculum").value = curriculumMap[countryId];
    }

    renderPricing();
    renderSlots();
    updateBookingSummary();
  }

  // Stages Grid
  function renderStages() {
    $("#stagesGrid").innerHTML = cfg.stages
      .map(
        (s) => `
      <article class="stage-card stage-${escapeHtml(s.color)}">
        <div class="stage-top">
          <div class="stage-icon">${escapeHtml(s.icon)}</div>
          <span class="stage-badge">${escapeHtml(s.badge)}</span>
        </div>
        <h3>${escapeHtml(s.name)}</h3>
        <p>${escapeHtml(s.description)}</p>
        <ul class="stage-list">
          ${s.topics.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}
        </ul>
        <div class="stage-grades">
          ${s.grades.map((g) => `<span class="grade-pill">${escapeHtml(g)}</span>`).join("")}
        </div>
        <button type="button" class="btn btn-outline btn-block" data-book-stage="${s.id}">
          احجز لمرحلة ${escapeHtml(s.shortName)}
        </button>
      </article>
    `
      )
      .join("");

    $("#stagesGrid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-book-stage]");
      if (!btn) return;
      const stageId = btn.dataset.bookStage;
      state.selectedStageId = stageId;
      state.pricingStageId = stageId;
      $("#bookStage").value = stageId;
      populateGrades(stageId);
      renderPricingTabs();
      renderPricing();
      updateBookingSummary();
      $("#booking").scrollIntoView({ behavior: "smooth" });
    });
  }

  // Pricing
  function renderStageRateStrip() {
    const country = getCountry();
    $("#stageRateStrip").innerHTML = cfg.stages
      .map((s) => {
        const monthly = country.prices[s.id].monthly;
        const perSession = Math.round((monthly / 8) * 100) / 100;
        const priceLabel =
          country.currencyCode === "USD"
            ? `$${perSession}`
            : `${perSession} ${country.currencyLabel}`;
        return `
        <button type="button" class="rate-pill-card ${s.id === state.pricingStageId ? "active" : ""}" data-pricing-stage="${s.id}">
          <span>
            <span class="rate-stage-name">${escapeHtml(s.icon)} ${escapeHtml(s.name)}</span>
            <span class="rate-stage-sub">شهري 8 حصص: ${escapeHtml(formatPrice(monthly, country))}</span>
          </span>
          <span class="rate-stage-price">${escapeHtml(priceLabel)}<small>للحصة</small></span>
        </button>
      `;
      })
      .join("");
  }

  function renderPricingTabs() {
    renderStageRateStrip();
    $("#pricingStageTabs").innerHTML = cfg.stages
      .map(
        (s) =>
          `<button type="button" class="tab-btn ${s.id === state.pricingStageId ? "active" : ""}" data-pricing-stage="${s.id}">${escapeHtml(s.name)}</button>`
      )
      .join("");
  }

  function renderPricing() {
    renderStageRateStrip();
    const country = getCountry();
    const stagePrices = country.prices[state.pricingStageId];
    const stage = getStage(state.pricingStageId);

    $("#pricingGrid").innerHTML = cfg.packages
      .map((pkg) => {
        const amount = stagePrices[pkg.id] ?? 0;
        const sessionCount = pkg.id === "monthly" ? 8 : pkg.id === "intensive" ? 12 : 1;
        const perSession = amount > 0 ? Math.round((amount / sessionCount) * 10) / 10 : 0;
        const perSessionLabel =
          amount === 0
            ? "لأول مرة"
            : country.currencyCode === "USD"
              ? `/ شهرياً (حوالي $${perSession} للحصة)`
              : `${country.currencyLabel} / شهرياً (${perSession} ${country.currencyLabel} للحصة)`;
        const priceHtml =
          amount === 0
            ? `<strong>مجانية</strong><span>لأول مرة</span>`
            : `<strong>${escapeHtml(country.currencyCode === "USD" ? `$${amount}` : amount.toLocaleString("en-US"))}</strong><span>${escapeHtml(perSessionLabel)}</span>`;

        return `
        <article class="price-card ${pkg.featured ? "featured" : ""}">
          <span class="price-badge">${escapeHtml(pkg.badge)}</span>
          <h3>${escapeHtml(pkg.name)}</h3>
          <div class="price-sessions">${escapeHtml(pkg.sessions)}</div>
          <div class="price-amount">${priceHtml}</div>
          <ul class="price-features">
            ${pkg.features.map((f) => `<li>${escapeHtml(f)}</li>`).join("")}
          </ul>
          <button
            type="button"
            class="btn ${pkg.featured ? "btn-primary" : "btn-outline"} btn-block"
            data-select-pkg="${pkg.id}"
            data-select-stage="${stage.id}"
          >
            اختيار هذه الباقة
          </button>
        </article>
      `;
      })
      .join("");

    $("#pricingNote").textContent = `طرق الدفع في ${country.name}: ${country.paymentMethods} — ويمكن ترتيب مجموعات صغيرة عند الطلب.`;
  }

  function initPricing() {
    renderPricingTabs();
    const onSelectStage = (e) => {
      const btn = e.target.closest("[data-pricing-stage]");
      if (!btn) return;
      state.pricingStageId = btn.dataset.pricingStage;
      renderPricingTabs();
      renderPricing();
    };
    $("#pricingStageTabs").addEventListener("click", onSelectStage);
    $("#stageRateStrip").addEventListener("click", onSelectStage);

    $("#pricingGrid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-select-pkg]");
      if (!btn) return;
      state.selectedStageId = btn.dataset.selectStage;
      state.selectedPackageId = btn.dataset.selectPkg;
      $("#bookStage").value = state.selectedStageId;
      populateGrades(state.selectedStageId);
      $("#bookPackage").value = state.selectedPackageId;
      updateBookingSummary();
      $("#booking").scrollIntoView({ behavior: "smooth" });
      showToast("تم تحديد الباقة والمرحلة في نموذج الحجز");
    });
  }

  // Interactive Math Quiz
  function renderQuizTabs() {
    $("#quizStageTabs").innerHTML = cfg.stages
      .map(
        (s) =>
          `<button type="button" class="tab-btn ${s.id === state.quizStageId ? "active" : ""}" data-quiz-stage="${s.id}">${escapeHtml(s.shortName)}</button>`
      )
      .join("");
  }

  function renderQuizQuestion() {
    const bank = cfg.quizBank[state.quizStageId] || [];
    const item = bank[state.quizIndex % bank.length];
    state.quizAnswered = false;

    $("#quizQuestion").textContent = item.question;
    $("#quizCounter").textContent = `سؤال ${(state.quizIndex % bank.length) + 1} من ${bank.length} (${getStage(state.quizStageId).name})`;
    $("#quizScore").textContent = `النتيجة: ${state.quizCorrect} / ${state.quizTotal}`;

    const fb = $("#quizFeedback");
    fb.className = "quiz-feedback";
    fb.textContent = "";

    $("#quizOptions").innerHTML = item.options
      .map(
        (opt, i) =>
          `<button type="button" class="quiz-opt" data-opt="${i}">${escapeHtml(opt)}</button>`
      )
      .join("");
  }

  function initQuiz() {
    renderQuizTabs();
    renderQuizQuestion();

    $("#quizStageTabs").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-quiz-stage]");
      if (!btn) return;
      state.quizStageId = btn.dataset.quizStage;
      state.quizIndex = 0;
      renderQuizTabs();
      renderQuizQuestion();
    });

    $("#quizOptions").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-opt]");
      if (!btn || state.quizAnswered) return;

      const bank = cfg.quizBank[state.quizStageId];
      const item = bank[state.quizIndex % bank.length];
      const picked = Number(btn.dataset.opt);
      state.quizAnswered = true;
      state.quizTotal += 1;

      const allBtns = document.querySelectorAll(".quiz-opt");
      allBtns.forEach((b, i) => {
        b.disabled = true;
        if (i === item.answerIndex) b.classList.add("correct");
        if (i === picked && picked !== item.answerIndex) b.classList.add("wrong");
      });

      const fb = $("#quizFeedback");
      if (picked === item.answerIndex) {
        state.quizCorrect += 1;
        fb.className = "quiz-feedback show ok";
        fb.textContent = `ممتاز! إجابة صحيحة 🎉 — ${item.explanation}`;
      } else {
        fb.className = "quiz-feedback show err";
        fb.textContent = `قريب جداً! الإجابة الصحيحة هي "${item.options[item.answerIndex]}" — ${item.explanation}`;
      }
      $("#quizScore").textContent = `النتيجة: ${state.quizCorrect} / ${state.quizTotal}`;
    });

    $("#quizNextBtn").addEventListener("click", () => {
      state.quizIndex += 1;
      renderQuizQuestion();
    });
  }

  // Booking Form
  function populateGrades(stageId) {
    const stage = getStage(stageId);
    $("#bookGrade").innerHTML = stage.grades
      .map((g) => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`)
      .join("");
  }

  function renderSlots() {
    const country = getCountry();
    const targetTz = getTargetTimezone(country);

    $("#slotsGrid").innerHTML = cfg.weeklySlotsCairo
      .map((slot) => {
        const dateObj = buildSlotDates(slot);
        const localText = formatDateInTz(dateObj, targetTz);
        const cairoText = formatDateInTz(dateObj, cfg.teacher.baseTimezone);
        const isActive = slot.id === state.selectedSlotId;
        const showCairoSub = targetTz !== cfg.teacher.baseTimezone;
        return `
        <button type="button" class="slot-btn ${isActive ? "active" : ""}" data-slot-id="${slot.id}">
          <strong>${escapeHtml(localText)}</strong>
          <span>${showCairoSub ? `القاهرة: ${escapeHtml(cairoText)}` : "بتوقيت القاهرة"}</span>
        </button>
      `;
      })
      .join("");
  }

  function updateBookingSummary() {
    const country = getCountry();
    const stage = getStage($("#bookStage").value || state.selectedStageId);
    const pkg = getPackage($("#bookPackage").value || state.selectedPackageId);
    const curriculum = $("#bookCurriculum").value || cfg.curricula[0];
    const grade = $("#bookGrade").value || stage.grades[0];
    const slot =
      cfg.weeklySlotsCairo.find((s) => s.id === state.selectedSlotId) ||
      cfg.weeklySlotsCairo[0];

    const slotDate = buildSlotDates(slot);
    const localSlotText = formatDateInTz(slotDate, getTargetTimezone(country));
    const cairoSlotText = formatDateInTz(slotDate, cfg.teacher.baseTimezone);
    const price = country.prices[stage.id][pkg.id];

    $("#sumCountry").textContent = `${country.flag} ${country.name}`;
    $("#sumStage").textContent = `${stage.shortName} — ${grade}`;
    $("#sumCurriculum").textContent = curriculum;
    $("#sumPackage").textContent = pkg.name;
    $("#sumSlotLocal").textContent = localSlotText;
    $("#sumSlotCairo").textContent = cairoSlotText;
    $("#sumPrice").textContent = formatPrice(price, country);
    $("#sumPaymentHint").textContent = `طرق الدفع المتاحة: ${country.paymentMethods}`;
  }

  function getSavedRequests() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    } catch {
      return [];
    }
  }

  function renderSavedRequests() {
    const list = getSavedRequests();
    const box = $("#savedRequestsBox");
    if (!list.length) {
      box.style.display = "none";
      return;
    }
    box.style.display = "block";
    $("#savedRequestsList").innerHTML = list
      .slice(0, 3)
      .map(
        (r) =>
          `<div class="saved-req-item"><strong>${escapeHtml(r.studentName)}</strong> • ${escapeHtml(r.grade)}<br><span style="color:var(--text-light);">${escapeHtml(r.slotLocal)} (${escapeHtml(r.countryName)})</span></div>`
      )
      .join("");
  }

  function initBooking() {
    $("#bookCurriculum").innerHTML = cfg.curricula
      .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
      .join("");

    $("#bookStage").innerHTML = cfg.stages
      .map((s) => `<option value="${s.id}">${escapeHtml(s.name)}</option>`)
      .join("");
    $("#bookStage").value = state.selectedStageId;
    populateGrades(state.selectedStageId);

    $("#bookPackage").innerHTML = cfg.packages
      .map((p) => `<option value="${p.id}">${escapeHtml(p.name)} — ${escapeHtml(p.sessions)}</option>`)
      .join("");
    $("#bookPackage").value = state.selectedPackageId;

    $("#bookStage").addEventListener("change", (e) => {
      state.selectedStageId = e.target.value;
      populateGrades(state.selectedStageId);
      updateBookingSummary();
    });

    $("#bookGrade").addEventListener("change", updateBookingSummary);
    $("#bookCurriculum").addEventListener("change", updateBookingSummary);
    $("#bookPackage").addEventListener("change", (e) => {
      state.selectedPackageId = e.target.value;
      updateBookingSummary();
    });

    $("#slotsGrid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-slot-id]");
      if (!btn) return;
      state.selectedSlotId = btn.dataset.slotId;
      renderSlots();
      updateBookingSummary();
    });

    $("#bookingForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const studentName = $("#studentName").value.trim();
      const parentPhone = $("#parentPhone").value.trim();
      const notes = $("#bookingNotes").value.trim();

      if (!studentName || !parentPhone) {
        showToast("من فضلك اكتب اسم الطالب ورقم الواتساب");
        return;
      }

      const phoneDigits = parentPhone.replace(/\D/g, "");
      if (phoneDigits.length < 8 || phoneDigits.length > 15) {
        showToast("اكتب رقم واتساب صحيحًا مع رمز الدولة");
        $("#parentPhone").focus();
        return;
      }

      const country = getCountry();
      const stage = getStage($("#bookStage").value);
      const grade = $("#bookGrade").value;
      const curriculum = $("#bookCurriculum").value;
      const pkg = getPackage($("#bookPackage").value);
      const slot = cfg.weeklySlotsCairo.find((s) => s.id === state.selectedSlotId) || cfg.weeklySlotsCairo[0];
      const slotDate = buildSlotDates(slot);
      const slotLocal = formatDateInTz(slotDate, getTargetTimezone(country));
      const slotCairo = formatDateInTz(slotDate, cfg.teacher.baseTimezone);
      const priceText = formatPrice(country.prices[stage.id][pkg.id], country);

      const message = [
        `السلام عليكم ${cfg.teacher.name}،`,
        `أرغب في حجز حصة رياضيات أونلاين:`,
        `• اسم الطالب: ${studentName}`,
        `• رقم التواصل: ${parentPhone}`,
        `• الدولة: ${country.name}`,
        `• المنهج: ${curriculum}`,
        `• المرحلة والصف: ${stage.name} — ${grade}`,
        `• الباقة: ${pkg.name} (${priceText})`,
        `• الموعد المقترح (${country.name}): ${slotLocal}`,
        `• الموعد بتوقيت القاهرة: ${slotCairo}`,
        notes ? `• ملاحظات: ${notes}` : null,
      ]
        .filter(Boolean)
        .join("\n");

      const waUrl = buildDirectWaUrl(message);
      $("#bookingMessagePreview").textContent = message;
      $("#openWhatsAppLink").href = waUrl;
      $("#bookingResult").classList.add("show");

      const saved = getSavedRequests();
      saved.unshift({
        studentName,
        grade,
        countryName: country.name,
        slotLocal,
        createdAt: new Date().toISOString(),
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved.slice(0, 10)));
      renderSavedRequests();
      window.open(waUrl, "_blank", "noopener,noreferrer");
      showToast("راجع رسالة واتساب واضغط إرسال لتأكيد الطلب");
    });

    $("#copyBookingMsgBtn").addEventListener("click", async () => {
      const text = $("#bookingMessagePreview").textContent;
      try {
        await navigator.clipboard.writeText(text);
        showToast("تم نسخ رسالة الحجز");
      } catch {
        showToast("تقدر تحدّد النص وتنسخه يدوياً");
      }
    });

    renderSavedRequests();
  }

  // Testimonials & FAQ
  function renderTestimonials() {
    $("#testimonialsGrid").innerHTML = cfg.testimonials
      .map(
        (t) => `
      <article class="testimonial-card">
        <div class="stars" aria-label="تقييم 5 نجوم">★★★★★</div>
        <p>"${escapeHtml(t.text)}"</p>
        <div class="testimonial-author">
          <strong>${escapeHtml(t.name)}</strong>
          <span>${escapeHtml(t.location)}</span>
        </div>
      </article>
    `
      )
      .join("");
  }

  function renderFaqs() {
    $("#faqList").innerHTML = cfg.faqs
      .map(
        (item, idx) => `
      <div class="faq-item ${idx === 0 ? "open" : ""}">
        <button type="button" class="faq-q" aria-expanded="${idx === 0 ? "true" : "false"}">
          <span>${escapeHtml(item.q)}</span>
          <span class="faq-icon">+</span>
        </button>
        <div class="faq-a" style="${idx === 0 ? "max-height:260px;" : ""}">
          <p>${escapeHtml(item.a)}</p>
        </div>
      </div>
    `
      )
      .join("");

    $("#faqList").addEventListener("click", (e) => {
      const btn = e.target.closest(".faq-q");
      if (!btn) return;
      const item = btn.closest(".faq-item");
      const answer = item.querySelector(".faq-a");
      const isOpen = item.classList.contains("open");

      document.querySelectorAll(".faq-item").forEach((el) => {
        el.classList.remove("open");
        el.querySelector(".faq-q").setAttribute("aria-expanded", "false");
        el.querySelector(".faq-a").style.maxHeight = "0px";
      });

      if (!isOpen) {
        item.classList.add("open");
        btn.setAttribute("aria-expanded", "true");
        answer.style.maxHeight = `${answer.scrollHeight + 24}px`;
      }
    });
  }

  // Mobile Menu
  function initMobileMenu() {
    const toggle = $("#menuToggle");
    const nav = $("#mainNav");
    toggle.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
      toggle.textContent = open ? "✕" : "☰";
    });
    nav.addEventListener("click", (e) => {
      if (e.target.tagName === "A") {
        nav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.textContent = "☰";
      }
    });
  }

  // Boot
  initBranding();
  initCountryControls();
  renderStages();
  initPricing();
  initQuiz();
  initBooking();
  renderTestimonials();
  renderFaqs();
  initMobileMenu();
  setCountry(state.countryId);
})();
