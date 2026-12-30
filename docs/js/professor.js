document.addEventListener("DOMContentLoaded", function () {
  const logoutBtn = document.getElementById("logout-btn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", logoutUser);
  }
  // Global variables
  let professorData = {};
  let currentGradebook = [];
  let changeLogData = [];

  // DOM elements
  const navLinks = document.querySelectorAll(".sidebar nav ul li a");
  const sections = document.querySelectorAll("main.content section");
  const profileForm = document.getElementById("profile-form");
  const changePictureBtn = document.getElementById("change-picture-btn");
  const pictureUpload = document.getElementById("picture-upload");
  const profilePicture = document.getElementById("profile-picture");
  const semesterSelect = document.getElementById("semester-select");
  const gradeCourseSelect = document.getElementById("grade-course-select");
  const gradeSectionSelect = document.getElementById("grade-section-select");
  const exportGradesBtn = document.getElementById("export-grades-btn");
  const importGradesBtn = document.getElementById("import-grades-btn");
  const gradesUpload = document.getElementById("grades-upload");
  const logStartDate = document.getElementById("log-start-date");
  const logEndDate = document.getElementById("log-end-date");
  const logActionType = document.getElementById("log-action-type");
  const applyLogFilters = document.getElementById("apply-log-filters");

  // Navigation
  navLinks.forEach((link) => {
    link.addEventListener("click", function (e) {
      e.preventDefault();

      // Update active nav link
      navLinks.forEach((navLink) =>
        navLink.parentElement.classList.remove("active")
      );
      this.parentElement.classList.add("active");

      // Show corresponding section
      const targetId = this.getAttribute("href").substring(1);
      sections.forEach((section) => {
        section.classList.remove("active");
        if (section.id === targetId) {
          section.classList.add("active");
        }
      });

      // Load data for the section if needed
      if (targetId === "teaching-schedule") {
        loadTeachingSchedule();
      }
      if (targetId === "grade-management") {
        onGradeManagementShow();
      }
      // In your navLinks.forEach click handler:
      if (targetId === "grade-change-logs") {
        onChangeLogsShow();
      }
      if (targetId === "assignment-management") {
        onAssignmentManagementShow();
      }
    });
  });

  // Semester selection change
  semesterSelect.addEventListener("change", loadTeachingSchedule);

  // Grade management
  gradeCourseSelect.addEventListener("change", loadGradeSections);
  gradeSectionSelect.addEventListener("change", loadGradebook);

  // Assignment modal
  addAssignmentBtn.addEventListener(
    "click",
    () => (assignmentModal.style.display = "block")
  );
  closeModal.addEventListener(
    "click",
    () => (assignmentModal.style.display = "none")
  );
  window.addEventListener("click", (e) => {
    if (e.target === assignmentModal) {
      assignmentModal.style.display = "none";
    }
  });

  // Assignment form submission
  assignmentForm.addEventListener("submit", createAssignment);

  // Grade export/import
  exportGradesBtn.addEventListener("click", exportGrades);
  importGradesBtn.addEventListener("click", () => gradesUpload.click());
  gradesUpload.addEventListener("change", importGrades);

  // Change log filters
  applyLogFilters.addEventListener("click", loadChangeLog);

  // Set default dates for change log
  const today = new Date();
  const oneMonthAgo = new Date();
  oneMonthAgo.setMonth(today.getMonth() - 1);

  logStartDate.valueAsDate = oneMonthAgo;
  logEndDate.valueAsDate = today;
});

///////////profile////////////

function fetchProfessorData() {
  fetch("/professor/me", {
    credentials: "include",
  })
    .then((response) => {
      if (!response.ok) {
        if (response.status === 403) {
          window.location.href = "/";
          return;
        }
        throw new Error("Failed to fetch professor data");
      }
      return response.json();
    })
    .then((data) => {
      populateProfileForm(data);
    })
    .catch((error) => {
      console.error("Error:", error);
      showNotification("Failed to load profile data", "error");
    });
}

// Populate form with professor data
function populateProfileForm(professorData) {
  if (!professorData) return;

  // Format dates for display (ISO format for date inputs)
  const dob = professorData.date_of_birth
    ? formatDateForInput(professorData.date_of_birth)
    : "";
  const hireDate = professorData.hire_date
    ? formatDateForDisplay(professorData.hire_date)
    : "";

  // Populate all form fields with null checks
  const fields = {
    "professor-number": professorData.professor_number,
    title: professorData.title,
    department: professorData.department_name,
    "hire-date": hireDate,
    "first-name": professorData.first_name,
    "last-name": professorData.last_name,
    email: professorData.email,
    phone: professorData.phone,
    "date-of-birth": dob,
    address: professorData.address,
    office: professorData.office,
    "office-hours": professorData.office_hours,
  };

  Object.entries(fields).forEach(([id, value]) => {
    const element = document.getElementById(id);
    if (element) element.value = value || "";
  });

  // Update sidebar if exists
  updateSidebarProfile(professorData);
}

// Update sidebar profile information
function updateSidebarProfile(professorData) {
  const sidebarName = document.getElementById("professor-name");
  const sidebarDept = document.getElementById("professor-dept");

  if (sidebarName) {
    const title = professorData.title ? `${professorData.title} ` : "";
    sidebarName.textContent = `${title}${professorData.first_name} ${professorData.last_name}`;
  }

  if (sidebarDept) {
    sidebarDept.textContent = professorData.department_name || "";
  }
}

// Format date for HTML date input (YYYY-MM-DD)
function formatDateForInput(dateString) {
  if (!dateString) return "";
  const date = new Date(dateString);
  return date.toISOString().split("T")[0];
}

// Format date for display (Locale specific)
function formatDateForDisplay(dateString) {
  if (!dateString) return "";
  const date = new Date(dateString);
  return date.toLocaleDateString();
}

// Save profile changes to server
function saveProfileChanges(e) {
  e.preventDefault();

  // Collect form data
  const updatedData = {
    first_name: document.getElementById("first-name").value.trim(),
    last_name: document.getElementById("last-name").value.trim(),
    email: document.getElementById("email").value.trim(),
    phone: document.getElementById("phone").value.trim(),
    address: document.getElementById("address").value.trim(),
    office: document.getElementById("office").value.trim(),
    office_hours: document.getElementById("office-hours").value.trim(),
    title: document.getElementById("title").value.trim(),
    date_of_birth: document.getElementById("date-of-birth").value,
  };

  // Validate required fields
  if (!validateProfileForm(updatedData)) return;

  console.log(updatedData);
  // Send update to server
  fetch("/professor/me", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(updatedData),
  })
    .then(handleUpdateResponse)
    .then((data) => {
      showNotification("Profile updated successfully!", "success");
      populateProfileForm(data);
    })
    .catch((error) => {
      console.error("Update error:", error);
      showNotification(error.message, "error");
    });
}

// Validate form data
function validateProfileForm(data) {
  if (!data.first_name) {
    showNotification("First name is required", "error");
    return false;
  }
  if (!data.last_name) {
    showNotification("Last name is required", "error");
    return false;
  }
  if (!data.email) {
    showNotification("Email is required", "error");
    return false;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    showNotification("Please enter a valid email address", "error");
    return false;
  }
  return true;
}

// Handle update response
function handleUpdateResponse(response) {
  if (!response.ok) {
    if (response.status === 403) {
      window.location.href = "/";
      return;
    }
    return response.json().then((err) => {
      throw new Error(err.error || "Update failed");
    });
  }
  return response.json();
}

// Reset form to original values
function resetProfileForm() {
  fetchProfessorData();
}

// Show notification to user
function showNotification(message, type = "info") {
  // Replace with your preferred notification system
  alert(`${type.toUpperCase()}: ${message}`);
}

// Initialize the form when DOM is loaded
document.addEventListener("DOMContentLoaded", () => {
  fetchProfessorData();

  // Set up form submit handler
  const profileForm = document.getElementById("profile-form");
  if (profileForm) {
    profileForm.addEventListener("submit", saveProfileChanges);
  }

  // Set up reset button if exists
  const resetButton = document.getElementById("cancel-changes");
  if (resetButton) {
    resetButton.addEventListener("click", resetProfileForm);
  }
});

///////////profile////////////

////////////teaching schedule/////////////////

let currentSections = [];

async function loadTeachingSchedule() {
  try {
    const response = await fetch("/professor/sections", {
      credentials: "include",
    });

    if (!response.ok) {
      throw new Error("Failed to fetch teaching schedule");
    }

    currentSections = await response.json();

    // Format the data for display
    currentSections = currentSections.map((section) => ({
      id: section.section_id,
      course: section.course_title,
      semester: section.semester,
      day: section.day_of_week,
      startTime: formatTimeForDisplay(section.start_time),
      endTime: formatTimeForDisplay(section.end_time),
      room: section.room,
      capacity: section.capacity,
      hasCompletedEnrollments: section.has_completed_enrollments, // Add this flag
    }));

    // Update schedule grid and table
    updateScheduleGrid();
    updateSectionsTable();
  } catch (error) {
    console.error("Error loading teaching schedule:", error);
    showNotification("Failed to load teaching schedule", "error");
  }
}

function formatTimeForDisplay(timeString) {
  if (!timeString) return "";
  // Convert "HH:MM:SS" to "HH:MM"
  return timeString.substring(0, 5);
}

function updateSectionsTable() {
  const tbody = document.getElementById("sections-body");
  tbody.innerHTML = "";

  currentSections.forEach((section) => {
    const row = document.createElement("tr");
    const actionCellContent = section.hasCompletedEnrollments
      ? '<span class="completed-text">Completed</span>'
      : `<button class="complete-btn btn btn-primary" data-section-id="${section.id}">Mark as Completed</button>`;

    console.log(actionCellContent);

    row.innerHTML = `
            <td>${section.course}</td>
            <td>${section.semester}</td>
            <td>${section.day} ${section.startTime}-${section.endTime}</td>
            <td>${section.room}</td>
            <td>${section.capacity}</td>
            <td class="${
              section.hasCompletedEnrollments ? "completed-cell" : ""
            }">
                ${actionCellContent}
            </td>
        `;

    tbody.appendChild(row);
  });

  document.querySelectorAll(".complete-btn").forEach((button) => {
    button.addEventListener("click", function () {
      const sectionId = this.getAttribute("data-section-id");
      markSectionAsCompleted(sectionId);
    });
  });
}

async function markSectionAsCompleted(sectionId) {
  try {
    // First confirm with the user
    const isConfirmed = confirm(
      "Are you sure you want to mark this section as completed? This will update all enrollments for this section."
    );

    if (!isConfirmed) return;

    // Call your API to update enrollments
    const response = await fetch(`/professor/sections/${sectionId}/complete`, {
      method: "PUT",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
    });

    if (response.ok) {
      showNotification(
        "Section and enrollments marked as completed successfully!",
        "success"
      );

      // Find the button that was clicked and replace it with "Completed" text
      const buttons = document.querySelectorAll(".complete-btn");
      buttons.forEach((button) => {
        if (button.getAttribute("data-section-id") === sectionId) {
          const td = button.parentElement;
          td.innerHTML = '<span class="completed-text">Completed</span>';
          td.classList.add("completed-cell");
        }
      });
    } else {
      throw new Error(await response.text());
    }
  } catch (error) {
    console.error("Error:", error);
    showNotification(
      "An error occurred while marking the section as completed.",
      "error"
    );
  }
}

function getCurrentSemester() {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1; // Months are 0-11 in JS

  // Determine semester based on month
  if (currentMonth >= 5 && currentMonth <= 8) {
    // May-August (Summer)
    return `Summer ${currentYear}`;
  } else if (currentMonth >= 9 || currentMonth <= 1) {
    // September-January (Fall)
    return `Fall ${currentYear}`;
  } else {
    // February-April (Spring)
    return `Spring ${currentYear}`;
  }
}

function updateScheduleGrid() {
  const currentSemester = getCurrentSemester();

  currentSections.forEach((section) => {
    // Only process sections for the current semester
    if (section.semester === currentSemester) {
      const sectionStart = getHour(section.startTime);
      const sectionEnd = getHour(section.endTime);

      for (let i = sectionStart; i <= sectionEnd; i++) {
        const timeSlot = document.getElementById(`${i}${section.day}`);
        if (timeSlot != null) {
          timeSlot.innerHTML = `${section.course}`;

          // Add click event to show section details
          timeSlot.addEventListener("click", () => {
            showSectionDetails(section.id);
          });
        }
      }
    }
  });
}

function convertTimeToMinutes(timeString) {
  const [hours, minutes] = timeString.split(":").map(Number);
  return hours * 60 + minutes;
}
function getHour(timeString) {
  const [hours, minutes] = timeString.split(":").map(Number);
  return Math.floor(hours);
}

function showSectionDetails(sectionId) {
  const section = currentSections.find((s) => s.id === sectionId);
  if (!section) return;

  alert(
    `Section Details:\n\nCourse: ${section.course}\nSemester: ${section.semester}\nTime: ${section.day} ${section.startTime}-${section.endTime}\nRoom: ${section.room}`
  );
}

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
