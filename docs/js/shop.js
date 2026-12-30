const CART_KEY = "oc_cart_v1";

function readCart() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    const ids = raw ? JSON.parse(raw) : [];
    return Array.isArray(ids) ? ids.map((x) => Number(x)).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function writeCart(ids) {
  localStorage.setItem(CART_KEY, JSON.stringify(ids));
}

function setCartCount() {
  const c = readCart().length;
  const el = document.getElementById("cartCount");
  if (el) el.textContent = String(c);
}

async function getMe() {
  try {
    const r = await fetch("/api/online-courses/me", { credentials: "include" });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

async function loadDepartments() {
  const sel = document.getElementById("departmentSelect");
  if (!sel) return;

  try {
    const r = await fetch("/admin/departments");
    const data = await r.json();
    (Array.isArray(data) ? data : []).forEach((d) => {
      const opt = document.createElement("option");
      opt.value = String(d.department_id);
      opt.textContent = d.name;
      sel.appendChild(opt);
    });
  } catch {
    // ignore
  }
}

function money(n) {
  const x = Number(n || 0);
  return x.toFixed(2);
}

function renderCourses(courses, me) {
  const grid = document.getElementById("coursesGrid");
  const msg = document.getElementById("shopMsg");
  if (!grid) return;

  grid.innerHTML = "";
  if (!courses.length) {
    if (msg) msg.textContent = "No courses found.";
    return;
  }
  if (msg) msg.textContent = "";

  const cartIds = new Set(readCart());

  courses.forEach((c) => {
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <div class="pill">${c.department_name}</div>
      <h3>${c.title}</h3>
      <p class="muted">${c.short_description || ""}</p>
      <div class="row">
        <div class="price">€ ${money(c.price)}</div>
        <button class="btn btn--secondary" type="button"></button>
      </div>
    `;

    const btn = card.querySelector("button");
    const inCart = cartIds.has(Number(c.online_course_id));

    if (!me?.authenticated || me?.role !== "student") {
      btn.textContent = "Register to buy";
      btn.addEventListener("click", () => {
        window.location.href = "./register.html";
      });
    } else {
      btn.textContent = inCart ? "In cart" : "Add to cart";
      btn.disabled = inCart;
      btn.addEventListener("click", () => {
        const ids = readCart();
        if (!ids.includes(Number(c.online_course_id))) {
          ids.push(Number(c.online_course_id));
          writeCart(ids);
          setCartCount();
          btn.textContent = "In cart";
          btn.disabled = true;
        }
      });
    }

    grid.appendChild(card);
  });
}

async function searchCourses(me) {
  const msg = document.getElementById("shopMsg");
  if (msg) msg.textContent = "Loading...";

  const search = document.getElementById("searchInput")?.value?.trim() || "";
  const department_id = document.getElementById("departmentSelect")?.value || "";

  const qs = new URLSearchParams();
  if (search) qs.set("search", search);
  if (department_id) qs.set("department_id", department_id);

  const r = await fetch(`/api/online-courses/public?${qs.toString()}`);
  const data = await r.json();
  renderCourses(Array.isArray(data.items) ? data.items : [], me);
}

document.addEventListener("DOMContentLoaded", async () => {
  setCartCount();
  await loadDepartments();

  const me = await getMe();
  await searchCourses(me);

  document.getElementById("searchBtn")?.addEventListener("click", () => {
    searchCourses(me);
  });

  document.getElementById("searchInput")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") searchCourses(me);
  });
  document.getElementById("departmentSelect")?.addEventListener("change", () => {
    searchCourses(me);
  });
});
