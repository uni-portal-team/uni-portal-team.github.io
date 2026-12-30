const express = require("express");
const router = express.Router();
const db = require("../db");
const rateLimit = require("express-rate-limit");
const { authenticate } = require("../middleware/authMiddleware");

// Light limiter for AI generation
const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false,
});

function requireExamManager(req, res) {
  const role = req.user?.role;
  if (role !== "professor" && role !== "admin") {
    res.status(403).json({ error: "Access forbidden" });
    return false;
  }
  return true;
}

// Used only for manual grading/attempt review (professor-only)
function requireProfessor(req, res) {
  if (req.user?.role !== "professor") {
    res.status(403).json({ error: "Access forbidden" });
    return false;
  }
  return true;
}

// Normalize OpenRouter URL (works whether env is base or full endpoint)
function getOpenRouterChatUrl() {
  const raw =
    process.env.OPENROUTER_API_URL ||
    "https://openrouter.ai/api/v1/chat/completions";

  // If user provided base URL like https://openrouter.ai/api/v1
  if (!raw.includes("/chat/completions")) {
    return raw.replace(/\/$/, "") + "/chat/completions";
  }

  // If they provided full endpoint, just return it
  return raw;
}

// Extract JSON safely from AI output
function parseJsonFromModel(text) {
  if (!text) return null;

  // try direct
  try {
    return JSON.parse(text);
  } catch (_) {}

  // try strip code fences
  const cleaned = text
    .replace(/```json/gi, "```")
    .replace(/```/g, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch (_) {}

  // try find first {..} or [..]
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    const slice = cleaned.slice(firstBrace, lastBrace + 1);
    try {
      return JSON.parse(slice);
    } catch (_) {}
  }

  const firstBracket = cleaned.indexOf("[");
  const lastBracket = cleaned.lastIndexOf("]");
  if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
    const slice = cleaned.slice(firstBracket, lastBracket + 1);
    try {
      return JSON.parse(slice);
    } catch (_) {}
  }

  return null;
}

// Helper: verify professor teaches section + return course_id
async function getSectionOrThrow(sectionId, reqUser) {
  // Professor: must own the section. Admin: only existence check.
  if (reqUser?.role === "professor") {
    const q = await db.query(
      `SELECT section_id, course_id
       FROM coursesection
       WHERE section_id = $1 AND professor_id = $2`,
      [sectionId, reqUser.id]
    );
    if (q.rows.length === 0) {
      const err = new Error("Section not found or not taught by this professor");
      err.status = 404;
      throw err;
    }
    return q.rows[0];
  }

  const q = await db.query(
    `SELECT section_id, course_id
     FROM coursesection
     WHERE section_id = $1`,
    [sectionId]
  );
  if (q.rows.length === 0) {
    const err = new Error("Section not found");
    err.status = 404;
    throw err;
  }
  return q.rows[0];
}

/**
 * -----------------------------
 * Question Bank
 * -----------------------------
 */

// GET /professor/exams/question-bank?course_id=1&difficulty=easy&type=multiple_choice
router.get("/question-bank", authenticate, async (req, res) => {
  if (!requireExamManager(req, res)) return;

  const { course_id, difficulty, type } = req.query;
  if (!course_id)
    return res.status(400).json({ error: "course_id is required" });

  try {
    const params = [course_id];
    let where = "WHERE qb.course_id = $1";

    if (difficulty) {
      params.push(difficulty);
      where += ` AND qb.difficulty = $${params.length}`;
    }
    if (type) {
      params.push(type);
      where += ` AND qb.question_type = $${params.length}`;
    }

    const result = await db.query(
      `
      SELECT qb.*
      FROM question_bank qb
      ${where}
      ORDER BY qb.created_at DESC
      `,
      params
    );

    // choices for MCQ
    const ids = result.rows.map((r) => r.question_id);
    let choicesByQ = {};
    if (ids.length) {
      const c = await db.query(
        `SELECT * FROM question_choice WHERE question_id = ANY($1::int[]) ORDER BY choice_label`,
        [ids]
      );
      for (const row of c.rows) {
        choicesByQ[row.question_id] = choicesByQ[row.question_id] || [];
        choicesByQ[row.question_id].push(row);
      }
    }

    const out = result.rows.map((q) => ({
      ...q,
      choices: choicesByQ[q.question_id] || [],
    }));

    res.json(out);
  } catch (err) {
    console.error("question-bank error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// POST /professor/exams/question-bank
router.post("/question-bank", authenticate, async (req, res) => {
  if (!requireExamManager(req, res)) return;

  const {
    course_id,
    question_type,
    difficulty,
    prompt,
    correct_answer,
    explanation,
    choices, // [{label:"A", text:"..."}, ...]
    is_ai_generated,
  } = req.body || {};

  if (!course_id || !question_type || !difficulty || !prompt) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  try {
    const createdByProfessorId = req.user.role === "professor" ? req.user.id : null;
    const createdByAdminId = req.user.role === "admin" ? req.user.id : null;

    const ins = await db.query(
      `
      INSERT INTO question_bank
      (course_id, created_by_professor_id, created_by_admin_id, question_type, difficulty, prompt, correct_answer, explanation, is_ai_generated)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      RETURNING *
      `,
      [
        course_id,
        createdByProfessorId,
        createdByAdminId,
        question_type,
        difficulty,
        prompt,
        correct_answer || null,
        explanation || null,
        !!is_ai_generated,
      ]
    );

    const question = ins.rows[0];

    if (
      question_type === "multiple_choice" &&
      Array.isArray(choices) &&
      choices.length
    ) {
      for (const ch of choices) {
        const label = (ch.label || "").trim().toUpperCase();
        const text = (ch.text || "").trim();
        if (!label || !text) continue;
        await db.query(
          `
          INSERT INTO question_choice (question_id, choice_label, choice_text, is_correct)
          VALUES ($1,$2,$3,$4)
          `,
          [
            question.question_id,
            label,
            text,
            label === String(correct_answer || "").toUpperCase(),
          ]
        );
      }
    }

    res.status(201).json(question);
  } catch (err) {
    console.error("create question error:", err);
    res.status(500).json({ error: "Server error", details: err.message });
  }
});

/**
 * -----------------------------
 * AI Question Generator
 * -----------------------------
 * POST /professor/exams/ai-generate
 * Body:
 * {
 *   "course_title": "...",
 *   "difficulty": "easy|medium|hard",
 *   "question_type": "multiple_choice|true_false|descriptive",
 *   "reference_materials": "text...",
 *   "count": 5
 * }
 */
router.post("/ai-generate", authenticate, aiLimiter, async (req, res) => {
  if (!requireExamManager(req, res)) return;

  const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
  if (!OPENROUTER_API_KEY) {
    return res
      .status(500)
      .json({ error: "Missing OPENROUTER_API_KEY in .env" });
  }

  const {
    course_title,
    difficulty,
    question_type,
    reference_materials,
    count,
  } = req.body || {};

  if (!difficulty || !question_type || !count) {
    return res
      .status(400)
      .json({ error: "difficulty, question_type, count are required" });
  }

  const schemaHint = {
    questions: [
      {
        question_type: "multiple_choice|true_false|descriptive",
        difficulty: "easy|medium|hard",
        prompt: "string",
        choices: [{ label: "A", text: "..." }],
        correct_answer: "A|B|C|D|true|false|string",
        explanation: "string",
      },
    ],
  };

  const system = `You are an expert university instructor creating exam questions.

RETURN ONLY VALID JSON. No markdown, no code fences, no extra text.

Output must match this schema (exact keys):
${JSON.stringify(schemaHint, null, 2)}

Rules:
- question_type = "${question_type}"
- difficulty = "${difficulty}"
- Create exactly ${count} questions.
- If question_type is "multiple_choice": provide 4 choices A-D and correct_answer as "A"/"B"/"C"/"D".
- If "true_false": choices may be omitted; correct_answer must be "true" or "false".
- If "descriptive": correct_answer can be a short rubric or expected key points.
- Use reference_materials if provided, otherwise use general course knowledge.`;

  const userMsg = `Course: ${course_title || "Unknown Course"}
Reference materials:
${reference_materials || "(none)"}`;

  try {
    const resp = await fetch(getOpenRouterChatUrl(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENROUTER_API_KEY}`,
        "HTTP-Referer":
          process.env.OPENROUTER_HTTP_REFERER || "http://localhost:3000",
        "X-Title": process.env.OPENROUTER_X_TITLE || "Professor Exam Builder",
      },
      body: JSON.stringify({
        model: process.env.OPENROUTER_MODEL || "x-ai/grok-code-fast-1",
        messages: [
          { role: "system", content: system },
          { role: "user", content: userMsg },
        ],
        temperature: 0.4,
        max_tokens: 1400,
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      return res
        .status(resp.status)
        .json({ error: "AI API error", details: errText });
    }

    const data = await resp.json();
    const content = data?.choices?.[0]?.message?.content || "";
    const parsed = parseJsonFromModel(content);

    if (!parsed || !Array.isArray(parsed.questions)) {
      return res.status(422).json({
        error: "AI did not return valid JSON in the expected schema",
        raw: content,
      });
    }

    res.json(parsed);
  } catch (err) {
    console.error("ai-generate error:", err);
    res.status(500).json({ error: "Server error", details: err.message });
  }
});

/**
 * -----------------------------
 * Exams
 * -----------------------------
 */

// GET /professor/exams?section_id=40
router.get("/", authenticate, async (req, res) => {
  if (!requireExamManager(req, res)) return;

  const { section_id } = req.query;
  if (!section_id)
    return res.status(400).json({ error: "section_id is required" });

  try {
    await getSectionOrThrow(section_id, req.user);

    const result = await db.query(
      `SELECT * FROM exam
       WHERE section_id = $1
       ORDER BY created_at DESC`,
      [section_id]
    );

    res.json(result.rows);
  } catch (err) {
    console.error("list exams error:", err);
    res
      .status(err.status || 500)
      .json({ error: err.message || "Server error" });
  }
});

// POST /professor/exams
router.post("/", authenticate, async (req, res) => {
  if (!requireExamManager(req, res)) return;

  const {
    section_id,
    title,
    description,
    start_at,
    end_at,
    duration_minutes,
    randomize_questions,
    difficulty_balance,
  } = req.body || {};

  if (!section_id || !title || !duration_minutes) {
    return res
      .status(400)
      .json({ error: "section_id, title, duration_minutes are required" });
  }

  try {
    await getSectionOrThrow(section_id, req.user);

    const result = await db.query(
      `
      INSERT INTO exam
      (section_id, title, description, start_at, end_at, duration_minutes, randomize_questions, difficulty_balance, status)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'draft')
      RETURNING *
      `,
      [
        section_id,
        title,
        description || null,
        start_at || null,
        end_at || null,
        duration_minutes,
        !!randomize_questions,
        difficulty_balance ? JSON.stringify(difficulty_balance) : null,
      ]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error("create exam error:", err);
    res
      .status(err.status || 500)
      .json({ error: err.message || "Server error" });
  }
});

// GET /professor/exams/:examId
// GET /professor/exams/:examId
router.get("/:examId", authenticate, async (req, res) => {
  if (!requireExamManager(req, res)) return;

  try {
    const examId = Number(req.params.examId);

    const examQ = await db.query(
      `
      SELECT e.*, cs.professor_id, cs.course_id
      FROM exam e
      JOIN coursesection cs ON e.section_id = cs.section_id
      WHERE e.exam_id = $1
      `,
      [examId]
    );

    if (!examQ.rows.length)
      return res.status(404).json({ error: "Exam not found" });

    if (req.user.role === "professor" && examQ.rows[0].professor_id !== req.user.id)
      return res.status(403).json({ error: "Access forbidden" });

    const exam = examQ.rows[0];

    const qs = await db.query(
      `
      SELECT
        eq.points,
        eq.display_order,
        qb.*,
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

    res.json({ exam, questions: qs.rows });
  } catch (err) {
    console.error("GET /professor/exams/:examId error:", err);
    res.status(500).json({ error: "Server error", details: err.message });
  }
});

// PUT /professor/exams/:examId
router.put("/:examId", authenticate, async (req, res) => {
  if (!requireExamManager(req, res)) return;

  const examId = req.params.examId;

  const {
    title,
    description,
    start_at,
    end_at,
    duration_minutes,
    randomize_questions,
    difficulty_balance,
    status,
  } = req.body || {};

  try {
    const examQ = await db.query(
      `
      SELECT e.*, cs.professor_id
      FROM exam e
      JOIN coursesection cs ON e.section_id = cs.section_id
      WHERE e.exam_id = $1
      `,
      [examId]
    );

    if (!examQ.rows.length)
      return res.status(404).json({ error: "Exam not found" });
    if (req.user.role === "professor" && examQ.rows[0].professor_id !== req.user.id)
      return res.status(403).json({ error: "Access forbidden" });

    const current = examQ.rows[0];

    // ----------------------------
    // ✅ Determine what the new times would be
    // Only change start/end if provided in request body
    // ----------------------------
    const hasStartInBody = Object.prototype.hasOwnProperty.call(
      req.body,
      "start_at"
    );
    const hasEndInBody = Object.prototype.hasOwnProperty.call(
      req.body,
      "end_at"
    );

    const nextStart = hasStartInBody ? start_at || null : current.start_at;
    const nextEnd = hasEndInBody ? end_at || null : current.end_at;

    const nextStatus = status || current.status;

    // ----------------------------
    // ✅ Validate publishing rules BEFORE UPDATE
    // ----------------------------
    if (nextStatus === "published") {
      if (!nextStart || !nextEnd) {
        return res.status(400).json({
          error: "To publish an exam you must set start_at and end_at first.",
        });
      }

      const s = new Date(nextStart);
      const e = new Date(nextEnd);

      if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) {
        return res.status(400).json({
          error: "Invalid start_at/end_at date format.",
        });
      }

      if (e <= s) {
        return res.status(400).json({
          error: "Invalid schedule: end_at must be after start_at.",
        });
      }
    }

    // ----------------------------
    // ✅ Build update using COALESCE safely
    // - start_at/end_at use COALESCE($x, start_at) so NULL won't overwrite
    //   unless client explicitly sends null (we handle via hasStartInBody/hasEndInBody)
    // ----------------------------
    const upd = await db.query(
      `
      UPDATE exam SET
        title = COALESCE($1, title),
        description = COALESCE($2, description),
        start_at = COALESCE($3, start_at),
        end_at = COALESCE($4, end_at),
        duration_minutes = COALESCE($5, duration_minutes),
        randomize_questions = COALESCE($6, randomize_questions),
        difficulty_balance = COALESCE($7, difficulty_balance),
        status = COALESCE($8, status)
      WHERE exam_id = $9
      RETURNING *
      `,
      [
        title ?? null,
        description ?? null,

        // Only include a value if it was present in body; otherwise pass null to keep existing
        hasStartInBody ? start_at || null : null,
        hasEndInBody ? end_at || null : null,

        duration_minutes ?? null,
        typeof randomize_questions === "boolean" ? randomize_questions : null,
        difficulty_balance ? JSON.stringify(difficulty_balance) : null,
        status ?? null,
        examId,
      ]
    );

    res.json(upd.rows[0]);
  } catch (err) {
    console.error("update exam error:", err);
    res.status(500).json({ error: "Server error", details: err.message });
  }
});

/**
 * Add questions to an exam:
 * POST /professor/exams/:examId/questions
 * Body EITHER:
 *  { question_id: 123, points: 2 }
 * OR:
 *  { newQuestion: {...}, points: 2, save_to_bank: true/false }
 */
router.post("/:examId/questions", authenticate, async (req, res) => {
  if (!requireExamManager(req, res)) return;

  const examId = req.params.examId;
  const { question_id, newQuestion, points, save_to_bank } = req.body || {};

  try {
    // ownership + get course_id
    const examQ = await db.query(
      `
      SELECT e.exam_id, e.section_id, cs.professor_id, cs.course_id
      FROM exam e
      JOIN coursesection cs ON e.section_id = cs.section_id
      WHERE e.exam_id = $1
      `,
      [examId]
    );
    if (!examQ.rows.length)
      return res.status(404).json({ error: "Exam not found" });
    if (req.user.role === "professor" && examQ.rows[0].professor_id !== req.user.id)
      return res.status(403).json({ error: "Access forbidden" });

    const courseId = examQ.rows[0].course_id;

    let qid = question_id;

    // If creating a new question
    if (!qid && newQuestion) {
      const {
        question_type,
        difficulty,
        prompt,
        correct_answer,
        explanation,
        choices,
        is_ai_generated,
      } = newQuestion;

      if (!question_type || !difficulty || !prompt) {
        return res.status(400).json({ error: "newQuestion missing fields" });
      }

      // save_to_bank is currently kept for UI compatibility
      const shouldSave = !!save_to_bank;

      const createdByProfessorId = req.user.role === "professor" ? req.user.id : null;
      const createdByAdminId = req.user.role === "admin" ? req.user.id : null;

      // Always insert into question_bank if attaching (we need a question_id)
      // If teacher does NOT want it saved, we still store it but mark is_ai_generated + could be cleaned later.
      const ins = await db.query(
        `
        INSERT INTO question_bank
        (course_id, created_by_professor_id, created_by_admin_id, question_type, difficulty, prompt, correct_answer, explanation, is_ai_generated)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        RETURNING *
        `,
        [
          courseId,
          createdByProfessorId,
          createdByAdminId,
          question_type,
          difficulty,
          prompt,
          correct_answer || null,
          explanation || null,
          !!is_ai_generated,
        ]
      );

      qid = ins.rows[0].question_id;

      if (question_type === "multiple_choice" && Array.isArray(choices)) {
        for (const ch of choices) {
          const label = (ch.label || "").trim().toUpperCase();
          const text = (ch.text || "").trim();
          if (!label || !text) continue;
          await db.query(
            `
            INSERT INTO question_choice (question_id, choice_label, choice_text, is_correct)
            VALUES ($1,$2,$3,$4)
            `,
            [
              qid,
              label,
              text,
              label === String(correct_answer || "").toUpperCase(),
            ]
          );
        }
      }

      // If teacher explicitly does NOT want bank storage, we can still keep it.
      // (Optional: delete if not save_to_bank, but then exam would lose it.)
      // So we keep it and it still belongs to the course.
    }

    if (!qid)
      return res
        .status(400)
        .json({ error: "Provide question_id or newQuestion" });

    await db.query(
      `
      INSERT INTO exam_question (exam_id, question_id, points, display_order)
      VALUES ($1,$2,$3, COALESCE((SELECT MAX(display_order)+1 FROM exam_question WHERE exam_id=$1), 1))
      ON CONFLICT (exam_id, question_id) DO NOTHING
      `,
      [examId, qid, points || 1]
    );

    res.status(201).json({ success: true, question_id: qid });
  } catch (err) {
    console.error("add question error:", err);
    res.status(500).json({ error: "Server error", details: err.message });
  }
});

// DELETE /professor/exams/:examId/questions/:questionId
router.delete(
  "/:examId/questions/:questionId",
  authenticate,
  async (req, res) => {
    if (!requireExamManager(req, res)) return;

    const { examId, questionId } = req.params;

    try {
      const examQ = await db.query(
        `
      SELECT cs.professor_id
      FROM exam e
      JOIN coursesection cs ON e.section_id = cs.section_id
      WHERE e.exam_id = $1
      `,
        [examId]
      );
      if (!examQ.rows.length)
        return res.status(404).json({ error: "Exam not found" });
      if (req.user.role === "professor" && examQ.rows[0].professor_id !== req.user.id)
        return res.status(403).json({ error: "Access forbidden" });

      await db.query(
        `DELETE FROM exam_question WHERE exam_id = $1 AND question_id = $2`,
        [examId, questionId]
      );

      res.json({ success: true });
    } catch (err) {
      console.error("remove question error:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

/**
 * Evaluation (optional but included):
 * GET /professor/exams/:examId/attempts
 */
router.get("/:examId/attempts", authenticate, async (req, res) => {
  if (!requireProfessor(req, res)) return;

  const examId = req.params.examId;

  try {
    const examQ = await db.query(
      `
      SELECT cs.professor_id
      FROM exam e
      JOIN coursesection cs ON e.section_id = cs.section_id
      WHERE e.exam_id = $1
      `,
      [examId]
    );
    if (!examQ.rows.length)
      return res.status(404).json({ error: "Exam not found" });
    if (examQ.rows[0].professor_id !== req.user.id)
      return res.status(403).json({ error: "Access forbidden" });

    const attempts = await db.query(
      `
      SELECT ea.*, st.student_number,
             p.first_name || ' ' || p.last_name AS student_name
      FROM exam_attempt ea
      JOIN student st ON ea.student_id = st.student_id
      JOIN person p ON st.student_id = p.person_id
      WHERE ea.exam_id = $1
      ORDER BY ea.submitted_at DESC NULLS LAST
      `,
      [examId]
    );

    res.json(attempts.rows);
  } catch (err) {
    console.error("attempts error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// GET /professor/exams/attempts/:attemptId
router.get("/attempts/:attemptId", authenticate, async (req, res) => {
  if (!requireProfessor(req, res)) return;

  const attemptId = Number(req.params.attemptId);

  try {
    // Ownership check: professor must own the exam's section
    const own = await db.query(
      `
      SELECT 
        ea.attempt_id, ea.exam_id, ea.student_id, ea.status, ea.started_at, ea.submitted_at, ea.score,
        e.title AS exam_title, e.section_id, e.duration_minutes,
        cs.professor_id, cs.semester,
        c.title AS course_title,
        p.first_name, p.last_name
      FROM exam_attempt ea
      JOIN exam e ON e.exam_id = ea.exam_id
      JOIN coursesection cs ON cs.section_id = e.section_id
      JOIN course c ON c.course_id = cs.course_id
      JOIN person p ON p.person_id = ea.student_id
      WHERE ea.attempt_id = $1
      `,
      [attemptId]
    );

    if (!own.rows.length)
      return res.status(404).json({ error: "Attempt not found" });
    if (own.rows[0].professor_id !== req.user.id)
      return res.status(403).json({ error: "Access forbidden" });

    const meta = own.rows[0];

    const answersQ = await db.query(
      `
      SELECT
        qb.question_id,
        qb.question_type AS type,
        qb.difficulty,
        qb.prompt,
        qb.correct_answer,
        eq.points AS max_points,
        eq.display_order,

        ans.answer_id,
        ans.selected_choice_id,
        ans.answer_text,
        ans.is_correct,
        ans.points_awarded,
        ans.graded_at,

        -- selected choice (MCQ)
        sel.choice_label AS selected_label,
        sel.choice_text  AS selected_text,

        -- correct choice (MCQ)
        cor.choice_label AS correct_label,
        cor.choice_text  AS correct_text

      FROM exam_attempt att
      JOIN exam e ON e.exam_id = att.exam_id
      JOIN exam_question eq ON eq.exam_id = e.exam_id
      JOIN question_bank qb ON qb.question_id = eq.question_id

      LEFT JOIN exam_answer ans
        ON ans.attempt_id = att.attempt_id
       AND ans.question_id = qb.question_id

      LEFT JOIN question_choice sel
        ON sel.choice_id = ans.selected_choice_id

      LEFT JOIN question_choice cor
        ON cor.question_id = qb.question_id AND cor.is_correct = true

      WHERE att.attempt_id = $1
      ORDER BY COALESCE(eq.display_order, qb.question_id)
      `,
      [attemptId]
    );

    res.json({
      attempt: {
        attempt_id: meta.attempt_id,
        exam_id: meta.exam_id,
        exam_title: meta.exam_title,
        section_id: meta.section_id,
        course_title: meta.course_title,
        semester: meta.semester,
        student_id: meta.student_id,
        student_name: `${meta.first_name} ${meta.last_name}`,
        status: meta.status,
        started_at: meta.started_at,
        submitted_at: meta.submitted_at,
        score: meta.score,
      },
      answers: answersQ.rows,
    });
  } catch (err) {
    console.error("GET attempt detail error:", err);
    res.status(500).json({ error: "Server error", details: err.message });
  }
});
// PUT /professor/exams/attempts/:attemptId/grade
// body: { grades: [{ question_id, points_awarded }] }
router.put("/attempts/:attemptId/grade", authenticate, async (req, res) => {
  if (!requireProfessor(req, res)) return;

  const attemptId = Number(req.params.attemptId);
  const grades = Array.isArray(req.body?.grades) ? req.body.grades : [];

  if (!grades.length)
    return res.status(400).json({ error: "grades[] is required" });

  try {
    await db.query("BEGIN");

    // Lock attempt + ownership check
    const own = await db.query(
      `
      SELECT ea.attempt_id, ea.exam_id, cs.professor_id
      FROM exam_attempt ea
      JOIN exam e ON e.exam_id = ea.exam_id
      JOIN coursesection cs ON cs.section_id = e.section_id
      WHERE ea.attempt_id = $1
      FOR UPDATE
      `,
      [attemptId]
    );

    if (!own.rows.length) {
      await db.query("ROLLBACK");
      return res.status(404).json({ error: "Attempt not found" });
    }
    if (own.rows[0].professor_id !== req.user.id) {
      await db.query("ROLLBACK");
      return res.status(403).json({ error: "Access forbidden" });
    }

    const examId = own.rows[0].exam_id;

    // max points + question types for this exam
    const qinfo = await db.query(
      `
      SELECT qb.question_id, qb.question_type, eq.points AS max_points
      FROM exam_question eq
      JOIN question_bank qb ON qb.question_id = eq.question_id
      WHERE eq.exam_id = $1
      `,
      [examId]
    );

    const infoByQ = {};
    for (const r of qinfo.rows) infoByQ[r.question_id] = r;

    // Save grades for descriptive only
    for (const g of grades) {
      const qid = Number(g.question_id);
      const awarded = Number(g.points_awarded);

      if (!qid || !Number.isFinite(awarded)) continue;

      const info = infoByQ[qid];
      if (!info) continue;

      if (String(info.question_type) !== "descriptive") continue;

      const maxPts = Number(info.max_points || 0);
      if (awarded < 0 || awarded > maxPts) {
        await db.query("ROLLBACK");
        return res.status(400).json({
          error: `Invalid points_awarded for question_id=${qid}. Must be 0..${maxPts}`,
        });
      }

      await db.query(
        `
        INSERT INTO exam_answer (attempt_id, question_id, points_awarded, graded_by_professor_id, graded_at)
        VALUES ($1,$2,$3,$4,now())
        ON CONFLICT (attempt_id, question_id)
        DO UPDATE SET
          points_awarded = EXCLUDED.points_awarded,
          graded_by_professor_id = EXCLUDED.graded_by_professor_id,
          graded_at = EXCLUDED.graded_at
        `,
        [attemptId, qid, awarded, req.user.id]
      );
    }

    // recompute total score
    const totalQ = await db.query(
      `
      SELECT COALESCE(SUM(COALESCE(points_awarded,0)),0) AS total
      FROM exam_answer
      WHERE attempt_id = $1
      `,
      [attemptId]
    );

    const total = Number(totalQ.rows[0].total || 0);

    // if any descriptive still ungraded -> keep submitted else graded
    const pending = await db.query(
      `
      SELECT 1
      FROM exam_question eq
      JOIN question_bank qb ON qb.question_id = eq.question_id
      LEFT JOIN exam_answer ans 
        ON ans.attempt_id = $1 AND ans.question_id = qb.question_id
      WHERE eq.exam_id = $2
        AND qb.question_type = 'descriptive'
        AND ans.points_awarded IS NULL
      LIMIT 1
      `,
      [attemptId, examId]
    );

    const nextStatus = pending.rows.length ? "submitted" : "graded";

    await db.query(
      `
      UPDATE exam_attempt
      SET score = $2,
          status = $3
      WHERE attempt_id = $1
      `,
      [attemptId, total, nextStatus]
    );

    await db.query("COMMIT");
    res.json({ success: true, total_score: total, status: nextStatus });
  } catch (err) {
    await db.query("ROLLBACK");
    console.error("grade attempt error:", err);
    res.status(500).json({ error: "Server error", details: err.message });
  }
});

module.exports = router;
