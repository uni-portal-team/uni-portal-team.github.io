// const express = require("express");
// const router = express.Router();

// const db = require("../db");
// const { authenticate, authorize } = require("../middleware/authMiddleware");

// // This is a STUDENT-facing API for the newer Exam module (question_bank/exam_question/exam_answer).

// function nowISO() {
//   return new Date().toISOString();
// }

// // -----------------------------
// // GET exam for student (questions + choices)
// // GET /student2/exams/:examId
// // -----------------------------
// router.get("/:examId", authenticate, authorize(["student"]), async (req, res) => {
//   const studentId = req.user.id;
//   const examId = Number(req.params.examId);
//   if (!examId) return res.status(400).json({ error: "Invalid exam id" });

//   try {
//     // Exam must exist and be published
//     const examQ = await db.query(
//       `
//       SELECT e.exam_id, e.title, e.description, e.section_id, e.duration_minutes, e.start_at, e.end_at, e.randomize_questions, e.status,
//              c.title AS course_title
//       FROM exam e
//       JOIN coursesection cs ON cs.section_id = e.section_id
//       JOIN course c ON c.course_id = cs.course_id
//       WHERE e.exam_id = $1
//       `,
//       [examId]
//     );
//     if (!examQ.rows.length) return res.status(404).json({ error: "Exam not found" });
//     const exam = examQ.rows[0];
//     if (exam.status !== "published") {
//       return res.status(403).json({ error: "Exam is not available" });
//     }

//     // Must be enrolled in the section
//     const enrolled = await db.query(
//       `SELECT 1 FROM enrollment WHERE student_id=$1 AND section_id=$2 AND status='Active'`,
//       [studentId, exam.section_id]
//     );
//     if (!enrolled.rows.length) return res.status(403).json({ error: "Not enrolled in this section" });

//     const qs = await db.query(
//       `
//       SELECT
//         eq.points,
//         eq.display_order,
//         qb.question_id,
//         qb.question_type AS question_type,
//         qb.difficulty,
//         qb.prompt,
//         COALESCE(
//           json_agg(
//             json_build_object(
//               'choice_id', qc.choice_id,
//               'choice_label', qc.choice_label,
//               'choice_text', qc.choice_text
//             )
//             ORDER BY qc.choice_label
//           ) FILTER (WHERE qc.choice_id IS NOT NULL),
//           '[]'::json
//         ) AS choices
//       FROM exam_question eq
//       JOIN question_bank qb ON qb.question_id = eq.question_id
//       LEFT JOIN question_choice qc ON qc.question_id = qb.question_id
//       WHERE eq.exam_id = $1
//       GROUP BY eq.points, eq.display_order, qb.question_id
//       ORDER BY COALESCE(eq.display_order, 999999), qb.question_id
//       `,
//       [examId]
//     );

//     // Get latest attempt (if any)
//     const att = await db.query(
//       `
//       SELECT attempt_id, status, started_at, submitted_at, score
//       FROM exam_attempt
//       WHERE exam_id=$1 AND student_id=$2
//       ORDER BY started_at DESC NULLS LAST, attempt_id DESC
//       LIMIT 1
//       `,
//       [examId, studentId]
//     );
//     const attempt = att.rows[0] || null;

//     // Saved answers for that attempt
//     let answers = [];
//     if (attempt?.attempt_id) {
//       const ansQ = await db.query(
//         `
//         SELECT question_id, selected_choice_id, answer_text
//         FROM exam_answer
//         WHERE attempt_id = $1
//         `,
//         [attempt.attempt_id]
//       );
//       answers = ansQ.rows;
//     }

//     res.json({ exam, questions: qs.rows, attempt, answers });
//   } catch (err) {
//     console.error("student2 get exam error:", err);
//     res.status(500).json({ error: "Server error", details: err.message });
//   }
// });

// // -----------------------------
// // Start (or resume) an attempt (ONLY ONCE)
// // POST /student2/exams/:examId/start
// // -----------------------------
// router.post("/:examId/start", authenticate, authorize(["student"]), async (req, res) => {
//   const studentId = req.user.id;
//   const examId = Number(req.params.examId);
//   if (!examId) return res.status(400).json({ error: "Invalid exam id" });

//   try {
//     const examQ = await db.query(
//       `SELECT exam_id, section_id, duration_minutes, status FROM exam WHERE exam_id=$1`,
//       [examId]
//     );
//     if (!examQ.rows.length) return res.status(404).json({ error: "Exam not found" });
//     const exam = examQ.rows[0];
//     if (exam.status !== "published") {
//       return res.status(403).json({ error: "Exam is not available" });
//     }

//     const enrolled = await db.query(
//       `SELECT 1 FROM enrollment WHERE student_id=$1 AND section_id=$2 AND status='Active'`,
//       [studentId, exam.section_id]
//     );
//     if (!enrolled.rows.length) return res.status(403).json({ error: "Not enrolled in this section" });

//     // Check any existing attempt
//     const existing = await db.query(
//       `
//       SELECT attempt_id, status, started_at
//       FROM exam_attempt
//       WHERE exam_id=$1 AND student_id=$2
//       ORDER BY started_at DESC NULLS LAST, attempt_id DESC
//       LIMIT 1
//       `,
//       [examId, studentId]
//     );
//     const last = existing.rows[0] || null;

//     if (last && (last.status === "submitted" || last.status === "graded")) {
//       return res.status(409).json({ error: "You can take this exam only once" });
//     }

//     if (last && last.status === "in_progress") {
//       return res.json({ attempt_id: last.attempt_id, status: last.status });
//     }

//     const ins = await db.query(
//       `
//       INSERT INTO exam_attempt(exam_id, student_id, started_at, status)
//       VALUES ($1,$2,NOW(),'in_progress')
//       RETURNING attempt_id, status, started_at
//       `,
//       [examId, studentId]
//     );

//     res.status(201).json(ins.rows[0]);
//   } catch (err) {
//     console.error("student2 start error:", err);
//     res.status(500).json({ error: "Server error", details: err.message });
//   }
// });

// // -----------------------------
// // Save an answer
// // PUT /student2/exams/attempts/:attemptId/answer
// // body: { question_id, selected_choice_id?, answer_text? }
// // -----------------------------
// router.put(
//   "/attempts/:attemptId/answer",
//   authenticate,
//   authorize(["student"]),
//   async (req, res) => {
//     const studentId = req.user.id;
//     const attemptId = Number(req.params.attemptId);
//     const question_id = Number(req.body?.question_id);
//     const selected_choice_id = req.body?.selected_choice_id
//       ? Number(req.body.selected_choice_id)
//       : null;
//     const answer_text = req.body?.answer_text != null ? String(req.body.answer_text) : null;

//     if (!attemptId || !question_id) {
//       return res.status(400).json({ error: "attemptId and question_id required" });
//     }

//     try {
//       const own = await db.query(
//         `
//         SELECT ea.attempt_id, ea.status, ea.exam_id
//         FROM exam_attempt ea
//         WHERE ea.attempt_id=$1 AND ea.student_id=$2
//         `,
//         [attemptId, studentId]
//       );
//       if (!own.rows.length) return res.status(404).json({ error: "Attempt not found" });
//       if (own.rows[0].status !== "in_progress") {
//         return res.status(409).json({ error: "Attempt is not editable" });
//       }

//       // Upsert
//       await db.query(
//         `
//         INSERT INTO exam_answer(attempt_id, question_id, selected_choice_id, answer_text)
//         VALUES ($1,$2,$3,$4)
//         ON CONFLICT (attempt_id, question_id)
//         DO UPDATE SET selected_choice_id=EXCLUDED.selected_choice_id,
//                       answer_text=EXCLUDED.answer_text
//         `,
//         [attemptId, question_id, selected_choice_id, answer_text]
//       );

//       res.json({ success: true });
//     } catch (err) {
//       console.error("student2 save answer error:", err);
//       res.status(500).json({ error: "Server error", details: err.message });
//     }
//   }
// );

// // -----------------------------
// // Submit (auto-grade objective questions)
// // POST /student2/exams/attempts/:attemptId/submit
// // -----------------------------
// router.post(
//   "/attempts/:attemptId/submit",
//   authenticate,
//   authorize(["student"]),
//   async (req, res) => {
//     const studentId = req.user.id;
//     const attemptId = Number(req.params.attemptId);
//     if (!attemptId) return res.status(400).json({ error: "Invalid attempt id" });

//     try {
//       const own = await db.query(
//         `
//         SELECT ea.attempt_id, ea.exam_id, ea.status
//         FROM exam_attempt ea
//         WHERE ea.attempt_id=$1 AND ea.student_id=$2
//         `,
//         [attemptId, studentId]
//       );
//       if (!own.rows.length) return res.status(404).json({ error: "Attempt not found" });
//       if (own.rows[0].status !== "in_progress") {
//         return res.status(409).json({ error: "Attempt is not submittable" });
//       }

//       const examId = own.rows[0].exam_id;

//       // Collect answers with question types + points
//       const q = await db.query(
//         `
//         SELECT
//           qb.question_id,
//           qb.question_type,
//           qb.correct_answer,
//           eq.points,
//           ans.selected_choice_id,
//           ans.answer_text,
//           qc.is_correct AS selected_is_correct,
//           qc.choice_label AS selected_label
//         FROM exam_question eq
//         JOIN question_bank qb ON qb.question_id = eq.question_id
//         LEFT JOIN exam_answer ans
//           ON ans.attempt_id = $1 AND ans.question_id = qb.question_id
//         LEFT JOIN question_choice qc
//           ON qc.choice_id = ans.selected_choice_id
//         WHERE eq.exam_id = $2
//         ORDER BY COALESCE(eq.display_order, 999999), qb.question_id
//         `,
//         [attemptId, examId]
//       );

//       let total = 0;
//       for (const row of q.rows) {
//         const pts = Number(row.points || 0);
//         let awarded = 0;
//         let isCorrect = null;

//         if (row.question_type === "multiple_choice") {
//           isCorrect = row.selected_is_correct === true;
//           awarded = isCorrect ? pts : 0;
//         } else if (row.question_type === "true_false") {
//           const expected = String(row.correct_answer || "").toLowerCase();
//           const got = row.answer_text != null ? String(row.answer_text).toLowerCase() : (row.selected_label ? String(row.selected_label).toLowerCase() : "");
//           isCorrect = expected && got ? expected === got : null;
//           awarded = isCorrect ? pts : 0;
//         } else {
//           // descriptive: no auto-grade
//           isCorrect = null;
//           awarded = 0;
//         }

//         total += awarded;

//         // Persist auto-grade for objective types only
//         await db.query(
//           `
//           UPDATE exam_answer
//           SET is_correct = $3,
//               points_awarded = $4,
//               graded_at = NOW()
//           WHERE attempt_id=$1 AND question_id=$2
//           `,
//           [attemptId, row.question_id, isCorrect, awarded]
//         );
//       }

//       const upd = await db.query(
//         `
//         UPDATE exam_attempt
//         SET status='submitted', submitted_at=NOW(), score=$2
//         WHERE attempt_id=$1
//         RETURNING attempt_id, exam_id, status, submitted_at, score
//         `,
//         [attemptId, total]
//       );

//       res.json(upd.rows[0]);
//     } catch (err) {
//       console.error("student2 submit error:", err);
//       res.status(500).json({ error: "Server error", details: err.message });
//     }
//   }
// );

// module.exports = router;

const express = require("express");
const router = express.Router();

const db = require("../db");
const { authenticate, authorize } = require("../middleware/authMiddleware");

// =====================================================
// Helpers
// =====================================================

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
 * Confirm exam exists + published + student enrolled.
 * Returns exam row or null.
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
      e.randomize_questions,
      e.status,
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
 * Questions + choices + saved answers for attempt.
 * (Single payload for UI rendering.)
 */
async function loadAttemptQuestions(attemptId) {
  const q = await db.query(
    `
    SELECT
      qb.question_id,
      qb.question_type AS question_type,
      qb.difficulty,
      qb.prompt,
      eq.points,
      eq.display_order,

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
    ORDER BY COALESCE(eq.display_order, 999999), qb.question_id
    `,
    [attemptId]
  );

  return q.rows;
}

/**
 * Finalize attempt (submit) + auto-grade MCQ/TF.
 * Uses FOR UPDATE lock to avoid double submits.
 */
async function finalizeAttempt(attemptId) {
  await db.query("BEGIN");
  try {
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

    const st = String(attempt.status || "").toLowerCase();
    if (st === "submitted" || st === "graded") {
      await db.query("COMMIT");
      return { total_score: Number(attempt.score || 0), results: [], attempt };
    }

    // Pull questions
    const q = await db.query(
      `
      SELECT
        qb.question_id,
        qb.question_type,
        qb.prompt,
        qb.correct_answer,
        eq.points
      FROM exam_question eq
      JOIN question_bank qb ON qb.question_id = eq.question_id
      WHERE eq.exam_id = $1
      ORDER BY COALESCE(eq.display_order, 999999), qb.question_id
      `,
      [attempt.exam_id]
    );

    // Pull student answers
    const a = await db.query(
      `
      SELECT question_id, selected_choice_id, answer_text
      FROM exam_answer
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

    for (const qu of q.rows) {
      const type = String(qu.question_type || "").toLowerCase();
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
          INSERT INTO exam_answer(attempt_id, question_id, selected_choice_id, answer_text, is_correct, points_awarded, graded_at)
          VALUES ($1,$2,$3,$4,$5,$6,NOW())
          ON CONFLICT (attempt_id, question_id)
          DO UPDATE SET
            selected_choice_id = EXCLUDED.selected_choice_id,
            answer_text = EXCLUDED.answer_text,
            is_correct = EXCLUDED.is_correct,
            points_awarded = EXCLUDED.points_awarded,
            graded_at = EXCLUDED.graded_at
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
          type,
          points,
          status: isCorrect ? "correct" : "incorrect",
        });
      } else if (type === "true_false") {
        const correct = String(qu.correct_answer || "").trim().toLowerCase(); // "true"/"false"
        const given = String(studentAns?.answer_text || "").trim().toLowerCase();

        const isCorrect = correct && given ? correct === given : false;
        const pointsAwarded = isCorrect ? points : 0;
        totalScore += pointsAwarded;

        await db.query(
          `
          INSERT INTO exam_answer(attempt_id, question_id, selected_choice_id, answer_text, is_correct, points_awarded, graded_at)
          VALUES ($1,$2,$3,$4,$5,$6,NOW())
          ON CONFLICT (attempt_id, question_id)
          DO UPDATE SET
            selected_choice_id = EXCLUDED.selected_choice_id,
            answer_text = EXCLUDED.answer_text,
            is_correct = EXCLUDED.is_correct,
            points_awarded = EXCLUDED.points_awarded,
            graded_at = EXCLUDED.graded_at
          `,
          [attemptId, qu.question_id, null, studentAns?.answer_text ?? null, isCorrect, pointsAwarded]
        );

        results.push({
          question_id: qu.question_id,
          type,
          points,
          status: isCorrect ? "correct" : "incorrect",
        });
      } else {
        // descriptive: pending manual grading
        await db.query(
          `
          INSERT INTO exam_answer(attempt_id, question_id, selected_choice_id, answer_text, is_correct, points_awarded)
          VALUES ($1,$2,$3,$4,$5,$6)
          ON CONFLICT (attempt_id, question_id)
          DO UPDATE SET
            selected_choice_id = EXCLUDED.selected_choice_id,
            answer_text = EXCLUDED.answer_text
          `,
          [attemptId, qu.question_id, null, studentAns?.answer_text ?? null, null, null]
        );

        results.push({
          question_id: qu.question_id,
          type,
          points,
          status: "pending",
        });
      }
    }

    const upd = await db.query(
      `
      UPDATE exam_attempt
      SET status='submitted', submitted_at=NOW(), score=$2
      WHERE attempt_id=$1
      RETURNING *
      `,
      [attemptId, totalScore]
    );

    await db.query("COMMIT");
    return { total_score: totalScore, results, attempt: upd.rows[0] };
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  }
}

// =====================================================
// Routes
// =====================================================

/**
 * GET /student2/exams/:examId
 * Returns exam + questions + attempt + answers
 * Also returns remaining_seconds if active.
 * If time expired and in_progress => auto-submits.
 */
router.get("/:examId", authenticate, authorize(["student"]), async (req, res) => {
  const studentId = req.user.id;
  const examId = Number(req.params.examId);
  if (!examId) return res.status(400).json({ error: "Invalid exam id" });

  try {
    const exam = await getExamForStudent(examId, studentId);
    if (!exam) return res.status(404).json({ error: "Exam not found" });

    if (exam.status !== "published") {
      return res.status(403).json({ error: "Exam is not available" });
    }

    const attempt = await getLatestAttempt(examId, studentId);

    let remaining_seconds = null;
    let mode = "idle";

    if (attempt) {
      const st = String(attempt.status || "").toLowerCase();

      if (st === "in_progress") {
        remaining_seconds = remainingSeconds(attempt.started_at, exam.duration_minutes, exam.end_at);
        if (remaining_seconds <= 0) {
          const fin = await finalizeAttempt(attempt.attempt_id);
          return res.json({
            mode: "submitted",
            exam,
            attempt: {
              attempt_id: fin.attempt.attempt_id,
              status: fin.attempt.status,
              started_at: fin.attempt.started_at,
              submitted_at: fin.attempt.submitted_at,
              score: fin.attempt.score,
            },
            questions: [],
            answers: [],
            remaining_seconds: 0,
            score: fin.total_score,
            total_score: fin.total_score,
            results: fin.results,
            category: computeCategory(exam.start_at, exam.end_at, new Date()),
          });
        }
        mode = "active";
      } else if (st === "submitted" || st === "graded") {
        mode = "submitted";
      }
    }

    // Questions (base)
    const qs = await db.query(
      `
      SELECT
        eq.points,
        eq.display_order,
        qb.question_id,
        qb.question_type AS question_type,
        qb.difficulty,
        qb.prompt,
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
      FROM exam_question eq
      JOIN question_bank qb ON qb.question_id = eq.question_id
      LEFT JOIN question_choice qc ON qc.question_id = qb.question_id
      WHERE eq.exam_id = $1
      GROUP BY eq.points, eq.display_order, qb.question_id
      ORDER BY COALESCE(eq.display_order, 999999), qb.question_id
      `,
      [examId]
    );

    // Answers for latest attempt
    let answers = [];
    if (attempt?.attempt_id) {
      const ansQ = await db.query(
        `
        SELECT question_id, selected_choice_id, answer_text
        FROM exam_answer
        WHERE attempt_id = $1
        `,
        [attempt.attempt_id]
      );
      answers = ansQ.rows;
    }

    res.json({
      mode,
      exam,
      questions: qs.rows,
      attempt: attempt
        ? {
            attempt_id: attempt.attempt_id,
            status: attempt.status,
            started_at: attempt.started_at,
            submitted_at: attempt.submitted_at,
            score: attempt.score,
          }
        : null,
      answers,
      remaining_seconds,
      category: computeCategory(exam.start_at, exam.end_at, new Date()),
    });
  } catch (err) {
    console.error("studentExamsV2 GET exam error:", err);
    res.status(500).json({ error: "Server error", details: err.message });
  }
});

/**
 * POST /student2/exams/:examId/start
 * - Enforce published
 * - Enforce start/end window using DB now()
 * - Create/resume attempt
 * - Return remaining_seconds + questions (with saved answers embedded)
 * - If expired => auto-submit and return mode=submitted
 */
router.post("/:examId/start", authenticate, authorize(["student"]), async (req, res) => {
  const studentId = req.user.id;
  const examId = Number(req.params.examId);
  if (!examId) return res.status(400).json({ error: "Invalid exam id" });

  try {
    const exam = await getExamForStudent(examId, studentId);
    if (!exam) return res.status(404).json({ error: "Exam not found" });

    if (exam.status !== "published") {
      return res.status(403).json({ error: "Exam is not available" });
    }

    // DB authoritative check for time window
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

    // Find latest attempt
    let attempt = await getLatestAttempt(examId, studentId);

    // Already submitted?
    if (attempt && (attempt.status === "submitted" || attempt.status === "graded")) {
      return res.json({
        mode: "submitted",
        exam: { exam_id: exam.exam_id, title: exam.title },
        attempt: {
          attempt_id: attempt.attempt_id,
          status: attempt.status,
          score: attempt.score,
          started_at: attempt.started_at,
          submitted_at: attempt.submitted_at,
        },
        message: "You already submitted this exam.",
      });
    }

    // Resume in_progress
    if (attempt && attempt.status === "in_progress") {
      const remaining = remainingSeconds(attempt.started_at, exam.duration_minutes, exam.end_at);

      if (remaining <= 0) {
        const fin = await finalizeAttempt(attempt.attempt_id);
        return res.json({
          mode: "submitted",
          exam: { exam_id: exam.exam_id, title: exam.title },
          attempt: {
            attempt_id: fin.attempt.attempt_id,
            status: fin.attempt.status,
            score: fin.attempt.score,
            started_at: fin.attempt.started_at,
            submitted_at: fin.attempt.submitted_at,
          },
          remaining_seconds: 0,
          score: fin.total_score,
          total_score: fin.total_score,
          results: fin.results,
          message: "Time is up. Your exam was submitted automatically.",
        });
      }

      const questions = await loadAttemptQuestions(attempt.attempt_id);
      return res.json({
        mode: "active",
        exam: {
          exam_id: exam.exam_id,
          title: exam.title,
          duration_minutes: exam.duration_minutes,
          end_at: exam.end_at,
        },
        attempt: { attempt_id: attempt.attempt_id, status: attempt.status, started_at: attempt.started_at },
        remaining_seconds: remaining,
        questions,
      });
    }

    // Create new attempt
    const ins = await db.query(
      `
      INSERT INTO exam_attempt(exam_id, student_id, started_at, status)
      VALUES ($1,$2,NOW(),'in_progress')
      RETURNING *
      `,
      [examId, studentId]
    );
    attempt = ins.rows[0];

    const remaining = remainingSeconds(attempt.started_at, exam.duration_minutes, exam.end_at);
    if (remaining <= 0) {
      const fin = await finalizeAttempt(attempt.attempt_id);
      return res.json({
        mode: "submitted",
        exam: { exam_id: exam.exam_id, title: exam.title },
        attempt: {
          attempt_id: fin.attempt.attempt_id,
          status: fin.attempt.status,
          score: fin.attempt.score,
          started_at: fin.attempt.started_at,
          submitted_at: fin.attempt.submitted_at,
        },
        remaining_seconds: 0,
        score: fin.total_score,
        total_score: fin.total_score,
        results: fin.results,
        message: "Time is up. Your exam was submitted automatically.",
      });
    }

    const questions = await loadAttemptQuestions(attempt.attempt_id);

    res.status(201).json({
      mode: "active",
      exam: {
        exam_id: exam.exam_id,
        title: exam.title,
        duration_minutes: exam.duration_minutes,
        end_at: exam.end_at,
      },
      attempt: { attempt_id: attempt.attempt_id, status: attempt.status, started_at: attempt.started_at },
      remaining_seconds: remaining,
      questions,
    });
  } catch (err) {
    console.error("studentExamsV2 start error:", err);
    res.status(500).json({ error: "Server error", details: err.message });
  }
});

/**
 * PUT /student2/exams/attempts/:attemptId/answer
 * - Must be in_progress
 * - If time expired => auto-submit (returns 409 with mode=submitted)
 */
router.put("/attempts/:attemptId/answer", authenticate, authorize(["student"]), async (req, res) => {
  const studentId = req.user.id;
  const attemptId = Number(req.params.attemptId);
  const question_id = Number(req.body?.question_id);
  const selected_choice_id =
    req.body?.selected_choice_id != null ? Number(req.body.selected_choice_id) : null;
  const answer_text = req.body?.answer_text != null ? String(req.body.answer_text) : null;

  if (!attemptId || !question_id) {
    return res.status(400).json({ error: "attemptId and question_id required" });
  }

  try {
    const own = await db.query(
      `
      SELECT ea.*, e.duration_minutes, e.end_at
      FROM exam_attempt ea
      JOIN exam e ON e.exam_id = ea.exam_id
      WHERE ea.attempt_id=$1 AND ea.student_id=$2
      `,
      [attemptId, studentId]
    );
    if (!own.rows.length) return res.status(404).json({ error: "Attempt not found" });

    const attempt = own.rows[0];
    if (String(attempt.status || "").toLowerCase() !== "in_progress") {
      return res.status(409).json({ error: "Attempt is not editable" });
    }

    const remaining = remainingSeconds(attempt.started_at, attempt.duration_minutes, attempt.end_at);
    if (remaining <= 0) {
      const fin = await finalizeAttempt(attemptId);
      return res.status(409).json({
        mode: "submitted",
        error: "Time is up. Your exam was submitted automatically.",
        attempt: {
          attempt_id: fin.attempt.attempt_id,
          status: fin.attempt.status,
          score: fin.attempt.score,
          submitted_at: fin.attempt.submitted_at,
        },
        score: fin.total_score,
        total_score: fin.total_score,
      });
    }

    await db.query(
      `
      INSERT INTO exam_answer(attempt_id, question_id, selected_choice_id, answer_text)
      VALUES ($1,$2,$3,$4)
      ON CONFLICT (attempt_id, question_id)
      DO UPDATE SET
        selected_choice_id=EXCLUDED.selected_choice_id,
        answer_text=EXCLUDED.answer_text
      `,
      [attemptId, question_id, selected_choice_id, answer_text]
    );

    res.json({ success: true, remaining_seconds: remaining });
  } catch (err) {
    console.error("studentExamsV2 save answer error:", err);
    res.status(500).json({ error: "Server error", details: err.message });
  }
});

/**
 * POST /student2/exams/attempts/:attemptId/submit
 * - finalizeAttempt() (safe)
 */
router.post("/attempts/:attemptId/submit", authenticate, authorize(["student"]), async (req, res) => {
  const studentId = req.user.id;
  const attemptId = Number(req.params.attemptId);
  if (!attemptId) return res.status(400).json({ error: "Invalid attempt id" });

  try {
    const own = await db.query(
      `SELECT 1 FROM exam_attempt WHERE attempt_id=$1 AND student_id=$2`,
      [attemptId, studentId]
    );
    if (!own.rows.length) return res.status(404).json({ error: "Attempt not found" });

    const fin = await finalizeAttempt(attemptId);

    res.json({
      attempt_id: fin.attempt.attempt_id,
      status: fin.attempt.status,
      submitted_at: fin.attempt.submitted_at,
      score: fin.total_score,
      total_score: fin.total_score,
      results: fin.results,
    });
  } catch (err) {
    console.error("studentExamsV2 submit error:", err);
    res.status(500).json({ error: "Server error", details: err.message });
  }
});

module.exports = router;
