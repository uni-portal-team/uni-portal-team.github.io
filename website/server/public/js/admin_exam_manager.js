document.addEventListener("DOMContentLoaded", () => {
  const publishBtn = document.getElementById("publish-exam");
  const closeBtn = document.getElementById("close-exam");
  const statusPill = document.getElementById("exam-status-pill");

  const sectionSelect = document.getElementById("section-select");
  const sectionMeta = document.getElementById("section-meta");
  const refreshExamsBtn = document.getElementById("refresh-exams");

  const createExamForm = document.getElementById("create-exam-form");
  const createExamMsg = document.getElementById("create-exam-msg");

  const examsList = document.getElementById("exams-list");
  const examSelect = document.getElementById("exam-select");
  const loadExamBtn = document.getElementById("load-exam");
  const examQuestions = document.getElementById("exam-questions");

  const tabs = Array.from(document.querySelectorAll(".tab"));
  const panels = {
    manual: document.getElementById("panel-manual"),
    ai: document.getElementById("panel-ai"),
    bank: document.getElementById("panel-bank"),
  };

  // manual form
  const qType = document.getElementById("q-type");
  const qDifficulty = document.getElementById("q-difficulty");
  const qPoints = document.getElementById("q-points");
  const qPrompt = document.getElementById("q-prompt");
  const qExplain = document.getElementById("q-explain");

  const mcqArea = document.getElementById("mcq-area");
  const tfArea = document.getElementById("tf-area");

  const mcqA = document.getElementById("mcq-a");
  const mcqB = document.getElementById("mcq-b");
  const mcqC = document.getElementById("mcq-c");
  const mcqD = document.getElementById("mcq-d");
  const mcqCorrect = document.getElementById("mcq-correct");
  const tfCorrect = document.getElementById("tf-correct");

  const manualForm = document.getElementById("manual-q-form");
  const manualMsg = document.getElementById("manual-msg");

  // AI generator
  const aiForm = document.getElementById("ai-q-form");
  const aiDiff = document.getElementById("ai-difficulty");
  const aiType = document.getElementById("ai-type");
  const aiCount = document.getElementById("ai-count");
  const aiRef = document.getElementById("ai-ref");
  const aiSaveBank = document.getElementById("ai-save-bank");
  const aiMsg = document.getElementById("ai-msg");
  const aiRaw = document.getElementById("ai-raw");

  // Bank
  const bankDifficulty = document.getElementById("bank-difficulty");
  const bankType = document.getElementById("bank-type");
  const loadBankBtn = document.getElementById("load-bank");
  const bankList = document.getElementById("bank-list");

  let sectionsCache = [];
  let selectedSection = null;
  let selectedExamId = null;

  // When opened from the Online Courses list we pass these params.
  const queryParams = new URLSearchParams(window.location.search);
  const onlineCourseIdParam = queryParams.get("online_course_id");
  const sectionIdParam = Number(queryParams.get("section_id") || 0);
  const ocIdEl = document.getElementById("online-course-id");
  if (ocIdEl) ocIdEl.textContent = onlineCourseIdParam || "—";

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
    if (!res.ok) {
      throw new Error(data?.error || data?.message || "Request failed");
    }
    return data;
  }

  function setTab(name) {
    tabs.forEach((t) => t.classList.toggle("active", t.dataset.tab === name));
    Object.keys(panels).forEach((k) =>
      panels[k].classList.toggle("active", k === name)
    );
  }

  tabs.forEach((t) => t.addEventListener("click", () => setTab(t.dataset.tab)));

  function updateManualUI() {
    const type = qType.value;
    mcqArea.style.display = type === "multiple_choice" ? "grid" : "none";
    tfArea.style.display = type === "true_false" ? "flex" : "none";
  }

  qType.addEventListener("change", updateManualUI);
  updateManualUI();

  async function loadAdminName() {
    const el = document.getElementById("admin-name");
    if (!el) return;
    try {
      const me = await api("/api/auth/me");
      el.textContent = me?.name ? `Logged in: ${me.name}` : "";
    } catch {
      el.textContent = "";
    }
  }

  async function loadSections() {
    // Online-course sections come from online-courses admin list
    const resp = await api("/api/online-courses/admin/list");
    const rows = Array.isArray(resp.items) ? resp.items : [];
    sectionsCache = rows.map((r) => ({
      section_id: r.section_id,
      course_id: r.course_id,
      course_title: r.title,
      department_name: r.department_name,
      semester: "ONLINE",
      day_of_week: "ONLINE",
      start_time: "00:00",
      end_time: "00:00",
      room: "ONLINE",
    }));

    sectionSelect.innerHTML = sectionsCache
      .map(
        (s) =>
          `<option value="${s.section_id}">
            ${esc(s.course_title)} • ${esc(s.department_name || "")} • Sec ${s.section_id} • ONLINE
          </option>`
      )
      .join("");

    selectedSection = sectionsCache[0] || null;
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
      `Department: ${selectedSection.department_name || "—"} • ` +
      `Section: ${selectedSection.section_id} • ONLINE`;
  }

  sectionSelect.addEventListener("change", () => {
    renderSectionMeta();
  });

  async function loadExams() {
    if (!selectedSection) return;
    examsList.textContent = "Loading exams...";
    const exams = await api(
      `/admin/exams?section_id=${selectedSection.section_id}`
    );

    if (!exams.length) {
      examsList.textContent = "No exams for this section yet.";
      examSelect.innerHTML = "";
      selectedExamId = null;
      return;
    }

    examsList.innerHTML = exams
      .map(
        (e) => `
        <div class="item">
          <h4>${esc(e.title)} <span class="muted">(${esc(e.status)})</span></h4>
          <div class="muted">Duration: ${esc(e.duration_minutes)} min</div>
          <div class="muted">Start: ${esc(e.start_at || "—")} • End: ${esc(
          e.end_at || "—"
        )}</div>
        </div>
      `
      )
      .join("");

    examSelect.innerHTML = exams
      .map(
        (e) =>
          `<option value="${e.exam_id}">${esc(e.title)} (#${
            e.exam_id
          })</option>`
      )
      .join("");

    selectedExamId = exams[0].exam_id;
  }

  refreshExamsBtn.addEventListener("click", loadExams);

  createExamForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!selectedSection) return;

    createExamMsg.textContent = "Creating…";

    try {
      const title = document.getElementById("exam-title").value.trim();
      const description = document.getElementById("exam-desc").value.trim();
      const duration_minutes = Number(
        document.getElementById("exam-duration").value
      );
      const randomize_questions =
        document.getElementById("exam-randomize").checked;

      const start_at_local = document.getElementById("exam-start").value;
      const end_at_local = document.getElementById("exam-end").value;
      const start_at = start_at_local
        ? new Date(start_at_local).toISOString()
        : null;
      const end_at = end_at_local ? new Date(end_at_local).toISOString() : null;

      const balanceText = document.getElementById("exam-balance").value.trim();
      let difficulty_balance = null;
      if (balanceText) difficulty_balance = JSON.parse(balanceText);

      await api("/admin/exams", {
        method: "POST",
        body: JSON.stringify({
          section_id: selectedSection.section_id,
          title,
          description: description || null,
          start_at,
          end_at,
          duration_minutes,
          randomize_questions,
          difficulty_balance,
        }),
      });

      createExamMsg.textContent = "✅ Exam created.";
      await loadExams();
    } catch (err) {
      console.error(err);
      createExamMsg.textContent = `❌ ${err.message}`;
    }
  });

  loadExamBtn.addEventListener("click", async () => {
    selectedExamId = Number(examSelect.value);
    await loadExamDetails();
  });
  publishBtn?.addEventListener("click", async () => {
    if (!selectedExamId) return;

    try {
      await api(`/admin/exams/${selectedExamId}`, {
        method: "PUT",
        body: JSON.stringify({ status: "published" }),
      });
      await loadExamDetails();
    } catch (err) {
      alert("Publish failed: " + err.message);
    }
  });

  closeBtn?.addEventListener("click", async () => {
    if (!selectedExamId) return;

    try {
      await api(`/admin/exams/${selectedExamId}`, {
        method: "PUT",
        body: JSON.stringify({ status: "closed" }),
      });
      await loadExamDetails();
    } catch (err) {
      alert("Close failed: " + err.message);
    }
  });

  async function loadExamDetails() {
    if (!selectedExamId) {
      examQuestions.textContent = "Select an exam first.";
      return;
    }

    examQuestions.textContent = "Loading exam details…";
    const data = await api(`/admin/exams/${selectedExamId}`);

    // update status pill + enable/disable buttons
    const exam = data.exam || {};
    if (statusPill) statusPill.textContent = `Status: ${exam.status || "—"}`;

    if (publishBtn && closeBtn) {
      const st = exam.status;
      publishBtn.disabled = st === "published" || st === "closed";
      closeBtn.disabled = st === "closed";
    }

    const qs = data.questions || [];
    if (!qs.length) {
      examQuestions.textContent =
        "No questions yet. Add some using Manual / AI / Bank.";
      return;
    }

    examQuestions.innerHTML = qs
      .map((q) => {
        const choices = Array.isArray(q.choices) ? q.choices : [];
        return `
          <div class="item">
            <h4>${esc(q.question_type)} • ${esc(q.difficulty)} • ${esc(
          q.points
        )} pts</h4>
            <div>${esc(q.prompt)}</div>
            ${
              q.question_type === "multiple_choice"
                ? `<div class="muted" style="margin-top:8px">
                    ${choices
                      .map(
                        (c) => `${esc(c.choice_label)}. ${esc(c.choice_text)}`
                      )
                      .join("<br/>")}
                   </div>
                   <div class="muted" style="margin-top:6px">Correct: ${esc(
                     q.correct_answer || "—"
                   )}</div>`
                : `<div class="muted" style="margin-top:6px">Answer: ${esc(
                    q.correct_answer || "—"
                  )}</div>`
            }
            <div style="margin-top:10px">
              <button class="btn" data-remove-q="${
                q.question_id
              }">Remove</button>
            </div>
          </div>
        `;
      })
      .join("");

    // attach remove handlers
    document.querySelectorAll("[data-remove-q]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const qid = Number(btn.getAttribute("data-remove-q"));
        await api(`/admin/exams/${selectedExamId}/questions/${qid}`, {
          method: "DELETE",
        });
        await loadExamDetails();
      });
    });
  }

  // Manual add question
  manualForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    manualMsg.textContent = "";

    if (!selectedExamId)
      return (manualMsg.textContent = "Select an exam first.");

    const type = qType.value;
    const difficulty = qDifficulty.value;
    const points = Number(qPoints.value || 1);
    const prompt = qPrompt.value.trim();
    const explanation = qExplain.value.trim();

    if (!prompt) return (manualMsg.textContent = "Prompt is required.");

    let correct_answer = null;
    let choices = [];

    if (type === "multiple_choice") {
      choices = [
        { label: "A", text: mcqA.value.trim() },
        { label: "B", text: mcqB.value.trim() },
        { label: "C", text: mcqC.value.trim() },
        { label: "D", text: mcqD.value.trim() },
      ].filter((x) => x.text);

      correct_answer = (mcqCorrect.value || "").trim().toUpperCase();
      if (!["A", "B", "C", "D"].includes(correct_answer)) {
        return (manualMsg.textContent = "Correct answer must be A/B/C/D.");
      }
    } else if (type === "true_false") {
      correct_answer = tfCorrect.value;
    } else {
      correct_answer = ""; // optional rubric
    }

    try {
      manualMsg.textContent = "Adding…";
      await api(`/admin/exams/${selectedExamId}/questions`, {
        method: "POST",
        body: JSON.stringify({
          points,
          save_to_bank: true, // manual questions usually belong in bank
          newQuestion: {
            question_type: type,
            difficulty,
            prompt,
            correct_answer,
            explanation: explanation || null,
            choices,
            is_ai_generated: false,
          },
        }),
      });

      manualMsg.textContent = "✅ Added.";
      await loadExamDetails();
    } catch (err) {
      console.error(err);
      manualMsg.textContent = `❌ ${err.message}`;
    }
  });

  // AI Generate + Add
  aiForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    aiMsg.textContent = "";
    aiRaw.textContent = "";

    if (!selectedExamId) return (aiMsg.textContent = "Select an exam first.");
    if (!selectedSection)
      return (aiMsg.textContent = "Select a section first.");

    try {
      aiMsg.textContent = "Generating…";

      const payload = {
        course_title: selectedSection.course_title,
        difficulty: aiDiff.value,
        question_type: aiType.value,
        reference_materials: aiRef.value.trim(),
        count: Number(aiCount.value || 5),
      };

      // This JSON MUST contain difficulty, type, reference materials (your requirement)
      const gen = await api("/admin/exams/ai-generate", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      aiRaw.textContent = JSON.stringify(gen, null, 2);

      const saveToBank = aiSaveBank.checked;
      const questions = gen.questions || [];
      aiMsg.textContent = `AI returned ${questions.length} questions. Adding…`;

      for (const q of questions) {
        await api(`/admin/exams/${selectedExamId}/questions`, {
          method: "POST",
          body: JSON.stringify({
            points: 1,
            save_to_bank: saveToBank,
            newQuestion: {
              question_type: q.question_type,
              difficulty: q.difficulty,
              prompt: q.prompt,
              correct_answer: q.correct_answer,
              explanation: q.explanation || null,
              choices: Array.isArray(q.choices) ? q.choices : [],
              is_ai_generated: true,
            },
          }),
        });
      }

      aiMsg.textContent = "✅ Added generated questions.";
      await loadExamDetails();
    } catch (err) {
      console.error(err);
      aiMsg.textContent = `❌ ${err.message}`;
    }
  });

  // Load Bank
  loadBankBtn.addEventListener("click", async () => {
    if (!selectedSection)
      return (bankList.textContent = "Select a section first.");
    if (!selectedExamId)
      return (bankList.textContent = "Select an exam first.");

    bankList.textContent = "Loading bank…";
    const diff = bankDifficulty.value;
    const type = bankType.value;

    const qs = await api(
      `/admin/exams/question-bank?course_id=${selectedSection.course_id}` +
        (diff ? `&difficulty=${diff}` : "") +
        (type ? `&type=${type}` : "")
    );

    if (!qs.length) {
      bankList.textContent =
        "No questions found for this course with these filters.";
      return;
    }

    bankList.innerHTML = qs
      .map(
        (q) => `
        <div class="item">
          <h4>${esc(q.question_type)} • ${esc(q.difficulty)}</h4>
          <div>${esc(q.prompt)}</div>
          <div class="muted" style="margin-top:8px">
            <button class="btn primary" data-add-bank="${
              q.question_id
            }">Add to Exam</button>
          </div>
        </div>
      `
      )
      .join("");

    document.querySelectorAll("[data-add-bank]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const qid = Number(btn.getAttribute("data-add-bank"));
        await api(`/admin/exams/${selectedExamId}/questions`, {
          method: "POST",
          body: JSON.stringify({ question_id: qid, points: 1 }),
        });
        await loadExamDetails();
      });
    });
  });

  // Link selected exam as final exam for the online course
  document.getElementById("link-final-exam")?.addEventListener("click", async () => {
    const msgEl = document.getElementById("link-final-msg");
    function setMsg(t) {
      if (msgEl) msgEl.textContent = t || "";
    }

    try {
      if (!onlineCourseIdParam) {
        setMsg("Open this page from Admin → Online Courses → Manage Exam.");
        return;
      }
      if (!selectedExamId) {
        setMsg("Please select an exam first.");
        return;
      }

      await api("/api/online-courses/admin/link-exam", {
        method: "POST",
        body: JSON.stringify({
          online_course_id: Number(onlineCourseIdParam),
          exam_id: Number(selectedExamId),
        }),
      });

      setMsg("✅ Final exam linked successfully.");
    } catch (e) {
      setMsg(`❌ ${e.message}`);
    }
  });

  async function init() {
    await loadAdminName();
    await loadSections();
    if (sectionIdParam) {
      sectionSelect.value = String(sectionIdParam);
    }
    renderSectionMeta();
    await loadExams();
  }

  init().catch((e) => {
    console.error(e);
    examsList.textContent =
      "❌ Could not load (are you logged in as admin?)";
  });
});
