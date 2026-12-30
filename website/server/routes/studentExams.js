// website/server/routes/studentExams.js

const express = require("express");
const router = express.Router();

const db = require("../db");
const { authenticate } = require("../middleware/authMiddleware");

// -------------------------
// Helpers
// -------------------------

function requireStudent(req, res) {
  if (!req.user || req.user.role !== "student") {
    res.status(403).json({ error: "Access Forbidden" });
    return false;
  }
  return true;
}

function computeCategory(startAt, endAt, now = new Date()) {
  const start = startAt ? new Date(startAt) : null;
  const end = endAt ? new Date(endAt) : null;

  if (end && now > end) return "past";
  if (start && now < start) return "upcoming";
  return "available";
}

/**
 * Remaining seconds for an attempt, bounded by BOTH:
 * - duration window: started_at + duration_minutes
 * - exam window: end_at
 */
function remainingSeconds(startedAt, durationMinutes, endAt) {
  const now = new Date();

  const started = startedAt ? new Date(startedAt) : null;
  const end = endAt ? new Date(endAt) : null;

  if (!started) return 0;

  const durationEnd = new Date(
    started.getTime() + Number(durationMinutes || 0) * 60 * 1000
  );

  const hardEnd = end
    ? new Date(Math.min(end.getTime(), durationEnd.getTime()))
    : durationEnd;

  const diffMs = hardEnd.getTime() - now.getTime();
  return Math.max(0, Math.floor(diffMs / 1000));
}

/**
 * Load exam basic data and confirm student is enrolled in the exam section.
 */
async function getExamForStudent(examId, studentId) {
  const q = await db.query(
    `
    SELECT
      e.exam_id,
      e.section_id,
      e.title,
      e.description,
      e.start_at,
      e.end_at,
      e.duration_minutes,
      cs.semester,
      c.course_id,
      c.title AS course_title
    FROM exam e
    JOIN coursesection cs ON cs.section_id = e.section_id
    JOIN course c ON c.course_id = cs.course_id
    JOIN enrollment enr ON enr.section_id = cs.section_id
    WHERE e.exam_id = $1
      AND enr.student_id = $2
      AND enr.status = 'Active'
    `,
    [examId, studentId]
  );

  return q.rows[0] || null;
}

/**
 * Get latest attempt for a student on an exam.
 */
async function getLatestAttempt(examId, studentId) {
  const q = await db.query(
    `
    SELECT *
    FROM exam_attempt
    WHERE exam_id = $1 AND student_id = $2
    ORDER BY started_at DESC NULLS LAST, attempt_id DESC
    LIMIT 1
    `,
    [examId, studentId]
  );
  return q.rows[0] || null;
}

/**
 * Load exam questions + choices + student's saved answers for a given attempt
 */
async function loadAttemptQuestions(db, attemptId) {
  const q = await db.query(
    `
    SELECT
      qb.question_id,
      qb.question_type AS type,
      qb.difficulty,
      qb.prompt,
      eq.points,

      ans.selected_choice_id,
      ans.answer_text,

      COALESCE(
        json_agg(
          json_build_object(
            'choice_id', qc.choice_id,
            'choice_label', qc.choice_label,
            'choice_text', qc.choice_text
          )
          ORDER BY qc.choice_label
        ) FILTER (WHERE qc.choice_id IS NOT NULL),
        '[]'::json
      ) AS choices

    FROM exam_attempt att
    JOIN exam e ON e.exam_id = att.exam_id
    JOIN exam_question eq ON eq.exam_id = e.exam_id
    JOIN question_bank qb ON qb.question_id = eq.question_id
    LEFT JOIN question_choice qc ON qc.question_id = qb.question_id
    LEFT JOIN exam_answer ans
      ON ans.attempt_id = att.attempt_id
     AND ans.question_id = qb.question_id

    WHERE att.attempt_id = $1
    GROUP BY
      qb.question_id, qb.question_type, qb.difficulty, qb.prompt,
      eq.points, eq.display_order,
      ans.selected_choice_id, ans.answer_text

    ORDER BY COALESCE(eq.display_order, qb.question_id)
    `,
    [attemptId]
  );

  return q.rows;
}

/**
 * Finalize attempt (submit) + autograde MCQ/TF.
 * Returns { total_score, results: [...] }
 */
async function finalizeAttempt(attemptId) {
  // Lock attempt row to avoid double-submit races
  const attemptQ = await db.query(
    `
    SELECT ea.*, e.duration_minutes, e.end_at
    FROM exam_attempt ea
    JOIN exam e ON e.exam_id = ea.exam_id
    WHERE ea.attempt_id = $1
    FOR UPDATE
    `,
    [attemptId]
  );

  const attempt = attemptQ.rows[0];
  if (!attempt) throw new Error("Attempt not found");

  // If already submitted/graded, just return current score
  const st = String(attempt.status || "").toLowerCase();
  if (st === "submitted" || st === "graded") {
    return { total_score: Number(attempt.score || 0), results: [] };
  }

  // Gather question keys, correct answers, and points
  const q = await db.query(
    `
    SELECT
      q.question_id,
      q.type,
      q.prompt,
      q.correct_answer_text,
      eq.points
    FROM exam_question eq
    JOIN question q ON q.question_id = eq.question_id
    WHERE eq.exam_id = $1
    ORDER BY eq.order_index NULLS LAST, q.question_id
    `,
    [attempt.exam_id]
  );

  const questions = q.rows;

  // Load student's answers
  const a = await db.query(
    `
    SELECT question_id, selected_choice_id, answer_text
    FROM exam_attempt_answer
    WHERE attempt_id = $1
    `,
    [attemptId]
  );

  const ansByQ = a.rows.reduce((acc, r) => {
    acc[r.question_id] = r;
    return acc;
  }, {});

  let totalScore = 0;
  const results = [];

  // Grade
  for (const qu of questions) {
    const type = String(qu.type || "").toLowerCase();
    const points = Number(qu.points || 0);
    const studentAns = ansByQ[qu.question_id] || null;

    if (type === "multiple_choice") {
      let isCorrect = false;

      if (studentAns?.selected_choice_id) {
        const c = await db.query(
          `
          SELECT is_correct
          FROM question_choice
          WHERE choice_id = $1 AND question_id = $2
          `,
          [studentAns.selected_choice_id, qu.question_id]
        );
        isCorrect = !!c.rows[0]?.is_correct;
      }

      const pointsAwarded = isCorrect ? points : 0;
      totalScore += pointsAwarded;

      await db.query(
        `
        INSERT INTO exam_attempt_answer(attempt_id, question_id, selected_choice_id, answer_text, is_correct, points_awarded)
        VALUES ($1,$2,$3,$4,$5,$6)
        ON CONFLICT (attempt_id, question_id)
        DO UPDATE SET
          selected_choice_id = EXCLUDED.selected_choice_id,
          answer_text = EXCLUDED.answer_text,
          is_correct = EXCLUDED.is_correct,
          points_awarded = EXCLUDED.points_awarded
        `,
        [
          attemptId,
          qu.question_id,
          studentAns?.selected_choice_id ?? null,
          studentAns?.answer_text ?? null,
          isCorrect,
          pointsAwarded,
        ]
      );

      results.push({
        question_id: qu.question_id,
        type: type,
        prompt: qu.prompt,
        points,
        status: isCorrect ? "correct" : "incorrect",
      });
    } else if (type === "true_false") {
      const correct = String(qu.correct_answer_text || "")
        .trim()
        .toLowerCase(); // "true"/"false"
      const given = String(studentAns?.answer_text || "")
        .trim()
        .toLowerCase();

      const isCorrect = correct && given && correct === given;
      const pointsAwarded = isCorrect ? points : 0;
      totalScore += pointsAwarded;

      await db.query(
        `
        INSERT INTO exam_attempt_answer(attempt_id, question_id, selected_choice_id, answer_text, is_correct, points_awarded)
        VALUES ($1,$2,$3,$4,$5,$6)
        ON CONFLICT (attempt_id, question_id)
        DO UPDATE SET
          selected_choice_id = EXCLUDED.selected_choice_id,
          answer_text = EXCLUDED.answer_text,
          is_correct = EXCLUDED.is_correct,
          points_awarded = EXCLUDED.points_awarded
        `,
        [
          attemptId,
          qu.question_id,
          null,
          studentAns?.answer_text ?? null,
          isCorrect,
          pointsAwarded,
        ]
      );

      results.push({
        question_id: qu.question_id,
        type: type,
        prompt: qu.prompt,
        points,
        status: isCorrect ? "correct" : "incorrect",
      });
    } else {
      // descriptive: pending professor review
      await db.query(
        `
        INSERT INTO exam_attempt_answer(attempt_id, question_id, selected_choice_id, answer_text, is_correct, points_awarded)
        VALUES ($1,$2,$3,$4,$5,$6)
        ON CONFLICT (attempt_id, question_id)
        DO UPDATE SET
          selected_choice_id = EXCLUDED.selected_choice_id,
          answer_text = EXCLUDED.answer_text
        `,
        [
          attemptId,
          qu.question_id,
          null,
          studentAns?.answer_text ?? null,
          null,
          null,
        ]
      );

      results.push({
        question_id: qu.question_id,
        type: type,
        prompt: qu.prompt,
        points,
        status: "pending",
      });
    }
  }

  // Mark attempt submitted
  await db.query(
    `
    UPDATE exam_attempt
    SET status = 'submitted',
        submitted_at = NOW(),
        score = $2
    WHERE attempt_id = $1
    `,
    [attemptId, totalScore]
  );

  return { total_score: totalScore, results };
}

// -------------------------
// Routes
// -------------------------

/**
 * GET /student/exams
 * Lists all exams for the student's enrolled sections.
 * NOTE: We DO NOT filter by exam.status at all.
 */
router.get("/", authenticate, async (req, res) => {
  if (!requireStudent(req, res)) return;

  try {
    const studentId = req.user.id;

    const q = await db.query(
      `
      SELECT
        e.exam_id,
        e.title,
        e.description,
        e.start_at,
        e.end_at,
        e.duration_minutes,

        cs.section_id,
        cs.semester,
        c.course_id,
        c.title AS course_title,

        a.attempt_id,
        a.status AS attempt_status,
        a.started_at,
        a.submitted_at,
        a.score
      FROM enrollment enr
      JOIN coursesection cs ON cs.section_id = enr.section_id
      JOIN course c ON c.course_id = cs.course_id
      JOIN exam e ON e.section_id = cs.section_id

      LEFT JOIN LATERAL (
        SELECT *
        FROM exam_attempt ea
        WHERE ea.exam_id = e.exam_id AND ea.student_id = enr.student_id
        ORDER BY ea.started_at DESC NULLS LAST, ea.attempt_id DESC
        LIMIT 1
      ) a ON true

      WHERE enr.student_id = $1
        AND enr.status = 'Active'
      ORDER BY e.start_at NULLS LAST, e.end_at NULLS LAST, e.exam_id DESC
      `,
      [studentId]
    );

    const now = new Date();

    const exams = q.rows.map((x) => {
      const category = computeCategory(x.start_at, x.end_at, now);
      return {
        exam_id: x.exam_id,
        title: x.title,
        description: x.description,
        start_at: x.start_at,
        end_at: x.end_at,
        duration_minutes: x.duration_minutes,

        section_id: x.section_id,
        semester: x.semester,
        course_id: x.course_id,
        course_title: x.course_title,

        attempt_id: x.attempt_id,
        attempt_status: x.attempt_status,
        started_at: x.started_at,
        submitted_at: x.submitted_at,
        score: x.score,

        // helpful for UI (still based only on time)
        category,
      };
    });

    res.json({ exams });
  } catch (err) {
    console.error("student exams list error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

/**
 * POST /student/exams/:examId/start
 * - If upcoming: 403
 * - If past: 403
 * - If available: create/resume attempt
 * - If time expired during attempt: auto-submit and return mode submitted
 */

router.post("/:examId/start", authenticate, async (req, res) => {
  const examId = Number(req.params.examId);

  // 1) Must be published + student must be enrolled in that section
  const ex = await db.query(
    `
  SELECT
    e.*,
    cs.section_id,
    cs.semester,
    c.title AS course_title
  FROM exam e
  JOIN coursesection cs ON cs.section_id = e.section_id
  JOIN course c ON c.course_id = cs.course_id
  JOIN enrollment en ON en.section_id = cs.section_id
  WHERE e.exam_id = $1
    AND en.student_id = $2
  `,
    [examId, req.user.id]
  );

  if (!ex.rows.length) return res.status(404).json({ error: "Exam not found" });
  const exam = ex.rows[0];

  if (exam.status !== "published") {
    return res.status(403).json({ error: "Exam is not available" });
  }

  // ✅ enforce start/end (using DB time comparisons reliably)
  const timeCheck = await db.query(
    `
  SELECT 1
  FROM exam
  WHERE exam_id = $1
    AND (start_at IS NULL OR start_at <= now())
    AND (end_at IS NULL OR end_at >= now())
  `,
    [examId]
  );

  if (!timeCheck.rows.length) {
    return res.status(403).json({ error: "Exam is not currently available" });
  }

  const now = new Date();
  if (exam.start_at && now < new Date(exam.start_at)) {
    return res.status(403).json({ error: "Exam has not started yet" });
  }
  if (exam.end_at && now > new Date(exam.end_at)) {
    return res.status(403).json({ error: "Exam has ended" });
  }

  // 2) Create or reuse attempt
  let att = await db.query(
    `SELECT * FROM exam_attempt WHERE exam_id=$1 AND student_id=$2`,
    [examId, req.user.id]
  );

  let attempt = att.rows[0];

  if (!attempt) {
    const ins = await db.query(
      `
      INSERT INTO exam_attempt (exam_id, student_id, status)
      VALUES ($1,$2,'in_progress')
      RETURNING *
      `,
      [examId, req.user.id]
    );
    attempt = ins.rows[0];
  }

  // if already submitted/graded
  if (attempt.status === "submitted" || attempt.status === "graded") {
    return res.json({
      mode: "submitted",
      exam: { exam_id: exam.exam_id, title: exam.title },
      message: "You already submitted this exam.",
    });
  }

  // 3) Remaining time (duration-based)
  const startedAt = new Date(attempt.started_at);
  const durationSeconds = Number(exam.duration_minutes) * 60;
  const elapsed = Math.floor((Date.now() - startedAt.getTime()) / 1000);
  let remaining = Math.max(0, durationSeconds - elapsed);

  // also respect end_at if exists
  if (exam.end_at) {
    const endAt = new Date(exam.end_at);
    const remainingToEnd = Math.floor((endAt.getTime() - Date.now()) / 1000);
    remaining = Math.max(0, Math.min(remaining, remainingToEnd));
  }

  if (remaining <= 0) {
    return res.status(403).json({ error: "Time is up" });
  }

  const questions = await loadAttemptQuestions(db, attempt.attempt_id);

  res.json({
    mode: "active",
    exam: {
      exam_id: exam.exam_id,
      title: exam.title,
      duration_minutes: exam.duration_minutes,
      end_at: exam.end_at,
    },
    attempt,
    remaining_seconds: remaining,
    questions,
  });
});

/**
 * PUT /student/exams/attempts/:attemptId/answer
 * body: { question_id, selected_choice_id, answer_text }
 * - Reject if attempt not in_progress or time expired (auto-submits)
 */
// PUT /student/exams/attempts/:attemptId/answer
router.put("/attempts/:attemptId/answer", authenticate, async (req, res) => {
  const attemptId = Number(req.params.attemptId);
  const { question_id, selected_choice_id, answer_text } = req.body || {};

  if (!question_id)
    return res.status(400).json({ error: "question_id is required" });

  // verify attempt belongs to this student and still in progress
  const own = await db.query(
    `SELECT * FROM exam_attempt WHERE attempt_id=$1 AND student_id=$2`,
    [attemptId, req.user.id]
  );
  if (!own.rows.length)
    return res.status(404).json({ error: "Attempt not found" });
  if (own.rows[0].status !== "in_progress")
    return res.status(400).json({ error: "Attempt is not active" });

  await db.query(
    `
    INSERT INTO exam_answer (attempt_id, question_id, selected_choice_id, answer_text)
    VALUES ($1,$2,$3,$4)
    ON CONFLICT (attempt_id, question_id)
    DO UPDATE SET
      selected_choice_id = EXCLUDED.selected_choice_id,
      answer_text = EXCLUDED.answer_text
    `,
    [attemptId, question_id, selected_choice_id ?? null, answer_text ?? null]
  );

  res.json({ success: true });
});

/**
 * POST /student/exams/attempts/:attemptId/submit
 * - finalizes attempt + auto-grades MCQ/TF
 */
// POST /student/exams/attempts/:attemptId/submit
router.post("/attempts/:attemptId/submit", authenticate, async (req, res) => {
  const attemptId = Number(req.params.attemptId);

  const own = await db.query(
    `SELECT * FROM exam_attempt WHERE attempt_id=$1 AND student_id=$2`,
    [attemptId, req.user.id]
  );
  if (!own.rows.length)
    return res.status(404).json({ error: "Attempt not found" });

  const attempt = own.rows[0];
  if (attempt.status !== "in_progress") {
    return res.status(400).json({ error: "Attempt already submitted" });
  }

  // Load questions + student answers + correct info
  const rows = await db.query(
    `
    SELECT
      qb.question_id,
      qb.question_type AS type,
      qb.difficulty,
      qb.prompt,
      qb.correct_answer,
      eq.points,
      ans.selected_choice_id,
      ans.answer_text,

      -- correct MCQ choice (if any)
      (SELECT qc2.choice_id
       FROM question_choice qc2
       WHERE qc2.question_id = qb.question_id AND qc2.is_correct = true
       LIMIT 1
      ) AS correct_choice_id

    FROM exam_attempt att
    JOIN exam e ON e.exam_id = att.exam_id
    JOIN exam_question eq ON eq.exam_id = e.exam_id
    JOIN question_bank qb ON qb.question_id = eq.question_id
    LEFT JOIN exam_answer ans
      ON ans.attempt_id = att.attempt_id
     AND ans.question_id = qb.question_id
    WHERE att.attempt_id = $1
    `,
    [attemptId]
  );

  let total = 0;
  const results = [];

  for (const q of rows.rows) {
    let isCorrect = null;
    let pointsAwarded = null;
    const pts = Number(q.points);

    if (q.type === "multiple_choice") {
      if (q.selected_choice_id != null && q.correct_choice_id != null) {
        isCorrect =
          Number(q.selected_choice_id) === Number(q.correct_choice_id);
        pointsAwarded = isCorrect ? pts : 0;
      }
    } else if (q.type === "true_false") {
      const studentVal = String(q.answer_text || "").toLowerCase();
      const correctVal = String(q.correct_answer || "").toLowerCase();
      if (studentVal === "true" || studentVal === "false") {
        isCorrect = studentVal === correctVal;
        pointsAwarded = isCorrect ? pts : 0;
      }
    } else {
      // descriptive: pending manual grading
      isCorrect = null;
      pointsAwarded = null;
    }

    // update exam_answer grading fields for autograded types
    await db.query(
      `
      INSERT INTO exam_answer (attempt_id, question_id, selected_choice_id, answer_text, is_correct, points_awarded)
      VALUES ($1,$2,$3,$4,$5,$6)
      ON CONFLICT (attempt_id, question_id)
      DO UPDATE SET
        selected_choice_id = EXCLUDED.selected_choice_id,
        answer_text = EXCLUDED.answer_text,
        is_correct = EXCLUDED.is_correct,
        points_awarded = EXCLUDED.points_awarded
      `,
      [
        attemptId,
        q.question_id,
        q.selected_choice_id ?? null,
        q.answer_text ?? null,
        isCorrect,
        pointsAwarded,
      ]
    );

    if (pointsAwarded != null) total += Number(pointsAwarded);

    const status =
      pointsAwarded == null
        ? "pending_review"
        : pointsAwarded > 0
        ? "correct"
        : "wrong";

    results.push({
      status,
      type: q.type,
      points: pts,
      prompt: q.prompt,
    });
  }

  await db.query(
    `
    UPDATE exam_attempt
    SET status='submitted', submitted_at=now(), score=$2
    WHERE attempt_id=$1
    `,
    [attemptId, total]
  );

  res.json({ total_score: total, results });
});

// GET /student/exams/:examId/result
router.get("/:examId/result", authenticate, async (req, res) => {
  if (!requireStudent(req, res)) return;

  const examId = Number(req.params.examId);
  if (!examId) return res.status(400).json({ error: "Invalid exam id" });

  try {
    // verify student enrolled + exam exists
    const exam = await getExamForStudent(examId, req.user.id);
    if (!exam) return res.status(404).json({ error: "Exam not found" });

    // get attempt (latest)
    const attQ = await db.query(
      `
      SELECT *
      FROM exam_attempt
      WHERE exam_id = $1 AND student_id = $2
      ORDER BY started_at DESC NULLS LAST, attempt_id DESC
      LIMIT 1
      `,
      [examId, req.user.id]
    );

    const attempt = attQ.rows[0];
    if (!attempt) return res.status(404).json({ error: "No attempt found" });

    // only allow if submitted/graded
    const st = String(attempt.status || "").toLowerCase();
    if (st !== "submitted" && st !== "graded") {
      return res.status(400).json({ error: "Exam not submitted yet" });
    }

    // get answers + grading info
    const ansQ = await db.query(
      `
      SELECT
        qb.question_id,
        qb.question_type AS type,
        qb.prompt,
        eq.points,
        ea.is_correct,
        ea.points_awarded
      FROM exam_question eq
      JOIN question_bank qb ON qb.question_id = eq.question_id
      LEFT JOIN exam_answer ea
        ON ea.question_id = qb.question_id
       AND ea.attempt_id = $1
      WHERE eq.exam_id = $2
      ORDER BY COALESCE(eq.display_order, qb.question_id)
      `,
      [attempt.attempt_id, examId]
    );

    res.json({
      exam: {
        exam_id: exam.exam_id,
        title: exam.title,
        course_title: exam.course_title,
        section_id: exam.section_id,
        semester: exam.semester,
      },
      attempt: {
        attempt_id: attempt.attempt_id,
        status: attempt.status,
        score: attempt.score,
        started_at: attempt.started_at,
        submitted_at: attempt.submitted_at,
      },
      results: ansQ.rows,
    });
  } catch (err) {
    console.error("GET /student/exams/:examId/result error:", err);
    res.status(500).json({ error: "Server error", details: err.message });
  }
});

module.exports = router;