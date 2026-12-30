// website/server/server.js
require("dotenv").config();

const express = require("express");
const path = require("path");
const cookieParser = require("cookie-parser");
const cors = require("cors");

const app = express();

// --------------------
// Middlewares
// --------------------
app.use(
  cors({
    origin: true, // or set to your frontend origin
    credentials: true, // crucial for cookies
  })
);

app.use(cookieParser());
// Increase payload limit to support small base64 uploads (e.g., certificate images)
app.use(express.json({ limit: "30mb" }));
app.use(express.urlencoded({ extended: true, limit: "30mb" }));

// Serve static files from ./public
app.use(express.static("public"));

// --------------------
// API routes
// --------------------
const loginRoute = require("./routes/login");
app.use("/api/login", loginRoute);

const registerRoute = require("./routes/register");
app.use("/api/register", registerRoute);

const departmentRoute = require("./routes/departments");
app.use("/api/departments", departmentRoute);

const authRoutes = require("./routes/authRoutes");
app.use("/api/auth", authRoutes);

const aiRoutes = require("./routes/aiRoutes");
app.use("/api/ai", aiRoutes);

const chatRoute = require("./routes/chat");
app.use("/api/chat", chatRoute);

const gatewayRoute = require("./routes/gateway");
app.use("/gateway", gatewayRoute);

// ✅ Online Courses (shop/cart/learning)
const onlineCoursesRoute = require("./routes/onlineCourses");
app.use("/api/online-courses", onlineCoursesRoute);

const contactRoute = require("./routes/contact");
app.use("/api", contactRoute);

// --------------------
// App routes (non-API)
// --------------------
app.get("/dashboards/student/exams/take", (req, res) => {
  res.sendFile(path.join(__dirname, "./public/html/student_take_exam.html"));
});

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "./public/html/index.html"));
});

// ✅ Shop pages
app.get("/shop", (req, res) => {
  res.sendFile(path.join(__dirname, "./public/html/shop.html"));
});

app.get("/cart", (req, res) => {
  res.sendFile(path.join(__dirname, "./public/html/cart.html"));
});

app.get("/login", (req, res) => {
  res.sendFile(path.join(__dirname, "./public/html/login.html"));
});

app.get("/register", (req, res) => {
  res.sendFile(path.join(__dirname, "./public/html/register.html"));
});
app.get("/dashboards/student/payments", (req, res) => {
  res.sendFile(path.join(__dirname, "./public/html/studentPayments.html"));
});

// --------------------
// Feature modules
// --------------------
const adminRoute = require("./routes/admin");
app.use("/admin", adminRoute);

const reportRoute = require("./routes/report");
app.use("/report", reportRoute);

// ✅ NEW: Professor Exam Manager routes
// NOTE: mount BEFORE /professor to avoid route conflicts
const examsRoute = require("./routes/exams");
app.use("/professor/exams", examsRoute);
// ✅ Admin can also use the same Exam Manager module
app.use("/admin/exams", examsRoute);

const professorRoute = require("./routes/professor");
app.use("/professor", professorRoute);
const studentExamsRoute = require("./routes/studentExams");
app.use("/student/exams", studentExamsRoute);

// ✅ Student exams for the newer Exam module (used by Online Courses)
const studentExamsV2Route = require("./routes/studentExamsV2");
app.use("/student2/exams", studentExamsV2Route);

const studentRoute = require("./routes/student");
app.use("/student", studentRoute);

// --------------------
// Dashboard routes
// --------------------
app.get("/dashboards/student/exams", (req, res) => {
  res.sendFile(path.join(__dirname, "./public/html/student_exams.html"));
});

// ✅ NEW: Take exam (v2) - used by Online Courses
app.get("/dashboards/student/exams/take2", (req, res) => {
  res.sendFile(path.join(__dirname, "./public/html/student_take_exam_v2.html"));
});

// ✅ Student Online Courses
app.get("/dashboards/student/online-courses", (req, res) => {
  res.sendFile(
    path.join(__dirname, "./public/html/student_online_courses.html")
  );
});
app.get("/dashboards/student/online-course", (req, res) => {
  res.sendFile(
    path.join(__dirname, "./public/html/student_online_course.html")
  );
});

app.get("/dashboards/student", (req, res) => {
  res.sendFile(path.join(__dirname, "./public/html/student.html"));
});

app.get("/dashboards/professor", (req, res) => {
  res.sendFile(path.join(__dirname, "./public/html/professor.html"));
});
// ✅ NEW: Professor Grading page
app.get("/dashboards/professor/grading", (req, res) => {
  res.sendFile(path.join(__dirname, "./public/html/professor_grading.html"));
});

// ✅ NEW: Exam Manager page for professor
app.get("/dashboards/professor/exams", (req, res) => {
  res.sendFile(path.join(__dirname, "./public/html/exam_manager.html"));
});

app.get("/dashboards/admin", (req, res) => {
  res.sendFile(path.join(__dirname, "./public/html/admin.html"));
});

// ✅ Admin Online Courses + Exams
app.get("/dashboards/admin/online-courses", (req, res) => {
  res.sendFile(path.join(__dirname, "./public/html/admin_online_courses.html"));
});
app.get("/dashboards/admin/online-exams", (req, res) => {
  res.sendFile(path.join(__dirname, "./public/html/admin_exam_manager.html"));
});

// --------------------
// 404 handler route module (MUST be last)
// --------------------
const notFoundRoute = require("./routes/notFound");
app.use(notFoundRoute);


// --------------------
// Start server
// --------------------
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
