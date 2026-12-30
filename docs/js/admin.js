document.addEventListener("DOMContentLoaded", () => {
  populateSemesterDropdown();
  fetchAdminData();

  const logoutBtn = document.getElementById("logout-btn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", logoutUser);
  }

  const menuItems = document.querySelectorAll(".sidebar li");
  const sections = document.querySelectorAll(".content section");
  loadRegistrationRequests();
  // Sidebar navigation
  menuItems.forEach((item, index) => {
    item.addEventListener("click", () => {
      menuItems.forEach((i) => i.classList.remove("active"));
      item.classList.add("active");
      sections.forEach((sec, i) => {
        sec.style.display = i === index ? "block" : "none";
      });
    });
  });

  sections.forEach((sec, i) => {
    sec.style.display = i === 0 ? "block" : "none";
  });

  document
    .getElementById("add-department-form")
    .addEventListener("submit", async (e) => {
      e.preventDefault();

      const name = document.getElementById("dept-name").value.trim();
      const officeLocation = document
        .getElementById("dept-office")
        .value.trim();
      const phone = document.getElementById("dept-phone").value.trim();
      const headId = document.getElementById("dept-head").value.trim();

      if (!name || !officeLocation || !phone) {
        alert("Missing required fields.");
        return;
      }

      try {
        const res = await fetch("/admin/add-department", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            officeLocation,
            phone,
            headProfessorNumber: headId || null,
          }),
        });

        const data = await res.json();
        alert(data.message);
      } catch (err) {
        console.error("Add Department Error:", err);
        alert("Failed to add department.");
      }
    });

  // 🔹 Load Registration Requests
  async function loadRegistrationRequests() {
    try {
      const res = await fetch("/admin/requests");
      const requests = await res.json();
      const table = document.getElementById("registrationRequests");
      table.innerHTML = ""; // Clear previous rows

      requests.forEach((req) => {
        const row = document.createElement("tr");
        if (req.student_number) {
          row.innerHTML = `
        <td>${req.student_number}</td>
        <td>${req.person_type}</td>
        <td>
          <button onclick="handleApprove('${req.request_id}')">Approve</button>
          <button onclick="handleReject('${req.request_id}')">Reject</button>
        </td>
      `;
        } else {
          row.innerHTML = `
        <td>${req.professor_number}</td>
        <td>${req.person_type}</td>
        <td>
          <button onclick="handleApprove('${req.request_id}')">Approve</button>
          <button onclick="handleReject('${req.request_id}')">Reject</button>
        </td>
      `;
        }
        table.appendChild(row);
      });
    } catch (err) {
      console.error("Failed to load requests:", err);
    }
  }

  // 🔹 Approve
  window.handleApprove = async (request_id) => {
    try {
      const res = await fetch("/admin/approve-registration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request_id }),
      });
      const data = await res.json();
      alert(data.message);
      loadRegistrationRequests();
    } catch (err) {
      console.error(err);
      alert("Failed to approve.");
    }
  };

  // 🔹 Reject
  window.handleReject = async (request_id) => {
    try {
      const res = await fetch("/admin/reject-registration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request_id }),
      });
      const data = await res.json();
      alert(data.message);
      loadRegistrationRequests();
    } catch (err) {
      console.error(err);
      alert("Failed to reject.");
    }
  };

  // 🔹 Load Reports
  document
    .getElementById("loadReportsBtn")
    ?.addEventListener("click", async () => {
      try {
        const res = await fetch("/admin/reports");
        const reports = await res.json();
        const output = document.getElementById("reportOutput");
        output.innerHTML = JSON.stringify(reports, null, 2);
      } catch (err) {
        console.error(err);
        alert("Failed to load reports.");
      }
    });

  // 🔹 Assign Professor to Section
  // Add this to your admin.js file

  // Fetch and display sections
  async function loadSections() {
    try {
      const res = await fetch("/admin/sections");
      const sections = await res.json();

      const select = document.getElementById("sectionSelect");
      select.innerHTML = '<option value="">Select a section</option>';

      sections.forEach((section) => {
        const option = document.createElement("option");
        option.value = section.section_id;

        // Format the display text with all relevant info
        let professorText = section.professor_first_name
          ? ` (Prof: ${section.professor_first_name} ${section.professor_last_name})`
          : " (No professor assigned)";

        option.textContent = `${section.course_title} - ${section.semester} ${section.day_of_week} ${section.start_time}-${section.end_time}${professorText}`;
        select.appendChild(option);
      });
    } catch (err) {
      console.error("Error loading sections:", err);
      alert("Failed to load sections");
    }
  }

  // Modified assign professor function
  document
    .getElementById("assignProfBtn")
    ?.addEventListener("click", async () => {
      const professorNumber = document
        .getElementById("professorNumber")
        .value.trim();
      const sectionId = document.getElementById("sectionSelect").value;

      if (!professorNumber || !sectionId) {
        alert("Please fill all fields");
        return;
      }

      try {
        const res = await fetch("/admin/assign-professor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ professorNumber, sectionId }),
        });

        const data = await res.json();
        if (res.ok) {
          alert(`Professor assigned successfully to section!`);
          // Clear the inputs
          document.getElementById("professorNumber").value = "";
          document.getElementById("sectionSelect").value = "";
        } else {
          alert(data.message || "Failed to assign professor");
        }
      } catch (err) {
        console.error(err);
        alert("Failed to assign professor");
      }
    });

  // Load sections when page loads
  document.addEventListener("DOMContentLoaded", loadSections());

  function saveCourse() {
    const title = document.getElementById("courseTitle").value;
    const deptId = document.getElementById("courseDept").value;
    const desc = document.getElementById("courseDesc").value;

    // Call your backend function or procedure here
    console.log("Saving course:", { title, deptId, desc });
  }
  // Initial load
  loadRegistrationRequests();
});

function assignProfessorToSection() {
  const profId = document.getElementById("assignProfessorId").value;
  const sectionId = document.getElementById("assignSectionId").value;

  // Backend assign logic here
  console.log("Assigning professor:", { profId, sectionId });
}
function attachDeleteListeners() {
  document.querySelectorAll(".delete-dept-btn").forEach((btn) =>
    btn.addEventListener("click", async (e) => {
      const id = e.target.dataset.id;
      if (!confirm("Are you sure you want to delete this department?")) return;

      try {
        const res = await fetch(`/admin/departments/${id}`, {
          method: "DELETE",
        });
        const data = await res.json();
        alert(data.message);
        loadDepartments();
      } catch (err) {
        console.error("Delete Department Error:", err);
        alert("Failed to delete department.");
      }
    })
  );
}

// Load all departments
async function loadDepartments() {
  try {
    const res = await fetch("/admin/departments");
    const departments = await res.json();
    const tbody = document.querySelector("#departmentsTable tbody");
    tbody.innerHTML = "";

    departments.forEach((dept) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><input type="text" value="${dept.name}" data-id="${
        dept.department_id
      }" class="dept-name"></td>
        <td><input type="text" value="${
          dept.office_location
        }" class="dept-office"></td>
        <td><input type="text" value="${dept.phone}" class="dept-phone"></td>
        <td><input type="text" value="${
          dept.head_professor_number || ""
        }" class="dept-head"></td>
       <td>
  <button class="update-dept-btn" data-id="${
    dept.department_id
  }">Update</button>
  <button class="delete-dept-btn" data-id="${
    dept.department_id
  }">Delete</button>
</td>

      `;
      tbody.appendChild(tr);
    });

    attachUpdateListeners();
    attachDeleteListeners();
  } catch (err) {
    console.error("Load Departments Error:", err);
  }
}

function attachUpdateListeners() {
  document.querySelectorAll(".update-dept-btn").forEach((btn) =>
    btn.addEventListener("click", async (e) => {
      const tr = e.target.closest("tr");
      const id = e.target.dataset.id;
      const name = tr.querySelector(".dept-name").value.trim();
      const officeLocation = tr.querySelector(".dept-office").value.trim();
      const phone = tr.querySelector(".dept-phone").value.trim();
      const headId = tr.querySelector(".dept-head").value.trim();

      console.log(id);
      if (!name || !officeLocation || !phone) {
        alert("Name, office location and phone are required.");
        return;
      }
      console.log(id);
      try {
        const res = await fetch(`/admin/departments/${id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            officeLocation,
            phone,
            headProfessorNumber: headId || null,
          }),
        });
        const data = await res.json();
        alert(data.message);
        loadDepartments();
      } catch (err) {
        console.error("Update Dept Error:", err);
        alert("Failed to update department1.");
      }
    })
  );
}

// Search departments by name
async function searchDepartments() {
  const query = document.getElementById("searchDeptInput").value.trim();
  if (!query) {
    alert("Please enter search text.");
    return;
  }

  try {
    const res = await fetch(
      `/admin/departments/search?q=${encodeURIComponent(query)}`
    );
    const departments = await res.json();
    const tbody = document.querySelector("#departmentsTable tbody");
    tbody.innerHTML = "";

    if (departments.length === 0) {
      tbody.innerHTML = "<tr><td colspan='5'>No departments found.</td></tr>";
      return;
    }

    departments.forEach((dept) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><input type="text" value="${dept.name}" data-id="${
        dept.department_id
      }" class="dept-name"></td>
        <td><input type="text" value="${
          dept.office_location
        }" class="dept-office"></td>
        <td><input type="text" value="${dept.phone}" class="dept-phone"></td>
        <td><input type="text" value="${
          dept.head_professor_number || ""
        }" class="dept-head"></td>
        <td>
  <button class="update-dept-btn" data-id="${
    dept.department_id
  }">Update</button>
  <button class="delete-dept-btn" data-id="${
    dept.department_id
  }">Delete</button>
</td>

      `;
      tbody.appendChild(tr);
    });
    attachUpdateListeners();
    attachDeleteListeners();
  } catch (err) {
    console.error("Search Departments Error:", err);
  }
}

loadDepartments();

// Load courses for dropdown
async function loadCourses() {
  try {
    const res = await fetch("/admin/courses");
    const courses = await res.json();

    const select = document.getElementById("sectionCourseSelect");
    select.innerHTML = '<option value="">Select a course</option>';

    courses.forEach((course) => {
      const option = document.createElement("option");
      option.value = course.course_id;
      option.textContent = course.title;
      select.appendChild(option);
    });
  } catch (err) {
    console.error("Error loading courses:", err);
    alert("Failed to load courses");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  loadCourses();
});
async function logoutUser() {
  try {
    const response = await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
    });

    if (response.ok) {
      // Clear any client-side storage if needed
      localStorage.clear();
      sessionStorage.clear();

      // Redirect to login page
      window.location.href = "/";
    } else {
      const error = await response.json();
      console.error("Logout failed:", error);
      alert("Logout failed. Please try again.");
    }
  } catch (error) {
    console.error("Error during logout:", error);
    alert("An error occurred during logout.");
  }
}

async function fetchAdminData() {
  try {
    console.log("hellllll");
    const response = await fetch("/admin/me", {
      credentials: "include",
    });

    if (response.status === 403) {
      // Was redirected to home page (not an admin)
      window.location.href = "/";
      return;
    }

    if (!response.ok) {
      throw new Error("Failed to fetch admin data");
    }

    return await response.json();
  } catch (error) {
    console.error("Error:", error);
    // Handle error (show message, redirect, etc.)
  }
}
// =========================
// Admin Chat Panel
// =========================
(function () {
  const API = "/api/chat/admin";
  let selectedVisitorId = null;
  let pollTimer = null;

  function escapeHtml(s) {
    return (s || "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#039;",
        }[c])
    );
  }

  async function loadSessions() {
    const res = await fetch(`${API}/sessions`, { credentials: "include" });
    const data = await res.json();

    const list = document.getElementById("chatSessionsList");
    if (!list) return;

    list.innerHTML = "";
    const sessions = data.sessions || [];

    if (!sessions.length) {
      list.innerHTML = `<div style="padding:10px; color:#666;">No chats yet</div>`;
      return;
    }

    for (const s of sessions) {
      const item = document.createElement("div");
      item.style.padding = "10px";
      item.style.borderRadius = "10px";
      item.style.cursor = "pointer";
      item.style.marginBottom = "8px";
      item.style.border = "1px solid rgba(0,0,0,0.10)";
      item.style.background =
        selectedVisitorId === s.visitor_id ? "#e9f2ff" : "white";

      const last = s.last_message
        ? escapeHtml(s.last_message)
        : "(no messages)";
      const who = s.last_sender ? `• ${s.last_sender}` : "";
      item.innerHTML = `
        <div style="font-size:12px; color:#555;">Visitor: ${escapeHtml(
          s.visitor_id
        )}</div>
        <div style="margin-top:6px; font-size:13px; color:#111;">
          ${last.length > 80 ? last.slice(0, 80) + "..." : last}
        </div>
        <div style="margin-top:6px; font-size:12px; color:#777;">${escapeHtml(
          s.status
        )} ${who}</div>
      `;

      item.addEventListener("click", () => {
        selectedVisitorId = s.visitor_id;
        document.getElementById(
          "selectedVisitorLabel"
        ).textContent = `Chat: ${s.visitor_id}`;
        loadSessions(); // refresh highlight
        loadMessages();
        startPolling();
      });

      list.appendChild(item);
    }
  }

  async function loadMessages() {
    if (!selectedVisitorId) return;

    const res = await fetch(`${API}/history/${selectedVisitorId}`, {
      credentials: "include",
    });
    const data = await res.json();

    const box = document.getElementById("adminChatMessages");
    if (!box) return;

    box.innerHTML = "";
    for (const m of data.messages || []) {
      const row = document.createElement("div");
      row.style.margin = "8px 0";
      row.style.display = "flex";
      row.style.justifyContent =
        m.sender_type === "admin" ? "flex-end" : "flex-start";

      const bubble = document.createElement("div");
      bubble.style.maxWidth = "75%";
      bubble.style.padding = "10px 12px";
      bubble.style.borderRadius = "14px";
      bubble.style.whiteSpace = "pre-wrap";
      bubble.style.wordBreak = "break-word";
      bubble.style.fontSize = "14px";

      if (m.sender_type === "admin") {
        bubble.style.background = "#1f6feb";
        bubble.style.color = "white";
      } else {
        bubble.style.background = "white";
        bubble.style.border = "1px solid rgba(0,0,0,0.12)";
        bubble.style.color = "#111";
      }

      bubble.textContent = m.message;
      row.appendChild(bubble);
      box.appendChild(row);
    }

    box.scrollTop = box.scrollHeight;
  }

  async function sendAdminMessage() {
    if (!selectedVisitorId) {
      alert("Select a chat session first.");
      return;
    }

    const input = document.getElementById("adminChatInput");
    const text = input.value.trim();
    if (!text) return;

    input.value = "";

    await fetch(`${API}/message`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visitorId: selectedVisitorId, message: text }),
    });

    await loadMessages();
    await loadSessions();
  }

  function startPolling() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(async () => {
      await loadMessages();
      await loadSessions();
    }, 5000);
  }

  document.addEventListener("DOMContentLoaded", () => {
    // Only run if admin chat section exists in this page
    if (!document.getElementById("chatSessionsList")) return;

    document
      .getElementById("refreshChatsBtn")
      .addEventListener("click", loadSessions);
    document
      .getElementById("adminChatSendBtn")
      .addEventListener("click", sendAdminMessage);
    document
      .getElementById("adminChatInput")
      .addEventListener("keydown", (e) => {
        if (e.key === "Enter") sendAdminMessage();
      });

    loadSessions();
  });
})();

// ============================
// Admin Unpaid Payments UI
// ============================
document.addEventListener("DOMContentLoaded", () => {
  const semSel = document.getElementById("unpaidSemesterSelect");
  const loadBtn = document.getElementById("loadUnpaidBtn");
  const body = document.getElementById("unpaidPaymentsBody");

  if (!semSel || !loadBtn || !body) return; // section not on page

  loadBtn.addEventListener("click", loadUnpaid);

  async function loadSemesters() {
    const res = await fetch("/admin/payments/semesters", {
      credentials: "include",
    });
    if (!res.ok) return;
    const data = await res.json();

    semSel.innerHTML = "";
    for (const s of data.semesters || []) {
      const opt = document.createElement("option");
      opt.value = s;
      opt.textContent = s;
      semSel.appendChild(opt);
    }
  }

  function fmt(n) {
    return Number(n || 0).toFixed(2);
  }

  async function loadUnpaid() {
    const semester = semSel.value;
    if (!semester) return;

    const res = await fetch(
      `/admin/payments/unpaid?semester=${encodeURIComponent(semester)}`,
      {
        credentials: "include",
      }
    );
    const data = await res.json();

    if (!res.ok) {
      body.innerHTML = `<tr><td colspan="7">${
        data.message || "Failed to load"
      }</td></tr>`;
      return;
    }

    const rows = data.rows || [];
    body.innerHTML = "";

    if (!rows.length) {
      body.innerHTML = `<tr><td colspan="7">No unpaid students for this semester</td></tr>`;
      return;
    }

    for (const r of rows) {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${r.student_number}</td>
        <td>${r.first_name} ${r.last_name}</td>
        <td>${r.email}</td>
        <td>${r.unpaid_sections}</td>
        <td>${fmt(r.total_due)}</td>
        <td>${fmt(r.total_paid)}</td>
        <td><b>${fmt(r.balance)}</b></td>
      `;
      body.appendChild(tr);
    }
  }

  loadSemesters();
});
