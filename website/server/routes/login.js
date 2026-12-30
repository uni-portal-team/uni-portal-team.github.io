const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("../db");
require("dotenv").config();

router.post("/", async (req, res) => {
  const { username, password } = req.body;
  try {
    // Common function to get user data

    const getUserData = async (table, email) => {
      const result = await pool.query(
        `SELECT * FROM ${table} WHERE email = $1`,
        [email]
      );
      return result.rows[0];
    };

    // Check all user types
    const admin = await getUserData("Admin", username);
    const professor = await getUserData("Professor", username);
    const student = await getUserData("Student", username);

    const user = admin || professor || student;
    if (!user) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid credentials" });
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid credentials" });
    }

    let token;

    // Determine role
    let role, userData;
    if (admin) {
      role = "admin";
      userData = {
        id: admin.id,
        name: admin.name,
        email: admin.email,
      };
      token = jwt.sign(
        {
          id: user.admin_id,
          email: user.email,
          role: role,
        },
        process.env.JWT_SECRET,
        { expiresIn: "1h" }
      );
    } else if (professor) {
      role = "professor";
      userData = {
        id: professor.id,
        name: `${professor.first_name} ${professor.last_name}`,
        email: professor.email,
      };
      token = jwt.sign(
        {
          id: user.professor_id,
          email: user.email,
          role: role,
        },
        process.env.JWT_SECRET,
        { expiresIn: "1h" }
      );
    } else if (student) {
      role = "student";
      userData = {
        id: student.id,
        name: `${student.first_name} ${student.last_name}`,
        email: student.email,
      };
      token = jwt.sign(
        {
          id: user.student_id,
          email: user.email,
          role: role,
        },
        process.env.JWT_SECRET,
        { expiresIn: "1h" }
      );
    }
    // Create JWT token

    // Set HTTP-only cookie
    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 3600000, // 1 hour
      sameSite: "strict",
    });

    return res.json({
      success: true,
      role: role,
      user: userData,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

module.exports = router;
