// routes/departments.js
const express = require("express");
const router = express.Router();
const db = require("../db"); // your database connection

router.get("/", async (req, res) => {
  try {
    const rows = await db.query("SELECT department_id, name FROM department");
    res.json(rows.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load departments" });
  }
});

module.exports = router;
