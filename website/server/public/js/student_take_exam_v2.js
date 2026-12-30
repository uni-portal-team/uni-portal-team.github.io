// document.addEventListener("DOMContentLoaded", () => {
//   const examTitle = document.getElementById("exam-title");
//   const examMeta = document.getElementById("exam-meta");
//   const examMsg = document.getElementById("exam-msg");
//   const examForm = document.getElementById("exam-form");
//   const submitBtn = document.getElementById("submit-exam");
//   const resultsBox = document.getElementById("results");
//   const resultsSummary = document.getElementById("results-summary");
//   const backBtn = document.getElementById("backBtn");

//   const params = new URLSearchParams(window.location.search);
//   const examId = Number(params.get("exam_id"));
//   const onlineCourseId = params.get("online_course_id");
//   const returnUrl = params.get("return") || (onlineCourseId ? `/dashboards/student/online-course?id=${encodeURIComponent(onlineCourseId)}` : "/dashboards/student/online-courses");

//   if (backBtn) backBtn.href = returnUrl;

//   let attemptId = null;

//   function esc(s) {
//     return String(s ?? "")
//       .replaceAll("&", "&amp;")
//       .replaceAll("<", "&lt;")
//       .replaceAll(">", "&gt;");
//   }

//   async function api(url, options = {}) {
//     const res = await fetch(url, {
//       credentials: "include",
//       headers: {
//         "Content-Type": "application/json",
//         ...(options.headers || {}),
//       },
//       ...options,
//     });
//     const data = await res.json().catch(() => ({}));
//     if (!res.ok) {
//       const err = new Error(data?.error || data?.message || "Request failed");
//       err.status = res.status;
//       err.data = data;
//       throw err;
//     }
//     return data;
//   }

//   function findAnswer(answers, qid) {
//     const a = (answers || []).find((x) => Number(x.question_id) === Number(qid));
//     return a || { selected_choice_id: null, answer_text: "" };
//   }

//   async function saveAnswer(questionId, selectedChoiceId, answerText) {
//     if (!attemptId) return;
//     await api(`/student2/exams/attempts/${attemptId}/answer`, {
//       method: "PUT",
//       body: JSON.stringify({
//         question_id: questionId,
//         selected_choice_id: selectedChoiceId,
//         answer_text: answerText,
//       }),
//     });
//   }

//   function renderQuestions(payload) {
//     const questions = Array.isArray(payload.questions) ? payload.questions : [];
//     const answers = Array.isArray(payload.answers) ? payload.answers : [];

//     examForm.innerHTML = "";

//     questions.forEach((q, idx) => {
//       const a = findAnswer(answers, q.question_id);

//       const wrap = document.createElement("div");
//       wrap.className = "question";

//       wrap.innerHTML = `
//         <div class="qtitle">
//           <div><b>Question ${idx + 1}</b> • ${esc(q.question_type)} • ${esc(q.difficulty)}</div>
//           <div class="qmeta">${esc(q.points)} pts</div>
//         </div>
//         <div>${esc(q.prompt)}</div>
//         <div class="qmeta" style="margin-top:6px">Autosaved</div>
//         <div class="qbody" id="qbody-${q.question_id}"></div>
//       `;

//       const body = wrap.querySelector(`#qbody-${q.question_id}`);

//       if (q.question_type === "multiple_choice") {
//         const choices = Array.isArray(q.choices) ? q.choices : [];
//         choices.forEach((ch) => {
//           const checked = Number(a.selected_choice_id) === Number(ch.choice_id);
//           const lab = document.createElement("label");
//           lab.className = "choice";
//           lab.innerHTML = `
//             <input type="radio" name="q-${q.question_id}" value="${esc(ch.choice_id)}" ${checked ? "checked" : ""}/>
//             <span><b>${esc(ch.choice_label)}.</b> ${esc(ch.choice_text)}</span>
//           `;
//           body.appendChild(lab);
//         });

//         body.querySelectorAll(`input[name="q-${q.question_id}"]`).forEach((r) => {
//           r.addEventListener("change", async () => {
//             try {
//               await saveAnswer(q.question_id, Number(r.value), null);
//             } catch (e) {
//               examMsg.textContent = `⚠️ ${e.message}`;
//             }
//           });
//         });
//       } else if (q.question_type === "true_false") {
//         const val = String(a.answer_text || "").toLowerCase();
//         body.innerHTML = `
//           <label class="choice"><input type="radio" name="q-${q.question_id}" value="true" ${val === "true" ? "checked" : ""}/> <span><b>True</b></span></label>
//           <label class="choice"><input type="radio" name="q-${q.question_id}" value="false" ${val === "false" ? "checked" : ""}/> <span><b>False</b></span></label>
//         `;
//         body.querySelectorAll(`input[name="q-${q.question_id}"]`).forEach((r) => {
//           r.addEventListener("change", async () => {
//             try {
//               await saveAnswer(q.question_id, null, r.value);
//             } catch (e) {
//               examMsg.textContent = `⚠️ ${e.message}`;
//             }
//           });
//         });
//       } else {
//         body.innerHTML = `<textarea rows="4" placeholder="Type your answer...">${esc(a.answer_text || "")}</textarea>`;
//         const ta = body.querySelector("textarea");
//         let t = null;
//         ta.addEventListener("input", () => {
//           if (t) clearTimeout(t);
//           t = setTimeout(async () => {
//             try {
//               await saveAnswer(q.question_id, null, ta.value);
//             } catch (e) {
//               examMsg.textContent = `⚠️ ${e.message}`;
//             }
//           }, 400);
//         });
//       }

//       examForm.appendChild(wrap);
//     });
//   }

//   async function submitExam() {
//     if (!attemptId) return;
//     const data = await api(`/student2/exams/attempts/${attemptId}/submit`, {
//       method: "POST",
//     });

//     submitBtn.disabled = true;
//     examMsg.textContent = "✅ Submitted.";

//     resultsBox.classList.remove("hidden");
//     resultsSummary.innerHTML = `Score: <b>${esc(data.score)}</b><br><a class="btn" style="margin-top:10px;display:inline-flex" href="${esc(returnUrl)}">Back</a>`;

//     // Clear cart if we came from an online course flow (optional)
//     // (kept intentionally simple)
//   }

//   submitBtn.addEventListener("click", async () => {
//     try {
//       await submitExam();
//     } catch (e) {
//       examMsg.textContent = `❌ ${e.message}`;
//     }
//   });

//   async function init() {
//     if (!examId) {
//       examTitle.textContent = "No exam selected.";
//       examMsg.textContent = "Missing exam_id.";
//       submitBtn.disabled = true;
//       return;
//     }

//     examTitle.textContent = "Loading…";
//     examMsg.textContent = "Starting exam…";

//     // Start (only once)
//     try {
//       const started = await api(`/student2/exams/${examId}/start`, { method: "POST" });
//       attemptId = started.attempt_id;
//     } catch (e) {
//       if (e.status === 409) {
//         examMsg.textContent = "You can take this exam only once.";
//       } else if (e.status === 401) {
//         examMsg.textContent = "Please login as a Student.";
//         setTimeout(() => (window.location.href = "/login"), 700);
//         return;
//       } else {
//         examMsg.textContent = e.message;
//       }
//     }

//     // Load exam content (also gives attempt + answers)
//     const payload = await api(`/student2/exams/${examId}`);

//     examTitle.textContent = payload.exam?.title || "Exam";
//     examMeta.textContent = payload.exam?.course_title
//       ? `${payload.exam.course_title} • Duration: ${payload.exam.duration_minutes} min`
//       : `Duration: ${payload.exam?.duration_minutes || "—"} min`;

//     // If we couldn't start because it was already taken, lock the form
//     const attempt = payload.attempt;
//     if (!attemptId && attempt?.attempt_id) {
//       attemptId = attempt.attempt_id;
//     }

//     if (attempt && (attempt.status === "submitted" || attempt.status === "graded")) {
//       submitBtn.disabled = true;
//       examMsg.textContent = "Exam already submitted.";
//       resultsBox.classList.remove("hidden");
//       resultsSummary.innerHTML = `Score: <b>${esc(attempt.score)}</b><br><a class="btn" style="margin-top:10px;display:inline-flex" href="${esc(returnUrl)}">Back</a>`;
//       return;
//     }

//     if (!attemptId) {
//       // Start failed and no attempt to show
//       submitBtn.disabled = true;
//       return;
//     }

//     renderQuestions(payload);
//     examMsg.textContent = "Good luck! Your answers are autosaved.";
//   }

//   init().catch((e) => {
//     console.error(e);
//     examTitle.textContent = "Cannot load exam.";
//     examMsg.textContent = `❌ ${e.message || "Server error"}`;
//     submitBtn.disabled = true;
//   });
// });






document.addEventListener("DOMContentLoaded", () => {
  const examTitle = document.getElementById("exam-title");
  const examMeta = document.getElementById("exam-meta");
  const examMsg = document.getElementById("exam-msg");
  const examForm = document.getElementById("exam-form");
  const submitBtn = document.getElementById("submit-exam");
  const resultsBox = document.getElementById("results");
  const resultsSummary = document.getElementById("results-summary");
  const backBtn = document.getElementById("backBtn");

  const params = new URLSearchParams(window.location.search);
  const examId = Number(params.get("exam_id"));
  const onlineCourseId = params.get("online_course_id");
  const returnUrl =
    params.get("return") ||
    (onlineCourseId
      ? `/dashboards/student/online-course?id=${encodeURIComponent(onlineCourseId)}`
      : "/dashboards/student/online-courses");

  if (backBtn) backBtn.href = returnUrl;

  let attemptId = null;
  let remaining = null;
  let timer = null;

  // =====================
// Fancy Countdown UI
// =====================
let totalSeconds = null;
let timerEl = null;

function ensureTimerUI() {
  if (timerEl) return timerEl;

  // Inject styles once
  if (!document.getElementById("exam-timer-style")) {
    const style = document.createElement("style");
    style.id = "exam-timer-style";
    style.textContent = `
      .exam-timer {
        position: sticky;
        top: 10px;
        z-index: 20;
        margin: 10px 0 14px 0;
        padding: 12px 14px;
        border-radius: 14px;
        border: 1px solid rgba(0,0,0,.12);
        background: rgba(255,255,255,.92);
        backdrop-filter: blur(10px);
        box-shadow: 0 10px 20px rgba(0,0,0,.08);
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .exam-timer .badge {
        width: 40px;
        height: 40px;
        border-radius: 12px;
        display: grid;
        place-items: center;
        font-size: 18px;
        user-select: none;
      }
      .exam-timer .meta {
        flex: 1;
        min-width: 140px;
      }
      .exam-timer .meta .label {
        font-size: 12px;
        opacity: .75;
        margin-bottom: 2px;
      }
      .exam-timer .meta .time {
        font-size: 18px;
        font-weight: 800;
        letter-spacing: .3px;
      }
      .exam-timer .bar {
        height: 10px;
        border-radius: 999px;
        background: rgba(0,0,0,.08);
        overflow: hidden;
        margin-top: 8px;
      }
      .exam-timer .bar > div {
        height: 100%;
        width: 100%;
        border-radius: 999px;
        transition: width .25s linear, filter .2s ease;
      }
      .exam-timer.good .badge { background: rgba(16,185,129,.16); }
      .exam-timer.good .bar > div { background: rgba(16,185,129,1); }

      .exam-timer.warn .badge { background: rgba(245,158,11,.18); }
      .exam-timer.warn .bar > div { background: rgba(245,158,11,1); }

      .exam-timer.danger .badge { background: rgba(239,68,68,.18); }
      .exam-timer.danger .bar > div { background: rgba(239,68,68,1); }

      .exam-timer.pulse {
        animation: examTimerPulse .9s ease-in-out infinite;
      }
      @keyframes examTimerPulse {
        0%, 100% { transform: scale(1); box-shadow: 0 10px 20px rgba(0,0,0,.08); }
        50% { transform: scale(1.01); box-shadow: 0 14px 30px rgba(239,68,68,.14); }
      }

      .exam-timer.timeout {
        background: rgba(239,68,68,.10);
        border-color: rgba(239,68,68,.35);
      }
    `;
    document.head.appendChild(style);
  }

  timerEl = document.createElement("div");
  timerEl.className = "exam-timer good";
  timerEl.innerHTML = `
    <div class="badge" aria-hidden="true">⏳</div>
    <div class="meta">
      <div class="label">Time remaining</div>
      <div class="time" id="exam-timer-text">--:--</div>
      <div class="bar"><div id="exam-timer-bar"></div></div>
    </div>
  `;

  // Insert right above the exam form (best UX)
  if (examForm && examForm.parentNode) {
    examForm.parentNode.insertBefore(timerEl, examForm);
  } else {
    document.body.insertBefore(timerEl, document.body.firstChild);
  }

  return timerEl;
}

function fmtTime(sec) {
  sec = Math.max(0, Number(sec || 0));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function updateTimerUI() {
  if (remaining == null) return;
  ensureTimerUI();

  const tText = timerEl.querySelector("#exam-timer-text");
  const tBar = timerEl.querySelector("#exam-timer-bar");

  tText.textContent = fmtTime(remaining);

  if (typeof totalSeconds === "number" && totalSeconds > 0) {
    const pct = Math.max(0, Math.min(1, remaining / totalSeconds));
    tBar.style.width = `${(pct * 100).toFixed(2)}%`;
  } else {
    tBar.style.width = "100%";
  }

  // Change mood
  timerEl.classList.remove("good", "warn", "danger", "pulse", "timeout");

  if (remaining <= 0) {
    timerEl.classList.add("timeout", "danger");
    tText.textContent = "Time’s up";
    tBar.style.width = "0%";
    return;
  }

  if (remaining <= 60) timerEl.classList.add("danger");
  else if (remaining <= 5 * 60) timerEl.classList.add("warn");
  else timerEl.classList.add("good");

  if (remaining <= 30) timerEl.classList.add("pulse");
}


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
      const err = new Error(data?.error || data?.message || "Request failed");
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function findAnswer(answers, qid) {
    const a = (answers || []).find((x) => Number(x.question_id) === Number(qid));
    return a || { selected_choice_id: null, answer_text: "" };
  }

  function fmtTime(sec) {
    sec = Math.max(0, Number(sec || 0));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function renderTimer() {
    if (remaining == null) return;
    // Put timer in meta text (keeps your HTML unchanged)
    const base = examMeta.dataset.baseMeta || "";
    examMeta.textContent = base;
  }

function startCountdown() {
  if (timer) clearInterval(timer);

  // set total only once (for progress bar)
  if (totalSeconds == null && typeof remaining === "number") {
    totalSeconds = remaining;
  }

  updateTimerUI();

  timer = setInterval(async () => {
    if (remaining == null) return;

    remaining -= 1;
    updateTimerUI();

    if (remaining <= 0) {
      clearInterval(timer);
      timer = null;

      examMsg.textContent = "⏱️ Time is up. Submitting…";
      submitBtn.disabled = true;

      try {
        await submitExam();
      } catch (e) {
        examMsg.textContent = `❌ ${e.message}`;
      }
    }
  }, 1000);
}


  async function saveAnswer(questionId, selectedChoiceId, answerText) {
    if (!attemptId) return;

    try {
      const data = await api(`/student2/exams/attempts/${attemptId}/answer`, {
        method: "PUT",
        body: JSON.stringify({
          question_id: questionId,
          selected_choice_id: selectedChoiceId,
          answer_text: answerText,
        }),
      });

      if (typeof data.remaining_seconds === "number") {
        remaining = data.remaining_seconds;
        renderTimer();
      }
    } catch (e) {
      // If server says attempt got auto-submitted due to timer
      if (e.status === 409 && e.data?.mode === "submitted") {
        submitBtn.disabled = true;
        examMsg.textContent = "⏱️ Time is up. Submitted automatically.";
        resultsBox.classList.remove("hidden");
        resultsSummary.innerHTML = `Score: <b>${esc(e.data?.attempt?.score ?? e.data?.score ?? e.data?.total_score ?? 0)}</b><br><a class="btn" style="margin-top:10px;display:inline-flex" href="${esc(returnUrl)}">Back</a>`;
        return;
      }
      throw e;
    }
  }

  function renderQuestions(payload) {
    const questions = Array.isArray(payload.questions) ? payload.questions : [];
    const answers = Array.isArray(payload.answers) ? payload.answers : [];

    examForm.innerHTML = "";

    questions.forEach((q, idx) => {
      const a = findAnswer(answers, q.question_id);

      const wrap = document.createElement("div");
      wrap.className = "question";

      wrap.innerHTML = `
        <div class="qtitle">
          <div><b>Question ${idx + 1}</b> • ${esc(q.question_type)} • ${esc(q.difficulty)}</div>
          <div class="qmeta">${esc(q.points)} pts</div>
        </div>
        <div>${esc(q.prompt)}</div>
        <div class="qmeta" style="margin-top:6px">Autosaved</div>
        <div class="qbody" id="qbody-${q.question_id}"></div>
      `;

      const body = wrap.querySelector(`#qbody-${q.question_id}`);

      if (q.question_type === "multiple_choice") {
        const choices = Array.isArray(q.choices) ? q.choices : [];
        choices.forEach((ch) => {
          const checked = Number(a.selected_choice_id) === Number(ch.choice_id);
          const lab = document.createElement("label");
          lab.className = "choice";
          lab.innerHTML = `
            <input type="radio" name="q-${q.question_id}" value="${esc(ch.choice_id)}" ${checked ? "checked" : ""}/>
            <span><b>${esc(ch.choice_label)}.</b> ${esc(ch.choice_text)}</span>
          `;
          body.appendChild(lab);
        });

        body.querySelectorAll(`input[name="q-${q.question_id}"]`).forEach((r) => {
          r.addEventListener("change", async () => {
            try {
              await saveAnswer(q.question_id, Number(r.value), null);
            } catch (e) {
              examMsg.textContent = `⚠️ ${e.message}`;
            }
          });
        });
      } else if (q.question_type === "true_false") {
        const val = String(a.answer_text || "").toLowerCase();
        body.innerHTML = `
          <label class="choice"><input type="radio" name="q-${q.question_id}" value="true" ${val === "true" ? "checked" : ""}/> <span><b>True</b></span></label>
          <label class="choice"><input type="radio" name="q-${q.question_id}" value="false" ${val === "false" ? "checked" : ""}/> <span><b>False</b></span></label>
        `;
        body.querySelectorAll(`input[name="q-${q.question_id}"]`).forEach((r) => {
          r.addEventListener("change", async () => {
            try {
              await saveAnswer(q.question_id, null, r.value);
            } catch (e) {
              examMsg.textContent = `⚠️ ${e.message}`;
            }
          });
        });
      } else {
        body.innerHTML = `<textarea rows="4" placeholder="Type your answer...">${esc(a.answer_text || "")}</textarea>`;
        const ta = body.querySelector("textarea");
        let t = null;
        ta.addEventListener("input", () => {
          if (t) clearTimeout(t);
          t = setTimeout(async () => {
            try {
              await saveAnswer(q.question_id, null, ta.value);
            } catch (e) {
              examMsg.textContent = `⚠️ ${e.message}`;
            }
          }, 400);
        });
      }

      examForm.appendChild(wrap);
    });
  }

  async function submitExam() {
    if (!attemptId) return;
    const data = await api(`/student2/exams/attempts/${attemptId}/submit`, {
      method: "POST",
    });

    submitBtn.disabled = true;
    examMsg.textContent = "✅ Submitted.";

    resultsBox.classList.remove("hidden");
    resultsSummary.innerHTML = `Score: <b>${esc(data.score ?? data.total_score ?? 0)}</b><br><a class="btn" style="margin-top:10px;display:inline-flex" href="${esc(returnUrl)}">Back</a>`;
  }

  submitBtn.addEventListener("click", async () => {
    try {
      submitBtn.disabled = true;
      await submitExam();
    } catch (e) {
      submitBtn.disabled = false;
      examMsg.textContent = `❌ ${e.message}`;
    }
  });

  async function init() {
    if (!examId) {
      examTitle.textContent = "No exam selected.";
      examMsg.textContent = "Missing exam_id.";
      submitBtn.disabled = true;
      return;
    }

    examTitle.textContent = "Loading…";
    examMsg.textContent = "Starting exam…";

    // Start/resume
    let started = null;
    try {
      started = await api(`/student2/exams/${examId}/start`, { method: "POST" });
    } catch (e) {
      if (e.status === 401) {
        examMsg.textContent = "Please login as a Student.";
        setTimeout(() => (window.location.href = "/login"), 700);
        return;
      }
      examMsg.textContent = e.message;
      submitBtn.disabled = true;
      return;
    }

    // If submitted already (or auto-submitted)
    if (started?.mode === "submitted") {
      examTitle.textContent = started.exam?.title || "Exam";
      submitBtn.disabled = true;
      examMsg.textContent = started.message || "Exam already submitted.";
      resultsBox.classList.remove("hidden");
      resultsSummary.innerHTML = `Score: <b>${esc(started.attempt?.score ?? started.score ?? started.total_score ?? 0)}</b><br><a class="btn" style="margin-top:10px;display:inline-flex" href="${esc(returnUrl)}">Back</a>`;
      return;
    }

    attemptId = started?.attempt?.attempt_id;
    remaining = started?.remaining_seconds;
    startCountdown();

    if (!attemptId) {
      examTitle.textContent = "Exam";
      examMsg.textContent = "Cannot start exam.";
      submitBtn.disabled = true;
      return;
    }

    // Load exam content (questions + saved answers)
    const payload = await api(`/student2/exams/${examId}`);

    examTitle.textContent = payload.exam?.title || "Exam";

    const metaBase = payload.exam?.course_title
      ? `${payload.exam.course_title} • Duration: ${payload.exam.duration_minutes ?? "—"} min`
      : `Duration: ${payload.exam?.duration_minutes ?? "—"} min`;

    // store base meta for timer rendering
    examMeta.dataset.baseMeta = metaBase;
    examMeta.textContent = metaBase;

    // If attempt already submitted according to GET (race-safe)
    const attempt = payload.attempt;
    if (attempt && (attempt.status === "submitted" || attempt.status === "graded")) {
      submitBtn.disabled = true;
      examMsg.textContent = "Exam already submitted.";
      resultsBox.classList.remove("hidden");
      resultsSummary.innerHTML = `Score: <b>${esc(attempt.score ?? 0)}</b><br><a class="btn" style="margin-top:10px;display:inline-flex" href="${esc(returnUrl)}">Back</a>`;
      return;
    }

    // If server returned remaining_seconds from GET, prefer it
    if (typeof payload.remaining_seconds === "number") remaining = payload.remaining_seconds;

    renderQuestions(payload);
    examMsg.textContent = "Good luck! Your answers are autosaved.";

    if (typeof remaining === "number") startCountdown();
  }

  init().catch((e) => {
    console.error(e);
    examTitle.textContent = "Cannot load exam.";
    examMsg.textContent = `❌ ${e.message || "Server error"}`;
    submitBtn.disabled = true;
  });
});

