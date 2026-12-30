document.addEventListener("DOMContentLoaded", () => {
  // 🔧 Must return sections with day + start_time + end_time + course_title/section_id etc.
  // If your existing professor.js already fetches sections, you can call renderScheduleGrid(sections)
  // Otherwise this will fetch from an API (change URL to your real endpoint).
  initSchedule().catch(console.error);

  async function initSchedule() {
    // Try common endpoints (edit this to your actual one)
    const sections = (await tryFetchJSON("/professor/sections")) || [];
    const res = await fetch("/professor/currentSemester", {
      credentials: "include",
    });
    const data = await res.json();

    if (!Array.isArray(sections)) return;

    clearScheduleGrid();
    renderScheduleGrid(sections, data.currentSemester);
  }

  async function tryFetchJSON(url) {
    try {
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) return null;
      const data = await res.json();
      // If backend returns {sections:[...]} handle it:
      if (Array.isArray(data)) return data;
      if (Array.isArray(data.sections)) return data.sections;
      if (Array.isArray(data.rows)) return data.rows;
      return null;
    } catch {
      return null;
    }
  }

  function clearScheduleGrid() {
    const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
    for (let h = 8; h <= 23; h++) {
      for (const d of days) {
        const cell = document.getElementById(`${h}${d}`);
        if (cell) cell.innerHTML = "";
      }
    }
  }

  function normalizeDay(input) {
    const s = String(input || "")
      .trim()
      .toLowerCase();
    if (!s) return null;

    // handle formats: "Mon", "Monday", "MONDAY", "mon", "monday"
    if (s.startsWith("mon")) return "Monday";
    if (s.startsWith("tue")) return "Tuesday";
    if (s.startsWith("wed")) return "Wednesday";
    if (s.startsWith("thu")) return "Thursday";
    if (s.startsWith("fri")) return "Friday";

    return null;
  }

  function parseTimeToMinutes(t) {
    // accepts "08:00", "8:00", "08:00:00"
    const s = String(t || "").trim();
    const m = s.match(/^(\d{1,2}):(\d{2})/);
    if (!m) return null;
    const hh = Number(m[1]);
    const mm = Number(m[2]);
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
    return hh * 60 + mm;
  }

  function minutesToHour(mins) {
    return Math.floor(mins / 60);
  }

  function fmtTime(t) {
    const mins = parseTimeToMinutes(t);
    if (mins == null) return "—";
    const hh = String(Math.floor(mins / 60)).padStart(2, "0");
    const mm = String(mins % 60).padStart(2, "0");
    return `${hh}:${mm}`;
  }

  function renderScheduleGrid(sections, currentSemester) {
    sections.forEach((sec) => {
      if (sec.semester == currentSemester) {
        const day = normalizeDay(sec.day_of_week || sec.day || sec.weekday);
        if (!day) return;

        const startM = parseTimeToMinutes(sec.start_time || sec.startTime);
        const endM = parseTimeToMinutes(sec.end_time || sec.endTime);
        if (startM == null || endM == null) return;

        // determine affected hours (span multiple cells)
        const startHour = minutesToHour(startM);
        const endHour = minutesToHour(endM);

        // If end is exactly on hour (e.g., 10:00–12:00), fill 10 and 11 only
        const lastHour = endM % 60 === 0 ? endHour - 1 : endHour;

        for (let h = startHour; h <= lastHour; h++) {
          if (h < 8 || h > 23) continue;

          const cell = document.getElementById(`${h}${day}`);
          if (!cell) continue;

          const card = document.createElement("div");
          card.className = "schedChip";

          const courseTitle =
            sec.course_title || sec.course || sec.title || "Course";

          const sectionId =
            sec.section_id || sec.section || sec.sectionNumber || "";

          const room = sec.room || sec.location || "—";

          // show full time only in the first cell, compact in continuation cells
          const timeLabel =
            h === startHour
              ? `${fmtTime(sec.start_time)}–${fmtTime(sec.end_time)}`
              : "↳ continues";

          card.innerHTML = `
          <div class="schedTop">
            <span class="schedCourse">${escapeHtml(courseTitle)}</span>
            <span class="schedSec">Sec ${escapeHtml(sectionId)}</span>
          </div>
          <div class="schedMeta">
            <span>${escapeHtml(timeLabel)}</span>
            <span>${escapeHtml(room)}</span>
          </div>
        `;

          cell.appendChild(card);
        }
      }
    });
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }
});
