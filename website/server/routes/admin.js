// routes/admin.js
const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const { authenticate } = require("../middleware/authMiddleware");
const db = require("../db"); // Assume db is a configured pg db or Client instance

// 🔹 Add Department
router.post("/add-department", async (req, res) => {
  const { name, officeLocation, phone, headProfessorNumber } = req.body;

  if (!name || !officeLocation || !phone) {
    return res.status(400).json({ message: "Missing required fields." });
  }

  try {
    let headProfessorId = null;

    if (headProfessorNumber) {
      const result = await db.query(
        "SELECT professor_id FROM Professor WHERE professor_number = $1",
        [headProfessorNumber]
      );
      if (result.rows.length === 0) {
        return res
          .status(400)
          .json({ message: "Invalid head professor number." });
      }
      headProfessorId = result.rows[0].professor_id;
    }

    if (headProfessorId) {
      await db.query(
        `INSERT INTO Department (name, office_location, phone, head_professor_id)
         VALUES ($1, $2, $3, $4)`,
        [name, officeLocation, phone, headProfessorId]
      );
    } else {
      await db.query(
        `INSERT INTO Department (name, office_location, phone)
         VALUES ($1, $2, $3)`,
        [name, officeLocation, phone]
      );
    }

    res.json({ message: "Department added successfully." });
  } catch (err) {
    console.error("Add Department Error:", err);
    res.status(500).json({ message: "Failed to add department." });
  }
});

// Get all departments
router.get("/departments", async (req, res) => {
  try {
    const result = await db.query(`
      SELECT 
        d.department_id,
        d.name,
        d.office_location,
        d.phone,
        p.professor_number AS head_professor_number
      FROM Department d
      LEFT JOIN Professor p ON d.head_professor_id = p.professor_id
      ORDER BY d.name
    `);
    res.json(result.rows);
  } catch (err) {
    console.error("Get Departments Error:", err);
    res.status(500).json({ message: "Failed to fetch departments." });
  }
});

// Update department by id (simple update endpoint)
router.put("/departments/:id", async (req, res) => {
  const { id } = req.params;
  const { name, officeLocation, phone, headProfessorNumber } = req.body;

  if (!id || !name || !officeLocation || !phone) {
    return res.status(400).json({ message: "Missing required fields." });
  }

  try {
    let headProfessorId = null;

    if (headProfessorNumber) {
      const result = await db.query(
        "SELECT professor_id FROM Professor WHERE professor_number = $1",
        [headProfessorNumber]
      );
      if (result.rows.length === 0) {
        return res
          .status(400)
          .json({ message: "Invalid head professor number." });
      }
      headProfessorId = result.rows[0].professor_id;
    }

    if (headProfessorId) {
      await db.query(
        `UPDATE Department 
         SET name = $1, office_location = $2, phone = $3, head_professor_id = $4
         WHERE department_id = $5`,
        [name, officeLocation, phone, headProfessorId, id]
      );
    } else {
      await db.query(
        `UPDATE Department 
         SET name = $1, office_location = $2, phone = $3, head_professor_id = NULL
         WHERE department_id = $4`,
        [name, officeLocation, phone, id]
      );
    }

    res.json({ message: "Department updated successfully." });
  } catch (err) {
    console.error("Update Department Error:", err);
    res.status(500).json({ message: "Failed to update department." });
  }
});

// Search departments by name (case-insensitive, partial match)
router.get("/departments/search", async (req, res) => {
  const { q } = req.query;
  if (!q) return res.status(400).json({ message: "Missing search query." });

  console.log(q);
  try {
    const result = await db.query(
      `
      SELECT 
        d.department_id,
        d.name,
        d.office_location,
        d.phone,
        p.professor_number AS head_professor_number
      FROM Department d
      LEFT JOIN Professor p ON d.head_professor_id = p.professor_id
      WHERE LOWER(d.name) LIKE LOWER($1)
      ORDER BY d.name
      `,
      [`%${q}%`]
    );

    res.json(result.rows);
  } catch (err) {
    console.error("Search Departments Error:", err);
    res.status(500).json({ message: "Failed to search departments." });
  }
});

router.delete("/departments/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const result = await db.query(
      "DELETE FROM Department WHERE department_id = $1",
      [id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ message: "Department not found." });
    }
    res.json({ message: "Department deleted successfully." });
  } catch (err) {
    console.error("Delete Department Error:", err);
    res.status(500).json({ message: "Failed to delete department." });
  }
});

// 🔹 Approve registration request
// Approve
router.post("/approve-registration", async (req, res) => {
  const { request_id } = req.body;
  try {
    await db.query("CALL approve_registration_request($1)", [request_id]);
    res.json({ message: "Registration approved." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Approval failed." });
  }
});

// Reject
router.post("/reject-registration", async (req, res) => {
  const { request_id } = req.body;
  try {
    await db.query("CALL reject_registration_request($1)", [request_id]);
    res.json({ message: "Registration rejected." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Rejection failed." });
  }
});

router.get("/requests", async (req, res) => {
  try {
    const result = await db.query(
      "SELECT * FROM registration_requests ORDER BY request_date DESC"
    );
    res.json(result.rows);
  } catch (err) {
    console.error("Error loading requests:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

/////////////correct/////////////////////

// 🔹 Assign Professor to Section
router.get("/sections", async (req, res) => {
  try {
    const result = await db.query(`
      SELECT 
        cs.section_id,
        cs.course_id,
        cs.semester,
        cs.day_of_week,
        cs.start_time,
        cs.end_time,
        cs.room,
        cs.capacity,
        cs.professor_id,
        c.title AS course_title,
        p.first_name AS professor_first_name,
        p.last_name AS professor_last_name,
        p.professor_number
      FROM coursesection cs
      JOIN course c ON cs.course_id = c.course_id
      LEFT JOIN professor p ON cs.professor_id = p.professor_id
      ORDER BY c.title, cs.section_id
    `);
    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching sections:", err);
    res.status(500).json({
      message: "Failed to fetch sections",
      error: err.message,
      hint: "Please verify the table names: coursesection, course, professor",
    });
  }
});

// ✅ Online Course sections (used by Admin Exam Manager)
router.get("/online-course-sections", authenticate, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ error: "Access forbidden" });
    }

    const result = await db.query(
      `
      SELECT
        cs.section_id,
        cs.course_id,
        cs.semester,
        cs.day_of_week,
        cs.start_time,
        cs.end_time,
        cs.room,
        cs.capacity,
        c.title AS course_title,
        oc.online_course_id,
        oc.final_exam_id,
        oc.pass_threshold,
        oc.price
      FROM online_course oc
      JOIN coursesection cs ON cs.section_id = oc.section_id
      JOIN course c ON c.course_id = cs.course_id
      ORDER BY c.title
      `
    );

    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching online course sections:", err);
    res.status(500).json({ message: "Failed to fetch online course sections" });
  }
});

// Modified assign professor route
router.post("/assign-professor", async (req, res) => {
  const { professorNumber, sectionId } = req.body;

  try {
    // First get professor_id from professor_number
    const professorResult = await db.query(
      "SELECT professor_id FROM professor WHERE professor_number = $1",
      [professorNumber]
    );

    if (professorResult.rows.length === 0) {
      return res
        .status(400)
        .json({ message: "Professor not found with this number." });
    }

    const professorId = professorResult.rows[0].professor_id;

    // Update the section
    await db.query(
      "UPDATE coursesection SET professor_id = $1 WHERE section_id = $2",
      [professorId, sectionId]
    );

    res.json({
      message: "Professor assigned successfully.",
      professorId: professorId,
    });
  } catch (err) {
    console.error("Assign Error:", err);
    res.status(500).json({ message: "Failed to assign professor." });
  }
});

// Department-wise Course Offerings
router.get("/department-courses", async (req, res) => {
  try {
    const result = await db.query("SELECT * FROM DepartmentCourseOfferings");
    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching department course offerings:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

module.exports = router;

// Get all courses for dropdown
router.get("/courses", async (req, res) => {
  try {
    const result = await db.query(`
      SELECT course_id, title 
      FROM course
      ORDER BY title
    `);
    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching courses:", err);
    res.status(500).json({ message: "Failed to fetch courses" });
  }
});

// Add new section
router.post("/sections", async (req, res) => {
  const { courseId, capacity, room, semester, dayOfWeek, startTime, endTime } =
    req.body;

  // Validate required fields
  if (
    !courseId ||
    !capacity ||
    !room ||
    !semester ||
    !dayOfWeek ||
    !startTime ||
    !endTime
  ) {
    return res.status(400).json({
      success: false,
      message: "All fields are required",
    });
  }

  try {
    const result = await db.query(
      `INSERT INTO coursesection 
       (course_id, capacity, room, semester, day_of_week, start_time, end_time)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING section_id`,
      [courseId, capacity, room, semester, dayOfWeek, startTime, endTime]
    );

    res.json({
      success: true,
      sectionId: result.rows[0].section_id,
      message: "Section created successfully",
    });
  } catch (err) {
    console.error("Error adding section!!!:", err);
    res.status(500).json({
      success: false,
      message: "Failed to add section!!!!",
      error: err.message,
    });
  }
});

// ----------- CREATE PROFESSOR ---------------
router.post("/add-professor", async (req, res) => {
  const {
    professorNumber,
    firstName,
    lastName,
    email,
    password,
    dateOfBirth,
    phone,
    address,
    hireDate,
    title,
    office,
    officeHours,
    departmentId,
  } = req.body;

  if (
    !firstName ||
    !lastName ||
    !email ||
    !dateOfBirth ||
    !phone ||
    !address ||
    !password ||
    !hireDate ||
    !title ||
    !office ||
    !officeHours ||
    !professorNumber ||
    !departmentId
  ) {
    return res.status(400).json({ message: "Missing required fields." });
  }
  const hashedPassword = await bcrypt.hash(password, 10);
  try {
    await db.query(
      `CALL create_professor(
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10, $11,
        $12, $13
      )`,
      [
        professorNumber,
        firstName,
        lastName,
        email,
        hashedPassword,
        dateOfBirth,
        phone,
        address,
        hireDate,
        title,
        office,
        officeHours,
        departmentId,
      ]
    );
    res.json({ message: "Professor added successfully." });
  } catch (err) {
    console.error("Create Professor Error:", err);
    res.status(500).json({ message: "Failed to add professor." });
  }
});

// ----------- GET ALL PROFESSORS ---------------
router.get("/professors", async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        p.professor_id,
        p.first_name,
        p.last_name,
        p.email,
        p.date_of_birth,
        p.phone,
        p.address,
        p.hire_date,
        p.title,
        p.office,
        p.office_hours,
        p.professor_number,
        d.name AS department_name
      FROM Professor p
      LEFT JOIN Department d ON p.department_id = d.department_id
      ORDER BY p.last_name
    `);
    res.json(result.rows);
  } catch (err) {
    console.error("Get Professors Error:", err);
    res.status(500).json({ message: "Failed to fetch professors." });
  }
});

// ----------- DELETE PROFESSOR BY ID ---------------
router.delete("/professors/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const result = await db.query(
      "DELETE FROM Professor WHERE professor_id = $1",
      [id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ message: "Professor not found." });
    }
    res.json({ message: "Professor deleted successfully." });
  } catch (err) {
    console.error("Delete Professor Error:", err);
    res.status(500).json({ message: "Failed to delete professor." });
  }
});

// ----------- SEARCH PROFESSORS BY NAME ---------------
router.get("/professors/search", async (req, res) => {
  const { q } = req.query;

  if (!q) {
    return res.status(400).json({ message: "Missing search query." });
  }

  try {
    const result = await db.query(
      `
      SELECT
        p.professor_id,
        p.first_name,
        p.last_name,
        p.email,
        p.date_of_birth,
        p.phone,
        p.address,
        p.hire_date,
        p.title,
        p.office,
        p.office_hours,
        p.professor_number,
        d.name AS department_name,
        d.department_id
      FROM Professor p
      LEFT JOIN Department d ON p.department_id = d.department_id
      WHERE 
        LOWER(p.first_name) LIKE LOWER($1) OR
        LOWER(p.last_name) LIKE LOWER($1) OR
        LOWER(p.professor_number) LIKE LOWER($1) OR
        CAST(p.department_id AS TEXT) LIKE $1 OR
        LOWER(d.name) LIKE LOWER($1)
      ORDER BY p.last_name
      `,
      [`%${q}%`]
    );

    res.json(result.rows);
  } catch (err) {
    console.error("Search Professors Error:", err);
    res.status(500).json({ message: "Failed to search professors." });
  }
});

// ----------- UPDATE PROFESSOR BY ID ---------------
router.put("/professors/:id", async (req, res) => {
  const { id } = req.params;
  const {
    first_name,
    last_name,
    email,
    date_of_birth,
    phone,
    address,
    hire_date,
    title,
    office,
    office_hours,
    professor_number,
    department_name,
  } = req.body;

  try {
    // Look up department_id using department_name
    const deptResult = await db.query(
      "SELECT department_id FROM Department WHERE name = $1",
      [department_name]
    );

    if (deptResult.rows.length === 0) {
      return res.status(400).json({ message: "Invalid department name." });
    }

    const department_id = deptResult.rows[0].department_id;

    const result = await db.query(
      `
      UPDATE Professor
      SET
        first_name = $1,
        last_name = $2,
        email = $3,
        date_of_birth = $4,
        phone = $5,
        address = $6,
        hire_date = $7,
        title = $8,
        office = $9,
        office_hours = $10,
        professor_number = $11,
        department_id = $12
      WHERE professor_id = $13
      `,
      [
        first_name,
        last_name,
        email,
        date_of_birth,
        phone,
        address,
        hire_date,
        title,
        office,
        office_hours,
        professor_number,
        department_id,
        id,
      ]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ message: "Professor not found." });
    }

    res.json({ message: "Professor updated successfully." });
  } catch (err) {
    console.error("Update Professor Error:", err);
    res.status(500).json({ message: "Failed to update professor." });
  }
});

//-------------- STUDENT ---------------

// Get all students
router.get("/students", async (req, res) => {
  try {
    const result = await db.query(
      `SELECT s.*, d.name AS department_name
       FROM Student s
       LEFT JOIN Department d ON s.major_dept_id = d.department_id
       ORDER BY s.last_name`
    );
    res.json(result.rows);
  } catch (err) {
    console.error("Fetch Students Error:", err);
    res.status(500).json({ message: "Failed to fetch students." });
  }
});

// Delete a student
router.delete("/students/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const result = await db.query(`DELETE FROM Student WHERE student_id = $1`, [
      id,
    ]);
    if (result.rowCount === 0) {
      return res.status(404).json({ message: "Student not found." });
    }
    res.json({ message: "Student deleted successfully." });
  } catch (err) {
    console.error("Delete Student Error:", err);
    res.status(500).json({ message: "Failed to delete student." });
  }
});

// Create a student using stored procedure
router.post("/students", async (req, res) => {
  const {
    first_name,
    last_name,
    email,
    password,
    date_of_birth,
    phone,
    address,
    student_number,
    national_code,
    enrollment_year,
    major_dept_id,
  } = req.body;
  const hashedPassword = await bcrypt.hash(password, 10);

  try {
    await db.query(
      `CALL create_student($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        student_number,
        national_code,
        first_name,
        last_name,
        email,
        hashedPassword,
        date_of_birth,
        phone,
        address,
        enrollment_year,
        major_dept_id,
      ]
    );

    res.status(201).json({ message: "Student created successfully." });
  } catch (err) {
    console.error("Create Student Error:", err);
    res.status(500).json({ message: "Failed to create student." });
  }
});

//update
router.put("/students/:id", async (req, res) => {
  const { id } = req.params;
  const {
    first_name,
    last_name,
    email,
    date_of_birth,
    phone,
    address,
    enrollment_year,
    student_number,
    national_code,
    department_name, // note: from frontend
  } = req.body;

  try {
    // Lookup department_id using department_name
    const deptResult = await db.query(
      `SELECT department_id FROM Department WHERE LOWER(name) = LOWER($1)`,
      [department_name]
    );

    if (deptResult.rows.length === 0) {
      return res.status(400).json({ message: "Department not found." });
    }

    const major_dept_id = deptResult.rows[0].department_id;

    // Now update the student
    const result = await db.query(
      `
      UPDATE Student SET
        first_name = $1,
        last_name = $2,
        email = $3,
        date_of_birth = $4,
        phone = $5,
        address = $6,
        enrollment_year = $7,
        student_number = $8,
        national_code = $9,
        major_dept_id = $10
      WHERE student_id = $11
      `,
      [
        first_name,
        last_name,
        email,
        date_of_birth,
        phone,
        address,
        enrollment_year,
        student_number,
        national_code,
        major_dept_id,
        id,
      ]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ message: "Student not found." });
    }

    res.json({ message: "Student updated successfully." });
  } catch (err) {
    console.error("Update Student Error:", err);
    res.status(500).json({ message: "Failed to update student." });
  }
});

//search
router.get("/students/search", async (req, res) => {
  const { q } = req.query;
  if (!q) return res.status(400).json({ message: "Missing search query." });

  // Lookup department_id using department_name
  const deptResult = await db.query(
    `SELECT department_id FROM Department WHERE name=$1`,
    [q]
  );
  let major_dept_id;
  if (deptResult.rowCount === 0) {
    major_dept_id = 0;
  } else {
    console.log(deptResult.rows[0].department_id);
    major_dept_id = deptResult.rows[0].department_id;
  }

  console.log(major_dept_id);
  try {
    const result = await db.query(
      `
      SELECT s.*, d.name AS department_name
      FROM Student s
      LEFT JOIN Department d ON s.major_dept_id = d.department_id
      WHERE LOWER(s.first_name) LIKE LOWER($1)
         OR LOWER(s.last_name) LIKE LOWER($1)
         OR LOWER(s.student_number) LIKE LOWER($1)
         OR CAST(s.major_dept_id AS TEXT) LIKE $2
      ORDER BY s.last_name
      `,
      [`%${q}%`, major_dept_id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error("Search Students Error:", err);
    res.status(500).json({ message: "Failed to search students." });
  }
});

//==========================================
router.get("/courses", async (req, res) => {
  try {
    const result = await db.query(`
      SELECT c.course_id, c.title, c.description, c.credits, 
             d.name AS department_name, c.department_id
      FROM course c
      JOIN department d ON c.department_id = d.department_id
      ORDER BY c.title
    `);
    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching courses:", err);
    res.status(500).json({ message: "Failed to fetch courses" });
  }
});

// Get all departments for dropdown
router.get("/departments", async (req, res) => {
  try {
    const result = await db.query(`
      SELECT department_id, name 
      FROM department
      ORDER BY name
    `);
    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching departments:", err);
    res.status(500).json({ message: "Failed to fetch departments" });
  }
});

// Save or update course
router.post("/save-course", async (req, res) => {
  const { courseId, title, description, credits, departmentId } = req.body;

  try {
    if (courseId) {
      // Update existing course
      await db.query(
        `UPDATE course 
         SET title = $1, description = $2, credits = $3, department_id = $4
         WHERE course_id = $5`,
        [title, description, credits, departmentId, courseId]
      );
      res.json({ message: "Course updated successfully" });
    } else {
      // Create new course
      await db.query(
        `INSERT INTO course (title, description, credits, department_id)
         VALUES ($1, $2, $3, $4)`,
        [title, description, credits, departmentId]
      );
      res.json({ message: "Course created successfully" });
    }
  } catch (err) {
    console.error("Error saving course:", err);
    res.status(500).json({ message: "Failed to save course" });
  }
});

router.get("/me", authenticate, async (req, res) => {
  try {
    // Verify the user is an admin
    if (req.user.role !== "admin") {
      // For API requests, return 403
      if (req.accepts("json")) {
        return res.status(403).json({ error: "Access forbidden" });
      }
    }

    const result = await db.query(
      `SELECT
        a.admin_id as id,
        a.first_name,
        a.last_name,
        a.email,
        a.phone,
        a.hire_date
       FROM admin a
       WHERE a.admin_id = $1`,
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Admin not found" });
    }

    // Format dates for frontend
    const adminData = result.rows[0];
    adminData.hire_date = adminData.hire_date
      ? new Date(adminData.hire_date).toISOString().split("T")[0]
      : null;

    res.json(adminData);
  } catch (err) {
    console.error("Error fetching admin data:", err);
    res.status(500).json({ error: "Server error" });
  }
});
// ============================
// Payments (Admin)
// ============================

router.get("/payments/semesters", authenticate, async (req, res) => {
  try {
    if (req.user.role !== "admin")
      return res.status(403).json({ message: "Forbidden" });

    const q = `
      SELECT DISTINCT semester
      FROM coursesection
      ORDER BY semester DESC
    `;
    const r = await db.query(q);
    res.json({ semesters: r.rows.map((x) => x.semester) });
  } catch (err) {
    console.error("admin payments/semesters error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

router.get("/payments/unpaid", authenticate, async (req, res) => {
  try {
    if (req.user.role !== "admin")
      return res.status(403).json({ message: "Forbidden" });

    const { semester } = req.query;
    if (!semester)
      return res.status(400).json({ message: "semester is required" });

    const q = `
      SELECT
        s.student_id,
        s.student_number,
        s.first_name,
        s.last_name,
        s.email,
        cs.semester,
        SUM(sp.amount_due) AS total_due,
        SUM(sp.amount_paid) AS total_paid,
        SUM(sp.amount_due - sp.amount_paid) AS balance,
        COUNT(*) FILTER (WHERE sp.amount_due > sp.amount_paid) AS unpaid_sections
      FROM section_payments sp
      JOIN enrollment e ON e.enrollment_id = sp.enrollment_id
      JOIN student s ON s.student_id = e.student_id
      JOIN coursesection cs ON cs.section_id = e.section_id
      WHERE cs.semester = $1
        AND e.status <> 'Dropped'
        AND sp.status <> 'Cancelled'
        AND (sp.amount_due > sp.amount_paid)
      GROUP BY s.student_id, s.student_number, s.first_name, s.last_name, s.email, cs.semester
      ORDER BY balance DESC
    `;
    const r = await db.query(q, [semester]);
    res.json({ rows: r.rows });
  } catch (err) {
    console.error("admin payments/unpaid error:", err);
    res.status(500).json({ message: "Server error" });
  }
});
