document.addEventListener("DOMContentLoaded", () => {
  const listAvailable = document.getElementById("list-available");
  const listUpcoming = document.getElementById("list-upcoming");
  const listPast = document.getElementById("list-past");
  const studentNameEl = document.getElementById("student-name");
  // Filters
  const semesterSel = document.getElementById("filter-semester");
  const sectionSel = document.getElementById("filter-section");
  const clearFiltersBtn = document.getElementById("clear-filters");

  const modal = document.getElementById("result-modal");
  const closeBtn = document.getElementById("close-result");
  const resultTitle = document.getElementById("result-title");
  const resultMeta = document.getElementById("result-meta");
  const resultScore = document.getElementById("result-score");
  const resultStatus = document.getElementById("result-status");
  const resultList = document.getElementById("result-list");

  function openModal() {
    modal.classList.remove("hidden");
  }
  function closeModal() {
    modal.classList.add("hidden");
  }
  closeBtn.addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });

  function esc(s) {
    return String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  }

  async function api(url, options = {}) {
    const res = await fetch(url, {
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok)
      throw new Error(data?.error || data?.message || "Request failed");
    return data;
  }

  function fmt(dt) {
    if (!dt) return "—";
    const d = new Date(dt);
    if (Number.isNaN(d.getTime())) return String(dt);
    return d.toLocaleString();
  }

  function parseMs(v) {
    if (!v) return null;
    const ms = Date.parse(v);
    return Number.isNaN(ms) ? null : ms;
  }

  function parseDateSafe(v) {
    if (!v) return null;

    // if it's already a Date-like object
    if (v instanceof Date && !Number.isNaN(v.getTime())) return v;

    const s = String(v).trim();
    if (!s) return null;

    // Case A: already ISO -> works
    let d = new Date(s);
    if (!Number.isNaN(d.getTime())) return d;

    // Case B: "YYYY-MM-DD HH:mm:ss" (common from Postgres)
    // Convert to ISO-ish: "YYYY-MM-DDTHH:mm:ss"
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(s)) {
      const isoLike = s.replace(" ", "T");
      d = new Date(isoLike);
      if (!Number.isNaN(d.getTime())) return d;
    }

    // Case C: "YYYY-MM-DD HH:mm:ss+00" or similar
    // Convert space to T
    if (s.includes(" ") && (s.includes("+") || s.endsWith("Z"))) {
      const isoLike = s.replace(" ", "T");
      d = new Date(isoLike);
      if (!Number.isNaN(d.getTime())) return d;
    }

    return null;
  }
  // -------------------------
  // Grouping & filters helpers
  // -------------------------
  function getSemesterLabel(e) {
    return (
      String(e?.semester || "Unknown semester").trim() || "Unknown semester"
    );
  }

  function getCourseSectionKey(e) {
    return String(e?.section_id ?? "");
  }

  function getCourseSectionLabel(e) {
    const course = String(e?.course_title || "Course").trim() || "Course";
    const sec = e?.section_id != null ? `Section ${e.section_id}` : "Section";
    return `${course} • ${sec}`;
  }

  function sortByStartThenTitle(a, b) {
    const da = parseDateSafe(a?.start_at);
    const db = parseDateSafe(b?.start_at);
    const ta = da ? da.getTime() : Number.POSITIVE_INFINITY;
    const tb = db ? db.getTime() : Number.POSITIVE_INFINITY;
    if (ta !== tb) return ta - tb;
    return String(a?.title || "").localeCompare(String(b?.title || ""));
  }

  function renderGrouped(exams) {
    if (!exams.length) return "";

    // semester -> sectionKey -> { label, items: [] }
    const semMap = new Map();

    for (const ex of exams) {
      const sem = getSemesterLabel(ex);
      if (!semMap.has(sem)) semMap.set(sem, new Map());

      const secKey = getCourseSectionKey(ex);
      const secLabel = getCourseSectionLabel(ex);
      const secMap = semMap.get(sem);

      if (!secMap.has(secKey))
        secMap.set(secKey, { label: secLabel, items: [] });
      secMap.get(secKey).items.push(ex);
    }

    const semesters = Array.from(semMap.keys()).sort((a, b) =>
      a.localeCompare(b)
    );
    const parts = [];

    for (const sem of semesters) {
      parts.push(`<div class="group-title">${esc(sem)}</div>`);

      const secMap = semMap.get(sem);
      const sections = Array.from(secMap.entries()).sort((a, b) => {
        return a[1].label.localeCompare(b[1].label) || a[0].localeCompare(b[0]);
      });

      for (const [, sec] of sections) {
        parts.push(`<div class="subgroup-title">${esc(sec.label)}</div>`);
        sec.items.sort(sortByStartThenTitle);
        parts.push(sec.items.map(renderCard).join(""));
      }

      parts.push(`<div class="group-spacer"></div>`);
    }

    return parts.join("");
  }

  async function openResult(examId) {
    try {
      resultTitle.textContent = "Loading…";
      resultMeta.textContent = "";
      resultScore.textContent = "—";
      resultStatus.textContent = "";
      resultList.innerHTML = `<div class="muted">Loading…</div>`;
      openModal();

      const data = await api(`/student/exams/${examId}/result`);

      resultTitle.textContent = `${data.exam.title}`;
      resultMeta.textContent = `${data.exam.course_title} • Section ${data.exam.section_id} • ${data.exam.semester}`;

      resultScore.textContent =
        data.attempt.score != null ? data.attempt.score : "—";
      resultStatus.textContent = `Status: ${
        data.attempt.status
      } • Submitted: ${fmt(data.attempt.submitted_at)}`;

      const rows = data.results || [];
      resultList.innerHTML = rows.length
        ? rows
            .map((r) => {
              const pts = Number(r.points || 0);
              const got =
                r.points_awarded == null ? "—" : Number(r.points_awarded);
              const status =
                r.points_awarded == null
                  ? "pending"
                  : got > 0
                  ? "correct"
                  : "wrong";

              const badgeClass =
                status === "correct" ? "ok" : status === "wrong" ? "bad" : "";

              return `
            <div class="item">
              <div style="display:flex;justify-content:space-between;gap:10px">
                <div><b>${esc(status.toUpperCase())}</b> • ${esc(
                r.type
              )} • ${esc(pts)} pts</div>
                <span class="badge ${badgeClass}">Awarded: ${esc(got)}</span>
              </div>
              <div class="muted" style="margin-top:6px">${esc(r.prompt)}</div>
            </div>
          `;
            })
            .join("")
        : `<div class="muted">No result details.</div>`;
    } catch (e) {
      resultTitle.textContent = "Cannot load result";
      resultList.innerHTML = `<div class="muted">❌ ${esc(e.message)}</div>`;
    }
  }

  function timeCategory(exam) {
    const now = new Date();

    // ✅ If schedule missing -> treat as upcoming (not available)
    if (!exam.start_at || !exam.end_at) return "upcoming";

    const start = new Date(exam.start_at);
    const end = new Date(exam.end_at);

    // If parsing fails, be safe: upcoming (do not allow start)
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()))
      return "upcoming";

    if (now > end) return "past";
    if (now < start) return "upcoming";
    return "available";
  }

  function renderCard(e) {
    const cat = timeCategory(e);

    const attemptLabel = e.attempt_status
      ? `Attempt: ${e.attempt_status}`
      : "No attempt";
    const scoreLabel = e.score != null ? `Score: ${e.score}` : null;

    // Student can take ONLY if in time window and not already submitted/graded
    const alreadyDone = ["submitted", "graded"].includes(
      String(e.attempt_status || "").toLowerCase()
    );
    const now = Date.now();
    const start = parseMs(e.start_at);
    const end = parseMs(e.end_at);

    // allow only if time window allows it
    const withinWindow = (!start || now >= start) && (!end || now <= end);

    const canTake = withinWindow && cat === "available" && !alreadyDone;

    let action = "";
    if (canTake) {
      const label =
        String(e.attempt_status || "").toLowerCase() === "in_progress"
          ? "Resume"
          : "Start";
      action = `<button class="btn primary" data-take="${e.exam_id}">${label}</button>`;
    } else if (alreadyDone) {
      action = `<button class="btn" data-result="${e.exam_id}">View Result</button>`;
    } else {
      const reason =
        cat === "upcoming"
          ? !e.start_at || !e.end_at
            ? "Not scheduled"
            : "Upcoming"
          : cat === "past"
          ? "Ended"
          : "Unavailable";
      action = `<span class="badge">${esc(reason)}</span>`;
    }

    return `
      <div class="item">
        <h3>${esc(e.title)}</h3>
        <div class="muted">${esc(e.course_title)} • Section ${esc(
      e.section_id
    )} • ${esc(e.semester)}</div>
        <div class="muted" style="margin-top:6px">
          Start: ${esc(fmt(e.start_at))}<br/>
          End: ${esc(fmt(e.end_at))}<br/>
          Duration: ${esc(e.duration_minutes)} minutes
        </div>

        <div style="margin-top:8px">
          <span class="badge">${esc(attemptLabel)}</span>
          ${scoreLabel ? `<span class="badge">${esc(scoreLabel)}</span>` : ""}
        </div>

        <div style="margin-top:12px">${action}</div>
      </div>
    `;
  }

  function attachHandlers() {
    document.querySelectorAll("[data-take]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const examId = btn.getAttribute("data-take");
        window.location.href = `/dashboards/student/exams/take?exam_id=${encodeURIComponent(
          examId
        )}`;
      });
    });

    // ✅ NEW: view results for completed exams
    document.querySelectorAll("[data-result]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const examId = btn.getAttribute("data-result");
        openResult(examId);
      });
    });
  }

  async function loadMe() {
    try {
      const me = await api("/student/profile");
      if (studentNameEl)
        studentNameEl.textContent = `Logged in: ${me.first_name} ${me.last_name}`;
    } catch {
      if (studentNameEl) studentNameEl.textContent = "";
    }
  }

  async function loadExams() {
    listAvailable.textContent = "Loading…";
    listUpcoming.textContent = "Loading…";
    listPast.textContent = "Loading…";

    const data = await api("/student/exams");
    const allExams = data.exams || [];

    function getFiltered() {
      const semVal = String(semesterSel?.value || "");
      const secVal = String(sectionSel?.value || "");

      return allExams.filter((e) => {
        if (semVal && getSemesterLabel(e) !== semVal) return false;
        if (secVal && getCourseSectionKey(e) !== secVal) return false;
        return true;
      });
    }

    function populateSemesters() {
      if (!semesterSel) return;

      const current = String(semesterSel.value || "");
      const semesters = Array.from(new Set(allExams.map(getSemesterLabel)))
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b));

      semesterSel.innerHTML = `<option value="">All semesters</option>`;
      semesters.forEach((s) => {
        const opt = document.createElement("option");
        opt.value = s;
        opt.textContent = s;
        semesterSel.appendChild(opt);
      });

      semesterSel.value = semesters.includes(current) ? current : "";
    }

    function populateSections() {
      if (!sectionSel) return;

      const current = String(sectionSel.value || "");
      const semVal = String(semesterSel?.value || "");

      const pool = semVal
        ? allExams.filter((e) => getSemesterLabel(e) === semVal)
        : allExams;

      const items = new Map();
      for (const e of pool) {
        const k = getCourseSectionKey(e);
        if (!k) continue;
        if (!items.has(k)) items.set(k, getCourseSectionLabel(e));
      }

      const sorted = Array.from(items.entries()).sort((a, b) => {
        return a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]);
      });

      sectionSel.innerHTML = `<option value="">All sections</option>`;
      for (const [k, label] of sorted) {
        const opt = document.createElement("option");
        opt.value = k;
        opt.textContent = label;
        sectionSel.appendChild(opt);
      }

      sectionSel.value = items.has(current) ? current : "";
    }

    function render() {
      const exams = getFiltered();

      const available = exams.filter((e) => timeCategory(e) === "available");
      const upcoming = exams.filter((e) => timeCategory(e) === "upcoming");
      const past = exams.filter((e) => timeCategory(e) === "past");

      listAvailable.innerHTML = available.length
        ? renderGrouped(available)
        : `<div class="muted">No available exams.</div>`;
      listUpcoming.innerHTML = upcoming.length
        ? renderGrouped(upcoming)
        : `<div class="muted">No upcoming exams.</div>`;
      listPast.innerHTML = past.length
        ? renderGrouped(past)
        : `<div class="muted">No past exams.</div>`;

      attachHandlers();
    }

    // Initial load
    populateSemesters();
    populateSections();
    render();

    // Live filtering
    semesterSel?.addEventListener("change", () => {
      populateSections();
      render();
    });
    sectionSel?.addEventListener("change", () => {
      render();
    });
    clearFiltersBtn?.addEventListener("click", () => {
      if (semesterSel) semesterSel.value = "";
      if (sectionSel) sectionSel.value = "";
      populateSections();
      render();
    });
  }

  loadMe();
  loadExams().catch((e) => {
    console.error(e);
    listAvailable.textContent =
      "❌ Could not load exams (are you logged in as student?)";
    listUpcoming.textContent = "";
    listPast.textContent = "";
  });
});
