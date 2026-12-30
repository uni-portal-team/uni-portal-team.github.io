// Load departments for dropdown
async function loadDepartmentsForCourses() {
  try {
    const res = await fetch("/admin/departments");
    const departments = await res.json();
    const select = document.getElementById("departmentSelect");

    departments.forEach((dept) => {
      const option = document.createElement("option");
      option.value = dept.department_id;
      option.textContent = dept.name;
      select.appendChild(option);
    });
  } catch (err) {
    console.error("Error loading departments:", err);
  }
}

// Fetch and display department courses
async function fetchDepartmentCourses() {
  const departmentId = document.getElementById("departmentSelect").value;
  let url = "/report/department-courses";
  if (departmentId) {
    url += `?department_id=${departmentId}`;
  }

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error("Failed to fetch data");
    const courses = await res.json();
    displayDepartmentCourses(courses);
  } catch (err) {
    console.error("Error fetching courses:", err);
    alert("Failed to load course data");
  }
}

// Display courses in a table format
function displayDepartmentCourses(courses) {
  const container = document.getElementById("courses-container");

  if (courses.length === 0) {
    container.innerHTML =
      "<p>No courses found for the selected department.</p>";
    return;
  }

  // Group by department
  const departments = {};
  courses.forEach((course) => {
    if (!departments[course.department_id]) {
      departments[course.department_id] = {
        name: course.department_name,
        courses: [],
      };
    }
    departments[course.department_id].courses.push(course);
  });

  let html = "";
  for (const deptId in departments) {
    const dept = departments[deptId];
    html += `
      <div class="department-section">
        <h4>${dept.name}</h4>
        <table class="courses-table">
          <thead>
            <tr>
              <th>Course</th>
              <th>Description</th>
              <th>Credits</th>
              <th>Sections</th>
              <th>Semesters Offered</th>
            </tr>
          </thead>
          <tbody>
    `;

    dept.courses.forEach((course) => {
      html += `
        <tr>
          <td><strong>${course.course_title}</strong></td>
          <td>${course.description || "-"}</td>
          <td>${course.credits}</td>
          <td>${course.sections_offered}</td>
          <td>${course.offered_in_semesters || "Not yet offered"}</td>
        </tr>
      `;
    });

    html += `
          </tbody>
        </table>
      </div>
    `;
  }

  container.innerHTML = html;
}

// Initialize when page loads
document.addEventListener("DOMContentLoaded", () => {
  loadDepartmentsForCourses();

  document
    .getElementById("fetchCoursesBtn")
    .addEventListener("click", fetchDepartmentCourses);
});

// Search student by number and load performance
document
  .getElementById("searchStudentBtn")
  .addEventListener("click", async () => {
    const studentNumber = document.getElementById("studentNumber").value.trim();
    if (!studentNumber) {
      alert("Please enter a student number");
      return;
    }

    try {
      // First get student ID from number
      const studentRes = await fetch(
        `/report/student-by-number/${studentNumber}`
      );
      if (!studentRes.ok) throw new Error("Student not found");
      const student = await studentRes.json();

      // Then load performance data
      await loadStudentPerformance(student.student_id);
    } catch (err) {
      console.error("Error searching student:", err);
      alert("Student not found or error loading data");
    }
  });

// Load student performance data (updated)
async function loadStudentPerformance(studentId) {
  try {
    const res = await fetch(`/report/student-performance/${studentId}`);
    if (!res.ok) throw new Error("Failed to load performance data");
    const performanceData = await res.json();

    if (performanceData.length === 0) {
      throw new Error("No performance data found");
    }

    displayStudentPerformance(performanceData);
  } catch (err) {
    console.error("Error loading performance:", err);
    document.getElementById(
      "student-performance-container"
    ).innerHTML = `<p class="error-message">${err.message}</p>`;
  }
}

function displayStudentPerformance(data) {
  const container = document.getElementById("student-performance-container");
  const student = data[0];

  container.innerHTML = `
    <div class="student-info">
      <h4>${student.student_name}</h4>
      <div class="student-meta">
        <span>Student Number: ${student.student_number}</span>
        <span>Major: ${student.major_department}</span>
      </div>
    </div>
    <table class="performance-table">
      <thead>
        <tr>
          <th>Semester</th>
          <th>Average Score</th>
          <th>Cumulative Avg</th>
          <th>Credits</th>
          <th>Courses</th>
          <th>Trend</th>
          <th>Dept Rank</th>
        </tr>
      </thead>
      <tbody>
        ${data
          .map(
            (record) => `
          <tr>
            <td>${record.semester}</td>
            <td>${record.average_score}</td>
            <td>${record.cumulative_average}</td>
            <td>${record.credits_completed}</td>
            <td>${record.courses_completed}</td>
            <td class="trend-${record.performance_trend.toLowerCase()}">
              ${record.performance_trend}
            </td>
            <td>${record.department_rank}</td>
          </tr>
        `
          )
          .join("")}
      </tbody>
    </table>
  `;
}

// Load professor teaching loads
// Search professor by number and load teaching data
document
  .getElementById("searchProfessorBtn")
  .addEventListener("click", async () => {
    const professorNumber = document
      .getElementById("numberOfProfessor")
      .value.trim();
    if (!professorNumber) {
      alert("Please enter a professor number");
      return;
    }

    try {
      // First get professor ID from number
      const professorRes = await fetch(
        `/report/professor-by-number/${professorNumber}`
      );
      if (!professorRes.ok) throw new Error("Professor not found");
      const professor = await professorRes.json();

      // Then load teaching data
      console.log(professor.professor_id);
      await loadProfessorTeachingData(professor.professor_id);
    } catch (err) {
      console.error("Error searching professor:", err);
      document.getElementById(
        "professor-loads-container"
      ).innerHTML = `<p class="error-message">${err.message}</p>`;
    }
  });

// Load professor teaching data
async function loadProfessorTeachingData(professorId) {
  try {
    const res = await fetch(`/report/professor-loads/${professorId}`);
    if (!res.ok) throw new Error("Failed to load teaching data");
    const teachingData = await res.json();

    if (!teachingData || teachingData.length === 0) {
      throw new Error("No teaching data found for this professor");
    }

    displayProfessorTeachingData(teachingData[0]);
  } catch (err) {
    console.error("Error loading teaching data:", err);
    document.getElementById(
      "professor-loads-container"
    ).innerHTML = `<p class="error-message">${err.message}</p>`;
  }
}

// Display professor teaching data
function displayProfessorTeachingData(data) {
  const container = document.getElementById("professor-loads-container");

  container.innerHTML = `
    <div class="professor-info">
      <h4>${data.professor_name}</h4>
      <div class="professor-meta">
        <span>Department: ${data.department}</span>
        <span>First Teaching Semester: ${
          data.first_teaching_semester || "N/A"
        }</span>
        <span>Last Teaching Semester: ${
          data.last_teaching_semester || "N/A"
        }</span>
      </div>
    </div>
    <div class="teaching-stats">
      <div class="stat-card">
        <div class="stat-value">${data.total_sections_taught}</div>
        <div class="stat-label">Sections Taught</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${data.distinct_courses_taught}</div>
        <div class="stat-label">Distinct Courses</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${data.total_capacity_assigned || 0}</div>
        <div class="stat-label">Total Capacity</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${data.total_students_assigned || 0}</div>
        <div class="stat-label">Students Taught</div>
      </div>
    </div>
    <div class="semesters-taught">
      <h5>Semesters Taught:</h5>
      <p>${data.semesters_taught || "No semester data available"}</p>
    </div>
  `;
}

// Fetch and display low enrollment courses
document
  .getElementById("fetchLowEnrollmentBtn")
  .addEventListener("click", async () => {
    const threshold =
      document.getElementById("enrollmentThreshold").value || 50;
    const minStudents = document.getElementById("minStudents").value || 5;

    try {
      const res = await fetch(
        `/report/low-enrollment?threshold=${threshold}&min_students=${minStudents}`
      );
      if (!res.ok) throw new Error("Failed to fetch data");
      const courses = await res.json();

      displayLowEnrollmentCourses(courses);
    } catch (err) {
      console.error("Error fetching low enrollment courses:", err);
      document.getElementById(
        "low-enrollment-container"
      ).innerHTML = `<p class="error-message">${err.message}</p>`;
    }
  });

// Display low enrollment courses
function displayLowEnrollmentCourses(courses) {
  const container = document.getElementById("low-enrollment-container");
  if (courses.length === 0) {
    container.innerHTML =
      "<p>No low enrollment courses found with current criteria.</p>";
    return;
  }

  // Group by department
  const departments = {};
  courses.forEach((course) => {
    if (!departments[course.department_name]) {
      departments[course.department_name] = [];
    }
    departments[course.department_name].push(course);
  });

  let html = "";
  for (const deptName in departments) {
    const deptCourses = departments[deptName];

    html += `
      <div class="department-section">
        <h4>${deptName}</h4>
        <table class="enrollment-table">
          <thead>
            <tr>
              <th>Course</th>
              <th>Semester</th>
              <th>Section</th>
              <th>Professor</th>
              <th>Capacity</th>
              <th>Enrolled</th>
              <th>% Filled</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
    `;

    deptCourses.forEach((course) => {
      html += `
        <tr class="enrollment-${course.enrollment_status
          .toLowerCase()
          .replace(" ", "-")}">
          <td>${course.course_title}</td>
          <td>${course.semester}</td>
          <td>${course.section_id}</td>
          <td>${course.professor_name || "Unassigned"}</td>
          <td>${course.capacity}</td>
          <td>${course.enrolled}</td>
          <td>${Math.round(course.percent_filled)}%</td>
          <td>${course.enrollment_status}</td>
        </tr>
      `;
    });

    html += `
          </tbody>
        </table>
      </div>
    `;
  }

  container.innerHTML = html;
}
