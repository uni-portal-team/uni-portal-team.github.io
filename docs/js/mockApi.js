// website/server/public/js/mockApi.js
if (!localStorage.getItem("theme")) localStorage.setItem("theme", "dark");
(function () {
  const getRole = () => localStorage.getItem("demo_role") || "student";

  // Dynamic date helpers so calendar, donut, tasks, and exams NEVER go stale
  const NOW = new Date();
  const WEEKDAYS = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  const TODAY_DAY = WEEKDAYS[NOW.getDay()];
  const pad2 = (n) => String(n).padStart(2, "0");
  const isoDate = (offsetDays = 0) => {
    const d = new Date(
      NOW.getFullYear(),
      NOW.getMonth(),
      NOW.getDate() + offsetDays,
    );
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  };
  const isoDateTime = (offsetHours = 0) =>
    new Date(NOW.getTime() + offsetHours * 3600 * 1000).toISOString();
  const monthDate = (day) => {
    const maxDay = new Date(NOW.getFullYear(), NOW.getMonth() + 1, 0).getDate();
    const clamped = Math.min(Math.max(1, day), maxDay);
    return `${NOW.getFullYear()}-${pad2(NOW.getMonth() + 1)}-${pad2(clamped)}`;
  };

  const USERS = {
    student: {
      id: 101,
      user_id: 101,
      student_id: 101,
      student_number: "40112345",
      national_code: "228-491023-4",
      enrollment_year: 2023,
      first_name: "Alex",
      last_name: "Morgan",
      name: "Alex Morgan",
      full_name: "Alex Morgan",
      email: "alex.morgan@university.edu",
      phone: "+1 (555) 234-5678",
      date_of_birth: "2003-04-10T00:00:00Z",
      address: "420 University Ave, Apt 4B",
      role: "student",
      department_id: 1,
      department_name: "Computer Science & Engineering",
      major: "Computer Science & Engineering",
      gpa: 3.91,
      total_complete: 96,
      total_credits: 108,
    },
    professor: {
      id: 201,
      user_id: 201,
      professor_id: 201,
      first_name: "Dr. Sarah",
      last_name: "Chen",
      name: "Dr. Sarah Chen",
      full_name: "Dr. Sarah Chen",
      email: "s.chen@university.edu",
      phone: "+1 (555) 876-5432",
      role: "professor",
      department_id: 1,
      department_name: "Computer Science & Engineering",
      office: "Engineering Hall 412",
    },
    admin: {
      id: 1,
      user_id: 1,
      first_name: "System",
      last_name: "Admin",
      name: "System Admin",
      full_name: "System Admin",
      email: "admin@university.edu",
      role: "admin",
    },
  };

  const DB = {
    departments: [
      {
        id: 1,
        department_id: 1,
        name: "Computer Science & Engineering",
        department_name: "Computer Science & Engineering",
        code: "CSE",
      },
      {
        id: 2,
        department_id: 2,
        name: "Electrical Engineering",
        department_name: "Electrical Engineering",
        code: "EE",
      },
      {
        id: 3,
        department_id: 3,
        name: "Mathematics & Statistics",
        department_name: "Mathematics & Statistics",
        code: "MATH",
      },
      {
        id: 4,
        department_id: 4,
        name: "Data Science & AI",
        department_name: "Data Science & AI",
        code: "DS",
      },
    ],

    semesters: ["Fall 2026", "Spring 2026", "Fall 2025", "Spring 2025"],

    gpaSeries: {
      labels: [
        "Fall 2024",
        "Spring 2025",
        "Fall 2025",
        "Spring 2026",
        "Fall 2026",
      ],
      student: [3.62, 3.74, 3.83, 3.91, 3.96],
      dept_avg: [3.12, 3.19, 3.15, 3.24, 3.29],
    },

    courses: [
      {
        id: 1,
        course_id: 1,
        code: "CS301",
        course_code: "CS301",
        title: "Data Structures & Algorithms",
        course_name: "Data Structures & Algorithms",
        credits: 3,
        department_id: 1,
        department_name: "Computer Science & Engineering",
        prerequisites: [
          { prereq_id: 101, prereq_title: "Intro to Programming" },
        ],
      },
      {
        id: 2,
        course_id: 2,
        code: "CS410",
        course_code: "CS410",
        title: "Machine Learning",
        course_name: "Machine Learning",
        credits: 3,
        department_id: 1,
        department_name: "Computer Science & Engineering",
        prerequisites: [
          { prereq_id: 201, prereq_title: "Linear Algebra & Probability" },
        ],
      },
      {
        id: 3,
        course_id: 3,
        code: "CS320",
        course_code: "CS320",
        title: "Database Systems",
        course_name: "Database Systems",
        credits: 3,
        department_id: 1,
        department_name: "Computer Science & Engineering",
        prerequisites: [
          { prereq_id: 1, prereq_title: "Data Structures & Algorithms" },
        ],
      },
      {
        id: 4,
        course_id: 4,
        code: "CS350",
        course_code: "CS350",
        title: "Operating Systems",
        course_name: "Operating Systems",
        credits: 3,
        department_id: 1,
        department_name: "Computer Science & Engineering",
        prerequisites: [
          { prereq_id: 204, prereq_title: "Computer Architecture" },
        ],
      },
      {
        id: 5,
        course_id: 5,
        code: "EE210",
        course_code: "EE210",
        title: "Signals & Systems",
        course_name: "Signals & Systems",
        credits: 3,
        department_id: 2,
        department_name: "Electrical Engineering",
        prerequisites: [],
      },
      {
        id: 6,
        course_id: 6,
        code: "CS440",
        course_code: "CS440",
        title: "Distributed Systems",
        course_name: "Distributed Systems",
        credits: 3,
        department_id: 1,
        department_name: "Computer Science & Engineering",
        prerequisites: [{ prereq_id: 4, prereq_title: "Operating Systems" }],
      },
    ],

    // 3 Active courses scheduled on TODAY_DAY so the Learning Time Donut is always full & colorful
    enrollments: [
      {
        enrollment_id: 701,
        section_id: 10,
        course_id: 1,
        course_code: "CS301",
        course_title: "Data Structures & Algorithms",
        semester: "Fall 2026",
        professor_id: 201,
        professor_name: "Dr. Sarah Chen",
        day_of_week: TODAY_DAY,
        start_time: "09:00",
        end_time: "10:30",
        room: "Hall B-204",
        capacity: 40,
        enrollment_count: 34,
        status: "Active",
      },
      {
        enrollment_id: 702,
        section_id: 11,
        course_id: 2,
        course_code: "CS410",
        course_title: "Machine Learning",
        semester: "Fall 2026",
        professor_id: 202,
        professor_name: "Dr. David Miller",
        day_of_week: TODAY_DAY,
        start_time: "11:00",
        end_time: "12:30",
        room: "AI Lab 3",
        capacity: 35,
        enrollment_count: 29,
        status: "Active",
      },
      {
        enrollment_id: 703,
        section_id: 12,
        course_id: 3,
        course_code: "CS320",
        course_title: "Database Systems",
        semester: "Fall 2026",
        professor_id: 203,
        professor_name: "Dr. Elena Rostova",
        day_of_week: TODAY_DAY,
        start_time: "14:00",
        end_time: "15:30",
        room: "Room 305",
        capacity: 45,
        enrollment_count: 38,
        status: "Active",
      },
      {
        enrollment_id: 704,
        section_id: 13,
        course_id: 4,
        course_code: "CS350",
        course_title: "Operating Systems",
        semester: "Fall 2026",
        professor_id: 201,
        professor_name: "Dr. Sarah Chen",
        day_of_week: "Thursday",
        start_time: "10:00",
        end_time: "11:30",
        room: "Hall A-101",
        capacity: 50,
        enrollment_count: 42,
        status: "Active",
      },
      {
        enrollment_id: 705,
        section_id: 14,
        course_id: 5,
        course_code: "EE210",
        course_title: "Signals & Systems",
        semester: "Spring 2026",
        professor_id: 203,
        professor_name: "Dr. Elena Rostova",
        day_of_week: "Tuesday",
        start_time: "13:00",
        end_time: "14:30",
        room: "EE-202",
        capacity: 40,
        enrollment_count: 36,
        status: "Completed",
      },
      {
        enrollment_id: 706,
        section_id: 15,
        course_id: 6,
        course_code: "CS440",
        course_title: "Distributed Systems",
        semester: "Fall 2025",
        professor_id: 202,
        professor_name: "Dr. David Miller",
        day_of_week: "Monday",
        start_time: "15:00",
        end_time: "16:30",
        room: "Hall C-102",
        capacity: 35,
        enrollment_count: 30,
        status: "Dropped",
      },
    ],

    // Sections shown in Course Registration -> View Sections modal
    sectionsByCourse: {
      1: [
        {
          section_id: 10,
          day_of_week: "Monday",
          professor_name: "Dr. Sarah Chen",
          start_time: "09:00:00",
          end_time: "10:30:00",
          room: "Hall B-204",
          capacity: 40,
          enrollment_count: 34,
        },
        {
          section_id: 110,
          day_of_week: "Wednesday",
          professor_name: "Dr. David Miller",
          start_time: "14:00:00",
          end_time: "15:30:00",
          room: "Room 210",
          capacity: 35,
          enrollment_count: 22,
        },
      ],
      2: [
        {
          section_id: 11,
          day_of_week: "Tuesday",
          professor_name: "Dr. David Miller",
          start_time: "11:00:00",
          end_time: "12:30:00",
          room: "AI Lab 3",
          capacity: 35,
          enrollment_count: 29,
        },
        {
          section_id: 111,
          day_of_week: "Thursday",
          professor_name: "Dr. Sarah Chen",
          start_time: "15:00:00",
          end_time: "16:30:00",
          room: "AI Lab 1",
          capacity: 30,
          enrollment_count: 19,
        },
      ],
      3: [
        {
          section_id: 12,
          day_of_week: "Wednesday",
          professor_name: "Dr. Elena Rostova",
          start_time: "14:00:00",
          end_time: "15:30:00",
          room: "Room 305",
          capacity: 45,
          enrollment_count: 38,
        },
      ],
      4: [
        {
          section_id: 13,
          day_of_week: "Thursday",
          professor_name: "Dr. Sarah Chen",
          start_time: "10:00:00",
          end_time: "11:30:00",
          room: "Hall A-101",
          capacity: 50,
          enrollment_count: 42,
        },
      ],
    },

    // Assignments per section (mix of submitted & upcoming so progress bars + Upcoming Tasks both populate)
    assignmentsBySection: {
      10: [
        {
          assignment_id: 301,
          title: "HW 1: Dijkstra & Shortest Paths",
          description: "Implement Dijkstra & Bellman-Ford using a binary heap.",
          due_date: isoDate(-10) + "T23:59:00Z",
          max_points: 100,
          your_points: 97,
          submitted_at: isoDate(-12) + "T16:20:00Z",
          file_path: "uploads/hw1_graphs.pdf",
          original_filename: "hw1_graphs.pdf",
          submission_id: 401,
        },
        {
          assignment_id: 302,
          title: "HW 2: Dynamic Programming Suite",
          description:
            "Solve Knapsack, Edit Distance, and Matrix Chain Multiplication.",
          due_date: isoDate(-3) + "T23:59:00Z",
          max_points: 100,
          your_points: 94,
          submitted_at: isoDate(-4) + "T19:05:00Z",
          file_path: "uploads/hw2_dp.pdf",
          original_filename: "hw2_dp.pdf",
          submission_id: 402,
        },
        {
          assignment_id: 303,
          title: "HW 3: Network Flow & Max-Cut",
          description: "Implement Edmonds-Karp and analyze worst-case runtime.",
          due_date: isoDate(3) + "T23:59:00Z",
          max_points: 100,
          your_points: null,
          submitted_at: null,
          file_path: null,
          original_filename: null,
          submission_id: null,
        },
      ],
      11: [
        {
          assignment_id: 304,
          title: "Lab 1: Regularized Logistic Regression",
          description: "Implement L2 regularization and plot learning curves.",
          due_date: isoDate(-8) + "T23:59:00Z",
          max_points: 100,
          your_points: 98,
          submitted_at: isoDate(-9) + "T14:15:00Z",
          file_path: "uploads/lab1_ml.pdf",
          original_filename: "lab1_ml.pdf",
          submission_id: 403,
        },
        {
          assignment_id: 305,
          title: "Lab 2: CNN Image Classifier (PyTorch)",
          description:
            "Train a ResNet-style classifier on CIFAR-10 with data augmentation.",
          due_date: isoDate(5) + "T23:59:00Z",
          max_points: 100,
          your_points: null,
          submitted_at: null,
          file_path: null,
          original_filename: null,
          submission_id: null,
        },
      ],
      12: [
        {
          assignment_id: 306,
          title: "Project 1: ER Schema & Normalization",
          description: "Normalize hospital database schema to BCNF.",
          due_date: isoDate(-6) + "T23:59:00Z",
          max_points: 100,
          your_points: 95,
          submitted_at: isoDate(-7) + "T11:40:00Z",
          file_path: "uploads/db_schema.pdf",
          original_filename: "db_schema.pdf",
          submission_id: 404,
        },
        {
          assignment_id: 307,
          title: "Project 2: B+ Tree Index Engine",
          description:
            "Implement page splitting, range scans, and query benchmarks.",
          due_date: isoDate(8) + "T23:59:00Z",
          max_points: 100,
          your_points: null,
          submitted_at: null,
          file_path: null,
          original_filename: null,
          submission_id: null,
        },
      ],
      13: [
        {
          assignment_id: 308,
          title: "Lab 1: POSIX Threads & Mutexes",
          description: "Build a deadlock-free producer-consumer thread pool.",
          due_date: isoDate(-5) + "T23:59:00Z",
          max_points: 100,
          your_points: 92,
          submitted_at: isoDate(-6) + "T18:10:00Z",
          file_path: "uploads/os_threads.pdf",
          original_filename: "os_threads.pdf",
          submission_id: 405,
        },
      ],
    },

    // Calendar notes (always seeded for the current month!)
    calendarNotes: [
      {
        note_id: 1,
        note_date: isoDate(0),
        title: "Review ML Lecture Slides",
        note_text:
          "Focus on backpropagation & batch normalization before quiz.",
        reminder_time: "18:00",
        is_done: false,
      },
      {
        note_id: 2,
        note_date: isoDate(0),
        title: "Office Hours with Dr. Chen",
        note_text: "Ask about Network Flow HW3 edge cases (Room 412).",
        reminder_time: "15:30",
        is_done: true,
      },
      {
        note_id: 3,
        note_date: isoDate(2),
        title: "Submit Algorithms HW3",
        note_text: "Upload PDF + complexity benchmarks before midnight.",
        reminder_time: "21:00",
        is_done: false,
      },
      {
        note_id: 4,
        note_date: isoDate(4),
        title: "Database Study Group",
        note_text: "Library 3rd floor — practice SQL query plans & CTEs.",
        reminder_time: "16:00",
        is_done: false,
      },
      {
        note_id: 5,
        note_date: monthDate(15),
        title: "Midterm Grade Review",
        note_text: "Check updated lab scores in student portal.",
        reminder_time: "11:00",
        is_done: true,
      },
    ],

    // Grades table rows (used by student2.js)
    gradesBySemester: [
      {
        course: "Data Structures & Algorithms",
        semester: "Fall 2026",
        professor_number: "P-201",
        professor: "Dr. Sarah Chen",
        grade_value: "A",
        numeric_value: "19.50",
        credits: 3,
        section_id: 10,
      },
      {
        course: "Machine Learning",
        semester: "Fall 2026",
        professor_number: "P-202",
        professor: "Dr. David Miller",
        grade_value: "A",
        numeric_value: "19.25",
        credits: 3,
        section_id: 11,
      },
      {
        course: "Database Systems",
        semester: "Fall 2026",
        professor_number: "P-203",
        professor: "Dr. Elena Rostova",
        grade_value: "A-",
        numeric_value: "18.50",
        credits: 3,
        section_id: 12,
      },
      {
        course: "Operating Systems",
        semester: "Spring 2026",
        professor_number: "P-201",
        professor: "Dr. Sarah Chen",
        grade_value: "A",
        numeric_value: "19.00",
        credits: 3,
        section_id: 13,
      },
      {
        course: "Signals & Systems",
        semester: "Spring 2026",
        professor_number: "P-203",
        professor: "Dr. Elena Rostova",
        grade_value: "A-",
        numeric_value: "18.20",
        credits: 3,
        section_id: 14,
      },
      {
        course: "Computer Architecture",
        semester: "Fall 2025",
        professor_number: "P-202",
        professor: "Dr. David Miller",
        grade_value: "B+",
        numeric_value: "17.40",
        credits: 3,
        section_id: 10,
      },
    ],

    // Payments (used by studentPayments.js)
    payments: [
      {
        enrollment_id: 701,
        semester: "Fall 2026",
        course_title: "Data Structures & Algorithms",
        section_id: 10,
        credits: 3,
        amount_due: 450,
        amount_paid: 450,
        balance: 0,
        status: "Paid",
      },
      {
        enrollment_id: 702,
        semester: "Fall 2026",
        course_title: "Machine Learning",
        section_id: 11,
        credits: 3,
        amount_due: 480,
        amount_paid: 200,
        balance: 280,
        status: "Partial",
      },
      {
        enrollment_id: 703,
        semester: "Fall 2026",
        course_title: "Database Systems",
        section_id: 12,
        credits: 3,
        amount_due: 450,
        amount_paid: 0,
        balance: 450,
        status: "Unpaid",
      },
      {
        enrollment_id: 704,
        semester: "Spring 2026",
        course_title: "Operating Systems",
        section_id: 13,
        credits: 3,
        amount_due: 450,
        amount_paid: 450,
        balance: 0,
        status: "Paid",
      },
      {
        enrollment_id: 705,
        semester: "Spring 2026",
        course_title: "Signals & Systems",
        section_id: 14,
        credits: 3,
        amount_due: 420,
        amount_paid: 420,
        balance: 0,
        status: "Paid",
      },
    ],

    // Exams (dynamically timed so Available, Upcoming, and Past are ALWAYS populated)
    exams: [
      {
        exam_id: 501,
        id: 501,
        title: "Machine Learning Quiz 2 (Live Now)",
        course_title: "Machine Learning",
        section_id: 11,
        semester: "Fall 2026",
        start_at: isoDateTime(-1),
        end_at: isoDateTime(6),
        duration_minutes: 45,
        attempt_status: null,
        score: null,
        submitted_at: null,
        category: "available",
      },
      {
        exam_id: 502,
        id: 502,
        title: "Algorithms Final Practical",
        course_title: "Data Structures & Algorithms",
        section_id: 10,
        semester: "Fall 2026",
        start_at: isoDateTime(72),
        end_at: isoDateTime(74),
        duration_minutes: 120,
        attempt_status: null,
        score: null,
        submitted_at: null,
        category: "upcomig",
      },
      {
        exam_id: 503,
        id: 503,
        title: "Database Systems Final Exam",
        course_title: "Database Systems",
        section_id: 12,
        semester: "Fall 2026",
        start_at: isoDateTime(168),
        end_at: isoDateTime(170),
        duration_minutes: 90,
        attempt_status: null,
        score: null,
        submitted_at: null,
        category: "upcomig",
      },
      {
        exam_id: 504,
        id: 504,
        title: "Algorithms Midterm Exam",
        course_title: "Data Structures & Algorithms",
        section_id: 10,
        semester: "Fall 2026",
        start_at: isoDateTime(-240),
        end_at: isoDateTime(-238),
        duration_minutes: 90,
        attempt_status: "graded",
        score: 96,
        submitted_at: isoDateTime(-239),
        category: "past",
      },
      {
        exam_id: 505,
        id: 505,
        title: "Operating Systems Midterm",
        course_title: "Operating Systems",
        section_id: 13,
        semester: "Fall 2026",
        start_at: isoDateTime(-360),
        end_at: isoDateTime(-358),
        duration_minutes: 75,
        attempt_status: "graded",
        score: 91,
        submitted_at: isoDateTime(-359),
        category: "past",
      },
    ],

    // Online courses for Shop, Cart, and Owned Online Courses
    onlineCourses: [
      {
        online_course_id: 1,
        id: 1,
        title: "Full-Stack Node.js & PostgreSQL Bootcamp",
        description:
          "Build scalable REST APIs, cookie auth, and real-time dashboards from scratch.",
        price: 49,
        department_id: 1,
        department_name: "Computer Science & Engineering",
        instructor: "Dr. Sarah Chen",
        progress: 85,
        owned: true,
        image: "./photos/photo-1523240795612-9a054b0db644.jpeg",
        certificate_url: "./uploads/certificates/certif.pdf",
      },
      {
        online_course_id: 2,
        id: 2,
        title: "Applied Machine Learning & Deep Neural Nets",
        description:
          "Hands-on PyTorch labs covering CNNs, Transformers, and model evaluation.",
        price: 69,
        department_id: 4,
        department_name: "Data Science & AI",
        instructor: "Dr. David Miller",
        progress: 45,
        owned: true,
        image: "./photos/photo-1523240795612-9a054b0db644.jpeg",
        certificate_url: null,
      },
      {
        online_course_id: 3,
        id: 3,
        title: "SQL Query Tuning & Internals",
        description:
          "Master execution plans, CTEs, window functions, and B-Tree indexing.",
        price: 39,
        department_id: 1,
        department_name: "Computer Science & Engineering",
        instructor: "Dr. Elena Rostova",
        progress: 0,
        owned: false,
        image: "./photos/photo-1523240795612-9a054b0db644.jpeg",
        certificate_url: null,
      },
      {
        online_course_id: 4,
        id: 4,
        title: "Docker, Linux Networking & CI/CD",
        description:
          "Containerize full-stack apps and automate deployments with GitHub Actions.",
        price: 45,
        department_id: 1,
        department_name: "Computer Science & Engineering",
        instructor: "Dr. Sarah Chen",
        progress: 0,
        owned: false,
        image: "./photos/photo-1523240795612-9a054b0db644.jpeg",
        certificate_url: null,
      },
    ],

    students: [
      {
        id: 101,
        student_id: 101,
        first_name: "Alex",
        last_name: "Morgan",
        name: "Alex Morgan",
        email: "alex.morgan@university.edu",
        department_id: 1,
        department_name: "Computer Science & Engineering",
        gpa: 3.91,
      },
      {
        id: 102,
        student_id: 102,
        first_name: "Maya",
        last_name: "Patel",
        name: "Maya Patel",
        email: "maya.patel@university.edu",
        department_id: 1,
        department_name: "Computer Science & Engineering",
        gpa: 3.84,
      },
      {
        id: 103,
        student_id: 103,
        first_name: "Liam",
        last_name: "O'Connor",
        name: "Liam O'Connor",
        email: "liam.o@university.edu",
        department_id: 2,
        department_name: "Electrical Engineering",
        gpa: 3.68,
      },
      {
        id: 104,
        student_id: 104,
        first_name: "Sofia",
        last_name: "Alvarez",
        name: "Sofia Alvarez",
        email: "sofia.a@university.edu",
        department_id: 1,
        department_name: "Computer Science & Engineering",
        gpa: 3.95,
      },
    ],

    professors: [
      {
        id: 201,
        professor_id: 201,
        title: "Dr.",
        first_name: "Sarah",
        last_name: "Chen",
        name: "Dr. Sarah Chen",
        email: "s.chen@university.edu",
        department_id: 1,
        department_name: "Computer Science & Engineering",
      },
      {
        id: 202,
        professor_id: 202,
        title: "Dr.",
        first_name: "David",
        last_name: "Miller",
        name: "Dr. David Miller",
        email: "d.miller@university.edu",
        department_id: 1,
        department_name: "Computer Science & Engineering",
      },
      {
        id: 203,
        professor_id: 203,
        title: "Dr.",
        first_name: "Elena",
        last_name: "Rostova",
        name: "Dr. Elena Rostova",
        email: "e.rostova@university.edu",
        department_id: 2,
        department_name: "Electrical Engineering",
      },
    ],

    requests: [
      {
        id: 901,
        first_name: "Noah",
        last_name: "Kim",
        name: "Noah Kim",
        email: "noah.kim@university.edu",
        role: "student",
        department_name: "Computer Science & Engineering",
        status: "pending",
      },
    ],

    chatHistory: [
      {
        sender: "bot",
        role: "assistant",
        text: "Hi! Welcome to the live GitHub Pages demo. Explore any portal using the Demo View bar.",
      },
    ],
  };

  function buildStudyPlan(body = {}) {
    const daysCount = Math.min(
      Math.max(Number(body.plan_duration_days || 7), 1),
      14,
    );
    const dailyHours = Number(body.daily_available_hours || 3);
    const endDate = body.semester_end_date || isoDate(60);

    const blocksTemplates = [
      {
        start_time: "09:30",
        end_time: "11:00",
        course_title: "Data Structures & Algorithms",
        type: "Homework",
        focus: "Edmonds-Karp max-flow proof & coding",
        deliverable: "Pass all graph unit tests",
      },
      {
        start_time: "14:00",
        end_time: "15:30",
        course_title: "Machine Learning",
        type: "Exam Prep",
        focus: "Backprop, CNN receptive fields & regularization",
        deliverable: "Complete 15 practice quiz problems",
      },
      {
        start_time: "16:30",
        end_time: "18:00",
        course_title: "Database Systems",
        type: "Project",
        focus: "B+ Tree split & range scan benchmarks",
        deliverable: "Commit passing index tests",
      },
      {
        start_time: "19:00",
        end_time: "20:00",
        course_title: "Operating Systems",
        type: "Review",
        focus: "Virtual memory & page replacement policies",
        deliverable: "1-page summary sheet",
      },
    ];

    const planDays = [];
    for (let i = 0; i < daysCount; i++) {
      const b1 = blocksTemplates[i % blocksTemplates.length];
      const b2 = blocksTemplates[(i + 1) % blocksTemplates.length];
      planDays.push({
        date: isoDate(i),
        blocks: dailyHours >= 3 ? [b1, b2] : [b1],
      });
    }

    return {
      plan: {
        meta: {
          semester: "Fall 2026",
          generated_at: new Date().toISOString(),
          plan_start_date: isoDate(0),
          plan_end_date: isoDate(daysCount - 1),
          semester_end_date: endDate,
          plan_duration_days: daysCount,
          daily_available_hours: dailyHours,
        },
        inputs_used: {
          courses: DB.enrollments
            .filter((e) => e.status === "Active")
            .map((e) => ({
              course: {
                title: e.course_title,
                credits: 3,
                professor: e.professor_name,
              },
              section: {
                meetings: [
                  {
                    day_of_week: e.day_of_week,
                    start_time: e.start_time,
                    end_time: e.end_time,
                    room: e.room,
                  },
                ],
              },
            })),
          homeworks: [
            {
              title: "HW 3: Network Flow & Max-Cut",
              due_date: isoDate(3) + "T23:59:00Z",
            },
            {
              title: "Lab 2: CNN Image Classifier",
              due_date: isoDate(5) + "T23:59:00Z",
            },
            {
              title: "Project 2: B+ Tree Index Engine",
              due_date: isoDate(8) + "T23:59:00Z",
            },
          ],
          exams: [
            { title: "Machine Learning Quiz 2", date: isoDateTime(2) },
            { title: "Algorithms Final Practical", date: isoDateTime(72) },
          ],
          preferences: body.preferences || {
            focus: "Prioritize upcoming deadlines",
          },
        },
        recommendations: {
          course_load_commentary:
            "Balanced 12-credit technical load. Front-load Algorithms HW3 and ML Quiz 2 over the next 72 hours.",
          risk_flags: [
            "Algorithms HW3 and ML Quiz 2 overlap within the next 3 days.",
            "Reserve at least 4 hours for Database B+ Tree debugging before the deadline.",
          ],
        },
        plan: planDays,
      },
    };
  }

  const json = (data, status = 200) =>
    Promise.resolve(
      new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    );

  const originalFetch = window.fetch.bind(window);

  window.fetch = async function (input, init = {}) {
    const rawUrl =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input?.url || String(input);
    const method = (init.method || "GET").toUpperCase();

    let parsedUrl;
    try {
      parsedUrl = new URL(rawUrl, window.location.origin);
    } catch {
      return originalFetch(input, init);
    }

    const path = parsedUrl.pathname;
    const params = parsedUrl.searchParams;

    // Pass static assets through untouched
    if (
      path.match(/\.(html|css|js|png|jpg|jpeg|svg|mp4|pdf|woff2?|ttf|ico)$/i) ||
      path === "/"
    ) {
      return originalFetch(input, init);
    }

    let body = {};
    if (init.body && typeof init.body === "string") {
      try {
        body = JSON.parse(init.body);
      } catch {}
    }

    const currentUser = USERS[getRole()] || USERS.student;

    // --- AUTH ---
    if (
      path === "/api/auth/me" ||
      path === "/admin/me" ||
      path === "/professor/me" ||
      path === "/api/online-courses/me"
    ) {
      return json({
        authenticated: true,
        loggedIn: true,
        user: currentUser,
        ...currentUser,
      });
    }
    if (path === "/api/login" || path === "/api/register") {
      return json({
        success: true,
        message: "Demo login successful!",
        user: currentUser,
        role: currentUser.role,
      });
    }
    if (path === "/api/auth/logout") {
      return json({ success: true, message: "Logged out (Demo Mode)" });
    }

    // --- DEPARTMENTS & CONTACT ---
    if (path.endsWith("/departments")) return json(DB.departments);
    if (path === "/api/contact")
      return json({
        success: true,
        message: "Thanks! Message received in Demo Mode.",
      });

    // --- STUDENT PROFILE & GPA SERIES ---
    if (path === "/student/profile")
      return json(
        method === "GET"
          ? USERS.student
          : { success: true, message: "Profile updated (Demo Mode)" },
      );
    if (path === "/student/gpa/series") return json(DB.gpaSeries);

    // --- STUDENT CALENDAR NOTES (Full live CRUD in memory) ---
    if (path === "/student/calendar-notes") {
      if (method === "GET") {
        const month = params.get("month");
        const notes = month
          ? DB.calendarNotes.filter((n) =>
              String(n.note_date).startsWith(month),
            )
          : DB.calendarNotes;
        return json({ notes });
      }
      if (method === "POST") {
        const newNote = {
          note_id: Date.now(),
          note_date: body.note_date || isoDate(0),
          title: body.title || "New Note",
          note_text: body.note_text || "",
          reminder_time: body.reminder_time || null,
          is_done: !!body.is_done,
        };
        DB.calendarNotes.push(newNote);
        return json({ success: true, note: newNote });
      }
    }
    const calToggle = path.match(/^\/student\/calendar-notes\/(\d+)\/toggle$/);
    if (calToggle) {
      const id = Number(calToggle[1]);
      const note = DB.calendarNotes.find((n) => n.note_id === id);
      if (note) note.is_done = !note.is_done;
      return json({ success: true, note });
    }
    const calId = path.match(/^\/student\/calendar-notes\/(\d+)$/);
    if (calId) {
      const id = Number(calId[1]);
      if (method === "DELETE") {
        DB.calendarNotes = DB.calendarNotes.filter((n) => n.note_id !== id);
        return json({ success: true });
      }
      if (method === "PUT" || method === "PATCH") {
        const note = DB.calendarNotes.find((n) => n.note_id === id);
        if (note) Object.assign(note, body);
        return json({ success: true, note });
      }
    }

    // --- STUDENT COURSES, PREREQS & SECTIONS ---
    if (path === "/student/courses") return json(DB.courses);
    if (path.match(/^\/student\/courses\/\d+\/prerequisites\/check$/)) {
      return json({ meetsPrerequisites: true, unmetPrerequisites: [] });
    }
    const secMatch = path.match(/^\/student\/courses\/(\d+)\/sections$/);
    if (secMatch) {
      const cid = Number(secMatch[1]);
      return json(DB.sectionsByCourse[cid] || DB.sectionsByCourse[1]);
    }

    // --- STUDENT ENROLLMENTS ---
    if (path === "/student/enrollments") {
      if (method === "GET") {
        let list = DB.enrollments.slice();
        const filter = params.get("filter");
        const status = params.get("status");
        if (filter === "current")
          list = list.filter((e) => e.semester === "Fall 2026");
        if (filter === "past")
          list = list.filter((e) => e.semester !== "Fall 2026");
        if (status && status !== "All")
          list = list.filter(
            (e) => e.status.toLowerCase() === status.toLowerCase(),
          );
        return json(list);
      }
      return json({
        success: true,
        message: "Successfully registered for section (Demo Mode)!",
      });
    }
    if (path === "/student/enrollments/drop") {
      return json({
        success: true,
        message: "Dropped selected course(s) in Demo Mode.",
      });
    }

    // --- STUDENT ASSIGNMENTS ---
    const assignMatch = path.match(/^\/student\/assignments\/(\d+)$/);
    if (assignMatch) {
      const sid = Number(assignMatch[1]);
      return json({
        assignments:
          DB.assignmentsBySection[sid] || DB.assignmentsBySection[10],
      });
    }
    if (path === "/student/submit-assignment") {
      return json({
        success: true,
        message: "Assignment uploaded (Demo Mode)!",
      });
    }

    // --- STUDENT GRADES ---
    if (path === "/student/grades/semesters") {
      return json({
        success: true,
        semesters: DB.semesters.map((s) => ({ value: s })),
      });
    }
    const gradeSem = path.match(/^\/student\/grades\/by-semester\/(.+)$/);
    if (gradeSem) {
      const sem = decodeURIComponent(gradeSem[1]);
      const grades =
        sem === "All"
          ? DB.gradesBySemester
          : DB.gradesBySemester.filter((g) => g.semester === sem);
      return json({ success: true, grades });
    }
    if (path === "/student/grades") {
      return json({
        course_title: "Signals & Systems",
        section_id: Number(params.get("section_id") || 14),
        semester: "Spring 2026",
        final_grade: 94,
        assignments: [
          {
            assignment_name: "HW 1: Fourier Transform",
            submitted_on: isoDate(-40),
            points_awarded: 95,
            file_path: "hw1_fourier.pdf",
          },
          {
            assignment_name: "HW 2: Laplace & Z-Transform",
            submitted_on: isoDate(-25),
            points_awarded: 93,
            file_path: "hw2_laplace.pdf",
          },
        ],
      });
    }

    // --- STUDENT PAYMENTS ---
    if (path === "/student/payments/semesters") {
      return json({ semesters: ["Fall 2026", "Spring 2026"] });
    }
    if (path === "/student/payments") {
      const sem = params.get("semester");
      const payments =
        !sem || sem === "All"
          ? DB.payments
          : DB.payments.filter((p) => p.semester === sem);
      return json({ payments });
    }
    if (path === "/student/payments/checkout") {
      return json({ success: true, url: "./gatewayPayment.html?demo=1" });
    }
    if (path === "/student/payments/pay") {
      const p = DB.payments.find(
        (x) => x.enrollment_id === Number(body.enrollment_id),
      );
      if (p) {
        p.amount_paid = p.amount_due;
        p.balance = 0;
        p.status = "Paid";
      }
      return json({ success: true });
    }

    // --- STUDENT EXAMS ---
    const examResMatch = path.match(/^\/student\/exams\/(\d+)\/result$/);
    if (examResMatch) {
      const ex =
        DB.exams.find((e) => e.exam_id === Number(examResMatch[1])) ||
        DB.exams[3];
      return json({
        exam: ex,
        attempt: {
          score: ex.score ?? 96,
          status: "graded",
          submitted_at: ex.submitted_at || isoDateTime(-24),
        },
        results: [
          {
            type: "MCQ",
            points: 20,
            points_awarded: 20,
            prompt:
              "What is the time complexity of Dijkstra's algorithm with a binary heap?",
          },
          {
            type: "MCQ",
            points: 20,
            points_awarded: 20,
            prompt:
              "Which data structure guarantees O(log n) worst-case lookup?",
          },
          {
            type: "Short Answer",
            points: 30,
            points_awarded: 26,
            prompt:
              "Explain dynamic programming optimal substructure with an example.",
          },
          {
            type: "Coding",
            points: 30,
            points_awarded: 30,
            prompt: "Write topological sort using Kahn's algorithm.",
          },
        ],
      });
    }
    if (
      path === "/student/exams" ||
      path === "/student/exams/" ||
      path.startsWith("/student2/exams")
    ) {
      return json({ exams: DB.exams });
    }

    // --- AI ASSISTED SCHEDULE & CHAT ---
    if (path === "/api/ai/study-plan") return json(buildStudyPlan(body));
    if (path === "/api/ai/chat") {
      return json({
        reply: `Demo AI Assistant: Great question! Based on your Fall 2026 schedule (Algorithms, ML, Databases, OS), I recommend focusing on Algorithms HW3 first (due in 3 days) and reviewing ML Quiz 2 notes tonight.`,
      });
    }

    // --- ONLINE COURSES & SHOP ---
    if (path === "/api/online-courses/owned") {
      return json({ items: DB.onlineCourses.filter((c) => c.owned) });
    }
    if (path === "/api/online-courses/public/batch") {
      const idsParam = (params.get("ids") || "")
        .split(",")
        .map(Number)
        .filter(Boolean);
      const items = idsParam.length
        ? DB.onlineCourses.filter((c) => idsParam.includes(c.online_course_id))
        : DB.onlineCourses;
      return json({ items });
    }
    if (path.startsWith("/api/online-courses/public")) {
      const idMatch = path.match(/\/public\/(\d+)$/);
      if (idMatch)
        return json(
          DB.onlineCourses.find(
            (c) => c.online_course_id === Number(idMatch[1]),
          ) || DB.onlineCourses[0],
        );
      return json({ items: DB.onlineCourses });
    }
    if (path === "/api/online-courses/checkout") {
      return json({
        success: true,
        redirect: "./gatewayPayment.html?demo=1",
        url: "./gatewayPayment.html?demo=1",
      });
    }
    if (path.startsWith("/api/online-courses"))
      return json({ items: DB.onlineCourses });

    // --- GATEWAY ---
    if (path.startsWith("/gateway/"))
      return json({
        success: true,
        status: "paid",
        amount: 88,
        transactionId: "DEMO-TXN-2026",
      });

    // --- PROFESSOR (FULL DEMO COVERAGE) ---
    if (path === "/professor/currentSemester") {
      return json({ currentSemester: "Fall 2026", semester: "Fall 2026" });
    }

    if (path === "/professor/dashboard/summary") {
      return json({
        active_sections: 4,
        total_students: 143,
        pending_submissions: 7,
        upcoming_exams: 3,
        today_classes: DB.enrollments.filter(
          (e) => e.day_of_week === TODAY_DAY,
        ),
        pending_grading: [
          {
            title: "HW 3: Network Flow & Max-Cut",
            course_title: "Data Structures & Algorithms",
            section_id: 10,
            due_date: isoDate(3),
            ungraded_count: 4,
          },
          {
            title: "Lab 2: CNN Image Classifier",
            course_title: "Machine Learning",
            section_id: 11,
            due_date: isoDate(5),
            ungraded_count: 3,
          },
        ],
        upcoming_exams_list: [
          {
            exam_id: 501,
            title: "Machine Learning Quiz 2 (Live Now)",
            course_title: "Machine Learning",
            start_at: isoDateTime(-1),
            end_at: isoDateTime(6),
          },
          {
            exam_id: 502,
            title: "Algorithms Final Practical",
            course_title: "Data Structures & Algorithms",
            start_at: isoDateTime(72),
            end_at: isoDateTime(74),
          },
          {
            exam_id: 503,
            title: "Database Systems Final Exam",
            course_title: "Database Systems",
            start_at: isoDateTime(168),
            end_at: isoDateTime(170),
          },
        ],
        recent_submissions: [
          {
            student_name: "Alex Morgan",
            assignment_title: "HW 3: Network Flow",
            course_title: "Data Structures & Algorithms",
            submitted_at: isoDateTime(-2),
          },
          {
            student_name: "Maya Patel",
            assignment_title: "Lab 2: CNN Classifier",
            course_title: "Machine Learning",
            submitted_at: isoDateTime(-5),
          },
          {
            student_name: "Sofia Alvarez",
            assignment_title: "HW 3: Network Flow",
            course_title: "Data Structures & Algorithms",
            submitted_at: isoDateTime(-8),
          },
        ],
      });
    }

    if (path === "/professor/sections") {
      return json(DB.enrollments.filter((e) => e.status === "Active"));
    }

    if (path === "/professor/teaching-sections") {
      return json(
        DB.enrollments
          .filter((e) => e.status === "Active")
          .map((e) => ({
            ...e,
            section_name:
              e.course_title +
              " — Sec " +
              e.section_id +
              " (" +
              e.semester +
              ")",
          })),
      );
    }

    if (path === "/professor/grade-courses") return json(DB.courses);
    if (path.startsWith("/professor/grade-sections"))
      return json(DB.enrollments.filter((e) => e.status === "Active"));

    if (path.startsWith("/professor/gradebook")) {
      return json([
        {
          enrollment_id: 701,
          student_name: "Alex Morgan",
          student_number: "40112345",
          grade_value: "19.50",
        },
        {
          enrollment_id: 702,
          student_name: "Maya Patel",
          student_number: "40112346",
          grade_value: "18.75",
        },
        {
          enrollment_id: 703,
          student_name: "Liam O'Connor",
          student_number: "40112347",
          grade_value: "17.25",
        },
        {
          enrollment_id: 704,
          student_name: "Sofia Alvarez",
          student_number: "40112348",
          grade_value: "19.80",
        },
      ]);
    }

    if (path.startsWith("/professor/grade/")) {
      return json({ success: true, message: "Grade saved (Demo Mode)!" });
    }

    if (path.startsWith("/professor/section-changelogs")) {
      return json([
        {
          change_datetime: isoDate(-1) + " 14:22",
          student_number: "40112345",
          student_name: "Alex Morgan",
          old_value: "18.50",
          new_value: "19.50",
          course_title: "Data Structures & Algorithms",
          semester: "Fall 2026",
          changed_by: "Dr. Sarah Chen",
        },
        {
          change_datetime: isoDate(-3) + " 10:15",
          student_number: "40112346",
          student_name: "Maya Patel",
          old_value: "18.00",
          new_value: "18.75",
          course_title: "Data Structures & Algorithms",
          semester: "Fall 2026",
          changed_by: "Dr. Sarah Chen",
        },
        {
          change_datetime: isoDate(-6) + " 16:40",
          student_number: "40112347",
          student_name: "Liam O'Connor",
          old_value: "16.50",
          new_value: "17.25",
          course_title: "Machine Learning",
          semester: "Fall 2026",
          changed_by: "Dr. Sarah Chen",
        },
      ]);
    }

    if (path.startsWith("/professor/assignments")) {
      if (method === "POST")
        return json({
          success: true,
          message: "Assignment created (Demo Mode)!",
        });
      const m = path.match(/\/professor\/assignments\/(\d+)/);
      const sid = m ? Number(m[1]) : 10;
      return json(DB.assignmentsBySection[sid] || DB.assignmentsBySection[10]);
    }

    if (path.startsWith("/professor/submissions")) {
      if (method !== "GET")
        return json({
          success: true,
          message: "Submission grade saved (Demo Mode)!",
        });
      return json([
        {
          submission_id: 401,
          student_name: "Alex Morgan",
          student_number: "40112345",
          submitted_at: isoDateTime(-18),
          file_path: "./uploads/certificates/certif.pdf",
          original_filename: "alex_hw3.pdf",
          points_awarded: 97,
          max_points: 100,
        },
        {
          submission_id: 402,
          student_name: "Maya Patel",
          student_number: "40112346",
          submitted_at: isoDateTime(-12),
          file_path: "./uploads/certificates/certif.pdf",
          original_filename: "maya_hw3.pdf",
          points_awarded: 92,
          max_points: 100,
        },
        {
          submission_id: 403,
          student_name: "Sofia Alvarez",
          student_number: "40112348",
          submitted_at: isoDateTime(-5),
          file_path: "./uploads/certificates/certif.pdf",
          original_filename: "sofia_hw3.pdf",
          points_awarded: null,
          max_points: 100,
        },
      ]);
    }

    // --- PROFESSOR EXAMS, BUILD QUESTIONS & EXAM GRADING ---
    if (!DB.examQuestions) {
      DB.examQuestions = [
        {
          question_id: 801,
          question_type: "multiple_choice",
          difficulty: "medium",
          points: 20,
          prompt:
            "What is the time complexity of Dijkstra's algorithm using a binary heap?",
          choices: [
            { label: "A", text: "O(V^2)" },
            { label: "B", text: "O((V + E) log V)" },
            { label: "C", text: "O(V log E)" },
            { label: "D", text: "O(VE)" },
          ],
          correct_answer: "B",
        },
        {
          question_id: 802,
          question_type: "true_false",
          difficulty: "easy",
          points: 10,
          prompt:
            "A B+ Tree stores all actual data record pointers only in its leaf nodes.",
          choices: [],
          correct_answer: "True",
        },
        {
          question_id: 803,
          question_type: "descriptive",
          difficulty: "hard",
          points: 30,
          prompt:
            "Explain why L2 regularization (weight decay) helps prevent overfitting in neural networks.",
          choices: [],
          correct_answer:
            "Penalizes large weights, smoothing the decision boundary.",
        },
      ];
      DB.examAttempts = [
        {
          attempt_id: 901,
          exam_id: 501,
          student_name: "Alex Morgan",
          status: "submitted",
          submitted_at: isoDateTime(-3),
          score: 30,
        },
        {
          attempt_id: 902,
          exam_id: 501,
          student_name: "Maya Patel",
          status: "graded",
          submitted_at: isoDateTime(-6),
          score: 56,
        },
        {
          attempt_id: 903,
          exam_id: 501,
          student_name: "Sofia Alvarez",
          status: "submitted",
          submitted_at: isoDateTime(-1),
          score: 30,
        },
      ];
      DB.attemptAnswers = [
        {
          question_id: 801,
          type: "multiple_choice",
          difficulty: "medium",
          max_points: 20,
          prompt:
            "What is the time complexity of Dijkstra's algorithm using a binary heap?",
          selected_label: "B",
          selected_text: "O((V + E) log V)",
          correct_label: "B",
          is_correct: true,
          points_awarded: 20,
        },
        {
          question_id: 802,
          type: "true_false",
          difficulty: "easy",
          max_points: 10,
          prompt:
            "A B+ Tree stores all actual data record pointers only in its leaf nodes.",
          answer_text: "True",
          correct_answer: "True",
          is_correct: true,
          points_awarded: 10,
        },
        {
          question_id: 803,
          type: "descriptive",
          difficulty: "hard",
          max_points: 30,
          prompt:
            "Explain why L2 regularization (weight decay) helps prevent overfitting in neural networks.",
          answer_text:
            "L2 regularization adds a squared-magnitude penalty (lambda * ||w||^2) to the loss function, discouraging overly large weights and reducing model variance.",
          points_awarded: 26,
        },
      ];
    }

    if (path === "/professor/exams/question-bank") {
      return json(DB.examQuestions);
    }
    if (path === "/professor/exams/ai-generate") {
      return json({
        questions: [
          {
            question_type: "multiple_choice",
            difficulty: "medium",
            prompt:
              "Which algorithm finds a Minimum Spanning Tree in O(E log V) time?",
            choices: [
              { label: "A", text: "Bellman-Ford" },
              { label: "B", text: "Kruskal's" },
              { label: "C", text: "Floyd-Warshall" },
              { label: "D", text: "DFS" },
            ],
            correct_answer: "B",
            explanation: "Kruskal's sorts edges and uses Union-Find.",
          },
        ],
      });
    }
    if (path.match(/^\/professor\/exams\/attempts\/\d+\/grade$/)) {
      if (Array.isArray(body.grades)) {
        body.grades.forEach((g) => {
          const ans = DB.attemptAnswers.find(
            (a) => a.question_id === Number(g.question_id),
          );
          if (ans) ans.points_awarded = Number(g.points_awarded);
        });
      }
      const total = DB.attemptAnswers.reduce(
        (s, a) => s + Number(a.points_awarded || 0),
        0,
      );
      DB.examAttempts[0].score = total;
      DB.examAttempts[0].status = "graded";
      return json({ success: true, score: total });
    }
    const attDetail = path.match(/^\/professor\/exams\/attempts\/(\d+)$/);
    if (attDetail) {
      const att =
        DB.examAttempts.find((a) => a.attempt_id === Number(attDetail[1])) ||
        DB.examAttempts[0];
      return json({
        attempt: {
          ...att,
          exam_title: "Machine Learning Quiz 2",
          course_title: "Machine Learning",
          section_id: 11,
          semester: "Fall 2026",
        },
        answers: DB.attemptAnswers,
      });
    }
    if (path.match(/^\/professor\/exams\/\d+\/attempts$/)) {
      return json(DB.examAttempts);
    }
    if (path.match(/^\/professor\/exams\/\d+\/questions\/\d+$/)) {
      const qid = Number(path.split("/").pop());
      DB.examQuestions = DB.examQuestions.filter((q) => q.question_id !== qid);
      return json({ success: true });
    }
    if (path.match(/^\/professor\/exams\/\d+\/questions$/)) {
      const newQ = { question_id: Date.now(), points: 10, ...body };
      DB.examQuestions.push(newQ);
      return json({ success: true, question: newQ });
    }
    const singleExam = path.match(/^\/professor\/exams\/(\d+)$/);
    if (singleExam) {
      const ex =
        DB.exams.find((e) => e.exam_id === Number(singleExam[1])) ||
        DB.exams[0];
      return json({
        exam: { ...ex, status: "published" },
        questions: DB.examQuestions,
      });
    }
    if (path === "/professor/exams") {
      if (method === "POST") {
        const created = {
          exam_id: Date.now(),
          id: Date.now(),
          status: "draft",
          duration_minutes: 60,
          ...body,
        };
        DB.exams.unshift(created);
        return json({ success: true, exam: created });
      }
      return json(
        DB.exams.map((e) => ({
          ...e,
          status: e.category === "past" ? "closed" : "published",
        })),
      );
    }

    // --- ADMIN & REPORTS ---
    if (path === "/admin/requests") return json(DB.requests);
    if (path === "/admin/courses") return json(DB.courses);
    if (path === "/admin/sections") return json(DB.enrollments);
    if (path === "/admin/students") return json(DB.students);
    if (path === "/admin/professors") return json(DB.professors);
    if (path === "/admin/payments/semesters")
      return json({ semesters: ["Fall 2026", "Spring 2026"] });
    if (path.startsWith("/admin/payments"))
      return json({ payments: DB.payments });
    if (path.startsWith("/admin/exams")) return json({ exams: DB.exams });
    if (path === "/admin/reports" || path.startsWith("/report/")) {
      return json({
        totalStudents: 1240,
        totalProfessors: 86,
        totalCourses: 64,
        averageGpa: 3.74,
        students: DB.students,
        professors: DB.professors,
      });
    }

    // --- CHAT WIDGET ---
    if (path.startsWith("/api/chat")) {
      if (path.includes("/sessions"))
        return json([
          {
            visitorId: "demo-1",
            name: "Alex Morgan",
            lastMessage: "When is the final exam?",
          },
        ]);
      if (path.includes("/history")) return json(DB.chatHistory);
      if (path.includes("/identify"))
        return json({ visitorId: "demo-1", success: true });
      return json({
        success: true,
        reply: "Demo Mode: Support chat is simulated on GitHub Pages.",
      });
    }

    if (method !== "GET")
      return json({ success: true, message: "Saved in Demo Mode." });
    return json([]);
  };

  // --- FLOATING DEMO SWITCHER BAR ---
  window.addEventListener("DOMContentLoaded", () => {
    const bar = document.createElement("div");
    bar.style.cssText =
      "position:fixed;bottom:14px;right:14px;z-index:99999;background:#111827;color:#fff;padding:8px 12px;border-radius:10px;font:12px/1.4 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3);display:flex;gap:8px;align-items:center;flex-wrap:wrap;";
    bar.innerHTML = `
      <span style="opacity:.75;font-weight:600;">Demo View:</span>
      <button data-role="student" data-href="./student.html" style="cursor:pointer;border:0;border-radius:6px;padding:4px 8px;background:#2563eb;color:#fff;">Student</button>
      <button data-role="professor" data-href="./professor.html" style="cursor:pointer;border:0;border-radius:6px;padding:4px 8px;background:#7c3aed;color:#fff;">Professor</button>
      <button data-role="admin" data-href="./admin.html" style="cursor:pointer;border:0;border-radius:6px;padding:4px 8px;background:#059669;color:#fff;">Admin</button>
      <button data-role="student" data-href="./shop.html" style="cursor:pointer;border:0;border-radius:6px;padding:4px 8px;background:#d97706;color:#fff;">Shop</button>
      <button data-role="student" data-href="./index.html" style="cursor:pointer;border:0;border-radius:6px;padding:4px 8px;background:#374151;color:#fff;">Home</button>
    `;
    bar.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      localStorage.setItem("demo_role", btn.dataset.role);
      window.location.href = btn.dataset.href;
    });
    document.body.appendChild(bar);
  });
})();
