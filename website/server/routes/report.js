// routes/admin.js
const express = require("express");
const router = express.Router();
const db = require("../db"); // Assume db is a configured pg db or Client instance

module.exports = router;

// 🔹 Reports Loader
router.get("/reports", async (req, res) => {
  try {
    const result = await db.query("SELECT * FROM DepartmentCourseOfferings");
    res.json(result.rows);
  } catch (err) {
    console.error("Reports Error:", err);
    res.status(500).json({ message: "Could not load reports." });
  }
});

// Department-wise Course Offerings
router.get("/department-courses", async (req, res) => {
  try {
    console.log("yes");
    const { department_id } = req.query;
    let query = `
      SELECT d.department_id, d.name AS department_name,
             c.course_id, c.title AS course_title, c.description, c.credits,
             count(cs.section_id) AS sections_offered,
             string_agg(DISTINCT cs.semester::text, ', ' ORDER BY cs.semester::text) AS offered_in_semesters
      FROM department d
      JOIN course c ON d.department_id = c.department_id
      LEFT JOIN coursesection cs ON c.course_id = cs.course_id
    `;

    if (department_id) {
      query += ` WHERE d.department_id = $1`;
    }

    query += `
      GROUP BY d.department_id, d.name, c.course_id, c.title, c.description, c.credits
      ORDER BY d.name, c.title
    `;

    const result = department_id
      ? await db.query(query, [department_id])
      : await db.query(query);

    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching department courses:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Student Performance Report
// Get student by number
router.get("/student-by-number/:student_number", async (req, res) => {
  try {
    const { student_number } = req.params;
    const result = await db.query(
      `SELECT student_id FROM student WHERE student_number = $1`,
      [student_number]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Student not found" });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error("Error finding student:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Get student performance (updated)
router.get("/student-performance/:student_id", async (req, res) => {
  try {
    const { student_id } = req.params;

    const result = await db.query(
      `
      SELECT * FROM studentprogressreport WHERE student_id = $1
      
    `,
      [student_id]
    );

    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching performance:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Professor Teaching Loads
// Get professor by number
router.get("/professor-by-number/:professor_number", async (req, res) => {
  try {
    const { professor_number } = req.params;
    const result = await db.query(
      `SELECT professor_id FROM professor WHERE professor_number = $1`,
      [professor_number]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Professor not found" });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error("Error finding professor:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Get professor teaching loads by ID
router.get("/professor-loads/:professor_id", async (req, res) => {
  try {
    const { professor_id } = req.params;
    const result = await db.query(
      `SELECT * FROM professorteachingloads WHERE professor_id = $1`,
      [professor_id]
    );

    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching professor loads:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Low Enrollment Courses
// Low Enrollment Courses
router.get("/low-enrollment", async (req, res) => {
  try {
    const { threshold = 50, min_students = 5 } = req.query;

    console.log(req.query);
    const result = await db.query(
      `
      SELECT * FROM lowenrollmentcourses
      WHERE percent_filled < $1 OR enrolled < $2
      ORDER BY percent_filled, enrolled, course_title
    `,
      [threshold, min_students]
    );

    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching low enrollment courses:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});
