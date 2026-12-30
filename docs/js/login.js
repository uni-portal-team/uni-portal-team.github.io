document
  .getElementById("loginForm")
  .addEventListener("submit", async function (e) {
    e.preventDefault();

    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value.trim();
    const errorMsg = document.getElementById("errorMsg");

    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
        credentials: "include", // Important for cookies
      });

      const data = await res.json();

      if (!res.ok) {
        errorMsg.textContent = data.message;
        return;
      }

      // Store user data in localStorage (excluding sensitive info)
      console.log(localStorage.setItem("user", JSON.stringify(data.user)));

      // Redirect to dashboards
      switch (data.role) {
        case "admin":
          window.location.href = "/admin/dashboard.html";
          break;
        case "professor":
          window.location.href = "/professor/dashboard.html";
          break;
        case "student":
        default:
          window.location.href = "/student/dashboard.html";
      }
    } catch (err) {
      console.error(err);
      errorMsg.textContent = "Login failed.";
    }
  });
