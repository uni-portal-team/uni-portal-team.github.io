// Home navbar + countdown
document.addEventListener("DOMContentLoaded", () => {
  // Mobile nav
  const burger = document.getElementById("burger");
  const navLinks = document.getElementById("navLinks");
  if (burger && navLinks) {
    burger.addEventListener("click", () => {
      navLinks.classList.toggle("open");
    });
    navLinks.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => navLinks.classList.remove("open"));
    });
  }

  // Dashboard button based on localStorage user
  const dashBtn = document.getElementById("dashboardBtn");
  if (dashBtn) {
    dashBtn.addEventListener("click", (e) => {
      e.preventDefault();
      try {
        const raw = localStorage.getItem("user");
        if (!raw) return (window.location.href = "./login.html");
        const u = JSON.parse(raw);
        if (u.role === "admin")
          return (window.location.href = "./admin.html");
        if (u.role === "professor")
          return (window.location.href = "./professor.html");
        return (window.location.href = "./student.html");
      } catch {
        window.location.href = "./login.html";
      }
    });
  }

  // Demo contact button
  const fakeSend = document.getElementById("fakeSendBtn");
  if (fakeSend) {
    fakeSend.addEventListener("click", async () => {
      const name = (document.getElementById("cName")?.value || "").trim();
      const email = (document.getElementById("cEmail")?.value || "").trim();
      const message = (document.getElementById("cMsg")?.value || "").trim();

      if (!name || !email || !message) {
        alert("Please fill Name, Email, and Message.");
        return;
      }

      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, message }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.message || "Failed to send message.");
        return;
      }

      alert("Message sent! ✅");
      document.getElementById("cMsg").value = "";
    });
  }

  function getNextSemesterStart(now = new Date()) {
    // Rule:
    // Fall (Sep–Dec) -> Spring next year (Jan 15)
    // Spring (Jan–Apr) -> Summer same year (Jun 1)
    // Summer (May–Aug) -> Fall same year (Sep 1)
    const y = now.getFullYear();
    const m = now.getMonth(); // 0=Jan

    if (m >= 8 && m <= 11) {
      // Sep-Dec
      return {
        label: `Spring ${y + 1}`,
        date: new Date(y + 1, 0, 15, 0, 0, 0), // Jan 15
      };
    }

    if (m >= 0 && m <= 3) {
      // Jan-Apr
      return {
        label: `Summer ${y}`,
        date: new Date(y, 5, 1, 0, 0, 0), // Jun 1
      };
    }

    // May-Aug
    return {
      label: `Fall ${y}`,
      date: new Date(y, 8, 1, 0, 0, 0), // Sep 1
    };
  }

  const next = getNextSemesterStart(new Date());
  const target = next.date;

  const labelEl = document.getElementById("deadlineLabel");
  if (labelEl) labelEl.textContent = `${next.label} Semester Starts`;
  const bigLabel = document.getElementById("deadlineLabelBig");
  if (bigLabel) bigLabel.textContent = `${next.label}`;

  const d = document.getElementById("cdDays");
  const h = document.getElementById("cdHours");
  const m = document.getElementById("cdMinutes");
  const s = document.getElementById("cdSeconds");

  function tick() {
    const now = new Date();
    let diff = target.getTime() - now.getTime();
    if (diff < 0) diff = 0;

    const days = Math.floor(diff / (24 * 60 * 60 * 1000));
    diff -= days * 24 * 60 * 60 * 1000;

    const hours = Math.floor(diff / (60 * 60 * 1000));
    diff -= hours * 60 * 60 * 1000;

    const mins = Math.floor(diff / (60 * 1000));
    diff -= mins * 60 * 1000;

    const secs = Math.floor(diff / 1000);

    if (d) d.textContent = String(days);
    if (h) h.textContent = String(hours).padStart(2, "0");
    if (m) m.textContent = String(mins).padStart(2, "0");
    if (s) s.textContent = String(secs).padStart(2, "0");
  }

  tick();
  setInterval(tick, 1000);
});


document.querySelectorAll(".js-student-dashboard").forEach((link) => {
  link.addEventListener("click", (e) => {
    e.preventDefault();

    try {
      const raw = localStorage.getItem("user");
      if (!raw) return (window.location.href = "./login.html");

      const u = JSON.parse(raw);

      if (u?.role === "student") {
        return (window.location.href = "./student.html");
      }

      return (window.location.href = "./login.html");
    } catch {
      window.location.href = "./login.html";
    }
  });
});

document.querySelectorAll(".js-admin-panel").forEach((link) => {
  link.addEventListener("click", (e) => {
    e.preventDefault();

    try {
      const raw = localStorage.getItem("user");
      if (!raw) return (window.location.href = "./login.html");

      const u = JSON.parse(raw);

      if (u?.role === "admin") {
        return (window.location.href = "./admin.html"); // admin panel page
      }

      return (window.location.href = "./login.html");
    } catch {
      window.location.href = "./login.html";
    }
  });
});

