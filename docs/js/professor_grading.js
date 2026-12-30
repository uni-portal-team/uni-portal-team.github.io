document.addEventListener("DOMContentLoaded", () => {
  const sectionSelect = document.getElementById("section-select");
  const sectionMeta = document.getElementById("section-meta");
  const examSelect = document.getElementById("exam-select");
  const examMeta = document.getElementById("exam-meta");

  const attemptsList = document.getElementById("attempts-list");
  const loadAttemptsBtn = document.getElementById("load-attempts");

  const attemptTitle = document.getElementById("attempt-title");
  const attemptMsg = document.getElementById("attempt-msg");
  const answersList = document.getElementById("answers-list");

  const saveGradesBtn = document.getElementById("save-grades");
  const profName = document.getElementById("prof-name");

  let sectionsCache = [];
  let selectedSection = null;
  let selectedExamId = null;
  let selectedAttemptId = null;
  let lastAnswers = [];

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
    if (!res.ok) throw new Error(data?.error || data?.message || "Request failed");
    return data;
  }

  function fmt(dt) {
    if (!dt) return "—";
    const d = new Date(dt);
    if (Number.isNaN(d.getTime())) return String(dt);
    return d.toLocaleString();
  }

  async function loadProfessorName() {
    try {
      const me = await api("/professor/me");
      profName.textContent = `Logged in: ${me.first_name} ${me.last_name}`;
    } catch {
      profName.textContent = "";
    }
  }

  async function loadSections() {
    const rows = await api("/professor/sections");
    sectionsCache = rows;

    sectionSelect.innerHTML = rows
      .map(
        (s) =>
          `<option value="${s.section_id}">
            ${esc(s.course_title)} • Sec ${s.section_id} • ${esc(s.semester)}
          </option>`
      )
      .join("");

    selectedSection = rows[0] || null;
    renderSectionMeta();
  }

  function renderSectionMeta() {
    const sid = Number(sectionSelect.value);
    selectedSection = sectionsCache.find((s) => s.section_id === sid) || null;

    if (!selectedSection) {
      sectionMeta.textContent = "";
      return;
    }

    sectionMeta.textContent =
      `Course: ${selectedSection.course_title} (course_id=${selectedSection.course_id}) • ` +
      `Semester: ${selectedSection.semester}`;
  }

  async function loadExamsForSection() {
    if (!selectedSection) return;

    const exams = await api(`/professor/exams?section_id=${selectedSection.section_id}`);

    examSelect.innerHTML = exams.length
      ? exams.map((e) => `<option value="${e.exam_id}">${esc(e.title)} (#${e.exam_id})</option>`).join("")
      : "";

    if (!exams.length) {
      examMeta.textContent = "No exams found for this section.";
      selectedExamId = null;
      return;
    }

    selectedExamId = Number(exams[0].exam_id);
    examMeta.textContent =
      `Status: ${exams[0].status} • Duration: ${exams[0].duration_minutes} min • ` +
      `Start: ${fmt(exams[0].start_at)} • End: ${fmt(exams[0].end_at)}`;
  }

  async function loadAttempts() {
    if (!selectedExamId) {
      attemptsList.textContent = "Select an exam first.";
      return;
    }

    attemptsList.textContent = "Loading…";
    answersList.innerHTML = `<div class="muted">Open a submission to grade.</div>`;
    attemptTitle.textContent = "";
    attemptMsg.textContent = "";
    saveGradesBtn.disabled = true;

    const rows = await api(`/professor/exams/${selectedExamId}/attempts`);

    if (!rows.length) {
      attemptsList.innerHTML = `<div class="muted">No submissions yet.</div>`;
      return;
    }

    attemptsList.innerHTML = rows
      .map((a) => {
        const st = String(a.status || "").toLowerCase();
        const badgeClass = st === "graded" ? "ok" : "warn";
        return `
          <div class="item">
            <h3>${esc(a.student_name || "Student")} <span class="badge ${badgeClass}">${esc(st)}</span></h3>
            <div class="muted">Submitted: ${esc(fmt(a.submitted_at))}</div>
            <div class="muted">Score: ${esc(a.score ?? "—")}</div>
            <div style="margin-top:10px">
              <button class="btn primary" data-open="${a.attempt_id}">Open</button>
            </div>
          </div>
        `;
      })
      .join("");

    document.querySelectorAll("[data-open]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = Number(btn.getAttribute("data-open"));
        await openAttempt(id);
      });
    });
  }

  function renderAnswerCard(a) {
    const type = String(a.type || "");
    const maxPts = Number(a.max_points || 0);

    let studentAns = "—";
    if (type === "multiple_choice") {
      studentAns = a.selected_label
        ? `${esc(a.selected_label)}. ${esc(a.selected_text || "")}`
        : "—";
    } else {
      studentAns = esc(a.answer_text || "");
    }

    let correct = "";
    if (type === "multiple_choice") {
      correct = `<div class="muted">Correct: ${esc(a.correct_label || a.correct_answer || "—")}</div>`;
    } else if (type === "true_false") {
      correct = `<div class="muted">Correct: ${esc(a.correct_answer || "—")}</div>`;
    }

    const autoGrade =
      type !== "descriptive"
        ? `<div style="margin-top:8px">
            <span class="badge ${a.is_correct ? "ok" : "warn"}">
              ${a.is_correct == null ? "pending" : a.is_correct ? "correct" : "wrong"}
            </span>
            <span class="badge">Points: ${esc(a.points_awarded ?? 0)} / ${esc(maxPts)}</span>
          </div>`
        : "";

    const gradeUI =
      type === "descriptive"
        ? `
          <div class="row" style="grid-template-columns: 0.5fr 1.5fr; margin-top:10px">
            <div class="field">
              <label>Points (0..${maxPts})</label>
              <input type="number" min="0" max="${maxPts}" step="0.5"
                data-grade-points="${a.question_id}"
                value="${a.points_awarded ?? ""}"
                placeholder="e.g. ${maxPts}"
              />
            </div>
            <div class="muted" style="align-self:end">
              Save to grade this descriptive answer.
            </div>
          </div>
        `
        : "";

    return `
      <div class="item">
        <h4>${esc(type)} • ${esc(a.difficulty)} • Max ${esc(maxPts)} pts</h4>
        <div><b>Prompt:</b> ${esc(a.prompt)}</div>
        <div style="margin-top:8px"><b>Student Answer:</b><br/>${studentAns || "—"}</div>
        ${correct}
        ${autoGrade}
        ${gradeUI}
      </div>
    `;
  }

  async function openAttempt(attemptId) {
    selectedAttemptId = attemptId;
    attemptMsg.textContent = "Loading attempt…";
    answersList.innerHTML = "";

    const data = await api(`/professor/exams/attempts/${attemptId}`);
    const att = data.attempt;
    lastAnswers = data.answers || [];

    attemptTitle.textContent =
      `${att.exam_title} • ${att.course_title} • Section ${att.section_id} • ${att.semester}`;
    attemptMsg.textContent =
      `Student: ${att.student_name} • Status: ${att.status} • Submitted: ${fmt(att.submitted_at)} • Score: ${att.score ?? "—"}`;

    answersList.innerHTML = lastAnswers.length
      ? lastAnswers.map(renderAnswerCard).join("")
      : `<div class="muted">No answers found.</div>`;

    const hasDesc = lastAnswers.some((x) => String(x.type) === "descriptive");
    saveGradesBtn.disabled = !hasDesc;
  }

  saveGradesBtn.addEventListener("click", async () => {
    if (!selectedAttemptId) return;

    try {
      attemptMsg.textContent = "Saving grades…";

      const grades = lastAnswers
        .filter((a) => String(a.type) === "descriptive")
        .map((a) => {
          const ptsEl = document.querySelector(
            `[data-grade-points="${a.question_id}"]`
          );
          const pts = ptsEl?.value;

          if (pts == null || String(pts).trim() === "") return null;

          return {
            question_id: a.question_id,
            points_awarded: Number(pts),
          };
        })
        .filter(Boolean);

      if (!grades.length) {
        attemptMsg.textContent = "No grades entered yet.";
        return;
      }

      await api(`/professor/exams/attempts/${selectedAttemptId}/grade`, {
        method: "PUT",
        body: JSON.stringify({ grades }),
      });

      attemptMsg.textContent = "✅ Grades saved.";
      await openAttempt(selectedAttemptId);
      await loadAttempts();
    } catch (e) {
      attemptMsg.textContent = `❌ ${e.message}`;
    }
  });

  sectionSelect.addEventListener("change", async () => {
    renderSectionMeta();
    await loadExamsForSection();
    attemptsList.innerHTML = `<div class="muted">Select an exam and click Load Submissions.</div>`;
  });

  examSelect.addEventListener("change", () => {
    selectedExamId = Number(examSelect.value);
  });

  loadAttemptsBtn.addEventListener("click", async () => {
    selectedExamId = Number(examSelect.value);
    await loadAttempts();
  });

  async function init() {
    await loadProfessorName();
    await loadSections();
    await loadExamsForSection();
    attemptsList.innerHTML = `<div class="muted">Click “Load Submissions”.</div>`;
  }

  init().catch((e) => {
    console.error(e);
    attemptsList.textContent = "❌ Could not load (are you logged in as professor?)";
  });
});
