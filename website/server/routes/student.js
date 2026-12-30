const express = require("express");
const router = express.Router();
const db = require("../db");
const { authenticate } = require("../middleware/authMiddleware");
const path = require("path");
const fs = require("fs");
const SUBMISSIONS_DIR = path.join(__dirname, "..", "uploads", "submissions");
fs.mkdirSync(SUBMISSIONS_DIR, { recursive: true });
const CALENDAR_NOTE_TABLE = "student_calendar_note";
const ensureCalendarNotesStorage = (async () => {
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS ${CALENDAR_NOTE_TABLE} (
        note_id BIGSERIAL PRIMARY KEY,
        student_id INTEGER NOT NULL REFERENCES student(student_id) ON DELETE CASCADE,
        note_date DATE NOT NULL,
        title VARCHAR(120) NOT NULL,
        note_text TEXT,
        reminder_time TIME,
        is_done BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await db.query(`
      CREATE INDEX IF NOT EXISTS idx_${CALENDAR_NOTE_TABLE}_student_date
      ON ${CALENDAR_NOTE_TABLE}(student_id, note_date)
    `);
  } catch (err) {
    console.error("calendar notes table init error:", err);
  }
})();

module.exports = router;

function requireStudent(req, res) {
  if (req.user?.role !== "student") {
    res.status(403).json({ error: "Access Forbidden" });
    return false;
  }
  return true;
}

function parseIsoDate(value) {
  const s = String(value || "").trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])-[0-3]\d$/.test(s)) return null;
  const [yy, mm, dd] = s.split("-").map(Number);
  const d = new Date(Date.UTC(yy, mm - 1, dd));
  if (
    Number.isNaN(d.getTime()) ||
    d.getUTCFullYear() !== yy ||
    d.getUTCMonth() !== mm - 1 ||
    d.getUTCDate() !== dd
  ) {
    return null;
  }
  return s;
}

function parseIsoMonth(value) {
  const s = String(value || "").trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(s)) return null;
  const [yy, mm] = s.split("-").map(Number);
  const start = new Date(Date.UTC(yy, mm - 1, 1));
  const end = new Date(Date.UTC(yy, mm, 1));
  return {
    month: s,
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
  };
}

function parseReminderTime(value) {
  if (value == null || String(value).trim() === "") return null;
  const s = String(value).trim();
  if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(s)) return null;
  return s;
}

function normalizeNoteRow(row) {
  return {
    note_id: Number(row.note_id),
    note_date: row.note_date,
    title: row.title,
    note_text: row.note_text || "",
    reminder_time: row.reminder_time || "",
    is_done: !!row.is_done,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

// Calendar reminders (student dashboard)
router.get("/calendar-notes", authenticate, async (req, res) => {
  try {
    if (!requireStudent(req, res)) return;
    await ensureCalendarNotesStorage;

    const month = parseIsoMonth(req.query?.month);
    const now = new Date();
    const defaultMonth = parseIsoMonth(
      `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`
    );
    const range = month || defaultMonth;

    if (!range) {
      return res.status(400).json({ error: "Invalid month format. Use YYYY-MM" });
    }

    const rows = await db.query(
      `
      SELECT
        note_id,
        TO_CHAR(note_date, 'YYYY-MM-DD') AS note_date,
        title,
        note_text,
        TO_CHAR(reminder_time, 'HH24:MI') AS reminder_time,
        is_done,
        created_at,
        updated_at
      FROM ${CALENDAR_NOTE_TABLE}
      WHERE student_id = $1
        AND note_date >= $2::date
        AND note_date < $3::date
      ORDER BY note_date ASC, reminder_time ASC NULLS LAST, note_id ASC
      `,
      [req.user.id, range.startDate, range.endDate]
    );

    res.json({
      month: range.month,
      notes: rows.rows.map(normalizeNoteRow),
    });
  } catch (err) {
    console.error("calendar notes list error:", err);
    res.status(500).json({ error: "Failed to load calendar notes" });
  }
});

router.post("/calendar-notes", authenticate, async (req, res) => {
  try {
    if (!requireStudent(req, res)) return;
    await ensureCalendarNotesStorage;

    const noteDate = parseIsoDate(req.body?.note_date);
    const title = String(req.body?.title || "").trim();
    const noteText = String(req.body?.note_text || "").trim();
    const reminderTime = parseReminderTime(req.body?.reminder_time);
    const isDone = req.body?.is_done === true;

    if (!noteDate) {
      return res.status(400).json({ error: "Invalid note_date. Use YYYY-MM-DD" });
    }
    if (!title) {
      return res.status(400).json({ error: "title is required" });
    }
    if (title.length > 120) {
      return res.status(400).json({ error: "title must be 120 characters or less" });
    }
    if (noteText.length > 3000) {
      return res.status(400).json({ error: "note_text must be 3000 characters or less" });
    }
    if (req.body?.reminder_time && !reminderTime) {
      return res.status(400).json({ error: "Invalid reminder_time. Use HH:MM (24h)" });
    }

    const created = await db.query(
      `
      INSERT INTO ${CALENDAR_NOTE_TABLE}
        (student_id, note_date, title, note_text, reminder_time, is_done, updated_at)
      VALUES
        ($1, $2::date, $3, $4, $5::time, $6, CURRENT_TIMESTAMP)
      RETURNING
        note_id,
        TO_CHAR(note_date, 'YYYY-MM-DD') AS note_date,
        title,
        note_text,
        TO_CHAR(reminder_time, 'HH24:MI') AS reminder_time,
        is_done,
        created_at,
        updated_at
      `,
      [req.user.id, noteDate, title, noteText || null, reminderTime, isDone]
    );

    res.status(201).json({ note: normalizeNoteRow(created.rows[0]) });
  } catch (err) {
    console.error("calendar notes create error:", err);
    res.status(500).json({ error: "Failed to create note" });
  }
});

router.put("/calendar-notes/:noteId", authenticate, async (req, res) => {
  try {
    if (!requireStudent(req, res)) return;
    await ensureCalendarNotesStorage;

    const noteId = Number(req.params.noteId);
    if (!Number.isFinite(noteId) || noteId <= 0) {
      return res.status(400).json({ error: "Invalid noteId" });
    }

    const noteDate = parseIsoDate(req.body?.note_date);
    const title = String(req.body?.title || "").trim();
    const noteText = String(req.body?.note_text || "").trim();
    const reminderTime = parseReminderTime(req.body?.reminder_time);
    const isDone = req.body?.is_done === true;

    if (!noteDate) {
      return res.status(400).json({ error: "Invalid note_date. Use YYYY-MM-DD" });
    }
    if (!title) {
      return res.status(400).json({ error: "title is required" });
    }
    if (title.length > 120) {
      return res.status(400).json({ error: "title must be 120 characters or less" });
    }
    if (noteText.length > 3000) {
      return res.status(400).json({ error: "note_text must be 3000 characters or less" });
    }
    if (req.body?.reminder_time && !reminderTime) {
      return res.status(400).json({ error: "Invalid reminder_time. Use HH:MM (24h)" });
    }

    const updated = await db.query(
      `
      UPDATE ${CALENDAR_NOTE_TABLE}
      SET
        note_date = $3::date,
        title = $4,
        note_text = $5,
        reminder_time = $6::time,
        is_done = $7,
        updated_at = CURRENT_TIMESTAMP
      WHERE note_id = $1
        AND student_id = $2
      RETURNING
        note_id,
        TO_CHAR(note_date, 'YYYY-MM-DD') AS note_date,
        title,
        note_text,
        TO_CHAR(reminder_time, 'HH24:MI') AS reminder_time,
        is_done,
        created_at,
        updated_at
      `,
      [noteId, req.user.id, noteDate, title, noteText || null, reminderTime, isDone]
    );

    if (!updated.rows.length) {
      return res.status(404).json({ error: "Note not found" });
    }

    res.json({ note: normalizeNoteRow(updated.rows[0]) });
  } catch (err) {
    console.error("calendar notes update error:", err);
    res.status(500).json({ error: "Failed to update note" });
  }
});

router.patch("/calendar-notes/:noteId/toggle", authenticate, async (req, res) => {
  try {
    if (!requireStudent(req, res)) return;
    await ensureCalendarNotesStorage;

    const noteId = Number(req.params.noteId);
    if (!Number.isFinite(noteId) || noteId <= 0) {
      return res.status(400).json({ error: "Invalid noteId" });
    }

    const updated = await db.query(
      `
      UPDATE ${CALENDAR_NOTE_TABLE}
      SET
        is_done = NOT is_done,
        updated_at = CURRENT_TIMESTAMP
      WHERE note_id = $1
        AND student_id = $2
      RETURNING
        note_id,
        TO_CHAR(note_date, 'YYYY-MM-DD') AS note_date,
        title,
        note_text,
        TO_CHAR(reminder_time, 'HH24:MI') AS reminder_time,
        is_done,
        created_at,
        updated_at
      `,
      [noteId, req.user.id]
    );

    if (!updated.rows.length) {
      return res.status(404).json({ error: "Note not found" });
    }

    res.json({ note: normalizeNoteRow(updated.rows[0]) });
  } catch (err) {
    console.error("calendar notes toggle error:", err);
    res.status(500).json({ error: "Failed to toggle note" });
  }
});

router.delete("/calendar-notes/:noteId", authenticate, async (req, res) => {
  try {
    if (!requireStudent(req, res)) return;
    await ensureCalendarNotesStorage;

    const noteId = Number(req.params.noteId);
    if (!Number.isFinite(noteId) || noteId <= 0) {
      return res.status(400).json({ error: "Invalid noteId" });
    }

    const removed = await db.query(
      `DELETE FROM ${CALENDAR_NOTE_TABLE} WHERE note_id = $1 AND student_id = $2 RETURNING note_id`,
      [noteId, req.user.id]
    );

    if (!removed.rows.length) {
      return res.status(404).json({ error: "Note not found" });
    }

    res.json({ success: true });
  } catch (err) {
    console.error("calendar notes delete error:", err);
    res.status(500).json({ error: "Failed to delete note" });
  }
});
// Get student profile
router.get("/profile", authenticate, async (req, res) => {
  try {
    if (req.user.role !== "student") {
      return res.status(403).json({ error: "Access Forbidden" });
    }

    const studentId = req.user.id;
    // Get basic student info
    const studentQuery = `
      SELECT s.student_number, s.national_code, s.enrollment_year, 
             s.first_name, s.last_name, s.email, s.phone, s.date_of_birth, s.address,
             d.name AS major
      FROM student s
      LEFT JOIN department d ON s.major_dept_id = d.department_id
      WHERE s.student_id = $1
    `;
    const studentResult = await db.query(studentQuery, [studentId]);

    if (studentResult.rows.length === 0) {
      return res.status(404).json({ error: "Student not found" });
    }

    const gpaQuery = `
    select *  from calculate_completed_courses_average($1);
    `;
    const gpaResult = await db.query(gpaQuery, [studentId]);

    console.log(gpaResult.rows);
    const studentData = {
      ...studentResult.rows[0],
      gpa:
        gpaResult.rows[0].average_score / 5
          ? parseFloat(gpaResult.rows[0].average_score / 5).toFixed(2)
          : null,
      total_credits: gpaResult.rows[0].total_credits_earned,
      total_complete: gpaResult.rows[0].total_completed_courses,
    };

    console.log(studentData);

    res.json(studentData);
  } catch (error) {
    console.error("Error fetching student profile:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Update student profile
router.put("/profile", authenticate, async (req, res) => {
  try {
    const studentId = req.user.id;
    const { first_name, last_name, email, phone, address } = req.body;

    // Validate required fields
    if (!first_name || !last_name || !email) {
      return res
        .status(400)
        .json({ error: "First name, last name, and email are required" });
    }

    // Update person record
    const updateQuery = `
      UPDATE student
      SET first_name = $1, last_name = $2, email = $3, phone = $4, address = $5
      WHERE student_id = $6
      RETURNING *
    `;
    const result = await db.query(updateQuery, [
      first_name,
      last_name,
      email,
      phone,
      address,
      studentId,
    ]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Student not found" });
    }

    res.json({ success: true, student: result.rows[0] });
  } catch (error) {
    console.error("Error updating student profile:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Get available courses
router.get("/courses", async (req, res) => {
  try {
    const query = `
      SELECT * FROM courses_with_prerequisites
      WHERE course_id IN (
        SELECT course_id FROM next_semester_courses_view
      )
      ORDER BY course_id
    `;
    const { rows: courses } = await db.query(query);

    // Convert prerequisites to array if null
    const processedCourses = courses.map((course) => ({
      ...course,
      prerequisites: course.prerequisites || [],
    }));

    res.json(processedCourses);
  } catch (error) {
    console.error("Error fetching courses:", error);
    res.status(500).json({ error: "Failed to fetch courses" });
  }
});

// Get sections for a specific course
router.get("/courses/:courseId/sections", async (req, res) => {
  try {
    const { courseId } = req.params;
    const query = `
     SELECT 
  cs.section_id,
  cs.day_of_week,
  cs.start_time,
  cs.end_time,
  cs.room,
  cs.capacity,
  (
    SELECT COUNT(*)
    FROM enrollment e
    WHERE e.section_id = cs.section_id
      AND e.status = 'Active'
  ) AS enrollment_count,
  CONCAT(p.first_name, ' ', p.last_name) AS professor_name
FROM coursesection cs
LEFT JOIN professor prof ON cs.professor_id = prof.professor_id
LEFT JOIN person p ON prof.professor_id = p.person_id
WHERE cs.course_id = $1
  AND cs.semester = (
    CASE
      WHEN EXTRACT(MONTH FROM CURRENT_DATE) IN (9, 10, 11, 12) THEN
        'Spring ' || (EXTRACT(YEAR FROM CURRENT_DATE) + 1)::text

      WHEN EXTRACT(MONTH FROM CURRENT_DATE) = 1 THEN
        'Spring ' || EXTRACT(YEAR FROM CURRENT_DATE)::text

      WHEN EXTRACT(MONTH FROM CURRENT_DATE) BETWEEN 2 AND 6 THEN
        'Summer ' || EXTRACT(YEAR FROM CURRENT_DATE)::text

      ELSE
        'Fall ' || EXTRACT(YEAR FROM CURRENT_DATE)::text
    END
  )
ORDER BY cs.section_id;

    `;

    const { rows: sections } = await db.query(query, [courseId]);

    res.json(sections);
  } catch (error) {
    console.error("Error fetching course sections:", error);
    res.status(500).json({ error: "Failed to fetch course sections" });
  }
});

// Check prerequisites for a course
router.get(
  "/courses/:courseId/prerequisites/check",
  authenticate,
  async (req, res) => {
    try {
      const { courseId } = req.params;
      const studentId = req.user.id;

      // Use your PostgreSQL function to check prerequisites
      const checkQuery = `
      SELECT check_prerequisites($1, $2) AS meets_prerequisites;
    `;
      const {
        rows: [{ meets_prerequisites }],
      } = await db.query(checkQuery, [studentId, courseId]);

      if (!meets_prerequisites) {
        // Get the unmet prerequisites for display purposes
        const unmetQuery = `
        SELECT cp.prereq_id, c.title AS prereq_title
        FROM CoursePrerequisite cp
        JOIN course c ON cp.prereq_id = c.course_id
        WHERE cp.course_id = $1
        AND NOT EXISTS (
          SELECT 1 FROM Enrollment e
          JOIN Grade g ON e.enrollment_id = g.enrollment_id
          JOIN coursesection cs ON e.section_id=cs.section_id
          WHERE e.student_id = $2
          AND cs.course_id = cp.prereq_id
          AND g.grade_value NOT IN ('F', 'W')
        )
      `;
        const { rows: unmetPrereqs } = await db.query(unmetQuery, [
          courseId,
          studentId,
        ]);

        return res.json({
          meetsPrerequisites: false,
          unmetPrerequisites: unmetPrereqs,
        });
      }

      res.json({
        meetsPrerequisites: true,
        unmetPrerequisites: [],
      });
    } catch (error) {
      console.error("Error checking prerequisites:", error);
      res.status(500).json({ error: "Failed to check prerequisites" });
    }
  }
);

router.post("/enrollments", authenticate, async (req, res) => {
  const { section_id } = req.body;
  const studentId = req.user.id;
  try {
    // Call your database function
    const enrollQuery = `
      SELECT * FROM enroll_student($1, $2);
    `;
    db.query("BEGIN;");
    db.query("SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;");

    const { rows } = await db.query(enrollQuery, [studentId, section_id]);
    db.query("COMMIT;");

    // Assuming your function returns a result with success and message
    if (rows[0].p_success) {
      return res.status(201).json({
        message: rows[0].p_message,
        enrollment_id: rows[0].p_enrollment_id, // if your function returns this
      });
    } else {
      return res.status(400).json({
        error: rows[0].p_message,
      });
    }
  } catch (error) {
    console.error("Error enrolling in course section:", error);
    res.status(500).json({ error: "Failed to enroll in course section" });
  }
});

// Get student enrollments
router.get("/enrollments", authenticate, async (req, res) => {
  try {
    const studentId = req.user.id;
    const { filter, status } = req.query;

    // First get the current semester from your database function
    const currentSemesterQuery = await db.query(
      "SELECT current_semester() AS current_semester"
    );
    const currentSemester = currentSemesterQuery.rows[0].current_semester;

    // Base query with joins
    let query = `
      SELECT 
        e.enrollment_id, e.enroll_date, e.status,
        cs.section_id, cs.day_of_week, cs.start_time, cs.end_time, cs.semester,
        c.course_id, c.title AS course_title,
        COALESCE(p.first_name || ' ' || p.last_name, 'TBA') AS professor_name
      FROM enrollment e
      JOIN coursesection cs ON e.section_id = cs.section_id
      JOIN course c ON cs.course_id = c.course_id
      LEFT JOIN professor prof ON cs.professor_id = prof.professor_id
      LEFT JOIN person p ON prof.professor_id = p.person_id
      WHERE e.student_id = $1
    `;

    const params = [studentId];
    let paramCounter = 2; // Start from $2 since $1 is studentId

    // Apply semester filter
    if (filter === "current") {
      query += ` AND cs.semester = $${paramCounter}`;
      params.push(currentSemester);
      paramCounter++;
    } else if (filter === "past") {
      query += ` AND cs.semester < $${paramCounter}`;
      params.push(currentSemester);
      paramCounter++;
    }
    // No filter means all semesters (current and past)

    // Apply status filter if provided
    if (status && ["Active", "Dropped", "Completed"].includes(status)) {
      query += ` AND e.status = $${paramCounter}`;
      params.push(status);
      paramCounter++;
    }

    // Add ordering
    query += ` ORDER BY cs.semester DESC, c.title ASC`;

    const result = await db.query(query, params);

    if (result.rows.length === 0) {
      return res.json([]);
    }

    res.json(result.rows);
  } catch (error) {
    console.error("Error fetching enrollments:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});
// Drop courses
router.post("/enrollments/drop", authenticate, async (req, res) => {
  try {
    const studentId = req.user.id;
    const { enrollmentIds } = req.body;

    if (!enrollmentIds || !Array.isArray(enrollmentIds)) {
      return res.status(400).json({ error: "Invalid enrollment IDs" });
    }

    // Verify ownership and drop enrollments
    const dropQuery = `
      UPDATE enrollment
      SET status = 'Dropped'
      WHERE enrollment_id = ANY($1) 
        AND student_id = $2
        AND status = 'Active' 
      RETURNING *;
    `;

    const result = await db.query(dropQuery, [enrollmentIds, studentId]);

    res.json({
      success: true,
      dropped_count: result.rowCount,
      dropped_enrollments: result.rows,
    });
  } catch (error) {
    console.error("Error dropping enrollments:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/grades", authenticate, async (req, res) => {
  try {
    const studentId = req.user.id;
    const { enrollment_id, section_id } = req.query;

    // 1. First verify the enrollment belongs to the student
    const verifyQuery = `
      SELECT e.enrollment_id, c.title AS course_title, cs.section_id, cs.semester
      FROM enrollment e
      JOIN coursesection cs ON e.section_id = cs.section_id
      JOIN course c ON cs.course_id = c.course_id
      WHERE e.enrollment_id = $1 AND e.student_id = $2
    `;
    const verifyResult = await db.query(verifyQuery, [
      enrollment_id,
      studentId,
    ]);

    if (verifyResult.rows.length === 0) {
      return res.status(403).json({ error: "Unauthorized access to grades" });
    }

    // 2. Get final grade (if stored separately)
    const gradeQuery = `
      SELECT numeric_value FROM grade
      WHERE enrollment_id = $1 
    `;
    const gradeResult = await db.query(gradeQuery, [enrollment_id]);
    // 3. Get assignments and submissions
    const assignmentsQuery = `
      SELECT 
        a.assignment_id,
        a.title AS assignment_name,
        s.submit_date AS submitted_on,
        s.points_awarded,
        s.file_path
      FROM assignment a
      LEFT JOIN submission s ON a.assignment_id = s.assignment_id
      WHERE a.section_id = $1
      ORDER BY a.due_date
    `;
    const assignmentsResult = await db.query(assignmentsQuery, [section_id]);

    res.json({
      ...verifyResult.rows[0],
      final_grade: gradeResult.rows[0].numeric_value || null,
      assignments: assignmentsResult.rows,
    });
  } catch (error) {
    console.error("Error fetching grades:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Get all course sections + grades of the student in the semester
router.get("/grades/by-semester/:semester", authenticate, async (req, res) => {
  const { semester } = req.params;
  const studentId = req.user.id;
  try {
    let result;
    if (semester !== "All") {
      const query = `
      SELECT
        cs.section_id,
        c.title AS course,
        cs.section_id AS section,
        cs.semester,
        p.first_name ||' '|| p.last_name AS professor,
        p.professor_number,
        c.credits,
        g.grade_value,
        g.numeric_value
      FROM enrollment e
      JOIN coursesection cs ON e.section_id = cs.section_id
      JOIN course c ON cs.course_id = c.course_id
      LEFT JOIN professor p ON cs.professor_id = p.professor_id
      LEFT JOIN grade g ON g.enrollment_id = e.enrollment_id
      WHERE e.student_id = $1
        AND cs.semester = $2
      ORDER BY cs.semester DESC
    `;

      result = await db.query(query, [studentId, semester]);
    } else {
      const query = `
      SELECT
        cs.section_id,
        c.title AS course,
        cs.section_id AS section,
        cs.semester,
         p.first_name ||' '|| p.last_name AS professor,
        p.professor_number,
        c.credits,
        g.grade_value,
        g.numeric_value
      FROM enrollment e
      JOIN coursesection cs ON e.section_id = cs.section_id
      JOIN course c ON cs.course_id = c.course_id
      LEFT JOIN professor p ON cs.professor_id = p.professor_id
      LEFT JOIN grade g ON g.enrollment_id = e.enrollment_id
      WHERE e.student_id = $1
      ORDER BY cs.semester DESC
    `;

      result = await db.query(query, [studentId]);
    }

    res.json({ success: true, grades: result.rows });
  } catch (error) {
    console.error("Error fetching grades:", error);
    res.status(500).json({ success: false, error: "Failed to fetch grades" });
  }
});

router.get("/grades/semesters", authenticate, async (req, res) => {
  try {
    const studentId = req.user.id;
    // Query to get all distinct semesters the student has been enrolled in
    const query = `
      SELECT DISTINCT cs.semester
      FROM enrollment e
      JOIN coursesection cs ON e.section_id = cs.section_id
      WHERE e.student_id = $1
      ORDER BY cs.semester DESC
    `;

    const result = await db.query(query, [studentId]);

    // Format semesters for display (e.g., "2023-09" → "Fall 2023")
    const formattedSemesters = result.rows.map((row) => ({
      value: row.semester,
    }));

    res.json({
      success: true,
      semesters: formattedSemesters,
    });
  } catch (error) {
    console.error("Error fetching student semesters:", error);
    res.status(500).json({
      success: false,
      error: "Failed to fetch semesters",
    });
  }
});

// Add this to your backend routes
router.post("/submit-assignment", authenticate, async (req, res) => {
  const student_id = req.user.id;
  const { assignment_id, filename, mime_type, data_base64 } = req.body;

  try {
    if (req.user.role !== "student") {
      return res.status(403).json({ success: false, error: "Access Forbidden" });
    }

    if (!assignment_id) {
      return res.status(400).json({ success: false, error: "assignment_id is required" });
    }

    if (!filename || !data_base64) {
      return res.status(400).json({ success: false, error: "File data is required" });
    }

    // Make sure assignment exists
    const assignmentCheck = await db.query(
      "SELECT 1 FROM assignment WHERE assignment_id = $1",
      [assignment_id]
    );
    if (assignmentCheck.rows.length === 0) {
      return res.status(404).json({ success: false, error: "Assignment not found" });
    }

    // Safe filename
    const safeName = String(filename).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 180);
    const ext = path.extname(safeName).slice(0, 10);
    const storedName = `${Date.now()}_${Math.random().toString(16).slice(2)}${ext}`;

    // Decode base64 (supports both raw base64 and data URL)
    const base64 = String(data_base64);
    const pure = base64.includes(",") ? base64.split(",").pop() : base64;

    let buffer;
    try {
      buffer = Buffer.from(pure, "base64");
    } catch {
      return res.status(400).json({ success: false, error: "Invalid base64 file data" });
    }

    // Limit size: 25MB
    const MAX = 25 * 1024 * 1024;
    if (buffer.length > MAX) {
      return res.status(413).json({ success: false, error: "File too large (max 25MB)" });
    }

    // If resubmitting: delete previous file (best effort)
    const existing = await db.query(
      "SELECT file_path FROM submission WHERE assignment_id=$1 AND student_id=$2",
      [assignment_id, student_id]
    );
    if (existing.rows.length && existing.rows[0].file_path) {
      const oldAbs = path.join(SUBMISSIONS_DIR, existing.rows[0].file_path);
      fs.unlink(oldAbs, () => {});
    }

    // Save file
    const absPath = path.join(SUBMISSIONS_DIR, storedName);
    fs.writeFileSync(absPath, buffer);

    // Upsert submission record
    const q = `
      INSERT INTO submission (assignment_id, student_id, file_path, original_filename, mime_type, file_size)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (assignment_id, student_id)
      DO UPDATE SET
        file_path = EXCLUDED.file_path,
        original_filename = EXCLUDED.original_filename,
        mime_type = EXCLUDED.mime_type,
        file_size = EXCLUDED.file_size,
        submit_date = CURRENT_TIMESTAMP,
        points_awarded = NULL
      RETURNING *;
    `;

    const result = await db.query(q, [
      assignment_id,
      student_id,
      storedName,
      safeName,
      mime_type || null,
      buffer.length,
    ]);

    res.json({ success: true, submission: result.rows[0], message: "File uploaded successfully" });
  } catch (error) {
    console.error("Error submitting assignment (base64):", error);
    res.status(500).json({ success: false, error: "Failed to submit assignment" });
  }
});


// Update your assignments route to include submission info
router.get("/assignments/:sectionId", authenticate, async (req, res) => {
  const { sectionId } = req.params;
  const studentId = req.user.id;

  try {
    const query = `
      SELECT 
        a.assignment_id,
        a.title,
        a.description,
        a.due_date,
        a.max_points,
        s.submit_date as submitted_at,
        s.points_awarded as your_points,
        s.file_path
      FROM assignment a
      LEFT JOIN submission s ON a.assignment_id = s.assignment_id AND s.student_id = $2
      WHERE a.section_id = $1
      ORDER BY a.due_date DESC
    `;

    const result = await db.query(query, [sectionId, studentId]);
    res.json({ success: true, assignments: result.rows });
  } catch (error) {
    console.error("Error fetching assignments:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to fetch assignments" });
  }
});

// ============================
// Payments (Student)
// ============================

// Get semesters where the student has enrollments
router.get("/payments/semesters", authenticate, async (req, res) => {
  try {
    if (req.user.role !== "student") {
      return res.status(403).json({ error: "Access Forbidden" });
    }

    const studentId = req.user.id;

    const q = `
      SELECT DISTINCT cs.semester
      FROM enrollment e
      JOIN coursesection cs ON cs.section_id = e.section_id
      WHERE e.student_id = $1
      ORDER BY cs.semester DESC
    `;
    const result = await db.query(q, [studentId]);

    res.json({ semesters: result.rows.map((r) => r.semester) });
  } catch (err) {
    console.error("payments/semesters error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// List payments (filter by semester optional)
router.get("/payments", authenticate, async (req, res) => {
  try {
    if (req.user.role !== "student") {
      return res.status(403).json({ error: "Access Forbidden" });
    }

    const studentId = req.user.id;
    const { semester } = req.query; // e.g. "Fall 2025" or "All"

    const params = [studentId];
    let filterSql = "";
    if (semester && semester !== "All") {
      params.push(semester);
      filterSql = ` AND cs.semester = $2 `;
    }

    const q = `
      SELECT
        e.enrollment_id,
        e.status AS enrollment_status,
        cs.semester,
        cs.section_id,
        c.course_id,
        c.title AS course_title,
        c.credits,
        sp.amount_due,
        sp.amount_paid,
        (sp.amount_due - sp.amount_paid) AS balance,
        sp.status
      FROM enrollment e
      JOIN coursesection cs ON cs.section_id = e.section_id
      JOIN course c ON c.course_id = cs.course_id
      JOIN section_payments sp ON sp.enrollment_id = e.enrollment_id
      WHERE e.student_id = $1
        AND e.status <> 'Dropped'
        ${filterSql}
      ORDER BY cs.semester DESC, c.title ASC
    `;

    const result = await db.query(q, params);
    res.json({ payments: result.rows });
  } catch (err) {
    console.error("payments list error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Pay (full remaining or specified amount)
router.post("/payments/pay", authenticate, async (req, res) => {
  try {
    if (req.user.role !== "student") {
      return res.status(403).json({ error: "Access Forbidden" });
    }

    const studentId = req.user.id;
    const { enrollment_id, amount } = req.body;

    if (!enrollment_id) {
      return res.status(400).json({ error: "enrollment_id is required" });
    }

    await db.query("BEGIN");

    // lock row + verify ownership
    const find = await db.query(
      `
      SELECT sp.enrollment_id, sp.amount_due, sp.amount_paid, sp.status
      FROM section_payments sp
      JOIN enrollment e ON e.enrollment_id = sp.enrollment_id
      WHERE sp.enrollment_id = $1
        AND e.student_id = $2
      FOR UPDATE
      `,
      [enrollment_id, studentId]
    );

    if (!find.rows.length) {
      await db.query("ROLLBACK");
      return res.status(404).json({ error: "Payment record not found" });
    }

    const p = find.rows[0];

    if (p.status === "Cancelled") {
      await db.query("ROLLBACK");
      return res.status(400).json({ error: "This payment is cancelled" });
    }

    const remaining = Number(p.amount_due) - Number(p.amount_paid);
    if (remaining <= 0) {
      await db.query("ROLLBACK");
      return res.json({ success: true, message: "Already paid" });
    }

    const payAmount = amount ? Math.max(0, Number(amount)) : remaining;
    const finalPay = Math.min(payAmount, remaining);

    await db.query(
      `UPDATE section_payments
       SET amount_paid = amount_paid + $1
       WHERE enrollment_id = $2`,
      [finalPay, enrollment_id]
    );

    const updated = await db.query(
      `SELECT enrollment_id, amount_due, amount_paid, (amount_due-amount_paid) AS balance, status
       FROM section_payments
       WHERE enrollment_id = $1`,
      [enrollment_id]
    );

    await db.query("COMMIT");
    res.json({ success: true, payment: updated.rows[0] });
  } catch (err) {
    await db.query("ROLLBACK");
    console.error("payments/pay error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});
const crypto = require("crypto");

// Create gateway checkout token (redirect to internal gateway page)
router.post("/payments/checkout", authenticate, async (req, res) => {
  try {
    if (req.user.role !== "student")
      return res.status(403).json({ error: "Forbidden" });

    const studentId = req.user.id;
    const { enrollment_id } = req.body;
    if (!enrollment_id)
      return res.status(400).json({ error: "enrollment_id required" });

    // Verify ownership + get balance
    const r = await db.query(
      `
      SELECT sp.amount_due, sp.amount_paid, (sp.amount_due - sp.amount_paid) AS balance
      FROM section_payments sp
      JOIN enrollment e ON e.enrollment_id = sp.enrollment_id
      WHERE sp.enrollment_id = $1 AND e.student_id = $2
      `,
      [enrollment_id, studentId]
    );

    if (!r.rows.length)
      return res.status(404).json({ error: "Payment not found" });

    const balance = Number(r.rows[0].balance || 0);
    if (balance <= 0) return res.status(400).json({ error: "Already paid" });

    const token = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    await db.query(
      `
      INSERT INTO payment_checkout_tokens (token, enrollment_id, student_id, amount, expires_at)
      VALUES ($1, $2, $3, $4, $5)
      `,
      [token, enrollment_id, studentId, balance, expiresAt]
    );

    res.json({ url: `/gateway/payment?token=${token}` });
  } catch (err) {
    console.error("payments/checkout error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

//=========================== DONE =================

// GPA series: student GPA per semester + department average GPA per semester
router.get("/gpa/series", authenticate, async (req, res) => {
  try {
    if (req.user.role !== "student") {
      return res.status(403).json({ error: "Access Forbidden" });
    }

    const studentId = req.user.id;

    // Find student's major dept
    const deptQ = await db.query(
      "SELECT major_dept_id FROM student WHERE student_id = $1",
      [studentId]
    );
    const majorDeptId = deptQ.rows[0]?.major_dept_id;
    if (!majorDeptId) {
      return res.json({ labels: [], student: [], dept_avg: [] });
    }

    // ----------------------------
    // 1) Student GPA per semester
    // ORDER: year asc, Spring(1) Summer(2) Fall(3)
    // ----------------------------
    const studentQ = await db.query(
      `
      WITH sem AS (
        SELECT
          cs.semester AS semester,
          SUM(g.numeric_value * c.credits) / NULLIF(SUM(c.credits), 0) AS avg_numeric,
          -- extract year from strings like "Fall 2025"
          NULLIF(SUBSTRING(cs.semester FROM '(19|20)[0-9]{2}'), '')::int AS sem_year,
          CASE
            WHEN LOWER(cs.semester) LIKE '%spring%' THEN 1
            WHEN LOWER(cs.semester) LIKE '%summer%' THEN 2
            WHEN LOWER(cs.semester) LIKE '%fall%'   THEN 3
            ELSE 99
          END AS sem_rank
        FROM enrollment e
        JOIN coursesection cs ON e.section_id = cs.section_id
        JOIN course c ON cs.course_id = c.course_id
        JOIN grade g ON g.enrollment_id = e.enrollment_id
        WHERE e.student_id = $1
          AND g.numeric_value IS NOT NULL
        GROUP BY cs.semester
      )
      SELECT semester, avg_numeric
      FROM sem
      ORDER BY sem_year NULLS LAST, sem_rank, semester
      `,
      [studentId]
    );

    const semesters = studentQ.rows.map((r) => r.semester);
    if (!semesters.length) {
      return res.json({ labels: [], student: [], dept_avg: [] });
    }

    // ----------------------------
    // 2) Dept average GPA for same semesters
    // Use the SAME ordering logic
    // ----------------------------
    const deptAvgQ = await db.query(
      `
      WITH sem AS (
        SELECT
          cs.semester AS semester,
          SUM(g.numeric_value * c.credits) / NULLIF(SUM(c.credits), 0) AS avg_numeric,
          NULLIF(SUBSTRING(cs.semester FROM '(19|20)[0-9]{2}'), '')::int AS sem_year,
          CASE
            WHEN LOWER(cs.semester) LIKE '%spring%' THEN 1
            WHEN LOWER(cs.semester) LIKE '%summer%' THEN 2
            WHEN LOWER(cs.semester) LIKE '%fall%'   THEN 3
            ELSE 99
          END AS sem_rank
        FROM enrollment e
        JOIN student s ON e.student_id = s.student_id
        JOIN coursesection cs ON e.section_id = cs.section_id
        JOIN course c ON cs.course_id = c.course_id
        JOIN grade g ON g.enrollment_id = e.enrollment_id
        WHERE s.major_dept_id = $1
          AND cs.semester = ANY($2::text[])
          AND g.numeric_value IS NOT NULL
        GROUP BY cs.semester
      )
      SELECT semester, avg_numeric
      FROM sem
      ORDER BY sem_year NULLS LAST, sem_rank, semester
      `,
      [majorDeptId, semesters]
    );

    const deptMap = new Map(
      deptAvgQ.rows.map((r) => [r.semester, r.avg_numeric])
    );

    // Convert numeric_value -> GPA scale like your profile: numeric/5
    const labels = semesters; // already in correct order from studentQ
    const student = semesters.map((sem) => {
      const row = studentQ.rows.find((x) => x.semester === sem);
      const v = Number(row?.avg_numeric);
      return Number.isFinite(v) ? Number((v / 5).toFixed(2)) : 0;
    });

    const dept_avg = semesters.map((sem) => {
      const v = Number(deptMap.get(sem));
      return Number.isFinite(v) ? Number((v / 5).toFixed(2)) : 0;
    });

    res.json({ labels, student, dept_avg });
  } catch (err) {
    console.error("gpa/series error:", err);
    res.status(500).json({ error: "Failed to load GPA series" });
  }
});
/////////////////// done////////////////////
router.get("/submissions/:submissionId/download", authenticate, async (req, res) => {
  try {
    if (req.user.role !== "student") {
      return res.status(403).json({ error: "Access Forbidden" });
    }

    const studentId = req.user.id;
    const submissionId = req.params.submissionId;

    const result = await db.query(
      `SELECT submission_id, file_path, original_filename
       FROM submission
       WHERE submission_id = $1 AND student_id = $2`,
      [submissionId, studentId]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: "Submission not found" });
    }

    const s = result.rows[0];
    const abs = path.join(SUBMISSIONS_DIR, s.file_path);

    return res.download(abs, s.original_filename || "submission");
  } catch (err) {
    console.error("Student download error:", err);
    res.status(500).json({ error: "Server error" });
  }
});
