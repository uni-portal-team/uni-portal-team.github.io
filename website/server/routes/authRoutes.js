const express = require("express");
const router = express.Router();
const { authenticate } = require("../middleware/authMiddleware");
const pool = require("../db");

// Get current user data
router.get("/me", authenticate, async (req, res) => {
  try {
    let userData;
    const { role, id } = req.user;

    switch (role) {
      case "admin":
        userData = await pool.query("SELECT * FROM Admin WHERE admin_id = $1", [id]);
        break;
      case "professor":
        userData = await pool.query(
          "SELECT professor_id, first_name, last_name, email FROM Professor WHERE professor_id = $1",
          [id]
        );
        break;
      case "student":
        userData = await pool.query(
          "SELECT student_id, first_name, last_name, email FROM Student WHERE student_id = $1",
          [id]
        );
        break;
      default:
        return res.status(400).json({ message: "Invalid role" });
    }

    if (userData.rows.length === 0) {
      return res.status(404).json({ message: "User not found" });
    }

    const user = userData.rows[0];
    res.json({
      id: user.id,
      name: user.name || `${user.first_name} ${user.last_name}`,
      email: user.email,
      role: role,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Logout route
router.post("/logout", (req, res) => {
  res.clearCookie("token");
  res.json({ message: "Logged out successfully" });
});

module.exports = router;
