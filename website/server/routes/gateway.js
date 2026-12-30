const express = require("express");
const path = require("path");
const crypto = require("crypto");
const db = require("../db");
const { authenticate, authorize } = require("../middleware/authMiddleware");

const router = express.Router();

/**
 * GET /gateway/payment?token=...
 * serves the gateway HTML page
 */
router.get("/payment", authenticate, authorize(["student"]), (req, res) => {
  res.sendFile(path.join(__dirname, "../public/html/gatewayPayment.html"));
});

/**
 * GET /gateway/details?token=...
 * used by gatewayPayment.js to show amount + course info
 */
router.get(
  "/details",
  authenticate,
  authorize(["student"]),
  async (req, res) => {
    try {
      const { token, mode } = req.query;
      if (!token) return res.status(400).json({ message: "token required" });

      const studentId = req.user.id;

      // ----------------------------
      // Online Courses checkout
      // ----------------------------
      if (mode === "online_courses") {
        const t = await db.query(
          `
          SELECT token, student_id, amount, status, expires_at
          FROM online_course_checkout_tokens
          WHERE token = $1
          `,
          [token]
        );

        if (!t.rows.length)
          return res.status(404).json({ message: "Token not found" });

        const row = t.rows[0];
        if (row.student_id !== studentId)
          return res.status(403).json({ message: "Forbidden" });

        const expired = new Date(row.expires_at).getTime() < Date.now();
        if (expired && row.status === "created") {
          await db.query(
            `UPDATE online_course_checkout_tokens SET status='expired' WHERE token=$1`,
            [token]
          );
          return res.status(400).json({ message: "Token expired" });
        }
        if (row.status !== "created") {
          return res.status(400).json({ message: `Token is ${row.status}` });
        }

        const items = await db.query(
          `
          SELECT
            i.online_course_id,
            i.price,
            c.title AS course_title,
            d.name AS department_name
          FROM online_course_checkout_items i
          JOIN online_course oc ON oc.online_course_id = i.online_course_id
          JOIN course c ON c.course_id = oc.course_id
          JOIN department d ON d.department_id = c.department_id
          WHERE i.token = $1
          ORDER BY c.title
          `,
          [token]
        );

        return res.json({
          token: row.token,
          expires_at: row.expires_at,
          amount: row.amount,
          mode: "online_courses",
          items: items.rows,
          merchant: {
            name: "Electronic Payment Co.",
            website: "example.local",
            merchant_code: "10798163",
          },
        });
      }

      // ----------------------------
      // Default: enrollment payments
      // ----------------------------
      const t = await db.query(
        `
      SELECT token, enrollment_id, student_id, amount, status, expires_at
      FROM payment_checkout_tokens
      WHERE token = $1
      `,
        [token]
      );

      if (!t.rows.length)
        return res.status(404).json({ message: "Token not found" });

      const row = t.rows[0];
      if (row.student_id !== studentId)
        return res.status(403).json({ message: "Forbidden" });

      // Expire if time passed
      const expired = new Date(row.expires_at).getTime() < Date.now();
      if (expired && row.status === "created") {
        await db.query(
          `UPDATE payment_checkout_tokens SET status='expired' WHERE token=$1`,
          [token]
        );
        return res.status(400).json({ message: "Token expired" });
      }

      if (row.status !== "created") {
        return res.status(400).json({ message: `Token is ${row.status}` });
      }

      // Get display info
      const info = await db.query(
        `
      SELECT
        c.title AS course_title,
        cs.semester,
        cs.section_id,
        sp.amount_due,
        sp.amount_paid,
        (sp.amount_due - sp.amount_paid) AS balance
      FROM enrollment e
      JOIN coursesection cs ON cs.section_id = e.section_id
      JOIN course c ON c.course_id = cs.course_id
      JOIN section_payments sp ON sp.enrollment_id = e.enrollment_id
      WHERE e.enrollment_id = $1
      `,
        [row.enrollment_id]
      );

      if (!info.rows.length)
        return res.status(404).json({ message: "Enrollment not found" });

      res.json({
        token: row.token,
        expires_at: row.expires_at,
        amount: row.amount,
        enrollment_id: row.enrollment_id,
        course: info.rows[0],
        merchant: {
          name: "Electronic Payment Co.",
          website: "example.local",
          merchant_code: "10798163",
        },
      });
    } catch (err) {
      console.error("gateway details error:", err);
      res.status(500).json({ message: "Server error" });
    }
  }
);

/**
 * POST /gateway/confirm
 * body: { token }
 * marks the related payment as PAID and redirects back
 */
router.post(
  "/confirm",
  authenticate,
  authorize(["student"]),
  async (req, res) => {
    try {
      const { token, mode } = req.body;
      if (!token) return res.status(400).json({ message: "token required" });

      const studentId = req.user.id;

      await db.query("BEGIN");

      // ----------------------------
      // Online Courses checkout
      // ----------------------------
      if (mode === "online_courses") {
        const t = await db.query(
          `
          SELECT token, student_id, amount, status, expires_at
          FROM online_course_checkout_tokens
          WHERE token = $1
          FOR UPDATE
          `,
          [token]
        );

        if (!t.rows.length) {
          await db.query("ROLLBACK");
          return res.status(404).json({ message: "Token not found" });
        }

        const row = t.rows[0];
        if (row.student_id !== studentId) {
          await db.query("ROLLBACK");
          return res.status(403).json({ message: "Forbidden" });
        }

        const expired = new Date(row.expires_at).getTime() < Date.now();
        if (expired) {
          await db.query(
            `UPDATE online_course_checkout_tokens SET status='expired' WHERE token=$1`,
            [token]
          );
          await db.query("ROLLBACK");
          return res.status(400).json({ message: "Token expired" });
        }

        if (row.status !== "created") {
          await db.query("ROLLBACK");
          return res.status(400).json({ message: `Token is ${row.status}` });
        }

        const items = await db.query(
          `
          SELECT oc.section_id
          FROM online_course_checkout_items i
          JOIN online_course oc ON oc.online_course_id = i.online_course_id
          WHERE i.token = $1
          `,
          [token]
        );

        for (const it of items.rows) {
          const sectionId = it.section_id;
          const exists = await db.query(
            `SELECT 1 FROM enrollment WHERE student_id=$1 AND section_id=$2`,
            [studentId, sectionId]
          );
          if (!exists.rows.length) {
            await db.query(
              `
              INSERT INTO enrollment(student_id, section_id, enroll_date, status)
              VALUES ($1,$2,NOW(),'Active')
              `,
              [studentId, sectionId]
            );
          }
        }

        await db.query(
          `UPDATE online_course_checkout_tokens SET status='paid' WHERE token=$1`,
          [token]
        );

        await db.query("COMMIT");
        return res.json({ redirect: "/dashboards/student/online-courses?paid=1" });
      }

      const t = await db.query(
        `
      SELECT token, enrollment_id, student_id, amount, status, expires_at
      FROM payment_checkout_tokens
      WHERE token = $1
      FOR UPDATE
      `,
        [token]
      );

      if (!t.rows.length) {
        await db.query("ROLLBACK");
        return res.status(404).json({ message: "Token not found" });
      }

      const row = t.rows[0];
      if (row.student_id !== studentId) {
        await db.query("ROLLBACK");
        return res.status(403).json({ message: "Forbidden" });
      }

      const expired = new Date(row.expires_at).getTime() < Date.now();
      if (expired) {
        await db.query(
          `UPDATE payment_checkout_tokens SET status='expired' WHERE token=$1`,
          [token]
        );
        await db.query("ROLLBACK");
        return res.status(400).json({ message: "Token expired" });
      }

      if (row.status !== "created") {
        await db.query("ROLLBACK");
        return res.status(400).json({ message: `Token is ${row.status}` });
      }

      // Verify enrollment belongs to this student
      const own = await db.query(
        `SELECT 1 FROM enrollment WHERE enrollment_id=$1 AND student_id=$2`,
        [row.enrollment_id, studentId]
      );
      if (!own.rows.length) {
        await db.query("ROLLBACK");
        return res.status(403).json({ message: "Forbidden" });
      }

      // Mark fully paid
      await db.query(
        `UPDATE section_payments SET amount_paid = amount_due WHERE enrollment_id = $1`,
        [row.enrollment_id]
      );

      await db.query(
        `UPDATE payment_checkout_tokens SET status='paid' WHERE token=$1`,
        [token]
      );

      await db.query("COMMIT");

      // return where to go next
      res.json({ redirect: "/dashboards/student/payments?paid=1" });
    } catch (err) {
      await db.query("ROLLBACK");
      console.error("gateway confirm error:", err);
      res.status(500).json({ message: "Server error" });
    }
  }
);

/**
 * POST /gateway/cancel
 * body: { token }
 */
router.post(
  "/cancel",
  authenticate,
  authorize(["student"]),
  async (req, res) => {
    try {
      const { token, mode } = req.body;
      if (!token) return res.status(400).json({ message: "token required" });

      const studentId = req.user.id;

      // Online Courses cancel
      if (mode === "online_courses") {
        const t = await db.query(
          `SELECT student_id, status FROM online_course_checkout_tokens WHERE token=$1`,
          [token]
        );
        if (!t.rows.length)
          return res.status(404).json({ message: "Token not found" });
        if (t.rows[0].student_id !== studentId)
          return res.status(403).json({ message: "Forbidden" });

        if (t.rows[0].status === "created") {
          await db.query(
            `UPDATE online_course_checkout_tokens SET status='canceled' WHERE token=$1`,
            [token]
          );
        }

        return res.json({ redirect: "/cart?canceled=1" });
      }

      const t = await db.query(
        `SELECT student_id, status FROM payment_checkout_tokens WHERE token=$1`,
        [token]
      );
      if (!t.rows.length)
        return res.status(404).json({ message: "Token not found" });
      if (t.rows[0].student_id !== studentId)
        return res.status(403).json({ message: "Forbidden" });

      if (t.rows[0].status === "created") {
        await db.query(
          `UPDATE payment_checkout_tokens SET status='canceled' WHERE token=$1`,
          [token]
        );
      }

      res.json({ redirect: "/dashboards/student/payments?canceled=1" });
    } catch (err) {
      console.error("gateway cancel error:", err);
      res.status(500).json({ message: "Server error" });
    }
  }
);

module.exports = router;
