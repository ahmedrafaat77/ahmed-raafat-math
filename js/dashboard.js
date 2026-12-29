(() => {
  const cfg = window.SITE_CONFIG;
  const STORAGE_KEY = "ahmed_math_teacher_dashboard_v1";

  const $ = (sel) => document.querySelector(sel);
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (m) => {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m];
    });

  const getCountry = (id) => cfg.countries.find((c) => c.id === id) || cfg.countries[1] || cfg.countries[0];
  const getStage = (id) => cfg.stages.find((s) => s.id === id) || cfg.stages[0];

  const todayIso = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  const formatMoney = (amount, countryId) => {
    const c = getCountry(countryId);
    const val = Number(amount || 0);
    if (c.currencyCode === "USD") return `$${val}`;
    return `${val.toLocaleString("en-US")} ${c.currencyLabel}`;
  };

  const normalizeWaPhone = (raw) => String(raw || "").replace(/[^\d]/g, "");

  const buildWaUrl = (phone, text) => {
    const clean = normalizeWaPhone(phone);
    return `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
  };

  let toastTimer = null;
  function showToast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  const WEEK_DAYS = [
    { dow: 6, label: "السبت" },
    { dow: 0, label: "الأحد" },
    { dow: 1, label: "الإثنين" },
    { dow: 2, label: "الثلاثاء" },
    { dow: 3, label: "الأربعاء" },
    { dow: 4, label: "الخميس" },
    { dow: 5, label: "الجمعة" },
  ];

  const getDayLabel = (dow) => (WEEK_DAYS.find((d) => d.dow === Number(dow)) || WEEK_DAYS[0]).label;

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

  function getCairoNowParts() {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: cfg.teacher.baseTimezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
    }).formatToParts(new Date());
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    const dowMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return {
      year: Number(map.year),
      month: Number(map.month),
      day: Number(map.day),
      dow: dowMap[map.weekday] ?? new Date().getDay(),
    };
  }

  function getDateForDowInCairo(dow, hhmm) {
    const now = getCairoNowParts();
    const diff = (Number(dow) - now.dow + 7) % 7;
    const base = new Date(Date.UTC(now.year, now.month - 1, now.day + diff));
    const [hStr, mStr] = String(hhmm || "17:00").split(":");
    const hour = Number(hStr) || 17;
    const minute = Number(mStr) || 0;
    return wallTimeToUtcDate(
      base.getUTCFullYear(),
      base.getUTCMonth() + 1,
      base.getUTCDate(),
      hour,
      minute,
      cfg.teacher.baseTimezone
    );
  }

  function formatTimeInTz(date, timeZone) {
    return new Intl.DateTimeFormat("ar-EG", {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(date);
  }

  function getTargetTz(country) {
    if (country.useBrowserTimezone) {
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      } catch {
        return "UTC";
      }
    }
    return country.timezone;
  }

  function formatStudentScheduleSummary(days, timeCairo, countryId) {
    if (!Array.isArray(days) || !days.length) return "غير محدد";
    const c = getCountry(countryId);
    const ordered = WEEK_DAYS.filter((d) => days.includes(d.dow));
    const daysText = ordered.map((d) => d.label).join(" و");
    const sampleDate = getDateForDowInCairo(ordered[0].dow, timeCairo);
    const cairoText = formatTimeInTz(sampleDate, cfg.teacher.baseTimezone);
    const targetTz = getTargetTz(c);
    if (targetTz === cfg.teacher.baseTimezone) {
      return `${daysText} — ${cairoText} (القاهرة)`;
    }
    const localText = formatTimeInTz(sampleDate, targetTz);
    return `${daysText} — ${cairoText} القاهرة (${localText} ${c.name})`;
  }

  function buildSeedData() {
    const today = todayIso();
    const todayDow = getCairoNowParts().dow;
    const nextDow = (offset) => (todayDow + offset) % 7;
    return {
      isSample: true,
      students: [
        {
          id: "sample_s1",
          name: "عبدالله محمد (مثال)",
          phone: "966500000001",
          countryId: "sa",
          stageId: "primary",
          grade: "الصف الخامس الابتدائي",
          curriculum: "المنهج السعودي",
          totalSessions: 8,
          remainingSessions: 2,
          packagePrice: 160,
          paidAmount: 160,
          scheduleDays: [todayDow, nextDow(2)],
          scheduleTime: "16:00",
          duration: 60,
          schedule: formatStudentScheduleSummary([todayDow, nextDow(2)], "16:00", "sa"),
          notes: "يحتاج تدريب إضافي على مسائل الكسور اللفظية.",
        },
        {
          id: "sample_s2",
          name: "سارة أحمد (مثال)",
          phone: "201000000002",
          countryId: "eg",
          stageId: "prep",
          grade: "الصف الثاني الإعدادي / الثامن",
          curriculum: "المنهج المصري",
          totalSessions: 8,
          remainingSessions: 6,
          packagePrice: 1200,
          paidAmount: 600,
          scheduleDays: [todayDow, nextDow(3)],
          scheduleTime: "19:00",
          duration: 60,
          schedule: formatStudentScheduleSummary([todayDow, nextDow(3)], "19:00", "eg"),
          notes: "مستوى ممتاز في الجبر، نركز حالياً على البرهان الهندسي.",
        },
        {
          id: "sample_s3",
          name: "راشد علي (مثال)",
          phone: "971500000003",
          countryId: "ae",
          stageId: "secondary",
          grade: "الصف الثاني الثانوي / الحادي عشر",
          curriculum: "المنهج الإماراتي",
          totalSessions: 12,
          remainingSessions: 9,
          packagePrice: 480,
          paidAmount: 480,
          scheduleDays: [nextDow(1), nextDow(3), nextDow(5)],
          scheduleTime: "17:30",
          duration: 60,
          schedule: formatStudentScheduleSummary([nextDow(1), nextDow(3), nextDow(5)], "17:30", "ae"),
          notes: "يستعد لاختبارات نهاية الفصل — تركيز على التفاضل والمثلثات.",
        },
      ],
      sessions: [
        {
          id: "sample_l1",
          studentId: "sample_s2",
          date: today,
          status: "present",
          topic: "نظرية فيثاغورس وتطبيقاتها",
          homework: "تم",
          rating: 4,
          nextHw: "ورقة عمل الهندسة (5 مسائل)",
          note: "فهمت الفكرة جيداً، نحتاج سرعة أكثر في الرسم.",
        },
      ],
    };
  }

  function migrateStudents(parsed) {
    // Ensure older saved sample/user records gain structured scheduleDays gracefully
    const todayDow = getCairoNowParts().dow;
    const nextDow = (offset) => (todayDow + offset) % 7;
    parsed.students = parsed.students.map((s) => {
      if (Array.isArray(s.scheduleDays)) return s;
      if (s.id === "sample_s1") {
        const days = [todayDow, nextDow(2)];
        return { ...s, scheduleDays: days, scheduleTime: "16:00", duration: 60, schedule: formatStudentScheduleSummary(days, "16:00", s.countryId) };
      }
      if (s.id === "sample_s2") {
        const days = [todayDow, nextDow(3)];
        return { ...s, scheduleDays: days, scheduleTime: "19:00", duration: 60, schedule: formatStudentScheduleSummary(days, "19:00", s.countryId) };
      }
      if (s.id === "sample_s3") {
        const days = [nextDow(1), nextDow(3), nextDow(5)];
        return { ...s, scheduleDays: days, scheduleTime: "17:30", duration: 60, schedule: formatStudentScheduleSummary(days, "17:30", s.countryId) };
      }
      return { ...s, scheduleDays: [], scheduleTime: "17:00", duration: 60 };
    });
    return parsed;
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.students) && Array.isArray(parsed.sessions)) {
          const migrated = migrateStudents(parsed);
          saveData(migrated);
          return migrated;
        }
      }
    } catch {
      // ignore corrupted storage
    }
    const seed = buildSeedData();
    saveData(seed);
    return seed;
  }

  function saveData(d) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
  }

  let data = loadData();
  let activeView = "students";
  let reportContext = { studentId: null, type: "monthly", sessionId: null };

  // Modal helpers
  function openModal(id) {
    document.getElementById(id).hidden = false;
  }

  function closeModal(id) {
    document.getElementById(id).hidden = true;
  }

  // Hydrate dropdowns from config
  function initSelectors() {
    $("#dashTeacherLabel").textContent = `${cfg.teacher.name} — إدارة الحضور والمدفوعات وتقارير ولي الأمر`;

    const countryOpts = cfg.countries
      .map((c) => `<option value="${c.id}">${c.flag} ${esc(c.name)} (${esc(c.currencyLabel)})</option>`)
      .join("");
    $("#stCountry").innerHTML = countryOpts;
    $("#filterCountry").innerHTML =
      `<option value="all">كل الدول</option>` +
      cfg.countries.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("");

    $("#stStage").innerHTML = cfg.stages
      .map((s) => `<option value="${s.id}">${esc(s.name)}</option>`)
      .join("");

    $("#stCurriculum").innerHTML = cfg.curricula
      .map((cur) => `<option value="${esc(cur)}">${esc(cur)}</option>`)
      .join("");

    populateGrades($("#stStage").value);
    $("#stStage").addEventListener("change", (e) => {
      populateGrades(e.target.value);
      suggestPackagePrice();
    });
    $("#stCountry").addEventListener("change", () => {
      suggestPackagePrice();
      updateSchedulePreviewInModal();
    });
    $("#stTotalSessions").addEventListener("input", suggestPackagePrice);
    $("#stSlotTime").addEventListener("input", updateSchedulePreviewInModal);
    $("#stDuration").addEventListener("change", updateSchedulePreviewInModal);
    $("#stDaysPicker").addEventListener("change", updateSchedulePreviewInModal);
  }

  function getSelectedModalDays() {
    return Array.from(document.querySelectorAll("#stDaysPicker input:checked")).map((el) =>
      Number(el.value)
    );
  }

  function updateSchedulePreviewInModal() {
    const days = getSelectedModalDays();
    const time = $("#stSlotTime").value || "17:00";
    const dur = $("#stDuration").value || "60";
    const countryId = $("#stCountry").value;
    const preview = $("#stTzPreview");
    if (!days.length) {
      preview.textContent = "اختر الأيام والساعة لعرض الموعد بتوقيت دولة الطالب تلقائياً.";
      $("#stSchedule").value = "غير محدد";
      return;
    }
    const summary = formatStudentScheduleSummary(days, time, countryId);
    preview.textContent = `⏰ الموعد: ${summary} • المدة: ${dur} دقيقة`;
    $("#stSchedule").value = summary;
  }

  function populateGrades(stageId) {
    const s = getStage(stageId);
    $("#stGrade").innerHTML = s.grades
      .map((g) => `<option value="${esc(g)}">${esc(g)}</option>`)
      .join("");
  }

  function suggestPackagePrice() {
    if ($("#stId").value) return; // don't overwrite price when editing existing student
    const c = getCountry($("#stCountry").value);
    const stageId = $("#stStage").value;
    const total = Number($("#stTotalSessions").value) || 8;
    const perSession = c.prices[stageId].monthly / 8;
    const price = Math.round(perSession * total * 100) / 100;
    $("#stPackagePrice").value = price;
    $("#stPaidAmount").value = price;
  }

  // Render KPIs
  function renderKPIs() {
    const students = data.students;
    const countPrimary = students.filter((s) => s.stageId === "primary").length;
    const countPrep = students.filter((s) => s.stageId === "prep").length;
    const countSec = students.filter((s) => s.stageId === "secondary").length;

    const currentMonth = todayIso().slice(0, 7);
    const monthSessions = data.sessions.filter((x) => (x.date || "").startsWith(currentMonth));
    const presentCount = monthSessions.filter((x) => x.status === "present").length;
    const attRate = monthSessions.length
      ? `${Math.round((presentCount / monthSessions.length) * 100)}%`
      : "—";

    const lowBalance = students.filter((s) => Number(s.remainingSessions) <= 2).length;

    // Group totals by currency without mixing currencies
    const paidByCur = {};
    const dueByCur = {};
    for (const s of students) {
      const c = getCountry(s.countryId);
      const label = c.currencyCode === "USD" ? "$" : c.currencyLabel;
      const paid = Number(s.paidAmount || 0);
      const due = Math.max(0, Number(s.packagePrice || 0) - paid);
      if (paid > 0) paidByCur[label] = (paidByCur[label] || 0) + paid;
      if (due > 0) dueByCur[label] = (dueByCur[label] || 0) + due;
    }

    const fmtMap = (map) => {
      const entries = Object.entries(map);
      if (!entries.length) return "0";
      return entries
        .map(([cur, val]) => (cur === "$" ? `$${val}` : `${val.toLocaleString("en-US")} ${cur}`))
        .join(" • ");
    };

    $("#kpiTotalStudents").textContent = String(students.length);
    $("#kpiActiveBreakdown").textContent = `${countPrimary} ابتدائي • ${countPrep} إعدادي • ${countSec} ثانوي`;
    $("#kpiSessionsMonth").textContent = String(monthSessions.length);
    $("#kpiAttendanceRate").textContent = `نسبة الحضور: ${attRate}`;
    $("#kpiLowBalance").textContent = String(lowBalance);
    $("#kpiRevenue").textContent = fmtMap(paidByCur);
    $("#kpiPending").textContent = `المتبقي للتحصيل: ${fmtMap(dueByCur)}`;
    $("#sampleBanner").style.display = data.isSample ? "flex" : "none";
  }

  // Filtering
  function getFilteredStudents() {
    const q = $("#searchInput").value.trim().toLowerCase();
    const fStage = $("#filterStage").value;
    const fCountry = $("#filterCountry").value;
    const fStatus = $("#filterStatus").value;

    return data.students.filter((s) => {
      if (fStage !== "all" && s.stageId !== fStage) return false;
      if (fCountry !== "all" && s.countryId !== fCountry) return false;
      const rem = Number(s.remainingSessions || 0);
      const due = Math.max(0, Number(s.packagePrice || 0) - Number(s.paidAmount || 0));
      if (fStatus === "low" && rem > 2) return false;
      if (fStatus === "unpaid" && due <= 0) return false;
      if (fStatus === "paid" && due > 0) return false;

      if (q) {
        const hay = `${s.name} ${s.phone} ${s.grade} ${s.curriculum} ${s.schedule || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  // Render Students Grid
  function renderStudents() {
    const list = getFilteredStudents();
    $("#countStudentsTab").textContent = String(data.students.length);

    if (!list.length) {
      $("#studentsGrid").innerHTML = "";
      $("#studentsEmpty").style.display = "block";
      return;
    }

    $("#studentsEmpty").style.display = "none";
    $("#studentsGrid").innerHTML = list
      .map((s) => {
        const c = getCountry(s.countryId);
        const stage = getStage(s.stageId);
        const total = Math.max(1, Number(s.totalSessions || 8));
        const rem = Math.max(0, Number(s.remainingSessions || 0));
        const pct = Math.min(100, Math.round((rem / total) * 100));
        const isEmpty = rem === 0;
        const isLow = rem <= 2;
        const due = Math.max(0, Number(s.packagePrice || 0) - Number(s.paidAmount || 0));

        const payBadge =
          due <= 0
            ? `<span class="badge badge-ok">مدفوع ✓</span>`
            : `<span class="badge badge-danger">متبقي ${esc(formatMoney(due, s.countryId))}</span>`;

        const studentSessions = data.sessions.filter((x) => x.studentId === s.id);

        return `
        <article class="student-card ${isLow ? "is-low" : ""}">
          <div class="student-head">
            <div>
              <h3>${esc(s.name)}</h3>
              <div class="student-meta">${c.flag} ${esc(c.name)} • ${esc(stage.shortName)} • ${esc(s.grade)}</div>
            </div>
            ${payBadge}
          </div>

          <div class="progress-box">
            <div class="progress-top">
              <span>الحصص المتبقية</span>
              <span style="color:${isEmpty ? "var(--danger)" : isLow ? "var(--amber)" : "var(--primary)"};">
                ${rem} من ${total} ${isEmpty ? "(انتهت)" : isLow ? "(قرب التجديد)" : ""}
              </span>
            </div>
            <div class="progress-bar">
              <div class="progress-fill ${isEmpty ? "empty" : isLow ? "low" : ""}" style="width:${pct}%"></div>
            </div>
          </div>

          <div class="student-info-rows">
            <div>المنهج: <strong>${esc(s.curriculum)}</strong></div>
            <div>الموعد: <strong>${esc(s.schedule || "غير محدد")}</strong></div>
            <div>الباقة: <strong>${esc(formatMoney(s.packagePrice, s.countryId))}</strong> • مسجّل: <strong>${studentSessions.length} حصص</strong></div>
            ${s.notes ? `<div style="color:var(--text-light);">ملاحظة: ${esc(s.notes)}</div>` : ""}
          </div>

          <div class="card-actions">
            <button type="button" class="btn btn-primary btn-xs" data-act="log" data-id="${s.id}">+ تسجيل حصة</button>
            <button type="button" class="btn btn-whatsapp btn-xs" data-act="report" data-id="${s.id}">💬 تقرير واتساب</button>
          </div>

          <div class="card-sub-actions">
            <button type="button" class="link-btn" data-act="renew" data-id="${s.id}">🔄 تجديد باقة</button>
            <button type="button" class="link-btn" data-act="edit" data-id="${s.id}">✏️ تعديل</button>
            <button type="button" class="link-btn danger" data-act="delete" data-id="${s.id}">🗑️ حذف</button>
          </div>
        </article>
      `;
      })
      .join("");
  }

  // Render Sessions Table
  function renderSessions() {
    const sorted = [...data.sessions].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    $("#countSessionsTab").textContent = String(sorted.length);

    if (!sorted.length) {
      $("#sessionsTableBody").innerHTML = "";
      $("#sessionsEmpty").style.display = "block";
      return;
    }

    $("#sessionsEmpty").style.display = "none";
    const statusMap = {
      present: `<span class="badge badge-ok">حضور</span>`,
      excused: `<span class="badge badge-blue">غياب بعذر</span>`,
      absent: `<span class="badge badge-danger">غياب</span>`,
    };

    $("#sessionsTableBody").innerHTML = sorted
      .map((ses) => {
        const st = data.students.find((s) => s.id === ses.studentId);
        const name = st ? st.name : "طالب محذوف";
        const stars = ses.status === "present" ? "★".repeat(Number(ses.rating || 4)) : "—";
        return `
        <tr>
          <td>${esc(ses.date)}</td>
          <td><strong>${esc(name)}</strong></td>
          <td>${statusMap[ses.status] || statusMap.present}</td>
          <td>${esc(ses.topic)}</td>
          <td>${esc(ses.homework || "—")}</td>
          <td style="color:#d97706;">${stars}</td>
          <td>
            ${
              st
                ? `<button type="button" class="btn btn-whatsapp btn-xs" data-ses-report="${ses.id}" data-st-id="${st.id}">واتساب</button>`
                : ""
            }
            <button type="button" class="link-btn danger" data-ses-del="${ses.id}" title="حذف السجل">✕</button>
          </td>
        </tr>
      `;
      })
      .join("");
  }

  function renderTodayPanel() {
    const now = getCairoNowParts();
    const todayStr = todayIso();
    const formattedDate = new Intl.DateTimeFormat("ar-EG", {
      timeZone: cfg.teacher.baseTimezone,
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(new Date());
    $("#todayDatePill").textContent = formattedDate;

    const todayItems = data.students
      .filter((s) => Array.isArray(s.scheduleDays) && s.scheduleDays.includes(now.dow))
      .sort((a, b) => String(a.scheduleTime || "17:00").localeCompare(String(b.scheduleTime || "17:00")));

    $("#todayPanelTitle").textContent = `🔔 حصص اليوم (${todayItems.length})`;

    if (!todayItems.length) {
      $("#todayList").innerHTML = `<div class="today-empty">لا توجد حصص مجدولة اليوم (${getDayLabel(now.dow)}). يمكنك إضافة مواعيد أسبوعية من زر <strong>تعديل</strong> على بطاقة أي طالب.</div>`;
      return;
    }

    $("#todayList").innerHTML = todayItems
      .map((s) => {
        const c = getCountry(s.countryId);
        const dt = getDateForDowInCairo(now.dow, s.scheduleTime || "17:00");
        const cairoTime = formatTimeInTz(dt, cfg.teacher.baseTimezone);
        const targetTz = getTargetTz(c);
        const localTime = formatTimeInTz(dt, targetTz);
        const isLoggedToday = data.sessions.some((x) => x.studentId === s.id && x.date === todayStr);

        return `
        <article class="today-card ${isLoggedToday ? "logged" : ""}">
          <div class="today-card-top">
            <div>
              <strong>${esc(s.name)}</strong>
              <span style="font-size:0.78rem;color:var(--text-light);">${c.flag} ${esc(s.grade)}</span>
            </div>
            ${
              isLoggedToday
                ? `<span class="badge badge-ok">تم التسجيل ✓</span>`
                : Number(s.remainingSessions) <= 2
                  ? `<span class="badge badge-warn">باقي ${s.remainingSessions}</span>`
                  : `<span class="badge badge-blue">قادمة</span>`
            }
          </div>
          <div class="today-times">
            <span>🕒 ${esc(cairoTime)} بتوقيت القاهرة</span>
            ${targetTz !== cfg.teacher.baseTimezone ? `<span style="color:var(--primary-dark);">🌍 ${esc(localTime)} بتوقيت ${esc(c.name)}</span>` : ""}
          </div>
          <div class="today-actions">
            <button type="button" class="btn btn-whatsapp btn-xs" data-today-remind="${s.id}">💬 تذكير واتساب</button>
            <button type="button" class="btn btn-primary btn-xs" data-today-log="${s.id}">${isLoggedToday ? "+ حصة أخرى" : "+ تسجيل الحصة"}</button>
          </div>
        </article>
      `;
      })
      .join("");
  }

  function renderSchedule() {
    const todayDow = getCairoNowParts().dow;
    let totalWeeklySlots = 0;

    const html = WEEK_DAYS.map((day) => {
      const items = data.students
        .filter((s) => Array.isArray(s.scheduleDays) && s.scheduleDays.includes(day.dow))
        .sort((a, b) => String(a.scheduleTime || "17:00").localeCompare(String(b.scheduleTime || "17:00")));
      totalWeeklySlots += items.length;
      const isToday = day.dow === todayDow;

      const cardsHtml = items.length
        ? items
            .map((s) => {
              const c = getCountry(s.countryId);
              const dt = getDateForDowInCairo(day.dow, s.scheduleTime || "17:00");
              const cairoTime = formatTimeInTz(dt, cfg.teacher.baseTimezone);
              const targetTz = getTargetTz(c);
              const localTime = formatTimeInTz(dt, targetTz);
              const isLow = Number(s.remainingSessions) <= 2;

              return `
              <div class="slot-card ${isLow ? "low-bal" : ""}">
                <div class="slot-time-main">🕒 ${esc(cairoTime)} القاهرة</div>
                ${targetTz !== cfg.teacher.baseTimezone ? `<div class="slot-time-sub">${c.flag} ${esc(localTime)} ${esc(c.name)}</div>` : `<div class="slot-time-sub">${c.flag} ${esc(c.name)}</div>`}
                <div class="slot-student">${esc(s.name)}</div>
                <div class="slot-meta">${esc(getStage(s.stageId).shortName)} • متبقي ${s.remainingSessions} حصة • ${s.duration || 60} د</div>
                <div class="slot-actions">
                  <button type="button" class="btn btn-whatsapp btn-xs" data-sch-remind="${s.id}">تذكير</button>
                  <button type="button" class="btn btn-primary btn-xs" data-sch-log="${s.id}">حضور</button>
                </div>
              </div>
            `;
            })
            .join("")
        : `<div class="day-empty">يوم متاح / لا توجد حصص</div>`;

      return `
        <div class="day-col ${isToday ? "is-today" : ""}">
          <div class="day-col-head">
            <strong>${day.label} ${isToday ? "(اليوم)" : ""}</strong>
            <span class="badge ${items.length ? "badge-blue" : "badge-ok"}">${items.length}</span>
          </div>
          ${cardsHtml}
        </div>
      `;
    }).join("");

    $("#weekGrid").innerHTML = html;
    $("#countScheduleTab").textContent = String(totalWeeklySlots);
  }

  function renderAll() {
    renderKPIs();
    renderTodayPanel();
    renderStudents();
    renderSchedule();
    renderSessions();
  }

  // Report Builder
  function buildReportMessage(student, type, specificSessionId = null) {
    const studentSessions = [...data.sessions]
      .filter((x) => x.studentId === student.id)
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));

    const due = Math.max(0, Number(student.packagePrice || 0) - Number(student.paidAmount || 0));
    const teacherName = cfg.teacher.name;

    if (type === "session") {
      const ses =
        (specificSessionId && studentSessions.find((x) => x.id === specificSessionId)) ||
        studentSessions[0];
      if (!ses) {
        return `السلام عليكم ولي أمر الطالب/ة ${student.name}،\nتحية طيبة من ${teacherName}.\nلم يتم تسجيل حصة بعد لهذا الطالب.`;
      }
      const statusText =
        ses.status === "present" ? "حضور" : ses.status === "excused" ? "غياب بعذر" : "غياب بدون عذر";
      return [
        `السلام عليكم ولي أمر الطالب/ة ${student.name}،`,
        `تقرير حصة الرياضيات (${ses.date}):`,
        `• الحالة: ${statusText}`,
        `• الدرس: ${ses.topic}`,
        ses.status === "present" ? `• الواجب: ${ses.homework}` : null,
        ses.status === "present" ? `• تقييم الفهم والتفاعل: ${ses.rating} / 5` : null,
        ses.nextHw ? `• الواجب القادم: ${ses.nextHw}` : null,
        ses.note ? `• ملاحظة المعلم: ${ses.note}` : null,
        `• الحصص المتبقية في الباقة: ${student.remainingSessions} من ${student.totalSessions}`,
        ``,
        `مع خالص التحية،`,
        `${teacherName}`,
      ]
        .filter((line) => line !== null)
        .join("\n");
    }

    if (type === "reminder") {
      const c = getCountry(student.countryId);
      const targetTz = getTargetTz(c);
      const todayDow = getCairoNowParts().dow;
      const days = Array.isArray(student.scheduleDays) ? student.scheduleDays : [];
      const isToday = days.includes(todayDow);
      const refDow = isToday ? todayDow : days[0] ?? todayDow;
      const dt = getDateForDowInCairo(refDow, student.scheduleTime || "17:00");
      const cairoTime = formatTimeInTz(dt, cfg.teacher.baseTimezone);
      const localTime = formatTimeInTz(dt, targetTz);
      const whenWord = isToday ? "اليوم" : `يوم ${getDayLabel(refDow)}`;

      return [
        `السلام عليكم ولي أمر الطالب/ة ${student.name}،`,
        `تذكير لطيف بموعد حصة الرياضيات القادمة ${whenWord}:`,
        targetTz !== cfg.teacher.baseTimezone
          ? `• الساعة ${localTime} بتوقيت ${c.name} (${cairoTime} بتوقيت القاهرة)`
          : `• الساعة ${cairoTime} بتوقيت القاهرة`,
        `• مدة الحصة: ${student.duration || 60} دقيقة عبر Zoom / Google Meet.`,
        `• يُرجى تجهيز الدفتر والقلم والواجب قبل الموعد بـ 5 دقائق.`,
        Number(student.remainingSessions) <= 2
          ? `• ملاحظة: متبقي في الباقة الحالية ${student.remainingSessions} حصة.`
          : null,
        ``,
        `بانتظار البطل/ة، ${teacherName}`,
      ]
        .filter((line) => line !== null)
        .join("\n");
    }

    if (type === "renewal") {
      return [
        `السلام عليكم ولي أمر الطالب/ة ${student.name}،`,
        `تذكير ودي من ${teacherName} بخصوص باقة دروس الرياضيات:`,
        `• المتبقي حالياً في الباقة: ${student.remainingSessions} حصة من أصل ${student.totalSessions}.`,
        due > 0 ? `• يوجد مبلغ متبقٍ من الباقة الحالية: ${formatMoney(due, student.countryId)}.` : null,
        `• قيمة تجديد الباقة (${student.totalSessions} حصص): ${formatMoney(student.packagePrice, student.countryId)}.`,
        ``,
        `في حالة رغبتكم في الاستمرار وتثبيت نفس الموعد (${student.schedule || "المعتاد"}) يسعدنا تواصلكم.`,
        `مع خالص التحية، ${teacherName}`,
      ]
        .filter((line) => line !== null)
        .join("\n");
    }

    // Monthly / Full summary
    const present = studentSessions.filter((x) => x.status === "present");
    const avgRating = present.length
      ? (present.reduce((sum, x) => sum + Number(x.rating || 4), 0) / present.length).toFixed(1)
      : "—";
    const lastTopics = present.slice(0, 4).map((x) => x.topic).join("، ") || "لا يوجد بعد";

    return [
      `السلام عليكم ولي أمر الطالب/ة ${student.name}،`,
      `تقرير متابعة الرياضيات — ${teacherName}:`,
      `• الصف والمنهج: ${student.grade} (${student.curriculum})`,
      `• عدد الحصص المسجّلة: ${studentSessions.length} (حضور: ${present.length})`,
      `• متوسط الفهم والتفاعل: ${avgRating} / 5`,
      `• آخر الدروس التي تم شرحها: ${lastTopics}`,
      `• الحصص المتبقية في الباقة: ${student.remainingSessions} من ${student.totalSessions}`,
      due > 0
        ? `• حالة الاشتراك: متبقي ${formatMoney(due, student.countryId)}`
        : `• حالة الاشتراك: مدفوع بالكامل ✓`,
      student.notes ? `• توصية المعلم: ${student.notes}` : null,
      ``,
      `لأي استفسار يسعدني تواصلكم دائماً،`,
      `${teacherName}`,
    ]
      .filter((line) => line !== null)
      .join("\n");
  }

  function openReportModal(studentId, type = "monthly", sessionId = null) {
    const student = data.students.find((s) => s.id === studentId);
    if (!student) return;
    reportContext = { studentId, type, sessionId };
    updateReportModalUI();
    openModal("reportModal");
  }

  function updateReportModalUI() {
    const student = data.students.find((s) => s.id === reportContext.studentId);
    if (!student) return;
    document.querySelectorAll(".rt-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.reportType === reportContext.type);
    });
    const text = buildReportMessage(student, reportContext.type, reportContext.sessionId);
    $("#reportText").value = text;
    $("#sendReportWaBtn").href = buildWaUrl(student.phone, text);
  }

  // Open Student Add/Edit Modal
  function openStudentModal(student = null) {
    $("#studentForm").reset();
    if (student) {
      $("#studentModalTitle").textContent = "تعديل بيانات الطالب";
      $("#stId").value = student.id;
      $("#stName").value = student.name;
      $("#stPhone").value = student.phone;
      $("#stCountry").value = student.countryId;
      $("#stStage").value = student.stageId;
      populateGrades(student.stageId);
      $("#stGrade").value = student.grade;
      $("#stCurriculum").value = student.curriculum;
      $("#stTotalSessions").value = student.totalSessions;
      $("#stRemaining").value = student.remainingSessions;
      $("#stPackagePrice").value = student.packagePrice;
      $("#stPaidAmount").value = student.paidAmount;
      const days = Array.isArray(student.scheduleDays) ? student.scheduleDays : [];
      document.querySelectorAll("#stDaysPicker input").forEach((el) => {
        el.checked = days.includes(Number(el.value));
      });
      $("#stSlotTime").value = student.scheduleTime || "17:00";
      $("#stDuration").value = String(student.duration || 60);
      updateSchedulePreviewInModal();
      $("#stNotes").value = student.notes || "";
    } else {
      $("#studentModalTitle").textContent = "إضافة طالب جديد";
      $("#stId").value = "";
      $("#stCountry").value = "sa";
      $("#stStage").value = "primary";
      populateGrades("primary");
      $("#stCurriculum").value = "المنهج السعودي";
      $("#stTotalSessions").value = 8;
      $("#stRemaining").value = 8;
      document.querySelectorAll("#stDaysPicker input").forEach((el) => {
        el.checked = el.value === "0" || el.value === "2"; // الأحد والثلاثاء افتراضياً
      });
      $("#stSlotTime").value = "17:00";
      $("#stDuration").value = "60";
      suggestPackagePrice();
      updateSchedulePreviewInModal();
    }
    openModal("studentModal");
  }

  function openSessionModal(studentId) {
    const st = data.students.find((s) => s.id === studentId);
    if (!st) return;
    $("#sessionForm").reset();
    $("#sesStudentId").value = st.id;
    $("#sesStudentName").textContent = `الطالب: ${st.name} (متبقي ${st.remainingSessions} حصة)`;
    $("#sesDate").value = todayIso();
    $("#sesRating").value = "4";
    openModal("sessionModal");
  }

  function openRenewModal(studentId) {
    const st = data.students.find((s) => s.id === studentId);
    if (!st) return;
    $("#renStudentId").value = st.id;
    $("#renStudentName").textContent = `الطالب: ${st.name} (الرصيد الحالي: ${st.remainingSessions} حصة)`;
    $("#renSessions").value = st.totalSessions || 8;
    $("#renPrice").value = st.packagePrice || 0;
    $("#renPaid").value = st.packagePrice || 0;
    openModal("renewModal");
  }

  // Export & Backup
  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportCsv() {
    const header = [
      "الاسم",
      "الدولة",
      "العملة",
      "المرحلة",
      "الصف",
      "المنهج",
      "واتساب ولي الأمر",
      "إجمالي الحصص",
      "الحصص المتبقية",
      "سعر الباقة",
      "المدفوع",
      "المتبقي",
      "الموعد",
      "ملاحظات",
    ];
    const rows = data.students.map((s) => {
      const c = getCountry(s.countryId);
      const stg = getStage(s.stageId);
      const due = Math.max(0, Number(s.packagePrice || 0) - Number(s.paidAmount || 0));
      return [
        s.name,
        c.name,
        c.currencyCode,
        stg.shortName,
        s.grade,
        s.curriculum,
        s.phone,
        s.totalSessions,
        s.remainingSessions,
        s.packagePrice,
        s.paidAmount,
        due,
        s.schedule || "",
        s.notes || "",
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(",");
    });
    const csv = "\uFEFF" + [header.join(","), ...rows].join("\n");
    downloadFile(`students-${todayIso()}.csv`, csv, "text/csv;charset=utf-8");
    showToast("تم تصدير ملف Excel (CSV) بنجاح");
  }

  // Events
  function bindEvents() {
    $("#addStudentBtn").addEventListener("click", () => openStudentModal());
    $("#emptyAddBtn").addEventListener("click", () => openStudentModal());

    $("#clearSampleBtn").addEventListener("click", () => {
      if (!confirm("هل تريد حذف البيانات التجريبية والبدء بإضافة طلابك الحقيقيين؟")) return;
      data = { isSample: false, students: [], sessions: [] };
      saveData(data);
      renderAll();
      showToast("تم حذف البيانات التجريبية — يمكنك الآن إضافة طلابك");
    });

    // Search & Filters
    ["#searchInput", "#filterStage", "#filterCountry", "#filterStatus"].forEach((sel) => {
      $(sel).addEventListener("input", renderStudents);
      $(sel).addEventListener("change", renderStudents);
    });

    // View tabs
    document.querySelectorAll(".view-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        activeView = tab.dataset.view;
        document.querySelectorAll(".view-tab").forEach((t) => {
          const on = t.dataset.view === activeView;
          t.classList.toggle("active", on);
          t.setAttribute("aria-selected", String(on));
        });
        $("#studentsView").style.display = activeView === "students" ? "block" : "none";
        $("#scheduleView").style.display = activeView === "schedule" ? "block" : "none";
        $("#sessionsView").style.display = activeView === "sessions" ? "block" : "none";
      });
    });

    // Today Panel Actions
    $("#todayList").addEventListener("click", (e) => {
      const remBtn = e.target.closest("[data-today-remind]");
      if (remBtn) {
        openReportModal(remBtn.dataset.todayRemind, "reminder");
        return;
      }
      const logBtn = e.target.closest("[data-today-log]");
      if (logBtn) openSessionModal(logBtn.dataset.todayLog);
    });

    // Weekly Schedule Actions
    $("#weekGrid").addEventListener("click", (e) => {
      const remBtn = e.target.closest("[data-sch-remind]");
      if (remBtn) {
        openReportModal(remBtn.dataset.schRemind, "reminder");
        return;
      }
      const logBtn = e.target.closest("[data-sch-log]");
      if (logBtn) openSessionModal(logBtn.dataset.schLog);
    });

    // Student Card Actions
    $("#studentsGrid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-act]");
      if (!btn) return;
      const id = btn.dataset.id;
      const act = btn.dataset.act;
      const st = data.students.find((x) => x.id === id);
      if (!st) return;

      if (act === "log") openSessionModal(id);
      else if (act === "report") openReportModal(id, Number(st.remainingSessions) <= 2 ? "renewal" : "monthly");
      else if (act === "renew") openRenewModal(id);
      else if (act === "edit") openStudentModal(st);
      else if (act === "delete") {
        if (!confirm(`حذف الطالب "${st.name}" وسجل حصصه؟`)) return;
        data.students = data.students.filter((x) => x.id !== id);
        data.sessions = data.sessions.filter((x) => x.studentId !== id);
        saveData(data);
        renderAll();
        showToast("تم حذف الطالب");
      }
    });

    // Sessions table actions
    $("#sessionsTableBody").addEventListener("click", (e) => {
      const repBtn = e.target.closest("[data-ses-report]");
      if (repBtn) {
        openReportModal(repBtn.dataset.stId, "session", repBtn.dataset.sesReport);
        return;
      }
      const delBtn = e.target.closest("[data-ses-del]");
      if (delBtn) {
        if (!confirm("حذف سجل هذه الحصة؟ (لن يتغيّر رصيد الحصص المتبقية)")) return;
        data.sessions = data.sessions.filter((x) => x.id !== delBtn.dataset.sesDel);
        saveData(data);
        renderAll();
        showToast("تم حذف سجل الحصة");
      }
    });

    // Close modals
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll(".modal-backdrop").forEach((bd) => {
      bd.addEventListener("click", (e) => {
        if (e.target === bd) bd.hidden = true;
      });
    });

    // Save student
    $("#studentForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = $("#stId").value;
      const selectedDays = getSelectedModalDays();
      const slotTime = $("#stSlotTime").value || "17:00";
      const duration = Number($("#stDuration").value) || 60;
      const countryId = $("#stCountry").value;
      const payload = {
        id: id || uid("st"),
        name: $("#stName").value.trim(),
        phone: $("#stPhone").value.trim(),
        countryId,
        stageId: $("#stStage").value,
        grade: $("#stGrade").value,
        curriculum: $("#stCurriculum").value,
        totalSessions: Math.max(1, Number($("#stTotalSessions").value) || 8),
        remainingSessions: Math.max(0, Number($("#stRemaining").value) || 0),
        packagePrice: Math.max(0, Number($("#stPackagePrice").value) || 0),
        paidAmount: Math.max(0, Number($("#stPaidAmount").value) || 0),
        scheduleDays: selectedDays,
        scheduleTime: slotTime,
        duration,
        schedule: formatStudentScheduleSummary(selectedDays, slotTime, countryId),
        notes: $("#stNotes").value.trim(),
      };

      if (id) {
        data.students = data.students.map((s) => (s.id === id ? payload : s));
        showToast("تم تحديث بيانات الطالب");
      } else {
        data.isSample = false;
        data.students.unshift(payload);
        showToast("تم إضافة الطالب بنجاح");
      }
      saveData(data);
      closeModal("studentModal");
      renderAll();
    });

    // Save session
    $("#sessionForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const studentId = $("#sesStudentId").value;
      const st = data.students.find((s) => s.id === studentId);
      if (!st) return;

      const status = $("#sesStatus").value;
      const ses = {
        id: uid("ses"),
        studentId,
        date: $("#sesDate").value || todayIso(),
        status,
        topic: $("#sesTopic").value.trim(),
        homework: $("#sesHomework").value,
        rating: Number($("#sesRating").value) || 4,
        nextHw: $("#sesNextHw").value.trim(),
        note: $("#sesNote").value.trim(),
      };

      data.sessions.unshift(ses);
      if (status !== "excused") {
        st.remainingSessions = Math.max(0, Number(st.remainingSessions || 0) - 1);
      }
      saveData(data);
      closeModal("sessionModal");
      renderAll();
      showToast("تم تسجيل الحصة وتحديث الرصيد");
      openReportModal(studentId, "session", ses.id);
    });

    // Renew package
    $("#renewForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const studentId = $("#renStudentId").value;
      const st = data.students.find((s) => s.id === studentId);
      if (!st) return;

      const addSessions = Math.max(1, Number($("#renSessions").value) || 8);
      const price = Math.max(0, Number($("#renPrice").value) || 0);
      const paid = Math.max(0, Number($("#renPaid").value) || 0);

      st.totalSessions = addSessions;
      st.remainingSessions = Number(st.remainingSessions || 0) + addSessions;
      st.packagePrice = price;
      st.paidAmount = paid;

      saveData(data);
      closeModal("renewModal");
      renderAll();
      showToast(`تم تجديد باقة ${st.name} (+${addSessions} حصص)`);
    });

    // Report Modal controls
    $("#reportTypeTabs").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-report-type]");
      if (!btn) return;
      reportContext.type = btn.dataset.reportType;
      updateReportModalUI();
    });

    $("#reportText").addEventListener("input", () => {
      const st = data.students.find((s) => s.id === reportContext.studentId);
      if (st) $("#sendReportWaBtn").href = buildWaUrl(st.phone, $("#reportText").value);
    });

    $("#copyReportBtn").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText($("#reportText").value);
        showToast("تم نسخ التقرير");
      } catch {
        showToast("حدّد النص وانسخه يدوياً");
      }
    });

    // Backups & Export
    $("#exportJsonBtn").addEventListener("click", () => {
      downloadFile(
        `math-dashboard-backup-${todayIso()}.json`,
        JSON.stringify(data, null, 2),
        "application/json;charset=utf-8"
      );
      showToast("تم تنزيل النسخة الاحتياطية بنجاح");
    });

    $("#importJsonInput").addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!Array.isArray(parsed.students) || !Array.isArray(parsed.sessions)) {
            throw new Error("invalid");
          }
          data = migrateStudents({ ...parsed, isSample: false });
          saveData(data);
          renderAll();
          showToast("تم استعادة النسخة الاحتياطية بنجاح");
        } catch {
          showToast("ملف النسخة الاحتياطية غير صالح");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    $("#exportCsvBtn").addEventListener("click", exportCsv);
  }

  initSelectors();
  bindEvents();
  renderAll();
})();
