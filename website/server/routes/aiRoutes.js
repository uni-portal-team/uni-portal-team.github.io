const express = require("express");
const rateLimit = require("express-rate-limit");
const db = require("../db");
const { authenticate } = require("../middleware/authMiddleware");
const openrouterService = require("../services/openrouterService");

const router = express.Router();

/**
 * Light rate-limit to prevent accidental spam.
 * (Per-user/IP in memory; good enough for a student project.)
 */
const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * GET /api/ai/status
 */
router.get("/status", authenticate, (req, res) => {
  res.json({
    success: true,
    available: true,
    provider: "OpenRouter",
    model: process.env.OPENROUTER_MODEL || null,
    message: "AI assistant is ready (OpenRouter)",
  });
});

/**
 * POST /api/ai/chat
 * Body: { prompt: string }
 * Simple chat endpoint used by public/js/ai.js (Ask AI button).
 */
router.post("/chat", authenticate, aiLimiter, async (req, res) => {
  try {
    const prompt = (req.body?.prompt || "").toString().trim();
    if (!prompt) return res.status(400).json({ error: "Prompt is required" });

    const messages = [
      {
        role: "system",
        content:
          "You are a helpful academic assistant for a university student. " +
          "Be concise, accurate, and practical. If you reference dates, use YYYY-MM-DD.",
      },
      { role: "user", content: prompt },
    ];

    const reply = await openrouterService.chatCompletion(messages, {
      temperature: 0.5,
      maxTokens: 600,
    });

    res.json({ success: true, reply });
  } catch (error) {
    console.error("AI /chat error:", error);
    res.status(500).json({
      error: "AI request failed",
      details: error?.message || String(error),
    });
  }
});

/**
 * Helper: Determine student's "current semester" based on latest active enrollment.
 */
async function getCurrentSemester(studentId) {
  const q = `
    SELECT *
    FROM current_semester();
  `;
  const r = await db.query(q);
  return r.rows?.[0].current_semester || null;
 
}

/**
 * Helper: Build the JSON context for the student's schedule (courses + meetings + assignments + exams).
 * Note: Your original ERD includes Assignment but not Exam. If you add the optional exam table (migration provided),
 * this endpoint will include exams as well. Otherwise, exams will be [].
 */
async function buildStudentScheduleContext(studentId, semester) {
  // 1) Active enrollments for this semester
  const enrollmentsQ = `
    SELECT 
      e.enrollment_id,
      cs.section_id,
      cs.semester,
      c.course_id,
      c.title AS course_title,
      c.credits,
      CONCAT(p.first_name, ' ', p.last_name) AS professor_name,
      cs.day_of_week,
      cs.start_time,
      cs.end_time,
      cs.room
    FROM enrollment e
    JOIN coursesection cs ON cs.section_id = e.section_id
    JOIN course c ON c.course_id = cs.course_id
    LEFT JOIN professor pr ON pr.professor_id = cs.professor_id
    LEFT JOIN person p ON p.person_id = pr.professor_id
    WHERE e.student_id = $1 
      AND e.status = 'Active'
      AND cs.semester = $2
    ORDER BY c.title, cs.section_id
  `;
  const enrollments =
    (await db.query(enrollmentsQ, [studentId, semester])).rows || [];

  const sectionIds = enrollments.map((r) => r.section_id);
  if (sectionIds.length === 0) {
    return { semester, courses: [], homeworks: [], exams: [] };
  }

  // 2) Assignments (homeworks) for these sections
  const assignmentsQ = `
    SELECT
      a.assignment_id,
      a.section_id,
      a.title,
      a.description,
      a.due_date,
      a.max_points
    FROM assignment a
    WHERE a.section_id = ANY($1::int[])
    ORDER BY a.due_date NULLS LAST, a.assignment_id
  `;
  const homeworks = (await db.query(assignmentsQ, [sectionIds])).rows || [];

  // 3) Exams (optional table)
  let exams = [];
  try {
    const examsQ = `
      SELECT
        exam_id,
        section_id,
        title,
        exam_date,
        start_time,
        end_time,
        location,
        weight_percent,
        notes
      FROM exam
      WHERE section_id = ANY($1::int[])
      ORDER BY exam_date NULLS LAST, start_time NULLS LAST, exam_id
    `;
    exams = (await db.query(examsQ, [sectionIds])).rows || [];
  } catch (e) {
    // exam table doesn't exist yet -> keep empty
    exams = [];
  }

  // Shape courses for AI readability
  const courses = enrollments.map((r) => ({
    enrollment_id: r.enrollment_id,
    course: {
      course_id: r.course_id,
      title: r.course_title,
      credits: r.credits,
      professor: r.professor_name || null,
    },
    section: {
      section_id: r.section_id,
      semester: r.semester,
      meetings: [
        {
          day_of_week: r.day_of_week,
          start_time: r.start_time,
          end_time: r.end_time,
          room: r.room,
        },
      ],
    },
  }));

  return { semester, courses, homeworks, exams };
}

/**
 * POST /api/ai/study-plan
 * Body:
 * {
 *   plan_duration_days: number,
 *   semester_end_date: "YYYY-MM-DD",
 *   daily_available_hours: number,
 *   preferences?: { ... optional ... }
 * }
 *
 * Returns: JSON object generated by AI (NOT markdown).
 */
router.post("/study-plan", authenticate, aiLimiter, async (req, res) => {
  try {
    if (req.user.role !== "student") {
      return res
        .status(403)
        .json({ error: "Only students can generate a study plan" });
    }

    const studentId = req.user.id;

    const planDurationDays = Number(req.body?.plan_duration_days ?? 7);
    const semesterEndDate = (req.body?.semester_end_date || "")
      .toString()
      .trim();
    const dailyAvailableHours = Number(req.body?.daily_available_hours ?? 2);
    const preferences = req.body?.preferences || {};

    if (
      !Number.isFinite(planDurationDays) ||
      planDurationDays <= 0 ||
      planDurationDays > 200
    ) {
      return res
        .status(400)
        .json({
          error: "plan_duration_days must be a positive number (<= 200)",
        });
    }
    if (!semesterEndDate || !/^\d{4}-\d{2}-\d{2}$/.test(semesterEndDate)) {
      return res
        .status(400)
        .json({ error: "semester_end_date is required in YYYY-MM-DD format" });
    }
    if (
      !Number.isFinite(dailyAvailableHours) ||
      dailyAvailableHours <= 0 ||
      dailyAvailableHours > 24
    ) {
      return res
        .status(400)
        .json({ error: "daily_available_hours must be between 1 and 24" });
    }

    const semester = await getCurrentSemester(studentId);
    if (!semester) {
      return res
        .status(400)
        .json({ error: "No active enrollments found for this student" });
    }

    const context = await buildStudentScheduleContext(studentId, semester);

    // Compose a strict JSON-only instruction
    const schemaHint = {
      meta: {
        generated_at: "YYYY-MM-DD",
        semester: context.semester,
        plan_start_date: "YYYY-MM-DD",
        plan_end_date: "YYYY-MM-DD",
        plan_duration_days: planDurationDays,
        daily_available_hours: dailyAvailableHours,
      },
      inputs_used: {
        courses: "list",
        homeworks: "list",
        exams: "list",
        preferences: "object",
      },
      recommendations: {
        course_load_commentary: "string",
        risk_flags: ["string"],
      },
      plan: [
        {
          date: "YYYY-MM-DD",
          total_hours: 0,
          blocks: [
            {
              start_time: "HH:MM",
              end_time: "HH:MM",
              course_id: 0,
              course_title: "string",
              type: "reading|practice|assignment|review|mock_exam",
              focus: "string",
              deliverable: "string|null",
            },
          ],
        },
      ],
    };

    const messages = [
      {
        role: "system",
        content: `Create an optimal study plan and course-load recommendations.

IMPORTANT:
- Your response MUST be valid JSON only.
- Do NOT include markdown, code fences, explanations, or extra text.
- Output must follow the provided schema exactly.`,
      },
      {
        role: "user",
        content:
          "Create an optimal study plan and course-load recommendations." +
          "Constraints:" +
          `- The plan duration is exactly ${planDurationDays} days starting from today.` +
          `- The plan end date MUST NOT be after the semester end date: ${semesterEndDate}.` +
          `- Total study time per day should be about ${dailyAvailableHours} hours (can vary slightly).` +
          "- Use course meetings to avoid scheduling study blocks during class time." +
          "- Prioritize upcoming exams and homework due dates." +
          "- If exams list is empty, assume only homework deadlines and regular review." +
          "Return JSON ONLY and follow this schema shape (you may add fields if helpful, but keep it JSON):" +
          JSON.stringify(schemaHint, null, 2) +
          "Student schedule context JSON:" +
          JSON.stringify(
            { context, preferences, semester_end_date: semesterEndDate },
            null,
            2
          ),
      },
    ];

    // Ask for JSON object mode if supported by the model; fallback is still enforced via system msg.
    const raw = await openrouterService.chatCompletion(messages, {
      temperature: 0.2,
      maxTokens: 1400,
      responseFormat: { type: "json_object" },
    });

    // Validate it's JSON before returning
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      return res.status(502).json({
        error: "AI did not return valid JSON",
        raw,
      });
    }

    res.json({ success: true, plan: parsed });
  } catch (error) {
    console.error("AI /study-plan error:", error);
    res.status(500).json({
      error: "Study plan generation failed",
      details: error?.message || String(error),
    });
  }
});

module.exports = router;
