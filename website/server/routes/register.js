const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const pool = require("../db"); // Adjust to your DB connection file

router.post("/", async (req, res) => {
  const {
    person_type,
    first_name,
    last_name,
    email,
    password,
    date_of_birth,
    phone,
    address,
    national_code,
    student_number,
    professor_number,
    department_id,
  } = req.body;

  const hashedPassword = await bcrypt.hash(password, 10);
  try {
    const result = await pool.query(
      `INSERT INTO registration_requests (
        person_type, first_name, last_name, email, password,
        date_of_birth, phone, address, national_code,
        student_number, professor_number, department_id
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12
      )`,
      [
        person_type,
        first_name,
        last_name,
        email,
        hashedPassword,
        date_of_birth,
        phone,
        address,
        national_code,
        student_number,
        professor_number,
        department_id,
      ]
    );
    res.json({ message: "Registration request submitted successfully!" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Registration failed." });
  }
});

module.exports = router;
