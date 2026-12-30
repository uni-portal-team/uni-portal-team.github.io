document.addEventListener("DOMContentLoaded", () => {
  document.body.classList.add("is-loaded");

  // quick nav buttons
  document.querySelectorAll("[data-go]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-go");
      const link = document.querySelector(
        `.sidebar nav ul li a[href="#${id}"]`
      );
      if (link) link.click();
    });
  });

  // mirror name to chip
  const syncName = () => {
    const name = document.getElementById("professor-name")?.textContent?.trim();
    if (name) {
      const chip = document.getElementById("top-prof-name");
      if (chip) chip.textContent = name;
    }
  };
  setTimeout(syncName, 700);
  setTimeout(syncName, 1400);

  // ✅ navigate to a section and make it visible (works with hidden sections)
  window.goSection = function (id) {
    const target = document.getElementById(id);
    if (!target) return;

    // 1) Update hash
    window.location.hash = `#${id}`;

    // 2) Try to use existing sidebar link logic (best)
    const link = document.querySelector(`.sidebar a[href="#${id}"]`);
    if (link) {
      link.click(); // triggers your existing "set active section" code
    } else {
      // 3) Fallback: manually toggle sections if no link found
      document
        .querySelectorAll("main section")
        .forEach((s) => s.classList.remove("active"));
      target.classList.add("active");
    }

    // 4) Smooth scroll (after DOM updates)
    requestAnimationFrame(() => {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  // small helper
  async function api(url) {
    const res = await fetch(url, { credentials: "include" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok)
      throw new Error(data?.error || data?.message || "Request failed");
    return data;
  }

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val ?? "—";
  };

  const listEmpty = (wrap, text) => {
    if (!wrap) return;
    wrap.innerHTML = `<div class="listEmpty mutedSmall">${text}</div>`;
  };

  const fmtDate = (s) => {
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString(undefined, { month: "short", day: "2-digit" });
  };

  async function loadDashboard() {
    // Containers
    const todayWrap = document.getElementById("todaySchedule");
    const pendingWrap = document.getElementById("pendingGrading");
    const examsWrap = document.getElementById("upcomingExams");
    const recentWrap = document.getElementById("recentSubmissions");

    try {
      const summary = await api("/professor/dashboard/summary");

      setText("kpi-sections", summary.active_sections);
      setText("kpi-students", summary.total_students);
      setText("kpi-submissions", summary.pending_submissions);
      setText("kpi-exams", summary.upcoming_exams);

      // Today classes
      if (todayWrap) {
        const items = Array.isArray(summary.today_classes)
          ? summary.today_classes
          : [];
        if (!items.length) {
          listEmpty(todayWrap, "No classes scheduled for today.");
        } else {
          todayWrap.innerHTML = items
            .slice(0, 6)
            .map(
              (c) => `
            <div class="listItem">
              <div>
                <div class="itemTitle">${
                  c.course_title || "Course"
                } • Section ${c.section_id}</div>
                <div class="itemSub mutedSmall">${c.day_of_week || "—"} • ${
                c.start_time || "—"
              } - ${c.end_time || "—"} • ${c.room || "—"}</div>
              </div>
               <div class="itemRight">
                <button class="btn btn--ghost" type="button" onclick="goSection('teaching-schedule')">
                  Open <i class="fas fa-arrow-right"></i>
                </button>
              </div>
            </div>
          `
            )
            .join("");
        }
      }

      // Pending grading
      if (pendingWrap) {
        const items = Array.isArray(summary.pending_grading)
          ? summary.pending_grading
          : [];
        if (!items.length) {
          listEmpty(pendingWrap, "Nothing pending right now 🎉");
        } else {
          pendingWrap.innerHTML = items
            .slice(0, 6)
            .map(
              (p) => `
            <div class="listItem">
              <div>
                <div class="itemTitle">${p.title || "Item"} • ${
                p.course_title || "Course"
              }</div>
                <div class="itemSub mutedSmall">Section ${
                  p.section_id
                } • Due ${fmtDate(p.due_date)} • ${
                p.ungraded_count || 0
              } submissions</div>
              </div>
              <div class="itemRight">
                <button class="btn btn--primary" type="button" onclick="goSection('assignment-management')">
                  Grade <i class="fas fa-arrow-right"></i>
                </button>
              </div>
            </div>
          `
            )
            .join("");
        }
      }

      //! Upcoming exams (side)
      if (examsWrap) {
        const items = Array.isArray(summary.upcoming_exams_list)
          ? summary.upcoming_exams_list
          : [];
        if (!items.length) {
          listEmpty(examsWrap, "No upcoming exams.");
        } else {
          examsWrap.innerHTML = items
            .slice(0, 6)
            .map(
              (e) => `
            <div class="listItem">
              <div>
                <div class="itemTitle">${e.title || "Exam"}</div>
                <div class="itemSub mutedSmall">${
                  e.course_title || "Course"
                } • ${fmtDate(e.start_at)} → ${fmtDate(e.end_at)}</div>
              </div>
              <div class="itemRight">
                <button class="btn btn--ghost" type="button" onclick="window.location.href='/dashboards/professor/exams'">>
                  Open <i class="fas fa-arrow-right"></i>
                </button>
              </div>
            </div>
          `
            )
            .join("");
        }
      }

      // Recent submissions (side)
      if (recentWrap) {
        const items = Array.isArray(summary.recent_submissions)
          ? summary.recent_submissions
          : [];
        if (!items.length) {
          listEmpty(recentWrap, "No recent submissions.");
        } else {
          recentWrap.innerHTML = items
            .slice(0, 6)
            .map(
              (s) => `
            <div class="listItem">
              <div>
                <div class="itemTitle">${s.student_name || "Student"} • ${
                s.assignment_title || "Assignment"
              }</div>
                <div class="itemSub mutedSmall">${
                  s.course_title || "Course"
                } • ${fmtDate(s.submitted_at)}</div>
              </div>
              <div class="itemRight">
                <button class="btn btn--ghost" type="button" onclick="goSection('assignment-management')">
                  Open <i class="fas fa-arrow-right"></i>
                </button>
              </div>
            </div>
          `
            )
            .join("");
        }
      }
    } catch (e) {
      console.error(e);
      // fallback empties
      listEmpty(todayWrap, "Failed to load dashboard.");
      listEmpty(pendingWrap, "Failed to load dashboard.");
      listEmpty(examsWrap, "Failed to load dashboard.");
      listEmpty(recentWrap, "Failed to load dashboard.");
    }
  }

  loadDashboard();
});
