// Global variables
let currentGradebook = [];
let gradeCourseSelect1, gradeSectionSelect1, gradebookTable;

// Load courses for grade management dropdown
async function loadGradeCourses() {
  try {
    const response = await fetch("/professor/grade-courses", {
      credentials: "include",
    });

    if (!response.ok) throw new Error("Failed to load courses");

    const courses = await response.json();
    gradeCourseSelect1.innerHTML = '<option value="">Select Course</option>';

    courses.forEach((course) => {
      const option = document.createElement("option");
      option.value = course.course_id;
      option.textContent = course.title;
      gradeCourseSelect1.appendChild(option);
    });

    // Enable section select change listener
    gradeCourseSelect1.addEventListener("change", loadGradeSections);
  } catch (error) {
    console.error("Error loading courses:", error);
    showNotification("Failed to load courses", "error");
  }
}

// Load sections for selected course
async function loadGradeSections() {
  const courseId = gradeCourseSelect1.value;
  if (!courseId) return;

  try {
    const response = await fetch(`/professor/grade-sections/${courseId}`, {
      credentials: "include",
    });

    if (!response.ok) throw new Error("Failed to load sections");

    const sections = await response.json();
    gradeSectionSelect1.innerHTML = '<option value="">Select Section</option>';
    gradeSectionSelect1.disabled = false;

    sections.forEach((section) => {
      const option = document.createElement("option");
      option.value = section.section_id;
      option.textContent = section.semester;
      gradeSectionSelect1.appendChild(option);
    });

    // Enable gradebook change listener
    gradeSectionSelect1.addEventListener("change", loadGradebook);

    // Clear gradebook
    currentGradebook = [];
    renderGradebook();
  } catch (error) {
    console.error("Error loading sections:", error);
    showNotification("Failed to load sections", "error");
  }
}
// Load gradebook for selected section
async function loadGradebook() {
  const sectionId = gradeSectionSelect1.value;
  if (!sectionId) return;

  try {
    const response = await fetch(`/professor/gradebook/${sectionId}`, {
      credentials: "include",
    });

    if (!response.ok) throw new Error("Failed to load gradebook");

    currentGradebook = await response.json();
    renderGradebook();
  } catch (error) {
    console.error("Error loading gradebook:", error);
    showNotification("Failed to load gradebook", "error");
  }
}

// Render gradebook table
function renderGradebook() {
  const tbody = gradebookTable.querySelector("tbody");
  tbody.innerHTML = "";

  if (currentGradebook.length === 0) {
    const row = document.createElement("tr");
    row.innerHTML = '<td colspan="4" class="no-data">No students enrolled</td>';
    tbody.appendChild(row);
    return;
  }

  currentGradebook.forEach((student) => {
    const row = document.createElement("tr");
    row.innerHTML = `
 <td>${student.student_name}</td>
 <td>${student.student_number}</td>
 <td>
 <input type="text" class="grade-input" 
 value="${student.grade_value || ""}" 
 data-enrollment="${student.enrollment_id}"
 maxlength="2">
 </td>
 <td>
 <button class="btn-primary save-grade-btn" 
 data-enrollment="${student.enrollment_id}">
 Save
 </button>
 </td>
 `;
    tbody.appendChild(row);
  });

  // Add event listeners to save buttons
  document.querySelectorAll(".save-grade-btn").forEach((btn) => {
    btn.addEventListener("click", saveGrade);
  });
}

// Save grade for student
async function saveGrade(e) {
  const enrollmentId = e.target.dataset.enrollment;
  const gradeInput = document.querySelector(
    `.grade-input[data-enrollment="${enrollmentId}"]`
  );
  const gradeValue = gradeInput.value.trim();

  if (!gradeValue) {
    showNotification("Please enter a grade", "error");
    return;
  }

  try {
    const response = await fetch(`/professor/grade/${enrollmentId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ grade_value: gradeValue }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Failed to save grade");
    }

    showNotification("Grade saved successfully", "success");
  } catch (error) {
    console.error("Error saving grade:", error);
    showNotification(error.message, "error");
  }
}

// Initialize DOM elements when grade management section is shown
function initGradeManagementElements() {
  gradeCourseSelect1 = document.getElementById("grade-course-select1");
  gradeSectionSelect1 = document.getElementById("grade-section-select1");
  gradebookTable = document.getElementById("gradebook-table");

  if (!gradeCourseSelect1 || !gradeSectionSelect1 || !gradebookTable) {
    console.error("Grade management elements not found");
    return false;
  }
  return true;
}

// Set up event listeners for grade management
function setupGradeManagementListeners() {
  if (gradeCourseSelect1) {
    gradeCourseSelect1.addEventListener("change", loadGradeSections);
  }

  if (gradeSectionSelect1) {
    gradeSectionSelect1.addEventListener("change", loadGradebook);
  }

  // Add event delegation for save buttons since they're dynamic
  document.addEventListener("click", function (e) {
    if (e.target && e.target.classList.contains("save-grade-btn")) {
      saveGrade(e);
    }
  });
}

// Call this when the grade management section is shown
function onGradeManagementShow() {
  // Initialize elements
  if (!initGradeManagementElements()) return;

  // Only load courses if not already loaded
  if (gradeCourseSelect1.options.length <= 1) {
    loadGradeCourses();
  }

  // Clear any previous selections
  gradeCourseSelect1.value = "";
  gradeSectionSelect1.innerHTML = '<option value="">Select Section</option>';
  gradeSectionSelect1.disabled = true;

  // Clear gradebook
  currentGradebook = [];
  renderGradebook();
}

//////////////////////

// Global variables
let currentSections1 = [];
let currentChangeLogs = [];

// DOM elements
// DOM elements (declare at the top of your file)
let sectionSelect, changelogTable, exportCSVBtn, exportJSONBtn;

// Function to initialize DOM elements
function initChangeLogElements() {
  sectionSelect = document.getElementById("log-section-select");
  changelogTable = document.getElementById("changelog-table");
  exportCSVBtn = document.getElementById("export-csv-btn");
  exportJSONBtn = document.getElementById("export-json-btn");

  return sectionSelect && changelogTable && exportCSVBtn && exportJSONBtn;
}
// Load all teaching sections for dropdown
async function loadTeachingSections() {
  try {
    const response = await fetch("/professor/teaching-sections", {
      credentials: "include",
    });

    if (!response.ok) throw new Error("Failed to load sections");

    currentSections1 = await response.json();

    // Populate dropdown
    if (sectionSelect) {
      sectionSelect.innerHTML = '<option value="">Select a Section</option>';
      currentSections1.forEach((section) => {
        const option = document.createElement("option");
        option.value = section.section_id;
        option.textContent = section.section_name;
        sectionSelect.appendChild(option);
      });
    }
  } catch (error) {
    console.error("Error loading teaching sections:", error);
    showNotification("Failed to load course sections", "error");
  }
}

async function loadSectionChangeLogs() {
  const sectionId = sectionSelect.value;
  if (!sectionId) return;

  try {
    const response = await fetch(`/professor/section-changelogs/${sectionId}`, {
      credentials: "include",
    });

    if (response.status === 404) {
      // No logs found or professor doesn't teach this section
      currentChangeLogs = [];
      renderChangeLogs();
      if (exportCSVBtn) exportCSVBtn.disabled = true;
      if (exportJSONBtn) exportJSONBtn.disabled = true;
      return;
    }

    if (!response.ok) throw new Error("Failed to load change logs");

    currentChangeLogs = await response.json();
    renderChangeLogs();

    // Enable export buttons
    if (exportCSVBtn) exportCSVBtn.disabled = false;
    if (exportJSONBtn) exportJSONBtn.disabled = false;
  } catch (error) {
    console.error("Error loading change logs:", error);
    // Only show error if it's not a 404
    if (!error.message.includes("404")) {
      showNotification("Failed to load change logs", "error");
    }
    currentChangeLogs = [];
    renderChangeLogs();
    if (exportCSVBtn) exportCSVBtn.disabled = true;
    if (exportJSONBtn) exportJSONBtn.disabled = true;
  }
}

// Render change logs table
function renderChangeLogs() {
  const tbody = changelogTable.querySelector("tbody");
  tbody.innerHTML = "";

  if (!currentChangeLogs || currentChangeLogs.length === 0) {
    const row = document.createElement("tr");
    row.innerHTML =
      '<td colspan="8" class="no-data">No change logs found for this section</td>';
    tbody.appendChild(row);
    return;
  }

  currentChangeLogs.forEach((log) => {
    const row = document.createElement("tr");
    row.innerHTML = `
 <td>${log.change_datetime}</td>
 <td>${log.student_number}</td>
 <td>${log.student_name}</td>
 <td>${log.old_value || "-"}</td>
 <td>${log.new_value || "-"}</td>
 <td>${log.course_title}</td>
 <td>${log.semester}</td>
 <td>${log.changed_by}</td>
 `;
    tbody.appendChild(row);
  });
}

// Export change logs
async function exportChangeLogs(format) {
  const sectionId = sectionSelect.value;
  if (!sectionId) {
    showNotification("Please select a section first", "error");
    return;
  }

  try {
    const url = `/professor/export-section-changelogs/${sectionId}?format=${format}`;
    const response = await fetch(url, {
      credentials: "include",
    });

    if (!response.ok) throw new Error(`Failed to export ${format}`);

    const blob = await response.blob();
    const downloadUrl = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = downloadUrl;
    a.download = `grade_changelogs_section_${sectionId}.${format}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(downloadUrl);
  } catch (error) {
    console.error(`Error exporting ${format}:`, error);
    showNotification(`Failed to export ${format.toUpperCase()}`, "error");
  }
}

// Initialize event listeners
function initializeChangeLogs() {
  if (!initChangeLogElements()) {
    console.error("Could not initialize change log elements");
    return;
  }

  // Load sections for dropdown
  loadTeachingSections();

  // Section change handler
  if (sectionSelect) {
    sectionSelect.addEventListener("change", loadSectionChangeLogs);
  }

  // Export buttons
  if (exportCSVBtn) {
    exportCSVBtn.disabled = true;
    exportCSVBtn.addEventListener("click", () => exportChangeLogs("csv"));
  }

  if (exportJSONBtn) {
    exportJSONBtn.disabled = true;
    exportJSONBtn.addEventListener("click", () => exportChangeLogs("json"));
  }
}

// Call this when the change log section is shown
function onChangeLogsShow() {
  initializeChangeLogs();
}

////////////////////////////////////assignments/////////////////////

// Assignment Management Variables
let assignmentCourseSelect, assignmentSectionSelect, addAssignmentBtn;
let assignmentModal, assignmentForm, closeModal, closeSubmissionsModal;
let submissionsModal, assignmentsTable, submissionsTable;

// Initialize assignment management elements
function initAssignmentElements() {
  assignmentCourseSelect = document.getElementById("assignment-course-select");
  assignmentSectionSelect = document.getElementById(
    "assignment-section-select"
  );
  addAssignmentBtn = document.getElementById("add-assignment-btn");
  assignmentModal = document.getElementById("assignment-modal");
  assignmentForm = document.getElementById("assignment-form");
  closeModal = document.querySelector(".close-modal");
  closeSubmissionsModal = document.querySelector(".close-submissions-modal");
  submissionsModal = document.getElementById("submissions-modal");
  assignmentsTable = document
    .getElementById("assignments-table")
    ?.querySelector("tbody");
  submissionsTable = document
    .getElementById("submissions-table")
    ?.querySelector("tbody");

  return (
    assignmentCourseSelect &&
    assignmentSectionSelect &&
    addAssignmentBtn &&
    assignmentModal &&
    assignmentForm &&
    closeModal &&
    closeSubmissionsModal &&
    submissionsModal &&
    assignmentsTable &&
    submissionsTable
  );
}

// Main function to initialize assignment management
function initializeAssignmentManagement() {
  // Load courses for dropdown
  loadAssignmentCourses();

  // Set up event listeners
  if (assignmentCourseSelect) {
    assignmentCourseSelect.addEventListener("change", loadAssignmentSections);
  }

  if (assignmentSectionSelect) {
    assignmentSectionSelect.addEventListener("change", loadAssignments);
  }

  if (addAssignmentBtn) {
    addAssignmentBtn.addEventListener("click", showAssignmentModal);
  }

  if (closeModal) {
    closeModal.addEventListener("click", hideAssignmentModal);
  }

  if (closeSubmissionsModal) {
    closeSubmissionsModal.addEventListener("click", hideSubmissionsModal);
  }

  if (assignmentForm) {
    assignmentForm.addEventListener("submit", createAssignment);
  }

  // Close modals when clicking outside
  window.addEventListener("click", (e) => {
    if (e.target === assignmentModal) hideAssignmentModal();
    if (e.target === submissionsModal) hideSubmissionsModal();
  });
}

// Call this when the assignment management section is shown
function onAssignmentManagementShow() {
  if (!initAssignmentElements()) {
    console.error("Could not initialize assignment elements");
    return;
  }
  initializeAssignmentManagement();

  // Clear any previous selections
  assignmentCourseSelect.value = "";
  assignmentSectionSelect.innerHTML =
    '<option value="">Select Section</option>';
  assignmentSectionSelect.disabled = true;

  // Clear assignments
  renderAssignments([]);
}

// Load courses for assignment dropdown
async function loadAssignmentCourses() {
  try {
    const response = await fetch("/professor/grade-courses", {
      credentials: "include",
    });

    if (!response.ok) throw new Error("Failed to load courses");

    const courses = await response.json();
    assignmentCourseSelect.innerHTML =
      '<option value="">Select Course</option>';

    courses.forEach((course) => {
      const option = document.createElement("option");
      option.value = course.course_id;
      option.textContent = course.title;
      assignmentCourseSelect.appendChild(option);
    });
  } catch (error) {
    console.error("Error loading courses:", error);
    showNotification("Failed to load courses", "error");
  }
}

// Load sections for selected course
async function loadAssignmentSections() {
  const courseId = assignmentCourseSelect.value;
  if (!courseId) return;

  try {
    const response = await fetch(`/professor/grade-sections/${courseId}`, {
      credentials: "include",
    });

    if (!response.ok) throw new Error("Failed to load sections");

    const sections = await response.json();
    assignmentSectionSelect.innerHTML =
      '<option value="">Select Section</option>';
    assignmentSectionSelect.disabled = false;

    sections.forEach((section) => {
      const option = document.createElement("option");
      option.value = section.section_id;
      option.textContent = section.semester;
      assignmentSectionSelect.appendChild(option);
    });
  } catch (error) {
    console.error("Error loading sections:", error);
    showNotification("Failed to load sections", "error");
  }
}

// Load assignments for selected section
async function loadAssignments() {
  const sectionId = assignmentSectionSelect.value;
  if (!sectionId) return;

  try {
    const response = await fetch(`/professor/assignments/${sectionId}`, {
      credentials: "include",
    });

    if (!response.ok) throw new Error("Failed to load assignments");

    const assignments = await response.json();
    renderAssignments(assignments);
  } catch (error) {
    console.error("Error loading assignments:", error);
    showNotification("Failed to load assignments", "error");
  }
}

// Render assignments table
function renderAssignments(assignments) {
  assignmentsTable.innerHTML = "";

  if (!assignments || assignments.length === 0) {
    const row = document.createElement("tr");
    row.innerHTML = '<td colspan="4" class="no-data">No assignments found</td>';
    assignmentsTable.appendChild(row);
    return;
  }

  assignments.forEach((assignment) => {
    const row = document.createElement("tr");
    const dueDate = assignment.due_date
      ? new Date(assignment.due_date).toLocaleDateString()
      : "-";

    row.innerHTML = `
 <td>${assignment.title}</td>
 <td>${dueDate}</td>
 <td>${assignment.max_points}</td>
 <td>
 <button class="btn-primary view-submissions-btn" 
 data-assignment-id="${assignment.assignment_id}">
 View Submissions
 </button>
 </td>
 `;
    assignmentsTable.appendChild(row);
  });

  // Add event listeners to view submissions buttons
  document.querySelectorAll(".view-submissions-btn").forEach((btn) => {
    btn.addEventListener("click", function () {
      const assignmentId = this.getAttribute("data-assignment-id");
      viewSubmissions(assignmentId);
    });
  });
}

// Show assignment modal
function showAssignmentModal() {
  const sectionId = assignmentSectionSelect.value;
  if (!sectionId) {
    showNotification("Please select a section first", "error");
    return;
  }

  document.getElementById("assignment-section-id").value = sectionId;
  assignmentModal.style.display = "block";
}

// Hide assignment modal
function hideAssignmentModal() {
  assignmentModal.style.display = "none";
  assignmentForm.reset();
}

// Create new assignment
async function createAssignment(e) {
  e.preventDefault();

  const sectionId = document.getElementById("assignment-section-id").value;
  const title = document.getElementById("assignment-title").value.trim();
  const description = document
    .getElementById("assignment-description")
    .value.trim();
  const dueDate = document.getElementById("assignment-due-date").value;
  const maxPoints = document.getElementById("assignment-max-points").value;

  if (!title || !dueDate || !maxPoints) {
    showNotification("Please fill all required fields", "error");
    return;
  }

  try {
    const response = await fetch("/professor/assignments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        section_id: sectionId,
        title,
        description: description || null,
        due_date: dueDate,
        max_points: maxPoints,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Failed to create assignment");
    }

    const newAssignment = await response.json();
    loadAssignments(); // Refresh the assignments list
    hideAssignmentModal();
    showNotification("Assignment created successfully", "success");
  } catch (error) {
    console.error("Error creating assignment:", error);
    showNotification(error.message, "error");
  }
}

// View student submissions for an assignment
async function viewSubmissions(assignmentId) {
  try {
    const response = await fetch(`/professor/submissions/${assignmentId}`, {
      credentials: "include",
    });

    if (!response.ok) throw new Error("Failed to load submissions");

    const submissions = await response.json();
    renderSubmissions(submissions);
    submissionsModal.style.display = "block";
  } catch (error) {
    console.error("Error loading submissions:", error);
    showNotification("Failed to load submissions", "error");
  }
}

// Render submissions table
function renderSubmissions(submissions) {
  submissionsTable.innerHTML = "";

  if (!submissions || submissions.length === 0) {
    const row = document.createElement("tr");
    row.innerHTML = '<td colspan="6" class="no-data">No submissions found</td>';
    submissionsTable.appendChild(row);
    return;
  }

  submissions.forEach((submission) => {
    const row = document.createElement("tr");
    const submitDate = submission.submit_date
      ? new Date(submission.submit_date).toLocaleString()
      : "-";
const fileLink = submission.submission_id
  ? `<a href="/professor/submissions/${submission.submission_id}/download" target="_blank">
       ${submission.original_filename || "Download"}
     </a>`
  : "No file";

    row.innerHTML = `
 <td>${submission.student_name}</td>
 <td>${submission.student_number}</td>
 <td>${submitDate}</td>
 <td>${fileLink}</td>
 <td>
 <input type="number" class="grade-input" 
 value="${submission.points_awarded || ""}" 
 min="0" max="${submission.max_points}"
 data-submission-id="${submission.submission_id}">
 / ${submission.max_points}
 </td>
 <td>
 <button class="btn-primary save-grade-btn" 
 data-submission-id="${submission.submission_id}">
 Save
 </button>
 </td>
 `;
    submissionsTable.appendChild(row);
  });

  // Add event listeners to save buttons
  document.querySelectorAll(".save-grade-btn").forEach((btn) => {
    btn.addEventListener("click", saveSubmissionGrade);
  });
}

// Save grade for submission
async function saveSubmissionGrade(e) {
  const submissionId = e.target.getAttribute("data-submission-id");
  const gradeInput = document.querySelector(
    `.grade-input[data-submission-id="${submissionId}"]`
  );
  const pointsAwarded = gradeInput.value.trim();

  if (!pointsAwarded) {
    showNotification("Please enter a grade", "error");
    return;
  }

  try {
    const response = await fetch(`/professor/submissions/${submissionId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ points_awarded: pointsAwarded }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Failed to save grade");
    }

    showNotification("Grade saved successfully", "success");

    // Update the submission in our local data
    const updatedSubmission = await response.json();
    viewSubmissions(updatedSubmission.assignment_id); // Refresh the submissions list
  } catch (error) {
    console.error("Error saving grade:", error);
    showNotification(error.message, "error");
  }
}

// Hide submissions modal
function hideSubmissionsModal() {
  submissionsModal.style.display = "none";
}
