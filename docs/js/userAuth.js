async function getCurrentUser() {
  try {
    const response = await fetch("/api/auth/me", {
      credentials: "include",
    });

    if (!response.ok) {
      if (response.status === 401) {
        window.location.href = "/login.html";
      }
      return null;
    }

    return await response.json();
  } catch (err) {
    console.error("Error fetching user:", err);
    window.location.href = "/login.html";
    return null;
  }
}

function setupLogout() {
  const logoutBtn = document.getElementById("logout-btn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
      try {
        await fetch("/api/auth/logout", {
          method: "POST",
          credentials: "include",
        });
        localStorage.removeItem("user");
        window.location.href = "/login.html";
      } catch (err) {
        console.error("Logout failed:", err);
      }
    });
  }
}

// Initialize when DOM is loaded
document.addEventListener("DOMContentLoaded", () => {
  setupLogout();
});

// Export for use in other scripts if needed
export { getCurrentUser };
