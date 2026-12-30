// /website/server/public/js/ai.js
// Handles:
// 1) Quick chat: POST /api/ai/chat
// 2) Study plan generator (JSON): POST /api/ai/study-plan

document.addEventListener("DOMContentLoaded", () => {
  const output = document.getElementById("ai-output");
  const prettyEl = document.getElementById("plan-pretty");
  const copyBtn = document.getElementById("plan-copy");
  const tabButtons = Array.from(
    document.querySelectorAll(".ai-tab[data-ai-tab]")
  );
  if (!output) return;

  let lastPlanJson = null;

  // --- Tabs ---
  function setActiveTab(name) {
    tabButtons.forEach((btn) =>
      btn.classList.toggle("active", btn.dataset.aiTab === name)
    );
    const panels = [
      { name: "pretty", el: prettyEl },
      { name: "raw", el: output },
    ];
    panels.forEach((p) => {
      if (!p.el) return;
      p.el.classList.toggle("active", p.name === name);
    });
  }

  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => setActiveTab(btn.dataset.aiTab));
  });

  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      try {
        const text = lastPlanJson
          ? JSON.stringify(lastPlanJson, null, 2)
          : output.textContent || "";
        if (!text) return;
        await navigator.clipboard.writeText(text);
        copyBtn.textContent = "Copied!";
        setTimeout(() => (copyBtn.textContent = "Copy JSON"), 1000);
      } catch (e) {
        console.error("Copy failed:", e);
      }
    });
  }

  // --- Helpers ---
  function setLoading(isLoading) {
    const btn1 = document.getElementById("ai-submit");
    const btn2 = document.getElementById("plan-generate");
    if (btn1) btn1.disabled = isLoading;
    if (btn2) btn2.disabled = isLoading;
    output.textContent = isLoading ? "⏳ Working..." : output.textContent;
  }

  function showMessage(msg) {
    output.textContent = msg;
    // Chat/errors should appear in raw output
    setActiveTab("raw");
  }

  function showJSON(obj) {
    try {
      showMessage(JSON.stringify(obj, null, 2));
    } catch {
      showMessage(String(obj));
    }
  }

  // --- Pretty Renderer for Study Plan ---
  function escapeHtml(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function fmtDate(d) {
    if (!d) return "—";
    const dt = new Date(d);
    if (Number.isNaN(dt.getTime())) return String(d);
    return dt.toISOString().slice(0, 10);
  }

  function fmtDateTime(d) {
    if (!d) return "—";
    const dt = new Date(d);
    if (Number.isNaN(dt.getTime())) return String(d);
    return dt.toISOString().replace("T", " ").slice(0, 16);
  }

  function meetingToText(m) {
    if (!m) return "";
    const day = m.day_of_week || "";
    const s = (m.start_time || "").toString().slice(0, 5);
    const e = (m.end_time || "").toString().slice(0, 5);
    const room = m.room ? ` (${m.room})` : "";
    return `${day} ${s}-${e}${room}`.trim();
  }

  function renderStudyPlanPretty(plan) {
    if (!prettyEl) return;
    if (!plan || typeof plan !== "object") {
      prettyEl.innerHTML = `<div class="ai-empty">No plan data.</div>`;
      return;
    }

    const meta = plan.meta || {};
    const inputs = plan.inputs_used || {};
    const rec = plan.recommendations || {};
    const courses = Array.isArray(inputs.courses) ? inputs.courses : [];
    const homeworks = Array.isArray(inputs.homeworks) ? inputs.homeworks : [];
    const exams = Array.isArray(inputs.exams) ? inputs.exams : [];
    const days = Array.isArray(plan.plan) ? plan.plan : [];

    const courseHtml = courses
      .map((c) => {
        const title = c?.course?.title || "(Untitled course)";
        const credits = c?.course?.credits ?? "—";
        const prof = c?.course?.professor || "—";
        const meetings = (c?.section?.meetings || [])
          .map(meetingToText)
          .filter(Boolean);
        return `
          <div class="ai-card">
            <h4>${escapeHtml(title)}</h4>
            <div class="ai-muted">${escapeHtml(
              String(credits)
            )} credits • Prof. ${escapeHtml(prof)}</div>
            <div style="margin-top:8px">
              ${
                meetings.length
                  ? meetings
                      .map(
                        (t) => `<span class="ai-pill">${escapeHtml(t)}</span>`
                      )
                      .join(" ")
                  : `<span class="ai-muted">No meeting times</span>`
              }
            </div>
          </div>
        `;
      })
      .join("");

    const hwHtml =
      homeworks
        .slice()
        .sort((a, b) => new Date(a.due_date) - new Date(b.due_date))
        .map(
          (a) =>
            `<div class="ai-muted">• <b>${escapeHtml(
              a.title || "Homework"
            )}</b> — due ${escapeHtml(fmtDateTime(a.due_date))}</div>`
        )
        .join("") || `<div class="ai-muted">No homework deadlines found.</div>`;

    const examHtml =
      exams
        .slice()
        .sort(
          (a, b) =>
            new Date(a.date || a.exam_date || 0) -
            new Date(b.date || b.exam_date || 0)
        )
        .map((e) => {
          const label = e.title || e.name || "Exam";
          const date = e.date || e.exam_date || e.datetime;
          return `<div class="ai-muted">• <b>${escapeHtml(
            label
          )}</b> — ${escapeHtml(fmtDateTime(date))}</div>`;
        })
        .join("") || `<div class="ai-muted">No exams found.</div>`;

    const riskHtml =
      Array.isArray(rec.risk_flags) && rec.risk_flags.length
        ? rec.risk_flags
            .map((r) => `<div class="ai-muted">• ${escapeHtml(r)}</div>`)
            .join("")
        : `<div class="ai-muted">No risks flagged.</div>`;

    const rows = [];
    for (const d of days) {
      const date = d.date || "";
      const blocks = Array.isArray(d.blocks) ? d.blocks : [];
      if (!blocks.length) {
        rows.push(`
          <tr>
            <td>${escapeHtml(String(date))}</td>
            <td colspan="5" class="ai-muted">No study blocks</td>
          </tr>
        `);
        continue;
      }
      for (const b of blocks) {
        rows.push(`
          <tr>
            <td>${escapeHtml(String(date))}</td>
            <td>${escapeHtml((b.start_time || "").toString())}–${escapeHtml(
          (b.end_time || "").toString()
        )}</td>
            <td>${escapeHtml(b.course_title || "—")}</td>
            <td>${escapeHtml(b.type || "—")}</td>
            <td>${escapeHtml(b.focus || "—")}</td>
            <td>${escapeHtml(b.deliverable ?? "")}</td>
          </tr>
        `);
      }
    }

    prettyEl.innerHTML = `
      <div class="ai-pretty">
        <div class="ai-grid">
          <div class="ai-card">
            <h4>Plan info</h4>
            <div class="ai-kv">
              <div class="ai-muted">Semester</div><div>${escapeHtml(
                meta.semester || "—"
              )}</div>
              <div class="ai-muted">Generated</div><div>${escapeHtml(
                fmtDate(meta.generated_at)
              )}</div>
              <div class="ai-muted">Start</div><div>${escapeHtml(
                fmtDate(meta.plan_start_date)
              )}</div>
              <div class="ai-muted">End</div><div>${escapeHtml(
                fmtDate(meta.plan_end_date)
              )}</div>
              <div class="ai-muted">Duration</div><div>${escapeHtml(
                String(meta.plan_duration_days ?? "—")
              )} days</div>
              <div class="ai-muted">Daily hours</div><div>${escapeHtml(
                String(meta.daily_available_hours ?? "—")
              )}</div>
            </div>
          </div>

          <div class="ai-card">
            <h4>Course load</h4>
            <div class="ai-muted">${escapeHtml(
              rec.course_load_commentary || "—"
            )}</div>
          </div>

          <div class="ai-card">
            <h4>Risk flags</h4>
            ${riskHtml}
          </div>
        </div>

        <div class="ai-card">
          <h4>Courses this semester</h4>
          <div class="ai-grid" style="grid-template-columns: repeat(2, minmax(0, 1fr));">
            ${courseHtml || `<div class="ai-muted">No courses found.</div>`}
          </div>
        </div>

        <div class="ai-grid">
          <div class="ai-card">
            <h4>Homework deadlines</h4>
            ${hwHtml}
          </div>
          <div class="ai-card">
            <h4>Exams</h4>
            ${examHtml}
          </div>
          <div class="ai-card">
            <h4>Preferences used</h4>
            <div class="ai-muted">${escapeHtml(
              JSON.stringify(inputs.preferences || {}, null, 2)
            )}</div>
          </div>
        </div>

        <div class="ai-card">
          <h4>Daily plan</h4>
          <table class="ai-plan-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Time</th>
                <th>Course</th>
                <th>Type</th>
                <th>Focus</th>
                <th>Deliverable</th>
              </tr>
            </thead>
            <tbody>
              ${
                rows.join("") ||
                `<tr><td colspan="6" class="ai-muted">No plan days returned.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  async function apiPost(url, body) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errMsg = data?.error || data?.message || "Request failed";
      const details = data?.details ? `\n\n${data.details}` : "";
      throw new Error(errMsg + details);
    }
    return data;
  }

  // --- 1) Quick Chat ---
  const chatForm = document.getElementById("ai-form");
  const textarea = document.getElementById("ai-prompt");

  if (chatForm && textarea) {
    chatForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const prompt = (textarea.value || "").trim();
      if (!prompt) return showMessage("Please type a question first.");

      try {
        setLoading(true);
        const data = await apiPost("/api/ai/chat", { prompt });
        showMessage(data.reply || "(No response)");
      } catch (err) {
        console.error("AI chat error:", err);
        showMessage(`❌ Error:\n${err.message}`);
      } finally {
        setLoading(false);
      }
    });
  }

  // --- 2) Study Plan Generator ---
  const planForm = document.getElementById("study-plan-form");
  const durationEl = document.getElementById("plan-duration");
  const semesterEndEl = document.getElementById("semester-end");
  const dailyHoursEl = document.getElementById("daily-hours");
  const prefsEl = document.getElementById("plan-preferences");

  // UX: default semester end date to 10 weeks from today (user can change)
  if (semesterEndEl && !semesterEndEl.value) {
    const d = new Date();
    d.setDate(d.getDate() + 70);
    semesterEndEl.value = d.toISOString().slice(0, 10);
  }

  if (planForm) {
    planForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      const plan_duration_days = Number(durationEl?.value || 7);
      const semester_end_date = (semesterEndEl?.value || "").trim();
      const daily_available_hours = Number(dailyHoursEl?.value || 2);
      const preferencesText = (prefsEl?.value || "").trim();

      if (!semester_end_date)
        return showMessage("Please choose a semester end date.");

      try {
        setLoading(true);
        const data = await apiPost("/api/ai/study-plan", {
          plan_duration_days,
          semester_end_date,
          daily_available_hours,
          preferences: preferencesText ? { notes: preferencesText } : {},
        });

        if (data.plan) {
          lastPlanJson = data.plan;

          // Raw JSON
          output.textContent = JSON.stringify(data.plan, null, 2);

          // Pretty view
          renderStudyPlanPretty(data.plan);
          setActiveTab("pretty");
        } else {
          lastPlanJson = null;
          showJSON(data);
        }
      } catch (err) {
        console.error("Study plan error:", err);
        showMessage(`❌ Error:\n${err.message}`);
      } finally {
        setLoading(false);
      }
    });
  }
});
