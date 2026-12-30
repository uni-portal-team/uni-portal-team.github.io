document.addEventListener("DOMContentLoaded", () => {
  const examTitle = document.getElementById("exam-title");
  const examMeta = document.getElementById("exam-meta");
  const examMsg = document.getElementById("exam-msg");
  const examForm = document.getElementById("exam-form");
  const submitBtn = document.getElementById("submit-exam");

  const timerValue = document.getElementById("timer-value");
  const timerRing = document.getElementById("timer-ring");

  const resultsBox = document.getElementById("results");
  const resultsSummary = document.getElementById("results-summary");
  const resultsList = document.getElementById("results-list");

  let attemptId = null;
  let examId = null;
  let secondsLeft = 0;
  let totalSeconds = 1;
  let timer = null;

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

  function fmtTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function setRingProgress(left, total) {
    const pct = total > 0 ? left / total : 0;
    const deg = Math.max(0, Math.min(360, Math.floor(pct * 360)));
    timerRing.style.background = `conic-gradient(var(--primary) ${deg}deg, #e9eef7 ${deg}deg)`;
  }

  function updateTimerUI() {
    timerValue.textContent = fmtTime(secondsLeft);
    if (secondsLeft <= 60) timerRing.classList.add("pulse");
    else timerRing.classList.remove("pulse");
    setRingProgress(secondsLeft, totalSeconds);
  }

  function stopTimer() {
    if (timer) clearInterval(timer);
    timer = null;
    timerRing.classList.remove("pulse");
  }

  function startTimer() {
    stopTimer();
    updateTimerUI();

    timer = setInterval(async () => {
      secondsLeft -= 1;
      if (secondsLeft <= 0) {
        secondsLeft = 0;
        updateTimerUI();
        stopTimer();
        try {
          examMsg.textContent = "⏳ Time is up — auto submitting…";
          await submitExam(true);
        } catch (e) {
          console.error(e);
          examMsg.textContent =
            "Time expired, but submit failed. Refresh page.";
        }
        return;
      }
      updateTimerUI();
    }, 1000);
  }

  async function saveAnswer(questionId, selectedChoiceId, answerText) {
    if (!attemptId) return;
    await api(`/student/exams/attempts/${attemptId}/answer`, {
      method: "PUT",
      body: JSON.stringify({
        question_id: questionId,
        selected_choice_id: selectedChoiceId,
        answer_text: answerText,
      }),
    });
  }

  function renderQuestions(payload) {
    examForm.innerHTML = "";

    for (const q of payload.questions) {
      const wrap = document.createElement("div");
      wrap.className = "question";

      wrap.innerHTML = `
        <div class="qtitle">
          <div><b>Question</b> • ${esc(q.type)} • ${esc(q.difficulty)}</div>
          <div class="qmeta">${esc(q.points)} pts</div>
        </div>
        <div>${esc(q.prompt)}</div>
        <div class="qmeta" style="margin-top:6px">Autosaved</div>
        <div class="qbody" id="qbody-${q.question_id}"></div>
      `;

      const body = wrap.querySelector(`#qbody-${q.question_id}`);

      if (q.type === "multiple_choice") {
        for (const ch of q.choices) {
          const checked =
            q.selected_choice_id === ch.choice_id ? "checked" : "";
          body.insertAdjacentHTML(
            "beforeend",
            `
            <label class="choice">
              <input type="radio" name="q-${q.question_id}" value="${
              ch.choice_id
            }" ${checked}/>
              <span><b>${esc(ch.choice_label)}.</b> ${esc(
              ch.choice_text
            )}</span>
            </label>
          `
          );
        }
        body
          .querySelectorAll(`input[name="q-${q.question_id}"]`)
          .forEach((r) => {
            r.addEventListener("change", async () => {
              try {
                await saveAnswer(q.question_id, Number(r.value), null);
              } catch (e) {
                examMsg.textContent = `⚠️ ${e.message}`;
              }
            });
          });
      } else if (q.type === "true_false") {
        const val = (q.answer_text || "").toLowerCase();
        body.innerHTML = `
          <label class="choice">
            <input type="radio" name="q-${q.question_id}" value="true" ${
          val === "true" ? "checked" : ""
        }/>
            <span><b>True</b></span>
          </label>
          <label class="choice">
            <input type="radio" name="q-${q.question_id}" value="false" ${
          val === "false" ? "checked" : ""
        }/>
            <span><b>False</b></span>
          </label>
        `;
        body
          .querySelectorAll(`input[name="q-${q.question_id}"]`)
          .forEach((r) => {
            r.addEventListener("change", async () => {
              try {
                await saveAnswer(q.question_id, null, r.value);
              } catch (e) {
                examMsg.textContent = `⚠️ ${e.message}`;
              }
            });
          });
      } else {
        body.innerHTML = `<textarea rows="4" placeholder="Type your answer...">${esc(
          q.answer_text || ""
        )}</textarea>`;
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
    }
  }

  async function submitExam(isAuto = false) {
    const data = await api(`/student/exams/attempts/${attemptId}/submit`, {
      method: "POST",
    });

    stopTimer();
    submitBtn.disabled = true;
    examMsg.textContent = isAuto ? "✅ Auto-submitted." : "✅ Submitted.";

    // show score + results (MCQ/TF graded)
    resultsBox.classList.remove("hidden");
    resultsSummary.textContent = `Score (MCQ/TF only): ${data.total_score}. Descriptive questions: Pending professor review.`;

    resultsList.innerHTML = (data.results || [])
      .map(
        (r) => `
      <div class="item">
        <div><b>${esc(r.status)}</b> • ${esc(r.type)} • ${esc(
          r.points
        )} pts</div>
        <div class="muted" style="margin-top:6px">${esc(r.prompt)}</div>
      </div>
    `
      )
      .join("");
  }

  submitBtn.addEventListener("click", async () => {
    try {
      await submitExam(false);
    } catch (e) {
      examMsg.textContent = `❌ ${e.message}`;
    }
  });

  async function init() {
    const params = new URLSearchParams(window.location.search);
    examId = Number(params.get("exam_id"));

    if (!examId) {
      examTitle.textContent = "No exam selected.";
      examMsg.textContent = "Go back and choose an available exam.";
      submitBtn.disabled = true;
      return;
    }

    examTitle.textContent = "Loading…";
    examMsg.textContent = "Starting exam…";

    // Backend must enforce time window (upcoming/ended)
    const payload = await api(`/student/exams/${examId}/start`, {
      method: "POST",
    });

    // If backend returns submitted mode, show message and disable
    if (payload.mode === "submitted") {
      examTitle.textContent = payload.exam?.title || "Exam";
      examMeta.textContent = "You already submitted this exam.";
      examMsg.textContent = payload.message || "Submitted.";
      submitBtn.disabled = true;
      return;
    }

    attemptId = payload.attempt.attempt_id;

    examTitle.textContent = payload.exam.title;
    examMeta.textContent =
      `Duration: ${payload.exam.duration_minutes} minutes • ` +
      `End: ${payload.exam.end_at || "—"}`;

    secondsLeft = Number(payload.remaining_seconds || 0);
    totalSeconds = Math.max(1, secondsLeft);
    startTimer();

    renderQuestions(payload);
    examMsg.textContent = "Good luck! Your answers are autosaved.";
  }

  init().catch((e) => {
    console.error(e);
    examTitle.textContent = "Cannot start exam.";
    examMsg.textContent = `❌ ${e.message}`;
    submitBtn.disabled = true;
  });
});
