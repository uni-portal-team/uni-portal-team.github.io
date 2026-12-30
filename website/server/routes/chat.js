const express = require("express");
const router = express.Router();
const db = require("../db");
const { authenticate, authorize } = require("../middleware/authMiddleware");

async function getOrCreateSession({
  visitorId,
  accountRole = null,
  accountId = null,
}) {
  // 1) If logged-in account exists, use it
  if (accountRole && accountId) {
    const acc = await db.query(
      `SELECT session_id FROM chat_sessions WHERE account_role=$1 AND account_id=$2`,
      [accountRole, accountId]
    );
    if (acc.rows.length) {
      await db.query(
        `UPDATE chat_sessions SET last_seen_at = NOW() WHERE session_id = $1`,
        [acc.rows[0].session_id]
      );
      return acc.rows[0].session_id;
    }
  }

  // 2) Else try visitor session
  const existing = await db.query(
    `SELECT session_id FROM chat_sessions WHERE visitor_id = $1`,
    [visitorId]
  );

  if (existing.rows.length) {
    await db.query(
      `UPDATE chat_sessions SET last_seen_at = NOW() WHERE visitor_id = $1`,
      [visitorId]
    );
    return existing.rows[0].session_id;
  }

  // 3) Create new
  const created = await db.query(
    `INSERT INTO chat_sessions (visitor_id, account_role, account_id)
     VALUES ($1, $2, $3)
     RETURNING session_id`,
    [visitorId, accountRole, accountId]
  );
  return created.rows[0].session_id;
}

// =======================
// PUBLIC (NO LOGIN) APIs
// =======================

// Get full message history for a visitor
router.get("/history/:visitorId", async (req, res) => {
  try {
    const { visitorId } = req.params;

    const s = await db.query(
      `SELECT session_id FROM chat_sessions WHERE visitor_id = $1`,
      [visitorId]
    );

    if (!s.rows.length) return res.json({ messages: [] });

    const sessionId = s.rows[0].session_id;

    const msgs = await db.query(
      `SELECT sender_type, message, created_at
       FROM chat_messages
       WHERE session_id = $1
       ORDER BY created_at ASC`,
      [sessionId]
    );

    res.json({ messages: msgs.rows });
  } catch (err) {
    console.error("Chat history error:", err);
    res.status(500).json({ message: "Failed to load chat history" });
  }
});

// Post a visitor message (creates session if needed)
router.post("/message", async (req, res) => {
  try {
    const { visitorId, message } = req.body;

    if (!visitorId || !message || !message.trim()) {
      return res
        .status(400)
        .json({ message: "visitorId and message required" });
    }

const sessionId = await getOrCreateSession({ visitorId });

    await db.query(
      `INSERT INTO chat_messages (session_id, sender_type, message)
       VALUES ($1, 'visitor', $2)`,
      [sessionId, message.trim()]
    );

    res.json({ success: true });
  } catch (err) {
    console.error("Chat message error:", err);
    res.status(500).json({ message: "Failed to send message" });
  }
});

// =======================
// ADMIN (LOGIN REQUIRED)
// =======================

router.get(
  "/admin/sessions",
  authenticate,
  authorize(["admin"]),
  async (req, res) => {
    try {
      const result = await db.query(`
      SELECT
        s.visitor_id,
        s.status,
        s.created_at,
        s.last_seen_at,
        lm.sender_type AS last_sender,
        lm.message AS last_message,
        lm.created_at AS last_message_at
      FROM chat_sessions s
      LEFT JOIN LATERAL (
        SELECT sender_type, message, created_at
        FROM chat_messages
        WHERE session_id = s.session_id
        ORDER BY created_at DESC
        LIMIT 1
      ) lm ON true
      ORDER BY lm.created_at DESC NULLS LAST, s.created_at DESC
    `);

      res.json({ sessions: result.rows });
    } catch (err) {
      console.error("Admin sessions error:", err);
      res.status(500).json({ message: "Failed to load sessions" });
    }
  }
);

router.get(
  "/admin/history/:visitorId",
  authenticate,
  authorize(["admin"]),
  async (req, res) => {
    try {
      const { visitorId } = req.params;

      const s = await db.query(
        `SELECT session_id FROM chat_sessions WHERE visitor_id = $1`,
        [visitorId]
      );

      if (!s.rows.length) return res.json({ messages: [] });

      const sessionId = s.rows[0].session_id;

      const msgs = await db.query(
        `SELECT sender_type, message, created_at
       FROM chat_messages
       WHERE session_id = $1
       ORDER BY created_at ASC`,
        [sessionId]
      );

      res.json({ messages: msgs.rows });
    } catch (err) {
      console.error("Admin history error:", err);
      res.status(500).json({ message: "Failed to load messages" });
    }
  }
);

router.post(
  "/admin/message",
  authenticate,
  authorize(["admin"]),
  async (req, res) => {
    try {
      const { visitorId, message } = req.body;

      if (!visitorId) {
        return res
          .status(400)
          .json({ message: "Select a chat session first." });
      }
      if (!message || !message.trim()) {
        return res.status(400).json({ message: "Message is required." });
      }

      // IMPORTANT: do NOT create a session here. Only reply to an existing one.
      const s = await db.query(
        `SELECT session_id FROM chat_sessions WHERE visitor_id = $1`,
        [visitorId]
      );

      if (!s.rows.length) {
        return res
          .status(404)
          .json({ message: "Chat session not found for this visitor." });
      }

      await db.query(
        `INSERT INTO chat_messages (session_id, sender_type, sender_admin_id, message)
       VALUES ($1, 'admin', $2, $3)`,
        [s.rows[0].session_id, req.user.id, message.trim()]
      );

      res.json({ success: true });
    } catch (err) {
      console.error("Admin reply error:", err);
      res.status(500).json({ message: "Failed to send reply" });
    }
  }
);

// Link anonymous visitor chat to logged-in account (merge if needed)
router.post("/identify", authenticate, async (req, res) => {
  try {
    const { visitorId } = req.body;
    if (!visitorId)
      return res.status(400).json({ message: "visitorId required" });

    const accountRole = req.user.role; // 'student' | 'professor' | 'admin'
    const accountId = req.user.id;

    // Find account session (if any)
    const acc = await db.query(
      `SELECT session_id FROM chat_sessions WHERE account_role=$1 AND account_id=$2`,
      [accountRole, accountId]
    );

    // Find visitor session (if any)
    const vis = await db.query(
      `SELECT session_id FROM chat_sessions WHERE visitor_id=$1`,
      [visitorId]
    );

    // Case 1: neither exists -> create account session using this visitorId
    if (!acc.rows.length && !vis.rows.length) {
      await db.query(
        `INSERT INTO chat_sessions (visitor_id, account_role, account_id)
         VALUES ($1,$2,$3)`,
        [visitorId, accountRole, accountId]
      );
      return res.json({ linked: true, merged: false });
    }

    // Case 2: visitor exists, account doesn't -> just link visitor session to account
    if (!acc.rows.length && vis.rows.length) {
      await db.query(
        `UPDATE chat_sessions
         SET account_role=$1, account_id=$2, last_seen_at=NOW()
         WHERE session_id=$3`,
        [accountRole, accountId, vis.rows[0].session_id]
      );
      return res.json({ linked: true, merged: false });
    }

    // Case 3: account exists, visitor doesn't -> nothing to merge, already have account session
    if (acc.rows.length && !vis.rows.length) {
      await db.query(
        `UPDATE chat_sessions SET last_seen_at=NOW() WHERE session_id=$1`,
        [acc.rows[0].session_id]
      );
      return res.json({ linked: true, merged: false });
    }

    // Case 4: both exist and different -> merge visitor messages into account session
    const accountSessionId = acc.rows[0].session_id;
    const visitorSessionId = vis.rows[0].session_id;

    if (accountSessionId !== visitorSessionId) {
      await db.query(
        `UPDATE chat_messages SET session_id=$1 WHERE session_id=$2`,
        [accountSessionId, visitorSessionId]
      );
      await db.query(`DELETE FROM chat_sessions WHERE session_id=$1`, [
        visitorSessionId,
      ]);
      await db.query(
        `UPDATE chat_sessions SET last_seen_at=NOW() WHERE session_id=$1`,
        [accountSessionId]
      );
      return res.json({ linked: true, merged: true });
    }

    return res.json({ linked: true, merged: false });
  } catch (err) {
    console.error("identify error:", err);
    res.status(500).json({ message: "Failed to identify" });
  }
});

// Logged-in user history (student/professor)
router.get("/me/history", authenticate, async (req, res) => {
  try {
    const accountRole = req.user.role;
    const accountId = req.user.id;

    const s = await db.query(
      `SELECT session_id FROM chat_sessions WHERE account_role=$1 AND account_id=$2`,
      [accountRole, accountId]
    );
    if (!s.rows.length) return res.json({ messages: [] });

    const msgs = await db.query(
      `SELECT sender_type, message, created_at
       FROM chat_messages
       WHERE session_id = $1
       ORDER BY created_at ASC`,
      [s.rows[0].session_id]
    );

    res.json({ messages: msgs.rows });
  } catch (err) {
    console.error("me/history error:", err);
    res.status(500).json({ message: "Failed to load" });
  }
});

// Logged-in user sends a message
router.post("/me/message", authenticate, async (req, res) => {
  try {
    const { message, visitorId } = req.body; // visitorId optional (used if session needs creating)
    if (!message || !message.trim()) {
      return res.status(400).json({ message: "message required" });
    }

    const sessionId = await getOrCreateSession({
      visitorId: visitorId || require("crypto").randomUUID(),
      accountRole: req.user.role,
      accountId: req.user.id,
    });

    await db.query(
      `INSERT INTO chat_messages (session_id, sender_type, message)
       VALUES ($1, 'visitor', $2)`,
      [sessionId, message.trim()]
    );

    res.json({ success: true });
  } catch (err) {
    console.error("me/message error:", err);
    res.status(500).json({ message: "Failed to send" });
  }
});

module.exports = router;
