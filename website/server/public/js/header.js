(function () {
  const burger = document.getElementById("burger");
  const navLinks = document.getElementById("navLinks");
  const navAuth = document.getElementById("navAuth");

    const themeToggle = document.getElementById("themeToggle");

  function getPreferredTheme() {
    try {
      const saved = localStorage.getItem("theme");
      if (saved === "light" || saved === "dark") return saved;
    } catch (_) {}
    const prefersDark =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    return prefersDark ? "dark" : "light";
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);

    const themeIcon = document.getElementById("themeIcon");
    if (themeIcon) {
      if (theme === "dark") {
        themeIcon.classList.remove("fa-moon");
        themeIcon.classList.add("fa-sun");
      } else {
        themeIcon.classList.remove("fa-sun");
        themeIcon.classList.add("fa-moon");
      }
    }
  }

  // Init theme on every page load
  applyTheme(getPreferredTheme());

  // Toggle (and persist)
  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      const current =
        document.documentElement.getAttribute("data-theme") || "light";
      const next = current === "dark" ? "light" : "dark";
      try {
        localStorage.setItem("theme", next);
      } catch (_) {}
      applyTheme(next);
    });
  }
  // --- Mobile menu toggle ---
  if (burger && navLinks) {
    burger.addEventListener("click", () => {
      const open = navLinks.classList.toggle("open");
      burger.setAttribute("aria-expanded", open ? "true" : "false");
    });

    // Close menu when clicking a link (mobile)
    navLinks.addEventListener("click", (e) => {
      const a = e.target.closest("a");
      if (!a) return;
      navLinks.classList.remove("open");
      burger.setAttribute("aria-expanded", "false");
    });

    // Close menu on outside click
    document.addEventListener("click", (e) => {
      const within = e.target.closest("#siteHeader");
      if (!within) {
        navLinks.classList.remove("open");
        burger.setAttribute("aria-expanded", "false");
      }
    });
  }

  // --- Active link highlight (basic) ---
  try {
    const path = window.location.pathname;
    const links = navLinks ? navLinks.querySelectorAll("a[href]") : [];
    links.forEach((a) => {
      const href = a.getAttribute("href") || "";
      // mark exact main routes
      if (
        (href === "/shop" && path === "/shop") ||
        (href === "/cart" && path === "/cart")
      ) {
        a.classList.add("active");
      }
      // for homepage anchors, only set active on "/"
      if (
        path === "/" &&
        href.startsWith("/#") &&
        window.location.hash === href.replace("/", "")
      ) {
        a.classList.add("active");
      }
    });
  } catch (_) {}

  // --- Auth / Account menu ---
  function roleDashboard(role) {
    if (role === "admin") return "/dashboards/admin";
    if (role === "professor") return "/dashboards/professor";
    return "/dashboards/student";
  }

  function roleShortcuts(role) {
    if (role === "admin") {
      return [
        { label: "Dashboard", href: "/dashboards/admin" },
        { label: "Online Courses", href: "/dashboards/admin/online-courses" },
        { label: "Online Exams", href: "/dashboards/admin/online-exams" },
      ];
    }
    if (role === "professor") {
      return [
        { label: "Dashboard", href: "/dashboards/professor" },
        { label: "Exams", href: "/dashboards/professor/exams" },
        { label: "Grading", href: "/dashboards/professor/grading" },
      ];
    }
    // student default
    return [
      { label: "Dashboard", href: "/dashboards/student" },
      { label: "Online Courses", href: "/dashboards/student/online-courses" },
      { label: "Exams", href: "/dashboards/student/exams" },
      { label: "Payments", href: "/dashboards/student/payments" },
    ];
  }

  function safeText(v) {
    return String(v || "").replace(/[<>]/g, "");
  }

  function renderLoggedOut() {
    if (!navAuth) return;
    navAuth.innerHTML = `
      <a href="/login" class="nav__btn" id="navLoginBtn">LOGIN</a>
      <a href="/register" class="nav__btn nav__btn--ghost" id="navRegisterBtn">REGISTER</a>
    `;
  }

  function renderLoggedIn(user) {
    if (!navAuth) return;

    const role = user?.role || "student";
    const name = user?.name || user?.fullName || user?.username || "Account";
    const shortcuts = roleShortcuts(role);

    const itemsHtml = shortcuts
      .map(
        (x) => `
        <a class="account__item" href="${x.href}">
          <span class="account__dot" aria-hidden="true"></span>
          <span>${safeText(x.label)}</span>
        </a>
      `
      )
      .join("");

    navAuth.innerHTML = `
      <div class="account" id="accountWrap">
        <button class="account__btn" id="accountBtn" aria-label="Account" title="Account">
          <!-- user icon -->
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20 21a8 8 0 0 0-16 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            <path d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
          </svg>
        </button>

        <div class="account__menu" id="accountMenu" role="menu" aria-label="Account menu">
          <div class="account__top">
            <div class="account__name">${safeText(name)}</div>
            <div class="account__role">${safeText(role)}</div>
          </div>

          ${itemsHtml}

          <button class="account__item account__item--danger" id="logoutBtn" type="button">
            <span class="account__dot" aria-hidden="true" style="background: rgba(255,77,109,0.95); box-shadow: 0 0 0 4px rgba(255,77,109,0.18);"></span>
            <span>Logout</span>
          </button>
        </div>
      </div>
    `;

    // Click on icon -> go to dashboard (your requirement)
    const accountBtn = document.getElementById("accountBtn");
    const accountWrap = document.getElementById("accountWrap");
    const logoutBtn = document.getElementById("logoutBtn");

    if (accountBtn) {
      accountBtn.addEventListener("click", (e) => {
        e.preventDefault();

        // First click: open menu
        if (!accountWrap.classList.contains("open")) {
          accountWrap.classList.add("open");
          return;
        }

        // Second click (menu already open): go dashboard
        window.location.href = roleDashboard(role);
      });
    }

    // Logout
    if (logoutBtn) {
      logoutBtn.addEventListener("click", async () => {
        try {
          await fetch("/api/auth/logout", {
            method: "POST",
            credentials: "include",
          });
        } catch (_) {
          // even if request fails, proceed with local logout
        }
        try {
          localStorage.removeItem("user");
        } catch (_) {}
        window.location.href = "/login";
      });
    }

    // Close menu if clicked outside (desktop/touch)
    document.addEventListener("click", (e) => {
      if (!accountWrap) return;
      const inside = e.target.closest("#accountWrap");
      if (!inside) accountWrap.classList.remove("open");
    });
  }

  async function getUser() {
    try {
      const res = await fetch("/api/auth/me", { credentials: "include" });

      // ✅ Logged in
      if (res.ok) {
        const user = await res.json();
        try {
          localStorage.setItem("user", JSON.stringify(user));
        } catch (_) {}
        return user;
      }

      // ❌ Not logged in (Unauthorized)
      if (res.status === 401) {
        try {
          localStorage.removeItem("user");
        } catch (_) {}
        // remove account icon and show login/register
        renderLoggedOut();
        return null;
      }

      // Other errors => treat as logged out
      try {
        localStorage.removeItem("user");
      } catch (_) {}
      renderLoggedOut();
      return null;
    } catch (_) {
      // Network/server down => safest is show logged out UI
      try {
        localStorage.removeItem("user");
      } catch (_) {}
      renderLoggedOut();
      return null;
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const user = await getUser();
    if (user && user.role) renderLoggedIn(user);
    else renderLoggedOut();
  });
})();
async function getCurrentUser() {
  try {
    const response = await fetch("/api/auth/me", { credentials: "include" });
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
