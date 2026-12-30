// Grades Section Functionality
document.addEventListener("DOMContentLoaded", function () {
  // Initialize grades functionality

  initGradesSection();
});

async function initGradesSection() {
  await loadAvailableSemesters();
  // Load grades when page loads
  loadGrades();

  // Set up event listeners
  document
    .getElementById("apply-grade-filters")
    .addEventListener("click", loadGrades);

  // Add click handler to grades table
  document
    .getElementById("grades-body")
    .addEventListener("click", function (e) {
      const row = e.target.closest("tr");
      if (row && row.dataset.sectionId) {
        showAssignmentsPopup(
          row.dataset.sectionId,
          row.dataset.courseTitle,
          row.dataset.semester
        );
      }
    });
}

function loadGrades() {
  const semesterSelect = document.getElementById("grade-semester");
  const semester = semesterSelect.value || "all";

  const url = `/student/grades/by-semester/${semester}`;

  const tbody = document.getElementById("grades-body");
  tbody.innerHTML =
    '<tr><td colspan="7" class="loading">Loading grades...</td></tr>';

  fetch(url)
    .then((response) => response.json())
    .then((data) => {
      tbody.innerHTML = "";

      console.log(data);
      if (data.error || !data.success) {
        alert(data.error || "Failed to load grades");
        return;
      }

      if (data.grades.length === 0) {
        tbody.innerHTML =
          '<tr><td colspan="7" class="no-data">No grades found</td></tr>';
      } else {
        let sumGrade = 0;
        let numberOfCourses = 0;
        let credits = 0;
        data.grades.forEach((grade) => {
          const row = document.createElement("tr");
          row.dataset.professor_number = grade.professor_number;
          row.dataset.sectionId = grade.section_id;
          row.dataset.courseTitle = grade.course;
          row.dataset.semester = grade.semester;

          const gradePoints = calculateGradePoints(
            grade.grade_value,
            grade.numeric_value
          );
          const gradeDisplay = formatGradeDisplay(
            grade.grade_value,
            grade.numeric_value
          );

          row.innerHTML = `
            <td>${grade.course}</td>
            <td>${grade.semester}</td>
            <td>${grade.professor_number}</td>
            <td>${grade.professor || "TBA"}</td>
            <td class="${getGradeClass1(
              grade.grade_value,
              gradePoints
            )}">${gradeDisplay}</td>
            <td>${grade.credits}</td>
            <td>${grade.numeric_value || "0.00"}</td>
          `;
          sumGrade += parseFloat(grade.numeric_value || 0);
          numberOfCourses++;
          credits += grade.credits || 0;

          tbody.appendChild(row);
        });
        const average = sumGrade / numberOfCourses;

        document.getElementById("total-grade-points").textContent = ` ${
          average.toFixed(2) || "N/A"
        }`;
        document.getElementById("total-credits1").textContent = ` ${
          credits || "N/A"
        }`;
      }
    })
    .catch((error) => {
      console.error("Error loading grades:", error);
      tbody.innerHTML =
        '<tr><td colspan="7" class="error">Failed to load grades</td></tr>';
    });
}

// Helper functions
function calculateGradePoints(letterGrade, numericGrade) {
  // Handle letter grades
  if (letterGrade) {
    const gradeMap = {
      A: 4.0,
      "A-": 3.8,
      "B+": 3.5,
      B: 3.2,
      "B-": 3.0,
      "C+": 2.7,
      C: 2.3,
      "C-": 2.0,
      "D+": 1.7,
      D: 1.3,
      F: 1.0,
    };
    return gradeMap[letterGrade] || 0;
  }

  // Handle numeric grades (0-20 scale)
  if (numericGrade !== null && numericGrade !== undefined) {
    // Convert 0-20 scale to 4.0 scale
    const convertedGrade = (numericGrade / 20) * 4.0;
    return convertedGrade;
  }

  return 0;
}

function formatGradeDisplay(letterGrade, numericGrade) {
  if (letterGrade) return letterGrade;
  if (numericGrade !== null && numericGrade !== undefined)
    return numericGrade.toFixed(1);
  return "In Progress";
}

function formatSemesterDisplay(semester) {
  // Convert "YYYY-MM" to "Season Year" format (e.g., "2023-09" to "Fall 2023")
  const [year, month] = semester.split("-");
  const season = month === "01" ? "Spring" : month === "05" ? "Summer" : "Fall";
  return `${season} ${year}`;
}

function getGradeClass1(letterGrade, numericGrade) {
  if (letterGrade) {
    return `grade-${letterGrade.replace("+", "plus").replace("-", "minus")}`;
  }

  if (numericGrade !== null && numericGrade !== undefined) {
    if (numericGrade >= 18) return "grade-A";
    if (numericGrade >= 16) return "grade-Aminus";
    if (numericGrade >= 14) return "grade-Bplus";
    if (numericGrade >= 12) return "grade-B";
    if (numericGrade >= 10) return "grade-Bminus";
    if (numericGrade >= 8) return "grade-Cplus";
    if (numericGrade >= 6) return "grade-C";
    if (numericGrade >= 4) return "grade-Cminus";
    if (numericGrade >= 2) return "grade-Dplus";
    if (numericGrade >= 0) return "grade-D";
  }

  return "";
}

async function loadAvailableSemesters() {
  try {
    const response = await fetch("/student/grades/semesters");
    const data = await response.json();

    console.log(data.success);
    if (data.success) {
      const semesterSelect = document.getElementById("grade-semester");

      // Clear existing options except the first "All" option
      semesterSelect.innerHTML = '<option value="All">All</option>';

      // Add each semester as an option
      data.semesters.forEach((semester) => {
        const option = document.createElement("option");
        option.value = semester.value;
        option.textContent = semester.value;
        semesterSelect.appendChild(option);
      });
    }
  } catch (error) {
    console.error("Error loading semesters:", error);
  }
}

// Close modal when clicking outside
window.addEventListener("click", function (event) {
  const modal = document.getElementById("assignment-modal");
  if (event.target === modal) {
    modal.style.display = "none";
  }
});

function showAssignmentsPopup(sectionId, courseTitle, semester) {
  fetch(`/student/assignments/${sectionId}`)
    .then((response) => response.json())
    .then((data) => {
      const modal = document.getElementById("assignment-modal");

      // Update modal info
      document.getElementById(
        "modal-assignment-title"
      ).textContent = `Assignments - ${courseTitle}`;
      document.getElementById("detail-course").textContent = courseTitle;
      //document.getElementById("detail-section").textContent = sectionId;

      document.getElementById("detail-semester").textContent = semester;

      const clickedRow = document.querySelector(
        `tr[data-section-id="${sectionId}"]`
      );
      if (clickedRow) {
        document.getElementById("detail-professor").textContent =
          clickedRow.cells[3].textContent;
        document.getElementById("detail-section").textContent =
          clickedRow.cells[2].textContent;
      }

      const assignmentsContainer =
        document.getElementById("detail-description");
      assignmentsContainer.innerHTML = "";

      if (!data.assignments || data.assignments.length === 0) {
        assignmentsContainer.innerHTML = `<tr><td colspan="7" style="text-align:center;">No assignments found for this course.</td></tr>`;
      } else {
        const now = new Date();

        data.assignments.forEach((assignment) => {
          const dueDate = assignment.due_date
            ? new Date(assignment.due_date)
            : null;
          const isPastDue = dueDate && dueDate < now;
          const submittedDate = assignment.submitted_at
            ? new Date(assignment.submitted_at)
            : null;
          const isLate = submittedDate && dueDate && submittedDate > dueDate;

          const row = document.createElement("tr");

          // Status class
          let statusClass = "status-pending";
          let statusText = "Not Submitted";
          if (submittedDate) {
            statusClass = isLate ? "status-late" : "status-submitted";
            statusText = isLate ? "Submitted Late" : "Submitted";
          }

          // Points display
          let pointsDisplay = "-";
          if (
            assignment.your_points !== null &&
            assignment.your_points !== undefined
          ) {
            pointsDisplay = `${assignment.your_points}`;
          }

          // Submission text preview (first 30 chars)
          let submissionPreview = "";
          if (assignment.file_path) {
            submissionPreview =
              assignment.file_path.length > 30
                ? `${assignment.file_path.substring(0, 30)}...`
                : assignment.file_path;
          }

          // Action cell
          let actionCell = "";
          if (!submittedDate) {
            if (isPastDue) {
              actionCell = `<td><span class="late-message">Submission closed</span></td>`;
            } else {
              actionCell = `
  <td>
    <div class="submission-form">
      <input type="file" class="submission-file" data-assignment-id="${assignment.assignment_id}" />
      <button class="submit-btn" data-assignment-id="${assignment.assignment_id}">Upload</button>
    </div>
  </td>
`;
            }
          } else {
            actionCell = `
  <td>
    <div class="submission-preview">
      ${assignment.original_filename ? assignment.original_filename : "Uploaded"}
    </div>
    ${
      assignment.submission_id
        ? `<a class="view-submission-btn" href="/student/submissions/${assignment.submission_id}/download" target="_blank">Download</a>`
        : ""
    }
  </td>
`;
          }

          row.innerHTML = `
            <td>${assignment.title}</td>
            <td>${dueDate ? dueDate.toLocaleString() : "Not specified"}</td>
            <td>${assignment.description || "No description"}</td>
            <td>${assignment.max_points || "-"}</td>
            <td>${pointsDisplay}</td>
            <td><span class="assignment-status ${statusClass}">${statusText}</span></td>
            ${actionCell}
          `;

          assignmentsContainer.appendChild(row);
        });

        // Add listeners to submit buttons
        document.querySelectorAll(".submit-btn").forEach((btn) => {
          btn.addEventListener("click", function () {
            const assignmentId = this.dataset.assignmentId;
            const fileInput = this.parentElement.querySelector(".submission-file");
            const file = fileInput?.files?.[0];
            submitAssignment(assignmentId, sectionId, file);

          });
        });

        // Add listeners to view submission buttons
        document.querySelectorAll(".view-submission-btn").forEach((btn) => {
          btn.addEventListener("click", function () {
            const fullText = decodeURIComponent(this.dataset.text);
            alert("Your submission:\n\n" + fullText);
          });
        });
      }

      modal.style.display = "block";
    })
    .catch((error) => {
      console.error("Error loading assignments:", error);
      alert("Failed to load assignments");
    });
}

function submitAssignment(assignmentId, sectionId, file) {
  if (!file) {
    alert("Please choose a file to upload");
    return;
  }

  const MAX = 25 * 1024 * 1024;
  if (file.size > MAX) {
    alert("File too large (max 25MB)");
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = reader.result;

    fetch("/student/submit-assignment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        assignment_id: assignmentId,
        filename: file.name,
        mime_type: file.type,
        data_base64: dataUrl,
      }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Upload failed");
        return data;
      })
      .then(() => {
        alert("File uploaded successfully!");
        // refresh assignments UI (keep your existing refresh logic)
        const modalTitle = document.getElementById("modal-assignment-title").textContent;
        const courseTitle = modalTitle.replace("Assignments - ", "");
        showAssignmentsPopup(
          sectionId,
          courseTitle,
          document.getElementById("detail-semester").textContent
        );
      })
      .catch((err) => {
        console.error(err);
        alert(`Upload error: ${err.message}`);
      });
  };

  reader.onerror = () => alert("Failed to read file");
  reader.readAsDataURL(file);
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
