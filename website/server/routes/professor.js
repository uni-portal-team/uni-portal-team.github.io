const express = require("express");
const router = express.Router();
const { authenticate } = require("../middleware/authMiddleware");
const db = require("../db");
const path = require("path");
const fs = require("fs");
const SUBMISSIONS_DIR = path.join(__dirname, "..", "uploads", "submissions");

module.exports = router;

// profile

// Get professor profile
router.get("/me", authenticate, async (req, res) => {
  try {
    // Verify the user is a professor
    if (req.user.role !== "professor") {
      return res.status(403).json({ error: "Access forbidden" });
    }

    const result = await db.query(
      `SELECT 
        p.professor_id,
        p.professor_number,
        p.title,
        p.first_name,
        p.last_name,
        p.email,
        p.phone,
        p.address,
        p.date_of_birth,
        p.hire_date,
        p.office,
        p.office_hours,
        p.department_id,
        d.name AS department_name
       FROM professor p
       JOIN department d ON p.department_id = d.department_id
       WHERE p.professor_id = $1`,
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Professor not found" });
    }

    // Format dates for frontend
    const professorData = result.rows[0];
    professorData.date_of_birth = professorData.date_of_birth
      ? new Date(professorData.date_of_birth).toISOString().split("T")[0]
      : null;
    professorData.hire_date = professorData.hire_date
      ? new Date(professorData.hire_date).toISOString()
      : null;

    res.json(professorData);
  } catch (err) {
    console.error("Error fetching professor data:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Update professor profile
router.put("/me", authenticate, async (req, res) => {
  const {
    first_name,
    last_name,
    email,
    phone,
    address,
    office,
    office_hours,
    title,
    date_of_birth,
  } = req.body;

  // Validate required fields
  if (!first_name || !last_name || !email) {
    return res
      .status(400)
      .json({ error: "First name, last name, and email are required" });
  }

  // Validate email format
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Invalid email format" });
  }

  // Validate date format if provided
  if (date_of_birth && isNaN(new Date(date_of_birth).getTime())) {
    return res
      .status(400)
      .json({ error: "Invalid date format for birth date" });
  }

  try {
    const updateQuery = `
      UPDATE professor
      SET 
        first_name = $1,
        last_name = $2,
        email = $3,
        phone = COALESCE($4, phone),
        address = COALESCE($5, address),
        office = COALESCE($6, office),
        office_hours = COALESCE($7, office_hours),
        title = COALESCE($8, title),
        date_of_birth = COALESCE($9::date, date_of_birth)
      WHERE professor_id = $10
      RETURNING 
        *,
        (SELECT name FROM department WHERE department_id = professor.department_id) AS department_name
    `;

    console.log(req.user.id);
    const result = await db.query(updateQuery, [
      first_name,
      last_name,
      email,
      phone || null,
      address || null,
      office || null,
      office_hours || null,
      title || null,
      date_of_birth || null,
      req.user.id,
    ]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Professor not found" });
    }

    // Format dates for response
    const updatedProfessor = result.rows[0];
    updatedProfessor.date_of_birth = updatedProfessor.date_of_birth
      ? new Date(updatedProfessor.date_of_birth).toISOString().split("T")[0]
      : null;
    updatedProfessor.hire_date = updatedProfessor.hire_date
      ? new Date(updatedProfessor.hire_date).toISOString()
      : null;

    res.json(updatedProfessor);
  } catch (err) {
    console.error("Error updating professor:", err);

    // Handle unique constraint violation for email
    if (err.code === "23505" && err.constraint === "professor_email_key") {
      return res.status(409).json({ error: "Email address already in use" });
    }

    res.status(500).json({ error: "Server error" });
  }
});

// Department list endpoint (for dropdowns)
router.get("/departments", authenticate, async (req, res) => {
  try {
    const result = await db.query(
      "SELECT department_id, name FROM department ORDER BY name"
    );
    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching departments:", err);
    res.status(500).json({ error: "Server error" });
  }
});

////////////////////////////

// Get teaching schedule
// Get teaching schedule
// Get teaching schedule
router.get("/sections", authenticate, async (req, res) => {
  // Verify the user is a professor
  if (req.user.role !== "professor") {
    return res.status(403).json({ error: "Access forbidden" });
  }

  try {
    const query = `
            SELECT 
                cs.section_id,
                c.course_id,
                c.title AS course_title,
                cs.semester,
                cs.day_of_week,
                cs.start_time,
                cs.end_time,
                cs.room,
                cs.capacity,
                EXISTS (
                    SELECT 1 FROM enrollment 
                    WHERE section_id = cs.section_id 
                    AND status = 'Completed'
                    LIMIT 1
                ) AS has_completed_enrollments
            FROM coursesection cs
            JOIN course c ON cs.course_id = c.course_id
            WHERE cs.professor_id = $1
            ORDER BY cs.day_of_week, cs.start_time
        `;

    const result = await db.query(query, [req.user.id]);

    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching teaching schedule:", err);
    res.status(500).json({
      error: "Server error",
      details: err.message,
    });
  }
});

// PUT /professor/sections/:sectionId/complete
router.put("/sections/:sectionId/complete", authenticate, async (req, res) => {
  // Verify the user is a professor
  if (req.user.role !== "professor") {
    return res.status(403).json({ error: "Access forbidden" });
  }

  try {
    const sectionId = req.params.sectionId;

    // First verify the professor teaches this section
    const sectionCheck = await db.query(
      "SELECT 1 FROM coursesection WHERE section_id = $1 AND professor_id = $2",
      [sectionId, req.user.id]
    );

    console.log(sectionCheck.rows);
    if (sectionCheck.rows.length === 0) {
      return res
        .status(404)
        .json({ error: "Section not found or not taught by this professor" });
    }

    // Update all enrollments for this section
    await db.query("UPDATE enrollment SET status = $1 WHERE section_id = $2", [
      "Completed",
      sectionId,
    ]);

    res
      .status(200)
      .json({ message: "Section and enrollments marked as completed" });
  } catch (error) {
    console.error("Error marking section as completed:", error);
    res.status(500).json({
      error: "Server error",
      details: error.message,
    });
  }
});

//////////////////

// Get professor's courses for grade management dropdown
router.get("/grade-courses", authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `
            SELECT DISTINCT c.course_id, c.title
            FROM coursesection cs
            JOIN course c ON cs.course_id = c.course_id
            WHERE cs.professor_id = $1
            ORDER BY c.title
        `,
      [req.user.id]
    );

    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching courses:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Get sections for selected course
router.get("/grade-sections/:courseId", authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `
            SELECT cs.section_id, cs.semester
            FROM coursesection cs
            WHERE cs.professor_id = $1 AND cs.course_id = $2
            ORDER BY cs.semester DESC
        `,
      [req.user.id, req.params.courseId]
    );

    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching sections:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Get gradebook for selected section
router.get("/gradebook/:sectionId", authenticate, async (req, res) => {
  try {
    // Verify the professor teaches this section
    const sectionCheck = await db.query(
      `
            SELECT 1 FROM coursesection 
            WHERE section_id = $1 AND professor_id = $2
        `,
      [req.params.sectionId, req.user.id]
    );

    if (sectionCheck.rows.length === 0) {
      return res.status(403).json({ error: "Access forbidden" });
    }

    const result = await db.query(
      `
            SELECT 
                s.student_id,
                p.first_name || ' ' || p.last_name AS student_name,
                s.student_number,
                e.enrollment_id,
                g.grade_value
            FROM enrollment e
            JOIN student s ON e.student_id = s.student_id
            JOIN person p ON s.student_id = p.person_id
            LEFT JOIN grade g ON e.enrollment_id = g.enrollment_id
            WHERE e.section_id = $1
            ORDER BY p.last_name, p.first_name
        `,
      [req.params.sectionId]
    );

    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching gradebook:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Update student grade
router.put("/grade/:enrollmentId", authenticate, async (req, res) => {
  const { grade_value } = req.body;

  // Validate grade format (A-F or numeric)
  if (!/^([A-F][+-]?|\d{1,3})$/.test(grade_value)) {
    return res.status(400).json({ error: "Invalid grade format" });
  }

  try {
    // Verify the professor has permission to grade this student
    const permissionCheck = await db.query(
      `SELECT 1 FROM enrollment e
             JOIN coursesection cs ON e.section_id = cs.section_id
             WHERE e.enrollment_id = $1 AND cs.professor_id = $2`,
      [req.params.enrollmentId, req.user.id]
    );

    if (permissionCheck.rows.length === 0) {
      return res.status(403).json({ error: "Access forbidden" });
    }

    // Update or insert grade
    const result = await db.query(
      `INSERT INTO grade (enrollment_id, grade_value)
             VALUES ($1, $2)
             ON CONFLICT (enrollment_id) 
             DO UPDATE SET grade_value = $2, recorded_date = CURRENT_TIMESTAMP
             RETURNING *`,
      [req.params.enrollmentId, grade_value.toUpperCase()]
    );

    // Log the grade change
    // await db.query(
    //   `INSERT INTO gradechangelog (grade_id, changed_by, new_value)
    //          VALUES ($1, $2, $3)`,
    //   [result.rows[0].grade_id, req.user.id, grade_value.toUpperCase()]
    // );

    res.json({ success: true });
  } catch (err) {
    console.error("Error updating grade:", err);

    // Handle specific constraint violation
    if (err.code === "23505") {
      return res.status(409).json({ error: "Grade already exists" });
    }

    res.status(500).json({
      error: "Server error",
      details: err.message,
    });
  }
});

///////////////

// Get all sections for the professor (for dropdown)
router.get("/teaching-sections", authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `
            SELECT cs.section_id, 
                   c.title || ' - ' || cs.semester AS section_name
            FROM coursesection cs
            JOIN course c ON cs.course_id = c.course_id
            WHERE cs.professor_id = $1
            ORDER BY cs.semester DESC, c.title
        `,
      [req.user.id]
    );

    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching teaching sections:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Get grade change logs for a specific section (with professor verification)
router.get("/section-changelogs/:sectionId", authenticate, async (req, res) => {
  try {
    const { sectionId } = req.params;

    const result = await db.query(
      `
            SELECT
                TO_CHAR(gcl.change_timestamp, 'YYYY-MM-DD HH24:MI:SS') AS change_datetime,
                s.student_number,
                p.first_name || ' ' || p.last_name AS student_name,
                gcl.old_value,
                gcl.new_value,
                c.title AS course_title,
                cs.semester,
                prof.first_name || ' ' || prof.last_name AS changed_by
            FROM gradechangelog gcl
            JOIN grade g ON gcl.grade_id = g.grade_id
            JOIN enrollment e ON g.enrollment_id = e.enrollment_id
            JOIN student s ON e.student_id = s.student_id
            JOIN person p ON s.student_id = p.person_id
            JOIN coursesection cs ON e.section_id = cs.section_id
            JOIN course c ON cs.course_id = c.course_id
            JOIN professor prof ON gcl.changed_by = prof.professor_id
            WHERE cs.section_id = $1 
            AND gcl.changed_by = $2
            ORDER BY gcl.change_timestamp DESC
        `,
      [sectionId, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: "No change logs found or you do not teach this section",
      });
    }

    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching section change logs:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Export grade change logs for a section (with professor verification)
router.get(
  "/export-section-changelogs/:sectionId",
  authenticate,
  async (req, res) => {
    try {
      const { sectionId } = req.params;
      const { format = "csv" } = req.query;

      const result = await db.query(
        `
            SELECT
                TO_CHAR(gcl.change_timestamp, 'YYYY-MM-DD HH24:MI:SS') AS "Change Date/Time",
                s.student_number AS "Student Number",
                p.first_name || ' ' || p.last_name AS "Student Name",
                gcl.old_value AS "Old Grade",
                gcl.new_value AS "New Grade",
                c.title AS "Course",
                cs.semester AS "Semester",
                prof.first_name || ' ' || prof.last_name AS "Changed By"
            FROM gradechangelog gcl
            JOIN grade g ON gcl.grade_id = g.grade_id
            JOIN enrollment e ON g.enrollment_id = e.enrollment_id
            JOIN student s ON e.student_id = s.student_id
            JOIN person p ON s.student_id = p.person_id
            JOIN coursesection cs ON e.section_id = cs.section_id
            JOIN course c ON cs.course_id = c.course_id
            JOIN professor prof ON gcl.changed_by = prof.professor_id
            WHERE cs.section_id = $1
            AND gcl.changed_by = $2
            ORDER BY gcl.change_timestamp DESC
        `,
        [sectionId, req.user.id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({
          error: "No change logs found or you do not teach this section",
        });
      }

      if (format === "csv") {
        const csv = jsonToCsv(result.rows);
        res.setHeader("Content-Type", "text/csv");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename=grade_changelogs_section_${sectionId}.csv`
        );
        return res.send(csv);
      } else if (format === "json") {
        res.setHeader("Content-Type", "application/json");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename=grade_changelogs_section_${sectionId}.json`
        );
        return res.json(result.rows);
      }

      return res.status(400).json({ error: "Invalid format" });
    } catch (err) {
      console.error("Error exporting section change logs:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

// Helper function to convert JSON to CSV
function jsonToCsv(items) {
  if (!items.length) return "";

  const headers = Object.keys(items[0]).join(",");
  const rows = items.map((obj) =>
    Object.values(obj)
      .map((value) => `"${String(value || "").replace(/"/g, '""')}"`)
      .join(",")
  );

  return [headers, ...rows].join("\n");
}

////////////////////////////////////assignments/////////////////////

// Get assignments for a section
router.get("/assignments/:sectionId", authenticate, async (req, res) => {
  try {
    // Verify the professor teaches this section
    const sectionCheck = await db.query(
      "SELECT 1 FROM coursesection WHERE section_id = $1 AND professor_id = $2",
      [req.params.sectionId, req.user.id]
    );

    if (sectionCheck.rows.length === 0) {
      return res.status(403).json({ error: "Access forbidden" });
    }

    const result = await db.query(
      `SELECT 
        assignment_id,
        title,
        description,
        due_date,
        max_points
       FROM assignment
       WHERE section_id = $1
       ORDER BY due_date`,
      [req.params.sectionId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching assignments:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Create new assignment
router.post("/assignments", authenticate, async (req, res) => {
  const { section_id, title, description, due_date, max_points } = req.body;

  // Validate input
  if (!section_id || !title || !due_date || !max_points) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  try {
    // Verify the professor teaches this section
    const sectionCheck = await db.query(
      "SELECT 1 FROM coursesection WHERE section_id = $1 AND professor_id = $2",
      [section_id, req.user.id]
    );

    if (sectionCheck.rows.length === 0) {
      return res.status(403).json({ error: "Access forbidden" });
    }

    const result = await db.query(
      `INSERT INTO assignment 
       (section_id, title, description, due_date, max_points)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [section_id, title, description || null, due_date, max_points]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error("Error creating assignment:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Get submissions for an assignment
router.get("/submissions/:assignmentId", authenticate, async (req, res) => {
  try {
    // Verify the professor teaches this assignment's section
    const assignmentCheck = await db.query(
      `SELECT 1 FROM assignment a
       JOIN coursesection cs ON a.section_id = cs.section_id
       WHERE a.assignment_id = $1 AND cs.professor_id = $2`,
      [req.params.assignmentId, req.user.id]
    );

    if (assignmentCheck.rows.length === 0) {
      return res.status(403).json({ error: "Access forbidden" });
    }

    const result = await db.query(
      `SELECT 
        s.submission_id,
        st.student_id,
        st.student_number,
        p.first_name || ' ' || p.last_name AS student_name,
        s.submit_date,
        s.file_path,
        s.points_awarded,
        a.max_points
       FROM submission s
       JOIN student st ON s.student_id = st.student_id
       JOIN person p ON st.student_id = p.person_id
       JOIN assignment a ON s.assignment_id = a.assignment_id
       WHERE s.assignment_id = $1
       ORDER BY p.last_name, p.first_name`,
      [req.params.assignmentId]
    );

    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching submissions:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Grade a submission
router.put("/submissions/:submissionId", authenticate, async (req, res) => {
  const { points_awarded } = req.body;

  // Validate input
  if (points_awarded === undefined || points_awarded === null) {
    return res.status(400).json({ error: "Points awarded is required" });
  }

  try {
    // Verify the professor can grade this submission
    const submissionCheck = await db.query(
      `SELECT 1 FROM submission s
       JOIN assignment a ON s.assignment_id = a.assignment_id
       JOIN coursesection cs ON a.section_id = cs.section_id
       WHERE s.submission_id = $1 AND cs.professor_id = $2`,
      [req.params.submissionId, req.user.id]
    );

    if (submissionCheck.rows.length === 0) {
      return res.status(403).json({ error: "Access forbidden" });
    }

    const result = await db.query(
      `UPDATE submission 
       SET points_awarded = $1
       WHERE submission_id = $2
       RETURNING *`,
      [points_awarded, req.params.submissionId]
    );

    res.json(result.rows[0]);
  } catch (err) {
    console.error("Error grading submission:", err);
    res.status(500).json({ error: "Server error" });
  }
});
////////////////// done ///////////////////////////

router.get("/currentSemester", authenticate, async (req, res) => {
  try {
    const q = await db.query(`SELECT current_semester() AS current_semester`);
    const currentSemester = q.rows?.[0]?.current_semester ?? null;

    // Optional: if your function returns NULL sometimes
    if (!currentSemester) {
      return res.status(404).json({ error: "Current semester not found" });
    }

    // ✅ output to frontend
    res.json({ currentSemester });
  } catch (e) {
    console.error("currentSemester error:", e);
    res.status(500).json({ error: "Failed to load current semester" });
  }
});

router.get("/dashboard/summary", authenticate, async (req, res) => {
  try {
    if (req.user.role !== "professor") {
      return res.status(403).json({ error: "Access Forbidden" });
    }

    const professorId = req.user.id;

    // ✅ Determine "current" semester without system_settings
    // Pick the most recent semester where this professor has sections
    const semQ = await db.query(
      `SELECT current_semester() AS current_semester`
    );
    const currentSemester = semQ.rows?.[0]?.current_semester ?? null;

    // If professor has no sections at all
    if (!currentSemester) {
      return res.json({
        active_sections: 0,
        total_students: 0,
        pending_submissions: 0,
        upcoming_exams: 0,
        today_classes: [],
        pending_grading: [],
        upcoming_exams_list: [],
        recent_submissions: [],
      });
    }

    // 1) active sections for this professor in the derived semester
    const sectionsQ = await db.query(
      `
      SELECT
        cs.section_id,
        cs.semester,
        cs.day_of_week,
        cs.start_time,
        cs.end_time,
        cs.room,
        c.title AS course_title
      FROM coursesection cs
      JOIN course c ON c.course_id = cs.course_id
      WHERE cs.professor_id = $1
        AND cs.semester = $2
      ORDER BY cs.day_of_week, cs.start_time
      `,
      [professorId, currentSemester]
    );

    // 2) total students in those sections
    const studentCountQ = await db.query(
      `
      SELECT COUNT(*)::int AS cnt
      FROM enrollment e
      JOIN coursesection cs ON cs.section_id = e.section_id
      WHERE cs.professor_id = $1
        AND cs.semester = $2
      `,
      [professorId, currentSemester]
    );

    // 3) pending submissions (adjust table names if yours differ)
    // If you don't have assignment_submission table, tell me your real table name and I'll map it.
    // 3) pending submissions (this professor, this semester, NOT graded yet)
    const pendingQ = await db
      .query(
        `
  SELECT COUNT(*)::int AS cnt
  FROM submission s
  JOIN assignment a ON a.assignment_id = s.assignment_id
  JOIN coursesection cs ON cs.section_id = a.section_id
  WHERE cs.professor_id = $1
    AND cs.semester = $2
    AND s.points_awarded IS NULL
  `,
        [professorId, currentSemester]
      )
      .catch(() => ({ rows: [{ cnt: 0 }] })); // ✅ won't crash if table doesn't exist

    // 4) upcoming exams (if you already have an exams table, swap it here)
    const upcomingExamsQ = await db
      .query(
        `
      SELECT
        ex.exam_id,
        ex.title,
        c.title AS course_title,
        ex.start_at,
        ex.end_at
      FROM exam ex
      JOIN coursesection cs ON cs.section_id = ex.section_id
      JOIN course c ON c.course_id = cs.course_id
      WHERE cs.professor_id = $1
        AND cs.semester = $2
        AND ex.start_at >= NOW()
      ORDER BY ex.start_at
      LIMIT 6
      `,
        [professorId, currentSemester]
      )
      .catch(() => ({ rows: [] })); // ✅ safe if exam table differs

    // Today filter (works for strings like "Mon", "Monday", etc.)
    const todayShort = new Date()
      .toLocaleString("en-US", { weekday: "short" })
      .toLowerCase(); // mon
    const todayLong = new Date()
      .toLocaleString("en-US", { weekday: "long" })
      .toLowerCase(); // monday

    const todayClasses = sectionsQ.rows.filter((r) => {
      const d = String(r.day_of_week || "").toLowerCase();
      return d.includes(todayShort) || d.includes(todayLong);
    });

    // 5) pending grading list (assignments with ungraded submissions)
    const pendingGradingQ = await db.query(
      `
  SELECT
    a.assignment_id,
    a.title AS assignment_title,
    a.due_date,
    a.max_points,
    cs.section_id,
    c.title AS course_title,
    COUNT(s.submission_id)::int AS ungraded_count
  FROM assignment a
  JOIN coursesection cs ON cs.section_id = a.section_id
  JOIN course c ON c.course_id = cs.course_id
  JOIN submission s ON s.assignment_id = a.assignment_id
  WHERE cs.professor_id = $1
    AND cs.semester = $2
    AND s.points_awarded IS NULL
  GROUP BY
    a.assignment_id, a.title, a.due_date, a.max_points,
    cs.section_id, c.title
  HAVING COUNT(s.submission_id) > 0
  ORDER BY ungraded_count DESC, a.due_date ASC NULLS LAST
  LIMIT 8
  `,
      [professorId, currentSemester]
    );
    // 6) recent submissions list (latest submissions this semester)
    const recentSubmissionsQ = await db.query(
      `
  SELECT
    s.submission_id,
    s.submit_date,
    s.points_awarded,
    s.file_path,

    a.assignment_id,
    a.title AS assignment_title,
    a.max_points,

    cs.section_id,
    c.title AS course_title,

    st.student_id,
    st.student_number,
    p.first_name || ' ' || p.last_name AS student_name
  FROM submission s
  JOIN assignment a ON a.assignment_id = s.assignment_id
  JOIN coursesection cs ON cs.section_id = a.section_id
  JOIN course c ON c.course_id = cs.course_id
  JOIN student st ON st.student_id = s.student_id
  JOIN person p ON p.person_id = st.student_id
  WHERE cs.professor_id = $1
    AND cs.semester = $2
  ORDER BY s.submit_date DESC NULLS LAST
  LIMIT 8
  `,
      [professorId, currentSemester]
    );

    res.json({
      active_sections: sectionsQ.rows.length,
      total_students: studentCountQ.rows[0]?.cnt ?? 0,
      pending_submissions: pendingQ.rows[0]?.cnt ?? 0,
      upcoming_exams: upcomingExamsQ.rows.length,

      today_classes: todayClasses.slice(0, 6),

      // You can fill these with real queries later:
      pending_grading: pendingGradingQ.rows,
      upcoming_exams_list: upcomingExamsQ.rows,
      recent_submissions: recentSubmissionsQ.rows.slice(0, 3),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to load professor dashboard" });
  }
});
//////////////// done ///////////////
router.get("/submissions/:submissionId/download", authenticate, async (req, res) => {
  try {
    if (req.user.role !== "professor") {
      return res.status(403).json({ error: "Access forbidden" });
    }

    const submissionId = req.params.submissionId;

    const result = await db.query(
      `SELECT s.file_path, s.original_filename
       FROM submission s
       JOIN assignment a ON s.assignment_id = a.assignment_id
       JOIN coursesection cs ON a.section_id = cs.section_id
       WHERE s.submission_id = $1 AND cs.professor_id = $2`,
      [submissionId, req.user.id]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: "File not found or access denied" });
    }

    const { file_path, original_filename } = result.rows[0];
    const abs = path.join(SUBMISSIONS_DIR, file_path);

    return res.download(abs, original_filename || "submission");
  } catch (err) {
    console.error("Professor download error:", err);
    res.status(500).json({ error: "Server error" });
  }
});