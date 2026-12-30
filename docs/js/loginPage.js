document.addEventListener("DOMContentLoaded", () => {
  document.body.classList.add("is-loaded"); // ✅ triggers entrance animations

  // --- Show / Hide password (Font Awesome) ---
  const passwordInput = document.getElementById("password");
  const toggleBtn = document.getElementById("togglePassword");
  const eyeIcon = document.getElementById("eyeIcon");

  if (toggleBtn && passwordInput && eyeIcon) {
    toggleBtn.addEventListener("click", () => {
      const isHidden = passwordInput.type === "password";
      passwordInput.type = isHidden ? "text" : "password";

      toggleBtn.setAttribute(
        "aria-label",
        isHidden ? "Hide password" : "Show password"
      );
      toggleBtn.setAttribute(
        "title",
        isHidden ? "Hide password" : "Show password"
      );

      eyeIcon.classList.toggle("fa-eye", !isHidden);
      eyeIcon.classList.toggle("fa-eye-slash", isHidden);
    });
  }

  // --- Login submit (same behavior) ---
  document.getElementById("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;

    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: form.username.value,
        password: form.password.value,
      }),
    });

    const data = await res.json();
    if (data.success) {
      window.location.href = `/dashboards/${data.role}`;
    } else {
      document.getElementById("error").textContent = data.message;
    }
  });
});
