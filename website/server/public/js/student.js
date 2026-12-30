document.addEventListener("DOMContentLoaded", function () {
  // Initialize elements
  const semesterFilter = document.getElementById("enrollment-semester");
  const statusFilter = document.getElementById("enrollment-status");
  const applyFiltersBtn = document.getElementById("apply-enrollment-filters");
  const dropCourseBtn = document.getElementById("drop-course-btn");
  const selectAllCheckbox = document.getElementById("select-all-enrollments");
  const enrollmentsBody = document.getElementById("enrollments-body");

  // Load enrollments when page loads
  loadEnrollments();

  // Event listeners
  applyFiltersBtn.addEventListener("click", loadEnrollments);
  dropCourseBtn.addEventListener("click", dropSelectedCourses);
  selectAllCheckbox.addEventListener("change", toggleSelectAllEnrollments);

  // Load enrollments with current filters
  function loadEnrollments() {
    const semesterValue = semesterFilter.value;
    const statusValue = statusFilter.value;

    // Show loading state
    enrollmentsBody.innerHTML = `
      <tr>
        <td colspan="7" class="loading">
          <div class="spinner"></div>
          Loading enrollments...
        </td>
      </tr>
    `;

    // Build URL with query parameters
    const url = new URL("/student/enrollments", window.location.origin);
    if (semesterValue !== "all")
      url.searchParams.append("filter", semesterValue);
    if (statusValue !== "all")
      url.searchParams.append("status", capitalizeFirstLetter(statusValue));

    fetch(url)
      .then((response) => {
        if (!response.ok)
          throw new Error(`HTTP error! status: ${response.status}`);
        return response.json();
      })
      .then((data) => {
        renderEnrollments(data);
        updateDropButtonState();
      })
      .catch((error) => {
        console.error("Error loading enrollments:", error);
        enrollmentsBody.innerHTML = `
          <tr>
            <td colspan="7" class="error">
              Failed to load enrollments. Please try again.
            </td>
          </tr>
        `;
      });
  }

  // Render enrollments to the table
  function renderEnrollments(enrollments) {
    if (!enrollments || enrollments.length === 0) {
      enrollmentsBody.innerHTML = `
        <tr>
          <td colspan="7" class="no-data">
            No enrollments found matching your criteria
          </td>
        </tr>
      `;
      return;
    }

    enrollmentsBody.innerHTML = "";
    enrollments.forEach((enrollment) => {
      const row = document.createElement("tr");
      row.className = `enrollment-row status-${enrollment.status.toLowerCase()}`;

      row.innerHTML = `
        <td>
          <input 
            type="checkbox" 
            class="enrollment-checkbox" 
            data-enrollment-id="${enrollment.enrollment_id}"
            ${enrollment.status !== "Active" ? "disabled" : ""}
          >
        </td>
        <td>${enrollment.course_title}</td>
        <td>${enrollment.semester}</td>
        <td>${enrollment.professor_name || "TBA"}</td>
        <td>${formatSchedule(enrollment)}</td>
        <td>
          <span class="status-badge ${enrollment.status.toLowerCase()}">
            ${enrollment.status}
          </span>
        </td>
        <td>
          ${
            enrollment.status === "Active"
              ? `
            <button class="action-btn danger" data-enrollment-id="${enrollment.enrollment_id}">
              Drop
            </button>
          `
              : ""
          }
          ${
            ["Dropped", "Completed"].includes(enrollment.status)
              ? `
      <button class="action-btn info view-grades-btn" 
              data-enrollment-id="${enrollment.enrollment_id}"
              data-section-id="${enrollment.section_id}">
        View Grades
      </button>
    `
              : ""
          }
        </td>
      `;

      enrollmentsBody.appendChild(row);
    });

    // Add event listeners to individual checkboxes
    document.querySelectorAll(".enrollment-checkbox").forEach((checkbox) => {
      checkbox.addEventListener("change", updateDropButtonState);
    });

    // Add event listeners to individual drop buttons
    document.querySelectorAll(".action-btn.danger").forEach((btn) => {
      btn.addEventListener("click", function () {
        const enrollmentId = parseInt(this.dataset.enrollmentId);

        dropSingleCourse(enrollmentId);
      });
    });
  }

  // Format schedule display
  function formatSchedule(enrollment) {
    if (!enrollment.day_of_week) return "TBA";
    return `${enrollment.day_of_week} ${enrollment.start_time}-${enrollment.end_time}`;
  }

  // Update drop button state based on selections
  function updateDropButtonState() {
    const checkedBoxes = document.querySelectorAll(
      ".enrollment-checkbox:checked:not(:disabled)"
    );
    dropCourseBtn.disabled = checkedBoxes.length === 0;

    // Update select all checkbox state
    const allCheckboxes = document.querySelectorAll(
      ".enrollment-checkbox:not(:disabled)"
    );
    selectAllCheckbox.checked =
      allCheckboxes.length > 0 && checkedBoxes.length === allCheckboxes.length;
  }

  // Toggle select all enrollments
  function toggleSelectAllEnrollments() {
    const checkboxes = document.querySelectorAll(
      ".enrollment-checkbox:not(:disabled)"
    );
    checkboxes.forEach((checkbox) => {
      checkbox.checked = selectAllCheckbox.checked;
    });
    updateDropButtonState();
  }

  // Drop selected courses
  function dropSelectedCourses() {
    const checkedBoxes = document.querySelectorAll(
      ".enrollment-checkbox:checked"
    );
    const enrollmentIds = Array.from(checkedBoxes).map(
      (checkbox) => checkbox.dataset.enrollmentId
    );

    if (enrollmentIds.length === 0) return;

    showConfirmationModal(
      "Confirm Drop",
      `Are you sure you want to drop ${enrollmentIds.length} selected course(s)?`,
      () => {
        performDropRequest(enrollmentIds);
      }
    );
  }

  // Drop single course
  function dropSingleCourse(enrollmentId) {
    showConfirmationModal(
      "Confirm Drop",
      "Are you sure you want to drop this course?",
      () => {
        performDropRequest([enrollmentId]);
      }
    );
  }

  // Perform the actual drop request
  function performDropRequest(enrollmentIds) {
    fetch("/student/enrollments/drop", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ enrollmentIds }),
    })
      .then((response) => {
        if (!response.ok)
          throw new Error(`HTTP error! status: ${response.status}`);
        return response.json();
      })
      .then((data) => {
        if (data.success) {
          showToast(
            "success",
            `Successfully dropped ${enrollmentIds.length} course(s)`
          );
          loadEnrollments();
        } else {
          throw new Error(data.error || "Failed to drop courses");
        }
      })
      .catch((error) => {
        console.error("Error dropping courses:", error);
        showToast("error", error.message);
      });
  }

  // Helper function to capitalize first letter
  function capitalizeFirstLetter(string) {
    return string.charAt(0).toUpperCase() + string.slice(1);
  }

  // Show confirmation modal (you'll need to implement this or use a library)
  function showConfirmationModal(title, message, confirmCallback) {
    // Replace with your modal implementation or use a library like SweetAlert
    if (confirm(`${title}\n\n${message}`)) {
      confirmCallback();
    }
  }

  // Show toast notification (you'll need to implement this or use a library)
  function showToast(type, message) {
    // Replace with your toast implementation or use a library like Toastify
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, 5000);
  }

  // View Grades button click handler
  document.addEventListener("click", function (e) {
    if (e.target.classList.contains("view-grades-btn")) {
      const enrollmentId = e.target.dataset.enrollmentId;
      const sectionId = e.target.dataset.sectionId;
      showGradesPopup(enrollmentId, sectionId);
    }

    // Close popup handler
    if (e.target.classList.contains("close-popup")) {
      document.getElementById("grades-popup").style.display = "none";
    }
  });

  const logoutBtn = document.getElementById("logout-btn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", logoutUser);
  }
  // Navigation

  const navLinks = document.querySelectorAll(".sidebar nav ul li a");
  const sections = document.querySelectorAll("main section");

  navLinks.forEach((link) => {
    link.addEventListener("click", function (e) {
      e.preventDefault();

      // Remove active class from all links and sections
      navLinks.forEach((l) => l.parentElement.classList.remove("active"));
      sections.forEach((s) => s.classList.remove("active"));

      // Add active class to clicked link and corresponding section
      this.parentElement.classList.add("active");
      const sectionId = this.getAttribute("href").substring(1);
      document.getElementById(sectionId).classList.add("active");

      // Load data for the section if needed
      if (sectionId === "course-registration") {
        loadAvailableCourses();
        //loadDepartments("reg-department");
        //loadProfessors("reg-professor");
      } else if (sectionId === "my-enrollments") {
        loadEnrollments();
      } else if (sectionId === "grades") {
        loadGrades();
        //loadDepartments("grade-department");
      } else if (sectionId === "profile") {
        loadProfile();
      }
    });
  });

  // Initialize with profile section active
  document
    .querySelector(".sidebar nav ul li:first-child")
    .classList.add("active");
  document.getElementById("profile").classList.add("active");
  loadProfile();

  // Profile form handling
  const profileForm = document.getElementById("profile-form");
  const cancelChangesBtn = document.getElementById("cancel-changes");

  profileForm.addEventListener("submit", function (e) {
    e.preventDefault();
    saveProfile();
  });

  cancelChangesBtn.addEventListener("click", function () {
    loadProfile();
  });

  document
    .getElementById("reg-department")
    .addEventListener("change", function () {
      loadProfessors("reg-professor", this.value);
    });

  // Enrollment filters
  document
    .getElementById("apply-enroll-filters")
    .addEventListener("click", loadEnrollments);

  // Grade filters
  document
    .getElementById("apply-grade-filters")
    .addEventListener("click", loadGrades);

  // Drop course button
  document
    .getElementById("drop-course-btn")
    .addEventListener("click", dropSelectedCourses);

  // Select all enrollments checkbox
  document
    .getElementById("select-all-enrollments")
    .addEventListener("change", function () {
      const checkboxes = document.querySelectorAll(
        '#enrollments-body input[type="checkbox"]'
      );
      checkboxes.forEach((checkbox) => {
        checkbox.checked = this.checked;
      });
      updateDropButtonState();
    });

  // Initialize modals
  initModals();
});

// Initialize modals
function initModals() {
  // Section selection modal
  const sectionModal = document.getElementById("section-modal");
  const sectionModalClose = sectionModal.querySelector(".close-modal");

  // Assignment details modal
  const assignmentModal = document.getElementById("assignment-modal");
  const assignmentModalClose = assignmentModal.querySelector(".close-modal");

  // Close modals when clicking X
  sectionModalClose.addEventListener(
    "click",
    () => (sectionModal.style.display = "none")
  );
  assignmentModalClose.addEventListener(
    "click",
    () => (assignmentModal.style.display = "none")
  );

  // Close modals when clicking outside
  window.addEventListener("click", (e) => {
    if (e.target === sectionModal) sectionModal.style.display = "none";
    if (e.target === assignmentModal) assignmentModal.style.display = "none";
  });
}

// Load student profile
function loadProfile() {
  fetch("/student/profile")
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
      if (data.error) {
        alert(data.error);
        return;
      }

      document.getElementById(
        "student-name"
      ).textContent = `${data.first_name} ${data.last_name}`;
      document.getElementById("student-major").textContent =
        data.major || "Undeclared";
      document.getElementById("student-gpa").textContent = `GPA: ${
        data.gpa || "N/A"
      }`;

      document.getElementById("student-number").value = data.student_number;
      document.getElementById("national-code").value = data.national_code;
      document.getElementById("major").value = data.major || "";
      document.getElementById("enrollment-year").value =
        data.enrollment_year || "";
      document.getElementById("first-name").value = data.first_name;
      document.getElementById("last-name").value = data.last_name;
      document.getElementById("email").value = data.email;
      document.getElementById("phone").value = data.phone || "";
      document.getElementById("date-of-birth").value = data.date_of_birth
        ? data.date_of_birth.split("T")[0]
        : "" || "";
      document.getElementById("address").value = data.address || "";

      console.log(data);
      updateGradeSummary(data);
    })
    .catch((error) => {
      console.error("Error loading profile:", error);
    });
}

// Save student profile
function saveProfile() {
  const profileData = {
    first_name: document.getElementById("first-name").value,
    last_name: document.getElementById("last-name").value,
    email: document.getElementById("email").value,
    phone: document.getElementById("phone").value,
    address: document.getElementById("address").value,
  };

  fetch("/student/profile", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(profileData),
  })
    .then((response) => response.json())
    .then((data) => {
      if (data.success) {
        alert("Profile updated successfully");
        loadProfile();
      } else {
        alert(data.error || "Failed to update profile");
      }
    })
    .catch((error) => {
      console.error("Error updating profile:", error);
      alert("Failed to update profile");
    });
}

// Load available courses
function loadAvailableCourses() {
  // Show loading state
  const coursesBody = document.getElementById("courses-body");
  coursesBody.innerHTML =
    '<tr><td colspan="6" style="text-align: center;">Loading courses...</td></tr>';

  fetch("/student/courses")
    .then((response) => {
      if (!response.ok) {
        throw new Error("Failed to fetch courses");
      }
      return response.json();
    })
    .then((courses) => {
      availableCourses = courses;
      renderAvailableCourses(courses);
    })
    .catch((error) => {
      console.error("Error loading courses:", error);
      coursesBody.innerHTML =
        '<tr><td colspan="6" style="text-align: center;">Failed to load courses. Please try again.</td></tr>';
    });
}

// Render available courses
function renderAvailableCourses(courses) {
  const coursesBody = document.getElementById("courses-body");

  if (courses.length === 0) {
    coursesBody.innerHTML =
      '<tr><td colspan="6" style="text-align: center;">No courses available for registration.</td></tr>';
    return;
  }

  coursesBody.innerHTML = "";

  courses.forEach((course) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${course.course_id}</td>
      <td>${course.title}</td>
      <td>${course.department_name}</td>
      <td>${course.credits}</td>
      <td>${
        course.prerequisites && course.prerequisites.length > 0
          ? course.prerequisites.map((p) => p.prereq_title).join(", ")
          : "None"
      }</td>
      <td><button class="view-sections-btn" data-course-id="${
        course.course_id
      }">View Sections</button></td>
    `;

    coursesBody.appendChild(row);
  });

  // Add event listeners to view sections buttons
  document.querySelectorAll(".view-sections-btn").forEach((button) => {
    button.addEventListener("click", function () {
      const courseId = this.getAttribute("data-course-id");
      const course = availableCourses.find((c) => c.course_id == courseId);
      showCourseSectionsModal(course);
    });
  });
}

// Show course sections modal
function showCourseSectionsModal(course) {
  const modal = document.getElementById("sections-modal");
  const modalTitle = document.getElementById("modal-course-title");
  const sectionsBody = document.getElementById("sections-modal-body");
  const prerequisiteStatus = document.getElementById("prerequisite-status");

  modalTitle.textContent = `${course.course_id} - ${course.title} Sections`;

  // Check prerequisites first
  fetch(`/student/courses/${course.course_id}/prerequisites/check`)
    .then((response) => {
      if (!response.ok) throw new Error("Failed to check prerequisites");
      return response.json();
    })
    .then((data) => {
      if (!data.meetsPrerequisites) {
        const unmetList = data.unmetPrerequisites
          .map((p) => `${p.prereq_id} - ${p.prereq_title}`)
          .join(", ");
        prerequisiteStatus.textContent = `You haven't met the following prerequisites: ${unmetList}`;
        prerequisiteStatus.className = "prerequisite-not-met";
      } else {
        prerequisiteStatus.textContent =
          "You meet all prerequisites for this course.";
        prerequisiteStatus.className = "prerequisite-met";
      }

      // Now fetch sections
      return fetch(`/student/courses/${course.course_id}/sections`);
    })
    .then((response) => {
      if (!response.ok) throw new Error("Failed to fetch sections");
      return response.json();
    })
    .then((sections) => {
      renderCourseSections(sections);
      modal.style.display = "block";
    })
    .catch((error) => {
      console.error("Error:", error);
      sectionsBody.innerHTML = `
        <tr>
          <td colspan="6" style="text-align: center; color: red;">
            Error loading sections: ${error.message}
          </td>
        </tr>
      `;
      modal.style.display = "block";
    });
}

// Render course sections in modal
function renderCourseSections(sections) {
  const sectionsBody = document.getElementById("sections-modal-body");
  const prerequisiteStatus = document.getElementById("prerequisite-status");
  const meetsPrerequisites = !prerequisiteStatus.classList.contains(
    "prerequisite-not-met"
  );

  sectionsBody.innerHTML = "";

  if (sections.length === 0) {
    sectionsBody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align: center;">
          No sections available for this course.
        </td>
      </tr>
    `;
    return;
  }
  console.log(sections, "-----");
  sections.forEach((section) => {
    const availableSeats = section.capacity - section.enrollment_count;
    const row = document.createElement("tr");

    row.innerHTML = `
      <td>${section.day_of_week}</td>
      <td>${section.professor_name || "TBA"}</td>
      <td>${section.day_of_week} ${formatTime(section.start_time)}-${formatTime(
      section.end_time
    )}</td>
      <td>${section.room || "TBA"}</td>
      <td>${availableSeats} / ${section.capacity}</td>
      <td>
        <button 
          class="register-btn" 
          data-section-id="${section.section_id}"
          ${availableSeats <= 0 || !meetsPrerequisites ? "disabled" : ""}
        >
          Register
        </button>
      </td>
    `;

    sectionsBody.appendChild(row);
  });

  // Add event listeners to register buttons
  document
    .querySelectorAll(".register-btn:not([disabled])")
    .forEach((button) => {
      button.addEventListener("click", function () {
        const sectionId = this.getAttribute("data-section-id");
        registerForSection(sectionId);
      });
    });
}

// Helper function to format time
function formatTime(timeStr) {
  if (!timeStr) return "";
  const [hours, minutes] = timeStr.split(":");
  const hour = parseInt(hours);
  const ampm = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${minutes} ${ampm}`;
}

// Register for a course section
function registerForSection(sectionId) {
  if (!confirm("Are you sure you want to register for this section?")) {
    return;
  }

  fetch("/student/enrollments", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ section_id: sectionId }),
  })
    .then((response) => {
      if (!response.ok)
        return response.json().then((err) => {
          throw new Error(err.error);
        });
      return response.json();
    })
    .then((data) => {
      alert(data.message);
      document.getElementById("sections-modal").style.display = "none";
      // Refresh any necessary data
      loadAvailableCourses();
    })
    .catch((error) => {
      console.error("Registration error:", error);
      alert(`Registration failed: ${error.message}`);
    });
}

// Close modal when clicking the X
document.querySelector(".close-modal").addEventListener("click", function () {
  document.getElementById("sections-modal").style.display = "none";
});

// Show grades popup
function showGradesPopup(enrollmentId, sectionId) {
  fetch(`/student/grades?enrollment_id=${enrollmentId}&section_id=${sectionId}`)
    .then((response) => response.json())
    .then((data) => {
      const popup = document.getElementById("grades-popup");
      const courseTitle = document.getElementById("popup-course-title");
      const sectionIdSpan = document.getElementById("popup-section-id");
      const semesterSpan = document.getElementById("popup-semester");
      const finalGradeSpan = document.getElementById("popup-final-grade");
      const tableBody = document.getElementById("grades-table-body");

      // Set basic info
      courseTitle.textContent = data.course_title;
      sectionIdSpan.textContent = data.section_id;
      semesterSpan.textContent = data.semester;
      finalGradeSpan.textContent = data.final_grade || "N/A";
      finalGradeSpan.className = `grade-badge ${getGradeClass(
        data.final_grade
      )}`;

      // Populate assignments table
      tableBody.innerHTML = "";
      if (data.assignments && data.assignments.length > 0) {
        data.assignments.forEach((assignment) => {
          const row = document.createElement("tr");
          row.innerHTML = `
            <td>${assignment.assignment_name}</td>
            <td>${
              assignment.submitted_on
                ? new Date(assignment.submitted_on).toLocaleDateString()
                : "Not submitted"
            }</td>
            <td class="${getGradeClass(assignment.points_awarded)}">${
            assignment.points_awarded || "-"
          }</td>
            <td>${assignment.file_path || "No file_path"}</td>
          `;
          tableBody.appendChild(row);
        });
      } else {
        tableBody.innerHTML =
          '<tr><td colspan="4">No assignment records found</td></tr>';
      }

      // Show popup
      popup.style.display = "flex";
    })
    .catch((error) => {
      console.error("Error loading grades:", error);
      alert("Failed to load grade information");
    });
}

// Helper function for grade styling
function getGradeClass(grade) {
  if (!grade) return "";
  if (grade >= 90) return "grade-A";
  if (grade >= 80) return "grade-B";
  if (grade >= 70) return "grade-C";
  if (grade >= 60) return "grade-D";
  return "grade-F";
}

//=========== DONE =============

// Load departments dropdown
function loadDepartments(dropdownId) {
  fetch("/professor/departments")
    .then((response) => response.json())
    .then((data) => {
      const dropdown = document.getElementById(dropdownId);
      dropdown.innerHTML = '<option value="">All Departments</option>';

      if (data.error) {
        console.error(data.error);
        return;
      }

      data.forEach((dept) => {
        const option = document.createElement("option");
        option.value = dept.department_id;
        option.textContent = dept.name;
        dropdown.appendChild(option);
      });
    })
    .catch((error) => {
      console.error("Error loading departments:", error);
    });
}

// Load professors dropdown
function loadProfessors(dropdownId, departmentId = null) {
  let url = "/admin/professors";
  if (departmentId) url += `?department_id=${departmentId}`;

  fetch(url)
    .then((response) => response.json())
    .then((data) => {
      const dropdown = document.getElementById(dropdownId);
      dropdown.innerHTML = '<option value="">All Professors</option>';

      if (data.error) {
        console.error(data.error);
        return;
      }

      data.forEach((prof) => {
        const option = document.createElement("option");
        option.value = prof.professor_id;
        option.textContent = `${prof.title || ""} ${prof.first_name} ${
          prof.last_name
        }`.trim();
        dropdown.appendChild(option);
      });
    })
    .catch((error) => {
      console.error("Error loading professors:", error);
    });
}

function updateGradeSummary(data) {
  document.getElementById("credits-pass").textContent = `${
    data.total_complete || "N/A"
  }`;
  document.getElementById("pass-cred").textContent = `${
    data.total_complete || "N/A"
  }`;
  document.getElementById("credits-earned").textContent = `${
    data.total_credits || "N/A"
  }`;
  document.getElementById("cred-ern").textContent = `${
    data.total_credits || "N/A"
  }`;
  document.getElementById("cumulative-gpa1").textContent = ` ${
    data.gpa || "N/A"
  }`;
  document.getElementById("cumul").textContent = ` ${data.gpa || "N/A"}`;

  document.getElementById("cumulative-gpa2").textContent = ` ${
    data.gpa || "N/A"
  }`;
}
