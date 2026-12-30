document.addEventListener("DOMContentLoaded", () => {
  const semesterSelect = document.getElementById("semesterSelect");
  const paymentsBody = document.getElementById("paymentsBody");
  const totalLine = document.getElementById("totalLine");

  document.getElementById("refreshBtn").addEventListener("click", loadPayments);
  document.getElementById("payAllBtn").addEventListener("click", payAllShown);
  document.getElementById("logout-btn").addEventListener("click", logoutUser);

  semesterSelect.addEventListener("change", loadPayments);

    function getPreferredTheme() {
    try {
      const saved = localStorage.getItem("theme");
      if (saved === "light" || saved === "dark") return saved;
    } catch (_) {}
    const prefersDark =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    return prefersDark ? "dark" : "light";
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);

    const themeIcon = document.getElementById("themeIcon");
    if (themeIcon) {
      if (theme === "dark") {
        themeIcon.classList.remove("fa-moon");
        themeIcon.classList.add("fa-sun");
      } else {
        themeIcon.classList.remove("fa-sun");
        themeIcon.classList.add("fa-moon");
      }
    }
  }

  // Init theme on every page load
  applyTheme(getPreferredTheme());

  async function logoutUser() {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    localStorage.removeItem("user");
    window.location.href = "./login.html";
  }

  async function loadSemesters() {
    const res = await fetch("/student/payments/semesters", {
      credentials: "include",
    });
    if (!res.ok) return;
    const data = await res.json();

    // keep "All"
    for (const sem of data.semesters || []) {
      const opt = document.createElement("option");
      opt.value = sem;
      opt.textContent = sem;
      semesterSelect.appendChild(opt);
    }
  }

  function fmt(n) {
    return Number(n || 0).toFixed(2);
  }

  async function loadPayments() {
    const semester = semesterSelect.value;
    const res = await fetch(
      `/student/payments?semester=${encodeURIComponent(semester)}`,
      {
        credentials: "include",
      }
    );

    if (!res.ok) {
      paymentsBody.innerHTML = `<tr><td colspan="8">Failed to load payments</td></tr>`;
      return;
    }

    const data = await res.json();
    const payments = data.payments || [];
    paymentsBody.innerHTML = "";

    let totalDue = 0,
      totalPaid = 0,
      totalBal = 0;

    if (!payments.length) {
      paymentsBody.innerHTML = `<tr><td colspan="8">No payments found</td></tr>`;
      totalLine.textContent = "";
      return;
    }

    for (const p of payments) {
      totalDue += Number(p.amount_due || 0);
      totalPaid += Number(p.amount_paid || 0);
      totalBal += Number(p.balance || 0);

      const tr = document.createElement("tr");
      const canPay =
        (p.status === "Unpaid" || p.status === "Partial") &&
        Number(p.balance) > 0;

      tr.innerHTML = `
        <td>${p.semester}</td>
        <td>${p.course_title} (Sec ${p.section_id})</td>
        <td>${p.credits}</td>
        <td>${fmt(p.amount_due)}</td>
        <td>${fmt(p.amount_paid)}</td>
        <td><b>${fmt(p.balance)}</b></td>
        <td>${p.status}</td>
        <td>
          ${
            canPay
              ? `<button data-enroll="${p.enrollment_id}">Pay Remaining</button>`
              : `-`
          }
        </td>
      `;

      const btn = tr.querySelector("button");
      if (btn) {
        btn.addEventListener("click", async () => {
          await payRemaining(p.enrollment_id);
        });
      }

      paymentsBody.appendChild(tr);
    }

    totalLine.textContent = `Total Due: ${fmt(totalDue)} | Total Paid: ${fmt(
      totalPaid
    )} | Total Balance: ${fmt(totalBal)}`;
  }

  async function payRemaining(enrollmentId) {
    const res = await fetch("/student/payments/checkout", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enrollment_id: enrollmentId }),
    });

    const data = await res.json();
    if (!res.ok) {
      alert(data.error || "Checkout failed");
      return;
    }

    window.location.href = data.url; // go to internal gateway page
  }

  async function payAllShown() {
    // collect all buttons in the table = unpaid rows
    const buttons = paymentsBody.querySelectorAll("button[data-enroll]");
    if (!buttons.length) {
      alert("Nothing to pay in this view.");
      return;
    }
    for (const b of buttons) {
      const enrollmentId = b.getAttribute("data-enroll");
      await fetch("/student/payments/pay", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enrollment_id: Number(enrollmentId) }),
      });
    }
    await loadPayments();
  }

  // init
  loadSemesters().then(loadPayments);
});
