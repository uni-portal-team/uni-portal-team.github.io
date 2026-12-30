// Save course handler
document
  .getElementById("saveCourseBtn1")
  ?.addEventListener("click", async () => {
    console.log("hello");
    const courseId = document.getElementById("courseSelect").value;
    const title = document.getElementById("courseTitle").value.trim();
    const description = document.getElementById("courseDesc").value.trim();
    const credits = document.getElementById("courseCredits").value;
    const departmentId = document.getElementById("courseDept").value;

    if (!title || !credits || !departmentId) {
      alert("Please fill all required fields (marked with *)");
      return;
    }

    try {
      const res = await fetch("/admin/save-course", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          title,
          description,
          credits,
          departmentId,
        }),
      });

      const data = await res.json();
      alert(data.message);
      // Refresh the course list
      loadCourseFormData();
      // Clear form if creating new
      if (!courseId) {
        document.getElementById("courseSelect").value = "";
        document.getElementById("courseTitle").value = "";
        document.getElementById("courseDesc").value = "";
        document.getElementById("courseCredits").value = "3";
        document.getElementById("courseDept").value = "";
      }
    } catch (err) {
      console.error("Error saving course:", err);
      alert("Failed to save course");
    }
  });

// Load courses and departments for dropdowns
async function loadCourseFormData() {
  try {
    // Load departments
    const deptRes = await fetch("/admin/departments");
    const departments = await deptRes.json();
    const deptSelect = document.getElementById("courseDept");
    deptSelect.innerHTML = '<option value="">Select Department</option>';
    departments.forEach((dept) => {
      const option = document.createElement("option");
      option.value = dept.department_id;
      option.textContent = dept.name;
      deptSelect.appendChild(option);
    });

    // Load courses
    const courseRes = await fetch("/admin/courses");
    const courses = await courseRes.json();
    const courseSelect = document.getElementById("courseSelect");
    courseSelect.innerHTML =
      '<option value="">-- Create New Course --</option>';
    courses.forEach((course) => {
      const option = document.createElement("option");
      option.value = course.course_id;
      option.textContent = `${course.title})`;
      courseSelect.appendChild(option);
    });

    // Set up course selection change handler
    courseSelect.addEventListener("change", function () {
      if (this.value) {
        // Load selected course data
        const selectedCourse = courses.find((c) => c.course_id == this.value);
        if (selectedCourse) {
          document.getElementById("courseTitle").value = selectedCourse.title;
          document.getElementById("courseDesc").value =
            selectedCourse.description || "";
          document.getElementById("courseCredits").value =
            selectedCourse.credits;
          document.getElementById("courseDept").value =
            selectedCourse.department_id;
        }
      } else {
        // Clear form for new course
        document.getElementById("courseTitle").value = "";
        document.getElementById("courseDesc").value = "";
        document.getElementById("courseCredits").value = "3";
        document.getElementById("courseDept").value = "";
      }
    });
  } catch (err) {
    console.error("Error loading form data:", err);
  }
}

// Initialize when page loads
document.addEventListener("DOMContentLoaded", () => {
  loadCourseFormData();
  // ... your other initialization code ...
});

// Add new section
document
  .getElementById("addSectionBtn")
  ?.addEventListener("click", async () => {
    const courseId = document.getElementById("sectionCourseSelect").value;
    const semester = document.getElementById("sectionSemester").value;
    const dayOfWeek = document.getElementById("sectionDay").value;
    const startTime = document.getElementById("sectionStartTime").value;
    const endTime = document.getElementById("sectionEndTime").value;
    const room = document.getElementById("sectionRoom").value.trim();
    const capacity = document.getElementById("sectionCapacity").value;

    // Validate all fields
    if (
      !courseId ||
      !semester ||
      !dayOfWeek ||
      !startTime ||
      !endTime ||
      !room ||
      !capacity
    ) {
      alert("Please fill all required fields");
      return;
    }

    try {
      const res = await fetch("/admin/sections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          capacity,
          room,
          semester,
          dayOfWeek,
          startTime,
          endTime,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        alert(data.message);
        // Clear form
        document.getElementById("sectionCourseSelect").value = "";
        document.getElementById("sectionSemester").value = "";
        document.getElementById("sectionDay").value = "";
        document.getElementById("sectionStartTime").value = "";
        document.getElementById("sectionEndTime").value = "";
        document.getElementById("sectionRoom").value = "";
        document.getElementById("sectionCapacity").value = "";
      } else {
        alert(data.message || "Failed to add section!");
      }
    } catch (err) {
      console.error("Error adding section:", err);
      alert("Failed to add section!!");
    }
  });

//============== STUDENT ================
// --- Student Management ---

document.addEventListener("DOMContentLoaded", () => {
  const studentsTbody = document.getElementById("students-tbody");
  const studentForm = document.getElementById("student-form");
  const saveBtn = document.getElementById("save-student-btn");
  const cancelBtn = document.getElementById("cancel-update-btn");
  const searchInput = document.getElementById("search-students");
  const departmentSelect = document.getElementById("department_id");

  async function loadDepartments() {
    try {
      const res = await fetch("/admin/departments");
      const departments = await res.json();
      departmentSelect.innerHTML = `<option value="">Select Department</option>`;
      departments.forEach((dept) => {
        const option = document.createElement("option");
        option.value = dept.department_id;
        option.textContent = dept.name;
        departmentSelect.appendChild(option);
      });
    } catch (err) {
      console.error("Failed to load departments", err);
    }
  }

  // async function loadStudents() {
  //   try {
  //     const res = await fetch("/admin/students");
  //     const students = await res.json();
  //     studentsTbody.innerHTML = "";

  //     students.forEach((student) => {
  //       const tr = document.createElement("tr");
  //       tr.innerHTML = `
  //         <td><input type="text" value="${student.first_name || ""}"  /></td>
  //         <td><input type="text" value="${student.last_name || ""}" /></td>
  //         <td><input type="email" value="${student.email || ""}"  /></td>
  //         <td><input type="date" value="${
  //           student.date_of_birth ? student.date_of_birth.split("T")[0] : ""
  //         }"  /></td>
  //         <td><input type="text" value="${student.phone || ""}"  /></td>
  //         <td><input type="text" value="${student.address || ""}"  /></td>
  //         <td><input type="text" value="${
  //           student.student_number || ""
  //         }"  /></td>
  //         <td><input type="text" value="${student.national_code || ""}"  /></td>
  //         <td><input type="number" value="${
  //           student.enrollment_year || ""
  //         }"  /></td>
  //         <td><input type="text" value="${
  //           student.department_name || ""
  //         }"  /></td>
  //         <td>
  //          <button class="update-student-btn" data-id="${
  //            student.student_id
  //          }"> Update</button>

  //           <button class="delete-btn" data-id="${
  //             student.student_id
  //           }">Delete</button>
  //         </td>
  //       `;
  //       studentsTbody.appendChild(tr);
  //     });
  //   } catch (err) {
  //     console.error("Failed to load students", err);
  //   }
  // }

  async function loadStudents() {
  try {
    const res = await fetch("/admin/students");
    const students = await res.json();
    const studentsTbody = document.getElementById("students-tbody");
    studentsTbody.innerHTML = "";

    students.forEach((student) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><input type="text" value="${student.first_name || ""}" class="stud-first"/></td>
        <td><input type="text" value="${student.last_name || ""}" class="stud-last"/></td>
        <td><input type="email" value="${student.email || ""}" class="stud-email"/></td>
        <td><input type="date" value="${
          student.date_of_birth ? student.date_of_birth.split("T")[0] : ""
        }" class="stud-dob"/></td>
        <td><input type="text" value="${student.phone || ""}" class="stud-phone"/></td>
        <td><input type="text" value="${student.address || ""}" class="stud-address"/></td>
        <td><input type="text" value="${student.student_number || ""}" class="stud-number"/></td>
        <td><input type="text" value="${student.national_code || ""}" class="stud-national"/></td>
        <td><input type="number" value="${student.enrollment_year || ""}" class="stud-year"/></td>
        <td><input type="text" value="${student.department_name || ""}" class="stud-dept" disabled/></td>
        <td class="actions-cell">
          <button class="update-student-btn" data-id="${student.student_id}">Update</button>
          <button class="delete-btn" data-id="${student.student_id}">Delete</button>
        </td>
      `;
      studentsTbody.appendChild(tr);
    });

    // If you have listener attachers, call them here:
    // attachUpdateStudentListeners();
    // attachDeleteStudentListeners();

  } catch (err) {
    console.error("Failed to load students", err);
  }
}

  function resetForm() {
    studentForm.reset();
    //document.getElementById("student-id").value = "";
    //saveBtn.textContent = "Add Student";
  }

  studentForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const payload = {
      first_name: document.getElementById("first_name").value.trim(),
      last_name: document.getElementById("last_name").value.trim(),
      email: document.getElementById("email").value.trim(),
      password: document.getElementById("password").value,
      date_of_birth: document.getElementById("date_of_birth").value,
      phone: document.getElementById("phone").value.trim(),
      address: document.getElementById("address").value.trim(),
      student_number: document.getElementById("student_number").value.trim(),
      national_code: document.getElementById("national_code").value.trim(),
      enrollment_year: parseInt(
        document.getElementById("enrollment_year").value,
        10
      ),
      major_dept_id: departmentSelect.value,
    };

    try {
      const res = await fetch("/admin/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Failed to create student");
      alert("Student created successfully!");
      resetForm();
      loadStudents();
    } catch (err) {
      alert(err.message);
      console.error(err);
    }
  });

  const searchBtn = document.getElementById("search-btn");

  searchBtn.addEventListener("click", async () => {
    console.log("hereeee");
    const query = searchInput.value.trim();
    if (!query) {
      alert("Please enter a search term.");
      return;
    }

    try {
      const res = await fetch(
        `/admin/students/search?q=${encodeURIComponent(query)}`
      );
      if (!res.ok) throw new Error("Search failed.");
      const students = await res.json();

      studentsTbody.innerHTML = ""; // Clear old list

      students.forEach((student) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
        <td><input type="text" value="${student.first_name || ""}"  /></td>
        <td><input type="text" value="${student.last_name || ""}"  /></td>
        <td><input type="email" value="${student.email || ""}"  /></td>
        <td><input type="date" value="${
          student.date_of_birth ? student.date_of_birth.split("T")[0] : ""
        }"  /></td>
        <td><input type="text" value="${student.phone || ""}"  /></td>
        <td><input type="text" value="${student.address || ""}"  /></td>
        <td><input type="text" value="${student.student_number || ""}"  /></td>
        <td><input type="text" value="${student.national_code || ""}"  /></td>
        <td><input type="number" value="${
          student.enrollment_year || ""
        }"  /></td>
        <td><input type="text" value="${student.department_name || ""}"  /></td>
        <td>
          <button class="update-student-btn" data-id="${
            student.student_id
          }">Update</button>
          <button class="delete-btn" data-id="${
            student.student_id
          }">Delete</button>
        </td>
      `;
        studentsTbody.appendChild(tr);
      });

      // Rebind update buttons
      //bindUpdateButtons();
    } catch (err) {
      alert(err.message);
      console.error("Search Error:", err);
    }
  });

  studentsTbody.addEventListener("click", async (e) => {
    const target = e.target;

    // ✅ Handle DELETE
    if (target.classList.contains("delete-btn")) {
      const id = target.dataset.id;
      if (confirm("Are you sure you want to delete this student?")) {
        try {
          const res = await fetch(`/admin/students/${id}`, {
            method: "DELETE",
          });
          if (!res.ok) throw new Error("Failed to delete student");
          alert("Student deleted successfully!");
          loadStudents();
        } catch (err) {
          alert(err.message);
          console.error(err);
        }
      }
    }

    // ✅ Handle UPDATE
    if (target.classList.contains("update-student-btn")) {
      const tr = target.closest("tr");
      const id = target.dataset.id;
      const inputs = tr.querySelectorAll("input");

      const firstName = inputs[0].value.trim();
      const lastName = inputs[1].value.trim();
      const email = inputs[2].value.trim();
      const dateOfBirth = inputs[3].value;
      const phone = inputs[4].value.trim();
      const address = inputs[5].value.trim();
      const studentNumber = inputs[6].value.trim();
      const nationalCode = inputs[7].value.trim();
      const enrollmentYear = parseInt(inputs[8].value, 10);
      const departmentName = inputs[9].value.trim();

      if (
        !firstName ||
        !lastName ||
        !email ||
        !studentNumber ||
        !nationalCode
      ) {
        alert("Missing required fields.");
        return;
      }

      try {
        const res = await fetch(`/admin/students/${id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            first_name: firstName,
            last_name: lastName,
            email,
            date_of_birth: dateOfBirth || null,
            phone,
            address,
            student_number: studentNumber,
            national_code: nationalCode,
            enrollment_year: enrollmentYear,
            department_name: departmentName || null,
          }),
        });

        const data = await res.json();
        alert(data.message || "Student updated successfully.");
        loadStudents();
      } catch (err) {
        console.error("Update Student Error:", err);
        alert("Failed to update student.");
      }
    }
  });

  searchInput.addEventListener("input", () => {
    const q = searchInput.value.trim();
    loadStudents(q);
  });

  loadDepartments();
  loadStudents();
});

//====== student=========
// Function to get current and next semesters
function getSemesters() {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1; // Months are 0-11 in JS

  // Determine current season
  let currentSeason;
  if (currentMonth >= 5 && currentMonth <= 8) {
    // May-August (Summer)
    currentSeason = "Summer";
  } else if (currentMonth >= 9 || currentMonth <= 1) {
    // September-January (Fall)
    currentSeason = "Fall";
  } else {
    // February-April (Spring)
    currentSeason = "Spring";
  }

  // Create array of semesters starting from current
  const semesters = [];
  let year = currentYear;
  let season = currentSeason;

  // Helper to get next season
  const getNextSeason = (current) => {
    const seasons = ["Spring", "Summer", "Fall"];
    const currentIndex = seasons.indexOf(current);
    return seasons[(currentIndex + 1) % seasons.length];
  };

  // Add current and next 3 semesters
  for (let i = 0; i < 4; i++) {
    semesters.push(`${season} ${year}`);

    // Move to next season
    const nextSeason = getNextSeason(season);
    if (nextSeason === "Spring") year++; // Increment year when we wrap around to Spring
    season = nextSeason;
  }

  return semesters;
}

// Function to populate semester dropdown
function populateSemesterDropdown() {
  const semesterSelect = document.getElementById("sectionSemester");
  if (!semesterSelect) return;

  // Clear existing options
  semesterSelect.innerHTML = '<option value="">Select semester</option>';

  // Add dynamic options
  const semesters = getSemesters();
  semesters.forEach((semester) => {
    const option = document.createElement("option");
    option.value = semester;
    option.textContent = semester;
    semesterSelect.appendChild(option);
  });
}
